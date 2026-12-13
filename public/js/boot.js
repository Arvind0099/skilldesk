// Applies the saved theme before first paint (external file so the CSP can forbid inline scripts).
(function () {
  try {
    var s = JSON.parse(localStorage.getItem('skilldesk:v1') || '{}').settings || {};
    if (s.theme === 'dark' || s.theme === 'light') document.documentElement.dataset.theme = s.theme;
    if (s.fontSize) document.documentElement.style.setProperty('--passage-size', s.fontSize + 'px');
  } catch (e) { /* storage unavailable: defaults apply */ }
})();
