// WEAPONS 200, batch w3b (registry.js batches(): the warrior's two-handed swords, levels 140-280, the second 12 of 25). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"), on the warrior family's helpers (models/w1b.js). The category
// wins: an "axe" package on a greatsword keeps the axe's mass in a sword's outline. Level 140 ornate, 160-230 mythic (crowns, eclipses,
// lit runes), 240-280 divine: great wings, sunbursts, haloes and a lit edge or core.
import { ACC, MAT } from '../kit.js';
import { mp, wsword } from './w1b.js';

export const BATCH = 'w3b';
const G2 = [-.34, .2, .034]; // (the greatsword's grip, named where a detail reads it)

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0050': { he: 'גזירת שקיעת השמש', es: 'Escisión del Ocaso' },
  'WPN-0052': { he: 'משפט הקיקלופ', es: 'Juicio del Cíclope' },
  'WPN-0053': { he: 'לוויתן הכוכבים', es: 'Leviatán Astral' },
  'WPN-0055': { he: 'אסון הסטיקס', es: 'Cataclismo Estigio' },
  'WPN-0056': { he: 'עונש האולימפוס', es: 'Castigo Olímpico' },
  'WPN-0057': { he: 'מבקע עולם המראה', es: 'Hendedor del Mundo Espejo' },
  'WPN-0059': { he: 'נפילת הריק המוזהב', es: 'Caída del Vacío Dorado' },
  'WPN-0060': { he: 'הוצאה להורג בכוכב הלילה', es: 'Ejecución de la Estrella Nocturna' },
  'WPN-0061': { he: 'קורע התוהו', es: 'Desgarracaos' },
  'WPN-0062': { he: 'אולטימטום מביא השחר', es: 'Ultimátum del Alba' },
  'WPN-0063': { he: 'שובר מלכי האתר', es: 'Quiebrarreyes del Éter' },
  'WPN-0064': { he: 'החרב האחרונה של האולימפוס', es: 'La Última Espada del Olimpo' },
};

export const SPECS = {
  // "crescent double-bit axe" -> an arcing greatsword over a crescent guard; nemesis red crystal; one asymmetric glowing eye; amber (ornate)
  'WPN-0050': { kind: 'sword2', blade: 'crescent', L: 1.14, w: .072, guard: 'wx_crescentGuard', gw: .22, pommel: 'shard', fuller: false,
    pal: mp('#ffc8c0', '#a01a2a', '#600a18', '#3a1014', '#ff8a6a', '#2a0a0c', '#140406'), acc: ACC.amber, x: [['eye']] },
  // greatsword with hollow center; mythic pale-gold alloy; laurel fire micro-engraving; cyan (mythic: a laurel guard, a lion pommel)
  'WPN-0052': { kind: 'sword2', blade: 'wx_hollow', L: 1.2, w: .082, guard: 'wx_laurel', gw: .18, pommel: 'wx_lion', fuller: false,
    pal: mp('#fff8e0', '#f0dca0', '#c8a860', '#d8b860', '#fff4c8', '#2a3a5a', '#141e30'), acc: ACC.cyan, x: [['hollow', 1], ['laurelfire'], ['motes', 4]] },
  // split-blade cleaver; diamond-edged celestial steel; split mirror facets (a lit mirror inset, glints); green (mythic: a crown guard, a forked end)
  'WPN-0053': { kind: 'sword2', blade: 'cleaver', tip: 'trident', L: 1.22, w: .068, guard: 'wx_crown', gw: .16, pommel: 'wx_prism', fuller: false,
    pal: mp('#ffffff', '#c8dcf0', '#88a8d0', '#6a8aa8', '#f0f8ff', '#14283a', '#0a1420'), acc: ACC.green, x: [['inset'], ['pins', 6], ['motes', 4]] },
  // oversized zweihander; void amberwood; suspended gold veins; violet (mythic: a ricasso and back-swept parrying hooks)
  'WPN-0055': { kind: 'sword2', blade: 'straight', L: 1.36, w: .058, ricasso: .12, guard: 'hornsBack', gw: .2, pommel: 'gem',
    pal: mp('#e8d0a0', '#3a2014', '#1a0c08', '#2a1408', '#8a5a2a', '#1a0a14', '#3a1a4a'), acc: ACC.violet, x: [['veins'], ['motes', 4]] },
  // "spiral-haft moon axe" -> a moon-hooked greatsword on a spiral-bound grip; nightfall starlight metal; star map pinholes; gold
  'WPN-0056': { kind: 'sword2', blade: 'wx_hookcres', L: 1.16, w: .072, guard: 'wx_eclipse', gw: .17, pommel: 'crescent', grip: G2, fuller: false,
    pal: mp('#d8e4ff', '#141a34', '#0a0e22', '#1a2040', '#e8d090', '#0a0e1a', '#e8c060'), acc: ACC.gold, det: ['knot'], x: [['pins', 12], ['motes', 4]] },
  // long execution kopis; chaos-veined adamas; a serpentine helix spine; black-gold (mythic: a spiked collar)
  'WPN-0057': { kind: 'sword2', blade: 'kopis', L: 1.26, w: .074, curve: .08, guard: 'wx_spikes', gw: .15, pommel: 'spike', fuller: false,
    pal: mp('#c8b8d8', '#2a1a2a', '#140a14', '#1a1418', '#e8b840', '#140a10', '#e8b840'), acc: ACC['black-gold'], x: [['helix'], ['crack']] },
  // "heavy hammer-axe" -> a heavy square-ended greatsword of glass; Aetherion star-forged glass; concentric god-runes; prismatic (lit core)
  'WPN-0059': { kind: 'sword2', blade: 'wx_execution', tip: 'blunt', L: 1.12, w: .086, guard: 'wx_crown', gw: .16, pommel: 'shard', fuller: false, coreGlow: true,
    pal: mp('#f0faff', '#9ad0ff', '#5a8ae0', '#c8d8f0', '#ffffff', '#1a2a5a', '#e8f4ff'), acc: ACC.prismatic, x: [['godrunes'], ['halo', .45, .22, 1]] },
  // blade-wing claymore; Olympian throne-metal; twin broad celestial wings; amber (divine: great wings, a halo, a lit edge)
  'WPN-0060': { kind: 'sword2', blade: 'wx_claymore', L: 1.26, w: .068, guard: 'wx_greatwings', gw: .22, pommel: 'wx_lion', fuller: false, edgeGlow: true,
    pal: mp('#fff8e8', '#f0d890', '#c89a3a', '#e8c060', '#fff4d0', '#5a2a14', '#2a1408'), acc: ACC.amber, x: [['halo', .06, .17, 1], ['motes', 5]] },
  // colossal leaf sword; river-forged bronze; terraced hammer marks; blue (divine: a sunburst guard, a halo, a lit core)
  'WPN-0061': { kind: 'sword2', blade: 'leaf', tip: 'trident', L: 1.3, w: .094, guard: 'wx_sun', gw: .26, pommel: 'column', fuller: false, coreGlow: true,
    pal: { ...MAT.bronze, fuller: '#6a4a1e' }, acc: ACC.blue, det: ['hammer'], x: [['runes', 4], ['sunhalo'], ['halo', .55, .2, 1], ['motes', 5]] },
  // "crescent double-bit axe" -> a spade-headed greatsword over a crescent guard in a sun halo; blue-patina copper; woven knotwork; cyan
  'WPN-0062': { kind: 'sword2', blade: 'wx_spade', L: 1.22, w: .07, guard: 'wx_crescentGuard', gw: .2, pommel: 'knot', grip: G2, fuller: false, edgeGlow: true,
    pal: { ...MAT.copperPatina }, acc: ACC.cyan, det: ['knot'], x: [['sunhalo'], ['motes', 5]] },
  // two-tone stepped longsword; blackened wrought iron; scarred chipped crossguard; green (divine: dark wings, a lit step)
  'WPN-0063': { kind: 'sword2', blade: 'wx_stepped', L: 1.32, w: .072, guard: 'chipped', gw: .2, pommel: 'disc', fuller: false, coreGlow: true,
    pal: { ...MAT.wroughtIron }, acc: ACC.green, x: [['stepped'], ['wings', 1.25], ['halo', .5, .2, 1], ['motes', 5]] },
  // greatsword with hollow center; ivory-wrapped meteoric iron; a carved tusk at the pommel; red (divine: great wings, a sun halo, all lit)
  'WPN-0064': { kind: 'sword2', blade: 'wx_hollow', L: 1.36, w: .09, guard: 'wx_greatwings', gw: .25, pommel: 'tusk', fuller: false, edgeGlow: true,
    pal: { ...MAT.meteoric }, acc: ACC.red, x: [['hollow', 1], ['sunhalo'], ['motes', 6]] },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => wsword(g, s)]));
