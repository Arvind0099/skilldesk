// Helpers shared by several views.
import { html } from '../ui.js';
import { PRESETS, getPreset } from '../exams.js';
import { passagesFor, istDate } from '../passages.js';
import { getAttempts, getDays, getSettings } from '../store.js';

/** <option>s grouped by exam, optionally filtered. */
export function presetOptions(selected, filter = () => true) {
  const groups = [...new Set(PRESETS.filter(filter).map((p) => p.group))];
  return groups.map((g) => html`<optgroup label="${g}">${PRESETS.filter((p) => p.group === g && filter(p)).map((p) => html`<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${p.title}</option>`)}</optgroup>`);
}

export function passageOptions(lang, selected = 'random', withCustom = true) {
  return html`<option value="random" ${selected === 'random' ? 'selected' : ''}>Random passage</option>
    ${passagesFor(lang).map((p) => html`<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${p.title} (${p.topic})</option>`)}
    ${withCustom ? html`<option value="custom" ${selected === 'custom' ? 'selected' : ''}>My own passage (paste text)…</option>` : ''}`;
}

/** Random passage id for a language, avoiding the ones used most recently. */
export function freshPassageId(lang) {
  const list = passagesFor(lang);
  const recent = new Set(getAttempts().slice(0, Math.max(1, list.length - 2)).map((a) => a.passageId));
  const pool = list.filter((p) => !recent.has(p.id));
  const from = pool.length ? pool : list;
  return from[Math.floor(Math.random() * from.length)].id;
}

/**
 * Readiness for a preset (0–100) from the last 5 full-length attempts:
 * half the score is speed vs norm, half is errors vs allowance.
 */
export function readiness(presetId) {
  const preset = getPreset(presetId);
  const s = getSettings();
  if (!preset) return null;
  const recent = getAttempts().filter((a) => a.presetId === presetId && a.fullLength !== false && a.summary).slice(0, 5);
  if (!recent.length) return { score: 0, n: 0, passRate: 0 };
  const allowed = s.allowedOverride === '' ? (preset.allowedErrors[s.category] ?? preset.allowedErrors.UR) : Number(s.allowedOverride);
  const one = (a) => {
    const speed = preset.kind === 'steno' ? 1 : Math.min(1, a.summary.grossKD / preset.requiredKD);
    const err = a.summary.errorPct <= allowed ? 1 : Math.max(0, 1 - (a.summary.errorPct - allowed) / Math.max(1, allowed));
    return speed * 50 + err * 50;
  };
  const score = Math.round(recent.reduce((sum, a) => sum + one(a), 0) / recent.length);
  const passRate = Math.round((recent.filter((a) => a.summary.passed).length / recent.length) * 100);
  return { score, n: recent.length, passRate };
}

export const todayMinutes = () => Math.round(getDays()[istDate()] || 0);

export const TIPS = [
  'Accuracy first: DEST and typing tests are qualifying. Typing faster than the norm earns nothing, but every error counts.',
  'Check Caps Lock and Num Lock before the clock starts. A capital-letter slip is a half mistake each time.',
  'In the exam the passage does not highlight your position. Practise in Exam simulation mode so you learn to track lines yourself.',
  'Do not type only the visible part of the passage — scroll the passage box when you reach the last visible line.',
  'Backspace is allowed in SSC tests, but every correction costs time. Fix an error only when you spot it at once.',
  'Practise on a full-size desktop keyboard. Exam centres rarely have laptop-style keys.',
  'For Hindi, decide early between InScript and Remington (GAIL) and practise only that layout in Mangal (Unicode).',
  'Keep a steady rhythm. A constant 40 wpm beats bursts of 60 followed by pauses to recover.',
  'Read the instructions screen calmly — the test clock does not start until you begin.',
  'One full-length mock a day builds the stamina needed for 15 minutes of continuous typing.',
  'Numbers, per cent signs and "Rs." appear often in SSC passages. Use the Numbers drill once a week.',
  'Sit upright, wrists floating, screen at eye level. Fatigue in the last five minutes causes most omissions.',
];

export const tipOfDay = () => TIPS[Number(istDate().replaceAll('-', '')) % TIPS.length];
