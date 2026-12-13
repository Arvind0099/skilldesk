// Test options the candidate can switch on or off: live counters (per mode), how far
// they may go back, and learning aids. Pure data + helpers (no DOM) so the store,
// the views, the runners and the tests share one definition.

export const LIVE_FIELDS = Object.freeze([
  ['timer', 'Time left'],
  ['wpm', 'Speed (WPM)'],
  ['words', 'Words typed'],
  ['kd', 'Key depressions & KDPH'],
  ['errors', 'Mistakes so far'],
  ['progress', 'Progress'],
]);
const LIVE_KEYS = LIVE_FIELDS.map(([k]) => k);

const liveSet = (...on) => Object.freeze(Object.fromEntries(LIVE_KEYS.map((k) => [k, on.includes(k)])));

export const DEFAULT_LIVE = Object.freeze({
  exam: liveSet('timer'),                                   // the real exam shows only the clock
  practice: liveSet('timer', 'wpm', 'errors', 'progress'),
});

export const BACKSPACE_MODES = Object.freeze([
  ['allowed', 'Allowed (can fix earlier words)'],
  ['word', 'Current word only (no going back)'],
  ['disabled', 'Disabled (no corrections)'],
]);

/** Options a profile sets besides the counters. Practice mode uses only some of them. */
const EXAM_KEYS = ['backspace', 'cursor', 'blockEnter', 'highlight', 'allowPause'];
const PRACTICE_KEYS = ['backspace', 'allowPause'];

export const PROFILES = Object.freeze({
  exam: {
    label: 'Real exam',
    help: 'Like the SSC screen: only the clock, Backspace allowed, cursor locked to the end, no pausing.',
    live: liveSet('timer'),
    opts: { backspace: 'allowed', cursor: 'end', blockEnter: false, highlight: false, allowPause: false },
  },
  learn: {
    label: 'Learning',
    help: 'Every live counter on, the current word highlighted, and you may pause.',
    live: liveSet(...LIVE_KEYS),
    opts: { backspace: 'allowed', cursor: 'free', blockEnter: false, highlight: true, allowPause: true },
  },
  hard: {
    label: 'Hard mode',
    help: 'No Backspace, no going back, no counters; the clock appears only in the last minute.',
    live: liveSet(),
    opts: { backspace: 'disabled', cursor: 'end', blockEnter: true, highlight: false, allowPause: false },
  },
});

export const liveMode = (mode) => (mode === 'exam' ? 'exam' : 'practice');

/** Clean a stored `live` object. `legacyLiveStats` is the pre-options "show live speed" flag. */
export function normalizeLive(raw, legacyLiveStats = false) {
  const pick = (mode) => {
    const src = raw && typeof raw === 'object' && raw[mode] && typeof raw[mode] === 'object' ? raw[mode] : null;
    const base = DEFAULT_LIVE[mode];
    const out = Object.fromEntries(LIVE_KEYS.map((k) => [k, src && typeof src[k] === 'boolean' ? src[k] : base[k]]));
    return !src && mode === 'exam' && legacyLiveStats ? { ...out, wpm: true, words: true, kd: true } : out;
  };
  return { exam: pick('exam'), practice: pick('practice') };
}

/** Settings patch applying a profile to one mode's counters and to the shared behaviour. */
export function profilePatch(settings, id, mode) {
  const p = PROFILES[id];
  if (!p) return {};
  const live = normalizeLive(settings.live);
  return { ...p.opts, live: { ...live, [liveMode(mode)]: { ...p.live } } };
}

/** Which profile the current settings match for this mode, or 'custom'. */
export function profileOf(settings, mode) {
  const live = normalizeLive(settings.live)[liveMode(mode)];
  const keys = mode === 'exam' ? EXAM_KEYS : PRACTICE_KEYS;
  const hit = Object.entries(PROFILES).find(([, p]) => keys.every((k) => settings[k] === p.opts[k]) && LIVE_KEYS.every((k) => live[k] === p.live[k]));
  return hit ? hit[0] : 'custom';
}

/** One-line description for the collapsed options panel. */
export function optionsSummary(settings, mode) {
  const id = profileOf(settings, mode);
  const live = normalizeLive(settings.live)[liveMode(mode)];
  const on = LIVE_FIELDS.filter(([k]) => live[k]).map(([, label]) => label.toLowerCase());
  const back = { allowed: 'Backspace on', word: 'no going back to earlier words', disabled: 'no Backspace' }[settings.backspace] || '';
  return [id === 'custom' ? 'Custom' : PROFILES[id].label, on.length ? on.join(', ') : 'no live counters', back].filter(Boolean).join(' · ');
}

/** Runner config from settings. `force` (e.g. the daily challenge) overrides the candidate's choices. */
export function runnerOptions(settings, mode, force = {}) {
  return {
    backspace: settings.backspace,
    cursor: settings.cursor,
    blockEnter: !!settings.blockEnter,
    highlight: !!settings.highlight,
    allowPause: !!settings.allowPause,
    startOnFirstKey: !!settings.startOnFirstKey,
    sound: !!settings.sound,
    live: normalizeLive(settings.live)[liveMode(mode)],
    ...force,
  };
}
