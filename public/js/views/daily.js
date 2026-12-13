// Daily challenge: same passage for everyone (IST date), 5 minutes, global leaderboard.
import { $, html, mount, fmtNum } from '../ui.js';
import { getPassage, dailyPassageId, istDate } from '../passages.js';
import { getAttempts, getSettings } from '../store.js';
import { startSession } from '../flow.js';

export const DAILY_MS = 5 * 60000;

async function fetchJSON(url, init) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

async function loadBoard(el, date) {
  try {
    const { entries } = await fetchJSON(`/api/leaderboard?date=${encodeURIComponent(date)}`);
    const me = getSettings().name;
    mount(el, entries.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Name</th><th class="num">Net WPM</th><th class="num">KDPH</th><th class="num">Error %</th></tr></thead><tbody>
      ${entries.map((e, i) => html`<tr class="${e.name === me ? 'ok-t' : ''}"><td>${i + 1}</td><td>${e.name}</td><td class="num">${fmtNum(e.netWpm, 1)}</td><td class="num">${fmtNum(e.kdph)}</td><td class="num">${fmtNum(e.errorPct, 2)}</td></tr>`)}
      </tbody></table></div>` : html`<p class="muted">No entries yet today — be the first!</p>`);
  } catch (err) {
    mount(el, html`<p class="muted small">Leaderboard unavailable right now (${err.message}). Your attempt is still saved on this device.</p>`);
  }
}

export default function daily(ctx) {
  const date = istDate();
  const passageId = dailyPassageId(date);
  const passage = getPassage(passageId);
  const mine = getAttempts().filter((a) => a.kind === 'daily' && a.dailyDate === date);
  const best = mine.reduce((b, a) => (a.summary?.netWpm > (b?.summary?.netWpm || 0) ? a : b), null);

  mount(ctx.view, html`<div class="grid g2">
    <div class="card tint">
      <p class="eyebrow">Daily challenge · ${date}</p>
      <h2>${passage.title}</h2>
      <p class="muted">Everyone types the same passage today for <b>5 minutes</b> in exam mode. Ranked by net WPM; attempts with more than 10% errors are not ranked. A new passage starts at midnight IST.</p>
      ${best ? html`<p>Your best today: <b>${fmtNum(best.summary.netWpm, 1)} net WPM</b> at ${fmtNum(best.summary.errorPct, 2)}% errors · <a href="#/result/${best.id}">view</a></p>` : ''}
      <div class="row"><button class="btn primary big" id="go">Start today's challenge</button></div>
      ${getSettings().name ? '' : html`<p class="muted small" style="margin-top:10px">Set a display name in <a href="#/settings">Settings</a> to appear on the leaderboard.</p>`}
    </div>
    <div class="card"><div class="spread"><h3 style="margin:0">Today's leaderboard</h3><button class="btn sm" id="reload">Refresh</button></div><div id="board" style="margin-top:10px"><p class="muted small">Loading…</p></div></div>
  </div>`);

  const board = $('#board', ctx.view);
  loadBoard(board, date);
  $('#reload', ctx.view).addEventListener('click', () => loadBoard(board, date));
  $('#go', ctx.view).addEventListener('click', () => {
    startSession(ctx, {
      mode: 'exam', kind: 'daily', dailyDate: date, passageId, lang: 'en', title: `Daily challenge · ${date}`, subtitle: passage.title,
      masterText: passage.text, durationMs: DAILY_MS, fullLength: true, back: '#/daily',
      extraRules: ['Ranked by net WPM. You may submit your best attempt of the day.'],
      force: { allowPause: false }, // a pause would let people read ahead with the clock stopped
      onFinished: (attempt) => ctx.navigate(`#/result/${attempt.id}`),
    });
  });
}

/** Send a finished daily attempt to the Worker, which re-scores it server-side. */
export function submitDaily(attempt, name) {
  return fetchJSON('/api/leaderboard', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, date: attempt.dailyDate, passageId: attempt.passageId, typed: attempt.typedText }),
  });
}
