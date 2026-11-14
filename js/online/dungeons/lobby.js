// BETA ONLINE: PARTY DUNGEONS, the lobby outside each dungeon: its NPC (dungeon 1: Deiokos, the mine warden, by Stymphalos),
// the mine's mouth behind him and the gathering circle where the party stands to go in (rules.js DG.lobbyR). Talking to him
// opens the dungeon's window (ui.js infoWindow); the way in is his (index.js enter). The lobbies of the dungeons not built yet
// are not placed (their concept shows in his window's list).
// Its spot: a fixed bearing and distance from the place it stands by (data.js near), the first of a few candidates whose
// ground is dry and level and outside the village itself; terrain only, so every page puts it at the same spot.
import * as THREE from '../../three.module.min.js';
import { PLACES } from '../../terrain.js';
import { animateRig, box, tcyl, cone } from '../../models.js';
import { makeBlacksmith, makeWeaponsmith, makeTemplePriest, makeArmourer } from '../../cast.js';
import { t, NAMES } from '../../i18n.js';
import { DG } from './rules.js';
import { DX, fill } from './texts.js';
import { EXT } from './ext.js';

import { dressLobby } from './pqlook.js';
const TAU = Math.PI * 2;
// a dungeon's own lobby (data.js theme.kind): LOOKS[kind](grp, d) builds its door instead of the mine's mouth (local -z behind
// the NPC, the circle at +z); kabeiroi.js and anemoi.js register theirs. Its NPC's body: data.js npcRig (NPC_RIGS).
export const LOOKS = {};
const NPC_RIGS = { blacksmith: makeBlacksmith, weaponsmith: makeWeaponsmith, templePriest: makeTemplePriest, armourer: makeArmourer };
const CANDS = [[2.2, 62], [2.6, 62], [1.8, 66], [3.0, 64], [1.4, 70], [3.4, 70], [.9, 72], [4.0, 72], [5.0, 66], [5.6, 70]]; // [bearing, metres]
export function lobbySpot(g, d) {
  const P = PLACES[d.near]; if (!P || P.x == null) return null;
  const W = g.world;
  for (const [a, r] of CANDS) {
    const x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
    if (!W.inBounds(x, z) || (W.depthAt?.(x, z) || 0) > .02) continue;
    let dry = true, hi = -1e9, lo = 1e9;
    for (let i = 0; i < 8 && dry; i++) { const b = i / 8 * TAU, px = x + Math.sin(b) * (DG.lobbyR * .7), pz = z + Math.cos(b) * (DG.lobbyR * .7); if ((W.depthAt?.(px, pz) || 0) > .05) dry = false; const h = W.ground(px, pz); hi = Math.max(hi, h); lo = Math.min(lo, h); }
    if (!dry || hi - lo > 4.5) continue;
    return { x, z, face: Math.atan2(P.x - x, P.z - z) }; // (he faces the village)
  }
  const a = CANDS[0][0]; return { x: P.x + Math.sin(a) * 62, z: P.z + Math.cos(a) * 62, face: a + Math.PI };
}

export function installLobbies(g, list, { onTalk }) {
  const out = [];
  for (const d of list) {
    if (!d.built) continue;
    const L0 = { d, at: null, rig: null, props: null, it: null, key: 'dg_npc_' + d.id };
    NAMES[L0.key] ||= { n: d.npc, c: d.npc };
    out.push(L0);
  }
  const place = (L0) => {
    const at = L0.at = lobbySpot(g, L0.d); if (!at) return false;
    const nx = at.x + Math.sin(at.face) * 3, nz = at.z + Math.cos(at.face) * 3;
    L0.npcAt = { x: nx, z: nz };
    L0.pos = new THREE.Vector3(nx, 0, nz);
    L0.it = g.addInteract({ pos: L0.pos, r: 2.8, h: 2.6, kind: 'social', label: () => fill(t(DX.talk), { npc: t(L0.d.npc) }), cond: () => !!L0.rig && !g.cutscene && !g.world.realm, onUse: () => onTalk(L0) });
    (g.mapPins ||= new Map()).set('dg_' + L0.d.id, { x: at.x, z: at.z, kind: 'cave', name: L0.d.name, sub: { he: `מבוך · רמות ${L0.d.lv.min}-${L0.d.lv.max}`, en: `Dungeon · levels ${L0.d.lv.min}-${L0.d.lv.max}`, es: `Mazmorra · niveles ${L0.d.lv.min}-${L0.d.lv.max}` } });
    return true;
  };
  // the mouth, the circle, the warden: built within 180 m, taken away past 240 m (as the island's people, startisle/index.js)
  const build = (L0) => {
    const at = L0.at, W = g.world, grp = new THREE.Group(), y = W.ground(at.x, at.z);
    grp.position.set(at.x, y, at.z); grp.rotation.y = at.face; // (local -z: the mouth behind him, away from the village; +z: the circle, toward it)
    // the mouth: a rock mound and a timber frame over a dark way down (or the dungeon's own door: LOOKS, or deep.js for 4 and 5)
    const X = EXT[L0.d.id], own = X?.lobby ? X.lobby(grp, L0) || [] : null, look = own ? null : LOOKS[L0.d.theme?.kind];
    if (look) look(grp, L0.d); else if (!own) for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.6, r = 4.2; box(grp, 2.4, 2 + (i % 3) * .8, 2, i % 2 ? '#5a4c3c' : '#6a5a48', Math.sin(a) * r, 1.1, -6 + Math.cos(a) * r * .5).rotation.y = a; }
    if (!look && !own) {
    box(grp, 3.6, 3, .4, '#120c08', 0, 1.5, -6.4);
    for (const sx of [-1, 1]) box(grp, .35, 3.4, .35, '#6a4a2a', sx * 1.9, 1.7, -6);
    box(grp, 4.4, .4, .45, '#5a3c22', 0, 3.4, -6);
    }
    if (!look && !own) for (let i = 0; i < 6; i++) box(grp, .14, .1, 2.2, '#4a4a50', (i % 2 ? .6 : -.6), .05, -3.6 + Math.floor(i / 2) * 2.2); // (the rails out of it)
    // the gathering circle: a ring of white stones and a faint gold ring of light
    const ringMat = new THREE.MeshBasicMaterial({ color: L0.d.theme?.ring || '#ffd878', transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide });
    const rg = new THREE.RingGeometry(DG.lobbyR * .55 - .25, DG.lobbyR * .55, 64); rg.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(rg, ringMat); ring.position.set(0, .08, 4); ring.userData.fx = true; grp.add(ring);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = DG.lobbyR * .55; box(grp, .45, .3, .45, '#d8d0bc', Math.sin(a) * r, .1, 4 + Math.cos(a) * r).rotation.y = a; }
    // a signpost with the dungeon's colours
    tcyl(grp, .08, .1, 2.6, '#6a4a2a', 3.4, 1.3, -2.6, 6); box(grp, 1.4, .5, .1, '#8a6a42', 3.4, 2.3, -2.6); cone(grp, .15, .4, L0.d.theme.sign || L0.d.theme.rootGlow || '#e0a040', 3.4, 2.75, -2.6, 4);
    let pql = null; try { pql = dressLobby(g, grp, L0); } catch (e) { console.warn('[dungeons] lobby look', e); } // (pq159: the entrance as a place: pqlook.js)
    g.scene.add(grp);
    const rig = X?.npc?.() || (NPC_RIGS[L0.d.npcRig] || makeBlacksmith)(); rig.root.position.set(L0.npcAt.x, W.ground(L0.npcAt.x, L0.npcAt.z), L0.npcAt.z); rig.root.rotation.y = at.face; g.scene.add(rig.root);
    L0.props = { grp, ring, ringMat, rg, own: own || [], pql }; L0.rig = rig; L0.st = { moving: false, talk: false };
    g.speakers && (g.speakers[L0.key] = rig);
  };
  const unbuild = (L0) => {
    if (!L0.rig) return;
    L0.rig.root.removeFromParent(); L0.rig = null;
    L0.props.grp.removeFromParent(); L0.props.ringMat.dispose(); L0.props.rg.dispose(); for (const o of L0.props.own) o.dispose?.(); L0.props.pql?.dispose(); L0.props = null;
    if (g.speakers) delete g.speakers[L0.key];
  };
  let tick = 0;
  return {
    list: out,
    update(dt) {
      const p = g.player?.pos; if (!p) return;
      if ((tick -= dt) <= 0) {
        tick = .5;
        for (const L0 of out) {
          if (!L0.at) { const P = PLACES[L0.d.near]; if (P && P.x != null && !g.mapPins?.has('dg_' + L0.d.id)) (g.mapPins ||= new Map()).set('dg_' + L0.d.id, { x: P.x, z: P.z, kind: 'cave', name: L0.d.name, sub: { he: `מבוך · רמות ${L0.d.lv.min}-${L0.d.lv.max}`, en: `Dungeon · levels ${L0.d.lv.min}-${L0.d.lv.max}`, es: `Mazmorra · niveles ${L0.d.lv.min}-${L0.d.lv.max}` } }); // (marked from the start near its village; the exact mouth replaces it once built)
           if (!P || Math.hypot(P.x - p.x, P.z - p.z) > 400 || !place(L0)) continue; }
          const dd = Math.hypot(L0.at.x - p.x, L0.at.z - p.z), want = dd < 180 && !g.world.realm;
          if (want && !L0.rig) build(L0); else if (L0.rig && (!want || dd > 240)) unbuild(L0);
        }
      }
      for (const L0 of out) {
        if (!L0.rig) continue;
        const r = L0.rig.root, dd = Math.hypot(p.x - L0.npcAt.x, p.z - L0.npcAt.z);
        const want = dd < 7 ? Math.atan2(p.x - L0.npcAt.x, p.z - L0.npcAt.z) : L0.at.face;
        let da = want - r.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); r.rotation.y += da * Math.min(1, dt * 3);
        L0.st.talk = !!g._dgWin; animateRig(L0.rig, dt, L0.st);
        L0.props.ringMat.opacity = .2 + .12 * Math.sin((g.time || 0) * 2);
        EXT[L0.d.id]?.lobbyTick?.(L0, dt); L0.props.pql?.tick(dt);
      }
    },
    // the lobby's gathering circle in world space (rules.js entryCheck `at`)
    circleOf(L0) { if (!L0.at) return null; const a = L0.at.face; return { x: L0.at.x + Math.sin(a) * 4, z: L0.at.z + Math.cos(a) * 4, r: DG.lobbyR }; },
    byId: (id) => out.find((L0) => L0.d.id === id) || null,
    dispose() { for (const L0 of out) { unbuild(L0); if (L0.it) g.removeInteract(L0.it); g.mapPins?.delete('dg_' + L0.d.id); } },
  };
}
