// Local persistence (localStorage). All progress stays on the device; only the
// daily-challenge submission is ever sent to the server, and only when asked.
import { istDate } from './passages.js';
import { DEFAULT_LIVE, normalizeLive } from './testopts.js';

const KEY = 'skilldesk:v1';
const MAX_ATTEMPTS = 150;

export const DEFAULT_SETTINGS = Object.freeze({
  name: '',
  category: 'UR',
  pwd: false,
  targetPreset: 'cgl-dest',
  theme: 'auto',
  fontSize: 19,
  fontFamily: 'Arial',
  backspace: 'allowed',     // allowed | word (no going back to earlier words) | disabled
  cursor: 'end',            // end (arrow keys / mouse blocked, as in the exam) | free
  live: DEFAULT_LIVE,       // live counters per mode: { exam: {timer, wpm, …}, practice: {…} }
  blockEnter: false,        // ignore the Enter key in exam mode
  highlight: false,         // highlight the current word in the exam passage
  allowPause: false,        // show a Pause button (never in the daily challenge)
  startOnFirstKey: false,   // exam timer starts on first key instead of on Start
  sound: false,
  hindiInput: 'system',     // system (OS keyboard) | inscript (built-in)
  allowedOverride: '',      // custom allowed error % (blank = preset table)
  dailyGoal: 20,            // minutes per day
});

/** Merge stored settings over the defaults; migrates the old `liveStats` flag. */
function cleanSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const { liveStats, ...rest } = src;
  return { ...DEFAULT_SETTINGS, ...rest, live: normalizeLive(src.live, liveStats === true) };
}

function blank() {
  return { settings: { ...DEFAULT_SETTINGS }, attempts: [], keyStats: {}, days: {} };
}

let state = load();

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return blank();
    return {
      settings: cleanSettings(parsed.settings),
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      keyStats: parsed.keyStats && typeof parsed.keyStats === 'object' ? parsed.keyStats : {},
      days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
    };
  } catch {
    return blank();
  }
}

function persist(next) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    // Quota exceeded: keep summaries, drop raw texts of the oldest half and retry once.
    const half = Math.floor(state.attempts.length / 2);
    state = { ...state, attempts: state.attempts.map((a, i) => (i >= half ? { ...a, masterText: '', typedText: '', timeline: [] } : a)) };
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (retryErr) {
      console.error('SkillDesk: storage full', err, retryErr);
      dispatchEvent(new CustomEvent('skilldesk:storage-full')); // main.js tells the user
    }
  }
  return state;
}

export const getSettings = () => state.settings;
export const updateSettings = (patch) => persist({ ...state, settings: { ...state.settings, ...patch } }).settings;
export const getAttempts = () => state.attempts;
export const getAttempt = (id) => state.attempts.find((a) => a.id === id) || null;
export const getKeyStats = () => state.keyStats;
export const getDays = () => state.days;

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Save an attempt (newest first) and roll up per-key and per-day stats. */
export function addAttempt(attempt, keyDelta = {}) {
  const day = istDate(new Date(attempt.at));
  const minutes = (attempt.elapsedMs || 0) / 60000;
  const days = { ...state.days, [day]: Math.round(((state.days[day] || 0) + minutes) * 100) / 100 };
  const keyStats = { ...state.keyStats };
  for (const [ch, d] of Object.entries(keyDelta)) {
    const prev = keyStats[ch] || { hits: 0, misses: 0 };
    keyStats[ch] = { hits: prev.hits + (d.hits || 0), misses: prev.misses + (d.misses || 0) };
  }
  const attempts = [attempt, ...state.attempts].slice(0, MAX_ATTEMPTS);
  persist({ ...state, attempts, keyStats, days });
  return attempt;
}

export function updateAttempt(id, patch) {
  persist({ ...state, attempts: state.attempts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
}

export function deleteAttempt(id) {
  persist({ ...state, attempts: state.attempts.filter((a) => a.id !== id) });
}

export function exportData() {
  return JSON.stringify({ app: 'skilldesk', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2);
}

/** Import a previous export. Throws with a readable message on invalid input. */
export function importData(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!data || data.app !== 'skilldesk' || !Array.isArray(data.attempts)) throw new Error('This is not a SkillDesk backup file.');
  const attempts = data.attempts.filter((a) => a && typeof a.id === 'string' && typeof a.at === 'number').slice(0, MAX_ATTEMPTS);
  persist({
    settings: cleanSettings(data.settings),
    attempts,
    keyStats: data.keyStats && typeof data.keyStats === 'object' ? data.keyStats : {},
    days: data.days && typeof data.days === 'object' ? data.days : {},
  });
  return attempts.length;
}

export function clearAll() {
  const keep = state.settings;
  persist({ ...blank(), settings: keep });
}

/** Consecutive days (IST) with any practice, counting back from today or yesterday. */
export function streak() {
  const days = state.days;
  let d = new Date();
  if (!days[istDate(d)]) d = new Date(d.getTime() - 86400000);
  let n = 0;
  while (days[istDate(d)]) { n++; d = new Date(d.getTime() - 86400000); }
  return n;
}
