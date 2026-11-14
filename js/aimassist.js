// Aim assist (Roy 05.11: "whoever plays with a controller or keyboard only gets AIM ASSIST, not an AIMBOT"), campaign and
// online. Settings > Controls > Controller > Aim assist (prefs.js aimAssist: Off / Low / Standard; Standard by default).
//   * who: the controller (gamepad.js, the pad used last) and Keyboard only (controls.js 'keyboard'). Mouse and keyboard gets
//     none (mouseScheme, mouseaim.js: the cursor is the aim), and touch keeps its own.
//   * the way she aims: the right stick when it is pushed (the controller), else the way she walks, else the way she faces.
//   * the help: the foe nearest that way inside a narrow cone around it (Low 12 degrees each side, Standard 20) and within the
//     reach is the "soft target"; the aim bends toward it by a share of the angle (Low half, Standard 70%). It never turns
//     her toward anything outside the cone, never behind her, and the bend is partial: a foe at the cone's edge is still
//     missed unless she turns a little herself. The foe is handed on as the target (a skill's, a shot's) only when the bent
//     aim actually meets its body.
//   * nothing is sent to the server but her facing, as before: the server's checks (range, cooldowns, damage) are unchanged.
// assistAim(g, reach) -> { pt, foe, dist, a } | null (null: not an assisted scheme); bendAim is the pure part (tests).
import { input } from './input.js';
import { ctlMode } from './controls.js';
import { padOn } from './gamepad.js';
import { pref } from './prefs.js';
import { hitR } from './hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const DEG = Math.PI / 180;
export const ASSIST = Object.freeze({ off: { cone: 0, k: 0 }, low: { cone: 12 * DEG, k: .5 }, std: { cone: 20 * DEG, k: .7 } });
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const live = (e) => e && !e.dead && e.state !== 'spawn' && !e.noAim && !e.hidden && !e.peaceful;

// from {x,z}, aim angle a0 (atan2(dx, dz), as entities.js facing), foes [{pos, radius}], reach m, level 'off'|'low'|'std'
export function bendAim(from, a0, foes, reach, level = 'std') {
  const L = ASSIST[level] || ASSIST.std;
  let best = null, bs = Infinity, ba = 0, bd = 0;
  if (L.cone > 0) for (const e of foes) {
    if (!live(e)) continue;
    const dx = e.pos.x - from.x, dz = e.pos.z - from.z, d = Math.hypot(dx, dz), r = hitR(e);
    if (d < .05 || d > reach + r) continue;
    const da = wrap(Math.atan2(dx, dz) - a0);
    if (Math.abs(da) > L.cone) continue; // the cone only: never to the side, never behind
    const s = Math.abs(da) / L.cone + d / (reach + r) * .6;
    if (s < bs) { bs = s; best = e; ba = da; bd = d; }
  }
  if (!best) return { a: a0, foe: null, dist: 0, bend: 0 };
  const bend = ba * L.k, a = wrap(a0 + bend), left = Math.abs(ba - bend);
  const meets = left <= Math.atan2(hitR(best), bd); // the bent aim reaches its body: it is the target
  return { a, foe: meets ? best : null, soft: best, dist: bd, bend };
}

// the scheme that gets the assist (the controller used last, or Keyboard only); not with the mouse, not on touch
export const assistScheme = () => !input.touch && ((padOn() && input.padUsed) || ctlMode() === 'keyboard');

// where she aims now, before any help (atan2 form): the right stick, else the walk, else her facing
export function baseAim(g) {
  const p = g.player; if (!p) return 0;
  const y = g.cam?.yawCur ?? 0;
  const a = padOn() && input.padUsed ? input.padAim : null;
  if (a && Math.hypot(a.x, a.y) > .2) return Math.atan2(Math.cos(y) * a.x + Math.sin(y) * a.y, -Math.sin(y) * a.x + Math.cos(y) * a.y);
  const mv = g.worldMove?.();
  if (mv && Math.hypot(mv.x, mv.y) > .25) return Math.atan2(mv.x, mv.y);
  return p.facing || 0;
}

export function assistAim(g, reach = 6) {
  const p = g.player; if (!p || !assistScheme()) return null;
  const a0 = baseAim(g);
  const r = bendAim(p.pos, a0, [...(g.enemies || []), ...(g.dummies || [])], reach, pref('aimAssist'));
  const d = r.foe ? r.dist : Math.min(reach, 4);
  const pt = { x: p.pos.x + Math.sin(r.a) * d, y: p.pos.y, z: p.pos.z + Math.cos(r.a) * d };
  return { pt, foe: r.foe, soft: r.soft || null, dist: d, a: r.a, assist: true };
}
