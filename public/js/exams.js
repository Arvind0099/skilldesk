// SSC skill-test presets. Figures follow recent SSC notices as reported by multiple
// sources; error allowances vary by notice, so every value is editable in Settings
// and the UI always asks candidates to confirm with their own notification.

export const CATEGORIES = Object.freeze(['UR', 'OBC', 'EWS', 'SC', 'ST', 'PwBD']);

const table = (ur, others) => Object.freeze({ UR: ur, OBC: others, EWS: others, SC: others, ST: others, PwBD: others });

const ERR = Object.freeze({
  dest: table(5, 7),
  typing: table(7, 10),
  stenoC: table(5, 7),
  stenoD: table(7, 10),
});

export const PRESETS = Object.freeze([
  {
    id: 'cgl-dest', group: 'SSC CGL', title: 'DEST – Tax Assistant', short: 'CGL DEST',
    lang: 'en', kind: 'kd', minutes: 15, pwdMinutes: 30, targetKDPH: 8000, requiredKD: 2000, passageKD: [2000, 2200],
    allowedErrors: ERR.dest,
    notes: ['Data Entry Speed Test for Tax Assistant (CBIC & CBDT).', '8,000 key depressions per hour = about 2,000 key depressions in 15 minutes.', 'Qualifying in nature: marks are not added to the merit.'],
  },
  {
    id: 'chsl-deo', group: 'SSC CHSL', title: 'DEST – DEO (other than C&AG)', short: 'CHSL DEO',
    lang: 'en', kind: 'kd', minutes: 15, pwdMinutes: 30, targetKDPH: 8000, requiredKD: 2000, passageKD: [2000, 2200],
    allowedErrors: ERR.dest,
    notes: ['Data Entry Operator posts in ministries/departments other than C&AG.', 'Passage of about 2,000–2,200 key depressions.'],
  },
  {
    id: 'chsl-deo-cag', group: 'SSC CHSL', title: 'DEST – DEO Grade A (C&AG)', short: 'CHSL DEO C&AG',
    lang: 'en', kind: 'kd', minutes: 15, pwdMinutes: 30, targetKDPH: 15000, requiredKD: 3750, passageKD: [3700, 4000],
    allowedErrors: ERR.dest,
    notes: ['Higher norm of 15,000 key depressions per hour.', 'Passage of about 3,700–4,000 key depressions.'],
  },
  {
    id: 'chsl-ldc-en', group: 'SSC CHSL', title: 'Typing Test – LDC/JSA (English)', short: 'CHSL Typing EN',
    lang: 'en', kind: 'wpm', minutes: 10, pwdMinutes: 30, wpm: 35, requiredKD: 1750,
    allowedErrors: ERR.typing,
    notes: ['35 words per minute ≈ 10,500 key depressions per hour (5 key depressions = 1 word).', 'Typing medium (English/Hindi) is chosen in the application form.'],
  },
  {
    id: 'chsl-ldc-hi', group: 'SSC CHSL', title: 'Typing Test – LDC/JSA (Hindi)', short: 'CHSL Typing HI',
    lang: 'hi', kind: 'wpm', minutes: 10, pwdMinutes: 30, wpm: 30, requiredKD: 1500,
    allowedErrors: ERR.typing,
    notes: ['30 words per minute ≈ 9,000 key depressions per hour.', 'Hindi is typed in Unicode (Mangal font) using InScript or Remington (GAIL) layout.'],
  },
  {
    id: 'dp-hc-en', group: 'Delhi Police (via SSC)', title: 'HC (Ministerial) Typing (English)', short: 'DP HC EN',
    lang: 'en', kind: 'wpm', minutes: 10, pwdMinutes: 10, wpm: 30, requiredKD: 1500,
    allowedErrors: ERR.typing,
    notes: ['Head Constable (Ministerial): 30 wpm English on computer.', 'Confirm the time and error rules in the current notice.'],
  },
  {
    id: 'dp-hc-hi', group: 'Delhi Police (via SSC)', title: 'HC (Ministerial) Typing (Hindi)', short: 'DP HC HI',
    lang: 'hi', kind: 'wpm', minutes: 10, pwdMinutes: 10, wpm: 25, requiredKD: 1250,
    allowedErrors: ERR.typing,
    notes: ['Head Constable (Ministerial): 25 wpm Hindi on computer.'],
  },
  {
    id: 'steno-c-en', group: 'SSC Stenographer', title: 'Grade C – English', short: 'Steno C EN',
    lang: 'en', kind: 'steno', dictationWpm: 100, dictationMinutes: 10, minutes: 40, pwdMinutes: 55,
    allowedErrors: ERR.stenoC,
    notes: ['10 minutes of dictation at 100 wpm (about 1,000 words).', 'Transcription on computer: 40 minutes (55 for scribe-eligible candidates).'],
  },
  {
    id: 'steno-c-hi', group: 'SSC Stenographer', title: 'Grade C – Hindi', short: 'Steno C HI',
    lang: 'hi', kind: 'steno', dictationWpm: 100, dictationMinutes: 10, minutes: 55, pwdMinutes: 75,
    allowedErrors: ERR.stenoC,
    notes: ['Transcription: 55 minutes (75 for scribe-eligible candidates).'],
  },
  {
    id: 'steno-d-en', group: 'SSC Stenographer', title: 'Grade D – English', short: 'Steno D EN',
    lang: 'en', kind: 'steno', dictationWpm: 80, dictationMinutes: 10, minutes: 50, pwdMinutes: 70,
    allowedErrors: ERR.stenoD,
    notes: ['10 minutes of dictation at 80 wpm (about 800 words).', 'Transcription on computer: 50 minutes (70 for scribe-eligible candidates).'],
  },
  {
    id: 'steno-d-hi', group: 'SSC Stenographer', title: 'Grade D – Hindi', short: 'Steno D HI',
    lang: 'hi', kind: 'steno', dictationWpm: 80, dictationMinutes: 10, minutes: 65, pwdMinutes: 90,
    allowedErrors: ERR.stenoD,
    notes: ['Transcription: 65 minutes (90 for scribe-eligible candidates).'],
  },
]);

export const getPreset = (id) => PRESETS.find((p) => p.id === id) || null;

export const typingPresets = () => PRESETS.filter((p) => p.kind !== 'steno');
export const stenoPresets = () => PRESETS.filter((p) => p.kind === 'steno');

/** Human-readable speed target for a preset. */
export function targetLabel(p) {
  if (p.kind === 'kd') return `${p.targetKDPH.toLocaleString('en-IN')} KDPH`;
  if (p.kind === 'wpm') return `${p.wpm} WPM`;
  return `${p.dictationWpm} WPM dictation`;
}

/** Duration in minutes after applying compensatory time (PwBD / scribe-eligible). */
export const durationFor = (p, pwd) => (pwd ? p.pwdMinutes : p.minutes);
