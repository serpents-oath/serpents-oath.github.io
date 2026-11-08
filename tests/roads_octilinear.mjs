// Roads at multiples of 45 degrees on the screen (orient45, Roy 08.11: "paths at 45 degrees"). The camera stays at yaw PI/4
// and the maps are turned by it, so a road leg that runs in one of the eight WORLD directions is a leg at a multiple of 45
// degrees once the view angle is added. Every road polyline of the world (terrain.js layRoad -> roads[].pts, and an online spur
// laid by addRoad) is turned by VIEW_YAW; each straight leg must then be within 1 degree of a multiple of 45 degrees.
// Prints the exceptions (there should be none for roads; town streets are not roads: docs/orientation.md Part 2).
//   node tests/roads_octilinear.mjs
import { VIEW_YAW } from '../js/view.js';
import * as T from '../js/terrain.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
T.initTerrain();
const DEG = 180 / Math.PI, STEP = 45;
// a world leg (dx, dz) on the turned map: the same rotation canvas rotate(VIEW_YAW) does (x right, y down)
const screenAngle = (dx, dz) => Math.atan2(dx * Math.sin(VIEW_YAW) + dz * Math.cos(VIEW_YAW), dx * Math.cos(VIEW_YAW) - dz * Math.sin(VIEW_YAW)) * DEG;
const offGrid = (a) => { const m = ((a % STEP) + STEP) % STEP; return Math.min(m, STEP - m); };
const check = (roads, label) => {
  let legs = 0, worst = 0; const bad = [];
  roads.forEach((r, ri) => {
    const P = r.pts; let a = 0;
    // merge consecutive samples of one straight run into a leg (the resample keeps every corner as a sample)
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1]; if (Math.hypot(dx, dz) < 1e-6) continue;
      const ang = screenAngle(dx, dz), off = offGrid(ang); legs++; worst = Math.max(worst, off);
      if (off > 1) bad.push({ road: ri, seg: i, from: P[i - 1].map(Math.round), to: P[i].map(Math.round), screenDeg: +ang.toFixed(2), off: +off.toFixed(2) });
    }
  });
  ok(`${label}: ${roads.length} roads, ${legs} segments, every one within 1 degree of a multiple of 45 degrees on the turned view (worst ${worst.toFixed(3)})`, bad.length === 0, bad.slice(0, 8));
  return bad;
};
const bad = check(T.roads, 'campaign roads');
// an online spur (js/online/jobplaces.js addRoad): from a point on a main road out to a hall
const r0 = T.roads[0].pts, s = r0[Math.floor(r0.length / 3)], n0 = T.roads.length;
T.addRoad([[s[0], s[1]], [s[0] + 97, s[1] - 31], [s[0] + 140, s[1] - 160]]);
check(T.roads.slice(n0), 'an online spur (addRoad)');
console.log(bad.length ? 'exceptions above' : 'no exceptions: all roads are octilinear');
console.log(`ROADS OCTILINEAR: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
