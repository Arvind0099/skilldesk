// Result page for a stored attempt, with retry / practise-mistakes / leaderboard actions.
import { html, mount, toast, confirmDialog } from '../ui.js';
import { getAttempt, getSettings, updateAttempt, deleteAttempt } from '../store.js';
import { renderResult } from '../result.js';
import { startSession, replayOptions } from '../flow.js';
import { submitDaily } from './daily.js';
import { istDate } from '../passages.js';
import { personalDrill } from '../words.js';

/** Replay an attempt. A daily retry goes through the daily page (today) or becomes plain practice (past day). */
function retry(ctx, attempt) {
  if (attempt.kind === 'daily' && attempt.dailyDate === istDate()) return ctx.navigate('#/daily');
  const opts = replayOptions(attempt);
  if (attempt.kind === 'daily') {
    delete opts.dailyDate;
    opts.kind = 'exam';
  }
  return startSession(ctx, { ...opts, back: backFor(attempt) });
}

function backFor(a) {
  if (a.kind === 'drill') return '#/drills';
  if (a.kind === 'steno') return '#/steno';
  if (a.kind === 'daily') return '#/daily';
  return a.presetId ? `#/test/${a.presetId}` : '#/test';
}

export default function result(ctx) {
  const attempt = getAttempt(ctx.args[0]);
  if (!attempt) {
    mount(ctx.view, html`<div class="card"><h2>Result not found</h2><p class="muted">It may have been deleted or this link is from another device.</p><a class="btn primary" href="#/stats">Go to analytics</a></div>`);
    return;
  }
  if (!attempt.masterText) {
    mount(ctx.view, html`<div class="card"><h2>${attempt.title}</h2><p class="muted">The detailed text of this older attempt was trimmed to save space. Summary: ${attempt.summary?.netWpm} net WPM, ${attempt.summary?.errorPct}% errors.</p></div>`);
    return;
  }
  const s = getSettings();
  const actions = [];
  if (attempt.kind === 'daily' && !attempt.submitted) {
    actions.push({
      label: 'Submit to leaderboard', primary: true,
      onClick: async (e) => {
        if (!s.name) { toast('Set a display name in Settings first.'); ctx.navigate('#/settings'); return; }
        e.target.disabled = true;
        try {
          const res = await submitDaily(attempt, s.name);
          updateAttempt(attempt.id, { submitted: true });
          toast(res.rank ? `Submitted! You are #${res.rank} today.` : 'Submitted.');
          ctx.navigate('#/daily');
        } catch (err) {
          toast(err.message);
          e.target.disabled = false;
        }
      },
    });
  }
  if (attempt.kind !== 'steno') {
    actions.push({ label: 'Retry same passage', primary: !actions.length, onClick: () => retry(ctx, attempt) });
  }
  actions.push({ label: attempt.kind === 'steno' ? 'New dictation' : 'New test', onClick: () => ctx.navigate(backFor(attempt)) });
  if (attempt.summary?.wrongWords?.length) {
    actions.push({
      label: 'Practise my mistakes',
      onClick: () => startSession(ctx, {
        mode: 'practice', kind: 'drill', lang: attempt.lang || 'en', title: 'Words you got wrong', eyebrow: 'Drill · 2 min',
        masterText: personalDrill([], attempt.summary.wrongWords, 160).join(' '), durationMs: 120000, fullLength: false, back: '#/drills',
      }),
    });
  }
  actions.push({ label: 'Print / PDF', onClick: () => window.print() });
  actions.push({
    label: 'Delete',
    onClick: async () => {
      if (await confirmDialog({ title: 'Delete this result?', body: 'This removes it from your history on this device.', ok: 'Delete', danger: true })) {
        deleteAttempt(attempt.id);
        ctx.navigate('#/stats');
      }
    },
  });
  renderResult(ctx.view, attempt, s, actions);
}
