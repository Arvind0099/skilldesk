// Small DOM helpers. `html` is a tagged template that escapes every interpolated
// value unless it is wrapped with raw(), so user text can never inject markup.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

class Raw { constructor(s) { this.s = String(s); } toString() { return this.s; } }
export const raw = (s) => new Raw(s);

function render(v) {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(render).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
}

/** Tagged template: html`<b>${userText}</b>` → Raw (safe) */
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return new Raw(out);
}

export function mount(el, content) { el.innerHTML = render(content); }

let toastTimer = 0;
export function toast(msg, ms = 2600) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** Modal confirm. Resolves true/false. */
export function confirmDialog({ title, body = '', ok = 'OK', cancel = 'Cancel', danger = false }) {
  const dlg = $('#modal');
  if (!dlg?.showModal) return Promise.resolve(window.confirm(`${title}\n\n${body}`));
  mount(dlg, html`<form method="dialog"><h3>${title}</h3>${body ? html`<p class="muted">${body}</p>` : ''}
    <div class="row">${cancel ? html`<button class="btn" value="no">${cancel}</button>` : ''}
    <button class="btn ${danger ? 'danger' : 'primary'}" value="yes" autofocus>${ok}</button></div></form>`);
  // Resolve from the buttons themselves: some browsers do not fire `close` reliably.
  return new Promise((resolve) => {
    let settled = false;
    const settle = (answer) => {
      if (settled) return;
      settled = true;
      if (dlg.open) dlg.close();
      resolve(answer);
    };
    dlg.querySelectorAll('button[value]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); settle(b.value === 'yes'); }));
    dlg.addEventListener('cancel', () => settle(false), { once: true });
    dlg.addEventListener('close', () => settle(dlg.returnValue === 'yes'), { once: true });
    dlg.returnValue = ''; // a programmatic close() must read as "no"
    dlg.showModal();
  });
}

export function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${String(m).padStart(2, '0')}:${sec}`;
}

export const fmtNum = (n, d = 0) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d });

export function fmtDate(ts) {
  return new Date(ts).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function setPageTitle(t) {
  const h = $('#pageTitle');
  if (h) h.textContent = t;
  document.title = `${t} · SkillDesk`;
}

/** Wire a segmented control: buttons with data-val inside `.seg`. */
export function bindSeg(seg, onChange) {
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-val]');
    if (!b) return;
    $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    onChange(b.dataset.val);
  });
}

export function download(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let audioCtx = null;
/** Short, quiet key click (optional, off by default). */
export function click(bad = false) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = bad ? 180 : 620;
    g.gain.setValueAtTime(0.04, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.05);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.05);
  } catch { /* audio unsupported: silent */ }
}
