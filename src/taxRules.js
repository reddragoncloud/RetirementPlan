/**
 * Universal Tax Rules & IRS Schedules Module
 * Supports annual federal tax brackets, standard deductions, capital gains,
 * and statutory Social Security provisional income taxation rules.
 * 
 * To update tax rules for a new year, simply add/edit the tax year entry in TAX_YEAR_DATA.
 */

(function (root, factory) {
  if (typeof exports === 'object' && typeof module !== 'undefined') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else {
    root.TaxRules = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {

  const DEFAULT_TAX_YEAR = '2026';

  /**
   * Annual IRS Tax Schedules
   */
  const TAX_YEAR_DATA = {
    '2026': {
      label: '2026 Tax Year (IRS Projected / Current Law)',
      
      // Standard deductions
      standardDeduction: {
        mfj: 30000,
        single: 15000,
        additionalAge65Plus: 1600 // Per qualifying spouse/individual age 65+
      },

      // Statutory Social Security Provisional Income Thresholds (IRC § 86)
      // Note: Congress established these statutory amounts without annual inflation indexation.
      socialSecurity: {
        mfj: {
          tier1Threshold: 32000,
          tier2Threshold: 44000,
          tier1Rate: 0.50,
          tier1Cap: 6000,
          tier2Rate: 0.85,
          maxTaxableRate: 0.85
        },
        single: {
          tier1Threshold: 25000,
          tier2Threshold: 34000,
          tier1Rate: 0.50,
          tier1Cap: 4500,
          tier2Rate: 0.85,
          maxTaxableRate: 0.85
        }
      },

      // Ordinary Income Federal Tax Brackets
      ordinaryBrackets: {
        mfj: [
          { rate: 0.10, min: 0, max: 23850 },
          { rate: 0.12, min: 23850, max: 96950 },
          { rate: 0.22, min: 96950, max: 206700 },
          { rate: 0.24, min: 206700, max: 394600 },
          { rate: 0.32, min: 394600, max: 501050 },
          { rate: 0.35, min: 501050, max: 751600 },
          { rate: 0.37, min: 751600, max: Infinity }
        ],
        single: [
          { rate: 0.10, min: 0, max: 11925 },
          { rate: 0.12, min: 11925, max: 48475 },
          { rate: 0.22, min: 48475, max: 103350 },
          { rate: 0.24, min: 103350, max: 197300 },
          { rate: 0.32, min: 197300, max: 250525 },
          { rate: 0.35, min: 250525, max: 626350 },
          { rate: 0.37, min: 626350, max: Infinity }
        ]
      },

      // Long Term Capital Gains (LTCG) Brackets
      capitalGainsBrackets: {
        mfj: [
          { rate: 0.00, min: 0, max: 96700 },
          { rate: 0.15, min: 96700, max: 600050 },
          { rate: 0.20, min: 600050, max: Infinity }
        ],
        single: [
          { rate: 0.00, min: 0, max: 48350 },
          { rate: 0.15, min: 48350, max: 533400 },
          { rate: 0.20, min: 533400, max: Infinity }
        ]
      },

      // Upper limit for target moderate bracket (e.g. top of 12% bracket)
      moderateBracketCeiling: {
        mfj: 96950,
        single: 48475
      }
    },

    '2025': {
      label: '2025 Tax Year (IRS Official)',
      standardDeduction: {
        mfj: 29200,
        single: 14600,
        additionalAge65Plus: 1550
      },
      socialSecurity: {
        mfj: {
          tier1Threshold: 32000,
          tier2Threshold: 44000,
          tier1Rate: 0.50,
          tier1Cap: 6000,
          tier2Rate: 0.85,
          maxTaxableRate: 0.85
        },
        single: {
          tier1Threshold: 25000,
          tier2Threshold: 34000,
          tier1Rate: 0.50,
          tier1Cap: 4500,
          tier2Rate: 0.85,
          maxTaxableRate: 0.85
        }
      },
      ordinaryBrackets: {
        mfj: [
          { rate: 0.10, min: 0, max: 23200 },
          { rate: 0.12, min: 23200, max: 94300 },
          { rate: 0.22, min: 94300, max: 201050 },
          { rate: 0.24, min: 201050, max: 383900 },
          { rate: 0.32, min: 383900, max: 487450 },
          { rate: 0.35, min: 487450, max: 731200 },
          { rate: 0.37, min: 731200, max: Infinity }
        ],
        single: [
          { rate: 0.10, min: 0, max: 11600 },
          { rate: 0.12, min: 11600, max: 47150 },
          { rate: 0.22, min: 47150, max: 100525 },
          { rate: 0.24, min: 100525, max: 191950 },
          { rate: 0.32, min: 191950, max: 243725 },
          { rate: 0.35, min: 243725, max: 609350 },
          { rate: 0.37, min: 609350, max: Infinity }
        ]
      },
      capitalGainsBrackets: {
        mfj: [
          { rate: 0.00, min: 0, max: 94050 },
          { rate: 0.15, min: 94050, max: 583750 },
          { rate: 0.20, min: 583750, max: Infinity }
        ],
        single: [
          { rate: 0.00, min: 0, max: 47025 },
          { rate: 0.15, min: 47025, max: 518900 },
          { rate: 0.20, min: 518900, max: Infinity }
        ]
      },
      moderateBracketCeiling: {
        mfj: 94300,
        single: 47150
      }
    }
  };

  /**
   * Get tax data structure for a given year (falls back to DEFAULT_TAX_YEAR if not found)
   */
  function getTaxYearData(year = DEFAULT_TAX_YEAR) {
    const key = String(year);
    return TAX_YEAR_DATA[key] || TAX_YEAR_DATA[DEFAULT_TAX_YEAR];
  }

  /**
   * Calculate taxable Social Security benefits based on IRS provisional income rules.
   *
   * @param {number} ssGross Annual Social Security benefit received
   * @param {number} otherTaxableIncome 401(k) draws, taxable interest, taxable portion of capital gains
   * @param {string} filingStatus 'mfj' (Married Filing Jointly) | 'single'
   * @param {string|number} taxYear e.g. '2026'
   * @returns {number} Taxable portion of Social Security benefit
   */
  function calculateTaxableSocialSecurity(ssGross, otherTaxableIncome = 0, filingStatus = 'mfj', taxYear = DEFAULT_TAX_YEAR) {
    if (ssGross <= 0) return 0;
    const data = getTaxYearData(taxYear);
    const status = (filingStatus === 'single') ? 'single' : 'mfj';
    const rules = data.socialSecurity[status];

    const combinedIncome = (otherTaxableIncome || 0) + 0.5 * ssGross;

    if (combinedIncome <= rules.tier1Threshold) {
      return 0;
    }

    if (combinedIncome <= rules.tier2Threshold) {
      return Math.min(
        rules.tier1Rate * ssGross,
        rules.tier1Rate * (combinedIncome - rules.tier1Threshold)
      );
    }

    // Above Tier 2
    const tier1Part = Math.min(rules.tier1Cap, rules.tier1Rate * ssGross);
    const tier2Part = rules.tier2Rate * (combinedIncome - rules.tier2Threshold);
    return Math.min(rules.maxTaxableRate * ssGross, tier1Part + tier2Part);
  }

  /**
   * Get Standard Deduction including age 65+ additions
   *
   * @param {string} filingStatus 'mfj' | 'single'
   * @param {number} age1 Age of primary filer
   * @param {number} age2 Age of secondary spouse (optional, for MFJ)
   * @param {string|number} taxYear e.g. '2026'
   * @returns {number} Total standard deduction
   */
  function getStandardDeduction(filingStatus = 'mfj', age1 = 65, age2 = 65, taxYear = DEFAULT_TAX_YEAR) {
    const data = getTaxYearData(taxYear);
    const isMfj = filingStatus !== 'single';
    let base = isMfj ? data.standardDeduction.mfj : data.standardDeduction.single;
    const bonus = data.standardDeduction.additionalAge65Plus;

    if (age1 >= 65) base += bonus;
    if (isMfj && age2 >= 65) base += bonus;

    return base;
  }

  /**
   * Calculate progressive federal income tax from ordinary taxable income brackets
   *
   * @param {number} taxableOrdinaryIncome 
   * @param {string} filingStatus 'mfj' | 'single'
   * @param {string|number} taxYear e.g. '2026'
   * @returns {number} Total progressive federal tax
   */
  function calculateFederalBracketTax(taxableOrdinaryIncome, filingStatus = 'mfj', taxYear = DEFAULT_TAX_YEAR) {
    if (taxableOrdinaryIncome <= 0) return 0;
    const data = getTaxYearData(taxYear);
    const status = (filingStatus === 'single') ? 'single' : 'mfj';
    const brackets = data.ordinaryBrackets[status];

    let tax = 0;
    for (const b of brackets) {
      if (taxableOrdinaryIncome > b.min) {
        const taxableInBracket = Math.min(taxableOrdinaryIncome, b.max) - b.min;
        tax += taxableInBracket * b.rate;
      } else {
        break;
      }
    }
    return tax;
  }

  /**
   * Calculate long-term capital gains tax stacked on top of ordinary taxable income
   *
   * @param {number} capitalGains 
   * @param {number} taxableOrdinaryIncome 
   * @param {string} filingStatus 'mfj' | 'single'
   * @param {string|number} taxYear e.g. '2026'
   * @returns {number} Capital gains tax amount
   */
  function calculateCapitalGainsTax(capitalGains, taxableOrdinaryIncome = 0, filingStatus = 'mfj', taxYear = DEFAULT_TAX_YEAR) {
    if (capitalGains <= 0) return 0;
    const data = getTaxYearData(taxYear);
    const status = (filingStatus === 'single') ? 'single' : 'mfj';
    const brackets = data.capitalGainsBrackets[status];

    let tax = 0;
    let remainingGain = capitalGains;
    let currentIncomeFloor = taxableOrdinaryIncome;

    for (const b of brackets) {
      if (remainingGain <= 0) break;
      if (currentIncomeFloor < b.max) {
        const spanInBracket = b.max - currentIncomeFloor;
        const gainInBracket = Math.min(remainingGain, spanInBracket);
        tax += gainInBracket * b.rate;
        remainingGain -= gainInBracket;
        currentIncomeFloor += gainInBracket;
      }
    }
    return tax;
  }

  /**
   * State-Specific Retirement Tax Engine
   * - NJ (Default): 100% Social Security exemption, Retirement Income Exclusion ($100k MFJ age 62+), NJ progressive brackets.
   * - NONE: 0% state tax (FL, TX, WA, NV, TN, AK, SD, WY).
   * - PA: 0% tax on 401(k), IRA, pension, Social Security; 3.07% on capital gains.
   * - NY: 0% tax on Social Security; $20,000 pension/401(k) exclusion for age 59.5+; progressive brackets.
   * - CA: 0% tax on Social Security; progressive tax on 401(k) and capital gains.
   * - CUSTOM: Custom flat state tax percentage.
   *
   * @param {Object} params
   * @returns {Object} State tax breakdown and calculations
   */
  function calculateStateTax(params = {}) {
    const state = String(params.residenceState || params.state || 'NJ').toUpperCase();
    const filingStatus = params.filingStatus || 'mfj';
    const age = params.age || 65;
    const draw401k = Math.max(0, params.draw401k || 0);
    const otherInvestmentIncome = Math.max(0, params.otherInvestmentIncome || 0);
    const employmentIncome = Math.max(0, params.employmentIncome || 0);
    const taxableInterest = Math.max(0, params.taxableInterest || 0);
    const extraOrdinaryIncome = otherInvestmentIncome + employmentIncome + taxableInterest;
    const drawEquity = Math.max(0, params.drawEquity || 0);
    const embeddedCapitalGain = drawEquity * 0.5;
    const customRateRaw = params.customStateRate !== undefined ? params.customStateRate : (params.stateTaxRate || 0);
    const customStateRate = customRateRaw > 1 ? customRateRaw / 100 : customRateRaw;

    if (state === 'NONE' || state === 'FL' || state === 'TX' || state === 'WA' || state === 'NV' || state === 'TN') {
      return {
        stateTax: 0,
        stateName: 'No Income Tax State (FL/TX/WA/etc.)',
        exclusion: 0,
        taxableStateIncome: 0
      };
    }

    if (state === 'PA') {
      const taxable = embeddedCapitalGain + extraOrdinaryIncome;
      const tax = taxable * 0.0307;
      return {
        stateTax: tax,
        stateName: 'PA - Pennsylvania',
        exclusion: draw401k,
        taxableStateIncome: taxable
      };
    }

    if (state === 'NY') {
      const isEligible = age >= 59.5;
      const exclusion = isEligible ? Math.min(draw401k, 20000) : 0;
      const taxable = Math.max(0, draw401k - exclusion) + extraOrdinaryIncome + embeddedCapitalGain;
      const tax = taxable * 0.055;
      return {
        stateTax: tax,
        stateName: 'NY - New York',
        exclusion,
        taxableStateIncome: taxable
      };
    }

    if (state === 'CA') {
      const taxable = draw401k + extraOrdinaryIncome + embeddedCapitalGain;
      const tax = taxable * 0.06;
      return {
        stateTax: tax,
        stateName: 'CA - California',
        exclusion: 0,
        taxableStateIncome: taxable
      };
    }

    if (state === 'CUSTOM') {
      const taxable = draw401k + extraOrdinaryIncome + embeddedCapitalGain;
      const tax = taxable * customStateRate;
      return {
        stateTax: tax,
        stateName: 'Custom State Rate',
        exclusion: 0,
        taxableStateIncome: taxable
      };
    }

    // Default: 'NJ' (New Jersey)
    // 1. Social Security is 100% EXEMPT in NJ.
    // 2. NJ Pension & Retirement Income Exclusion (Age 62+):
    const njGrossIncome = draw401k + extraOrdinaryIncome + embeddedCapitalGain;
    let njExclusion = 0;
    const isMfj = filingStatus !== 'single';

    if (age >= 62) {
      if (njGrossIncome <= 100000) {
        // 100% exclusion up to $100k (MFJ) or $75k (Single)
        const maxExcl = isMfj ? 100000 : 75000;
        njExclusion = Math.min(draw401k, maxExcl);
      } else if (njGrossIncome <= 125000) {
        // 50% exclusion tier
        const maxExcl = isMfj ? 50000 : 37500;
        njExclusion = Math.min(draw401k, maxExcl);
      } else if (njGrossIncome <= 150000) {
        // 25% exclusion tier
        const maxExcl = isMfj ? 25000 : 18750;
        njExclusion = Math.min(draw401k, maxExcl);
      } else {
        njExclusion = 0;
      }
    }

    const taxable401k = Math.max(0, draw401k - njExclusion);
    const taxableNJ = taxable401k + extraOrdinaryIncome + embeddedCapitalGain;

    let njTax = 0;
    if (isMfj) {
      const njBracketsMFJ = [
        { rate: 0.014, min: 0, max: 20000 },
        { rate: 0.0175, min: 20000, max: 50000 },
        { rate: 0.0245, min: 50000, max: 70000 },
        { rate: 0.035, min: 70000, max: 80000 },
        { rate: 0.05525, min: 80000, max: 150000 },
        { rate: 0.0637, min: 150000, max: 500000 },
        { rate: 0.0897, min: 500000, max: Infinity }
      ];
      for (const b of njBracketsMFJ) {
        if (taxableNJ > b.min) {
          const chunk = Math.min(taxableNJ, b.max) - b.min;
          njTax += chunk * b.rate;
        } else break;
      }
    } else {
      const njBracketsSingle = [
        { rate: 0.014, min: 0, max: 20000 },
        { rate: 0.0175, min: 20000, max: 35000 },
        { rate: 0.035, min: 35000, max: 40000 },
        { rate: 0.05525, min: 40000, max: 75000 },
        { rate: 0.0637, min: 75000, max: 500000 },
        { rate: 0.0897, min: 500000, max: Infinity }
      ];
      for (const b of njBracketsSingle) {
        if (taxableNJ > b.min) {
          const chunk = Math.min(taxableNJ, b.max) - b.min;
          njTax += chunk * b.rate;
        } else break;
      }
    }

    return {
      stateTax: njTax,
      stateName: 'NJ - New Jersey',
      exclusion: njExclusion,
      taxableStateIncome: taxableNJ
    };
  }

  /**
   * Comprehensive Annual Tax Computation Engine
   * Combines IRS Social Security formulas, standard deduction, progressive federal ordinary brackets,
   * capital gains brackets, and state income taxes (e.g. NJ).
   *
   * @param {Object} params
   * @returns {Object} Detailed annual tax breakdown
   */
  function calculateYearlyTaxes(params = {}) {
    const draw401k = Math.max(0, params.draw401k || 0);
    const rothConversion = Math.max(0, params.rothConversion || 0);
    const otherInvestmentIncome = Math.max(0, params.otherInvestmentIncome || 0);
    const employmentIncome = Math.max(0, params.employmentIncome || 0);
    const taxableInterest = Math.max(0, params.taxableInterest || 0);
    const ssGross = Math.max(0, params.ssGross || 0);
    const drawEquity = Math.max(0, params.drawEquity || 0);
    const filingStatus = params.filingStatus || 'mfj';
    const age = params.age || 65;
    const spouseAge = params.spouseAge || age;
    const taxYear = params.taxYear || DEFAULT_TAX_YEAR;

    // 1. Embedded capital gain from taxable equity draw (~50% gain, 50% principal)
    const embeddedCapitalGain = drawEquity * 0.5;

    // 2. Taxable portion of Social Security (Federal IRC § 86)
    const totalTaxable401k = draw401k + rothConversion;
    const otherTaxableIncome = totalTaxable401k + otherInvestmentIncome + employmentIncome + taxableInterest + embeddedCapitalGain;
    const taxableSS = calculateTaxableSocialSecurity(ssGross, otherTaxableIncome, filingStatus, taxYear);

    // 3. Gross Ordinary Income and Standard Deduction
    const grossOrdinaryIncome = totalTaxable401k + otherInvestmentIncome + employmentIncome + taxableInterest + taxableSS;
    const stdDeduction = getStandardDeduction(filingStatus, age, spouseAge, taxYear);
    const taxableOrdinaryIncome = Math.max(0, grossOrdinaryIncome - stdDeduction);

    // 4. Federal Ordinary Income Tax (Progressive Brackets)
    const fedOrdinaryTax = calculateFederalBracketTax(taxableOrdinaryIncome, filingStatus, taxYear);

    // 5. Federal Capital Gains Tax (Stacked on ordinary income) & FICA on earned wages
    const fedCapGainsTax = calculateCapitalGainsTax(embeddedCapitalGain, taxableOrdinaryIncome, filingStatus, taxYear);
    const grossWagesForFica = Math.max(employmentIncome, params.grossEmploymentWages || 0);
    const ssWageCap = 176100; // 2026 projected OASDI Social Security wage base
    const addlMedicareThreshold = filingStatus === 'single' ? 200000 : 250000;
    const ficaTax = grossWagesForFica > 0
      ? (Math.min(grossWagesForFica, ssWageCap) * 0.062)
        + (grossWagesForFica * 0.0145)
        + (Math.max(0, grossWagesForFica - addlMedicareThreshold) * 0.009)
      : 0;
    const totalFederalTax = fedOrdinaryTax + fedCapGainsTax + ficaTax;

    // 6. State Income Tax (Computed via State-Specific Rules, e.g. NJ)
    const stateResult = calculateStateTax({
      residenceState: params.residenceState || params.state || 'NJ',
      filingStatus,
      age,
      draw401k: totalTaxable401k,
      otherInvestmentIncome,
      employmentIncome,
      taxableInterest,
      ssGross,
      drawEquity,
      customStateRate: params.customStateRate !== undefined ? params.customStateRate : params.stateTaxRate
    });
    const stateTax = stateResult.stateTax;

    // 7. IRMAA Surcharge Analysis
    const magi = grossOrdinaryIncome + embeddedCapitalGain;
    const irmaaInfo = calculateIrmaaSurcharge(magi, filingStatus, taxYear);

    // 8. Total Combined Tax (Taxes + FICA)
    const totalTax = totalFederalTax + stateTax;

    const totalCashInflows = draw401k + otherInvestmentIncome + employmentIncome + taxableInterest + ssGross + drawEquity;
    const effectiveTaxRate = totalCashInflows > 0 ? (totalTax / totalCashInflows) : 0;

    return {
      draw401k,
      rothConversion,
      otherInvestmentIncome,
      employmentIncome,
      taxableInterest,
      ficaTax,
      totalTaxable401k,
      ssGross,
      drawEquity,
      embeddedCapitalGain,
      taxableSS,
      grossOrdinaryIncome,
      magi,
      stdDeduction,
      taxableOrdinaryIncome,
      fedOrdinaryTax,
      fedCapGainsTax,
      totalFederalTax,
      stateTax,
      stateExclusion: stateResult.exclusion,
      stateTaxableIncome: stateResult.taxableStateIncome,
      stateName: stateResult.stateName,
      totalTax,
      effectiveTaxRate,
      irmaaTier: irmaaInfo.tier,
      irmaaAnnualSurcharge: irmaaInfo.annualTotalSurcharge,
      irmaaMonthlyPerPerson: irmaaInfo.monthlyPerPerson,
      isIrmaaTriggered: irmaaInfo.isIrmaaTriggered,
      tier0Threshold: irmaaInfo.tier0Threshold
    };
  }

  /**
   * Official Medicare IRMAA Surcharge Schedules (2026 Projected)
   * Applied per individual/spouse when MAGI crosses income tiers.
   */
  const IRMAA_SCHEDULES = {
    '2026': {
      mfj: [
        { tier: 0, min: 0, max: 206000, partBSurchargeMonthly: 0, partDSurchargeMonthly: 0 },
        { tier: 1, min: 206000, max: 258000, partBSurchargeMonthly: 70.00, partDSurchargeMonthly: 13.70 },
        { tier: 2, min: 258000, max: 322000, partBSurchargeMonthly: 175.00, partDSurchargeMonthly: 35.00 },
        { tier: 3, min: 322000, max: 386000, partBSurchargeMonthly: 280.00, partDSurchargeMonthly: 56.00 },
        { tier: 4, min: 386000, max: 750000, partBSurchargeMonthly: 385.00, partDSurchargeMonthly: 78.00 },
        { tier: 5, min: 750000, max: Infinity, partBSurchargeMonthly: 420.00, partDSurchargeMonthly: 85.00 }
      ],
      single: [
        { tier: 0, min: 0, max: 103000, partBSurchargeMonthly: 0, partDSurchargeMonthly: 0 },
        { tier: 1, min: 103000, max: 129000, partBSurchargeMonthly: 70.00, partDSurchargeMonthly: 13.70 },
        { tier: 2, min: 129000, max: 161000, partBSurchargeMonthly: 175.00, partDSurchargeMonthly: 35.00 },
        { tier: 3, min: 161000, max: 193000, partBSurchargeMonthly: 280.00, partDSurchargeMonthly: 56.00 },
        { tier: 4, min: 193000, max: 500000, partBSurchargeMonthly: 385.00, partDSurchargeMonthly: 78.00 },
        { tier: 5, min: 500000, max: Infinity, partBSurchargeMonthly: 420.00, partDSurchargeMonthly: 85.00 }
      ]
    }
  };

  /**
   * Calculate Medicare IRMAA Surcharges based on MAGI and filing status
   *
   * @param {number} magi Modified Adjusted Gross Income
   * @param {string} filingStatus 'mfj' | 'single'
   * @param {string|number} taxYear
   * @returns {Object} IRMAA tier, monthly surcharge, annual total surcharge
   */
  function calculateIrmaaSurcharge(magi, filingStatus = 'mfj', taxYear = DEFAULT_TAX_YEAR) {
    const yearData = IRMAA_SCHEDULES[taxYear] || IRMAA_SCHEDULES[DEFAULT_TAX_YEAR];
    const isMfj = filingStatus !== 'single';
    const tiers = isMfj ? yearData.mfj : yearData.single;
    const numCovered = isMfj ? 2 : 1; // Both spouses for MFJ

    let activeTier = tiers[0];
    for (const t of tiers) {
      if (magi > t.min) {
        activeTier = t;
      } else {
        break;
      }
    }

    const monthlyPerPerson = activeTier.partBSurchargeMonthly + activeTier.partDSurchargeMonthly;
    const annualTotal = monthlyPerPerson * 12 * numCovered;

    return {
      tier: activeTier.tier,
      tierMax: activeTier.max,
      isIrmaaTriggered: activeTier.tier > 0,
      monthlyPerPerson,
      annualTotalSurcharge: annualTotal,
      tier0Threshold: tiers[0].max
    };
  }

  /**
   * Calculate ACA (Obamacare) Silver Plan Premium Tax Credit (Subsidy) based on MAGI & FPL.
   *
   * 2026 Federal Poverty Level (FPL) base:
   * - Single (1 person): $15,650
   * - MFJ (2 persons):   $21,150
   *
   * Rules modeled:
   * - < 138% FPL: Medicaid eligible ($0 out-of-pocket in Medicaid expansion states like NJ)
   * - 138% - 400% FPL: Out-of-pocket capped at 0% - 8.5% of MAGI; government pays remainder
   * - > 400% FPL: 400% FPL subsidy cliff ($0 subsidy; full unsubsidized Silver premium)
   *
   * @param {Object} params
   * @returns {Object} Net ACA cost, subsidy saved, FPL %, and status flags
   */
  function calculateAcaSubsidy(params = {}) {
    const grossAcaPremium = Math.max(0, params.grossAcaPremium || 0);
    if (grossAcaPremium <= 0) {
      return {
        grossAcaPremium: 0,
        subsidyAmount: 0,
        netAcaCost: 0,
        fplThreshold: 0,
        fplPct: 0,
        applicablePct: 0,
        isMedicaidEligible: false,
        isAcaCliffTriggered: false
      };
    }

    const magi = Math.max(0, params.magi || 0);
    const filingStatus = params.filingStatus || 'mfj';
    const inflationFactor = Math.max(1.0, params.inflationFactor || 1.0);
    const baseFpl = filingStatus === 'single' ? 15650 : 21150;
    const fplThreshold = baseFpl * inflationFactor;
    const fplPct = fplThreshold > 0 ? (magi / fplThreshold) * 100 : 0;

    // Below 138% FPL: Medicaid eligible in expansion states (e.g. NJ FamilyCare)
    if (fplPct < 138) {
      return {
        grossAcaPremium,
        subsidyAmount: grossAcaPremium,
        netAcaCost: 0,
        fplThreshold,
        fplPct,
        applicablePct: 0,
        isMedicaidEligible: true,
        isAcaCliffTriggered: false
      };
    }

    // Above 400% FPL: Subsidy cliff ($0 Premium Tax Credit)
    if (fplPct > 400) {
      return {
        grossAcaPremium,
        subsidyAmount: 0,
        netAcaCost: grossAcaPremium,
        fplThreshold,
        fplPct,
        applicablePct: 1,
        isMedicaidEligible: false,
        isAcaCliffTriggered: true
      };
    }

    // 138% - 400% FPL: Piecewise linear applicable percentage of MAGI (0% -> 8.5%)
    let applicablePct = 0.085;
    if (fplPct <= 150) {
      applicablePct = 0.02 * ((fplPct - 138) / (150 - 138));
    } else if (fplPct <= 200) {
      applicablePct = 0.02 + 0.02 * ((fplPct - 150) / 50);
    } else if (fplPct <= 250) {
      applicablePct = 0.04 + 0.02 * ((fplPct - 200) / 50);
    } else if (fplPct <= 300) {
      applicablePct = 0.06 + 0.02 * ((fplPct - 250) / 50);
    } else {
      applicablePct = 0.08 + 0.005 * ((fplPct - 300) / 100);
    }

    const maxAnnualContribution = magi * applicablePct;
    const netAcaCost = Math.min(grossAcaPremium, Math.max(0, maxAnnualContribution));
    const subsidyAmount = Math.max(0, grossAcaPremium - netAcaCost);

    return {
      grossAcaPremium,
      subsidyAmount,
      netAcaCost,
      fplThreshold,
      fplPct,
      applicablePct,
      isMedicaidEligible: false,
      isAcaCliffTriggered: false
    };
  }

  /**
   * IRS Uniform Lifetime Table for Required Minimum Distributions (RMDs) - SECURE 2.0 (Age 73+)
   */
  const RMD_TABLE = {
    73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1,
    80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2,
    87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1,
    94: 9.5,  95: 8.9,  96: 8.4,  97: 7.8,  98: 7.3,  99: 6.8, 100: 6.4
  };

  /**
   * Get RMD divisor for an age (returns 0 if under 73)
   */
  function getRMDDivisor(age) {
    if (age < 73) return 0;
    if (RMD_TABLE[age]) return RMD_TABLE[age];
    return age > 100 ? 6.0 : 26.5;
  }

  /**
   * Compute the optimal Gross Income ceiling for a Roth Conversion strategy
   *
   * @param {Object} params
   * @returns {number} Target gross income ceiling
   */
  function getRothConversionCeiling(params = {}) {
    const strategy = params.strategy || 'fill_12';
    const filingStatus = params.filingStatus || 'mfj';
    const age = params.age || 65;
    const spouseAge = params.spouseAge || age;
    const taxYear = params.taxYear || DEFAULT_TAX_YEAR;
    const enforceIrmaaCap = params.enforceIrmaaCap !== false;

    const stdDeduction = getStandardDeduction(filingStatus, age, spouseAge, taxYear);
    const data = getTaxYearData(taxYear);
    const status = filingStatus === 'single' ? 'single' : 'mfj';
    const brackets = data.ordinaryBrackets[status];
    const irmaaInfo = calculateIrmaaSurcharge(0, filingStatus, taxYear);
    const irmaaCap = irmaaInfo.tier0Threshold; // $206,000 MFJ / $103,000 Single

    let ceiling = 0;
    if (strategy === 'fill_10') {
      // Top of 10% bracket + Standard Deduction
      ceiling = stdDeduction + brackets[0].max;
    } else if (strategy === 'fill_12') {
      // Top of 12% bracket + Standard Deduction (~$130k MFJ)
      ceiling = stdDeduction + brackets[1].max;
    } else if (strategy === 'fill_22') {
      // Top of 22% bracket + Standard Deduction (~$239k MFJ)
      ceiling = stdDeduction + brackets[2].max;
    } else if (strategy === 'custom') {
      ceiling = params.customCeiling || (stdDeduction + brackets[1].max);
    } else {
      // 'none'
      ceiling = 0;
    }

    if (enforceIrmaaCap && ceiling > irmaaCap) {
      ceiling = irmaaCap - 100; // Cap safely just below IRMAA Tier 1 threshold
    }

    return ceiling;
  }

  /**
   * Get target 401(k) draw ceiling for lower bracket optimization
   *
   * @param {string} filingStatus 'mfj' | 'single'
   * @param {string|number} taxYear e.g. '2026'
   * @returns {number} Target gross income threshold
   */
  function getModerate401kBracketTarget(filingStatus = 'mfj', taxYear = DEFAULT_TAX_YEAR) {
    const data = getTaxYearData(taxYear);
    const status = (filingStatus === 'single') ? 'single' : 'mfj';
    return data.moderateBracketCeiling[status];
  }

  return {
    DEFAULT_TAX_YEAR,
    TAX_YEAR_DATA,
    IRMAA_SCHEDULES,
    getTaxYearData,
    calculateTaxableSocialSecurity,
    getStandardDeduction,
    calculateFederalBracketTax,
    calculateCapitalGainsTax,
    calculateStateTax,
    calculateIrmaaSurcharge,
    calculateAcaSubsidy,
    getRMDDivisor,
    getRothConversionCeiling,
    calculateYearlyTaxes,
    getModerate401kBracketTarget
  };

}));
