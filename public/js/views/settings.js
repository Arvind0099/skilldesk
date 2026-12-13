// Settings: profile, exam behaviour, appearance, Hindi input, error limits, data.
import { $, html, mount, toast, confirmDialog, download, bindSeg } from '../ui.js';
import { optionsPanel } from './options.js';
import { CATEGORIES } from '../exams.js';
import { getSettings, updateSettings, exportData, importData, clearAll } from '../store.js';
import { presetOptions } from './common.js';
import { applySettings } from '../theme.js';

const NAME_RE = /^[\p{L}\p{N} ._-]{0,24}$/u;
const FONTS = ['Arial', 'Times New Roman', 'Verdana', 'Calibri', 'Courier New', 'Mangal', 'Nirmala UI'];

const sel = (name, value, options) => html`<select name="${name}">${options.map(([v, l]) => html`<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${l}</option>`)}</select>`;
const chk = (name, value, label) => html`<label class="check"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}><span>${label}</span></label>`;

export default function settings(ctx) {
  const s = getSettings();
  mount(ctx.view, html`<form id="settingsForm" class="grid g2" autocomplete="off">
    <div class="card">
      <h2>Profile</h2>
      <label class="fld"><span>Display name (for the daily leaderboard)</span><input type="text" name="name" maxlength="24" value="${s.name}" placeholder="e.g. Ravi K"><small>Letters, numbers, space, dot, dash. Shown publicly only if you submit a daily score. Avoid your full name.</small></label>
      <label class="fld"><span>Category</span>${sel('category', s.category, CATEGORIES.map((c) => [c, c]))}<small>Sets the allowed error % used to grade your attempts.</small></label>
      ${chk('pwd', s.pwd, 'Use compensatory time (PwBD / scribe-eligible)')}
      <label class="fld"><span>Target exam</span><select name="targetPreset">${presetOptions(s.targetPreset)}</select></label>
      <label class="fld"><span>Daily goal (minutes)</span><input type="number" name="dailyGoal" min="5" max="240" value="${s.dailyGoal}"></label>
      <label class="fld"><span>Allowed error % override</span><input type="number" name="allowedOverride" min="0" max="50" step="0.5" value="${s.allowedOverride}" placeholder="Use exam default"><small>Leave blank to use the defaults for your category. Set it if your notice states a different limit.</small></label>
    </div>
    <div class="card">
      <div class="spread"><h2>Test options</h2>
        <div class="seg" id="optMode"><button type="button" data-val="exam" aria-pressed="true">Exam mode</button><button type="button" data-val="practice" aria-pressed="false">Guided practice</button></div></div>
      <p class="muted small">Live counters are set separately for each mode. You can also change these on the Mock test page.</p>
      <div id="opts"></div>
      <h2 style="margin-top:18px">Hindi typing</h2>
      <label class="fld"><span>Hindi input</span>${sel('hindiInput', s.hindiInput, [['system', 'My system keyboard (InScript / Remington GAIL via Windows or Google Input Tools)'], ['inscript', 'Built-in InScript (no installation needed)']])}<small>Remington (GAIL) needs a system tool such as the Windows Hindi Traditional or a Remington GAIL keyboard driver.</small></label>
    </div>
    <div class="card">
      <h2>Appearance</h2>
      <label class="fld"><span>Theme</span>${sel('theme', s.theme, [['auto', 'Match system'], ['light', 'Light (like most exam screens)'], ['dark', 'Dark']])}</label>
      <label class="fld"><span>Passage font</span>${sel('fontFamily', s.fontFamily, FONTS.map((f) => [f, f]))}</label>
      <label class="fld"><span>Passage size: <b id="fsv">${s.fontSize}px</b></span><input type="range" name="fontSize" min="14" max="28" value="${s.fontSize}"></label>
      <p class="passage card flat" id="fontPreview">The Constitution of India came into force on 26 January 1950. भारत एक लोकतांत्रिक देश है।</p>
    </div>
    <div class="card">
      <h2>Your data</h2>
      <p class="muted small">Everything is stored only in this browser. Export a backup before clearing browser data or switching computers.</p>
      <div class="row"><button type="button" class="btn" id="export">Export backup</button><label class="btn">Import backup<input type="file" id="import" accept="application/json,.json" hidden></label><button type="button" class="btn danger" id="clear">Clear history</button></div>
    </div>
  </form>`);

  const opts = optionsPanel($('#opts', ctx.view), { mode: 'exam' });
  bindSeg($('#optMode', ctx.view), (v) => opts.setMode(v));

  const form = $('#settingsForm', ctx.view);
  const onField = (e) => {
    const el = e.target;
    if (!el.name) return;
    let value = el.type === 'checkbox' ? el.checked : el.value;
    if (el.name === 'name') {
      value = value.trim();
      if (!NAME_RE.test(value)) { el.setCustomValidity('Use letters, numbers, space, dot or dash (max 24).'); el.reportValidity(); return; }
      el.setCustomValidity('');
    }
    if (['fontSize', 'dailyGoal'].includes(el.name)) value = Number(value) || getSettings()[el.name];
    if (el.name === 'allowedOverride' && value !== '') {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0 || n > 50) return;
    }
    updateSettings({ [el.name]: value });
    if (el.name === 'fontSize') $('#fsv', ctx.view).textContent = `${value}px`;
    applySettings();
  };
  form.addEventListener('input', onField);
  form.addEventListener('change', onField);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('#export', ctx.view).addEventListener('click', () => download(`skilldesk-backup-${new Date().toISOString().slice(0, 10)}.json`, exportData()));
  $('#import', ctx.view).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const n = importData(await file.text());
      toast(`Imported ${n} attempts.`);
      applySettings();
      ctx.navigate('#/stats');
    } catch (err) {
      toast(err.message);
    }
  });
  $('#clear', ctx.view).addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Clear all history?', body: 'All attempts, key statistics and streaks on this device will be removed. Settings are kept. This cannot be undone.', ok: 'Clear history', danger: true });
    if (ok) { clearAll(); toast('History cleared.'); ctx.refreshChrome(); }
  });
}
