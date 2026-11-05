// BETA ONLINE: PARTY DUNGEONS, dungeon 4's boss body: Keteios, the Abyssal Warden (data.js BOSSES.keteios; deepboss.js fights
// with it). A sea-serpent knight coiled round the drowned temple's altar pool: three coils of an eel's body, an armoured upper
// torso rising out of them, a trident in its right hand, a clawed left, armoured gill plates on both sides of its neck (two weak
// points) and a lantern-lure arching over its head (the third). Far bigger than anything else in the game's dungeons: ~13 m.
// makeKeteios() -> rig; animateKeteios(rig, dt, anim) poses it from the boss's animation state (every page the same):
//   anim.act   idle | thrust | sweep | quake | gaze | wave | pull | grasp | roar | stag | trans
//   anim.k / anim.hit   the wind-up / the strike; anim.emerge 0..1 (it rises from the pool); anim.dying 0..1 (it sinks)
//   anim.ph    0, 1, 2 (the seal cracks: its gills flare; enraged: the glow turns violet-red)
//   anim.wk / anim.wo   the weak points broken / open (bits: 0 lure, 1 left gill, 2 right gill); anim.vu its stagger window
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone, pivot } from '../../models.js';

const SKIN = '#1e4a52', SKIN2 = '#163a42', BELLY = '#6a9a8a', ARMOR = '#4a5a62', ARMOR2 = '#36444c', GOLD = '#b89a52', BONE = '#d8d0b8', GLOW = '#7af0ff';
const ease = (k) => k * k * (3 - 2 * k);
const cl = (v) => Math.max(0, Math.min(1, v || 0));

export function makeKeteios() {
  const root = new THREE.Group(), own = [], fx = (m) => { m.userData.fx = true; return m; };
  const glowMat = (c, o = .9) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }); own.push(m); return m; };
  const lift = pivot(root, 0, 0, 0);
  // the coils: three rings of the eel's body round the pool, each a ring of segments with a fin ridge
  const coils = [];
  for (let c = 0; c < 3; c++) {
    const cp = pivot(lift, 0, .6 + c * 1.05, 0), r = 4.6 - c * .9, n = 14 - c * 2; coils.push(cp);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + c * .4, sp = pivot(cp, Math.sin(a) * r, 0, Math.cos(a) * r); sp.rotation.y = a + Math.PI / 2;
      tcyl(sp, 1.0 - c * .12, 1.05 - c * .12, 2.3 - c * .2, i % 2 ? SKIN : SKIN2, 0, 0, 0, 8).rotation.z = Math.PI / 2;
      box(sp, 1.9 - c * .2, .3, .7, BELLY, 0, -.75 + c * .08, .35);
      if (i % 2 === 0) cone(sp, .32, 1.1 - c * .15, '#2a6a6a', 0, .95 - c * .1, 0, 4);
    }
  }
  // the tail out of the coils behind it: a tapering chain ending in a broad fin
  const tail = []; let tp = pivot(lift, 0, .9, -4.6);
  for (let i = 0; i < 5; i++) { const s = pivot(tp, 0, 0, i ? -1.5 : 0); tcyl(s, .85 - i * .14, .9 - i * .14, 1.7, i % 2 ? SKIN : SKIN2, 0, 0, -.6, 7).rotation.x = Math.PI / 2; tail.push(s); tp = s; }
  const fin = pivot(tp, 0, 0, -1.6); box(fin, .2, 2.6, 2.2, '#2a6a6a', 0, .4, -.6).rotation.x = .3; box(fin, .15, 1.6, 1.4, '#3a8a8a', 0, 1.2, -1.2).rotation.x = .6;
  // the spine rising from the coils' middle: three pivots leaning forward (+z)
  const spine = []; let sp = pivot(lift, 0, 2.6, 0);
  for (let i = 0; i < 3; i++) { const s = pivot(sp, 0, i ? 1.7 : 0, 0); tcyl(s, 1.25 - i * .08, 1.4 - i * .08, 1.9, i % 2 ? SKIN2 : SKIN, 0, .85, 0, 10); box(s, 1.6, 1.4, .5, BELLY, 0, .85, .95); spine.push(s); sp = s; }
  // the armoured torso: breastplate, shoulder guards, a belt of gold scales
  const torso = pivot(spine[2], 0, 1.8, 0);
  box(torso, 3.6, 2.4, 2.2, ARMOR, 0, .9, 0); box(torso, 3.2, .4, 2.3, GOLD, 0, -.25, 0); box(torso, 2.4, 1.4, .3, ARMOR2, 0, 1.2, 1.15);
  for (let i = 0; i < 3; i++) box(torso, 2.6 - i * .4, .18, .25, GOLD, 0, .4 + i * .5, 1.2);
  const shoulders = [-1, 1].map((sx) => { const s = pivot(torso, sx * 2.1, 1.7, 0); ball(s, .95, ARMOR, 0, 0, 0, 1); box(s, 1.5, .35, 1.7, ARMOR2, sx * .25, .55, 0).rotation.z = -sx * .35; cone(s, .25, .9, BONE, sx * .4, .95, 0, 4).rotation.z = -sx * .5; return s; });
  // the arms: upper, fore, hand; the right holds the trident
  const arm = (sx) => {
    const up = pivot(shoulders[sx > 0 ? 1 : 0], sx * .3, -.2, 0); tcyl(up, .55, .6, 2.4, SKIN, 0, -1.2, 0, 8); box(up, .9, 1.2, .9, ARMOR2, 0, -.6, 0);
    const fore = pivot(up, 0, -2.4, 0); tcyl(fore, .45, .55, 2.2, SKIN2, 0, -1.1, 0, 8); box(fore, .75, 1.3, .75, ARMOR, 0, -1, .05);
    const hand = pivot(fore, 0, -2.3, 0); ball(hand, .55, SKIN, 0, 0, 0, 1); for (let i = 0; i < 4; i++) cone(hand, .12, .7, BONE, (i - 1.5) * .22, -.45, .25, 4).rotation.x = Math.PI * .8;
    return { up, fore, hand };
  };
  const R = arm(1), Lf = arm(-1);
  const trident = pivot(R.hand, 0, 0, 0); trident.rotation.x = Math.PI / 2;
  tcyl(trident, .14, .14, 10, GOLD, 0, 1.5, 0, 6);
  const tip = pivot(trident, 0, 6.5, 0); box(tip, 2.2, .25, .25, GOLD, 0, 0, 0);
  for (const x of [-1, 0, 1]) cone(tip, .2, x ? 1.6 : 2.2, '#d8c890', x * 1, x ? .8 : 1.1, 0, 4);
  // the neck, the gill plates (weak points 1, 2), the head with its jaw, the lantern-lure (weak point 0)
  const neck = pivot(torso, 0, 2.2, .3); tcyl(neck, .75, .95, 1.6, SKIN, 0, .7, 0, 8);
  const gills = [-1, 1].map((sx) => {
    const gp = pivot(neck, sx * .95, .7, 0); gp.rotation.z = sx * .2;
    box(gp, .35, 1.7, 1.5, ARMOR, sx * .1, 0, 0); box(gp, .2, 1.3, 1.1, ARMOR2, sx * .25, 0, .1);
    const slitMat = glowMat(GLOW, .55); const slits = [];
    for (let i = 0; i < 3; i++) { const m = fx(new THREE.Mesh(new THREE.BoxGeometry(.06, .18, 1.0), slitMat)); own.push(m.geometry); m.position.set(sx * .4, -.45 + i * .45, .05); gp.add(m); slits.push(m); }
    return { gp, slitMat, slits, sx };
  });
  const head = pivot(neck, 0, 1.6, .4); head.rotation.x = .25;
  box(head, 1.9, 1.3, 2.6, SKIN2, 0, .3, .6); box(head, 1.6, .5, 1.8, ARMOR, 0, .95, .3);
  for (const sx of [-1, 1]) { cone(head, .22, 1.3, BONE, sx * .7, 1.3, -.4, 4).rotation.x = -.7; }
  box(head, .2, 1.1, 2.2, '#2a6a6a', 0, 1.35, -.2); // (the crest fin)
  const jaw = pivot(head, 0, -.2, .3); box(jaw, 1.6, .45, 2.3, SKIN, 0, -.2, .8); for (let i = 0; i < 6; i++) cone(jaw, .08, .35, BONE, -.6 + i * .24, .1, 1.7, 4);
  const eyeMat = glowMat('#c0fff8', .95);
  for (const sx of [-1, 1]) { const e = fx(new THREE.Mesh(new THREE.OctahedronGeometry(.17, 0), eyeMat)); own.push(e.geometry); e.position.set(sx * .62, .55, 1.6); head.add(e); }
  const stalk = pivot(head, 0, 1.2, .7); const st = []; let s0 = stalk;
  for (let i = 0; i < 4; i++) { const s = pivot(s0, 0, i ? .9 : 0, 0); s.rotation.x = .45; tcyl(s, .1, .14, .95, SKIN2, 0, .45, 0, 5); st.push(s); s0 = s; }
  const lantern = pivot(s0, 0, 1.0, 0);
  const lureMat = glowMat(GLOW, .85), lure = fx(new THREE.Mesh(new THREE.IcosahedronGeometry(.55, 1), lureMat)); own.push(lure.geometry); lantern.add(lure);
  const cage = []; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2, c = tcyl(lantern, .05, .05, 1.3, GOLD, Math.sin(a) * .55, 0, Math.cos(a) * .55, 4); cage.push(c); }
  // a soft halo round the lure (its warning grows here: the gaze)
  const haloMat = glowMat(GLOW, 0); const halo = fx(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), haloMat)); own.push(halo.geometry); halo.scale.setScalar(1.2); lantern.add(halo);
  // the water it rises from: a ring of foam on the pool (the pool itself is the realm's)
  const foamMat = glowMat('#c8f4f0', .35), foam = fx(new THREE.Mesh(new THREE.RingGeometry(4.2, 6.2, 28), foamMat)); foam.rotation.x = -Math.PI / 2; foam.position.y = .15; own.push(foam.geometry); root.add(foam);
  return { root, lift, coils, tail, fin, spine, torso, shoulders, R, L: Lf, trident, neck, gills, head, jaw, stalk: st, lantern, lure, lureMat, halo, haloMat, eyeMat, foam, foamMat, own,
    s: { scale: 1 }, t: 0, lean: 0, twist: 0, draw: 0, raise: 0, cr: new THREE.Color(), gone: [0, 0, 0] };
}

const C_GLOW = new THREE.Color(GLOW), C_RAGE = new THREE.Color('#ff3a8a'), C_DIM = new THREE.Color('#203a40'), C_WHITE = new THREE.Color('#ffffff');
export function animateKeteios(r, dt, A = {}) {
  r.t += dt; const t = r.t, act = A.act || 'idle', k = cl(A.k), hit = cl(A.hit), dying = cl(A.dying), emerge = A.emerge == null ? 1 : cl(A.emerge);
  const ph = A.ph || 0, wk = A.wk | 0, wo = A.wo | 0;
  // rising from the pool / sinking back into it
  const down = Math.max(1 - ease(emerge), dying > .25 ? ease((dying - .25) / .75) : 0);
  r.lift.position.y = -down * 13; r.foam.visible = down < .98; r.foamMat.opacity = .25 + .25 * Math.sin(t * 2) + .4 * (A.act === 'pull' ? 1 : 0);
  r.foam.rotation.z = t * (act === 'pull' ? 2.5 : .2);
  // the coils breathe; they tighten for the sweep and the undertow
  const tight = act === 'sweep' ? ease(k) * (1 - hit) : act === 'pull' ? .6 : 0;
  r.coils.forEach((c, i) => { c.rotation.y = Math.sin(t * .4 + i) * .08 + (act === 'sweep' && hit > 0 ? hit * Math.PI * 1.4 * (i % 2 ? -1 : 1) * .15 : 0); c.scale.set(1 - tight * .15, 1 + Math.sin(t * 1.3 + i) * .03, 1 - tight * .15); });
  r.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 1.4 - i * .6) * .25 + (act === 'sweep' ? (hit > 0 ? -1.2 : ease(k) * .6) : 0); s.rotation.x = Math.sin(t * .9 - i * .5) * .08; });
  // the body's lean: back for the thrust's draw, forward for the strike, up for the quake, low for the gaze
  let lean = .1, twist = 0, draw = 0, raise = 0;
  if (act === 'thrust') { draw = hit > 0 ? -1.1 * (1 - hit * .5) : ease(k); lean = hit > 0 ? .55 : -.25 * ease(k); }
  else if (act === 'sweep') { twist = hit > 0 ? -2.2 * ease(hit) + 1.1 : 1.1 * ease(k); lean = .2; }
  else if (act === 'quake') { raise = hit > 0 ? -.4 : ease(k); lean = hit > 0 ? .7 : -.4 * ease(k); }
  else if (act === 'gaze') { lean = .45 * ease(k); }
  else if (act === 'wave') { raise = ease(Math.max(k, hit)); lean = -.25; }
  else if (act === 'pull') { lean = -.35; raise = .3; }
  else if (act === 'grasp') { lean = .5 * ease(k); raise = -.3; }
  else if (act === 'roar' || act === 'trans') { lean = -.55 * Math.sin(Math.min(1, k + hit) * Math.PI); raise = .7; }
  else if (act === 'stag') { lean = .35 + Math.sin(t * 9) * .1; twist = Math.sin(t * 7) * .25; }
  if (dying) { lean = -.3 - dying * .5; raise = .6 * (1 - dying); }
  const sp = Math.min(1, dt * (hit > 0 ? 12 : 4));
  r.lean += (lean - r.lean) * sp; r.twist += (twist - r.twist) * sp; r.draw += (draw - r.draw) * sp; r.raise += (raise - r.raise) * sp;
  r.spine.forEach((s, i) => { s.rotation.x = r.lean / 3 + Math.sin(t * .8 + i) * .03; s.rotation.z = Math.sin(t * .6 - i * .5) * .05; });
  r.spine[0].rotation.y = r.twist;
  // the arms: the trident drawn back and thrust, both raised for the quake and the wave, low for the grasp
  r.R.up.rotation.x = -.6 - r.draw * .9 - r.raise * 1.6; r.R.up.rotation.z = -.25; r.R.fore.rotation.x = -.6 + r.draw * .5;
  r.L.up.rotation.x = -.3 - r.raise * 1.8 + (act === 'grasp' ? .9 * ease(k) : 0); r.L.up.rotation.z = .35 + Math.sin(t * 1.1) * .05; r.L.fore.rotation.x = -.7 - r.raise * .3;
  r.trident.rotation.x = Math.PI / 2 - r.draw * .25;
  // the jaw and the head: open for the roar and the pull, low for the gaze
  r.jaw.rotation.x = act === 'roar' || act === 'trans' || act === 'pull' ? .55 : act === 'gaze' ? .2 : .08 + .05 * Math.sin(t * 2);
  r.head.rotation.x = .25 + (act === 'gaze' ? .35 * ease(k) : 0);
  r.stalk.forEach((s, i) => { s.rotation.x = .45 + Math.sin(t * 1.7 + i) * .08 + (act === 'gaze' ? .1 * ease(k) : 0); });
  // the glow: cyan; whiter as it is hurt by phase; violet-red when enraged
  r.cr.copy(C_GLOW).lerp(C_RAGE, ph >= 2 ? .55 + .25 * Math.sin(t * 5) : 0);
  // the lantern (weak point 0): broken -> dark and the cage open; the gaze -> a halo that swells; open -> a slow pulse
  const lureBroken = wk & 1, lureOpen = wo & 1;
  r.lureMat.color.copy(lureBroken ? C_DIM : r.cr); r.lureMat.opacity = lureBroken ? .4 : .7 + .25 * Math.sin(t * (lureOpen ? 4 : 2));
  r.lure.scale.setScalar(lureBroken ? .55 : 1 + (act === 'gaze' ? .6 * ease(k) : 0));
  r.haloMat.color.copy(r.cr); r.haloMat.opacity = lureBroken ? 0 : act === 'gaze' ? .15 + .35 * ease(k) * (hit > 0 ? 1 - hit : 1) : 0;
  r.halo.scale.setScalar(1.2 + (act === 'gaze' ? 3.5 * ease(k) : 0));
  r.eyeMat.color.copy(r.cr);
  // the gill plates (weak points 1, 2): open -> their slits glow; broken -> the plate hangs off, the slits burn white
  r.gills.forEach((G, i) => {
    const broken = wk & (1 << (i + 1)), open = wo & (1 << (i + 1));
    r.gone[i] += ((broken ? 1 : 0) - r.gone[i]) * Math.min(1, dt * 4);
    G.gp.rotation.z = G.sx * (.2 + r.gone[i] * 1.1 + (ph >= 1 && !broken ? .12 * Math.sin(t * 3) : 0)); G.gp.position.y = .7 - r.gone[i] * .6;
    G.slitMat.color.copy(broken ? C_WHITE : r.cr); G.slitMat.opacity = broken ? .9 : open ? .45 + .4 * Math.abs(Math.sin(t * 3)) : .2;
  });
  // a stagger window (vuln): everything flickers
  if (A.vu > 0) r.lureMat.opacity *= .6 + .4 * Math.sin(t * 20);
}
