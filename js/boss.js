// Boss fights. A boss is an Enemy with its own mind: a set of telegraphed attacks (a red shape on the ground fills
// up while it winds up, then the blow lands where the shape was), a second phase at half health, summoned help,
// a long death, and a named health bar across the top of the screen.
// Kampe, warden of Tartarus (chapter 3): woman above, serpent below, a scorpion's tail over her shoulder and a
// giant barbed whip in her right fist. She feeds the souls stolen from the Asphodel to the seal under Hades' hall.
import * as THREE from './three.module.min.js';
import { Enemy, ETYPES, angTo, lerpAng } from './entities.js';
import { humanoid, box, tcyl, ball, cone, pivot, finish } from './models.js';
import { bake, torus, belt } from './cast.js';
import { audio } from './audio.js';
import { TELE_K } from './projectiles.js'; // round 23: telegraphs 20% more see-through, one factor for all
import { t } from './i18n.js';
import { L } from './text.js';
import { PXART, pxDress } from './pxfoes.js';
import { VFOES, tailRope, tickRopes } from './foestyle.js'; // round 33: the new V look (her snakes swing with weight)
import { dotTicks } from './dotticks.js'; // dmg155 (Roy 13.11): a damage-over-time in 4 ticks, one every half second
import { paceAttack } from './campdiff.js'; // Roy 03.12: the campaign's difficulty (g.camp; null online: nothing below changes)

const TAU = Math.PI * 2, tmp = new THREE.Vector3();
const sfx = (n, alt, o) => { if (audio.has ? audio.has(n) : true) audio.sfxPlay(n, o); else if (alt) audio.sfxPlay(alt, o); };
const angDiff = (a, b) => { let d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

// ================================================================== the model
// her arms: a strong woman's, in her green skin with serpent scales down the outside, a bronze armband and leather
// bracers; the right fist grips the whip's handle, the left is an open hand with dark claws. Built on the humanoid's
// shoulder, elbow and hand joints (whose stock arms are far too thin for her), so every pose still drives them.
function arms(r, SK, SC, SC2, BR, BR2) {
  for (const j of [r.armL, r.armR, r.elbowL, r.elbowR]) for (const c of [...j.children]) if (c.isMesh) j.remove(c);
  const NAIL = '#1a2214', KN = '#5f7a50';
  for (const [A, E, Hd, sx] of [[r.armL, r.elbowL, r.handL, -1], [r.armR, r.elbowR, r.handR, 1]]) {
    A.position.x = sx * .3;
    ball(A, .105, SK, sx * .012, -.01, 0, 1).scale.set(1.05, 1.12, 1); // deltoid
    tcyl(A, .088, .072, .3, SK, 0, -.16, 0, 8);
    ball(A, .07, SK, 0, -.14, .035, 1).scale.set(1, 1.6, 1); // biceps
    for (let i = 0; i < 4; i++) { const s = box(A, .05, .055, .05, i % 2 ? SC2 : SC, sx * .068, -.04 - i * .062, -.01); s.rotation.set(0, .78, sx * .2, 'ZYX'); }
    torus(A, .084, .016, BR, 0, -.085, 0).rotation.x = Math.PI / 2; // armband
    ball(E, .073, SK, 0, 0, 0, 1);
    tcyl(E, .077, .056, .29, SK, 0, -.145, 0, 8);
    ball(E, .068, SK, 0, -.075, .018, 1).scale.set(1, 1.5, 1);
    tcyl(E, .075, .064, .13, BR2, 0, -.205, 0, 8); // bracer
    for (const y of [-.14, -.27]) tcyl(E, .079, .079, .02, BR, 0, y, 0, 8, { noShadow: true });
    Hd.scale.setScalar(1.3);
    if (sx > 0) {
      // the whip hand (v31, Roy: "the left hand looks great, the right is an unclear blob; the same hand mirrored, holding
      // the whip nicely"): the left hand's fingers and claws, closed round the handle; built below on the handle itself
      // (whipFist), so the grip stays round it whichever way animateKampe turns the whip
    } else {
      // the open hand: palm, four long clawed fingers curled a little, and a thumb
      box(Hd, .04, .1, .1, SK, 0, -.035, .005);
      for (let i = 0; i < 4; i++) {
        const f = pivot(Hd, 0, -.08, -.033 + i * .022); f.rotation.set(0, 0, .25 - i * .02);
        box(f, .022, .07, .02, SK, 0, -.035, 0);
        const t2 = pivot(f, 0, -.07, 0); t2.rotation.z = .5; box(t2, .02, .05, .018, SK, 0, -.025, 0);
        cone(t2, .011, .045, NAIL, 0, -.07, 0, 3).rotation.x = Math.PI;
      }
      const th = pivot(Hd, .01, -.03, .055); th.rotation.set(-.7, 0, .3); box(th, .024, .06, .022, SK, 0, -.03, 0); cone(th, .01, .04, NAIL, 0, -.07, 0, 3).rotation.x = Math.PI;
    }
  }
  // the whip: a wrapped handle with a bronze pommel, then a long lash of braided hide studded with bone barbs (its
  // segments hang off the body, not the hand: animateKampe lays them along a curve from the handle's tip each frame)
  const wh = pivot(r.handR, 0, -.04, .01); wh.rotation.x = Math.PI / 4; r.whipH = wh; r.whipQ0 = wh.quaternion.clone(); // (animateKampe turns it to point down out of the whip's own move)
  box(wh, .056, .056, .44, '#3a2216', 0, 0, .07);
  for (let i = 0; i < 4; i++) box(wh, .064, .064, .025, i % 2 ? BR2 : '#6a4a2a', 0, 0, -.05 + i * .07, { noShadow: true });
  ball(wh, .05, BR, 0, 0, -.17, 0);
  tcyl(wh, .045, .036, .07, BR, 0, 0, .3, 6).rotation.x = Math.PI / 2;
  r.whipTip = pivot(wh, 0, 0, .33);
  whipFist(wh, SK, NAIL, KN);
  const lash = [], SEG = .25;
  for (let i = 0; i < 18; i++) {
    const s = pivot(r.body, 0, 0, 0), rad = .044 - i * .0016;
    tcyl(s, rad * .9, rad, SEG * 1.04, i % 2 ? '#5a3420' : '#3e2416', 0, SEG / 2, 0, 5);
    if (i % 3 === 1 && i < 16) for (const a of [0, 2.1, 4.2]) cone(s, .018, .075, '#d8ccb0', Math.sin(a) * rad, SEG * .5, Math.cos(a) * rad, 3).rotation.set(1.15, a, 0, 'YXZ');
    lash.push(s);
  }
  for (const a of [-.4, 0, .4]) cone(lash[17], .022, .16, '#c8b48a', 0, SEG + .05, 0, 3).rotation.z = a; // the frayed cracker
  r.lash = lash; r.lashSeg = SEG;
}

// the right fist, in the whip handle's frame (the handle runs along +z, the lash end forward): the left hand mirrored and
// closed. The back of the hand on the outer side (+x) with a ridge of knuckles; four fingers of three joints each (the
// left hand's sizes) curl from the knuckles down under the handle and up its inner side, each ending in the same dark
// claw; the thumb comes over the top from the other way and presses down by the index finger
function whipFist(wh, SK, NAIL, KN) {
  const R = .054, deg = Math.PI / 180, NS = { noShadow: true };
  const seg = (ang, len, z, w, col = SK, o) => { const b = box(wh, .028, len, w, col, Math.cos(ang * deg) * R, Math.sin(ang * deg) * R, z, o); b.rotation.z = ang * deg; return b; };
  // the back of the hand and its knuckle ridge
  const back = box(wh, .034, .085, .118, SK, Math.cos(18 * deg) * (R + .006), Math.sin(18 * deg) * (R + .006), -.004); back.rotation.z = 18 * deg;
  for (let i = 0; i < 4; i++) {
    const z = .04 - i * .027, w = i === 3 ? .021 : .024;
    box(wh, .026, .028, w + .003, KN, R + .02, -.008, z, NS); // the knuckle
    seg(-28, .054, z, w); seg(-88, .05, z, w); seg(-146, .044, z, w * .95); // the three joints, round under the handle
    const c = cone(wh, .013, .055, NAIL, Math.cos(-184 * deg) * R, Math.sin(-184 * deg) * R, z, 3); c.rotation.z = (-184 + 180) * deg; // the claw, along the curl
  }
  // the thumb, over the top the other way, its claw down against the index finger
  seg(58, .05, .068, .027); seg(110, .045, .068, .025);
  const t = cone(wh, .012, .048, NAIL, Math.cos(144 * deg) * R, Math.sin(144 * deg) * R, .068, 3); t.rotation.z = 144 * deg;
}

// her face (the owner: more evil, less human): no woman's features left. A heavy scaled brow pressed down over two
// burning slit eyes with a glow round them, a snake's flat nose, a lipless mouth with fangs on a jaw that drops open
// (r.jaw) and a forked tongue (r.tongue), plated cheekbones and finned ears
let haloMat = null; // a soft round glow (additive), drawn once on a canvas
const halo = () => haloMat ??= (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  return new THREE.MeshBasicMaterial({ color: '#ff8a1a', map: new THREE.CanvasTexture(c), transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false });
})();
function face(r, SK, SC, SC2) {
  const h = r.head, NS = { noShadow: true }, GLOW = { basic: true, noShadow: true }, DK = '#140a08', BONE = '#f2ead2';
  r.eyeK = []; r.halo = [];
  for (const sx of [-1, 1]) {
    const e = pivot(h, sx * .074, .2, .184); e.rotation.z = sx * .4; // slanted, inner corners low
    box(e, .11, .046, .02, DK, 0, 0, 0, NS); // the sunken socket
    box(e, .09, .028, .012, '#ffa416', 0, -.002, .009, GLOW); // the burning eye
    box(e, .03, .008, .006, '#fff3a8', -sx * .022, .008, .014, GLOW); // a hot glint on its upper rim
    box(e, .013, .034, .008, '#0e0200', 0, -.002, .016, GLOW); // the slit
    const hl = new THREE.Mesh(new THREE.PlaneGeometry(.2, .13), halo()); hl.position.set(0, 0, .022); hl.userData.fx = hl.userData.outline = true; hl.renderOrder = 6; e.add(hl);
    r.eyeK.push(e); r.halo.push(hl);
    box(h, .13, .046, .07, SC, sx * .07, .254, .17).rotation.z = sx * .5; // the brow ridge, pressed down at the middle
    cone(h, .02, .07, SC2, sx * .125, .29, .14, 4).rotation.set(-.6, 0, -sx * .9); // a horn bud at its outer end
    const ck = box(h, .07, .03, .07, SC, sx * .128, .148, .14); ck.rotation.set(0, sx * .7, sx * .35); // plated cheekbone
    for (let i = 0; i < 3; i++) box(h, .026, .026, .012, i % 2 ? SC : SC2, sx * (.11 + i * .022), .12 - i * .018, .16 - i * .02, NS).rotation.z = .78;
    box(h, .012, .026, .012, DK, sx * .019, .148, .19, NS); // nostril slits
    box(h, .05, .02, .02, DK, sx * .085, .093, .166, NS).rotation.z = sx * .5; // the mouth's corners, dragged down in a sneer
    // a finned ear: three spines fanning back with a dark web between
    const f = pivot(h, sx * .19, .2, -.02); f.rotation.set(0, -sx * .35, -sx * .25);
    for (let i = 0; i < 3; i++) cone(f, .02, .22 - i * .04, i % 2 ? SC : SC2, 0, .02 - i * .045, -.07, 4).rotation.x = -1.75 + i * .2;
    box(f, .012, .11, .14, '#24361f', 0, -.03, -.07, NS);
  }
  for (const [y, w] of [[.31, .03], [.345, .026], [.172, .03]]) box(h, w, w, .014, SC, 0, y, y > .2 ? .175 : .19, NS).rotation.z = .78; // scales down the brow and the bridge
  // the mouth: a wide dark slit with two long fangs over the lip; the jaw under it drops open on a hiss, a roar or the breath
  box(h, .13, .024, .02, DK, 0, .104, .176, NS);
  box(h, .12, .07, .04, '#3a0e0c', 0, .08, .14, NS); // the throat, seen only with the jaw open
  for (const sx of [-1, 1]) cone(h, .017, .095, BONE, sx * .034, .066, .184, 3, NS).rotation.x = Math.PI;
  const jaw = pivot(h, 0, .108, .05); r.jaw = jaw;
  box(jaw, .13, .05, .1, SK, 0, -.034, .072);
  box(jaw, .08, .026, .03, SC, 0, -.058, .11, NS); // chin plate
  const tg = pivot(h, 0, .09, .1); r.tongue = tg;
  box(tg, .022, .01, .16, '#a8243a', 0, 0, .08, NS);
  for (const sx of [-1, 1]) box(tg, .01, .008, .06, '#a8243a', sx * .014, 0, .18, NS).rotation.y = sx * .45;
  tg.scale.z = .05;
}

export function makeKampe() {
  const SK = '#6f8a5e', SC = '#33502e', SC2 = '#4a6a3c', BELLY = '#9a8e5a', BR = '#b07a32', BR2 = '#6a4518', CH = '#2c1a26', CH2 = '#43283a', GL = '#ff6a2a';
  const r = humanoid({ skin: SK, top: '#2e2224', bottom: SC, legs: SK, boots: SC, faceless: true, scale: 2.3 });
  r.legL.visible = r.legR.visible = false;
  const { torso, head } = r;
  face(r, SK, SC, SC2);
  // chest: a bronze band over dark leather and two crossed straps; a pauldron with bone spikes on the whip shoulder
  const band = tcyl(torso, .262, .24, .14, BR, 0, .46, 0, 10); band.scale.z = .76;
  tcyl(torso, .27, .25, .04, BR2, 0, .4, 0, 10).scale.z = .76;
  for (const sx of [-1, 1]) { const st = box(torso, .05, .5, .03, BR2, sx * .12, .38, .18); st.rotation.z = sx * .35; }
  arms(r, SK, SC, SC2, BR, BR2);
  const pa = ball(r.armR, .13, BR, .03, .03, 0, 1); pa.scale.set(1.1, .62, 1.05);
  ball(r.armR, .12, BR2, .035, -.01, 0, 1).scale.set(1.12, .4, 1.08);
  for (let i = 0; i < 3; i++) cone(r.armR, .03, .14, '#e8dcc0', .06 + i * .015, .08, -.05 + i * .05, 4).rotation.z = -.5;
  // the scales: dark plates down the back and the belly band, a mark burned into her chest (the Nameless King's)
  for (let i = 0; i < 5; i++) { const p = cone(torso, .06, .16, SC, 0, .62 - i * .12, -.17, 4); p.rotation.x = -1.9; }
  const mark = pivot(torso, 0, .26, .19);
  for (const [a, w] of [[0, .16], [1.05, .12], [-1.05, .12]]) box(mark, w, .022, .01, '#ff5a2a', 0, 0, 0, { basic: true, noShadow: true }).rotation.z = a;
  r.mark = mark;
  // a crown of two great horns sweeping back
  for (const sx of [-1, 1]) {
    let p = pivot(head, sx * .13, .36, -.02); p.rotation.set(-.55, 0, -sx * .35);
    for (let i = 0; i < 5; i++) { tcyl(p, .05 - i * .009, .062 - i * .009, .13, i % 2 ? '#3a2c26' : '#4a3a30', 0, .065, 0, 6); p = pivot(p, 0, .12, 0); p.rotation.set(-.35, 0, sx * .12); }
    cone(p, .018, .09, '#d8ccb0', 0, .04, 0, 4);
  }
  // snakes for hair
  r.snakes = [];
  const scalp = ball(head, .21, SC, 0, .28, -.05, 1); scalp.scale.set(1.04, .8, 1.06);
  for (let i = 0; i < 10; i++) {
    const az = (i / 10) * TAU + .3, back = Math.cos(az) < .2;
    const sp = pivot(head, Math.sin(az) * .17, .3, -.05 + Math.cos(az) * .16);
    sp.rotation.set(Math.cos(az) * -.9 - (back ? .5 : 0), 0, Math.sin(az) * .9);
    const segs = []; let par = sp;
    for (let j = 0; j < 3; j++) { const sg = j ? pivot(par, 0, .1, 0) : pivot(sp, 0, 0, 0); tcyl(sg, .03 - j * .004, .036 - j * .004, .11, j % 2 ? SC2 : SC, 0, .055, 0, 5); segs.push(sg); par = sg; }
    const hp = pivot(par, 0, .1, 0); segs.push(hp);
    const hd = ball(hp, .045, SC2, 0, .03, .01, 0); hd.scale.set(1.1, 1.4, .9);
    for (const sx of [-1, 1]) box(hp, .012, .012, .012, '#ffd23a', sx * .028, .045, .03, { basic: true, noShadow: true });
    r.snakes.push({ segs, ph: i * 1.3, sp: 1.7 + (i % 3) * .3 });
    if (VFOES) tailRope(r, segs, { axis: [0, 1, 0], len: .09, k: 110, damp: 7, g: .2, max: .6 });
  }
  // the belt and the beasts' heads that grow at her waist
  belt(r, '#2a1c14', .1, null, .07);
  r.beasts = [];
  for (const [a, col] of [[-.75, '#8a6a3a'], [0, '#5a5a62'], [.75, '#7a4a2a']]) {
    const b = pivot(torso, Math.sin(a) * .22, -.02, Math.cos(a) * .17); b.rotation.y = a;
    const hb = ball(b, .08, col, 0, 0, .03, 1); hb.scale.set(1, .9, 1.1);
    box(b, .09, .06, .09, col, 0, -.025, .1);
    box(b, .07, .02, .07, '#3a1a14', 0, -.06, .1);
    for (const sx of [-1, 1]) { box(b, .02, .02, .01, '#ff3a1a', sx * .035, .03, .1, { basic: true, noShadow: true }); cone(b, .012, .05, '#f2ecd8', sx * .025, -.06, .14, 3).rotation.x = Math.PI; }
    r.beasts.push(b);
  }
  // below the waist, a serpent: down from the hips, then coiling away on the ground behind her
  const tail = []; let p = pivot(r.hip, 0, -.02, 0);
  const bend = [.12, .34, .52, .62, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const curl = [0, 0, 0, 0, .35, .45, .5, .5, .55, .6, .6, .65, .7];
  for (let i = 0; i < bend.length; i++) {
    const rad = Math.max(.07, .24 - i * .013), len = i < 4 ? .27 : .3;
    if (i) p = pivot(p, 0, -(i < 5 ? .27 : .3), 0);
    p.rotation.set(bend[i], 0, curl[i]); p.userData.b = bend[i]; p.userData.c = curl[i];
    const sg = tcyl(p, rad * .94, rad, len, i % 2 ? SC2 : SC, 0, -len / 2, 0, 8); sg.scale.z = .9;
    box(p, rad * .9, len * .9, .03, BELLY, 0, -len / 2, rad * .84); // belly plates (in front while she stands, underneath once it lies down)
    if (i % 2 === 0) cone(p, .03, .1, SC, 0, -len / 2, -rad - .02, 4).rotation.x = -1.6;
    tail.push(p);
  }
  cone(tail[tail.length - 1], .07, .25, SC, 0, -.4, 0, 6).rotation.x = Math.PI;
  r.coil = tail;
  // the scorpion's tail, up from the small of her back and over her head
  const st = []; p = pivot(torso, 0, .05, -.17);
  const base = [-.65, .32, .34, .36, .38, .36, .34];
  for (let i = 0; i < base.length; i++) {
    if (i) p = pivot(p, 0, .3, 0);
    p.rotation.x = base[i]; p.userData.b = base[i];
    const rad = .1 - i * .008;
    tcyl(p, rad * .9, rad, .3, i % 2 ? CH2 : CH, 0, .15, 0, 7);
    ball(p, rad * 1.02, CH, 0, .3, 0, 0);
    st.push(p);
  }
  const bulb = pivot(p, 0, .32, 0); bulb.rotation.x = .6;
  const bb = ball(bulb, .14, '#5a1e22', 0, .08, 0, 1); bb.scale.set(.9, 1.3, .9);
  const sting = cone(bulb, .05, .32, GL, 0, .32, 0, 5, { basic: true }); sting.rotation.x = 0;
  r.sting = sting; r.stail = st;
  r.kind = 'kampe'; r.t = 0;
  r.pose = { tY: 0, tX: 0, hX: 0, hY: 0, aLx: -.5, aLz: -.25, aRx: -.32, aRz: .3, eL: -.7, eR: -.45, rise: 0, curl: 0, strike: 0, mouth: 0, sink: 0, sw: 0, wd: 1 };
  if (PXART) { // pixel art: scaled hide, plated belly, glossy chitin, ringed horns, the bronze band cut with runes that burn like her
    // mark, braided hide for the whip; a warden's ring of keys and a hanging chain at her belt, a skull hung on it
    band.userData.px = ['metal', { runes: '#ff6a2a', rust: '#3a5a2a' }];
    const IR = '#4a4450', NSH = { noShadow: true }, ring = pivot(torso, .14, -.05, .21);
    tcyl(ring, .06, .06, .014, IR, 0, -.06, 0, 10).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) { const k = pivot(ring, (i - 1) * .03, -.12, .01); k.rotation.z = (i - 1) * .3; box(k, .012, .07, .012, '#9a8a5a', 0, -.03, 0); box(k, .03, .012, .012, '#9a8a5a', .012, -.06, 0); }
    for (let i = 0; i < 5; i++) box(torso, .022, .05, .012, IR, -.15 + (i % 2) * .006, -.06 - i * .042, .2 + i * .012, NSH).rotation.y = i % 2 ? Math.PI / 2 : 0;
    const sk = pivot(torso, -.15, -.3, .27); ball(sk, .05, '#d8ccb0', 0, 0, 0, 1).scale.set(.9, 1, .9); box(sk, .05, .025, .04, '#d8ccb0', 0, -.04, .01);
    for (const sx of [-1, 1]) box(sk, .016, .016, .01, '#140a08', sx * .018, .005, .045, NSH);
    pxDress(r, { [SK]: ['skin', { scales: SC }], '#5f7a50': 'skin', [SC]: ['scale', { sw: 9, sh: 5 }], [SC2]: ['scale', { sw: 9, sh: 5 }], [BELLY]: 'belly', [BR]: ['metal', { rust: '#3a5a2a' }], [BR2]: 'leather', [CH]: 'chitin', [CH2]: 'chitin', '#5a1e22': 'chitin',
      '#3a2c26': 'horn', '#4a3a30': 'horn', '#d8ccb0': 'bone', '#e8dcc0': 'bone', '#c8b48a': 'bone', '#f2ead2': 'bone', '#3a2216': 'leather', '#6a4a2a': 'leather', '#5a3420': 'rope', '#3e2416': 'rope',
      '#8a6a3a': 'fur', '#5a5a62': 'fur', '#7a4a2a': 'fur', '#2e2224': 'leather', '#1a2214': 'horn', '#24361f': 'membrane', [IR]: ['metal', { rust: '#7a4a2c' }], '#9a8a5a': 'metal', '#ffa416': 'eye' }, { max: 256 });
  }
  return finish(bake(r));
}

// st: {act: 'idle'|'whip'|'sweep'|'sting'|'spit'|'breath'|'slam'|'roar', ph: 'wind'|'strike'|'recover', p (0..1 within
//      the phase), moving, speed, flinch, stun, dying (0..1 or -1)}
export function animateKampe(r, dt, st) {
  r.t += dt;
  const T = r.t, P = r.pose, k = 1 - Math.pow(st.ph === 'strike' ? .0001 : .004, dt);
  // the target pose
  const W = { tY: Math.sin(T * .7) * .06, tX: .06 + Math.sin(T * 1.4) * .03, hX: Math.sin(T * 1.1) * .05, hY: Math.sin(T * .5) * .2, aLx: -.55 + Math.sin(T * 1.4) * .08, aLz: -.3, aRx: -.32 + Math.sin(T * 1.4 + 1) * .05, aRz: .3, eL: -.8, eR: -.45, wd: st.act === 'whip' || st.act === 'slam' || st.act === 'roar' ? 0 : 1, rise: Math.sin(T * 1.4) * .02, curl: 0, strike: 0, mouth: 0, sink: 0, sw: 0 };
  const a = st.act, ph = st.ph, p = st.p || 0;
  if (a === 'whip') { // the whip arm goes up and back over her shoulder, then cracks down the lane
    if (ph === 'wind') Object.assign(W, { tY: .5 * ease(p * 1.4), tX: -.2, hX: -.1, aRx: -2.7, aRz: .35, eR: -1.3, aLx: -.9, aLz: -.5, eL: -.5, rise: .12 });
    else if (ph === 'strike') Object.assign(W, { tY: -.45, tX: .32, hX: .15, aRx: -1.25, aRz: .15, eR: -.05, aLx: .3, aLz: -.5, eL: -.4, rise: -.04 });
    else Object.assign(W, { tY: -.3 * (1 - p), tX: .16, aRx: -1, aRz: .2, eR: -.4, aLx: -.3, aLz: -.4 });
  } else if (a === 'sweep') { // the serpent tail: drawn round to one side, then lashed across in front of her
    if (ph === 'wind') Object.assign(W, { tY: .45 * ease(p * 1.5), tX: -.1, sw: -.8 * ease(p * 1.4), curl: .5, aRx: -.8, aRz: .6, eR: -.6, aLx: -.7, aLz: -.7, rise: .12 });
    else if (ph === 'strike') Object.assign(W, { tY: -.5, tX: .2, sw: 2.6, curl: .2, aRx: -.6, aRz: .9, aLx: -.9, aLz: -1.1, rise: .05 });
    else Object.assign(W, { tY: -.3 * (1 - p), tX: .12, sw: 2.6 * (1 - ease(p)), aRx: -.7, aLx: -.7, aLz: -.6 });
  } else if (a === 'breath') { // head back to draw it in, then a long green breath down the cone
    if (ph === 'wind') Object.assign(W, { tX: -.28, hX: -.55, mouth: .5, rise: .15, aRx: -.4, aRz: .7, aLx: -.5, aLz: -.8, eL: -1.1, curl: .3 });
    else Object.assign(W, { tX: .22, hX: .3, mouth: ph === 'strike' || p < .7 ? 1 : (1 - p) * 3, aRz: .5, aLz: -.5, aLx: -.7 });
  } else if (a === 'sting') {
    if (ph === 'wind') Object.assign(W, { tX: -.24, curl: ease(p * 1.3), aRz: .75, aLz: -.75, aRx: -.6, aLx: -.6, hX: -.15, rise: .08 });
    else if (ph === 'strike') Object.assign(W, { tX: .32, strike: 1, aRz: .5, aLz: -.5, aRx: -.9, aLx: -.9, hX: .1 });
    else Object.assign(W, { tX: .15, strike: 1 - ease(p), aRx: -.7, aLx: -.7 });
  } else if (a === 'spit') {
    if (ph === 'wind') Object.assign(W, { tX: -.22, hX: -.5, mouth: .6, aRz: .9, aLz: -.9, aRx: -.4, aLx: -.4 });
    else if (ph === 'strike') Object.assign(W, { tX: .2, hX: .35, mouth: 1, aRz: .6, aLz: -.6 });
    else Object.assign(W, { tX: .08, hX: .1, mouth: .3 * (1 - p) });
  } else if (a === 'slam') {
    if (ph === 'wind') Object.assign(W, { rise: .5 * ease(p * 1.4), tX: -.32, hX: -.2, aRx: -2.85, aLx: -2.85, aRz: .2, aLz: -.2, eR: -.35, eL: -.35, curl: .4 });
    else if (ph === 'strike') Object.assign(W, { rise: -.16, tX: .62, hX: .2, aRx: -.9, aLx: -.9, aRz: .1, aLz: -.1, eR: -.2, eL: -.2 });
    else Object.assign(W, { rise: -.16 * (1 - p), tX: .45 * (1 - p) + .1, aRx: -.7, aLx: -.7 });
  } else if (a === 'roar') {
    Object.assign(W, { tX: -.25, hX: -.5, mouth: 1, aRx: -.5, aLx: -.5, aRz: 1.45, aLz: -1.45, eR: -.3, eL: -.3, rise: .2, curl: .6 });
  }
  if (st.flinch > 0) { W.tX -= st.flinch * .8; W.hX -= st.flinch * .5; }
  if (st.stun > 0) { W.tX = .35; W.hX = .3; W.aRx = -.2; W.aLx = -.2; W.mouth = .4; W.hY = Math.sin(T * 6) * .2; }
  if (st.dying >= 0) { const d = ease(st.dying * 1.4); Object.assign(W, { tX: .9 * d, hX: .5 * d, aRx: -.2, aLx: -.2, aRz: .4, aLz: -.4, eR: -.2, eL: -.2, sink: d, mouth: .5, curl: 0, strike: 0, rise: 0 }); }
  for (const key in W) P[key] += (W[key] - P[key]) * (key === 'sink' ? Math.min(1, dt * 1.5) : k);
  // apply
  r.torso.rotation.set(P.tX, P.tY, Math.sin(T * .9) * .03);
  r.head.rotation.set(P.hX, P.hY - P.tY * .4, 0);
  r.armL.rotation.set(P.aLx, 0, P.aLz); r.armR.rotation.set(P.aRx, 0, P.aRz);
  r.elbowL.rotation.x = P.eL; r.elbowR.rotation.x = P.eR;
  r.body.position.y = P.rise - P.sink * .55;
  // round 23 (Roy: "her whip downward, so she looks more threatening"): out of the whip's own move (and the two-handed
  // slam and the roar) her fist hangs low at her side with the handle pointing straight down, a little ahead, and the
  // lash falls from it to the floor and lies out in front of her (whipPose). wd eases between that and the old grip.
  if (r.whipH) {
    r.root.updateMatrixWorld(true);
    _wq.copy(r.handR.getWorldQuaternion(_wq2)).invert();
    _wv.set(0, -1, .22).normalize().applyQuaternion(r.body.getWorldQuaternion(_wq2)).applyQuaternion(_wq); // down (and a touch forward) in the hand's own space
    _wq2.setFromUnitVectors(_Z, _wv);
    r.whipH.quaternion.copy(r.whipQ0).slerp(_wq2, clamp01(P.wd));
  }
  // the face: the jaw drops with the mouth, the forked tongue flicks out every few seconds, and at every wind-up the
  // eyes narrow and their glow flares (a warning read from her face as well as from the floor)
  if (r.jaw) r.jaw.rotation.x = .04 + P.mouth * .6;
  if (r.tongue) {
    r.tf = (r.tf ?? 2) - dt; if (r.tf < 0) r.tf = 1.4 + Math.random() * 2.4;
    const f = Math.max(r.tf < .5 ? Math.sin(r.tf / .5 * Math.PI) : 0, P.mouth > .5 ? .7 : 0);
    r.tongue.scale.z = .05 + f; r.tongue.rotation.y = Math.sin(T * 34) * .18 * f;
  }
  if (r.eyeK) {
    const fl = ph === 'wind' ? Math.sin(Math.min(1, p * 2.5) * Math.PI / 2) : ph === 'strike' ? 1 : 0, out = st.dying >= 0 ? Math.max(0, 1 - st.dying * 1.6) : 1;
    for (const e of r.eyeK) e.scale.y = (1 - fl * .3) * Math.max(.2, out);
    for (const h of r.halo) h.scale.setScalar((1 + fl * .8 + Math.sin(T * 4.3) * .07) * out);
  }
  // the serpent half crawls (the owner: "as if she uses her tail to crawl"): while she moves, S-waves run down the
  // tail at her own ground speed, so they hold still against the floor and her body slides through them, pushed along
  // the way a snake is; when she turns, the tail swings wide and catches up. At rest it lies coiled and breathes.
  const R0 = r.root, wp = R0.position, sc = R0.scale.x || 1;
  if (!r.slp) { r.slp = wp.clone(); r.sly = R0.rotation.y; r.dist = 0; r.lag = 0; r.mvW = 0; }
  const ddx = wp.x - r.slp.x, ddz = wp.z - r.slp.z, stp = Math.hypot(ddx, ddz); r.slp.copy(wp);
  if (stp < 2) r.dist += stp / sc * (ddx * Math.sin(R0.rotation.y) + ddz * Math.cos(R0.rotation.y) < 0 ? -1 : 1); // backing off runs the waves the other way
  let dyw = R0.rotation.y - r.sly; dyw = Math.atan2(Math.sin(dyw), Math.cos(dyw)); r.sly = R0.rotation.y;
  r.lag = Math.max(-1.1, Math.min(1.1, (r.lag + dyw) * Math.pow(.1, dt)));
  r.mvW += ((st.moving && st.dying < 0 ? 1 : 0) - r.mvW) * (1 - Math.pow(.03, dt));
  const mw = r.mvW, iw = 1 - mw, K = TAU / 2.2, D = r.dist;
  r.torso.rotation.z += Math.sin(K * D) * .05 * mw; r.torso.rotation.x += .1 * mw; // she leans into the crawl and rolls with the waves
  let prev = 0;
  r.coil.forEach((c, i) => {
    if (i < 4) { c.rotation.x = c.userData.b * (1 + P.rise * .6 - P.sink * .4) + (i === 0 ? -P.tX * .25 : 0); c.rotation.z = Math.sin(T * 2 - i * .7) * .04 * iw + Math.sin(K * D - i * .4) * .03 * mw; return; }
    const s = (i - 4) * .3, th = (.22 + s * .3) * Math.sin(K * (D - s)), crawl = th - prev; prev = th; // th: the trail's heading s behind her hips
    c.rotation.z = c.userData.c * (1 + P.curl * .25) * (1 - mw * .95) + Math.sin(T * 2 - i * .8) * .1 * iw + crawl * mw
      + (i === 4 ? P.sw - r.lag * .5 : -P.sw * .06 - r.lag * .07); // sw: the tail sweep swings it round her; lag: it trails inside the turn (the flip mirrors the sign)
    c.rotation.x = Math.sin(T - i * .5) * .04 * iw + Math.cos(2 * K * (D - s)) * .04 * mw;
  });
  // the scorpion's tail: sways, curls back to load, whips forward and down to strike
  const S = P.strike, C = P.curl;
  r.stail.forEach((s, i) => {
    const b = s.userData.b, sway = Math.sin(T * 1.6 - i * .6) * .05 * (1 - S);
    s.rotation.x = i === 0 ? b - C * .35 + S * 1.35 : b + C * .1 - S * (.04 + i * .03) + sway;
    s.rotation.z = Math.sin(T * 1.1 + i * .4) * .04 * (1 - S);
  });
  r.sting.scale.setScalar(1 + Math.max(0, Math.sin(T * 7)) * .15 + C * .3);
  // the hair hisses
  for (const s of r.snakes) s.segs.forEach((g, j) => { g.rotation.z = Math.sin(T * s.sp + s.ph - j * .9) * .28; g.rotation.x = Math.cos(T * s.sp * .8 + s.ph - j) * .2 + (st.act === 'roar' ? -.3 : 0); });
  for (const [i, b] of r.beasts.entries()) b.rotation.x = Math.sin(T * 3 + i * 2) * .08;
  whipPose(r, dt, st);
  tickRopes(r, dt);
}

// the lash: a curve from the handle's tip through two control points to its end, each point easing toward the shape
// of the move (lying on the floor at rest, streaming back over her shoulder in the wind-up, straight down the red lane
// on the crack, snapping back in an S on the recoil); then cut into equal segments so it never stretches, and kept
// above the floor. Worked out in body space (x her right, z ahead), where the crack's end sits on her centre line.
const _wq = new THREE.Quaternion(), _wq2 = new THREE.Quaternion(), _wv = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1);
const _h = new THREE.Vector3(), _q = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0), NW = 32, _cs = Array.from({ length: NW + 1 }, () => new THREE.Vector3()), _cum = new Float32Array(NW + 1);
const P_WD = (r) => r.pose?.wd ?? 0;
function whipPose(r, dt, st) {
  const L = r.lash; if (!L) return;
  r.root.updateMatrixWorld(true);
  const H = r.body.worldToLocal(r.whipTip.getWorldPosition(_h)), gy = .05 - r.body.position.y, T = r.t, a = st.act, ph = st.ph, p = st.p || 0;
  const c = r.wc || (r.wc = [0, 1, 2].map(() => new THREE.Vector3())), tg = r.wt || (r.wt = [0, 1, 2].map(() => new THREE.Vector3()));
  let fast = false;
  if (a === 'whip' && ph === 'wind') { tg[0].set(H.x + .2, H.y + .7, H.z - .5); tg[1].set(H.x + .5, H.y - .3, H.z - 2); tg[2].set(H.x + .4 + Math.sin(T * 3) * .2, gy, H.z - 4.2); }
  else if (a === 'whip' && ph === 'strike') { fast = true; tg[2].set(0, gy, 5.1); tg[0].lerpVectors(H, tg[2], .3).y += .45; tg[1].lerpVectors(H, tg[2], .65).y += .12; }
  else if (a === 'whip' && ph === 'recover' && p < .5) { tg[0].set(H.x + .3, H.y + .6, H.z + 1); tg[1].set(H.x + 1.4, gy + .7, H.z + 2.2); tg[2].set(H.x + 2.2, gy, H.z + .5); }
  else if (P_WD(r) > .5) { // round 23: held down: it drops from the handle's tip to the floor and lies out ahead of her, its end twitching
    const s1 = Math.sin(T * .9), s2 = Math.sin(T * .7 + 1), tw = Math.sin(T * 5.3) * Math.sin(T * 1.7);
    tg[0].set(H.x + .04, gy + Math.max(0, H.y - gy) * .3, H.z + .12); tg[1].set(H.x + .55 + s1 * .12, gy, H.z + .95); tg[2].set(H.x + .45 + s2 * .2 + tw * .2, gy, H.z + 1.9 + s1 * .2);
  } else { const s1 = Math.sin(T * .9), s2 = Math.sin(T * .7 + 1); tg[0].set(H.x + .2, gy + .25, H.z + .3); tg[1].set(H.x + 1.2 + s1 * .2, gy, H.z + 1.6); tg[2].set(H.x + 2.6 + s2 * .3, gy, H.z + .2 + s1 * .3); }
  const kk = r.wInit ? 1 - Math.pow(fast ? .00005 : .01, dt) : 1; r.wInit = true;
  for (let i = 0; i < 3; i++) c[i].lerp(tg[i], kk);
  for (let i = 0; i <= NW; i++) {
    const t = i / NW, u = 1 - t, Q = _cs[i];
    Q.copy(H).multiplyScalar(u * u * u).addScaledVector(c[0], 3 * u * u * t).addScaledVector(c[1], 3 * u * t * t).addScaledVector(c[2], t * t * t);
    if (Q.y < gy) Q.y = gy;
    _cum[i] = i ? _cum[i - 1] + Q.distanceTo(_cs[i - 1]) : 0;
  }
  const SEG = r.lashSeg, pts = r.lp || (r.lp = Array.from({ length: L.length + 1 }, () => new THREE.Vector3()));
  pts[0].copy(H);
  const coil = P_WD(r) > .5 ? .38 : 0; let turn = 0; // (held down, the lash left over coils on the floor instead of running on straight)
  for (let m = 1, j = 1; m <= L.length; m++) {
    const s = m * SEG;
    while (j < NW && _cum[j] < s) j++;
    if (_cum[j] >= s) pts[m].lerpVectors(_cs[j - 1], _cs[j], (s - _cum[j - 1]) / Math.max(1e-5, _cum[j] - _cum[j - 1]));
    else { // the curve is shorter than the lash: the rest runs on along the floor
      _q.subVectors(_cs[NW], _cs[NW - 1]).setY(0); if (_q.lengthSq() < 1e-8) _q.set(0, 0, 1);
      if (coil) { turn += coil; _q.applyAxisAngle(_UP, -turn); }
      pts[m].copy(pts[m - 1]).addScaledVector(_q.normalize(), SEG); pts[m].y = Math.max(gy, pts[m].y - SEG * .8);
    }
  }
  for (let m = 0; m < L.length; m++) {
    const s = L[m], len = _q.subVectors(pts[m + 1], pts[m]).length();
    s.position.copy(pts[m]);
    if (len > 1e-5) s.quaternion.setFromUnitVectors(_UP, _q.multiplyScalar(1 / len));
    s.scale.y = Math.max(.05, len / SEG);
  }
}

// ================================================================== telegraphs
export const TELE_MAT = () => new THREE.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: .25 * TELE_K, depthWrite: false, fog: false }); // round 15: every shape ~30% more see-through (Roy)
export function teleCircle(g, x, z, r, lift = .08) {
  const grp = new THREE.Group();
  const edge = new THREE.Mesh(new THREE.RingGeometry(r * .93, r, 40), TELE_MAT()); edge.rotation.x = -Math.PI / 2; edge.material.opacity = .5 * TELE_K;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40), TELE_MAT()); fill.rotation.x = -Math.PI / 2;
  const grow = new THREE.Mesh(new THREE.CircleGeometry(r, 40), TELE_MAT()); grow.rotation.x = -Math.PI / 2; grow.material.opacity = .22 * TELE_K;
  grp.add(edge, fill, grow); grp.renderOrder = 5;
  grp.position.set(x, g.world.ground(x, z) + lift, z); g.scene.add(grp);
  return { grp, set(k) { grow.scale.setScalar(Math.max(.01, k)); fill.material.opacity = (.1 + k * .09) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [edge, fill, grow]) { m.geometry.dispose(); m.material.dispose(); } } };
}
export function teleSector(g, x, z, facing, r, half, lift = .08) {
  const grp = new THREE.Group();
  const mk = (rr, op) => { const m = new THREE.Mesh(new THREE.CircleGeometry(rr, 32, -Math.PI / 2 - half, half * 2), TELE_MAT()); m.rotation.x = -Math.PI / 2; m.material.opacity = op * TELE_K; return m; };
  const fill = mk(r, .12), grow = mk(r, .22), edge = new THREE.Mesh(new THREE.RingGeometry(r * .94, r, 32, 1, -Math.PI / 2 - half, half * 2), TELE_MAT());
  edge.rotation.x = -Math.PI / 2; edge.material.opacity = .5 * TELE_K;
  grp.add(fill, grow, edge); grp.position.set(x, g.world.ground(x, z) + lift, z); grp.rotation.y = facing; g.scene.add(grp);
  return { grp, lift, set(k) { grow.scale.setScalar(Math.max(.01, k)); fill.material.opacity = (.09 + k * .09) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [edge, fill, grow]) { m.geometry.dispose(); m.material.dispose(); } } };
}
// a lane like the shooters' (projectiles.js), with hard edges, that can sit on the seal: fills toward the far end
const LANE_GEO = new THREE.PlaneGeometry(1, 1).translate(0, -.5, 0).rotateX(-Math.PI / 2); // flat, from the origin along +z
export function teleLane(g, x, z, a, len, w, lift = .08) {
  const grp = new THREE.Group(), mk = (op) => { const m = new THREE.Mesh(LANE_GEO, TELE_MAT()); m.material.opacity = op * TELE_K; grp.add(m); return m; };
  const fill = mk(.1), grow = mk(.24), eL = mk(.5), eR = mk(.5);
  fill.scale.set(w, 1, len); grow.scale.set(w * .6, 1, .01);
  for (const [e, sx] of [[eL, -1], [eR, 1]]) { e.scale.set(.14, 1, len); e.position.x = sx * (w / 2 - .07); }
  grp.renderOrder = 5; g.scene.add(grp);
  const T = { grp, lift, move(x2, z2, a2) { grp.position.set(x2, g.world.ground(x2, z2) + T.lift, z2); grp.rotation.y = a2; }, set(k) { grow.scale.z = Math.max(.01, len * k); fill.material.opacity = (.09 + k * .1) * TELE_K; }, kill() { grp.removeFromParent(); for (const m of [fill, grow, eL, eR]) m.material.dispose(); } };
  T.move(x, z, a); return T;
}

// ================================================================== the boss
export const BOSSES = {
  kampe: {
    name: L('קאמפה', 'Kampe'), title: L('הסוהרת של טרטרוס', 'Warden of Tartarus'),
    // hp was 1190: the owner found her too hard, so 40% less
    // v31 T6 (Roy 23.10: "Kampe should take 25% more with every attack"): the blow every move of hers scales from (boss.js
    // hurtAll: whip, sweep, breath, sting, spit, slam), 22 -> 27.5 (story.js adds its round-22 x1.1 on top, as before)
    hp: 714, dmg: 22 * 1.25, speed: 3.2, range: 6, windup: .9, lunge: 0, radius: 2.05, recover: 1, color: '#4a6a3c', height: 5.9, hy: 3.1,
    splash: ['#ffffff', '#8fe05a', '#c9b97a'], make: makeKampe, animate: () => {}, expMul: 15, heavy: true, noStagger: true, boss: true, aggro: 60,
  },
};

// a blow tints her only a fifth of the way to white, like white laid over her at 80% see-through (the owner: "she turns
// too white when hit, it should be only a little"); one tinted twin per material, made on first use
const TINT = new Map(), WHITE_C = new THREE.Color('#ffffff');
function tinted(m) {
  let t2 = TINT.get(m);
  if (!t2) { t2 = m.clone(); if (t2.emissive) { t2.color.multiplyScalar(.8); if (t2.emissiveMap) { t2.emissiveMap = null; t2.emissive.set(0); } t2.emissive.lerp(WHITE_C, .2); } else t2.color?.lerp(WHITE_C, .2); TINT.set(m, t2); } // a glowing pixel-art part flashes like the rest
  return t2;
}

let barEl = null;
export function bossBar(name, title) {
  if (!barEl) {
    barEl = document.createElement('div'); barEl.className = 'bossbar';
    barEl.innerHTML = '<div class="bb-name"><b></b><span></span></div><div class="bb-frame"><div class="bb-ghost"></div><div class="bb-fill"></div><div class="bb-mark"></div></div><div class="bb-phase"></div>';
    (document.getElementById('hud') || document.getElementById('ui') || document.body).appendChild(barEl);
  }
  barEl.querySelector('b').textContent = t(name); barEl.querySelector('span').textContent = t(title);
  barEl.hidden = false; barEl.classList.remove('gone'); barEl.tok = (barEl.tok || 0) + 1; // a fresh owner: an old boss's hide timer must not hide it
  return barEl;
}

// Roy 10.12 (CAMPAIGN ONLY, the callers check g.camp): the boss bar's phase ticks and the phase's name flashed under it
export function barTicks(ui, at) {
  const fr = ui?.querySelector('.bb-frame'); if (!fr) return;
  fr.querySelectorAll('.bb-tick').forEach((e) => e.remove());
  for (const k of at) { const e = document.createElement('div'); e.className = 'bb-tick'; e.style.left = (k * 100) + '%'; fr.appendChild(e); }
}
export function barBanner(ui, text, color) {
  const b = ui?.querySelector('.bb-phase'); if (!b) return;
  b.textContent = t(text); b.style.setProperty('--pc', color); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

export class Boss extends Enemy {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, { ...opts, story: true, boss: true, spawnFx: false });
    const B = BOSSES[type];
    this.B = B; this.boss = true; this.elite = true; this.bar.visible = false;
    this.state = 'chase'; this.act = null; this.recoverT = g.camp && (type === 'kampe' || type === 'isleEcho') ? 1.2 : 2.4; this.phase2 = false; this.summons = 0; this.adds = []; this.history = [];
    this.globs = []; this.puddles = []; this.teles = []; this.vuln = 0; this.dying = -1; this.frozen = !!opts.frozen; // teles, not `tele`: Enemy keeps its own single telegraph there
    this.st = { act: 'idle', ph: 'idle', p: 0, moving: false, speed: 1, flinch: 0, stun: 0, dying: -1 };
    this.ui = bossBar(B.name, B.title); this.ghost = 1; this.drawHp();
    if (g.camp && this.ui) this.cueTicks([.5, .22]); // Roy 10.12 (CAMPAIGN ONLY: g.camp is null online, so the masters' duels are as they were)
    this.facing = opts.facing ?? 0;
    // a fifth bigger than her model: she fills the arena and can't be pinned in a corner
    this.center = opts.center ? { x: opts.center.x, z: opts.center.z } : this.home;
    this.baseScale *= 1.2; this.rig.root.scale.setScalar(this.baseScale);
  }
  updateBar() { this.bar.visible = false; }
  drawHp() {
    if (!this.ui) return;
    const k = Math.max(0, this.hp / this.maxHp); this.ghost = Math.max(k, this.ghost - .004);
    this.ui.querySelector('.bb-fill').style.width = (k * 100).toFixed(1) + '%';
    this.ui.querySelector('.bb-ghost').style.width = (this.ghost * 100).toFixed(1) + '%';
  }
  // the shades she called still stand: she hangs back and fights from range (no shield on her any more: owner's call)
  fed() { return this.adds.some((a) => !a.dead); }
  // she takes a third more while she lies low after a slam
  damage(amount, from, o = {}) {
    if (this.dead || this.dying >= 0) return false;
    let k = 1;
    if (this.vuln > 0) k *= 1.3;
    const r = super.damage(amount * k, from, { ...o, stun: o.stun ? o.stun * .35 : 0, stagger: 0 });
    if (r === true && !o.mline) this.st.flinch = Math.min(.25, this.st.flinch + .08); // (Roy 07.11: a skill's blow flinches it once, not once a line)
    if (this.flashT > 0) for (const [m, mt] of this.mats) m.material = tinted(mt); // not the plain white flash: see tinted()
    this.drawHp();
    return r;
  }
  petrify(dur) { this.slowBy(.5, dur * .6); }
  // the red shapes lie on the floor, but one that crosses the seal's raised face is lifted onto it (else the seal hides
  // it); a lane (angle a, length len) is tested along its whole length
  lift(x, z, r, a, len) {
    const c = this.center; let px = x, pz = z;
    if (len) { const fx = Math.sin(a), fz = Math.cos(a), k = Math.max(0, Math.min(len, (c.x - x) * fx + (c.z - z) * fz)); px = x + fx * k; pz = z + fz * k; }
    return Math.hypot(c.x - px, c.z - pz) < r + 3.7 ? .38 : .08;
  }
  near(v, x, z, r) { return v && !v.dead && Math.hypot(v.pos.x - x, v.pos.z - z) < r + (v.radius || .4); }
  hurtAll(test, mul, o = {}) {
    const g = this.g;
    for (const v of [g.player, ...g.allies]) {
      if (!v || v.dead || !test(v) || (v === g.player && g.playerVeiled)) continue; // (round 31: Hades' Veil, they can't see her)
      const hid = g.playerHidden;
      if (v === g.player && hid && hid.until > g.time && Math.hypot(v.pos.x - hid.x, v.pos.z - hid.z) < hid.r && Math.random() < .5) { g.floatAt?.(v.pos, 'miss', 'miss', 2.2); continue; }
      v.damage(this.dmg * mul, o.from || this.pos, { heavy: o.heavy, tick: o.tick, cat: 'boss' });
    }
  }
  begin(kind) {
    const g = this.g, p = g.player, A = { kind, t: 0, struck: false };
    const P2 = this.phase2;
    // the whip: a long red lane from her toward V that tracks her through the first half of the wind-up, then holds
    if (kind === 'whip') { A.wind = P2 ? .85 : 1.05; A.end = A.wind + .8; A.len = 13.5; A.a = angTo(this.pos, p.pos); A.tele = teleLane(g, this.pos.x, this.pos.z, A.a, A.len, 2.2, this.lift(this.pos.x, this.pos.z, 1.1, A.a, A.len)); sfx('boss_hiss'); }
    // the serpent tail swept across in front of her: a wide wedge, further than her arms reach
    else if (kind === 'sweep') { A.wind = P2 ? .8 : .98; A.end = A.wind + .7; A.tele = teleSector(g, this.pos.x, this.pos.z, this.facing, 7.4, 1.25, this.lift(this.pos.x, this.pos.z, 7.4)); sfx('boss_hiss'); }
    // poison breath: a cone from her mouth that leaves pools behind
    else if (kind === 'breath') { A.wind = P2 ? .78 : .92; A.end = A.wind + 1.2; A.tele = teleSector(g, this.pos.x, this.pos.z, this.facing, 8, .46, this.lift(this.pos.x, this.pos.z, 8)); sfx('boss_hiss'); }
    else if (kind === 'sting' || kind === 'sting2') { // (sting2, DEMIGOD+: the second sting, where she stands after the first; Roy 03.12)
      A.wind = kind === 'sting2' ? .85 : P2 ? .72 : .9; A.end = A.wind + .7;
      const a = angTo(this.pos, p.pos), d = Math.min(8.6, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z));
      A.at = { x: this.pos.x + Math.sin(a) * d, z: this.pos.z + Math.cos(a) * d }; A.tele = teleCircle(g, A.at.x, A.at.z, 2.4, this.lift(A.at.x, A.at.z, 2.4));
    } else if (kind === 'spit') {
      A.wind = .7; A.end = A.wind + 1.3; A.n = P2 ? 5 : 3; sfx('boss_hiss');
    } else if (kind === 'slam') {
      A.wind = 1.35; A.end = A.wind + 1.5; A.tele = teleCircle(g, this.pos.x, this.pos.z, 7.2, this.lift(this.pos.x, this.pos.z, 7.2)); sfx('boss_roar', 'rumble', { vol: .7 });
    } else if (kind === 'roar') { A.wind = .55; A.end = 2.2; sfx('boss_roar', 'rumble'); g.shake?.(.5); }
    g.onBossMove?.(this, kind); // Roy 05.12 (Divine Paths): Kampe's sting shows the skill she earns from her (js/divine/runtime.js bossEcho; look only)
    this.quicken(A); paceAttack(g.camp, A); // Roy 03.12 (campaign difficulty): the wind-up by the tier's attack rate; the contact frame, the hitbox and the sound follow it
    this.act = A; this.history.push(kind); if (this.history.length > 3) this.history.shift();
    if (A.tele) this.teles.push(A.tele);
  }
  // Roy 10.12 (CAMPAIGN ONLY): the bar shows where the phases begin; a phase change names itself, she rings out, and the roar that follows leaves her open
  // Roy 12.12 (CAMPAIGN ONLY, the first two bosses, Kampe and Echo): "less damage, faster attacks, more aggressive, 30% less life": a shorter tell
  // (never under .6 s), a shorter rest between blows, a faster stride and a short first wait; the damage and the life are in campttk.js (DMG_K, BOSS_K)
  get early() { return !!this.g.camp && (this.type === 'kampe' || this.type === 'isleEcho'); }
  quicken(A) { if (!this.early) return; const w = A.wind; A.wind = Math.max(Math.min(w, .6), w * .8); if (A.end != null) A.end += A.wind - w; }
  cueTicks(at) { barTicks(this.ui, at); }
  phaseCue(n, name, color) {
    const g = this.g; if (!g.camp) return;
    barBanner(this.ui, L(`שלב ${n === 2 ? 'ב' : 'ג'}: ${name.he}`, `PHASE ${n === 2 ? 'II' : 'III'}: ${name.en}`), color);
    g.skillFx?.ring?.({ x: this.pos.x, y: g.world.ground(this.pos.x, this.pos.z), z: this.pos.z }, { r0: .5, r1: 9, color, life: .8 });
    g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 1.2, this.pos.z), 30, { colors: ['#ffffff', color], speed: 8, life: 1, gravity: 2, spread: 2 });
  }
  choose(d) {
    const ok = (k) => !(this.history.length >= 2 && this.history[this.history.length - 1] === k && this.history[this.history.length - 2] === k);
    // while her shades stand she keeps to range: the whip and the spit, and the tail only for a V who comes right up
    const opts = this.fed() ? (d < 5.5 ? [['sweep', 3], ['breath', 1.5]] : d < 13 ? [['whip', 3], ['spit', 2]] : [['spit', 3], ['whip', .6]])
      : d < 6.6 ? [['sweep', 2.4], ['sting', 2], ['breath', 1.3], ['slam', this.phase2 ? 1.6 : .5]] : d < 12.5 ? [['whip', 3], ['sting', 2], ['spit', 1]] : [['spit', 3], ['whip', 1]];
    const list = opts.filter(([k]) => ok(k)); let tot = list.reduce((s, x) => s + x[1], 0), r = Math.random() * tot;
    for (const [k, w] of list) { r -= w; if (r <= 0) return k; }
    return list[0]?.[0] || 'sweep';
  }
  summon() {
    const g = this.g, n = this.summons === 0 ? 3 : 4, lvl = this.level;
    this.summons++;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + .4, x = this.home.x + Math.sin(a) * 8.5, z = this.home.z + 8 + Math.cos(a) * 6;
      const e = g.spawnEnemy(g.enemyClass?.thirster ? 'thirster' : 'shade', x, z, { story: true, level: Math.max(1, lvl - 2), aggroBonus: 40 }); // the Underworld's own thirsting shades
      this.adds.push(e);
    }
    g.onBossSummon?.(this);
  }
  step(dt) {
    const g = this.g, A = this.act, p = g.player, P2 = this.phase2;
    A.t += dt;
    const st = this.st; st.act = A.kind;
    if (A.t < A.wind) { st.ph = 'wind'; st.p = A.t / A.wind; }
    else if (A.t < A.wind + .3) { st.ph = 'strike'; st.p = (A.t - A.wind) / .3; }
    else { st.ph = 'recover'; st.p = (A.t - A.wind - .3) / Math.max(.01, A.end - A.wind - .3); }
    const k = clamp01(A.t / A.wind);
    if (A.kind === 'whip') {
      if (A.t < A.wind * .5) A.a = lerpAng(A.a, angTo(this.pos, p.pos), 1 - Math.pow(.03, dt));
      this.facing = lerpAng(this.facing, A.a, 1 - Math.pow(.001, dt));
      if (!A.struck) { A.tele.lift = this.lift(this.pos.x, this.pos.z, 1.1, A.a, A.len); A.tele.move(this.pos.x, this.pos.z, A.a); A.tele.set(k); }
      if (!A.swung && A.t >= A.wind - .2) { A.swung = true; sfx('heavy_swing', 'swing3', { heavy: true }); }
      if (!A.struck && A.t >= A.wind + .08) { // the crack lands a beat after the arm comes down, as the lash unrolls
        A.struck = true; A.tele.kill(); g.shake?.(.4); sfx('crack', 'tail_strike', { heavy: true }); sfx('tail_strike');
        const fx = Math.sin(A.a), fz = Math.cos(A.a);
        this.hurtAll((v) => { const dx = v.pos.x - this.pos.x, dz = v.pos.z - this.pos.z, al = dx * fx + dz * fz, r = v.radius || .4; return al > -1 && al < A.len + r && Math.abs(dx * fz - dz * fx) < 1.1 + r; }, 1.15, { heavy: true });
        for (let s = 3; s < A.len; s += 1.5) { const x = this.pos.x + fx * s, z = this.pos.z + fz * s; g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .2, z), 4, { colors: ['#5a3a2a', '#8a6a4a', '#c9b97a'], speed: 3, life: .45, gravity: 8 }); }
        const ex = this.pos.x + fx * A.len, ez = this.pos.z + fz * A.len, ey = g.world.ground(ex, ez);
        g.skillFx?.ring?.({ x: ex, y: ey, z: ez }, { r0: .3, r1: 2.2, color: '#ffe0a0', life: .35 });
        g.fx.spawn(tmp.set(ex, ey + .5, ez), 14, { colors: ['#ffffff', '#ffe0a0'], speed: 7, life: .3, gravity: 2 });
      }
    } else if (A.kind === 'sweep') {
      if (A.t < A.wind * .45) { this.faceTo(p.pos, 1 - Math.pow(.02, dt)); A.tele.grp.position.set(this.pos.x, g.world.ground(this.pos.x, this.pos.z) + A.tele.lift, this.pos.z); A.tele.grp.rotation.y = this.facing; }
      A.tele.set(k);
      if (!A.struck && A.t >= A.wind) {
        A.struck = true; A.tele.kill(); sfx('heavy_swing', 'swing3', { heavy: true }); sfx('tail_strike'); g.shake?.(.3);
        this.hurtAll((v) => this.near(v, this.pos.x, this.pos.z, 7.4) && angDiff(angTo(this.pos, v.pos), this.facing) < 1.32, 1, { heavy: true });
        for (let i = -3; i <= 3; i++) { const a = this.facing + i * .4, x = this.pos.x + Math.sin(a) * 5.5, z = this.pos.z + Math.cos(a) * 5.5; g.fx.spawn(tmp.set(x, g.world.ground(x, z) + .3, z), 5, { colors: ['#5a3a2a', '#8a6a4a', '#33502e'], speed: 4, life: .5, gravity: 9 }); }
      }
    } else if (A.kind === 'breath') {
      if (A.t < A.wind * .5) { this.faceTo(p.pos, 1 - Math.pow(.02, dt)); A.tele.grp.position.set(this.pos.x, g.world.ground(this.pos.x, this.pos.z) + A.tele.lift, this.pos.z); A.tele.grp.rotation.y = this.facing; }
      if (!A.struck) A.tele.set(k);
      if (!A.struck && A.t >= A.wind) {
        A.struck = true; A.tele.kill(); sfx('boss_spit', 'poison'); sfx('venom_splash', 'poison');
        this.hurtAll((v) => this.near(v, this.pos.x, this.pos.z, 8) && angDiff(angTo(this.pos, v.pos), this.facing) < .52, .9, { heavy: true });
        for (const s of [3, 5, 7]) { const x = this.pos.x + Math.sin(this.facing) * s, z = this.pos.z + Math.cos(this.facing) * s; this.puddles.push(this.puddle(x, z, 5.5)); }
      }
      // the green cloud rolling out of her mouth and down the cone
      if (A.t >= A.wind && A.t < A.wind + .9) {
        const m = this.rig.head.getWorldPosition(tmp), fx = Math.sin(this.facing), fz = Math.cos(this.facing);
        for (let i = 0; i < 3; i++) { const u = Math.random(), sd = (Math.random() - .5) * u * 6, y0 = m.y + .2; g.fx.spawn(new THREE.Vector3(m.x + fx * (1 + u * 7) + fz * sd, y0 + (g.world.ground(m.x, m.z) - y0) * u * .9, m.z + fz * (1 + u * 7) - fx * sd), 2, { colors: ['#8fe05a', '#c8ff8a', '#3f7a3a'], speed: 1.5, life: .6, gravity: -.5, size: .22 }); }
      }
    } else if (A.kind === 'sting' || A.kind === 'sting2') {
      this.faceTo(A.at, 1 - Math.pow(.01, dt)); A.tele.set(k);
      if (!A.struck && A.t >= A.wind - .17) { A.struck = 'snd'; sfx('tail_strike', 'heavy_swing'); }
      if (A.struck !== true && A.t >= A.wind) {
        A.struck = true; A.tele.kill(); g.shake?.(.3);
        this.hurtAll((v) => this.near(v, A.at.x, A.at.z, 2.4), 1.25, { from: tmp.set(A.at.x, 0, A.at.z).clone(), heavy: true });
        const y = g.world.ground(A.at.x, A.at.z);
        g.fx.spawn(new THREE.Vector3(A.at.x, y + .3, A.at.z), 18, { colors: ['#5a3a2a', '#8a6a4a', '#ff6a2a'], speed: 5, life: .6, gravity: 9 });
        g.skillFx?.ring?.({ x: A.at.x, y, z: A.at.z }, { r0: .4, r1: 2.6, color: '#ff8a4a', life: .45 });
      }
    } else if (A.kind === 'spit') {
      this.faceTo(p.pos, 1 - Math.pow(.02, dt));
      if (!A.struck && A.t >= A.wind) {
        A.struck = true;
        const mouth = this.rig.head.getWorldPosition(new THREE.Vector3()); mouth.y += .6;
        for (let i = 0; i < A.n; i++) {
          const a = Math.random() * TAU, r = i ? 1.6 + Math.random() * 2.8 : 0;
          const tx = p.pos.x + Math.sin(a) * r, tz = p.pos.z + Math.cos(a) * r;
          this.globs.push({ from: mouth.clone(), to: new THREE.Vector3(tx, g.world.ground(tx, tz), tz), t: -i * .12, dur: .95 + i * .05, tele: teleCircle(g, tx, tz, 1.8, this.lift(tx, tz, 1.8)), mesh: null });
        }
        sfx('boss_spit', 'poison');
      }
    } else if (A.kind === 'slam') {
      A.tele.set(k);
      if (!A.struck && A.t >= A.wind) {
        A.struck = true; A.tele.kill(); g.shake?.(.8); sfx('quake_slam', 'rumble', { heavy: true }); sfx('rumble');
        this.hurtAll((v) => this.near(v, this.pos.x, this.pos.z, 7.2), 1.5, { heavy: true });
        const y = g.world.ground(this.pos.x, this.pos.z), c = { x: this.pos.x, y, z: this.pos.z };
        g.skillFx?.ring?.(c, { r0: 1, r1: 7.4, color: '#ff8a4a', life: .7 }); g.skillFx?.ring?.(c, { r0: .5, r1: 5, color: '#ffe0a0', life: .5 });
        g.fx.spawn(new THREE.Vector3(c.x, y + .4, c.z), 30, { colors: ['#5a3a2a', '#8a6a4a', '#3a2a22'], speed: 8, life: .8, gravity: 10, spread: 3 });
        this.vuln = 1.8; g.floatAt?.(this.pos, t(L('חשופה!', 'Opening!')), 'crit', 4.4);
      }
    } else if (A.kind === 'roar') {
      if (!A.struck && A.t >= A.wind) { A.struck = true; this.summon(); g.flash?.(.25, '#9fffd8'); }
    }
    if (A.t >= A.end) {
      this.act = null; st.act = 'idle'; st.ph = 'idle'; this.recoverT = (P2 ? .55 : .95) + Math.random() * (P2 ? .45 : .6) + (this.fed() ? .45 : 0); if (A.kind === 'slam') this.recoverT += .3;
      // Roy 03.12 (campaign difficulty): the tier's recovery factor; DEMIGOD+: a sting is followed by a second one where she stands (its own telegraph), TITAN, in her
      // second phase: a slam is followed by the spit (globs with their own circles), after the opening the slam gives
      const C = g.camp;
      if (C) {
        this.recoverT *= C.rec * (this.early ? .6 : 1);
        const nxt = A.chain ? null : A.kind === 'sting' && C.adv ? 'sting2' : A.kind === 'slam' && C.ext && P2 ? 'spit' : null;
        if (nxt && !this.dead) { this.begin(nxt); this.act.chain = true; }
      }
    }
  }
  update(dt) {
    const g = this.g, T = this.T, st = this.st;
    if (this.dead) return;
    this.keepOut(); // round 22: a shove from outside (RISE's crowd) never leaves her in the arena wall
    this.flashT > 0 && (this.flashT -= dt) <= 0 && this.restoreMats();
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slow = 0; }
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i]; d.t -= dt; // dmg155: the old stacks keep their time (who reads them); the damage comes in dotticks.js's 4 ticks
      if (d.t <= 0) this.dots.splice(i, 1);
    }
    for (const d of dotTicks(this, dt)) { const n = d.n; this.hp -= n; g.floatAt?.(this.pos, n, d.kind === 'burn' ? 'burn' : 'poison', T.height); if (this.hp <= 0) { this.die(); return; } }
    this.vuln = Math.max(0, this.vuln - dt);
    st.flinch = Math.max(0, st.flinch - dt * 1.2); st.moving = false; st.speed = 1 - this.slow;
    if (this.knock.lengthSq() > .001) { this.moveBy(this.knock.x * dt * .3, this.knock.z * dt * .3); this.knock.multiplyScalar(Math.pow(.003, dt)); }
    this.adds = this.adds.filter((a) => !a.dead);
    this.updateGlobs(dt);
    const p = g.player;
    if (this.frozen || g.cutscene || !p || p.dead) { st.stun = 0; if (!this.act) { st.act = 'idle'; st.ph = 'idle'; } this.finish(dt); return; }
    if (this.stunT > 0 && !this.act) { this.stunT -= dt; st.stun = this.stunT; this.finish(dt); return; }
    st.stun = 0; this.stunT = 0;
    // the second phase at half health: she rears and calls the stolen souls to her
    if (!this.act && !this.phase2 && this.hp < this.maxHp * .5) { this.phase2 = true; this.begin('roar'); this.phaseCue(2, L('נשמות גנובות', 'Stolen Souls'), '#9fffd8'); g.onBossPhase?.(this, 2); }
    else if (!this.act && this.phase2 && this.summons < 2 && this.hp < this.maxHp * .22) { this.begin('roar'); this.phaseCue(3, L('הרעב האחרון', 'Last Hunger'), '#ff6a4a'); }
    if (this.act) { const k0 = this.act.kind; this.step(dt); if (g.camp && !this.act && (k0 === 'roar' || k0 === 'call')) { this.vuln = 2.4; g.floatAt?.(this.pos, t(L('חשופה!', 'Opening!')), 'crit', 4.4); } } // (Roy 10.12: after the call she is left open)
    else {
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      this.faceTo(p.pos, 1 - Math.pow(.03, dt));
      // she holds the middle of the arena: she goes for V, but never further than 7 from the centre, and slides
      // back toward it whenever she's been pushed out; a V who keeps her distance gets a fast slither
      const H = this.center, hx = p.pos.x - H.x, hz = p.pos.z - H.z, hd = Math.hypot(hx, hz), lim = Math.min(1, 7 / Math.max(.01, hd));
      const goal = { x: H.x + hx * lim, z: H.z + hz * lim }, off = Math.hypot(this.pos.x - H.x, this.pos.z - H.z);
      const sp = T.speed * (this.early ? 1.15 : 1) * (this.phase2 ? 1.2 : 1) * (1 - this.slow) * (d > 11 ? 1.8 : 1);
      const gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
      if (this.fed()) {
        // while her shades stand she keeps 10 to 13 from V, the whip's reach: she backs away toward the far side of the
        // arena (never more than 10.5 from the seal, so she slides along the wall rather than into it), or comes in to
        // that range from further off; cornered, she lets the tail answer
        if (d < 10 || d > 13) {
          const w = d < 10 ? 1 : -1, ax = (this.pos.x - p.pos.x) * w, az = (this.pos.z - p.pos.z) * w, al = Math.hypot(ax, az) || 1;
          let gx = this.pos.x + ax / al * 5, gz = this.pos.z + az / al * 5; const ox = gx - H.x, oz = gz - H.z, od = Math.hypot(ox, oz);
          if (od > 10.5) { gx = H.x + ox / od * 10.5; gz = H.z + oz / od * 10.5; }
          const bd = Math.hypot(gx - this.pos.x, gz - this.pos.z), bs = T.speed * 1.3 * (1 - this.slow);
          if (bd > .5) { const a = angTo(this.pos, { x: gx, z: gz }); this.moveBy(Math.sin(a) * bs * dt, Math.cos(a) * bs * dt); st.moving = true; st.speed = bs / 3.2; }
        }
      } else if ((d > 4.6 && gd > .6) || off > 8) { const a = angTo(this.pos, gd > .6 ? goal : H); this.moveBy(Math.sin(a) * sp * dt, Math.cos(a) * sp * dt); st.moving = true; st.speed = sp / 3.2; }
      this.recoverT -= dt;
      if (this.recoverT <= 0 && d < 20) this.begin(this.choose(d));
    }
    this.finish(dt);
  }
  updateGlobs(dt) {
    const g = this.g;
    for (let i = this.globs.length - 1; i >= 0; i--) {
      const G = this.globs[i]; G.t += dt;
      if (G.t < 0) continue;
      if (!G.mesh) { G.mesh = ball(g.scene, .32, '#8fe05a', 0, 0, 0, 1, { basic: true, noShadow: true }); }
      const k = clamp01(G.t / G.dur); G.tele.set(k);
      G.mesh.position.lerpVectors(G.from, G.to, k); G.mesh.position.y += Math.sin(k * Math.PI) * 4.5;
      if (Math.random() < .5) g.fx.spawn(G.mesh.position, 1, { colors: ['#8fe05a', '#3f7a3a'], speed: .5, life: .4, gravity: 2, size: .1 });
      if (k >= 1) {
        G.tele.kill(); G.mesh.removeFromParent(); this.globs.splice(i, 1);
        sfx('venom_splash', 'poison');
        g.fx.spawn(tmp.copy(G.to).setY(G.to.y + .3), 14, { colors: ['#8fe05a', '#c8ff8a', '#3f7a3a'], speed: 4, life: .5, gravity: 8 });
        this.hurtAll((v) => this.near(v, G.to.x, G.to.z, 1.8), .6, { from: G.to.clone() });
        this.puddles.push(this.puddle(G.to.x, G.to.z));
      }
    }
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const P = this.puddles[i]; P.t -= dt; P.tick -= dt;
      P.mesh.material.opacity = Math.min(.55, P.t * .4) * (.85 + Math.sin(g.time * 6 + i) * .15);
      if (P.tick <= 0 && P.t > .3) { P.tick = .7; this.hurtAll((v) => this.near(v, P.x, P.z, 1.5) && v.inv <= 0, .12, { tick: true }); }
      if (P.t <= 0) { P.mesh.removeFromParent(); P.mesh.geometry.dispose(); P.mesh.material.dispose(); this.puddles.splice(i, 1); }
    }
  }
  puddle(x, z, life = 4) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.6, 20), new THREE.MeshBasicMaterial({ color: '#6fd04a', transparent: true, opacity: .5, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, this.g.world.ground(x, z) + this.lift(x, z, 1.6) - .02, z); this.g.scene.add(m);
    return { mesh: m, x, z, t: life, tick: .4 };
  }
  finish(dt) {
    this.st.dying = this.dying;
    animateKampe(this.rig, dt, this.st);
    this.markSafe(); this.sync();
    this.drawHp();
  }
  clearFx() {
    for (const te of this.teles) te.kill(); this.teles = [];
    for (const G of this.globs) { G.tele.kill(); G.mesh?.removeFromParent(); } this.globs = [];
    for (const P of this.puddles) P.mesh.removeFromParent(); this.puddles = [];
  }
  hideBar() { if (this.ui) { this.ui.classList.add('gone'); const el = this.ui, tok = el.tok; setTimeout(() => { if (el.tok === tok) el.hidden = true; }, 900); this.ui = null; } }
  // she doesn't just pop: she sinks, the light leaves her, and only then is she gone
  die() {
    if (this.dead || this.dying >= 0) return;
    const g = this.g; this.hp = 0; this.dying = 0; this.act = null; this.clearFx(); this.flashT = 0; this.restoreMats();
    this.st.act = 'idle'; this.st.ph = 'idle';
    for (const a of this.adds) if (!a.dead) a.die();
    g.sound?.enemyDie?.(this); sfx('boss_roar', 'rumble', { vol: .8 }); // (Roy 06.11: its own kill groan, no kill_blow string) g.shake?.(.6); g.flash?.(.4, '#ffffff');
    this.drawHp(); this.hideBar();
    this.dead = true; this.bar.removeFromParent();
    g.onEnemyKilled?.(this);
    g.updaters.push({ fn: (dt) => {
      this.dying = Math.min(this.holdDeath ? .62 : 1, this.dying + dt / 2.6);
      this.st.dying = this.dying; animateKampe(this.rig, dt, this.st); this.sync();
      if (Math.random() < .4) g.fx.spawn(tmp.set(this.pos.x + (Math.random() - .5) * 3, this.pos.y + 1 + Math.random() * 3, this.pos.z + (Math.random() - .5) * 3), 2, { colors: ['#9fffd8', '#4a6a3c', '#ffffff'], speed: 2, life: .9, gravity: -2 });
      if (this.dying >= 1) { g.fx.spawn(tmp.set(this.pos.x, this.pos.y + 2, this.pos.z), 40, { colors: ['#9fffd8', '#4a6a3c', '#2a2440'], speed: 7, life: 1.2, gravity: -1, spread: 3 }); this.remove(); this.done = true; return false; }
      return true;
    } });
  }
  dispose() { this.clearFx(); this.hideBar(); super.dispose(); }
}

// called once at start-up: bosses become enemy types the spawner can make
export function registerBosses(g) {
  for (const [id, B] of Object.entries(BOSSES)) ETYPES[id] = B;
  g.enemyClass = Object.assign(g.enemyClass || {}, { kampe: Boss });
}
