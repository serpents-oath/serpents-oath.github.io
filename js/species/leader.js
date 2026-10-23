// Round 33 (Roy's monster-ecology spec, section 9.1): the leader's look for the species that were here before this round (bestiary.js,
// horde.js, underfoes and the rest, whose own model files belong to the FOES restyle). The new species (kit.js) build their leader
// themselves (each plan's leader block). Here a leader keeps its kind's whole body and wears what its kind would wear as a chief:
// by its class a crown of horn spikes or plumes, a riveted war-collar, war paint, a gilt crest, a halo for a spirit, barnacled
// spikes for a sea thing. All of it in the V style (6-tone tiles from kit.js dress), added to the rig's own joints so it moves
// with them.
import * as THREE from '../three.module.min.js';
import { cone, band, rivets, blob, seam, shade, TILE, TAU, PI, NS } from './kit.js';
import { PXART, skin } from '../pxart.js';

// what each bestiary class wears
const LOOK = {
  beast: { crown: 'horns', collar: true, paint: true },
  sky: { crown: 'plumes', collar: false, paint: true },
  crawler: { crown: 'spikes', collar: false, paint: true },
  sea: { crown: 'spikes', collar: false, paint: true, barnacles: true },
  folk: { crown: 'crest', collar: true, paint: true, cape: true },
  undead: { crown: 'crest', collar: true, cape: true },
  construct: { crown: 'crest', collar: true },
  spirit: { crown: 'halo', collar: false },
  myth: { crown: 'horns', collar: true, paint: true },
  giant: { crown: 'crest', collar: true, paint: true },
};
export function leaderize(rig, T, cls = 'beast') {
  if (!rig?.root) return rig;
  const L = LOOK[cls] || LOOK.beast, base = T.color || '#8a7a6a', gold = '#e8b84a', paint = (T.splash && T.splash[1]) || '#c8323c', bright = shade(base, .3);
  const grp = new THREE.Group(); // (built apart, then dressed and joined to the rig's joints)
  const head = rig.head || rig.neck || rig.body || rig.root, chest = rig.torso || rig.core || rig.thorax || rig.body || rig.root;
  const H = (T.height || 1.6) / (rig.s?.scale || 1), R = Math.max(.18, (T.radius || .5) / (rig.s?.scale || 1) * .5);
  const parts = [];
  const add = (par, m) => { parts.push([par, m]); return m; };
  const hy = rig.head ? .18 : H * .45;
  if (L.crown === 'horns') for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * R * .45, hy, 0); add(head, g); for (let i = 0; i < 3; i++) cone(g, R * .12 - i * .02, R * .45, i ? bright : '#efe6cc', s * i * .04, R * .25 + i * R * .2, -i * .05, 5).rotation.set(-.35, 0, -s * (.35 + i * .15)); }
  if (L.crown === 'spikes') { const g = new THREE.Group(); g.position.set(0, hy, 0); add(head, g); for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.2; cone(g, R * .08, R * .42, i % 2 ? gold : bright, Math.sin(a) * R * .5, R * .2, Math.cos(a) * R * .2, 4).rotation.set(-.3, 0, -a * .5); } }
  if (L.crown === 'plumes') { const g = new THREE.Group(); g.position.set(0, hy, -.02); add(head, g); for (let i = 0; i < 5; i++) cone(g, .03, .34, i % 2 ? gold : paint, (i - 2) * .035, .14, -.05, 3).rotation.set(-1.05, 0, (i - 2) * .28); }
  if (L.crown === 'crest') { const g = new THREE.Group(); g.position.set(0, hy + .12, 0); add(head, g); blob(g, .03, .1, .2, paint, 0, .1, -.02); for (let i = 0; i < 5; i++) cone(g, .025, .16, paint, 0, .12, .12 - i * .07, 3).rotation.x = -.3 - i * .15; band(g, .12, .014, gold, 0, 0, 0, PI / 2); }
  if (L.crown === 'halo') { const g = new THREE.Group(); g.position.set(0, hy + .25, -.05); add(head, g); const h = band(g, .22, .02, '#ffe8a0', 0, 0, 0, PI / 2 - .25, NS); h.material = h.material.clone(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; cone(g, .018, .12, gold, Math.sin(a) * .22, .04, Math.cos(a) * .22, 3); } }
  if (L.collar && rig.torso) { const g = new THREE.Group(); g.position.set(0, .55, 0); add(chest, g); band(g, R * .9, R * .1, gold, 0, 0, 0, PI / 2); rivets(g, 8, R * .9, R * .02, 0, shade(gold, .25), R * .07, TAU, 0); }
  else if (L.collar && (rig.neck || rig.head)) { const g = new THREE.Group(); g.position.set(0, -R * .25, -R * .35); add(rig.neck || rig.head, g); g.rotation.x = -.35; band(g, R * .55, R * .09, gold, 0, 0, 0, 0); rivets(g, 6, R * .55, 0, 0, shade(gold, .25), R * .06, TAU, 0, 'z'); } // (a four-footed one: a gilt war-collar round the neck)
  if (L.paint) { const g = new THREE.Group(); g.position.set(0, rig.torso ? .35 : H * .2, 0); add(chest, g); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) seam(g, R * .9, paint, s * R * .75, i * R * .25, R * (.3 - i * .25), 0, 0, s * .6, R * .09); }
  if (L.barnacles) { const g = new THREE.Group(); g.position.set(0, H * .2, 0); add(chest, g); for (let i = 0; i < 7; i++) { const a = i * 2.39; blob(g, R * .14, R * .1, R * .14, '#e8e0d0', Math.sin(a) * R * .8, R * .3 + (i % 3) * R * .12, Math.cos(a) * R * .8, 0, NS); } }
  if (L.cape && rig.torso) { const g = new THREE.Group(); g.position.set(0, .6, -.18); add(rig.torso, g); blob(g, .24, .42, .03, paint, 0, -.42, -.04); seam(g, .44, gold, 0, -.84, -.07, 0, PI / 2, 0, .025); }
  for (const [par, m] of parts) par.add(m);
  // V-style tiles on what was added (never on the rig's own parts: FOES owns those)
  try { if (PXART) { const map = {}; for (const [hex, k] of [[base, 'fur'], [bright, 'rings'], [gold, 'metal'], [paint, 'cloth'], ['#efe6cc', 'bone'], ['#e8e0d0', 'shell']]) map[hex.toLowerCase()] ||= TILE[k](hex.toLowerCase()); for (const [, m] of parts) skin(m, map, 110); } } catch (err) { /* plain colours are fine */ }
  rig.leader = true;
  return rig;
}
