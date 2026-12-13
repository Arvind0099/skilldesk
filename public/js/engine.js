// SSC-style typing evaluation engine.
// Pure functions with no DOM access: shared by the browser, the Worker (server-side
// re-scoring for the leaderboard) and the Node test suite.

export const MISTAKE_TYPES = Object.freeze({
  omission: { weight: 'full', label: 'Omission', help: 'A word of the passage was left out.' },
  addition: { weight: 'full', label: 'Addition', help: 'An extra word that is not in the passage.' },
  repetition: { weight: 'full', label: 'Repetition', help: 'The same word typed twice.' },
  substitution: { weight: 'full', label: 'Wrong word', help: 'A different word typed in place of the correct one.' },
  spelling: { weight: 'full', label: 'Spelling', help: 'The word is misspelt.' },
  incomplete: { weight: 'full', label: 'Incomplete word', help: 'Only part of the word was typed.' },
  capitalization: { weight: 'half', label: 'Capitalisation', help: 'Upper/lower case does not match.' },
  punctuation: { weight: 'half', label: 'Punctuation', help: 'Punctuation mark missing, extra or wrong.' },
  spacing: { weight: 'half', label: 'Spacing', help: 'Two words joined together, or one word split by a space.' },
  transposition: { weight: 'half', label: 'Transposition', help: 'Two neighbouring words typed in swapped order.' },
});

const HALF_WEIGHT = 0.5;
const BAND = 120; // how far (in words) typing may drift from the passage and still re-sync
const COST = Object.freeze({ half: 0.5, near: 0.9, wrong: 1.2, indel: 1, indelPunct: 0.5 });
const OP = Object.freeze({ NONE: 0, DIAG: 1, UP: 2, LEFT: 3, MERGE: 4, SPLIT: 5, SWAP: 6 });
const PUNCT_RE = /[\p{P}\p{S}]/gu;

export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

export function tokenize(text) {
  return String(text ?? '').normalize('NFC').split(/\s+/).filter(Boolean);
}

const stripPunct = (w) => w.replace(PUNCT_RE, '');
const isPunctOnly = (w) => w.length > 0 && stripPunct(w).length === 0;
const sameWord = (a, b) => a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase();

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function isSimilar(a, b) {
  const maxLen = Math.max(a.length, b.length);
  if (!maxLen) return true;
  const limit = Math.min(3, Math.max(1, Math.floor(maxLen * 0.4)));
  if (Math.abs(a.length - b.length) > limit) return false;
  return levenshtein(a, b) <= limit;
}

/** Classify one master word against one typed word. Returns null for an exact match. */
export function classifyPair(master, typed) {
  if (master === typed) return null;
  if (master.toLowerCase() === typed.toLowerCase()) return 'capitalization';
  const mp = stripPunct(master);
  const tp = stripPunct(typed);
  if (mp.toLowerCase() === tp.toLowerCase()) return 'punctuation';
  const mn = mp.toLowerCase();
  const tn = tp.toLowerCase();
  if (tn.length > 0 && tn.length < mn.length && mn.startsWith(tn)) return 'incomplete';
  if (isSimilar(mn, tn)) return 'spelling';
  return 'substitution';
}

function pairCost(type) {
  if (type === null) return 0;
  if (MISTAKE_TYPES[type].weight === 'half') return COST.half;
  return type === 'substitution' ? COST.wrong : COST.near;
}

/**
 * Word-level alignment (edit distance with SSC-specific operations: joined words,
 * split words and swapped neighbours). With coverAll=false the passage end is free,
 * so words the candidate never reached are not counted as omissions.
 */
export function alignWords(master, typed, { coverAll = false } = {}) {
  const m = typed.length;
  const n = coverAll ? master.length : Math.min(master.length, m + BAND);
  const width = BAND + Math.abs(n - m);
  const cols = m + 1;
  const cost = new Float32Array((n + 1) * cols).fill(Infinity);
  const back = new Uint8Array((n + 1) * cols);
  const cache = new Map();
  const classify = (i, j) => {
    const key = master[i] + '\u0000' + typed[j];
    if (!cache.has(key)) cache.set(key, classifyPair(master[i], typed[j]));
    return cache.get(key);
  };
  const indel = (w) => (isPunctOnly(w) ? COST.indelPunct : COST.indel);

  cost[0] = 0;
  for (let j = 1; j <= Math.min(m, width); j++) {
    cost[j] = cost[j - 1] + indel(typed[j - 1]);
    back[j] = OP.LEFT;
  }
  for (let i = 1; i <= n; i++) {
    const jLo = Math.max(0, i - width);
    const jHi = Math.min(m, i + width);
    for (let j = jLo; j <= jHi; j++) {
      const at = i * cols + j;
      let best = cost[(i - 1) * cols + j] + indel(master[i - 1]);
      let op = OP.UP;
      if (j > 0) {
        const d = cost[(i - 1) * cols + j - 1] + pairCost(classify(i - 1, j - 1));
        if (d <= best) { best = d; op = OP.DIAG; }
        const l = cost[at - 1] + indel(typed[j - 1]);
        if (l < best) { best = l; op = OP.LEFT; }
        if (i >= 2 && master[i - 2] + master[i - 1] === typed[j - 1]) {
          const c = cost[(i - 2) * cols + j - 1] + COST.half;
          if (c < best) { best = c; op = OP.MERGE; }
        }
        if (j >= 2 && typed[j - 2] + typed[j - 1] === master[i - 1]) {
          const c = cost[(i - 1) * cols + j - 2] + COST.half;
          if (c < best) { best = c; op = OP.SPLIT; }
        }
        if (i >= 2 && j >= 2 && master[i - 2] !== master[i - 1]
          && master[i - 2] === typed[j - 1] && master[i - 1] === typed[j - 2]) {
          const c = cost[(i - 2) * cols + j - 2] + COST.half;
          if (c < best) { best = c; op = OP.SWAP; }
        }
      }
      cost[at] = best;
      back[at] = op;
    }
  }

  let end = n;
  if (!coverAll) {
    let bestCost = Infinity;
    for (let i = 0; i <= n; i++) {
      const c = cost[i * cols + m];
      if (c < bestCost) { bestCost = c; end = i; }
    }
  }
  return { ops: backtrack(back, cols, end, m, master, typed, classify), coveredWords: end };
}

function backtrack(back, cols, iEnd, jEnd, master, typed, classify) {
  const ops = [];
  let i = iEnd;
  let j = jEnd;
  while (i > 0 || j > 0) {
    const op = i === 0 ? OP.LEFT : back[i * cols + j];
    if (op === OP.DIAG) {
      const type = classify(i - 1, j - 1);
      ops.push(type ? { kind: 'err', type, mi: [i - 1], ti: [j - 1] } : { kind: 'ok', mi: [i - 1], ti: [j - 1] });
      i--; j--;
    } else if (op === OP.UP) {
      ops.push({ kind: 'err', type: isPunctOnly(master[i - 1]) ? 'punctuation' : 'omission', mi: [i - 1], ti: [] });
      i--;
    } else if (op === OP.LEFT) {
      const w = typed[j - 1];
      let type = 'addition';
      if (isPunctOnly(w)) type = 'punctuation';
      else if (sameWord(typed[j - 2], w) || sameWord(typed[j], w)) type = 'repetition';
      ops.push({ kind: 'err', type, mi: [], ti: [j - 1] });
      j--;
    } else if (op === OP.MERGE) {
      ops.push({ kind: 'err', type: 'spacing', mi: [i - 2, i - 1], ti: [j - 1] });
      i -= 2; j--;
    } else if (op === OP.SPLIT) {
      ops.push({ kind: 'err', type: 'spacing', mi: [i - 1], ti: [j - 2, j - 1] });
      i--; j -= 2;
    } else if (op === OP.SWAP) {
      ops.push({ kind: 'err', type: 'transposition', mi: [i - 2, i - 1], ti: [j - 2, j - 1] });
      i -= 2; j -= 2;
    } else {
      break; // unreachable cell (outside band): stop safely
    }
  }
  return ops.reverse();
}

/** Expected characters that were mistyped/missed inside one word (for the key heat-map). */
export function charErrors(expected, typed) {
  const a = [...expected].slice(0, 40);
  const b = [...typed].slice(0, 40);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  const missed = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] !== b[j - 1]) missed.push(a[i - 1]);
      i--; j--;
    } else if (d[i][j] === d[i - 1][j] + 1) {
      missed.push(a[i - 1]);
      i--;
    } else {
      j--;
    }
  }
  while (i > 0) { missed.push(a[i - 1]); i--; }
  return missed.reverse();
}

function emptyCounts() {
  return Object.fromEntries(Object.keys(MISTAKE_TYPES).map((k) => [k, 0]));
}

/**
 * Evaluate a typing attempt.
 * @param {object} p
 * @param {string} p.masterText  passage shown/dictated to the candidate
 * @param {string} p.typedText   what the candidate typed
 * @param {number} p.elapsedMs   time used
 * @param {boolean} [p.coverAll] count words never reached as omissions (stenography)
 * @param {boolean} [p.endedByTimer] last word cut off by the timer is not penalised
 */
export function evaluate({ masterText, typedText, elapsedMs, coverAll = false, endedByTimer = false }) {
  const master = tokenize(masterText);
  const typed = tokenize(typedText);
  const { ops, coveredWords } = alignWords(master, typed, { coverAll });

  const last = ops[ops.length - 1];
  if (endedByTimer && !coverAll && last && last.type === 'incomplete' && last.ti[0] === typed.length - 1) {
    last.kind = 'cut';
    last.type = null;
  }

  const counts = emptyCounts();
  const keyMisses = {};
  let correctKD = 0;
  for (const op of ops) {
    if (op.kind === 'ok') { correctKD += master[op.mi[0]].length + 1; continue; }
    if (op.kind !== 'err') continue;
    counts[op.type] += 1;
    if (op.mi.length === 1 && op.ti.length === 1) {
      for (const ch of charErrors(master[op.mi[0]], typed[op.ti[0]])) keyMisses[ch] = (keyMisses[ch] || 0) + 1;
    }
  }
  let full = 0;
  let half = 0;
  for (const [type, n] of Object.entries(counts)) {
    if (MISTAKE_TYPES[type].weight === 'full') full += n; else half += n;
  }
  const weighted = full + half * HALF_WEIGHT;
  // Never divide by fewer words than were typed: otherwise text that aligns as pure
  // "additions" (junk, one giant token) would compare against 0 passage words and score 0%.
  const base = Math.max(coveredWords, typed.length);
  const errorPct = base ? round2(Math.min(100, (weighted / base) * 100)) : 0;
  const grossKD = typed.join(' ').length;
  const minutes = Math.max(elapsedMs || 0, 1000) / 60000;
  const grossWpm = round2(grossKD / 5 / minutes);

  return {
    master, typed, ops, counts, keyMisses,
    full, half, weighted: round2(weighted),
    coveredWords, masterWords: master.length, typedWords: typed.length,
    errorPct, accuracy: round2(Math.max(0, 100 - errorPct)),
    grossKD, correctKD: Math.max(0, correctKD - (correctKD ? 1 : 0)),
    kdph: Math.round((grossKD / minutes) * 60),
    grossWpm, netWpm: round2(Math.max(0, grossKD / 5 / minutes - weighted / minutes)),
    elapsedMs: Math.round(elapsedMs || 0),
  };
}

/** Pass/fail against an exam preset for a reservation category. */
export function qualify(result, preset, category = 'UR', overrides = {}) {
  const table = preset.allowedErrors || {};
  const allowedPct = overrides.allowedPct ?? table[category] ?? table.UR ?? 5;
  const requiredKD = preset.kind === 'steno' ? 0 : (preset.requiredKD || 0);
  const speedOk = result.grossKD >= requiredKD;
  const errorOk = result.errorPct <= allowedPct;
  return { passed: speedOk && errorOk, speedOk, errorOk, requiredKD, allowedPct };
}

/** Convert a [[ms, charsTyped], ...] timeline into per-bucket WPM points. */
export function speedSeries(timeline, elapsedMs, bucketMs = 30000) {
  if (!timeline?.length || !elapsedMs) return [];
  const points = [];
  const lengthAt = (t) => {
    let len = 0;
    for (const [ms, l] of timeline) { if (ms <= t) len = l; else break; }
    return len;
  };
  for (let start = 0; start < elapsedMs; start += bucketMs) {
    const end = Math.min(start + bucketMs, elapsedMs);
    const chars = Math.max(0, lengthAt(end) - lengthAt(start));
    const mins = (end - start) / 60000;
    if (mins > 0) points.push({ t: end, wpm: round2(chars / 5 / mins) });
  }
  return points;
}
