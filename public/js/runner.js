// Typing session runners.
//  runExam     – CBT-style screen: passage on top, plain text box below, countdown,
//                no paste, optional cursor lock and backspace policy, auto-submit.
//  runPractice – guided mode: live per-character feedback, caret, WPM/accuracy.
import { $, html, mount, fmtClock, confirmDialog, click } from './ui.js';
import { tokenize } from './engine.js';
import { liveSpeed, liveMistakes, liveProgress, currentWordIndex } from './live.js';
import { createClock } from './clock.js';
import { inscriptFor, insertAtCaret } from './keyboard.js';

const TICK_MS = 250;
const TIMELINE_STEP_MS = 1000;
const WARN_MS = 60000;
const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
const BLOCKED_CTRL = new Set(['a', 'v', 'x', 'c', 'z', 'y']);

function langAttr(lang) { return lang === 'hi' ? 'hi' : 'en'; }

/** Returns true if this Backspace/Delete should be blocked under the policy. */
function blockDelete(e, el, policy) {
  if (e.key !== 'Backspace' && e.key !== 'Delete') return false;
  if (policy === 'disabled') return true;
  if (e.key === 'Delete') return policy !== 'allowed';
  if (policy === 'word') {
    const before = el.value.slice(0, el.selectionStart);
    return before === '' || /\s$/.test(before) || e.ctrlKey;
  }
  return false;
}

function instructionsScreen(view, cfg, onStart) {
  document.body.classList.add('exam-mode');
  const policy = { allowed: 'Backspace is allowed to correct mistakes (it costs time).', word: 'Backspace works only inside the word you are typing.', disabled: 'Backspace and Delete are disabled.' }[cfg.backspace];
  mount(view, html`<div class="cbt">
    <div class="cbt-head"><div class="who"><b>${cfg.title}</b><span>${cfg.subtitle || ''}</span></div>
      <div class="tleft"><span>Duration</span><b class="timer">${fmtClock(cfg.durationMs)}</b></div></div>
    <div class="cbt-start">
      <div class="card">
        <p class="eyebrow">Instructions</p>
        <h2>Read carefully before you start</h2>
        <ol>
          <li>The test lasts <b>${Math.round(cfg.durationMs / 60000)} minutes</b>. The clock at the top right counts down; the test is submitted automatically at 00:00.</li>
          ${cfg.hideText ? html`<li>Transcribe your shorthand notes. The dictated passage is <b>not</b> shown.</li>` : html`<li>The passage appears in the upper box; type it in the lower box exactly as shown, including capitals and punctuation.</li>`}
          <li>${policy}</li>
          ${cfg.cursor === 'end' ? html`<li>Arrow keys and mouse clicks cannot move the cursor back into earlier text.</li>` : ''}
          <li>Copy, cut and paste are disabled. Spell-check and auto-correct are off.</li>
          <li>${cfg.blockEnter ? html`The <kbd>Enter</kbd> key is switched off; type the passage as one paragraph with single spaces.` : html`Press <kbd>Enter</kbd> only if the passage has a new paragraph; otherwise keep typing with single spaces.`}</li>
          ${cfg.allowPause ? html`<li>You may pause (practice only). The passage is hidden while paused.</li>` : ''}
          ${cfg.highlight && !cfg.hideText ? html`<li>The word you are on is highlighted in the passage (practice aid).</li>` : ''}
          ${cfg.extraRules ? cfg.extraRules.map((r) => html`<li>${r}</li>`) : ''}
        </ol>
        <div class="callout info small">Keyboard check: type a few words below to confirm every key works. In the real exam, report a faulty keyboard to the invigilator <b>before</b> the test starts.</div>
        <input type="text" class="kcheck" placeholder="Type here to test your keyboard…" aria-label="Keyboard check" lang="${langAttr(cfg.lang)}" spellcheck="false" autocomplete="off" style="margin:10px 0 16px">
        <label class="check"><input type="checkbox" class="agree"> <span>I have read and understood the instructions.</span></label>
        <div class="row"><button class="btn primary big start" disabled>Start test</button><button class="btn cancel">Cancel</button></div>
      </div>
    </div></div>`);
  const agree = $('.agree', view);
  const start = $('.start', view);
  agree.addEventListener('change', () => { start.disabled = !agree.checked; });
  start.addEventListener('click', onStart);
  $('.cancel', view).addEventListener('click', () => { document.body.classList.remove('exam-mode'); cfg.onCancel?.(); });
  const kc = $('.kcheck', view);
  kc.addEventListener('keydown', (e) => {
    if (cfg.lang === 'hi' && cfg.hindiInput === 'inscript') {
      const t = inscriptFor(e);
      if (t) { e.preventDefault(); insertAtCaret(kc, t); }
    }
  });
}

const COUNTER_KEYS = ['wpm', 'words', 'kd', 'errors', 'progress'];
const MISTAKES_EVERY_MS = 3000; // re-scoring the whole text is the costly counter

/** Live counter chips for the exam footer. */
function examCounters(cfg, text, ms, mistakes) {
  const live = cfg.live || {};
  const sp = liveSpeed(text, ms);
  const items = [];
  if (live.wpm) items.push(['Speed', `${sp.wpm} wpm`]);
  if (live.words) items.push(['Words', sp.words]);
  if (live.kd) items.push(['Key depressions', sp.kd], ['KDPH', sp.kdph.toLocaleString('en-IN')]);
  if (live.errors && !cfg.hideText && mistakes) items.push(['Mistakes', `${mistakes.full} full · ${mistakes.half} half (${mistakes.errorPct}%)`]);
  if (live.progress) items.push(['Progress', `${liveProgress(cfg.masterText, text)}%`]);
  return html`${items.map(([label, value]) => html`<span>${label} <b>${value}</b></span>`)}`;
}

/** CBT exam runner. Resolves through onDone({typedText, elapsedMs, endedByTimer, timeline, keystrokes, backspaces}). */
export function runExam(view, cfg, onDone) {
  const clock = createClock();
  const live = cfg.live || {};
  const showCounters = COUNTER_KEYS.some((k) => live[k]);
  const highlight = cfg.highlight && !cfg.hideText;
  let timer = 0;
  let finished = false;
  let keystrokes = 0;
  let backspaces = 0;
  let lastSample = -TIMELINE_STEP_MS;
  let mistakes = null;
  let mistakesAt = -Infinity;
  let hlIndex = -1;
  const timeline = [[0, 0]];
  const ctl = { running: true, abort: () => cleanup() };

  const onUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
  addEventListener('beforeunload', onUnload);

  function cleanup() {
    clearInterval(timer);
    removeEventListener('beforeunload', onUnload);
    document.body.classList.remove('exam-mode');
    ctl.running = false;
  }

  function finish(endedByTimer) {
    if (finished) return;
    finished = true;
    const box = $('.cbt-type', view);
    const typedText = box ? box.value : '';
    const ms = endedByTimer ? cfg.durationMs : Math.min(clock.elapsed(), cfg.durationMs);
    timeline.push([Math.round(ms), typedText.length]);
    cleanup();
    onDone({ typedText, elapsedMs: Math.round(ms), endedByTimer, timeline, keystrokes, backspaces });
  }

  function startClock() {
    if (clock.started) return;
    clock.start();
    timer = setInterval(tick, TICK_MS);
  }

  function showTime(left) {
    const t = $('.cbt-head .timer', view);
    if (!t) return;
    const visible = live.timer || left <= WARN_MS; // a hidden clock still appears in the last minute
    t.textContent = visible ? fmtClock(left) : 'Hidden';
    t.classList.toggle('warn', left <= WARN_MS);
  }

  function tick() {
    if (clock.paused) return;
    const left = cfg.durationMs - clock.elapsed();
    showTime(left);
    updateLive();
    if (left <= 0) finish(true);
  }

  function updateLive() {
    const box = $('.cbt-type', view);
    const el = $('.live', view);
    if (!showCounters || !box || !el) return;
    const ms = clock.elapsed();
    if (live.errors && !cfg.hideText && ms - mistakesAt >= MISTAKES_EVERY_MS) {
      mistakes = liveMistakes(cfg.masterText, box.value);
      mistakesAt = ms;
    }
    mount(el, examCounters(cfg, box.value, ms, mistakes));
  }

  function highlightAt(i) {
    if (!highlight || i === hlIndex) return;
    $(`#hw${hlIndex}`, view)?.classList.remove('hl');
    hlIndex = i;
    const el = $(`#hw${i}`, view);
    const pane = $('.cbt-passage', view);
    if (!el || !pane) return;
    el.classList.add('hl');
    const r = el.getBoundingClientRect();
    const p = pane.getBoundingClientRect();
    if (r.top < p.top || r.bottom > p.bottom - r.height) pane.scrollTop += r.top - p.top - p.height / 3;
  }

  function togglePause() {
    if (!clock.started || finished) return;
    const box = $('.cbt-type', view);
    const paused = !clock.paused;
    if (paused) clock.pause(); else clock.resume();
    $('.cbt', view).classList.toggle('paused', paused);
    $('.pause-note', view).classList.toggle('hidden', !paused);
    $('.pause', view).textContent = paused ? 'Resume' : 'Pause';
    box.disabled = paused;
    if (!paused) box.focus();
  }

  function passageHtml() {
    if (cfg.hideText) return '';
    const body = highlight ? html`${tokenize(cfg.masterText).map((w, i) => html`<span id="hw${i}">${w}</span> `)}` : cfg.masterText;
    return html`<div><div class="cbt-label">Passage</div><div class="cbt-passage passage" lang="${langAttr(cfg.lang)}" tabindex="0">${body}</div></div>`;
  }

  function testScreen() {
    mount(view, html`<div class="cbt">
      <div class="cbt-head"><div class="who"><b>${cfg.title}</b><span>${cfg.candidate || ''}</span></div>
        <div class="tleft"><span>Time left</span><b class="timer" aria-live="off">${live.timer ? fmtClock(cfg.durationMs) : 'Hidden'}</b></div></div>
      <div class="cbt-body">
        ${passageHtml()}
        <div class="pause-note callout info hidden" role="status">Paused: the clock is stopped and the passage is hidden. Press <b>Resume</b> to continue.</div>
        <div><div class="cbt-label">Type here${cfg.startOnFirstKey ? ' (the clock starts with your first key)' : ''}</div>
          <textarea class="type-area cbt-type" lang="${langAttr(cfg.lang)}" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-label="Typing box"></textarea></div>
        <div class="cbt-foot"><div class="live" aria-live="off">${showCounters ? '' : html`<span class="locked">Live counters are off, as in the real exam. Turn them on in Test options.</span>`}</div>
          ${cfg.allowPause ? html`<button class="btn pause" type="button">Pause</button>` : ''}
          <button class="btn primary big submit">Submit</button></div>
      </div></div>`);
    const box = $('.cbt-type', view);
    const block = (e) => e.preventDefault();
    ['paste', 'drop', 'cut', 'copy', 'contextmenu', 'dragstart'].forEach((ev) => box.addEventListener(ev, block));
    $('.cbt-passage', view)?.addEventListener('copy', block);
    const toEnd = () => { if (cfg.cursor === 'end') setTimeout(() => box.setSelectionRange(box.value.length, box.value.length), 0); };
    box.addEventListener('mouseup', toEnd);
    box.addEventListener('focus', toEnd);
    box.addEventListener('select', toEnd);
    box.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && BLOCKED_CTRL.has(e.key.toLowerCase())) { e.preventDefault(); return; }
      if (cfg.startOnFirstKey && e.key.length === 1 && !e.ctrlKey && !e.metaKey) startClock(); // a typed character, not Shift/Tab/arrows
      if (cfg.cursor === 'end' && NAV_KEYS.has(e.key)) { e.preventDefault(); return; }
      if (blockDelete(e, box, cfg.backspace)) { e.preventDefault(); return; }
      if (e.key === 'Tab' || (e.key === 'Enter' && cfg.blockEnter)) { e.preventDefault(); return; }
      if (e.key === 'Backspace') backspaces++;
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') keystrokes++;
      if (cfg.lang === 'hi' && cfg.hindiInput === 'inscript') {
        const t = inscriptFor(e);
        if (t) { e.preventDefault(); insertAtCaret(box, t); }
      }
      if (cfg.sound && e.key.length === 1) click();
    });
    box.addEventListener('beforeinput', (e) => {
      if (cfg.backspace === 'disabled' && e.inputType.startsWith('delete')) e.preventDefault();
      if (cfg.blockEnter && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) e.preventDefault();
      if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') e.preventDefault();
    });
    box.addEventListener('input', () => {
      const ms = clock.elapsed();
      if (clock.started && ms - lastSample >= TIMELINE_STEP_MS) { timeline.push([Math.round(ms), box.value.length]); lastSample = ms; }
      highlightAt(currentWordIndex(box.value));
    });
    $('.pause', view)?.addEventListener('click', togglePause);
    $('.submit', view).addEventListener('click', async () => {
      const left = cfg.durationMs - clock.elapsed();
      const ok = await confirmDialog({ title: 'Submit your test?', body: clock.started ? `You still have ${fmtClock(left)} left. You cannot change your answer after submitting.` : 'You have not started typing yet.', ok: 'Submit', cancel: 'Keep typing' });
      if (ok) finish(false); else if (!clock.paused) box.focus();
    });
    highlightAt(0);
    box.focus();
    if (!cfg.startOnFirstKey) startClock();
  }

  if (cfg.skipInstructions) testScreen();
  else instructionsScreen(view, { ...cfg, onCancel: () => { cleanup(); cfg.onCancel?.(); } }, testScreen);
  return ctl;
}

// ------------------------------------------------------------------ practice

/** Guided practice runner with live feedback. onDone({typedText, elapsedMs, endedByTimer, timeline, keystrokes, backspaces, keyDelta}) */
export function runPractice(view, cfg, onDone) {
  const words = tokenize(cfg.masterText);
  const typed = [];
  let cur = '';
  const clock = createClock();
  const live = cfg.live || {};
  let timer = 0;
  let finished = false;
  let correct = 0;
  let wrong = 0;
  let backspaces = 0;
  let lastSample = -TIMELINE_STEP_MS;
  let typedChars = 0;
  const timeline = [[0, 0]];
  const keyDelta = {};
  const ctl = { running: true, abort: () => cleanup() };
  const hit = (ch, ok) => {
    const k = keyDelta[ch] || { hits: 0, misses: 0 };
    keyDelta[ch] = ok ? { ...k, hits: k.hits + 1 } : { ...k, misses: k.misses + 1 };
  };
  const elapsed = () => clock.elapsed();
  const kpi = (on, cls, value, label) => (on ? html`<div class="kpi"><b class="${cls}">${value}</b><span>${label}</span></div>` : '');
  const anyCounter = Object.values(live).some(Boolean);

  mount(view, html`<div class="practice">
    <div class="spread"><div><p class="eyebrow">${cfg.eyebrow || 'Guided practice'}</p><h2 style="margin:0">${cfg.title}</h2></div>
      <div class="row">${cfg.allowPause ? html`<button class="btn pause" type="button">Pause</button>` : ''}<button class="btn restart" title="Esc">↻ Restart</button><button class="btn primary finish" title="Ctrl+Enter">Finish</button></div></div>
    <div class="card p-stats ${anyCounter ? '' : 'hidden'}">
      ${kpi(live.timer, 's-time', cfg.durationMs ? fmtClock(cfg.durationMs) : '00:00', cfg.durationMs ? 'time left' : 'time')}
      ${kpi(live.wpm, 's-wpm', 0, 'WPM')}
      ${kpi(live.errors, 's-acc', '100%', 'keystroke accuracy')}
      ${kpi(live.errors, 's-err', 0, 'wrong words')}
      ${kpi(live.words, 's-words', 0, 'words typed')}
      ${kpi(live.kd, 's-kd', 0, 'key depressions')}
      ${kpi(live.progress, 's-prog', '0%', 'progress')}
    </div>
    <div class="pause-note callout info hidden" role="status">Paused: the clock is stopped and the passage is hidden. Press <b>Resume</b> to continue.</div>
    <div class="p-text" lang="${langAttr(cfg.lang)}">
      <div class="passage">${words.map((w, i) => html`<span class="wd" id="pw${i}">${w}</span> `)}</div>
      <input class="p-input" type="text" lang="${langAttr(cfg.lang)}" aria-label="Type the passage" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off">
      <div class="p-focus hidden">Click here or press any key to continue typing</div>
    </div>
    <p class="muted small">Tip: the timer starts with your first key. <kbd>Esc</kbd> restarts, <kbd>Ctrl</kbd>+<kbd>Enter</kbd> finishes.${cfg.backspace === 'allowed' ? ' Backspace at the start of a word takes you back to the previous one.' : cfg.backspace === 'word' ? ' Going back to earlier words is switched off.' : ' Backspace is switched off.'} Wrong words stay underlined; in the exam each one is a full mistake.</p>
  </div>`);

  const box = $('.p-text', view);
  const input = $('.p-input', view);
  const focusOverlay = $('.p-focus', view);
  const wordEl = (i) => $(`#pw${i}`, view);

  function renderWord(i, text, current) {
    const el = wordEl(i);
    if (!el) return;
    const target = words[i];
    const chars = [...target];
    const got = [...text];
    let out = '';
    const max = Math.max(chars.length, got.length);
    for (let k = 0; k < max; k++) {
      if (current && k === got.length) out += '<span class="caret"></span>';
      if (k < got.length && k < chars.length) out += `<span class="c ${got[k] === chars[k] ? 'ok' : 'bad'}">${escapeChar(chars[k])}</span>`;
      else if (k < got.length) out += `<span class="c extra">${escapeChar(got[k])}</span>`;
      else out += escapeChar(chars[k]);
    }
    if (current && got.length >= max) out += '<span class="caret"></span>';
    el.innerHTML = out;
    el.classList.toggle('cur', current);
    el.classList.toggle('done', !current && i < typed.length);
    el.classList.toggle('wrong', !current && i < typed.length && text !== target);
  }

  function scrollIntoView(i) {
    const el = wordEl(i);
    if (!el) return;
    const top = el.offsetTop;
    const lh = el.offsetHeight || 30;
    if (top - box.scrollTop > box.clientHeight * 0.45 || top < box.scrollTop) box.scrollTop = Math.max(0, top - lh * 1.2);
  }

  function startClock() {
    if (clock.started) return;
    clock.start();
    timer = setInterval(tick, TICK_MS);
  }

  function togglePause() {
    if (!clock.started || finished) return;
    const paused = !clock.paused;
    if (paused) clock.pause(); else clock.resume();
    box.classList.toggle('paused', paused);
    $('.pause-note', view).classList.toggle('hidden', !paused);
    $('.pause', view).textContent = paused ? 'Resume' : 'Pause';
    input.disabled = paused;
    if (!paused) input.focus();
  }

  const setText = (cls, value) => { const el = $(cls, view); if (el) el.textContent = value; };

  function totalChars() { return typed.join(' ').length + (cur ? cur.length + (typed.length ? 1 : 0) : 0); }

  function tick() {
    if (clock.paused) return;
    const ms = elapsed();
    const left = cfg.durationMs ? cfg.durationMs - ms : 0;
    if (anyCounter) {
      const chars = totalChars();
      setText('.s-time', fmtClock(cfg.durationMs ? left : ms));
      setText('.s-wpm', Math.round(chars / 5 / (Math.max(ms, 1000) / 60000)));
      setText('.s-acc', `${correct + wrong ? Math.round((correct / (correct + wrong)) * 1000) / 10 : 100}%`);
      setText('.s-err', typed.filter((t, i) => t !== words[i]).length);
      setText('.s-words', typed.length);
      setText('.s-kd', chars);
      setText('.s-prog', `${Math.min(100, Math.round((typed.length / words.length) * 100))}%`);
    }
    if (cfg.durationMs && left <= 0) finish(true);
  }

  function commit(text) {
    if (typed.length >= words.length) return;
    typed.push(text);
    renderWord(typed.length - 1, text, false);
    cur = '';
    if (typed.length >= words.length) { finish(false); return; }
    renderWord(typed.length, '', true);
    scrollIntoView(typed.length);
  }

  /** Score the characters added to the current word since the last input event. */
  function countTyped(prev, seg) {
    if (seg.length <= prev.length || !seg.startsWith(prev)) return;
    const target = [...(words[typed.length] || '')];
    let pos = [...prev].length;
    for (const ch of seg.slice(prev.length)) {
      const exp = target[pos];
      const ok = exp !== undefined && ch === exp;
      if (exp !== undefined) hit(exp, ok);
      if (ok) correct++; else wrong++;
      if (cfg.sound) click(!ok);
      pos++;
    }
  }

  /** Score the space that ends a word (a premature space skips letters). */
  function countSpace(word) {
    const exp = words[typed.length] || '';
    if ([...word].length < [...exp].length) { wrong++; hit(' ', false); } else if (word === exp) { correct++; hit(' ', true); }
  }

  // Handles one key at a time as well as bursts (IME commits, fast input) containing several spaces.
  function onInput() {
    if (finished || clock.paused) return;
    startClock();
    let v = input.value;
    let prev = cur;
    for (;;) {
      const sp = v.search(/\s/);
      const seg = sp === -1 ? v : v.slice(0, sp);
      countTyped(prev, seg);
      if (sp === -1) break;
      v = v.slice(sp + 1);
      prev = '';
      if (!seg) continue; // stray space between words is ignored
      countSpace(seg);
      commit(seg);
      if (finished) return;
    }
    cur = v;
    if (input.value !== v) input.value = v;
    renderWord(typed.length, cur, true);
    if (typed.length === words.length - 1 && cur === words[words.length - 1]) { commit(cur); return; }
    const ms = elapsed();
    if (ms - lastSample >= TIMELINE_STEP_MS) { timeline.push([Math.round(ms), totalChars()]); lastSample = ms; }
  }

  function onKey(e) {
    if (finished) return;
    if (e.key === 'Escape') { e.preventDefault(); cfg.onRestart?.(); return; }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(false); return; }
    if (NAV_KEYS.has(e.key) || e.key === 'Tab') { e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && ['v', 'a', 'x'].includes(e.key.toLowerCase())) { e.preventDefault(); return; }
    if (e.key.length === 1 || e.key === 'Backspace') startClock();
    if (e.key === 'Backspace') {
      if (cfg.backspace === 'disabled') { e.preventDefault(); return; }
      backspaces++;
      if (input.value === '' && typed.length && cfg.backspace === 'allowed') {
        e.preventDefault();
        renderWord(typed.length, '', false);
        wordEl(typed.length)?.classList.remove('cur');
        cur = typed.pop();
        input.value = cur;
        renderWord(typed.length, cur, true);
        return;
      }
      if (input.value === '' || (cfg.backspace === 'word' && /\s$/.test(input.value))) { e.preventDefault(); return; }
    }
    if (cfg.lang === 'hi' && cfg.hindiInput === 'inscript') {
      const t = inscriptFor(e);
      if (t) { e.preventDefault(); insertAtCaret(input, t); }
    }
  }

  function finish(endedByTimer) {
    if (finished) return;
    finished = true;
    const ms = endedByTimer ? cfg.durationMs : elapsed();
    const typedText = [...typed, cur].filter(Boolean).join(' ');
    timeline.push([Math.round(ms), typedText.length]);
    cleanup();
    onDone({ typedText, elapsedMs: Math.round(ms), endedByTimer, timeline, keystrokes: correct + wrong + backspaces, backspaces, keyDelta });
  }

  function cleanup() {
    clearInterval(timer);
    document.removeEventListener('keydown', wake);
    ctl.running = false;
  }

  // Focus management: any printable key outside the input brings focus back.
  function wake(e) {
    if (finished || clock.paused || document.activeElement === input) return;
    if (e.target.closest?.('input, textarea, select, button, a, dialog')) return;
    if (e.key.length === 1) input.focus();
  }
  document.addEventListener('keydown', wake);
  box.addEventListener('click', () => input.focus());
  input.addEventListener('focus', () => focusOverlay.classList.add('hidden'));
  input.addEventListener('blur', () => { if (!finished) focusOverlay.classList.remove('hidden'); });
  input.addEventListener('keydown', onKey);
  input.addEventListener('input', (e) => { if (!e.isComposing) onInput(); });
  input.addEventListener('compositionend', onInput);
  ['paste', 'drop'].forEach((ev) => input.addEventListener(ev, (e) => e.preventDefault()));
  $('.restart', view).addEventListener('click', () => cfg.onRestart?.());
  $('.pause', view)?.addEventListener('click', togglePause);
  $('.finish', view).addEventListener('click', () => finish(false));
  renderWord(0, '', true);
  input.focus();
  return ctl;
}

function escapeChar(c) {
  return c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c === '"' ? '&quot;' : c;
}
