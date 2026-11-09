// v31 WORLD test (Roy's notes of 23.10, W1-W6), headless. The game loop is paused and what is tested is stepped by hand at a
// fixed frame time, so the results do not depend on the machine's speed.
//   PORT=8987 node tests/v31_world.mjs [section...]   sections: row zoom sea rocks town
//   row    W1: VAL rows (the stroke's phase only runs forward, faster with Shift; her hands stay on the grips; her body swings)
//   zoom   W3: rowing, the camera steps back 1 + .8 * .7 (30% less than the giants' +80%)
//   sea    W4: in a boat no flyer (or land beast) comes for her: no blow, no shot; on land the same flyers still do
//   rocks  W5: the surf round a sea rock hugs its waterline (no flat slab reaching past it)
//   town   W6: over a long sample no townsperson walking the streets stands inside a house, a fountain, a stall or a statue
import { chromium } from '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';

const PORT = +(process.env.PORT || 8987), only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('console.error', m.text().slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=20&god=1&story=ch4&rain=0&sealife=0`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
await page.evaluate(async () => { const CK = await import('./js/citykit.js'); const o = CK.Crowds.prototype.update; CK.Crowds.prototype.update = function (dt) { window.__crowds = this; return o.call(this, dt); }; });
await page.waitForTimeout(2000);

const results = [];
const check = (name, ok, info) => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}  ${typeof info === 'string' ? info : JSON.stringify(info)}`); };
const want = (s) => !only.length || only.includes(s);
const ev = (fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// out on the sea off Piraeus, in the town's boat, the loop paused (H.row steps her rowing by hand)
async function toSea() {
  await ev(async () => {
    const g = __g; g.paused = false; await g.teleport(470, 330); await new Promise((r) => setTimeout(r, 1500));
    const V = g.vehicles, b = V.boats.find((q) => q.id === 'boat_piraeus');
    b.pos.set(560, 0, 420); b.heading = Math.PI / 2; V.showBoat(b, true); V.board(b, true); g.snapCam(); g.paused = true;
    window.__H = {
      // n frames of dt rowing straight on (sprint: Shift); per frame [phase, stroke clock, speed, lean, hand-to-grip (worst), autoZoom]
      row(n, dt, sprint, mv = 1) {
        const p = g.player, b = p.boat, m = b.model, rec = [], ctl = { move: { x: Math.sin(b.heading) * mv, y: Math.cos(b.heading) * mv }, sprint: !!sprint, attack: false, dodge: false, block: false };
        const V3 = p.pos.constructor, hw = new V3();
        for (let i = 0; i < n; i++) {
          ctl.move.x = Math.sin(b.heading) * mv; ctl.move.y = Math.cos(b.heading) * mv;
          g.vehicles.control(dt, ctl); g.time += dt;
          p.rig.root.updateMatrixWorld(true);
          let worst = 0;
          for (const oar of m.oars) { const gp = oar.localToWorld(oar.userData.grip.clone()), h = (oar.userData.side > 0 ? p.rig.handR : p.rig.handL).getWorldPosition(hw); worst = Math.max(worst, gp.distanceTo(h)); }
          rec.push([m.oarPh, m.t, b.spd, p.rig.torso.rotation.x, worst, m.rowK]);
        }
        return rec;
      },
    };
  });
}

// ---------------- W1: rowing
if (want('row')) {
  await toSea();
  const r = await ev(() => {
    const H = __H, out = {};
    const a = H.row(240, 1 / 60, false); // 4 s at the stroke of a steady row
    __g.player.boat.model.oarPh = Math.ceil(__g.player.boat.model.oarPh); // (Shift starts at a catch too)
    const B = __g.player.boat; B.pos.set(560, 0, 420); B.heading = Math.PI / 2; B.spd = 0; // (from the same spot, open water)
    const b = H.row(240, 1 / 60, true); // 4 s on Shift
    const c = H.row(240, 1 / 60, false, 0); // let go: the stroke carries on to the rest
    const rate = (rec) => { const k = Math.floor(rec.length / 2); return (rec[rec.length - 1][0] - rec[k][0]) / (rec[rec.length - 1][1] - rec[k][1]); }; // strokes a second, settled
    let back = 0; const all = [...a, ...b, ...c]; for (let i = 1; i < all.length; i++) if (all[i][0] < all[i - 1][0] - 1e-9) back++;
    out.rate = +rate(a).toFixed(3); out.rateShift = +rate(b).toFixed(3); out.backSteps = back;
    out.spd = +a[a.length - 1][2].toFixed(2); out.spdShift = +b[b.length - 1][2].toFixed(2);
    const rowing = [...a.slice(60), ...b.slice(60)];
    out.leanMin = +Math.min(...rowing.map((q) => q[3])).toFixed(2); out.leanMax = +Math.max(...rowing.map((q) => q[3])).toFixed(2);
    out.grip = +Math.max(...rowing.map((q) => q[4])).toFixed(3);
    const end = c[c.length - 1]; out.restPh = +(((end[0] % 1) + 1) % 1).toFixed(3); out.restK = +end[5].toFixed(2);
    return out;
  });
  check('row: the stroke phase never runs backwards (steady, Shift, letting go)', r.backSteps === 0, { backSteps: r.backSteps });
  check('row: a steady stroke rate while rowing', r.rate > .5 && r.rate < 1.2, { strokesPerSec: r.rate });
  check('row: Shift rows faster (stroke rate and speed)', r.rateShift > r.rate * 1.35 && r.spdShift > r.spd * 1.2, { rate: r.rate, rateShift: r.rateShift, spd: r.spd, spdShift: r.spdShift });
  check('row: her body swings with the stroke (forward to the catch, back at the finish)', r.leanMax > .25 && r.leanMin < -.15, { leanMin: r.leanMin, leanMax: r.leanMax });
  check('row: both hands on the oar grips all through the stroke', r.grip < .08, { worstHandToGrip: r.grip });
  check('row: let go, the oars come to rest (level, out of the water)', Math.abs(r.restPh - .7) < .01 && r.restK < .1, { restPhase: r.restPh, rowK: r.restK });
  // the stroke itself: blades buried and swept toward the stern on the drive (that is what drives her forward)
  const s = await ev(async () => {
    const P = await import('./js/props.js'), out = { wetDrive: 1, sweepDrive: 1, dryRec: 1 };
    let prev = P.strokeAt(0, {}).sweep;
    for (let u = .01; u < P.ROW_DRIVE - .04; u += .01) { const S = P.strokeAt(u, {}); out.wetDrive = Math.min(out.wetDrive, S.wet); if (S.sweep > prev + 1e-9) out.sweepDrive = 0; prev = S.sweep; }
    for (let u = P.ROW_DRIVE + .08; u < .9; u += .01) out.dryRec = Math.min(out.dryRec, 1 - P.strokeAt(u, {}).wet);
    return out;
  });
  check('row: on the drive the blade is buried and sweeps bow-to-stern; on the recovery it is clear', s.wetDrive > .99 && s.sweepDrive === 1 && s.dryRec > .99, s);
}

// ---------------- W3: the camera rowing
if (want('zoom')) {
  if (!want('row')) await toSea();
  const r = await ev(async () => {
    const g = __g; g.paused = false; await new Promise((res) => setTimeout(res, 300));
    const t0 = performance.now(); while (performance.now() - t0 < 60000 && Math.abs(g.cam.autoZoom - 1.56) > .01) await new Promise((res) => setTimeout(res, 200));
    const z = g.cam.autoZoom; g.paused = true; return { autoZoom: +z.toFixed(3) };
  });
  check('zoom: rowing, the camera steps back 1.56x (the giants\' 1.8x, 30% less)', Math.abs(r.autoZoom - 1.56) < .015, r);
}

// ---------------- W4: no flyer (nor land beast) attacks her in a boat; the same ones do on land
if (want('sea')) {
  if (!want('row') && !want('zoom')) await toSea();
  const fight = async (onBoat) => ev(async (onBoat) => {
    const g = __g, p = g.player, out = { hits: 0, shots: 0, chase: 0 };
    if (!onBoat) {
      if (p.boat) g.vehicles.leaveBoat(true, { x: 470, z: 300 });
      g.paused = false; await g.teleport(450, 290); await new Promise((r) => setTimeout(r, 1500)); g.paused = true;
    }
    for (const e of g.enemies) if (!e.dead) e.pos.x += 600; // (nobody else about)
    const foes = [];
    const at = (a, d) => ({ x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d });
    [['harpy', 0, 6], ['harpy', 2, 7], ['corax', 4, 5], ['gadfly', 1, 4], ['harpy', 3, 9]].forEach(([k, a, d]) => { const q = at(a, d); const e = g.spawnEnemy(k, q.x, q.z, { level: 18 }); if (e) { e.state = 'idle'; foes.push(e); } });
    const dmg0 = p.damage; p.damage = function (...a) { out.hits++; return dmg0.apply(this, a); };
    const fire0 = g.proj.fire; g.proj.fire = function (...a) { out.shots++; return fire0.apply(this, a); };
    const ctl = { move: { x: 0, y: 0 }, sprint: false };
    for (let i = 0; i < 600; i++) { // 10 s
      const dt = 1 / 60;
      if (p.boat) g.vehicles.control(dt, ctl); else p.update(dt, { move: { x: 0, y: 0 }, attack: false, dodge: false, block: false, aim: null, sprint: false });
      for (const e of foes) if (!e.dead) e.update(dt);
      g.proj.update(dt); g.time += dt;
      for (const e of foes) if (!e.dead && /chase|windup|attack|aim|feat|mab/.test(e.state)) out.chase++;
    }
    p.damage = dmg0; g.proj.fire = fire0;
    out.kinds = foes.length; out.states = foes.map((e) => e.state).join(',');
    for (const e of foes) e.dispose?.(); g.enemies = g.enemies.filter((e) => !foes.includes(e));
    return out;
  }, onBoat);
  const sea = await fight(true);
  check('sea: in a boat, flyers come at her not once (no blow, no shot, no chase)', sea.kinds >= 4 && sea.hits === 0 && sea.shots === 0 && sea.chase === 0, sea);
  const land = await fight(false);
  check('sea: the same flyers on land still come for her (aggro unchanged)', land.chase > 0 && (land.hits > 0 || land.shots > 0), land);
}

// ---------------- W5: the surf round a sea rock
if (want('rocks')) {
  const r = await ev(async () => {
    const g = __g; g.paused = false; await g.teleport(470, 330); await new Promise((res) => setTimeout(res, 2500));
    let out = null;
    g.world.chunks.chunks.forEach((ch) => ch.group.traverse((o) => {
      if (out || !o.isInstancedMesh || !/^searock/.test(o.userData.kind)) return;
      // the white on the water: the area of the pale, flat triangles at the waterline (per unit of the rock's scale)
      const P = o.geometry.attributes.position.array, C = o.geometry.attributes.color.array; let area = 0, reach = 0;
      for (let t = 0; t < P.length / 9; t++) {
        let pale = true, flat = true; for (let v = 0; v < 3; v++) { const i = t * 3 + v; if ((C[i * 3] + C[i * 3 + 1] + C[i * 3 + 2]) / 3 < .78) pale = false; if (P[i * 3 + 1] < -.02) flat = false; }
        if (!pale || !flat) continue;
        const i = t * 9, ax = P[i + 3] - P[i], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], bz = P[i + 8] - P[i + 2]; area += Math.abs(ax * bz - az * bx) / 2;
        for (let v = 0; v < 3; v++) reach = Math.max(reach, Math.hypot(P[i + v * 3], P[i + v * 3 + 2]));
      }
      out = { whiteArea: +area.toFixed(2), reach: +reach.toFixed(2) };
    }));
    g.paused = true; return out || { reach: 99 };
  });
  check('rocks: the foam is a thin line round the rock, not a slab (white on the water under 1.5 m2; the old discs were ~17 m2)', r.whiteArea > .2 && r.whiteArea < 1.5, r);
}

// ---------------- W6: townsfolk keep out of what is solid
if (want('town')) {
  const r = await ev(async () => {
    const g = __g, T = await import('./js/terrain.js'), P = T.PLACES.athenai; g.paused = false;
    if (g.player.boat) g.vehicles.leaveBoat(true, { x: P.x, z: P.z });
    await g.teleport(P.x + 6, P.z + 6); g.world.sky.hour = 11;
    const t0 = performance.now(); let town = null;
    while (performance.now() - t0 < 120000) { town = window.__crowds && [...__crowds.live].find((q) => q.id === 'athenai'); if (town?.set) break; await new Promise((res) => setTimeout(res, 300)); }
    await new Promise((res) => setTimeout(res, 3000)); // (the town's houses and props built round her)
    g.paused = true;
    const C = g.world.collide, inside = (x, z) => C.blocked(x, z, .2);
    const out = { walkerSamples: 0, walkerInside: 0, npcSamples: 0, npcInside: 0, still: 0, walkers: 0, ex: [] };
    const last = new Map(), stillT = new Map();
    const dt = 1 / 30;
    for (let i = 0; i < 30 * 90; i++) { // 90 s of the town's life
      g.poi.update(dt); // (the town's life: its crowd and its townsfolk)
      g.time += dt;
      if (i % 3) continue;
      for (const f of town.set.folk) {
        if (f.idle || (g.world.sky.night > .55 && !f.night)) continue;
        out.walkerSamples++;
        if (inside(f.x, f.z)) { out.walkerInside++; if (out.ex.length < 5) out.ex.push([+f.x.toFixed(1), +f.z.toFixed(1)]); }
        const l = last.get(f); if (l && Math.hypot(l[0] - f.x, l[1] - f.z) < .02 && f.wait <= 0) stillT.set(f, (stillT.get(f) || 0) + dt * 3); else stillT.set(f, 0);
        last.set(f, [f.x, f.z]);
      }
      for (const n of g.villagers.values()) {
        if (n.hidden || n.mode !== 'walk' || n.S?.id !== 'athenai') continue;
        const tg = n.target; if (tg && inside(tg.x, tg.z) && Math.hypot(tg.x - n.pos.x, tg.z - n.pos.z) < 1.6) continue; // (stepping into a stall to keep it)
        out.npcSamples++; if (inside(n.pos.x, n.pos.z)) out.npcInside++;
      }
    }
    out.walkers = town.set.folk.filter((f) => !f.idle).length;
    out.stuck = [...stillT.values()].filter((v) => v > 6).length; // still for over 6 s while not pausing
    g.paused = false;
    return out;
  });
  check('town: no walker of the crowd inside a house, fountain, stall or statue (90 s, every walker)', r.walkerSamples > 5000 && r.walkerInside === 0, r);
  check('town: the named townsfolk walking never stand inside anything solid', r.npcInside === 0, { samples: r.npcSamples, inside: r.npcInside });
  check('town: no walker stuck (still for over 6 s without a pause)', r.stuck === 0, { stuck: r.stuck, walkers: r.walkers });
}

await ev(() => { __g.paused = false; });
const pass = results.filter((q) => q.ok).length;
console.log(`V31 WORLD ${pass}/${results.length} PASS`);
console.log('ERRORS', errors.length);
await browser.close();
process.exit(pass === results.length && !errors.length ? 0 : 1);
