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

// Test 14: Verify Dynamic Medicare IRMAA Surcharges in Decumulation Ledger
{
  const baseInputs = {
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 3,
    current401k: 2500000,
    currentCash: 50000,
    currentEquity: 100000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    monthlyExpense: 5000,
    expenseInflationRate: 0.0,
    medicarePartA: 0.00,
    medicarePartB: 174.70,
    medicarePartC: 0.00,
    medicarePartD: 45.00,
    medigap: 150.00,
    medicareIsMonthly: true,
    ss65: 3000,
    ss67: 3500,
    ssClaimAge: 65,
    taxFilingStatus: 'mfj'
  };

  // Base Medicare without IRMAA = ($174.70 + $45.00 + $150.00) * 12 * 2 = $8,872.80 -> $8,873
  const baseExpectedMedicare = 8873;

  // Case A: High fixed withdrawal (8% on $2.5M = $200k/yr 401k + $36k SS -> MAGI ~$230k > $206k -> IRMAA Tier 1)
  // IRMAA Tier 1 for MFJ = ($70.00 + $13.70) * 12 * 2 = $2,008.80 -> $2,009
  const highIncomeRes = Calculator.projectRetirementDecumulation({
    ...baseInputs,
    withdrawalMode: 'fixed_rate',
    withdrawalRate401k: 0.08
  });

  const highYr0 = highIncomeRes.ledger[0];
  assert.strictEqual(highYr0.isIrmaaTriggered, true, 'High income above $206k should trigger IRMAA');
  assert.strictEqual(highYr0.irmaaTier, 1, 'Should trigger IRMAA Tier 1');
  assert.strictEqual(highYr0.irmaaSurcharge, 2009, 'IRMAA Tier 1 surcharge for couple should be $2,009');
  assert.strictEqual(highYr0.totalMedicare, baseExpectedMedicare + 2009, 'Total Medicare must include base + IRMAA surcharge');

  // Case B: Moderate income (low expense driven -> MAGI < $206k -> IRMAA Tier 0)
  const lowIncomeRes = Calculator.projectRetirementDecumulation({
    ...baseInputs,
    withdrawalMode: 'expense_driven',
    monthlyExpense: 3000
  });

  const lowYr0 = lowIncomeRes.ledger[0];
  assert.strictEqual(lowYr0.isIrmaaTriggered, false, 'Income under $206k should not trigger IRMAA');
  assert.strictEqual(lowYr0.irmaaTier, 0, 'Tier should be 0');
  assert.strictEqual(lowYr0.irmaaSurcharge, 0, 'Surcharge should be $0');
  assert.strictEqual(lowYr0.totalMedicare, baseExpectedMedicare, 'Total Medicare should equal base Medicare');

  console.log(`✓ Test 14: Dynamic Medicare IRMAA Surcharges (Tier 1: +$${highYr0.irmaaSurcharge.toLocaleString()}/yr vs Tier 0: $0) passed.`);
}

// Shared deterministic baseline config for Tests 15-17 (independent of user edits to src/config.js)
const BASELINE_TEST_CONFIG = {
  currentAge: 61,
  retireAge: 65,
  withdrawalAge401k: 67,
  projectionHorizonYears: 25,
  current401k: 3000000,
  currentRothIra: 200000,
  currentEquity: 400000,
  currentFixedIncome: 100000,
  currentCash: 200000,
  ss65: 3353,
  ss67: 3995,
  ssClaimAge: 67,
  ssColaRate: 2.5,
  spouseSSMode: 'half_primary',
  spouseAge: 59,
  spouseClaimAge: 67,
  spouseCustomMonthly: 0,
  employmentIncomeAnnual: 0,
  employmentGrowthRate: 3.0,
  employmentEndAge: 65,
  employmentTaxRate: 0.0,
  annualContribution401k: 0,
  otherInvestmentIncomeMonthly: 0,
  otherInvestmentGrowthRate: 2.5,
  otherInvestmentStartAge: 65,
  otherInvestmentEndAge: 100,
  growthRatePreRetire: 12.0,
  growthRatePostRetire: 5.0,
  residenceState: 'NJ',
  customStateRate: 0.0,
  taxFilingStatus: 'mfj',
  monthlyExpense: 7500,
  expenseInflationRate: 2.5,
  acaSilverMonthly: 0,
  medicarePartA: 0.00,
  medicarePartB: 284.70,
  medicarePartC: 0.00,
  medicarePartD: 15.00,
  medigap: 250.00,
  strategy: 'tax_optimized',
  withdrawalMode: 'fixed_rate',
  withdrawalRate401k: 4.0,
  rothConversionStrategy: 'fill_12',
  rothConversionStartAge: 65,
  rothConversionEndAge: 73,
  rothConversionCustomAmount: 0,
  enforceIrmaaCap: true
};

// Test 15: Cash Account — Unused Money, Gains, Non-Negative Floor, & Negative Cash Alert
{
  const defaultConfig = BASELINE_TEST_CONFIG;

  // Case A: Healthy surplus scenario (Default Config) -> unused money & gains flow into Cash Account, never negative
  const healthyRes = Calculator.projectRetirementDecumulation(defaultConfig, defaultConfig.strategy);
  assert.strictEqual(healthyRes.hasNegativeCash, false, 'Default config should not trigger negative cash alert');
  assert.strictEqual(healthyRes.firstNegativeCashAge, null, 'firstNegativeCashAge should be null when solvent');
  assert.ok(healthyRes.finalCashBalance > 0, 'Final Cash Account balance should be positive');
  assert.ok(healthyRes.totalLifetimeExcessSavings > 0, 'Unused money should flow into Cash Account');
  assert.ok(healthyRes.totalLifetimeCashGains > 0, 'Cash Account should accumulate interest gains');
  healthyRes.ledger.forEach(r => {
    assert.ok(r.endCash >= 0, `Cash Account must never be negative (Age ${r.age})`);
    assert.strictEqual(r.isCashNegative, false, `Row at Age ${r.age} should not be flagged negative`);
  });
  // Verify Liquid Assets (Cash + Fixed + Equity + Original Roth; excludes 401k->Roth conversions so conversions only reduce Liquid Acct by tax cost)
  assert.strictEqual(healthyRes.ledger[0].startLiquidAssets, healthyRes.ledger[0].startBalance - Math.round(Calculator.projectAccumulation(defaultConfig).atRetirement.k401), 'Yr 0 startLiquidAssets must equal total assets minus 401(k)');
  assert.ok(Math.abs(healthyRes.ledger[0].endLiquidAssets - (healthyRes.ledger[0].endTotalBalance - healthyRes.ledger[0].endK401 - healthyRes.ledger[0].endConvertedRoth)) <= 2, 'Yr 0 endLiquidAssets must exclude 401(k)->Roth conversions');
  const noConvRes = Calculator.projectRetirementDecumulation({ ...defaultConfig, rothConversionStrategy: 'none' }, defaultConfig.strategy);
  assert.ok(healthyRes.ledger[0].endLiquidAssets < noConvRes.ledger[0].endLiquidAssets, 'Enabling Roth conversion must reduce Liquid Acct by the conversion tax cost');
  assert.strictEqual(healthyRes.hasCashShortfall, false, 'With all non-401(k) liquid assets included, baseline Age 66 has no liquid shortfall');

  // Verify per-row available-liquid-minus-spending shortfall detection when all non-401(k) liquid assets are depleted
  const lowLiquidRes = Calculator.projectRetirementDecumulation({ ...defaultConfig, currentCash: 150000, currentFixedIncome: 0, currentEquity: 0, currentRothIra: 0, rothConversionStrategy: 'none' }, defaultConfig.strategy);
  assert.strictEqual(lowLiquidRes.hasCashShortfall, true, 'When all non-401(k) liquid assets run out, Age 66 should flag shortfall');
  assert.strictEqual(lowLiquidRes.firstCashShortfallAge, 66, 'First liquid shortfall age should be 66');
  assert.strictEqual(lowLiquidRes.ledger[1].isCashShortfall, true, 'Yr 1 (Age 66) available liquid minus spending is negative');
  assert.ok(lowLiquidRes.ledger[1].cashShortfallAmount > 0, 'Yr 1 (Age 66) should report positive cashShortfallAmount');

  // Case B: Settings causing Cash Account deficit (401k locked until 70, low liquid accounts, high expenses)
  const deficitRes = Calculator.projectRetirementDecumulation({
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 70, // 401k locked for first 5 years
    projectionHorizonYears: 10,
    current401k: 1000000,
    currentCash: 10000,
    currentEquity: 0,
    currentFixedIncome: 0,
    currentRothIra: 0,
    monthlyExpense: 8000, // $96k/yr >> $10k cash while 401k is locked
    ss65: 0,
    ss67: 0,
    ssClaimAge: 70,
    spouseSSMode: 'none',
    withdrawalMode: 'expense_driven',
    strategy: 'sequential'
  });

  assert.strictEqual(deficitRes.hasNegativeCash, true, 'Deficit settings must trigger hasNegativeCash alert');
  assert.strictEqual(deficitRes.firstNegativeCashAge, 65, 'First negative cash age should be 65');
  assert.ok(deficitRes.maxCashDeficit > 0, 'maxCashDeficit should be positive');
  assert.ok(deficitRes.negativeCashDetails.length > 0, 'negativeCashDetails should record deficit years');
  assert.strictEqual(deficitRes.ledger[0].isCashNegative, true, 'Yr 0 should be flagged as cash negative');
  assert.strictEqual(deficitRes.ledger[0].endCash, 0, 'Cash Account must be floored at $0 and never negative');
  deficitRes.ledger.forEach(r => {
    assert.ok(r.endCash >= 0, `Cash Account must never be negative even in deficit (Age ${r.age})`);
  });

  // Case C: Negative starting Cash Account input -> floored at $0 and triggers alert
  const negStartRes = Calculator.projectRetirementDecumulation({
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 5,
    current401k: 500000,
    currentCash: -5000,
    currentEquity: 50000,
    currentFixedIncome: 50000,
    currentRothIra: 50000,
    monthlyExpense: 4000,
    ss65: 2500,
    ssClaimAge: 65,
    spouseSSMode: 'none'
  });

  assert.strictEqual(negStartRes.hasNegativeCash, true, 'Negative starting cash must trigger alert');
  assert.ok(negStartRes.ledger[0].endCash >= 0, 'Ending cash must be >= 0');

  console.log(`✓ Test 15: Cash Account (inflows, non-negative floor, and deficit alerts) passed. Default final cash: $${healthyRes.finalCashBalance.toLocaleString()}, Deficit yr0 shortfall: -$${deficitRes.ledger[0].cashDeficit.toLocaleString()}.`);
}

// Test 16: Other Investment / Rental Income (Real Estate) — Flows into Cash Account & Taxes
{
  const defaultConfig = BASELINE_TEST_CONFIG;
  const baseRes = Calculator.projectRetirementDecumulation(defaultConfig, defaultConfig.strategy);

  // Add $3,500/mo rental income starting at Age 65 through Age 90, growing at 2.5%/yr
  const rentalRes = Calculator.projectRetirementDecumulation({
    ...defaultConfig,
    otherInvestmentIncomeMonthly: 3500,
    otherInvestmentGrowthRate: 0.025,
    otherInvestmentStartAge: 65,
    otherInvestmentEndAge: 85
  }, defaultConfig.strategy);

  // 1. Rental income is active at Age 65-85 and $0 after Age 85
  assert.ok(rentalRes.ledger[0].otherInvestmentIncome > 0, 'Rental income should be active at Age 65');
  assert.ok(rentalRes.ledger[1].otherInvestmentIncome > rentalRes.ledger[0].otherInvestmentIncome, 'Rental income should escalate with growth rate');
  const age86Row = rentalRes.ledger.find(r => r.age === 86);
  assert.strictEqual(age86Row.otherInvestmentIncome, 0, 'Rental income should stop after otherInvestmentEndAge (85)');

  // 2. Rental gains flow into Cash Account, eliminating the Age 66 cash shortfall and raising final Cash Account balance
  assert.strictEqual(rentalRes.ledger[1].isCashShortfall, false, 'Rental income of $3,500/mo should eliminate the Age 66 cash shortfall');
  assert.ok(rentalRes.finalCashBalance > baseRes.finalCashBalance, 'Rental gains must increase ending Cash Account balance');
  assert.ok(rentalRes.totalLifetimeOtherIncome > 0, 'totalLifetimeOtherIncome should be positive');
  assert.ok(rentalRes.totalLifetimeTaxes > baseRes.totalLifetimeTaxes, 'Rental income should be included in federal/state tax calculation');

  // 3. Pre-retirement rental income (when startAge < retireAge) adds to Cash Account during accumulation
  const preRetireAcc = Calculator.projectAccumulation({
    ...defaultConfig,
    otherInvestmentIncomeMonthly: 2000,
    otherInvestmentGrowthRate: 0.0,
    otherInvestmentStartAge: 61,
    otherInvestmentEndAge: 100
  });
  const baseAcc = Calculator.projectAccumulation(defaultConfig);
  assert.ok(preRetireAcc.atRetirement.cash > baseAcc.atRetirement.cash + 90000, 'Pre-retirement rental income should accumulate into Cash Account');

  console.log(`✓ Test 16: Other Investment / Rental Income passed (Lifetime Rental: $${rentalRes.totalLifetimeOtherIncome.toLocaleString()}, Final Cash: $${rentalRes.finalCashBalance.toLocaleString()} vs Base $${baseRes.finalCashBalance.toLocaleString()}).`);
}

// Test 17: Employment / Pre-Retirement Income (Pre-Retirement Surplus -> Cash Acct & Optional Post-Retirement Work)
{
  const defaultConfig = BASELINE_TEST_CONFIG;
  const baseAcc = Calculator.projectAccumulation(defaultConfig);
  const baseDecum = Calculator.projectRetirementDecumulation(defaultConfig, defaultConfig.strategy);

  // Case A: Pre-retirement salary ($180k/yr, 25% tax -> $135k net vs $90k/yr expenses -> ~$45k/yr surplus into Cash), stops at retireAge (65)
  const empPreInputs = {
    ...defaultConfig,
    employmentIncomeAnnual: 180000,
    employmentGrowthRate: 0.03,
    employmentEndAge: 65,
    employmentTaxRate: 0.25
  };
  const empAcc = Calculator.projectAccumulation(empPreInputs);
  const empDecum = Calculator.projectRetirementDecumulation(empPreInputs, defaultConfig.strategy);

  assert.ok(empAcc.atRetirement.cash > baseAcc.atRetirement.cash + 150000, 'Pre-retirement after-tax salary surplus must accumulate in Cash Account');
  assert.strictEqual(empDecum.ledger[0].employmentIncome, 0, 'Employment income must stop at employmentEndAge (65)');
  assert.strictEqual(empDecum.ledger[1].isCashShortfall, false, 'Extra pre-retirement Cash accumulation should eliminate Age 66 shortfall');

  // Case A2: Pre-tax 401(k) contribution ($33,500/yr) is deducted pre-tax from salary (goes to 401k, reduces Cash take-home)
  const empWith401kAcc = Calculator.projectAccumulation({
    ...empPreInputs,
    annualContribution401k: 33500
  });
  assert.ok(empWith401kAcc.atRetirement.k401 > empAcc.atRetirement.k401 + 100000, '401(k) contributions must grow 401(k) balance');
  assert.ok(empWith401kAcc.atRetirement.cash < empAcc.atRetirement.cash - 90000, 'Pre-tax 401(k) contributions must reduce cash take-home without double-counting');

  // Case B: Continuing part-time / consulting work after retirement (Stop Work Age = 68)
  const partTimeRes = Calculator.projectRetirementDecumulation({
    ...defaultConfig,
    employmentIncomeAnnual: 60000,
    employmentGrowthRate: 0.0,
    employmentEndAge: 68,
    employmentTaxRate: 0.25
  }, defaultConfig.strategy);

  assert.strictEqual(partTimeRes.ledger[0].employmentIncome, 60000, 'Age 65 should include post-retirement employment income');
  assert.strictEqual(partTimeRes.ledger[2].employmentIncome, 60000, 'Age 67 should include post-retirement employment income');
  assert.strictEqual(partTimeRes.ledger[3].employmentIncome, 0, 'Age 68 should have $0 employment income (stopped at 68)');
  assert.ok(partTimeRes.totalLifetimeEmploymentIncome === 180000, 'Total post-retirement employment income for ages 65-67 should be $180,000');
  assert.ok(partTimeRes.totalLifetimeTaxes > baseDecum.totalLifetimeTaxes, 'Post-retirement employment income should increase taxes (including 7.65% FICA)');

  // Case C: Stopping work BEFORE retireAge (empEndAge = 63, retireAge = 65) must still deduct living expenses during Ages 63-64
  const earlyStopAcc = Calculator.projectAccumulation({
    ...empPreInputs,
    retireAge: 65,
    employmentEndAge: 63
  });
  assert.ok(earlyStopAcc.atRetirement.cash < empAcc.atRetirement.cash - 200000, 'Stopping work at 63 before retireAge 65 must deduct living expenses for Ages 63-64');

  console.log(`✓ Test 17: Employment / Pre-Retirement Income passed (Cash @ 65: $${empAcc.atRetirement.cash.toLocaleString()} vs Base $${baseAcc.atRetirement.cash.toLocaleString()}, Part-time 65-67: $${partTimeRes.totalLifetimeEmploymentIncome.toLocaleString()}).`);
}

// Test 18: Pre-Medicare ACA (Obamacare) Silver Plan Costs (< Age 65) & Mixed-Age Couple Transition
{
  // Primary retires at 63, Spouse is 2 years younger (61 at retirement)
  // Age 63 (Spouse 61): 2 persons on ACA Silver ($1,100/mo * 12 * 2 = $26,400/yr at 0% inflation)
  // Age 65 (Spouse 63): 1 person on Medicare ($500/mo * 12 = $6,000/yr) + 1 person on ACA Silver ($1,100/mo * 12 = $13,200/yr) = $19,200/yr
  // Age 67 (Spouse 65): 2 persons on Medicare ($500/mo * 12 * 2 = $12,000/yr), $0 ACA
  const acaRes = Calculator.projectRetirementDecumulation({
    currentAge: 63,
    retireAge: 63,
    spouseAge: 61,
    withdrawalAge401k: 67,
    projectionHorizonYears: 10,
    current401k: 2000000,
    currentCash: 400000,
    currentEquity: 300000,
    currentFixedIncome: 100000,
    currentRothIra: 100000,
    monthlyExpense: 6000,
    expenseInflationRate: 0.0,
    acaSilverMonthly: 1100,
    medicarePartA: 0,
    medicarePartB: 250,
    medicarePartC: 0,
    medicarePartD: 50,
    medigap: 200, // total Medicare = $500/mo per person = $6,000/yr
    medicareIsMonthly: true,
    taxFilingStatus: 'mfj',
    ss65: 3000,
    ss67: 3500,
    ssClaimAge: 67
  });

  const yrAge63 = acaRes.ledger.find(r => r.age === 63);
  const yrAge65 = acaRes.ledger.find(r => r.age === 65);
  const yrAge67 = acaRes.ledger.find(r => r.age === 67);

  assert.strictEqual(yrAge63.acaCoveredCount, 2, 'At Age 63 (Spouse 61), 2 persons should be on ACA Silver');
  assert.strictEqual(yrAge63.medicareCoveredCount, 0, 'At Age 63 (Spouse 61), 0 persons should be on Medicare');
  assert.strictEqual(yrAge63.acaCost, 26400, 'At Age 63, ACA Silver cost for 2 persons should be $26,400/yr');
  assert.strictEqual(yrAge63.totalMedicare, 26400, 'Total healthcare at Age 63 should equal ACA Silver cost');

  assert.strictEqual(yrAge65.acaCoveredCount, 1, 'At Age 65 (Spouse 63), 1 person (Spouse) should still be on ACA Silver');
  assert.strictEqual(yrAge65.medicareCoveredCount, 1, 'At Age 65 (Spouse 63), 1 person (Primary) should be on Medicare');
  assert.strictEqual(yrAge65.acaCost, 13200, 'At Age 65, ACA Silver cost for 1 person should be $13,200/yr');
  assert.strictEqual(yrAge65.totalMedicare, 19200, 'Total healthcare at Age 65 should be $13,200 ACA + $6,000 Medicare = $19,200');

  assert.strictEqual(yrAge67.acaCoveredCount, 0, 'At Age 67 (Spouse 65), 0 persons should be on ACA Silver');
  assert.strictEqual(yrAge67.medicareCoveredCount, 2, 'At Age 67 (Spouse 65), 2 persons should be on Medicare');
  assert.strictEqual(yrAge67.acaCost, 0, 'At Age 67, ACA Silver cost should be $0');
  assert.strictEqual(yrAge67.totalMedicare, 12000, 'Total healthcare at Age 67 should be $12,000 Medicare for 2 persons');

  console.log(`✓ Test 18: Pre-Medicare ACA (Obamacare) Silver Plan passed (Age 63: $${yrAge63.totalMedicare.toLocaleString()} ACA, Age 65: $${yrAge65.totalMedicare.toLocaleString()} Bridge, Age 67: $${yrAge67.totalMedicare.toLocaleString()} Medicare).`);
}

// Test 19: MAGI-Based ACA (Obamacare) Silver Subsidies (Medicaid <138% FPL, PTC Sweet Spot 138%-400% FPL, Cliff >400% FPL)
{
  const TaxRules = require('../src/taxRules.js');

  // 1. Direct TaxRules.calculateAcaSubsidy unit checks (MFJ 2026 FPL = $21,150)
  // Case A: $0 MAGI (< 138% FPL = $29,187) -> Medicaid eligible ($0 net, full $26,400 subsidy)
  const subMedicaid = TaxRules.calculateAcaSubsidy({ magi: 0, grossAcaPremium: 26400, filingStatus: 'mfj' });
  assert.strictEqual(subMedicaid.isMedicaidEligible, true, '$0 MAGI should be Medicaid eligible (<138% FPL)');
  assert.strictEqual(subMedicaid.netAcaCost, 0, 'Medicaid eligible net ACA cost should be $0');
  assert.strictEqual(subMedicaid.subsidyAmount, 26400, 'Full premium subsidized under Medicaid');

  // Case B: $45,000 MAGI (~213% FPL -> ~4.5% of MAGI ≈ $2,030/yr out-of-pocket, saving ~$24,370/yr)
  const subSweetSpot = TaxRules.calculateAcaSubsidy({ magi: 45000, grossAcaPremium: 26400, filingStatus: 'mfj' });
  assert.strictEqual(subSweetSpot.isMedicaidEligible, false);
  assert.strictEqual(subSweetSpot.isAcaCliffTriggered, false);
  assert.ok(subSweetSpot.netAcaCost > 1500 && subSweetSpot.netAcaCost < 2800, 'At $45k MAGI, net ACA cost should be ~$2k/yr');
  assert.ok(subSweetSpot.subsidyAmount > 23000, 'At $45k MAGI, ACA subsidy should save > $23,000/yr');

  // Case C: $130,000 MAGI (> 400% FPL = $84,600) -> 400% FPL cliff ($0 subsidy, full $26,400 paid)
  const subCliff = TaxRules.calculateAcaSubsidy({ magi: 130000, grossAcaPremium: 26400, filingStatus: 'mfj' });
  assert.strictEqual(subCliff.isAcaCliffTriggered, true, '$130k MAGI must trigger 400% FPL subsidy cliff');
  assert.strictEqual(subCliff.subsidyAmount, 0, 'Above 400% FPL cliff should receive $0 subsidy');
  assert.strictEqual(subCliff.netAcaCost, 26400, 'Above 400% FPL cliff must pay full unsubsidized Silver premium');

  // 2. Integration in decumulation: Age 63 living on Cash ($0 MAGI -> Medicaid $0) vs Age 65 with $130k Roth conversion (Cliff -> $0 subsidy for spouse)
  const simSub = Calculator.projectRetirementDecumulation({
    currentAge: 63,
    retireAge: 63,
    spouseAge: 61,
    withdrawalAge401k: 67,
    projectionHorizonYears: 6,
    current401k: 2000000,
    currentCash: 400000,
    currentEquity: 200000,
    currentFixedIncome: 50000,
    currentRothIra: 100000,
    monthlyExpense: 6000,
    expenseInflationRate: 0.0,
    acaSilverMonthly: 1100,
    enableAcaSubsidy: true,
    medicarePartB: 250,
    medicarePartD: 50,
    medigap: 200,
    taxFilingStatus: 'mfj',
    rothConversionStrategy: 'fill_12',
    rothConversionStartAge: 65,
    rothConversionEndAge: 73
  });

  const row63 = simSub.ledger.find(r => r.age === 63);
  const row65 = simSub.ledger.find(r => r.age === 65);
  assert.strictEqual(row63.isMedicaidEligible, true, 'Age 63 with $0 MAGI should be Medicaid eligible');
  assert.strictEqual(row63.acaCost, 0, 'Age 63 net ACA cost should be $0');
  assert.strictEqual(row63.acaSubsidy, 26400, 'Age 63 should record $26,400 ACA subsidy saved');
  assert.strictEqual(row65.isAcaCliffTriggered, true, 'Age 65 with $130,150 fill_12 Roth conversion should trigger 400% FPL cliff for spouse ACA');
  assert.strictEqual(row65.acaSubsidy, 0, 'Age 65 cliff year should have $0 ACA subsidy');
  assert.ok(simSub.totalLifetimeAcaSubsidy > 50000, 'Lifetime ACA subsidies saved across Ages 63-64 should exceed $50,000');

  console.log(`✓ Test 19: MAGI-Based ACA Subsidies passed ($45k MAGI net: $${Math.round(subSweetSpot.netAcaCost).toLocaleString()}/yr, Lifetime Subsidy Saved: $${simSub.totalLifetimeAcaSubsidy.toLocaleString()}).`);
}

// Test 20: Independent Growth Rates for Fixed Income, Cash, and 401(k)/Equity
{
  const acc = Calculator.projectAccumulation({
    currentAge: 62,
    retireAge: 63, // 1 year accumulation
    current401k: 1000000,
    currentRothIra: 100000,
    currentEquity: 100000,
    currentFixedIncome: 100000,
    currentCash: 100000,
    growthRatePreRetire: 12.0,
    growthRateFixedIncome: 4.0,
    growthRateCash: 3.5
  });

  assert.strictEqual(acc.atRetirement.k401, 1120000, '401(k) should grow at 12.0% pre-retire');
  assert.strictEqual(acc.atRetirement.fixedIncome, 104000, 'Fixed Income should grow independently at 4.0% (not 7.2%)');
  assert.strictEqual(acc.atRetirement.cash, 103500, 'Cash should grow independently at 3.5% (not 2.0%)');

  const dec = Calculator.projectRetirementDecumulation({
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 2,
    current401k: 1000000,
    currentRothIra: 100000,
    currentEquity: 100000,
    currentFixedIncome: 100000,
    currentCash: 100000,
    growthRatePostRetire: 6.0,
    growthRateFixedIncome: 4.5,
    growthRateCash: 3.0,
    residenceState: 'NONE', // 0% state tax; $7.5k interest < $33.2k fed std deduction -> $0 tax to isolate pure compounding
    monthlyExpense: 0,
    ss65: 0,
    ss67: 0,
    medicarePartA: 0,
    medicarePartB: 0,
    medicarePartC: 0,
    medicarePartD: 0,
    medigap: 0,
    withdrawalMode: 'expense_driven',
    rothConversionStrategy: 'none'
  });

  assert.strictEqual(dec.ledger[0].endK401, 1060000, 'Post-retire 401(k) should grow at 6.0%');
  assert.strictEqual(dec.ledger[0].endFixedIncome, 104500, 'Post-retire Fixed Income should grow independently at 4.5%');
  assert.strictEqual(dec.ledger[0].endCash, 103000, 'Post-retire Cash should grow independently at 3.0%');

  console.log('✓ Test 20: Independent Growth Rates for 401(k), Fixed Income, and Cash passed.');
}

// Test 21: Annual Retirement Travel Expense (Inflation & Travel End Age Cutoff)
{
  const baseTravelInputs = {
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 65,
    projectionHorizonYears: 20,
    current401k: 2000000,
    currentCash: 200000,
    currentEquity: 200000,
    currentFixedIncome: 100000,
    currentRothIra: 100000,
    monthlyExpense: 5000,
    expenseInflationRate: 0.025,
    ss65: 3000,
    ss67: 3500,
    ssClaimAge: 65,
    medicarePartA: 0,
    medicarePartB: 0,
    medicarePartC: 0,
    medicarePartD: 0,
    medigap: 0
  };

  const noTravel = Calculator.projectRetirementDecumulation({ ...baseTravelInputs, annualTravelExpense: 0 });
  const withTravel = Calculator.projectRetirementDecumulation({ ...baseTravelInputs, annualTravelExpense: 15000, travelEndAge: 75 });

  const row65 = withTravel.ledger.find(r => r.age === 65);
  const row75 = withTravel.ledger.find(r => r.age === 75);
  const row76 = withTravel.ledger.find(r => r.age === 76);

  assert.strictEqual(row65.annualTravelExpense, 15000, 'Yr 0 (Age 65) travel expense should be $15,000');
  assert.strictEqual(row75.annualTravelExpense, Math.round(15000 * Math.pow(1.025, 10)), 'Age 75 travel expense should compound at 2.5% inflation');
  assert.strictEqual(row76.annualTravelExpense, 0, 'Age 76 travel expense must be $0 after travelEndAge (75)');
  assert.strictEqual(row65.totalAnnualNeed, row65.annualLivingExpense + row65.annualTravelExpense + row65.totalMedicare, 'totalAnnualNeed must include annualTravelExpense');
  assert.ok(withTravel.totalLifetimeExpenses > noTravel.totalLifetimeExpenses + 180000, 'Lifetime expenses must reflect inflated travel budget');

  console.log(`✓ Test 21: Annual Retirement Travel Expense passed (Age 65: $${row65.annualTravelExpense.toLocaleString()}, Age 75: $${row75.annualTravelExpense.toLocaleString()}, Age 76: $0).`);
}

// Test 22: Fixed Income & Cash Interest Taxed as Ordinary Income (Federal + State + MAGI)
{
  const TaxRules = require('../src/taxRules.js');

  // 1. Direct TaxRules check: $50,000 taxable interest in NJ MFJ (Age 65, Std Ded $33,200 -> $16,800 fed taxable @ 10% = $1,680; NJ tax on $50k = $805)
  const intTax = TaxRules.calculateYearlyTaxes({
    taxableInterest: 50000,
    residenceState: 'NJ',
    filingStatus: 'mfj',
    age: 65,
    spouseAge: 65
  });
  assert.strictEqual(intTax.taxableOrdinaryIncome, 16800, 'Taxable interest above MFJ std deduction must be taxed as ordinary income');
  assert.strictEqual(intTax.fedOrdinaryTax, 1680, 'Federal tax on $16,800 ordinary interest income should be $1,680');
  assert.strictEqual(intTax.stateTax, 805, 'NJ state tax on $50k interest should be $805 (no pension exclusion)');

  // 2. Decumulation check: High Fixed Income ($1M @ 5% = $50k) + Cash ($1M @ 3% = $30k) = $80k/yr taxable interest -> produces taxes > $0
  const intDec = Calculator.projectRetirementDecumulation({
    currentAge: 65,
    retireAge: 65,
    withdrawalAge401k: 70,
    projectionHorizonYears: 3,
    current401k: 0,
    currentRothIra: 0,
    currentEquity: 0,
    currentFixedIncome: 1000000,
    currentCash: 1000000,
    growthRateFixedIncome: 5.0,
    growthRateCash: 3.0,
    residenceState: 'NJ',
    taxFilingStatus: 'mfj',
    monthlyExpense: 0,
    ss65: 0,
    ss67: 0,
    medicarePartA: 0,
    medicarePartB: 0,
    medicarePartC: 0,
    medicarePartD: 0,
    medigap: 0,
    rothConversionStrategy: 'none'
  });

  assert.strictEqual(intDec.ledger[0].taxableInterest, 80000, 'Yr 0 taxableInterest should equal $50k fixed + $30k cash = $80,000');
  assert.ok(intDec.ledger[0].totalTaxes > 6000, 'Yr 0 totalTaxes must tax the $80,000 fixed + cash interest');

  console.log(`✓ Test 22: Fixed Income & Cash Interest Taxation passed ($80k interest -> $${intDec.ledger[0].totalTaxes.toLocaleString()} Fed+NJ tax).`);
}

// Test 23: Pre-Retirement Ledger Rows (Yr -N .. Yr -1) Seamlessly Hand Off to Yr 0 (Retirement Age)
{
  const preRes = Calculator.projectRetirementDecumulation({
    ...BASELINE_TEST_CONFIG,
    currentAge: 62,
    retireAge: 65,
    employmentIncomeAnnual: 300000,
    employmentGrowthRate: 3.0,
    employmentEndAge: 65,
    employmentTaxRate: 0.0,
    annualContribution401k: 35000
  }, 'tax_optimized');

  assert.strictEqual(preRes.preRetirementLedger.length, 3, 'Should produce 3 pre-retirement rows for Ages 62, 63, 64');
  assert.strictEqual(preRes.preRetirementLedger[0].yearIndex, -3, 'First pre-retirement row should be Yr -3');
  assert.strictEqual(preRes.preRetirementLedger[0].age, 62, 'First pre-retirement row should be Age 62');
  assert.strictEqual(preRes.preRetirementLedger[0].isPreRetirement, true);
  assert.strictEqual(preRes.preRetirementLedger[0].employmentIncome, 300000, 'Yr -3 should show $300k employment income');
  assert.strictEqual(preRes.preRetirementLedger[0].contribution401k, 35000, 'Yr -3 should show $35k 401(k) contribution');
  assert.ok(preRes.preRetirementLedger[0].totalTaxes > 50000, 'Yr -3 should include Federal + State + FICA taxes');
  assert.strictEqual(preRes.preRetirementLedger[2].yearIndex, -1, 'Last pre-retirement row should be Yr -1 (Age 64)');
  assert.ok(Math.abs(preRes.preRetirementLedger[2].endTotalBalance - preRes.ledger[0].startBalance) <= 2, 'Last pre-retirement End Balance must match Yr 0 Start Balance');

  console.log(`✓ Test 23: Pre-Retirement Ledger Rows passed (Yr -3..Yr -1 -> Yr 0 Start: $${preRes.ledger[0].startBalance.toLocaleString()}).`);
}

console.log('--- All Calculator Unit Tests Passed Successfully! ---');







