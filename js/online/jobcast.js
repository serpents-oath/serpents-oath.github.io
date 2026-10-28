// BETA ONLINE JOBS, phases 3 and 5 (Roy's jobs spec, SerpentsOath_Jobs.md 14): the people of the four halls and Chiron, dressed
// from the cast's own makers (cast.js) with each one's colours and marks (14.1-14.5), never a new body. ONLINE ONLY: only
// jobplaces.js imports this, and only online (main.js). The campaign's makers are called as they are; what changes is on the
// copies these return (materials cloned before a colour moves, so no shared material of the campaign's rigs is touched).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { makeCentaur } from '../bestiary.js';
import { box, ball, cone, cyl, tcyl, pivot } from '../models.js';
import { makeAchilles, makeTemplePriest, makeArmourer, makeWeaponsmith, makeArtemis, makeHermes, makeAlchemist, makeTrader, makeCirce, makeOracle, makeCrafter, makeTiresias, CASTKIT } from '../cast.js';

const near = (a, b, d = 40) => { const A = new THREE.Color(a), B = new THREE.Color(b); return Math.abs(A.r - B.r) * 255 + Math.abs(A.g - B.g) * 255 + Math.abs(A.b - B.b) * 255 < d; };
// a rig's colours moved: [from, to] pairs (each material that matches is cloned once, then recoloured)
export function recolor(rig, pairs) {
  rig.root.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.color) return;
    const hex = '#' + (o.material.userData.jobBase || o.material.color.getHexString());
    for (const [from, to] of pairs) if (near(hex, from)) { if (!o.material.userData.jobOwn) { const base = o.material.color.getHexString(); o.material = o.material.clone(); o.material.userData.jobOwn = true; o.material.userData.jobBase = base; } o.material.color.set(to); break; }
  });
  return rig;
}
// Autolycus (14.4): "he can change his looks: in every talk the colours of his clothes are a little different" (Roy 28.10)
export function shiftHue(rig, dh) {
  rig.root.traverse((o) => { const m = o.material; if (!o.isMesh || !m?.userData?.jobOwn || !m.color) return; m.color.offsetHSL(dh, 0, 0); });
}
// a soft light on the ground under one (Kallimachos' ghostly feet, Iaso's green, Circe's runes)
function groundGlow(rig, color, r = .9, op = .45) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.y = .04; m.renderOrder = 2; rig.root.add(m); (rig.glows ||= []).push(m); return m;
}
const ghost = (rig, op = .82) => { const f = (m) => { if (!m?.clone) return m; m = m.clone(); m.transparent = true; m.opacity = op; m.depthWrite = op > .7; return m; }; rig.root.traverse((o) => { if (!o.isMesh || !o.material) return; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); }); return rig; };

// ------------------------------------------------------------------------------------------- the people
// key: the dialogue's speaker key (NAMES, g.speakers); n: the name; c: the name's colour; role: job_master | job_trainer |
// job_outfitter | chiron; make(): the rig
export const PEOPLE = {
  chiron: { n: L('כירון', 'Chiron'), c: '#e8d9a0', role: 'chiron', title: L('המורה של כל הדרכים', 'Teacher of every path'), centaur: true, make: makeChiron },
  // the Plain of Marathon (14.2)
  kallimachos: { n: L('קלימכוס הפולמרך', 'Kallimachos the Polemarch'), c: '#e8d9a0', role: 'job_master', job: 'warrior', make: () => {
    const r = recolor(makeAchilles(), [['#b42a2a', '#9e1b1b'], ['#d0a040', '#b07a3a']]);
    groundGlow(r, '#e8d9a0', .8, .5); r.ghostT = 0; return r; } },
  enyo: { n: L('אניו, כוהנת ארס', 'Enyo, Priestess of Ares'), c: '#d85a4a', role: 'job_trainer', job: 'warrior', make: () => {
    const r = recolor(makeTemplePriest(7, '#9e1b1b'), [['#f2ede2', '#2a1416'], ['#ece6d8', '#5a1a1a'], ['#3a6ab0', '#9e1b1b'], ['#e0b040', '#b07a3a']]);
    CASTKIT.torch(r.handR, r); return r; } },
  lykos: { n: L('ליקוס, שריונאי המחנה', 'Lykos, Armourer of the Camp'), c: '#d8a85a', role: 'job_outfitter', job: 'warrior', make: () => makeArmourer(3, '#9e1b1b') },
  // Artemis' Grove (14.3)
  atalanta: { n: L('אטלנטה', 'Atalanta'), c: '#9fd08a', role: 'job_master', job: 'archer', make: () => {
    const r = recolor(makeArtemis(), [['#4f8a3e', '#3f6b3a'], ['#3a6a2e', '#2e5229'], ['#e2c47a', '#8a4a26'], ['#e8e0cc', '#8a5a34']]);
    const ap = ball(r.torso, .055, '#e5b43a', -.2, -.06, .14, 1, { noShadow: true }); ap.name = 'golden_apple'; // the race's golden apple at her belt
    return r; } },
  iphigenia: { n: L('איפיגניה, כוהנת ארטמיס', 'Iphigenia, Priestess of Artemis'), c: '#d8dde3', role: 'job_trainer', job: 'archer', make: () => recolor(makeTemplePriest(11, '#d8dde3'), [['#3a6ab0', '#3f6b3a'], ['#e0b040', '#d8dde3']]) },
  teucer: { n: L('טאוקרוס הקשת', 'Teucer the Archer'), c: '#c8d88a', role: 'job_outfitter', job: 'archer', make: () => {
    const r = recolor(makeWeaponsmith(5, '#3f6b3a'), [['#4e5260', '#5a4a30'], ['#c0302a', '#3f6b3a']]);
    CASTKIT.quiver(r, '#6a4428', '#efe8d6'); r.bow = CASTKIT.bow(r.handL, '#6a4428'); return r; } },
  // the Den of Autolycus (14.4)
  autolycus: { n: L('אוטוליקוס', 'Autolycus'), c: '#c9a0d8', role: 'job_master', job: 'rogue', shifts: true, make: () => {
    const r = recolor(makeHermes(), [['#f0ead8', '#2b2a33'], ['#d8a03a', '#5b3a5e'], ['#e0b040', '#d9a83a'], ['#8a5a2a', '#6a4a32']]);
    for (const sx of [-1, 1]) { const d = pivot(r.torso, sx * .13, -.02, .2); d.rotation.z = sx * .7; box(d, .03, .24, .02, '#c8ccd4', 0, 0, 0, { noShadow: true }); box(d, .07, .02, .03, '#d9a83a', 0, -.1, 0, { noShadow: true }); } // two daggers crossed at the belt
    return r; } },
  agamede: { n: L('אגמדה, יודעת הסמים', 'Agamede, Knower of Herbs'), c: '#a8d88a', role: 'job_trainer', job: 'rogue', make: () => makeAlchemist(4, '#5b3a5e') },
  sinon: { n: L('סינון, הסוחר בגנוב', 'Sinon, Dealer in Stolen Goods'), c: '#d9a83a', role: 'job_outfitter', job: 'rogue', make: () => recolor(makeTrader(9, '#5b3a5e'), [['#e8b040', '#5b3a5e']]) },
  // the Temple of Hecate at the Crossroads (14.5)
  circe: { n: L('קירקה', 'Circe'), c: '#c9a0ff', role: 'job_master', job: 'mage', path: 'hecate', make: () => { const r = makeCirce(); groundGlow(r, '#a66bff', .9, .35); return r; } },
  iaso: { n: L('יאסו', 'Iaso'), c: '#9fe8b0', role: 'job_master', job: 'mage', path: 'asclepius', make: () => {
    const r = recolor(makeTemplePriest(13, '#7ab87a'), [['#3a6ab0', '#7ab87a'], ['#e0b040', '#5a8a3a']]);
    // the rod of Asclepius: one serpent round a staff
    const st = pivot(r.handR, 0, -.05, .05); tcyl(st, .022, .026, 1.5, '#8a6a42', 0, .35, 0, 5);
    for (let i = 0; i < 7; i++) { const a = i * 1.5; ball(st, .035, '#4a9a5a', Math.sin(a) * .045, -.2 + i * .12, Math.cos(a) * .045, 0, { noShadow: true }); }
    groundGlow(r, '#8dff9a', .8, .3); return r; } },
  sibyl: { n: L('הסיבילה', 'The Sibyl'), c: '#e8d8b0', role: 'job_trainer', job: 'mage', make: () => makeOracle() },
  telchis: { n: L('טלכיס, עושה השרביטים', 'Telchis the Wandmaker'), c: '#c8a0ff', role: 'job_outfitter', job: 'mage', make: () => makeCrafter(6, '#a66bff') },
  // the Second Oath's mage trial (15.6): the blind seer by Thebes
  tiresias: { n: L('טירסיאס', 'Tiresias'), c: '#d8d8e8', role: 'seer', make: () => makeTiresias() },
};

// Chiron (14.1): the centaur's body in calm colours, chestnut with grey dappled legs, a long white beard, a laurel wreath; the four
// paths on him: bow and quiver on the back, a short spear in the hand, a healer's bag and a small lyre at the side, a curved knife
// at the belt
export function makeChiron() {
  const r = makeCentaur({ H: '#8a4a26', Hd: '#8e8c92', SK: '#d8a27a', HR: '#eeeae2', CL: '#3f6b3a', HO: '#2a2420', BZ: '#c39a3c', wreath: '#5a8a3a' });
  const hd = r.hHead;
  if (hd) {
    const b = cone(hd, .12, .42, '#eeeae2', 0, -.1, .1, 7); b.rotation.x = Math.PI; // the long white beard
    for (const sx of [-1, 1]) ball(hd, .05, '#eeeae2', sx * .08, .02, .12, 0, { noShadow: true });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; ball(hd, .035, '#5a8a3a', Math.cos(a) * .19, .27, Math.sin(a) * .19, 0, { noShadow: true }); } // laurel leaves round the wreath
  }
  const torso = r.head; // (the quad gait's "head" is the human waist; the centaur's own quiver is on its back already)
  if (torso) {
    const bag = pivot(torso, -.24, -.02, .02); box(bag, .14, .16, .08, '#7a5a3a', 0, 0, 0); ball(bag, .03, '#5a8a3a', 0, .1, 0, 0, { noShadow: true }); // the healer's bag, a sprig of herbs
    const ly = pivot(torso, .26, -.05, .02); for (const sx of [-1, 1]) { const arm = tcyl(ly, .012, .012, .22, '#c39a3c', sx * .05, .06, 0, 4); arm.rotation.z = -sx * .25; } box(ly, .14, .02, .02, '#c39a3c', 0, .17, 0); box(ly, .12, .05, .03, '#8a5a34', 0, -.05, 0); // the small lyre
    const kn = pivot(torso, .14, -.08, .16); kn.rotation.z = .9; box(kn, .025, .16, .015, '#c8ccd4', 0, 0, 0, { noShadow: true }); // the curved knife
  }
  const arm = r.armsC?.[1]?.E; if (arm) { const sp = pivot(arm, 0, -.3, .03); tcyl(sp, .02, .02, 1.5, '#6a4a2a', 0, .3, 0, 5); cone(sp, .045, .2, '#c39a3c', 0, 1.12, 0, 4); r.spear = sp; } // the short spear
  return r;
}
// the training dummy (16.1 training_dummy): a post, a straw body bound with rope, a sack head and two arms of wood; a target
// painted on its back for the rogues' (14.4)
export function makeDummy(kind = 'war') {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  cyl(root, .08, 1.3, '#6a4a2a', 0, .65, 0, 6);
  box(root, .7, .06, .7, '#5e3d22', 0, .03, 0);
  tcyl(body, .26, .3, .8, '#d2b062', 0, 1.25, 0, 8);
  for (const y of [1.0, 1.25, 1.5]) tcyl(body, .27, .31, .05, '#a98a43', 0, y, 0, 8);
  ball(body, .2, '#c8b080', 0, 1.82, 0, 1);
  box(body, 1.1, .08, .08, '#7a5230', 0, 1.5, 0);
  box(body, .1, .3, .02, '#3a2a1e', -.07, 1.85, .19); box(body, .1, .3, .02, '#3a2a1e', .07, 1.85, .19); // two stitched eyes
  if (kind === 'rog') { const back = new THREE.Mesh(new THREE.RingGeometry(.06, .16, 16), new THREE.MeshBasicMaterial({ color: '#b42a2a', side: THREE.DoubleSide })); back.position.set(0, 1.3, -.32); back.rotation.y = Math.PI; body.add(back); const dot = new THREE.Mesh(new THREE.CircleGeometry(.05, 12), new THREE.MeshBasicMaterial({ color: '#b42a2a', side: THREE.DoubleSide })); dot.position.set(0, 1.3, -.33); body.add(dot); }
  if (kind === 'mag') for (let i = 0; i < 3; i++) { const g = new THREE.Mesh(new THREE.TorusGeometry(.33, .015, 4, 24), new THREE.MeshBasicMaterial({ color: ['#ff8a3a', '#9ff0ff', '#a66bff'][i] })); g.rotation.x = Math.PI / 2; g.position.y = 1.0 + i * .25; body.add(g); }
  return { root, body };
}
