const assert = require('assert');
const Calculator = require('../src/calculator.js');

console.log('--- Starting Retirement Calculator Unit Tests ---');

// Test 1: Accumulation calculation
{
  const inputs = {
    currentAge: 45,
    yearToRetire: 20,
    current401k: '400,000',
    currentCash: '50,000',
    currentEquity: '300,000',
    currentFixedIncome: '100,000',
    currentRothIra: '150,000',
    growthRatePreRetire: 0.07
  };

  const acc = Calculator.projectAccumulation(inputs);
  assert.strictEqual(acc.retireAge, 65, 'Retirement age should be 65');
  assert.strictEqual(acc.yearsToRetire, 20, 'Years to retire should be 20');
  assert.strictEqual(acc.trajectory.length, 21, 'Trajectory should have 21 annual points');
  assert.ok(acc.atRetirement.totalBalance > 1000000, 'Total balance at retirement should grow over 1M');
  console.log('✓ Test 1: Accumulation projectAccumulation passed. Net Worth at 65: $' + acc.atRetirement.totalBalance.toLocaleString());
}

// Test 2: Social Security Calculation & COLA
{
  const ss65 = 2800 * 12;
  const ss67 = 3200 * 12;
  const colaRate = 0.025;

  const ssAt67 = Calculator.calculateSocialSecurity(45, 67, 67, ss65, ss67, colaRate);
  const expectedWithCola = ss67 * Math.pow(1 + colaRate, 22);

  assert.ok(Math.abs(ssAt67 - expectedWithCola) < 1, 'Social security at 67 with COLA matches formula');

  const ssAt65Claim = Calculator.calculateSocialSecurity(45, 65, 65, ss65, ss67, colaRate);
  assert.ok(ssAt65Claim > 0, 'Social security at 65 should be positive');
  assert.ok(ssAt65Claim < ssAt67, 'Social security at 65 should be less than claiming at 67');

  const ssBeforeClaim = Calculator.calculateSocialSecurity(45, 64, 65, ss65, ss67, colaRate);
  assert.strictEqual(ssBeforeClaim, 0, 'SS before claim age must be 0');

  console.log('✓ Test 2: Social Security calculation passed.');
}

// Test 3: Fixed Rate 401(k) Excess Savings Test
{
  const inputs = {
    currentAge: 60,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 25,
    current401k: '1,000,000',
    currentCash: '50,000',
    currentEquity: '100,000',
    currentFixedIncome: '50,000',
    currentRothIra: '100,000',
    ss65: '3,000',
    ss67: '3,500',
    ssIsMonthly: true,
    ssColaRate: 0.02,
    ssClaimAge: 65,
    growthRatePreRetire: 0.05,
    growthRatePostRetire: 0.04,
    taxRate: 0.20,
    monthlyExpense: '4,000', // low expenses vs large 401k draw + SS
    medicarePartA: '0',
    medicarePartB: '174.70',
    medicarePartC: '0',
    medicarePartD: '45',
    medigap: '100',
    medicareIsMonthly: true,
    withdrawalMode: 'fixed_rate',
    withdrawalRate401k: 0.06 // 6% of $1M+ = ~$60k/yr gross ($48k net) + $36k SS > $51k expense
  };

  const decum = Calculator.projectRetirementDecumulation(inputs, 'sequential');
  
  const firstYear = decum.ledger[0];
  assert.ok(firstYear.excessSavingsAnnual > 0, 'First year should have excess savings');
  assert.ok(firstYear.excessSavingsMonthly > 0, 'First year should have excess monthly savings');
  assert.ok(decum.totalLifetimeExcessSavings > 0, 'Total lifetime excess savings should be positive');

  console.log(`✓ Test 3: Fixed rate 401(k) excess savings test passed. Monthly savings at 65: $${firstYear.excessSavingsMonthly.toLocaleString()}/mo`);
}

// Test 4: Compare Strategies
{
  const inputs = {
    currentAge: 55,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 25,
    current401k: '600,000',
    currentCash: '60,000',
    currentEquity: '300,000',
    currentFixedIncome: '150,000',
    currentRothIra: '150,000',
    ss65: '2,500',
    ss67: '3,000',
    ssIsMonthly: true,
    ssColaRate: 0.025,
    ssClaimAge: 67,
    growthRatePreRetire: 0.06,
    growthRatePostRetire: 0.045,
    taxRate: 0.20,
    monthlyExpense: '5,500',
    medicarePartA: '0',
    medicarePartB: '175',
    medicarePartC: '0',
    medicarePartD: '40',
    medigap: '120',
    medicareIsMonthly: true
  };

  const comp = Calculator.compareStrategies(inputs);
  assert.ok(comp.comparison.length === 3, 'Should compare 3 strategies');
  assert.ok(comp.bestStrategyName, 'Should produce a recommended best strategy');
  console.log(`✓ Test 4: Strategy comparison passed. Best strategy: ${comp.bestStrategyName}`);
}

// Test 5: Expense Inflation Rate Compounding & Decoupling
{
  const baseInputs = {
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 25,
    current401k: 1000000,
    currentCash: 50000,
    currentEquity: 100000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    ss65: 2500,
    ss67: 3000,
    ssIsMonthly: true,
    ssColaRate: 0.02, // 2% SS COLA
    ssClaimAge: 65,
    growthRatePreRetire: 0.05,
    growthRatePostRetire: 0.04,
    taxRate: 0.20,
    monthlyExpense: 5000, // $60,000 / year base
    medicarePartA: 0,
    medicarePartB: 0,
    medicarePartC: 0,
    medicarePartD: 0,
    medigap: 0,
    medicareIsMonthly: true
  };

  // Run with 0% inflation
  const res0 = Calculator.projectRetirementDecumulation({ ...baseInputs, expenseInflationRate: 0.0 });
  // Run with 2.5% inflation
  const res25 = Calculator.projectRetirementDecumulation({ ...baseInputs, expenseInflationRate: 0.025 });

  // At year 0 (age 65), living expenses should be identical: $60,000
  assert.strictEqual(res0.ledger[0].annualLivingExpense, 60000, 'Year 0 living expense at 0% inflation is $60k');
  assert.strictEqual(res25.ledger[0].annualLivingExpense, 60000, 'Year 0 living expense at 2.5% inflation is $60k');

  // At year 10 (age 75), 0% inflation is $60,000; 2.5% inflation is $60,000 * (1.025)^10 ~= $76,805
  const expectedYr10 = Math.round(60000 * Math.pow(1.025, 10));
  assert.strictEqual(res0.ledger[10].annualLivingExpense, 60000);
  assert.strictEqual(res25.ledger[10].annualLivingExpense, expectedYr10, `Year 10 living expense at 2.5% inflation should be $${expectedYr10}`);

  // Lifetime expenses with 2.5% inflation must be significantly higher than 0% inflation
  assert.ok(res25.totalLifetimeExpenses > res0.totalLifetimeExpenses, 'Lifetime expenses higher with inflation');

  console.log(`✓ Test 5: Expense inflation compounding passed. Year 10 expense at 2.5% inflation: $${res25.ledger[10].annualLivingExpense.toLocaleString()} vs $${res0.ledger[10].annualLivingExpense.toLocaleString()}`);
}

// Test 6: IRS Married Filing Jointly (MFJ) Social Security Taxability Rules
{
  const ssAnnual = 36000; // $3,000 / mo

  // Case A: Low outside income ($10k) -> Combined Income = $10k + 0.5 * $36k = $28k (<= $32k threshold) -> $0 taxable
  const taxableLow = Calculator.calculateTaxableSocialSecurity(ssAnnual, 10000, 'mfj');
  assert.strictEqual(taxableLow, 0, 'MFJ combined income <= $32k must have $0 taxable SS');

  // Case B: Moderate outside income ($20k) -> Combined Income = $20k + $18k = $38k (between $32k and $44k)
  // Expected: 50% * ($38k - $32k) = $3,000 taxable
  const taxableMid = Calculator.calculateTaxableSocialSecurity(ssAnnual, 20000, 'mfj');
  assert.strictEqual(taxableMid, 3000, 'MFJ combined income between $32k and $44k is 50% of excess');

  // Case C: High outside income ($60k) -> Combined Income = $60k + $18k = $78k (> $44k)
  // Capped at 85% of SS = 0.85 * 36,000 = $30,600
  const taxableHigh = Calculator.calculateTaxableSocialSecurity(ssAnnual, 60000, 'mfj');
  assert.strictEqual(taxableHigh, 30600, 'MFJ high income caps at 85% of SS benefit');

  // Case D: Verify Single thresholds ($25k / $34k)
  const taxableSingle = Calculator.calculateTaxableSocialSecurity(ssAnnual, 10000, 'single');
  // Single: Combined income $28k is between $25k and $34k -> 50% * ($28k - $25k) = $1,500
  assert.strictEqual(taxableSingle, 1500, 'Single combined income $28k yields $1,500 taxable SS');

  console.log('✓ Test 6: IRS Married Filing Jointly (MFJ) Social Security tax calculation passed.');
}

// Test 7: TaxRules Module Annual Data, Standard Deductions & Brackets
{
  const TaxRules = require('../src/taxRules.js');
  assert.ok(TaxRules, 'TaxRules module should load successfully');

  // Verify 2026 MFJ standard deduction with age 65+ additions ($30k + $1.6k + $1.6k = $33.2k)
  const stdDeduction65MFJ = TaxRules.getStandardDeduction('mfj', 65, 65, '2026');
  assert.strictEqual(stdDeduction65MFJ, 33200, '2026 MFJ age 65+ deduction should be $33,200');

  // Verify single standard deduction under 65 ($15,000)
  const stdDeductionSingle = TaxRules.getStandardDeduction('single', 50, null, '2026');
  assert.strictEqual(stdDeductionSingle, 15000, '2026 Single standard deduction should be $15,000');

  // Verify 2026 MFJ 10% + 12% progressive bracket tax
  // For $50,000 ordinary taxable income:
  // First $23,850 @ 10% = $2,385
  // Remaining $26,150 @ 12% = $3,138
  // Total = $5,523
  const fedTax = TaxRules.calculateFederalBracketTax(50000, 'mfj', '2026');
  assert.strictEqual(fedTax, 5523, '2026 MFJ progressive tax on $50k should be $5,523');

  // Verify target bracket ceiling
  const mfjCeiling = TaxRules.getModerate401kBracketTarget('mfj', '2026');
  assert.strictEqual(mfjCeiling, 96950, '2026 MFJ ceiling should match top of 12% bracket ($96,950)');

  console.log('✓ Test 7: TaxRules module standard deductions, brackets, and ceilings passed.');
}

// Test 8: Comprehensive Yearly Progressive Tax & State Tax Calculation
{
  const TaxRules = require('../src/taxRules.js');

  // Case A: 401(k) draw of $60,000 + Social Security $36,000 in 0% state tax (e.g. FL/TX/WA)
  // 1. Combined income = $60k + 0.5 * $36k = $78k (> $44k) -> taxable SS = $30,600
  // 2. Gross ordinary = $60k + $30.6k = $90,600
  // 3. MFJ 65+ Standard Deduction = $33,200
  // 4. Taxable ordinary = $90,600 - $33,200 = $57,400
  // 5. Federal tax on $57,400:
  //    - First $23,850 @ 10% = $2,385
  //    - Remaining $33,550 @ 12% = $4,026
  //    - Total Fed Tax = $6,411
  // 6. State tax @ 0% (No income tax state FL/TX/WA) = $0
  const taxSummary0 = TaxRules.calculateYearlyTaxes({
    draw401k: 60000,
    ssGross: 36000,
    drawEquity: 0,
    residenceState: 'NONE',
    filingStatus: 'mfj',
    age: 67,
    spouseAge: 67,
    taxYear: '2026'
  });

  assert.strictEqual(taxSummary0.taxableSS, 30600);
  assert.strictEqual(taxSummary0.stdDeduction, 33200);
  assert.strictEqual(taxSummary0.taxableOrdinaryIncome, 57400);
  assert.strictEqual(taxSummary0.totalFederalTax, 6411);
  assert.strictEqual(taxSummary0.stateTax, 0);
  assert.strictEqual(taxSummary0.totalTax, 6411);

  // Case B: Same scenario with 5.0% Custom State Income Tax
  const taxSummary5 = TaxRules.calculateYearlyTaxes({
    draw401k: 60000,
    ssGross: 36000,
    drawEquity: 0,
    residenceState: 'CUSTOM',
    customStateRate: 0.05,
    filingStatus: 'mfj',
    age: 67,
    spouseAge: 67,
    taxYear: '2026'
  });

  assert.strictEqual(taxSummary5.stateTax, 3000); // 5% of $60k 401(k) draw = $3,000
  assert.strictEqual(taxSummary5.totalTax, 9411); // $6,411 + $3,000

  console.log('✓ Test 8: Comprehensive progressive federal tax & state tax calculation passed.');
}

// Test 9: New Jersey (NJ) State Retirement Tax Rules
{
  const TaxRules = require('../src/taxRules.js');

  // Case A: NJ Retiree age 65 (MFJ) with $60k 401(k) draw + $36k Social Security
  // - Social Security is 100% EXEMPT in NJ ($0 NJ tax on SS)
  // - Total NJ gross income = $60,000 (<= $100,000 threshold)
  // - NJ Pension/Retirement Exclusion = $60,000 (100% excluded)
  // - Taxable NJ Income = $0 -> NJ State Tax = $0
  const njTaxLow = TaxRules.calculateStateTax({
    residenceState: 'NJ',
    filingStatus: 'mfj',
    age: 65,
    draw401k: 60000,
    ssGross: 36000,
    drawEquity: 0
  });

  assert.strictEqual(njTaxLow.stateTax, 0, 'NJ state tax for $60k draw at age 65 should be $0 due to $100k exclusion');
  assert.strictEqual(njTaxLow.exclusion, 60000, 'NJ exclusion should cover full $60,000 draw');

  // Case B: NJ Retiree with high 401(k) draw of $160,000 (> $150k cliff -> $0 exclusion)
  // Evaluated across NJ progressive brackets:
  // - $20,000 @ 1.4% = $280
  // - $30,000 @ 1.75% = $525
  // - $20,000 @ 2.45% = $490
  // - $10,000 @ 3.50% = $350
  // - $70,000 @ 5.525% = $3,867.50
  // - $10,000 @ 6.37% = $637
  // Total = $6,149.50
  const njTaxHigh = TaxRules.calculateStateTax({
    residenceState: 'NJ',
    filingStatus: 'mfj',
    age: 65,
    draw401k: 160000,
    ssGross: 36000,
    drawEquity: 0
  });

  assert.strictEqual(njTaxHigh.exclusion, 0, 'NJ exclusion is $0 when gross income exceeds $150k');
  assert.strictEqual(Math.round(njTaxHigh.stateTax), 6150, 'NJ progressive tax on $160k is $6,149.50 (~$6,150)');

  // Case C: Verify calculateYearlyTaxes with NJ as default
  const yearlyNJ = TaxRules.calculateYearlyTaxes({
    draw401k: 60000,
    ssGross: 36000,
    drawEquity: 0,
    residenceState: 'NJ',
    filingStatus: 'mfj',
    age: 65,
    spouseAge: 65,
    taxYear: '2026'
  });

  assert.strictEqual(yearlyNJ.stateTax, 0, 'Yearly NJ state tax should be $0');
  assert.strictEqual(yearlyNJ.stateName, 'NJ - New Jersey');

  console.log('✓ Test 9: New Jersey (NJ) 100% SS exemption & $100k retirement exclusion passed.');
}

// Test 10: Verify taxableIncome column in Decumulation Ledger
{
  const result = Calculator.projectRetirementDecumulation({
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 5,
    current401k: 500000,
    currentCash: 50000,
    currentEquity: 100000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    monthlyExpense: 5000,
    ss65: 2500,
    ssClaimAge: 65,
    residenceState: 'NJ',
    taxFilingStatus: 'mfj',
    strategy: 'sequential'
  });

  assert.ok(result.ledger.length > 0, 'Ledger should have entries');
  const yr0 = result.ledger[0];
  assert.ok(yr0.taxableIncome !== undefined, 'taxableIncome must be present on ledger row');
  assert.ok(typeof yr0.taxableIncome === 'number', 'taxableIncome must be a number');

  console.log(`✓ Test 10: Ledger taxableIncome column verified (Yr 0 taxable income: $${yr0.taxableIncome.toLocaleString()}).`);
}

// Test 11: Verify Roth Conversion & IRMAA Optimizer Engine
{
  const TaxRules = require('../src/taxRules.js');

  // 1. Verify IRMAA Surcharges
  const irmaaSafe = TaxRules.calculateIrmaaSurcharge(150000, 'mfj');
  assert.strictEqual(irmaaSafe.tier, 0, 'Income <= $206k should be IRMAA Tier 0');
  assert.strictEqual(irmaaSafe.annualTotalSurcharge, 0, 'Tier 0 has $0 IRMAA surcharge');

  const irmaaTier1 = TaxRules.calculateIrmaaSurcharge(220000, 'mfj');
  assert.strictEqual(irmaaTier1.tier, 1, 'Income $220k should be IRMAA Tier 1 for MFJ');
  assert.ok(irmaaTier1.annualTotalSurcharge > 0, 'Tier 1 should trigger annual surcharge');

  // 2. Verify RMD Divisor
  assert.strictEqual(TaxRules.getRMDDivisor(70), 0, 'Age 70 has no RMD requirement');
  assert.strictEqual(TaxRules.getRMDDivisor(73), 26.5, 'Age 73 RMD divisor should be 26.5 under SECURE 2.0');

  // 3. Verify Roth Conversion Bracket Filling Ceiling
  const ceiling12 = TaxRules.getRothConversionCeiling({ strategy: 'fill_12', filingStatus: 'mfj', age: 65 });
  // $33,200 (std deduction) + $96,950 (12% ceiling) = $130,150
  assert.strictEqual(ceiling12, 130150, 'Fill 12% ceiling for MFJ 65+ should be $130,150');

  // 4. Verify compareRothConversionImpact
  const impact = Calculator.compareRothConversionImpact({
    currentAge: 60,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 20,
    current401k: 800000,
    currentCash: 50000,
    currentEquity: 100000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    monthlyExpense: 6000,
    ss65: 2500,
    ssClaimAge: 67,
    residenceState: 'NJ',
    taxFilingStatus: 'mfj',
    strategy: 'tax_optimized',
    rothConversionStrategy: 'fill_12',
    rothConversionStartAge: 65,
    rothConversionEndAge: 73,
    enforceIrmaaCap: true
  });

  assert.ok(impact.totalConverted > 0, 'Should execute Roth conversions during window');
  assert.ok(impact.optimizedResult.ledger[0].rothConversion !== undefined, 'Ledger must include rothConversion');
  assert.strictEqual(impact.isIrmaaSafe, true, 'Conversions under 12% ceiling must be IRMAA safe');

  // Verify RMD is tracked on ledger rows for age >= 73
  const rmdRow = impact.optimizedResult.ledger.find(r => r.age >= 73);
  assert.ok(rmdRow, 'Should have ledger rows at age >= 73');
  assert.ok(typeof rmdRow.rmdRequired === 'number', 'rmdRequired must be a number on ledger row');
  assert.ok(typeof rmdRow.isRmdElevated === 'boolean', 'isRmdElevated must be a boolean on ledger row');

  console.log(`✓ Test 11: Roth Conversion & IRMAA Optimizer verified (Total Converted: $${impact.totalConverted.toLocaleString()}, Lifetime Tax Saved: $${impact.lifetimeTaxSaved.toLocaleString()}).`);
}

// Test 12: Verify MFJ (2 persons) vs Single (1 person) Medicare expense scaling
{
  const baseMedicareInputs = {
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 5,
    current401k: 500000,
    currentCash: 50000,
    currentEquity: 100000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    monthlyExpense: 5000,
    expenseInflationRate: 0.0, // 0% to isolate base Medicare calculation
    medicarePartA: 0.00,
    medicarePartB: 174.70,
    medicarePartC: 0.00,
    medicarePartD: 45.00,
    medigap: 150.00,
    medicareIsMonthly: true
  };

  // Case A: Single filer (1 person) -> ($174.70 + $45.00 + $150.00) * 12 * 1 = $4,436.40/yr
  const singleResult = Calculator.projectRetirementDecumulation({
    ...baseMedicareInputs,
    taxFilingStatus: 'single'
  });
  const singleYr0Medicare = singleResult.ledger[0].totalMedicare;
  assert.strictEqual(singleYr0Medicare, 4436, 'Single Medicare annual total should be $4,436 for 1 person');

  // Case B: MFJ filers (2 persons) -> ($174.70 + $45.00 + $150.00) * 12 * 2 = $8,872.80/yr
  const mfjResult = Calculator.projectRetirementDecumulation({
    ...baseMedicareInputs,
    taxFilingStatus: 'mfj'
  });
  const mfjYr0Medicare = mfjResult.ledger[0].totalMedicare;
  assert.strictEqual(mfjYr0Medicare, 8873, 'MFJ Medicare annual total should be $8,873 for 2 persons (double Single)');
  assert.ok(Math.abs(mfjYr0Medicare - singleYr0Medicare * 2) <= 1, 'MFJ Medicare must be double Single Medicare within rounding');

  console.log(`✓ Test 12: Medicare MFJ (2 persons: $${mfjYr0Medicare.toLocaleString()}/yr) vs Single (1 person: $${singleYr0Medicare.toLocaleString()}/yr) passed.`);
}

// Test 13: Verify Spousal Social Security Benefit (50% rule, timing, custom amounts)
{
  const baseSSInputs = {
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 5,
    current401k: 500000,
    currentCash: 50000,
    currentEquity: 100000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    monthlyExpense: 5000,
    ss65: 3000,
    ss67: 3500,
    ssClaimAge: 65, // Primary claims at 65 ($3,000/mo = $36,000/yr)
    ssColaRate: 0.0, // 0% COLA to isolate base calculations
    taxFilingStatus: 'mfj'
  };

  // Case A: 50% Spousal Rule with both same age (65) claiming at 65
  // Primary = $36,000/yr. Spouse = 50% of $36,000 = $18,000/yr. Total = $54,000/yr.
  const resSameAge = Calculator.projectRetirementDecumulation({
    ...baseSSInputs,
    spouseSSMode: 'half_primary',
    spouseAge: 65,
    spouseClaimAge: 65
  });
  const yr0SameAge = resSameAge.ledger[0];
  assert.strictEqual(yr0SameAge.primarySS, 36000, 'Primary SS should be $36,000/yr');
  assert.strictEqual(yr0SameAge.spouseSS, 18000, 'Spouse SS should be exactly 50% ($18,000/yr)');
  assert.strictEqual(yr0SameAge.socialSecurityGross, 54000, 'Combined SS should be $54,000/yr');

  // Case B: Spouse is younger (Age 63 when Primary is 65) and claims at 65 (2 years later)
  const resYoungerSpouse = Calculator.projectRetirementDecumulation({
    ...baseSSInputs,
    spouseSSMode: 'half_primary',
    spouseAge: 63,
    spouseClaimAge: 65
  });
  // Yr 0: Spouse is 63 < 65 -> Spouse SS = 0. Total = $36,000
  assert.strictEqual(resYoungerSpouse.ledger[0].spouseSS, 0, 'Yr 0 spouse SS should be $0 when spouse is age 63');
  assert.strictEqual(resYoungerSpouse.ledger[0].socialSecurityGross, 36000);

  // Yr 2: Spouse turns 65 -> Spouse SS activates at $18,000/yr. Total = $54,000
  assert.strictEqual(resYoungerSpouse.ledger[2].spouseSS, 18000, 'Yr 2 spouse SS should activate at $18,000/yr when spouse turns 65');
  assert.strictEqual(resYoungerSpouse.ledger[2].socialSecurityGross, 54000);

  // Case C: Spousal benefit disabled ('none')
  const resNoSpouse = Calculator.projectRetirementDecumulation({
    ...baseSSInputs,
    spouseSSMode: 'none'
  });
  assert.strictEqual(resNoSpouse.ledger[0].spouseSS, 0);
  assert.strictEqual(resNoSpouse.ledger[0].socialSecurityGross, 36000, 'Combined SS should be primary only when spouse mode is none');

  console.log('✓ Test 13: Spousal Social Security (50% rule, spouse age timing, and disabled mode) passed.');
}

console.log('--- All Calculator Unit Tests Passed Successfully! ---');







