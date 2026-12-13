// Dashboard: target exam readiness, today's goal, quick starts, recent results.
import { $, html, mount, fmtNum, fmtDate } from '../ui.js';
import { PRESETS, getPreset, targetLabel, durationFor } from '../exams.js';
import { buildMasterText } from '../passages.js';
import { getSettings, getAttempts, getKeyStats, streak } from '../store.js';
import { weakKeys } from '../keyboard.js';
import { readiness, todayMinutes, tipOfDay, freshPassageId } from './common.js';
import { startSession } from '../flow.js';

export function quickMock(ctx, preset, mode = 'exam') {
  if (preset.kind === 'steno') { ctx.navigate('#/steno'); return; }
  const s = getSettings();
  const passageId = freshPassageId(preset.lang);
  const minutes = durationFor(preset, s.pwd);
  startSession(ctx, {
    mode, kind: mode === 'exam' ? 'exam' : 'practice', presetId: preset.id, passageId, lang: preset.lang,
    title: `${preset.short} — ${preset.title}`, subtitle: `${targetLabel(preset)} · ${minutes} minutes`,
    masterText: buildMasterText(preset, passageId, { minutes }), durationMs: minutes * 60000, fullLength: true, back: '#/',
  });
}

export default function home(ctx) {
  const s = getSettings();
  const preset = getPreset(s.targetPreset) || PRESETS[0];
  const ready = readiness(preset.id);
  const attempts = getAttempts();
  const mins = todayMinutes();
  const goalPct = Math.min(100, Math.round((mins / Math.max(1, s.dailyGoal)) * 100));
  const best = attempts.filter((a) => a.presetId === preset.id && a.summary).reduce((b, a) => (a.summary.netWpm > (b?.summary.netWpm || 0) ? a : b), null);
  const weak = weakKeys(getKeyStats(), 5);
  const groups = [...new Set(PRESETS.map((p) => p.group))];

  mount(ctx.view, html`
    <div class="hero section">
      <div class="card tint">
        <p class="eyebrow">Your target · ${preset.group}</p>
        <h2>${preset.title}</h2>
        <p class="muted">${targetLabel(preset)} · ${durationFor(preset, s.pwd)} minutes${s.pwd ? ' (compensatory time)' : ''} · allowed errors ${preset.allowedErrors[s.category]}% for ${s.category}</p>
        <div class="row" style="gap:22px;margin:16px 0">
          <div class="ring" style="--p:${ready.score}"><div><b>${ready.n ? ready.score : '—'}</b><small>readiness</small></div></div>
          <div class="grid" style="gap:10px">
            <div class="kpi"><b>${best ? fmtNum(best.summary.netWpm, 1) : '—'}</b><span>best net WPM</span></div>
            <div class="kpi"><b>${ready.n ? `${ready.passRate}%` : '—'}</b><span>pass rate (last ${ready.n || 5} mocks)</span></div>
          </div>
        </div>
        <div class="row">
          <button class="btn primary big" data-go="mock">${preset.kind === 'steno' ? 'Start dictation' : 'Start full mock'}</button>
          ${preset.kind === 'steno' ? '' : html`<button class="btn big" data-go="practice">Guided practice</button>`}
          <a class="btn big" href="#/settings">Change target</a>
        </div>
        ${ready.n ? '' : html`<p class="muted small" style="margin-top:12px">Readiness appears after your first full-length mock of this exam.</p>`}
      </div>
      <div class="grid">
        <div class="card">
          <div class="spread"><h3 style="margin:0">Today</h3><span class="chip">🔥 ${streak()} day streak</span></div>
          <p class="muted small" style="margin:6px 0">${mins} of ${s.dailyGoal} minutes practised</p>
          <div class="bar ${goalPct >= 100 ? 'ok' : ''}"><i style="width:${goalPct}%"></i></div>
          <div class="row" style="margin-top:14px">
            <a class="btn sm" href="#/drills">Warm-up drill</a><a class="btn sm" href="#/daily">Daily challenge</a><a class="btn sm" href="#/steno">Dictation</a>
          </div>
        </div>
        <div class="card"><div class="tip"><span class="tip-ic">💡</span><div><b>Tip of the day</b><p class="muted small" style="margin:4px 0 0">${tipOfDay()}</p></div></div></div>
        <div class="card">
          <h3>Weak keys</h3>
          ${weak.length ? html`<div class="row">${weak.map((k) => html`<span class="chip bad">${k.key.toUpperCase()} · ${Math.round(k.rate * 100)}%</span>`)}</div><a class="btn sm" style="margin-top:10px" href="#/drills">Fix with a personal drill →</a>`
    : html`<p class="muted small">Type a few tests and your most-missed keys will show here.</p>`}
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-title"><h2>Recent results</h2><a href="#/stats" class="small">All analytics →</a></div>
      ${attempts.length ? html`<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Test</th><th class="num">Net WPM</th><th class="num">KDPH</th><th class="num">Error %</th><th>Result</th></tr></thead><tbody>
        ${attempts.slice(0, 6).map((a) => html`<tr><td>${fmtDate(a.at)}</td><td><a href="#/result/${a.id}">${a.title}</a></td><td class="num">${fmtNum(a.summary?.netWpm, 1)}</td><td class="num">${fmtNum(a.summary?.kdph)}</td><td class="num">${fmtNum(a.summary?.errorPct, 2)}</td>
          <td>${a.summary?.passed === true ? html`<span class="chip ok">Qualified</span>` : a.summary?.passed === false ? html`<span class="chip bad">Not yet</span>` : html`<span class="chip">Practice</span>`}</td></tr>`)}
      </tbody></table></div></div>` : html`<div class="card"><p class="muted">No attempts yet. Start with a full mock to get your baseline — it takes ${durationFor(preset, s.pwd)} minutes.</p></div>`}
    </div>

    ${groups.map((g) => html`<div class="section"><div class="section-title"><h2>${g}</h2></div><div class="grid g3">
      ${PRESETS.filter((p) => p.group === g).map((p) => html`<div class="card exam-card">
        <h3 style="margin:0">${p.title}</h3>
        <div class="meta"><span class="chip info">${targetLabel(p)}</span><span class="chip">${durationFor(p, s.pwd)} min</span><span class="chip">${p.lang === 'hi' ? 'हिन्दी' : 'English'}</span></div>
        <p class="muted small">${p.notes[0]}</p>
        <div class="row">${p.kind === 'steno'
    ? html`<a class="btn primary sm" href="#/steno/${p.id}">Dictation</a>`
    : html`<button class="btn primary sm" data-mock="${p.id}">Mock test</button><a class="btn sm" href="#/test/${p.id}">Options</a>`}</div>
      </div>`)}</div></div>`)}
  `);

  $('[data-go="mock"]', ctx.view)?.addEventListener('click', () => (preset.kind === 'steno' ? ctx.navigate(`#/steno/${preset.id}`) : quickMock(ctx, preset, 'exam')));
  $('[data-go="practice"]', ctx.view)?.addEventListener('click', () => quickMock(ctx, preset, 'practice'));
  ctx.view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mock]');
    if (b) quickMock(ctx, getPreset(b.dataset.mock), 'exam');
  });
}
