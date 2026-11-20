// THE FATEFORGE (Roy 19.11: "New system: there is the NPC that combines ITEMS, so it can be used to also combine these threads;
// everything else per the MD/JSON"; his spec refs/fateforge_v3: SerpentsOath_Fateforge_Equipment_Families_Master_v3.md and the
// JSON SerpentsOath_Fateforge_Family_Upgrade_System_v3.json, the JSON being the source of truth). The rules as plain data and
// pure functions, NO imports, so the catalog (catalog.js: an upgraded item's numbers), the forge (fateforge.js: the alchemist's
// Fateforge tab, the campaign's local attempt), the tests and the server's generator read the same tables. The server's own copy
// of every number and rule: server/supabase/migrations/20261228100000_fateforge.sql (tests/fateforge_sql.mjs holds them equal).
//
// The rules (spec 1-4):
//   * family from the item's real catalog category (catalog.js BASES[base].cat), never from its name: a WEAPON takes POWER only;
//     every other piece of equipment (helmet, body, cape, shield, the off hands charm / focus / orb / book) DEF or STATS; boots and
//     wings (not a cape) DEF, STATS or SPEED. Arrows (a counted stack, ammunition) and any category not listed: no upgrade at all.
//   * 13 attempt slots per item, at most +12. Every VALID attempt takes one thread, the fee and one slot, success or failure; a
//     failure never takes anything else (no lost level, no lost bonus, no broken item). An invalid one takes nothing.
//   * the thread: +1/+2 the neutral Frayed (FF-THR-001), +3/+4 the neutral Unspun (002), the type chosen in the forge; from +5 the
//     thread of the chosen type and the target's tier (Woven 5-7, Tempered 8-9, Mythic 10-11, Divine 12).
//   * the bonus of one success: POWER and DEF a percentage of the item's own unupgraded Power / Defense (additive), SPEED a
//     percentage of movement speed (at most 8% from one item, 12% from the boots and wings worn together), STATS flat points of
//     the ONE stat the item's own job asks first (its job's primary stat: online/balance.js JOB_STATS); an item with no job, and
//     the campaign (it has no STR / DEX / INT / LUK), have no STATS. DEF needs the item to have a Defense of its own.
//   The numbers marked PROVISIONAL are the JSON's "design examples only" or, where the spec gives none (the fee), ours: Roy's call.
//
// The upgraded item: its state is written in its id (so it travels with the item through the satchel, the bank, a trade and a
// save, and two upgraded copies with the same history are the same item): <id>:ff<F><H>[.<sig>]
//   <id>  the catalog id as before (set_argive_sword1@37^e, sa_...); F the failed attempts (0-13, one base-36 digit);
//   H     one letter per success, in order (the +1's first): P power, D def, V speed, S/X/I/L stats on STR/DEX/INT/LUK;
//   sig   online only: 8 hex of the server's HMAC (the world save keeps only ids the server signed: the migration's guard).
// An item never upgraded keeps its plain id (13 slots, +0).

const L3 = (he, en, es) => ({ he, en, es });

export const FF_MAX = 12, FF_SLOTS = 13;
// success chance by TARGET level (spec 4, owner-approved v2: unchanged)
export const FF_CHANCE = Object.freeze([0, 1, 1, 1, 0.95, 0.9, 0.85, 0.8, 0.65, 0.55, 0.45, 0.35, 0.25]);
export const FF_TYPES = Object.freeze(['power', 'def', 'stats', 'speed']);
// spec 1: the hard compatibility table
export const FAMILY_TYPES = Object.freeze({ weapon: ['power'], other: ['def', 'stats'], footwear: ['def', 'stats', 'speed'], wings: ['def', 'stats', 'speed'] });
// the catalog's categories (catalog.js CATS, online/jobarms.js JOB_CATS, weapons200/hands.js orb / book): each one VERIFIED here.
// A category missing from this table has no family: the forge refuses it (spec 1: "never silently default").
export const CAT_FAMILY = Object.freeze({
  sword1: 'weapon', axe1: 'weapon', sword2: 'weapon', axe2: 'weapon', spear2: 'weapon', dagger: 'weapon', bow: 'weapon', greatbow: 'weapon', wand: 'weapon', staff: 'weapon',
  dualSword: 'weapon', dualAxe: 'weapon', rogPair: 'weapon', // (pairs: only the staff's own, the rest are split into two one-handers on load: catalog.js retirePairs)
  boots: 'footwear', wings: 'wings', // (a cape is a wings-slot base with `cape`: other)
  helmet: 'other', body: 'other', shield: 'other', charm: 'other', focus: 'other', orb: 'other', book: 'other',
  arrows: null, // a counted stack of ammunition (weapons200 play.js), not a piece to upgrade
});
// the family of a catalog base (catalog.js BASES[x]); null: no Fateforge for it
export function familyOfBase(def) {
  if (!def || typeof def !== 'object') return null;
  const f = CAT_FAMILY[def.cat];
  if (!f) return null;
  if ((def.cat === 'dualSword' || def.cat === 'dualAxe' || def.cat === 'rogPair') && !def.staffOnly) return null; // (retired pairs never stay in a satchel)
  if (f === 'wings' && def.cape) return 'other';
  return f;
}
export const typesOf = (family) => FAMILY_TYPES[family] || [];
// STATS (spec 3): the item's job's primary stat (online/balance.js JOB_STATS; tests/fateforge.mjs holds them equal)
export const JOB_PRIMARY = Object.freeze({ warrior: 'str', archer: 'dex', rogue: 'luk', mage: 'int' });
export const STAT_LETTER = Object.freeze({ str: 'S', dex: 'X', int: 'I', luk: 'L' });
export const LETTER_STAT = Object.freeze({ S: 'str', X: 'dex', I: 'int', L: 'luk' });
export const TYPE_LETTER = Object.freeze({ power: 'P', def: 'D', speed: 'V' });
export const letterType = (c) => (c === 'P' ? 'power' : c === 'D' ? 'def' : c === 'V' ? 'speed' : LETTER_STAT[c] ? 'stats' : null);

// ---- the threads (spec 5: the 18 icons, the JSON thread_catalog; ids for the game's tables: ff_thr_001 ... ff_thr_018)
export const TIERS = Object.freeze([
  { id: 'frayed', min: 1, max: 2, rarity: 'common', name: L3('חוט גורל פרום', 'Frayed Fate Thread', 'Hilo del Destino Deshilachado') },
  { id: 'unspun', min: 3, max: 4, rarity: 'common', name: L3('חוט גורל לא ארוג', 'Unspun Fate Thread', 'Hilo del Destino sin Hilar') },
  { id: 'woven', min: 5, max: 7, rarity: 'rare', name: L3('חוט גורל ארוג', 'Woven Fate Thread', 'Hilo del Destino Tejido') },
  { id: 'tempered', min: 8, max: 9, rarity: 'epic', name: L3('חוט גורל מחושל', 'Tempered Fate Thread', 'Hilo del Destino Templado') },
  { id: 'mythic', min: 10, max: 11, rarity: 'legendary', name: L3('חוט גורל מיתי', 'Mythic Fate Thread', 'Hilo del Destino Mítico') },
  { id: 'divine', min: 12, max: 12, rarity: 'legendary', name: L3('חוט גורל אלוהי', 'Divine Fate Thread', 'Hilo del Destino Divino') },
]);
export const TYPE_NAME = Object.freeze({
  power: L3('כוח', 'Power', 'Poder'), def: L3('הגנה', 'Defense', 'Defensa'), speed: L3('מהירות', 'Speed', 'Velocidad'), stats: L3('תכונות', 'Attribute', 'Atributo'),
});
const TYPED_ORDER = ['power', 'def', 'speed', 'stats']; // (the JSON's numbering within a tier: 003 power, 004 def, 005 speed, 006 stats)
export const THREADS = Object.freeze((() => {
  const out = [], push = (n, T, type) => {
    const num = String(n).padStart(3, '0'), tn = type ? TYPE_NAME[type] : null;
    const name = tn ? L3(`${T.name.he} — ${tn.he}`, T.name.en.replace(' Fate Thread', ` ${tn.en} Fate Thread`), `${T.name.es} de ${tn.es}`) : T.name;
    out.push(Object.freeze({ id: `ff_thr_${num}`, design: `FF-THR-${num}`, tier: T.id, type, min: T.min, max: T.max, rarity: T.rarity, name }));
  };
  push(1, TIERS[0], null); push(2, TIERS[1], null);
  let n = 3; for (const T of TIERS.slice(2)) for (const ty of TYPED_ORDER) push(n++, T, ty);
  return out;
})());
export const THREAD_BY = Object.freeze(Object.fromEntries(THREADS.map((x) => [x.id, x])));
export const isThread = (id) => !!THREAD_BY[id];
export const tierAt = (target) => TIERS.find((T) => target >= T.min && target <= T.max) || null;
// the thread an attempt at this target level of this type takes
export function threadFor(target, type) {
  const T = tierAt(target); if (!T || !FF_TYPES.includes(type)) return null;
  return THREADS.find((x) => x.tier === T.id && (target <= 4 ? x.type === null : x.type === type))?.id || null;
}

// ---- the bonus of one success, by target level (the JSON's proposed_stat_balance: PROVISIONAL, "design examples only")
const band = (rows, lvl) => { for (const [a, b, v] of rows) if (lvl >= a && lvl <= b) return v; return 0; };
export const BALANCE = Object.freeze({
  power: [[1, 3, 0.4], [4, 6, 0.6], [7, 9, 0.8], [10, 11, 1.0], [12, 12, 1.5]], // % of the item's unupgraded Power
  def: [[1, 3, 0.6], [4, 6, 0.85], [7, 9, 1.0], [10, 11, 1.2], [12, 12, 1.8]], // % of the item's unupgraded Defense
  stats: [[1, 7, 1], [8, 11, 2], [12, 12, 3]], // flat points of the resolved stat
  speed: [[1, 3, 0.4], [4, 6, 0.4], [7, 9, 0.6], [10, 11, 0.75], [12, 12, 1.0]], // % movement speed
});
export const SPEED_CAP_ITEM = 8, SPEED_CAP_WORN = 12; // % (spec 3: "proposed caps, live tuning required")
export const bonusAt = (type, target) => band(BALANCE[type] || [], target);
// the fee in drachmas for an attempt at this target level (PROVISIONAL: the spec says "real-game fee" and gives no number)
export const FEE = Object.freeze([0, 50, 80, 120, 200, 350, 500, 700, 1000, 1500, 2200, 3200, 5000]);
export const feeAt = (target) => FEE[target] ?? null;
// ---- the two catalysts (Roy 20.11, the acquisition spec's FF-MAT-EMB / FF-MAT-MOR: "add the two catalysts as real items";
// tradeable like the threads). Their only source: an endgame boss's completion (SOURCES below), each a chance of its own
// (CATALYSTS; Roy 20.11 "Divine must be super rare": no longer guaranteed).
export const EMBER = 'ff_mat_emb', SPLINTER = 'ff_mat_mor';
export const MATS = Object.freeze([
  Object.freeze({ id: EMBER, design: 'FF-MAT-EMB', rarity: 'epic', name: L3('גחלת הכור', 'Forge Ember', 'Ascua de la Forja') }),
  Object.freeze({ id: SPLINTER, design: 'FF-MAT-MOR', rarity: 'legendary', name: L3('רסיס המוירות', 'Moirai Splinter', 'Astilla de las Moiras') }),
]);
export const MAT_BY = Object.freeze(Object.fromEntries(MATS.map((x) => [x.id, x])));
export const isFateItem = (id) => !!(THREAD_BY[id] || MAT_BY[id]);
// the thread recipes at the forge (the JSON's crafting FF-CRAFT-01..05; Roy 20.11: 03-05 with the catalysts). ins: what one craft
// takes, [what, n]: a thread tier (a typed recipe: that tier's thread OF THE CHOSEN TYPE, so a Mythic POWER never mixes with a
// Mythic STATS: spec 4 "same type only") or a catalyst's id. 100% success on valid inputs (the craft, never the gear's upgrade).
// Fees PROVISIONAL, in the attempt fees' scale (Roy 20.11: "numbers approved as they are").
export const RECIPES = Object.freeze([
  Object.freeze({ id: 'FF-CRAFT-01', from: 'ff_thr_001', n: 5, ins: Object.freeze([['frayed', 5]]), tier: 'unspun', typed: false, fee: 100 }),
  Object.freeze({ id: 'FF-CRAFT-02', from: 'ff_thr_002', n: 4, ins: Object.freeze([['unspun', 4]]), tier: 'woven', typed: true, fee: 400 }),
  Object.freeze({ id: 'FF-CRAFT-03', ins: Object.freeze([['woven', 3], [EMBER, 2]]), tier: 'tempered', typed: true, fee: 1200 }),
  Object.freeze({ id: 'FF-CRAFT-04', ins: Object.freeze([['tempered', 3], [EMBER, 4]]), tier: 'mythic', typed: true, fee: 3000 }),
  Object.freeze({ id: 'FF-CRAFT-05', ins: Object.freeze([['mythic', 2], [SPLINTER, 30], [EMBER, 16]]), tier: 'divine', typed: true, fee: 8000 }),
]);
const tierThread = (tier, type) => THREADS.find((x) => x.tier === tier && (x.type === null || x.type === type))?.id || null;
export function recipeOut(rec, type) {
  if (!rec) return null;
  if (!rec.typed) return THREADS.find((x) => x.tier === rec.tier && x.type === null)?.id || null;
  return FF_TYPES.includes(type) ? THREADS.find((x) => x.tier === rec.tier && x.type === type)?.id || null : null;
}
// what one craft of this recipe takes, as item ids: [[id, n]] (null: a typed recipe with no valid type)
export function recipeIns(rec, type) {
  if (!rec || (rec.typed && !FF_TYPES.includes(type))) return null;
  return rec.ins.map(([w, n]) => [MAT_BY[w] ? w : tierThread(w, rec.typed ? type : null), n]);
}

// ---- where the threads come from (Roy 20.11: the acquisition spec, "of course style it to our game"). ONLINE ONLY: the server
// rolls (migration 20261229100000_fateforge_sources.sql, config 'ff_sources', the same numbers: tests/fateforge_sql.mjs), once per
// legitimate kill / completion claim; this table is its twin for the tests and the forge's words. The campaign has none.
//   kill      an ordinary world monster the player felled (a named world spawn, not a summon, a split or a story one)
//   elite     an elite or a pack leader (the caves' mini-bosses are both)
//   mid       a boss cave under ENDGAME_LV, a party dungeon whose range tops out under it: its completion claim
//   endgame   a boss cave from ENDGAME_LV, the dungeon whose range reaches it (Starfall): its claim, + a CATALYSTS roll
// Roy 20.11 ("no way a player reaches DIVINE within 6 days; it must be super rare"; then: an ACTIVE player, ~15 endgame claims a
// day plus her hunting, about 3 MONTHS on average for one Divine): Mythic halved (endgame 1.8% -> 0.9%, mid 0.4% -> 0.2%), the
// direct Divine 0.3% -> 0.01% (alone: a median of ~15 months at 15 claims a day), the catalysts chance drops (Ember 12%, Splinter
// 2.1%: the 30 Splinters of FF-CRAFT-05 are the gate). tests/fateforge.mjs 'sim' runs the whole chain (Monte-Carlo, seeded):
// active P10/P50/P90 ~62/91/116 days, casual (3 claims a day) ~300/450/585. The Splinter chance is the knob (median ~ 1 / it).
//   tartarus  the special event's extra Divine: DISABLED (Roy's call); the Golden Goose has none (config only, disabled)
// One claim = one roll: u picks the tier (bands from the rarest up: each tier's chance exact, never two threads from one claim),
// v the type of a typed tier (uniform: the tier's chance is for the tier, 1/4 of it each type, spec 3).
export const SOURCES = Object.freeze({
  kill: Object.freeze({ frayed: 0.009, unspun: 0.0015 }),
  elite: Object.freeze({ frayed: 0.04, unspun: 0.02, woven: 0.004 }),
  mid: Object.freeze({ woven: 0.07, tempered: 0.025, mythic: 0.002 }),
  endgame: Object.freeze({ tempered: 0.06, mythic: 0.009, divine: 0.0001 }),
  tartarus: Object.freeze({ divine: 0.004 }),
});
export const SOURCES_OFF = Object.freeze(['tartarus', 'goose']); // (config present on the server, enabled: false)
export const ENDGAME_LV = 190; // a boss cave from this level (the crown of shards: bosscaves.js), a dungeon whose range reaches it
// per endgame completion claim: [id, n, chance], each its own draw (the server: private.ff_src_cats, the same order)
export const CATALYSTS = Object.freeze([Object.freeze([EMBER, 1, 0.12]), Object.freeze([SPLINTER, 1, 0.021])]);
// the catalysts one endgame claim gives for the draws us[i] in [0, 1) (one per CATALYSTS row): [[id, n], ...]
export const rollCatalysts = (us) => CATALYSTS.filter((c, i) => us[i] < c[2]).map(([id, n]) => [id, n]);
const ROLL_ORDER = ['divine', 'mythic', 'tempered', 'woven', 'unspun', 'frayed'];
// the thread one claim of class cls gives for the draws u, v in [0, 1) (null: none). isle: the starting island (Frayed only:
// the other bands still count, so Frayed keeps its exact chance there and nothing rarer drops)
export function rollSource(cls, u, v, { isle = false } = {}) {
  const S = SOURCES[cls]; if (!S) return null;
  let acc = 0;
  for (const tier of ROLL_ORDER) {
    if (!S[tier]) continue;
    acc += S[tier];
    if (u < acc) {
      if (isle && tier !== 'frayed') return null;
      const T = TIERS.find((x) => x.id === tier);
      return T.min <= 4 ? tierThread(tier, null) : tierThread(tier, TYPED_ORDER[Math.min(3, Math.floor(v * 4))]);
    }
  }
  return null;
}

// ---- the id
const FF_RE = /^(.+):ff([0-9a-d])([PDVSXIL]{0,12})(?:\.([0-9a-f]{8}))?$/;
export const hasFF = (id) => typeof id === 'string' && id.includes(':ff');
// { core, fails, hist, sig, level, used, slots } or null (a plain id, or a malformed one)
export function ffSplit(id) {
  if (!hasFF(id)) return null;
  const m = FF_RE.exec(id); if (!m) return null;
  const fails = parseInt(m[2], 36), hist = m[3];
  if (hist.length + fails > FF_SLOTS || m[1].includes(':ff')) return null;
  return { core: m[1], fails, hist, sig: m[4] || null, level: hist.length, used: hist.length + fails, slots: FF_SLOTS - hist.length - fails };
}
export const ffCore = (id) => ffSplit(id)?.core ?? id;
export const ffBody = (core, fails, hist) => `${core}:ff${fails.toString(36)}${hist}`;
// the state of any item id (a plain one: +0, 13 slots)
export const ffState = (id) => ffSplit(id) || { core: id, fails: 0, hist: '', sig: null, level: 0, used: 0, slots: FF_SLOTS };
export const maxPotential = (st) => Math.min(FF_MAX, st.level + st.slots); // spec 4

// what the successes add, summed (spec 3: additive, precise, rounded only where the game shows or uses the final number)
export function ffSums(hist) {
  const o = { power: 0, def: 0, speed: 0, stats: { str: 0, dex: 0, int: 0, luk: 0 }, n: { power: 0, def: 0, speed: 0, stats: 0 } };
  for (let i = 0; i < (hist || '').length; i++) {
    const c = hist[i], lv = i + 1, ty = letterType(c); if (!ty) continue;
    o.n[ty]++;
    if (ty === 'stats') o.stats[LETTER_STAT[c]] += bonusAt('stats', lv);
    else o[ty] += bonusAt(ty, lv);
  }
  o.power = Math.round(o.power * 1000) / 1000; o.def = Math.round(o.def * 1000) / 1000;
  o.speed = Math.min(SPEED_CAP_ITEM, Math.round(o.speed * 1000) / 1000);
  return o;
}
// one line per success, for the tooltip and the forge: [{ level, type, stat, amount, unit }]
export function ffHistory(hist) {
  return [...(hist || '')].map((c, i) => { const ty = letterType(c); return { level: i + 1, type: ty, stat: ty === 'stats' ? LETTER_STAT[c] : null, amount: bonusAt(ty, i + 1), unit: ty === 'stats' ? 'pt' : '%' }; });
}

// ---- the checks, in the server's order (the migration's ff_attempt: the same codes). ctx:
//   { owned, family, defOk, statKey, st (ffState), type, thread (id offered, or null: the right one), threadCount, coins }
// -> { ok, code, target, need (the thread id), fee, chance, letter }
export function check(ctx) {
  const out = (code, x = {}) => ({ ok: !code, code, ...x });
  if (!ctx || !ctx.owned) return out('FF_NOT_OWNED');
  const fam = ctx.family; if (!fam || !FAMILY_TYPES[fam]) return out('FF_NOT_UPGRADABLE');
  const type = ctx.type; if (!FF_TYPES.includes(type)) return out('FF_BAD_TYPE');
  if (!FAMILY_TYPES[fam].includes(type)) return out('FF_TYPE_NOT_ALLOWED');
  const st = ctx.st || ffState(''); if (st.level >= FF_MAX) return out('FF_MAX_LEVEL');
  if (st.slots <= 0) return out('FF_NO_SLOTS');
  const target = st.level + 1, need = threadFor(target, type), fee = feeAt(target), chance = FF_CHANCE[target];
  const x = { target, need, fee, chance };
  if (ctx.thread && ctx.thread !== need) return out('FF_WRONG_THREAD', x);
  if (type === 'def' && !ctx.defOk) return out('FF_NO_DEF', x);
  if (type === 'stats' && !ctx.statKey) return out('FF_NO_STAT', x);
  if ((ctx.threadCount | 0) < 1) return out('FF_NO_THREAD', x);
  if ((ctx.coins || 0) < fee) return out('FF_NO_FEE', x);
  return out(null, { ...x, letter: type === 'stats' ? STAT_LETTER[ctx.statKey] : TYPE_LETTER[type] });
}
// the state after a valid attempt (success: one more letter; failure: one more failed slot)
export const nextBody = (st, ok, letter) => (ok ? ffBody(st.core, st.fails, st.hist + letter) : ffBody(st.core, st.fails + 1, st.hist));

// the player-facing words of each refusal (spec 2 "show the specific incompatibility")
export const WHY = Object.freeze({
  FF_NOT_OWNED: L3('הפריט כבר לא אצלך.', 'You no longer have this item.', 'Ya no tienes este objeto.'),
  FF_NOT_UPGRADABLE: L3('את הפריט הזה אי אפשר לשדרג בכור הגורל.', 'This item cannot be upgraded at the Fateforge.', 'Este objeto no se puede mejorar en la Forja del Destino.'),
  FF_BAD_TYPE: L3('בחרי סוג שדרוג.', 'Choose an upgrade type.', 'Elige un tipo de mejora.'),
  FF_TYPE_NOT_ALLOWED: L3('הסוג הזה לא מתאים לפריט: נשק מקבל רק כוח; ציוד אחר הגנה או תכונות; נעליים וכנפיים גם מהירות.', 'This type does not fit the item: weapons take Power only; other gear Defense or Attribute; boots and wings Speed too.', 'Este tipo no encaja: las armas solo Poder; el resto Defensa o Atributo; botas y alas también Velocidad.'),
  FF_MAX_LEVEL: L3('הפריט כבר ב־+12, השיא.', 'The item is already +12, the maximum.', 'El objeto ya está en +12, el máximo.'),
  FF_NO_SLOTS: L3('לא נשארו חריצי שדרוג בפריט הזה.', 'This item has no upgrade slots left.', 'A este objeto no le quedan ranuras de mejora.'),
  FF_WRONG_THREAD: L3('החוט הזה לא מתאים לדרגה או לסוג.', 'This thread does not fit the level or the type.', 'Este hilo no encaja con el nivel o el tipo.'),
  FF_NO_DEF: L3('לפריט אין הגנה משלו לשדרג.', 'The item has no Defense of its own to upgrade.', 'El objeto no tiene Defensa propia que mejorar.'),
  FF_NO_STAT: L3('לפריט אין תכונה מוגדרת (רק ציוד של מקצוע, ברשת).', 'The item has no defined attribute (job gear only, online).', 'El objeto no tiene atributo definido (solo equipo de oficio, en línea).'),
  FF_NO_THREAD: L3('חסר לך החוט הנדרש.', 'You lack the thread it needs.', 'Te falta el hilo necesario.'),
  FF_NO_FEE: L3('אין מספיק דרכמות.', 'Not enough drachmas.', 'No tienes suficientes dracmas.'),
  FF_DISABLED: L3('כור הגורל סגור כרגע.', 'The Fateforge is closed for now.', 'La Forja del Destino está cerrada por ahora.'),
  FF_BUSY: L3('לאט: נסיון אחד בכל פעם.', 'Slowly: one attempt at a time.', 'Despacio: un intento cada vez.'),
  FF_NO_MAT: L3('חסרים לך זרזים (גחלות הכור או רסיסי המוירות).', 'You lack the catalysts (Forge Embers or Moirai Splinters).', 'Te faltan catalizadores (Ascuas de la Forja o Astillas de las Moiras).'),
  FF_CAMPAIGN: L3('כור הגורל פתוח רק במשחק המקוון.', 'The Fateforge is open in the online game only.', 'La Forja del Destino solo abre en el juego en línea.'),
});
