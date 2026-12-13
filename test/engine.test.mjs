import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, classifyPair, evaluate, qualify, speedSeries, charErrors } from '../public/js/engine.js';

const count = (r, type) => r.counts[type] || 0;

test('tokenize splits on any whitespace and drops empties', () => {
  assert.deepEqual(tokenize('  The  quick\nbrown\tfox '), ['The', 'quick', 'brown', 'fox']);
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize(null), []);
});

test('classifyPair separates half and full mistakes', () => {
  assert.equal(classifyPair('India', 'India'), null);
  assert.equal(classifyPair('India', 'india'), 'capitalization');
  assert.equal(classifyPair('India,', 'India'), 'punctuation');
  assert.equal(classifyPair('India,', 'india'), 'punctuation');
  assert.equal(classifyPair('administration', 'admini'), 'incomplete');
  assert.equal(classifyPair('government', 'goverment'), 'spelling');
  assert.equal(classifyPair('river', 'mountain'), 'substitution');
});

test('perfect copy has zero errors', () => {
  const text = 'The Constitution of India came into force on 26 January 1950.';
  const r = evaluate({ masterText: text, typedText: text, elapsedMs: 60000 });
  assert.equal(r.full, 0);
  assert.equal(r.half, 0);
  assert.equal(r.errorPct, 0);
  assert.equal(r.coveredWords, 11);
});

test('omission and addition are full mistakes', () => {
  const r1 = evaluate({ masterText: 'The quick brown fox jumps', typedText: 'The brown fox jumps', elapsedMs: 60000, coverAll: true });
  assert.equal(count(r1, 'omission'), 1);
  assert.equal(r1.full, 1);
  const r2 = evaluate({ masterText: 'The quick brown fox jumps', typedText: 'The very quick brown fox jumps', elapsedMs: 60000, coverAll: true });
  assert.equal(count(r2, 'addition'), 1);
});

test('a repeated word is reported as repetition', () => {
  const r = evaluate({ masterText: 'the scheme was launched in May', typedText: 'the scheme scheme was launched in May', elapsedMs: 60000, coverAll: true });
  assert.equal(count(r, 'repetition'), 1);
  assert.equal(r.full, 1);
});

test('spacing errors (joined or split words) are half mistakes', () => {
  const merged = evaluate({ masterText: 'one of the best', typedText: 'one ofthe best', elapsedMs: 60000, coverAll: true });
  assert.equal(count(merged, 'spacing'), 1);
  assert.equal(merged.half, 1);
  assert.equal(merged.full, 0);
  const split = evaluate({ masterText: 'reports are ready today', typedText: 'reports are ready to day', elapsedMs: 60000, coverAll: true });
  assert.equal(count(split, 'spacing'), 1);
  assert.equal(split.full, 0);
});

test('swapped adjacent words are a transposition (half)', () => {
  const r = evaluate({ masterText: 'the new policy was approved', typedText: 'the policy new was approved', elapsedMs: 60000, coverAll: true });
  assert.equal(count(r, 'transposition'), 1);
  assert.equal(r.full, 0);
  assert.equal(r.half, 1);
});

test('error percentage = (full + half/2) / words x 100, rounded to 2 dp', () => {
  // 10 words: 2 full (spelling, omission) + 1 half (capitalisation) => 2.5 / 10 = 25%
  const master = 'alpha beta gamma delta epsilon zeta eta theta iota kappa';
  const typed = 'alpha betta gamma Delta epsilon eta theta iota kappa';
  const r = evaluate({ masterText: master, typedText: typed, elapsedMs: 60000, coverAll: true });
  assert.equal(r.full, 2);
  assert.equal(r.half, 1);
  assert.equal(r.errorPct, 25);
  const third = evaluate({ masterText: 'a b c', typedText: 'a b', elapsedMs: 60000, coverAll: true });
  assert.equal(third.errorPct, 33.33);
});

test('untyped remainder of the passage is not counted unless coverAll', () => {
  const master = 'one two three four five six seven eight nine ten';
  const r = evaluate({ masterText: master, typedText: 'one two three four', elapsedMs: 60000 });
  assert.equal(r.coveredWords, 4);
  assert.equal(r.full, 0);
  const steno = evaluate({ masterText: master, typedText: 'one two three four', elapsedMs: 60000, coverAll: true });
  assert.equal(count(steno, 'omission'), 6);
});

test('skipping a line counts each missed word once and re-syncs after it', () => {
  const words = Array.from({ length: 60 }, (_, i) => `word${i}`);
  const typed = [...words.slice(0, 20), ...words.slice(32)];
  const r = evaluate({ masterText: words.join(' '), typedText: typed.join(' '), elapsedMs: 60000, coverAll: true });
  assert.equal(count(r, 'omission'), 12);
  assert.equal(r.full, 12);
});

test('word cut off by the timer is not penalised', () => {
  const r = evaluate({ masterText: 'the administration of justice', typedText: 'the admin', elapsedMs: 60000, endedByTimer: true });
  assert.equal(r.full, 0);
  const r2 = evaluate({ masterText: 'the administration of justice', typedText: 'the admin', elapsedMs: 60000, endedByTimer: false });
  assert.equal(count(r2, 'incomplete'), 1);
});

test('Hindi: missing danda is a punctuation half mistake', () => {
  const r = evaluate({ masterText: 'भारत एक विशाल देश है।', typedText: 'भारत एक विशाल देश है', elapsedMs: 60000, coverAll: true });
  assert.equal(count(r, 'punctuation'), 1);
  assert.equal(r.full, 0);
});

test('speed metrics: key depressions, KDPH, gross and net WPM', () => {
  const master = 'abcd '.repeat(100).trim();
  const r = evaluate({ masterText: master, typedText: master, elapsedMs: 60000 });
  assert.equal(r.grossKD, 499);
  assert.equal(r.kdph, 29940);
  assert.equal(r.grossWpm, 99.8);
  assert.equal(r.netWpm, 99.8);
  const withErr = evaluate({ masterText: 'aaaa bbbb cccc dddd', typedText: 'aaaa xxxx cccc dddd', elapsedMs: 60000, coverAll: true });
  assert.equal(withErr.netWpm, Math.round((19 / 5 - 1) * 100) / 100);
});

test('qualify checks both speed and allowed error % for the category', () => {
  const preset = { kind: 'kd', requiredKD: 2000, allowedErrors: { UR: 5, OBC: 7 } };
  const ok = qualify({ grossKD: 2100, errorPct: 4.5 }, preset, 'UR');
  assert.equal(ok.passed, true);
  const slow = qualify({ grossKD: 1900, errorPct: 1 }, preset, 'UR');
  assert.equal(slow.passed, false);
  assert.equal(slow.speedOk, false);
  const errs = qualify({ grossKD: 2500, errorPct: 6 }, preset, 'UR');
  assert.equal(errs.errorOk, false);
  assert.equal(qualify({ grossKD: 2500, errorPct: 6 }, preset, 'OBC').passed, true);
  assert.equal(qualify({ grossKD: 2500, errorPct: 6 }, preset, 'UR', { allowedPct: 8 }).passed, true);
  const steno = qualify({ grossKD: 10, errorPct: 4 }, { kind: 'steno', allowedErrors: { UR: 5 } }, 'UR');
  assert.equal(steno.passed, true);
});

test('speedSeries buckets the typing timeline into WPM points', () => {
  const s = speedSeries([[0, 0], [30000, 150], [60000, 250]], 60000, 30000);
  assert.deepEqual(s.map((p) => p.wpm), [60, 40]);
});

test('charErrors reports expected characters that were mistyped', () => {
  assert.deepEqual(charErrors('government', 'goverment'), ['n']);
  assert.deepEqual(charErrors('India', 'india'), ['I']);
});

test('junk typing cannot score 0% errors (denominator never below words typed)', () => {
  const junk = evaluate({ masterText: 'The quick brown fox jumps over the lazy dog', typedText: 'zz yy xx ww vv uu', elapsedMs: 60000, endedByTimer: true });
  assert.ok(junk.errorPct >= 90, `errorPct was ${junk.errorPct}`);
  const blob = evaluate({ masterText: 'The quick brown fox', typedText: 'x'.repeat(1500), elapsedMs: 300000, endedByTimer: true });
  assert.ok(blob.errorPct >= 90, `errorPct was ${blob.errorPct}`);
  assert.ok(blob.accuracy <= 10);
});

test('an all-wrong attempt fails the error check', () => {
  const r = evaluate({ masterText: 'alpha beta gamma delta epsilon', typedText: 'one two three four five', elapsedMs: 60000 });
  assert.equal(qualify(r, { kind: 'kd', requiredKD: 1, allowedErrors: { UR: 5 } }, 'UR').errorOk, false);
});

test('1000-word passage evaluates quickly', () => {
  const words = Array.from({ length: 1000 }, (_, i) => ['the', 'nation', 'policy', 'growth', 'rural'][i % 5] + (i % 7));
  const typed = words.filter((_, i) => i % 37 !== 0).map((w, i) => (i % 53 === 0 ? w.toUpperCase() : w));
  const t0 = performance.now();
  const r = evaluate({ masterText: words.join(' '), typedText: typed.join(' '), elapsedMs: 600000, coverAll: true });
  const ms = performance.now() - t0;
  assert.ok(ms < 2500, `took ${ms}ms`);
  assert.ok(r.counts.omission >= 25);
});
