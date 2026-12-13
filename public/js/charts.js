// Dependency-free SVG charts. Only numbers and escaped labels reach the markup.
import { html, raw, esc } from './ui.js';

const W = 420; // viewBox width: keeps 11px labels legible in half-width cards
const BAR_X = 118;

function scale(min, max, a, b) {
  const span = max - min || 1;
  return (v) => a + ((v - min) / span) * (b - a);
}

function niceMax(v) {
  if (v <= 0) return 10;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
}

/**
 * Line chart. series: [{ values:number[], alt?:bool }], labels: string[] (x)
 * opts: { height, target, targetLabel, yLabel, area }
 */
export function lineChart(series, labels, opts = {}) {
  const H = opts.height || 220;
  const pad = { l: 40, r: 14, t: 14, b: 26 };
  const all = series.flatMap((s) => s.values).concat(opts.target ? [opts.target] : []);
  if (!all.length) return html`<p class="muted small">Not enough data yet.</p>`;
  const yMax = niceMax(Math.max(...all) * 1.1);
  const n = Math.max(...series.map((s) => s.values.length));
  const x = scale(0, Math.max(1, n - 1), pad.l, W - pad.r);
  const y = scale(0, yMax, H - pad.b, pad.t);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((k) => {
    const v = yMax * k;
    return `<line class="gridl" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }).join('');
  const step = Math.max(1, Math.ceil(n / 8));
  const xl = labels.map((l, i) => (i % step === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>` : '')).join('');
  const paths = series.map((s) => {
    if (!s.values.length) return '';
    const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    const area = opts.area && !s.alt ? `<path class="area" d="M${pts[0]} L${pts.join(' L')} L${x(s.values.length - 1)},${y(0)} L${x(0)},${y(0)} Z"/>` : '';
    const dots = s.values.length <= 40 ? s.values.map((v, i) => `<circle class="dot" cx="${x(i)}" cy="${y(v)}" r="2.6"/>`).join('') : '';
    return `${area}<polyline class="line${s.alt ? ' alt' : ''}" points="${pts.join(' ')}"/>${s.alt ? '' : dots}`;
  }).join('');
  const target = opts.target
    ? `<line class="target" x1="${pad.l}" x2="${W - pad.r}" y1="${y(opts.target)}" y2="${y(opts.target)}"/><text x="${W - pad.r}" y="${y(opts.target) - 5}" text-anchor="end">${esc(opts.targetLabel || 'target')}</text>`
    : '';
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.yLabel || 'chart')}">
    <line class="axis" x1="${pad.l}" x2="${W - pad.r}" y1="${H - pad.b}" y2="${H - pad.b}"/>${grid}${xl}${target}${paths}</svg>`);
}

/** Horizontal bar chart. items: [{ label, value, cls }] */
export function barChart(items, opts = {}) {
  if (!items.length) return html`<p class="muted small">No mistakes recorded yet.</p>`;
  const rowH = 26;
  const H = items.length * rowH + 8;
  const max = Math.max(...items.map((i) => i.value), 1);
  const x = scale(0, max, 0, W - BAR_X - 40);
  const rows = items.map((it, i) => {
    const yy = i * rowH + 4;
    return `<text x="0" y="${yy + 15}">${esc(it.label)}</text><rect class="barr ${esc(it.cls || '')}" x="${BAR_X}" y="${yy + 3}" width="${Math.max(2, x(it.value))}" height="16" rx="4"/><text x="${BAR_X + 6 + x(it.value)}" y="${yy + 15}">${esc(opts.fmt ? opts.fmt(it.value) : it.value)}</text>`;
  }).join('');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'bar chart')}">${rows}</svg>`);
}

/** GitHub-style practice calendar for the last `weeks` weeks. days: {YYYY-MM-DD: minutes} */
export function calendar(days, weeks = 18, todayStr) {
  const cells = [];
  const today = new Date(todayStr + 'T00:00:00Z');
  const start = new Date(today.getTime() - (weeks * 7 - 1) * 86400000);
  const first = new Date(start.getTime() - ((start.getUTCDay() + 6) % 7) * 86400000);
  for (let d = first; d <= today; d = new Date(d.getTime() + 86400000)) {
    const key = d.toISOString().slice(0, 10);
    const m = days[key] || 0;
    const lvl = m === 0 ? '' : m < 10 ? 'l1' : m < 20 ? 'l2' : m < 40 ? 'l3' : 'l4';
    cells.push(`<i class="${lvl}" title="${key}: ${Math.round(m)} min"></i>`);
  }
  return raw(`<div class="cal" role="img" aria-label="Practice calendar">${cells.join('')}</div>`);
}
