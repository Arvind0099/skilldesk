// Result report: verdict, metrics, speed graph, colour-coded comparison, mistake list
// and coaching insights. Everything is recomputed from the stored raw attempt.
import { $, html, mount, fmtClock, fmtNum, fmtDate } from './ui.js';
import { evaluate, qualify, speedSeries, MISTAKE_TYPES } from './engine.js';
import { getPreset, targetLabel } from './exams.js';
import { lineChart, barChart } from './charts.js';

const MAX_UNTYPED_SHOWN = 80;
const MAX_TABLE_ROWS = 250;

export function analyse(attempt, settings) {
  const r = evaluate({
    masterText: attempt.masterText, typedText: attempt.typedText, elapsedMs: attempt.elapsedMs,
    coverAll: !!attempt.coverAll, endedByTimer: !!attempt.endedByTimer,
  });
  const preset = attempt.presetId ? getPreset(attempt.presetId) : null;
  const override = settings.allowedOverride === '' ? undefined : Number(settings.allowedOverride);
  const q = preset && attempt.kind !== 'drill' && attempt.fullLength !== false
    ? qualify(r, preset, attempt.category || settings.category, Number.isFinite(override) ? { allowedPct: override } : {})
    : null;
  return { r, preset, q };
}

/** Compact summary stored with each attempt (history, charts, weak words). */
export function summarise(r, q) {
  const wrongWords = [];
  for (const op of r.ops) {
    if (op.kind === 'err' && MISTAKE_TYPES[op.type].weight === 'full' && op.mi.length === 1) {
      const w = r.master[op.mi[0]].replace(/[\p{P}\p{S}]/gu, '');
      if (w.length > 2 && !wrongWords.includes(w)) wrongWords.push(w);
    }
  }
  return {
    grossWpm: r.grossWpm, netWpm: r.netWpm, kdph: r.kdph, grossKD: r.grossKD, errorPct: r.errorPct,
    full: r.full, half: r.half, counts: r.counts, passed: q ? q.passed : null, wrongWords: wrongWords.slice(0, 30),
  };
}

/** Per-character hits/misses for exam-mode attempts (practice mode records live). */
export function keyDeltaFrom(r) {
  const delta = {};
  for (let i = 0; i < r.coveredWords; i++) {
    for (const ch of r.master[i]) {
      const d = delta[ch] || { hits: 0, misses: 0 };
      delta[ch] = { ...d, hits: d.hits + 1 };
    }
  }
  for (const [ch, n] of Object.entries(r.keyMisses)) {
    const d = delta[ch] || { hits: 0, misses: 0 };
    delta[ch] = { hits: Math.max(0, d.hits - n), misses: d.misses + n };
  }
  return delta;
}

function verdict(attempt, r, preset, q) {
  if (!q) {
    return html`<div class="verdict neutral"><div class="big">✓</div><div><h2>${attempt.kind === 'drill' ? 'Drill complete' : 'Practice complete'}</h2>
      <p>${fmtNum(r.netWpm, 1)} net WPM at ${fmtNum(r.accuracy, 2)}% accuracy.${preset && attempt.fullLength === false ? ' Shortened practice runs are not graded against the exam norm.' : ''}</p></div></div>`;
  }
  const reasons = [];
  if (preset.kind !== 'steno') {
    reasons.push(html`<span class="chip ${q.speedOk ? 'ok' : 'bad'}">${q.speedOk ? '✓' : '✗'} Speed: ${fmtNum(r.grossKD)} / ${fmtNum(q.requiredKD)} key depressions</span>`);
  }
  reasons.push(html`<span class="chip ${q.errorOk ? 'ok' : 'bad'}">${q.errorOk ? '✓' : '✗'} Errors: ${fmtNum(r.errorPct, 2)}% (allowed ${q.allowedPct}% for ${attempt.category})</span>`);
  return html`<div class="verdict ${q.passed ? 'pass' : 'fail'}"><div class="big">${q.passed ? '✓' : '✗'}</div>
    <div><h2>${q.passed ? 'Qualified' : 'Not qualified yet'} — ${preset.short}</h2><p class="row" style="margin-top:6px">${reasons}</p></div></div>`;
}

function kpis(attempt, r, preset) {
  const kd = preset?.requiredKD ? html`${fmtNum(r.grossKD)} <span class="muted small">/ ${fmtNum(preset.requiredKD)}</span>` : fmtNum(r.grossKD);
  const items = [
    ['Net speed', html`${fmtNum(r.netWpm, 1)} <span class="muted small">wpm</span>`],
    ['Gross speed', html`${fmtNum(r.grossWpm, 1)} <span class="muted small">wpm</span>`],
    ['Key depressions / hour', fmtNum(r.kdph)],
    ['Key depressions', kd],
    ['Error percentage', html`<span class="${r.errorPct > 5 ? 'bad-t' : 'ok-t'}">${fmtNum(r.errorPct, 2)}%</span>`],
    ['Full / half mistakes', html`<span class="bad-t">${r.full}</span> / <span class="half-t">${r.half}</span>`],
    ['Words typed / compared', `${r.typedWords} / ${r.coveredWords}`],
    ['Time used', fmtClock(r.elapsedMs)],
    ['Backspaces', fmtNum(attempt.backspaces || 0)],
    ['Keystrokes (raw)', fmtNum(attempt.keystrokes || 0)],
    ['Correct key depressions', fmtNum(r.correctKD)],
    ['Accuracy', `${fmtNum(r.accuracy, 2)}%`],
  ];
  return html`<div class="grid g4">${items.map(([l, v]) => html`<div class="card flat kpi"><b>${v}</b><span>${l}</span></div>`)}</div>`;
}

function diffView(r) {
  const parts = [];
  const m = (idx) => idx.map((i) => r.master[i]).join(' ');
  const t = (idx) => idx.map((i) => r.typed[i]).join(' ');
  for (const op of r.ops) {
    if (op.kind === 'ok' || op.kind === 'cut') { parts.push(html`<span class="w">${m(op.mi)}</span>`); continue; }
    const info = MISTAKE_TYPES[op.type];
    if (!op.mi.length) { parts.push(html`<span class="w err add" title="${info.label}: extra word">+${t(op.ti)}</span>`); continue; }
    if (!op.ti.length) { parts.push(html`<span class="w err ${info.weight}" title="${info.label}"><s>${m(op.mi)}</s></span>`); continue; }
    parts.push(html`<span class="w err ${info.weight}" title="${info.label} — you typed: ${t(op.ti)}">${m(op.mi)}<span class="typed">${t(op.ti)}</span></span>`);
  }
  const rest = r.master.slice(r.coveredWords);
  if (rest.length) {
    const shown = rest.slice(0, MAX_UNTYPED_SHOWN).join(' ');
    parts.push(html`<span class="untyped" title="Not reached">${shown}${rest.length > MAX_UNTYPED_SHOWN ? ' …' : ''}</span>`);
  }
  return html`<div class="legend small"><span class="chip bad">Full mistake (typed text in bold)</span><span class="chip half">Half mistake</span><span class="chip" style="color:var(--add)">+ Extra word</span><span class="chip">Grey = not reached</span></div>
    <div class="diff" lang="${r.master.some((w) => /[ऀ-ॿ]/.test(w)) ? 'hi' : 'en'}">${parts.map((p, i) => (i ? html` ${p}` : p))}</div>`;
}

function mistakeTable(r) {
  const rows = r.ops.filter((o) => o.kind === 'err').slice(0, MAX_TABLE_ROWS);
  if (!rows.length) return html`<p class="ok-t">No mistakes — excellent!</p>`;
  return html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Type</th><th>Weight</th><th>Expected</th><th>You typed</th></tr></thead><tbody>
    ${rows.map((o, i) => {
      const info = MISTAKE_TYPES[o.type];
      return html`<tr><td>${i + 1}</td><td>${info.label}</td><td><span class="chip ${info.weight === 'full' ? 'bad' : 'half'}">${info.weight === 'full' ? 'Full' : 'Half'}</span></td>
        <td>${o.mi.map((x) => r.master[x]).join(' ') || '—'}</td><td>${o.ti.map((x) => r.typed[x]).join(' ') || '—'}</td></tr>`;
    })}</tbody></table></div>`;
}

/** Plain-language coaching based on the shape of this attempt. */
export function insights(attempt, r, preset, q) {
  const tips = [];
  const c = r.counts;
  if (q && q.speedOk && !q.errorOk) tips.push(['🎯', 'You are fast enough but losing marks on errors. Slow down by about 10% — speed above the norm earns nothing extra in a qualifying test.']);
  if (q && !q.speedOk && q.errorOk) tips.push(['⚡', `Accuracy is fine; speed is the gap. You need ${fmtNum(q.requiredKD - r.grossKD)} more key depressions. Do 2-minute sprints on the "Top 200 words" drill daily.`]);
  if (c.omission >= 5) tips.push(['👁', `${c.omission} words were left out. Skipping a line is the costliest error — keep your eyes on the passage and use a finger or the scroll position to track lines.`]);
  if (c.capitalization >= 3) tips.push(['⇧', `${c.capitalization} capitalisation slips. Use Shift for each capital instead of Caps Lock, and check Caps Lock before the test starts.`]);
  if (c.spacing >= 3) tips.push(['␣', `${c.spacing} spacing errors (joined/split words). Strike the space bar with the thumb deliberately at every word end.`]);
  if (c.punctuation >= 4) tips.push([',', `${c.punctuation} punctuation errors. Commas and full stops are half mistakes each — they add up. Try the Punctuation drill.`]);
  if (c.spelling + c.substitution >= 6) tips.push(['✎', `${c.spelling + c.substitution} wrong or misspelt words. Read a word fully before typing it; long words like "administration" are frequent traps.`]);
  const ratio = attempt.keystrokes ? (attempt.backspaces || 0) / attempt.keystrokes : 0;
  if (ratio > 0.08) tips.push(['⌫', `Backspace was ${Math.round(ratio * 100)}% of your keystrokes. Every correction costs about 2–3 key-presses of time; fix only what you notice immediately.`]);
  const pts = speedSeries(attempt.timeline, r.elapsedMs, 60000).map((p) => p.wpm);
  if (pts.length >= 4) {
    const third = Math.floor(pts.length / 3);
    const avg = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
    const first = avg(pts.slice(0, third));
    const last = avg(pts.slice(-third));
    if (first > 0 && last < first * 0.85) tips.push(['⏳', `Your speed dropped ${Math.round((1 - last / first) * 100)}% in the final third. Build stamina with full-length (15-minute) mocks, not only short runs.`]);
  }
  if (!tips.length) tips.push(['🏆', 'Balanced attempt. Keep a steady rhythm and practise a full-length mock every day until the exam.']);
  return tips;
}

export function renderResult(view, attempt, settings, actions = []) {
  const { r, preset, q } = analyse(attempt, settings);
  const series = speedSeries(attempt.timeline, r.elapsedMs, r.elapsedMs > 240000 ? 60000 : 15000);
  const targetWpm = preset ? (preset.kind === 'kd' ? preset.targetKDPH / 60 / 5 : preset.wpm) : null;
  const bars = Object.entries(r.counts).filter(([, n]) => n > 0)
    .map(([k, n]) => ({ label: MISTAKE_TYPES[k].label, value: n, cls: MISTAKE_TYPES[k].weight }))
    .sort((a, b) => b.value - a.value);

  mount(view, html`
    <div class="section spread">
      <div><p class="eyebrow">Result · ${fmtDate(attempt.at)}</p><h2 style="margin:0">${attempt.title}</h2>
        <p class="muted small" style="margin:4px 0 0">${preset ? html`${preset.group} · ${targetLabel(preset)} · ` : ''}${attempt.mode === 'exam' ? 'Exam simulation' : attempt.kind === 'steno' ? 'Steno transcription' : 'Guided practice'}${attempt.pwd ? ' · compensatory time' : ''}</p></div>
      <div class="row no-print actions"></div>
    </div>
    <div class="section">${verdict(attempt, r, preset, q)}</div>
    <div class="section">${kpis(attempt, r, preset)}</div>
    <div class="grid g2 section">
      <div class="card"><h3>Speed through the test</h3>${series.length > 1 ? lineChart([{ values: series.map((p) => p.wpm) }], series.map((p) => fmtClock(p.t)), { target: targetWpm, targetLabel: targetWpm ? `exam norm ${Math.round(targetWpm)} wpm` : '', yLabel: 'WPM over time', area: true }) : html`<p class="muted small">Too short to chart.</p>`}</div>
      <div class="card"><h3>Mistakes by type</h3>${barChart(bars, { label: 'Mistakes by type' })}
        <p class="muted tiny">Full mistake = 1, half mistake = ½. Error % = (full + half ÷ 2) ÷ words compared × 100.</p></div>
    </div>
    <div class="card section"><h3>Coach's notes</h3><ul class="list">${insights(attempt, r, preset, q).map(([ic, t]) => html`<li class="tip"><span class="tip-ic">${ic}</span><span>${t}</span></li>`)}</ul></div>
    <div class="card section"><div class="spread"><h3 style="margin:0">Passage comparison</h3><span class="muted small">Hover a highlighted word for details</span></div>${diffView(r)}</div>
    <div class="card section"><h3>Mistake list</h3>${mistakeTable(r)}</div>
    <p class="muted tiny">Evaluation follows the commonly published SSC method (full/half mistakes, error % to two decimals). Allowed percentages differ between notices — set your own in Settings and always confirm with the official notification.</p>
  `);
  const bar = $('.actions', view);
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = `btn${a.primary ? ' primary' : ''}`;
    b.textContent = a.label;
    b.addEventListener('click', a.onClick);
    bar.append(b);
  }
  return { r, preset, q };
}
