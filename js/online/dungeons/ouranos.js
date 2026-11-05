// BETA ONLINE: PARTY DUNGEONS, dungeon 5's boss body: Ouranos Unmade, the Astral Sovereign (data.js BOSSES.ouranos; deepboss.js
// fights with it). The sky-father fallen and broken: a vast torso of floating rock shards held together by threads of
// starlight round a burning heart-star, a crown of orbiting stars, no legs (it trails off into drifting rubble over the floor),
// and two giant hands that leave its body to slam the arena. ~18 m from the floor to the crown: the biggest thing in the game.
// makeOuranos() -> rig; animateOuranos(rig, dt, anim):
//   anim.act    idle | hand | meteor | beam | well | shatter | roar | stag | trans
//   anim.emerge 0..1 (it assembles from falling stars); anim.dying 0..1 (its stars scatter, its rock falls)
//   anim.ph     0..3: the crown turns (1), unmade: the shards drift apart and the cracks burn (2), the last light (3)
//   anim.h0x/h0z/h0s, h1x/h1z/h1s   its hands in its own frame and their state (0 home, 1 flying, 3 resting, 4 back, 5 gone)
//   anim.wk / anim.wo   weak points broken / open (bits: 0 heart, 1 left hand, 2 right hand, 3 crown); anim.vu a stagger window
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone, pivot } from '../../models.js';
import { softSprite } from '../../softfx.js';

const ROCK = '#3a3450', ROCK2 = '#2a2440', ROCK3 = '#4a4266', STAR = '#fff2c0', VIOLET = '#b090ff';
const ease = (k) => k * k * (3 - 2 * k);
const cl = (v) => Math.max(0, Math.min(1, v || 0));
const HOVER = 3;

export function makeOuranos() {
  const root = new THREE.Group(), own = [], fx = (m) => { m.userData.fx = true; return m; };
  const glow = (c, o = .9) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }); own.push(m); return m; };
  const body = pivot(root, 0, HOVER, 0);
  // the torso: shards in three rings round the heart, each on a pivot so they can drift apart (phase 2) and scatter (death)
  const shards = [];
  for (let i = 0; i < 22; i++) {
    const ring = i % 3, a = i * 2.39996, y = 2 + ring * 2.6 + (i % 5) * .35, r = 2.6 - Math.abs(ring - 1) * .6 + (i % 4) * .2;
    const p = pivot(body, Math.sin(a) * r, y, Math.cos(a) * r * .8); p.userData.home = p.position.clone(); p.userData.a = a; p.userData.sp = .2 + (i % 5) * .07;
    const w = 1.2 + (i % 3) * .5, h = 1.1 + (i % 4) * .45; box(p, w, h, w * .8, [ROCK, ROCK2, ROCK3][i % 3], 0, 0, 0).rotation.set(i * .7, i * 1.3, i * .4);
    shards.push(p);
  }
  // the threads of starlight between the shards (one LineSegments, its own material)
  const lineMat = new THREE.LineBasicMaterial({ color: VIOLET, transparent: true, opacity: .55, depthWrite: false }); own.push(lineMat);
  const pairs = []; for (let i = 0; i < shards.length; i++) { pairs.push([i, (i + 1) % shards.length]); if (i % 3 === 0) pairs.push([i, (i + 7) % shards.length]); }
  const lgeo = new THREE.BufferGeometry(); lgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pairs.length * 6), 3)); own.push(lgeo);
  const lines = fx(new THREE.LineSegments(lgeo, lineMat)); body.add(lines);
  // the heart-star (weak point 0): a burning core in the chest, a soft halo
  const heartMat = glow('#ffe8a0', .95), heart = fx(new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), heartMat)); own.push(heart.geometry); heart.position.set(0, 5.2, .4); body.add(heart);
  const halo = softSprite('#ffd890', .7, true); halo.userData.fx = true; halo.scale.setScalar(5.5); heart.add(halo); own.push(halo.material);
  // the shoulders and the arms' upper rock (the hands are free bodies)
  const arms = [-1, 1].map((sx) => { const s = pivot(body, sx * 3.6, 7.2, 0); ball(s, 1.25, ROCK3, 0, 0, 0, 1); box(s, 1.6, 1.4, 1.6, ROCK2, sx * .9, -1.3, .2).rotation.z = sx * .5; box(s, 1.2, 1.6, 1.2, ROCK, sx * 1.5, -2.8, .5).rotation.z = sx * .3; return s; });
  // the head: a broken mass with two star eyes; the crown (weak point 3): seven stars on a turning ring
  const head = pivot(body, 0, 9.6, .2); box(head, 2.4, 2.2, 2.2, ROCK2, 0, 0, 0).rotation.y = .3; box(head, 1.9, .9, 1.6, ROCK3, 0, 1.1, .1).rotation.z = .2;
  const eyeMat = glow(STAR, 1); for (const sx of [-1, 1]) { const e = fx(new THREE.Mesh(new THREE.OctahedronGeometry(.24, 0), eyeMat)); own.push(e.geometry); e.position.set(sx * .6, .2, 1.15); head.add(e); }
  const crown = pivot(head, 0, 2.2, 0), crownMat = glow(STAR, .95), crownStars = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, m = fx(new THREE.Mesh(new THREE.OctahedronGeometry(.42, 0), crownMat)); own.push(m.geometry); m.position.set(Math.sin(a) * 2, 0, Math.cos(a) * 2); m.scale.y = 1.8; crown.add(m); crownStars.push(m); }
  const crownHalo = softSprite(STAR, 0, true); crownHalo.userData.fx = true; crownHalo.scale.setScalar(7); crown.add(crownHalo); own.push(crownHalo.material);
  // the trailing rubble under it (no legs)
  const trail = []; for (let i = 0; i < 7; i++) { const p = pivot(body, Math.sin(i * 2.1) * 1.4, .9 - i * .35, Math.cos(i * 2.1) * 1.2 - i * .2); box(p, .9 - i * .08, .8 - i * .07, .9 - i * .08, i % 2 ? ROCK : ROCK2, 0, 0, 0).rotation.set(i, i * 2, i * .5); trail.push(p); }
  // the hands: palm, thumb, four fingers, a star in the palm (they leave the body: their place is the boss's anim.h*)
  const hands = [-1, 1].map((sx) => {
    const handMat = glow(VIOLET, .8);
    const h = pivot(root, sx * 5.5, HOVER + 4, 2); box(h, 2.6, .9, 3, ROCK2, 0, 0, 0); box(h, 2.2, .5, 2.4, ROCK3, 0, .5, -.2);
    for (let i = 0; i < 4; i++) { const f = pivot(h, -.95 + i * .63, -.1, 1.5); box(f, .5, .55, 1.5, ROCK, 0, 0, .7); f.rotation.x = .3; }
    const th = pivot(h, sx * -1.4, 0, .3); box(th, .55, .55, 1.3, ROCK, 0, 0, .5); th.rotation.y = sx * -.7;
    const star = fx(new THREE.Mesh(new THREE.OctahedronGeometry(.45, 0), handMat)); own.push(star.geometry); star.position.y = -.5; h.add(star);
    return { h, sx, star, y: HOVER + 4 };
  });
  return { root, body, shards, pairs, lines, lgeo, heart, heartMat, halo, arms, head, crown, crownMat, crownStars, crownHalo, eyeMat, trail, hands, own,
    s: { scale: 1 }, t: 0, spread: 0, cr: new THREE.Color(), open: 0, tmp: new THREE.Vector3() };
}

const C_STAR = new THREE.Color(STAR), C_VIO = new THREE.Color(VIOLET), C_LAST = new THREE.Color('#ff7040'), C_WHITE = new THREE.Color('#ffffff'), C_DIM = new THREE.Color('#40305a');
export function animateOuranos(r, dt, A = {}) {
  r.t += dt; const t = r.t, act = A.act || 'idle', k = cl(A.k), hit = cl(A.hit), dying = cl(A.dying), emerge = A.emerge == null ? 1 : cl(A.emerge);
  const ph = A.ph || 0, wk = A.wk | 0, wo = A.wo | 0;
  // assembled from falling stars (emerge), unmade (phase 2+: the shards drift apart), scattered in death
  const gather = ease(emerge), want = (ph >= 2 ? .55 : ph >= 1 ? .2 : 0) + (act === 'beam' ? .35 * ease(k) : 0) + (act === 'stag' ? .3 : 0) + (act === 'trans' || act === 'roar' ? .6 * Math.sin(Math.min(1, k + hit) * Math.PI) : 0);
  r.spread += (want - r.spread) * Math.min(1, dt * 3);
  const scatter = (1 - gather) * 9 + dying * 14;
  r.body.position.y = HOVER + Math.sin(t * .7) * .35 - (act === 'shatter' && hit > 0 ? 1.4 * (1 - hit) : 0) - dying * dying * 6;
  r.body.rotation.y = Math.sin(t * .3) * .08;
  r.shards.forEach((p, i) => {
    const H = p.userData.home, a = p.userData.a + t * p.userData.sp * (1 + r.spread);
    const out = 1 + r.spread * .35 + scatter * .12;
    p.position.set(Math.sin(a) * Math.hypot(H.x, H.z) * out, H.y + scatter * (1 - dying) * (1 + (i % 3)) * .8 - dying * dying * (3 + i % 4) * 2, Math.cos(a) * Math.hypot(H.x, H.z) * .8 * out);
    p.rotation.y += dt * p.userData.sp; p.visible = gather > .02 || i % 2 === 0;
  });
  // the starlight threads follow the shards
  const P = r.lgeo.attributes.position, v = r.tmp;
  r.pairs.forEach(([a, b], j) => { v.copy(r.shards[a].position); P.setXYZ(j * 2, v.x, v.y, v.z); v.copy(r.shards[b].position); P.setXYZ(j * 2 + 1, v.x, v.y, v.z); });
  P.needsUpdate = true; r.lines.material.opacity = (.35 + .3 * Math.sin(t * 2) + r.spread * .3) * gather * (1 - dying);
  // the colour: starlight; violet threads; the last light burns orange-red
  r.cr.copy(C_STAR).lerp(C_LAST, ph >= 3 ? .65 + .3 * Math.sin(t * 6) : 0);
  // the heart (weak point 0): it charges for the beam, opens after it (bare: bright and big), broken: dim
  const hb = wk & 1, ho = wo & 1;
  r.open += ((ho ? 1 : act === 'beam' ? .6 * ease(k) : 0) - r.open) * Math.min(1, dt * 5);
  r.heartMat.color.copy(hb ? C_DIM : r.cr); r.heartMat.opacity = (.75 + .25 * Math.sin(t * (ho ? 9 : 3))) * gather;
  r.heart.scale.setScalar((1 + r.open * .7 + (act === 'beam' ? .5 * ease(k) : 0)) * (hb ? .6 : 1));
  r.halo.material.opacity = (hb ? .15 : .45 + r.open * .5) * gather * (1 - dying); r.halo.material.color.copy(r.cr);
  // the arms rise for a hand, the meteors and the well
  const raise = act === 'meteor' || act === 'well' ? ease(Math.max(k, hit)) : act === 'hand' ? .5 * ease(k) : act === 'trans' || act === 'roar' ? 1 : 0;
  r.arms.forEach((s, i) => { s.rotation.z = (i ? -1 : 1) * (-.2 - raise * 1.1); s.rotation.x = -raise * .4; });
  // the head and the crown (weak point 3): the crown turns faster with every phase, flares for the beam and the meteors
  r.head.rotation.x = act === 'beam' ? -.3 * ease(k) : act === 'shatter' ? .3 : 0;
  const cb = wk & 8, co = wo & 8;
  r.crown.rotation.y = t * (.4 + ph * .5 + (act === 'beam' || act === 'meteor' ? 2 * k : 0));
  r.crownMat.color.copy(cb ? C_DIM : co ? C_WHITE : r.cr); r.crownMat.opacity = (cb ? .4 : .8 + .2 * Math.sin(t * 5)) * gather;
  r.crownHalo.material.opacity = (cb ? 0 : co ? .55 + .3 * Math.sin(t * 8) : ph >= 1 ? .25 : 0) * gather * (1 - dying);
  r.crownStars.forEach((m, i) => { m.position.y = Math.sin(t * 2 + i) * .3 + (ph >= 3 ? Math.sin(t * 6 + i) * .4 : 0); });
  r.eyeMat.color.copy(r.cr);
  r.trail.forEach((p, i) => { p.position.x = Math.sin(i * 2.1 + t * .5) * (1.4 + r.spread); p.rotation.y += dt * .5; });
  // the hands: at home on its shoulders, flying to their mark (raised), slammed down (resting: weak points 1, 2), back, gone
  r.hands.forEach((H, i) => {
    const st = A['h' + i + 's'] | 0, hx = A['h' + i + 'x'], hz = A['h' + i + 'z'];
    const homeX = H.sx * 5.5, homeZ = 2, x = Number.isFinite(hx) && (hx || hz) ? hx : homeX, z = Number.isFinite(hz) && (hx || hz) ? hz : homeZ;
    const yWant = st === 3 ? .6 : st === 1 ? 7 + 2 * Math.sin(Math.min(1, k) * Math.PI * .5) : st === 5 ? -4 : HOVER + 4 + Math.sin(t * 1.2 + i) * .3;
    H.y += (yWant - H.y) * Math.min(1, dt * (st === 3 ? 18 : 4));
    H.h.position.set(x, H.y - dying * dying * 8, z); H.h.visible = st !== 5 && gather > .3;
    H.h.rotation.z = H.sx * (st === 3 ? 0 : .3); H.h.rotation.x = st === 1 ? -.4 : 0;
    const broken = wk & (1 << (i + 1)), open = wo & (1 << (i + 1));
    H.star.material.color.copy(broken ? C_DIM : open ? C_WHITE : C_VIO); H.star.scale.setScalar(open ? 1.6 + .4 * Math.sin(t * 8) : 1);
  });
  if (A.vu > 0) r.heartMat.opacity *= .6 + .4 * Math.sin(t * 22);
}
