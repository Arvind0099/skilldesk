// "Test options" panel: one-click profiles, live counters, going-back rules and aids.
// Shown on the mock-test and steno setup pages and in Settings; changes save at once.
import { $, html, mount } from '../ui.js';
import { getSettings, updateSettings } from '../store.js';
import { LIVE_FIELDS, BACKSPACE_MODES, PROFILES, liveMode, normalizeLive, profileOf, profilePatch, optionsSummary } from '../testopts.js';

const box = (key, checked, label, hint = '') => html`<label class="check"><input type="checkbox" data-opt="${key}" ${checked ? 'checked' : ''}>
  <span>${label}${hint ? html`<small class="hint">${hint}</small>` : ''}</span></label>`;

function profiles(s, mode) {
  const current = profileOf(s, mode);
  return html`<div class="fld"><span>Quick setup</span>
    <div class="seg" role="group" aria-label="Option profiles">${Object.entries(PROFILES).map(([id, p]) => html`<button type="button" data-profile="${id}" aria-pressed="${id === current}">${p.label}</button>`)}</div>
    <small>${current === 'custom' ? 'Custom: your own mix of the options below.' : PROFILES[current].help}</small></div>`;
}

function counters(s, mode, hideText) {
  const exam = liveMode(mode) === 'exam';
  const live = normalizeLive(s.live)[liveMode(mode)];
  const fields = LIVE_FIELDS.filter(([k]) => !(hideText && k === 'errors')); // steno: errors would reveal the hidden passage
  return html`<fieldset class="opt-group"><legend>Live counters · ${exam ? 'exam mode' : 'guided practice'}</legend>
    <div class="opt-grid">${fields.map(([k, label]) => box(`live.${k}`, live[k], label))}</div>
    ${exam ? html`<small class="hint">The real SSC screen shows only the clock. With "Time left" off, the clock still appears in the last minute.</small>` : ''}</fieldset>`;
}

function goingBack(s, exam) {
  return html`<fieldset class="opt-group"><legend>Going back</legend>
    <label class="fld"><span>Backspace</span><select data-opt="backspace">${BACKSPACE_MODES.map(([v, l]) => html`<option value="${v}" ${v === s.backspace ? 'selected' : ''}>${l}</option>`)}</select></label>
    ${exam ? box('cursor', s.cursor === 'end', 'Lock the cursor to the end', 'Arrow keys, Home/End and mouse clicks cannot move back into earlier text.') : ''}
    ${exam ? box('blockEnter', s.blockEnter, 'Block the Enter key', 'Prevents accidental new lines; SSC passages are typed as one paragraph.') : ''}
  </fieldset>`;
}

function aids(s, exam, hideText) {
  return html`<fieldset class="opt-group"><legend>Aids</legend>
    ${exam && !hideText ? box('highlight', s.highlight, 'Highlight the word I am on in the passage', 'Helps you keep your place. The real exam has no highlighting.') : ''}
    ${box('allowPause', s.allowPause, 'Allow pausing', 'Adds a Pause button that stops the clock and hides the passage. Always off in the daily challenge.')}
    ${exam ? box('startOnFirstKey', s.startOnFirstKey, 'Start the clock on my first key press') : ''}
    ${box('sound', s.sound, 'Key click sound')}
  </fieldset>`;
}

function patchFor(el, mode) {
  const key = el.dataset.opt;
  const s = getSettings();
  if (key.startsWith('live.')) {
    const live = normalizeLive(s.live);
    const m = liveMode(mode);
    return { live: { ...live, [m]: { ...live[m], [key.slice(5)]: el.checked } } };
  }
  if (key === 'cursor') return { cursor: el.checked ? 'end' : 'free' };
  return { [key]: el.type === 'checkbox' ? el.checked : el.value };
}

/**
 * Render the panel into `el` and keep it in sync with the settings.
 * @param {{mode?: 'exam'|'practice', hideText?: boolean, onSummary?: (text: string) => void}} opts
 * @returns {{ setMode(mode: string): void }}
 */
export function optionsPanel(el, { mode = 'exam', hideText = false, onSummary } = {}) {
  let current = mode;
  const render = (focusKey) => {
    const s = getSettings();
    const exam = liveMode(current) === 'exam';
    mount(el, html`<div class="opts">${profiles(s, current)}${counters(s, current, hideText)}${goingBack(s, exam)}${aids(s, exam, hideText)}</div>`);
    if (focusKey) $(`[data-opt="${focusKey}"]`, el)?.focus(); // keep keyboard users in place after re-render
    onSummary?.(optionsSummary(s, current));
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-profile]');
    if (!b) return;
    updateSettings(profilePatch(getSettings(), b.dataset.profile, current));
    render();
    $(`button[data-profile="${b.dataset.profile}"]`, el)?.focus();
  });
  el.addEventListener('change', (e) => {
    if (!e.target.dataset?.opt) return;
    updateSettings(patchFor(e.target, current));
    render(e.target.dataset.opt);
  });
  render();
  return { setMode(m) { current = m; render(); } };
}
