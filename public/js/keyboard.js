// Keyboard layouts: QWERTY heat-map and a built-in InScript (Devanagari) mapping for
// candidates who do not have a Hindi keyboard installed. Remington (GAIL) needs an OS tool.
import { raw, esc } from './ui.js';

const ROWS = [
  [['`', '~'], ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'], ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'], ['-', '_'], ['=', '+']],
  [['q'], ['w'], ['e'], ['r'], ['t'], ['y'], ['u'], ['i'], ['o'], ['p'], ['[', '{'], [']', '}'], ['\\', '|']],
  [['a'], ['s'], ['d'], ['f'], ['g'], ['h'], ['j'], ['k'], ['l'], [';', ':'], ["'", '"']],
  [['z'], ['x'], ['c'], ['v'], ['b'], ['n'], ['m'], [',', '<'], ['.', '>'], ['/', '?']],
];

/** Fold a character to the physical key it lives on (A→a, ! → 1). */
export function keyOf(ch) {
  const lower = ch.toLowerCase();
  for (const row of ROWS) {
    for (const [base, shift] of row) {
      if (lower === base || ch === shift) return base;
    }
  }
  return ch === ' ' ? 'space' : null;
}

/** Aggregate {char:{hits,misses}} into per-physical-key stats. */
export function perKey(keyStats) {
  const out = {};
  for (const [ch, s] of Object.entries(keyStats || {})) {
    const k = keyOf(ch);
    if (!k) continue;
    const prev = out[k] || { hits: 0, misses: 0 };
    out[k] = { hits: prev.hits + (s.hits || 0), misses: prev.misses + (s.misses || 0) };
  }
  return out;
}

/** Keys sorted by miss rate (min sample size to avoid noise). */
export function weakKeys(keyStats, limit = 6) {
  return Object.entries(perKey(keyStats))
    .filter(([k, s]) => k !== 'space' && s.hits + s.misses >= 25 && s.misses > 0)
    .map(([k, s]) => ({ key: k, rate: s.misses / (s.hits + s.misses), ...s }))
    .sort((a, b) => b.rate - a.rate)
    .slice(0, limit);
}

/** Heat-map SVG-free keyboard (div grid) coloured by miss rate. */
export function heatmap(keyStats) {
  const stats = perKey(keyStats);
  const maxRate = Math.max(0.0001, ...Object.values(stats).map((s) => s.misses / Math.max(1, s.hits + s.misses)));
  const key = (base, cls = '') => {
    const s = stats[base];
    const rate = s ? s.misses / Math.max(1, s.hits + s.misses) : 0;
    const k = rate / maxRate;
    const bg = s && s.misses ? `background: color-mix(in srgb, var(--bad) ${Math.round(12 + k * 70)}%, var(--panel))` : '';
    const title = s ? `${base}: ${s.misses} misses / ${s.hits + s.misses} typed (${(rate * 100).toFixed(1)}%)` : `${base}: no data`;
    return `<div class="k ${cls}" style="${bg}" title="${esc(title)}">${esc(base === 'space' ? 'Space' : base.toUpperCase())}${s?.misses ? `<small>${s.misses}</small>` : ''}</div>`;
  };
  const rows = ROWS.map((row, i) => {
    const lead = ['', '<div class="k w15 muted">Tab</div>', '<div class="k w2 muted">Caps</div>', '<div class="k w2 muted">Shift</div>'][i];
    return `<div class="krow">${lead}${row.map(([b]) => key(b)).join('')}</div>`;
  }).join('');
  return raw(`<div class="kbd" role="img" aria-label="Mistakes per key">${rows}<div class="krow">${key('space', 'w6')}</div></div>`);
}

// ---------------- InScript (Windows "Hindi Traditional") ----------------
const INSCRIPT = {
  Backquote: ['ॊ', 'ऒ'], Digit1: ['1', 'ऍ'], Digit2: ['2', 'ॅ'], Digit3: ['3', '्र'], Digit4: ['4', 'र्'], Digit5: ['5', 'ज्ञ'],
  Digit6: ['6', 'त्र'], Digit7: ['7', 'क्ष'], Digit8: ['8', 'श्र'], Digit9: ['9', '('], Digit0: ['0', ')'], Minus: ['-', 'ः'], Equal: ['ृ', 'ऋ'],
  KeyQ: ['ौ', 'औ'], KeyW: ['ै', 'ऐ'], KeyE: ['ा', 'आ'], KeyR: ['ी', 'ई'], KeyT: ['ू', 'ऊ'], KeyY: ['ब', 'भ'], KeyU: ['ह', 'ङ'],
  KeyI: ['ग', 'घ'], KeyO: ['द', 'ध'], KeyP: ['ज', 'झ'], BracketLeft: ['ड', 'ढ'], BracketRight: ['़', 'ञ'], Backslash: ['ॉ', 'ऑ'],
  KeyA: ['ो', 'ओ'], KeyS: ['े', 'ए'], KeyD: ['्', 'अ'], KeyF: ['ि', 'इ'], KeyG: ['ु', 'उ'], KeyH: ['प', 'फ'], KeyJ: ['र', 'ऱ'],
  KeyK: ['क', 'ख'], KeyL: ['त', 'थ'], Semicolon: ['च', 'छ'], Quote: ['ट', 'ठ'],
  KeyZ: ['ॆ', 'ऎ'], KeyX: ['ं', 'ँ'], KeyC: ['म', 'ण'], KeyV: ['न', 'ऩ'], KeyB: ['व', 'ऴ'], KeyN: ['ल', 'ळ'], KeyM: ['स', 'श'],
  Comma: [',', 'ष'], Period: ['.', '।'], Slash: ['य', 'य़'],
};

/** Devanagari text for a keydown under InScript, or null to let the key through. */
export function inscriptFor(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  const pair = INSCRIPT[e.code];
  return pair ? pair[e.shiftKey ? 1 : 0] : null;
}

/** Insert text at the caret of an input/textarea and fire an input event. */
export function insertAtCaret(el, text) {
  el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
  el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
}

/** Reference chart of the InScript layout. */
export function inscriptChart() {
  const codeRows = [
    ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'],
    ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'],
    ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
    ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
  ];
  const rows = codeRows.map((r) => `<div class="krow">${r.map((c) => {
    const [n, s] = INSCRIPT[c];
    return `<div class="k" lang="hi" title="${esc(c)}"><span>${esc(n)}</span><small>${esc(s)}</small></div>`;
  }).join('')}</div>`).join('');
  return raw(`<div class="kbd" aria-label="InScript layout">${rows}</div>`);
}
