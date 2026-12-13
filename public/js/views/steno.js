// Stenography: dictation at an exact words-per-minute pace (speech or visual pacer),
// then a timed transcription that is scored against the whole dictated passage.
import { $, html, mount, fmtClock, toast } from '../ui.js';
import { getPreset, stenoPresets } from '../exams.js';
import { buildMasterText, getPassage } from '../passages.js';
import { tokenize } from '../engine.js';
import { getSettings } from '../store.js';
import { presetOptions, passageOptions, freshPassageId } from './common.js';
import { startSession } from '../flow.js';
import { optionsPanel } from './options.js';

const PHRASE_MAX_WORDS = 9;
const RATE_MIN = 0.7;
const RATE_MAX = 2.4;

function phrasesOf(text) {
  const words = tokenize(text);
  const out = [];
  let cur = [];
  for (const w of words) {
    cur.push(w);
    if (/[,.;:?!।]$/.test(w) || cur.length >= PHRASE_MAX_WORDS) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Speaks phrases on a fixed words-per-minute schedule, adapting the speech rate if it falls behind. */
class Dictator {
  constructor({ text, wpm, lang, voice, visual, onProgress, onEnd }) {
    Object.assign(this, { wpm, lang, voice, visual, onProgress, onEnd });
    this.phrases = visual ? tokenize(text).map((w) => [w]) : phrasesOf(text); // pacer reveals word by word
    this.total = this.phrases.reduce((n, p) => n + p.length, 0);
    this.k = 0; this.spoken = 0; this.rate = 1; this.paused = false; this.stopped = false;
    this.pausedTotal = 0; this.pausedAt = 0; this.timer = 0;
  }

  elapsed() { return performance.now() - this.t0 - this.pausedTotal; }
  dueAt(wordsDone) { return (wordsDone / this.wpm) * 60000; }

  start() { this.t0 = performance.now(); this.next(); }

  next() {
    if (this.stopped || this.paused) return;
    if (this.k >= this.phrases.length) { this.finish(); return; }
    const phrase = this.phrases[this.k];
    const after = this.spoken + phrase.length;
    const advance = () => {
      if (this.stopped || this.paused) return;
      this.k++; this.spoken = after; this.onProgress(this.spoken, this.total);
      const wait = this.dueAt(after) - this.elapsed();
      if (!this.visual) this.rate = wait < 0 ? Math.min(RATE_MAX, this.rate * 1.1) : Math.max(RATE_MIN, Math.min(this.rate, 1.15) * (wait > 1500 ? 0.97 : 1));
      this.timer = setTimeout(() => this.next(), Math.max(0, wait));
    };
    if (this.visual) { this.timer = setTimeout(advance, Math.max(0, this.dueAt(after) - this.elapsed())); return; }
    const u = new SpeechSynthesisUtterance(phrase.join(' '));
    u.lang = this.lang === 'hi' ? 'hi-IN' : 'en-IN';
    if (this.voice) u.voice = this.voice;
    u.rate = this.rate;
    u.onend = advance;
    u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') advance(); };
    speechSynthesis.speak(u);
  }

  pause() {
    if (this.paused || this.stopped) return;
    this.paused = true; this.pausedAt = performance.now();
    clearTimeout(this.timer);
    if (!this.visual) speechSynthesis.cancel();
  }

  resume() {
    if (!this.paused || this.stopped) return;
    this.pausedTotal += performance.now() - this.pausedAt;
    this.paused = false;
    this.next();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    if (!this.visual && 'speechSynthesis' in window) speechSynthesis.cancel();
  }

  finish() { this.stop(); this.onEnd(this.spoken); }
}

function voicesFor(lang) {
  if (!('speechSynthesis' in window)) return [];
  const want = lang === 'hi' ? /^hi/i : /^en/i;
  const all = speechSynthesis.getVoices().filter((v) => want.test(v.lang));
  return all.sort((a, b) => Number(/IN/i.test(b.lang)) - Number(/IN/i.test(a.lang)));
}

export default function steno(ctx) {
  const s = getSettings();
  let preset = getPreset(ctx.args[0]) || stenoPresets().find((p) => p.id === s.targetPreset) || getPreset('steno-d-en');
  const canSpeak = 'speechSynthesis' in window;

  mount(ctx.view, html`<div class="grid g2">
    <div class="col"><div class="card">
      <h2>Dictation & transcription</h2>
      <label class="fld"><span>Exam</span><select id="preset">${presetOptions(preset.id, (p) => p.kind === 'steno')}</select></label>
      <label class="fld"><span>Passage</span><select id="passage">${passageOptions(preset.lang, 'random', false)}</select></label>
      <div class="grid g2" style="gap:12px">
        <label class="fld"><span>Dictation speed (wpm)</span><select id="wpm">${[60, 70, 80, 90, 100, 110, 120].map((w) => html`<option ${w === preset.dictationWpm ? 'selected' : ''}>${w}</option>`)}</select></label>
        <label class="fld"><span>Dictation length</span><select id="dmin">${[1, 2, 3, 5, 10].map((m) => html`<option value="${m}" ${m === 10 ? 'selected' : ''}>${m} minute${m > 1 ? 's' : ''}</option>`)}</select></label>
      </div>
      <label class="fld"><span>Dictation source</span><select id="source">
        <option value="voice" ${canSpeak ? '' : 'disabled'}>Spoken by the browser voice</option>
        <option value="visual" ${canSpeak ? '' : 'selected'}>Visual pacer (words appear at the set speed)</option></select>
        <small>${canSpeak ? 'Uses your device\'s built-in voices. Pick an Indian English / Hindi voice if available.' : 'Your browser has no speech engine; the visual pacer will be used.'}</small></label>
      <label class="fld" id="voiceWrap"><span>Voice</span><select id="voice"></select></label>
      <label class="check"><input type="checkbox" id="show"><span>Show the text while dictating (learning mode — not exam-like)</span></label>
      <label class="fld"><span>Transcription time</span><select id="tmode"></select></label>
      <button class="btn primary big" id="start">Start dictation</button>
    </div>
    <details class="card opts-card"><summary><span><b>Transcription options</b><small class="muted" id="optsSum"></small></span></summary><div id="opts"></div></details></div>
    <div class="card">
      <p class="eyebrow">How it works</p>
      <h3>Exactly like the skill test</h3>
      <ol class="small">
        <li>Keep a notebook and pen ready. The passage is dictated at the chosen speed — take it down in shorthand.</li>
        <li>When dictation ends, start the transcription on the computer. The passage is <b>not</b> shown.</li>
        <li>Your transcript is compared with the whole dictated passage: words you leave out count as omissions.</li>
      </ol>
      <div class="callout small">SSC dictation is 10 minutes: 100 wpm for Grade C, 80 wpm for Grade D. Transcription time: Grade C 40 min (English) / 55 min (Hindi); Grade D 50 / 65 min; more for scribe-eligible candidates.</div>
      <p class="muted small" style="margin-top:12px">Shorter dictations get proportionally shorter transcription time. Only full 10-minute dictations at the exam speed are graded pass/fail.</p>
    </div>
  </div>`);

  const $v = (id) => $(`#${id}`, ctx.view);
  optionsPanel($v('opts'), { mode: 'exam', hideText: true, onSummary: (t) => { $v('optsSum').textContent = t; } });
  function fillVoices() {
    const list = voicesFor(preset.lang);
    mount($v('voice'), list.length ? html`${list.map((v, i) => html`<option value="${i}">${v.name} (${v.lang})</option>`)}` : html`<option value="">Default voice</option>`);
  }
  function fillTimes() {
    const dmin = Number($v('dmin').value);
    const full = s.pwd ? preset.pwdMinutes : preset.minutes;
    const prop = Math.max(2, Math.ceil((full * dmin) / preset.dictationMinutes));
    mount($v('tmode'), html`<option value="${prop}">${prop} minutes${dmin === preset.dictationMinutes ? ' (exam time)' : ' (proportional)'}</option>${prop !== full ? html`<option value="${full}">${full} minutes (full exam time)</option>` : ''}`);
  }
  const onSource = () => $v('voiceWrap').classList.toggle('hidden', $v('source').value !== 'voice');
  $v('preset').addEventListener('change', () => {
    preset = getPreset($v('preset').value);
    mount($v('passage'), passageOptions(preset.lang, 'random', false));
    $v('wpm').value = String(preset.dictationWpm);
    fillVoices(); fillTimes();
  });
  $v('dmin').addEventListener('change', fillTimes);
  $v('source').addEventListener('change', onSource);
  if (canSpeak) speechSynthesis.addEventListener('voiceschanged', fillVoices, { once: true });
  fillVoices(); fillTimes(); onSource();

  $v('start').addEventListener('click', () => {
    const wpm = Number($v('wpm').value);
    const dmin = Number($v('dmin').value);
    const passageId = $v('passage').value === 'random' ? freshPassageId(preset.lang) : $v('passage').value;
    const text = buildMasterText(preset, passageId, { dictationWpm: wpm, dictationMinutes: dmin });
    const visual = $v('source').value !== 'voice';
    const voice = visual ? null : voicesFor(preset.lang)[Number($v('voice').value)] || null;
    if (!visual && preset.lang === 'hi' && !voice) toast('No Hindi voice found on this device — install one or use the visual pacer.');
    dictate(ctx, {
      preset, passageId, text, wpm, dmin, visual, voice, show: $v('show').checked,
      transcribeMin: Number($v('tmode').value), graded: dmin === preset.dictationMinutes && wpm === preset.dictationWpm,
    });
  });
}

function dictate(ctx, o) {
  const words = tokenize(o.text);
  const totalMs = (words.length / o.wpm) * 60000;
  mount(ctx.view, html`<div class="card dict">
    <p class="eyebrow">${o.preset.short} · ${o.wpm} wpm · ${o.dmin} min</p>
    <h2 id="dstate">Get ready…</h2>
    <div class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="timer" id="dleft">${fmtClock(totalMs)}</div>
    <div class="bar" style="max-width:520px;margin:12px auto"><i id="dbar" style="width:0%"></i></div>
    <p class="muted small" id="dcount">0 / ${words.length} words</p>
    <div class="row" style="justify-content:center"><button class="btn" id="pause">Pause</button><button class="btn" id="stop">Stop and transcribe</button><button class="btn danger" id="abort">Abort</button></div>
    ${o.show || o.visual ? html`<div class="dict-text passage card flat" id="dtext" lang="${o.preset.lang}"></div>` : ''}
  </div>`);
  const card = $('.dict', ctx.view);
  const textEl = $('#dtext', ctx.view);
  const startedAt = performance.now() + 3000;
  let clock = 0;
  const showWords = (n) => {
    if (!textEl) return;
    const visible = o.visual && !o.show ? words.slice(Math.max(0, n - 12), n) : words;
    const spokenCount = o.visual && !o.show ? visible.length : n;
    textEl.innerHTML = '';
    const sp = document.createElement('span'); sp.className = 'spoken'; sp.textContent = visible.slice(0, spokenCount).join(' ') + ' ';
    const pe = document.createElement('span'); pe.className = 'pending'; pe.textContent = o.show ? visible.slice(spokenCount).join(' ') : '';
    textEl.append(sp, pe);
    textEl.scrollTop = textEl.scrollHeight;
  };
  const d = new Dictator({
    text: o.text, wpm: o.wpm, lang: o.preset.lang, voice: o.voice, visual: o.visual,
    onProgress: (n, total) => {
      $('#dcount', ctx.view).textContent = `${n} / ${total} words`;
      $('#dbar', ctx.view).style.width = `${(n / total) * 100}%`;
      showWords(n);
    },
    onEnd: (spoken) => { clearInterval(clock); ctx.endSession(); transcribePrompt(ctx, o, words.slice(0, spoken).join(' ')); },
  });
  ctx.beginSession({ running: true, abort: () => { clearInterval(clock); d.stop(); } });
  showWords(0);
  setTimeout(() => {
    if (d.stopped) return;
    $('#dstate', ctx.view).textContent = o.visual ? 'Write as the words appear' : 'Dictation in progress';
    card.classList.add('speaking');
    d.start();
    clock = setInterval(() => { if (!d.paused) $('#dleft', ctx.view).textContent = fmtClock(totalMs - d.elapsed()); }, 250);
  }, Math.max(0, startedAt - performance.now()));
  $('#pause', ctx.view).addEventListener('click', (e) => {
    if (d.paused) { d.resume(); e.target.textContent = 'Pause'; card.classList.add('speaking'); } else { d.pause(); e.target.textContent = 'Resume'; card.classList.remove('speaking'); }
  });
  $('#stop', ctx.view).addEventListener('click', () => { if (d.t0) d.finish(); });
  $('#abort', ctx.view).addEventListener('click', () => { clearInterval(clock); d.stop(); ctx.endSession(); ctx.navigate('#/steno'); });
}

function transcribePrompt(ctx, o, dictated) {
  if (!dictated) { toast('Nothing was dictated.'); ctx.navigate('#/steno'); return; }
  mount(ctx.view, html`<div class="card dict"><p class="eyebrow">Dictation finished</p><h2>Read through your notes</h2>
    <p class="muted">You will have <b>${o.transcribeMin} minutes</b> to transcribe ${tokenize(dictated).length} words. The passage will not be shown.</p>
    <button class="btn primary big" id="go">Start transcription</button></div>`);
  $('#go', ctx.view).addEventListener('click', () => {
    startSession(ctx, {
      mode: 'exam', kind: 'steno', presetId: o.preset.id, passageId: o.passageId, lang: o.preset.lang,
      title: `${o.preset.short} transcription — ${getPassage(o.passageId)?.title || ''}`, subtitle: `${o.wpm} wpm dictation`,
      masterText: dictated, durationMs: o.transcribeMin * 60000, coverAll: true, hideText: true, fullLength: o.graded,
      extraRules: ['Words you leave out are counted as omissions (full mistakes).'], back: '#/steno',
    });
  });
}
