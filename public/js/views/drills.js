// Drills: targeted short sessions, including a personal drill built from weak keys/words.
import { $, html, mount, bindSeg } from '../ui.js';
import { DRILLS, personalDrill } from '../words.js';
import { getKeyStats, getAttempts, getSettings } from '../store.js';
import { weakKeys, heatmap, inscriptChart } from '../keyboard.js';
import { startSession } from '../flow.js';

const WORDS_PER_MINUTE_BUDGET = 70;

function weakWords() {
  const seen = new Set();
  for (const a of getAttempts().slice(0, 25)) for (const w of a.summary?.wrongWords || []) seen.add(w);
  return [...seen].slice(0, 60);
}

export default function drills(ctx) {
  let minutes = 2;
  const keys = weakKeys(getKeyStats(), 6);
  const words = weakWords();
  const s = getSettings();

  mount(ctx.view, html`
    <div class="spread section"><p class="muted" style="margin:0">Short, focused practice in guided mode. Pick a length, then a drill.</p>
      <div class="seg" id="len">${[1, 2, 3, 5].map((m) => html`<button data-val="${m}" aria-pressed="${m === minutes}">${m} min</button>`)}</div></div>
    <div class="card tint section">
      <div class="spread"><div><p class="eyebrow">Personal drill</p><h3 style="margin:0">Your weak keys and words</h3></div><button class="btn primary" data-drill="personal">Start</button></div>
      <div class="row" style="margin-top:10px">${keys.length ? keys.map((k) => html`<span class="chip bad">${k.key.toUpperCase()} ${Math.round(k.rate * 100)}%</span>`) : html`<span class="muted small">No weak keys detected yet.</span>`}
        ${words.slice(0, 8).map((w) => html`<span class="chip half">${w}</span>`)}</div>
    </div>
    <div class="grid g3 section">${DRILLS.map((d) => html`<div class="card exam-card"><h3 style="margin:0">${d.title}</h3><p class="muted small">${d.desc}</p><div class="row"><button class="btn sm primary" data-drill="${d.id}">Start</button></div></div>`)}</div>
    <div class="grid g2">
      <div class="card"><h3>Mistakes per key</h3>${heatmap(getKeyStats())}<p class="muted tiny" style="margin-top:8px">Darker red = higher miss rate. Hover a key for numbers.</p></div>
      <div class="card"><h3>Hindi InScript layout</h3>${inscriptChart()}
        <p class="muted tiny" style="margin-top:8px">${s.hindiInput === 'inscript' ? 'Built-in InScript is ON (Settings).' : 'Using your system keyboard for Hindi. Turn on built-in InScript in Settings if you have no Hindi keyboard installed.'} Small character = with Shift.</p></div>
    </div>`);

  bindSeg($('#len', ctx.view), (v) => { minutes = Number(v); });
  ctx.view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-drill]');
    if (!b) return;
    const n = minutes * WORDS_PER_MINUTE_BUDGET + 20;
    const drill = DRILLS.find((d) => d.id === b.dataset.drill);
    const list = drill ? drill.gen(n) : personalDrill(keys, words, n);
    const lang = drill ? drill.lang : 'en';
    startSession(ctx, {
      mode: 'practice', kind: 'drill', lang, title: drill ? drill.title : 'Personal drill', eyebrow: `Drill · ${minutes} min`,
      masterText: list.join(' '), durationMs: minutes * 60000, fullLength: false, back: '#/drills',
    });
  });
}
