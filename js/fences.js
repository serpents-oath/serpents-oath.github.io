// Roadside fences. Roy: "a bit fewer monsters right next to the main road; add some fences and that will make a
// balance". Along stretches of the main roads (T.roads) stand low Greek field walls of piled stone (rocky, dry and
// olive country) or post-and-rail fences (fields, meadows and woods), six metres out from the road's centre line, on one
// side or both, and broken by a gap every few panels so nobody is ever shut in or out. They keep clear of towns and
// hamlets, bridges and water, junctions and paved lanes, caves, waystones, landmarks, docks, gates and the story's
// sites. Each stretch is a world feature (built only when V comes near): a few baked meshes and one thin box collider
// per panel. registerFences(g) runs once at load (main.js), after everything they must keep clear of is laid out.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import * as PR from './props.js';
import { box } from './models.js';
import { storySites } from './story.js';

const OFF = 6, STEP = 3.6, CELL = 64;
const STONY = new Set([T.B.ROCK, T.B.SCRUB, T.B.OLIVE, T.B.VOLCANIC, T.B.SNOW, T.B.DARK, T.B.HEROES]);
const STONE = ['#a59e8c', '#8f887a', '#b6ae9a', '#9a9384', '#857e70'], CAP = ['#b9b19f', '#a8a08c'], WOOD = ['#9a6c40', '#8a6038', '#a87a4a'], POST = '#6a4628';
const key = (i, j) => i * 100003 + j;

// everything a fence keeps clear of, in a coarse grid so the long walk down every road stays quick
function keepOut(g) {
  const grid = new Map();
  const put = (x, z, r) => {
    if (x == null || z == null) return;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push({ x, z, r });
    }
  };
  for (const q of g.world.chunks.reservations || []) put(q.x, q.z, q.r + 2);
  for (const c of g.claims || []) put(c.x, c.z, c.r + 4);
  for (const p of T.placeList) if (p.kind !== 'sea') put(p.x, p.z, (p.r || 40) + 45);
  for (const c of g.caves || []) put(c.x, c.z, 30);
  for (const w of g.waystones || []) put(w.x, w.z, 16);
  for (const v of g.vistas || []) put(v.x, v.z, 40);
  for (const l of Object.values(g.landmarks || {})) put(l.x, l.z, 40);
  for (const d of g.docks || []) put(d.x, d.z, 24);
  for (const it of g.interactables || []) put(it.pos.x, it.pos.z, (it.r || 2.5) + 10);
  const ST = storySites();
  for (const k of ['c1f1', 'c1f2', 'feather', 'c2f1', 'c2f2', 'ruins', 'camp', 'atropos', 'bank', 'temple', 'home', 'pathEnd', 'landing']) put(ST[k]?.x, ST[k]?.z, 45);
  return (x, z) => { const a = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (a) for (const q of a) if (Math.hypot(x - q.x, z - q.z) < q.r) return true; return false; };
}

// samples every STEP metres along a road: position, unit direction, index of the fine segment
function samples(road) {
  const P = road.pts, out = []; let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1], L = Math.hypot(bx - ax, bz - az); if (L < .01) continue;
    while (acc <= L) { const k = acc / L; out.push({ x: ax + (bx - ax) * k, z: az + (bz - az) * k, tx: (bx - ax) / L, tz: (bz - az) / L, i }); acc += STEP; }
    acc -= L;
  }
  return out;
}

export function registerFences(g) {
  const kept = keepOut(g), stretches = [];
  const ok = (x, z) => T.inWorld(x, z) && T.waterLevelAt(x, z) < .01 && T.coastDist(x, z) > 8 && T.heightAt(x, z) > .6 && T.roadAt(x, z) > OFF - 1.3 && T.paveAt(x, z) < -2.5 && T.deckAt(x, z) == null && !kept(x, z);
  T.roads.forEach((road, ri) => {
    const R = PR.rng(7717 + ri * 131), S = samples(road), br = new Set(road.bridges || []);
    let j = 0;
    while (j < S.length - 1) {
      j += Math.round((45 + R() * 110) / STEP); // a long open stretch first
      const n = Math.round((20 + R() * 34) / STEP), u = R(), sides = u < .42 ? [1] : u < .84 ? [-1] : [1, -1];
      const s0 = S[Math.min(j, S.length - 1)], b = T.biomeAt(s0.x, s0.z, T.heightAt(s0.x, s0.z), 0, T.coastDist(s0.x, s0.z));
      const kind = STONY.has(b) ? (R() < .85 ? 'wall' : 'rail') : (R() < .25 ? 'wall' : 'rail');
      const panels = [];
      for (const sd of sides) {
        let run = 0, runLen = 2 + Math.floor(R() * 3);
        for (let k = j; k < Math.min(j + n, S.length - 1); k++) {
          const p = S[k], q = S[k + 1];
          if (run >= runLen) { run = 0; runLen = 2 + Math.floor(R() * 3); continue; } // a gap to walk through
          const ax = p.x - p.tz * OFF * sd, az = p.z + p.tx * OFF * sd, bx = q.x - q.tz * OFF * sd, bz = q.z + q.tx * OFF * sd;
          const L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
          if (L < 2 || L > 5.5 || br.has(p.i) || br.has(p.i + 1) || br.has(p.i - 1) || !ok(ax, az) || !ok(bx, bz) || !ok(mx, mz) || Math.abs(T.heightAt(ax, az) - T.heightAt(bx, bz)) > 1.5) { run = 0; continue; }
          panels.push({ ax, az, bx, bz }); run++;
        }
      }
      j += n;
      if (panels.length >= 3) stretches.push({ kind, panels, seed: Math.floor(R() * 1e6) });
    }
  });
  for (const [n, st] of stretches.entries()) {
    let x = 0, z = 0; for (const p of st.panels) { x += (p.ax + p.bx) / 2; z += (p.az + p.bz) / 2; } x /= st.panels.length; z /= st.panels.length;
    let ext = 0; for (const p of st.panels) ext = Math.max(ext, Math.hypot(p.ax - x, p.az - z), Math.hypot(p.bx - x, p.bz - z));
    g.world.addFeature({ id: 'fence_' + n, x, z, r: 150 + ext, build: (w) => buildStretch(w, st) });
  }
  g.fences = stretches; // for tests and the map
  return stretches.length;
}

// one stretch: each panel is a short run of wall or fence between two points, following the ground
function buildStretch(w, st) {
  const root = new THREE.Group(), cols = [], R = PR.rng(st.seed);
  for (const p of st.panels) {
    const L = Math.hypot(p.bx - p.ax, p.bz - p.az), rot = Math.atan2(p.bz - p.az, p.bx - p.ax), ux = (p.bx - p.ax) / L, uz = (p.bz - p.az) / L;
    const grp = new THREE.Group(); grp.position.set((p.ax + p.bx) / 2, 0, (p.az + p.bz) / 2); grp.rotation.y = -rot; root.add(grp);
    const gy = (lx) => w.ground(grp.position.x + ux * lx, grp.position.z + uz * lx); // ground under a point along the panel
    if (st.kind === 'wall') {
      // a dry-stone field wall: two courses of rough blocks, staggered, with flat capstones; it sinks a little into the soil
      for (let c = 0; c < 2; c++) {
        let lx = -L / 2 + (c ? .25 : 0);
        while (lx < L / 2 - .15) {
          const sw = Math.min(L / 2 - lx, .5 + R() * .45), sh = .26 + R() * .12, cx = lx + sw / 2, y0 = gy(cx) - .08 + c * .3;
          const s = box(grp, sw * .96, sh, .5 + R() * .12 - c * .08, STONE[Math.floor(R() * STONE.length)], cx, y0 + sh / 2, (R() - .5) * .06);
          s.rotation.y = (R() - .5) * .14; s.rotation.z = (R() - .5) * .08; lx += sw;
        }
      }
      for (let lx = -L / 2 + .3; lx < L / 2 - .2; lx += .7 + R() * .3) { const c = box(grp, .62, .1, .46, CAP[Math.floor(R() * 2)], lx + .2, gy(lx + .2) + .62, 0); c.rotation.y = (R() - .5) * .25; }
      cols.push({ type: 'box', x: grp.position.x, z: grp.position.z, hw: L / 2, hd: .32, rot });
    } else {
      // post and rail: a post every 1.8 m or so, two rails between each pair, sagging a touch
      const np = Math.max(1, Math.round(L / 1.8)), xs = [];
      for (let i = 0; i <= np; i++) { const lx = -L / 2 + i * L / np, h = 1.05 + (R() - .5) * .14, y = gy(lx); xs.push([lx, y]); const po = box(grp, .16, h + .25, .16, POST, lx, y + (h - .25) / 2, 0); po.rotation.z = (R() - .5) * .07; }
      for (const ry of [.42, .82]) for (let i = 0; i < np; i++) {
        const [x0, y0] = xs[i], [x1, y1] = xs[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
        const r = box(grp, len + .1, .1, .09, WOOD[Math.floor(R() * WOOD.length)], (x0 + x1) / 2, (y0 + y1) / 2 + ry + (R() - .5) * .05, .05);
        r.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      }
      cols.push({ type: 'box', x: grp.position.x, z: grp.position.z, hw: L / 2, hd: .16, rot });
    }
  }
  PR.bake(root);
  return { root, colliders: cols };
}
