/**
 * 🦖 T-REX CALCULATOR — Script Engine
 * 
 * Fitur:
 * - Operasi dasar (+, −, ×, ÷) dan tambahan (%, x², √)
 * - Dark/Light mode (LocalStorage)
 * - Riwayat perhitungan (LocalStorage, max 20)
 * - Keyboard support lengkap
 * - Copy ke clipboard
 * - Efek suara (Web Audio API)
 * - Animated particles background
 * - Error handling komprehensif
 */

'use strict';

// ============================================
// State Management
// ============================================

const state = {
  currentInput: '0',
  previousInput: '',
  operator: null,
  shouldResetDisplay: false,
  lastResult: null,
  history: [],
  maxHistory: 20,
  audioEnabled: true,
};

// ============================================
// DOM Cache
// ============================================

const DOM = {
  display: document.getElementById('display'),
  expression: document.getElementById('expression'),
  copyBtn: document.getElementById('copy-btn'),
  themeToggle: document.getElementById('theme-toggle'),
  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  historyClear: document.getElementById('history-clear'),
  historyCount: document.getElementById('history-count'),
  mobileHistoryToggle: document.getElementById('mobile-history-toggle'),
  panelHistory: document.getElementById('panel-history'),
  particles: document.getElementById('particles'),
  toast: document.getElementById('toast'),
  buttons: document.querySelectorAll('.btn'),
};

// ============================================
// Particle System
// ============================================

/**
 * Buat partikel animasi untuk background jungle
 */
function createParticles() {
  const count = 25;
  const container = DOM.particles;

  for (let i = 0; i < count; i++) {
    const particle = document.createElement('div');
    particle.classList.add('particle');

    const size = Math.random() * 3 + 1;
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;
    particle.style.left = `${Math.random() * 100}%`;
    particle.style.animationDuration = `${Math.random() * 15 + 10}s`;
    particle.style.animationDelay = `${Math.random() * 10}s`;
    particle.style.opacity = `${Math.random() * 0.5 + 0.1}`;

    container.appendChild(particle);
  }
}

// ============================================
// Audio Engine (Web Audio API)
// ============================================

let audioCtx = null;

/**
 * Inisialisasi AudioContext
 */
function initAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      state.audioEnabled = false;
    }
  }
}

/**
 * Mainkan efek suara
 * @param {'click'|'operator'|'equals'|'error'} type
 */
function playSound(type = 'click') {
  if (!state.audioEnabled || !audioCtx) return;

  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const configs = {
      click:    { freq: 700,  dur: 0.04, vol: 0.025, wave: 'sine' },
      operator: { freq: 520,  dur: 0.05, vol: 0.03,  wave: 'triangle' },
      equals:   { freq: 880,  dur: 0.07, vol: 0.035, wave: 'sine' },
      error:    { freq: 180,  dur: 0.12, vol: 0.04,  wave: 'sawtooth' },
    };

    const c = configs[type] || configs.click;
    osc.type = c.wave;
    osc.frequency.setValueAtTime(c.freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(c.vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + c.dur);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + c.dur);
  } catch (e) {
    // Non-critical — fail silently
  }
}

// ============================================
// Display Functions
// ============================================

/**
 * Update display utama
 * @param {string} value
 */
function updateDisplay(value) {
  DOM.display.textContent = value;
  DOM.display.classList.remove('result-animate', 'error');

  // Auto font resize untuk angka panjang
  const len = value.length;
  if (len > 14) DOM.display.style.fontSize = '1.4rem';
  else if (len > 10) DOM.display.style.fontSize = '1.8rem';
  else DOM.display.style.fontSize = '';
}

/**
 * Update expression text
 * @param {string} text
 */
function updateExpression(text) {
  DOM.expression.textContent = text;
}

/**
 * Animasi result pop + glow
 */
function animateResult() {
  DOM.display.classList.remove('result-animate');
  void DOM.display.offsetWidth;
  DOM.display.classList.add('result-animate');
}

/**
 * Tampilkan error di display
 * @param {string} message
 */
function showError(message = 'Error') {
  updateDisplay(message);
  DOM.display.classList.add('error');
  playSound('error');
}

// ============================================
// Number & Operator Input
// ============================================

/**
 * Tambahkan angka ke input
 * @param {string} number
 */
function appendNumber(number) {
  if (state.shouldResetDisplay) {
    state.currentInput = '';
    state.shouldResetDisplay = false;
  }

  if (state.currentInput === '0' && number !== '.') {
    state.currentInput = number;
  } else {
    if (state.currentInput.replace(/[^0-9]/g, '').length >= 16) return;
    state.currentInput += number;
  }

  updateDisplay(state.currentInput);
  playSound('click');
}

/**
 * Tambahkan titik desimal
 */
function appendDecimal() {
  if (state.shouldResetDisplay) {
    state.currentInput = '0';
    state.shouldResetDisplay = false;
  }
  if (state.currentInput.includes('.')) return;
  state.currentInput += '.';
  updateDisplay(state.currentInput);
  playSound('click');
}

/**
 * Tambahkan operator
 * @param {string} op
 */
function appendOperator(op) {
  if (state.operator && !state.shouldResetDisplay) {
    calculate(false);
  }

  state.previousInput = state.currentInput;
  state.operator = op;
  state.shouldResetDisplay = true;

  updateExpression(`${state.previousInput} ${op}`);
  highlightActiveOperator(op);
  playSound('operator');
}

/**
 * Highlight tombol operator aktif
 * @param {string|null} op
 */
function highlightActiveOperator(op) {
  DOM.buttons.forEach(btn => btn.classList.remove('active'));
  if (!op) return;

  const map = { '+': 'btn-add', '−': 'btn-subtract', '-': 'btn-subtract',
                '×': 'btn-multiply', '÷': 'btn-divide' };
  const id = map[op];
  if (id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
  }
}

// ============================================
// Calculation Engine
// ============================================

/**
 * Eksekusi perhitungan
 * @param {boolean} saveToHistory
 */
function calculate(saveToHistory = true) {
  if (!state.operator || state.previousInput === '') return;

  const prev = parseFloat(state.previousInput);
  const current = parseFloat(state.currentInput);

  if (isNaN(prev) || isNaN(current)) {
    showError('Error');
    resetState();
    return;
  }

  let result;
  const expr = `${state.previousInput} ${state.operator} ${state.currentInput}`;

  try {
    switch (state.operator) {
      case '+':  result = prev + current; break;
      case '−':
      case '-':  result = prev - current; break;
      case '×':  result = prev * current; break;
      case '÷':
        if (current === 0) {
          showError('Error: ÷ 0');
          resetState();
          return;
        }
        result = prev / current;
        break;
      default:
        showError('Error');
        resetState();
        return;
    }

    if (!isFinite(result)) {
      showError('Error');
      resetState();
      return;
    }

    result = roundResult(result);
    const resultStr = String(result);

    updateExpression(`${expr} =`);
    updateDisplay(resultStr);
    animateResult();
    playSound('equals');

    if (saveToHistory) saveHistory(expr, resultStr);

    state.currentInput = resultStr;
    state.previousInput = '';
    state.operator = null;
    state.shouldResetDisplay = true;
    state.lastResult = result;
    highlightActiveOperator(null);
  } catch (e) {
    showError('Error');
    resetState();
  }
}

/**
 * Bulatkan untuk menghindari floating point noise
 * @param {number} num
 * @returns {number}
 */
function roundResult(num) {
  return parseFloat(num.toPrecision(12));
}

// ============================================
// Special Operations
// ============================================

/**
 * Pangkat dua (x²)
 */
function square() {
  const num = parseFloat(state.currentInput);
  if (isNaN(num)) { showError('Error'); return; }

  const result = roundResult(num * num);
  if (!isFinite(result)) { showError('Error'); return; }

  const expr = `${num}²`;
  const resultStr = String(result);

  updateExpression(`${expr} =`);
  updateDisplay(resultStr);
  animateResult();
  playSound('equals');
  saveHistory(expr, resultStr);

  state.currentInput = resultStr;
  state.shouldResetDisplay = true;
  state.lastResult = result;
}

/**
 * Akar kuadrat (√)
 */
function squareRoot() {
  const num = parseFloat(state.currentInput);
  if (isNaN(num) || num < 0) { showError('Error'); return; }

  const result = roundResult(Math.sqrt(num));
  const expr = `√${num}`;
  const resultStr = String(result);

  updateExpression(`${expr} =`);
  updateDisplay(resultStr);
  animateResult();
  playSound('equals');
  saveHistory(expr, resultStr);

  state.currentInput = resultStr;
  state.shouldResetDisplay = true;
  state.lastResult = result;
}

/**
 * Persen (%)
 */
function percent() {
  const num = parseFloat(state.currentInput);
  if (isNaN(num)) { showError('Error'); return; }

  let result;
  if (state.operator && state.previousInput !== '') {
    result = roundResult(parseFloat(state.previousInput) * (num / 100));
  } else {
    result = roundResult(num / 100);
  }

  updateDisplay(String(result));
  state.currentInput = String(result);
  playSound('click');
}

/**
 * Toggle positif/negatif (±)
 */
function negate() {
  if (state.currentInput === '0' || state.currentInput === '') return;

  state.currentInput = state.currentInput.startsWith('-')
    ? state.currentInput.slice(1)
    : '-' + state.currentInput;

  updateDisplay(state.currentInput);
  playSound('click');
}

// ============================================
// Utility Functions
// ============================================

/**
 * Clear semua input
 */
function clearDisplay() {
  state.currentInput = '0';
  state.previousInput = '';
  state.operator = null;
  state.shouldResetDisplay = false;
  state.lastResult = null;

  updateDisplay('0');
  updateExpression('');
  highlightActiveOperator(null);
  playSound('click');
}

/**
 * Hapus satu karakter terakhir
 */
function backspace() {
  if (state.shouldResetDisplay) return;

  if (state.currentInput.length <= 1 ||
      (state.currentInput.length === 2 && state.currentInput.startsWith('-'))) {
    state.currentInput = '0';
  } else {
    state.currentInput = state.currentInput.slice(0, -1);
  }

  updateDisplay(state.currentInput);
  playSound('click');
}

/**
 * Reset state setelah error
 */
function resetState() {
  state.previousInput = '';
  state.operator = null;
  state.shouldResetDisplay = true;
  state.currentInput = '0';
  highlightActiveOperator(null);
}

// ============================================
// History Management
// ============================================

/**
 * Simpan ke riwayat
 * @param {string} expression
 * @param {string} result
 */
function saveHistory(expression, result) {
  state.history.unshift({ expression, result, ts: Date.now() });

  if (state.history.length > state.maxHistory) {
    state.history = state.history.slice(0, state.maxHistory);
  }

  persistHistory();
  renderHistory();
}

/**
 * Render daftar riwayat ke DOM
 */
function renderHistory() {
  DOM.historyList.innerHTML = '';

  // Update count badge
  DOM.historyCount.textContent = state.history.length;

  if (state.history.length === 0) {
    DOM.historyEmpty.classList.remove('hidden');
    return;
  }

  DOM.historyEmpty.classList.add('hidden');

  state.history.forEach((entry) => {
    const li = document.createElement('li');
    li.innerHTML = `${entry.expression} = <span class="hist-result">${entry.result}</span>`;
    li.title = 'Klik untuk menggunakan hasil';
    li.setAttribute('role', 'button');
    li.setAttribute('tabindex', '0');

    li.addEventListener('click', () => {
      state.currentInput = entry.result;
      state.shouldResetDisplay = true;
      updateDisplay(entry.result);
      playSound('click');
      showToast('🦖 Hasil dimuat!');
    });

    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') li.click();
    });

    DOM.historyList.appendChild(li);
  });
}

/**
 * Hapus semua riwayat
 */
function clearHistory() {
  state.history = [];
  persistHistory();
  renderHistory();
  playSound('click');
  showToast('🗑️ Riwayat dihapus');
}

/**
 * Simpan riwayat ke LocalStorage
 */
function persistHistory() {
  try {
    localStorage.setItem('trex_calc_history', JSON.stringify(state.history));
  } catch (e) { /* ignore */ }
}

/**
 * Muat riwayat dari LocalStorage
 */
function loadHistory() {
  try {
    const data = localStorage.getItem('trex_calc_history');
    if (data) {
      state.history = JSON.parse(data);
    }
  } catch (e) {
    state.history = [];
  }
  renderHistory();
}

// ============================================
// Theme Management
// ============================================

/**
 * Toggle dark/light mode
 */
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';

  html.setAttribute('data-theme', next);

  try {
    localStorage.setItem('trex_calc_theme', next);
  } catch (e) { /* ignore */ }

  playSound('click');
  showToast(next === 'dark' ? '🌙 Mode Gelap' : '☀️ Mode Terang');
}

/**
 * Muat tema dari LocalStorage
 */
function loadTheme() {
  try {
    const saved = localStorage.getItem('trex_calc_theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);
  } catch (e) { /* default dark */ }
}

// ============================================
// Clipboard
// ============================================

/**
 * Salin hasil ke clipboard
 */
async function copyResult() {
  const text = DOM.display.textContent;
  if (text === '0' || text.startsWith('Error')) {
    showToast('🦖 Tidak ada hasil untuk disalin');
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    DOM.copyBtn.classList.add('copied');
    showToast('📋 Tersalin!');
    setTimeout(() => DOM.copyBtn.classList.remove('copied'), 1500);
  } catch (e) {
    // Fallback
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('📋 Tersalin!');
    } catch (err) {
      showToast('❌ Gagal menyalin');
    }
    document.body.removeChild(ta);
  }
  playSound('click');
}

// ============================================
// Toast
// ============================================

let toastTimer = null;

/**
 * Tampilkan toast notification
 * @param {string} message
 * @param {number} duration
 */
function showToast(message, duration = 2200) {
  DOM.toast.textContent = message;
  DOM.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => DOM.toast.classList.remove('show'), duration);
}

// ============================================
// Mobile History Toggle
// ============================================

/**
 * Toggle panel history di mobile
 */
function toggleMobileHistory() {
  DOM.panelHistory.classList.toggle('mobile-open');
  playSound('click');
}

// ============================================
// Ripple Effect
// ============================================

/**
 * Buat efek ripple pada tombol
 * @param {HTMLElement} btn
 * @param {MouseEvent} e
 */
function createRipple(btn, e) {
  const rect = btn.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 100;
  const y = ((e.clientY - rect.top) / rect.height) * 100;

  btn.style.setProperty('--rx', `${x}%`);
  btn.style.setProperty('--ry', `${y}%`);

  btn.classList.remove('ripple');
  void btn.offsetWidth;
  btn.classList.add('ripple');
  setTimeout(() => btn.classList.remove('ripple'), 550);
}

// ============================================
// Button Click Handler
// ============================================

/**
 * Handler utama klik tombol
 * @param {HTMLElement} btn
 * @param {MouseEvent} e
 */
function handleButtonClick(btn, e) {
  initAudio();
  if (e) createRipple(btn, e);

  const action = btn.dataset.action;
  const value = btn.dataset.value;

  switch (action) {
    case 'number':    appendNumber(value); break;
    case 'operator':  appendOperator(value); break;
    case 'decimal':   appendDecimal(); break;
    case 'calculate': calculate(); break;
    case 'clear':     clearDisplay(); break;
    case 'backspace': backspace(); break;
    case 'percent':   percent(); break;
    case 'square':    square(); break;
    case 'sqrt':      squareRoot(); break;
    case 'negate':    negate(); break;
  }
}

// ============================================
// Keyboard Support
// ============================================

/**
 * Handler keyboard input
 * @param {KeyboardEvent} e
 */
function handleKeyboard(e) {
  initAudio();

  const handled = [
    '0','1','2','3','4','5','6','7','8','9',
    '+','-','*','/','Enter','Backspace','Delete','Escape','.','%','='
  ];

  if (handled.includes(e.key)) e.preventDefault();

  switch (e.key) {
    case '0': case '1': case '2': case '3': case '4':
    case '5': case '6': case '7': case '8': case '9':
      appendNumber(e.key);
      pulseButton(`btn-${e.key}`);
      break;
    case '+':
      appendOperator('+');
      pulseButton('btn-add');
      break;
    case '-':
      appendOperator('−');
      pulseButton('btn-subtract');
      break;
    case '*':
      appendOperator('×');
      pulseButton('btn-multiply');
      break;
    case '/':
      appendOperator('÷');
      pulseButton('btn-divide');
      break;
    case 'Enter':
    case '=':
      calculate();
      pulseButton('btn-equals');
      break;
    case 'Backspace':
      backspace();
      pulseButton('btn-backspace');
      break;
    case 'Delete':
    case 'Escape':
      clearDisplay();
      pulseButton('btn-clear');
      break;
    case '.':
    case ',':
      appendDecimal();
      pulseButton('btn-decimal');
      break;
    case '%':
      percent();
      pulseButton('btn-percent');
      break;
  }
}

/**
 * Visual feedback pada tombol saat keyboard input
 * @param {string} id
 */
function pulseButton(id) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.style.transform = 'scale(0.92)';
  btn.classList.add('ripple');
  setTimeout(() => {
    btn.style.transform = '';
    btn.classList.remove('ripple');
  }, 150);
}

// ============================================
// Initialization
// ============================================

function init() {
  loadTheme();
  loadHistory();
  createParticles();

  // Button clicks
  DOM.buttons.forEach(btn => {
    btn.addEventListener('click', (e) => handleButtonClick(btn, e));
  });

  // Theme toggle
  DOM.themeToggle.addEventListener('click', toggleTheme);

  // Copy button
  DOM.copyBtn.addEventListener('click', copyResult);

  // History clear
  DOM.historyClear.addEventListener('click', clearHistory);

  // Mobile history toggle
  DOM.mobileHistoryToggle.addEventListener('click', toggleMobileHistory);

  // Keyboard
  document.addEventListener('keydown', handleKeyboard);

  // Initial display
  updateDisplay('0');
}

document.addEventListener('DOMContentLoaded', init);
