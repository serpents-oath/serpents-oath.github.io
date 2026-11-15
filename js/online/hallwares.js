// BETA ONLINE, village175 (Roy 14.11: "every job town needs a weapon shop and a clothes shop. Weapons from level 10 to level 40.
// Clothes from level 10 to level 40. Not everything has to be a perfect set, but it can be. And of course a skills shop and a
// POTIONS shop of their own in the MASTERS' villages too."). ONLINE ONLY: jobplaces.js and jobshops.js call it; the campaign never
// imports this file, so its shops, its catalog and its people are exactly as they were.
//   the four vendors of a master's village  weapons: the hall's outfitter (Lykos, Teucer, Sinon, Telchis: jobshops.js outfitter, his
//                                           own list as before, plus the shelf below); skills: the hall's trainer (as before); and
//                                           two new people each: a clothier (role job_clothier) and a potion seller (job_potions)
//   weaponShelf(job)  the job's weapons and off hands at item level 10, 15 ... 40: per level and kind the newest identity whose
//                     window holds that level (the job's own set first, then its named pieces, then the catalog's sets for the warrior)
//   clothShelf(job)   helmet, body armour and boots at 10, 15 ... 40 (the job's own set where it has one at that level, else the
//                     catalog's: Hide of the Hunt, Cyclopean Stone, Argive Bronze) and the back slot's capes / small wings: a whole
//                     set can be bought at every one of those levels, a mixed one too
//   potionShelf       the draughts of her level, as a temple sells them (shops.js priest: potions.js price and stockFor; potions178: no gate)
//   two new sets      (the catalog had no rogue's or mage's clothes under level 40 / 45) registered online only, in the way
//                     rogue_gear.js and mage_items.js register theirs: set_cutpurse (rogue, 10-39: the hunt's leather cut in a
//                     harbour thief's browns) and set_acolyte (mage, 10-44: the Styx's robe cut in a novice's dusk blue); armour
//                     only (helmet, body, boots), each with a passive of an existing kind at a low set's strength
//   map pins          each vendor of a village on both maps (g.mapPins: the town trades' own icons; skills a book, potions a flask)
import { L } from '../text.js';
import * as T from '../terrain.js';
import { SETS, SET_BY, SET_PASSIVES, BASES, BASE_IDS, CATS, makeId, resolve, parseId } from '../catalog.js';
import { KIT, ITEMS, iconFor } from '../weapons.js';
import { price as potionCost, stockFor as potionStock, serverKnows as potionsKnown } from '../potions.js';
import { makeArmourer, makeAlchemist, makeTemplePriest, makeTrader } from '../cast.js';
import { PEOPLE, recolor } from './jobcast.js';
import { NAMED_BY, JOB_OF_CAT } from './jobarms.js';
import { STYLE_JOB } from './jobs.js';

export const SHELF_LEVELS = [10, 15, 20, 25, 30, 35, 40];
const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
const lvLine = (n) => L(`החל מרמה ${n}`, `From level ${n}`, `Desde el nivel ${n}`);

// ------------------------------------------------------------------------------------------- the two new sets
const NEW_SETS = {
  cutpurse: {
    job: 'rogue', lvl: 10, max: 39, from: 'hunt', motif: 'hide',
    name: L('עורות הכייס', 'Leathers of the Cutpurse', 'Cueros del ratero'),
    theme: L('עור חום ודהוי של כייסי הנמל, תפרים כפולים ורצועות שלא משמיעות קול.', 'The faded brown leather of the harbour cutpurses, double stitching and straps that make no sound.', 'El cuero pardo y gastado de los rateros del puerto, costuras dobles y correas que no hacen ruido.'),
    mat: L('עור דהוי ובד אפור', 'faded leather and grey cloth', 'cuero gastado y tela gris'),
    pal: { m: '#5e4a3a', mL: '#8a7258', mD: '#33281f', a: '#a8a8b0', aL: '#e0e0e8', c: '#4a4650', l: '#241c16', g: '#d8c08a' }, trail: ['#e0e0e8', '#5e4a3a'],
    prof: { power: 1, atkSpeed: 1.15, crit: 1.25, defense: .7 }, tilt: { crit: 1.03 },
    pieces: { helmet: L('ברדס הכייס', "Cutpurse's Hood", 'Capucha del ratero'), body: L('אפודת הכייס', "Cutpurse's Jerkin", 'Jubón del ratero'), boots: L('נעלי הכייס הרכות', "Cutpurse's Soft Boots", 'Botas blandas del ratero') },
    // the hunt's own kind (Huntress' Mark): the first hit marks the prey, crits on it are surer and harder
    passive: { name: L('יד קלה', 'Light Fingers', 'Dedos ligeros'), kind: 'mark', v: { crit: [.02, .03, .04, .05], cdmg: [.05, .07, .09, .12] }, icd: 0 },
  },
  acolyte: {
    job: 'mage', lvl: 10, max: 44, from: 'styx', motif: 'mist',
    name: L('בגדי החניך', 'Garb of the Acolyte', 'Atuendo del acólito'),
    theme: L('צמר כחול־אפור של חניכי פרשת הדרכים, רקום בחוט כסף דק, וריח של קטורת שלא יוצא ממנו.', 'Blue-grey wool of the crossroads acolytes, stitched with fine silver thread, and a smell of incense that never leaves it.', 'Lana gris azulada de los acólitos de la encrucijada, bordada con hilo de plata fino, y un olor a incienso que nunca se va.'),
    mat: L('צמר כחול וחוט כסף', 'blue wool and silver thread', 'lana azul e hilo de plata'),
    pal: { m: '#3a4462', mL: '#6a76a0', mD: '#1e2236', a: '#c8ccd8', aL: '#f0f2fa', c: '#2e3450', l: '#1a1c28', g: '#a8c0ff' }, trail: ['#f0f2fa', '#3a4462'],
    prof: { power: 1.1, atkSpeed: .9, crit: 1.05, defense: .6 }, tilt: { power: 1.02 },
    pieces: { helmet: L('ברדס החניך', "Acolyte's Hood", 'Capucha del acólito'), body: L('גלימת החניך', "Acolyte's Robe", 'Túnica del acólito'), boots: L('סנדלי החניך', "Acolyte's Sandals", 'Sandalias del acólito') },
    // Athena's kind (Strategist's Insight), small: mana back on each hit, now and then a little off every cooldown
    passive: { name: L('נשימת הקטורת', 'Incense Breath', 'Aliento de incienso'), kind: 'insight', v: { mana: [1, 1, 2, 2], chance: [.08, .1, .12, .15], shave: [.2, .25, .3, .35] }, icd: 2 },
  },
};
const pc = (v) => `${+(v * 100).toFixed(1)}%`;
const PASSIVE_TEXT = {
  mark: (s, v) => L(`המכה הראשונה מסמנת את הטרף ל־6 ש׳: נגדו ${pc(v.crit[s])} יותר סיכוי לקטלנית, וקטלניות חזקות ב־${pc(v.cdmg[s])}.`, `Your first hit marks the prey for 6s: +${pc(v.crit[s])} crit chance against it, and crits deal ${pc(v.cdmg[s])} more.`, `Tu primer golpe marca a la presa 6 s: +${pc(v.crit[s])} de probabilidad de crítico contra ella, y los críticos hacen ${pc(v.cdmg[s])} más.`),
  insight: (s, v) => L(`כל מכה משיבה ${v.mana[s]} מאנה, ו־${pc(v.chance[s])} סיכוי (פעם ב־2 ש׳) לקצר ${v.shave[s]} ש׳ מכל זמני ההמתנה.`, `Each hit restores ${v.mana[s]} mana, and ${pc(v.chance[s])} chance (once every 2s) to take ${v.shave[s]}s off every cooldown.`, `Cada golpe devuelve ${v.mana[s]} de maná, y un ${pc(v.chance[s])} de probabilidad (una vez cada 2 s) de quitar ${v.shave[s]} s a cada enfriamiento.`),
};
const PIECE_LINE = { helmet: (x) => L(`כיסוי ראש של ${x.he}.`, `A head piece of ${x.en}.`, `Una pieza para la cabeza de ${x.es}.`), body: (x) => L(`בגד גוף של ${x.he}, מהכתפיים ועד הברכיים.`, `Body wear of ${x.en}, from shoulders to knees.`, `Ropa de ${x.es}, de los hombros a las rodillas.`), boots: (x) => L(`נעליים של ${x.he}.`, `Footwear of ${x.en}.`, `Calzado de ${x.es}.`) };
const FAM = { hunt: { m: 'leather', mL: 'fur', mD: 'leather', c: 'fur' } };
let registered = false;
export function registerHallSets() {
  if (registered) return; registered = true;
  for (const [sid, D] of Object.entries(NEW_SETS)) {
    if (SET_BY[sid]) continue;
    const S = { id: sid, lvl: D.lvl, name: D.name, family: null, motif: D.motif, job: D.job, theme: D.theme, mat: D.mat, pal: D.pal, trail: D.trail, prof: D.prof, tilt: D.tilt };
    SETS.push(S); S.index = SETS.length - 1; SET_BY[sid] = S;
    SET_PASSIVES[sid] = { name: D.passive.name, kind: D.passive.kind, v: D.passive.v, icd: D.passive.icd, text: PASSIVE_TEXT[D.passive.kind] };
    for (const [cat, name] of Object.entries(D.pieces)) {
      const id = `set_${sid}_${cat}`; if (BASES[id] || !CATS[cat]) continue;
      BASES[id] = { id, kind: 'set', setId: sid, cat, lvl: D.lvl, max: D.max, family: null, name, desc: L(`${D.theme.he} ${PIECE_LINE[cat](D.mat).he}`, `${D.theme.en} ${PIECE_LINE[cat](D.mat).en}`, `${D.theme.es} ${PIECE_LINE[cat](D.mat).es}`), quality: 1, tilt: D.tilt, job: D.job, noRoll: true }; // (noRoll: the clothiers' alone, never a drop: the drop tables stay as they were)
      BASE_IDS.push(id);
    }
    // the looks: a set of the same feel cut in these colours (gear_armor.js ARM_KITS, as archer.js dresses the Scythians)
    try {
      const A = KIT.ARM_KITS?.[D.from];
      if (A) for (const cat of ['helmet', 'body', 'boots']) {
        const id = `set_${sid}_${cat}`, kit = () => A(D.pal);
        KIT.GEAR_BUILD[id] = cat === 'helmet' ? (h) => kit().helmet(h) : cat === 'body' ? (tt, b) => kit().body(tt, b) : (tt, b) => kit().boots(tt, b);
        KIT.PXACC[id] = D.pal.a;
        const fam = FAM[D.from]; if (fam && KIT.PXFAM) KIT.PXFAM[id] = Object.fromEntries(Object.entries(fam).map(([k, v]) => [D.pal[k], v]));
      }
    } catch (e) { console.warn('hallwares set looks', e); }
    for (const cat of Object.keys(D.pieces)) { try { resolve(`set_${sid}_${cat}`); } catch { /* registered on first use */ } }
  }
}
export const HALL_SETS = Object.keys(NEW_SETS);
export const isHallSetId = (id) => { const s = typeof id === 'string' && id.startsWith('set_') ? parseId(id)?.def?.setId : null; return !!s && s in NEW_SETS; };

// ------------------------------------------------------------------------------------------- the shelves
const jobOfBase = (d) => d.job || JOB_OF_CAT[d.cat] || STYLE_JOB[CATS[d.cat]?.style] || 'warrior';
const JOB_WEAPONS = { warrior: ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'shield'], archer: ['bow', 'greatbow'], rogue: ['dagger', 'charm'], mage: ['wand', 'staff', 'focus'] };
// may this base be on a shelf at all (no reward of the Oath of the Gods, no retired pair, no signature, no staff piece, no arrows:
// the quivers are Teucer's own trade, jobshops.js)
const sellable = (d) => !!d && !d.retired && !d.signature && !d.staffOnly && d.cat !== 'arrows' && !(d.noRoll && !NAMED_BY[d.spec]?.solo && !(d.setId in NEW_SETS));
const ARMOUR = new Set(['helmet', 'body', 'boots', 'wings']); // (anyone's: only another job's own set is kept off a shelf)
// per kind, the newest identity of the job whose window holds L: the job's own set first, then the rest
function pick(cat, L0, job, kinds = null) {
  let best = null, rank = -1;
  for (const b of BASE_IDS) {
    const d = BASES[b]; if (d.cat !== cat || d.lvl > L0 || d.max < L0 || !sellable(d) || (kinds && !kinds.includes(d.kind))) continue;
    if (!ARMOUR.has(cat) && jobOfBase(d) !== job) continue;
    if (d.job && d.job !== job) continue;
    const r = (d.kind === 'set' && d.job === job ? 2000 : 0) + d.lvl * 2 + (d.kind === 'set' ? 1 : 0);
    if (r > rank) { rank = r; best = d; }
  }
  return best;
}
export function weaponShelf(job) {
  const out = [];
  for (const L0 of SHELF_LEVELS) for (const cat of JOB_WEAPONS[job] || []) { const d = pick(cat, L0, job); if (d) out.push(makeId(d.id, L0, d.kind === 'set' ? 0 : d.grade | 0)); }
  return [...new Set(out.filter(Boolean))];
}
export function clothShelf(job) {
  const out = [];
  for (const L0 of SHELF_LEVELS) {
    for (const cat of ['helmet', 'body', 'boots']) { const d = pick(cat, L0, job, ['set']); if (d) out.push(makeId(d.id, L0, 0)); }
    const back = pick('wings', L0, job, ['cape', 'standalone']); if (back) out.push(makeId(back.id, L0, 0));
  }
  return [...new Set(out.filter(Boolean))];
}
export function potionShelf(H, lv) {
  const out = [];
  // potions178 (Roy 15.11): no level gate; the sizes of the seller's level (lv: her own, jobshops.js townLevel), the old twenty
  // only until the server knows the new ids (potions.js stockFor / serverKnows)
  for (const id of potionStock(lv, potionsKnown())) {
    out.push({ key: 'i:' + id, id, kind: 'item', name: ITEMS[id].name, desc: ITEMS[id].desc, icon: iconFor(id), rarity: 'common', price: [coin(potionCost(id, lv))] }); // (no min, no note: no level on a draught's row)
  }
  return out;
}

// ------------------------------------------------------------------------------------------- the new people
const CLOTH = { warrior: '#9e1b1b', archer: '#3f6b3a', rogue: '#5b3a5e', mage: '#3a4462' };
export const VENDORS = {
  // the Plain of Marathon
  melanippe: { n: L('מלניפה, אורגת השריון', 'Melanippe, Armour-Weaver', 'Melanipe, tejedora de armaduras'), c: '#e0a08a', role: 'job_clothier', job: 'warrior', make: () => recolor(makeArmourer(14, CLOTH.warrior), [['#b42a2a', CLOTH.warrior]]), at: [-6, 9] },
  machaon: { n: L('מכאון, רופא השדה', 'Machaon, Field Surgeon', 'Macaón, cirujano de campaña'), c: '#f0c8a0', role: 'job_potions', job: 'warrior', make: () => makeAlchemist(15, '#9e1b1b'), at: [6, 9] },
  // Artemis' Grove
  kyrene: { n: L('קירנה, בורסקית החורשה', 'Kyrene, Tanner of the Grove', 'Cirene, curtidora del bosque'), c: '#c8d8a0', role: 'job_clothier', job: 'archer', make: () => recolor(makeArmourer(16, CLOTH.archer), [['#b42a2a', CLOTH.archer]]), at: [-7, 6] },
  melampus: { n: L('מלמפוס, כורת השורשים', 'Melampus, Root-Cutter', 'Melampo, cortador de raíces'), c: '#a8e0a0', role: 'job_potions', job: 'archer', make: () => makeAlchemist(17, '#3f6b3a'), at: [7, 6] },
  // the Den of Autolycus
  myrrhine: { n: L('מירינה, החייטת השקטה', 'Myrrhine, the Quiet Tailor', 'Mirrina, la sastra silenciosa'), c: '#c8a8d8', role: 'job_clothier', job: 'rogue', make: () => recolor(makeTrader(18, CLOTH.rogue), [['#e8b040', CLOTH.rogue]]), at: [-5, -3] },
  nyctimene: { n: L('ניקטימנה, מבשלת הלילה', 'Nyctimene, the Night Brewer', 'Nictímene, la destiladora nocturna'), c: '#b89ae8', role: 'job_potions', job: 'rogue', make: () => makeTemplePriest(19, '#5b3a5e'), at: [5, -3] },
  // the Temple of Hecate at the Crossroads
  philyra: { n: L('פילירה, אורגת הגלימות', 'Philyra, Weaver of Robes', 'Fílira, tejedora de túnicas'), c: '#a8b8f0', role: 'job_clothier', job: 'mage', make: () => recolor(makeArmourer(20, CLOTH.mage), [['#b42a2a', CLOTH.mage]]), at: [-4, 9] },
  perimede: { n: L('פרימדה, מוכרת השיקויים', 'Perimede, Potion-Seller', 'Perimede, vendedora de pociones'), c: '#d8a8f0', role: 'job_potions', job: 'mage', make: () => makeAlchemist(21, '#a66bff'), at: [4, 9] },
};
const HALL_OF_JOB = { warrior: 'marathon', archer: 'grove', rogue: 'den', mage: 'hecate' };
export const VENDOR_TITLE = {
  job_clothier: {
    marathon: L('הנול של מלניפה: שריון ובגדים, רמות 10-40', "Melanippe's loom: armour and clothes, levels 10-40", 'El telar de Melanipe: armaduras y ropa, niveles 10-40'),
    grove: L('הבורסקאות של קירנה: עור ובגדים, רמות 10-40', "Kyrene's tannery: leathers and clothes, levels 10-40", 'La curtiduría de Cirene: cueros y ropa, niveles 10-40'),
    den: L('המדפים של מירינה: בגדים שקטים, רמות 10-40', "Myrrhine's shelves: quiet clothes, levels 10-40", 'Los estantes de Mirrina: ropa silenciosa, niveles 10-40'),
    hecate: L('הנול של פילירה: גלימות ובגדים, רמות 10-40', "Philyra's loom: robes and clothes, levels 10-40", 'El telar de Fílira: túnicas y ropa, niveles 10-40'),
  },
  job_potions: {
    marathon: L('האוהל של מכאון: שיקויים', "Machaon's tent: potions", 'La tienda de Macaón: pociones'),
    grove: L('השורשים של מלמפוס: שיקויים', "Melampus' roots: potions", 'Las raíces de Melampo: pociones'),
    den: L('הקלחת של ניקטימנה: שיקויים', "Nyctimene's cauldron: potions", 'El caldero de Nictímene: pociones'),
    hecate: L('המדף של פרימדה: שיקויים', "Perimede's shelf: potions", 'El estante de Perimede: pociones'),
  },
};
export const VENDOR_INTRO = {
  melanippe: L('האמזונות לא נלחמות בסמרטוטים. בחרי בגד שיחזיק מכה.', 'Amazons do not fight in rags. Choose something that takes a blow.', 'Las amazonas no luchan con harapos. Elige algo que aguante un golpe.'),
  machaon: L('תפרתי יותר פצעים ממה שאת ספרת. קחי משהו לדרך.', 'I have stitched more wounds than you have counted. Take something for the road.', 'He cosido más heridas de las que has contado. Llévate algo para el camino.'),
  kyrene: L('עור טוב שותק ביער. עור רע מבריח את הצבי.', 'Good leather is silent in the forest. Bad leather scares off the deer.', 'El buen cuero calla en el bosque. El malo espanta al ciervo.'),
  melampus: L('כל שורש כאן נאסף לפני הזריחה. זה מה שעושה את ההבדל.', 'Every root here was gathered before sunrise. That is what makes the difference.', 'Cada raíz de aquí se recogió antes del alba. Eso marca la diferencia.'),
  myrrhine: L('תפרים שלא נשמעים, כיסים שלא רואים. מה תרצי?', 'Seams nobody hears, pockets nobody sees. What will it be?', 'Costuras que nadie oye, bolsillos que nadie ve. ¿Qué va a ser?'),
  nyctimene: L('בושל בחושך, נמכר בחושך. עובד גם באור.', 'Brewed in the dark, sold in the dark. Works in daylight too.', 'Destilado a oscuras, vendido a oscuras. También funciona de día.'),
  philyra: L('גלימה טובה נושאת את הכישוף איתך. גלימה רעה נתפסת באש.', 'A good robe carries the spell with you. A bad one catches fire.', 'Una buena túnica lleva el hechizo contigo. Una mala se prende fuego.'),
  perimede: L('קירקה לימדה אותי את הראשון. את השאר למדתי לבד.', 'Circe taught me the first one. The rest I learned alone.', 'Circe me enseñó la primera. Las demás las aprendí sola.'),
};
// jobplaces.js, before the halls' people are made: the new people into PEOPLE and each hall's people (where they stand in the
// old hall, ?mastervil=0; the villages place them themselves, mastervil.js CONCEPTS people)
export function addHallVendors(HALLS) {
  for (const [key, V] of Object.entries(VENDORS)) {
    if (!PEOPLE[key]) PEOPLE[key] = { n: V.n, c: V.c, role: V.role, job: V.job, make: V.make };
    const h = HALLS[HALL_OF_JOB[V.job]]; if (h && !h.people[key]) h.people[key] = V.at;
  }
}
export const isHallVendorRole = (r) => r === 'job_clothier' || r === 'job_potions';

// ------------------------------------------------------------------------------------------- the map pins
// every vendor of a master's village (the two new ones, the outfitter and the trainer) on both maps, once the hall is on the map
// (the den only once it is known: jobplaces.js showDen); checked twice a second (cheap: 16 people), the map redrawn only on a change
const PIN_KIND = { job_outfitter: 'weaponsmith', job_clothier: 'armourer', job_trainer: 'skills', job_potions: 'potions' };
export function hallPins(g, P, HALLS) {
  let acc = 1;
  const sync = () => {
    const pins = (g.mapPins ||= new Map()); let changed = false;
    for (const p of P.list) {
      const kind = PIN_KIND[p.def?.role]; if (!kind || !p.hall) continue;
      const id = 'hallshop_' + p.key, show = !!T.PLACES[p.hall.id] && p.on();
      const was = pins.get(id);
      if (!show) { if (was) { pins.delete(id); changed = true; } continue; }
      if (was && was.x === p.x && was.z === p.z) continue;
      pins.set(id, { x: p.x, z: p.z, kind, name: p.def.n, sub: p.shop?.shopTitle || null }); changed = true;
    }
    if (changed) g.map?.refresh?.();
  };
  g.updaters.push({ fn: (dt) => { if ((acc += dt) < .5) return; acc = 0; sync(); } });
  return sync;
}
