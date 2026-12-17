/**
 * Retirement Financial Calculation Engine
 * Handles pre-retirement accumulation and 25+ year post-retirement decumulation projections.
 */

// Universal module support (Node.js & Browser)
(function (root, factory) {
  if (typeof exports === 'object' && typeof module !== 'undefined') {
    let taxRulesMod = null;
    try {
      taxRulesMod = require('./taxRules.js');
    } catch (e) {}
    module.exports = factory(taxRulesMod);
  } else if (typeof define === 'function' && define.amd) {
    define(['./taxRules'], factory);
  } else {
    root.RetirementCalculator = factory(root.TaxRules);
  }
}(typeof self !== 'undefined' ? self : this, function (TaxRulesModule) {

  /**
   * Helper: safe number parsing supporting comma formatted strings
   */
  function toNum(val, defaultVal = 0) {
    if (typeof val === 'string') {
      val = val.replace(/,/g, '').trim();
    }
    const n = parseFloat(val);
    return isNaN(n) ? defaultVal : n;
  }

  /**
   * Calculate Social Security annual benefit at a given age, based on baseline values at 65 and 67,
   * adjusted for claim age (62 - 70) and compounding COLA from current age to projection age.
   *
   * @param {number} currentAge 
   * @param {number} projectionAge 
   * @param {number} claimAge 
   * @param {number} ss65Annual 
   * @param {number} ss67Annual 
   * @param {number} ssColaRate Decimal (e.g. 0.025 for 2.5%)
   * @returns {number} Annual Social Security received at projectionAge
   */
  function calculateSocialSecurity(currentAge, projectionAge, claimAge, ss65Annual, ss67Annual, ssColaRate) {
    if (projectionAge < claimAge) {
      return 0; // Not claiming yet
    }

    let baseBenefitAtClaim = 0;
    if (claimAge === 67) {
      baseBenefitAtClaim = ss67Annual;
    } else if (claimAge === 65) {
      baseBenefitAtClaim = ss65Annual;
    } else if (claimAge < 67) {
      const perYearSlope65_67 = (ss67Annual - ss65Annual) / 2;
      baseBenefitAtClaim = ss67Annual - (67 - claimAge) * perYearSlope65_67;
    } else {
      const delayedFactor = 1 + (claimAge - 67) * 0.08;
      baseBenefitAtClaim = ss67Annual * delayedFactor;
    }

    if (baseBenefitAtClaim < 0) baseBenefitAtClaim = 0;

    let cola = toNum(ssColaRate, 0.025);
    if (cola > 1) cola /= 100;

    const yearsOfCola = Math.max(0, projectionAge - currentAge);
    const colaMultiplier = Math.pow(1 + cola, yearsOfCola);

    return baseBenefitAtClaim * colaMultiplier;
  }

  /**
   * Calculate taxable portion of Social Security benefits under IRS provisional income rules.
   * Provisional Income (Combined Income) = Non-SS Taxable Income + 50% of Social Security Gross
   *
   * Thresholds for Married Filing Jointly (MFJ):
   *   - Combined Income <= $32,000: 0% taxable
   *   - $32,000 < Combined Income <= $44,000: up to 50% taxable
   *   - Combined Income > $44,000: up to 85% taxable
   *
   * Thresholds for Single / Individual:
   *   - Combined Income <= $25,000: 0% taxable
   *   - $25,000 < Combined Income <= $34,000: up to 50% taxable
   *   - Combined Income > $34,000: up to 85% taxable
   *
   * @param {number} ssGross Annual Social Security received
   * @param {number} otherTaxableIncome 401(k) withdrawals, taxable interest & capital gains
   * @param {string} filingStatus 'mfj' | 'single' (defaults to 'mfj')
   * @returns {number} Taxable portion of Social Security benefits
   */
  function calculateTaxableSocialSecurity(ssGross, otherTaxableIncome = 0, filingStatus = 'mfj', taxYear = '2026') {
    if (TaxRulesModule && typeof TaxRulesModule.calculateTaxableSocialSecurity === 'function') {
      return TaxRulesModule.calculateTaxableSocialSecurity(ssGross, otherTaxableIncome, filingStatus, taxYear);
    }

    if (ssGross <= 0) return 0;
    const combinedIncome = (otherTaxableIncome || 0) + 0.5 * ssGross;

    if (filingStatus === 'single') {
      if (combinedIncome <= 25000) return 0;
      if (combinedIncome <= 34000) {
        return Math.min(0.50 * ssGross, 0.50 * (combinedIncome - 25000));
      }
      const tier1 = Math.min(4500, 0.50 * ssGross);
      const tier2 = 0.85 * (combinedIncome - 34000);
      return Math.min(0.85 * ssGross, tier1 + tier2);
    } else {
      // Default: 'mfj' (Married Filing Jointly)
      if (combinedIncome <= 32000) return 0;
      if (combinedIncome <= 44000) {
        return Math.min(0.50 * ssGross, 0.50 * (combinedIncome - 32000));
      }
      const tier1 = Math.min(6000, 0.50 * ssGross);
      const tier2 = 0.85 * (combinedIncome - 44000);
      return Math.min(0.85 * ssGross, tier1 + tier2);
    }
  }

  /**
   * Project accumulation phase from current age to retirement age.
   *
   * @param {Object} inputs
   * @returns {Object} Account balances at retirement age and accumulation trajectory
   */
  function projectAccumulation(inputs) {
    const currentAge = Math.round(toNum(inputs.currentAge, 45));
    const retireAge = Math.round(toNum(inputs.retireAge || (currentAge + toNum(inputs.yearToRetire, 20)), 65));
    const yearsToRetire = Math.max(0, retireAge - currentAge);

    let growthPre = toNum(inputs.growthRatePreRetire, 0.07);
    if (growthPre > 1) growthPre /= 100;
    let fixedReturn = inputs.growthRateFixedIncome !== undefined
      ? toNum(inputs.growthRateFixedIncome, Math.max(0.03, growthPre * 0.6))
      : Math.max(0.03, growthPre * 0.6);
    if (fixedReturn > 1) fixedReturn /= 100;
    let cashReturn = inputs.growthRateCash !== undefined
      ? toNum(inputs.growthRateCash, Math.min(growthPre, 0.02))
      : Math.min(growthPre, 0.02);
    if (cashReturn > 1) cashReturn /= 100;
    const annualContribution401k = toNum(inputs.annualContribution401k, 0);
    const annualContributionRoth = toNum(inputs.annualContributionRoth, 0);
    const annualContributionEquity = toNum(inputs.annualContributionEquity, 0);
    const annualContributionFixed = toNum(inputs.annualContributionFixed, 0);
    const annualContributionCash = toNum(inputs.annualContributionCash, 0);

    // Employment / Pre-Retirement Income (net after-tax surplus over living expenses flows into Cash Account)
    const empIncomeAnnual = Math.max(0, toNum(inputs.employmentIncomeAnnual, 0));
    let empGrowth = toNum(inputs.employmentGrowthRate, 0.03);
    if (empGrowth > 1) empGrowth /= 100;
    const empEndAge = Math.round(toNum(inputs.employmentEndAge, retireAge));
    // 0 = Auto-calculate exact Federal + State + FICA taxes via TaxRules; > 0 = custom flat rate override
    let empTaxRate = toNum(inputs.employmentTaxRate, 0);
    if (empTaxRate > 1) empTaxRate /= 100;
    const residenceState = inputs.residenceState || inputs.state || 'NJ';
    let customStateRate = toNum(inputs.customStateRate !== undefined ? inputs.customStateRate : (inputs.stateTaxRate || 0.0), 0.0);
    const taxFilingStatus = inputs.taxFilingStatus || 'mfj';
    const spouseAgeBase = toNum(inputs.spouseAge !== undefined ? inputs.spouseAge : currentAge, currentAge);
    const preRetireAnnualExpBase = Math.max(0, toNum(inputs.monthlyExpense, 0)) * 12;
    let preRetireExpInflation = toNum(
      inputs.expenseInflationRate !== undefined
        ? inputs.expenseInflationRate
        : (inputs.inflationRate !== undefined ? inputs.inflationRate : inputs.ssColaRate),
      0.025
    );
    if (preRetireExpInflation > 1) preRetireExpInflation /= 100;

    // Other Investment / Rental Income (flows into Cash Account if active before retirement)
    const otherInvMonthly = Math.max(0, toNum(inputs.otherInvestmentIncomeMonthly, 0));
    let otherInvGrowth = toNum(inputs.otherInvestmentGrowthRate, 0.025);
    if (otherInvGrowth > 1) otherInvGrowth /= 100;
    const otherInvStartAge = Math.round(toNum(inputs.otherInvestmentStartAge, retireAge));
    const otherInvEndAge = Math.max(otherInvStartAge, Math.round(toNum(inputs.otherInvestmentEndAge, 100)));

    let k401 = toNum(inputs.current401k, 0);
    let roth = toNum(inputs.currentRothIra, 0);
    let equity = toNum(inputs.currentEquity, 0);
    let fixedIncome = toNum(inputs.currentFixedIncome, 0);
    let cash = Math.max(0, toNum(inputs.currentCash, 0));

    const trajectory = [];
    const preRetirementLedger = [];

    for (let yr = 0; yr <= yearsToRetire; yr++) {
      const age = currentAge + yr;
      const total = k401 + roth + equity + fixedIncome + cash;

      trajectory.push({
        yearIndex: yr,
        age: age,
        isRetirementYear: yr === yearsToRetire,
        k401: Math.round(k401),
        roth: Math.round(roth),
        equity: Math.round(equity),
        fixedIncome: Math.round(fixedIncome),
        cash: Math.round(cash),
        totalBalance: Math.round(total)
      });

      if (yr < yearsToRetire) {
        const startTotalYr = total;
        const startCashYr = cash;
        const startLiquidYr = cash + fixedIncome + equity + roth;
        let preRetireOtherInvCash = 0;
        if (otherInvMonthly > 0 && age >= otherInvStartAge && age <= otherInvEndAge) {
          preRetireOtherInvCash = (otherInvMonthly * 12) * Math.pow(1 + otherInvGrowth, yr);
        }

        let preRetireCashNetFlow = 0;
        let grossSalary = 0;
        let livingExpYr = 0;
        let preRetireTax = 0;
        let preRetireFedTax = 0;
        let preRetireStateTax = 0;
        let preRetireFicaTax = 0;
        let preRetireTaxableIncome = 0;
        const preRetireInterest = (Math.max(0, fixedIncome) * fixedReturn) + (Math.max(0, cash) * cashReturn);
        const active401kContrib = (age < empEndAge) ? annualContribution401k : 0;
        const isWorkingYr = empIncomeAnnual > 0 && age < empEndAge;
        const isStoppedWorkBeforeRetire = empIncomeAnnual > 0 && age >= empEndAge;

        if (isWorkingYr || isStoppedWorkBeforeRetire || preRetireOtherInvCash > 0) {
          grossSalary = isWorkingYr ? empIncomeAnnual * Math.pow(1 + empGrowth, yr) : 0;
          const taxableSalary = Math.max(0, grossSalary - active401kContrib);
          livingExpYr = (isWorkingYr || isStoppedWorkBeforeRetire)
            ? preRetireAnnualExpBase * Math.pow(1 + preRetireExpInflation, yr)
            : 0;

          if (empTaxRate > 0) {
            preRetireTaxableIncome = taxableSalary + preRetireOtherInvCash + preRetireInterest;
            preRetireTax = preRetireTaxableIncome * empTaxRate;
          } else if (TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function') {
            const preTaxObj = TaxRulesModule.calculateYearlyTaxes({
              draw401k: 0,
              rothConversion: 0,
              otherInvestmentIncome: preRetireOtherInvCash,
              employmentIncome: taxableSalary,
              grossEmploymentWages: grossSalary,
              taxableInterest: preRetireInterest,
              ssGross: 0,
              drawEquity: 0,
              residenceState,
              customStateRate,
              filingStatus: taxFilingStatus,
              age,
              spouseAge: spouseAgeBase + yr
            });
            preRetireTax = preTaxObj.totalTax || 0;
            preRetireFedTax = (preTaxObj.fedOrdinaryTax || 0) + (preTaxObj.fedCapGainsTax || 0);
            preRetireStateTax = preTaxObj.stateTax || 0;
            preRetireFicaTax = preTaxObj.ficaTax || 0;
            preRetireTaxableIncome = preTaxObj.taxableOrdinaryIncome || 0;
          } else {
            preRetireTaxableIncome = taxableSalary + preRetireOtherInvCash + preRetireInterest;
            preRetireTax = preRetireTaxableIncome * 0.25;
          }

          preRetireCashNetFlow = (taxableSalary + preRetireOtherInvCash) - preRetireTax - livingExpYr;
        }

        const growthK401Yr = k401 * growthPre;
        const growthRothYr = roth * growthPre;
        const growthEquityYr = equity * growthPre;
        const growthFixedYr = fixedIncome * fixedReturn;
        const growthCashYr = cash * cashReturn;

        k401 = k401 + growthK401Yr + active401kContrib;
        roth = roth + growthRothYr + annualContributionRoth;
        equity = equity + growthEquityYr + annualContributionEquity;
        fixedIncome = fixedIncome + growthFixedYr + annualContributionFixed;

        let drawFixedYr = 0;
        let drawEquityYr = 0;
        let drawRothYr = 0;
        let nextCash = cash + growthCashYr + annualContributionCash + preRetireCashNetFlow;
        // If stopping work before retireAge causes Cash to go negative, pull from liquid accounts (Fixed -> Equity -> Roth)
        if (nextCash < 0) {
          let gap = -nextCash;
          if (gap > 0 && fixedIncome > 0) {
            const d = Math.min(fixedIncome, gap);
            fixedIncome -= d;
            drawFixedYr = d;
            gap -= d;
          }
          if (gap > 0 && equity > 0) {
            const d = Math.min(equity, gap);
            equity -= d;
            drawEquityYr = d;
            gap -= d;
          }
          if (gap > 0 && roth > 0) {
            const d = Math.min(roth, gap);
            roth -= d;
            drawRothYr = d;
            gap -= d;
          }
          nextCash = 0;
        }
        const drawCashYr = preRetireCashNetFlow < 0 ? Math.min(startCashYr, Math.abs(preRetireCashNetFlow)) : 0;
        cash = nextCash;

        const endTotalYr = k401 + roth + equity + fixedIncome + cash;
        const surplusAnnualYr = Math.max(0, preRetireCashNetFlow);

        preRetirementLedger.push({
          isPreRetirement: true,
          yearIndex: yr - yearsToRetire,
          age,
          is401kEligible: false,
          startBalance: Math.round(startTotalYr),
          startCash: Math.round(startCashYr),
          startLiquidAssets: Math.round(startLiquidYr),
          annualLivingExpense: Math.round(livingExpYr),
          annualTravelExpense: 0,
          medicarePartA: 0,
          medicarePartB: 0,
          medicarePartC: 0,
          medicarePartD: 0,
          medigap: 0,
          acaGrossCost: 0,
          acaSubsidy: 0,
          acaCost: 0,
          acaFplPct: 0,
          isMedicaidEligible: false,
          isAcaCliffTriggered: false,
          acaCoveredCount: 0,
          medicareCoveredCount: 0,
          medicareOnlyTotal: 0,
          irmaaSurcharge: 0,
          irmaaTier: 0,
          isIrmaaTriggered: false,
          totalMedicare: 0,
          totalAnnualNeed: Math.round(livingExpYr),
          primarySS: 0,
          spouseSS: 0,
          socialSecurityGross: 0,
          employmentIncome: Math.round(grossSalary),
          otherInvestmentIncome: Math.round(preRetireOtherInvCash),
          contribution401k: Math.round(active401kContrib),
          draw401k: 0,
          plannedDraw401k: 0,
          rmdRequired: 0,
          isRmdElevated: false,
          rothConversion: 0,
          drawRoth: Math.round(drawRothYr),
          drawEquity: Math.round(drawEquityYr),
          drawFixed: Math.round(drawFixedYr),
          drawCash: Math.round(drawCashYr),
          totalDrawsGross: Math.round(drawRothYr + drawEquityYr + drawFixedYr + drawCashYr),
          taxableSS: 0,
          taxableInterest: Math.round(preRetireInterest),
          taxableIncome: Math.round(preRetireTaxableIncome),
          fedTax: Math.round(preRetireFedTax),
          stateTax: Math.round(preRetireStateTax),
          ficaTax: Math.round(preRetireFicaTax),
          totalTaxes: Math.round(preRetireTax),
          excessSavingsAnnual: Math.round(surplusAnnualYr),
          excessSavingsMonthly: Math.round(surplusAnnualYr / 12),
          cashGainsEarned: Math.round(growthCashYr),
          cashInflowTotal: Math.round(surplusAnnualYr + growthCashYr),
          availableCashBeforeDraw: Math.round(startLiquidYr + grossSalary + preRetireOtherInvCash),
          cashNetBeforeLiquidation: Math.round(startLiquidYr + preRetireCashNetFlow),
          isCashShortfall: false,
          cashShortfallAmount: 0,
          isCashNegative: false,
          cashDeficit: 0,
          cashNegativeReason: '',
          shortfall: 0,
          growthEarned: Math.round(growthK401Yr + growthRothYr + growthEquityYr + growthFixedYr + growthCashYr),
          endK401: Math.max(0, Math.round(k401)),
          endRoth: Math.max(0, Math.round(roth)),
          endLiquidRoth: Math.max(0, Math.round(roth)),
          endConvertedRoth: 0,
          endEquity: Math.max(0, Math.round(equity)),
          endFixedIncome: Math.max(0, Math.round(fixedIncome)),
          endCash: Math.max(0, Math.round(cash)),
          endCashWithRoth: Math.max(0, Math.round(cash + roth)),
          endLiquidAssets: Math.max(0, Math.round(cash + fixedIncome + equity + roth)),
          endTotalBalance: Math.max(0, Math.round(endTotalYr))
        });
      }
    }

    const atRetirement = trajectory[trajectory.length - 1];

    return {
      yearsToRetire,
      retireAge,
      trajectory,
      preRetirementLedger,
      atRetirement: {
        k401: atRetirement.k401,
        roth: atRetirement.roth,
        equity: atRetirement.equity,
        fixedIncome: atRetirement.fixedIncome,
        cash: atRetirement.cash,
        totalBalance: atRetirement.totalBalance
      }
    };
  }

  /**
   * Run 25+ year decumulation simulation after retirement.
   *
   * @param {Object} inputs 
   * @param {string} strategy 'sequential' | 'pro_rata' | 'tax_optimized'
   * @returns {Object} Yearly ledgers, balance trajectories, summary statistics
   */
  function projectRetirementDecumulation(inputs, strategy = 'sequential') {
    const currentAge = Math.round(toNum(inputs.currentAge, 45));
    const retireAge = Math.round(toNum(inputs.retireAge || (currentAge + toNum(inputs.yearToRetire, 20)), 65));
    const projectionHorizonYears = Math.max(25, Math.round(toNum(inputs.projectionHorizonYears, 25)));

    // 401(k) withdrawal start age (defaults to retirement age if omitted)
    const withdrawalAge401k = Math.round(toNum(inputs.withdrawalAge401k || inputs.retireAge || 65, 65));

    // Growth rates & inflation
    let growthPost = toNum(inputs.growthRatePostRetire, 0.05);
    if (growthPost > 1) growthPost /= 100;
    let growthPostFixed = inputs.growthRateFixedIncome !== undefined
      ? toNum(inputs.growthRateFixedIncome, Math.max(0.025, growthPost * 0.6))
      : Math.max(0.025, growthPost * 0.6);
    if (growthPostFixed > 1) growthPostFixed /= 100;
    let growthPostCash = inputs.growthRateCash !== undefined
      ? toNum(inputs.growthRateCash, Math.min(0.015, growthPost * 0.3))
      : Math.min(0.015, growthPost * 0.3);
    if (growthPostCash > 1) growthPostCash /= 100;
    
    let colaRate = toNum(inputs.ssColaRate, 0.025);
    if (colaRate > 1) colaRate /= 100;

    let expenseInflationRate = toNum(
      inputs.expenseInflationRate !== undefined
        ? inputs.expenseInflationRate
        : (inputs.inflationRate !== undefined ? inputs.inflationRate : inputs.ssColaRate),
      0.025
    );
    if (expenseInflationRate > 1) expenseInflationRate /= 100;

    const residenceState = inputs.residenceState || inputs.state || 'NJ';
    let customStateRate = toNum(inputs.customStateRate !== undefined ? inputs.customStateRate : (inputs.stateTaxRate || 0.0), 0.0);
    const taxFilingStatus = inputs.taxFilingStatus || 'mfj';
    const isMfj = taxFilingStatus === 'mfj';
    const medicarePersons = isMfj ? 2 : 1;

    // Social security inputs
    const ss65Annual = toNum(inputs.ss65, 0) * (inputs.ssIsMonthly !== false ? 12 : 1);
    const ss67Annual = toNum(inputs.ss67, 0) * (inputs.ssIsMonthly !== false ? 12 : 1);
    const ssClaimAge = Math.round(toNum(inputs.ssClaimAge, 67));

    // Spouse Social security inputs
    const spouseSSMode = inputs.spouseSSMode || (isMfj ? 'half_primary' : 'none');
    const spouseAge = toNum(inputs.spouseAge !== undefined ? inputs.spouseAge : inputs.currentAge, currentAge);
    const spouseClaimAge = Math.round(toNum(inputs.spouseClaimAge, 67));
    const spouseCustomMonthly = toNum(inputs.spouseCustomMonthly, 0);
    const spouseSS67Annual = (spouseSSMode === 'custom' && spouseCustomMonthly > 0)
      ? spouseCustomMonthly * 12
      : (ss67Annual * 0.5);
    const spouseSS65Annual = (spouseSSMode === 'custom' && spouseCustomMonthly > 0)
      ? spouseCustomMonthly * 12 * 0.867
      : (ss65Annual * 0.5);

    // Employment / Pre-Retirement Income (continues after retirement only if employmentEndAge > retireAge)
    const employmentIncomeAnnualBase = Math.max(0, toNum(inputs.employmentIncomeAnnual, 0));
    let employmentGrowthRate = toNum(inputs.employmentGrowthRate, 0.03);
    if (employmentGrowthRate > 1) employmentGrowthRate /= 100;
    const employmentEndAge = Math.round(toNum(inputs.employmentEndAge, retireAge));

    // Other Investment / Rental Income (Real Estate, Rentals, etc. — continues after retirement and adds to Cash Account)
    const otherInvestmentIncomeAnnualBase = Math.max(0, toNum(inputs.otherInvestmentIncomeMonthly, 0)) * 12;
    let otherInvestmentGrowthRate = toNum(inputs.otherInvestmentGrowthRate, 0.025);
    if (otherInvestmentGrowthRate > 1) otherInvestmentGrowthRate /= 100;
    const otherInvestmentStartAge = Math.round(toNum(inputs.otherInvestmentStartAge, retireAge));
    const otherInvestmentEndAge = Math.max(otherInvestmentStartAge, Math.round(toNum(inputs.otherInvestmentEndAge, 100)));

    // Healthcare inputs: ACA (Obamacare) Silver (< Age 65) & Medicare Parts A-D + Medigap (Age 65+) — per-person base rates
    const healthMultiplier = inputs.medicareIsMonthly !== false ? 12 : 1;
    const acaSilverPerPersonAnnualBase = Math.max(0, toNum(inputs.acaSilverMonthly, 0)) * healthMultiplier;
    const enableAcaSubsidy = Boolean(inputs.enableAcaSubsidy);
    const medicarePartAPerPersonBase = toNum(inputs.medicarePartA, 0) * healthMultiplier;
    const medicarePartBPerPersonBase = toNum(inputs.medicarePartB, 0) * healthMultiplier;
    const medicarePartCPerPersonBase = toNum(inputs.medicarePartC, 0) * healthMultiplier;
    const medicarePartDPerPersonBase = toNum(inputs.medicarePartD, 0) * healthMultiplier;
    const medigapPerPersonBase = toNum(inputs.medigap, 0) * healthMultiplier;

    // Living & Travel expenses
    const monthlyExpenseBase = toNum(inputs.monthlyExpense, 0);
    const annualLivingExpenseBase = monthlyExpenseBase * 12;
    const annualTravelExpenseBase = Math.max(0, toNum(inputs.annualTravelExpense, 0));
    const travelEndAge = Math.round(toNum(inputs.travelEndAge, 100));

    // 401(k) withdrawal rate parameter
    let withdrawalRate401k = toNum(inputs.withdrawalRate401k, 0.04);
    if (withdrawalRate401k > 1) withdrawalRate401k /= 100;
    const withdrawalMode = inputs.withdrawalMode || 'expense_driven';

    // Roth conversion parameters
    const rothConversionStrategy = inputs.rothConversionStrategy || 'none';
    const rothConversionStartAge = Math.round(toNum(inputs.rothConversionStartAge, retireAge));
    const rothConversionEndAge = Math.round(toNum(inputs.rothConversionEndAge, 73));
    const rothConversionCustomAmount = toNum(inputs.rothConversionCustomAmount, 0);
    const enforceIrmaaCap = inputs.enforceIrmaaCap !== false;

    // Get balances at retirement
    const rawStartingCashInput = toNum(inputs.currentCash, 0);
    const accumulation = projectAccumulation(inputs);
    let k401 = accumulation.atRetirement.k401;
    let roth = accumulation.atRetirement.roth;
    let convertedRoth = 0; // Tracks 401(k)->Roth conversions (excluded from Liquid Acct so conversions only reduce Liquid Acct by their tax cost)
    let equity = accumulation.atRetirement.equity;
    let fixedIncome = accumulation.atRetirement.fixedIncome;
    let cash = Math.max(0, accumulation.atRetirement.cash);

    const ledger = [];
    let depletedAge = null;
    let totalLifetimeTaxes = 0;
    let totalLifetimeExpenses = 0;
    let totalLifetimeSSReceived = 0;
    let totalLifetimeOtherIncome = 0;
    let totalLifetimeEmploymentIncome = 0;
    let totalLifetimeWithdrawn = 0;
    let totalLifetimeConverted = 0;
    let totalLifetimeExcessSavings = 0;
    let totalLifetimeCashGains = 0;
    let totalLifetimeAcaSubsidy = 0;

    // Cash Account negative balance tracking (never allowed to go negative; alerts if settings cause deficit)
    let firstNegativeCashAge = null;
    let maxCashDeficit = 0;
    let totalCashDeficit = 0;
    const negativeCashDetails = [];
    // Per-row tracking when available cash minus spending goes negative (even if later covered by selling investments)
    let firstCashShortfallAge = null;
    const cashShortfallDetails = [];
    if (rawStartingCashInput < 0) {
      const initDeficit = Math.abs(rawStartingCashInput);
      firstNegativeCashAge = currentAge;
      maxCashDeficit = initDeficit;
      totalCashDeficit = initDeficit;
      negativeCashDetails.push({
        yearIndex: -1,
        age: currentAge,
        deficit: Math.round(initDeficit),
        reason: 'Starting Cash Account balance was set below $0 (floored at $0)'
      });
    }

    for (let yr = 0; yr <= projectionHorizonYears; yr++) {
      const age = retireAge + yr;
      const yearsFromNow = (retireAge - currentAge) + yr;
      const startCash = cash;
      const startRoth = roth;
      const startLiquidRoth = Math.max(0, roth - convertedRoth);
      const startEquity = equity;
      const startFixed = fixedIncome;
      const startLiquidAssets = cash + startLiquidRoth + equity + fixedIncome;
      const startTotal = k401 + roth + equity + fixedIncome + cash;
      const is401kEligible = age >= withdrawalAge401k;

      // Expense inflation factor
      const expenseInflationFactor = Math.pow(1 + expenseInflationRate, yearsFromNow);
      const annualLivingExpense = annualLivingExpenseBase * expenseInflationFactor;
      const annualTravelExpense = (annualTravelExpenseBase > 0 && age <= travelEndAge)
        ? annualTravelExpenseBase * expenseInflationFactor
        : 0;

      // Healthcare: ACA (Obamacare) Silver for each person < Age 65; Medicare Parts A-D + Medigap for each person >= Age 65
      const spouseAgeInYrForHealth = isMfj ? (spouseAge + (retireAge - currentAge) + yr) : null;
      const primaryOnMedicare = age >= 65 ? 1 : 0;
      const spouseOnMedicare = (isMfj && spouseAgeInYrForHealth >= 65) ? 1 : 0;
      const medicareCoveredCount = primaryOnMedicare + spouseOnMedicare;
      const acaCoveredCount = medicarePersons - medicareCoveredCount;

      let acaCost = 0;
      let acaGrossCost = 0;
      if (acaCoveredCount > 0 && acaSilverPerPersonAnnualBase > 0) {
        acaGrossCost = acaSilverPerPersonAnnualBase * acaCoveredCount * expenseInflationFactor;
        acaCost = acaGrossCost;
      }

      let medicareBaseTotal = 0;
      let partA = 0;
      let partB = 0;
      let partC = 0;
      let partD = 0;
      let medigapAmt = 0;

      if (medicareCoveredCount > 0) {
        partA = medicarePartAPerPersonBase * medicareCoveredCount * expenseInflationFactor;
        partB = medicarePartBPerPersonBase * medicareCoveredCount * expenseInflationFactor;
        partC = medicarePartCPerPersonBase * medicareCoveredCount * expenseInflationFactor;
        partD = medicarePartDPerPersonBase * medicareCoveredCount * expenseInflationFactor;
        medigapAmt = medigapPerPersonBase * medicareCoveredCount * expenseInflationFactor;
        medicareBaseTotal = partA + partB + partC + partD + medigapAmt;
      }

      let annualMedicare = medicareBaseTotal + acaCost;
      let totalAnnualNeed = annualLivingExpense + annualTravelExpense + annualMedicare;
      totalLifetimeExpenses += totalAnnualNeed;

      // Primary Social Security received this year
      const primarySS = calculateSocialSecurity(
        currentAge,
        age,
        ssClaimAge,
        ss65Annual,
        ss67Annual,
        colaRate
      );

      // Spouse Social Security received this year
      let spouseSS = 0;
      if (spouseSSMode !== 'none') {
        const spouseAgeInYr = spouseAge + (retireAge - currentAge) + yr;
        if (spouseAgeInYr >= spouseClaimAge) {
          const effectiveClaimAge = Math.min(67, spouseClaimAge);
          spouseSS = calculateSocialSecurity(
            spouseAge,
            spouseAgeInYr,
            effectiveClaimAge,
            spouseSS65Annual,
            spouseSS67Annual,
            colaRate
          );
        }
      }

      const socialSecurityIncome = primarySS + spouseSS;
      totalLifetimeSSReceived += socialSecurityIncome;

      // Employment / Consulting Income received this year (active if age < employmentEndAge)
      let employmentIncome = 0;
      if (employmentIncomeAnnualBase > 0 && age < employmentEndAge) {
        employmentIncome = employmentIncomeAnnualBase * Math.pow(1 + employmentGrowthRate, yearsFromNow);
      }
      totalLifetimeEmploymentIncome += employmentIncome;

      // Other Investment / Rental Income received this year (adds directly to Cash Account)
      let otherInvestmentIncome = 0;
      if (otherInvestmentIncomeAnnualBase > 0 && age >= otherInvestmentStartAge && age <= otherInvestmentEndAge) {
        otherInvestmentIncome = otherInvestmentIncomeAnnualBase * Math.pow(1 + otherInvestmentGrowthRate, yearsFromNow);
      }
      totalLifetimeOtherIncome += otherInvestmentIncome;

      let draw401k = 0;
      let drawRoth = 0;
      let drawEquity = 0;
      let drawFixed = 0;
      let drawCash = 0;
      let rothConversion = 0;

      let remainingNetDeficit = 0;
      let excessSavings = 0;

      // Check RMD requirement (Age >= 73 under SECURE 2.0)
      let rmdRequired = 0;
      if (age >= 73 && k401 > 0 && TaxRulesModule && typeof TaxRulesModule.getRMDDivisor === 'function') {
        const divisor = TaxRulesModule.getRMDDivisor(age);
        if (divisor > 0) {
          rmdRequired = k401 / divisor;
        }
      }

      // Estimated marginal tax rate on 401(k) draws
      const marginalStateRate = (residenceState === 'NONE' || residenceState === 'FL' || residenceState === 'TX' || residenceState === 'PA') ? 0.0 : (residenceState === 'NJ' ? 0.02 : 0.05);
      const marginal401kTaxRate = 0.12 + marginalStateRate;
      const marginalEquityTaxRate = (0.5 * 0.15) + (0.5 * marginalStateRate);

      // If user specified fixed rate for 401(k) AND 401(k) start age reached
      let scheduled401kDraw = 0;
      if (withdrawalMode === 'fixed_rate' && is401kEligible) {
        const intendedGross401k = Math.max(rmdRequired, k401 * withdrawalRate401k);
        const actualGross401k = Math.min(k401, intendedGross401k);
        draw401k = actualGross401k;
        scheduled401kDraw = actualGross401k;
        k401 -= draw401k;

        const taxEst = TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function'
          ? TaxRulesModule.calculateYearlyTaxes({ draw401k, otherInvestmentIncome, employmentIncome, ssGross: socialSecurityIncome, drawEquity: 0, residenceState, customStateRate, filingStatus: taxFilingStatus, age, spouseAge: age })
          : { totalTax: ((draw401k + otherInvestmentIncome + employmentIncome) * 0.12) + (employmentIncome * 0.0765) + (calculateTaxableSocialSecurity(socialSecurityIncome, draw401k + otherInvestmentIncome + employmentIncome, taxFilingStatus) * 0.12) };

        const totalNetInflow = Math.max(0, (socialSecurityIncome + otherInvestmentIncome + employmentIncome + draw401k) - taxEst.totalTax);
        if (totalNetInflow > totalAnnualNeed) {
          excessSavings = totalNetInflow - totalAnnualNeed;
          remainingNetDeficit = 0;
        } else {
          remainingNetDeficit = totalAnnualNeed - totalNetInflow;
        }
      } else {
        // Expense-driven mode (or 401k not yet eligible)
        const baseTaxEst = TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function'
          ? TaxRulesModule.calculateYearlyTaxes({ draw401k: 0, otherInvestmentIncome, employmentIncome, ssGross: socialSecurityIncome, drawEquity: 0, residenceState, customStateRate, filingStatus: taxFilingStatus, age, spouseAge: age })
          : { totalTax: ((otherInvestmentIncome + employmentIncome) * 0.12) + (employmentIncome * 0.0765) + (calculateTaxableSocialSecurity(socialSecurityIncome, otherInvestmentIncome + employmentIncome, taxFilingStatus) * 0.10) };
        
        const netBaseIncome = Math.max(0, (socialSecurityIncome + otherInvestmentIncome + employmentIncome) - baseTaxEst.totalTax);

        if (netBaseIncome > totalAnnualNeed) {
          excessSavings = netBaseIncome - totalAnnualNeed;
          remainingNetDeficit = 0;
        } else {
          remainingNetDeficit = totalAnnualNeed - netBaseIncome;
        }
      }

      // Drawdown according to Strategy for remaining deficit
      if (remainingNetDeficit > 0) {
        if (strategy === 'sequential') {
          // 1. Cash
          if (remainingNetDeficit > 0 && cash > 0) {
            const draw = Math.min(cash, remainingNetDeficit);
            drawCash += draw;
            cash -= draw;
            remainingNetDeficit -= draw;
          }
          // 2. Fixed Income
          if (remainingNetDeficit > 0 && fixedIncome > 0) {
            const draw = Math.min(fixedIncome, remainingNetDeficit);
            drawFixed += draw;
            fixedIncome -= draw;
            remainingNetDeficit -= draw;
          }
          // 3. Taxable Equity
          if (remainingNetDeficit > 0 && equity > 0) {
            const neededGross = remainingNetDeficit / (1 - marginalEquityTaxRate);
            const draw = Math.min(equity, neededGross);
            const net = draw * (1 - marginalEquityTaxRate);

            drawEquity += draw;
            equity -= draw;
            remainingNetDeficit = Math.max(0, remainingNetDeficit - net);
          }
          // 4. 401(k) (only if age >= withdrawalAge401k)
          if (is401kEligible && remainingNetDeficit > 0 && k401 > 0) {
            const neededGross = remainingNetDeficit / (1 - marginal401kTaxRate);
            const draw = Math.min(k401, neededGross);
            const net = draw * (1 - marginal401kTaxRate);

            draw401k += draw;
            k401 -= draw;
            remainingNetDeficit = Math.max(0, remainingNetDeficit - net);
          }
          // 5. Roth IRA
          if (remainingNetDeficit > 0 && roth > 0) {
            const draw = Math.min(roth, remainingNetDeficit);
            drawRoth += draw;
            roth -= draw;
            remainingNetDeficit -= draw;
          }
        } else if (strategy === 'pro_rata') {
          const eligibleK401Factor = is401kEligible ? (k401 * (1 - marginal401kTaxRate)) : 0;
          const availableLiquid = (cash) + (fixedIncome) + (equity * (1 - marginalEquityTaxRate)) + eligibleK401Factor + (roth);
          if (availableLiquid > 0 && remainingNetDeficit > 0) {
            const fraction = Math.min(1.0, remainingNetDeficit / availableLiquid);

            const cDraw = cash * fraction;
            drawCash += cDraw;
            cash -= cDraw;

            const fDraw = fixedIncome * fraction;
            drawFixed += fDraw;
            fixedIncome -= fDraw;

            const eGross = equity * fraction;
            drawEquity += eGross;
            equity -= eGross;

            let kGross = 0;
            if (is401kEligible) {
              kGross = k401 * fraction;
              draw401k += kGross;
              k401 -= kGross;
            }

            const rDraw = roth * fraction;
            drawRoth += rDraw;
            roth -= rDraw;

            const totalNet = cDraw + fDraw + (eGross * (1 - marginalEquityTaxRate)) + (kGross * (1 - marginal401kTaxRate)) + rDraw;
            remainingNetDeficit = Math.max(0, remainingNetDeficit - totalNet);
          }
        } else {
          // Tax-bracket optimized
          const baseCeiling = (TaxRulesModule && typeof TaxRulesModule.getModerate401kBracketTarget === 'function')
            ? TaxRulesModule.getModerate401kBracketTarget(taxFilingStatus)
            : (taxFilingStatus === 'mfj' ? 65000 : 45000);
          const moderate401kTargetGross = baseCeiling * expenseInflationFactor;
          if (is401kEligible && remainingNetDeficit > 0 && k401 > 0) {
            const neededGross = Math.min(moderate401kTargetGross, remainingNetDeficit / (1 - marginal401kTaxRate));
            const draw = Math.min(k401, neededGross);
            const net = draw * (1 - marginal401kTaxRate);

            draw401k += draw;
            k401 -= draw;
            remainingNetDeficit = Math.max(0, remainingNetDeficit - net);
          }
          if (remainingNetDeficit > 0 && cash > 0) {
            const draw = Math.min(cash, remainingNetDeficit);
            drawCash += draw;
            cash -= draw;
            remainingNetDeficit -= draw;
          }
          if (remainingNetDeficit > 0 && fixedIncome > 0) {
            const draw = Math.min(fixedIncome, remainingNetDeficit);
            drawFixed += draw;
            fixedIncome -= draw;
            remainingNetDeficit -= draw;
          }
          if (remainingNetDeficit > 0 && roth > 0) {
            const draw = Math.min(roth, remainingNetDeficit);
            drawRoth += draw;
            roth -= draw;
            remainingNetDeficit -= draw;
          }
          if (remainingNetDeficit > 0 && equity > 0) {
            const neededGross = remainingNetDeficit / (1 - marginalEquityTaxRate);
            const draw = Math.min(equity, neededGross);
            const net = draw * (1 - marginalEquityTaxRate);
            drawEquity += draw;
            equity -= draw;
            remainingNetDeficit = Math.max(0, remainingNetDeficit - net);
          }
          if (is401kEligible && remainingNetDeficit > 0 && k401 > 0) {
            const neededGross = remainingNetDeficit / (1 - marginal401kTaxRate);
            const draw = Math.min(k401, neededGross);
            const net = draw * (1 - marginal401kTaxRate);
            draw401k += draw;
            k401 -= draw;
            remainingNetDeficit = Math.max(0, remainingNetDeficit - net);
          }
        }
      }

      // Enforce RMD if 401(k) draws were lower than required RMD at age >= 73
      const plannedDraw401k = draw401k;
      let isRmdElevated = false;
      let extraRmdDraw = 0;
      if (rmdRequired > draw401k && k401 > 0) {
        isRmdElevated = true;
        extraRmdDraw = Math.min(k401, rmdRequired - draw401k);
        draw401k += extraRmdDraw;
        k401 -= extraRmdDraw;
        // Unused after-tax RMD flows into the Cash Account during exact cash reconciliation below
      }

      // Taxable interest earned on Fixed Income & Cash Reserve balances this year
      const taxableInterestIncome = (Math.max(0, fixedIncome) * growthPostFixed) + (Math.max(0, cash) * growthPostCash);

      // Systemic Roth Conversion Optimization
      if (rothConversionStrategy !== 'none' && age >= rothConversionStartAge && age <= rothConversionEndAge && k401 > 0) {
        if (TaxRulesModule && typeof TaxRulesModule.getRothConversionCeiling === 'function') {
          const ceiling = TaxRulesModule.getRothConversionCeiling({
            strategy: rothConversionStrategy,
            filingStatus: taxFilingStatus,
            age,
            spouseAge: age,
            enforceIrmaaCap,
            customCeiling: rothConversionCustomAmount > 0 ? (draw401k + socialSecurityIncome + rothConversionCustomAmount) : null
          });

          const embeddedCapGain = drawEquity * 0.5;
          const initialTaxableSS = calculateTaxableSocialSecurity(socialSecurityIncome, draw401k + otherInvestmentIncome + employmentIncome + taxableInterestIncome + embeddedCapGain, taxFilingStatus);
          const currentOrdinaryIncome = draw401k + otherInvestmentIncome + employmentIncome + taxableInterestIncome + initialTaxableSS + embeddedCapGain;

          if (ceiling > currentOrdinaryIncome) {
            const conversionRoom = ceiling - currentOrdinaryIncome;
            const desiredConversion = (rothConversionStrategy === 'custom' && rothConversionCustomAmount > 0)
              ? Math.min(rothConversionCustomAmount, conversionRoom)
              : conversionRoom;
            
            rothConversion = Math.min(k401, Math.max(0, desiredConversion));
            k401 -= rothConversion;
            roth += rothConversion;
            convertedRoth += rothConversion;
          }
        }
      }

      const yearTaxObj = (TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function')
        ? TaxRulesModule.calculateYearlyTaxes({
            draw401k,
            rothConversion,
            otherInvestmentIncome,
            employmentIncome,
            taxableInterest: taxableInterestIncome,
            ssGross: socialSecurityIncome,
            drawEquity,
            residenceState,
            customStateRate,
            filingStatus: taxFilingStatus,
            age,
            spouseAge: age
          })
        : {
            totalTax: ((draw401k + rothConversion + otherInvestmentIncome + employmentIncome + taxableInterestIncome) * 0.12) + (employmentIncome * 0.0765) + (calculateTaxableSocialSecurity(socialSecurityIncome, draw401k + rothConversion + otherInvestmentIncome + employmentIncome + taxableInterestIncome, taxFilingStatus) * 0.12) + (drawEquity * 0.5 * 0.15) + ((draw401k + rothConversion + otherInvestmentIncome + employmentIncome + taxableInterestIncome + drawEquity * 0.5) * customStateRate),
            fedOrdinaryTax: ((draw401k + rothConversion + otherInvestmentIncome + employmentIncome + taxableInterestIncome) * 0.12),
            fedCapGainsTax: (drawEquity * 0.5 * 0.15),
            stateTax: (draw401k + rothConversion + otherInvestmentIncome + employmentIncome + taxableInterestIncome + drawEquity * 0.5) * customStateRate
          };

      let totalYearTaxes = yearTaxObj.totalTax;

      // Dynamic Medicare IRMAA Surcharge (Applies at age >= 65 when MAGI crosses IRMAA thresholds)
      let irmaaSurcharge = 0;
      let irmaaTier = 0;
      let isIrmaaTriggered = false;
      let irmaaMonthlyPerPerson = 0;

      if (age >= 65 && yearTaxObj && yearTaxObj.isIrmaaTriggered) {
        irmaaSurcharge = yearTaxObj.irmaaAnnualSurcharge || 0;
        irmaaTier = yearTaxObj.irmaaTier || 0;
        isIrmaaTriggered = true;
        irmaaMonthlyPerPerson = yearTaxObj.irmaaMonthlyPerPerson || 0;

        annualMedicare += irmaaSurcharge;
        totalAnnualNeed += irmaaSurcharge;
        totalLifetimeExpenses += irmaaSurcharge;
      }

      // Dynamic ACA (Obamacare) Silver Subsidy (Premium Tax Credit based on year's MAGI)
      let acaSubsidy = 0;
      let acaFplPct = 0;
      let isMedicaidEligible = false;
      let isAcaCliffTriggered = false;

      if (enableAcaSubsidy && acaCoveredCount > 0 && acaGrossCost > 0 && TaxRulesModule && typeof TaxRulesModule.calculateAcaSubsidy === 'function') {
        const acaMagi = (yearTaxObj && yearTaxObj.magi !== undefined)
          ? yearTaxObj.magi
          : (draw401k + rothConversion + otherInvestmentIncome + employmentIncome + socialSecurityIncome + drawEquity * 0.5);
        const subInfo = TaxRulesModule.calculateAcaSubsidy({
          magi: acaMagi,
          grossAcaPremium: acaGrossCost,
          filingStatus: taxFilingStatus,
          inflationFactor: expenseInflationFactor,
          acaCoveredCount
        });
        acaSubsidy = subInfo.subsidyAmount;
        acaCost = subInfo.netAcaCost;
        acaFplPct = subInfo.fplPct;
        isMedicaidEligible = subInfo.isMedicaidEligible;
        isAcaCliffTriggered = subInfo.isAcaCliffTriggered;

        if (acaSubsidy > 0) {
          annualMedicare = Math.max(0, annualMedicare - acaSubsidy);
          totalAnnualNeed = Math.max(0, totalAnnualNeed - acaSubsidy);
          totalLifetimeExpenses = Math.max(0, totalLifetimeExpenses - acaSubsidy);
          totalLifetimeAcaSubsidy += acaSubsidy;
        }
      }

      // =========================================================================
      // EXACT CASH ACCOUNT RECONCILIATION
      // All unused money (surplus income, extra RMD, tax over-withholding) flows
      // into the Cash Account. Cash Account is never allowed to go negative;
      // if settings cause a deficit after exhausting eligible funding sources,
      // cash is floored at $0 and a negative-cash alert is recorded.
      // Also track per-row "available cash minus spending" before selling other
      // investments so the user sees an alert on any row where cash runs short.
      // =========================================================================
      // Include all non-401(k) liquid assets (Cash + Fixed Income + Equity + Roth IRA) as available liquid pool
      const availableCashBeforeDraw = startLiquidAssets + socialSecurityIncome + otherInvestmentIncome + employmentIncome + scheduled401kDraw + extraRmdDraw;
      const totalSpendingForCashCheck = totalAnnualNeed + totalYearTaxes;
      const cashNetBeforeLiquidation = availableCashBeforeDraw - totalSpendingForCashCheck;
      const isCashShortfall = cashNetBeforeLiquidation < -0.5;
      const cashShortfallAmount = isCashShortfall ? Math.abs(cashNetBeforeLiquidation) : 0;

      const totalExternalCashInflows = socialSecurityIncome + otherInvestmentIncome + employmentIncome + draw401k + drawRoth + drawEquity + drawFixed;
      const totalCashOutflows = totalAnnualNeed + totalYearTaxes;
      let reconciledCash = startCash + totalExternalCashInflows - totalCashOutflows;

      // If tax/IRMAA/Roth-conversion outflows pushed Cash below $0, try to cover
      // from remaining eligible non-cash accounts before declaring a Cash deficit.
      if (reconciledCash < -0.5) {
        let cashGap = -reconciledCash;

        if (cashGap > 0 && fixedIncome > 0) {
          const draw = Math.min(fixedIncome, cashGap);
          drawFixed += draw;
          fixedIncome -= draw;
          reconciledCash += draw;
          cashGap = Math.max(0, -reconciledCash);
        }
        if (cashGap > 0 && roth > 0) {
          const draw = Math.min(roth, cashGap);
          drawRoth += draw;
          roth -= draw;
          reconciledCash += draw;
          cashGap = Math.max(0, -reconciledCash);
        }
        if (cashGap > 0 && equity > 0) {
          const neededGross = cashGap / (1 - marginalEquityTaxRate);
          const draw = Math.min(equity, neededGross);
          const estTax = draw * marginalEquityTaxRate;
          drawEquity += draw;
          equity -= draw;
          totalYearTaxes += estTax;
          reconciledCash += (draw - estTax);
          cashGap = Math.max(0, -reconciledCash);
        }
        if (is401kEligible && cashGap > 0 && k401 > 0) {
          const neededGross = cashGap / (1 - marginal401kTaxRate);
          const draw = Math.min(k401, neededGross);
          const estTax = draw * marginal401kTaxRate;
          draw401k += draw;
          k401 -= draw;
          totalYearTaxes += estTax;
          reconciledCash += (draw - estTax);
          cashGap = Math.max(0, -reconciledCash);
        }
      }

      let isCashNegative = false;
      let cashDeficit = 0;
      let cashNegativeReason = '';

      if (reconciledCash < -0.5) {
        isCashNegative = true;
        cashDeficit = Math.abs(reconciledCash);
        remainingNetDeficit = Math.max(remainingNetDeficit, cashDeficit);
        cash = 0; // Cash Account is never allowed to be negative

        if (!is401kEligible && k401 > 0) {
          cashNegativeReason = `Cash & liquid accounts exhausted before 401(k) unlock age (${withdrawalAge401k})`;
        } else if (rothConversion > 0) {
          cashNegativeReason = 'Outflows (expenses, Medicare & Roth conversion taxes) exceed available cash and eligible accounts';
        } else {
          cashNegativeReason = 'Annual expenses, Medicare & taxes exceed available cash and portfolio balances';
        }

        if (firstNegativeCashAge === null) {
          firstNegativeCashAge = age;
        }
        if (cashDeficit > maxCashDeficit) {
          maxCashDeficit = cashDeficit;
        }
        totalCashDeficit += cashDeficit;
        negativeCashDetails.push({
          yearIndex: yr,
          age,
          deficit: Math.round(cashDeficit),
          reason: cashNegativeReason
        });
      } else {
        cash = Math.max(0, reconciledCash);
      }

      if (isCashShortfall) {
        if (firstCashShortfallAge === null) {
          firstCashShortfallAge = age;
        }
        const investmentCoverage = Math.max(0, cashShortfallAmount - cashDeficit);
        cashShortfallDetails.push({
          yearIndex: yr,
          age,
          availableCash: Math.round(availableCashBeforeDraw),
          spending: Math.round(totalSpendingForCashCheck),
          shortfall: Math.round(cashShortfallAmount),
          coveredByInvestments: Math.round(investmentCoverage),
          unfundedDeficit: Math.round(cashDeficit)
        });
      }

      // Compute exact annual unused money deposited into Cash Account vs cash drawn
      const netCashChangeBeforeGrowth = cash - startCash;
      if (netCashChangeBeforeGrowth > 0) {
        excessSavings = netCashChangeBeforeGrowth;
        drawCash = 0;
      } else {
        excessSavings = 0;
        drawCash = Math.max(0, startCash - cash);
      }

      totalLifetimeExcessSavings += excessSavings;
      totalLifetimeConverted += rothConversion;

      const totalYearDrawsGross = draw401k + drawRoth + drawEquity + drawFixed + drawCash;
      totalLifetimeTaxes += totalYearTaxes;
      totalLifetimeWithdrawn += totalYearDrawsGross;

      // Asset compounding (all Cash Account gains stay in the Cash Account)
      const growthK401 = k401 * growthPost;
      const growthRoth = roth * growthPost;
      const growthEquity = equity * growthPost;
      const growthFixed = fixedIncome * growthPostFixed;
      const growthCash = cash * growthPostCash;

      k401 += growthK401;
      roth += growthRoth;
      convertedRoth = Math.min(roth, convertedRoth * (1 + growthPost));
      equity += growthEquity;
      fixedIncome += growthFixed;
      cash += growthCash;
      totalLifetimeCashGains += growthCash;

      const endLiquidRoth = Math.max(0, roth - convertedRoth);
      const endTotal = k401 + roth + equity + fixedIncome + cash;

      if (endTotal <= 0 && depletedAge === null) {
        depletedAge = age;
      }

      ledger.push({
        yearIndex: yr,
        age: age,
        is401kEligible,
        startBalance: Math.round(startTotal),
        startCash: Math.round(startCash),
        startRoth: Math.round(startRoth),
        startCashWithRoth: Math.round(startCash + startRoth),
        startLiquidAssets: Math.round(startLiquidAssets),
        annualLivingExpense: Math.round(annualLivingExpense),
        annualTravelExpense: Math.round(annualTravelExpense),
        medicarePartA: Math.round(partA),
        medicarePartB: Math.round(partB),
        medicarePartC: Math.round(partC),
        medicarePartD: Math.round(partD),
        medigap: Math.round(medigapAmt),
        acaGrossCost: Math.round(acaGrossCost),
        acaSubsidy: Math.round(acaSubsidy),
        acaCost: Math.round(acaCost),
        acaFplPct: Math.round(acaFplPct),
        isMedicaidEligible,
        isAcaCliffTriggered,
        acaCoveredCount,
        medicareCoveredCount,
        medicareOnlyTotal: Math.round(medicareBaseTotal + irmaaSurcharge),
        irmaaSurcharge: Math.round(irmaaSurcharge),
        irmaaTier,
        isIrmaaTriggered,
        irmaaMonthlyPerPerson: Math.round(irmaaMonthlyPerPerson * 100) / 100,
        totalMedicare: Math.round(annualMedicare),
        totalAnnualNeed: Math.round(totalAnnualNeed),
        primarySS: Math.round(primarySS),
        spouseSS: Math.round(spouseSS),
        socialSecurityGross: Math.round(socialSecurityIncome),
        employmentIncome: Math.round(employmentIncome),
        otherInvestmentIncome: Math.round(otherInvestmentIncome),
        draw401k: Math.round(draw401k),
        plannedDraw401k: Math.round(plannedDraw401k),
        rmdRequired: Math.round(rmdRequired),
        isRmdElevated,
        rothConversion: Math.round(rothConversion),
        drawRoth: Math.round(drawRoth),
        drawEquity: Math.round(drawEquity),
        drawFixed: Math.round(drawFixed),
        drawCash: Math.round(drawCash),
        totalDrawsGross: Math.round(totalYearDrawsGross),
        taxableSS: Math.round(yearTaxObj.taxableSS || 0),
        taxableInterest: Math.round(taxableInterestIncome),
        taxableIncome: Math.round(yearTaxObj.taxableOrdinaryIncome || 0),
        fedTax: Math.round((yearTaxObj.fedOrdinaryTax || 0) + (yearTaxObj.fedCapGainsTax || 0)),
        stateTax: Math.round(yearTaxObj.stateTax || 0),
        ficaTax: Math.round(yearTaxObj.ficaTax || 0),
        totalTaxes: Math.round(totalYearTaxes),
        excessSavingsAnnual: Math.round(excessSavings),
        excessSavingsMonthly: Math.round(excessSavings / 12),
        cashGainsEarned: Math.round(growthCash),
        cashInflowTotal: Math.round(excessSavings + growthCash),
        availableCashBeforeDraw: Math.round(availableCashBeforeDraw),
        cashNetBeforeLiquidation: Math.round(cashNetBeforeLiquidation),
        isCashShortfall,
        cashShortfallAmount: Math.round(cashShortfallAmount),
        isCashNegative,
        cashDeficit: Math.round(cashDeficit),
        cashNegativeReason,
        shortfall: Math.round(remainingNetDeficit),
        growthEarned: Math.round(growthK401 + growthRoth + growthEquity + growthFixed + growthCash),
        endK401: Math.max(0, Math.round(k401)),
        endRoth: Math.max(0, Math.round(roth)),
        endLiquidRoth: Math.max(0, Math.round(endLiquidRoth)),
        endConvertedRoth: Math.max(0, Math.round(convertedRoth)),
        endEquity: Math.max(0, Math.round(equity)),
        endFixedIncome: Math.max(0, Math.round(fixedIncome)),
        endCash: Math.max(0, Math.round(cash)),
        endCashWithRoth: Math.max(0, Math.round(cash + endLiquidRoth)),
        endLiquidAssets: Math.max(0, Math.round(cash + fixedIncome + equity + endLiquidRoth)),
        endTotalBalance: Math.max(0, Math.round(endTotal))
      });
    }

    const finalRecord = ledger[ledger.length - 1];

    return {
      strategy,
      retireAge,
      withdrawalAge401k,
      projectionHorizonYears,
      finalAge: retireAge + projectionHorizonYears,
      startNetWorthAtRetirement: accumulation.atRetirement.totalBalance,
      finalNetWorth: finalRecord.endTotalBalance,
      finalCashBalance: finalRecord.endCash,
      depletedAge,
      isSolvent: finalRecord.endTotalBalance > 0 && negativeCashDetails.length === 0,
      hasNegativeCash: negativeCashDetails.length > 0,
      firstNegativeCashAge,
      negativeCashYearsCount: negativeCashDetails.length,
      maxCashDeficit: Math.round(maxCashDeficit),
      totalCashDeficit: Math.round(totalCashDeficit),
      negativeCashDetails,
      hasCashShortfall: cashShortfallDetails.length > 0,
      firstCashShortfallAge,
      cashShortfallYearsCount: cashShortfallDetails.length,
      cashShortfallDetails,
      totalLifetimeExpenses: Math.round(totalLifetimeExpenses),
      totalLifetimeSSReceived: Math.round(totalLifetimeSSReceived),
      totalLifetimeEmploymentIncome: Math.round(totalLifetimeEmploymentIncome),
      totalLifetimeOtherIncome: Math.round(totalLifetimeOtherIncome),
      totalLifetimeTaxes: Math.round(totalLifetimeTaxes),
      totalLifetimeWithdrawn: Math.round(totalLifetimeWithdrawn),
      totalLifetimeConverted: Math.round(totalLifetimeConverted),
      totalLifetimeExcessSavings: Math.round(totalLifetimeExcessSavings),
      totalLifetimeCashGains: Math.round(totalLifetimeCashGains),
      totalLifetimeAcaSubsidy: Math.round(totalLifetimeAcaSubsidy),
      preRetirementLedger: accumulation.preRetirementLedger || [],
      ledger
    };
  }

  /**
   * Run and compare all 3 strategies side by side for recommendation
   */
  function compareStrategies(inputs) {
    const seq = projectRetirementDecumulation(inputs, 'sequential');
    const taxOpt = projectRetirementDecumulation(inputs, 'tax_optimized');
    const proRata = projectRetirementDecumulation(inputs, 'pro_rata');

    const results = [
      { name: 'Tax-Efficient Sequential', key: 'sequential', data: seq },
      { name: 'Tax Bracket Optimized', key: 'tax_optimized', data: taxOpt },
      { name: 'Pro-Rata Drawdown', key: 'pro_rata', data: proRata }
    ];

    results.sort((a, b) => b.data.finalNetWorth - a.data.finalNetWorth);

    return {
      bestStrategyKey: results[0].key,
      bestStrategyName: results[0].name,
      comparison: results
    };
  }

  /**
   * Compare baseline (No Roth Conversion) vs. Optimized Roth Conversion
   */
  function compareRothConversionImpact(inputs) {
    const baselineInputs = Object.assign({}, inputs, { rothConversionStrategy: 'none' });
    const baselineResult = projectRetirementDecumulation(baselineInputs, inputs.strategy);
    const optimizedResult = projectRetirementDecumulation(inputs, inputs.strategy);

    const baselineFinal = baselineResult.finalNetWorth;
    const optimizedFinal = optimizedResult.finalNetWorth;
    const netWorthGain = optimizedFinal - baselineFinal;
    const lifetimeTaxSaved = baselineResult.totalLifetimeTaxes - optimizedResult.totalLifetimeTaxes;

    let totalConverted = 0;
    optimizedResult.ledger.forEach(r => {
      totalConverted += (r.rothConversion || 0);
    });

    return {
      baselineResult,
      optimizedResult,
      baselineFinal,
      optimizedFinal,
      netWorthGain,
      lifetimeTaxSaved,
      totalConverted,
      isIrmaaSafe: true
    };
  }

  return {
    toNum,
    calculateSocialSecurity,
    calculateTaxableSocialSecurity,
    projectAccumulation,
    projectRetirementDecumulation,
    compareStrategies,
    compareRothConversionImpact,
    TaxRules: TaxRulesModule
  };
}));
