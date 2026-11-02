// Medusa's medallion on CAMPAIGN (option 7, v31b). Visual only: it follows what launcher.js already put on the page.
// Her eyes glow when the game is ready (brighter on hover), a gold ring fills round her while downloading
// (the progress bar's aria-valuenow) and spins while checking (.pbar.indet); dimmed while busy.
// Paused while the launcher is hidden (the game is running), still when the player asked for reduced motion.
// Also keeps CAMPAIGN's name whole (fit(), below).
(() => {
  'use strict';
  const P = document.getElementById('primary'), bar = document.getElementById('pbar'), ring = document.getElementById('ring'), cv = document.getElementById('gorgon');
  if (!P || !bar || !ring || !cv) return;
  const art = cv.tagName === 'IMG'; // (Roy 2.11: the new Medusa art, not the pixel gorgon; her glow is a CSS variable)
  if (!art && !window.SO_GORGON) return;
  const C = 2 * Math.PI * 54;
  ring.style.strokeDasharray = `${C}`; ring.style.strokeDashoffset = `${C}`;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let indet = false, spin = 0, hover = false, t = 1.3, last = 0, timer = 0;
  function sync() {
    const v = bar.getAttribute('aria-valuenow'); indet = bar.classList.contains('indet');
    if (v != null && !bar.classList.contains('off')) { ring.style.strokeDasharray = `${C}`; ring.style.strokeDashoffset = `${C * (1 - v / 100)}`; }
    else if (indet) ring.style.strokeDasharray = `${C * 0.2} ${C * 0.8}`;
    else { ring.style.strokeDasharray = `${C}`; ring.style.strokeDashoffset = `${C}`; }
    if (still) draw();
  }
  function draw() {
    const ready = P.classList.contains('ready'), busy = P.dataset.kind === 'busy';
    const glow = ready ? (hover ? 1 : 0.55 + 0.35 * Math.sin(t * 1.4)) : busy ? 0 : 0.3;
    if (art) { cv.style.setProperty('--glow', glow.toFixed(3)); return; }
    window.SO_GORGON.draw(cv, { shield: true, t, glow });
  }
  function frame(now) {
    timer = 0;
    if (document.hidden) { last = 0; return; }
    const ready = P.classList.contains('ready'), busy = P.dataset.kind === 'busy';
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    t += dt * (hover && ready ? 2.2 : busy ? 0.4 : 1);
    if (indet) { spin = (spin + dt * 300) % 360; ring.style.strokeDashoffset = `${-C * spin / 360}`; }
    last = now;
    draw();
    timer = setTimeout(() => requestAnimationFrame(frame), 80);
  }
  const run = () => { if (!still && !timer && !document.hidden) requestAnimationFrame(frame); };
  new MutationObserver(sync).observe(bar, { attributes: true });
  P.addEventListener('pointerenter', () => { hover = true; if (still) draw(); });
  P.addEventListener('pointerleave', () => { hover = false; if (still) draw(); });
  if (still) new MutationObserver(draw).observe(P, { attributes: true, attributeFilter: ['class', 'data-kind'] });
  document.addEventListener('visibilitychange', run);
  sync(); draw(); run();

  // CAMPAIGN's name always whole: a longer word (INSTALLING, RESUME INSTALLATION) steps the font down to fit beside the
  // medallion and ONLINE, instead of being cut with an ellipsis.
  const name = document.getElementById('primary-t');
  let fitting = false;
  function fit() {
    if (fitting) return; fitting = true;
    name.style.fontSize = ''; name.style.whiteSpace = ''; name.style.lineHeight = '';
    const over = () => name.scrollWidth > name.clientWidth + 1;
    let px = parseFloat(getComputedStyle(name).fontSize);
    const floor = px * 0.7; // down to 70% on one line, then two lines (RESUME / INSTALLATION)
    while (over() && px > floor) { px -= 1; name.style.fontSize = px + 'px'; }
    if (over()) { px = Math.round(floor); name.style.whiteSpace = 'normal'; name.style.lineHeight = '1.05'; name.style.fontSize = px + 'px'; while (over() && px > 12) { px -= 1; name.style.fontSize = px + 'px'; } }
    fitting = false;
  }
  new MutationObserver(fit).observe(name, { childList: true, characterData: true, subtree: true });
  new MutationObserver(fit).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  new ResizeObserver(fit).observe(P);
  if (document.fonts) document.fonts.ready.then(fit);
  fit();
})();
