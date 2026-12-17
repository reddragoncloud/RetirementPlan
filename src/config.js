/**
 * ==============================================================================
 * RETIREMENT PLAN DEFAULT CONFIGURATION
 * ==============================================================================
 * You can edit any of the values below to set your own personal default values.
 * Whenever the web application loads or restarts, it will automatically use these
 * settings as your primary default profile.
 */

const DEFAULT_RETIREMENT_CONFIG = {
  // ----------------------------------------------------------------------------
  // 1. TIMELINE & AGES
  // ----------------------------------------------------------------------------
  currentAge: 62,                 // Your current age
  retireAge: 63,                  // Target retirement age
  withdrawalAge401k: 67,          // Age to begin 401(k) withdrawals
  projectionHorizonYears: 25,     // Years to project after retirement (e.g. 25, 30, 35)

  // ----------------------------------------------------------------------------
  // 2. CURRENT ASSET BALANCES ($ USD)
  // ----------------------------------------------------------------------------
  current401k: 2200000,           // 401(k) / Traditional IRA (Pre-Tax)
  currentRothIra: 160000,         // Roth IRA (Tax-Free)
  currentEquity: 280000,          // Equity Investments / Taxable Brokerage
  currentFixedIncome: 180000,     // Bonds / Fixed Income / Treasuries
  currentCash: 180000,            // Cash & Emergency Reserves

  // ----------------------------------------------------------------------------
  // 3. SOCIAL SECURITY ESTIMATES
  // ----------------------------------------------------------------------------
  ss65: 3353,                     // Primary monthly benefit at age 65 ($/month)
  ss67: 3795,                     // Primary monthly benefit at age 67 ($/month)
  ssClaimAge: 67,                 // Primary target age to claim Social Security (62 to 70)
  ssColaRate: 2.5,                // Estimated annual Cost-Of-Living Adjustment (%)
  spouseSSMode: 'half_primary',   // Spouse SS Mode: 'half_primary' (50% spousal rule) | 'custom' | 'none'
  spouseAge: 59,                  // Spouse current age
  spouseClaimAge: 67,             // Spouse claim age (62 to 70)
  spouseCustomMonthly: 0.0,       // Custom spouse monthly benefit (if spouseSSMode is 'custom')

  // ----------------------------------------------------------------------------
  // 3B. EMPLOYMENT / PRE-RETIREMENT INCOME (Stops at End Age; net surplus -> Cash Acct)
  // ----------------------------------------------------------------------------
  employmentIncomeAnnual: 310000,       // Annual gross salary / employment income ($/year, 0 to disable)
  employmentGrowthRate: 2.0,       // Annual salary raise / growth rate (%)
  employmentEndAge: 63,            // Age when employment income stops (defaults to retireAge; > retireAge for part-time work)
  employmentTaxRate: 0.0,          // Custom pre-retire tax rate override (%, 0 = Auto Federal + State + FICA via TaxRules)
  annualContribution401k: 35000,       // Annual pre-tax 401(k) contribution before retirement ($/year, deducted pre-tax from salary)

  // ----------------------------------------------------------------------------
  // 3C. OTHER INVESTMENT / RENTAL INCOME (Real Estate, Rentals — adds to Cash Account)
  // ----------------------------------------------------------------------------
  otherInvestmentIncomeMonthly: 30, // Monthly net rental / real estate / other investment gains ($/month)
  otherInvestmentGrowthRate: 2.5,  // Annual growth/escalation rate of rental/other income (%)
  otherInvestmentStartAge: 63,     // Age to start receiving this income (can be before or after retirement)
  otherInvestmentEndAge: 64,      // Age to stop receiving this income (e.g. 100 for lifetime)

  // ----------------------------------------------------------------------------
  // 4. GROWTH & TAX CONFIGURATION
  // ----------------------------------------------------------------------------
  growthRatePreRetire: 10.0,       // Annual 401(k) / Roth / Equity growth before retirement (%)
  growthRatePostRetire: 6.0,      // Annual 401(k) / Roth / Equity growth after retirement (%)
  growthRateFixedIncome: 4.0,     // Annual Fixed Income / Bonds yield (%) — independent of 401(k)/Equity
  growthRateCash: 2.0,            // Annual Cash / Money Market yield (%) — independent of 401(k)/Equity
  residenceState: 'NJ',           // State of residence: 'NJ' (Default) | 'NONE' (FL/TX/etc) | 'PA' | 'NY' | 'CA' | 'CUSTOM'
  customStateRate: 0.0,           // Custom state tax rate (%, used only if residenceState is 'CUSTOM')
  taxFilingStatus: 'mfj',         // Tax filing status: 'mfj' (Married Filing Jointly) | 'single'

  // ----------------------------------------------------------------------------
  // 5. LIVING EXPENSES & INFLATION
  // ----------------------------------------------------------------------------
  monthlyExpense: 8000,           // Estimated monthly living expenses ($/month)
  expenseInflationRate: 2.5,      // Estimated annual inflation rate for living expenses (%)
  annualTravelExpense: 16000,     // Annual retirement travel budget ($/year, inflated by expenseInflationRate)
  travelEndAge: 75,               // Age to stop active travel budget (e.g. 80, or 100 for lifetime)

  // ----------------------------------------------------------------------------
  // 6. HEALTHCARE: ACA (OBAMACARE) SILVER (< AGE 65) & MEDICARE (AGE 65+)
  // ----------------------------------------------------------------------------
  acaSilverMonthly: 1100.00,      // ACA (Obamacare) Silver plan ($/month per person before Age 65)
  enableAcaSubsidy: true,         // Automatically apply MAGI-based ACA Premium Tax Credit subsidies (< 400% FPL)
  medicarePartA: 0.00,            // Medicare Part A ($/month)
  medicarePartB: 284.70,          // Medicare Part B ($/month)
  medicarePartC: 0.00,            // Medicare Part C ($/month)
  medicarePartD: 15.00,           // Medicare Part D ($/month)
  medigap: 250.00,                // Medigap / Supplemental Insurance ($/month)

  // ----------------------------------------------------------------------------
  // 7. WITHDRAWAL STRATEGY & 401(K) DRAW MODE
  // ----------------------------------------------------------------------------
  // Options for strategy: 'tax_optimized' | 'sequential' | 'pro_rata'
  strategy: 'tax_optimized',

  // Options for withdrawalMode: 'expense_driven' (cover deficit) | 'fixed_rate' (withdraw fixed %)
  withdrawalMode: 'fixed_rate',

  // Fixed withdrawal rate if withdrawalMode is 'fixed_rate' (%)
  withdrawalRate401k: 4.0,

  // ----------------------------------------------------------------------------
  // 8. ROTH CONVERSION & IRMAA OPTIMIZER
  // ----------------------------------------------------------------------------
  // Options for rothConversionStrategy: 'none' | 'fill_10' | 'fill_12' (Recommended) | 'fill_22' | 'custom'
  rothConversionStrategy: 'none',
  rothConversionStartAge: 63,      // Age to begin systematic Roth conversions
  rothConversionEndAge: 65,        // Age to end systematic Roth conversions (prior to RMDs)
  rothConversionCustomAmount: 0,   // Custom annual conversion ($/yr if strategy is 'custom')
  enforceIrmaaCap: true            // Automatically cap conversions below Medicare IRMAA cliff ($206k MFJ)
};

// Universal module export for browser & Node.js
if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
  module.exports = DEFAULT_RETIREMENT_CONFIG;
}


