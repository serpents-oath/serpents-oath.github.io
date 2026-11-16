// SKILLS V4: the shared look helpers every batch can use (moved here from batch 5's b05.js, under the same names; b05.js
// re-exports them, so a file importing them from b05.js keeps working). ONLINE ONLY, like the packs that call them.
//   pooled(key, make) / vox(key, rows, pal, o)   pooled voxel models: no material or geometry made per cast after the first casts
//   bill(obj, cam)                               keep an object facing the camera (no allocation)
//   slash(c, P, yaw, o)                          a slash crescent that swells and fades (o.pal, o.pk: its pool key, roll, tilt...)
//   thrust(c, P, yaw, o)                         a needle thrust streak shooting forward along yaw
//   evadeOn(g, p, time) / EVADE                  an evasion chance p for time s (g.jobs.evade asked first)
//   weakenOn(g)                                  her side of core.cc 'weaken': a blow from a weakened foe is softened
//   CRESCENT, NEEDLE, P_SHADOW, N_STEEL          the masks and default palettes slash / thrust use
// Performance (Roy 14.11): every piece is owned by the cast (c.kit), nothing allocates in the per-frame updates. No ink outlines
// on pooled voxels (each mask carries its own dark rim).
import { voxel, setOpacity } from '../skillkit.js';
import { audio } from '../audio.js';
import { t } from '../i18n.js';
import { L } from '../text.js';

const PI = Math.PI;
const ease = (k) => 1 - (1 - k) * (1 - k);
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;

// a slash crescent: a "smile", the outer (lower) rim bright, the inner rim dark; tips at the top corners
export const CRESCENT = [
  'H...............H',
  'HE.............EH',
  '.HE...........EH.',
  '.WHE.........EHW.',
  '..WHHE.....EHHW..',
  '...WWHHHHHHHHW...',
  '.....WWWWWWWW....',
];
// a needle thrust's streak, the bright point to +x
export const NEEDLE = ['..HHHHSSSSSSWWW', 'HHHHSSSSSSSWWWW'];
export const P_SHADOW = { W: '#f4f0ff', H: '#9a8ad0', E: '#2a1a44' };
export const N_STEEL = { H: '#6a6a8a', S: '#d8e0ec', W: '#ffffff' };

// pooled voxel models: a model whose last use has left the scene (the kit dropped it) is taken again, so after the first few
// casts no material or geometry is made. The pool's own materials are never disposed by the kit (userData.own = false).
const POOL = new Map(), POOL_MAX = 14;
export function pooled(key, make) {
  let a = POOL.get(key); if (!a) POOL.set(key, (a = []));
  for (const o of a) if (!o.parent) { o.position.set(0, 0, 0); o.rotation.order = 'YXZ'; o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.visible = true; setOpacity(o, 1); return o; }
  const o = make(); o.rotation.order = 'YXZ';
  if (a.length < POOL_MAX) { a.push(o); for (const m of o.userData.mats || []) m.userData.own = false; }
  return o;
}
export const vox = (key, rows, pal, o = {}) => pooled(key, () => voxel(rows, pal, o));
// keep an object facing the camera (a billboard), no allocation
export const bill = (obj, cam) => { if (cam) obj.quaternion.copy(cam.quaternion); };
// a slash crescent at P, across the facing yaw: roll turns it in its own plane (0: a level cut, +-PI/2: an upright one), tilt
// lays it back toward the sky (the camera looks down); it swells and fades
export function slash(c, P, yaw, o = {}) {
  const px = o.px ?? .07, g = vox('cr' + (o.pk || 'sh') + px, CRESCENT, o.pal || P_SHADOW, { px, depth: 1, outline: false });
  g.position.set(P.x, P.y, P.z); g.rotation.set(o.tilt ?? -.7, yaw, o.roll || 0);
  const life = o.life ?? .2, s0 = o.s0 ?? .55, s1 = o.s1 ?? 1.1, roll = o.roll || 0, spin = o.spin || 0;
  return c.kit.add(g, life, (e, k) => { const s = s0 + (s1 - s0) * ease(k); g.scale.set(s, s, s); if (spin) g.rotation.z = roll + spin * k; setOpacity(g, k < .45 ? 1 : (1 - k) / .55); });
}
// a thrust streak from P along yaw (Twin Prick, Razor Waltz, Silent Edge's shine): it shoots `len` m forward and fades
export function thrust(c, P, yaw, o = {}) {
  const px = o.px ?? .045, g = vox('nd' + (o.pk || 'st') + px, NEEDLE, o.pal || N_STEEL, { px, depth: 1, outline: false });
  g.rotation.set(o.tilt ?? -1.2, yaw - PI / 2, 0);
  const sx = Math.sin(yaw), sz = Math.cos(yaw), len = o.len ?? .7, life = o.life ?? .14;
  return c.kit.add(g, life, (e, k) => { const d = len * ease(k); g.position.set(P.x + sx * d, P.y, P.z + sz * d); g.scale.set(1 + k * .4, 1, 1); setOpacity(g, k < .6 ? 1 : (1 - k) / .4); });
}

// Nightglass's evasion (her side of a blessing the core does not carry): g.jobs.evade (entities.js Player.damage asks it before
// her guard, never for a blow that must land, a sting or a marked ground attack) is asked this first while it lasts
export const EVADE = { until: -1, p: 0, g: null };
const EV_TEXT = L('התחמקות', 'Evade', 'Esquiva');
export function evadeOn(g, p, time) {
  EVADE.g = g; EVADE.p = p; EVADE.until = (g.time || 0) + time;
  const J = g.jobs; if (!J || J._b05Ev === J.evade) return;
  const ev0 = J.evade;
  J.evade = (from, o) => {
    if (EVADE.until > (g.time || 0) && Math.random() < EVADE.p) {
      const pl = g.player; play('sv4_100_dodge', .6);
      if (pl && g.skillCore) g.skillCore.kit.flash({ x: pl.pos.x, y: pl.pos.y + 1.1, z: pl.pos.z }, { color: '#8ab8ff', r: .9, life: .16 });
      return t(EV_TEXT);
    }
    return ev0 ? ev0(from, o) : null;
  };
  J._b05Ev = J.evade;
}
// Soul Nick's 'weaken' (core.cc stores e._skWeak; nothing in v4 read it): her side, a blow from a weakened foe (the nearest
// living foe within 3.5 m of where the blow came from) is softened by its share before anything else (wrapped once per Player)
export function weakenOn(g) {
  const p = g.player; if (!p || p._b05Weak === p.damage) return;
  const d0 = p.damage;
  p.damage = function (amount, from, o = {}) {
    if (from && !o.tick && amount > 0) {
      let src = null, bd = 3.5;
      for (const e of g.enemies || []) { if (!alive(e)) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd) { bd = d; src = e; } }
      const w = src?._skWeak; if (w && w.until > (g.time || 0)) amount *= 1 - Math.min(.5, w.amt);
    }
    return d0.call(this, amount, from, o);
  };
  p._b05Weak = p.damage;
}
