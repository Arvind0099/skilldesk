// Starts a typing session, stores the attempt and opens its result.
import { runExam, runPractice } from './runner.js';
import { addAttempt, newId, getSettings } from './store.js';
import { analyse, summarise, keyDeltaFrom } from './result.js';
import { toast } from './ui.js';
import { runnerOptions } from './testopts.js';

/** Fields copied onto the attempt so it can be replayed and re-scored later. */
const REPLAY_FIELDS = ['mode', 'kind', 'presetId', 'title', 'lang', 'durationMs', 'coverAll', 'hideText', 'fullLength', 'passageId', 'eyebrow', 'dailyDate'];

/**
 * @param {object} ctx  router context ({ view, navigate, beginSession, endSession })
 * @param {object} opts { mode:'exam'|'practice', kind, presetId, title, subtitle, masterText, lang,
 *                        durationMs, coverAll, hideText, fullLength, passageId, extraRules, back, onFinished,
 *                        force }  force: runner options that override the candidate's settings
 */
export function startSession(ctx, opts) {
  const s = getSettings();
  const cfg = {
    ...opts,
    ...runnerOptions(s, opts.mode, opts.force),
    hindiInput: s.hindiInput,
    candidate: `${s.name || 'Candidate'} · ${s.category}${s.pwd ? ' · PwBD' : ''}`,
  };

  const done = (rawResult) => {
    ctx.endSession();
    if (!rawResult.typedText.trim()) {
      toast('Nothing was typed, so the attempt was not saved.');
      ctx.navigate(opts.back || '#/');
      return;
    }
    const { keyDelta, ...rest } = rawResult;
    const meta = Object.fromEntries(REPLAY_FIELDS.filter((k) => opts[k] !== undefined).map((k) => [k, opts[k]]));
    const base = { id: newId(), at: Date.now(), ...meta, masterText: opts.masterText, category: s.category, pwd: !!s.pwd, ...rest };
    const { r, q } = analyse(base, s);
    const attempt = { ...base, summary: summarise(r, q) };
    addAttempt(attempt, keyDelta || keyDeltaFrom(r));
    if (opts.onFinished) opts.onFinished(attempt);
    else ctx.navigate(`#/result/${attempt.id}`);
  };

  let ctl;
  if (opts.mode === 'exam') {
    ctl = runExam(ctx.view, { ...cfg, onCancel: () => { ctx.endSession(); ctx.navigate(opts.back || '#/'); } }, done);
  } else {
    ctl = runPractice(ctx.view, { ...cfg, onRestart: () => { ctl.abort(); ctx.endSession(); startSession(ctx, opts); } }, done);
  }
  ctx.beginSession(ctl);
  return ctl;
}

/** Rebuild session options from a stored attempt (retry the same passage). */
export function replayOptions(attempt) {
  const opts = Object.fromEntries(REPLAY_FIELDS.filter((k) => attempt[k] !== undefined).map((k) => [k, attempt[k]]));
  return { ...opts, masterText: attempt.masterText };
}
