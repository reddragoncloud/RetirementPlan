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

    const growthPre = toNum(inputs.growthRatePreRetire, 0.07);
    const annualContribution401k = toNum(inputs.annualContribution401k, 0);
    const annualContributionRoth = toNum(inputs.annualContributionRoth, 0);
    const annualContributionEquity = toNum(inputs.annualContributionEquity, 0);
    const annualContributionFixed = toNum(inputs.annualContributionFixed, 0);
    const annualContributionCash = toNum(inputs.annualContributionCash, 0);

    let k401 = toNum(inputs.current401k, 0);
    let roth = toNum(inputs.currentRothIra, 0);
    let equity = toNum(inputs.currentEquity, 0);
    let fixedIncome = toNum(inputs.currentFixedIncome, 0);
    let cash = toNum(inputs.currentCash, 0);

    const trajectory = [];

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
        const cashReturn = Math.min(growthPre, 0.02);
        const fixedReturn = Math.max(0.03, growthPre * 0.6);

        k401 = k401 * (1 + growthPre) + annualContribution401k;
        roth = roth * (1 + growthPre) + annualContributionRoth;
        equity = equity * (1 + growthPre) + annualContributionEquity;
        fixedIncome = fixedIncome * (1 + fixedReturn) + annualContributionFixed;
        cash = cash * (1 + cashReturn) + annualContributionCash;
      }
    }

    const atRetirement = trajectory[trajectory.length - 1];

    return {
      yearsToRetire,
      retireAge,
      trajectory,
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
    const growthPostFixed = Math.max(0.025, growthPost * 0.6);
    const growthPostCash = Math.min(0.015, growthPost * 0.3);
    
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

    // Medicare inputs: Part A, Part B, Part C, Part D, and Medigap (scaled for 2 persons if MFJ, 1 person if single)
    const medicarePartAAnnualBase = toNum(inputs.medicarePartA, 0) * (inputs.medicareIsMonthly !== false ? 12 : 1) * medicarePersons;
    const medicarePartBAnnualBase = toNum(inputs.medicarePartB, 0) * (inputs.medicareIsMonthly !== false ? 12 : 1) * medicarePersons;
    const medicarePartCAnnualBase = toNum(inputs.medicarePartC, 0) * (inputs.medicareIsMonthly !== false ? 12 : 1) * medicarePersons;
    const medicarePartDAnnualBase = toNum(inputs.medicarePartD, 0) * (inputs.medicareIsMonthly !== false ? 12 : 1) * medicarePersons;
    const medigapAnnualBase = toNum(inputs.medigap, 0) * (inputs.medicareIsMonthly !== false ? 12 : 1) * medicarePersons;

    // Living expenses
    const monthlyExpenseBase = toNum(inputs.monthlyExpense, 0);
    const annualLivingExpenseBase = monthlyExpenseBase * 12;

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
    const accumulation = projectAccumulation(inputs);
    let k401 = accumulation.atRetirement.k401;
    let roth = accumulation.atRetirement.roth;
    let equity = accumulation.atRetirement.equity;
    let fixedIncome = accumulation.atRetirement.fixedIncome;
    let cash = accumulation.atRetirement.cash;

    const ledger = [];
    let depletedAge = null;
    let totalLifetimeTaxes = 0;
    let totalLifetimeExpenses = 0;
    let totalLifetimeSSReceived = 0;
    let totalLifetimeWithdrawn = 0;
    let totalLifetimeConverted = 0;
    let totalLifetimeExcessSavings = 0;

    for (let yr = 0; yr <= projectionHorizonYears; yr++) {
      const age = retireAge + yr;
      const yearsFromNow = (retireAge - currentAge) + yr;
      const startTotal = k401 + roth + equity + fixedIncome + cash;
      const is401kEligible = age >= withdrawalAge401k;

      // Expense inflation factor
      const expenseInflationFactor = Math.pow(1 + expenseInflationRate, yearsFromNow);
      const annualLivingExpense = annualLivingExpenseBase * expenseInflationFactor;

      // Medicare: Part A, Part B, Part C, Part D, Medigap starting at age >= 65
      let annualMedicare = 0;
      let partA = 0;
      let partB = 0;
      let partC = 0;
      let partD = 0;
      let medigapAmt = 0;

      if (age >= 65) {
        partA = medicarePartAAnnualBase * expenseInflationFactor;
        partB = medicarePartBAnnualBase * expenseInflationFactor;
        partC = medicarePartCAnnualBase * expenseInflationFactor;
        partD = medicarePartDAnnualBase * expenseInflationFactor;
        medigapAmt = medigapAnnualBase * expenseInflationFactor;
        annualMedicare = partA + partB + partC + partD + medigapAmt;
      }

      const totalAnnualNeed = annualLivingExpense + annualMedicare;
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
      if (withdrawalMode === 'fixed_rate' && is401kEligible) {
        const intendedGross401k = Math.max(rmdRequired, k401 * withdrawalRate401k);
        const actualGross401k = Math.min(k401, intendedGross401k);
        draw401k = actualGross401k;
        k401 -= draw401k;

        const taxEst = TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function'
          ? TaxRulesModule.calculateYearlyTaxes({ draw401k, ssGross: socialSecurityIncome, drawEquity: 0, residenceState, customStateRate, filingStatus: taxFilingStatus, age, spouseAge: age })
          : { totalTax: (draw401k * 0.12) + (calculateTaxableSocialSecurity(socialSecurityIncome, draw401k, taxFilingStatus) * 0.12) };

        const totalNetInflow = Math.max(0, (socialSecurityIncome + draw401k) - taxEst.totalTax);
        if (totalNetInflow > totalAnnualNeed) {
          excessSavings = totalNetInflow - totalAnnualNeed;
          remainingNetDeficit = 0;
          // Excess savings accumulates into cash / reserves
          cash += excessSavings;
        } else {
          remainingNetDeficit = totalAnnualNeed - totalNetInflow;
        }
      } else {
        // Expense-driven mode (or 401k not yet eligible)
        const baseTaxEst = TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function'
          ? TaxRulesModule.calculateYearlyTaxes({ draw401k: 0, ssGross: socialSecurityIncome, drawEquity: 0, residenceState, customStateRate, filingStatus: taxFilingStatus, age, spouseAge: age })
          : { totalTax: (calculateTaxableSocialSecurity(socialSecurityIncome, 0, taxFilingStatus) * 0.10) };
        
        const netSS = Math.max(0, socialSecurityIncome - baseTaxEst.totalTax);

        if (netSS > totalAnnualNeed) {
          excessSavings = netSS - totalAnnualNeed;
          remainingNetDeficit = 0;
          cash += excessSavings;
        } else {
          remainingNetDeficit = totalAnnualNeed - netSS;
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
      if (rmdRequired > draw401k && k401 > 0) {
        isRmdElevated = true;
        const extraRmd = Math.min(k401, rmdRequired - draw401k);
        draw401k += extraRmd;
        k401 -= extraRmd;
        cash += extraRmd * 0.85; // Reinvest after-tax RMD remainder
      }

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
          const initialTaxableSS = calculateTaxableSocialSecurity(socialSecurityIncome, draw401k + embeddedCapGain, taxFilingStatus);
          const currentOrdinaryIncome = draw401k + initialTaxableSS + embeddedCapGain;

          if (ceiling > currentOrdinaryIncome) {
            const conversionRoom = ceiling - currentOrdinaryIncome;
            const desiredConversion = (rothConversionStrategy === 'custom' && rothConversionCustomAmount > 0)
              ? Math.min(rothConversionCustomAmount, conversionRoom)
              : conversionRoom;
            
            rothConversion = Math.min(k401, Math.max(0, desiredConversion));
            k401 -= rothConversion;
            roth += rothConversion;
          }
        }
      }

      totalLifetimeExcessSavings += excessSavings;
      totalLifetimeConverted += rothConversion;

      const yearTaxObj = (TaxRulesModule && typeof TaxRulesModule.calculateYearlyTaxes === 'function')
        ? TaxRulesModule.calculateYearlyTaxes({
            draw401k,
            rothConversion,
            ssGross: socialSecurityIncome,
            drawEquity,
            residenceState,
            customStateRate,
            filingStatus: taxFilingStatus,
            age,
            spouseAge: age
          })
        : {
            totalTax: ((draw401k + rothConversion) * 0.12) + (calculateTaxableSocialSecurity(socialSecurityIncome, draw401k + rothConversion, taxFilingStatus) * 0.12) + (drawEquity * 0.5 * 0.15) + ((draw401k + rothConversion + drawEquity * 0.5) * customStateRate),
            fedOrdinaryTax: ((draw401k + rothConversion) * 0.12),
            fedCapGainsTax: (drawEquity * 0.5 * 0.15),
            stateTax: (draw401k + rothConversion + drawEquity * 0.5) * customStateRate
          };

      const totalYearTaxes = yearTaxObj.totalTax;
      const totalYearDrawsGross = draw401k + drawRoth + drawEquity + drawFixed + drawCash;
      totalLifetimeTaxes += totalYearTaxes;
      totalLifetimeWithdrawn += totalYearDrawsGross;

      // Asset compounding
      const growthK401 = k401 * growthPost;
      const growthRoth = roth * growthPost;
      const growthEquity = equity * growthPost;
      const growthFixed = fixedIncome * growthPostFixed;
      const growthCash = cash * growthPostCash;

      k401 += growthK401;
      roth += growthRoth;
      equity += growthEquity;
      fixedIncome += growthFixed;
      cash += growthCash;

      const endTotal = k401 + roth + equity + fixedIncome + cash;

      if (endTotal <= 0 && depletedAge === null) {
        depletedAge = age;
      }

      ledger.push({
        yearIndex: yr,
        age: age,
        is401kEligible,
        startBalance: Math.round(startTotal),
        annualLivingExpense: Math.round(annualLivingExpense),
        medicarePartA: Math.round(partA),
        medicarePartB: Math.round(partB),
        medicarePartC: Math.round(partC),
        medicarePartD: Math.round(partD),
        medigap: Math.round(medigapAmt),
        totalMedicare: Math.round(annualMedicare),
        totalAnnualNeed: Math.round(totalAnnualNeed),
        primarySS: Math.round(primarySS),
        spouseSS: Math.round(spouseSS),
        socialSecurityGross: Math.round(socialSecurityIncome),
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
        taxableIncome: Math.round(yearTaxObj.taxableOrdinaryIncome || 0),
        totalTaxes: Math.round(totalYearTaxes),
        excessSavingsAnnual: Math.round(excessSavings),
        excessSavingsMonthly: Math.round(excessSavings / 12),
        shortfall: Math.round(remainingNetDeficit),
        growthEarned: Math.round(growthK401 + growthRoth + growthEquity + growthFixed + growthCash),
        endK401: Math.max(0, Math.round(k401)),
        endRoth: Math.max(0, Math.round(roth)),
        endEquity: Math.max(0, Math.round(equity)),
        endFixedIncome: Math.max(0, Math.round(fixedIncome)),
        endCash: Math.max(0, Math.round(cash)),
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
      depletedAge,
      isSolvent: finalRecord.endTotalBalance > 0,
      totalLifetimeExpenses: Math.round(totalLifetimeExpenses),
      totalLifetimeSSReceived: Math.round(totalLifetimeSSReceived),
      totalLifetimeTaxes: Math.round(totalLifetimeTaxes),
      totalLifetimeWithdrawn: Math.round(totalLifetimeWithdrawn),
      totalLifetimeConverted: Math.round(totalLifetimeConverted),
      totalLifetimeExcessSavings: Math.round(totalLifetimeExcessSavings),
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
