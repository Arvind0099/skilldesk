// Tests for test options (profiles, live-counter settings), live counters and the pausable clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIVE, normalizeLive, profilePatch, profileOf, runnerOptions, optionsSummary } from '../public/js/testopts.js';
import { liveSpeed, liveMistakes, liveProgress, currentWordIndex } from '../public/js/live.js';
import { createClock } from '../public/js/clock.js';

const BASE = { backspace: 'allowed', cursor: 'end', blockEnter: false, highlight: false, allowPause: false, startOnFirstKey: false, sound: false };

test('normalizeLive fills defaults and drops junk', () => {
  assert.deepEqual(normalizeLive(undefined), { exam: { ...DEFAULT_LIVE.exam }, practice: { ...DEFAULT_LIVE.practice } });
  const n = normalizeLive({ exam: { wpm: true, bogus: 1, timer: 'yes' } });
  assert.equal(n.exam.wpm, true);
  assert.equal(n.exam.timer, DEFAULT_LIVE.exam.timer); // non-boolean ignored
  assert.equal('bogus' in n.exam, false);
});

test('normalizeLive migrates the old liveStats flag to exam speed counters', () => {
  const n = normalizeLive(undefined, true);
  assert.equal(n.exam.wpm, true);
  assert.equal(n.exam.kd, true);
  assert.equal(n.exam.errors, false);
});

test('real-exam profile shows only the clock and is detected back', () => {
  const s = { ...BASE, ...profilePatch({ ...BASE, live: normalizeLive() }, 'exam', 'exam') };
  assert.deepEqual(Object.entries(s.live.exam).filter(([, v]) => v).map(([k]) => k), ['timer']);
  assert.equal(profileOf(s, 'exam'), 'exam');
});

test('hard profile disables backspace and every counter; editing one makes it custom', () => {
  const s = { ...BASE, ...profilePatch({ ...BASE, live: normalizeLive() }, 'hard', 'exam') };
  assert.equal(s.backspace, 'disabled');
  assert.equal(Object.values(s.live.exam).some(Boolean), false);
  assert.equal(profileOf(s, 'exam'), 'hard');
  const edited = { ...s, live: { ...s.live, exam: { ...s.live.exam, wpm: true } } };
  assert.equal(profileOf(edited, 'exam'), 'custom');
});

test('a profile applied to practice leaves the exam counters alone', () => {
  const start = { ...BASE, live: normalizeLive() };
  const s = { ...start, ...profilePatch(start, 'learn', 'practice') };
  assert.deepEqual(s.live.exam, start.live.exam);
  assert.equal(s.live.practice.kd, true);
});

test('runnerOptions picks the mode counters and lets forced values win', () => {
  const s = { ...BASE, allowPause: true, live: normalizeLive({ exam: { wpm: true } }) };
  const o = runnerOptions(s, 'exam', { allowPause: false });
  assert.equal(o.live.wpm, true);
  assert.equal(o.allowPause, false);
  assert.match(optionsSummary(s, 'exam'), /speed/i);
});

test('liveSpeed counts key depressions like the result page', () => {
  const r = liveSpeed('Hello  world ', 60000); // 11 KD after collapsing spaces
  assert.deepEqual(r, { words: 2, kd: 11, wpm: 2, kdph: 660 });
  assert.equal(liveSpeed('', 0).wpm, 0);
});

test('liveMistakes ignores the word still being typed', () => {
  const master = 'The quick brown fox jumps';
  assert.equal(liveMistakes(master, 'The qu').full, 0);
  assert.equal(liveMistakes(master, 'The quack ').full, 1);
  assert.equal(liveMistakes(master, 'the quick ').half, 1);
  assert.equal(liveMistakes(master, '').errorPct, 0);
});

test('liveProgress and currentWordIndex track the position in the passage', () => {
  assert.equal(liveProgress('a b c d', 'a b'), 50);
  assert.equal(liveProgress('a b', 'a b c d'), 100);
  assert.equal(currentWordIndex(''), 0);
  assert.equal(currentWordIndex('one tw'), 1);
  assert.equal(currentWordIndex('one two '), 2);
});

test('clock excludes paused time', () => {
  let now = 1000;
  const c = createClock(() => now);
  assert.equal(c.elapsed(), 0);
  c.start(); now += 5000;
  c.pause(); now += 60000;
  assert.equal(c.elapsed(), 5000);
  assert.equal(c.paused, true);
  c.resume(); now += 2000;
  assert.equal(c.elapsed(), 7000);
  c.start(); // second start is ignored
  assert.equal(c.elapsed(), 7000);
});
