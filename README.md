# RetirementPlan Web Application

An interactive financial calculation and visualization web application designed to determine the best money management approach for retirement decumulation over a 25+ year horizon.

## ⚙️ Customizing Your Default Values

You can customize your default inputs in **[`src/config.js`](file:///Users/thomaschu/Git/RetirementPlan/src/config.js)** so you never need to re-enter them when the application starts or refreshes.

Open [`src/config.js`](file:///Users/thomaschu/Git/RetirementPlan/src/config.js) and update any values:
```javascript
const DEFAULT_RETIREMENT_CONFIG = {
  // Timeline
  currentAge: 45,
  retireAge: 65,
  withdrawalAge401k: 65,
  projectionHorizonYears: 25,

  // Balances ($ USD)
  current401k: 450000,
  currentRothIra: 180000,
  currentEquity: 350000,
  currentFixedIncome: 120000,
  currentCash: 60000,

  // Social Security ($/mo)
  ss65: 2800,
  ss67: 3200,
  ssClaimAge: 67,
  ssColaRate: 2.5,

  // Growth & Taxes (%)
  growthRatePreRetire: 7.0,
  growthRatePostRetire: 5.0,
  residenceState: 'NJ',
  customStateRate: 0.0,
  taxFilingStatus: 'mfj',

  // Living Expenses & Healthcare ($/mo)
  monthlyExpense: 6000,
  expenseInflationRate: 2.5,
  medicarePartA: 0.00,
  medicarePartB: 174.70,
  medicarePartC: 0.00,
  medicarePartD: 45.00,
  medigap: 150.00,

  // Strategy & Draw Mode
  strategy: 'tax_optimized',
  withdrawalMode: 'expense_driven',
  withdrawalRate401k: 4.0
};
```

Whenever you open the page or click **Reset**, your personal defaults will be loaded immediately.

---

## Features

- **Multi-Account Asset Tracking & Current Total Assets**:
  - 401(k) / Traditional IRA (Pre-Tax) with customizable 401(k) withdrawal start age
  - Roth IRA (Tax-Free)
  - Equity Investments (Taxable Brokerage)
  - Fixed Income Investments (Bonds, Treasuries, CDs)
  - Cash Buffer & Reserves
  - Dynamic **Current Total Assets** calculation
  - Easy-to-read comma-formatted currency inputs
- **Social Security Modeling**:
  - Benchmark benefits at Age 65 and Age 67 for primary earner
  - Flexible claiming age (62 to 70) with standard actuarial scaling and delayed retirement credits
  - **Spousal Benefit Support**:
    - **50% Spousal Rule**: Automatically calculates 50% of the primary earner's benefit for the spouse.
    - **Custom Spouse Benefit**: Enter custom monthly Social Security benefit.
    - **Spouse Age & Claiming Timing**: Independent spouse current age and claim age (62 to 70) with automatic activation and compounding COLA indexation.
    - Option to disable spousal benefit (0%).
  - Compounding Cost-of-Living Adjustment (COLA) indexation for both earners.
- **Living Expenses & Expense Inflation Modeling**:
  - Configurable monthly living expenses with dedicated annual Expense Inflation Rate indexation (default 2.5%).
  - Separated from Social Security COLA adjustments to accurately simulate real-world cost-of-living increases.
- **Healthcare, Medicare & Medigap**:
  - **Medicare Part A** (Hospital Insurance)
  - **Medicare Part B** (Medical Insurance)
  - **Medicare Part C** (Medicare Advantage)
  - **Medicare Part D** (Prescription Drug Coverage)
  - **Medigap** (Supplemental Insurance)
  - **Household Scaling**: Automatically calculates Medicare expenses for **2 persons** when filing **MFJ** (Married Filing Jointly) and **1 person** for **Single** filers.
  - **Dynamic IRMAA Surcharges**: Automatically applies Medicare Part B & Part D IRMAA surcharges (Tiers 1–5) to that year's Medicare expense whenever MAGI exceeds the statutory thresholds (\$206,000 for MFJ / \$103,000 for Single) at age 65+.
  - Automatic activation at age 65 with inflation indexation.
- **Excess Savings / Surplus Tracking**:
  - Computes monthly and annual surplus when fixed 401(k) draw rate + SS exceeds living expenses and healthcare.
  - Automatically reinvests surplus into reserves.
- **State-Specific Tax Modeling & NJ Default (`src/taxRules.js`)**:
  - **New Jersey (NJ - Default)**: 100% tax-free Social Security, up to \$100,000 retirement/pension exclusion for MFJ age 62+, and NJ progressive brackets.
  - **No Income Tax States**: 0% state tax (FL, TX, WA, NV, TN, AK, SD, WY).
  - **PA, NY, CA & Custom Rates**: State-specific exemptions and custom overrides.
- **Modular IRS Federal Tax Engine & Married Filing Jointly (MFJ) Default**:
  - Automated progressive federal tax calculations (10% to 37% ordinary brackets, 0%/15%/20% LTCG brackets).
  - Standard deduction (\$33,200 for MFJ age 65+ in 2026).
  - Statutory IRS provisional income formulas for Social Security (MFJ: \$32,000 / \$44,000 thresholds; Single: \$25,000 / \$34,000 thresholds).
- **Multi-Strategy Optimization ("Best Approach")**:
  - **Tax-Bracket Optimized**: Fills lower tax brackets with 401(k) draws, then draws from Roth / Taxable to minimize lifetime taxes.
  - **Sequential Drawdown**: Taxable $\rightarrow$ 401(k) $\rightarrow$ Roth IRA (allows tax-free Roth growth to compound longest).
  - **Pro-Rata**: Proportional draws across all liquid accounts.
- **Interactive Visualizations (Chart.js)**:
  - 25-Year Post-Retirement Balance Curve (Total Net Worth and individual asset lines).
  - Annual Cash Flow Inflow & Outflow Breakdown (Living Expenses, Medicare, SS Income, Portfolio Draws, Taxes).
  - Strategy Comparison Chart (Side-by-side net worth trajectories).
  - Lifetime Accumulation + Decumulation Curve.
- **⚡ Roth Conversion & IRMAA Optimizer**:
  - **Automated Bracket Filling**: Converts pre-tax 401(k) to Roth IRA during the early retirement "tax valley" (ages 65–73) up to the 10%, 12%, or 22% bracket ceilings.
  - **Medicare IRMAA Guardrail**: Enforces explicit ceilings below the \$206,000 (MFJ) / \$103,000 (Single) Medicare cliff to avoid \$2,000–\$5,000/year in Part B and Part D premium surcharges.
  - **RMD Modeling (SECURE 2.0)**: Simulates Required Minimum Distributions starting at age 73 using the IRS Uniform Lifetime Table, demonstrating how early Roth conversions reduce forced RMD tax spikes.
  - **Interactive Optimizer Widget**: Real-time KPI chips (*Lifetime Tax Saved*, *Net Worth Gain*, *IRMAA Status*) and dedicated *"⚡ Roth Impact"* chart tab comparing baseline vs. optimized trajectories.
  - **Ledger Integration**: Dedicated `Roth Conv.` column in the 25-Year Decumulation Ledger and CSV export.
- **Spacious 25-Year Ledger**:
  - Breakdown of Medicare, Social Security, 401(k) draws, Roth conversions, Roth draws, Brokerage/Cash draws, Taxable Income, taxes, excess monthly savings, growth, and ending net worth.
  - One-click CSV Export.

## How to Run

### Option 1: Direct in Browser
Open `index.html` directly in any web browser (Chrome, Safari, Edge, Firefox).

### Option 2: Local HTTP Server
Run with Python:
```bash
python3 -m http.server 8000
```
Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Running Tests
Run unit tests with Node:
```bash
node tests/calculator.test.js
```

## Packaging & Sharing (Single-File Bundle)
- **Default packaged config file:** `src/config.sample.js` *(edit this file if you want to customize the sample defaults bundled for other people; your personal `src/config.js` is never modified or included).*

Build a self-contained single HTML file (and zipped versions) using `src/config.sample.js`:
```bash
node scripts/package.js
```
This outputs:
- `dist/RetirementPlan.html` — Single self-contained HTML file (recipients just double-click to open in any browser).
- `dist/RetirementPlan_SingleFile.zip` — Compressed single HTML file (~45 KB, easy to email).
- `dist/RetirementPlan.zip` — Full folder archive (`index.html` + `src/` + `README.md`, with `src/config.sample.js` copied in as `src/config.js`).

To bundle a different config file instead of `src/config.sample.js`:
```bash
node scripts/package.js --config=path/to/custom_config.js
```
