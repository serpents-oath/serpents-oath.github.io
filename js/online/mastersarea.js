// The masters' area (online): monsters near the masters' halls, on the road from Elaia and around the temple are capped
// at a low level (capAt, through bestiary setAreaCap), and g.masterHaven gives the safe spot by the nearest hall
import * as T from '../terrain.js';

const ZONE = { cap: 10, r0: 200, r1: 320, haven: 250 };
const ROAD = { from: "elaia", w0: 90, w1: 160 };
const SITES = [{ at: "temple", r0: 150, r1: 250 }];
const ZONE_STEP = (ZONE.r1 - ZONE.r0) / 12;
let halls = [];
const segDist = (t, e, a, o) => {
  let s = o.x - a.x, n = o.z - a.z, r = s * s + n * n || 1, i = Math.max(0, Math.min(1, ((t - a.x) * s + (e - a.z) * n) / r));
  return Math.hypot(t - a.x - s * i, e - a.z - n * i);
};
function capAt(t, e) {
  let a = 1 / 0, o = T.PLACES[ROAD.from];
  for (let s of halls) {
    if (Math.abs(t - s.x) > 900 || Math.abs(e - s.z) > 900) continue;
    let n = Math.hypot(t - s.x, e - s.z), r = n <= ZONE.r0 ? ZONE.cap : n < ZONE.r1 ? ZONE.cap + (n - ZONE.r0) / ZONE_STEP : 1 / 0;
    if (r < a && (a = r), o && o.x != null && a > ZONE.cap) {
      let i = segDist(t, e, o, s), l = i <= ROAD.w0 ? ZONE.cap : i < ROAD.w1 ? ZONE.cap + (i - ROAD.w0) / ((ROAD.w1 - ROAD.w0) / 12) : 1 / 0;
      l < a && (a = l);
    }
  }
  if (halls.length) for (let s of SITES) {
    let n = T.PLACES[s.at];
    if (!n || n.x == null) continue;
    let r = Math.hypot(t - n.x, e - n.z), i = r <= s.r0 ? ZONE.cap : r < s.r1 ? ZONE.cap + (r - s.r0) / ((s.r1 - s.r0) / 12) : 1 / 0;
    i < a && (a = i);
  }
  return a;
}
function havenAt(t, e) {
  let a = null, o = ZONE.haven;
  for (let l of halls) {
    let c = Math.hypot(e.x - l.x, e.z - l.z);
    c <= o && (o = c, a = l);
  }
  if (!a) return null;
  let [s, n] = a.people?.chiron || [0, 4], r = (l, c) => !!t?.world?.collide?.blocked?.(l, c, 0.6), i = [[s, n]];
  for (let l = 0; l < 8; l++) {
    let c = l / 8 * Math.PI * 2;
    i.push([Math.sin(c) * 5, Math.cos(c) * 5]);
  }
  for (let [l, c] of i) if (!r(a.x + l, a.z + c)) return { x: a.x + l, z: a.z + c, hall: a.id };
  return { x: a.x + s, z: a.z + n, hall: a.id };
}
export function installMastersArea(t, e, a) {
  return halls = Object.values(e).map((o) => ({ id: o.id, job: o.job, x: o.x, z: o.z, people: o.people })), a?.setAreaCap?.(capAt), t.masterHaven = (o) => havenAt(t, o), t.mastersArea = { ZONE: ZONE, ROAD: ROAD, SITES: SITES, capAt: capAt, havenAt: (o) => havenAt(t, o), halls: () => halls }, t.mastersArea;
}
