// BETA ONLINE: CRAFTING (Roy 27.10, see data.js for his words and the tables). ONLINE ONLY: main.js imports this module only
// when isOnline(); poi.js plans the artificer (role 'crafter') in every town only online. The campaign never sees any of it.
// What it does:
//   * the materials (data.js TIERS) become real items, kind 'craft' (isCraftItem): they stack in the satchel, are never sold,
//     and drop on their OWN odds from monsters of their tier's level (craftDrops, through a wrap of g.onEnemyKilled, after the
//     game's own reward): an online multiplier on item drops (drops.js / lootFor) does not touch them;
//   * the recipes (data.js RECIPES): every piece of a catalog set at one level and rarity, for materials and drachmas, at a
//     town's artificer (g.craft.open(npc), the window: window.js) or, from level 200, only at a hidden forge (forge.js);
//   * the hidden forges are not on the map until she walks up to one; late in the game torn chart pieces drop from strong
//     monsters (data.js HINTS: a riddle, then "somewhere near here" twice, each closer) and every artificer whispers a rumour
//     of each forge once she is high enough (rumourLvl).
// State (the world save keeps it): g.flags.craft = { found: {forge: 1}, pieces: {forge: n}, heard: {forge: 1}, made: n }.
import * as D from './data.js';
import { ITEMS, ITEM_BUILD, itemOf, itemLevel } from '../../weapons.js';
import { SET_BY, setCats, makeId, resolve, BASES, parseId } from '../../catalog.js';
import { t } from '../../i18n.js';
import { L } from '../../text.js';
import { audio } from '../../audio.js';

export const CRAFT_KIND = 'craft';
export { D as CRAFT_DATA };
const TIER_OF = {}; for (const T of D.TIERS) { TIER_OF[T.mat] = { T, core: false }; TIER_OF[T.coreId] = { T, core: true }; }
// a crafting item (a material or the torn chart): never sold, never cut by the online item-drop multiplier
export const isCraftItem = (id) => ITEMS[id]?.kind === CRAFT_KIND;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

// ------------------------------------------------------------------ the items
export function registerCraftItems(kit) {
  const reg = (id, o, icon) => { if (!ITEMS[id]) ITEMS[id] = { id, kind: CRAFT_KIND, craft: true, stack: true, ...o }; if (!ITEM_BUILD[id] && icon) ITEM_BUILD[id] = icon; };
  for (const T of D.TIERS) {
    reg(T.mat, { tier: T.id, color: T.color, name: T.name, desc: T.desc, rarity: 'rare' }, kit && ((root) => kit(root, T.shape, T.color)));
    reg(T.coreId, { tier: T.id, core: true, color: T.coreColor, name: T.coreName, desc: T.coreDesc, rarity: 'epic' }, kit && ((root) => kit(root, T.coreShape, T.coreColor)));
  }
  const H = D.HINTS;
  reg(H.item, { color: '#c8a868', name: H.name, desc: H.desc, rarity: 'epic', usable: true, hint: true }, ITEM_BUILD.treasure_map);
}

// ------------------------------------------------------------------ what a kill leaves
// the tier a monster of this level belongs to (the highest it reaches), or null under the first
export const tierAt = (lvl) => { let o = null; for (const T of D.TIERS) if ((lvl | 0) >= T.min) o = T; return o; };
const isBoss = (e) => !!(e.boss || e.T?.boss || e.T?.bossScale);
// [[id, n], ...] for one death. heroLvl and state (g.flags.craft) only gate the chart pieces
export function craftDrops(e, rnd = Math.random, heroLvl = 0, state = null) {
  const out = [], lvl = e?.level | 0, T = tierAt(lvl);
  if (!e || e.noExp || e._remoteKill || e.story) return out;
  if (T) {
    const k = isBoss(e) ? 0 : e.leader ? D.DROP.leader : e.elite ? D.DROP.elite : 1, i = D.TIERS.indexOf(T), lower = i > 0 ? D.TIERS[i - 1] : null;
    if (!k) { // a boss: its tier's material for sure, its core now and then
      const [a, b] = D.DROP.boss.mat; out.push([T.mat, a + Math.floor(rnd() * (b - a + 1))]);
      if (rnd() < D.DROP.boss.core) out.push([T.coreId, 1]);
    } else {
      if (rnd() < T.p * k) out.push([T.mat, 1 + (e.leader && rnd() < D.DROP.extra ? 1 : 0)]);
      if (rnd() < T.core * k) out.push([T.coreId, 1]);
      if (lower && rnd() < lower.p * k * D.DROP.lower) out.push([lower.mat, 1]);
    }
  }
  // a torn chart piece: late game only (strong monsters, and only while a forge she has not found is within her reach)
  const H = D.HINTS;
  if (lvl >= H.minMon && wantsHint(heroLvl, state)) {
    const p = isBoss(e) ? H.boss : H.p * (e.leader ? D.DROP.leader : e.elite ? D.DROP.elite : 1);
    if (rnd() < p) out.push([H.item, 1]);
  }
  return out;
}
// the forges a chart piece could still be about: not found, fewer than all pieces, and she is at least its hint level
export function hintable(heroLvl, state) {
  const S = state || {};
  return D.FORGES.filter((F) => !S.found?.[F.id] && (S.pieces?.[F.id] | 0) < D.HINTS.pieces && heroLvl >= F.hintLvl).sort((a, b) => a.hintLvl - b.hintLvl);
}
const wantsHint = (heroLvl, state) => hintable(heroLvl, state).length > 0;

// ------------------------------------------------------------------ recipes
export const recipeById = (id) => D.RECIPES.find((R) => R.id === id) || null;
export const forgeById = (id) => D.FORGES.find((F) => F.id === id) || null;
// every piece a recipe makes: [{ id, cat, base }] (resolved in the game's tables)
export function recipePieces(R) {
  const S = SET_BY[R.set]; if (!S) return [];
  const bases = [...setCats(S).map((c) => `set_${S.id}_${c}`), ...(R.extra || [])].filter((b) => BASES[b] && !BASES[b].retired); // (combat93: no pair is made any more)
  return bases.map((b) => { const id = makeId(b, R.lvl, R.g); resolve(id); return { id, cat: BASES[b].cat, base: b }; });
}
// the price of one piece: the common materials x CAT_COST for big pieces (rounded up), the cores as they are
export function pieceCost(R, cat) {
  const k = D.CAT_COST[cat] || 1, out = {};
  for (const [m, n] of Object.entries(R.mats)) out[m] = TIER_OF[m]?.core ? n : Math.ceil(n * k);
  return { mats: out, drachma: R.drachma };
}
// a check of the tables (tests, and a warning in the console): every set real, every level inside its set's window, every
// material registered, every forge real, every piece resolving at the recipe's own level and rarity
export function validateRecipes() {
  const bad = [];
  for (const R of D.RECIPES) {
    const S = SET_BY[R.set]; if (!S) { bad.push(R.id + ': no set ' + R.set); continue; }
    if (R.at !== 'town' && !forgeById(R.at)) bad.push(R.id + ': no forge ' + R.at);
    if (R.lvl >= 200 && R.at === 'town') bad.push(R.id + ': level 200+ only at a hidden forge');
    for (const m of Object.keys(R.mats)) if (!TIER_OF[m]) bad.push(R.id + ': unknown material ' + m);
    if (!(R.drachma > 0)) bad.push(R.id + ': no fee');
    const P = recipePieces(R); if (!P.length) bad.push(R.id + ': no pieces');
    for (const p of P) { const q = parseId(p.id), d = itemOf(p.id); if (!q || q.lvl !== R.lvl || q.g !== R.g || !d || itemLevel(d) !== R.lvl) bad.push(R.id + ': ' + p.id + ' is not level ' + R.lvl + ' grade ' + R.g); }
    // a recipe never asks for a material of a tier above what drops at its level (she can farm what she needs)
    for (const m of Object.keys(R.mats)) if (TIER_OF[m] && TIER_OF[m].T.min > R.lvl + 30) bad.push(R.id + ': ' + m + ' drops only far above the recipe');
  }
  if (bad.length) console.warn('craft recipes:', bad.join('; '));
  return bad;
}
const stateOf = (g) => { const f = (g.flags ||= {}); const s = (f.craft ||= {}); s.found ||= {}; s.pieces ||= {}; s.heard ||= {}; return s; };
// the recipes a place lists: a town's artificer every town recipe up to SHOW_AHEAD levels above her; a forge its own
export function recipesAt(where, heroLvl) {
  return D.RECIPES.filter((R) => (where === 'town' ? R.at === 'town' && R.lvl <= heroLvl + D.SHOW_AHEAD : R.at === where));
}
// why a piece cannot be crafted here and now (a text), or null
export function whyNot(g, R, pieceId, where) {
  const H = g.hero, P = recipePieces(R).find((p) => p.id === pieceId);
  if (!P) return L('אין חלק כזה במתכון.', 'That piece is not in this recipe.');
  if (R.at !== where) return R.at === 'town' ? L('את זה יוצרים אצל האומנית בעיר.', "This is made by a town's artificer.") : L('את זה אפשר ליצור רק במקום נסתר.', 'This can only be made at a hidden place.');
  if (H.level < R.lvl && !H.noLocks) return L(`צריך רמה ${R.lvl}.`, `Needs level ${R.lvl}.`);
  const c = pieceCost(R, P.cat);
  for (const [m, n] of Object.entries(c.mats)) if (H.count(m) < n) return L('חסרים חומרים.', 'Missing materials.');
  if (H.count('drachma') < c.drachma) return L('אין מספיק דרכמות.', 'Not enough drachmas.');
  return null;
}
// crafts one piece; returns its id, or null (whyNot says why)
export function craftPiece(g, R, pieceId, where) {
  if (whyNot(g, R, pieceId, where)) return null;
  const H = g.hero, P = recipePieces(R).find((p) => p.id === pieceId), c = pieceCost(R, P.cat);
  for (const [m, n] of Object.entries(c.mats)) H.takeItem(m, n);
  H.takeItem('drachma', c.drachma);
  g.give(P.id, 1); // (announces itself; a second copy counts as a spare, for the alchemist)
  stateOf(g).made = (stateOf(g).made | 0) + 1;
  g.syncHud?.(true); g.autosave?.();
  return P.id;
}

// ------------------------------------------------------------------ hints and rumours
// where piece n (2 or 3) pins "somewhere near here": the same spot for everyone, within NEAR of the forge
export function hintSpot(F, n) {
  const r = D.NEAR[Math.min(D.NEAR.length - 1, Math.max(0, n - 2))], a = hash(F.id + '#a' + n) * Math.PI * 2, d = r * (.45 + .5 * hash(F.id + '#d' + n));
  return { x: F.x + Math.sin(a) * d, z: F.z + Math.cos(a) * d, r };
}
const TXH = {
  chart: L('קרע של מפה עתיקה', 'A Torn Ancient Chart'),
  nothing: L('קווי הדיו מטושטשים. אין בקרע הזה שום דבר שעוד לא ידעת.', 'The ink has run. There is nothing on this scrap you did not know already.'),
  near: (n) => n >= 3 ? L('הקרע הזה מתחבר לקודמים. עכשיו המקום ברור יותר: סימנת אותו על המפה, קרוב מאוד.', 'This scrap joins the others. The place is clearer now: you marked it on your map, very close.')
    : L('הקרע הזה מתחבר לקודם. יש בו קווי חוף וגבעות: סימנת על המפה את האזור, בערך. משם תצטרכי לחפש.', 'This scrap joins the first. It has a coastline and hills on it: you marked the area on your map, roughly. From there you must search.'),
  rumour: L('שמועה', 'A rumour'),
  pinFar: L('מקום נסתר? איפשהו כאן', 'A hidden place? Somewhere here'),
  pinNear: L('מקום נסתר: קרוב מאוד', 'A hidden place: very close'),
  found: (F) => L(`מצאת מקום נסתר: ${F.name.he}! כאן אפשר ליצור את מה שאף אומנית בעיר לא יכולה.`, `You found a hidden place: ${F.name.en}! Here things can be made that no town's artificer can.`),
};
export function readChart(g) {
  const H = g.hero, S = stateOf(g), list = hintable(H.level, S);
  if (!H.count(D.HINTS.item)) return false;
  const say = (lines) => { const prev = g.cutscene; return Promise.resolve(g.S?.narrate?.(lines, { clear: true })).finally(() => { g.cutscene = prev; }); };
  if (!list.length) { g.ui?.toast?.(t(TXH.nothing), 4500); return true; }
  const F = list[0], n = (S.pieces[F.id] | 0) + 1;
  H.takeItem(D.HINTS.item, 1); S.pieces[F.id] = n;
  audio.sfxPlay?.('quest_done');
  syncPins(g); g.autosave?.();
  say([{ big: true, text: TXH.chart }, n === 1 ? F.riddle : TXH.near(n)]);
  return true;
}
// the artificer's rumours: every forge she is high enough for and has not found, heard once (kept)
export function rumoursFor(g) {
  const H = g.hero, S = stateOf(g), out = [];
  for (const F of D.FORGES) if (!S.found[F.id] && H.level >= F.rumourLvl) { S.heard[F.id] = 1; out.push(F); }
  return out;
}
// the map: a found forge on its spot (the artificer's mark), an unfound one's latest "somewhere near here"
export function syncPins(g) {
  const S = stateOf(g), pins = (g.mapPins ||= new Map());
  for (const F of D.FORGES) {
    pins.delete('craft_' + F.id); pins.delete('crafthint_' + F.id);
    if (S.found[F.id]) pins.set('craft_' + F.id, { x: F.x, z: F.z, kind: 'crafter', name: F.name });
    else if ((S.pieces[F.id] | 0) >= 2) { const q = hintSpot(F, S.pieces[F.id]); pins.set('crafthint_' + F.id, { x: q.x, z: q.z, kind: 'qlock', name: S.pieces[F.id] >= 3 ? TXH.pinNear : TXH.pinFar }); }
  }
  g.map?.refresh?.();
}
export function findForge(g, F) {
  const S = stateOf(g); if (S.found[F.id]) return false;
  S.found[F.id] = 1; syncPins(g);
  audio.sfxPlay?.('quest_done');
  g.ui?.toast?.(t(TXH.found(F)), 7000);
  g.autosave?.();
  return true;
}

// ------------------------------------------------------------------ install
export async function installCraft(g) {
  if (g.craft) return g.craft;
  let kit = null; try { kit = (await import('../../species/kit.js')).matIcon; } catch { /* icons fall back */ }
  registerCraftItems(kit);
  validateRecipes();
  // the materials' own drop, after the game's reward (one per death: the game marks it _rewarded; a remote kill gives nothing)
  const base = g.onEnemyKilled;
  g.onEnemyKilled = (e) => {
    const fresh = e && !e._rewarded && !e._remoteKill;
    base?.(e);
    if (!fresh || !g.hero) return;
    for (const [id, n] of craftDrops(e, Math.random, g.hero.level, stateOf(g))) g.dropLoot?.(id, n, e.pos.x, e.pos.z, !!(ITEMS[id]?.core || ITEMS[id]?.hint));
  };
  const prevUse = g.onUseItem;
  g.onUseItem = (id) => (id === D.HINTS.item ? readChart(g) : prevUse?.(id));
  const W = await import('./window.js'), FG = await import('./forge.js');
  W.ensureCss();
  g.craft = {
    data: D, recipesAt, recipePieces, pieceCost, whyNot, craftPiece, craftDrops, readChart, rumoursFor, hintSpot, findForge, syncPins, validateRecipes, state: () => stateOf(g),
    open: (npc) => W.openCraft(g, { npc, where: 'town' }),
    openForge: (F) => W.openCraft(g, { forge: F, where: F.id }),
  };
  g.craft.forges = FG.placeForges(g);
  syncPins(g);
  return g.craft;
}
