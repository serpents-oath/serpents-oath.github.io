// BETA ONLINE, village175 (Roy 14.11: "invest a bit more in the village itself ... an interesting combination of levels"): raised
// terraces in the masters' villages, walked up by stairs. ONLINE ONLY (mastervil.js, the villages' build).
//   how it stands  a terrace is a walkable DECK (terrain.js addDeck: world.ground() is the deck's top where it covers the land),
//                  registered once when the village is laid out (before its land streams), so everything the game asks of the
//                  ground (her feet, the people, the props the kit puts down, click-to-move's picking and planning, the camera)
//                  meets the terrace's top; its stairs are decks too, a slope under the treads (she walks up them, the steps are
//                  the look). The land under it is the village's own flat pad, untouched
//   its edges      a low parapet and a collider all round, open only where a stair comes up, so she cannot walk off the edge,
//                  nor into its wall from below, and click-to-move finds the stairs (clickpath.js plans over the same rules)
//   the look       the retaining wall, a coping, the top laid with the kit's flagstones, the treads, the stair cheeks: all static,
//                  in colours the village already uses (props.js texturize), baked with the village's other static parts
//                  (props.js bake): no draw call of its own
// spec (layout coordinates, mastervil.js: +x screen right, +z toward the camera): { x, z, w, d, ry, h, stairs: [{ side: 's' | 'n' |
// 'e' | 'w', at (offset along that side), w, len }], c: [wall, wall2, coping], top: [flag colours], noTop, noParapet: [sides] }
import * as T from '../terrain.js';
import { box } from '../models.js';

const PI = Math.PI, VIEW = PI / 4;
// the side's outward turn (a stair's local +v points away from the terrace)
const SIDE = { s: 0, e: PI / 2, n: PI, w: -PI / 2 };
// a terrace's local (u across, v along its depth) to the layout, and a stair's frame on a side
const toLay = (S, u, v) => { const c = Math.cos(S.ry || 0), s = Math.sin(S.ry || 0); return [S.x + u * c + v * s, S.z - u * s + v * c]; };
function stairFrame(S, st) {
  const e = SIDE[st.side] ?? 0, half = st.side === 'e' || st.side === 'w' ? S.w / 2 : S.d / 2, len = st.len, ce = Math.cos(e), se = Math.sin(e);
  const sv = half + len / 2, su = st.at || 0; // (stair-local centre: su across, sv outward)
  const [lu, lv] = [su * ce + sv * se, -su * se + sv * ce]; // in the terrace's frame
  return { e, len, half, u: lu, v: lv, at: toLay(S, lu, lv), ry: (S.ry || 0) + e };
}
// the world point and the deck's turn for a frame at layout (lx, lz), turned ry in the layout (the village lay turned by VIEW)
const W = (h, lx, lz) => ({ x: h.x + lx * Math.cos(VIEW) + lz * Math.sin(VIEW), z: h.z - lx * Math.sin(VIEW) + lz * Math.cos(VIEW) });
// mastervil.js village(): before the land streams. base: the ground the terrace stands on (the pad's height there)
export function addTerraceDecks(h, S) {
  const c = W(h, S.x, S.z), base = S.base ?? T.heightAt(c.x, c.z), top = base + S.h;
  S.base = base; S.top = top; S.decks = []; S.stairs = (S.stairs || []).map((st) => ({ ...st }));
  S.decks.push(T.addDeck({ x: c.x, z: c.z, hw: S.w / 2, hd: S.d / 2, rot: -(VIEW + (S.ry || 0)), y: () => top, village: true }));
  for (const st of S.stairs) {
    const F = stairFrame(S, st), w = W(h, F.at[0], F.at[1]), L0 = F.len, cr = Math.cos(F.ry), sr = Math.sin(F.ry);
    // its foot: the ground where it comes down (the land may sit lower or higher there than under the terrace: the rim of a pit)
    const fw = W(h, F.at[0] + (L0 / 2) * sr, F.at[1] + (L0 / 2) * cr), foot = st.foot = T.heightAt(fw.x, fw.z), rise = top - foot;
    // its slope: the top at the terrace's edge (local v = -len/2), the foot on the ground (+len/2); a hair over the edge both ways
    S.decks.push(T.addDeck({ x: w.x, z: w.z, hw: st.w / 2, hd: L0 / 2 + .04, rot: -(VIEW + F.ry), y: (lz) => foot + rise * Math.min(1, Math.max(0, (L0 / 2 - lz) / L0)), village: true }));
  }
  return S;
}
// in the village's build (kit K, mastervil.js): the terrace's static look, its parapet and its colliders
export function buildTerrace(K, S) {
  const [cw, cw2, cop] = S.c || ['#c4bba6', '#a59a82', '#d6cdb8'], H = S.h, base = S.base, top = S.top;
  const q = K.grp(S.x, S.z, S.ry || 0, { y: base });
  // the retaining wall in courses (each course a shade apart, a little set back as it rises), the coping round its top
  const n = Math.max(1, Math.round(H / .5)), ch = H / n;
  for (let i = 0; i < n; i++) box(q, S.w - i * .06, ch, S.d - i * .06, i % 2 ? cw2 : cw, 0, ch * (i + .5), 0);
  box(q, S.w + .2, .14, S.d + .2, cop, 0, H + .02, 0);
  // the stairs: solid treads from the ground up, cheeks either side
  const open = { s: [], n: [], e: [], w: [] };
  for (const st of S.stairs || []) {
    const f0 = st.foot ?? base, HS = top - f0, F = stairFrame(S, st), sq = K.grp(F.at[0], F.at[1], F.ry, { y: f0 }), k = Math.max(3, Math.round(HS / .22)), rise = HS / k, run = F.len / k;
    for (let i = 0; i < k; i++) box(sq, st.w, rise * (i + 1), run + .02, i % 2 ? cop : cw, 0, rise * (i + 1) / 2, F.len / 2 - run * (i + .5));
    for (const sx of [-1, 1]) {
      for (let i = 0; i < k; i++) box(sq, .4, rise * (i + 1) + .28, run + .02, cw2, sx * (st.w / 2 + .2), (rise * (i + 1) + .28) / 2, F.len / 2 - run * (i + .5)); // (a cheek stepped with the treads, a hand higher)
      // a cheek's collider: she walks up between them, never onto the slope from its side
      const cr = Math.cos(F.ry), sr = Math.sin(F.ry), at = (su, sv) => [F.at[0] + su * cr + sv * sr, F.at[1] - su * sr + sv * cr];
      const [ax, az] = at(sx * (st.w / 2 + .2), -F.len / 2), [bx, bz] = at(sx * (st.w / 2 + .2), F.len / 2);
      K.segCol(ax, az, bx, bz, .22);
    }
    open[st.side].push([(st.at || 0) - st.w / 2 - .05, (st.at || 0) + st.w / 2 + .05]);
  }
  // the parapet and the colliders along each side, broken where a stair comes up
  const sides = { s: [[-S.w / 2, S.d / 2], [S.w / 2, S.d / 2]], n: [[S.w / 2, -S.d / 2], [-S.w / 2, -S.d / 2]], e: [[S.w / 2, S.d / 2], [S.w / 2, -S.d / 2]], w: [[-S.w / 2, -S.d / 2], [-S.w / 2, S.d / 2]] };
  for (const [side, [[au, av], [bu, bv]]] of Object.entries(sides)) {
    const e = SIDE[side], along = (u, v) => u * Math.cos(e) - v * Math.sin(e); // (a stair's `at` across its side, as stairFrame turns it: +u on s, -u on n, -v on e, +v on w)
    const a0 = along(au, av), a1 = along(bu, bv), lo = Math.min(a0, a1), hi = Math.max(a0, a1), pt = (a) => { const k = (a - a0) / (a1 - a0); return [au + (bu - au) * k, av + (bv - av) * k]; };
    const cuts = [lo, ...open[side].flat().map((x) => Math.max(lo, Math.min(hi, x))), hi].sort((x, y) => x - y);
    for (let i = 0; i < cuts.length - 1; i += 2) {
      const s0 = cuts[i], s1 = cuts[i + 1]; if (s1 - s0 < .2) continue;
      const [pu0, pv0] = pt(s0), [pu1, pv1] = pt(s1), [x0, z0] = toLay(S, pu0, pv0), [x1, z1] = toLay(S, pu1, pv1);
      if (!(S.noParapet || []).includes(side)) { const mx = (pu0 + pu1) / 2, mz = (pv0 + pv1) / 2, len = Math.hypot(pu1 - pu0, pv1 - pv0), along2 = side === 's' || side === 'n'; box(q, along2 ? len : .32, .42, along2 ? .32 : len, cw2, mx, H + .3, mz); box(q, along2 ? len + .04 : .4, .08, along2 ? .4 : len + .04, cop, mx, H + .55, mz); }
      K.segCol(x0, z0, x1, z1, .2);
    }
  }
  // the top: the kit's flagstones (their own sizes and shades, a few missing, moss in the joints), laid on the deck
  if (!S.noTop) K.flags(S.x, S.z, S.w - .5, S.d - .5, S.ry || 0, { c: S.top || undefined, s: S.s || 1.1, miss: .04, moss: .08 });
  return { base, top };
}
// where she or anything stands on a terrace (layout point): the top (or null off it), for the tests and the build
export const onTerrace = (S, lx, lz) => { const c = Math.cos(-(S.ry || 0)), s = Math.sin(-(S.ry || 0)), dx = lx - S.x, dz = lz - S.z, u = dx * c + dz * s, v = -dx * s + dz * c; return Math.abs(u) <= S.w / 2 && Math.abs(v) <= S.d / 2 ? S.top : null; };
// anything of the village's dress (a tree, a bush, a tuft, a yard) standing on a terrace or its stairs, m metres round (mastervil.js K.off)
export function onLevels(TR, lx, lz, m = .5) {
  for (const S of TR) {
    if (inRect(S.x, S.z, S.ry || 0, S.w / 2 + m, S.d / 2 + m, lx, lz)) return true;
    for (const st of S.stairs || []) { const F = stairFrame(S, st); if (inRect(F.at[0], F.at[1], F.ry, st.w / 2 + .6 + m, F.len / 2 + m, lx, lz)) return true; }
  }
  return false;
}
function inRect(cx, cz, ry, hw, hd, lx, lz) { const c = Math.cos(-ry), s = Math.sin(-ry), dx = lx - cx, dz = lz - cz, u = dx * c + dz * s, v = -dx * s + dz * c; return Math.abs(u) <= hw && Math.abs(v) <= hd; }
export { stairFrame };
