// The splash page tells the launcher (lib/splash.js) through its title: 'decoded' when the logo is decoded and in the
// page (the launcher then shows the window), 'visible' once a frame with it has been drawn on screen (the 5 s count
// starts there). If the logo cannot be shown it says 'failed' and the launcher goes on without a splash.
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('backing') === 'dark') document.body.classList.add('dark');
  const img = document.getElementById('logo');
  let decoded = false, told = false;
  const frames = () => { if (told || !decoded || document.visibilityState !== 'visible') return; requestAnimationFrame(() => requestAnimationFrame(() => { if (!told) { told = true; document.title = 'visible'; } })); };
  document.addEventListener('visibilitychange', frames);
  (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; })).then(() => {
    decoded = true; document.body.classList.add('ready');
    setTimeout(() => { document.title = 'decoded'; frames(); }, 0);
  }, () => { document.title = 'failed'; });
})();
