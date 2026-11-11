// BETA ONLINE (Roy 11.11, branch jobs84): "Keep the masters' villages, they look great. Instead of the masters being in their own
// place, put each master inside an impressive house in their village. The house can be entered, and inside it is its own map
// (interior), nothing more." Since then the master's own map is the hall inside their house (masterhouse.js: the house in the
// village, its door, the hall inside with only the master in it); the outdoor maps below (the arena, the range, the den in its
// cliffs) are gone; the mage keeps Hecate's temple (already a building of his own with its own interior). What follows is the
// round-4 history of this module:
// (Roy 06.11, round 4; live in every online game since 07.11, mastervil.js): "Every master needs an area of their own inside their village that looks like
// where they are now. The battle arena, for example, should be a map of its own." Each job master keeps a map of their own,
// entered from their village (mastervil.js: the gate, or the wizard's temple door) the way the game enters its other maps
// (interiors.js: the fade, the teleport, the realm, the way back out to the same spot):
//   warrior   Hippolyta (key kallimachos): the Plain of Marathon's hall (jobplaces.js buildHall: the Soros, the training ring, the camp, the
//             altar of Ares, the field of broken spears) built again in the middle of a sand arena of its own, tiers of stone
//             all round with a crowd on them, banners, braziers
//   archer    Atalanta: Artemis' grove (the great tree and her platform, the targets, the gourds, Teucer's shed, the deer) in a
//             forest of its own, a long range of targets along one side, Artemis' statues at its gate
//   rogue     Autolycus: the den (the pit, the olive press on the rim, the loot, the dice) down in a ring of dark cliffs, at
//             dusk, violet torches
//   mage      Damnameneus (key circe): Hecate's temple inside (interiors.js temple, mastervil.js keeper): his own map already
// The master stands where they stand today in the hall (HALLS[...].people), is made by PEOPLE[key].make() (a new look slots
// in), turns to V and talks the hall's own talk (People.talk). Leaving: the gate behind V (walk back out, or use it) returns
// her to the village's entrance.
// masterArena(key) (the job-4 duel against the master, jobs/masterboss.js through mastervil.js duelArena): the map's id, its arena centre and bounds, in
// that map's own coordinates. g.masterAreas.enter(key, from) takes V in (mastervil.js's gates call it).
import { t } from '../i18n.js';
import { L } from '../text.js';
import { audio } from '../audio.js';
import { PEOPLE, shiftHue } from './jobcast.js';
import { HALLS } from './jobplaces.js';
import { buildHouse, HOUSE } from './masterhouse.js';

// each master's map: the hall inside their house (Roy 11.11); arenaR: the most open floor their duel had in the old map (the
// house's own floor is HOUSE.open round HOUSE.centre, so the duel takes the smaller)
export const AREAS = {
  kallimachos: { hall: 'marathon', job: 'warrior', name: L('ביתה של היפוליטה', 'The House of Hippolyta', 'La casa de Hipólita'), sub: L('היפוליטה מחכה בפנים', 'Hippolyta waits inside', 'Hipólita espera dentro'), arenaR: 8 },
  atalanta: { hall: 'grove', job: 'archer', name: L('ביתה של אטלנטה', 'The House of Atalanta', 'La casa de Atalanta'), sub: L('אטלנטה מחכה בפנים', 'Atalanta waits inside', 'Atalanta espera dentro'), arenaR: 15 },
  autolycus: { hall: 'den', job: 'rogue', name: L('ביתו של אוטוליקוס', 'The House of Autolycus', 'La casa de Autólico'), sub: L('אוטוליקוס מחכה בפנים', 'Autolycus waits inside', 'Autólico espera dentro'), arenaR: 12.5 },
  circe: { hall: 'hecate', job: 'mage', temple: true, map: 'interior:temple:mastervil_circe_hecate' },
};
const mapId = (key) => AREAS[key].map || 'masterhouse:' + AREAS[key].hall;
// masterArena(key): what a fight against the master needs to know of the master's map (that map's own coordinates)
//   { key, job, map (realm id), kind ('house' | 'temple'), centre {x, z}, radius (the open floor round the centre),
//     bounds {minX, maxX, minZ, maxZ} (the walkable box), arrive {x, z} (where V comes in), master {x, z} (where they stand) }
export function masterArena(key) {
  const A = AREAS[key]; if (!A) return null;
  if (A.temple) return { key, job: A.job, map: A.map, kind: 'temple', centre: { x: 0, z: -1 }, radius: 6.5, bounds: { minX: -7.3, maxX: 7.3, minZ: -17.7, maxZ: 15.6 }, arrive: { x: 0, z: 13.5 }, master: { x: 0, z: -4.6 } };
  const H = HOUSE;
  return { key, job: A.job, map: mapId(key), kind: 'house', centre: { ...H.centre }, radius: Math.min(A.arenaR, H.open), bounds: { minX: -H.hw + .2, maxX: H.hw - .2, minZ: H.back + .3, maxZ: H.door - .4 }, arrive: { ...H.arrive }, master: { ...H.master } };
}

// the hall's talk with the master standing here: the hall NPC has no rig of its own while it is hidden, so what the talk does
// to the rig (Autolycus' colours shifting: def.shifts) is done to this one
export function talkHere(P, p, rig) {
  const def = p.def; if (def.shifts) { p.def = { ...def, shifts: false }; if (rig) shiftHue(rig, .07); }
  return P.talk(p).finally(() => { p.def = def; });
}
// ------------------------------------------------------------------------------------------- the house inside (a realm)
// Roy 11.11: the master's own map is the hall inside their house (masterhouse.js buildHouse): only the master in it, talking the
// hall's own talk; the way out is the door (walk out, or use it), back to the house's porch in the village
function buildArea(g, I, def) {
  const key = def.key, A = AREAS[key], h = HALLS[A.hall], P = g.jobPlaces?.people, master = () => P?.list.find((q) => q.key === key && q.hall === h), n = PEOPLE[key].n;
  return buildHouse(g, I, {
    key, job: A.job, mapId: mapId(key), music: 'lm_' + h.id, make: () => PEOPLE[key].make(),
    talkLabel: () => t(L(`לדבר עם ${n.he}`, `Talk to ${n.en}`, `Hablar con ${n.es || n.en}`)), leaveLabel: L('לצאת לכפר', 'Out to the village', 'Salir a la aldea'),
    canTalk: () => !master()?.busy, talk: (rig) => { audio.sfxPlay?.('ui'); const p = master(); if (p) talkHere(P, p, rig); },
  });
}

// ------------------------------------------------------------------------------------------- the hook
// mastervil.js: g.masterAreas.enter(key, from {x, z, face}) takes V into that master's house (from: where she comes back out,
// in front of its door); the mage's goes through his temple door (mastervil.js), so enter('circe') answers false
export function installMasterAreas(g) {
  if (g.masterAreas) return g.masterAreas;
  g.masterAreas = {
    arena: masterArena, areas: AREAS,
    enter(key, from) {
      const A = AREAS[key]; if (!A || A.temple || !g.interiors) return Promise.resolve(false);
      return g.interiors.enter('area', { id: 'masterhouse_' + key, key, x: from.x, z: from.z, face: from.face, name: A.name, sub: A.sub, build: buildArea });
    },
  };
  return g.masterAreas;
}
