// Rules & tips: what the SSC skill tests require, how mistakes are counted, and
// practical advice drawn from candidate experiences.
import { html, mount } from '../ui.js';
import { PRESETS, CATEGORIES, targetLabel } from '../exams.js';
import { MISTAKE_TYPES } from '../engine.js';

const EXPERIENCE = [
  ['Unfamiliar keyboards', 'Exam-centre keyboards are often stiff full-size boards. Practise on a desktop keyboard, and ask the invigilator for a replacement before the test if a key sticks.'],
  ['No highlighting', 'The exam screen does not mark your position in the passage. Train in Exam simulation mode so line-tracking becomes automatic.'],
  ['Scrolling the passage', 'Many candidates type only the visible part and stop. Scroll the passage box yourself when you reach the last visible line.'],
  ['Cursor movement', 'Backspace is generally allowed, but arrow keys may not let you go back to earlier lines. Correct mistakes immediately, or leave them.'],
  ['Time pressure', 'The clock keeps running while you correct. A correction costs 2–3 key-presses of time; ignoring a small error is often cheaper.'],
  ['Hindi layout confusion', 'Hindi tests use Unicode (Mangal). Confirm whether the centre offers InScript or Remington (GAIL), and practise only that layout.'],
  ['Nerves at the start', 'Read the instructions calmly, check Caps Lock, rest your fingers on the home row, then start at a comfortable pace.'],
  ['Stamina', 'Errors rise sharply in the last five minutes. Full-length mocks every day build the endurance that short runs cannot.'],
];

const FAQ = [
  ['What is a key depression?', 'Every key you press that puts a character on screen, including the space bar. SSC treats 5 key depressions as one word, so 8,000 KDPH ≈ 26.7 wpm and 10,500 KDPH = 35 wpm.'],
  ['Is the skill test scored?', 'DEST and the typing test are qualifying: you must meet the norm, but marks are not added to your merit.'],
  ['Do untyped words count as errors?', 'In a time-bound typing test, only the part of the passage you reached is compared. In stenography, the whole dictated passage is compared, so missing words are omissions.'],
  ['Why does my error % differ from other sites?', 'Sites use different rules. SkillDesk uses the commonly published SSC method: full mistake = 1, half mistake = ½, error % rounded to two decimals.'],
];

export default function rules(ctx) {
  mount(ctx.view, html`
    <div class="callout section">SkillDesk is an independent practice tool and is not affiliated with the Staff Selection Commission. Requirements and error limits differ between notices — always confirm them in the official notification for your exam.</div>

    <div class="card section"><h2>Skill test requirements</h2>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Exam</th><th>Test</th><th>Language</th><th>Speed norm</th><th class="num">Time</th><th class="num">PwBD time</th><th>Passage / dictation</th></tr></thead><tbody>
      ${PRESETS.map((p) => html`<tr><td>${p.group}</td><td>${p.title}</td><td>${p.lang === 'hi' ? 'Hindi' : 'English'}</td><td>${targetLabel(p)}</td>
        <td class="num">${p.minutes} min</td><td class="num">${p.pwdMinutes} min</td>
        <td>${p.kind === 'kd' ? `${p.passageKD[0].toLocaleString('en-IN')}–${p.passageKD[1].toLocaleString('en-IN')} key depressions` : p.kind === 'wpm' ? `${p.requiredKD.toLocaleString('en-IN')} key depressions in ${p.minutes} min` : `${p.dictationMinutes} min at ${p.dictationWpm} wpm, then transcription`}</td></tr>`)}
      </tbody></table></div>
      <p class="muted tiny" style="margin-top:8px">PwBD time applies to candidates eligible for compensatory time / a scribe as defined in the notice.</p>
    </div>

    <div class="grid g2 section">
      <div class="card"><h2>How mistakes are counted</h2>
        <table class="tbl"><thead><tr><th>Mistake</th><th>Weight</th><th>Meaning</th></tr></thead><tbody>
        ${Object.values(MISTAKE_TYPES).map((m) => html`<tr><td>${m.label}</td><td><span class="chip ${m.weight === 'full' ? 'bad' : 'half'}">${m.weight === 'full' ? 'Full (1)' : 'Half (½)'}</span></td><td class="small">${m.help}</td></tr>`)}
        </tbody></table>
        <div class="callout info small" style="margin-top:12px"><b>Error % = (full mistakes + half mistakes ÷ 2) ÷ words compared × 100</b>, rounded to two decimal places.</div>
      </div>
      <div class="card"><h2>Allowed error % used for practice</h2>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Test</th>${CATEGORIES.map((c) => html`<th class="num">${c}</th>`)}</tr></thead><tbody>
        ${PRESETS.map((p) => html`<tr><td>${p.short}</td>${CATEGORIES.map((c) => html`<td class="num">${p.allowedErrors[c]}</td>`)}</tr>`)}
        </tbody></table></div>
        <p class="muted small" style="margin-top:8px">These defaults reflect figures widely reported for recent notices (for example, steno Grade D: up to 7% for UR and 10% for reserved categories). If your notice differs, set your own limit in Settings → Allowed error %.</p>
      </div>
    </div>

    <div class="card section"><h2>What candidates run into — and how to prepare</h2>
      <div class="grid g2">${EXPERIENCE.map(([t, d]) => html`<div class="tip"><span class="tip-ic">✓</span><div><b>${t}</b><p class="muted small" style="margin:2px 0 0">${d}</p></div></div>`)}</div>
    </div>

    <div class="grid g2 section">
      <div class="card"><h2>A 30-day plan</h2><ol class="small">
        <li><b>Days 1–3:</b> One full mock in Exam simulation to set a baseline. Note your weakest mistake type.</li>
        <li><b>Days 4–14:</b> 10 min drills (home row → weak keys) + one guided passage + one full mock daily. Target accuracy, not speed.</li>
        <li><b>Days 15–25:</b> Two full mocks a day in Exam simulation. Push speed 5% above the norm while keeping errors under half the allowance.</li>
        <li><b>Days 26–30:</b> Exam rehearsal: same time of day as your slot, unfamiliar passages, cursor lock on. Rest the day before.</li>
      </ol></div>
      <div class="card"><h2>FAQ</h2><ul class="list">${FAQ.map(([q, a]) => html`<li><b>${q}</b><p class="muted small" style="margin:4px 0 0">${a}</p></li>`)}</ul></div>
    </div>
  `);
}
