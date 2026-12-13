// SkillDesk Worker: serves the static app and a small JSON API.
//   GET  /api/health                 liveness
//   GET  /api/daily                  today's challenge (IST)
//   GET  /api/leaderboard?date=…     top daily scores
//   POST /api/leaderboard            submit typed text; the server re-scores it
import { evaluate, tokenize } from '../public/js/engine.js';
import { getPassage, dailyPassageId, istDate } from '../public/js/passages.js';

const DAILY_MS = 5 * 60000;
const MAX_BODY_BYTES = 24 * 1024;
const MAX_TYPED_CHARS = 8000;
const MAX_GROSS_WPM = 160;          // above this a 5-minute score is not plausible
const MAX_RANKED_ERROR_PCT = 10;
const BOARD_SIZE = 100;
const BOARD_SHOWN = 50;
const BOARD_TTL_SEC = 60 * 60 * 24 * 30;
const RATE_LIMIT_TTL_SEC = 60;      // KV minimum TTL; one submission per IP per minute
const MAX_EXTRA_WORDS = 30;        // typed words allowed beyond the passage (additions)
const NAME_RE = /^[\p{L}\p{N} ._-]{2,24}$/u;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const API_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...API_HEADERS, 'cache-control': 'no-store', ...extra } });
}

const fail = (status, error) => json({ error }, status);

function validDates(now = new Date()) {
  const today = istDate(now);
  return [today, istDate(new Date(now.getTime() - 86400000))];
}

async function readBoard(env, date) {
  const raw = await env.LEADERBOARD.get(`lb:${date}`);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const ranked = (list) => list.filter((e) => e.errorPct <= MAX_RANKED_ERROR_PCT);
const publicEntry = ({ name, netWpm, grossWpm, kdph, errorPct, at }) => ({ name, netWpm, grossWpm, kdph, errorPct, at });

async function getLeaderboard(env, url) {
  const date = url.searchParams.get('date') || istDate();
  if (!DATE_RE.test(date)) return fail(400, 'Invalid date.');
  if (!env.LEADERBOARD) return fail(503, 'Leaderboard storage is not configured.');
  const entries = ranked(await readBoard(env, date)).slice(0, BOARD_SHOWN).map(publicEntry);
  return json({ date, entries }); // no-store: a fresh board right after submitting
}

function validateSubmission(body) {
  if (!body || typeof body !== 'object') return 'Invalid request body.';
  const { name, date, passageId, typed } = body;
  if (typeof name !== 'string' || !NAME_RE.test(name.trim())) return 'Name must be 2–24 letters, numbers, spaces, dots or dashes.';
  if (typeof date !== 'string' || !validDates().includes(date)) return 'This challenge is no longer open.';
  if (passageId !== dailyPassageId(date)) return 'Passage does not match the daily challenge.';
  if (typeof typed !== 'string' || !typed.trim()) return 'Typed text is missing.';
  if (typed.length > MAX_TYPED_CHARS) return 'Typed text is too long.';
  const passage = getPassage(passageId);
  if (typed.length > passage.text.length * 1.3) return 'Typed text is longer than the passage.';
  if (tokenize(typed).length > tokenize(passage.text).length + MAX_EXTRA_WORDS) return 'Typed text has too many words.';
  return null;
}

function sameHost(origin, url) {
  try { return new URL(origin).host === url.host; } catch { return false; } // e.g. Origin: null
}

async function postLeaderboard(request, env, url) {
  if (!env.LEADERBOARD) return fail(503, 'Leaderboard storage is not configured.');
  const origin = request.headers.get('origin');
  if (origin && !sameHost(origin, url)) return fail(403, 'Cross-site submissions are not allowed.');
  if (!(request.headers.get('content-type') || '').includes('application/json')) return fail(415, 'Send JSON.');
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return fail(413, 'Request too large.');
  let body;
  try { body = JSON.parse(text); } catch { return fail(400, 'Invalid JSON.'); }
  const problem = validateSubmission(body);
  if (problem) return fail(422, problem);

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const rlKey = `rl:${ip}`;
  if (await env.LEADERBOARD.get(rlKey)) return fail(429, 'Please wait a minute before submitting again.');
  await env.LEADERBOARD.put(rlKey, '1', { expirationTtl: RATE_LIMIT_TTL_SEC });

  const passage = getPassage(body.passageId);
  const r = evaluate({ masterText: passage.text, typedText: body.typed, elapsedMs: DAILY_MS, endedByTimer: true });
  if (r.grossWpm > MAX_GROSS_WPM) return fail(422, 'Score rejected as implausible.');

  const name = body.name.trim();
  const entry = { name, netWpm: r.netWpm, grossWpm: r.grossWpm, kdph: r.kdph, errorPct: r.errorPct, at: Date.now() };
  const board = await readBoard(env, body.date);
  const existing = board.find((e) => e.name.toLowerCase() === name.toLowerCase());
  const better = (a, b) => b.netWpm - a.netWpm || a.errorPct - b.errorPct;
  const keep = existing && better(existing, entry) <= 0 ? existing : entry;
  const next = [...board.filter((e) => e.name.toLowerCase() !== name.toLowerCase()), keep].sort(better).slice(0, BOARD_SIZE);
  await env.LEADERBOARD.put(`lb:${body.date}`, JSON.stringify(next), { expirationTtl: BOARD_TTL_SEC });

  const idx = ranked(next).findIndex((e) => e.name.toLowerCase() === name.toLowerCase());
  return json({ ok: true, score: publicEntry(entry), best: publicEntry(keep), rank: idx >= 0 ? idx + 1 : null, ranked: entry.errorPct <= MAX_RANKED_ERROR_PCT });
}

async function api(request, env, url) {
  const { pathname } = url;
  const method = request.method;
  if (pathname === '/api/health') return json({ ok: true, time: new Date().toISOString() });
  if (pathname === '/api/daily') {
    if (method !== 'GET') return fail(405, 'Method not allowed.');
    const date = istDate();
    const id = dailyPassageId(date);
    return json({ date, passageId: id, title: getPassage(id).title, durationSec: DAILY_MS / 1000 }, 200, { 'cache-control': 'public, max-age=60' });
  }
  if (pathname === '/api/leaderboard') {
    if (method === 'GET') return getLeaderboard(env, url);
    if (method === 'POST') return postLeaderboard(request, env, url);
    return fail(405, 'Method not allowed.');
  }
  return fail(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, url);
    } catch (err) {
      console.error('api error', url.pathname, err && err.stack ? err.stack : err);
      return fail(500, 'Something went wrong. Please try again.');
    }
  },
};
