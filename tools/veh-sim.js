// Vehicles test helper (cast agent): import from the console; window.__sim(seconds, moveX, moveZ, {atk, dodge}) steps riding/sailing at 30 Hz.
window.__sim = (sec, mx, mz, ex = {}) => {
  const g = __g, V = g.vehicles, out = [];
  for (let i = 0; i < sec * 30; i++) {
    const ctl = { move: { x: mx, y: mz }, attack: !!(ex.atk && i % 20 === 0), dodge: !!(ex.dodge && i === 5), block: false, aim: null };
    if (g.player.mounted || g.player.boat) V.control(1 / 30, ctl); else g.player.update(1 / 30, ctl);
    V.update(1 / 30);
    if (i % 30 === 29) { const h = g.player.mounted || g.player.boat; out.push(h ? [h.spd.toFixed(1), h.h ? h.h.gait : '', Math.round(h.pos.x), Math.round(h.pos.z)] : [Math.round(g.player.pos.x), Math.round(g.player.pos.z)]); }
  }
  return out;
};
