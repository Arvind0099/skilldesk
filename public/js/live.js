// Live counters shown while typing (when the candidate switches them on).
// Pure functions: the runners only decide when to call them and where to show the numbers.
import { tokenize, evaluate } from './engine.js';

const CHARS_PER_WORD = 5;
const MIN_MS = 1000; // avoid huge speeds in the first second

/** Words, key depressions, WPM and KDPH of the text so far (same counting as the result page). */
export function liveSpeed(typedText, elapsedMs) {
  const words = tokenize(typedText);
  const kd = words.join(' ').length;
  const mins = Math.max(elapsedMs, MIN_MS) / 60000;
  return { words: words.length, kd, wpm: Math.round(kd / CHARS_PER_WORD / mins), kdph: Math.round((kd / mins) * 60) };
}

/** Mistakes so far, scored like the final result. The word still being typed is not counted yet. */
export function liveMistakes(masterText, typedText) {
  const done = /\s$/.test(typedText) ? typedText : typedText.replace(/\S+$/, '');
  if (!done.trim()) return { full: 0, half: 0, errorPct: 0 };
  const r = evaluate({ masterText, typedText: done, elapsedMs: MIN_MS });
  return { full: r.full, half: r.half, errorPct: r.errorPct };
}

/** Share of the passage typed, by word count (0–100). */
export function liveProgress(masterText, typedText) {
  const total = tokenize(masterText).length;
  return total ? Math.min(100, Math.round((tokenize(typedText).length / total) * 100)) : 0;
}

/** Index of the passage word the candidate is on, estimated from the number of words typed. */
export function currentWordIndex(typedText) {
  const n = tokenize(typedText).length;
  return /\S$/.test(typedText) ? Math.max(0, n - 1) : n;
}
