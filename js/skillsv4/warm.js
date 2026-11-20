// SKILLS V4: the shader programs of her job's skills linked BEFORE her first cast (coordinator 17.11: a first ultimate compiled up
// to 8 programs in its frames, a hitch of tens of ms each on a real GPU; skillkit.js already keeps them linked after one cast).
// ONLINE ONLY (online.js installs it). Once she is in the world, with nothing else to do (state play, no cutscene, 2 s after her
// job is known), a sample of each piece her job's skills draw is made OUT of the scene, shrunk to nothing, and its material is
// compiled with three's compileAsync, ONE material a frame, so no frame stalls on more than one program:
//   the kit's pieces      what her job's skills call (read from their own code: kit.flash, kit.shock, ... and the v4 helpers that
//                         wrap them), each in the material it is made with (skillkit.js), so the program is the same
//   fxrun's run program   the batched draw each transparent piece would be drawn with (fxrun.js fxrunWarm, by its key), and
//                         those of the combat effects main.js compiles at the start (fx.js probes, g.fxProbes)
//   hit sparks, a plain mesh  what every cast strikes (hitfx.js sprites, plain and additive; a foe's white flash, entities.js)
//   fx2d                  the hand-drawn 2D layer over the skills (built here, as a first cast would: fx2d.js build)
//   glow.js               (Phase C) its three mesh programs (glowArc, glowBeam, glowWall) and the one shared particle draw (GLOWP,
//                         compiled where it stands in the scene, never put in the sample box): every job, since every v4
//                         blow strikes with hitGlow
//   the salmon            (Roy 20.11) Salmon Toss's pooled 3D fish (skills/ref.js salmonFish): its shared material, every job
// Then the kit's own materials go through skillkit.js release (one kept per program: three keeps the program), and fxrun keeps its
// run materials. Nothing is drawn, nothing is added to the scene, nothing changes in a cast. Again when her job (or calling)
// changes: only the programs not linked yet are new. g.sv4warm: { key, done, made, ms } (tests read it).
import * as THREE from '../three.module.min.js';
import { Kit, voxel } from '../skillkit.js';
import { softSprite, softMaterial } from '../softfx.js';
import { pxGlow } from '../pxfx.js';
import { fxrunWarm } from '../fxrun.js';
import { glowVox } from './vfx.js';
import { glowSamples, glowMesh } from './glow.js';
import { BY_ID, OLD_PATH } from './index.js';
import { AUTHORED } from './skills/index.js';
import { salmonSample } from './skills/ref.js';

const ROWS = ['HH', 'HH'], PAL = { H: '#c0a070' };
// a kit that keeps what it is given instead of putting it in the scene (no updates: a sample is never seen, never moves)
class Sample extends Kit {
  constructor(g) { super(g, null); this.objs = []; }
  add(obj) { if (obj) this.objs.push(obj); return { obj, kill() {} }; }
}
// what a piece needs, by the words in a skill's code (its own run and the helpers it calls)
const USE = [
  [/kit\.flash|kit\.impact|\bfl\(|\bflash\(|runStd/, (k, P) => { k.flash(P); k.flash(P, { depthTest: false }); }],
  [/kit\.shock|kit\.impact|upright\(|runStd/, (k, P) => k.shock(P)],
  [/kit\.wall/, (k, P) => k.wall(P)],
  [/kit\.groundMark/, (k, P) => k.groundMark(P)],
  [/kit\.telegraph|tele:\s*true|runStd/, (k, P) => { k.telegraph(P); k.runeRing(P); }], // (v4look A4: a v4 cast's own telegraph is the rune ring, vfx.js dress)
  [/kit\.runes|runStd/, (k, P) => k.runes(P, { n: 1 })],
  [/kit\.core|launch|runStd/, (k, P) => k.core(P)],
  [/kit\.debris|kit\.impact|chips/, (k, P) => k.debris(P, { n: 1 })],
  [/kit\.trail|\btr\(/, (k) => { k.objs.push(new THREE.Sprite(softMaterial('#ffffff', .8))); }],
  [/kit\.frost|freeze|frost/, (k) => { k.objs.push(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), pxGlow('#bff0ff', .45))); }],
  [/kit\.afterimage/, (k) => { const m = new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: .55, depthWrite: false, fog: false }); m.userData.own = true; k.objs.push(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m)); }],
  [/voxel|\bvox\(|\bpv\(|pooled\(|slash\(|thrust\(|voxelAt|voxv\(|\bvs\(|swing\(|burst\(/, (k) => { k.objs.push(voxel(ROWS, PAL), voxel(ROWS, PAL, { opacity: .8 }), voxel(ROWS, PAL, { outline: '#160f24' }),
    glowVox(voxel(ROWS, PAL)), glowVox(voxel(ROWS, PAL, { opacity: .8 })), glowVox(voxel(ROWS, PAL, { outline: '#160f24' }))); }], // (v4look A3: the pools' models in pxify's light, vfx.js glowVox; .8: pv's, no depth write; the batches' own pooled masks, voxelTwin / voxv / vs / swing / burst (b03, b05), are the same program: Phase C keeps it, SMOOTH only moves a uniform)
  [/softSprite|sparks\(|kit\.debris|kit\.core/, (k) => { k.objs.push(softSprite('#ffffff', .8), softSprite('#ffffff', .8, true)); }],
];
// the code of her job's skills (and Salmon Toss): what they call
function wordsOf(job, path) {
  let src = '';
  for (const [id, a] of Object.entries(AUTHORED)) {
    const r = BY_ID.get(id); if (!r || (r.job && r.job !== job) || (r.path && path && OLD_PATH[r.path] !== path)) continue;
    try { src += String(a.run) + '\n' + JSON.stringify(a.e || {}) + '\n'; } catch { /* */ }
  }
  return src;
}
const frame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));

export function installWarm(g) {
  const W = g.sv4warm = { key: null, done: false, made: 0, ms: 0, busy: false };
  let seen = null, since = 0;
  async function warm(key, job, path) {
    W.busy = true; W.done = false; W.key = key; const t0 = performance.now();
    try {
      const R = g.R, ren = R?.renderer, cam = R?.camera; if (!ren?.compileAsync || !cam || !g.scene) return;
      const src = wordsOf(job, path), k = new Sample(g), P = { x: 0, y: 0, z: 0 };
      for (const [re, make] of USE) if (re.test(src)) { try { make(k, P); } catch (e) { console.warn('sv4 warm', e); } }
      k.objs.push(salmonSample()); // (Salmon Toss, everyone's first skill: its pooled 3D fish's shared material, ref.js salmonFish, Roy 20.11)
      // every job's casts: the hit sparks they strike (hitfx.js: sprites over everything, plain and additive) and a plain opaque mesh
      const map = k.objs.find((o) => o.isSprite && o.material?.map)?.material.map || null;
      for (const blending of [THREE.NormalBlending, THREE.AdditiveBlending]) { const m = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, blending }); m.userData.own = true; k.objs.push(new THREE.Sprite(m)); }
      { // a struck foe's white flash on a skinned part (entities.js WHITE) and the warning star on a foe's weapon (underfoes.js glint:
        // a canvas map of no colour space, over everything): both drawn the first time round her ultimate in a busy fight
        const m = new THREE.MeshBasicMaterial({ color: '#ffffff' }); m.userData.own = true;
        const geo = new THREE.BoxGeometry(1, 1, 1), n = geo.attributes.position.count;
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(.25), 4));
        const sk = new THREE.SkinnedMesh(geo, m), bone = new THREE.Bone(); sk.add(bone); sk.bind(new THREE.Skeleton([bone])); sk.receiveShadow = true; k.objs.push(sk);
        const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
        if (cv) { cv.width = cv.height = 2; const gm = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false, depthWrite: false, fog: false }); gm.userData.own = true; k.objs.push(new THREE.Sprite(gm)); }
      }
      for (const o of glowSamples(g)) k.objs.push(o); // (Phase C: glow.js's mesh programs)
      for (const rs of [false, true]) { const m = new THREE.MeshBasicMaterial({ color: '#ffffff' }); m.userData.own = true; const x = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); x.receiveShadow = rs; k.objs.push(x); } // (a struck foe's white flash, entities.js: its parts take shadows)
      // shrunk to nothing where she stands (in no scene): a sample's world matrix as a real piece's, its size zero
      const box = new THREE.Group(); for (const o of k.objs) box.add(o);
      box.position.copy(g.player?.pos || new THREE.Vector3()); box.scale.setScalar(1e-4); box.updateMatrixWorld(true);
      const leaves = []; box.traverse((o) => { if (o.material && (o.isMesh || o.isSprite)) leaves.push(o); });
      // fxrun's run programs: of these, and of the combat effects main.js already compiles plainly (fx.js probes: the hit
      // splashes, the trails, the foes' red attack warnings), which a busy fight batches the first time round her ultimate
      const fxp = []; g.fxProbes?.traverse?.((o) => { if (o.material && (o.isMesh || o.isSprite)) fxp.push(o); }); g.fxProbes?.updateMatrixWorld?.(true);
      const runs = fxrunWarm([...leaves, ...fxp]);
      const jobs = [...leaves, ...runs, glowMesh(g)]; if (g.fx2d?.on) { try { g.fx2d.build(); } catch { /* */ } if (g.fx2d.mesh) jobs.push(g.fx2d.mesh); }
      for (const o of jobs) { // one a frame
        if (W.key !== key) return; // (her job changed meanwhile: the new one starts over)
        await frame();
        try { await ren.compileAsync(o, cam, g.scene); W.made++; } catch { /* a material it cannot compile alone: drawn as before */ }
      }
      k.drop(box); // (the kit's own materials: one kept per program, skillkit.js release)
      W.done = true;
    } finally { W.ms = Math.round(performance.now() - t0); W.busy = false; }
  }
  g.updaters?.push({ fn: () => {
    const J = g.jobs, job = J?.active || null;
    if (!job || g.state !== 'play' || g.cutscene || !g.R?.renderer) return true;
    const path = job === 'mage' ? (J.path || null) : null, key = job + '|' + (path || '');
    if (key !== seen) { seen = key; since = g.time || 0; return true; }
    if (W.busy || W.key === key || (g.time || 0) - since < 2) return true;
    warm(key, job, path);
    return true;
  } });
  return W;
}
