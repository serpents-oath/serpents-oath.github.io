// The story in the open world: the places the chapters play at (registered before any chunk is built)
// and the chapter scripts. Each chapter is a run of beats; a finished beat is saved, so a reload resumes
// at the first unfinished one. `target()` is the next destination the map, minimap and arrow point at.
import { actionKey } from './keys.js';
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { NAMES, t } from './i18n.js';
import { makeRain, makePhilon, makePriestess, makeRider, makeHorse, makeRaven, makeStatue, box, tcyl, ball, cone, mat, animateRig, setOutfit, poseProud, poseReach, poseWave, setBrows } from './models.js';
import { makeCharon, makeHades, makeFerryBoat, charonWork, torus, wreath, sash, cape } from './cast.js';
import { ETYPES } from './entities.js';
import { chapterFoe } from './pacing.js';
import * as P from './props.js';
import { islandChapter } from './isle.js';
import { olympusOpening } from './opening.js';
import { SKILLS, makeItemModel } from './weapons.js';
import { tutStart, tutLeft, tutDone, tutApply, tutHold, tutRoleLeft } from './shops.js';

const TAU = Math.PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const off = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
const angOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const kb = (k) => `<kbd>${actionKey({ Space: 'dodge', M: 'map' }[k] || k)}</kbd>`; // round 23: the key as the player bound it (keys.js)

Object.assign(NAMES, {
  soul: { n: { he: 'נשמה אבודה', en: 'A lost soul' }, c: '#a8c8c0' },
  hades: { n: { he: 'האדס', en: 'Hades' }, c: '#b07aff' },
  cerberus: { n: { he: 'קרברוס', en: 'Cerberus' }, c: '#ff6a4a' },
  kampe: { n: { he: 'קאמפה', en: 'Kampe' }, c: '#8fe05a' },
});

// round 22 (Roy): V buys a weak starter skill in the opening (the skills owner's 'charge'; skipped until it exists), so the
// priestess's gift in chapter 1 is another one: a skill marked firstGift (skills owner), else Athena's Shield Charge
const STARTER = () => (SKILLS.charge ? 'charge' : null);
const FIRST_GIFT = () => Object.values(SKILLS).find((s) => s.firstGift)?.id || 'stoneskin';
const ACT1 = L('מערכה ראשונה · האלים לא עונים', "Act One · The Gods Aren't Picking Up");
// chapters 5-20 (Roy 25.11, the 20-chapter campaign package): each is a file of js/campaign/, loaded when the story reaches it
const CAMPAIGN_LAST = 20;
// the chapters' names as their cards show them (prologue .. chapter 4; 5-20: the chapter's own title, campaign/chapter.js)
const CH_NAMES = [L('פרולוג: היום שבו השמש נעצרה', 'Prologue: The Day the Sun Stood Still'), L('פרק 1: מקדש אתנה ללא פנים', 'Chapter 1: The Temple of Faceless Athena'),
  L('פרק 2: דרך הגיבורים המתים', 'Chapter 2: The Road of Dead Heroes'), L('פרק 3: ממלכת האדס', 'Chapter 3: The Kingdom of Hades'), L('פרק 4: האי שאין ממנו חזרה', 'Chapter 4: The Island of No Return')];
const CHAPTERS = ['prologue', 'ch1', 'ch2', 'ch3', 'ch4', ...Array.from({ length: CAMPAIGN_LAST - 4 }, (_, i) => 'ch' + (i + 5))];
const AVENUE = [17.5, 22.5, 27.5, 32.5]; // the faceless statues between the road and the temple steps

// ---------------------------------------------------------------- where everything stands
let SITE = null;
const ROAD = () => T.roads[0]; // terrain ROADS[0]: Elaia, the temple, the Road of Heroes, the Acheron
function roadIdx(p) { const r = ROAD(); let bi = 0, bd = Infinity; r.pts.forEach((q, i) => { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; bi = i; } }); return bi; }
function rpt(i) { const r = ROAD(), k = Math.max(0, Math.min(r.pts.length - 1, Math.round(i))); return { x: r.pts[k][0], z: r.pts[k][1] }; }
const rdir = (i) => angOf(rpt(i - 2), rpt(i + 2));
const dry = (p) => T.waterLevelAt(p.x, p.z) == null && T.coastDist(p.x, p.z) > 6;
// the side of the road with drier, higher ground
function besideRoad(i, d) {
  const p = rpt(i), a = rdir(i) + Math.PI / 2, s1 = off(p, a, d), s2 = off(p, a + Math.PI, d);
  const score = (q) => (dry(q) ? 100 : 0) + T.heightAt(q.x, q.z);
  return score(s1) >= score(s2) ? { ...s1, face: a + Math.PI } : { ...s2, face: a };
}
// the right-hand side of the road in the direction of travel (rising index), facing the road
function rightOfRoad(i, d) { const p = rpt(i), a = rdir(i) - Math.PI / 2; return { ...off(p, a, d), face: a + Math.PI }; }
// Roy: the story must never wait for her to go back for a spot she rode past. A beat on the road is reached when she
// comes within r of its point, or once she is on the road further along (round it off the verge, or in from further up):
// then it happens where she is. Returns the point it happens at.
async function onRoad(S, g, pt, r) {
  const i0 = roadIdx(pt); let at = null, n = 0;
  await S.goTo(pt, () => {
    const p = g.player; if (p.dead || g.world.realm) return false;
    if (S.near(pt, r)) return (at = pt);
    if ((n = (n + 1) % 12) || g.cutscene) return false; // the road check, a few times a second
    const i = roadIdx(p.pos), q = rpt(i);
    return i > i0 + 3 && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 30 ? (at = q) : false;
  });
  return at;
}
// the same down in the Underworld, where the way runs south (falling z): reached, or walked past
const S_every = (g, fn) => g.updaters.push({ fn });
let HALO = null; // a soft violet glow (additive), shared by the braziers of hallPath
const haloMat = () => HALO ||= new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(220,180,255,.9)'); gr.addColorStop(.35, 'rgba(176,110,255,.45)'); gr.addColorStop(1, 'rgba(120,60,200,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(),
  blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
const reachOrPast = (S, g, pt, r, past = 10) => S.goTo(pt, () => !g.player.dead && g.world.realm?.id === 'underworld' && (S.near(pt, r) || g.player.pos.z < pt.z - past));

function layout() {
  if (SITE) return SITE;
  const PL = T.PLACES, E = PL.elaia;
  // V's house stands at the seaward edge of Elaia
  let sea = 0, best = Infinity;
  for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, q = off(E, a, 60), c = T.coastDist(q.x, q.z); if (c < best) { best = c; sea = a; } }
  let hd = 40; while (hd > 12 && T.coastDist(off(E, sea, hd + 26).x, off(E, sea, hd + 26).z) < 8) hd -= 4;
  const home = off(E, sea, hd);
  const ei = roadIdx(E), ti = roadIdx(PL.temple), hi = roadIdx(PL.heroes), ai = roadIdx(PL.acheron);
  const temple = besideRoad(ti, 36);
  const camp = rightOfRoad(hi - 40, 12); // Roy r24: on the right of the way north (the left is crowded), on a small rise
  // round 30 (Roy): the walk from Philon's fire to the faceless warriors at the ruins is 30% shorter: the two fights on the
  // way and the ruins (with their columns and arch) come closer to the camp along the road, each 70% of its old distance
  const near = (i) => { const r = ROAD().pts, c = hi - 40, len = (a, b) => { let d = 0; for (let k = Math.max(0, a); k < Math.min(r.length - 1, b); k++) d += Math.hypot(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]); return d; };
    const want = len(c, i) * .7; let k = c, d = 0; while (k < r.length - 1 && d + Math.hypot(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]) <= want) { d += Math.hypot(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]); k++; } return k; };
  const ri = near(hi + 34);
  const atropos = besideRoad(ai - 20, 9);
  // Charon waits where the Acheron runs closest to the confluence
  const riv = T.rivers.find((r) => r.id === 'acheron');
  let k = 0, kd = Infinity; riv.pts.forEach((q, i) => { const d = Math.hypot(q[0] - PL.acheron.x, q[1] - PL.acheron.z); if (d < kd) { kd = d; k = i; } });
  const rp = { x: riv.pts[k][0], z: riv.pts[k][1] }, along = angOf({ x: riv.pts[Math.max(0, k - 1)][0], z: riv.pts[Math.max(0, k - 1)][1] }, { x: riv.pts[Math.min(riv.pts.length - 1, k + 1)][0], z: riv.pts[Math.min(riv.pts.length - 1, k + 1)][1] });
  let n = along + Math.PI / 2; if (Math.hypot(off(rp, n, 10).x - PL.acheron.x, off(rp, n, 10).z - PL.acheron.z) > Math.hypot(off(rp, n + Math.PI, 10).x - PL.acheron.x, off(rp, n + Math.PI, 10).z - PL.acheron.z)) n += Math.PI;
  // walk in from the Acheron side until the water starts (the centre line need not sit in the water)
  const wet = (d) => { const q = off(rp, n, d), wl = T.waterLevelAt(q.x, q.z); return wl != null && wl - T.heightAt(q.x, q.z) > .1; };
  let edge = riv.w * .5, bd = Infinity; for (let d = -30; d < 30; d += .5) if (wet(d) && !wet(d + .5) && !wet(d + 2) && Math.abs(d) < bd) { bd = Math.abs(d); edge = d + .5; }
  // V's house is a town house of Elaia: the house, a walled courtyard in front (the gate faces the sea), a neighbour on
  // either side, and a lane from the gate down to a little square where the chariot lands. yd(u, f): u across, f seaward.
  const yd = (u, f) => off(off(home, sea, f), sea + Math.PI / 2, u);
  SITE = {
    sea, home, yd, house: yd(0, -5.6), rainAt: yd(-.6, 1), vAt: yd(.5, .5),
    lamps: [yd(-1.75, 4.05), yd(1.75, 4.05), yd(-4.4, -1.4)],
    line: [yd(3.4, -1.7), yd(3.4, 3)], pegs: [-.6, .75, 2.1].map((f) => yd(3.4, f)), basket: yd(2.3, -2.1),
    pathEnd: off(home, sea, 22), landing: off(home, sea, 33.5),
    road: { ei, ti, hi, ai, ri },
    c1f1: rpt(ei + (ti - ei) * .42), c1f2: rpt(ei + (ti - ei) * .78), feather: rpt(ti + 12),
    temple, templeFace: temple.face, priestess: off(temple, temple.face, 11),
    camp, philon: off(camp, camp.face + 1.9, 2), c2f1: rpt(near(hi - 12)), c2f2: rpt(near(hi + 10)), ruins: rpt(ri),
    atropos, river: { rp, along, n, edge, level: riv.level[k] }, bank: off(rp, n, edge + 4), boat: off(off(rp, n, edge - 3.2), along, 3),
    refs: {},
  };
  return SITE;
}
export const storySites = () => layout();

// ---------------------------------------------------------------- set pieces
// V steps into Charon's boat and he rows her away down the Acheron; end() fades to black and puts everything back.
// V rides as a posed stand-in (poseProud: standing tall, weapon planted); Philon, if he came, waves from the bank.
// a posable stand-in of a rig: the copy shares geometry and materials and keeps the same named joints
function cloneRig(rig) {
  // (three's clone copies userData through JSON, and since the rig batching of 27.10 a rig's userData holds circular
  // objects (userData.rb, a mesh's userData.bend): the clone threw and the Acheron crossing stalled. Each copy gets a
  // shallow copy instead, without the batch, which belongs to the original only)
  const uds = []; rig.root.traverse((o) => { uds.push(o.userData); o.userData = {}; });
  let root; try { root = rig.root.clone(true); } finally { let i = 0; rig.root.traverse((o) => { o.userData = uds[i++]; }); }
  const map = new Map();
  const pair = (a, b) => { map.set(a, b); const { rb, ...ud } = a.userData; b.userData = ud; a.children.forEach((c, i) => { if (b.children[i]) pair(c, b.children[i]); }); };
  pair(rig.root, root);
  const r = { root };
  for (const [k, v] of Object.entries(rig)) {
    if (k === 'root') continue;
    if (v?.isObject3D) r[k] = map.get(v) || null;
    else if (Array.isArray(v) && v.some((o) => o?.isObject3D)) r[k] = v.map((o) => map.get(o)).filter(Boolean);
    else if (v === null || (typeof v !== 'object' && typeof v !== 'function')) r[k] = v;
  }
  return r;
}
// where Charon rows: out from the boat along the deepest open water, never up onto the grass. Sampled from the water
// itself (depth = surface - ground), so it holds whatever size the world is. Points 1 unit apart.
function ferryRoute(g, ST, len = 40) {
  const W = g.world, R = ST.river, p0 = { x: ST.boat.x, z: ST.boat.z }, h0 = ST.refs.ferry?.rotation.y ?? R.along;
  const d0 = off(R.rp, R.n, R.edge + .5), d1 = off(d0, R.n + Math.PI, 7), dx = d1.x - d0.x, dz = d1.z - d0.z;
  const nearDock = (q) => { const t = Math.max(0, Math.min(1, ((q.x - d0.x) * dx + (q.z - d0.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(q.x - d0.x - dx * t, q.z - d0.z - dz * t) < 2.4; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (const min of [.6, .35, .15]) {
    const deep = (q) => W.depthAt(q.x, q.z) > min && !nearDock(q);
    const run = (p, a, max) => { let d = 0; while (d < max && deep(off(p, a, d + .5))) d += .5; return d; };
    // set off along the longest stretch of open water (turning as little as needed)
    let a = h0, best = -Infinity;
    for (let i = 0; i < 48; i++) { const c = h0 + i / 48 * TAU, s = run(p0, c, 30) - Math.abs(wrap(c - h0)) * .5; if (s > best) { best = s; a = c; } }
    const pts = [p0]; let p = p0;
    for (let n = 0; n < len; n++) {
      // steer toward the most open water ahead, then nudge toward the middle of the channel
      let ba = a, bs = -Infinity;
      for (let j = -5; j <= 5; j++) { const c = a + j * .14, s = run(p, c, 10) - Math.abs(j) * .25; if (s > bs) { bs = s; ba = c; } }
      const l = run(p, ba + Math.PI / 2, 8), r = run(p, ba - Math.PI / 2, 8);
      a = ba + Math.max(-.08, Math.min(.08, (l - r) * .025));
      if (run(p, a, 1.5) < 1.5) break;
      p = off(p, a, 1); pts.push(p);
    }
    // smooth out the steering wobble, keeping any smoothed point that would leave the deep water where it was
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < pts.length - 1; i++) {
      const q = { x: (pts[i - 1].x + pts[i].x * 2 + pts[i + 1].x) / 4, z: (pts[i - 1].z + pts[i].z * 2 + pts[i + 1].z) / 4 };
      if (deep(q)) pts[i] = q;
    }
    if (pts.length > 6) return pts;
  }
  return [p0, off(p0, R.n + Math.PI, 3)];
}
// Hades' blow splits the floor where it lands (hadesTrial): black cracks running out from the strike with his purple
// fire glowing down in them, the slabs round it heaved up and tipped, chips of stone thrown about. It stays a good
// while, then sinks away.
function crackFloor(g, x, z, a) {
  const W = g.world, grp = new THREE.Group(), rn = Math.random, at = (px, pz, h) => W.ground(px, pz) + h; (W.realm?.root || g.scene).add(grp);
  box(grp, 1.2, .04, 1.2, '#060508', x, at(x, z, .008), z).rotation.y = rn() * 3;
  for (let i = 0; i < 7; i++) { // slabs round the pit, their inner edges driven down
    const b = (i + rn() * .4) / 7 * Math.PI * 2, r = .8 + rn() * .3, px = x + Math.sin(b) * r, pz = z + Math.cos(b) * r;
    const sl = box(grp, .5 + rn() * .3, .13, .42 + rn() * .2, rn() < .5 ? '#2a2630' : '#353039', px, at(px, pz, .07), pz);
    sl.rotation.set(0, b, 0); sl.rotateX(-(.22 + rn() * .3));
  }
  for (let i = 0; i < 9; i++) {
    let b = a + (i + (rn() - .5) * .5) / 9 * Math.PI * 2, px = x + Math.sin(b) * .5, pz = z + Math.cos(b) * .5, w = .17;
    for (let k = 0, n = 3 + (rn() * 3 | 0); k < n; k++) {
      const l = .45 + rn() * .5, mx = px + Math.sin(b) * l / 2, mz = pz + Math.cos(b) * l / 2;
      box(grp, w, .035, l + .05, '#060508', mx, at(mx, mz, .006), mz).rotation.y = b;
      if (k < 2) box(grp, w * .35, .04, l, '#a070ff', mx, at(mx, mz, .008), mz, { basic: true, noShadow: true }).rotation.y = b;
      if (rn() < .35) { const c = b + (rn() < .5 ? -1 : 1) * (.6 + rn() * .5), q = l * .6; box(grp, w * .6, .035, q, '#060508', px + Math.sin(c) * q / 2, at(px, pz, .006), pz + Math.cos(c) * q / 2).rotation.y = c; }
      px += Math.sin(b) * l; pz += Math.cos(b) * l; b += (rn() - .5) * .9; w *= .72;
    }
  }
  for (let i = 0; i < 14; i++) {
    const b = rn() * 6.28, r = .7 + rn() * 2.2, px = x + Math.sin(b) * r, pz = z + Math.cos(b) * r, q = .07 + rn() * .12;
    box(grp, q, q * .7, q * 1.2, rn() < .5 ? '#3a3640' : '#26222c', px, at(px, pz, q * .3), pz).rotation.set(rn() * 3, rn() * 3, rn() * 3);
  }
  let t = 0;
  g.updaters.push({ fn: (dt) => { t += dt; if (t > 16) grp.position.y = -(t - 16) * .16; if (t > 18) { grp.removeFromParent(); return false; } return true; } });
  return grp;
}

async function ferryRide(S, g, ST, o = {}) {
  const boat = ST.refs.ferry, ch = ST.refs.charon, R = ST.river, W = g.world;
  if (!boat) return { end: () => g.fade(1, 1) };
  await g.fade(1, .5);
  const p0 = boat.position.clone(), r0 = boat.rotation.y;
  // coming back, the same route runs the other way and ends at the landing
  const route = o.back ? ferryRoute(g, ST).reverse() : ferryRoute(g, ST), total = route.length - 1;
  const at = (s, o) => {
    const i = Math.max(0, Math.min(total - 1, Math.floor(s))), a = route[i], b = route[Math.min(total, i + 1)], f = Math.max(0, Math.min(1, s - i));
    o.x = a.x + (b.x - a.x) * f; o.z = a.z + (b.z - a.z) * f; return o;
  };
  // the side shot watches from her weapon side (boat-local +x), and she turns three-quarters toward it
  const side = 1;
  const pr = g.player.rig, v = cloneRig(pr); pr.root.visible = false;
  v.root.visible = true; v.root.position.set(0, .28, 1.05); v.root.rotation.set(0, side * .8, 0); boat.add(v.root); ST.refs.rideV = v;
  const style = g.player.anim?.style || pr.style;
  // Philon stays on the bank and waves her off
  const ph = g.npcs.philon, tick0 = ph?.rig.tick, bank = ph ? { x: ph.pos.x, z: ph.pos.z } : off(R.rp, R.n, R.edge + 4);
  let t = 0, s = 0, yaw = o.back && total > 1 ? angOf(route[0], route[1]) : r0, camYaw = null, live = true, waveK = 0;
  if (ph) ph.rig.tick = (r, dt, st) => { tick0?.(r, dt, st); poseWave(r, 'L', t, waveK); };
  const oar = ch?.oar, q0 = oar?.quaternion.clone(), qa = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0);
  const pos = { x: p0.x, z: p0.z }, ahead = { x: 0, z: 0 }, bankY = W.ground(bank.x, bank.z);
  g.updaters.push({ fn: (dt) => {
    if (!live) return false;
    t += dt;
    // pull away gently, glide, and drift to a stop if the water runs out before the scene does
    const sp = t < 1 ? 0 : Math.min(2, (t - 1) * 1.1, (total - s) * .5 + .02);
    s = Math.min(total, s + sp * dt);
    at(s, pos); at(s + 1.6, ahead);
    if (Math.hypot(ahead.x - pos.x, ahead.z - pos.z) > .2) { const want = angOf(pos, ahead); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (1 - Math.pow(t < 1.5 ? .3 : .5, dt)); }
    boat.position.x = pos.x; boat.position.z = pos.z; boat.rotation.y = yaw;
    // long slow strokes: the oar dips and sweeps back, Charon leans into each pull
    const pull = sp / 2, ph2 = t * 1.9;
    if (oar) { qa.setFromAxisAngle(ax, Math.sin(ph2) * .55 * Math.max(.25, pull)); oar.quaternion.copy(q0).multiply(qa); }
    if (ch) { ch.torso.rotation.x = .12 + Math.max(0, Math.sin(ph2)) * .22 * Math.max(.25, pull); animateRig(ch, dt, { moving: false }); }
    poseProud(v, t, style);
    v.root.rotation.y = side * .8 + Math.sin(t * .4) * .08;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), cx = Math.cos(yaw) * side, cz = -Math.sin(yaw) * side;
    if (sp > .3 && Math.sin(ph2) > .97 && Math.random() < .3) g.fx?.spawn(new THREE.Vector3(pos.x - fx * 2 + cx * .9, boat.position.y + .2, pos.z - fz * 2 + cz * .9), 4, { color: '#9fd08a', speed: 1, life: .6, gravity: 3, size: .06 });
    if (ph) { waveK = Math.min(1, Math.max(0, (t - .3) / .5)) * Math.min(1, Math.max(0, (7 - t) / .8)); S.face(ph, pos); }
    g.cam.mode = 'manual'; g.cam.locked = false;
    const by = boat.position.y;
    if (ph && t < 3.4) {
      // first over Philon's shoulder as the boat pulls away from the landing
      const back = angOf(pos, bank), c = off(off(bank, back, 3.6), back + Math.PI / 2 * side, 1.3);
      g.cam.k = 3; g.cam.tPos.set(c.x, bankY + 3.1, c.z); g.cam.tLook.set(pos.x, by + .9, pos.z);
    } else {
      // then a slow side shot that drifts along with the boat (a clean cut into it, never a swoop through the boat)
      const cut = camYaw == null;
      camYaw = cut ? yaw : camYaw + Math.atan2(Math.sin(yaw - camYaw), Math.cos(yaw - camYaw)) * (1 - Math.pow(.4, dt));
      const sx = Math.sin(camYaw), sz = Math.cos(camYaw), lx = Math.cos(camYaw) * side, lz = -Math.sin(camYaw) * side;
      g.cam.k = 1.3; g.cam.tPos.set(pos.x + lx * 11 + sx * 2.5, by + 6.8, pos.z + lz * 11 + sz * 2.5); g.cam.tLook.set(pos.x + sx * .8, by - 1.6, pos.z + sz * .8);
      if (cut) { g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true; }
    }
  } });
  await S.wait(.05); g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true;
  await g.fade(0, .9);
  return {
    end: async () => {
      await S.until(() => t > (o.back ? Math.max(9, total / 1.6) : 9));
      await g.fade(1, 1.3);
      live = false;
      boat.position.copy(p0); boat.rotation.y = r0;
      v.root.removeFromParent(); pr.root.visible = true; ST.refs.rideV = null;
      if (oar) oar.quaternion.copy(q0);
      if (ch) ch.torso.rotation.x = 0;
      if (ph) ph.rig.tick = tick0;
      S.camFollow(3);
    },
  };
}
// Philon sees V off at the landing: a few words, a hand on her shoulder, and he stays behind on the bank
async function farewell(S, g, ST) {
  const ph = g.npcs.philon, p = g.player, W = g.world; if (!ph) return;
  S.face(p, ST.boat);
  const fa = p.facing, sides = [off(p.pos, fa + Math.PI / 2, 1.15), off(p.pos, fa - Math.PI / 2, 1.15)];
  const score = (q) => -W.depthAt(q.x, q.z) * 10 - Math.hypot(q.x - ph.pos.x, q.z - ph.pos.z) * .1;
  const spot = score(sides[0]) >= score(sides[1]) ? sides[0] : sides[1];
  // a two-shot from the landward side, swung a little behind Philon so V's face reads
  const mid = { x: (p.pos.x + spot.x) / 2, z: (p.pos.z + spot.z) / 2 }, gy = W.ground(mid.x, mid.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let perp = angOf(p.pos, spot) + Math.PI / 2; if (Math.cos(wrap(perp - fa - Math.PI)) < 0) perp += Math.PI;
  const camA = perp + .22 * Math.sign(wrap(angOf(mid, spot) - perp) || 1), cam = off(mid, camA, 6.6);
  S.camTo(V3(cam.x, gy + 2.5, cam.z), V3(mid.x, gy + .75, mid.z), 2);
  if (Math.hypot(ph.pos.x - spot.x, ph.pos.z - spot.z) > .3) await S.walk(ph, spot, 2.2);
  S.face(ph, p.pos); S.face(p, ph.pos);
  await S.talk([
    ['philon', L('אז זהו. מכאן זה את, הסירה והמשיט.', "So this is it. From here it's you, the boat and the ferryman.")],
    ['V', L('ואתה? תסתדר פה לבד?', "And you? You'll be okay here alone?")],
  ]);
  // a hand on her shoulder
  const tick0 = ph.rig.tick, tgt = V3(), arms = [p.rig.armL, p.rig.armR];
  const near = arms.map((a) => a.getWorldPosition(V3())).reduce((b, w, i, all) => (Math.hypot(w.x - ph.pos.x, w.z - ph.pos.z) < Math.hypot(all[b].x - ph.pos.x, all[b].z - ph.pos.z) ? i : b), 0);
  let hk = 0, want = 1;
  ph.rig.tick = (r, dt, st) => { tick0?.(r, dt, st); hk += (want - hk) * Math.min(1, dt * 5); arms[near].getWorldPosition(tgt); tgt.y += .06; poseReach(r, 'L', tgt, hk); };
  await S.wait(.4);
  await S.talk([
    ['philon', L('ראיתי אותך נלחמת. אני דואג רק למי שיעמוד בדרכך.', "I've seen you fight. I only worry for whoever stands in your way.")],
    ['V', L('תשמור לי על הגדה, זקן.', 'Keep the bank warm for me, old man.')],
  ]);
  want = 0;
  await S.wait(.5);
  ph.rig.tick = tick0;
  S.face(p, ST.boat);
  await S.walk(p, off(p.pos, angOf(p.pos, ST.boat), 1), 1.8);
}

const place = (o, p, y, ry = 0) => { o.position.set(p.x, y, p.z); o.rotation.y = ry; return o; };
function lantern(parent, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  box(g, .14, 2.1, .14, '#6a4a30', 0, 1.05, 0);
  box(g, .55, .08, .08, '#6a4a30', .22, 2.05, 0);
  const lamp = new THREE.Group(); lamp.position.set(.45, 1.78, 0); g.add(lamp);
  box(lamp, .28, .05, .28, '#3a3036', 0, .2, 0); box(lamp, .28, .05, .28, '#3a3036', 0, -.15, 0);
  for (const [dx, dz] of [[-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]]) box(lamp, .03, .34, .03, '#3a3036', dx, .03, dz);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(.2, .28, .2), new THREE.MeshToonMaterial({ color: '#5c5048' })); glass.position.y = .03; lamp.add(glass);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.07, .22, 5), new THREE.MeshBasicMaterial({ color: '#ffb84a' })); flame.position.y = .05; flame.visible = false; lamp.add(flame);
  return { g, lamp, glass, flame };
}
function setLantern(l, on) {
  l.flame.visible = on;
  l.glass.material = on ? new THREE.MeshBasicMaterial({ color: '#ffd77a' }) : new THREE.MeshToonMaterial({ color: '#5c5048' });
}
function worldOf(o) { const v = V3(); o.updateWorldMatrix(true, false); return o.getWorldPosition(v); }

// a piece of washing on the line: hangs from two pegs, its face along the line (local z), swaying across it
function garment(par, kind) {
  const gr = new THREE.Group(); par.add(gr);
  for (const z of [-.2, .2]) box(gr, .05, .1, .04, '#8a6a44', 0, -.02, z);
  if (kind === 0) { // Rain's shirt: cream, a sea-blue hem, short sleeves out to the sides
    box(gr, .03, .62, .6, '#e8dfc8', 0, -.36, 0); box(gr, .035, .07, .6, '#2f6f9a', 0, -.64, 0);
    for (const z of [-.38, .38]) box(gr, .03, .2, .2, '#e8dfc8', 0, -.13, z);
  } else if (kind === 1) { // her dress, long and plum
    box(gr, .03, .36, .44, '#6a3a6e', 0, -.22, 0); box(gr, .03, .66, .62, '#6a3a6e', 0, -.72, 0); box(gr, .035, .05, .62, '#d8b060', 0, -1.03, 0);
  } else { // a striped towel
    box(gr, .03, .56, .52, '#f2ece0', 0, -.3, 0); for (const y of [-.12, -.48]) box(gr, .035, .05, .52, '#2f6f9a', 0, y, 0);
  }
  return gr;
}
function buildHome(g, S) {
  const W = g.world, root = new THREE.Group(), cols = [], lamps = [], F = S.sea, yd = S.yd;
  const add = (p, at, ry) => { const y = W.ground(at.x, at.z); place(p.root, at, y, ry); root.add(p.root); cols.push(...P.collidersToWorld(p)); return p; };
  const grp = (at, ry = F, to = root) => { const o = new THREE.Group(); place(o, at, W.ground(at.x, at.z), ry); to.add(o); return o; };
  const stat = new THREE.Group(); root.add(stat); // round 33: the yard's walls, baked into one painted mesh below
  // their town house (a seed whose door sits left of centre, so the washing line has the right half of the yard)
  let house = null;
  for (const seed of [3, 1, 2, 4, 5, 6, 7, 8]) { house = P.makeTownhouse(0, seed, undefined, { roofed: true }); if (house.door.position.x < 0) break; }
  add(house, S.house, F);
  S.refs.door = worldOf(house.door);
  // the neighbours either side: a narrow house, and a little shop with an awning
  add(P.makeTownhouse(1, 5), yd(-8.7, -2.6), F);
  add(P.makeTownhouse(3, 2), yd(8.9, -2.6), F);
  // the courtyard's low stone walls, the gate in the front wall toward the lane
  const ST0 = '#cfc2a2', CAP = '#e2dac4';
  const wall = (u0, f0, u1, f1, h = 1.1) => {
    const a = yd(u0, f0), b = yd(u1, f1), m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, len = Math.hypot(b.x - a.x, b.z - a.z), ry = angOf(a, b), o = grp(m, ry, stat);
    box(o, .36, h, len + .36, ST0, 0, h / 2 - .15, 0); box(o, .46, .1, len + .46, CAP, 0, h - .1, 0);
    cols.push({ type: 'box', x: m.x, z: m.z, hw: .25, hd: len / 2 + .2, rot: -ry }); // (a collider turns the other way to a mesh: collide.js)
  };
  wall(-5, -2.9, -5, 4.6); wall(5, -2.9, 5, 4.6); wall(-5, 4.6, -1.15, 4.6); wall(1.15, 4.6, 5, 4.6);
  for (const u of [-1.15, 1.15]) { const o = grp(yd(u, 4.6), F, stat); box(o, .5, 1.6, .5, ST0, 0, .65, 0); box(o, .6, .1, .6, CAP, 0, 1.45, 0); }
  P.bake(stat);
  { const o = grp(yd(1.05, 4.45), F - 1.9); box(o, .9, .95, .07, '#7a5a3a', -.45, .6, 0); for (const y of [.3, .9]) box(o, .9, .08, .1, '#5a3e26', -.45, y, 0); } // the gate, standing open
  // a potted olive in the corner, pots by the door
  { const o = grp(yd(-4.1, 3.7)); tcyl(o, .32, .24, .45, '#b0643a', 0, .22, 0, 8); tcyl(o, .06, .09, 1.3, '#6a5440', 0, 1, 0, 5); for (let k = 0; k < 4; k++) ball(o, .5 - k * .06, k % 2 ? '#7d9a5c' : '#66844a', (k % 2 - .5) * .4, 1.65 + k * .18, ((k >> 1) - .5) * .3, 0).scale.y = .75; cols.push({ type: 'circle', x: o.position.x, z: o.position.z, r: .4 }); }
  // Rain's net rack along the left wall
  const rack = grp(yd(-4.3, 1.2), F + Math.PI / 2);
  for (const sx of [-1.1, 1.1]) box(rack, .12, 1.6, .12, '#6a4a30', sx, .8, 0);
  box(rack, 2.4, .08, .08, '#6a4a30', 0, 1.55, 0);
  const net = box(rack, 2.1, 1.2, .04, '#7a8a8a', 0, .92, 0); net.material = mat('#7f8f8c');
  cols.push({ type: 'box', x: rack.position.x, z: rack.position.z, hw: 1.2, hd: .2, rot: -rack.rotation.y });
  // the washing line down the right of the yard; what V has hung stays hung (g.flags.story_wash)
  const [l0, l1] = S.line, lineY = W.ground(l0.x, l0.z) + 1.92, len = Math.hypot(l1.x - l0.x, l1.z - l0.z);
  for (const q of S.line) { const o = grp(q); box(o, .1, 2.05, .1, '#6a4a30', 0, 1.02, 0); box(o, .5, .07, .07, '#6a4a30', 0, 1.95, 0); cols.push({ type: 'circle', x: q.x, z: q.z, r: .05 }); } // (the .1 m pole itself: her own .45 m body keeps her off it)
  { const o = grp({ x: (l0.x + l1.x) / 2, z: (l0.z + l1.z) / 2 }); o.position.y = lineY; box(o, .02, .02, len, '#d8cfb4', 0, 0, 0); }
  const hung = g.flags.story_wash || 0;
  S.refs.wash = S.pegs.map((q, i) => { const o = grp(q); o.position.y = lineY; const gm = garment(o, i); gm.visible = !!(hung & (1 << i)); return gm; });
  // the basket of wet washing, emptied piece by piece
  { const o = grp(S.basket); tcyl(o, .34, .26, .34, '#b08a50', 0, .17, 0, 9); const rim = new THREE.Mesh(new THREE.TorusGeometry(.34, .03, 4, 12), mat('#8a6a3a')); rim.rotation.x = Math.PI / 2; rim.position.y = .34; o.add(rim);
    S.refs.basket = ['#e8dfc8', '#6a3a6e', '#f2ece0'].map((c, i) => { const b = box(o, .34 - i * .04, .08, .28 - i * .03, c, (i - 1) * .05, .36 + i * .07, (1 - i) * .04); b.visible = !(hung & (1 << i)); return b; });
    cols.push({ type: 'circle', x: o.position.x, z: o.position.z, r: .2 }); } // round 22 (Roy: "by the laundry rack you can't pass, and nothing is there"): with the post at .15 this and her .45 m body closed the 1.2 m between the basket and the line's back post
  // the three lanterns of the yard
  const lit = g.flags.story_lamps || 0;
  S.refs.lanterns = S.lamps.map((p, i) => {
    const l = lantern(root, p.x, W.ground(p.x, p.z), p.z); l.g.rotation.y = angOf(p, S.home) + Math.PI / 2;
    cols.push({ type: 'circle', x: p.x, z: p.z, r: .25 });
    l.light = { x: 0, y: 0, z: 0, color: '#ffb35a', r: 14, i: 2.6 };
    const w = worldOf(l.flame); Object.assign(l.light, { x: w.x, y: w.y, z: w.z });
    if (lit & (1 << i)) { setLantern(l, true); lamps.push(l.light); l.on = true; }
    return l;
  });
  return {
    root, colliders: cols, lamps,
    update: (dt, tt) => {
      for (const l of S.refs.lanterns || []) if (l.on) { l.flame.scale.y = 1 + Math.sin(tt * 13 + l.g.position.x) * .15; }
      if (!S.refs.washStill) (S.refs.wash || []).forEach((w, i) => { w.rotation.z = Math.sin(tt * 1.7 + i * 1.3) * .12 + Math.sin(tt * 4.1 + i) * .03; }); // the evening breeze (it stops when the world does)
    },
    dispose: () => { for (const l of S.refs.lanterns || []) if (l.extra) g.world.sky.removeLamp(l.light); S.refs.lanterns = S.refs.wash = S.refs.basket = S.refs.door = null; },
  };
}

function buildTemple(g, S) {
  const W = g.world, root = new THREE.Group(), y0 = S.templeH - .02;
  place(root, S.temple, y0, S.templeFace);
  const M = '#e8e1d0', M2 = '#d9d0bc', M3 = '#c6bca6';
  box(root, 13.4, .14, 19.4, M3, 0, .07, 0); box(root, 12.6, .14, 18.6, M2, 0, .21, 0); box(root, 11.8, .14, 17.8, M, 0, .35, 0);
  const local = [];
  const xs = [-5, -1.67, 1.67, 5], zs = [-8, -4.8, -1.6, 1.6, 4.8, 8];
  for (const x of xs) for (const z of zs) {
    if (Math.abs(x) < 5 && Math.abs(z) < 8) continue;
    box(root, .95, .14, .95, M2, x, .49, z);
    tcyl(root, .36, .42, 4.5, M, x, .56 + 2.25, z, 10);
    box(root, .95, .22, .95, M2, x, 5.17, z);
    local.push({ type: 'circle', x, z, r: .5 });
  }
  for (const z of [-8, 8]) box(root, 11.2, .5, .75, M2, 0, 5.53, z);
  for (const x of [-5, 5]) box(root, .75, .5, 16.6, M2, x, 5.53, 0);
  for (const z of [-8, 8]) for (let i = 0; i < 9; i++) box(root, .5, .32, .8, i % 2 ? M3 : M, -4.4 + i * 1.1, 5.94, z);
  if (P.WORLDLOOK.on) { // worldlook5 (Roy 19.11 "all buildings need to look much better"): the same temple, its order finished:
    // echinus capitals and torus bases, the frieze down the flanks too, a cornice over the frieze, a nosing on each step's front
    for (const x of xs) for (const z of zs) { if (Math.abs(x) < 5 && Math.abs(z) < 8) continue; tcyl(root, .52, .38, .18, M, x, 4.97, z, 10); tcyl(root, .47, .47, .1, M3, x, .61, z, 10); }
    for (const x of [-5, 5]) for (let i = 0; i < 15; i++) box(root, .8, .32, .5, i % 2 ? M3 : M, x, 5.94, -7.7 + i * 1.1);
    for (const z of [-8, 8]) box(root, 11.9, .16, 1.05, M, 0, 6.18, z);
    for (const x of [-5, 5]) box(root, 1.05, .16, 15, M, x, 6.18, 0);
    for (const [w, d, y] of [[13.4, 19.4, .14], [12.6, 18.6, .28], [11.8, 17.8, .42]]) for (const e of [-1, 1]) box(root, w + .04, .05, .08, '#f2ecdf', 0, y - .025, e * (d / 2 - .02));
  }
  // the cella's back wall and the faceless goddess
  box(root, 7.2, 3.6, .5, M2, 0, 2.15, -6.4); local.push({ type: 'box', x: 0, z: -6.4, hw: 3.6, hd: .3, rot: 0 });
  box(root, 2.2, 1, 1.6, M3, 0, .85, -5); local.push({ type: 'box', x: 0, z: -5, hw: 1.15, hd: .85, rot: 0 });
  const ath = makeStatue(M, true); ath.root.scale.setScalar(2.1); ath.root.position.set(0, 1.35, -5); ath.armR.rotation.x = -2.6; ath.armL.rotation.x = -.5; root.add(ath.root);
  tcyl(ath.handR, .04, .04, 3.2, '#b8ad98', 0, 0, 0, 6);
  // the altar and the avenue of faceless statues down to the road
  box(root, 1.6, .9, 1, M3, 0, .45, 14); local.push({ type: 'box', x: 0, z: 14, hw: .85, hd: .55, rot: 0 });
  tcyl(root, .45, .3, .25, '#8a6a3a', 0, 1.02, 14, 8);
  let s = 0;
  for (const z of AVENUE) for (const x of [-3.6, 3.6]) {
    const q = off(off(S.temple, S.templeFace, z), S.templeFace + Math.PI / 2, x), gy = W.ground(q.x, q.z) - y0;
    box(root, 1.1, .8, 1.1, M3, x, gy + .4, z); local.push({ type: 'box', x, z, hw: .6, hd: .6, rot: 0 });
    const st = makeStatue('#d8d1c2', true); st.root.position.set(x, gy + .8, z); st.root.rotation.y = x < 0 ? Math.PI / 2 - .3 : -Math.PI / 2 + .3;
    st.armR.rotation.x = -[.4, 1.2, 2.4, .9][s % 4]; st.armL.rotation.x = -[1.4, .3, .6, 2][s % 4]; s++;
    root.add(st.root);
  }
  buildGarden(g, S, root, y0, local);
  P.bake(root); // round 33: one painted mesh (worldpal.js marble, fluted columns, dentils on the entablature)
  return { root, colliders: P.collidersToWorld({ colliders: local }, root) };
}
// The priestess's garden in front of Athena's temple (temple-local: x across, z out from the front; the steps end at
// z 9.7, the altar stands at z 14): curbed beds of anemones and irises either side of the walk to the altar, pots of
// flowers, laurel and myrtle, pots on the top step, garlands between the front columns, petals on the steps, and the
// bronze basin she fills her jug from. `water` is where she stands to water what (ch1): [stand x, z, plant x, z, plant top].
const GARDEN = {
  beds: [[-3.1, 11.5], [3.1, 11.5]],
  pots: [[-2.3, 13.6, 1, 0], [2.3, 13.6, 1, 0], [-5.4, 10.4, 1.5, 1], [5.4, 10.4, 1.5, 1], [-3.35, 8.5, .75, 0, .42], [3.35, 8.5, .75, 0, .42], [-1.35, 14.75, .8, 2], [1.35, 14.75, .8, 2]],
  basin: [2.9, 15.6],
  water: [[-1.15, 11.25, -2.15, 11.3, .32], [1.65, 12.85, 2.3, 13.6, .95], [1.15, 11.75, 2.15, 11.7, .32], [-1.65, 12.85, -2.3, 13.6, .95]],
};
function buildGarden(g, S, root, y0, local) {
  const W = g.world, gar = new THREE.Group(); root.add(gar);
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const lg = (x, z) => { const q = off(off(S.temple, S.templeFace, z), S.templeFace + Math.PI / 2, x); return W.ground(q.x, q.z) - y0; };
  const CURB = '#c6bca6', SOIL = '#4a3424', LEAF = '#4f7a34', LEAF2 = '#3e6a2a', TERRA = '#b0643a', TERRA2 = '#9a5230', BAND = '#2a1a14';
  const BLOOM = ['#d8344a', '#f2ece0', '#e8b83a', '#8a4ac8', '#f07ab0', '#d8344a'];
  const flower = (x, y, z, s, col) => { ball(gar, .07 * s, LEAF, x, y + .06 * s, z, 0).scale.set(1, 1.6, 1); ball(gar, .05 * s, col, x, y + .17 * s, z, 0); };
  for (const [x, z] of GARDEN.beds) {
    const y = lg(x, z);
    for (const dz of [-.85, .85]) box(gar, 2.7, .2, .14, CURB, x, y + .1, z + dz);
    for (const dx of [-1.28, 1.28]) box(gar, .14, .2, 1.56, CURB, x + dx, y + .1, z);
    box(gar, 2.42, .14, 1.56, SOIL, x, y + .07, z);
    for (let i = 0; i < 27; i++) flower(x - 1.08 + (i % 9) * .27 + (rnd() - .5) * .1, y + .14, z - .55 + Math.floor(i / 9) * .55 + (rnd() - .5) * .12, .9 + rnd() * .5, BLOOM[Math.floor(rnd() * BLOOM.length)]);
    local.push({ type: 'box', x, z, hw: 1.38, hd: .93, rot: 0 });
  }
  for (const [x, z, s, kind, yy] of GARDEN.pots) {
    const y = yy ?? lg(x, z);
    tcyl(gar, .2 * s, .13 * s, .42 * s, TERRA, x, y + .21 * s, z, 9); tcyl(gar, .16 * s, .2 * s, .16 * s, TERRA, x, y + .5 * s, z, 9);
    tcyl(gar, .205 * s, .205 * s, .06 * s, BAND, x, y + .36 * s, z, 9); tcyl(gar, .19 * s, .16 * s, .06 * s, TERRA2, x, y + .6 * s, z, 9);
    tcyl(gar, .16 * s, .16 * s, .02, SOIL, x, y + .62 * s, z, 8);
    if (kind === 0) { // a cushion of leaves, flowers all over it
      ball(gar, .2 * s, LEAF, x, y + .7 * s, z, 1).scale.set(1, .55, 1);
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + rnd(), r = .13 * s * (.4 + rnd() * .6); ball(gar, .045 * s + .012, BLOOM[(i + Math.floor(rnd() * 3)) % BLOOM.length], x + Math.sin(a) * r, y + .78 * s, z + Math.cos(a) * r, 0); }
    } else if (kind === 1) { // a young laurel, clipped round
      tcyl(gar, .025 * s, .035 * s, .5 * s, '#6a4a2a', x, y + .85 * s, z, 5);
      for (let i = 0; i < 4; i++) ball(gar, (.24 - i * .03) * s, i % 2 ? LEAF2 : LEAF, x + (i % 2 - .5) * .12 * s, y + (1.05 + i * .12) * s, z + ((i >> 1) - .5) * .1 * s, 1).scale.y = .85;
    } else { // myrtle: a loose spray, small white flowers
      for (let i = 0; i < 5; i++) { const a = i * 1.3; ball(gar, .12 * s, i % 2 ? LEAF2 : LEAF, x + Math.sin(a) * .09 * s, y + (.75 + i * .07) * s, z + Math.cos(a) * .09 * s, 0); }
      for (let i = 0; i < 6; i++) { const a = i * 2.1; ball(gar, .035, '#f6f2e6', x + Math.sin(a) * .13 * s, y + (.85 + (i % 3) * .1) * s, z + Math.cos(a) * .13 * s, 0); }
    }
    local.push({ type: 'circle', x, z, r: .23 * s });
  }
  { // the bronze basin on its stem, water in it
    const [x, z] = GARDEN.basin, y = lg(x, z);
    tcyl(gar, .2, .26, .1, '#8a6a3a', x, y + .05, z, 8); tcyl(gar, .07, .1, .75, '#9a7838', x, y + .45, z, 7);
    tcyl(gar, .42, .2, .16, '#a8843e', x, y + .9, z, 10); tcyl(gar, .37, .37, .02, '#6aa6c4', x, y + .97, z, 10);
    local.push({ type: 'circle', x, z, r: .42 });
  }
  // garlands of flowers and leaves swung between the front columns, over the way in
  for (const [a, b] of [[-5, -1.67], [-1.67, 1.67], [1.67, 5]]) for (let i = 1; i < 16; i++) {
    const t = i / 16, x = a + (b - a) * t, y = 4.35 - Math.sin(t * Math.PI) * .6;
    ball(gar, i % 2 ? .1 : .08, i % 3 === 0 ? BLOOM[(i / 3 + (a > 0 ? 2 : 0)) % 5] : i % 2 ? LEAF : LEAF2, x, y, 8.42, 0);
  }
  // petals blown down the steps
  for (let i = 0; i < 18; i++) { const z = 8.4 + rnd() * 1.25, y = z > 9.3 ? .145 : z > 8.9 ? .285 : .425; box(gar, .06, .012, .045, BLOOM[i % 5], (rnd() - .5) * 7, y, z).rotation.y = rnd() * 3; }
  P.bake(gar);
}
// the priestess at her flowers when V comes up the avenue (ch1): she walks from bed to pot with a painted water jug and
// tips it over each one, a thin stream running into the soil. stop(): she finishes the pour she is in and goes no further;
// setDown(): the jug goes down at her feet; dispose() clears it away. GARDEN points are temple-local.
function waterGarden(S, g, ST, pr) {
  const W = g.world, r = pr.rig, wq = (x, z) => off(off(ST.temple, ST.templeFace, z), ST.templeFace + Math.PI / 2, x);
  if (r.bowl) r.bowl.visible = false; if (r.branch) r.branch.visible = false;
  const jug = new THREE.Group(); jug.rotation.order = 'YXZ'; g.scene.add(jug);
  // a black-banded hydria held by its back handle: the body hangs below her hand, the lip forward
  tcyl(jug, .1, .12, .2, '#b0643a', 0, -.17, .06, 9); ball(jug, .115, '#b0643a', 0, -.07, .06, 1).scale.y = .6;
  tcyl(jug, .125, .125, .04, '#2a1a14', 0, -.14, .06, 9); tcyl(jug, .045, .055, .08, '#b0643a', 0, .01, .06, 7);
  tcyl(jug, .065, .045, .025, '#9a5230', 0, .055, .06, 7); box(jug, .03, .15, .03, '#9a5230', 0, -.05, -.05);
  const lip = V3(0, .06, .12), tmp = V3();
  let on = true, k = 0, tilt = 0, aim = null, down = false;
  const tick0 = r.tick;
  r.noTurn = true; // her back stays to the talk until she has finished with the plant
  r.tick = (rr, dt, st) => {
    tick0?.(rr, dt, st);
    k += ((aim ? 1 : 0) - k) * Math.min(1, dt * 4);
    if (k > .01 && aim) poseReach(rr, 'R', aim, k, { crouch: aim.y - pr.pos.y < 1.05 ? .14 * k : 0 });
    if (!down) { rr.handR.getWorldPosition(jug.position); jug.rotation.set(tilt, rr.root.rotation.y, 0); }
  };
  const step = (to) => new Promise((res) => S.every((dt) => { // a slow, careful walk between the plants (it stops when V calls)
    const d = Math.hypot(to.x - pr.pos.x, to.z - pr.pos.z);
    if (d < .08 || !on) { pr.anim.moving = false; res(); return false; }
    const a = Math.atan2(to.x - pr.pos.x, to.z - pr.pos.z), s = Math.min(d, .85 * dt);
    pr.pos.x += Math.sin(a) * s; pr.pos.z += Math.cos(a) * s; pr.pos.y = W.ground(pr.pos.x, pr.pos.z);
    r.root.rotation.y = pr.facing = a; pr.anim.moving = true; pr.anim.speed = .2; return true;
  }));
  const run = (async () => {
    for (let i = 0; on; i = (i + 1) % GARDEN.water.length) {
      const [sx, sz, tx, tz, th] = GARDEN.water[i], at = wq(sx, sz), tp = wq(tx, tz);
      await step(at); if (!on) break;
      S.face(pr, tp);
      const hp = off(tp, angOf(tp, at), .26); aim = V3(hp.x, W.ground(tp.x, tp.z) + th + .42, hp.z);
      let t = 0;
      await new Promise((res) => S.every((dt) => { // arm up, tip, a long pour, tip back, arm down
        t += dt;
        tilt = t < .5 ? 0 : t < 1.1 ? (t - .5) / .6 * 1.15 : t < 3 ? 1.15 + Math.sin(t * 5) * .04 : Math.max(0, 1.15 * (1 - (t - 3) / .45));
        if (tilt > .8 && Math.hypot(g.player.pos.x - pr.pos.x, g.player.pos.z - pr.pos.z) < 50) {
          jug.localToWorld(tmp.copy(lip)); S.fx(tmp, 1, { colors: ['#a8dcff', '#e4f6ff'], speed: .25, life: .4, gravity: 10, size: .05 });
        }
        if (t >= 3.45) { aim = null; res(); return false; } return true;
      }));
      if (on) await S.wait(.8);
    }
  })();
  return {
    stop: () => { on = false; return run.then(() => S.wait(.35)).then(() => { r.noTurn = false; }); },
    setDown: () => { down = true; const q = off(pr.pos, r.root.rotation.y + 1.1, .45); jug.rotation.set(0, r.root.rotation.y, 0); jug.position.set(q.x, W.ground(q.x, q.z) + .27, q.z); },
    dispose: () => { jug.removeFromParent(); r.tick = tick0; r.noTurn = false; },
  };
}
// a side-on two-shot of a conversation, both of them in the middle of the frame left clear above the dialogue box
// (as main.js dialogCam frames them); `side`: a point on the side the camera should stand
function twoShot(S, g, a, b, k = 2, side) {
  const d0 = Math.hypot(b.x - a.x, b.z - a.z), d = Math.max(.5, d0), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, sp = side || g.cam.pos;
  // (all but on top of each other: stand them across the view from `side`, never a shot straight down)
  const s0 = angOf(sp, { x: mx, z: mz }) + Math.PI / 2, ux = d0 > .3 ? (b.x - a.x) / d0 : Math.sin(s0), uz = d0 > .3 ? (b.z - a.z) / d0 : Math.cos(s0);
  const gy = Math.max(g.world.ground(a.x, a.z), g.world.ground(b.x, b.z));
  let nx = -uz, nz = ux; if ((sp.x - mx) * nx + (sp.z - mz) * nz < 0) { nx = -nx; nz = -nz; }
  const back = 7 + d * .55, pos = V3(mx + nx * back, gy + 4.6 + d * .2, mz + nz * back), c = V3(mx, gy + .95, mz), dist = pos.distanceTo(c);
  c.y -= .32 * dist * Math.tan(15 * Math.PI / 180) / Math.cos(Math.asin((pos.y - c.y) / dist));
  S.camTo(pos, c, k);
}
// round 33 (CAMERA, Roy: "the Val and Roye talk at the start has that annoying camera rotation"): the prologue's yard is
// filmed from the side the game's own camera looks from (g.cam.yaw), only higher or lower as it needs to see the two of them
// over the walls and roofs (a small turn only if nothing else will do). So the glide down from the city, the talks and the
// play in between come in and pull back, and never swing round the yard. aim: the one talking, put near the middle
// (Roy: "whoever is speaking, in the middle of the screen"); the pair stays in the clear part above the dialogue box
function playSideShot(g, a, b, rigs, aim) {
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, gy = Math.max(g.world.ground(a.x, a.z), g.world.ground(b.x, b.z)), yaw = g.cam.yaw ?? Math.PI / 4;
  const D = 10.5 + Math.hypot(b.x - a.x, b.z - a.z) * .6, cy = gy + .95;
  let pos = null, pitch = .74;
  for (const [da, pt] of [[0, .74], [0, .86], [0, .98], [.22, .74], [-.22, .74], [.22, .9], [-.22, .9], [.45, .8], [-.45, .8], [0, 1.12]]) {
    const q = V3(mx + Math.sin(yaw + da) * Math.cos(pt) * D, cy + Math.sin(pt) * D, mz + Math.cos(yaw + da) * Math.cos(pt) * D);
    if (!pos) { pos = q; pitch = pt; }
    if (!g.shotClear || g.shotClear(rigs, q) === Infinity) { pos = q; pitch = pt; break; }
  }
  const w = aim ? .65 : 0, lx = mx + (aim ? (aim.x - mx) * w : 0), lz = mz + (aim ? (aim.z - mz) * w : 0);
  return { pos, look: V3(lx, cy - .32 * D * Math.tan(15 * Math.PI / 180) / Math.cos(pitch), lz) };
}
// a talk in that shot: each line aims at whoever says it (the camera eases across between them)
async function playSideTalk(S, g, a, b, rigs, lines, who) {
  for (const [w, line] of lines) {
    const sh = playSideShot(g, a, b, rigs, who[w]?.pos || who[w]);
    S.camTo(sh.pos, sh.look, 1.6);
    await S.say(w, line);
  }
}
// lines said on the move (Roy: while she can already walk on): the box types as usual but she keeps control, nothing skips
// a line (no click catcher; Space rolls instead of advancing) and each one moves on by itself after time enough to read it
async function walkTalk(S, g, lines) {
  const ui = g.ui, more = ui.dialog?.querySelector('.more'), catcher = document.getElementById('catcher');
  g.walkTalk = true; // main.js: no dialogue camera, nobody turns to face anybody
  try {
    for (const [who, line] of lines) {
      let closed = false; const said = ui.say(who, line).then(() => { closed = true; }), adv = ui._adv;
      ui._adv = null; catcher?.classList.add('hidden'); if (more) more.style.visibility = 'hidden';
      await S.until(() => closed || !ui.talking);
      await S.wait(1.4 + t(line).length * .05);
      if (!closed) adv();
      await said;
    }
  } finally { g.walkTalk = false; if (more) more.style.visibility = ''; }
}
// Two giants at war far off the road to the Acheron (c2_giants): giants.js finds their ground and keeps them there.
// Saves from before round 19 never kept where they stood: this is where she most likely was when she saw them.
function giantsWatch() {
  const ST = layout(), A = ST.atropos, B = ST.bank, q = { x: A.x + (B.x - A.x) * .4, z: A.z + (B.z - A.z) * .4 }, at = rpt(roadIdx(q));
  return { at, ahead: angOf(at, B) };
}

function buildCamp(g, S) {
  const W = g.world, root = new THREE.Group(), cols = [], lamps = [];
  const fire = P.makeCampfire(); place(fire.root, S.camp, W.ground(S.camp.x, S.camp.z), S.camp.face); root.add(fire.root); cols.push(...P.collidersToWorld(fire));
  const tq = off(S.camp, S.camp.face + Math.PI, 4.5), tent = P.makeTent(2); place(tent.root, tq, W.ground(tq.x, tq.z), S.camp.face); root.add(tent.root); cols.push(...P.collidersToWorld(tent));
  const lp = worldOf(fire.light); lamps.push({ x: lp.x, y: lp.y, z: lp.z, color: '#ff9a4a', r: 16, i: 3 });
  return { root, colliders: cols, lamps, update: (dt, tt) => fire.update?.(dt, tt) };
}
function buildRuins(g, S) {
  const W = g.world, root = new THREE.Group(), cols = [], a = rdir(S.road.ri) + Math.PI / 2;
  for (const [mk, d, seed] of [[P.makeRuinedColumns, 8, 4], [P.makeBrokenArch, -8, 2], [P.makeRuinedColumns, 15, 9]]) {
    const q = off(S.ruins, a, d), p = mk(seed); place(p.root, q, W.ground(q.x, q.z), a + (d > 0 ? 0 : Math.PI)); root.add(p.root); cols.push(...P.collidersToWorld(p));
  }
  return { root, colliders: cols };
}
function buildAtropos(g, S) {
  const W = g.world, root = new THREE.Group(), y = W.ground(S.atropos.x, S.atropos.z);
  place(root, S.atropos, y, S.atropos.face);
  box(root, 1.8, .55, 1.8, '#8f887a', 0, .27, 0); box(root, 2.4, .2, 2.4, '#7d7668', 0, .1, 0);
  // round 23 (Roy: "she holds just two rectangles, it isn't clear"): her own gilded shears raised in the right hand, the
  // spindle and its silver thread in the left, the thread running into the open blades (models.js makeStatue, fateShears)
  const at = makeStatue('#d7d2c6', false, { atropos: true }); at.root.position.y = .55; at.root.scale.setScalar(1.6); root.add(at.root);
  S.refs.atropos = at; g.speakers.atropos = at;
  return { root, colliders: P.collidersToWorld({ colliders: [{ type: 'box', x: 0, z: 0, hw: 1.2, hd: 1.2, rot: 0 }] }, root), dispose: () => { S.refs.atropos = null; } };
}
// a word with Charon on his landing (round 19): a different grumble each time, in the order they come
const CHARON_CHAT = [
  [['charon', L('שוב את. החיים תמיד חוזרים.', 'You again. The living always come back.')]],
  [['V', L('מה יש בארגזים?', "What's in the crates?")], ['charon', L('מטבעות. של אלה שלא חזרו.', "Coins. From the ones who didn't come back.")]],
  [['charon', L('החבל הזה ראה יותר נשמות ממך. תני לי לסיים לגלגל אותו.', 'This rope has seen more souls than you. Let me finish coiling it.')]],
  [['V', L('אתה אף פעם לא נח?', "Don't you ever rest?")], ['charon', L('נחתי פעם, לפני שלוש מאות שנה. לא אהבתי.', "I rested once, three hundred years ago. Didn't like it.")]],
  [['charon', L('הנהר שקט היום. זה אף פעם לא סימן טוב.', "The river's quiet today. That's never a good sign.")]],
  [['charon', L('כשתרצי לחצות, תגידי.', 'When you want to cross, say so.')]],
];
async function charonChat(g, charon) {
  const S = g.story?.S, p = g.player; if (!S || !p) return;
  const w = charon.root.getWorldPosition(new THREE.Vector3());
  S.face(p, w);
  const n = (g.flags.charonChat || 0) % CHARON_CHAT.length; g.flags.charonChat = n + 1;
  await S.talk(CHARON_CHAT[n]);
}
function buildFerry(g, S) {
  const W = g.world, R = S.river, root = new THREE.Group(), cols = [];
  // a short landing of black planks out over the river
  const dock = P.makeDock(6), dq = off(R.rp, R.n, R.edge + .5);
  place(dock.root, dq, R.level, R.n + Math.PI); root.add(dock.root);
  // round 23 (Roy): he walked through the landing's crates. His work walk keeps to a lane from x -.4 to +.25 (cast.js
  // charonWork: he stands at x -.07 to lift from the crate at +.55, coils the line at +.02), but the two crates and the
  // barrel on the left stood in it (their inner faces at -.23 and -.39): out to the planks' edge they go
  for (const o of dock.root.children) {
    const q = o.position;
    if (Math.abs(q.z - 1.0) < .02 && Math.abs(q.x + .6) < .02) q.x = -.8; // the big crate
    else if (Math.abs(q.z - 1.05) < .02 && Math.abs(q.x + .62) < .02) q.x = -.82; // the one on top of it
    else if (Math.abs(q.z - 2.4) < .02 && Math.abs(q.x + .7) < .02) q.x = -.86; // the barrel
  }
  for (const c of dock.colliders || []) if (c.type === 'circle' && c.x < -.55 && c.x > -.75 && c.z > .9 && c.z < 2.5) c.x -= c.z > 2 ? .16 : .2; // (and their colliders)
  cols.push(...P.collidersToWorld(dock));
  const boat = new THREE.Group(); place(boat, S.boat, R.level - .25, R.along); root.add(boat);
  // his small, long wooden boat (cast.js), its line made fast to the nearer bollard at the end of the landing
  const ferry = makeFerryBoat(); boat.add(ferry.root); root.updateMatrixWorld(true);
  const bol = [-1, 1].map((sx) => dock.root.localToWorld(new THREE.Vector3(sx, .92, 5.65))).sort((a, b) => a.distanceTo(boat.position) - b.distanceTo(boat.position))[0];
  ferry.moor(bol);
  const lantern = ferry.lantern;
  // round 19 (Roy): while he waits he works on the landing, stacking a crate and coiling a line (charonWork, cast.js);
  // when V comes near he stops, comes to the shore end and turns to her. For a crossing he takes his place in the boat.
  const charon = makeCharon(), crate = P.makeCrate(.45); dock.root.add(crate, charon.root);
  Object.assign(charon, { boat: ferry, mode: 'work', anim: { moving: false } });
  S.refs.charon = charon; S.refs.ferry = boat; g.speakers.charon = charon;
  // once she has crossed, Charon rows her over again whenever she asks (chapter 3 runs its own crossings, see canFerry)
  const use = g.addInteract({ pos: { x: S.bank.x, z: S.bank.z }, r: 3.2, h: 1.5, label: L('לחצות לשאול עם כארון', 'Cross to the Underworld with Charon'), cond: () => !g.world.realm && !!g.story?.canFerry?.(), onUse: () => g.story.rideOver('shore') });
  const chatAt = { x: S.bank.x, z: S.bank.z };
  const chat = g.addInteract({ pos: chatAt, r: 2.8, h: 1.6, label: L('לדבר עם כארון', 'Talk to Charon'), cond: () => !g.world.realm && !g.cutscene && !S.refs.rideV && !!g.story?.done?.has('c2_charon'), onUse: () => charonChat(g, charon) });
  const lp = worldOf(lantern), vL = new THREE.Vector3(), cw = new THREE.Vector3();
  let inBoat = false;
  return {
    root, colliders: cols, lamps: [{ x: lp.x, y: lp.y, z: lp.z, color: '#9fd08a', r: 14, i: 3.2 }],
    update: (dt, tt) => {
      boat.position.y = R.level - .25 + Math.sin(tt * 1.3) * .04; boat.rotation.z = Math.sin(tt * .9) * .02; lantern.scale.y = .9 + Math.sin(tt * 17) * .08;
      if (S.refs.rideV) { // the ride (ferryRide) puts him at the oar; the screen is black when he changes places
        if (!inBoat) {
          inBoat = true; const w = charon.work;
          if (w?.carry) { dock.root.attach(crate); w.carry = false; w.hold = w.bend = 0; }
          boat.add(charon.root); charon.root.position.set(0, .25, -.95); charon.root.rotation.set(0, 0, 0); charon.hip.position.y = .9; charon.anim.moving = false;
        }
        charon.mode = 'row'; return;
      }
      if (inBoat) { inBoat = false; dock.root.add(charon.root); charon.root.position.set(.1, .5, .8); if (charon.work) { charon.work.job = 'go'; charon.work.to = null; charon.work.then = 'lift'; } }
      const pc = g.player; charon.mode = 'work';
      charon.root.getWorldPosition(cw); chatAt.x = cw.x; chatAt.z = cw.z;
      const d = pc ? Math.hypot(pc.pos.x - cw.x, pc.pos.z - cw.z) : 1e9;
      if (pc) dock.root.worldToLocal(vL.set(pc.pos.x, pc.pos.y, pc.pos.z));
      // (coming to meet her he walks to the shore end, between the crates: aim that walk at the gap, not at her side;
      // once there he turns to her real place)
      if (pc && charon.work?.job === 'toV') vL.x = Math.max(-.23, Math.min(-.07, vL.x));
      charonWork(charon, dt, { dock: dock.root, crate, attend: !g.world.realm && (d < 7.5 || (g.cutscene && d < 18)), vLocal: pc ? vL : null });
      charon.anim.talk = !!(g.ui?.talking && g.ui.speaker === 'charon');
      animateRig(charon, dt, charon.anim);
    },
    dispose: () => { S.refs.charon = S.refs.ferry = null; g.removeInteract(use); g.removeInteract(chat); },
  };
}

export function registerSites(g) {
  const S = layout(), W = g.world;
  const claim = (p, r, flat, fall = 12, h) => {
    g.claims.push({ x: p.x, z: p.z, r }); W.chunks.reserve(p.x, p.z, r);
    if (flat) return T.addFlat(p.x, p.z, flat, fall, h);
  };
  // the claims hold only the house, its yard and neighbours, the lane and the landing square: the city plans round them
  claim(S.yd(0, -2), 12.5, 10, 6);
  for (const f of [9, 14]) claim(S.yd(0, f), 3, 0);
  claim(S.pathEnd, 7, 0); claim(S.landing, 8, 0);
  T.addPave({ ax: S.yd(0, -3).x, az: S.yd(0, -3).z, bx: S.yd(0, 4.4).x, bz: S.yd(0, 4.4).z, w: 9.8 }); // the courtyard
  T.addPave({ ax: S.yd(-16, 7).x, az: S.yd(-16, 7).z, bx: S.yd(16, 7).x, bz: S.yd(16, 7).z, w: 4 }); // the street past the gate
  T.addPave({ ax: S.yd(0, 4.6).x, az: S.yd(0, 4.6).z, bx: S.pathEnd.x, bz: S.pathEnd.z, w: 4.4 }); // the lane down to the square
  T.addPave({ x: off(S.home, S.sea, 30).x, z: off(S.home, S.sea, 30).z, r: 8.5 });
  const tf = claim(S.temple, 34, 20, 16);
  S.templeH = tf.h;
  T.addFlat(S.temple.x, S.temple.z, 7, 3, tf.h + .38); // the stylobate, so V walks on it
  for (const z of AVENUE) { const q = off(S.temple, S.templeFace, z); g.claims.push({ x: q.x, z: q.z, r: 6 }); W.chunks.reserve(q.x, q.z, 6); }
  { // a small round rise under the camp, 2.4 m above the average of the ground around it (Roy r24: he liked Philon on a hill)
    let sum = 0; for (let k = 0; k < 8; k++) { const q = off(S.camp, k * Math.PI / 4, 16); sum += T.rawGround(q.x, q.z); }
    claim(S.camp, 14, 6.5, 11, Math.max(1.4, sum / 8) + 2.4);
  }
  claim(S.ruins, 20, 0); claim(S.atropos, 10, 4, 8); claim(S.bank, 12, 3, 2.5);
  W.addSurface(S.temple.x, S.temple.z, 12, 'marble');
  W.addSurface(S.home.x, S.home.z, 9, 'stone');
  W.addFeature({ id: 'story_home', x: S.home.x, z: S.home.z, r: 170, build: () => buildHome(g, S) });
  W.addFeature({ id: 'story_temple', x: S.temple.x, z: S.temple.z, r: 190, build: () => buildTemple(g, S) });
  W.addFeature({ id: 'story_camp', x: S.camp.x, z: S.camp.z, r: 150, build: () => buildCamp(g, S) });
  W.addFeature({ id: 'story_ruins', x: S.ruins.x, z: S.ruins.z, r: 150, build: () => buildRuins(g, S) });
  W.addFeature({ id: 'story_atropos', x: S.atropos.x, z: S.atropos.z, r: 150, build: () => buildAtropos(g, S) });
  W.addFeature({ id: 'story_ferry', x: S.bank.x, z: S.bank.z, r: 160, build: () => buildFerry(g, S) });
}

// ---------------------------------------------------------------- small scene helpers
function makeStars(g, S, gy) {
  const n = 240, pos = new Float32Array(n * 3), c = off(S.home, S.sea, 46), a = S.sea + Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const s = (Math.random() - .5) * 150, d = (Math.random() - .3) * 50, q = off(off(c, a, s), S.sea, d);
    pos[i * 3] = q.x; pos[i * 3 + 1] = gy + 18 + Math.random() * 42; pos[i * 3 + 2] = q.z;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff6d8', size: 1.4, sizeAttenuation: false, fog: false }));
  g.scene.add(pts); return { pts, n };
}
function chariot(g) {
  const root = new THREE.Group(), cart = new THREE.Group(); root.add(cart);
  const BLK = '#0b0b0f', BLK2 = '#111116', RELIEF = '#22222a', ASH = '#45454f', BONE = '#c4c0b4', HOLE = '#060608';
  const skull = (par, s, x, y, z, ry = 0) => {
    const k = new THREE.Group(); k.position.set(x, y, z); k.rotation.y = ry; par.add(k);
    ball(k, .07 * s, BONE, 0, .015 * s, 0, 1).scale.set(1, .95, .85); box(k, .07 * s, .035 * s, .05 * s, BONE, 0, -.05 * s, .01 * s);
    for (const sx of [-1, 1]) box(k, .028 * s, .026 * s, .01, HOLE, sx * .025 * s, .008 * s, .059 * s);
    box(k, .012 * s, .02 * s, .01, HOLE, 0, -.022 * s, .061 * s);
    for (let i = -1; i <= 1; i++) box(k, .008 * s, .02 * s, .01, HOLE, i * .016 * s, -.055 * s, .037 * s);
    return k;
  };
  const arc = (par, R, r, col, x, y, z, a0, ry = 0) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 4, 10, Math.PI * 1.3), mat(col)); m.position.set(x, y, z); m.rotation.set(0, ry, a0); par.add(m); return m; };
  // body: floor, front and side panels with raised relief frames and scrolls, ash-grey rails
  box(cart, 2.05, .14, 1.6, BLK, 0, .56, 0);
  box(cart, 2.05, 1.0, .1, BLK2, 0, 1.12, .78); box(cart, 1.6, .2, .08, BLK, 0, 1.68, .78);
  for (const sx of [-1, 1]) {
    box(cart, .1, .82, 1.6, BLK2, sx * 1.0, 1.04, 0);
    const rl = tcyl(cart, .05, .05, 1.65, ASH, sx * 1.0, 1.47, 0, 6); rl.rotation.x = Math.PI / 2;
    box(cart, .03, .6, .05, RELIEF, sx * 1.055, 1.02, .68); box(cart, .03, .6, .05, RELIEF, sx * 1.055, 1.02, -.68);
    box(cart, .03, .05, 1.4, RELIEF, sx * 1.055, 1.33, 0); box(cart, .03, .05, 1.4, RELIEF, sx * 1.055, .72, 0);
    for (const z of [-.35, .3]) arc(cart, .17, .025, RELIEF, sx * 1.06, 1.02, z, z > 0 ? .4 : 3.5, Math.PI / 2);
    box(cart, .05, .05, .05, ASH, sx * 1.06, 1.02, -.02);
    // spoked wheel with a skull hub
    const w = new THREE.Group(); w.position.set(sx * 1.2, .72, -.05); cart.add(w);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.66, .06, 4, 18), mat('#24242c')); rim.rotation.y = Math.PI / 2; w.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(.6, .025, 4, 18), mat(ASH)); rim2.rotation.y = Math.PI / 2; w.add(rim2);
    for (let i = 0; i < 8; i++) { const sp = box(w, .05, 1.22, .05, '#2c2c34', 0, 0, 0); sp.rotation.x = i / 8 * Math.PI; }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; box(w, .1, .05, .05, ASH, 0, Math.sin(a) * .7, Math.cos(a) * .7).rotation.x = a; } // studs
    const hb = tcyl(w, .14, .14, .16, BLK2, 0, 0, 0, 8); hb.rotation.z = Math.PI / 2;
    skull(w, 2, sx * .1, 0, 0, sx * Math.PI / 2);
  }
  const ax = tcyl(cart, .06, .06, 2.5, '#26262e', 0, .72, -.05, 6); ax.rotation.z = Math.PI / 2;
  // front relief and the skull with bat wings
  box(cart, 1.85, .05, .04, ASH, 0, 1.58, .84); box(cart, 1.85, .05, .04, RELIEF, 0, .66, .84);
  for (const sx of [-1, 1]) {
    box(cart, .05, .9, .04, RELIEF, sx * .92, 1.12, .84);
    arc(cart, .16, .025, RELIEF, sx * .62, .88, .84, sx > 0 ? 0 : 2);
    arc(cart, .11, .02, RELIEF, sx * .7, 1.32, .84, sx > 0 ? 3 : 5);
    for (let i = 0; i < 4; i++) { const f = box(cart, .34 - i * .06, .08, .04, i % 2 ? '#3c3c48' : '#4a4a56', sx * (.2 + i * .1), 1.22 + i * .05 - (i > 1 ? .08 * (i - 1) : 0), .855); f.rotation.z = sx * (.35 + i * .12); }
    for (let i = 0; i < 3; i++) box(cart, .05, .14, .04, '#3c3c48', sx * (.22 + i * .1), 1.08 - i * .02, .855).rotation.z = sx * .2;
  }
  skull(cart, 3, 0, 1.18, .86);
  // pole, yoke and reins
  const pole = box(cart, .12, .12, 3.3, '#1e1e26', 0, 0, 0); pole.position.set(0, 1.1, 2.4); pole.lookAt(0, 1.45, 3.95); pole.position.set(0, 1.1, 2.4);
  box(cart, 1.9, .1, .12, '#26262e', 0, 1.5, 3.98);
  for (const sx of [-1, 1]) ball(cart, .07, ASH, sx * .95, 1.5, 3.98, 0);
  const h1 = makeHorse('#141319'), h2 = makeHorse('#141319'); h1.root.position.set(-.8, 0, 3.4); h2.root.position.set(.8, 0, 3.4); root.add(h1.root, h2.root);
  const rider = makeRider(); rider.root.position.set(0, .6, -.1); root.add(rider.root); rider.armR.rotation.x = -1.1;
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * .3, 1.72, .5), b = new THREE.Vector3(sx * .8, 2.0, 4.45), L = a.distanceTo(b);
    const rn = box(cart, .025, .025, L, '#3a3036', (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); rn.lookAt(b);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  g.scene.add(root); g.speakers.rider = rider;
  // the night scene is dark: give the rider, horses and car a cold moonlit lift so their detail reads
  root.traverse((o) => {
    if (!o.isMesh || o.userData.outline || !o.material || !('emissive' in o.material)) return;
    o.material = o.material.clone(); o.material.emissive.set('#06070b'); // round 24 (Roy): the car reads black, not grey o.material.emissiveIntensity = 1;
  });
  // ...but the knight himself stays black: only a faint cold rim, so his bright plate edges carry the shape
  rider.root.traverse((o) => { if (o.isMesh && o.material?.emissive && !o.userData.outline) o.material.emissive.set('#0c0e16'); });
  // the horses are black too: just enough cold light on them to read the muscles
  for (const h of [h1, h2]) h.root.traverse((o) => { if (o.isMesh && o.material?.emissive && !o.userData.outline) o.material.emissive.set('#0e1018'); });
  return { root, h1, h2, rider };
}
function glyphRing(g, pos, y) {
  const grp = new THREE.Group(); grp.position.set(pos.x, y + .05, pos.z);
  const m = mat('#f4f1ff', { basic: true });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU, gg = new THREE.Group(); gg.position.set(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6); gg.rotation.y = -a; grp.add(gg);
    [[.3, .06], [.06, .3], [.2, .06]].forEach(([w, d], j) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, .04, d), m); b.position.set((j - 1) * .1, 0, (j % 2) * .08); gg.add(b); });
  }
  for (const r of [1.95, 1.25]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .05, 4, 32), m); ring.rotation.x = Math.PI / 2; grp.add(ring); }
  g.scene.add(grp);
  const light = new THREE.PointLight('#dfe6ff', 0, 10, 1.5); light.position.set(pos.x, y + 1, pos.z); g.scene.add(light);
  return { grp, light };
}
// ---------------------------------------------------------------- Olympus (round 22, Roy)
// (round 23: the game no longer opens on this terrace; opening.js has the night reveal and the dark hall. The set below
// stays for the unused coda.)
// The very first shot of the game: Rain, in the clothes of the gods, on a marble terrace above the clouds with all of
// Olympus across from him, drawing a golden thread down out of the sky and twisting it into a ring. Nobody says what it
// is; the end of the story does (his thread tied to hers: olympusCoda). The terrace hangs high over Elaia, off to one
// side of the house, so the town streams in under it while the shot plays and no talk camera pairs him with V.
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; };
const flat = (map, w, h, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: o.op ?? 1, side: THREE.DoubleSide })); m.renderOrder = o.order ?? 0; return m; };
function olympusTex() { // the massif at dawn, in three ranges fading into the haze: snow above, gold light on the eastern faces, temples on the ledges
  return canvasTex(480, 200, (x, W, H) => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ridge = (base, amp, peaks) => { // a jagged skyline: a few big peaks plus midpoint wobble
      const pts = []; for (let i = 0; i <= W; i += 4) { let y = base; for (const [px, ph, pw] of peaks) y = Math.min(y, base - ph * Math.max(0, 1 - Math.abs(i - px) / pw)); pts.push([i, y + (rnd() - .5) * amp]); }
      for (let k = 1; k < pts.length - 1; k++) pts[k][1] = (pts[k - 1][1] + pts[k][1] * 2 + pts[k + 1][1]) / 4; return pts; };
    const fill = (pts, top, bot) => { const g = x.createLinearGradient(0, Math.min(...pts.map((q) => q[1])), 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.beginPath(); x.moveTo(0, H); for (const [a, b] of pts) x.lineTo(a, b); x.lineTo(W, H); x.fill(); };
    const snow = (pts, line, col) => { x.fillStyle = col; for (let k = 1; k < pts.length; k++) { const [a, b] = pts[k]; if (b < line) x.fillRect(a - 2, b, 4, Math.max(2, (line - b) * .55 + rnd() * 6)); } };
    const back = ridge(120, 10, [[90, 40, 90], [300, 55, 110], [430, 30, 70]]); fill(back, '#b9a6c8', '#e8c8c0'); snow(back, 92, 'rgba(255,246,236,.85)');
    const mid = ridge(150, 8, [[60, 30, 70], [210, 104, 120], [250, 128, 70], [330, 80, 90], [420, 40, 60]]); fill(mid, '#8a74a4', '#d8b4b0');
    snow(mid, 70, '#fbf2e6');
    // the dawn on the eastern (left) faces of the high peaks
    x.fillStyle = 'rgba(255,206,140,.2)'; for (const [px, top] of [[250, 22], [210, 46], [330, 70]]) { x.beginPath(); x.moveTo(px, top); x.lineTo(px - 46, H * .62); x.lineTo(px - 14, H * .62); x.fill(); }
    const front = ridge(180, 6, [[140, 40, 80], [380, 46, 90]]); fill(front, '#6e5a8a', '#c8a0a8');
    const temple = (cx, by, w, gold) => { x.fillStyle = '#fbf6ea'; x.fillRect(cx - w / 2, by - 2, w, 2); for (let i = 0; i <= w; i += 3) x.fillRect(cx - w / 2 + i, by - 9, 1.5, 7); x.fillStyle = gold; x.beginPath(); x.moveTo(cx - w / 2 - 2, by - 9); x.lineTo(cx, by - 14); x.lineTo(cx + w / 2 + 2, by - 9); x.fill(); };
    temple(250, 28, 22, '#ffd34a'); temple(214, 52, 14, '#f0c040'); temple(288, 58, 12, '#e8b838'); temple(332, 78, 12, '#f0c040'); temple(170, 96, 10, '#d8a830');
    x.fillStyle = 'rgba(255,244,210,.95)'; for (const [a, b] of [[250, 14], [214, 38], [332, 64]]) x.fillRect(a - 1, b - 1, 2, 2); // gold glints
    // the foot of it all sinks into the cloud: fade the bottom out
    x.globalCompositeOperation = 'destination-out'; const f = x.createLinearGradient(0, H * .62, 0, H); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = f; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
  });
}
const skyTex = () => canvasTex(4, 128, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1e2a64'); g.addColorStop(.45, '#7a5a9a'); g.addColorStop(.75, '#f0a080'); g.addColorStop(1, '#ffe2a0'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
const cloudSeaTex = () => { const t = canvasTex(256, 256, (x, W, H) => { for (let i = 0; i < 90; i++) { const cx = Math.random() * W, cy = Math.random() * H, r = 14 + Math.random() * 34, g = x.createRadialGradient(cx, cy, 2, cx, cy, r); g.addColorStop(0, i % 3 ? 'rgba(255,236,226,.9)' : 'rgba(250,206,196,.9)'); g.addColorStop(1, 'rgba(255,230,220,0)'); x.fillStyle = g; for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) { x.save(); x.translate(dx, dy); x.fillRect(cx - r, cy - r, r * 2, r * 2); x.restore(); } } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t; };
let puffT = null;
const puffTex = () => puffT ||= canvasTex(128, 48, (x, W, H) => { let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { const cx = 14 + rnd() * (W - 28), cy = H * .62 - Math.sin(cx / W * Math.PI) * H * .25 + (rnd() - .5) * 8, r = 6 + rnd() * 12, g = x.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, i % 3 ? 'rgba(255,240,232,.95)' : 'rgba(252,214,204,.95)'); g.addColorStop(1, 'rgba(255,232,224,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); } });
// a god's dress on whatever Rain the cast gives back: the cast's own makeRain({god:true}) (marks it r.god), or a gold
// laurel, a gold sash and a long white mantle laid over the fisherman
function rainGod() {
  const r = makeRain({ god: true }); if (r.god) return r;
  wreath(r, '#e8c35a', .33, null, '#c89a30'); sash(r, '#e8c35a', .08, .72); cape(r, '#f6f1e4', 1.2, .5, { flare: .12 });
  r.god = 'dressed here'; return r;
}
function olympusStage(g, ST, withRain, place) {
  const W = g.world, base = place || ST.home, O = T.PLACES.olympus || { x: base.x, z: base.z - 1 }, dir = angOf(base, O);
  const c = off(base, dir + Math.PI / 2, 34), y0 = W.ground(base.x, base.z) + 220;
  const root = new THREE.Group(); root.position.set(c.x, y0, c.z); root.rotation.y = dir; g.scene.add(root); // local +z faces Olympus
  const loc = (x, y, z) => root.localToWorld(V3(x, y, z));
  // the terrace: a marble floor, a balustrade along the edge over the clouds, a colonnade behind, two gold braziers
  const M = '#ece6d8', M2 = '#d8d0c0', G = '#e0b848';
  box(root, 13, .6, 9, M, 0, -.3, 0); box(root, 13.4, .14, 9.4, M2, 0, -.62, 0);
  for (let i = -6; i <= 6; i++) tcyl(root, .09, .11, .7, M, i, .35, 4.3, 6);
  box(root, 13, .14, .3, M2, 0, .76, 4.3);
  for (let i = 0; i < 5; i++) { const x = -5 + i * 2.5; tcyl(root, .32, .36, 5, M, x, 2.5, -3.6, 10); box(root, .9, .2, .9, M2, x, 5.1, -3.6); }
  box(root, 12.4, .5, 1.2, M2, 0, 5.45, -3.6); box(root, 12.4, .12, 1.25, G, 0, 5.2, -3.6, { basic: true, noShadow: true });
  const flames = [];
  for (const sx of [-1, 1]) {
    tcyl(root, .08, .14, 1, '#b08a3a', sx * 4.6, .5, 2.6, 6); tcyl(root, .42, .18, .3, G, sx * 4.6, 1.1, 2.6, 8);
    const f = cone(root, .26, .7, '#ffb040', sx * 4.6, 1.55, 2.6, 6, { basic: true, noShadow: true }); flames.push(f);
  }
  // below and beyond: a sea of cloud to the horizon, the dawn sky, and Olympus across the gulf (all within the far plane)
  const sea = flat(cloudSeaTex(), 520, 520, { op: .96 }); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -9, 60); root.add(sea);
  const sky = flat(skyTex(), 420, 190); sky.position.set(0, 40, 200); sky.rotation.y = Math.PI; root.add(sky);
  const mtn = flat(olympusTex(), 250, 104, { order: 1 }); mtn.position.set(-8, 22, 170); mtn.rotation.y = Math.PI; root.add(mtn);
  const puffs = [];
  for (let i = 0; i < 9; i++) { const p = flat(puffTex(), 40 + Math.random() * 30, 14, { op: .85, order: 2 }); p.position.set((Math.random() - .5) * 160, -6 + Math.random() * 5, 40 + i * 12); p.rotation.y = Math.PI; root.add(p); puffs.push(p); }
  let rain = null, at = loc(0, 0, 2.6);
  const held = withRain && { rig: null, anim: { moving: false } };
  if (withRain) { rain = rainGod(); rain.root.position.copy(at); rain.root.rotation.y = dir; rain.noTurn = true; g.scene.add(rain.root); held.rig = rain; g.extraRigs.push(held); }
  let tt = 0;
  const u = { fn: (dt) => { tt += dt; flames.forEach((f, i) => f.scale.set(1, .8 + Math.sin(tt * 9 + i * 2) * .15 + Math.random() * .1, 1)); puffs.forEach((p, i) => { p.position.x += Math.sin(i) * dt * .6; }); return !u.done; } };
  g.updaters.push(u);
  return { root, rain, dir, loc, at, kill() { u.done = true; root.removeFromParent(); rain?.root.removeFromParent(); if (held) g.extraRigs.splice(g.extraRigs.indexOf(held) >>> 0, 1); root.traverse((m) => { m.material?.map?.dispose?.(); }); } };
}
// the golden thread coming down out of the sky into his hands (or, in the coda, hanging on alone where he left it)
function goldThread(st, to) {
  const pts = [st.loc(9, 34, 70), st.loc(4, 16, 26), st.loc(1.2, 5, 8), to.clone ? to.clone() : to];
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .035, 5), new THREE.MeshBasicMaterial({ color: '#ffd86a', fog: false }));
  const n = tube.geometry.index.count; tube.geometry.setDrawRange(0, 0); st.root.parent.add(tube);
  return { tube, set(k) { tube.geometry.setDrawRange(0, Math.floor(n * Math.min(1, k) / 3) * 3); }, cut(k) { const s = Math.floor(n * Math.min(1, k) / 3) * 3; tube.geometry.setDrawRange(s, n - s); }, kill() { tube.removeFromParent(); tube.geometry.dispose(); } };
}
// round 22: first-time hints go through the tip UI when it is there (once per key; Settings can turn tips off), else a toast
const hint = (S, key, text, ms) => { const ui = window.__g?.ui; return ui?.tip ? ui.tip(key, text) : S.toast(text, ms); };
function combatToast(S) {
  if (S.isTouch()) hint(S, 'combat', L('<b>מכה</b> לתקיפה · <b>מגן</b> חוסם · <b>גלגול</b> מתחמק', '<b>ATK</b> hits. <b>SHIELD</b> blocks. <b>ROLL</b> dodges.'), 7000);
  else hint(S, 'combat', L(`קליק שמאלי מכה · קליק ימני חוסם · ${kb('Space')} גלגול`, `Left click strikes. Right click blocks. ${kb('Space')} rolls.`), 7000);
}

// round 23 (Roy): the first look at V and Rain is the two of them busy in their yard. Rain mends a tear in his net on the
// rack (both hands at it, the needle going in and out), V waters the potted olive from a clay jug, a few drops at a time.
// stop(): both leave off and stand; she sets the jug down by the pot (it stays there until clear(), after the washing)
function yardChores(S, g, rain, { net, olive, gy, F }) {
  const vr = g.player.rig, rr = rain.rig, along = F; // (the net's face runs along the yard, toward the sea)
  const jug = new THREE.Group(); vr.handR.add(jug); jug.position.set(0, -.08, .05);
  ball(jug, .14, '#b0643a', 0, -.1, 0, 1).scale.set(1, 1.15, 1); tcyl(jug, .045, .07, .13, '#9a5430', 0, .08, 0, 6); tcyl(jug, .07, .055, .04, '#9a5430', 0, .16, 0, 6);
  box(jug, .03, .16, .04, '#8a4a28', 0, .0, -.14, { noShadow: true }); // its handle
  let k = 1, t = 0, drip = 0; const a = V3(), b = V3(), pour = V3(), jp = V3(), sh = V3();
  const n0 = off(net, along, -.22), n1 = off(net, along, .22), toV = angOf(olive, g.player.pos);
  const tickR = rr.tick, tickV = vr.tick;
  // Roy 27.11 (1): each hand takes the end of the tear on its own side (the left hand was always sent to n0, wherever he
  // stood: from where he stands n0 is on his right, so his arms crossed over in front of him and the net read as nothing)
  let lFar = null;
  rr.tick = (r, dt, st) => { tickR?.(r, dt, st); if (k <= .001) return; t += dt;
    if (lFar === null) { r.armL.getWorldPosition(sh); const dA = Math.hypot(sh.x - n0.x, sh.z - n0.z), dB = Math.hypot(sh.x - n1.x, sh.z - n1.z); lFar = dA > dB; }
    const hold = lFar ? n1 : n0, work = lFar ? n0 : n1;
    a.set(hold.x, gy + 1.12 + Math.sin(t * 1.3) * .05, hold.z); b.set(work.x, gy + 1.05, work.z); // one hand holds the mesh, the other works the needle through it
    poseReach(r, 'L', a, k); poseReach(r, 'R', b, k, { stroke: .05, t: t * 1.4 }); r.head.rotation.x += (.3 - r.head.rotation.x) * Math.min(1, dt * 4) * k; };
  // Roy 27.11 (1, 2): the reach turns his upper arms about their own length and bends the elbows, and animateRig eases back
  // only the arm's swing (x, z), so once the reach had faded he stood the rest of the evening with his forearms folded
  // across his belly (the "crossed arms" by the net and at the washing basket). As the reach lets go, his arms are eased
  // back to hanging at his sides.
  const relax = (r, w) => { for (const A of [r.armL, r.armR]) A.rotation.y *= 1 - w; for (const E of [r.elbowL, r.elbowR]) if (E) { E.rotation.x *= 1 - w; E.rotation.y *= 1 - w; E.rotation.z *= 1 - w; } };
  vr.tick = (r, dt, st) => { tickV?.(r, dt, st); if (k <= .001) return;
    const q = off(olive, toV, .2); pour.set(q.x, gy + .82 + Math.sin(t * 2.1) * .03, q.z); poseReach(r, 'R', pour, k, { crouch: .3 });
    if ((drip -= dt) < 0 && k > .9) { drip = .28; jug.getWorldPosition(jp); jp.y -= .05; S.fx(jp, 2, { colors: ['#9fd0ff', '#e0f4ff'], speed: .3, life: .45, gravity: 7, size: .04 }); } };
  const done = { set: false };
  return {
    stop() { const u = { fn: (dt) => { k = Math.max(0, k - dt * 2.5); relax(rr, Math.min(1, dt * 6) * (1 - k)); if (k > 0) return true; rr.tick = tickR; vr.tick = tickV; let e = 0; g.updaters.push({ fn: (d) => { e += d; relax(rr, Math.min(1, d * 6)); return e < .8; } }); return false; } }; g.updaters.push(u);
      // the jug goes down on the paving by the pot
      const at = off(olive, toV + .9, .55); jug.removeFromParent(); jug.position.set(at.x, gy + .26, at.z); jug.rotation.set(0, 0, 0); g.scene.add(jug); done.set = true; },
    clear() { if (!done.set) { rr.tick = tickR; vr.tick = tickV; relax(rr, 1); } jug.removeFromParent(); },
  };
}

// ================================================================ the story
export class Story {
  // back from the Underworld with Charon: the boat rows in to the landing, then she steps ashore
  async rideBack() {
    const g = this.g, S = this.S, ST = layout();
    if (this.ferrying) return; this.ferrying = true;
    S.setCutscene(true);
    const mark = g.markTarget;
    await g.portals.leave(ST.bank, { dark: true });
    // in the middle of chapter 3 the story waits for her down there (see uwScene); meanwhile the goal is the boat
    if (this.ch === 'ch3') {
      this.away = { mark, goal: this.goal, obj: this.uwObj };
      g.markTarget = null;
      this.setGoal(ST.bank, T.PLACES.acheron.name, 3, L('כארון מחכה בסירה', 'Charon waits in his boat'));
    }
    await Promise.race([S.until(() => ST.refs.ferry), S.wait(3)]);
    const ride = await ferryRide(S, g, ST, { back: true });
    await ride.end();
    await g.teleport(ST.bank.x, ST.bank.z);
    S.face(g.player, off(ST.bank, ST.river.n, 5));
    if (this.away) S.objective(L('כשתרצי לחזור, כארון מחכה בסירה', 'When you want to go back, Charon waits in his boat'));
    S.setCutscene(false);
    this.ferrying = false;
    await g.fade(0, 1);
  }
  // and over again: from the landing on the Acheron to the shore of the Styx (arrive: a point of the Underworld)
  async rideOver(arrive = 'shore') {
    const g = this.g, S = this.S, ST = layout();
    if (this.ferrying) return; this.ferrying = true;
    S.objective(null); this.uwObj = null;
    // every crossing is the boat ride: never a jump cut straight to the far side
    S.setCutscene(true);
    const ride = await ferryRide(S, g, ST);
    await S.wait(3.2);
    await ride.end();
    await g.portals.enter('underworld', { from: ST.bank, arrive, quiet: true });
    this.back();
    S.setCutscene(false);
    this.ferrying = false;
  }
  // Charon takes her either way once she has made the first crossing (not mid-fight; and while chapter 3 waits at the
  // landing for its own first or reloaded crossing, that prompt is the chapter's)
  canFerry() {
    const g = this.g;
    if (this.ferrying || g.storyFight || !(this.done.has('c3_crossed') || this.done.has('c3_souls'))) return false;
    return !!g.world.realm || this.ch !== 'ch3' || !!this.away;
  }
  // she is down in the Underworld again (by boat, or through the gate at the Island of No Return): the story picks up
  back() {
    const a = this.away; if (!a) return;
    this.away = null; this.g.markTarget = a.mark; this.goal = a.goal; if (a.obj) this.S.objective(a.obj);
  }
  // chapter 3's view of the story API: whatever it waits for down in the Underworld holds still while she is away
  // across the river with Charon (its points are realm coordinates, and mean nothing up in the overworld)
  uwScene(S0) {
    const g = this.g, S = Object.create(S0), here = () => { if (this.away && g.world.realm?.id === 'underworld') this.back(); return !this.away; };
    S.until = (fn) => S0.until(() => here() && fn());
    S.reach = async (pos, r = 2.5) => { g.markTarget = pos; await S.until(() => S0.near(pos, r) && !g.player.dead); g.markTarget = null; };
    S.goTo = async (pos, cond) => { g.markTarget = pos; await S.until(cond); g.markTarget = null; };
    S.objective = (txt) => { this.uwObj = txt; S0.objective(txt); };
    S.interact = (pos, label, r = 2.4, h, kind) => new Promise((res) => {
      const it = g.addInteract({ pos, label, r, h, kind: kind || 'story', cond: here, onUse: () => { g.removeInteract(it); res(); } });
    });
    return S;
  }
  constructor(g, S, saved) {
    this.g = g; this.S = S;
    this.ch = saved?.ch && CHAPTERS.includes(saved.ch) ? saved.ch : 'prologue';
    this.done = new Set(saved?.done || []);
    this.goal = null;
  }
  state() { return { ch: this.ch, done: [...this.done] }; }
  startPos() {
    const S = layout();
    if (this.ch === 'prologue') return S.vAt;
    return this.g.checkpoint || off(S.home, S.sea + Math.PI, 2);
  }
  target() { return this.goal; }
  // Roy 01.12 ("after chapter 3 it's not clear what to do"): the chapter she is in (0 prologue .. 20), and what the quests
  // window's Story section shows: the chapter's name, the objective on the HUD now, where the chapter's goal is
  chN() { return CHAPTERS.indexOf(this.ch); }
  view() {
    const n = this.chN(), g = this.g;
    const name = n <= 4 ? CH_NAMES[Math.max(0, n)] : this.chTitle ? L(`פרק ${n}: ${this.chTitle.he}`, `Chapter ${n}: ${this.chTitle.en}`) : L(`פרק ${n}`, `Chapter ${n}`);
    return { chapter: n, name, objective: g.ui?.objectiveText?.() || null, where: this.goal ? this.goal.name : null, marked: !!g.guideTarget?.() };
  }
  trackerRows() { return []; }
  // the next destination: drives the map's gold star, the minimap and the on-screen arrow
  setGoal(p, name, chapter, sub) { this.goal = p ? { x: p.x, z: p.z, name, chapter, sub } : null; }
  async beat(id, fn) {
    if (this.done.has(id)) return false;
    await fn();
    this.done.add(id); this.g.autosave(); return true;
  }
  giantsWatch() { return giantsWatch(); }
  wake(placeId) { const w = (this.g.waystones || []).find((x) => x.place === placeId); if (w && !w.active) this.g.wakeWaystone?.(w.id, true); }
  async run() {
    const g = this.g;
    if (this.done.has('c3_kampe') && g.hero && !g.hero.skills.includes('venomtrail')) g.learnSkill('venomtrail', true); // saves from before round 19
    for (;;) {
      const i = CHAPTERS.indexOf(this.ch), fn = this[this.ch] || (i > 4 ? (S) => this.campaign(S, g, i) : null);
      if (!fn) return;
      await fn.call(this, this.S, g);
      await g.divine?.chapterDone?.(i); // Roy 05.12 (campaign only, js/divine/runtime.js): the chapter's reward skill, then the next pick, before the story goes on
      g.stage = Math.max(g.stage, Math.min(i, 4)); // chapters finished after the prologue (chapters 5-20 follow the hero's level: the wild's story floor stays chapter 4's)
      if (i + 1 >= CHAPTERS.length) return;
      this.ch = CHAPTERS[i + 1]; g.autosave();
    }
  }

  // ------------------------------------------------------------ PROLOGUE: The Day the Sun Stood Still
  // round 22 (Roy): Olympus first, then the evening and the night they take Rain (p_night), then the morning she spends
  // every coin they have on the road (p_shop: the shop tutorial). A reload after the night picks up at the morning.
  async prologue(S, g) {
    await this.beat('p_night', () => this.evening(S, g));
    await this.beat('p_shop', () => this.morning(S, g));
  }
  async evening(S, g) {
    const ST = layout(), sky = g.world.sky, W = g.world;
    sky.hour = 18.6; sky.frozen = true; // a late summer evening, the golden hour (the light drains fast once the stars go)
    g.teleport(ST.vAt.x, ST.vAt.z);
    S.setCutscene(true); g.fadeV = g.fadeTarget = 1;
    await olympusOpening(S, g, ST); // round 23 (Roy): clouds part on Olympus at night, then him in the dark (opening.js; the town streams in below while it plays)
    await S.until(() => ST.refs.lanterns && ST.refs.door);
    const gy = W.ground(ST.home.x, ST.home.z), R = ST.refs, F = ST.sea, yd = ST.yd;
    S.setCutscene(true);
    const stars = makeStars(g, ST, gy); stars.pts.visible = false; // no stars yet in the golden light
    // the yard lanterns are already lit for the evening, and the line is empty: the washing waits in the basket
    g.flags.story_lamps = 7; g.flags.story_wash = 0;
    for (const l of R.lanterns) if (!l.on) { setLantern(l, true); l.on = true; l.extra = true; sky.addLamp(l.light); }
    R.wash.forEach((w, i) => { w.visible = false; R.basket[i].visible = true; });
    // round 23 (Roy: "when we first see V and Rain, they're already outside the house, busy with something out there"):
    // the camera comes down on the two of them at work in the yard, Rain mending his net at the rack and V watering the
    // olive, a few steps apart; then the talk, then the washing
    const net = yd(-4.3, 1.2), olive = yd(-4.1, 3.7), atR = yd(-3.62, 1.05), atV = yd(-3.95, 2.85);
    g.teleport(atV.x, atV.z); g.player.facing = angOf(atV, olive);
    const rain = S.npc('rain', makeRain(), atR, angOf(atR, net));
    setOutfit(g.player.rig, 'home'); // an ordinary evening: no armour, no weapon
    const chores = yardChores(S, g, rain, { net, olive, gy, F });
    this.setGoal(ST.home, L('הבית', 'Home'), L('פרולוג', 'Prologue'));
    // the story opens high over Elaia, and comes down to their yard
    const city = g.poiTowns?.find((q) => q.id === 'elaia'), dv = off(R.door, F, 2);
    if (city) {
      const yw = g.cam.yaw ?? Math.PI / 4; // (round 33: from the play camera's side, as every shot of the yard after it)
      g.cam.mode = 'manual'; g.cam.pos.set(city.cx + Math.sin(yw) * 100, gy + 85, city.cz + Math.cos(yw) * 100); g.cam.look.set(city.cx, gy, city.cz);
      S.camTo(g.cam.pos.clone(), g.cam.look.clone(), 1);
    }
    g.fade(0, 1.2);
    // down over the roofs to a raised shot of the yard (round 33: from the play camera's side, see playSideShot; it used to come
    // round to the gate side and the view spun half a turn over the yard on the way down). Round 20 (Roy): one glide instead of two hops, eased
    // at both ends, the place on a curve over the roofs and the look panning across to their door on the same clock,
    // 15% longer than the hops took (2.4 s + 2.4 s), and it sets off under the last caption instead of after it
    const rigs = [g.player.rig, rain.rig], sh0 = playSideShot(g, atV, atR, rigs), YARD = sh0.pos, DOOR = sh0.look; // (round 23: the glide ends on the two of them at work; round 33: from the play camera's side)
    let glide = null;
    const goDown = () => {
      if (glide || !city) return;
      const yw = g.cam.yaw ?? Math.PI / 4, P0 = g.cam.pos.clone(), L0 = g.cam.look.clone(), C = S.V3((city.cx + dv.x) / 2 + Math.sin(yw) * 42, gy + 45, (city.cz + dv.z) / 2 + Math.cos(yw) * 42), D = 4.8 * 1.15;
      let k = 0;
      glide = new Promise((res) => S.every((dt) => {
        k = Math.min(1, k + dt / D);
        const s = k * k * k * (k * (k * 6 - 15) + 10), u = 1 - s; // smootherstep: it eases out of the city shot and into the yard
        g.cam.mode = 'manual'; g.cam.locked = false;
        g.cam.pos.copy(P0).multiplyScalar(u * u).addScaledVector(C, 2 * u * s).addScaledVector(YARD, s * s); g.cam.tPos.copy(g.cam.pos);
        g.cam.look.lerpVectors(L0, DOOR, s); g.cam.tLook.copy(g.cam.look);
        if (k < 1) return true;
        res(); return false;
      }));
    };
    const LINES = [
      L('בעיר נמל על הים האגאי, בין תעלות ועצי זית, גרו Val ו-Roye.', 'In a harbour city on the Aegean, among canals and olives, lived Val and Roye.'),
      L('בלי מרכבות זהב ובלי נבואות. בית קטן, גינה, ובדיחות שרק הם הבינו.', 'No golden chariots, no prophecies. A small house, a garden, and jokes only they got.'),
      L('והבטחה אחת: מה שלא יקרה, עוברים את זה ביחד.', 'And one promise: whatever happens, they face it together.'),
    ];
    await S.narrate(LINES, { clear: true, onLine: (i) => { if (i === LINES.length - 1) goDown(); } });
    S.card(L('פרולוג', 'Prologue'), L('היום שבו השמש נעצרה', 'The Day the Sun Stood Still'));
    goDown(); // (in case the captions were skipped past)
    if (glide) await glide;
    else { S.camTo(YARD, DOOR, 50); await S.wait(.2); }
    // a moment of the two of them at it, then he looks up from the net, and she from the olive
    await S.wait(2.2);
    chores.stop();
    await S.wait(.5);
    S.face(rain, g.player.pos); S.face(g.player, rain.pos);
    // the yard shot settles on the two of them, framed high so the dialogue box leaves them in the clear; each line eases
    // the aim over to whoever says it (round 33: from the play camera's side, no swing round the yard)
    const who1 = { V: g.player, rain };
    { const sh = playSideShot(g, g.player.pos, rain.pos, rigs); S.camTo(sh.pos, sh.look, 2); }
    await S.wait(.5);
    await playSideTalk(S, g, g.player.pos, rain.pos, rigs, [ // the two of them by the wall, the house beside them
      ['rain', L('שומעת את הים? כמו אל זקן שנוחר.', 'Hear the sea? Like an old god snoring.')],
      ['V', L('אתה אומר את זה כל ערב.', 'You say that every evening.')],
      ['rain', L('וכל ערב זה נכון. אני אחזיק לך את הסל.', "And every evening it's true. I'll hold the basket.")],
      ['V', L('ותעביר הערות.', 'And make comments.')],
      ['rain', L('ביקורת בונה. בחינם.', 'Constructive criticism. Free of charge.')],
      ['rain', L('כמו שאני תמיד אומר: קצת בשר משומר, ליתר ביטחון.', 'Like I always say: a little canned meat, just in case.')],
    ], who1);
    // the washing: three pieces from the basket onto the line, Rain at the basket supervising
    S.camFollow(2);
    S.walk(rain, off(ST.basket, F + Math.PI / 2, -.75), 1.6).then(() => S.face(rain, ST.pegs[1]));
    S.setCutscene(false);
    await S.howTo();
    let hung = 0;
    const HANG = [L('לתלות את החולצה של Roye', "Hang Roye's shirt"), L('לתלות את השמלה', 'Hang the dress'), L('לתלות את המגבת', 'Hang the towel')];
    const objective = () => S.objective(L(`תלי את הכביסה על החבל (${hung}/3)`, `Hang the washing on the line (${hung}/3)`));
    objective();
    const vr = g.player.rig;
    const hang = async (i) => {
      // she reaches up with both hands and pegs it on
      const q = ST.pegs[i], ly = W.ground(q.x, q.z) + 1.9, along = angOf(ST.line[0], ST.line[1]);
      S.setCutscene(true); g.player.walkTarget = true;
      S.face(g.player, q);
      const tick0 = vr.tick, tl = V3(), tr = V3(); let k = 0, up = true;
      vr.tick = (r, dt, st) => {
        tick0?.(r, dt, st); k = Math.max(0, Math.min(1, k + (up ? dt * 5 : -dt * 4)));
        const a = off(q, along, -.24), b = off(q, along, .24); tl.set(a.x, ly, a.z); tr.set(b.x, ly, b.z);
        const hl = r.handL.getWorldPosition(V3()), useA = Math.hypot(hl.x - a.x, hl.z - a.z) < Math.hypot(hl.x - b.x, hl.z - b.z);
        poseReach(r, 'L', useA ? tl : tr, k); poseReach(r, 'R', useA ? tr : tl, k);
      };
      await S.wait(.45);
      R.basket[i].visible = false; R.wash[i].visible = true; S.sfx('pickup');
      g.flags.story_wash = (g.flags.story_wash || 0) | 1 << i; hung++; objective();
      await S.wait(.35); up = false; await S.wait(.3);
      vr.tick = tick0; g.player.walkTarget = false; S.setCutscene(false);
    };
    let busy = Promise.resolve();
    await Promise.all(ST.pegs.map(async (q, i) => {
      await S.interact({ x: q.x, y: W.ground(q.x, q.z) + 1.2, z: q.z }, HANG[i], 2.2, .9, 'story', { sign: 'dot' }); // (v31, Roy: the gold diamonds on the line, not '!')
      busy = busy.then(async () => {
        await hang(i);
        // round 24 (Roy, camera glitch): these two quips are said in the follow shot, which used to swoop 18 m down to a talk
        // shot (through the neighbour's roof) and back: walkTalk keeps the camera where it is for them
        g.walkTalk = true;
        try {
          if (hung === 1) await S.say('rain', L('היא תלויה הפוך.', "It's upside down."));
          if (hung === 2) await S.say('V', L('היא לא. תחזיק את הסל.', "It's not. Hold the basket."));
        } finally { g.walkTalk = false; }
      });
      await busy;
    }));
    S.objective(null); chores.clear();
    await S.wait(.5);
    S.setCutscene(true);
    await S.walk(g.player, off(rain.pos, angOf(rain.pos, g.player.pos), 1.15), 2.2);
    S.face(rain, g.player.pos); S.face(g.player, rain.pos);
    { // round 24 (Roy, camera glitch): glide to the yard two-shot first, rather than letting the talk shot swoop 20 m down from the follow camera
      // (round 33: the same play-side shot as the first talk: in from the follow camera, no swing)
      const sh = playSideShot(g, g.player.pos, rain.pos, rigs); S.camTo(sh.pos, sh.look, 2.2); await S.wait(1.2);
    }
    await playSideTalk(S, g, g.player.pos.clone(), rain.pos.clone(), rigs, [
      ['rain', L('אני קופץ לשוק לפני שסוגרים. צריכה משהו?', "I'm popping to the market before it closes. Need anything?")],
      ['V', L('לחם. ובלי דגים הפעם.', 'Bread. And no fish this time.')],
      ['rain', L('דג אחד קטן. אם הוא יסתכל עליי בעיניים עצובות...', 'One small fish. If he gives me the sad eyes...')],
    ], who1);
    // off he goes to the gate; he gets as far as the lane
    const gate = yd(0, 5.6);
    S.walk(rain, gate, 2.2);
    await S.wait(1.4);

    // ---- the night the stars vanished
    S.setCutscene(true); S.music(null);
    await S.wait(.6);
    // looking up from just behind her, over the neighbours' roofs to the sky above the sea
    // (round 33: toward the sea, but turned toward the way the play camera looks, so the move up to the sky is a tilt more than a turn)
    const vw = (g.cam.yaw ?? Math.PI / 4) + Math.PI, up = ST.sea + Math.max(-.45, Math.min(.45, Math.atan2(Math.sin(vw - ST.sea), Math.cos(vw - ST.sea))));
    const pp = g.player.pos.clone(), back = off(pp, up + Math.PI, 1.2), sky0 = off(pp, up, 40);
    S.camTo(V3(back.x, gy + 1.9, back.z), V3(sky0.x, gy + 22, sky0.z), .8); // (round 33: a slower tilt up)
    { // the golden light drains out of the sky in moments, far too fast, and the stars come out over the sea
      const h0 = sky.hour; let t = 0; stars.pts.visible = true; stars.pts.geometry.setDrawRange(0, 0);
      S.every((dt) => { t = Math.min(1, t + dt / 2.8); sky.hour = h0 + (20.6 - h0) * t * t * (3 - 2 * t); stars.pts.geometry.setDrawRange(0, Math.floor(stars.n * Math.min(1, sky.night * 1.25))); return t < 1; });
    }
    await S.wait(3.6);
    let shown = stars.n;
    S.every((dt) => { shown = Math.max(0, shown - dt * 70); stars.pts.geometry.setDrawRange(0, Math.floor(shown)); return shown > 0; });
    await S.narrate([L('הכול התחיל בלילה שבו כבו הכוכבים, אחד אחרי השני.', 'It began the night the stars went out, one by one.')], { clear: true });
    S.setCutscene(true);
    // the sea stops mid-break and every flame leans north, toward Olympus
    const wu = W.water.uniforms.uTime, frozenAt = wu.value; let frozen = true;
    S.every(() => { wu.value = frozenAt; R.washStill = frozen; return frozen; }); // the washing hangs dead still too
    for (const l of ST.refs.lanterns || []) { l.flame.rotation.x = -.7; l.flame.scale.set(.75, 1.7, .75); }
    S.camFollow(2);
    await S.wait(1.4);
    S.sfx('crack'); S.shake(.8); S.flash(.4, '#ffffff');
    await S.wait(1);
    await S.talk([
      ['V', L('הים השתתק. אין אף גל. גם הרוח נעצרה.', "The sea's gone quiet. Not one wave. And the wind stopped.")],
      ['rain', L('והלהבות נוטות צפונה. אל האולימפוס.', 'And the flames lean north. Toward Olympus.')],
      ['rain', L('תישארי פה. אני הולך לבדוק.', "Stay here. I'll go and look.")],
      ['V', L('Roye, רגע...', 'Roye, wait...')],
    ]);
    S.music('dread');
    const rainGo = S.walk(rain, off(ST.pathEnd, ST.sea, 1), 4.2);
    S.setCutscene(false);
    S.objective(L('לכי אחרי Roye במורד הסמטה', 'Follow Roye down the lane'));
    await S.reach(ST.pathEnd, 5);
    S.objective(null);
    S.setCutscene(true);
    // everything below is placed from where Rain actually stands: wait until he has got there (a sprinting V can
    // overtake him, and the knight then took her hands at the spot Rain had not reached yet)
    await rainGo;

    // ---- the black chariot: it comes down out of the starless sky, lands, and the knight takes Rain by force
    const ch = chariot(g), rp = rain.pos.clone(), cy = W.ground(rp.x, rp.z);
    const toCart = ST.sea, land = off(rp, toCart, 10.5), from = off(rp, toCart, 85);
    const lgY = W.ground(land.x, land.z);
    ch.root.position.set(from.x, cy + 48, from.z); ch.root.rotation.y = toCart + Math.PI;
    let ct = 0, gallop = 1, live = true;
    S.every((dt) => {
      ct += dt;
      for (const h of [ch.h1, ch.h2]) { h.legs.forEach((l, i) => (l.rotation.x = Math.sin(ct * 12 + i) * .6 * gallop)); h.mane.forEach((m) => { m.scale.y = .8 + Math.random() * .6 * (.3 + gallop); }); }
      ch.rider.flame.scale.set(1, 1, .8 + Math.random() * .5);
      // round 26 (Roy): his eyes pulse (his own tick does it once he is afoot); afoot, a faint cold smoke trails off his cape
      const kr = ch.rider.root;
      if (!g.npcs.rider) ch.rider.glowTick?.(ch.rider, dt);
      else if (kr.parent === g.scene && Math.random() < dt * 12) {
        const a = kr.rotation.y + Math.PI + (Math.random() - .5) * 1.2, d = .3 + Math.random() * .35;
        S.fx(V3(kr.position.x + Math.sin(a) * d, kr.position.y + .08 + Math.random() * .45, kr.position.z + Math.cos(a) * d), 1, { colors: ['#34447a', '#4c5e9c', '#28305a'], speed: .25, life: 1.4, gravity: -.5, size: .065, spread: .25 });
      }
      if (gallop > .3 && Math.random() < .6) { const q = off(ch.root.position, ch.root.rotation.y + Math.PI, 3.4); S.fx(V3(q.x + (Math.random() - .5) * 2, ch.root.position.y + 1.2, q.z), 1, { colors: ['#ff8a2a', '#ffd04a', '#3a3040'], speed: 1, life: .7, gravity: -1, size: .14 }); }
      return live && ch.root.parent != null;
    });
    // a low shot from behind Rain, looking up into the sky: a spark that grows into horses and a car
    const camA = off(off(rp, toCart + Math.PI, 7), toCart + Math.PI / 2, 2.5);
    S.camTo(V3(camA.x, cy + 1.6, camA.z), V3(from.x, cy + 40, from.z), 1.4);
    S.sfx('rumble'); S.shake(.6);
    S.face(rain, ch.root.position); S.face(g.player, ch.root.position);
    {
      const p0 = ch.root.position.clone(), dur = 4.4; let t = 0;
      await S.until(() => {
        t = Math.min(dur, t + 1 / 60); const k = t / dur, e = 1 - Math.pow(1 - k, 2.2);
        const x = p0.x + (land.x - p0.x) * e, z = p0.z + (land.z - p0.z) * e, y = p0.y + (lgY - p0.y) * (1 - Math.pow(1 - k, 1.6));
        ch.root.position.set(x, y, z);
        g.cam.tLook.set(x, y + 1.5, z);
        if (Math.random() < .08) S.sfx('rumble');
        return t >= dur;
      });
    }
    // touchdown: dust, a jolt, and the horses pull up
    S.sfx('quake_slam'); S.shake(1.1); S.flash(.25, '#c8c0e8');
    S.fx(V3(land.x, lgY + .3, land.z), 50, { colors: ['#6a5a4a', '#8a7a64', '#3a3040'], speed: 7, life: 1, gravity: 6, spread: 3 });
    for (let i = 0; i < 20; i++) { const g0 = gallop; await S.wait(.03); gallop = Math.max(0, g0 - .05); }
    gallop = 0;
    const camB = off(off(rp, toCart + Math.PI * .5, 13), toCart, 2.5);
    S.camTo(V3(camB.x, cy + 5.5, camB.z), V3((rp.x + land.x) / 2, cy + 1.4, (rp.z + land.z) / 2), 1.6);
    await S.wait(1.2); // (round 30, Roy: no narration over what the scene already shows)
    ch.rider.flare = 1; // the eye slits flare as he speaks
    await S.say('rider', L('מצאנו אותו.', 'We found him.'));
    // the knight steps down off the car and walks to Rain
    const rr = ch.rider.root, side = off(land, toCart - Math.PI / 2, 1.9); // the far side from the camera
    const spear = { o: ch.rider.flame.parent, p: V3(), q: new THREE.Quaternion() };
    {
      const w = rr.getWorldPosition(V3()); g.scene.attach(rr); rr.rotation.set(0, toCart + Math.PI, 0);
      // he leaves his spear standing in the car: he needs both hands for Rain
      spear.p.copy(spear.o.position); spear.q.copy(spear.o.quaternion);
      ch.root.add(spear.o); spear.o.position.set(.85, 1.33, -.62); spear.o.rotation.set(-Math.PI / 2, 0, 0);
      const sy = w.y, ty = W.ground(side.x, side.z); let t = 0;
      S.sfx('heavy_swing');
      await S.until(() => { t = Math.min(1, t + 1 / 30); rr.position.set(w.x + (side.x - w.x) * t, sy + (ty - sy) * t + Math.sin(t * Math.PI) * .7, w.z + (side.z - w.z) * t); return t >= 1; });
      S.sfx('step'); S.shake(.3);
    }
    const kn = { rig: ch.rider, pos: rr.position, facing: rr.rotation.y, anim: { moving: false }, name: 'rider' };
    g.npcs.rider = kn;
    // who holds whom, re-posed every frame after each rig has animated (world points, so it holds whichever way the
    // rigs face): H.kn the knight's hands on Rain's shoulders (1 = both, .5 = one, the other on his spear),
    // H.hands V's and Rain's hands locked between them, H.reach Rain's free arm stretched out toward her, H.push the
    // knight's arm driving into her chest
    const H = { kn: 0, hands: 0, reach: 0, sob: 0, push: 0, guard: 0, wind: 0, lie: 0, hair: 0, drag: 0, fly: 0, gh: 'L' }, hw = { kn: 0, hands: 0, reach: 0, push: 0, guard: 0, wind: 0, lie: 0, hair: 0 }, vr0 = vr.tick, rt0 = rain.rig.tick, kt0 = kn.rig.tick;
    const ease = (k, dt) => { for (const n of ['kn', 'hands', 'reach', 'push', 'guard', 'wind', 'lie', 'hair']) hw[n] += (H[n] - hw[n]) * Math.min(1, dt * (n === 'push' ? 18 : n === 'wind' ? 12 : 7)); };
    const wp = (o, dy = 0) => { const v = o.getWorldPosition(V3()); v.y += dy; return v; };
    // pair each of a rig's two hands with the nearer of two world points
    const twoHands = (r, a, b, k) => {
      const dl = wp(r.armL).distanceTo(a) + wp(r.armR).distanceTo(b), dr = wp(r.armL).distanceTo(b) + wp(r.armR).distanceTo(a);
      poseReach(r, 'L', dl <= dr ? a : b, k); poseReach(r, 'R', dl <= dr ? b : a, k);
    };
    const handsAt = () => { // the point between them, chest high, and the two places their hands meet either side of it
      const a = wp(g.player.rig.torso), b = wp(rain.rig.torso), m = V3((a.x + b.x) / 2, (a.y + b.y) / 2 + .32, (a.z + b.z) / 2), u = angOf(a, b) + Math.PI / 2;
      return [V3(m.x + Math.sin(u) * .13, m.y, m.z + Math.cos(u) * .13), V3(m.x - Math.sin(u) * .13, m.y, m.z - Math.cos(u) * .13)];
    };
    const shoulders = () => [wp(rain.rig.armL, .03), wp(rain.rig.armR, .03)];
    // round 26 (Roy): every footfall of his is heavy: a dull iron thud, a small shake, dust off the stones. kn.rig.glare
    // (models.js riderTick): his head turns to Val at the beats below (glareW 0 = his own look)
    kn.rig.onStep = (side) => {
      if (!live || kn.rig.root.parent !== g.scene) return;
      const f = wp(side === 'L' ? kn.rig.kneeL : kn.rig.kneeR);
      S.sfx('step', { heavy: true, armor: 'plate', vol: 1.1 }); S.shake(.12);
      S.fx(V3(f.x, kn.pos.y + .05, f.z), 4, { colors: ['#4a4038', '#6a5a4a', '#2a2630'], speed: .9, life: .45, gravity: 3, size: .08, spread: .25 });
    };
    kn.rig.glare = g.player.pos; kn.rig.glareW = 1; // he watches her come running
    rain.rig.tick = (r, dt, st) => {
      rt0?.(r, dt, st); ease(H, dt);
      if (hw.hands > .01) { const [a, b] = handsAt(); twoHands(r, a, b, hw.hands); }
      else if (hw.reach > .01) { // his arm nearer her stretched out to her, the other braced against the knight
        const v = wp(g.player.rig.torso), sL = wp(r.armL), sR = wp(r.armR), side = sL.distanceTo(v) < sR.distanceTo(v) ? 'L' : 'R', s0 = side === 'L' ? sL : sR;
        const d = V3(v.x - s0.x, 0, v.z - s0.z).normalize(), wob = Math.sin(ct * 7) * .08;
        poseReach(r, side, V3(s0.x + d.x * .62, s0.y + .12 + wob, s0.z + d.z * .62), hw.reach);
      } else if (hw.guard > .01) { // facing the knight, the arm nearer her held back low across her, keeping her behind him
        const v = wp(g.player.rig.torso), sL = wp(r.armL), sR = wp(r.armR), side = H.gh = sL.distanceTo(v) < sR.distanceTo(v) ? 'L' : 'R', s0 = side === 'L' ? sL : sR;
        const d = V3(v.x - s0.x, 0, v.z - s0.z).normalize();
        poseReach(r, side, V3(s0.x + d.x * .48, s0.y - .3, s0.z + d.z * .48), hw.guard);
      }
      if (hw.lie > .01) { // round 24 (Roy): down on the ground (the body itself is laid flat by roye below); dragged, he
        // kicks and twists, both hands up at the fist in his hair
        const k = hw.lie, kick = H.drag ? 1 : .25, m = (a, b) => a + (b - a) * k;
        r.legL.rotation.x = m(r.legL.rotation.x, -.25 + Math.sin(ct * 9) * .5 * kick); r.legR.rotation.x = m(r.legR.rotation.x, -.25 + Math.sin(ct * 9 + 2.4) * .5 * kick);
        if (r.kneeL) { r.kneeL.rotation.x = m(r.kneeL.rotation.x, .5 + Math.sin(ct * 9 + 1) * .45 * kick); r.kneeR.rotation.x = m(r.kneeR.rotation.x, .5 + Math.sin(ct * 9 + 3.4) * .45 * kick); }
        r.torso.rotation.x = m(r.torso.rotation.x, H.drag ? .12 + Math.sin(ct * 5) * .1 : .3); r.torso.rotation.z = Math.sin(ct * 6) * .14 * kick * k;
        if (H.drag) { const h = wp(kn.rig.handR); poseReach(r, 'L', V3(h.x + Math.sin(ct * 8) * .06, h.y - .04, h.z), k); poseReach(r, 'R', V3(h.x, h.y - .04 + Math.sin(ct * 7) * .06, h.z), k); }
        if (H.fly > .01) { // Roy 27.11 (3): thrown off his feet, his arms fly out and up, his legs swing up off the ground
          const f = H.fly * k;
          r.armL.rotation.x = mixTo(r.armL.rotation.x, -1.9, f); r.armR.rotation.x = mixTo(r.armR.rotation.x, -1.6, f);
          r.armL.rotation.z = mixTo(r.armL.rotation.z, -.7, f); r.armR.rotation.z = mixTo(r.armR.rotation.z, .7, f);
          if (r.elbowL) { r.elbowL.rotation.x = mixTo(r.elbowL.rotation.x, -.5, f); r.elbowR.rotation.x = mixTo(r.elbowR.rotation.x, -.35, f); }
          r.legL.rotation.x = mixTo(r.legL.rotation.x, -.8, f); r.legR.rotation.x = mixTo(r.legR.rotation.x, -.45, f);
          r.torso.rotation.x = mixTo(r.torso.rotation.x, .45, f); r.head.rotation.x = mixTo(r.head.rotation.x, .35, f);
        }
      }
    };
    const mixTo = (a, b, k) => a + (b - a) * k, blow = { k: 0, u: 0, base: 0 };
    kn.rig.tick = (r, dt, st) => {
      kt0?.(r, dt, st);
      // (round 30: every pose here is mixed toward a value, never added on: animateRig only eases back toward its own pose,
      // so an offset added every frame piled up; that is what tipped his head far back as he dragged Roye to the car)
      if (hw.wind > .01) { // round 22 (Roy): the blow is wound up first: the hand nearer her drawn back high, his chest turned away
        const v = wp(g.player.rig.torso, .3), L0 = wp(r.armL).distanceTo(v) < wp(r.armR).distanceTo(v), arm = L0 ? r.armL : r.armR, el = L0 ? r.elbowL : r.elbowR;
        arm.rotation.x = -2.4 * hw.wind; arm.rotation.z = (L0 ? 1 : -1) * .55 * hw.wind; if (el) el.rotation.x = -1.1 * hw.wind; r.torso.rotation.y = mixTo(r.torso.rotation.y, (L0 ? -1 : 1) * .5, hw.wind);
      }
      if (hw.push > .01) { // the shove: the hand nearer her straight into her chest, his weight behind it
        const v = wp(g.player.rig.torso, .3); poseReach(r, wp(r.armL).distanceTo(v) < wp(r.armR).distanceTo(v) ? 'L' : 'R', v, hw.push);
        r.torso.rotation.x = mixTo(r.torso.rotation.x, .3, hw.push);
      }
      if (blow.k > .01) { // round 30 (Roy): the blow that throws Roye is a forehand sweep of his right arm, from out at his right,
        // wound back, across in front of him to his left, where Roye goes; his whole body turns into it
        const a = blow.base, fx = Math.sin(a), fz = Math.cos(a), lx = Math.sin(a + Math.PI / 2), lz = Math.cos(a + Math.PI / 2);
        const sL = wp(r.armL), sR = wp(r.armR), rc = wp(r.root);
        const side = (sL.x - rc.x) * lx + (sL.z - rc.z) * lz < (sR.x - rc.x) * lx + (sR.z - rc.z) * lz ? 'L' : 'R', s0 = side === 'L' ? sL : sR; // (the arm on his right, whichever way the rig is built)
        const th = blow.u * (blow.u < 0 ? 1.45 : 1.25), ca = Math.cos(th), sa = Math.sin(th), reach = .78;
        const tgt = V3(s0.x + (fx * ca + lx * sa) * reach, s0.y + (blow.u < 0 ? .32 * -blow.u : -.08), s0.z + (fz * ca + lz * sa) * reach);
        poseReach(r, side, tgt, blow.k);
        if (!kn.walkTarget) r.root.rotation.y = a + (blow.u < 0 ? .5 * blow.u : .55 * blow.u) * blow.k; // (once he walks on, the walk turns him)
        r.torso.rotation.x = mixTo(r.torso.rotation.x, .12, blow.k);
      }
      if (hw.hair > .01) { // his fist in Rain's hair at his hip, behind him; he stands tall, his head up and his eyes on the way ahead (round 24 and 30, Roy)
        poseReach(r, 'R', wp(rain.rig.head, .1), hw.hair);
        r.torso.rotation.x = mixTo(r.torso.rotation.x, -.03, hw.hair);
        if (r.head) { r.head.rotation.x = mixTo(r.head.rotation.x, .04, hw.hair); r.head.rotation.y = mixTo(r.head.rotation.y, 0, hw.hair); }
      }
      if (hw.kn < .01) return;
      const [a, b] = shoulders();
      if (H.kn > .75) twoHands(r, a, b, hw.kn);
      else { // one hand on his shoulder, the spear hand forward
        const sl = wp(r.armL), near = sl.distanceTo(a) < sl.distanceTo(b) ? a : b; poseReach(r, 'L', near, hw.kn);
        r.armR.rotation.x = -1.1; r.armR.rotation.z = 0; if (r.elbowR) r.elbowR.rotation.x = -.3;
      }
    };
    // V: her hands in his; the shove (dn.stag reeling back, dn.on down on the ground, propped on one hand); dn.reach an
    // arm out after him (dn.at: where to); dn.trip a stumble at the end of the chase; then her knees. The dress follows
    // every pose by itself (models.js fitDress runs after this tick).
    const sob = { t: 0, k: 0 }, dn = { stag: 0, sk: 0, on: 0, k: 0, reach: 0, rk: 0, trip: 0, tk: 0, guard: 0, gk: 0, at: null };
    vr.tick = (r, dt, st) => {
      vr0?.(r, dt, st);
      if (hw.hands > .01) { const [a, b] = handsAt(); twoHands(r, a, b, hw.hands); }
      if (hw.guard > .01) { const h = wp(H.gh === 'L' ? rain.rig.handL : rain.rig.handR); poseReach(r, wp(r.armL).distanceTo(h) < wp(r.armR).distanceTo(h) ? 'L' : 'R', h, hw.guard); } // her hand in his
      dn.sk += (dn.stag - dn.sk) * Math.min(1, dt * 12); dn.k += (dn.on - dn.k) * Math.min(1, dt * (dn.on ? 9 : 3));
      dn.rk += (dn.reach - dn.rk) * Math.min(1, dt * 6); dn.tk += (dn.trip - dn.tk) * Math.min(1, dt * 12); dn.gk += (dn.guard - dn.gk) * Math.min(1, dt * (dn.guard ? 14 : 4));
      if (dn.sk > .01 || dn.gk > .01) { // round 30 (Roy): driven back by the blow, on her feet, one foot behind the other.
        // Roy 27.11 (4): low and ready rather than upright: from the moment her guard comes up she sinks into a fighter's
        // crouch (knees bent, hips down, the weight forward over the front foot); the blow rocks her back only a little
        // Roy 05.12: driven back she curls a little more behind her guard (was rocked upright: .16 - .26 kb), chin down, glaring
        const k = Math.max(dn.sk, dn.gk), kb = dn.sk;
        r.torso.rotation.x = mixTo(r.torso.rotation.x, .16 + .12 * kb, k); r.head.rotation.x = mixTo(r.head.rotation.x, -.06 + .1 * kb, k);
        r.legL.rotation.x = mixTo(r.legL.rotation.x, -.62, k); r.legR.rotation.x = mixTo(r.legR.rotation.x, .3, k);
        if (r.kneeL) { r.kneeL.rotation.x = mixTo(r.kneeL.rotation.x, .82, k); r.kneeR.rotation.x = mixTo(r.kneeR.rotation.x, .62, k); }
        r.hip.position.y = mixTo(r.hip.position.y, r.hip.position.y - .17 - .05 * kb, k);
      }
      if (dn.gk > .01) { // round 30 (Roy): she sees it coming and gets her forearms up in front of her face (27.11: fists at the
        // chin, the lead one a little further out, as a fighter holds them)
        const hd = wp(r.head), f = g.player.facing, fx = Math.sin(f), fz = Math.cos(f), lx = Math.sin(f + Math.PI / 2), lz = Math.cos(f + Math.PI / 2);
        const c = V3(hd.x + fx * .3, hd.y - .16, hd.z + fz * .3), pl = V3(c.x + lx * .09 + fx * .08, c.y + .02, c.z + lz * .09 + fz * .08), pr = V3(c.x - lx * .09, c.y - .05, c.z - lz * .09);
        const dl = wp(r.armL).distanceTo(pl) + wp(r.armR).distanceTo(pr), dr = wp(r.armL).distanceTo(pr) + wp(r.armR).distanceTo(pl);
        poseReach(r, 'L', dl <= dr ? pl : pr, dn.gk); poseReach(r, 'R', dl <= dr ? pr : pl, dn.gk);
      }
      if (dn.k > .01) { // sitting where she fell, legs out in front, leaning back on one straight arm
        const k = dn.k; r.hip.position.y = mixTo(r.hip.position.y, .19, k);
        r.legL.rotation.x = mixTo(r.legL.rotation.x, -1.36, k); r.legR.rotation.x = mixTo(r.legR.rotation.x, -1.24, k);
        if (r.kneeL) { r.kneeL.rotation.x = mixTo(r.kneeL.rotation.x, .1, k); r.kneeR.rotation.x = mixTo(r.kneeR.rotation.x, .45, k); }
        r.torso.rotation.x = mixTo(r.torso.rotation.x, -.55, k); r.head.rotation.x = mixTo(r.head.rotation.x, -.1, k);
        const s = wp(r.armL), c = wp(r.torso), f = g.player.facing, o = V3(s.x - c.x, 0, s.z - c.z).normalize();
        poseReach(r, 'L', V3(s.x + o.x * .1 - Math.sin(f) * .1, g.player.pos.y + .04, s.z + o.z * .1 - Math.cos(f) * .1), k);
      }
      if (dn.tk > .01) { // a stumble: she pitches forward, one knee buckling, and catches herself
        const k = dn.tk; r.torso.rotation.x = mixTo(r.torso.rotation.x, .62, k); r.hip.position.y = mixTo(r.hip.position.y, .72, k);
        r.legR.rotation.x = mixTo(r.legR.rotation.x, -.55, k); r.legL.rotation.x = mixTo(r.legL.rotation.x, .35, k);
        if (r.kneeR) { r.kneeR.rotation.x = mixTo(r.kneeR.rotation.x, 1.0, k); r.kneeL.rotation.x = mixTo(r.kneeL.rotation.x, .5, k); }
        r.armL.rotation.x = mixTo(r.armL.rotation.x, -.9, k);
      }
      if (dn.rk > .01 && dn.at) { // one arm out after him, as far as it goes
        const s = wp(r.armR), d = dn.at().sub(s), n = d.length();
        if (n > .01) poseReach(r, 'R', d.multiplyScalar(.62 / n).add(s), dn.rk);
      }
      if (H.sob) { // down on both knees, hands over her face, crying
        sob.t += dt; sob.k = Math.min(1, sob.k + dt * 1.5);
        const k = sob.k, shake = Math.sin(sob.t * 15) * Math.max(0, Math.sin(sob.t * 1.7)) * .045;
        r.torso.rotation.x += (.42 - r.torso.rotation.x) * k; r.torso.rotation.z = shake * k;
        r.head.rotation.x = .5 * k; r.hip.position.y = .56 - Math.abs(shake) * .2;
        // thighs near upright, knees on the ground, shins flat behind her with the feet just off it
        if (r.kneeL) { r.legL.rotation.x = r.legR.rotation.x = -.15; r.kneeL.rotation.x = r.kneeR.rotation.x = 2.02; r.legL.rotation.z = .1; r.legR.rotation.z = -.1; }
        for (const [arm, el, sx] of [[r.armL, r.elbowL, -1], [r.armR, r.elbowR, 1]]) {
          arm.rotation.x += (-1.95 - arm.rotation.x) * k; arm.rotation.z += (sx * -.32 - arm.rotation.z) * k;
          if (el) el.rotation.x += (-1.95 - el.rotation.x) * k;
        }
        if (Math.random() < dt * 3) { const hp = r.head.getWorldPosition(V3()); S.fx(V3(hp.x, hp.y + .05, hp.z), 1, { color: '#bfe8ff', speed: .3, life: .6, gravity: 6, size: .05 }); }
      }
    };
    // Rain puts himself between her and the knight: she runs to him, he steps across her with an arm held back to keep
    // her behind him, and faces the knight, who pulls up a few strides off. Every spot comes from where Rain stands now.
    const rp2 = rain.pos.clone(), knAt = off(rp2, toCart, .55), vStop = off(off(rp2, toCart + Math.PI, 1), toCart + Math.PI / 2, .25);
    const shoveAt = off(off(rp2, toCart + Math.PI, .55), toCart - Math.PI / 2, .75);
    let guard = true; rain.rig.noTurn = true; // (the talk would turn him round to her)
    S.every(() => { if (guard) { S.face(rain, kn.pos); if (!g.player.walkTarget || !g.player.anim.run) S.face(g.player, kn.pos); } return guard; });
    // round 22 (Roy: "he walks backwards and only then hits her"): this walk was still under way when the next one began,
    // and the two fought over him: he drifted on toward her while facing back the way the first was taking him. Each leg
    // of his approach now starts only when the one before has ended.
    const kn1 = S.walk(kn, off(rp2, toCart, 3.2), 1.4);
    g.player.walkTarget = true; g.player.anim.run = true;
    await S.walk(g.player, vStop, 6.5);
    g.player.walkTarget = true; g.player.anim.run = false; H.guard = 1; kn.rig.glareW = 0;
    // side on to the three of them, centred between her and the knight, low enough that the dialogue box leaves them clear
    const gm = off(rp2, toCart, .9), camH = off(gm, toCart + Math.PI / 2 - .45, 10.5); // swung a little to the knight's side: their faces, his back
    S.camTo(V3(camH.x, cy + 3, camH.z), V3(gm.x, cy + .45, gm.z), 2.5);
    await S.talk([
      ['rain', L('Val, תתרחקי! תברחי!', 'Val, get back! Run!')],
      ['V', L('תתרחק ממנו!', 'Get away from him!')],
    ]);
    // round 24 (Roy): the knight goes for Rain first and throws him aside, then shoves her down hard, then takes Rain by
    // the hair and drags him along the ground back to the car, walking, while Rain kicks and fights to get free
    const dragTo = off(side, toCart + Math.PI, .3);
    const knGo = kn1.then(() => S.walk(kn, off(rp2, toCart, 1.05), 2));
    await S.wait(1.6); // their fingers locked together, for one second (round 30: shown, not narrated)
    await knGo;
    // Rain laid on the ground: feet at roye.at, the body tilted up phi off the ground toward roye.dir (his head's way)
    const Lb = Math.max(1.2, wp(rain.rig.head).y - rain.pos.y + .1);
    const roye = { on: false, at: { x: 0, z: 0 }, dir: 0, phi: .06, y: 0 };
    S.every(() => {
      if (!live || rain.rig.root.parent !== g.scene) return false;
      if (!roye.on) return true;
      const r = rain.rig.root; r.rotation.order = 'YXZ'; r.rotation.x = -(Math.PI / 2 - roye.phi) * Math.min(1, hw.lie * 1.2);
      rain.facing = r.rotation.y = roye.dir + Math.PI; rain.anim.moving = false;
      rain.pos.set(roye.at.x, W.ground(roye.at.x, roye.at.z) + .12 * hw.lie + (roye.y || 0), roye.at.z);
      return true;
    });
    guard = false; rain.rig.noTurn = true; H.guard = 0; hw.guard = 0; H.hands = 0; hw.hands = 0;
    // round 30 (Roy): a sweep of his arm that throws Rain off his feet to the LEFT, the way the arm goes: wound back out at
    // his right, then across in front of him to his left. Seen from behind him over his left
    // shoulder: his left is the screen's left, and his body never stands between us and Roye
    S.face(kn, rain.pos); blow.base = kn.rig.root.rotation.y; g.__beat = 'blow';
    const ka = blow.base, kL = ka + Math.PI / 2, kp = kn.pos;
    {
      const c = off(off(kp, ka + Math.PI, 4.6), kL, 4.4), look = off(off(rain.pos, kL, 1.2), ka, .6);
      S.camTo(V3(c.x, cy + 3.2, c.z), V3(look.x, cy + .9, look.z), 2.5); g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true;
    }
    const swing = (u0, u1, dur) => new Promise((res) => { let t = 0; S.every((dt) => { t = Math.min(dur, t + dt); const e = t / dur, s2 = e * e * (3 - 2 * e); blow.u = u0 + (u1 - u0) * s2; if (t < dur) return true; res(); return false; }); });
    { let t = 0; S.every((dt) => { t += dt; blow.k = Math.min(1, t / .18); return t < .18; }); }
    await swing(0, -1, .32); // wound back
    await S.wait(.1);
    S.sfx('heavy_swing');
    await swing(-1, 0, .11); // across: the hand meets him
    S.sfx('hit_bash'); S.shake(.6);
    swing(0, 1, .2).then(() => S.wait(.35)).then(() => { let t = 0; S.every((dt) => { t += dt; blow.k = Math.max(0, 1 - t / .45); if (blow.k <= 0 && !kn.walkTarget) kn.rig.root.rotation.y = kn.facing = blow.base; return blow.k > 0; }); });
    const fling = off(off(rain.pos, kL, 2.7), ka, .6), fdir = angOf(fling, dragTo);
    { // Roy 27.11 (3): he no longer slides off sideways while tipping over: the blow takes him off his feet (a short arc,
      // arms thrown out, the body going over as he flies), he lands on his back with a thud, the upper body bounces up a
      // little and he skids the last of the way on the stones
      const s0 = { x: rain.pos.x, z: rain.pos.z }, y0 = rain.rig.root.rotation.y, T1 = .42, T2 = .3, LAND = .84; let t = 0, down = false;
      roye.on = true; roye.dir = fdir; H.lie = 1; H.fly = 1;
      await S.until(() => {
        t = Math.min(T1 + T2, t + 1 / 60);
        let e, f;
        if (t < T1) { const u = t / T1; f = LAND * (1 - (1 - u) * (1 - u)); roye.y = Math.sin(u * Math.PI) * .36; roye.phi = .06 + 1.05 * Math.pow(1 - u, 1.4); e = u; }
        else {
          const u = (t - T1) / T2; f = LAND + (1 - LAND) * (1 - (1 - u) * (1 - u)); roye.y = 0; roye.phi = .06 + .2 * Math.sin(u * Math.PI) * (1 - u); e = 1; H.fly = Math.max(0, 1 - u * 1.6);
          if (!down) { // the thud as his back meets the stones
            down = true; S.sfx('rock_land'); S.shake(.35);
            S.fx(V3(roye.at.x, W.ground(roye.at.x, roye.at.z) + .15, roye.at.z), 18, { colors: ['#6a5a4a', '#8a7a64', '#a89874'], speed: 2.4, life: .7, gravity: 4, spread: .6 });
          }
          if (Math.random() < .35) S.fx(V3(roye.at.x, W.ground(roye.at.x, roye.at.z) + .08, roye.at.z), 2, { colors: ['#6a5a4a', '#8a7a64'], speed: 1, life: .45, gravity: 4 });
        }
        roye.at.x = s0.x + (fling.x - s0.x) * f; roye.at.z = s0.z + (fling.z - s0.z) * f;
        const da = fdir + Math.PI - y0; roye.dir = y0 - Math.PI + Math.atan2(Math.sin(da), Math.cos(da)) * (1 - (1 - e) * (1 - e));
        return t >= T1 + T2;
      });
      roye.dir = fdir; roye.phi = .06; roye.y = 0; H.fly = 0;
    }
    S.sfx('v_hurt', { pitch: .7 });
    rain.rig.noTurn = false;
    kn.rig.glareW = 1; // his head comes round to her first
    { // back out to the side: Roye on the ground, the knight, and her
      const m = { x: (fling.x + g.player.pos.x + kp.x) / 3, z: (fling.z + g.player.pos.z + kp.z) / 3 }, c = off(m, toCart + Math.PI / 2, 11);
      S.camTo(V3(c.x, cy + 3.4, c.z), V3(m.x, cy + .5, m.z), 1.6);
    }
    await S.say('V', L('Roye!', 'Roye!'));
    // then he turns on her: he draws his hand back and drives it into her, hard; she gets her guard up and is driven back, on her feet (round 30)
    // Roy 05.12 ("the push of Val a little faster ... she is driven back guarding herself really well, crouching a little and
    // getting really angry; in the same moment she flies back she already starts after the knight, but he takes Roye too fast"):
    // he closes on her at 3.4 m/s (was 2.5), the blow comes .06 + .12 + .08 s after he stops (was .12 + .18 + .1), she is driven
    // back in .45 s (was .55) hunched behind her guard with a scowl (models.js setBrows), and .4 s after the blow she is running
    // after him (CHASE) where she used to stand still for a second; he goes for Roye as soon as the blow is through (4.2 m/s,
    // was 2.2), takes him with no pause and drags him to the car at DRAG_V (was 1.5 m/s), her "No!" said on the way
    await S.walk(kn, off(g.player.pos, angOf(g.player.pos, kn.pos), .9), 3.4);
    kn.rig.glareW = 0; g.__beat = 'shove';
    S.face(kn, g.player.pos); H.wind = 1;
    { // round 30: on her, three-quarters from the front past his shoulder, so her guard reads, and she is driven back across the frame
      S.face(g.player, kn.pos); // (she faces him: it was still turned to where Roye fell)
      const vp = g.player.pos, a = angOf(vp, kn.pos), c = off(vp, a + .78, 7.6), m = { x: (vp.x * 2 + kn.pos.x) / 3, z: (vp.z * 2 + kn.pos.z) / 3 };
      S.camTo(V3(c.x, cy + 2.4, c.z), V3(m.x, cy + .8, m.z), 2.5); g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true;
    }
    await S.wait(.06);
    dn.guard = 1; setBrows(vr, .34, 1); // round 30 (Roy): she sees it coming and gets her guard up; Roy 05.12: and she is angry
    await S.wait(.12);
    H.wind = 0; H.push = 1; S.sfx('heavy_swing');
    await S.wait(.08);
    S.sfx('hit_bash'); S.sfx('v_hurt'); S.shake(.7); S.flash(.2, '#ffffff');
    dn.stag = 1;
    // he walks to where Rain lies, stands over his head with his back to him, reaches down and takes him by the hair
    // Roy 27.11 (5): Rain used to be held straight behind the knight, where his cape hangs, and went through it all the way
    // to the car. Now the fist is out at his right side and a little behind (DRAG.side, DRAG.back), so Rain is dragged along
    // beside the cape's edge, not inside it. rs: which way his right hand is (+1: the rig's +x)
    const DRAG = { side: .58, back: .25 }, DRAG_V = 3.4, rs = kn.rig.root.worldToLocal(wp(kn.rig.armR)).x >= 0 ? 1 : -1;
    const phiUp = Math.asin(Math.min(.9, 1.0 / Lb)), grabAt = off(off(fling, fdir, Lb * Math.cos(phiUp) + DRAG.back), fdir - rs * Math.PI / 2, DRAG.side);
    const chase = { on: false, vs: 0 }; let knTo = null;
    {
      const p = g.player.pos, s0 = { x: p.x, z: p.z }, a = angOf(kn.pos, p), s1 = off(s0, a, 2.1), k0 = { x: kn.pos.x, z: kn.pos.z }, k1 = off(k0, a, .5);
      const m = { x: (fling.x + s1.x) / 2, z: (fling.z + s1.z) / 2 }, c = off(m, toCart + Math.PI / 2, 11.5); // then wide enough for her and Roye on the ground
      S.wait(.5).then(() => S.camTo(V3(c.x, cy + 3.2, c.z), V3(m.x, cy + .45, m.z), 1.6)); // (Roy 05.12: out wide sooner, was 1.1 s)
      let t = 0, kDone = false;
      let dust = 0;
      S.every((dt) => { // driven back across the stones on her feet, skidding; he follows the blow through with a half step
        if (chase.on) return false; // (Roy 05.12: from here on she runs after him, see CHASE)
        t += dt; const e = 1 - Math.pow(1 - Math.min(1, t / .45), 2.2), u = Math.min(1, t / .2);
        p.x = s0.x + (s1.x - s0.x) * e; p.z = s0.z + (s1.z - s0.z) * e; p.y = W.ground(p.x, p.z);
        if (!kDone) { kn.pos.x = k0.x + (k1.x - k0.x) * u; kn.pos.z = k0.z + (k1.z - k0.z) * u; kn.pos.y = W.ground(kn.pos.x, kn.pos.z); kDone = u >= 1; } // (then he is free to walk on)
        if ((dust -= dt) < 0 && t < .4) { dust = .07; S.fx(V3(p.x, p.y + .08, p.z), 4, { colors: ['#6a5a4a', '#8a7a64', '#a89874'], speed: 1.4, life: .5, gravity: 4, spread: .25 }); }
        return t < .45;
      });
      S.sfx('step', { heavy: true });
      await S.wait(.2); H.push = 0;
      knTo = S.walk(kn, grabAt, 4.2); // the blow through, he turns straight for Roye
      await S.wait(.2); S.sfx('step'); dn.stag = 0; dn.guard = 0; chase.on = true; // and she is already after him, her guard coming down as she goes
    }
    dn.reach = 1; dn.at = () => wp(rain.rig.torso, .2);
    { // CHASE (Roy 05.12): she runs after the knight, never quite reaching him (she keeps ~3 m behind) and stopping 4.2 m
      // short of the car's mark (vLim, the chase after the car's own limit; that chase stops at 3 m, so it still has a few strides to run)
      const vLim = off(land, toCart + Math.PI, 1.4), kw = V3();
      S.every((dt) => {
        if (!chase.on || !live) return false;
        const pv = g.player.pos, kp2 = rr.parent === g.scene ? kn.pos : rr.getWorldPosition(kw);
        const gap = Math.hypot(kp2.x - pv.x, kp2.z - pv.z), left = (vLim.x - pv.x) * Math.sin(toCart) + (vLim.z - pv.z) * Math.cos(toCart);
        const want = Math.max(0, Math.min(5.2, (gap - 3) * 2.4, (left - 4.2) * 2.4));
        chase.vs = want > chase.vs ? Math.min(want, chase.vs + dt * 10) : Math.max(want, chase.vs - dt * 12);
        const f = g.player.facing, da = angOf(pv, kp2) - f; g.player.facing = f + Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 8);
        pv.x += Math.sin(g.player.facing) * chase.vs * dt; pv.z += Math.cos(g.player.facing) * chase.vs * dt; pv.y = W.ground(pv.x, pv.z);
        const an = g.player.anim; an.moving = chase.vs > .3; an.run = chase.vs > 2.5; an.speed = Math.max(.5, chase.vs / 4.2);
        return true;
      });
    }
    await knTo;
    S.face(kn, dragTo); H.hair = 1;
    await S.wait(.1); // (was .25)
    S.sfx('crack'); S.shake(.4); S.sfx('v_hurt', { pitch: .7 });
    {
      let t = 0; // his head comes up off the stones in the fist
      await S.until(() => { t = Math.min(.2, t + 1 / 60); roye.phi = .06 + (phiUp - .06) * t / .2; return t >= .2; }); // (was .35 s)
    }
    // the drag: he walks back to the car, Rain behind him on his back, feet scraping, both hands at the fist, twisting
    H.drag = 1; kn.dragging = true; kn.rig.glareW = 0; g.__beat = 'drag'; // round 30 (Roy): head up, looking ahead as he goes
    S.every((dt) => {
      if (!kn.dragging) return false;
      const d = Math.hypot(dragTo.x - kn.pos.x, dragTo.z - kn.pos.z), st = Math.min(d, DRAG_V * dt), a = angOf(kn.pos, dragTo);
      if (d < .12) { kn.dragging = false; kn.anim.moving = false; return false; }
      kn.pos.x += Math.sin(a) * st; kn.pos.z += Math.cos(a) * st; kn.pos.y = W.ground(kn.pos.x, kn.pos.z);
      kn.facing = kn.rig.root.rotation.y = a; kn.anim.moving = true; kn.anim.speed = .3 * DRAG_V; // (the same stride for the speed as the old .45 at 1.5 m/s)
      const hand = off(off(kn.pos, a + Math.PI, DRAG.back), a + rs * Math.PI / 2, DRAG.side), c = Lb * Math.cos(roye.phi);
      roye.dir = a; roye.at.x = hand.x - Math.sin(a) * c + Math.sin(ct * 6) * .05; roye.at.z = hand.z - Math.cos(a) * c;
      if (Math.random() < dt * 6) S.fx(V3(roye.at.x, W.ground(roye.at.x, roye.at.z) + .1, roye.at.z), 2, { colors: ['#6a5a4a', '#8a7a64'], speed: 1, life: .5, gravity: 4 });
      // weighted to the two of them (Val stays at the edge of the frame), from a little behind them so the team isn't in the way
      const mx = kn.pos.x * .4 + roye.at.x * .35 + g.player.pos.x * .25, mz = kn.pos.z * .4 + roye.at.z * .35 + g.player.pos.z * .25, cc = off(off({ x: mx, z: mz }, toCart + Math.PI * .5, 9.5), toCart + Math.PI, 3.5);
      g.cam.tLook.set(mx, cy + .8, mz); g.cam.tPos.set(cc.x, cy + 4.6, cc.z); g.cam.locked = false;
      return true;
    });
    { // (Roy 05.12: said on the way now; neither of them turns to her for it, as the talk would turn them)
      const nt = [kn.rig.noTurn, rain.rig.noTurn]; kn.rig.noTurn = rain.rig.noTurn = true;
      await S.say('V', L('לא!', 'No!'));
      [kn.rig.noTurn, rain.rig.noTurn] = nt;
    }
    await S.until(() => !kn.dragging);
    roye.on = false; H.drag = 0; H.lie = 0; hw.lie = 0; H.hair = 0; hw.hair = 0; rain.anim.moving = false;
    rain.rig.root.rotation.order = 'XYZ';
    // Rain into the front of the car, the knight up behind him: a hand on Rain's shoulder, the spear back in the other
    S.sfx('door_cart', { open: false });
    ch.root.attach(rain.rig.root); rain.rig.root.position.set(-.3, .62, .42); rain.rig.root.rotation.set(0, 0, 0);
    ch.root.attach(rr); rr.position.set(.22, .6, -.32); rr.rotation.set(0, 0, 0);
    ch.rider.handR.add(spear.o); spear.o.position.copy(spear.p); spear.o.quaternion.copy(spear.q);
    H.kn = .5; kn.rig.glareW = 1;
    // aboard, Rain keeps turning to face her, whichever way the car points
    const rw = V3();
    S.every(() => { if (!live || rain.rig.root.parent !== ch.root) return false; rain.rig.root.getWorldPosition(rw); rain.rig.root.rotation.y = angOf(rw, g.player.pos) - ch.root.rotation.y; return true; });
    const camC = off(off(g.player.pos, toCart + Math.PI, 5), toCart + Math.PI / 2, 2);
    S.camTo(V3(camC.x, cy + 2.2, camC.z), V3(land.x, lgY + 2.4, land.z), 1.8);
    await S.say('rider', L('אם תלכי אחריו, רק תגרמי לו לסבול יותר.', "Follow him, and you'll only make him suffer more."));
    await S.say('rain', L('Val! אני אחזור! אני מבטיח!', "Val! I'll come back! I promise!"));
    // the team wheels round in a tight half circle (horses first, never backwards), then gallops and climbs away
    // into the dark; something small falls from the car as it comes about. V runs after it: she gains
    // on it while it turns, then it pulls away and lifts off, and she stumbles to a stop, her arm still out after him
    chase.on = false; // (Roy 05.12: her run after the knight ends here; the chase after the car below takes over)
    S.sfx('rumble'); S.shake(.7); gallop = 1;
    // v31 (Roy: "an unclear yellow circle; only the ring should be seen"): his ring as the item itself (weapons.js: the gold
    // band, its bezel and the teal stone), standing on its edge with its hole to the camera, instead of a flat unlit torus
    const ring = makeItemModel('rain_ring'); ring.scale.setScalar(.28); // (v31b, Roy: 70% smaller than before, a real ring's size beside her; Roy 05.12: 30% smaller again, .4 -> .28)
    ring.traverse((o) => { if (o.isMesh && o.material?.emissive && !o.userData.outline) { o.material = o.material.clone(); o.material.emissive.set('#6a4c10'); } }); // a warm glint in the night street
    ring.visible = false; g.scene.add(ring);
    const ringAt = { x: land.x, z: land.z };
    {
      let t = 0, h = ch.root.rotation.y, spd = 0, climb = 0, dropped = false, vy = 0;
      const turnT = 2, P0 = ch.root.position, pv = g.player.pos;
      S.every((dt) => {
        if (!live) return false;
        t += dt;
        if (t < turnT) { h += Math.PI / turnT * dt; spd = Math.min(5, spd + dt * 9); } // the far side from the camera first
        else spd = Math.min(28, spd + dt * 13);
        ch.root.rotation.y = h; P0.x += Math.sin(h) * spd * dt; P0.z += Math.cos(h) * spd * dt;
        climb += dt * (t < .7 ? 0 : t < turnT ? 1.4 : Math.min(16, 2 + (t - turnT) * 8)); P0.y = lgY + climb;
        // the chase from just behind her (only open square back there), aimed between her and the car so both stay in the
        // narrow lens (30 degrees); once it lifts away, from low and further back, and it climbs out of the frame
        {
          const late = t > 3, c = off(off(pv, toCart + Math.PI, late ? 12 : 7), toCart + Math.PI / 2, late ? 2.5 : 2), cp = V3(c.x, pv.y + (late ? .7 : 2.4), c.z);
          const dv = V3(pv.x, pv.y + .9, pv.z).sub(cp).normalize(), dc = V3(P0.x, P0.y + 1.2, P0.z).sub(cp).normalize();
          g.cam.tPos.copy(cp); g.cam.tLook.copy(dv.multiplyScalar(late ? 2.5 : 2).add(dc).normalize().multiplyScalar(20).add(cp)); // weighted to her: clear of the HUD at the bottom
        }
        g.cam.k = 3; g.cam.locked = false;
        if (!dropped && t > .8) { dropped = true; ring.visible = true; const q = off(P0, h + Math.PI, .6); ringAt.x = q.x; ringAt.z = q.z; ring.position.set(q.x, P0.y + .9, q.z); }
        if (dropped) {
          const gy0 = W.ground(ringAt.x, ringAt.z) + .045; vy += 9 * dt; ring.position.y = Math.max(gy0, ring.position.y - vy * dt);
          if (ring.position.y > gy0) { ring.rotation.y += dt * 9; ring.rotation.x += dt * 6; } else ring.rotation.set(Math.PI / 2, 0, .6); // tumbling down, then lying flat on the street like a dropped ring (v31b, Roy)
        }
        return t < 6 && live;
      });
      // V: after it (never past where it stood), her arm out to him, until it is out of reach
      const lim = off(land, toCart + Math.PI, 1.4); let vt = 0, vs = 0, trip = -1;
      dn.on = 0; dn.at = () => V3(P0.x, P0.y + 1.4, P0.z);
      S.every((dt) => {
        if (!live) return false;
        vt += dt;
        const left = (lim.x - pv.x) * Math.sin(toCart) + (lim.z - pv.z) * Math.cos(toCart), go = vt > .45 && t < turnT + .4 && left > 3;
        vs = go ? Math.min(6.6, vs + dt * 14) : Math.max(0, vs - dt * 7);
        if (vt > .45 && !go && trip < 0 && vs < 4.5) { trip = 0; dn.trip = 1; S.sfx('step'); S.fx(V3(pv.x, pv.y + .1, pv.z), 8, { colors: ['#6a5a4a', '#8a7a64'], speed: 1.6, life: .5, gravity: 5 }); }
        if (trip >= 0 && (trip += dt) > .5) dn.trip = 0;
        const f = g.player.facing, da = angOf(pv, P0) - f; g.player.facing = f + Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 6);
        pv.x += Math.sin(g.player.facing) * vs * dt; pv.z += Math.cos(g.player.facing) * vs * dt; pv.y = W.ground(pv.x, pv.z);
        const a = g.player.anim; a.moving = vs > .3; a.run = vs > 2.5; a.speed = Math.max(.5, vs / 4.2);
        return t < 6;
      });
      await S.wait(.9);
      await S.say('V', L('Roye! תחזיר אותו!', 'Roye! Bring him back!'));
      await S.until(() => t >= 5.4);
      Object.assign(g.player.anim, { moving: false, run: false });
    }
    live = false; g.scene.remove(ch.root); delete g.speakers.rider; delete g.npcs.rider;
    rain.rig.tick = rt0; H.kn = 0; dn.reach = 0; dn.trip = 0;
    // she drops to her knees, hands over her face, and cries
    H.sob = 1; setBrows(vr); // (the scowl gone: she cries)
    // a hard cut to a low close-up in front of her (the look was still far up the sky with the chariot)
    // (the camera's near plane is 4m out, so a "close-up" stands 8m off, in front of her and a little to the side)
    const vp = g.player.pos, vy = g.player.pos.y; S.face(g.player, off(vp, toCart, 5));
    const camD = off(off(vp, toCart, 7.6), toCart + Math.PI / 2, 2.2);
    S.camTo(V3(camD.x, vy + 2.5, camD.z), V3(vp.x, vy - .45, vp.z), 1.2); // looking a little below her, so the dialogue box leaves her knees in view
    g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true;
    S.music('fate');
    await S.wait(3.6); // (round 30: her crying shown, not narrated)
    shown = 0; S.every((dt) => { shown = Math.min(stars.n, shown + dt * 120); stars.pts.geometry.setDrawRange(0, Math.floor(shown)); return shown < stars.n; });
    frozen = false;
    for (const l of ST.refs.lanterns || []) { l.flame.rotation.x = 0; l.flame.scale.set(1, 1, 1); }
    await S.wait(1.6);
    await S.say('V', L('...הטבעת שלו.', '...His ring.'));
    H.sob = 0; g.player.anim.kneel = false; vr.legL.rotation.z = vr.legR.rotation.z = 0;
    S.camFollow(1.5);
    g.player.walkTarget = false;
    S.setCutscene(false);
    S.objective(L('הרימי את מה שנפל', 'Pick up what fell'));
    await S.interact({ x: ringAt.x, y: lgY, z: ringAt.z }, L('להרים את הטבעת', 'Pick up the ring'), 2, 1.1);
    g.scene.remove(ring); S.give('rain_ring', 1);
    S.objective(null);
    S.setCutscene(true);
    g.player.anim.kneel = true;
    await S.wait(1.6);
    g.player.anim.kneel = false;
    await S.wait(.4);
    vr.tick = vr0;
    // she goes inside; she doesn't sleep (round 22, Roy)
    S.setCutscene(false);
    S.objective(L('היכנסי הביתה', 'Go into the house'));
    const door = ST.refs.door || off(ST.house, ST.sea, 3.4);
    await S.interact({ x: door.x, z: door.z }, L('להיכנס הביתה', 'Go inside'), 3.4, 1.6, undefined, { door: true });
    S.objective(null);
    S.setCutscene(true);
    await S.fade(1, .8);
    stars.pts.removeFromParent(); S.removeNpc('rain');
    await S.narrate([
      L('כל הלילה היא לא עצמה עין.', "She didn't sleep all night."),
      L('היא לא ידעה מי לקח אותו, או לאן. רק שהיא תחזיר אותו הביתה.', "She didn't know who took him, or where. Only that she would bring him home."),
      L('גם דרך ממלכת המתים. גם מול זאוס עצמו.', 'Even through the kingdom of the dead. Even before Zeus himself.'),
      L('גם אם תצטרך את עזרת היצור המסוכן ביותר ביוון:', 'Even with the help of the most dangerous creature in Greece:'),
      { big: true, text: L('מדוזה.', 'Medusa.') },
    ]);
  }

  // the morning: everything they saved, spent in Elaia on what the road needs (shops.js holds the stock and the prices).
  // round 23 (Roy): a sword and a shield, the black battle dress and Charge (campaign, Roy 06.12: Charge is hers from the start, not
  // bought); each goes on her at the stall, the sellers on her list wear a "?", and when the last thing is bought the road simply
  // starts (no going home to change)
  async morning(S, g) {
    const ST = layout(), sky = g.world.sky, p = g.player, H = g.hero;
    S.setCutscene(true); if (g.fadeV < .5) await S.fade(1, .6);
    sky.hour = 7.2; sky.frozen = false;
    await g.teleport(ST.vAt.x, ST.vAt.z); p.facing = ST.sea + Math.PI;
    setOutfit(p.rig, 'home');
    g.checkpoint = { x: ST.vAt.x, z: ST.vAt.z };
    const town = g.poiTowns?.find((q) => q.id === 'elaia'), spots = town && g.tradeSpots ? g.tradeSpots(town) : [];
    // Roy 06.12 (campaign, Divine Paths: "no need to go through the temple to buy a skill"): the temple is off her list; the first skill
    // is hers from the start and its card shows once she is ready (below). Online's prologue keeps Charge at the temple
    const T0 = tutStart(g, g.divine ? null : STARTER(), spots.map((q) => q.role));
    H.items.drachma = tutLeft(g); g.syncHud?.(true); // exactly enough for what is left on her list, set for this moment only
    tutApply(g); // (a reload in the middle of the list: what she bought is on her again)
    // nothing she hasn't bought shows on her (a new game's hero owns the village spear; the sword brings its own aspis)
    S.every(() => { tutHold(g); return !T0.done; });
    // the "!" over each seller still on her list (quests.js draws npc.tutSign over the head, maps.js on the map)
    const signs = () => {
      for (const n of g.villagers?.values?.() || []) if (n.place === T0.place) n.tutSign = !T0.done && tutRoleLeft(g, n.role);
      if (town?.priestStub) town.priestStub.tutSign = !T0.done && tutRoleLeft(g, 'priest');
    };
    signs();
    S.camFollow(50);
    await S.fade(0, 1.2);
    await S.say('V', L('אין לי כלום. לא חרב, לא מגן, אפילו לא בגד לדרך. אז אני לוקחת את כל מה שחסכנו, וקונה את מה שצריך.', "I have nothing. No sword, no shield, not even clothes for the road. So I'm taking everything we saved, and buying what I need."));
    if (!H.count('canned_meat') && !T0.meat) { // Rain's tin, taken from the shelf before she goes out (it wins Cerberus over)
      T0.meat = 1; S.give('canned_meat', 1);
      await S.say('V', L('ובשר משומר, כמו ש-Roye תמיד אמר. ליתר ביטחון.', 'And canned meat, like Roye always said. Just in case.'));
    }
    S.setCutscene(false);
    S.toast(L('<b>כל החסכונות</b> מספיקים בדיוק לרשימה. המוכרים עם <b>!</b> מחכים לך.', '<b>All the savings</b> cover your list exactly. The sellers with a <b>!</b> are waiting for you.', '<b>Todos los ahorros</b> cubren tu lista justo. Los vendedores con un <b>!</b> te esperan.'), 7000); // (they wear the gold '!', round 33)
    // the arrow goes to the nearest trade she still needs; the list shows what is left
    const ITEM = { sword: L('חרב', 'a sword'), shield: L('מגן', 'a shield'), dress: L('שמלת קרב', 'a battle dress'), charge: L('כישור', 'a skill') };
    const list = () => { const L0 = T0.want.map((k) => (T0.got[k] ? '✓ ' : '') + t(ITEM[k])); return L(`קני בעיר: ${L0.join(' · ')}`, `Buy in town: ${L0.join(' · ')}`); };
    let shown = '';
    while (!tutDone(g)) {
      // round 24 (Roy): no gold star on the nearest one; every seller on the list wears the same "!"
      this.setGoal(null);
      const k = JSON.stringify(T0.got); if (k !== shown) { shown = k; S.objective(list()); }
      signs();
      await Promise.race([S.wait(1), S.until(() => JSON.stringify(T0.got) !== shown)]);
    }
    S.objective(list()); this.setGoal(null);
    await S.wait(1.2); // a moment to see the last thing marked as hers, then the shop closes by itself
    g.ui.closeShop?.();
    await S.until(() => !g.ui.modal && !g.cutscene);
    // round 24 (Roy): the last thing bought in the temple: she walks out first, and the road starts outside
    if (g.world.realm) { S.objective(L('צאי מהמקדש', 'Leave the temple')); await S.until(() => !g.world.realm && !g.cutscene); await S.wait(.6); }
    T0.done = true; signs(); H.arm?.(); g.player.equip?.(H.weapon); // (everything she bought shows from here on; arm: a town with no weaponsmith left her bare, rpg.js)
    S.objective(null);
    g.autosave?.();
    await S.say('V', L('חרב, מגן, השמלה השחורה. אני מוכנה. מחכה לי, Roye.', "Sword, shield, the black dress. I'm ready. Wait for me, Roye."));
    await g.divine?.firstSkill?.(); // Roy 06.12 (campaign): the first skill's card, before chapter 1 (js/divine/runtime.js; once per save)
    // round 22 (Roy): one short card on what comes later (Roy 06.12, campaign: no town sells a skill there, so the line names none)
    const up = g.divine ? L('<b>רק ההתחלה.</b> בערים יש נשק וציוד טובים יותר, והנפחים קונים שלל.', '<b>Only the start.</b> Towns sell better weapons and gear; smiths buy your hunt.')
      : L('<b>רק ההתחלה.</b> בערים יש נשק, ציוד וכישורים טובים יותר, והנפחים קונים שלל.', '<b>Only the start.</b> Towns sell better weapons, gear and skills; smiths buy your hunt.');
    if (g.ui.tip) g.ui.tip('upgrade', up); else S.toast(t(up), 9000);
  }

  // ------------------------------------------------------------ CHAPTER 1: The Temple of Faceless Athena
  async ch1(S, g) {
    const ST = layout(), W = g.world, TP = T.PLACES.temple;
    const goTemple = () => this.setGoal(ST.priestess, TP.name, 1, L('הכוהנת מחכה במקדש', 'The priestess waits at the temple'));
    goTemple();
    const pr = S.npc('priestess', makePriestess(), ST.priestess, ST.templeFace);
    let garden = null;
    await this.beat('c1_card', async () => {
      S.setCutscene(true);
      await S.fade(0, 1);
      S.card(ACT1, L('פרק 1: מקדש אתנה ללא פנים', 'Chapter 1: The Temple of Faceless Athena'));
      await S.wait(3.8);
      await S.talk([
        ['V', L('העיר המשיכה בשגרה, כאילו אף אחד לא נעלם.', 'The town just carried on, as if nobody had vanished.')],
        ['V', L('אם מישהו יודע למה אלים לוקחים אדם, זאת אתנה, אלת החוכמה.', "If anyone knows why gods take a man, it's Athena, goddess of wisdom.")],
      ]);
      S.setCutscene(false);
      hint(S, 'map', S.isTouch() ? L('נגיעה במפה הקטנה פותחת את המפה. כוכב הזהב מראה לאן הולכים.', 'Tap the minimap for the map. The gold star shows the way.')
        : L(`${kb('M')} פותח את המפה. כוכב הזהב מראה לאן הולכים.`, `${kb('M')} opens the map. The gold star shows the way.`), 7000);
    });
    const climb = L('עלי אל מקדש אתנה שעל הגבעה', "Climb to Athena's temple on the hill");
    S.objective(climb);
    await this.beat('c1_f1', async () => {
      const f = await onRoad(S, g, ST.c1f1, 9);
      S.setCutscene(true);
      await S.say('V', L('עקבות שחורים על השביל... המרכבה עברה כאן.', 'Black tracks on the path... the chariot came this way.'));
      S.setCutscene(false);
      combatToast(S);
      const a = rdir(roadIdx(f)), q = (d, s) => off(off(f, a, d), a + Math.PI / 2, s);
      await S.fight([{ type: 'hound', at: q(7, -3) }, { type: 'hound', at: q(8, 3) }, { type: 'hound', at: q(10, 0), delay: 1.5 }], { after: 'temple' });
      S.objective(climb);
    });
    await this.beat('c1_f2', async () => {
      const f = await onRoad(S, g, ST.c1f2, 9);
      hint(S, 'block', S.isTouch() ? L('אויב מתכונן להכות? <b>מגן</b> או <b>גלגול</b>.', 'Enemy winding up? <b>SHIELD</b> or <b>ROLL</b>.')
        : L(`אויב מתכונן להכות? קליק ימני למגן, או ${kb('Space')} לגלגול`, `Enemy winding up? Right click to shield, or ${kb('Space')} to roll`), 6000);
      const a = rdir(roadIdx(f)), q = (d, s) => off(off(f, a, d), a + Math.PI / 2, s);
      await S.fight([{ type: 'hound', at: q(6, -4) }, { type: 'hound', at: q(6, 4) }, { type: 'hound', at: q(-4, -2), delay: 1 }, { type: 'hound', at: q(9, 2), delay: 1 }], { after: 'temple' });
      S.objective(climb);
    });
    await this.beat('c1_priestess', async () => {
      const gate = off(ST.temple, ST.templeFace, 30);
      garden = waterGarden(S, g, ST, pr); // she is busy with her flowers when V comes up the avenue (round 15, Roy)
      await S.reach(gate, 12);
      this.wake('temple');
      S.setCutscene(true);
      await S.say('V', L('לפסלים אין פנים. לא שבורים... כאילו אף פעם לא היו להם.', 'The statues have no faces. Not broken... as if they never had any.'));
      { // a look up the avenue at her, watering the flowers in front of the temple
        const q = pr.pos, a = angOf(q, g.player.pos), c = off(off(q, a, 9), a + Math.PI / 2, 3), gy = W.ground(q.x, q.z);
        S.camTo(V3(c.x, gy + 4.2, c.z), V3(q.x, gy + .4, q.z), 1.6);
        await S.wait(2.6);
        S.camFollow(2.5);
      }
      S.setCutscene(false);
      S.objective(L('דברי עם הכוהנת', 'Talk to the priestess'));
      await S.interact(pr.pos, L('לדבר עם הכוהנת', 'Talk to the priestess'), 3.4, undefined, 'story', { sign: '?' });
      S.objective(null);
      S.setCutscene(true);
      // V walks up on her mid-pour: she finishes with the plant first, then turns round
      S.face(g.player, pr.pos);
      const busy = garden.stop();
      twoShot(S, g, g.player.pos, pr.pos, 2, off(ST.temple, ST.templeFace, 40));
      await S.say('priestess', L('רגע... הכלניות נעלבות כשעוצרים באמצע.', 'One moment... the anemones sulk if I stop halfway.'));
      await busy;
      S.face(pr, g.player.pos);
      S.music('temple');
      await S.talk([
        ['V', L('סליחה שאני מפריעה. זה דחוף.', "Sorry to interrupt. It's urgent.")],
        ['priestess', L('זה תמיד דחוף. אני מקשיבה.', "It always is. I'm listening.")],
      ]);
      garden.setDown();
      await S.talk([
        ['V', L('לקחו את בעלי, Roye. אני צריכה לדעת מי.', 'My husband, Roye, was taken. I need to know who.')],
        ['priestess', L('הטבעת שבידך נגעה במקום שגם לאלים אסור להיכנס אליו.', 'The ring in your hand touched a place even gods may not enter.')],
        ['priestess', L('לפני הטיטאנים, לפני שזאוס, פוסידון והאדס חילקו את העולם, הייתה הראשית, שם נולד הגבול בין חיים למוות.', 'Before the Titans, before Zeus, Poseidon and Hades split the world, there was the Origin, where life and death were divided.')],
        ['priestess', L('שבעה חותמים במעמקי העולם. כל עוד הם שלמים, כל אל שולט בתחומו. ומישהו שובר אותם.', 'Seven seals lie under the world. While they hold, each god keeps his realm. And someone is breaking them.')],
        ['V', L('ומה הקשר של Roye?', 'And what has Roye to do with it?')],
        ['priestess', L('אולי הוא יכול לפתוח את החותם האחרון. אולי רק הוא יכול לעצור את זה. ואולי...', 'Perhaps he can open the last seal. Perhaps only he can stop it. Or perhaps...')],
        ['V', L('אולי מה?', 'Maybe what?')],
        ['priestess', L('אולי מישהו רוצה שאת תצאי לדרך.', 'Maybe someone wants you out on the road.')],
        ['V', L('אז זה עבד.', 'Then it worked.')],
        ['priestess', L('לשם אין דרך רגילה. תצטרכי שלושה דברים: מטבע שמכיר את המתים, חוט גורל קרוע, ואבן שלא הופכת לאבן.', "No ordinary road goes there. You'll need three things: a coin that knows the dead, a torn thread of fate, and a stone that makes no statues.")],
        ['priestess', L('את הראשון מכארון. את השני מהמוירות. ואת השלישי... רק ממדוזה.', 'The first from Charon. The second from the Fates. The third... only from Medusa.')],
      ]);
      const c = await S.choose('V', L('מדוזה? זאת שהמבט שלה הופך לאבן?', 'Medusa? Whose stare turns people to stone?'), [
        L('איך מפלצת כזאת תעזור לי להציל אותו?', 'How could a monster like that help me save him?'),
        L('אז אני הולכת אליה.', "Then I'm going to her."),
      ]);
      if (c === 0) await S.say('priestess', L('שאלה לא נכונה. שאלי מי לימד אותך שמדוזה היא המפלצת.', 'Wrong question. Ask who taught you that Medusa is the monster.'));
      else await S.say('priestess', L('יופי. רק זכרי: מי שלימד אותך לפחד ממנה לא סיפר הכול.', "Good. Remember: whoever taught you to fear her didn't tell it all."));
      const gift = SKILLS[FIRST_GIFT()];
      await S.say('priestess', L(`קחי את המפה, הדרך לאכרון מסומנת בה. ומתנה מאתנה: ${gift.name.he}.`, `Take this map; the road to the Acheron is marked. And Athena's gift: ${gift.name.en}.`));
      S.sfx('magic'); S.flash(.3, '#ffe2b0');
      g.learnSkill(gift.id);
      S.camFollow(3);
      S.setCutscene(false);
      g.checkpoint = { x: ST.priestess.x, z: ST.priestess.z };
    });
    // the raven on the road north
    const HP = T.PLACES.heroes;
    this.setGoal(ST.feather, HP.name, 1, L('הדרך צפונה, אל עמק הגיבורים', 'The road north, to the valley of heroes'));
    await this.beat('c1_raven', async () => {
      S.objective(L('המשיכי בדרך צפונה', 'Keep following the road north'));
      let fp = await onRoad(S, g, ST.feather, 6);
      if (fp !== ST.feather) fp = off(g.player.pos, g.player.facing, 2.5); // she came by another way: it lies at her feet
      S.objective(null);
      S.setCutscene(true);
      const gy = W.ground(fp.x, fp.z);
      const feather = box(g.scene, .1, .04, .45, '#15131c', fp.x, gy + .06, fp.z);
      await S.say('V', L('נוצה שחורה...', 'A black feather...'));
      S.sfx('magic');
      for (let i = 0; i < 18; i++) S.fx(V3(fp.x, gy + .3, fp.z), 3, { colors: ['#2a2440', '#15131c'], speed: 1.5, gravity: -2, life: 1.2, size: .2 });
      g.scene.remove(feather);
      await S.wait(.8);
      // the feather becomes a raven already on the wing: it beats up out of the smoke and circles over the road while it speaks
      const rv = makeRaven(); rv.root.position.set(fp.x, gy + .2, fp.z); rv.root.rotation.y = angOf(fp, g.player.pos); g.scene.add(rv.root); S.speaker('raven', rv);
      rv.fly = true; rv.circle = true; let ra = 0;
      S.every((dt) => {
        const tt = performance.now() / 1000; rv.wl.rotation.z = Math.sin(tt * 14) * .5 * (rv.fly ? 1 : .1); rv.wr.rotation.z = -rv.wl.rotation.z;
        if (rv.circle) { ra += (dt || .016) * 1.6; rv.root.position.set(fp.x + Math.sin(ra) * 2.2, Math.min(gy + 3.2, rv.root.position.y + (dt || .016) * 4), fp.z + Math.cos(ra) * 2.2); rv.root.rotation.y = ra + Math.PI / 2; }
        return rv.root.parent != null;
      });
      S.sfx('caw');
      await S.say('raven', L('רוצה להגיע למתים? לכי למקום שבו נהר נשפך לנהר. ואל תסמכי על קיצורי דרך.', 'To reach the dead, go where one river pours into another. And trust no shortcut.'));
      rv.circle = false; S.sfx('caw');
      const north = rdir(ST.road.ti + 14);
      rv.root.rotation.y = north;
      // round 30 (Roy: a stall after the raven's line): it used to climb away a fixed step per frame (four seconds and more of
      // nothing, the controls locked) before she spoke. Now it beats off north on the clock while she says her line
      // straight after it, and she has the road back as soon as she has said it
      delete g.speakers.raven; g.dlgPartner = null; // (her line is to herself: no talk shot swinging after a bird in the sky)
      S.every((dt) => {
        if (!rv.root.parent) return false;
        rv.root.position.x += Math.sin(north) * 9 * dt; rv.root.position.z += Math.cos(north) * 9 * dt; rv.root.position.y += 3.2 * dt;
        if (rv.root.position.y > gy + 16) { g.scene.remove(rv.root); return false; }
        return true;
      });
      await S.wait(.5);
      await S.say('V', L('צפונה. Roye, אני בדרך.', "North. Roye, I'm coming."));
      S.setCutscene(false);
    });
    garden?.dispose(); S.removeNpc('priestess');
  }

  // ------------------------------------------------------------ CHAPTER 2: The Road of Dead Heroes
  async ch2(S, g) {
    const ST = layout(), W = g.world, HP = T.PLACES.heroes, AP = T.PLACES.acheron;
    let philon = null;
    const ph = S.npc('philon', makePhilon(), ST.philon, angOf(ST.philon, ST.camp));
    const joinPhilon = () => {
      if (philon) return;
      const at = g.npcs.philon ? g.npcs.philon.pos : off(g.player.pos, g.player.facing + Math.PI, 2);
      const rig = g.npcs.philon ? g.npcs.philon.rig : makePhilon();
      delete g.npcs.philon;
      philon = S.ally(rig, at.x, at.z); g.speakers.philon = rig;
    };
    if (this.done.has('c2_philon')) joinPhilon(); else ph.anim.kneel = true;
    const valley = L('המשיכי צפונה דרך עמק הגיבורים', 'Head north through the valley of heroes');
    await this.beat('c2_card', async () => {
      this.setGoal(ST.camp, HP.name, 2, L('מדורה בפתח העמק', 'A campfire at the mouth of the valley'));
      S.card(ACT1, L('פרק 2: דרך הגיבורים המתים', 'Chapter 2: The Road of Dead Heroes'));
      await S.wait(3.6);
      S.objective(L('לכי בדרך אל עמק הגיבורים', 'Follow the road to the valley of heroes'));
    });
    // halfway up the road, smoke over the hills: shown from afar, left for later (poi.js planVistas puts it there)
    await this.beat('c2_vista', async () => {
      const v = (g.vistas || []).find((q) => q.story);
      if (!v || g.flags['vista_' + v.id]) return;
      const at = rpt(v.roadIdx - 6), near = (q, r) => Math.hypot(g.player.pos.x - q.x, g.player.pos.z - q.z) < r;
      await S.until(() => !g.player.dead && !g.storyFight && !g.cutscene && (near(at, 18) || near(ST.camp, 60)));
      if (!near(at, 18) || !g.vistas_) return;
      S.setCutscene(true);
      await g.vistas_.reveal(v);
      await S.say('V', L('עשן... מישהו בצרה. סימנתי במפה, אחזור לבדוק.', "Smoke... someone's in trouble. It's on my map; I'll come back."));
      S.setCutscene(false);
    });
    await this.beat('c2_philon', async () => {
      this.setGoal(ST.camp, HP.name, 2, L('מדורה בפתח העמק', 'A campfire at the mouth of the valley'));
      await S.reach(ST.camp, 22);
      S.setCutscene(true);
      await S.say('V', L('בעמק הזה עברו הרקלס, אורפאוס ותזאוס בדרך אל המתים. ומישהו הדליק כאן מדורה.', 'Heracles, Orpheus and Theseus walked this valley to the dead. Someone lit a fire here.'));
      S.setCutscene(false);
      S.objective(L('גשי למדורה', 'Head over to the campfire'));
      await S.interact(ST.philon, L('לדבר עם הזקן', 'Talk to the old man'), 3, undefined, 'story', { sign: '?' });
      S.objective(null);
      S.setCutscene(true);
      ph.anim.kneel = false; S.face(ph, g.player.pos); S.face(g.player, ph.pos);
      await S.talk([
        ['philon', L('אל תפחדי. אילו רציתי לפגוע בך, כבר הייתי עושה את זה.', "Don't be afraid. If I meant you harm, I'd have done it already.")],
        ['philon', L('שמי פילון. נלחמתי בתבאי. היום אני רק מחפש את הדרך הביתה.', "I'm Philon. I fought at Thebes. Now I'm just looking for the way home.")],
        ['V', L('אני Val. לקחו את בעלי, ואני יורדת אל המתים כדי למצוא אותו.', "I'm Val. My husband was taken, and I'm going to the dead to find him.")],
        ['philon', L('למתים, עם חרב שעוד לא ראתה קרב. אמיצה.', "To the dead, with a sword that's never seen a fight. Brave.")],
        ['philon', L('הדרך שלי עוברת באותו עמק. אצטרף, ואלמד אותך לשמוע צעדים מאחורי סלעים.', "My road runs through that valley too. I'll come, and teach you to hear steps behind rocks.")],
      ]);
      joinPhilon();
      S.music('valley');
      S.setCutscene(false);
      g.checkpoint = { x: ST.camp.x, z: ST.camp.z }; g.autosave?.(); // after a talk this long, a fall shouldn't send her back down the road
      S.toast(L('פילון נלחם לצדך.', "Philon's fighting alongside you."), 3500);
      this.wake('heroes');
    });
    this.setGoal(ST.atropos, HP.name, 2, L('בקצה העמק עומדת אחת המוירות', 'At the end of the valley stands one of the Fates'));
    S.objective(valley);
    await this.beat('c2_f1', async () => {
      const f = await onRoad(S, g, ST.c2f1, 9);
      S.setCutscene(true);
      await S.say('philon', L('ששש. מתכת חלודה. צללים של מי שנפלו פה ושכחו את שמם.', 'Shh. Rusty metal. Shades of the fallen who forgot their names.'));
      S.setCutscene(false);
      const a = rdir(roadIdx(f)), q = (d, s) => off(off(f, a, d), a + Math.PI / 2, s);
      await S.fight([{ type: 'shade', at: q(6, -4) }, { type: 'shade', at: q(6, 4) }, { type: 'hound', at: q(9, 0), delay: 1.2 }, { type: 'hound', at: q(-2, -5), delay: .5 }], { after: 'valley' });
      S.setCutscene(true);
      await S.talk([
        ['philon', L('אכילס כמעט לא היה מנוצח, ונפל. אורפאוס הגיע עד המתים, ואיבד את אהובתו.', 'Achilles was nearly unbeatable, and fell. Orpheus reached the dead, and lost his love.')],
        ['philon', L('כוח לא מבטיח ניצחון. לפעמים הוא רק גורם לחשוב שהכול מותר.', 'Strength promises no victory. Sometimes it just makes you think anything goes.')],
        ['V', L('איבדת מישהו, פילון?', 'Did you lose someone, Philon?')],
        ['philon', L('מי שהולך מספיק זמן, תמיד מאבד מישהו.', 'Walk long enough, and you always lose someone.')],
        ['philon', L('החרב שלך חדשה. שלי עברה איתי את כל הדרך מתבאי, ולא בגדה בי אף פעם. קחי אותה.', "Your sword is new. Mine came with me all the way from Thebes and never let me down. Take it.")],
        ['philon', L('לי מספיק המקל. מגן בשמאל, חרב בימין, כמו שאת כבר עושה.', "My staff's enough for me. Shield left, sword right, just as you already do.")],
      ]);
      S.give('village_blade', 1); // Philon's sword (round 23: she sets out with the sword and shield she bought in Elaia)
      S.setCutscene(false);
      S.objective(valley);
    });
    await this.beat('c2_f2', async () => {
      const f = await onRoad(S, g, ST.c2f2, 9), a = rdir(roadIdx(f)), q = (d, s) => off(off(f, a, d), a + Math.PI / 2, s);
      await S.fight([{ type: 'shade', at: q(5, -4) }, { type: 'shade', at: q(5, 4) }, { type: 'shade', at: q(8, 0), delay: 1 }, { type: 'hound', at: q(-3, 5), delay: 1 }, { type: 'hound', at: q(-3, -5) }], { after: 'valley' });
      S.setCutscene(true);
      await S.talk([
        ['philon', L('את נלחמת רק עם הידיים. כשמקיפים אותך, תסתובבי מהמותניים. ככה.', "You fight with your arms alone. When they surround you, turn from the hips. Like this.")],
      ]);
      g.learnSkill('whirl');
      S.setCutscene(false);
      S.objective(valley);
    });
    await this.beat('c2_ruins', async () => {
      const bp = await onRoad(S, g, ST.ruins, 8);
      S.setCutscene(true);
      // Roy r24: the shot used to sit low behind a rise and show the mist through a hillside, and lasted 1.2 s. Now: the first
      // candidate position (high behind her, then from either side, then higher) with open sight to the spot, and 4 s of it
      const gy = W.ground(bp.x, bp.z), a = rdir(roadIdx(bp)), ahead = off(bp, a, 5), ly = gy + 1.2;
      const clear = (c) => { for (let i = 1; i < 16; i++) { const k = i / 16, x = c.x + (ahead.x - c.x) * k, z = c.z + (ahead.z - c.z) * k, y = c.y + (ly - c.y) * k; if (W.ground(x, z) + 1.2 > y) return false; } return true; };
      const cands = [[11, 0, 9], [12, 1.2, 10], [12, -1.2, 10], [14, 0, 14], [16, 1.2, 16], [16, -1.2, 16], [20, 0, 12]].map(([d, s2, h]) => { const c = off(off(bp, a + Math.PI, d), a + Math.PI / 2, s2 * 5); return V3(c.x, Math.max(W.ground(c.x, c.z), gy) + h, c.z); });
      const cam = cands.find(clear) || cands[cands.length - 1];
      S.camTo(cam, V3(ahead.x, ly, ahead.z), 1.2);
      for (let i = 0; i < 60; i++) { const q = off(off(bp, a, 3 + Math.random() * 9), a + Math.PI / 2, (Math.random() - .5) * 12); S.fx(V3(q.x, W.ground(q.x, q.z) + .4, q.z), 1, { colors: ['#9a94a8', '#b4aec0'], speed: .5, gravity: -.25, life: 3.8, size: .24 }); }
      S.sfx('rumble', { vol: .5 });
      await S.wait(2.2);
      S.camTo(V3(cam.x + (ahead.x - cam.x) * .25, cam.y - 1.5, cam.z + (ahead.z - cam.z) * .25), V3(ahead.x, ly, ahead.z), .35); // a slow push-in
      await S.wait(2.2);
      S.camFollow(3);
      await S.say('philon', L('משהו בערפל... תתרחקי! אלה לא צללים!', "Something in the mist... back off! Those aren't shades!"));
      S.setCutscene(false);
      S.objective(L('החזיקי מעמד מול הלוחמים חסרי הפנים', 'Survive the faceless warriors'));
      let hinted = false;
      g.onMimicBlock = async () => {
        if (hinted) return; hinted = true;
        hint(S, 'mirror', S.isTouch()
          ? L('המגן שלהם עוצר הכול מלפנים, והם מחקים אותך. <b>גלגול</b>, והם יסתובבו ויחשפו את הגב.', "Their shields stop everything from the front, and they copy you. <b>ROLL</b> and they'll turn and bare their backs.")
          : L(`המגן שלהם עוצר הכול מלפנים, והם מחקים אותך. התגלגלי (${kb('Space')}) והם יסתובבו ויחשפו את הגב.`, `Their shields stop everything from the front, and they copy you. Roll (${kb('Space')}) and they'll turn and bare their backs.`), 9000);
      };
      const q = (d, s) => off(off(bp, a, d), a + Math.PI / 2, s);
      // "survive": if she can't crack them, after a while they melt back into the mist and the road goes on
      await S.fight([{ type: 'mimic', at: q(3, -3) }, { type: 'mimic', at: q(3, 3) }, { type: 'mimic', at: q(5.5, 0), delay: 2 }], { after: 'valley', survive: 80 });
      S.objective(null);
      S.setCutscene(true);
      await S.talk([
        ['V', L('הם לא תקפו מיד. הם למדו איך אני נלחמת.', "They didn't attack at once. They studied how I fight.")],
        ['V', L('פילון, תראה. שלושה ראשים. אותו סימן כמו על המרכבה.', 'Philon, look. Three heads. The same mark as on the chariot.')],
      ]);
      if (philon) S.face(philon, bp);
      await S.say('none', L('פילון בוחן את הסימן. לרגע, פניו משתנות.', 'Philon studies the mark. His face changes.'));
      await S.say('philon', L('אנחנו צריכים לזוז.', 'We should get moving.'));
      const c = await S.choose('V', L('הוא לא מסביר למה.', "He doesn't say why."), [L('אתה מכיר את הסימן הזה?', 'You know this mark?'), L('(לא לשאול. עוד לא.)', "(Don't ask. Not yet.)")]);
      if (c === 0) await S.say('philon', L('אני מכיר הרבה סימנים שעדיף לשכוח. בואי, הנהר לא יחכה.', "I know many marks better forgotten. Come, the river won't wait."));
      else await S.say('V', L('(יש לו סוד. אבל קודם Roye.)', '(He has a secret. But Roye comes first.)'));
      S.setCutscene(false);
    });
    await this.beat('c2_atropos', async () => {
      this.setGoal(ST.atropos, HP.name, 2, L('פסל של אחת המוירות', 'A statue of one of the Fates'));
      S.objective(L('לכי לפסל שבקצה העמק', 'Go to the statue at the end of the valley'));
      await S.reach(ST.atropos, 6);
      await S.until(() => ST.refs.atropos);
      S.objective(null);
      S.setCutscene(true);
      S.music('fate');
      // Roy r24 ("stuck when talking to the statue"): riding in, the walk below never ended (the horse drives her position), so the
      // scene hung before the first line. She slides off first, and the walk is capped so nothing here can wait forever.
      if (g.player.mounted) g.vehicles.dismount(true, true);
      const yp = ST.atropos, gy = W.ground(yp.x, yp.z), at = ST.refs.atropos, front = off(yp, yp.face, 3.2), cam = off(off(yp, yp.face, 9), yp.face + Math.PI / 2, 3);
      S.camTo(V3(cam.x, gy + 6, cam.z), V3(yp.x, gy + 2.2, yp.z), 1.5);
      await S.say('none', L('בקצה העמק, פסל אישה עם מספריים וחוט: אטרופוס, אחת המוירות.', "At the valley's end, a stone woman with shears and thread: Atropos, a Fate."));
      await Promise.race([S.walk(g.player, front, 3), S.wait(6)]);
      g.player.pos.x = front.x; g.player.pos.z = front.z; g.player.snapGround?.();
      S.face(g.player, yp);
      const e1 = box(at.head, .1, .06, .02, '#cfe6ff', -.09, .25, .21, { basic: true }), e2 = box(at.head, .1, .06, .02, '#cfe6ff', .09, .25, .21, { basic: true });
      S.sfx('magic'); S.flash(.3, '#cfe6ff');
      await S.talk([
        ['atropos', L('הגעת מוקדם מדי.', "You're early. Too early.")],
        ['V', L('אני מחפשת את בעלי.', "I'm looking for my husband.")],
        ['atropos', L('כולם מחפשים מישהו שאיבדו. מעטים רוצים לשמוע את המחיר.', 'Everyone seeks someone lost. Few want to hear the price.')],
        ['V', L('ומה המחיר?', 'What is the price?')],
        ['atropos', L('כל חוט שתשני ימשוך איתו חוט אחר.', 'Every thread you change pulls another with it.')],
        ['V', L('אני לא זזה בלי תשובות.', "I won't leave without answers.")],
      ]);
      // round 23 (Roy): no more bar of white between them (a 2.6 m box stood in for the thread and read as a strip of
      // light); the silver thread shows as a glint gathering in her hand
      const hand = off(g.player.pos, g.player.facing, .45);
      S.fx(V3(hand.x, gy + 1.2, hand.z), 18, { colors: ['#e8eef8', '#cfe6ff', '#ffffff'], speed: .8, life: .9, gravity: -.6, size: .05 });
      S.sfx('thread');
      await S.say('none', L('Val אוחזת בחוט כסוף, ושומעת קול מרחוק.', 'Val takes a silver thread, and hears a voice from far away.'));
      await S.say('rain', L('אל תתני להם לכתוב את הסוף שלנו.', "Don't let them write our ending."));
      await S.say('V', L('Roye...!', 'Roye...!'));
      S.sfx('crack'); S.flash(.6, '#ffffff'); S.shake(.3);
      at.head.remove(e1); at.head.remove(e2);
      await S.say('atropos', L('עכשיו את חלק מהסיפור. כרכי את החוט על הלהב, והוא יחתוך כמו המספריים שלי.', "Now you're part of the story. Wind the thread round your blade and it will cut like my shears."));
      S.give('fate_thread', 1);
      g.learnSkill('fate');
      S.camFollow(3);
      S.setCutscene(false);
      g.checkpoint = { x: front.x, z: front.z };
    });
    // Roy (round 15): on the way to Charon, a long pull back onto two giants at war far off; then, walking on, V wonders aloud
    if (!this.done.has('c2_charon')) await this.beat('c2_giants', async () => {
      this.setGoal(ST.bank, AP.name, 2, L('כארון, המשיט של המתים', 'Charon, ferryman of the dead'));
      S.objective(L('רדי אל גדת נהר האכרון', 'Head down to the bank of the Acheron'));
      // a good way down from the Fates toward the river (or nearly there, whichever way she came), with nothing after her
      const total = Math.hypot(ST.bank.x - ST.atropos.x, ST.bank.z - ST.atropos.z), p = g.player, left = () => Math.hypot(ST.bank.x - p.pos.x, ST.bank.z - p.pos.z);
      let n = 0, gi = null, at = null;
      while (!gi) { // (no open ground in sight from here: a few more steps)
        await S.until(() => !((n = (n + 1) % 10) || p.dead || W.realm || g.cutscene || g.inCombat?.() || p.boat) && (left() < total * .62 || left() < 45));
        at = { x: p.pos.x, z: p.pos.z }; gi = g.giants?.beat(at, angOf(at, ST.bank)) || null;
        if (!gi) { if (left() < 45) return; await S.wait(2); }
      }
      S.setCutscene(true);
      const h0 = T.heightAt(at.x, at.z), u = angOf(at, gi.c);
      if (!p.mounted) S.face(p, gi.c); if (philon) S.face(philon, gi.c);
      S.sfx('rumble'); S.shake(.12);
      gi.show();
      // straight to them (v31, Roy: the old first shot, low over her shoulder toward the sound, looked into the hillside
      // beside her before it found the giants): the long pull back and up, her small on the road at the bottom of the
      // frame, them on the plain at the top. It looks right at them: main.js puts the haze beyond whatever the camera looks at.
      const bk = off(off(at, u + Math.PI, 62), u + Math.PI / 2, 14), cy = Math.max(h0, T.heightAt(bk.x, bk.z)) + 24;
      const dV = Math.hypot(at.x - bk.x, at.z - bk.z), dG = Math.hypot(gi.c.x - bk.x, gi.c.z - bk.z);
      const pitch = (Math.atan2(h0 - cy, dV) + Math.atan2(gi.h + gi.top - cy, dG)) / 2;
      S.camTo(V3(bk.x, cy, bk.z), V3(gi.c.x, cy + Math.tan(pitch) * dG, gi.c.z), .75);
      await S.wait(6.4);
      S.camFollow(1.5);
      await S.wait(1);
      S.setCutscene(false);
      await walkTalk(S, g, [
        ['V', L('ענקים נלחמים? לא היו מלחמות ענקים כבר מאה שנה.', "Giants fighting? There's been no giant war in a hundred years.")],
        ['V', L('זה בטח קשור לכל זה. אבדוק כשאוכל.', "It must be tied to all this. I'll look when I can.")],
      ]); // (they stay: giants.js, round 19)
    });
    await this.beat('c2_charon', async () => {
      this.setGoal(ST.bank, AP.name, 2, L('כארון, המשיט של המתים', 'Charon, ferryman of the dead'));
      S.objective(L('רדי אל גדת נהר האכרון', 'Head down to the bank of the Acheron'));
      g.markWho = () => ST.refs.charon?.root || null; // round 33 (Roy): a person to talk to: the '!' over Charon, not the ground mark
      await S.reach(ST.bank, 5);
      g.markWho = null;
      await S.until(() => ST.refs.charon);
      this.wake('acheron');
      S.objective(null);
      S.setCutscene(true);
      const R = ST.river, gy = W.ground(ST.bank.x, ST.bank.z), cam = off(off(ST.bank, R.n, 11), R.along, 4), land = off(R.rp, R.n, R.edge - .3);
      // he has set down his crate and come to the shore end of his landing (charonWork)
      S.camTo(V3(cam.x, gy + 7, cam.z), V3(land.x, R.level + 1.4, land.z), 1.5);
      S.face(g.player, land);
      await S.talk([
        ['charon', L('אישה חיה. בלי מטבע, בלי הזמנה, ועם חוט גורל קרוע.', 'A living woman. No coin, no invitation, and a torn thread of fate.')],
        ['charon', L('לא כל מי שנכנס לממלכת האדס יוצא ממנה.', "Not all who enter Hades' kingdom leave it.")],
        ['V', L('אז תיקח אותי לשם.', 'Then take me there.')],
        ['charon', L('המעבר עולה מטבע, ולך אין.', 'The crossing costs a coin. You have none.')],
      ]);
      if (philon) {
        S.face(philon, g.player.pos);
        await S.talk([
          ['philon', L('דווקא יש לה.', 'Actually, she does.')],
          ['philon', L('קחי. שמרתי אותו הרבה זמן.', "Here. I've been holding onto it a long time.")],
        ]);
        S.give('charon_obol', 1);
        await S.talk([
          ['charon', L('...אני זוכר את המטבע הזה.', '...I remember this coin.')],
          ['V', L('פילון, אתה לא בא?', "Philon, you're not coming?")],
          ['philon', L('לא הפעם. המשיט ואני כבר נפגשנו. לכי, אני אחכה על הגדה.', "Not this time. The ferryman and I have met. Go, I'll wait on the bank.")],
        ]);
        // Philon stays on the bank
        g.allies = g.allies.filter((a) => a !== philon);
        const np = S.npc('philon', philon.rig, { x: philon.pos.x, z: philon.pos.z }, angOf(philon.pos, ST.boat)); np.anim.kneel = false; philon = null;
      } else S.give('charon_obol', 1);
      S.camFollow(3);
      S.setCutscene(false);
    });
    for (const a of g.allies) a.rig.root.removeFromParent();
    g.allies = [];
  }

  // ------------------------------------------------------------ CHAPTER 3: The Kingdom of Hades (a realm beyond the Acheron)
  async ch3(S, g) {
    const ST = layout(), W = g.world;
    const R = g.portals?.points?.('underworld');
    if (!R) { this.setGoal(ST.bank, T.PLACES.acheron.name, 3); return new Promise(() => {}); }
    S = this.uwScene(S); this.away = null;
    if (!W.realm && (this.done.has('c3_souls') || this.done.has('c3_crossed'))) {
      // back after a reload: she has crossed before, so Charon takes her over without the long ride
      this.setGoal(ST.bank, T.PLACES.acheron.name, 3, L('כארון מחכה בסירה', 'Charon waits in his boat'));
      S.objective(L('עלי לסירה של כארון', "Board Charon's boat"));
      await S.until(() => ST.refs.charon && S.near(ST.bank, 40));
      await S.reach(ST.bank, 8);
      await S.interact({ x: ST.bank.x, z: ST.bank.z }, L('לחזור לשאול עם כארון', 'Cross back with Charon'), 3.2, 1.5);
      await this.rideOver(this.done.has('c3_hades') ? 'door' : this.done.has('c3_gate') ? 'hall' : 'shore');
    }
    if (!W.realm) {
      this.setGoal(ST.bank, T.PLACES.acheron.name, 3, L('כארון מחכה בסירה', 'Charon waits in his boat'));
      S.objective(L('עלי לסירה של כארון', "Board Charon's boat"));
      // Philon kept his word and waits on the bank (after a reload he's put back there)
      await S.until(() => ST.refs.charon && S.near(ST.bank, 40));
      if (!g.npcs.philon) { const at = off(ST.bank, ST.river.along, 2.2); S.npc('philon', makePhilon(), at, angOf(at, ST.boat)); }
      await S.reach(ST.bank, 8);
      await S.interact({ x: ST.bank.x, z: ST.bank.z }, L('לעלות לסירה של כארון', "Board Charon's boat"), 3.2, 1.5);
      S.objective(null);
      S.setCutscene(true);
      await this.beat('c3_farewell', () => farewell(S, g, ST));
      const ride = await ferryRide(S, g, ST);
      await S.wait(5.2); // (round 30, Roy: no atmosphere narration on the crossing; the river itself is enough)
      await ride.end();
      await g.portals.enter('underworld', { from: ST.bank, arrive: 'shore', quiet: true });
      S.removeNpc('philon');
      S.setCutscene(true);
      S.card(ACT1, L('פרק 3: ממלכת האדס', 'Chapter 3: The Kingdom of Hades'));
      await S.wait(2.6);
      const owCharon = g.speakers.charon; g.speakers.charon = W.realm?.charon || owCharon; // the Underworld's own Charon, by his boat
      await S.say('charon', L('מכאן את לבד. ואל תעני כשהם קוראים בשמך.', "From here you're alone. Don't answer when they call your name."));
      g.speakers.charon = owCharon;
      this.done.add('c3_crossed'); // from now on Charon rows her back and forth whenever she asks
      hint(S, 'ferry', L('כארון ישיט אותך הלוך וחזור מתי שתרצי.', 'Charon will row you back and forth whenever you like.'), 6000);
      S.setCutscene(false);
    }
    this.setGoal(null);
    if (this.done.has('c3_gate')) g.portals.openGate('underworld', true);
    await this.beat('c3_souls', async () => {
      S.objective(L('לכי לשער השאול', 'Walk to the gate of the Underworld'));
      g.markTarget = R.gate;
      await reachOrPast(S, g, R.soul, 4);
      S.setCutscene(true);
      await S.talk([
        ['soul', L('את חמה... למה את חמה?', "You're warm... why are you warm?")],
        ['V', L('כי אני עוד לא שלכם.', "Because I'm not yours yet.")],
        ['soul', L('כולם אומרים את זה בהתחלה.', 'Everyone says that at first.')],
      ]);
      S.setCutscene(false);
    });
    await this.beat('c3_fight', async () => {
      await reachOrPast(S, g, R.meadow, 8);
      await S.say('V', L('המתים לא אוהבים שחיים מסתובבים פה.', "The dead don't like the living wandering here."));
      const m = R.meadow;
      const level = chapterFoe(2, 1); // round 28: fixed at the chapter's level, it no longer follows her
      await S.fight([ // the Underworld has its own dead (underfoes.js), not the overworld's monsters
        { type: 'thirster', at: m, dx: -4, dz: -5, level }, { type: 'boneHoplite', at: m, dx: 4, dz: -6, level }, { type: 'thirster', at: m, dx: 0, dz: -8, delay: 1, level },
        { type: 'boneHoplite', at: m, dx: -5, dz: 3, delay: 1.5, level }, { type: 'thirster', at: m, dx: 5, dz: 2, delay: 1.5, level },
      ], { after: 'underworld' });
    });
    // Cerberus, as big as a house, guards the door. V talks him round and pets him, and he lets her by
    if (!this.done.has('c3_gate')) await this.beat('c3_hound', async () => {
      S.objective(L('גשי לשער של האדס', "Approach Hades' gate"));
      await S.reach(R.gateFront, 9.5);
      const dog = g.world.realm?.dog; if (!dog) return;
      S.objective(null);
      S.setCutscene(true);
      const p = g.player, D = dog.root.position, gx = D.x, gz = D.z;
      g.speakers.cerberus = dog; dog.look = p.pos; dog.mode = 'guard';
      // V's free hand: offered, then petting (her pose rides on top of her own animation through rig.tick)
      const vr = p.rig, vt0 = vr.tick, hand = { k: 0, want: 0, t: 0, crouch: 0, stroke: 0, tgt: V3(), aim: null };
      vr.tick = (r, dt, st) => {
        vt0?.(r, dt, st); hand.t += dt; hand.k += (hand.want - hand.k) * Math.min(1, dt * 3.5);
        if (hand.aim) hand.aim(hand.tgt);
        poseReach(r, 'L', hand.tgt, hand.k, hand);
      };
      const stop = { x: gx, z: gz + 8.6 };
      S.camTo(V3(gx + 6.5, 1.6, gz + 15), V3(gx, 4.4, gz), 1.6);
      await S.walk(p, stop, 3);
      S.face(p, D);
      await S.wait(.8); // (round 30: the dog is there to see; no narration)
      await S.say('V', L('כלב גדול. כלב גדול מאוד. שלושה כלבים גדולים בגוף אחד.', 'Big dog. Very big dog. Three very big dogs in one body.'));
      dog.mode = 'growl'; S.sfx('rumble'); S.shake(.7);
      S.camTo(V3(gx + 11.5, 4.4, gz + 8), V3(gx, 2.7, gz + 4.6), 2.2); // side two-shot: V small before the giant
      await S.wait(.7);
      await S.say('cerberus', L('גררררררר.', 'Grrrrrrrr.'));
      await S.say('V', L('היי, היי. אני רק עוברת. אולי ללטף. בעיקר לעבור.', 'Hey, hey. Just passing through. Maybe a pat. Mostly passing.'));
      // she holds out her hand and edges closer; the growl dies down into sniffing
      hand.aim = (o) => o.set(p.pos.x + Math.sin(p.facing) * .62, p.pos.y + 1.32, p.pos.z + Math.cos(p.facing) * .62);
      hand.want = .85;
      await S.wait(.5);
      dog.mode = 'guard';
      await S.walk(p, { x: gx, z: gz + 6.4 }, 1.1);
      S.face(p, D);
      await S.say('V', L('מי כלב טוב? אתה. ואתה. וגם אתה.', "Who's a good boy? You are. And you. And you too."));
      // the canned meat from the chest is what wins him: she holds it out with the sweet talk, and he lets her by (round 18)
      if (g.hero.count('canned_meat')) {
        await S.say('V', L('וזה בשבילך. בשר משומר, כמו ש-Roye תמיד אמר.', 'And this is for you. Canned meat, like Roye always said.'));
        g.hero.takeItem('canned_meat'); S.sfx('pickup');
        hand.want = .85; await S.wait(.4);
      }
      // he melts: down on his belly, the middle head stretched low to her, the tail going like mad
      dog.mode = 'calm';
      hand.want = 0;
      await S.wait(1.6);
      const head = dog.heads[1], hc = head.getWorldPosition(V3()), side = dog.root.rotation.y + .95;
      const spot = off(hc, side, 1.12), mid = { x: (spot.x + hc.x) / 2, z: (spot.z + hc.z) / 2 }, cam = off(mid, dog.root.rotation.y + .45, 7.5);
      S.camTo(V3(cam.x, 4, cam.z), V3(mid.x, 1.1, mid.z), 2); // from in front of him, a little above: the lowered head and V beside it
      await S.walk(p, spot, 1.4);
      S.face(p, hc);
      hand.aim = (o) => { head.getWorldPosition(o); o.y += .42; o.x += Math.sin(side) * .22; o.z += Math.cos(side) * .22; };
      hand.crouch = .16; hand.stroke = .08; hand.want = 1;
      await S.wait(.8);
      await S.wait(1.4); // (round 30: shown, not narrated)
      await S.say('V', L('אף אחד לא מלטף אותך פה למטה, הא?', 'Nobody pets you down here, huh?'));
      await S.say('cerberus', L('...הב.', '...woof.'));
      // and he gets up and lies down again out of her way
      hand.want = 0; hand.crouch = 0; hand.stroke = 0;
      await S.wait(.5);
      dog.look = null; dog.to = dog.restAt; dog.mode = 'walk';
      S.camTo(V3(gx - 6, 3.6, gz + 12.5), V3(gx + 3.5, 1.8, gz), 1.4);
      await Promise.race([S.until(() => dog.mode === 'rest'), S.wait(7)]);
      if (dog.mode !== 'rest') { D.set(dog.restAt.x, 0, dog.restAt.z); dog.root.rotation.y = dog.restAt.face; dog.mode = 'rest'; }
      dog.look = p.pos;
      S.face(p, R.gateFront);
      await S.say('V', L('תודה, מתוקים. בדרך חזרה אביא לכם מקל ענק.', "Thanks, sweeties. I'll bring you a huge stick on the way back."));
      vr.tick = vt0;
      S.camFollow(3);
      S.setCutscene(false);
    });
    await this.beat('c3_gate', async () => {
      S.objective(L('פתחי את השער באובול של כארון', "Open the gate with Charon's obol"));
      await S.reach(R.gateFront, 6);
      // round 23 (Roy): the T point right at the doors (they stand at z -6, the closed doorway stops her at about -2.7)
      await S.interact({ x: R.gate.x, z: R.gate.z + 3.6 }, L('להניח את האובול בשער', 'Place the obol in the gate'), 1.7, 2.2);
      S.objective(null);
      g.hero.takeItem('charon_obol');
      await g.portals.openGate('underworld');
    });
    await this.beat('c3_hades', async () => {
      S.objective(L('היכנסי להיכל של האדס', "Enter Hades' hall"));
      await reachOrPast(S, g, R.hall, 6);
      S.objective(null);
      S.setCutscene(true);
      S.music('boss');
      const hades = g.portals.hades?.();
      if (hades) { g.speakers.hades = hades; }
      // she walks up to the dais; he stays sprawled on his throne, chin on his fist, the bident standing in the floor by him
      const T0 = R.throne;
      S.camTo(V3(R.hallCam.x, R.hallCam.y, R.hallCam.z), V3(R.throne.x, 2.4, R.throne.z), 1.5);
      await S.walk(g.player, { x: T0.x, z: T0.z + 8 }, 3.2); S.face(g.player, T0);
      S.camTo(V3(T0.x + 7, 8.5, T0.z + 25), V3(T0.x, 1.1, T0.z + 5), 2); // from behind her, both of them above the dialogue box
      await S.talk([
        ['hades', L('אישה חיה בביתי. מאות שנים איש לא העז.', 'A living woman in my house. None has dared in centuries.')],
        ['V', L('אני מחפשת את Roye. המרכבה השחורה לקחה אותו.', "I'm looking for Roye. The black chariot took him.")],
        ['hades', L('המרכבה השחורה אינה שלי. אילו הייתה, הוא היה כאן.', "That chariot isn't mine. If it were, he would be here.")],
        ['hades', L('גם ממני לוקחים. נשמות נעלמות משדות האספודל, כמו הכוכבים. מישהו שובר את החותמים.', 'They take from me too. Souls vanish from the Asphodel, like the stars. Someone is breaking the seals.')],
        ['V', L('אז תעזור לי לעצור אותו.', 'Then help me stop him.')],
      ]);
      // on his last word he lifts his chin off his fist, stands up and pulls the bident out of the floor
      hades?.rise();
      S.camTo(V3(T0.x + 3.6, 1.6, T0.z + 9.6), V3(T0.x, 3.9, T0.z + 1), 1.4);
      await S.say('hades', L('החיים אינם יוצאים מהאולם הזה, בת תמותה. רוצה את עזרתי? הוכיחי שאת ראויה.', "The living don't leave this hall, mortal. Want my help? Prove you're worth it."));
      await S.until(() => !hades || hades.pose !== 'rise');
      await S.say('V', L('...אז בוא.', '...Then come on.'));
      await this.hadesTrial(S, g, R, hades);
      // she wakes on the hall floor; he is back on his throne, and something in his voice has changed
      await S.talk([
        ['hades', L('קומי.', 'Get up.')],
        ['V', L('אני... אני מתתי.', 'I... I died.')],
        ['hades', L('בביתי, המוות הוא הצעה. לא גזר דין.', 'In my house, death is a suggestion. Not a sentence.')],
        ['hades', L('איש אינו מנצח את אדון המתים באולמו. ידעת, ובכל זאת הנפת מולי להב.', 'No one beats the Lord of the Dead in his hall. You knew, and still raised a blade to me.')],
        ['hades', L('על האומץ הזה, אתן לך הזדמנות.', "For that courage, I'll give you a chance.")],
        ['hades', L('קחי את חרמש הקרס, קוצרות שדות הקרב. הוא יגדל איתך.', 'Take the scythe of the Keres, reapers of battlefields. It will grow with you.')],
      ]);
      g.give(`f~keres_scythe~${g.hero.level}~4~h`);
      await S.say('hades', L('ואת אש הפלגתון, הנהר הבוער שמתחתייך.', 'And the fire of the Phlegethon, the burning river below you.'));
      g.learnSkill('hellfire');
      await S.talk([
        ['hades', L('הנשמות לא נעלמות. הן יורדות לטרטרוס, מתחת לאולם, אל חותם.', "The souls don't vanish. They go down to Tartarus, under this hall, to a seal.")],
        ['hades', L('קאמפה, הסוהרת שלי, שומרת עליו. מישהו קנה אותה, והיא מאכילה את החותם בנשמותיי.', 'Kampe, my jailer, guards it. Someone bought her; she feeds my souls to the seal.')],
        ['V', L('ואתה רוצה שאני ארד לשם.', 'And you want me to go down there.')],
        ['hades', L('השער לאי שאין ממנו חזרה נמצא בקרקעית, קרוב למדוזה. תגידי לה שהאדס זוכר.', 'The gate to the Island of No Return is at the bottom, near Medusa. Tell her Hades remembers.')],
        ['V', L('זוכר מה?', 'Remembers what?')],
        ['hades', L('היא תבין.', "She'll understand.")],
      ]);
      // round 23 (Roy): where to go next wasn't to be seen. The braziers along the way behind the throne light one by
      // one, from her feet round the dais to the doorway, and the camera looks down that way before it lets her go
      S.camTo(V3(T0.x - 8, 6.5, T0.z + 10), V3(T0.x - 4, 1, T0.z - 8), 1.4); // from the front left, past the side of the throne (under the column caps)
      await S.wait(.8);
      const lit = this.hallPath(g, R, true);
      await S.until(() => lit.k >= 1);
      await S.say('hades', L('הדרך אל הטרטרוס מאחורי כסאי. האש תראה לך.', 'The way to Tartarus is behind my throne. The fire will show you.'));
      S.camFollow(3);
      S.setCutscene(false);
      g.musicAuto = true;
    });
    await this.tartarus(S, g, R);
    S.objective(L('עברי בשער בקרקעית הטרטרוס', 'Go through the gate at the bottom of Tartarus'));
    g.markTarget = R.exit;
    await g.portals.waitExit('underworld');
    g.markTarget = null;
    S.objective(null);
  }

  // round 23 (Roy): the way out of Hades' hall, lit. Low braziers of violet fire in two rows, from in front of the dais,
  // round its left side (the camera looks in from +x) and through the doorway behind the throne to the top of the stair.
  // reveal: they catch one after another (k goes 0..1); otherwise they are all burning at once
  hallPath(g, R, reveal) {
    if (this._hallPath?.grp.parent) return this._hallPath;
    const W = g.world, grp = new THREE.Group(); (W.realm?.root || g.scene).add(grp);
    const way = [[0, -43], [-4, -44.5], [-7, -47.5], [-7.2, -52], [-7, -56.5], [-4.5, -59.5], [-1.6, -61.5], [0, -64.5], [R.stair.x * .5, -70]];
    const pts = []; // one every 1.7 m along it, alternately left and right of the line
    for (let i = 0, acc = 0; i < way.length - 1; i++) {
      const [ax, az] = way[i], [bx, bz] = way[i + 1], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (; acc < len; acc += 1.7) { const f = acc / len, sd = pts.length % 2 ? 1 : -1; pts.push({ x: ax + (bx - ax) * f + nx * sd * 1.05, z: az + (bz - az) * f + nz * sd * 1.05 }); }
      acc -= len;
    }
    const fires = pts.map((q) => {
      const y = W.ground(q.x, q.z), b = new THREE.Group(); b.position.set(q.x, y, q.z); grp.add(b);
      tcyl(b, .2, .28, .45, '#2a2430', 0, .22, 0, 6); tcyl(b, .32, .24, .1, '#3a3242', 0, .48, 0, 8);
      const f = cone(b, .22, .7, '#c48aff', 0, .88, 0, 6, { basic: true, noShadow: true }), c = cone(b, .11, .4, '#f2e6ff', 0, .76, 0, 5, { basic: true, noShadow: true });
      const h = new THREE.Sprite(haloMat()); h.position.y = .85; h.scale.setScalar(1.6); b.add(h); // a soft glow round the flame, so the row reads from the high camera
      f.visible = c.visible = h.visible = !reveal; return { f, c, h, at: V3(q.x, y + .85, q.z) };
    });
    const P = { grp, k: reveal ? 0 : 1, kill: () => { live = false; grp.removeFromParent(); } };
    let live = true, t = 0, n = reveal ? 0 : fires.length;
    S_every(g, (dt) => {
      if (!live || !grp.parent) return false;
      t += dt;
      while (n < fires.length && t > .2 + n * .09) { const F = fires[n++]; F.f.visible = F.c.visible = F.h.visible = true; g.fx?.spawn(F.at, 6, { colors: ['#c48aff', '#ffffff'], speed: 1.2, life: .5, gravity: -2, size: .07 }); if (n % 3 === 1) g.S?.sfx?.('torch_light', { vol: .4 }); }
      P.k = n / fires.length;
      for (const F of fires) if (F.f.visible) { const s = .85 + Math.sin(t * 13 + F.at.x * 3 + F.at.z) * .15; F.f.scale.set(1, s, 1); F.c.scale.set(1, 2 - s, 1); }
      return true;
    });
    return (this._hallPath = P);
  }

  // ------------------------------------------------------------ the trial in Hades' hall
  // Hades rises from his throne and fights her. It can't be won: a ward of the dead turns every living blow, and if
  // she somehow lasts, he ends it. When she falls there's no "you fell" screen: the hall goes black, and he raises her.
  async hadesTrial(S, g, R, throneRig) {
    const p = g.player, H = g.hero, W = g.world;
    if (!ETYPES.hadesLord) ETYPES.hadesLord = {
      hp: 4000, dmg: 22, bossScale: true, expMul: 12, speed: 3.6, range: 6.2, windup: 1, lunge: 2, radius: 1.05, recover: 1, color: '#2a2436', height: 4.7, make: makeHades,
      animate: (r, dt, st) => { st.mode = r.foe?.state; animateRig(r, dt, st); }, // his rig tells a wind-up from a wisp being aimed
      splash: ['#ffffff', '#b07aff', '#2a2436'], noStagger: true, heavy: true, aggro: 80, ward: 1, wardDown: 99, wardText: t(L('חסין', 'IMMUNE')),
      ranged: { kind: 'wisp', min: 4, max: 16, cd: 3.2, windup: .7, mul: .9 },
    };
    // he has just stood up off his throne with the bident in his hand: the fighter takes his place right where he stands
    const sp = throneRig ? throneRig.body.getWorldPosition(new THREE.Vector3()) : off(R.throne, angOf(R.throne, R.hall), 1.6);
    const boss = g.spawnEnemy('hadesLord', sp.x, sp.z, { story: true, level: chapterFoe(2, 3), night: false, aggroBonus: 80, spawnFx: false });
    boss.rig.foe = boss; boss.facing = angOf(boss.pos, p.pos); boss.sync();
    if (throneRig) throneRig.root.visible = false;
    g.speakers.hades = boss.rig;
    S.shake(.5); S.sfx('boss_roar'); S.fx(V3(sp.x, W.ground(sp.x, sp.z) + 2, sp.z), 30, { colors: ['#b07aff', '#2a2436', '#ffffff'], speed: 4, life: 1, spread: 1.4 });
    // his blow: the wind-up commits to where she stood and a ring shows where the bident will come down. There the hall
    // shakes and the floor splits, and whoever is under it dies (his ordinary melee hit is swallowed: the slam decides)
    const REACH = 5.7, SLAM_R = 2.8, pd = p.damage; // REACH: where the prongs land, ahead of where he wound up
    p.damage = function (n, from, o) { return from === boss.pos ? false : pd.call(this, n, from, o); };
    let tele = null, aimA = 0, tMax = 1;
    // round 22 (Roy): the trial always ends under his violet fire, and one meteor surely hits her. Two slams that miss
    // bring it down; a slam that lands leaves her on her knees at one breath and brings it down at once; and if she
    // outlasts him he calls it himself. The sure one follows her until it lands, ring and all, so it visibly hits.
    let misses = 0, raining = false;
    const fire = () => {
      if (raining) return; raining = true;
      const hits = [{ x: p.pos.x, z: p.pos.z, sure: true }];
      for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 7; hits.push({ x: p.pos.x + Math.cos(a) * r, z: p.pos.z + Math.sin(a) * r }); }
      S.flash(.25, '#b07aff'); S.sfx('boss_roar'); g.shake(.8);
      for (const h of hits) {
        let y = W.ground(h.x, h.z), tl = g.proj.circle(h.x, h.z, h.sure ? 1.2 : 1.6), tk = 0;
        const grp = new THREE.Group(); grp.position.set(h.x, y + 20, h.z);
        grp.add(new THREE.Mesh(new THREE.SphereGeometry(.6, 10, 8), new THREE.MeshBasicMaterial({ color: '#b07aff' })));
        grp.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshBasicMaterial({ color: '#b07aff', transparent: true, opacity: .35, depthWrite: false })));
        g.skillFx.add(grp, 1.1, (e, k) => {
          if (h.sure && !p.dead && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) > .35) { h.x = p.pos.x; h.z = p.pos.z; y = W.ground(h.x, h.z); tl.kill(); tl = g.proj.circle(h.x, h.z, 1.2); }
          tk = k; grp.position.set(h.x, y + 20 * (1 - k) * (1 - k), h.z); tl.set(k);
        });
        g.skillFx.after(1.1, () => {
          tl.kill(); S.fx(V3(h.x, y + .3, h.z), 40, { colors: ['#b07aff', '#2a2436', '#ffffff'], speed: 6, life: .9, gravity: 6, size: .2 });
          g.skillFx.smash(V3(h.x, y, h.z), 1.2); g.skillFx.ring(V3(h.x, y + .08, h.z), { r0: .3, r1: 2.2, color: '#b07aff', life: .5 });
          if (!p.dead && (h.sure || Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < 1.6)) { if (h.sure) p.inv = 0; p.block = false; H.hp = Math.min(H.hp, 1); pd.call(p, H.maxHp * 9, boss.pos, { heavy: true, pierce: true }); } // no dodge outruns the sure one
        });
      }
    };
    // Roy 03.12 (campaign difficulty, DEMIGOD+): an echo of the slam from the other realm: a second ring, drawn where she stood as the slam fell, comes
    // down 1.3 s later (TITAN: and a third, on the far side of him from her, 2.4 s later), each with its own marked circle, each ending as the slam does
    const echo = (x, z, delay) => {
      const tl = g.proj.circle(x, z, SLAM_R * .85); let tk = 0;
      g.updaters.push({ fn: (dt) => {
        if (boss.dead || !boss.rig.root.parent || p.dead) { tl.kill(); return false; }
        tk += dt; tl.set(Math.min(1, tk / delay)); if (tk < delay) return true;
        tl.kill(); S.sfx('quake_slam'); S.fx(V3(x, W.ground(x, z) + .3, z), 24, { colors: ['#b07aff', '#2a2436', '#ffffff'], speed: 5, life: .7, gravity: 8, size: .16 });
        if (!p.dead && p.inv <= 0 && Math.hypot(p.pos.x - x, p.pos.z - z) < SLAM_R * .85 + .3) { p.block = false; pd.call(p, Math.max(0, H.hp - 1), boss.pos, { heavy: true, pierce: true }); H.hp = 1; fire(); }
        return false;
      } });
    };
    const slam = (c) => {
      const y = W.ground(c.x, c.z);
      if (g.camp?.adv && !p.dead) { echo(p.pos.x, p.pos.z, 1.3); if (g.camp.ext) echo(2 * boss.pos.x - p.pos.x, 2 * boss.pos.z - p.pos.z, 2.4); }
      g.shake(1.2); g.hitstop?.(.1); S.flash(.1, '#b07aff'); S.sfx('quake_slam'); S.sfx('crack', { delay: .06 });
      S.fx(V3(c.x, y + .3, c.z), 46, { colors: ['#3a3640', '#26222c', '#5a5460', '#b07aff'], speed: 7, life: 1.1, gravity: 14, size: .18 });
      crackFloor(g, c.x, c.z, aimA);
      if (!p.dead && p.inv <= 0 && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < SLAM_R + .3) { misses = 0; p.block = false; pd.call(p, Math.max(0, H.hp - 1), boss.pos, { heavy: true, pierce: true }); H.hp = 1; fire(); } // (thrown back away from him)
      else if (!p.dead && ++misses >= 2) { misses = 0; fire(); }
    };
    g.updaters.push({ fn: () => {
      if (boss.dead || !boss.rig.root.parent) { tele?.kill(); tele = null; return false; }
      if (boss.state === 'windup') {
        if (!tele) { aimA = angOf(boss.pos, p.pos); tMax = Math.max(.1, boss.t); const c = off(boss.pos, aimA, REACH); tele = g.proj.circle(c.x, c.z, SLAM_R); tele.c = c; }
        boss.facing = aimA; boss.sync(); tele.set(1 - Math.max(0, boss.t) / tMax);
      } else if (boss.state === 'attack' && tele) { if (boss.t >= .36) { const c = tele.c; tele.kill(); tele = null; slam(c); } }
      else { tele?.kill(); tele = null; }
      return true;
    } });
    S.camFollow(3); S.setCutscene(false);
    S.toast(L('<b>האדס</b> קם מהכס.', '<b>Hades</b> rises from his throne.'), 4000);
    let fell = false;
    g.deathHook = () => { fell = true; };
    g.storyFight = true;
    const t0 = g.time;
    // if she outlasts him, he stops playing
    await S.until(() => p.dead || g.time - t0 > 40);
    if (!p.dead) {
      S.flash(.4, '#b07aff'); S.shake(.8);
      await S.say('hades', L('מספיק.', 'Enough.'));
      raining = false; fire();
      await Promise.race([S.until(() => p.dead), S.wait(4)]);
      if (!p.dead) { p.inv = 0; H.hp = 1; p.block = false; pd.call(p, H.maxHp * 9, boss.pos, { heavy: true, pierce: true }); } // (never left standing)
    }
    await S.until(() => fell);
    p.damage = pd; g.storyFight = false;
    S.setCutscene(true); S.music(null);
    await S.wait(1.6);
    await g.fade(1, 1.2);
    for (const e of g.enemies) if (!e.dead) e.dispose();
    g.enemies = g.enemies.filter((e) => !e.dead);
    g.proj?.clear?.();
    if (throneRig) { throneRig.sit(); throneRig.root.visible = true; g.speakers.hades = throneRig; } // back on his throne
    // back on her feet in front of the throne, whole again
    const at = off(R.throne, angOf(R.throne, R.hall), 7);
    p.dead = false; p.anim.attackT = undefined; H.hp = H.maxHp; H.mp = H.maxMp; p.inv = 2;
    p.pos.set(at.x, 0, at.z); p.snapGround(); S.face(p, R.throne);
    p.anim.kneel = true;
    g.syncHud?.(true);
    S.camTo(V3(R.hallCam.x, R.hallCam.y, R.hallCam.z), V3((R.throne.x + at.x) / 2, 2, (R.throne.z + at.z) / 2), 1.5);
    g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true;
    S.music('fate');
    await S.wait(.6);
    await g.fade(0, 1.6);
    S.flash(.25, '#b07aff');
    await S.wait(1);
    p.anim.kneel = false;
  }

  // ------------------------------------------------------------ Tartarus: down from Hades' hall to the gate out
  // The stair, an ambush, the bridge over the Phlegethon, the cages of stolen souls, a pack at the far bank, the prison
  // of the Titans, and Kampe.
  async tartarus(S, g, R) {
    const W = g.world, realm = () => W.realm;
    g.realmCheckpoint = R.door;
    await this.beat('c3_descent', async () => {
      S.objective(L('רדי במדרגות שמאחורי הכס', 'Take the stair behind the throne'));
      const lit = this.hallPath(g, R); // (after a reload, the braziers are already burning)
      if (g.player.pos.z > R.door.z + 2) await reachOrPast(S, g, R.door, 3, 1); // first the doorway, so the marker never points through the throne
      await reachOrPast(S, g, R.stair, 6, 8);
      lit.kill();
      S.objective(null);
      g.ui.discover(L('טרטרוס', 'Tartarus'), L('התהום שמתחת לשאול', 'The pit beneath the Underworld'));
      await S.wait(1.2);
      await S.say('V', L('מדרגות למטה, אור אדום וריח של גופרית.', 'Stairs going down, red light, a smell of sulphur.'));
    });
    const lv = () => chapterFoe(2, 2);
    await this.beat('c3_ambush', async () => {
      S.objective(L('המשיכי לרדת במדרגות אל הטרטרוס', 'Keep going down the stairs into Tartarus')); // (Roy 01.12: where, not only which way)
      await reachOrPast(S, g, R.ambush, 9);
      S.objective(null);
      await S.say('V', L('ועדת קבלת פנים.', 'A welcoming party.'));
      const a = R.ambush, l = lv();
      await S.fight([
        { type: 'boneHoplite', at: a, dx: -4, dz: -5, level: l }, { type: 'boneHoplite', at: a, dx: 4, dz: -6, level: l }, { type: 'lampad', at: a, dx: 0, dz: -8, level: l },
        { type: 'erinys', at: a, dx: -6, dz: -2, delay: 1.2, level: l }, { type: 'erinys', at: a, dx: 6, dz: -3, level: l },
        { type: 'boneHoplite', at: a, dx: -3, dz: 5, delay: 2, level: l }, { type: 'lampad', at: a, dx: 3, dz: 5, level: l },
      ], { after: 'danger' });
      g.realmCheckpoint = R.ambush;
    });
    await this.beat('c3_bridge', async () => {
      S.objective(L('חצי את נהר האש', 'Cross the river of fire'));
      await reachOrPast(S, g, R.farBank, 5, 5);
      S.objective(null);
      S.setCutscene(true);
      const c = { x: R.farBank.x - 5, z: R.farBank.z - 3 }, gy = W.ground(c.x, c.z);
      S.camTo(V3(R.farBank.x + 6, gy + 7, R.farBank.z + 6), V3(c.x, gy + 1.5, c.z), 1.4);
      S.face(g.player, c);
      await S.wait(1.6); // (round 30: the cages are there to see; the souls say what is happening)
      g.speakers.soul = realm()?.caged?.[0]?.rig || g.speakers.soul;
      await S.talk([
        ['soul', L('את רואה אותנו? היא לוקחת את האור שלנו. כל יום עוד קצת.', 'You can see us? She takes our light. A little more each day.')],
        ['V', L('מי?', 'Who?')],
        ['soul', L('הסוהרת. היא אומרת שזה למען המלך החדש, ושכשהחותם ייפתח נהיה חופשיים.', "The warden. She says it's for the new king, and when the seal opens we'll be free.")],
        ['V', L('אף אחד לא משתחרר כשגונבים לו את האור. תחזיקו מעמד.', 'No one is freed by having their light stolen. Hold on.')],
      ]);
      S.camFollow(3);
      S.setCutscene(false);
      const q = R.pit, l = lv();
      await S.say('V', L('...ומישהו נוסף שמע אותי.', '...and someone else heard me.'));
      await S.fight([
        { type: 'emberHound', at: q, dx: -5, dz: -3, level: l }, { type: 'emberHound', at: q, dx: 5, dz: -4, level: l }, { type: 'emberHound', at: q, dx: 0, dz: -7, delay: .8, level: l },
        { type: 'boneHoplite', at: q, dx: -4, dz: -8, delay: 1.5, level: l }, { type: 'thirster', at: q, dx: 4, dz: -8, level: l }, { type: 'emberHound', at: q, dx: 0, dz: 4, delay: 1, level: l },
      ], { after: 'danger' });
      g.realmCheckpoint = R.pit;
    });
    // round 20 (Roy): one more stretch before Kampe, the hall where she kept the Titans: a stone hand in chains, a few
    // shades. A save already standing at Kampe's gate (from before this hall) walks through it on the way down anyway
    await this.beat('c3_chains', async () => {
      S.objective(L('המשיכי אל מעמקי הטרטרוס, אל אולם השלשלאות', 'Go on into the depths of Tartarus, to the hall of chains')); // (Roy 01.12)
      await reachOrPast(S, g, R.chains, 4.5, 6);
      S.objective(null);
      S.setCutscene(true);
      const T0 = R.titan, ty = W.ground(T0.x, T0.z);
      S.camTo(V3(T0.x + 11, ty + 5.4, T0.z + 11.5), V3(T0.x + 1.6, ty + 2.8, T0.z + .6), 1.6); // the hand, and her small in front of it
      S.face(g.player, T0);
      g.ui.discover(L('כלא הטיטאנים', 'The Prison of the Titans'), L('כאן קאמפה שמרה עליהם', 'Where Kampe kept them'));
      await S.wait(1.2);
      await S.wait(.8); // (round 30: the hall is there to see; no narration)
      const tn = realm()?.titan; if (tn) tn.twitch = 1;
      S.sfx('rumble'); S.shake(.35);
      await S.say('V', L('זו... יד של טיטאן. האסירים של קאמפה.', "That's... a Titan's hand. Kampe's prisoners."));
      await S.say('none', L('האור הגנוב זורם ליד היד אל החותם, והאצבעות זזות.', 'The stolen light streams past the hand to the seal, and the fingers twitch.'));
      await S.say('V', L('בואו לא נעיר את מי שזה שייך לו.', "Let's not wake whoever that belongs to."));
      S.camFollow(3);
      S.setCutscene(false);
      const q = R.chains, l = lv();
      await S.fight([
        { type: 'boneHoplite', at: q, dx: -3, dz: -9, level: l }, { type: 'boneHoplite', at: q, dx: 3, dz: -10, delay: .8, level: l }, { type: 'lampad', at: q, dx: 0, dz: -14, delay: 1.6, level: l },
      ], { after: 'danger' });
      g.realmCheckpoint = R.chains;
    });
    await this.beat('c3_kampe', () => this.kampeFight(S, g, R));
    g.realmCheckpoint = R.exitIn;
  }

  async kampeFight(S, g, R) {
    const W = g.world, rm = W.realm, p = g.player;
    rm.arenaLocked = false; g.realmCheckpoint = R.chains; // after a reload she comes down from the door: falling short of the arena puts her back in the hall before it
    S.objective(L('היכנסי לזירה', 'Enter the arena'));
    g.markTarget = R.arena;
    const gz = R.arenaGate.z; // (the gateway: z -147.5 before round 20 put the Titans' hall in front of it)
    await S.until(() => p.pos.z < gz - 4 && !p.dead);
    g.markTarget = null;
    S.objective(null);
    S.setCutscene(true); S.music(null);
    rm.arenaLocked = true; S.sfx('door_bars', { open: false }); S.shake(.4);
    const inside = { x: 0, z: gz - 6 };
    if (p.pos.z > gz - 5) await S.walk(p, inside, 3);
    // round 22 (Roy): Kampe 10% stronger, health and blows (on top of whatever her type says in boss.js)
    const spawn = () => { const b = g.spawnEnemy('kampe', R.kampe.x, R.kampe.z, { story: true, level: chapterFoe(2, 2), night: false, facing: 0, frozen: true, aggroBonus: 60, center: R.seal }); b.holdDeath = true; b.hp = b.maxHp = Math.round(b.maxHp * 1.1); b._dmg *= 1.1; return b; };
    let boss = spawn();
    g.speakers.kampe = boss.rig;
    const ay = W.ground(R.arena.x, R.arena.z);
    S.camTo(V3(9, ay + 6, R.kampe.z + 13), V3(R.kampe.x, ay + 3.4, R.kampe.z), 1.2);
    await S.wait(1.4);
    S.face(p, R.kampe);
    boss.st.act = 'roar'; boss.st.ph = 'wind'; S.sfx('boss_roar'); S.shake(.5);
    await S.wait(1.2);
    boss.st.act = 'idle';
    await S.talk([
      ['kampe', L('עוד נשמה חמה. האדס שלח לי מתנה?', 'Another warm soul. Did Hades send me a present?')],
      ['V', L('את קאמפה. הסוהרת.', "You're Kampe. The warden.")],
      ['kampe', L('שלושה עידנים שמרתי פה על טיטאנים, בחושך. אף אחד לא ביקר.', 'Three ages I kept Titans in this dark. Nobody visited.')],
      ['kampe', L('ואז הוא בא, בלי שם ובלי פנים. הבטיח לי שמיים, תמורת קצת אור.', 'Then he came, with no name and no face. He promised me the sky, for a little light.')],
      ['V', L('האור הזה שייך למתים. תחזירי אותו.', 'That light belongs to the dead. Give it back.')],
      ['kampe', L('בואי קחי אותו.', 'Come and take it.')],
    ]);
    S.camFollow(3);
    S.setCutscene(false);
    S.toast(L('<b>סימנים אדומים</b> מראים איפה המכה תנחת. צאי מהם בזמן.', '<b>Red marks</b> show where a blow lands. Get out in time.'), 7000);
    let fedTold = false;
    g.onBossSummon = () => { if (fedTold) return; fedTold = true; S.toast(L('כל עוד הצללים שזימנה עומדים, קאמפה <b>תוקפת מרחוק</b>. חסלי אותם.', 'While her shades stand, Kampe <b>strikes from afar</b>. Cut them down.'), 6500); };
    g.onBossPhase = () => S.toast(L('<b>קאמפה:</b> אתם שומעים אותי, אבודים?! קומו!', '<b>Kampe:</b> You hear me, lost ones?! Rise!'), 4500);
    g.respawned = false;
    for (;;) {
      g.storyFight = true; boss.frozen = false; S.music('boss');
      await S.until(() => boss.dead || p.dead);
      if (boss.dead) break; // her death blow counts even if V falls in the same instant
      await S.until(() => g.respawned && !p.dead);
      g.respawned = false;
      // every retry starts clean: no monster, shot, pool or red shape left over (one that fails to clear must not stall
      // the fight: that left her standing frozen in a locked arena), V back inside the gate, a fresh Kampe on her mark
      for (const e of g.enemies) { try { e.dispose(); } catch (err) { console.warn('kampe retry', err); e.dead = true; e.rig?.root?.removeFromParent(); } }
      g.enemies = []; g.proj?.clear?.(); g.markTarget = null;
      rm.arenaLocked = true;
      await g.teleport(inside.x, inside.z); p.facing = Math.PI;
      S.setCutscene(false); S.camFollow(3);
      boss = spawn(); g.speakers.kampe = boss.rig;
      await S.wait(1);
    }
    if (p.dead) { await S.until(() => g.respawned && !p.dead); g.respawned = false; }
    g.storyFight = false; g.onBossSummon = null; g.onBossPhase = null;
    this.done.add('c3_kampe'); // the seal holds: the souls go free and the far gate wakes
    S.setCutscene(true);
    const kp = { x: boss.pos.x, z: boss.pos.z };
    S.camTo(V3(kp.x + 7, ay + 5, kp.z + 9), V3(kp.x, ay + 2.2, kp.z), 1.5);
    await S.talk([
      ['kampe', L('הוא... הבטיח לי... שמיים...', 'He... promised me... the sky...')],
      ['V', L('מי? מי הבטיח לך?', 'Who? Who promised you?')],
      ['kampe', L('המלך... שאין לו... שם.', 'The king... with no... name.')],
    ]);
    boss.holdDeath = false;
    await S.until(() => boss.done);
    // round 19 (Roy): what is left of her is venom, and V's blade keeps some of it
    await S.say('none', L('קאמפה נמסה לשלולית ירוקה ורותחת. הארס שלה נספג בלהב של Val.', "Kampe melts into a seething green pool. Her venom soaks into Val's blade."));
    g.learnSkill('venomtrail');
    S.music('hope');
    await S.wait(.6);
    const sz = R.seal, sy = W.ground(sz.x, sz.z);
    S.camTo(V3(sz.x - 9, sy + 8, sz.z + 12), V3(sz.x, sy + 1, sz.z - 2), 1.2);
    await S.say('none', L('הסדקים בחותם נסגרים. הנשמות עולות, אור אחרי אור, הביתה לאספודל.', "The seal's cracks close. The souls rise, light by light, home to the Asphodel."));
    g.speakers.hades = g.portals.hades?.() || g.speakers.hades;
    await S.say('hades', L('החותם מחזיק, בינתיים. הנשמות שלי חוזרות הביתה. אני חייב לך, בת תמותה.', 'The seal holds, for now. My souls are going home. I owe you, mortal.'));
    await S.say('V', L('אזכור את זה. ותתחיל לחשוב על מלך אחד בלי שם.', "I'll remember that. And start thinking about a certain king with no name."));
    S.give('potion_hp', 3); S.give('potion_mp', 2);
    rm.arenaLocked = false;
    S.camFollow(3);
    S.setCutscene(false);
    g.musicAuto = true;
  }

  // ------------------------------------------------------------ what comes next (chapters still being written)
  // FINAL BOSS RULE (Roy): the last boss must be unbeatable without RISE. Give its monster type `ward: 1` (ward HP as a
  // fraction of max HP), `wardDown: 12` (seconds the ward stays broken) and `wardText`; only RISE's spirits (hits with
  // {shade: true}) wear the ward down, see Enemy.damage. Quest q_rise (Delphi, level 18, after c3_hades) swaps F to RISE.
  // saves that finished chapter 3 before Tartarus existed: Hades calls her back down first
  async lateTartarus(S, g) {
    const R = g.portals.points('underworld'), gate = g.portals.list.find((q) => q.id === 'noreturn');
    if (!g.world.realm) {
      this.setGoal(gate.at, gate.name, 3, L('האדס קורא לך בחזרה', 'Hades calls you back'));
      if (!this.done.has('c3_call')) {
        S.toast(L('קול מהאדמה. <b>האדס:</b> "בת תמותה, בואי לראות מה יש מתחת לאולם שלי." חזרי לשאול דרך השער.', 'A voice from the ground. <b>Hades:</b> "Mortal, come see what lies under my hall." Go back down through the gate.'), 12000);
        this.done.add('c3_call'); g.autosave();
      }
      S.objective(L('חזרי לשאול דרך השער שבאי שאין ממנו חזרה', 'Go back down to the Underworld through the gate on the Island of No Return')); // (Roy 01.12)
      await S.until(() => g.world.realm?.id === 'underworld');
      S.objective(null);
    }
    this.setGoal(null);
    if (!this.done.has('c3_descent')) await this.beat('c3_hades2', async () => {
      S.objective(L('לכי להיכל של האדס', "Go to Hades' hall"));
      await reachOrPast(S, g, R.hall, 8);
      S.objective(null);
      S.setCutscene(true);
      const hades = g.portals.hades?.(); if (hades) g.speakers.hades = hades;
      S.camTo(V3(R.hallCam.x, R.hallCam.y, R.hallCam.z), V3(R.throne.x, 2.4, R.throne.z), 1.5);
      await S.talk([
        ['hades', L('הנשמות האבודות יורדות לטרטרוס. קאמפה, הסוהרת שלי, מאכילה בהן את החותם.', 'The lost souls go down to Tartarus. Kampe, my jailer, feeds them to the seal.')],
        ['hades', L('מישהו קנה אותה. רדי במדרגות שמאחורי הכס ועצרי אותה. הדרך לאי עוברת דרכה.', 'Someone bought her. Take the stair behind my throne and stop her. The island lies past her.')],
        ['V', L('אז למטה.', 'Then down I go.')],
      ]);
      S.camFollow(3);
      S.setCutscene(false);
    });
    await this.tartarus(S, g, R);
    S.objective(L('עברי בשער בקרקעית הטרטרוס', 'Go through the gate at the bottom of Tartarus'));
    g.markTarget = R.exit;
    await g.portals.waitExit('underworld');
    g.markTarget = null;
    S.objective(null);
  }
  // round 22 (Roy): the end of the story so far ties it together: Rain is a demigod of Olympus, the man in the very first
  // shot, and the ring he twisted from his own thread is the knot that binds his fate to hers. Back on that terrace, empty
  // now, the thread still hangs where he stood, and a voice says what it was. (When the last chapters are written this
  // belongs in the epilogue; the report has the text.)
  async coda() {
    const g = this.g, S = this.S, p = g.player, sky = g.world.sky, h0 = sky.hour, fr = sky.frozen, wasCut = g.cutscene;
    S.setCutscene(true); await g.fade(1, 1.2);
    const st = olympusStage(g, layout(), false, { x: p.pos.x, z: p.pos.z }); sky.hour = 6.1; sky.frozen = true;
    p.rig.root.visible = false;
    const th = goldThread(st, st.loc(0, 1.5, 2.6)); th.set(1);
    let tt = 0; S.every((dt) => { tt += dt; th.tube.material.color.setHSL(.12, 1, .62 + Math.sin(tt * 3) * .08); return th.tube.parent != null; });
    S.camTo(st.loc(-3.4, 4.2, -6), st.loc(1, 3, 40), 50); g.cam.pos.copy(g.cam.tPos); g.cam.look.copy(g.cam.tLook); g.camCut = true;
    S.camTo(st.loc(-2.2, 3, -4.2), st.loc(.5, 2.6, 30), .3);
    await g.fade(0, 1.6);
    await S.say('none', L('הרחק מעל העננים, מול האולימפוס, חוט הזהב עדיין זוהר.', 'Far above the clouds, before Olympus, the golden thread still shines.'));
    await S.say('voice', L('הוא נולד כאן, חצי אל. הוא ויתר על האולימפוס וקשר את החוט שלו לשלה. הטבעת שלו היא הקשר.', 'He was born here, half a god. He gave up Olympus and tied his thread to hers. His ring is the knot.'));
    await S.say('voice', L('לכן המרכבה באה בשבילו, ולכן הדרך שלה עוברת במתים, בגורל ובמדוזה. שום דבר לא היה מקרה.', 'That is why the chariot came for him, and why her road runs through the dead, fate and Medusa. None of it was chance.'));
    await g.fade(1, 1.4);
    th.kill(); st.kill(); sky.hour = h0; sky.frozen = fr; p.rig.root.visible = true;
    S.camFollow(50); await S.wait(.2);
    await g.fade(0, 1.2); S.setCutscene(wasCut);
  }
  async ch4(S, g) {
    if (!this.done.has('c3_kampe')) await this.lateTartarus(S, g);
    // the island itself (isle.js, round 15): it took the place of the old "to be continued" card, and saves that already
    // saw that card (c4_teaser) pick the chapter up at the shore; it ends on its own teaser for chapter 5
    await islandChapter(this, S, g);
    // (round 23, Roy: no scene explaining Rain after Echo; coda() waits for the real epilogue)
    this.setGoal(null); // Roy 25.11: the story goes on into chapter 5 (js/campaign/)
  }
  // chapters 5-20: one file each under js/campaign/ (campaign saves only; BETA ONLINE never runs the story)
  async campaign(S, g, n) { const { runChapter } = await import('./campaign/chapter.js'); await runChapter(this, S, g, n); }
}
