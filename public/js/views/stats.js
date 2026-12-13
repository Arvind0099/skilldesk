// Analytics: trends, mistake profile, key heat-map, practice calendar, history.
import { $, html, mount, fmtNum, fmtDate, confirmDialog, toast } from '../ui.js';
import { PRESETS, getPreset, targetLabel } from '../exams.js';
import { getAttempts, getKeyStats, getDays, deleteAttempt } from '../store.js';
import { MISTAKE_TYPES } from '../engine.js';
import { lineChart, barChart, calendar } from '../charts.js';
import { heatmap } from '../keyboard.js';
import { istDate } from '../passages.js';

const TREND_POINTS = 30;
const HISTORY_ROWS = 60;

function filtered(presetId) {
  const all = getAttempts().filter((a) => a.summary);
  return presetId === 'all' ? all : all.filter((a) => a.presetId === presetId);
}

function summaryCards(list) {
  const totalMin = list.reduce((m, a) => m + (a.elapsedMs || 0), 0) / 60000;
  const best = Math.max(0, ...list.map((a) => a.summary.netWpm));
  const bestKd = Math.max(0, ...list.map((a) => a.summary.kdph));
  const last10 = list.slice(0, 10);
  const avgErr = last10.length ? last10.reduce((s, a) => s + a.summary.errorPct, 0) / last10.length : 0;
  const graded = list.filter((a) => a.summary.passed !== null);
  const pass = graded.length ? Math.round((graded.filter((a) => a.summary.passed).length / graded.length) * 100) : null;
  const items = [
    ['Tests taken', fmtNum(list.length)], ['Time practised', `${fmtNum(totalMin / 60, 1)} h`], ['Best net WPM', fmtNum(best, 1)],
    ['Best KDPH', fmtNum(bestKd)], ['Avg error % (last 10)', fmtNum(avgErr, 2)], ['Pass rate (graded)', pass === null ? '—' : `${pass}%`],
  ];
  return html`<div class="grid g3 section">${items.map(([l, v]) => html`<div class="card kpi"><b>${v}</b><span>${l}</span></div>`)}</div>`;
}

function mistakeProfile(list) {
  const totals = {};
  for (const a of list) for (const [k, n] of Object.entries(a.summary.counts || {})) totals[k] = (totals[k] || 0) + n;
  return Object.entries(totals).filter(([, n]) => n > 0)
    .map(([k, n]) => ({ label: MISTAKE_TYPES[k].label, value: n, cls: MISTAKE_TYPES[k].weight }))
    .sort((a, b) => b.value - a.value);
}

export default function stats(ctx) {
  let presetId = 'all';

  function draw() {
    const list = filtered(presetId);
    const chrono = list.slice(0, TREND_POINTS).reverse();
    const preset = presetId === 'all' ? null : getPreset(presetId);
    const target = preset && preset.kind !== 'steno' ? (preset.kind === 'kd' ? preset.targetKDPH / 300 : preset.wpm) : null;
    mount($('#statsBody', ctx.view), html`
      ${summaryCards(list)}
      <div class="grid g2 section">
        <div class="card"><h3>Net speed trend</h3>${lineChart([{ values: chrono.map((a) => a.summary.netWpm) }], chrono.map((a) => istDate(new Date(a.at)).slice(5)), { target, targetLabel: target ? `norm ${Math.round(target)} wpm` : '', yLabel: 'Net WPM per attempt', area: true })}</div>
        <div class="card"><h3>Error % trend</h3>${lineChart([{ values: chrono.map((a) => a.summary.errorPct), alt: true }], chrono.map((a) => istDate(new Date(a.at)).slice(5)), { target: preset ? preset.allowedErrors.UR : 5, targetLabel: 'allowed (UR)', yLabel: 'Error percentage per attempt' })}</div>
      </div>
      <div class="grid g2 section">
        <div class="card"><h3>Your mistake profile</h3>${barChart(mistakeProfile(list), { label: 'Mistakes by type, all attempts' })}</div>
        <div class="card"><h3>Practice calendar</h3>${calendar(getDays(), 18, istDate())}<p class="muted tiny" style="margin-top:8px">Each square is a day; greener = more minutes.</p>
          <h3 style="margin-top:16px">Mistakes per key</h3>${heatmap(getKeyStats())}</div>
      </div>
      <div class="card section"><h3>History</h3>
        ${list.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Test</th><th>Mode</th><th class="num">Net WPM</th><th class="num">KDPH</th><th class="num">Error %</th><th>Result</th><th></th></tr></thead><tbody>
        ${list.slice(0, HISTORY_ROWS).map((a) => html`<tr><td>${fmtDate(a.at)}</td><td><a href="#/result/${a.id}">${a.title}</a></td><td>${a.kind}</td>
          <td class="num">${fmtNum(a.summary.netWpm, 1)}</td><td class="num">${fmtNum(a.summary.kdph)}</td><td class="num">${fmtNum(a.summary.errorPct, 2)}</td>
          <td>${a.summary.passed === true ? html`<span class="chip ok">Qualified</span>` : a.summary.passed === false ? html`<span class="chip bad">Not yet</span>` : html`<span class="chip">—</span>`}</td>
          <td><button class="btn sm danger" data-del="${a.id}" aria-label="Delete">✕</button></td></tr>`)}
        </tbody></table></div>` : html`<p class="muted">No attempts for this filter yet.</p>`}
      </div>`);
  }

  mount(ctx.view, html`<div class="spread section"><p class="muted" style="margin:0">All data is stored only in this browser. Back it up from Settings.</p>
    <label class="row small">Exam <select id="filter" style="width:auto"><option value="all">All tests</option>${PRESETS.map((p) => html`<option value="${p.id}">${p.short} (${targetLabel(p)})</option>`)}</select></label></div>
    <div id="statsBody"></div>`);
  $('#filter', ctx.view).addEventListener('change', (e) => { presetId = e.target.value; draw(); });
  ctx.view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del]');
    if (!b) return;
    if (await confirmDialog({ title: 'Delete this attempt?', ok: 'Delete', danger: true })) { deleteAttempt(b.dataset.del); toast('Deleted.'); draw(); }
  });
  draw();
}
