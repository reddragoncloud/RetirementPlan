/**
 * Retirement Planner App UI Controller
 */

// State
let currentInputs = {};
let currentResult = null;
let currentStrategies = null;
let activeChartTab = 'balance_post_retire';
let balanceChartInstance = null;
let rothImpactChartInstance = null;
let cashflowChartInstance = null;
let strategyChartInstance = null;
let lifetimeChartInstance = null;

// Presets (Default preset dynamically populated from DEFAULT_RETIREMENT_CONFIG if available)
const baseConfig = typeof DEFAULT_RETIREMENT_CONFIG !== 'undefined' ? DEFAULT_RETIREMENT_CONFIG : {
  currentAge: 45,
  retireAge: 65,
  withdrawalAge401k: 65,
  projectionHorizonYears: 25,
  current401k: 450000,
  currentCash: 60000,
  currentEquity: 350000,
  currentFixedIncome: 120000,
  currentRothIra: 180000,
  growthRatePreRetire: 7.0,
  growthRatePostRetire: 5.0,
  growthRateFixedIncome: 4.0,
  growthRateCash: 2.0,
  ssColaRate: 2.5,
  ss65: 2800,
  ss67: 3200,
  ssClaimAge: 67,
  spouseSSMode: 'half_primary',
  spouseAge: 45,
  spouseClaimAge: 67,
  spouseCustomMonthly: 0,
  residenceState: 'NJ',
  customStateRate: 0.0,
  taxFilingStatus: 'mfj',
  monthlyExpense: 6000,
  expenseInflationRate: 2.5,
  annualTravelExpense: 0,
  travelEndAge: 80,
  withdrawalRate401k: 4.0,
  withdrawalMode: 'expense_driven',
  acaSilverMonthly: 1100.00,
  enableAcaSubsidy: true,
  medicarePartA: 0.00,
  medicarePartB: 174.70,
  medicarePartC: 0.00,
  medicarePartD: 45.00,
  medigap: 150.00,
  strategy: 'tax_optimized',
  rothConversionStrategy: 'fill_12',
  rothConversionStartAge: 65,
  rothConversionEndAge: 73,
  rothConversionCustomAmount: 0,
  enforceIrmaaCap: true
};

const PRESETS = {
  default: Object.assign({ name: 'Config Defaults (src/config.js)' }, baseConfig),
  early_retiree: {
    name: 'Early Retiree (Age 55)',
    currentAge: 40,
    retireAge: 55,
    withdrawalAge401k: 60,
    projectionHorizonYears: 35,
    current401k: 600000,
    currentCash: 100000,
    currentEquity: 500000,
    currentFixedIncome: 150000,
    currentRothIra: 250000,
    growthRatePreRetire: 7.5,
    growthRatePostRetire: 5.5,
    ssColaRate: 2.5,
    ss65: 2600,
    ss67: 3000,
    ssClaimAge: 67,
    residenceState: 'NONE',
    customStateRate: 0.0,
    taxFilingStatus: 'mfj',
    monthlyExpense: 7000,
    expenseInflationRate: 2.5,
    withdrawalRate401k: 3.5,
    withdrawalMode: 'expense_driven',
    acaSilverMonthly: 1100.00,
    medicarePartA: 0.00,
    medicarePartB: 174.70,
    medicarePartC: 0.00,
    medicarePartD: 45.00,
    medigap: 150.00,
    strategy: 'sequential'
  },
  conservative: {
    name: 'Conservative Saver',
    currentAge: 50,
    retireAge: 67,
    withdrawalAge401k: 67,
    projectionHorizonYears: 25,
    current401k: 350000,
    currentCash: 80000,
    currentEquity: 200000,
    currentFixedIncome: 180000,
    currentRothIra: 100000,
    growthRatePreRetire: 5.5,
    growthRatePostRetire: 4.0,
    ssColaRate: 2.8,
    ss65: 2400,
    ss67: 2850,
    ssClaimAge: 67,
    residenceState: 'NJ',
    customStateRate: 0.0,
    taxFilingStatus: 'mfj',
    monthlyExpense: 4800,
    expenseInflationRate: 2.8,
    withdrawalRate401k: 4.0,
    withdrawalMode: 'expense_driven',
    medicarePartA: 0.00,
    medicarePartB: 174.70,
    medicarePartC: 0.00,
    medicarePartD: 45.00,
    medigap: 120.00,
    strategy: 'tax_optimized'
  }
};

// Currency & number formatters
const fmtCurr = (n) => '$' + Math.round(n || 0).toLocaleString('en-US');
const fmtCompact = (n) => {
  if (Math.abs(n) >= 1000000) return '$' + (n / 1000000).toFixed(2) + 'M';
  if (Math.abs(n) >= 1000) return '$' + (n / 1000).toFixed(0) + 'k';
  return '$' + Math.round(n).toLocaleString('en-US');
};

/**
 * Format a raw number or string with thousands separators
 */
function formatNumberWithCommas(val) {
  if (val === null || val === undefined || val === '') return '';
  const numStr = String(val).replace(/,/g, '').trim();
  const parts = numStr.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

/**
 * Live format input field with comma separators while typing
 */
function handleLiveNumberFormatting(input) {
  const selectionStart = input.selectionStart;
  const original = input.value;

  const clean = original.replace(/[^0-9.]/g, '');
  if (!clean) return;

  const parts = clean.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const formatted = parts.length > 1 ? parts[0] + '.' + parts.slice(1).join('') : parts[0];

  if (formatted !== original) {
    input.value = formatted;
    const commaDiff = (formatted.slice(0, selectionStart).match(/,/g) || []).length -
                      (original.slice(0, selectionStart).match(/,/g) || []).length;
    const newPos = Math.max(0, selectionStart + commaDiff);
    input.setSelectionRange(newPos, newPos);
  }
}

/**
 * Initialize application on DOM load
 */
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadSavedProfileOrPreset('default');
});

/**
 * Event listeners setup
 */
function setupEventListeners() {
  const form = document.getElementById('retirementForm');
  if (form) {
    form.addEventListener('input', debounce(handleInputChange, 150));
  }

  // Format comma inputs dynamically
  document.querySelectorAll('.format-number').forEach(input => {
    input.addEventListener('input', (e) => {
      handleLiveNumberFormatting(e.target);
    });
    input.addEventListener('blur', (e) => {
      const raw = e.target.value.replace(/,/g, '').trim();
      const n = parseFloat(raw);
      if (!isNaN(n)) {
        if (raw.includes('.')) {
          e.target.value = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        } else {
          e.target.value = n.toLocaleString('en-US');
        }
      }
    });
  });

  // Linked inputs (sync number inputs and sliders)
  document.querySelectorAll('input[type="range"]').forEach(slider => {
    const linkedId = slider.dataset.linked;
    if (linkedId) {
      const numInput = document.getElementById(linkedId);
      if (numInput) {
        slider.addEventListener('input', () => {
          numInput.value = slider.value;
          handleInputChange();
        });
        numInput.addEventListener('input', () => {
          slider.value = numInput.value;
          handleInputChange();
        });
      }
    }
  });

  // Tab switching
  document.querySelectorAll('.chart-tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.chart-tab-btn').forEach(b => {
        b.classList.remove('tab-active', 'bg-sky-600', 'text-white');
        b.classList.add('bg-slate-800', 'text-slate-300');
      });
      btn.classList.add('tab-active', 'bg-sky-600', 'text-white');
      btn.classList.remove('bg-slate-800', 'text-slate-300');

      activeChartTab = btn.dataset.tab;
      showChartTab(activeChartTab);
    });
  });

  // Preset selector
  const presetSelect = document.getElementById('presetSelect');
  if (presetSelect) {
    presetSelect.addEventListener('change', (e) => {
      loadSavedProfileOrPreset(e.target.value);
    });
  }

  // Strategy change selector
  const strategySelect = document.getElementById('strategy');
  if (strategySelect) {
    strategySelect.addEventListener('change', () => {
      handleInputChange();
    });
  }

  // Withdrawal Mode toggle
  const withdrawalModeSelect = document.getElementById('withdrawalMode');
  if (withdrawalModeSelect) {
    withdrawalModeSelect.addEventListener('change', () => {
      handleInputChange();
    });
  }

  // State of Residence change selector
  const residenceStateSelect = document.getElementById('residenceState');
  if (residenceStateSelect) {
    residenceStateSelect.addEventListener('change', () => {
      handleInputChange();
    });
  }

  // Tax Filing Status toggle
  const filingStatusSelect = document.getElementById('taxFilingStatus');
  if (filingStatusSelect) {
    filingStatusSelect.addEventListener('change', () => {
      handleInputChange();
    });
  }

  // Spouse Social Security event listeners
  const spouseSSModeSelect = document.getElementById('spouseSSMode');
  if (spouseSSModeSelect) {
    spouseSSModeSelect.addEventListener('change', () => {
      handleInputChange();
    });
  }

  const spouseAgeInput = document.getElementById('spouseAge');
  if (spouseAgeInput) {
    spouseAgeInput.addEventListener('input', () => {
      handleInputChange();
    });
  }

  const spouseClaimAgeInput = document.getElementById('spouseClaimAge');
  if (spouseClaimAgeInput) {
    spouseClaimAgeInput.addEventListener('input', () => {
      handleInputChange();
    });
  }

  const spouseCustomMonthlyInput = document.getElementById('spouseCustomMonthly');
  if (spouseCustomMonthlyInput) {
    spouseCustomMonthlyInput.addEventListener('input', () => {
      handleInputChange();
    });
  }

  // Roth Conversion Optimizer event listeners
  const rothStrategySelect = document.getElementById('rothConversionStrategy');
  if (rothStrategySelect) {
    rothStrategySelect.addEventListener('change', () => {
      handleInputChange();
    });
  }

  const enforceIrmaaCheckbox = document.getElementById('enforceIrmaaCap');
  if (enforceIrmaaCheckbox) {
    enforceIrmaaCheckbox.addEventListener('change', () => {
      handleInputChange();
    });
  }

  const enableAcaSubsidyCheckbox = document.getElementById('enableAcaSubsidy');
  if (enableAcaSubsidyCheckbox) {
    enableAcaSubsidyCheckbox.addEventListener('change', () => {
      handleInputChange();
    });
  }

  // Enforce Other Investment End Age >= Start Age on change/blur
  const otherStartEl = document.getElementById('otherInvestmentStartAge');
  const otherEndEl = document.getElementById('otherInvestmentEndAge');
  if (otherStartEl && otherEndEl) {
    const syncOtherAges = () => {
      const sVal = parseFloat(otherStartEl.value);
      const eVal = parseFloat(otherEndEl.value);
      if (!isNaN(sVal)) {
        otherEndEl.min = sVal;
        if (isNaN(eVal) || eVal < sVal) {
          otherEndEl.value = sVal;
        }
      }
      handleInputChange();
    };
    otherStartEl.addEventListener('change', syncOtherAges);
    otherEndEl.addEventListener('change', syncOtherAges);
    otherEndEl.addEventListener('blur', syncOtherAges);
  }

  // Keep Retirement Age and Employment Stop Work Age strictly synced in both directions
  const retireAgeEl = document.getElementById('retireAge');
  const empEndAgeEl = document.getElementById('employmentEndAge');
  if (retireAgeEl && empEndAgeEl) {
    const syncFromRetire = () => {
      if (retireAgeEl.value !== '') {
        empEndAgeEl.value = retireAgeEl.value;
      }
    };
    const syncFromEmpEnd = () => {
      if (empEndAgeEl.value !== '') {
        retireAgeEl.value = empEndAgeEl.value;
      }
    };
    retireAgeEl.addEventListener('input', syncFromRetire);
    retireAgeEl.addEventListener('change', () => { syncFromRetire(); handleInputChange(); });
    empEndAgeEl.addEventListener('input', syncFromEmpEnd);
    empEndAgeEl.addEventListener('change', () => { syncFromEmpEnd(); handleInputChange(); });
  }

  const rothStartAgeInput = document.getElementById('rothConversionStartAge');
  if (rothStartAgeInput) {
    rothStartAgeInput.addEventListener('input', () => {
      handleInputChange();
    });
  }

  const rothEndAgeInput = document.getElementById('rothConversionEndAge');
  if (rothEndAgeInput) {
    rothEndAgeInput.addEventListener('input', () => {
      handleInputChange();
    });
  }

  const rothCustomAmountInput = document.getElementById('rothConversionCustomAmount');
  if (rothCustomAmountInput) {
    rothCustomAmountInput.addEventListener('input', () => {
      handleInputChange();
    });
  }

  // Export CSV button
  const exportBtn = document.getElementById('exportCsvBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', exportLedgerToCsv);
  }

  // Reset & Reload latest defaults from src/config.js button
  const resetBtn = document.getElementById('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      try {
        localStorage.removeItem('retirement_plan_custom');
      } catch (e) {}
      const presetSel = document.getElementById('presetSelect');
      if (presetSel) presetSel.value = 'default';
      // Reload the page so the browser re-reads the latest edited src/config.js from disk
      window.location.reload();
    });
  }
}

/**
 * Debounce helper
 */
function debounce(fn, wait) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), wait);
  };
}

/**
 * Load preset or cached local storage
 */
function loadSavedProfileOrPreset(presetKey) {
  let values = PRESETS[presetKey] || PRESETS.default;

  // If loading default, always check latest DEFAULT_RETIREMENT_CONFIG
  if (presetKey === 'default' && typeof DEFAULT_RETIREMENT_CONFIG !== 'undefined') {
    values = Object.assign({}, DEFAULT_RETIREMENT_CONFIG);
  }

  if (presetKey === 'saved') {
    try {
      const saved = localStorage.getItem('retirement_plan_custom');
      if (saved) values = JSON.parse(saved);
    } catch (e) {
      console.warn('Could not load saved plan', e);
    }
  }

  populateForm(values);
  handleInputChange();
}

/**
 * Populate all inputs in the form
 */
function populateForm(values) {
  for (const [k, v] of Object.entries(values)) {
    const input = document.getElementById(k);
    if (input) {
      if (input.type === 'checkbox') {
        input.checked = Boolean(v);
      } else if (input.classList.contains('format-number')) {
        const n = parseFloat(v);
        if (!isNaN(n)) {
          if (String(v).includes('.')) {
            input.value = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          } else {
            input.value = n.toLocaleString('en-US');
          }
        } else {
          input.value = v;
        }
      } else {
        input.value = v;
      }
    }
    const slider = document.querySelector(`input[type="range"][data-linked="${k}"]`);
    if (slider) {
      slider.value = v;
    }
  }
  const horizonDisp = document.getElementById('disp_horizon');
  const horizonInput = document.getElementById('projectionHorizonYears');
  if (horizonDisp && horizonInput) {
    horizonDisp.textContent = `${horizonInput.value} Years`;
  }
}

/**
 * Read inputs from form into calculation format
 */
function readFormInputs() {
  const g = (id, def = 0) => {
    const el = document.getElementById(id);
    if (!el) return def;
    const cleanStr = String(el.value).replace(/,/g, '').trim();
    const n = parseFloat(cleanStr);
    return isNaN(n) ? def : n;
  };
  const gStr = (id, def = '') => {
    const el = document.getElementById(id);
    return el ? el.value : def;
  };

  const currentAge = g('currentAge', 45);
  const retireAge = g('retireAge', 65);
  const yearsToRetire = Math.max(0, retireAge - currentAge);
  const withdrawalAge401k = g('withdrawalAge401k', retireAge);
  const enforceIrmaaEl = document.getElementById('enforceIrmaaCap');
  const enableAcaSubsidyEl = document.getElementById('enableAcaSubsidy');

  return {
    currentAge,
    retireAge,
    withdrawalAge401k,
    yearToRetire: yearsToRetire,
    projectionHorizonYears: g('projectionHorizonYears', 25),
    current401k: g('current401k', 450000),
    currentCash: g('currentCash', 60000),
    currentEquity: g('currentEquity', 350000),
    currentFixedIncome: g('currentFixedIncome', 120000),
    currentRothIra: g('currentRothIra', 180000),
    annualContribution401k: g('annualContribution401k', 0),
    annualContributionRoth: g('annualContributionRoth', 0),
    annualContributionEquity: g('annualContributionEquity', 0),
    annualContributionFixed: g('annualContributionFixed', 0),
    annualContributionCash: g('annualContributionCash', 0),
    growthRatePreRetire: g('growthRatePreRetire', 7.0) / 100,
    growthRatePostRetire: g('growthRatePostRetire', 5.0) / 100,
    growthRateFixedIncome: g('growthRateFixedIncome', 4.0) / 100,
    growthRateCash: g('growthRateCash', 2.0) / 100,
    ssColaRate: g('ssColaRate', 2.5) / 100,
    ss65: g('ss65', 3353),
    ss67: g('ss67', 3995),
    ssClaimAge: g('ssClaimAge', 67),
    ssIsMonthly: true,
    spouseSSMode: gStr('spouseSSMode', 'half_primary'),
    spouseAge: g('spouseAge', currentAge),
    spouseClaimAge: g('spouseClaimAge', 67),
    spouseCustomMonthly: g('spouseCustomMonthly', 0),
    employmentIncomeAnnual: g('employmentIncomeAnnual', 0),
    employmentGrowthRate: g('employmentGrowthRate', 3.0) / 100,
    employmentEndAge: g('employmentEndAge', retireAge),
    employmentTaxRate: g('employmentTaxRate', 0) / 100,
    otherInvestmentIncomeMonthly: g('otherInvestmentIncomeMonthly', 0),
    otherInvestmentGrowthRate: g('otherInvestmentGrowthRate', 2.5) / 100,
    otherInvestmentStartAge: g('otherInvestmentStartAge', retireAge),
    otherInvestmentEndAge: Math.max(g('otherInvestmentStartAge', retireAge), g('otherInvestmentEndAge', 100)),
    residenceState: gStr('residenceState', 'NJ'),
    customStateRate: g('customStateRate', 0.0) / 100,
    taxFilingStatus: gStr('taxFilingStatus', 'mfj'),
    monthlyExpense: g('monthlyExpense', 6000),
    expenseInflationRate: g('expenseInflationRate', 2.5) / 100,
    annualTravelExpense: g('annualTravelExpense', 0),
    travelEndAge: g('travelEndAge', 80),
    withdrawalRate401k: g('withdrawalRate401k', 4.0) / 100,
    withdrawalMode: gStr('withdrawalMode', 'expense_driven'),
    acaSilverMonthly: g('acaSilverMonthly', 1100),
    enableAcaSubsidy: enableAcaSubsidyEl ? enableAcaSubsidyEl.checked : true,
    medicarePartA: g('medicarePartA', 0),
    medicarePartB: g('medicarePartB', 174.70),
    medicarePartC: g('medicarePartC', 0),
    medicarePartD: g('medicarePartD', 45.00),
    medigap: g('medigap', 150.00),
    medicareIsMonthly: true,
    strategy: gStr('strategy', 'tax_optimized'),
    rothConversionStrategy: gStr('rothConversionStrategy', 'fill_12'),
    rothConversionStartAge: g('rothConversionStartAge', 65),
    rothConversionEndAge: g('rothConversionEndAge', 73),
    rothConversionCustomAmount: g('rothConversionCustomAmount', 0),
    enforceIrmaaCap: enforceIrmaaEl ? enforceIrmaaEl.checked : true
  };
}

/**
 * Handle input changes and recalculate projections
 */
function handleInputChange() {
  currentInputs = readFormInputs();

  // Handle custom state rate container visibility & info text
  const customContainer = document.getElementById('customStateRateContainer');
  const infoText = document.getElementById('stateTaxInfoText');
  const stateVal = (currentInputs.residenceState || 'NJ').toUpperCase();

  if (customContainer) {
    if (stateVal === 'CUSTOM') {
      customContainer.classList.remove('hidden');
    } else {
      customContainer.classList.add('hidden');
    }
  }

  // Handle Spouse Social Security input visibility
  const spouseAgeContainer = document.getElementById('spouseAgeInputsContainer');
  const customSpouseContainer = document.getElementById('customSpouseAmountContainer');
  const spouseMode = currentInputs.spouseSSMode || 'half_primary';

  if (spouseAgeContainer) {
    if (spouseMode === 'none') {
      spouseAgeContainer.classList.add('hidden');
    } else {
      spouseAgeContainer.classList.remove('hidden');
    }
  }

  if (customSpouseContainer) {
    if (spouseMode === 'custom') {
      customSpouseContainer.classList.remove('hidden');
    } else {
      customSpouseContainer.classList.add('hidden');
    }
  }

  // Handle custom Roth conversion amount container visibility
  const customConvContainer = document.getElementById('customConversionAmountContainer');
  if (customConvContainer) {
    if (currentInputs.rothConversionStrategy === 'custom') {
      customConvContainer.classList.remove('hidden');
    } else {
      customConvContainer.classList.add('hidden');
    }
  }

  if (infoText) {
    if (stateVal === 'NJ') {
      infoText.textContent = 'NJ: 100% tax-free Social Security + up to $100k retirement exclusion (MFJ age 62+). Federal tax auto-computed via IRS brackets ($33.2k MFJ deduction).';
    } else if (stateVal === 'NONE') {
      infoText.textContent = 'No state income tax (FL / TX / WA / NV / TN). Federal tax auto-computed via IRS brackets ($33.2k MFJ deduction).';
    } else if (stateVal === 'PA') {
      infoText.textContent = 'PA: 100% tax-free Social Security and 401(k) / IRA draws. 3.07% flat tax on capital gains.';
    } else if (stateVal === 'NY') {
      infoText.textContent = 'NY: 100% tax-free Social Security + $20k pension/401(k) exclusion (age 59.5+).';
    } else if (stateVal === 'CA') {
      infoText.textContent = 'CA: 100% tax-free Social Security. 401(k) draws taxed at CA progressive rates.';
    } else {
      infoText.textContent = 'Custom state tax rate applied to taxable withdrawals. Federal tax auto-computed via IRS brackets.';
    }
  }

  // Update dynamic Draw Order banner beneath Withdrawal Strategy selector
  const strategyOrderText = document.getElementById('strategyOrderText');
  if (strategyOrderText) {
    const wAge = currentInputs.withdrawalAge401k || 65;
    if (currentInputs.strategy === 'sequential') {
      strategyOrderText.textContent = `1. Cash → 2. Fixed Income → 3. Equity → 4. 401(k) (Age ${wAge}+) → 5. Roth IRA`;
    } else if (currentInputs.strategy === 'pro_rata') {
      strategyOrderText.textContent = `Proportional across Cash, Fixed Income, Equity, Roth IRA, and 401(k) (Age ${wAge}+)`;
    } else {
      strategyOrderText.textContent = `1. 401(k) (12% bracket, Age ${wAge}+) → 2. Cash → 3. Fixed Income → 4. Roth IRA → 5. Equity → 6. 401(k)`;
    }
  }

  // Update Ledger Tax column header dynamically based on selected state of residence
  const ledgerTaxHeader = document.getElementById('ledgerTaxHeader');
  if (ledgerTaxHeader) {
    if (stateVal === 'NJ') {
      ledgerTaxHeader.textContent = 'Tax (Fed+NJ)';
    } else if (stateVal === 'NONE' || stateVal === 'FL') {
      ledgerTaxHeader.textContent = 'Tax (Fed+FL)';
    } else if (stateVal === 'PA') {
      ledgerTaxHeader.textContent = 'Tax (Fed+PA)';
    } else if (stateVal === 'NY') {
      ledgerTaxHeader.textContent = 'Tax (Fed+NY)';
    } else if (stateVal === 'CA') {
      ledgerTaxHeader.textContent = 'Tax (Fed+CA)';
    } else if (stateVal === 'CUSTOM') {
      ledgerTaxHeader.textContent = 'Tax (Fed+State)';
    } else {
      ledgerTaxHeader.textContent = 'Tax (Fed+NJ)';
    }
  }

  // Update Current Total Asset display
  const currentTotalAssets = (currentInputs.current401k || 0) +
                             (currentInputs.currentRothIra || 0) +
                             (currentInputs.currentEquity || 0) +
                             (currentInputs.currentFixedIncome || 0) +
                             (currentInputs.currentCash || 0);

  const totalAssetDisplay = document.getElementById('currentTotalAssetsDisplay');
  if (totalAssetDisplay) {
    totalAssetDisplay.textContent = fmtCurr(currentTotalAssets);
  }

  // Update Total Monthly Healthcare summary at age 65 (accounting for 2 persons for MFJ, 1 for Single)
  const isMfj = (currentInputs.taxFilingStatus || 'mfj') === 'mfj';
  const medicarePersons = isMfj ? 2 : 1;
  const perPersonMedicare = (currentInputs.medicarePartA || 0) +
                            (currentInputs.medicarePartB || 0) +
                            (currentInputs.medicarePartC || 0) +
                            (currentInputs.medicarePartD || 0) +
                            (currentInputs.medigap || 0);
  const totalMonthlyMedicare = perPersonMedicare * medicarePersons;
  const totalMedicareDisplay = document.getElementById('medicareTotalDisplay');
  if (totalMedicareDisplay) {
    totalMedicareDisplay.textContent = '$' + totalMonthlyMedicare.toFixed(2) + '/mo' + (isMfj ? ' (2 Persons)' : '');
  }

  // Save to local storage
  try {
    localStorage.setItem('retirement_plan_custom', JSON.stringify(currentInputs));
  } catch (e) {}

  // Run calculation
  currentResult = RetirementCalculator.projectRetirementDecumulation(currentInputs, currentInputs.strategy);
  currentStrategies = RetirementCalculator.compareStrategies(currentInputs);
  const conversionImpact = RetirementCalculator.compareRothConversionImpact(currentInputs);
  const accumulation = RetirementCalculator.projectAccumulation(currentInputs);

  // Update UI components
  updateCashNegativeAlert(currentResult);
  updateKpis(currentResult, accumulation, currentStrategies);
  updateRothOptimizerKpis(conversionImpact);
  updateCharts(currentResult, currentInputs, accumulation, currentStrategies, conversionImpact);
  renderLedgerTable(currentResult.ledger, currentResult.preRetirementLedger);
  updateStrategyRecommendations(currentStrategies, currentResult, currentInputs);
}

/**
 * Show or hide the Cash Account Negative Balance / Cash Shortfall Alert Banner
 */
function updateCashNegativeAlert(result) {
  const banner = document.getElementById('cashNegativeAlertBanner');
  const badge = document.getElementById('cashNegativeAlertBadge');
  const message = document.getElementById('cashNegativeAlertMessage');
  if (!banner) return;

  const titleEl = banner.querySelector('h3');

  if (result && result.hasNegativeCash) {
    banner.className = 'p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/60 shadow-lg shadow-rose-950/40 flex items-start space-x-3';
    if (titleEl) {
      titleEl.className = 'font-bold text-rose-300 text-sm';
      titleEl.textContent = 'Cash Account Deficit Alert — Balance Cannot Be Negative';
    }
    const firstDetail = (result.negativeCashDetails && result.negativeCashDetails[0]) || null;
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded bg-rose-900/90 text-rose-200 border border-rose-500/40 font-mono text-[11px] font-semibold';
      badge.textContent = `First Deficit: Age ${result.firstNegativeCashAge} • Peak Shortfall: -${fmtCurr(result.maxCashDeficit)}`;
    }
    if (message) {
      message.className = 'text-rose-100/90 mt-1 leading-relaxed';
      const yrCount = result.negativeCashYearsCount || 1;
      const yrLabel = yrCount === 1 ? '1 year' : `${yrCount} years`;
      const reasonText = firstDetail && firstDetail.reason ? ` Cause: ${firstDetail.reason}.` : '';
      message.innerHTML = `Your current settings cause the <strong>Cash Account</strong> to drop below $0 starting at <strong>Age ${result.firstNegativeCashAge}</strong> (affecting <strong>${yrLabel}</strong>, total shortfall <strong>-${fmtCurr(result.totalCashDeficit)}</strong>).${reasonText}`;
    }
  } else if (result && result.hasCashShortfall) {
    banner.className = 'p-3.5 rounded-xl bg-amber-950/75 border border-amber-500/50 shadow-lg shadow-amber-950/30 flex items-start space-x-3';
    if (titleEl) {
      titleEl.className = 'font-bold text-amber-300 text-sm';
      titleEl.textContent = 'Cash Account Shortfall Notice — Available Cash Below Spending';
    }
    const firstShortfall = (result.cashShortfallDetails && result.cashShortfallDetails[0]) || null;
    const agesList = (result.cashShortfallDetails || []).slice(0, 5).map(d => `Age ${d.age} (-${fmtCurr(d.shortfall)})`).join(', ');
    const moreSuffix = (result.cashShortfallDetails && result.cashShortfallDetails.length > 5) ? ` +${result.cashShortfallDetails.length - 5} more` : '';
    if (badge) {
      badge.className = 'px-2 py-0.5 rounded bg-amber-900/90 text-amber-200 border border-amber-500/40 font-mono text-[11px] font-semibold';
      badge.textContent = `${result.cashShortfallYearsCount} Year${result.cashShortfallYearsCount === 1 ? '' : 's'} Affected • First: Age ${result.firstCashShortfallAge}`;
    }
    if (message) {
      message.className = 'text-amber-100/90 mt-1 leading-relaxed';
      message.innerHTML = `Available cash minus annual spending (expenses + Medicare + taxes) goes negative in: <strong>${agesList}${moreSuffix}</strong>. Other investment buckets were drawn to keep the Cash Account at <strong>$0</strong>. See the amber-highlighted rows in the ledger below.`;
    }
  } else {
    banner.classList.add('hidden');
  }
}

/**
 * Update Roth Conversion & IRMAA Optimizer KPI badges
 */
function updateRothOptimizerKpis(conversionImpact) {
  const rothTaxSavedEl = document.getElementById('rothTaxSavedKpi');
  const rothNetWorthGainEl = document.getElementById('rothNetWorthGainKpi');
  const rothIrmaaEl = document.getElementById('rothIrmaaKpi');

  if (rothTaxSavedEl) {
    rothTaxSavedEl.textContent = (conversionImpact.lifetimeTaxSaved >= 0 ? '+' : '') + fmtCompact(conversionImpact.lifetimeTaxSaved);
    rothTaxSavedEl.className = conversionImpact.lifetimeTaxSaved >= 0 ? 'font-bold text-emerald-300' : 'font-bold text-rose-300';
  }
  if (rothNetWorthGainEl) {
    rothNetWorthGainEl.textContent = (conversionImpact.netWorthGain >= 0 ? '+' : '') + fmtCompact(conversionImpact.netWorthGain);
    rothNetWorthGainEl.className = conversionImpact.netWorthGain >= 0 ? 'font-bold text-sky-300' : 'font-bold text-rose-300';
  }
  if (rothIrmaaEl) {
    if (conversionImpact.isIrmaaSafe) {
      rothIrmaaEl.innerHTML = '<span class="text-emerald-400">✓ Safe ($0)</span>';
    } else {
      rothIrmaaEl.innerHTML = '<span class="text-amber-400">⚠ Tier Surcharge</span>';
    }
  }
}

/**
 * Update summary KPI badges
 */
function updateKpis(result, accumulation, strats) {
  const atRetireEl = document.getElementById('kpiAtRetire');
  const finalBalanceEl = document.getElementById('kpiFinalBalance');
  const solvencyBadge = document.getElementById('kpiSolvency');
  const ssTotalEl = document.getElementById('kpiTotalSS');
  const taxesTotalEl = document.getElementById('kpiTotalTaxes');
  const bestStratBadge = document.getElementById('kpiBestStrategy');

  if (atRetireEl) atRetireEl.textContent = fmtCompact(result.startNetWorthAtRetirement);
  if (finalBalanceEl) {
    finalBalanceEl.textContent = fmtCompact(result.finalNetWorth);
    finalBalanceEl.className = result.isSolvent ? 'text-xl font-bold text-emerald-400 font-mono mt-0.5' : 'text-xl font-bold text-rose-400 font-mono mt-0.5';
  }

  if (solvencyBadge) {
    if (result.isSolvent && !result.hasNegativeCash) {
      solvencyBadge.innerHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 glow-emerald">✓ Fully Funded</span>`;
    } else if (result.hasNegativeCash) {
      solvencyBadge.innerHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-950/80 text-rose-300 border border-rose-500/40">⚠ Cash Deficit @ Age ${result.firstNegativeCashAge}</span>`;
    } else {
      solvencyBadge.innerHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-950/80 text-rose-300 border border-rose-500/40">⚠ Age ${result.depletedAge}</span>`;
    }
  }

  if (ssTotalEl) ssTotalEl.textContent = fmtCompact(result.totalLifetimeSSReceived);
  if (taxesTotalEl) taxesTotalEl.textContent = fmtCompact(result.totalLifetimeTaxes);
  if (bestStratBadge) bestStratBadge.textContent = strats.bestStrategyName;
}

/**
 * Update Charts
 */
function updateCharts(result, inputs, accumulation, strats, conversionImpact) {
  renderPostRetireBalanceChart(result);
  renderRothImpactChart(conversionImpact);
  renderCashflowChart(result);
  renderStrategyComparisonChart(strats);
  renderLifetimeChart(accumulation, result);
}

/**
 * Chart: Roth Conversion Impact (Baseline vs Optimized Trajectory)
 */
function renderRothImpactChart(conversionImpact) {
  const ctx = document.getElementById('rothImpactChart');
  if (!ctx || !conversionImpact) return;

  const baseline = conversionImpact.baselineResult;
  const optimized = conversionImpact.optimizedResult;

  const labels = optimized.ledger.map(d => `Age ${d.age} (Yr ${d.yearIndex})`);
  const optBalances = optimized.ledger.map(d => d.endTotalBalance);
  const baseBalances = baseline.ledger.map(d => d.endTotalBalance);
  const rothBalances = optimized.ledger.map(d => d.endRoth);

  if (rothImpactChartInstance) {
    rothImpactChartInstance.destroy();
  }

  rothImpactChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Optimized Balance (With Roth Conversions)',
          data: optBalances,
          borderColor: '#c084fc',
          backgroundColor: 'rgba(192, 132, 252, 0.15)',
          borderWidth: 3.5,
          fill: true,
          tension: 0.25,
          pointRadius: 3,
          pointHoverRadius: 6
        },
        {
          label: 'Baseline Balance (No Conversions)',
          data: baseBalances,
          borderColor: '#64748b',
          backgroundColor: 'rgba(100, 116, 139, 0.1)',
          borderWidth: 2.5,
          borderDash: [5, 5],
          fill: false,
          tension: 0.25,
          pointRadius: 2
        },
        {
          label: 'Tax-Free Roth Bucket Balance',
          data: rothBalances,
          borderColor: '#10b981',
          backgroundColor: '#10b981',
          borderWidth: 2,
          borderDash: [3, 3],
          fill: false,
          tension: 0.2,
          pointRadius: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: '#cbd5e1' } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${fmtCurr(ctx.raw)}`
          }
        }
      },
      scales: {
        x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { size: 10 }, callback: (v) => fmtCompact(v) }
        }
      }
    }
  });
}

/**
 * Chart 1: 25-Year Post-Retirement Balance Projection
 */
function renderPostRetireBalanceChart(result) {
  const ctx = document.getElementById('balanceChart');
  if (!ctx) return;

  const labels = result.ledger.map(d => `Age ${d.age} (Yr ${d.yearIndex})`);
  const totalBalances = result.ledger.map(d => d.endTotalBalance);
  const k401 = result.ledger.map(d => d.endK401);
  const roth = result.ledger.map(d => d.endRoth);
  const equity = result.ledger.map(d => d.endEquity);
  const fixed = result.ledger.map(d => d.endFixedIncome);
  const liquidAssets = result.ledger.map(d => d.endLiquidAssets !== undefined ? d.endLiquidAssets : (d.endCash + d.endFixedIncome + d.endEquity + d.endRoth));

  if (balanceChartInstance) {
    balanceChartInstance.destroy();
  }

  balanceChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Total Net Worth',
          data: totalBalances,
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.15)',
          borderWidth: 3.5,
          fill: true,
          tension: 0.25,
          pointRadius: 3,
          pointHoverRadius: 6
        },
        {
          label: '401(k) / Pre-Tax',
          data: k401,
          borderColor: '#f59e0b',
          backgroundColor: '#f59e0b',
          borderWidth: 2,
          borderDash: [4, 4],
          fill: false,
          tension: 0.2,
          pointRadius: 0
        },
        {
          label: 'Roth IRA (Tax-Free)',
          data: roth,
          borderColor: '#10b981',
          backgroundColor: '#10b981',
          borderWidth: 2,
          borderDash: [4, 4],
          fill: false,
          tension: 0.2,
          pointRadius: 0
        },
        {
          label: 'Equities (Taxable)',
          data: equity,
          borderColor: '#818cf8',
          backgroundColor: '#818cf8',
          borderWidth: 2,
          fill: false,
          tension: 0.2,
          pointRadius: 0
        },
        {
          label: 'Fixed Income',
          data: fixed,
          borderColor: '#a855f7',
          backgroundColor: '#a855f7',
          borderWidth: 1.5,
          fill: false,
          tension: 0.2,
          pointRadius: 0
        },
        {
          label: 'Liquid Acct (Non-401k)',
          data: liquidAssets,
          borderColor: '#f43f5e',
          backgroundColor: '#f43f5e',
          borderWidth: 2.8,
          fill: false,
          tension: 0.2,
          pointRadius: 2.5,
          pointHoverRadius: 5
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          position: 'top',
          labels: { color: '#cbd5e1', font: { family: 'Inter', size: 12 } }
        },
        tooltip: {
          backgroundColor: '#1e293b',
          titleColor: '#38bdf8',
          bodyColor: '#f1f5f9',
          borderColor: '#475569',
          borderWidth: 1,
          padding: 12,
          callbacks: {
            label: function (context) {
              return `${context.dataset.label}: ${fmtCurr(context.parsed.y)}`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: { color: '#94a3b8', font: { size: 11 } },
          grid: { color: 'rgba(255, 255, 255, 0.05)' }
        },
        y: {
          ticks: {
            color: '#94a3b8',
            font: { size: 11 },
            callback: (val) => fmtCompact(val)
          },
          grid: { color: 'rgba(255, 255, 255, 0.07)' }
        }
      }
    }
  });
}

/**
 * Chart 2: Annual Cashflow & Inflow/Outflow Breakdown
 */
function renderCashflowChart(result) {
  const ctx = document.getElementById('cashflowChart');
  if (!ctx) return;

  const labels = result.ledger.map(d => `Age ${d.age}`);
  const expenses = result.ledger.map(d => d.totalAnnualNeed);
  const ssIncomes = result.ledger.map(d => d.socialSecurityGross);
  const otherIncomes = result.ledger.map(d => (d.otherInvestmentIncome || 0) + (d.employmentIncome || 0));
  const totalDraws = result.ledger.map(d => d.totalDrawsGross);
  const taxes = result.ledger.map(d => d.totalTaxes);
  const surpluses = result.ledger.map(d => d.excessSavingsAnnual || 0);

  if (cashflowChartInstance) {
    cashflowChartInstance.destroy();
  }

  cashflowChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Total Expenses (Living + Medicare)',
          data: expenses,
          backgroundColor: 'rgba(244, 63, 94, 0.75)',
          borderColor: '#f43f5e',
          borderWidth: 1
        },
        {
          label: 'Social Security Income',
          data: ssIncomes,
          backgroundColor: 'rgba(16, 185, 129, 0.8)',
          borderColor: '#10b981',
          borderWidth: 1
        },
        {
          label: 'Work / Rental / Other Income',
          data: otherIncomes,
          backgroundColor: 'rgba(34, 211, 238, 0.8)',
          borderColor: '#22d3ee',
          borderWidth: 1
        },
        {
          label: 'Portfolio Drawdown',
          data: totalDraws,
          backgroundColor: 'rgba(56, 189, 248, 0.8)',
          borderColor: '#38bdf8',
          borderWidth: 1
        },
        {
          label: 'Taxes Paid',
          data: taxes,
          backgroundColor: 'rgba(245, 158, 11, 0.75)',
          borderColor: '#f59e0b',
          borderWidth: 1
        },
        {
          label: 'Reinvested Surplus Savings',
          data: surpluses,
          backgroundColor: 'rgba(45, 212, 191, 0.85)',
          borderColor: '#2dd4bf',
          borderWidth: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#cbd5e1' } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${fmtCurr(ctx.parsed.y)}`
          }
        }
      },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
        y: {
          ticks: { color: '#94a3b8', callback: (v) => fmtCompact(v) },
          grid: { color: 'rgba(255, 255, 255, 0.07)' }
        }
      }
    }
  });
}

/**
 * Chart 3: Compare 3 Drawdown Strategies
 */
function renderStrategyComparisonChart(strats) {
  const ctx = document.getElementById('strategyChart');
  if (!ctx) return;

  const sample = strats.comparison[0].data.ledger;
  const labels = sample.map(d => `Age ${d.age}`);

  const colors = {
    sequential: '#38bdf8',
    tax_optimized: '#10b981',
    pro_rata: '#f59e0b'
  };

  const datasets = strats.comparison.map(item => ({
    label: item.name,
    data: item.data.ledger.map(d => d.endTotalBalance),
    borderColor: colors[item.key] || '#94a3b8',
    backgroundColor: 'transparent',
    borderWidth: 2.8,
    tension: 0.25,
    pointRadius: 2
  }));

  if (strategyChartInstance) {
    strategyChartInstance.destroy();
  }

  strategyChartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#cbd5e1' } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${fmtCurr(ctx.parsed.y)}`
          }
        }
      },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255, 255, 255, 0.05)' } },
        y: {
          ticks: { color: '#94a3b8', callback: (v) => fmtCompact(v) },
          grid: { color: 'rgba(255, 255, 255, 0.07)' }
        }
      }
    }
  });
}

/**
 * Chart 4: Full Lifetime View (Accumulation + Decumulation)
 */
function renderLifetimeChart(acc, decum) {
  const ctx = document.getElementById('lifetimeChart');
  if (!ctx) return;

  const accLabels = acc.trajectory.map(d => `Age ${d.age}`);
  const decLabels = decum.ledger.slice(1).map(d => `Age ${d.age}`);
  const allLabels = [...accLabels, ...decLabels];

  const accBalances = acc.trajectory.map(d => d.totalBalance);
  const decBalances = decum.ledger.slice(1).map(d => d.endTotalBalance);
  const allBalances = [...accBalances, ...decBalances];

  if (lifetimeChartInstance) {
    lifetimeChartInstance.destroy();
  }

  lifetimeChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: allLabels,
      datasets: [
        {
          label: 'Total Net Worth Progression',
          data: allBalances,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.15)',
          borderWidth: 3,
          fill: true,
          tension: 0.25,
          pointRadius: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#cbd5e1' } },
        tooltip: {
          callbacks: {
            label: (ctx) => `Net Worth: ${fmtCurr(ctx.parsed.y)}`
          }
        }
      },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255, 255, 255, 0.05)' } },
        y: {
          ticks: { color: '#94a3b8', callback: (v) => fmtCompact(v) },
          grid: { color: 'rgba(255, 255, 255, 0.07)' }
        }
      }
    }
  });
}

/**
 * Switch Chart Views
 */
function showChartTab(tab) {
  document.querySelectorAll('.chart-view-panel').forEach(p => p.classList.add('hidden'));
  const panel = document.getElementById(`panel_${tab}`);
  if (panel) panel.classList.remove('hidden');
}

/**
 * Render year-by-year detailed ledger table (Pre-Retirement working years + Post-Retirement decumulation)
 */
function renderLedgerTable(ledger, preRetirementLedger = []) {
  const tbody = document.getElementById('ledgerTableBody');
  if (!tbody) return;

  tbody.innerHTML = '';

  const allRows = [...(preRetirementLedger || []), ...(ledger || [])];

  allRows.forEach(row => {
    const tr = document.createElement('tr');
    if (row.isPreRetirement) {
      tr.className = 'border-b border-sky-900/50 bg-sky-950/20 hover:bg-sky-950/40 text-[11px] font-mono transition-colors';
    } else if (row.isCashNegative) {
      tr.className = 'border-b border-rose-900/60 bg-rose-950/35 hover:bg-rose-950/55 text-[11px] font-mono transition-colors';
    } else if (row.isCashShortfall) {
      tr.className = 'border-b border-amber-900/50 bg-amber-950/25 hover:bg-amber-950/45 text-[11px] font-mono transition-colors';
    } else {
      tr.className = 'border-b border-slate-800/80 hover:bg-slate-800/60 text-[11px] font-mono transition-colors';
    }

    const savingsBadge = row.excessSavingsMonthly > 0 
      ? `<span class="inline-flex items-center px-1 py-0.5 rounded text-[10px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-500/40">+${fmtCurr(row.excessSavingsMonthly)}</span>`
      : `<span class="text-slate-600 font-normal">$0</span>`;

    let k401Html = '<span class="text-slate-600 text-[10px]">Locked</span>';
    if (row.isPreRetirement) {
      k401Html = (row.contribution401k || 0) > 0
        ? `<span class="text-emerald-300 font-semibold" title="Pre-tax 401(k) contribution">+${fmtCurr(row.contribution401k)}</span>`
        : '<span class="text-slate-600 text-[10px]">$0</span>';
    } else if (row.is401kEligible) {
      if (row.age >= 73 && row.rmdRequired > 0) {
        if (row.isRmdElevated) {
          k401Html = `
            <div class="rmd-tooltip-wrapper cursor-help">
              <div class="rmd-tooltip-popup font-sans">
                <div class="font-bold text-amber-300 text-[11px] mb-1 flex items-center space-x-1">
                  <span>⚠️ IRS Mandatory RMD</span>
                </div>
                <div class="text-[10px] text-slate-300">Mandatory RMD: <strong class="text-amber-200 font-mono">${fmtCurr(row.rmdRequired)}</strong></div>
                <div class="text-[10px] text-slate-400">Planned Draw: <span class="text-slate-200 font-mono">${fmtCurr(row.plannedDraw401k)}</span></div>
                <div class="text-[9px] text-emerald-400 mt-1 border-t border-slate-700/70 pt-0.5 font-medium">✓ Elevated to avoid 25% IRS penalty</div>
              </div>
              <span class="mr-1 text-[9px] px-1 py-0.5 rounded bg-amber-950/90 text-amber-300 border border-amber-500/40 font-mono font-semibold">RMD</span>
              <span>${fmtCurr(row.draw401k)}</span>
            </div>
          `;
        } else {
          k401Html = `
            <div class="rmd-tooltip-wrapper cursor-help">
              <div class="rmd-tooltip-popup font-sans">
                <div class="font-bold text-emerald-400 text-[11px] mb-1">
                  ✓ <span>RMD Satisfied</span>
                </div>
                <div class="text-[10px] text-slate-300">Mandatory RMD: <span class="text-emerald-200 font-mono">${fmtCurr(row.rmdRequired)}</span></div>
                <div class="text-[10px] text-slate-300">Actual Draw: <span class="text-white font-mono">${fmtCurr(row.draw401k)}</span></div>
                <div class="text-[9px] text-slate-400 mt-1 border-t border-slate-700/70 pt-0.5">Withdrawal exceeds minimum</div>
              </div>
              <span class="mr-1 text-[9px] text-emerald-400 font-mono font-bold">✓</span>
              <span>${fmtCurr(row.draw401k)}</span>
            </div>
          `;
        }
      } else {
        k401Html = fmtCurr(row.draw401k);
      }
    }

    // Format Healthcare cell with ACA (Obamacare) Silver (<65), ACA Subsidies, and/or Medicare + IRMAA (65+)
    let medicareHtml = '';
    const acaAmt = row.acaCost || 0;
    const acaGross = row.acaGrossCost || acaAmt;
    const acaSub = row.acaSubsidy || 0;
    const medOnlyAmt = row.medicareOnlyTotal !== undefined ? row.medicareOnlyTotal : (row.totalMedicare - acaAmt);
    const hasAcaCoverage = (row.acaCoveredCount || 0) > 0 && acaGross > 0;

    if (!row.totalMedicare && !hasAcaCoverage) {
      medicareHtml = '<span class="text-slate-600">$0</span>';
    } else if (hasAcaCoverage && medOnlyAmt > 0) {
      const subLine = acaSub > 0
        ? `<div class="text-[10px] text-emerald-300">ACA Subsidy (${row.isMedicaidEligible ? 'Medicaid <138% FPL' : row.acaFplPct + '% FPL'}): <span class="font-mono">-${fmtCurr(acaSub)}</span></div>`
        : (row.isAcaCliffTriggered ? `<div class="text-[10px] text-amber-300">⚠️ MAGI &gt; 400% FPL (${row.acaFplPct}%) — $0 subsidy</div>` : '');
      medicareHtml = `
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-sky-300 text-xs mb-1">ACA Silver + Medicare Bridge</div>
            <div class="text-[10px] text-slate-300">ACA Silver Gross (${row.acaCoveredCount} &lt;65): <span class="text-sky-200 font-mono">${fmtCurr(acaGross)}</span></div>
            ${subLine}
            <div class="text-[10px] text-slate-300">ACA Net Out-of-Pocket: <span class="text-sky-300 font-mono">${fmtCurr(acaAmt)}</span></div>
            <div class="text-[10px] text-slate-300">Medicare (${row.medicareCoveredCount} 65+): <span class="text-rose-200 font-mono">${fmtCurr(medOnlyAmt)}</span></div>
            ${row.isIrmaaTriggered ? `<div class="text-[10px] text-amber-300">Includes IRMAA Tier ${row.irmaaTier}: <span class="font-mono">+${fmtCurr(row.irmaaSurcharge)}</span></div>` : ''}
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total: <span class="font-mono">${fmtCurr(row.totalMedicare)}</span></div>
          </div>
          <span class="mr-1 px-1 py-0.5 text-[8px] ${acaSub > 0 ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40' : 'bg-sky-950/90 text-sky-300 border-sky-500/40'} border rounded font-mono font-bold">ACA+M</span>
          <span>${fmtCurr(row.totalMedicare)}</span>
        </div>
      `;
    } else if (hasAcaCoverage) {
      const badgeText = row.isMedicaidEligible ? 'MEDICAID' : (acaSub > 0 ? 'ACA-SUB' : 'ACA');
      const badgeCls = acaSub > 0
        ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
        : (row.isAcaCliffTriggered ? 'bg-amber-950/90 text-amber-300 border-amber-500/40' : 'bg-sky-950/90 text-sky-300 border-sky-500/40');
      const subDetail = acaSub > 0
        ? `<div class="text-[10px] text-emerald-300">Gov. Subsidy (${row.isMedicaidEligible ? '<138% FPL Medicaid' : row.acaFplPct + '% FPL'}): <strong class="font-mono">-${fmtCurr(acaSub)}/yr</strong></div>`
        : (row.isAcaCliffTriggered ? `<div class="text-[10px] text-amber-300">⚠️ MAGI &gt; 400% FPL (${row.acaFplPct}%) — $0 subsidy</div>` : '');
      medicareHtml = `
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-sky-300 text-xs mb-1">ACA (Obamacare) Silver Plan</div>
            <div class="text-[10px] text-slate-300">Covered Persons (&lt; Age 65): <span class="text-white font-mono">${row.acaCoveredCount || 1}</span></div>
            <div class="text-[10px] text-slate-300">Gross Silver Premium: <span class="text-sky-200 font-mono">${fmtCurr(acaGross)}/yr</span></div>
            ${subDetail}
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Net Out-of-Pocket: <span class="font-mono">${fmtCurr(acaAmt)}/yr</span></div>
          </div>
          <span class="mr-1 px-1 py-0.5 text-[8px] ${badgeCls} border rounded font-mono font-bold">${badgeText}</span>
          <span>${fmtCurr(row.totalMedicare)}</span>
        </div>
      `;
    } else if (row.isIrmaaTriggered) {
      medicareHtml = `
        <div class="rmd-tooltip-wrapper">
          <div class="rmd-tooltip-popup">
            <div class="font-bold text-amber-400 text-xs mb-1">⚠️ IRMAA Tier ${row.irmaaTier} Triggered</div>
            <div class="text-[10px] text-slate-300">Base Medicare: <span class="text-white font-mono">${fmtCurr(row.totalMedicare - row.irmaaSurcharge)}</span></div>
            <div class="text-[10px] text-amber-300">IRMAA Surcharge: <span class="text-amber-300 font-mono">+${fmtCurr(row.irmaaSurcharge)}/yr</span></div>
            <div class="text-[9px] text-slate-400 mt-1 border-t border-slate-700/70 pt-0.5">MAGI exceeded IRMAA Tier ${row.irmaaTier} threshold</div>
          </div>
          <span class="mr-1 px-1 py-0.5 text-[8px] bg-amber-950/80 text-amber-300 border border-amber-500/40 rounded font-mono font-bold">T${row.irmaaTier}</span>
          <span>${fmtCurr(row.totalMedicare)}</span>
        </div>
      `;
    } else {
      medicareHtml = fmtCurr(row.totalMedicare);
    }

    // Format Liquid Acct cell (All Non-401k: Cash + Fixed Income + Equity + Roth IRA)
    // Shows badges when Cash hits $0 and pulls from Roth/Fixed/Equity, or alerts if Liquid Acct goes negative
    let cashAcctHtml = '';
    const totalSpendingRow = (row.totalAnnualNeed || 0) + (row.totalTaxes || 0);
    const displayLiquidAcct = row.endLiquidAssets !== undefined
      ? row.endLiquidAssets
      : ((row.endCash || 0) + (row.endFixedIncome || 0) + (row.endEquity || 0) + (row.endRoth || 0));
    const pulledSources = [];
    if ((row.drawFixed || 0) > 0) pulledSources.push({ label: 'Fixed Income', short: 'FIX', amt: row.drawFixed, cls: 'text-purple-300' });
    if ((row.drawEquity || 0) > 0) pulledSources.push({ label: 'Equity (Brokerage)', short: 'EQ', amt: row.drawEquity, cls: 'text-indigo-300' });
    if ((row.drawRoth || 0) > 0) pulledSources.push({ label: 'Roth IRA (Tax-Free)', short: 'ROTH', amt: row.drawRoth, cls: 'text-emerald-300' });

    const liquidRothBal = row.endLiquidRoth !== undefined ? row.endLiquidRoth : (row.endRoth || 0);
    const convertedRothBal = row.endConvertedRoth || 0;
    const liquidBreakdownRows = `
      <div class="text-[10px] text-slate-300">Cash Reserve: <span class="text-cyan-200 font-mono">${fmtCurr(row.endCash)}</span></div>
      <div class="text-[10px] text-slate-300">Fixed Income: <span class="text-purple-200 font-mono">${fmtCurr(row.endFixedIncome)}</span></div>
      <div class="text-[10px] text-slate-300">Equity (Taxable): <span class="text-indigo-200 font-mono">${fmtCurr(row.endEquity)}</span></div>
      <div class="text-[10px] text-slate-300">Original Roth IRA: <span class="text-emerald-300 font-mono">${fmtCurr(liquidRothBal)}</span></div>
      ${convertedRothBal > 0 ? `<div class="text-[9px] text-slate-400 italic">401(k)→Roth Converted (excl.): <span class="font-mono">${fmtCurr(convertedRothBal)}</span></div>` : ''}
    `;

    if (row.isCashNegative) {
      cashAcctHtml = `
        <div class="rmd-tooltip-wrapper cursor-help inline-flex items-center justify-end gap-1">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-rose-400 text-[11px] mb-1">🚨 Liquid Acct Negative (Unfunded)</div>
            <div class="text-[10px] text-slate-300">Available Liquid (Non-401k): <span class="text-white font-mono">${fmtCurr(row.availableCashBeforeDraw)}</span></div>
            <div class="text-[10px] text-slate-300">Total Spending: <span class="text-rose-300 font-mono">${fmtCurr(totalSpendingRow)}</span></div>
            <div class="text-[10px] text-rose-200 font-semibold">Unfunded Deficit: <strong class="font-mono">-${fmtCurr(row.cashDeficit)}</strong></div>
            <div class="text-[10px] text-slate-300 mt-0.5">${row.cashNegativeReason || 'Outflows exceed all liquid & eligible accounts'}</div>
            <div class="text-[9px] text-slate-400 mt-1 border-t border-slate-700/70 pt-0.5">Balance floored at $0 (cannot be negative)</div>
          </div>
          <span class="px-1.5 py-0.5 text-[9px] bg-rose-950/95 text-rose-300 border border-rose-500/60 rounded font-mono font-bold">⚠ -${fmtCompact(row.cashDeficit).replace('$', '$')}</span>
          <span class="text-rose-400 font-bold">$0</span>
        </div>
      `;
    } else if (row.isCashShortfall) {
      cashAcctHtml = `
        <div class="rmd-tooltip-wrapper cursor-help inline-flex items-center justify-end gap-1">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-amber-300 text-[11px] mb-1">⚠️ Liquid Acct Below Spending</div>
            <div class="text-[10px] text-slate-300">Available Liquid (Non-401k): <span class="text-white font-mono">${fmtCurr(row.availableCashBeforeDraw)}</span></div>
            <div class="text-[10px] text-slate-300">Total Spending (Exp+Med+Tax): <span class="text-rose-300 font-mono">${fmtCurr(totalSpendingRow)}</span></div>
            <div class="text-[10px] text-amber-200 font-semibold">Shortfall Gap: <strong class="font-mono">-${fmtCurr(row.cashShortfallAmount)}</strong></div>
            <div class="text-[9px] text-emerald-300 mt-1 border-t border-slate-700/70 pt-0.5">✓ Covered by 401(k) draws (Ending Liquid: ${fmtCurr(displayLiquidAcct)})</div>
          </div>
          <span class="px-1.5 py-0.5 text-[9px] bg-amber-950/90 text-amber-300 border border-amber-500/50 rounded font-mono font-semibold">⚠ -${fmtCompact(row.cashShortfallAmount).replace('$', '$')}</span>
          <span class="text-amber-300 font-semibold">${fmtCurr(displayLiquidAcct)}</span>
        </div>
      `;
    } else if (pulledSources.length > 0) {
      const badgeLabel = pulledSources.length === 1 ? pulledSources[0].short : pulledSources.map(s => s.short).join('+');
      const pulledLines = pulledSources
        .map(s => `<div class="text-[10px] ${s.cls}">Pulled from ${s.label}: <strong class="font-mono">${fmtCurr(s.amt)}</strong></div>`)
        .join('');
      cashAcctHtml = `
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-emerald-300 text-xs mb-1">💡 Cash Reserve Out — Liquid Draw</div>
            ${pulledLines}
            <div class="mt-1 pt-1 border-t border-slate-700/70">
              ${liquidBreakdownRows}
            </div>
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total Liquid Acct: <span class="font-mono">${fmtCurr(displayLiquidAcct)}</span></div>
          </div>
          <span class="mr-1 px-1 py-0.5 text-[8px] bg-emerald-950/90 text-emerald-300 border border-emerald-500/40 rounded font-mono font-bold">${badgeLabel}</span>
          <span class="text-cyan-300">${fmtCurr(displayLiquidAcct)}</span>
        </div>
      `;
    } else {
      const inflowLines = row.cashInflowTotal > 0
        ? `<div class="text-[10px] text-slate-300">Unused Money Added: <span class="text-emerald-300 font-mono">+${fmtCurr(row.excessSavingsAnnual)}</span></div>
           <div class="text-[10px] text-slate-300">Cash Interest/Gains: <span class="text-teal-300 font-mono">+${fmtCurr(row.cashGainsEarned)}</span></div>`
        : '';
      cashAcctHtml = `
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-cyan-300 text-[11px] mb-1">Liquid Assets (All Non-401k)</div>
            ${liquidBreakdownRows}
            ${inflowLines}
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total Liquid Acct: <strong class="font-mono">${fmtCurr(displayLiquidAcct)}</strong></div>
          </div>
          <span class="text-cyan-300">${fmtCurr(displayLiquidAcct)}</span>
        </div>
      `;
    }

    const totalWorkAndOtherInc = (row.employmentIncome || 0) + (row.otherInvestmentIncome || 0);
    let workOtherHtml = '<span class="text-slate-600">$0</span>';
    if (totalWorkAndOtherInc > 0) {
      if ((row.employmentIncome || 0) > 0 && (row.otherInvestmentIncome || 0) > 0) {
        workOtherHtml = `
          <div class="rmd-tooltip-wrapper cursor-help">
            <div class="rmd-tooltip-popup font-sans">
              <div class="font-bold text-teal-300 text-[11px] mb-1">Work &amp; Other Income</div>
              <div class="text-[10px] text-slate-300">Employment: <span class="text-sky-300 font-mono">${fmtCurr(row.employmentIncome)}</span></div>
              <div class="text-[10px] text-slate-300">Rental / Other: <span class="text-teal-300 font-mono">${fmtCurr(row.otherInvestmentIncome)}</span></div>
            </div>
            <span>${fmtCurr(totalWorkAndOtherInc)}</span>
          </div>
        `;
      } else {
        workOtherHtml = fmtCurr(totalWorkAndOtherInc);
      }
    }

    const brokerCashTotal = (row.drawEquity || 0) + (row.drawFixed || 0) + (row.drawCash || 0) + (row.drawRoth || 0);
    const brokerCashHtml = brokerCashTotal > 0
      ? `
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-indigo-300 text-[11px] mb-1">Brokerage &amp; Cash Draws</div>
            <div class="text-[10px] text-slate-300">Equity Draw: <span class="text-indigo-200 font-mono">${fmtCurr(row.drawEquity)}</span></div>
            <div class="text-[10px] text-slate-300">Fixed Income Draw: <span class="text-purple-200 font-mono">${fmtCurr(row.drawFixed)}</span></div>
            <div class="text-[10px] text-slate-300">Cash Account Draw: <span class="text-cyan-200 font-mono">${fmtCurr(row.drawCash)}</span></div>
            <div class="text-[10px] text-slate-300">Roth IRA (Tax-Free Cash): <span class="text-emerald-300 font-mono">${fmtCurr(row.drawRoth)}</span></div>
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total: <span class="font-mono">${fmtCurr(brokerCashTotal)}</span></div>
          </div>
          <span>${fmtCurr(brokerCashTotal)}</span>
        </div>
      `
      : '<span class="text-slate-600">$0</span>';

    const travelAmt = row.annualTravelExpense || 0;
    const livingPlusTravel = (row.annualLivingExpense || 0) + travelAmt;
    const livingExpHtml = `
      <div class="rmd-tooltip-wrapper cursor-help">
        <div class="rmd-tooltip-popup font-sans">
          <div class="font-bold text-rose-300 text-[11px] mb-1">Living &amp; Travel Expenses</div>
          <div class="text-[10px] text-slate-300">Base Living Exp: <span class="text-rose-200 font-mono">${fmtCurr(row.annualLivingExpense)}</span></div>
          <div class="text-[10px] ${travelAmt > 0 ? 'text-amber-300' : 'text-slate-400'}">✈ Annual Travel: <span class="font-mono">${travelAmt > 0 ? '+' + fmtCurr(travelAmt) : '$0'}</span></div>
          <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Combined: <span class="font-mono">${fmtCurr(livingPlusTravel)}</span></div>
        </div>
        ${travelAmt > 0 ? '<span class="mr-1 text-[9px] text-amber-300">✈</span>' : ''}
        <span>${fmtCurr(livingPlusTravel)}</span>
      </div>
    `;

    const yrCellHtml = row.isPreRetirement
      ? `<span class="inline-flex items-center gap-1"><span class="px-1 py-0.2 text-[8px] rounded bg-sky-950/90 text-sky-300 border border-sky-500/40 font-bold">PRE</span><span>Yr ${row.yearIndex}</span></span>`
      : `Yr ${row.yearIndex}`;

    tr.innerHTML = `
      <td class="px-1 py-1.5 text-center text-slate-400 whitespace-nowrap">${yrCellHtml}</td>
      <td class="px-1 py-1.5 text-center text-sky-400 font-bold whitespace-nowrap">${row.age}</td>
      <td class="px-1 py-1.5 text-right text-slate-200 whitespace-nowrap">${fmtCurr(row.startBalance)}</td>
      <td class="px-1 py-1.5 text-right text-rose-300 whitespace-nowrap">${livingExpHtml}</td>
      <td class="px-1 py-1.5 text-right text-rose-400/90 whitespace-nowrap text-[10px]">${medicareHtml}</td>
      <td class="px-1 py-1.5 text-right text-emerald-400 whitespace-nowrap font-medium">${fmtCurr(row.socialSecurityGross)}</td>
      <td class="px-1 py-1.5 text-right text-teal-300 whitespace-nowrap">${workOtherHtml}</td>
      <td class="px-1 py-1.5 text-right text-amber-300 whitespace-nowrap">${k401Html}</td>
      <td class="px-1 py-1.5 text-right text-purple-300 whitespace-nowrap">${row.rothConversion > 0 ? fmtCurr(row.rothConversion) : '<span class="text-slate-600">$0</span>'}</td>
      <td class="px-1 py-1.5 text-right text-indigo-300 whitespace-nowrap">${brokerCashHtml}</td>
      <td class="px-1 py-1.5 text-right text-orange-300 whitespace-nowrap font-mono">
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-orange-300 text-[11px] mb-1">Taxable Ordinary Income</div>
            <div class="text-[10px] text-slate-300">Fixed + Cash Interest: <span class="text-cyan-200 font-mono">${fmtCurr(row.taxableInterest || 0)}</span></div>
            <div class="text-[10px] text-slate-300">Taxable Social Security: <span class="text-emerald-300 font-mono">${fmtCurr(row.taxableSS || 0)}</span></div>
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">After Std Deduction: <span class="font-mono">${fmtCurr(row.taxableIncome)}</span></div>
          </div>
          <span>${fmtCurr(row.taxableIncome)}</span>
        </div>
      </td>
      <td class="px-1 py-1.5 text-right text-orange-400 whitespace-nowrap">
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-orange-300 text-[11px] mb-1">Tax Breakdown</div>
            <div class="text-[10px] text-slate-300">Federal Tax: <span class="text-orange-200 font-mono">${fmtCurr(row.fedTax || 0)}</span></div>
            <div class="text-[10px] text-slate-300">State Tax: <span class="text-orange-200 font-mono">${fmtCurr(row.stateTax || 0)}</span></div>
            <div class="text-[10px] ${(row.ficaTax || 0) > 0 ? 'text-sky-300' : 'text-slate-400'}">FICA (SS+Med): <span class="font-mono">${fmtCurr(row.ficaTax || 0)}</span></div>
            <div class="text-[9px] text-slate-400 mt-0.5">${(row.ficaTax || 0) > 0 ? 'Withheld on earned wages while working' : '$0 FICA on retirement income'}</div>
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total Tax: <span class="font-mono">${fmtCurr(row.totalTaxes)}</span></div>
          </div>
          <span>${fmtCurr(row.totalTaxes)}</span>
        </div>
      </td>
      <td class="px-1 py-1.5 text-right text-rose-300 font-semibold whitespace-nowrap">
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-rose-300 text-[11px] mb-1">Total Annual Outflow</div>
            <div class="text-[10px] text-slate-300">Base Living Exp: <span class="text-rose-200 font-mono">${fmtCurr(row.annualLivingExpense)}</span></div>
            <div class="text-[10px] ${travelAmt > 0 ? 'text-amber-300' : 'text-slate-400'}">✈ Annual Travel: <span class="font-mono">${fmtCurr(travelAmt)}</span></div>
            <div class="text-[10px] text-slate-300">Health / Med: <span class="text-rose-200 font-mono">${fmtCurr(row.totalMedicare)}</span></div>
            <div class="text-[10px] text-slate-300">Taxes (Fed+State): <span class="text-orange-300 font-mono">${fmtCurr(row.totalTaxes)}</span></div>
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total: <span class="font-mono">${fmtCurr(totalSpendingRow)}</span></div>
          </div>
          <span>${fmtCurr(totalSpendingRow)}</span>
        </div>
      </td>
      <td class="px-1 py-1.5 text-right whitespace-nowrap">${cashAcctHtml}</td>
      <td class="px-1 py-1.5 text-right whitespace-nowrap">${savingsBadge}</td>
      <td class="px-1 py-1.5 text-right text-teal-400 whitespace-nowrap">${fmtCurr(row.growthEarned)}</td>
      <td class="px-1 py-1.5 text-right font-bold whitespace-nowrap ${row.endTotalBalance > 0 ? 'text-sky-300' : 'text-rose-400'}">
        <div class="rmd-tooltip-wrapper cursor-help">
          <div class="rmd-tooltip-popup font-sans">
            <div class="font-bold text-sky-300 text-[11px] mb-1">Ending Net Worth Breakdown</div>
            <div class="text-[10px] text-slate-300">401(k) / Pre-Tax: <span class="text-amber-300 font-mono">${fmtCurr(row.endK401 || 0)}</span></div>
            <div class="text-[10px] text-slate-300">Roth IRA (Tax-Free): <span class="text-emerald-300 font-mono">${fmtCurr(row.endRoth || 0)}</span></div>
            ${(row.endConvertedRoth || 0) > 0 ? `<div class="text-[9px] text-purple-300 pl-2">↳ incl. 401(k)→Roth: <span class="font-mono">${fmtCurr(row.endConvertedRoth)}</span></div>` : ''}
            <div class="text-[10px] text-slate-300">Equity (Taxable): <span class="text-indigo-300 font-mono">${fmtCurr(row.endEquity || 0)}</span></div>
            <div class="text-[10px] text-slate-300">Fixed Income: <span class="text-purple-200 font-mono">${fmtCurr(row.endFixedIncome || 0)}</span></div>
            <div class="text-[10px] text-slate-300">Cash Reserve: <span class="text-cyan-200 font-mono">${fmtCurr(row.endCash || 0)}</span></div>
            <div class="text-[10px] text-white mt-0.5 border-t border-slate-700/70 pt-0.5 font-semibold">Total End Balance: <span class="font-mono">${fmtCurr(row.endTotalBalance)}</span></div>
          </div>
          <span>${fmtCurr(row.endTotalBalance)}</span>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

/**
 * Update smart strategy insights and tips
 */
function updateStrategyRecommendations(strats, result, inputs) {
  const container = document.getElementById('strategyInsights');
  if (!container) return;

  const best = strats.comparison[0];
  const worst = strats.comparison[strats.comparison.length - 1];
  const delta = best.data.finalNetWorth - worst.data.finalNetWorth;

  const ssAt65Annual = (inputs.ss65 || 0) * 12;
  const ssAt67Annual = (inputs.ss67 || 0) * 12;
  const ssGainPerYear = ssAt67Annual - ssAt65Annual;

  let fixedSavingsNotice = '';
  if (result.totalLifetimeExcessSavings > 0 || result.totalLifetimeCashGains > 0) {
    fixedSavingsNotice = `
      <div class="mt-2.5 pt-2 border-t border-sky-500/20 text-xs text-cyan-200">
        💰 <strong>Cash Account Accumulation:</strong> Unused money (<strong>${fmtCurr(result.totalLifetimeExcessSavings)}</strong>) and cash interest gains (<strong>${fmtCurr(result.totalLifetimeCashGains)}</strong>) flow into your Cash Account, ending at <strong>${fmtCurr(result.finalCashBalance)}</strong>.
      </div>
    `;
  }

  const rmdActive = result.ledger.find(r => r.age >= 73 && r.rmdRequired > 0);
  let rmdNotice = '';
  if (rmdActive) {
    rmdNotice = `
      <div class="mt-2.5 pt-2 border-t border-slate-700/60 text-xs text-amber-200/90">
        ⚖️ <strong>IRS RMD Mandate (Age 73+):</strong> Required Minimum Distributions start at <strong>${fmtCurr(rmdActive.rmdRequired)}/yr</strong> at Age ${rmdActive.age}. Planned draws below the RMD are automatically elevated to satisfy IRS rules and avoid penalty.
      </div>
    `;
  }

  container.innerHTML = `
    <div class="p-4 rounded-xl bg-sky-950/40 border border-sky-500/30 text-sm">
      <div class="flex items-center space-x-2 text-sky-400 font-semibold mb-2">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
        <span>Recommended Strategy: ${best.name}</span>
      </div>
      <p class="text-slate-300 leading-relaxed">
        Adopting <strong>${best.name}</strong> preserves an additional <strong>${fmtCurr(delta)}</strong> over ${worst.name} across the 25-year retirement horizon by minimizing premature tax hits and allowing tax-advantaged buckets to compound longer.
      </p>
      ${fixedSavingsNotice}
    </div>

    <div class="p-4 rounded-xl bg-slate-800/60 border border-slate-700 text-sm">
      <div class="flex items-center space-x-2 text-emerald-400 font-semibold mb-2">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        <span>401(k) &amp; Social Security Timing Impact</span>
      </div>
      <p class="text-slate-300 leading-relaxed">
        Claiming Social Security at Full Retirement Age (67) vs 65 yields <strong>${fmtCurr(ssGainPerYear)}/year</strong> more guaranteed COLA income for the primary earner, reducing draw pressure on 401(k) and letting tax-deferred assets grow longer until 401(k) draw age (Age ${inputs.withdrawalAge401k || 65}).${inputs.spouseSSMode !== 'none' ? ` Spousal Social Security (${inputs.spouseSSMode === 'half_primary' ? '50% of primary' : 'custom'} starting at spouse age ${inputs.spouseClaimAge || 67}) adds additional guaranteed household inflation-protected income.` : ''}
      </p>
      ${rmdNotice}
    </div>
  `;
}

/**
 * Export table to CSV
 */
function exportLedgerToCsv() {
  if (!currentResult || !currentResult.ledger) return;

  const headers = [
    'Year', 'Age', '401k Eligible', 'Starting Balance', 'Living Expense Base', 'Annual Travel Expense',
    'Medicare Part A', 'Medicare Part B', 'Medicare Part C', 'Medicare Part D',
    'Medigap', 'ACA Silver Net (<65)', 'ACA Subsidy Saved', 'IRMAA Surcharge', 'IRMAA Tier', 'Total Annual Need', 'Primary SS', 'Spouse SS', 'Total Social Security Received', 'Employment Income', 'Other Investment/Rental Income', '401k Draw',
    'Mandatory RMD', 'Planned 401k Draw', 'RMD Elevated', 'Roth Conversion',
    'Brokerage/Cash Draw', 'Taxable Interest (Fixed+Cash)', 'Taxable Income', 'Taxes Paid', 'Excess Savings (Annual)', 'Excess Savings (Monthly)',
    'Growth Earned', 'Ending Total Balance', 'Ending 401k', 'Ending Roth', 'Ending Equity',
    'Ending Fixed Income', 'Total Expense (Living+Medicare+Tax)', 'Ending Cash Account', 'Cash Gains Earned', 'Available Cash Minus Spending', 'Cash Shortfall Alert', 'Cash Negative Alert', 'Cash Deficit'
  ];

  const allExportRows = [...(currentResult.preRetirementLedger || []), ...currentResult.ledger];
  const rows = allExportRows.map(r => [
    r.yearIndex,
    r.age,
    r.is401kEligible ? 'Yes' : 'No',
    r.startBalance,
    r.annualLivingExpense,
    r.annualTravelExpense || 0,
    r.medicarePartA,
    r.medicarePartB,
    r.medicarePartC,
    r.medicarePartD,
    r.medigap,
    r.acaCost || 0,
    r.acaSubsidy || 0,
    r.irmaaSurcharge || 0,
    r.isIrmaaTriggered ? `Tier ${r.irmaaTier}` : 'None',
    r.totalAnnualNeed,
    r.primarySS !== undefined ? r.primarySS : r.socialSecurityGross,
    r.spouseSS !== undefined ? r.spouseSS : 0,
    r.socialSecurityGross,
    r.employmentIncome || 0,
    r.otherInvestmentIncome || 0,
    r.draw401k,
    r.rmdRequired || 0,
    r.plannedDraw401k || r.draw401k,
    r.isRmdElevated ? 'Yes' : 'No',
    r.rothConversion || 0,
    (r.drawEquity + r.drawFixed + r.drawCash),
    r.taxableInterest || 0,
    r.taxableIncome,
    r.totalTaxes,
    r.excessSavingsAnnual,
    r.excessSavingsMonthly,
    r.growthEarned,
    r.endTotalBalance,
    r.endK401,
    r.endRoth,
    r.endEquity,
    r.endFixedIncome,
    (r.totalAnnualNeed || 0) + (r.totalTaxes || 0),
    r.endCash,
    r.cashGainsEarned || 0,
    r.cashNetBeforeLiquidation !== undefined ? r.cashNetBeforeLiquidation : 0,
    r.isCashShortfall ? 'Yes' : 'No',
    r.isCashNegative ? 'Yes' : 'No',
    r.cashDeficit || 0
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map(e => e.join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Retirement_Plan_25Year_Projection_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
