# SkillDesk

[![CI](https://github.com/Arvind0099/skilldesk/actions/workflows/ci.yml/badge.svg)](https://github.com/Arvind0099/skilldesk/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)

A practice site for the SSC skill tests: **DEST** (CGL Tax Assistant, CHSL DEO at 8,000 and 15,000
key depressions per hour), the **CHSL LDC/JSA typing test** (English 35 wpm, Hindi 30 wpm), **Delhi
Police Head Constable (Ministerial)** typing, and **Stenography Grade C and D** dictation and
transcription. It simulates the exam screen and marks a test the way SSC does, with full and half
mistakes.

**Live:** https://ssc.arvind.eu.org

![SkillDesk dashboard](docs/images/dashboard.png)

| Mock test setup | Drills |
|---|---|
| ![Mock test setup](docs/images/mock-test.png) | ![Drills](docs/images/drills.png) |

| Daily challenge | Rules and tips |
|---|---|
| ![Daily challenge](docs/images/daily-challenge.png) | ![Rules and tips](docs/images/rules.png) |

## How it is built

```mermaid
flowchart LR
  subgraph Browser["Browser (plain ES modules, PWA)"]
    Views["views/*.js<br/>dashboard, test, steno, drills, stats"]
    Runner["runner.js<br/>exam and practice runners"]
    Engine["engine.js<br/>scoring engine"]
    Store["store.js<br/>localStorage"]
    Views --> Runner --> Engine
    Views --> Store
  end
  Browser -- "POST typed text" --> W["Cloudflare Worker<br/>src/worker.js"]
  W -. "imports the same engine" .-> Engine
  W --> KV[("KV<br/>daily leaderboard")]
```

No framework and no build step. The scoring engine is one plain module used in three places: the
browser, the Worker and the tests.

### A leaderboard that cannot be faked from the client

The daily challenge has a public leaderboard, so the score cannot be trusted to the browser. The
client sends only a display name and the text that was typed. The Worker then:

1. accepts a submission only for today's or yesterday's challenge (IST), and only for that day's
   passage;
2. refuses cross-site posts, non-JSON bodies, bodies over 24 KB, and text much longer than the
   passage;
3. allows one submission per IP per minute;
4. **re-scores the typed text itself** with the same engine, against a fixed five-minute duration;
5. rejects a gross speed above 160 wpm as implausible, and keeps entries above 10% errors off the
   ranked list;
6. keeps each name's best score.

Static files are served with a Content-Security-Policy that allows scripts only from the site
itself (see `public/_headers`).

## Features
- **Exam simulation**: a CBT-style screen with an instructions page and keyboard check, a countdown and auto-submit. There is no highlighting or live speed (as in the exam), paste/copy are blocked, and the cursor is locked to the end. Backspace policy and compensatory (PwBD) time are configurable.
- **Guided practice**: live per-character feedback, caret, WPM and keystroke accuracy; Backspace can step back into the previous word.
- **Test options** (on the Mock test and Steno pages and in Settings, saved per browser):
  - One-click profiles: **Real exam**, **Learning** and **Hard mode**.
  - Live counters you can switch on or off, separately for exam and practice: time left, WPM, words, key depressions/KDPH, mistakes so far, progress. A hidden clock still appears in the last minute.
  - Going back: Backspace allowed / current word only / disabled; cursor locked to the end; Enter key blocked.
  - Aids: highlight the current word, pause (hides the passage; never allowed in the daily challenge), start the clock on the first key, key sound.
- **SSC-style evaluation** (`public/js/engine.js`):
  - Words are aligned to the passage, so a skipped line counts as N omissions and then re-syncs instead of marking everything after it wrong.
  - **Full** mistakes: omission, addition, repetition, wrong word, spelling, incomplete word. **Half** mistakes: capitalisation, punctuation, spacing (joined or split words), transposition.
  - Error % = (full + half ÷ 2) ÷ words compared × 100, to 2 dp. Gross/net WPM, key depressions and KDPH are also reported.
  - A word cut off by the timer is not penalised. Steno counts untyped words as omissions.
- **Result report**: pass/fail by category, speed-over-time graph, mistake breakdown, colour-coded passage comparison, mistake list, coaching notes.
- **Stenography**: dictation at an exact wpm using the browser's voices. The pace self-corrects if speech runs slow, and a visual pacer is the fallback. Transcription runs with the passage hidden.
- **Drills**: home/top/bottom rows, numbers & figures, capitals, punctuation, top-200 words, SSC vocabulary, Hindi words. The **personal drill** is built from your weakest keys and mistyped words.
- **Analytics**: speed and error trends, mistake profile, per-key heat-map, practice calendar, history, readiness score per exam, streaks and a daily goal.
- **Daily challenge**: everyone gets the same passage each day (IST). The **leaderboard is re-scored on the server** from the typed text, so nobody can post a fake score.
- **Hindi**: Unicode/Mangal passages, a built-in **InScript** keyboard (no install needed), or your system keyboard (Remington GAIL etc.).
- Custom passages (paste your own), dark/light theme, font settings, backup export/import, installable PWA that also works offline.

All progress is stored in the browser (localStorage). Only a daily-challenge submission (display name + typed text) is sent to the server.

## Run locally

```bash
npm install
npm run dev        # http://localhost:8787
npm test           # 29 tests for the scoring engine and test options
```

## Deploy

```bash
npx wrangler login
npx wrangler kv namespace create LEADERBOARD
```

Paste the printed id into `wrangler.jsonc` in place of `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`, then:

```bash
npm run deploy
```

## Layout
```
src/worker.js          API: /api/health, /api/daily, /api/leaderboard (GET/POST) + static assets
public/index.html      app shell (CSP in public/_headers)
public/js/engine.js    scoring engine (shared by browser, Worker and tests)
public/js/exams.js     exam presets: speeds, durations, allowed error % per category
public/js/passages.js  original passage bank (14 English, 6 Hindi) + daily/exam text builders
public/js/runner.js    exam (CBT) and guided practice runners
public/js/views/*.js   dashboard, mock test, steno, drills, daily, analytics, rules, settings, result
test/*.test.mjs        unit tests
```

## Note on rules
Speeds and durations follow recent SSC notices. **Allowed error percentages differ between notices**; the defaults are practice values, and users can set their own in Settings. This is an independent tool, not affiliated with the Staff Selection Commission.

## License

Copyright © 2026 Prashant Singh.

Released under the [GNU Affero General Public License v3.0](LICENSE). You can read, run and modify
the code. If you run a modified version as a service for other people, you must publish your changes
under the same licence.
