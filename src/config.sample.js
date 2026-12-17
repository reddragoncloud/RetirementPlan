/**
 * ==============================================================================
 * RETIREMENT PLAN SAMPLE CONFIGURATION (FOR SHARING / PACKAGING)
 * ==============================================================================
 * Generic sample profile used by scripts/package.js when bundling the app
 * for other people. Your personal settings in src/config.js are never modified.
 */

const DEFAULT_RETIREMENT_CONFIG = {
  // ----------------------------------------------------------------------------
  // 1. TIMELINE & AGES
  // ----------------------------------------------------------------------------
  currentAge: 50,                 // Your current age
  retireAge: 65,                  // Target retirement age
  withdrawalAge401k: 65,          // Age to begin 401(k) withdrawals
  projectionHorizonYears: 25,     // Years to project after retirement (e.g. 25, 30, 35)

  // ----------------------------------------------------------------------------
  // 2. CURRENT ASSET BALANCES ($ USD)
  // ----------------------------------------------------------------------------
  current401k: 500000,            // 401(k) / Traditional IRA (Pre-Tax)
  currentRothIra: 100000,         // Roth IRA (Tax-Free)
  currentEquity: 150000,          // Equity Investments / Taxable Brokerage
  currentFixedIncome: 50000,      // Bonds / Fixed Income / Treasuries
  currentCash: 60000,             // Cash & Emergency Reserves

  // ----------------------------------------------------------------------------
  // 3. SOCIAL SECURITY ESTIMATES
  // ----------------------------------------------------------------------------
  ss65: 2600,                     // Primary monthly benefit at age 65 ($/month)
  ss67: 3100,                     // Primary monthly benefit at age 67 ($/month)
  ssClaimAge: 67,                 // Primary target age to claim Social Security (62 to 70)
  ssColaRate: 2.5,                // Estimated annual Cost-Of-Living Adjustment (%)
  spouseSSMode: 'half_primary',   // Spouse SS Mode: 'half_primary' (50% spousal rule) | 'custom' | 'none'
  spouseAge: 48,                  // Spouse current age
  spouseClaimAge: 67,             // Spouse claim age (62 to 70)
  spouseCustomMonthly: 0.0,       // Custom spouse monthly benefit (if spouseSSMode is 'custom')

  // ----------------------------------------------------------------------------
  // 3B. EMPLOYMENT / PRE-RETIREMENT INCOME (Stops at End Age; net surplus -> Cash Acct)
  // ----------------------------------------------------------------------------
  employmentIncomeAnnual: 120000, // Annual gross salary / employment income ($/year, 0 to disable)
  employmentGrowthRate: 3.0,      // Annual salary raise / growth rate (%)
  employmentEndAge: 65,           // Age when employment income stops (defaults to retireAge)
  employmentTaxRate: 0.0,         // Custom pre-retire tax rate override (%, 0 = Auto Federal + State + FICA)
  annualContribution401k: 20000,  // Annual pre-tax 401(k) contribution before retirement ($/year)

  // ----------------------------------------------------------------------------
  // 3C. OTHER INVESTMENT / RENTAL INCOME (Real Estate, Rentals — adds to Cash Account)
  // ----------------------------------------------------------------------------
  otherInvestmentIncomeMonthly: 0,// Monthly net rental / real estate / other investment gains ($/month)
  otherInvestmentGrowthRate: 2.5, // Annual growth/escalation rate of rental/other income (%)
  otherInvestmentStartAge: 65,    // Age to start receiving this income
  otherInvestmentEndAge: 100,     // Age to stop receiving this income (e.g. 100 for lifetime)

  // ----------------------------------------------------------------------------
  // 4. GROWTH & TAX CONFIGURATION
  // ----------------------------------------------------------------------------
  growthRatePreRetire: 7.0,       // Annual 401(k) / Roth / Equity growth before retirement (%)
  growthRatePostRetire: 5.0,      // Annual 401(k) / Roth / Equity growth after retirement (%)
  growthRateFixedIncome: 4.0,     // Annual Fixed Income / Bonds yield (%)
  growthRateCash: 2.0,            // Annual Cash / Money Market yield (%)
  residenceState: 'NJ',           // State of residence: 'NJ' | 'NONE' (FL/TX/etc) | 'PA' | 'NY' | 'CA' | 'CUSTOM'
  customStateRate: 0.0,           // Custom state tax rate (%, used only if residenceState is 'CUSTOM')
  taxFilingStatus: 'mfj',         // Tax filing status: 'mfj' (Married Filing Jointly) | 'single'

  // ----------------------------------------------------------------------------
  // 5. LIVING EXPENSES & INFLATION
  // ----------------------------------------------------------------------------
  monthlyExpense: 6000,           // Estimated monthly living expenses ($/month)
  expenseInflationRate: 2.5,      // Estimated annual inflation rate for living expenses (%)
  annualTravelExpense: 0,         // Annual retirement travel budget ($/year, inflated by expenseInflationRate)
  travelEndAge: 80,               // Age to stop active travel budget (e.g. 80, or 100 for lifetime)

  // ----------------------------------------------------------------------------
  // 6. HEALTHCARE: ACA (OBAMACARE) SILVER (< AGE 65) & MEDICARE (AGE 65+)
  // ----------------------------------------------------------------------------
  acaSilverMonthly: 1100.00,      // ACA (Obamacare) Silver plan ($/month per person before Age 65)
  enableAcaSubsidy: true,         // Automatically apply MAGI-based ACA Premium Tax Credit subsidies (< 400% FPL)
  medicarePartA: 0.00,            // Medicare Part A ($/month)
  medicarePartB: 284.70,          // Medicare Part B ($/month)
  medicarePartC: 0.00,            // Medicare Part C ($/month)
  medicarePartD: 15.00,           // Medicare Part D ($/month)
  medigap: 200.00,                // Medigap / Supplemental Insurance ($/month)

  // ----------------------------------------------------------------------------
  // 7. WITHDRAWAL STRATEGY & 401(K) DRAW MODE
  // ----------------------------------------------------------------------------
  strategy: 'tax_optimized',      // 'tax_optimized' | 'sequential' | 'pro_rata'
  withdrawalMode: 'fixed_rate',   // 'expense_driven' | 'fixed_rate'
  withdrawalRate401k: 4.0,        // Fixed withdrawal rate if withdrawalMode is 'fixed_rate' (%)

  // ----------------------------------------------------------------------------
  // 8. ROTH CONVERSION & IRMAA OPTIMIZER
  // ----------------------------------------------------------------------------
  rothConversionStrategy: 'fill_12', // 'none' | 'fill_10' | 'fill_12' | 'fill_22' | 'custom'
  rothConversionStartAge: 65,     // Age to begin systematic Roth conversions
  rothConversionEndAge: 73,       // Age to end systematic Roth conversions (prior to RMDs)
  rothConversionCustomAmount: 0,  // Custom annual conversion ($/yr if strategy is 'custom')
  enforceIrmaaCap: true           // Automatically cap conversions below Medicare IRMAA cliff ($206k MFJ)
};

// Universal module export for browser & Node.js
if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
  module.exports = DEFAULT_RETIREMENT_CONFIG;
}
