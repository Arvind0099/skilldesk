// Mock test setup: pick exam, mode, passage (or paste your own), duration.
import { $, html, mount, bindSeg, toast } from '../ui.js';
import { getPreset, targetLabel, durationFor, CATEGORIES } from '../exams.js';
import { buildMasterText, getPassage } from '../passages.js';
import { tokenize } from '../engine.js';
import { getSettings, updateSettings } from '../store.js';
import { presetOptions, passageOptions, freshPassageId } from './common.js';
import { startSession } from '../flow.js';
import { optionsPanel } from './options.js';

const MIN_CUSTOM_WORDS = 30;
const MAX_CUSTOM_CHARS = 20000;

function infoCard(preset, s) {
  const mins = durationFor(preset, s.pwd);
  return html`<div class="card">
    <p class="eyebrow">${preset.group}</p><h3>${preset.title}</h3>
    <div class="row" style="margin-bottom:10px"><span class="chip info">${targetLabel(preset)}</span><span class="chip">${mins} minutes</span>
      ${preset.requiredKD ? html`<span class="chip">${preset.requiredKD.toLocaleString('en-IN')} key depressions needed</span>` : ''}</div>
    <ul>${preset.notes.map((n) => html`<li class="small">${n}</li>`)}</ul>
    <h4 style="margin-top:14px">Allowed errors (practice defaults)</h4>
    <table class="tbl"><tbody><tr>${CATEGORIES.map((c) => html`<th class="${c === s.category ? 'ok-t' : ''}">${c}</th>`)}</tr>
      <tr>${CATEGORIES.map((c) => html`<td>${preset.allowedErrors[c]}%</td>`)}</tr></tbody></table>
    <p class="muted tiny" style="margin-top:8px">Error limits change between notices. Override them in Settings if your notice says otherwise.</p>
  </div>`;
}

export default function test(ctx) {
  const s = getSettings();
  let preset = getPreset(ctx.args[0]) || getPreset(s.targetPreset) || getPreset('cgl-dest');
  if (preset.kind === 'steno') preset = getPreset('cgl-dest');
  let mode = 'exam';

  mount(ctx.view, html`<div class="grid g2">
    <div class="col"><div class="card">
      <h2>Set up your test</h2>
      <label class="fld"><span>Exam & post</span><select id="preset">${presetOptions(preset.id, (p) => p.kind !== 'steno')}</select></label>
      <div class="fld"><span>Mode</span><div class="seg" id="mode">
        <button data-val="exam" aria-pressed="true">Exam simulation</button><button data-val="practice" aria-pressed="false">Guided practice</button></div>
        <small id="modeHelp"></small></div>
      <label class="fld"><span>Passage</span><select id="passage">${passageOptions(preset.lang)}</select></label>
      <label class="fld hidden" id="customWrap"><span>Paste a passage (e.g. from your coaching material)</span>
        <textarea class="input" id="custom" maxlength="${MAX_CUSTOM_CHARS}" placeholder="Paste at least ${MIN_CUSTOM_WORDS} words…"></textarea><small id="customInfo">0 words</small></label>
      <label class="fld"><span>Duration</span><select id="duration"></select></label>
      <label class="check"><input type="checkbox" id="pwd" ${s.pwd ? 'checked' : ''}><span>Compensatory time (PwBD / scribe-eligible candidates)</span></label>
      <div class="row"><button class="btn primary big" id="start">Start</button><a class="btn big" href="#/rules">Read the rules</a></div>
    </div>
    <details class="card opts-card" open><summary><span><b>Test options</b><small class="muted" id="optsSum"></small></span></summary><div id="opts"></div></details></div>
    <div id="info"></div>
  </div>`);

  const sel = $('#preset', ctx.view);
  const passageSel = $('#passage', ctx.view);
  const durSel = $('#duration', ctx.view);
  const custom = $('#custom', ctx.view);

  function refresh() {
    const st = getSettings();
    const full = durationFor(preset, st.pwd);
    const opts = mode === 'exam' ? [full] : [full, 5, 2].filter((v, i, a) => v <= full && a.indexOf(v) === i);
    mount(durSel, html`${opts.map((m) => html`<option value="${m}">${m} minutes${m === full ? ' (full test)' : ''}</option>`)}`);
    mount($('#info', ctx.view), infoCard(preset, st));
    $('#modeHelp', ctx.view).textContent = mode === 'exam'
      ? 'Looks and behaves like the real CBT screen and auto-submits. Choose what you see in Test options.'
      : 'Live feedback on every character with a caret and running speed. Best for learning.';
  }

  sel.addEventListener('change', () => {
    preset = getPreset(sel.value);
    mount(passageSel, passageOptions(preset.lang));
    $('#customWrap', ctx.view).classList.add('hidden');
    history.replaceState(null, '', `#/test/${preset.id}`);
    refresh();
  });
  const opts = optionsPanel($('#opts', ctx.view), { mode, onSummary: (t) => { $('#optsSum', ctx.view).textContent = t; } });
  bindSeg($('#mode', ctx.view), (v) => { mode = v; opts.setMode(v); refresh(); });
  passageSel.addEventListener('change', () => $('#customWrap', ctx.view).classList.toggle('hidden', passageSel.value !== 'custom'));
  custom.addEventListener('input', () => { $('#customInfo', ctx.view).textContent = `${tokenize(custom.value).length} words · ${custom.value.length} characters`; });
  $('#pwd', ctx.view).addEventListener('change', (e) => { updateSettings({ pwd: e.target.checked }); refresh(); });

  $('#start', ctx.view).addEventListener('click', () => {
    const minutes = Number(durSel.value);
    const st = getSettings();
    const full = minutes === durationFor(preset, st.pwd);
    let masterText;
    let passageId = passageSel.value;
    let title;
    if (passageId === 'custom') {
      masterText = custom.value.replace(/\s+/g, ' ').trim();
      if (tokenize(masterText).length < MIN_CUSTOM_WORDS) { toast(`Please paste at least ${MIN_CUSTOM_WORDS} words.`); custom.focus(); return; }
      title = `${preset.short} — custom passage`;
      passageId = 'custom';
    } else {
      if (passageId === 'random') passageId = freshPassageId(preset.lang);
      masterText = buildMasterText(preset, passageId, { minutes });
      title = `${preset.short} — ${getPassage(passageId)?.title || 'Passage'}`;
    }
    startSession(ctx, {
      mode, kind: mode === 'exam' ? 'exam' : 'practice', presetId: preset.id, passageId, lang: preset.lang, title,
      subtitle: `${targetLabel(preset)} · ${minutes} minutes`, masterText, durationMs: minutes * 60000, fullLength: full, back: `#/test/${preset.id}`,
    });
  });
  refresh();
}
