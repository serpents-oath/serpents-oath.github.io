// BETA ONLINE, MOCKUPS ONLY (Roy 06.11, round 4): "Every master needs an area of their own inside their village that looks like
// where they are now. The battle arena, for example, should be a map of its own." Each job master keeps a map of their own,
// entered from their village (mastervil.js: the gate, or the wizard's temple door) the way the game enters its other maps
// (interiors.js: the fade, the teleport, the realm, the way back out to the same spot):
//   warrior   Kallimachos: the Plain of Marathon's hall (jobplaces.js buildHall: the Soros, the training ring, the camp, the
//             altar of Ares, the field of broken spears) built again in the middle of a sand arena of its own, tiers of stone
//             all round with a crowd on them, banners, braziers
//   archer    Atalanta: Artemis' grove (the great tree and her platform, the targets, the gourds, Teucer's shed, the deer) in a
//             forest of its own, a long range of targets along one side, Artemis' statues at its gate
//   rogue     Autolycus: the den (the pit, the olive press on the rim, the loot, the dice) down in a ring of dark cliffs, at
//             dusk, violet torches
//   mage      Circe: Hecate's temple inside (interiors.js temple, mastervil.js keeper): that is her own map already
// The master stands where they stand today in the hall (HALLS[...].people), is made by PEOPLE[key].make() (a new look slots
// in), turns to V and talks the hall's own talk (People.talk). Leaving: the gate behind V (walk back out, or use it) returns
// her to the village's entrance.
// masterArena(key) (for the job-4 trial against the master, branch masterboss): the map's id, its arena centre and bounds, in
// that map's own coordinates. g.masterAreas.enter(key, from) takes V in (mastervil.js's gates call it).
import * as THREE from '../three.module.min.js';
import * as PR from '../props.js';
import { animateRig, box, cyl, tcyl, ball, cone } from '../models.js';
import { toonRamp } from '../render.js';
import { t, NAMES } from '../i18n.js';
import { L } from '../text.js';
import { audio } from '../audio.js';
import { makeVillager, makeArtemis, makeAres, makeHermes } from '../cast.js';
import { makeDeer } from '../bestiary.js';
import { PEOPLE, shiftHue } from './jobcast.js';
import { buildHall, HALLS } from './jobplaces.js';
import { kit, PAL } from './mastervil.js';

const TAU = Math.PI * 2, PI = Math.PI, VIEW = PI / 4;
const GX = Math.sin(VIEW), GZ = Math.cos(VIEW); // the way in and out: toward the camera (the maps are laid out round the origin)
const R_IN = 31.5, GATE_R = 33; // walkable radius; the gate stands on the rim toward the camera
// each master's map (in its own coordinates: the hall's centre is the origin, world axes as the live hall)
export const AREAS = {
  kallimachos: { hall: 'marathon', job: 'warrior', name: L('הזירה של מרתון', 'The Arena of Marathon', 'La arena de Maratón'), sub: L('קלימכוס מחכה בחול', 'Kallimachos waits on the sand', 'Calímaco espera en la arena'),
    centre: { x: 0, z: 2 }, arenaR: 8, ground: '#c9ad78', ground2: '#b39a68', rim: '#8a7a58' },
  atalanta: { hall: 'grove', job: 'archer', name: L('המטווח בחורשת ארטמיס', "The Range in Artemis' Grove", 'El campo de tiro del bosque de Artemisa'), sub: L('אטלנטה מחכה בקרחת', 'Atalanta waits in the clearing', 'Atalanta espera en el claro'),
    centre: { x: 0, z: 0 }, arenaR: 15, ground: '#4f7a36', ground2: '#3f6a2e', rim: '#2f4a22' },
  autolycus: { hall: 'den', job: 'rogue', name: L('המאורה של אוטוליקוס', 'The Den of Autolycus', 'La guarida de Autólico'), sub: L('אוטוליקוס מחכה בבור', 'Autolycus waits in the pit', 'Autólico espera en el foso'),
    centre: { x: 0, z: 0 }, arenaR: 12.5, ground: '#7a7060', ground2: '#6a6252', rim: '#4a4642', night: true },
  circe: { hall: 'hecate', job: 'mage', temple: true, map: 'interior:temple:mastervil_circe_hecate' },
};
const mapId = (key) => AREAS[key].map || 'masterarea:' + AREAS[key].hall;
// the den's pit: its floor 0 out to the pad, the slope up to the rim (sunk m) like the live den (jobplaces.js: addFlat, 7 m blend)
function groundOf(A) {
  const h = HALLS[A.hall], sunk = h.sunk || 0, pad = h.pad || 13;
  return (x, z) => { const r = Math.hypot(x, z); let y = 0; if (sunk) { const k = Math.min(1, Math.max(0, (r - pad) / 7)); y = sunk * k * k * (3 - 2 * k); } return y + (r > 41 ? (r - 41) * .5 : 0); }; // (hills past the rim close the view)
}
// masterArena(key): what a fight against the master needs to know of the master's map (that map's own coordinates)
//   { key, job, map (realm id), kind ('area' | 'temple'), centre {x, z}, radius (the open floor round the centre),
//     bounds {minX, maxX, minZ, maxZ} (the walkable box), arrive {x, z} (where V comes in), master {x, z} (where they stand) }
export function masterArena(key) {
  const A = AREAS[key]; if (!A) return null;
  if (A.temple) return { key, job: A.job, map: A.map, kind: 'temple', centre: { x: 0, z: -1 }, radius: 6.5, bounds: { minX: -7.3, maxX: 7.3, minZ: -17.7, maxZ: 15.6 }, arrive: { x: 0, z: 13.5 }, master: { x: 0, z: -4.6 } };
  const [mx, mz] = HALLS[A.hall].people[key];
  return { key, job: A.job, map: mapId(key), kind: 'area', centre: { ...A.centre }, radius: A.arenaR, bounds: { minX: -R_IN, maxX: R_IN, minZ: -R_IN, maxZ: R_IN }, arrive: { x: GX * (R_IN - 3), z: GZ * (R_IN - 3) }, master: { x: mx, z: mz } };
}

// the hall's talk with the master standing here: the hall NPC has no rig of its own while it is hidden, so what the talk does
// to the rig (Autolycus' colours shifting: def.shifts) is done to this one
export function talkHere(P, p, rig) {
  const def = p.def; if (def.shifts) { p.def = { ...def, shifts: false }; if (rig) shiftHue(rig, .07); }
  return P.talk(p).finally(() => { p.def = def; });
}
// ------------------------------------------------------------------------------------------- the map (a realm)
function buildArea(g, I, def) {
  const key = def.key, A = AREAS[key], h = HALLS[A.hall], P = g.jobPlaces?.people, ground = groundOf(A), id = mapId(key);
  const root = new THREE.Group(), own = []; root.name = id;
  // the land: one vertex-coloured sheet over the whole map (the hall's grass / sand / rock, a darker band at the rim)
  {
    const N = 64, S = 96, geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-PI / 2); own.push(geo);
    const P0 = geo.attributes.position, col = [], c = new THREE.Color(), c2 = new THREE.Color(A.ground2), cr = new THREE.Color(A.rim);
    for (let i = 0; i < P0.count; i++) {
      const x = P0.getX(i), z = P0.getZ(i), r = Math.hypot(x, z), n = Math.sin(x * .9) * Math.cos(z * .7) * .5 + Math.sin(x * 2.3 + z * 1.7) * .5;
      P0.setY(i, ground(x, z)); c.set(A.ground).lerp(c2, .5 + n * .5).lerp(cr, Math.min(1, Math.max(0, (r - R_IN + 2) / 6)));
      if (key === 'kallimachos') c.lerp(new THREE.Color('#d8c08a'), .45 * (1 - Math.min(1, Math.max(0, (r - 24) / 8)))); // the sand of the arena, paler in the middle
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }); own.push(m);
    const fl = new THREE.Mesh(geo, m); fl.receiveShadow = true; root.add(fl);
  }
  // the master, where they stand in the hall today
  const [mx, mz] = h.people[key], MP = { x: mx, z: mz };
  let rig = null; try { rig = PEOPLE[key].make(); } catch (e) { console.warn('masterarea master', e); }
  if (rig) { rig.root.position.set(mx, ground(mx, mz), mz); rig.root.rotation.y = Math.atan2(GX, GZ); root.add(rig.root); }
  const st = { moving: false, talk: false }, master = () => P?.list.find((q) => q.key === key && q.hall === h);
  const arrive = { x: GX * (R_IN - 3), z: GZ * (R_IN - 3) }, gate = { x: GX * GATE_R, z: GZ * GATE_R };
  // the gate out, on the rim toward the camera: two posts and a lintel, the way back to the village
  {
    const q = new THREE.Group(); q.position.set(gate.x, ground(gate.x, gate.z), gate.z); q.rotation.y = VIEW + PI; root.add(q);
    for (const sx of [-1.8, 1.8]) { box(q, .7, .3, .7, PAL.rub2, sx, .15, 0); box(q, .5, 3.6, .5, PAL.stone, sx, 1.95, 0); }
    box(q, 4.4, .5, .7, PAL.stone, 0, 4, 0);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.4), new THREE.MeshBasicMaterial({ color: '#fff2d8', transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false })); pl.position.y = 1.8; q.add(pl); own.push(pl.geometry, pl.material);
  }
  const colliders = [{ type: 'circle', x: mx, z: mz, r: .5 }];
  for (const sx of [-1.8, 1.8]) colliders.push({ type: 'circle', x: gate.x + Math.cos(VIEW) * sx, z: gate.z - Math.sin(VIEW) * sx, r: .45 });
  root.visible = false;
  const inGate = (x, z) => { const along = x * GX + z * GZ, side = Math.abs(x * GZ - z * GX); return side < 1.6 && along > 0; };
  const realm = {
    id, kind: 'area', root, colliders, lamps: [], surface: A.night ? 'stone' : 'grass', fogNear: 40, fogFar: 120,
    points: { shore: arrive, arrive, door: gate, exit: { x: 1e6, z: 1e6 }, master: MP }, music: 'lm_' + h.id,
    sky: A.night ? { sun: '#c8b8e8', sunI: .95, sky: '#9a8ab8', ground: '#4a4050', hemiI: 1.8, fog: '#2a2438', night: .55, lamps: true, dome: .6 } : { dome: 1, night: 0 },
    ground, own, waterLevel: () => null,
    inBounds: (x, z) => Math.hypot(x, z) < GATE_R + 6,
    blocked: (x, z) => { const r = Math.hypot(x, z); return r > R_IN && !(inGate(x, z) && r < GATE_R + 1.5); },
    update(dt) {
      const p = g.player; if (!p) return;
      if (rig) {
        const d = Math.hypot(p.pos.x - mx, p.pos.z - mz), want = d < 8 ? Math.atan2(p.pos.x - mx, p.pos.z - mz) : Math.atan2(GX, GZ);
        let da = want - rig.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); rig.root.rotation.y += da * Math.min(1, dt * 3);
        st.talk = g.ui?.speaker === key; animateRig(rig, dt, st);
        if (g.speakers[key] !== rig) g.speakers[key] = rig; // (the master speaks from in here)
        if (rig.glows) for (const m of rig.glows) m.material.opacity = .3 + Math.sin((g.time || 0) * 2) * .12;
      }
      if (!p.dead && !g.cutscene && !I.busy && Math.hypot(p.pos.x, p.pos.z) > GATE_R - .2 && inGate(p.pos.x, p.pos.z)) I.leave();
    },
    enter() {
      const its = [], n = PEOPLE[key].n;
      its.push(g.addInteract({ pos: { x: mx, z: mz }, r: 2.8, h: 2.6, kind: 'social', label: () => t(L(`לדבר עם ${n.he}`, `Talk to ${n.en}`, `Hablar con ${n.es || n.en}`)),
        cond: () => g.world.realm === realm && !master()?.busy && !g.cutscene, onUse: () => { audio.sfxPlay?.('ui'); const p = master(); if (p) talkHere(P, p, rig); } }));
      its.push(g.addInteract({ pos: { x: arrive.x + GX * 1.5, z: arrive.z + GZ * 1.5 }, r: 2, h: 3, kind: 'quiet', label: L('לחזור לכפר', 'Back to the village', 'Volver a la aldea'), cond: () => g.world.realm === realm, onUse: () => I.leave() }));
      return its;
    },
  };
  // its contents: a feature of this realm (built inside it, so the hall's own builder stands on this map's ground)
  if (!g.world.features.some((f) => f.id === 'marea_' + key)) g.world.addFeature({ id: 'marea_' + key, realm: id, x: 0, z: 0, r: 400, keep: true, build: () => dress(g, key, A, h) });
  return realm;
}

// the hall built again at the origin (its own builder, jobplaces.js), and round it the map's own theme (mastervil.js kit, laid
// out in screen terms: +x right, +z toward the camera)
function dress(g, key, A, h) {
  const h0 = { ...h, x: 0, z: 0, ghosts: undefined, gourds: undefined, deer: undefined, smoke: undefined };
  let hall = null; try { hall = buildHall(g, h0); } catch (e) { console.warn('masterarea hall', e); }
  const K = kit(g, { id: 'area_' + h.id, x: 0, z: 0 }), R = K.R;
  const rr = (r0, r1) => r0 + R() * (r1 - r0), open = (a) => Math.abs(Math.atan2(Math.sin(a - PI / 2), Math.cos(a - PI / 2))) < .2; // (layout: the gate is +z, angle PI/2)
  if (key === 'kallimachos') {
    // the arena: tiers of stone all round (open at the gate), a crowd on them, banners and braziers on the top, statues of Ares
    for (let k = 0; k < 5; k++) K.wallRing(0, 0, 33.5 + k * 1.15, .55 * (k + 1), k % 2 ? PAL.stone : PAL.stone2, PI / 2 + .24, PI / 2 - .24 + TAU, 64, { w: 1.2, alt: PAL.rub3 });
    for (let i = 0; i < 12; i++) { const a = PI / 2 + .5 + i / 11 * (TAU - 1), k = i % 3, r = 33.5 + k * 1.15; K.fig(() => makeVillager(200 + i), Math.cos(a) * r, Math.sin(a) * r, -a - PI / 2, { sit: true }, { y: .55 * (k + 1) + .05 }); }
    for (let i = 0; i < 10; i++) { const a = PI / 2 + .4 + i / 9 * (TAU - .8), r = 39.5; if (i % 2) K.banner(Math.cos(a) * r, Math.sin(a) * r, '#9e1b1b', i, 1.2); else K.brazier(Math.cos(a) * (r - .4), Math.sin(a) * (r - .4), undefined, '#ff8a4a', 1.4); }
    for (const sx of [-1, 1]) K.statue(makeAres, sx * 4.2, 31.5, PI, { s: 1.5 });
    K.litter(0, 0, 24, 60, ['#c8a870', '#b8985e', '#a8884e']);
    K.motes('dust', 0, 0, 16, 60, { y0: .2, y1: 2.5 });
  } else if (key === 'atalanta') {
    // the forest round the grove (a wall of oaks and cypresses, open at the gate), a long range along the right, Artemis at the gate
    for (let i = 0; i < 70; i++) { const a = R() * TAU; if (open(a)) continue; const r = rr(30, 44); K.tree(Math.cos(a) * r, Math.sin(a) * r, .9 + R() * .5, i % 3 ? 'oak' : 'cypress'); }
    for (let i = 0; i < 5; i++) K.target(22 + (i % 2) * 1.2, -18 + i * 6, -PI / 2, 1);
    K.stones([[12, -20], [12, 10]], 1.2);
    for (let i = 0; i < 4; i++) K.hay(19.5, -16 + i * 7, PI / 2, 1);
    for (const sx of [-1, 1]) K.statue(makeArtemis, sx * 4.2, 29, PI, { s: 1.4 });
    K.tufts(0, 0, 4, 31, 420, { flowers: .18, fc: ['#f2efe6', '#e8b8d8', '#fff1b0', '#9fe8b0'] }); K.bushes(-24, 8, 3, 6); K.bushes(24, 14, 3, 6); K.bushes(-20, -18, 3, 6); K.bushes(18, 22, 3, 5);
    for (let i = 0; i < 16; i++) { const a = R() * TAU, r = rr(18, 28); if (open(a)) continue; K.tree(Math.cos(a) * r, Math.sin(a) * r, .7 + R() * .4, i % 2 ? 'cypress' : 'olive'); }
    K.pebbles(0, 0, 10, 28, 40); K.litter(0, 0, 28, 80); K.flowers(-14, 14, 3, 40, ['#f2efe6', '#e8b8d8', '#fff1b0']); K.puddle(16, 18, 1.4, .9);
    for (let i = 0; i < 2; i++) K.critter(makeDeer, -14 + i * 5, 20 - i * 3, 1 + i);
    K.motes('leaf', 0, 0, 26, 60, { y0: 1, y1: 9 }); K.motes('fly', 0, 0, 20, 30, { y0: .5, y1: 3 });
  } else if (key === 'autolycus') {
    // the cliffs round the den (heaped dark rock, open at the gate), violet torches on the rim, Hermes' herm at the gate
    for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + R() * .05; if (open(a)) continue; const r = rr(28, 33), q = K.grp(Math.cos(a) * r, Math.sin(a) * r, R() * TAU); for (let k = 0; k < 3; k++) ball(q, 2.2 + R() * 1.6, ['#4a4440', '#3e3a36', '#56504a'][k], (R() - .5) * 2, k * 1.8, (R() - .5) * 2, 0).scale.set(1, 1.1 + R() * .5, 1); }
    for (let i = 0; i < 8; i++) { const a = PI / 2 + .5 + i / 7 * (TAU - 1), r = 22.5; K.torch(Math.cos(a) * r, Math.sin(a) * r, ['#6a2aff', '#a66bff', '#f0e0ff'], 2.2); }
    for (const sx of [-1, 1]) K.statue(makeHermes, sx * 4, 29.5, PI, { s: 1.2, stone: '#9a94a4' });
    K.pebbles(0, 0, 16, 27, 60); K.litter(0, 0, 12, 30, ['#6a5a3a', '#5a4a2e', '#8a6a3a']);
    K.motes('mist', 0, 0, 12, 30, { y0: .1, y1: 1.2, color: '#8a70b0', op: .16 }); K.motes('fly', 0, 0, 18, 26, { y0: 1, y1: 6, color: '#c89aff' });
  }
  const b = K.done();
  const out = new THREE.Group(); out.add(b.root); if (hall?.root) out.add(hall.root);
  return {
    root: out, colliders: [...(hall?.colliders || []), ...b.colliders], lamps: [...(hall?.lamps || []), ...b.lamps],
    update: (dt, t0) => { hall?.update?.(dt, t0); b.update(dt, t0); },
    dispose: () => { hall?.dispose?.(); for (const q of h0.ghosts || []) q.rig?.root?.removeFromParent(); },
  };
}

// ------------------------------------------------------------------------------------------- the hook
// mastervil.js (dev flag only, for now): g.masterAreas.enter(key, from {x, z, face}) takes V to that master's own map; the mage's
// goes through her temple door (mastervil.js), so enter('circe') answers false
export function installMasterAreas(g) {
  if (g.masterAreas) return g.masterAreas;
  g.masterAreas = {
    arena: masterArena, areas: AREAS,
    enter(key, from) {
      const A = AREAS[key]; if (!A || A.temple || !g.interiors) return Promise.resolve(false);
      return g.interiors.enter('area', { id: 'masterarea_' + key, key, x: from.x, z: from.z, face: from.face, name: A.name, sub: A.sub, build: buildArea });
    },
  };
  return g.masterAreas;
}
