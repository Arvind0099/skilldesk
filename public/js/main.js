// App shell: hash router, navigation state, theme, session guard and PWA registration.
import { $, $$, setPageTitle, confirmDialog, toast } from './ui.js';
import { updateSettings, streak } from './store.js';
import { applySettings, applyTheme } from './theme.js';
import home from './views/home.js';
import test from './views/test.js';
import steno from './views/steno.js';
import drills from './views/drills.js';
import daily from './views/daily.js';
import stats from './views/stats.js';
import rules from './views/rules.js';
import settings from './views/settings.js';
import result from './views/result.js';

const ROUTES = {
  '': { view: home, title: 'Dashboard', nav: 'home' },
  test: { view: test, title: 'Mock test', nav: 'test' },
  steno: { view: steno, title: 'Stenography', nav: 'steno' },
  drills: { view: drills, title: 'Drills', nav: 'drills' },
  daily: { view: daily, title: 'Daily challenge', nav: 'daily' },
  stats: { view: stats, title: 'Analytics', nav: 'stats' },
  rules: { view: rules, title: 'Rules & tips', nav: 'rules' },
  settings: { view: settings, title: 'Settings', nav: 'settings' },
  result: { view: result, title: 'Result', nav: 'stats' },
};

const viewEl = $('#view');
let session = null;      // running typing session controller
let currentHash = location.hash;
let skipGuard = false;

const ctx = {
  view: viewEl,
  args: [],
  navigate(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  },
  beginSession(ctl) { session = ctl; },
  endSession() {
    session = null;
    const dlg = $('#modal');
    if (dlg.open) dlg.close(); // e.g. the timer ran out while "Submit?" or "Leave?" was showing
  },
  refreshChrome,
};

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, ...rest] = h.split('/');
  return { name: ROUTES[name] ? name : '', args: rest.map(safeDecode) };
}

function safeDecode(part) {
  try { return decodeURIComponent(part); } catch { return part; } // malformed %-escape in a pasted link
}

function render() {
  const { name, args } = parse();
  const route = ROUTES[name];
  ctx.args = args;
  setPageTitle(route.title);
  $$('#nav a').forEach((a) => (a.dataset.nav === route.nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.body.classList.remove('exam-mode');
  closeMenu();
  try {
    route.view(ctx);
  } catch (err) {
    console.error(err);
    viewEl.textContent = 'Something went wrong while opening this page. Please reload.';
  }
  viewEl.focus({ preventScroll: true });
  scrollTo(0, 0);
  currentHash = location.hash;
  refreshChrome();
}

async function onHashChange() {
  if (skipGuard) { skipGuard = false; return; }
  if (session?.running) {
    const target = location.hash;
    skipGuard = true;
    history.replaceState(null, '', currentHash || '#/');
    skipGuard = false;
    const leave = await confirmDialog({ title: 'Leave the running test?', body: 'Your progress in this attempt will be lost.', ok: 'Leave test', cancel: 'Stay', danger: true });
    if (!leave) return;
    session?.abort(); // may have ended on its own while the dialog was open
    session = null;
    location.hash = target;
    return;
  }
  render();
}

function refreshChrome() {
  $('#streakChip').textContent = `🔥 ${streak()}`;
}

function closeMenu() {
  $('#side').classList.remove('open');
  $('#menuBtn').setAttribute('aria-expanded', 'false');
}

function init() {
  applySettings();
  $('#themeBtn').addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme === 'dark'
      || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    applyTheme(updateSettings({ theme: dark ? 'light' : 'dark' }).theme);
  });
  $('#menuBtn').addEventListener('click', () => {
    const open = !$('#side').classList.contains('open');
    $('#side').classList.toggle('open', open);
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });
  addEventListener('hashchange', onHashChange);
  addEventListener('storage', () => applySettings());
  addEventListener('skilldesk:storage-full', () => toast('Browser storage is full: this result could not be saved. Export a backup and delete old attempts in Analytics.', 8000));
  if (!location.hash) history.replaceState(null, '', '#/');
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('/sw.js').catch(() => toast('Offline mode unavailable in this browser.'));
  }
}

init();
