// THE FATEFORGE (Roy 19.11: "New system: there is the NPC that combines ITEMS, so it can be used to also combine these threads;
// everything else per the MD/JSON"). The game side, campaign and online alike: the 18 Fate Threads as items (fateforge_rules.js
// THREADS, their pictures fateforge_icons.js), what the forge may do with each piece she owns (its family from the catalog), the
// attempt and the thread recipes. The window is a tab of the alchemist's own (fusion.js: "Fusion" as before, "Fateforge" new).
//   campaign      the attempt is rolled here and the hero changed here (the save keeps the new id).
//   online        js/online/fateforge.js sets g.fateforge.remote: the SERVER checks, rolls, takes the thread, the fee and the
//                 slot and writes the new id into the saved world (rpc ff_attempt / ff_craft, migration
//                 20261227100000_fateforge.sql); the page then makes the same change to the hero it shows. A dev start with no
//                 character (?mode=online, no server) plays as the campaign.
// What an attempt changes on the hero (swapCopy, the server's private.ff_swap does the same): ONE copy of the item becomes the new
// id (a spare copy goes first; the one she wears is the one upgraded, so what she wears stays worn); nothing else.
import { ITEMS, EXTRA_ICONS, GEAR, itemOf } from './weapons.js';
import { parseId, resolve, isWeaponType } from './catalog.js';
import { FF_ICONS } from './fateforge_icons.js';
import * as R from './fateforge_rules.js';

export const FF_KIND = 'fate';
export { R as FF_RULES };

// ---- the threads become items (kind 'fate': stackable, tradeable, never a drop or a shop's: nothing rolls them yet, see the ledger)
let registered = false;
export function registerThreads() {
  if (registered) return; registered = true;
  for (const T of R.THREADS) {
    const tn = T.type ? R.TYPE_NAME[T.type] : null;
    const lv = T.min === T.max ? `+${T.min}` : `+${T.min}–+${T.max}`;
    const desc = tn
      ? { he: `לשדרוג ${lv} מסוג ${tn.he}, בכור הגורל של האלכימאי.`, en: `For a ${tn.en} upgrade to ${lv}, at the alchemist's Fateforge.`, es: `Para una mejora de ${tn.es} a ${lv}, en la Forja del Destino del alquimista.` }
      : { he: `חוט ניטרלי לשדרוג ${lv}: הסוג נבחר בכור הגורל של האלכימאי.`, en: `A neutral thread for an upgrade to ${lv}: the type is chosen at the alchemist's Fateforge.`, es: `Un hilo neutro para una mejora a ${lv}: el tipo se elige en la Forja del Destino del alquimista.` };
    if (!ITEMS[T.id]) ITEMS[T.id] = { id: T.id, kind: FF_KIND, color: '#e9d3a0', name: T.name, desc, stack: true, rarity: T.rarity, fate: true, tier: T.tier, ffType: T.type, design: T.design };
    if (FF_ICONS[T.id]) EXTRA_ICONS[T.id] = () => FF_ICONS[T.id];
  }
}
registerThreads();

// ---- what a piece is to the forge
let STATS_ON = false; // STR / DEX / INT / LUK exist only online (js/online/stats.js); the campaign has none, so no STATS there
export const setStatsEngine = (on) => { STATS_ON = !!on; };
// { family, types (the family's), defOk, statKey, st (ffState), def (the catalog base) } or null (not a catalog piece)
export function classify(id) {
  const P = parseId(id); if (!P) return null;
  const family = R.familyOfBase(P.def), st = R.ffState(id);
  const plain = itemOf(P.ff ? P.ff.core : id) || resolve(P.ff ? P.ff.core : id);
  const defOk = !!family && !isWeaponType(P.def.cat) && (plain?.bonus?.guard || 0) > 0;
  const statKey = STATS_ON && family && family !== 'weapon' ? R.JOB_PRIMARY[P.def.job] || null : null;
  return { family, types: R.typesOf(family), defOk, statKey, st, def: P.def, cat: P.def.cat };
}
export const copiesOf = (H, id) => (H?.copies ? H.copies(id) : 0);
// the checks for one attempt by this hero (the same order and codes as the server's)
export function checkFor(H, id, type) {
  const c = classify(id), st = c?.st || R.ffState(id), target = st.level + 1;
  const need = R.threadFor(target, type);
  return R.check({ owned: copiesOf(H, id) > 0, family: c?.family || null, defOk: c?.defOk, statKey: c?.statKey, st, type, thread: null,
    threadCount: need ? H.count(need) : 0, coins: H.count('drachma') });
}
// the pieces she owns, each once, the forge can work on (a family; a piece at +12 or out of slots still shows, greyed)
export function forgeList(H) {
  const ids = [...new Set([...(H.weapons || []), ...(H.gearOwned || [])])];
  return ids.map((id) => ({ id, c: classify(id) })).filter((x) => x.c?.family).map((x) => ({ ...x, def: itemOf(x.id), copies: copiesOf(H, x.id), worn: H.isWorn?.(x.id) }))
    .sort((a, b) => (b.worn - a.worn) || ((b.def?.ilvl || 0) - (a.def?.ilvl || 0)) || String(a.id).localeCompare(String(b.id)));
}

// ---- one copy of `from` becomes `to` (the server's private.ff_swap is the same rule)
export function swapCopy(H, from, to) {
  if (from === to) return;
  itemOf(to); // (registers it in WEAPONS / GEAR)
  const inW = H.weapons.includes(from);
  const slot = H.weapon === from && !H.bare ? 'weapon' : Object.keys(H.gear || {}).find((k) => H.gear[k] === from) || null;
  if ((H.spare[from] | 0) > 0) { H.spare[from]--; if (H.spare[from] <= 0) delete H.spare[from]; }
  else {
    H.weapons = H.weapons.filter((x) => x !== from); H.gearOwned = H.gearOwned.filter((x) => x !== from);
    H.newWeapons?.delete(from); H.newGear?.delete(from);
    if (H.stowedShield === from) H.stowedShield = to;
  }
  const list = inW ? H.weapons : H.gearOwned;
  if (list.includes(to)) H.spare[to] = (H.spare[to] | 0) + 1; else list.push(to);
  if (slot === 'weapon') H.weapon = to; else if (slot) H.gear[slot] = to;
  return slot;
}
// the thread recipe's change (the server's ff_craft is the same)
function craftLocal(H, rec, out) { H.takeItem(rec.from, rec.n); H.takeItem('drachma', rec.fee); H.addItem(out, 1); }

export class Fateforge {
  constructor(g) { this.g = g; this.remote = null; this.busy = false; }
  // -> { ok, code, success, from, to, target, type, need, fee, chance }
  async attempt(id, type) {
    const g = this.g, H = g.hero;
    if (this.busy) return { ok: false, code: 'FF_BUSY' };
    const c = checkFor(H, id, type);
    if (!c.ok) return c; // (spec 4: an invalid attempt takes nothing, and the server would refuse it the same way)
    this.busy = true;
    try {
      let r = this.remote ? await this.remote.attempt(id, type, c) : null, slot;
      if (!r || r.local) { // the campaign (and an online dev start with no character): rolled here
        const st = R.ffState(id), success = Math.random() < c.chance, to = R.nextBody(st, success, c.letter);
        H.takeItem(c.need, 1); H.takeItem('drachma', c.fee); slot = swapCopy(H, id, to);
        r = { ok: true, success, from: id, to, need: c.need, fee: c.fee };
      } else slot = r.slot; // (online: remote.attempt has made the server's change on the hero)
      if (!r?.ok) return r || { ok: false, code: 'UNEXPECTED' };
      this.after(slot);
      return { ...c, ...r };
    } finally { this.busy = false; }
  }
  async craft(recId, type) {
    const g = this.g, H = g.hero, rec = R.RECIPES.find((x) => x.id === recId), out = R.recipeOut(rec, type);
    if (!rec || !out) return { ok: false, code: 'FF_BAD_TYPE' };
    if (H.count(rec.from) < rec.n) return { ok: false, code: 'FF_NO_THREAD' };
    if (H.count('drachma') < rec.fee) return { ok: false, code: 'FF_NO_FEE' };
    if (this.busy) return { ok: false, code: 'FF_BUSY' };
    this.busy = true;
    try {
      let r = this.remote ? await this.remote.craft(rec, type, out) : null;
      if (!r || r.local) { craftLocal(H, rec, out); r = { ok: true, out }; }
      if (r?.ok) this.after(null);
      return r;
    } finally { this.busy = false; }
  }
  after(slot) {
    const g = this.g, H = g.hero;
    if (slot === 'weapon') g.player?.equip?.(H.weapon); else if (slot) g.player?.wearGear?.();
    H.clamp?.(); g.syncHud?.(true); g.autosave?.();
  }
}
export { craftLocal };

// ---- the words of the tab (fusion.js draws it)
const L3 = (he, en, es) => ({ he, en, es });
export const FFTX = {
  tab: L3('כור הגורל', 'Fateforge', 'Forja del Destino'), fusionTab: L3('איחוד', 'Fusion', 'Fusión'),
  intro: L3('חוטי הגורל משדרגים ציוד: כל ניסיון לוקח חוט, תשלום וחריץ אחד מ־13, גם כשהוא נכשל. כישלון לעולם לא שובר את הפריט ולא מוריד ממנו דבר.',
    'Fate Threads upgrade equipment: every attempt takes a thread, a fee and one of 13 slots, even when it fails. A failure never breaks the item or takes anything from it.',
    'Los Hilos del Destino mejoran el equipo: cada intento gasta un hilo, una tarifa y una de 13 ranuras, aunque falle. Un fallo nunca rompe el objeto ni le quita nada.'),
  empty: L3('אין לך ציוד שאפשר לשדרג.', 'You have no equipment the forge can upgrade.', 'No tienes equipo que la forja pueda mejorar.'),
  pick: L3('בחרי פריט', 'Pick an item', 'Elige un objeto'), type: L3('סוג השדרוג', 'Upgrade type', 'Tipo de mejora'),
  slots: L3('חריצים', 'Slots', 'Ranuras'), maxPot: L3('השיא האפשרי', 'Best possible', 'Máximo posible'), chance: L3('סיכוי', 'Chance', 'Probabilidad'),
  thread: L3('חוט', 'Thread', 'Hilo'), have: L3('יש לך', 'you have', 'tienes'), fee: L3('תשלום', 'Fee', 'Tarifa'),
  warn: L3('כישלון שורף חוט אחד וחריץ קבוע אחד. הפריט נשאר שלם.', 'FAILURE BURNS ONE THREAD AND ONE PERMANENT SLOT. YOUR ITEM REMAINS INTACT.', 'UN FALLO QUEMA UN HILO Y UNA RANURA PERMANENTE. TU OBJETO QUEDA INTACTO.'),
  last: L3('זה החריץ האחרון של הפריט.', 'This is the item\'s last slot.', 'Es la última ranura del objeto.'),
  go: L3('לשדרג', 'Upgrade', 'Mejorar'), again: L3('להמשיך', 'Continue', 'Continuar'),
  ok: L3('השדרוג הצליח!', 'The upgrade succeeded!', '¡La mejora tuvo éxito!'), fail: L3('השדרוג נכשל: החוט נשרף, הפריט שלם.', 'The upgrade failed: the thread burned, the item is intact.', 'La mejora falló: el hilo se quemó, el objeto está intacto.'),
  hist: L3('שדרוגים', 'Upgrades', 'Mejoras'), none: L3('עוד לא שודרג', 'Not upgraded yet', 'Aún sin mejorar'),
  done12: L3('הפריט ב־+12: השיא.', 'The item is +12: the maximum.', 'El objeto está en +12: el máximo.'),
  noSlots: L3('לא נשארו חריצים: הפריט נשאר כמו שהוא.', 'No slots left: the item stays as it is.', 'No quedan ranuras: el objeto se queda así.'),
  craft: L3('שזירת חוטים', 'Spin threads', 'Hilar hilos'), make: L3('לשזור', 'Spin', 'Hilar'), made: L3('נשזר', 'Spun', 'Hilado'),
  worn: L3('לבוש', 'worn', 'equipado'), statOf: L3('תכונה', 'attribute', 'atributo'),
  family: { weapon: L3('נשק: כוח בלבד', 'Weapon: Power only', 'Arma: solo Poder'), other: L3('ציוד: הגנה או תכונות', 'Gear: Defense or Attribute', 'Equipo: Defensa o Atributo'),
    footwear: L3('נעליים: הגנה, תכונות או מהירות', 'Footwear: Defense, Attribute or Speed', 'Calzado: Defensa, Atributo o Velocidad'), wings: L3('כנפיים: הגנה, תכונות או מהירות', 'Wings: Defense, Attribute or Speed', 'Alas: Defensa, Atributo o Velocidad') },
  effect: { power: L3('% מהכוח של הנשק', '% of the weapon\'s Power', '% del Poder del arma'), def: L3('% מההגנה של הפריט', '% of the item\'s Defense', '% de la Defensa del objeto'),
    speed: L3('% מהירות תנועה', '% movement speed', '% velocidad de movimiento'), stats: L3('נקודות', 'points', 'puntos') },
};
export const STAT_AB = { str: 'STR', dex: 'DEX', int: 'INT', luk: 'LUK' };
