// Applies theme and passage typography from settings.
import { getSettings } from './store.js';

export function applyTheme(theme) {
  if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

export function applySettings() {
  const s = getSettings();
  applyTheme(s.theme);
  const root = document.documentElement.style;
  root.setProperty('--passage-size', `${s.fontSize}px`);
  root.setProperty('--passage-font', `'${s.fontFamily}', 'Nirmala UI', Mangal, 'Noto Sans Devanagari', sans-serif`);
}
