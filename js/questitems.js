// Quest-only items (Roy 30.10, campaign and online): "if a quest needs items specific to the quest, which drop only for the
// quest, then once you have enough, say you needed 20 and you already have 20, it still drops, but you can no longer pick it
// up. You can't hold in the inventory more than the quest needs, so you can't sell it afterwards."
//
// DECLARING ONE (the whole API): a quest's collect step says `questItem: true`:
//   { k: 'collect', item: 'qi_harpy_plume', n: 20, questItem: true, hunt: ['harpy'], at: 'korinthos', r: 850, drop: .5, text: ... }
//     item      the item's id. A NEW quest item: an ITEMS entry of kind 'quest' (as jobquests.js addItems registers its own) and
//               an id that starts with 'qi_': the server then refuses it in any trade with no list to update
//               (20261108120000_quest_items.sql). An existing quest item (kind 'quest', on the server's list) works as it is.
//     hunt      the monster types that drop it (any kill of one, inside `r` of `at` when they are given); without `hunt`, the
//               step's own monster spawns only (quests.js) or the module that places it (scatter steps, jobquests.js)
//     drop      the chance a kill drops one (default .45, the hunt spawns' own chance in quests.js)
// What it does:
//   * it drops only for one who has the quest open with that step reached (and on past it, until she hands the quest in: "it
//     still drops"); for anyone else nothing drops, whatever the loot tables say (g.dropLoot refuses it). Online a quest
//     item's drop is the killer's alone (netloot.js: kind 'quest' is never sent)
//   * she can never hold more than the step's count: a drop she cannot take stays on the ground and the banner says
//     "You already have 20/20 Harpy Plume" (he/en/es; every way into the satchel goes through main.js give():
//     a pick-up, a room's loot-all (interiors.js), the ferry's deck, a reward)
//   * kind 'quest': never sold (shops.js sellList), thrown out (toss.js), traded (trade.js and the server's trade_norm)
//   * it goes when the quest is handed in (quests.js complete takes the count) or left (dropped, abandoned): a check every
//     second takes away what no open quest needs, and anything over the count
// The ITEMS entry gets questItem: true (the satchel and tests can read it). Nothing here changes quests.js.
import { QUESTS, Quests, isKind } from './quests.js';
import { ITEMS } from './weapons.js';
import { iconFor } from './weapons.js';
import { questBanner } from './questlog.js';
import { PLACES } from './terrain.js';

const BY0 = (id) => QUESTS.find((q) => q.id === id);
let cacheN = -1, BYITEM = new Map(); // item id -> [[quest, step index, step]]
function table() {
  if (QUESTS.length === cacheN) return BYITEM;
  cacheN = QUESTS.length; BYITEM = new Map();
  for (const q of QUESTS) q.steps.forEach((s, i) => {
    if (s.k !== 'collect' || !s.questItem || !s.item) return;
    if (!BYITEM.has(s.item)) BYITEM.set(s.item, []);
    BYITEM.get(s.item).push([q, i, s]);
    const it = ITEMS[s.item]; if (it) { it.questItem = true; it.kind = 'quest'; } // (never sold, thrown or traded: the kind's rules)
  });
  return BYITEM;
}
export const isQuestItem = (id) => table().has(id);
// where she stands with a quest item: the open quest that asks for it, its count, how many more she may take.
// state: 'open' (collecting now), 'full' (the step is behind her, the quest not yet handed in), or null (no open quest wants it)
export function questItemState(g, id) {
  const T = table().get(id); if (!T) return null;
  const Qs = g.quests, have = g.hero?.count?.(id) ?? 0;
  let best = null;
  for (const [q, i, s] of T) {
    const st = Qs?.act?.[q.id]; if (!st) continue;
    const state = (Qs.openSteps ? Qs.openSteps(q).includes(i) : st.s === i) ? 'open' : st.s > i ? 'full' : null; if (!state) continue;
    const r = { q, i, s, need: s.n, have, state, room: state === 'open' ? Math.max(0, s.n - have) : 0 };
    if (!best || r.room > best.room) best = r;
  }
  return best || { q: T[0][0], i: T[0][1], s: T[0][2], need: T[0][2].n, have, state: null, room: 0 };
}

export function installQuestItems(g) {
  if (g._questItems) return; g._questItems = true;
  table();
  let toldT = 0, toldK = '';
  const tell = (id) => {
    const S = questItemState(g, id); if (!S?.state) return; // (no open quest: nothing to say, it simply is not hers)
    const now = performance.now(), k = id + ':' + S.have; if (k === toldK && now - toldT < 2500) return; toldK = k; toldT = now;
    questBanner()?.full?.({ key: S.q.id + ':' + S.i, n: Math.min(S.have, S.need), of: S.need, name: ITEMS[id]?.name || id, quest: S.q.title, icon: iconFor(id) });
  };
  // how many of `id` she may take now (Infinity: not a quest item)
  g.questItemRoom = (id) => (isQuestItem(id) ? questItemState(g, id).room : Infinity);
  g.questItemRefused = tell;
  // a pick-up from the ground: one she may not take is not drawn in and stays where it lies (entities.js Loot)
  const fits = g.satchelFits, fullHere = g.satchelFullHere;
  g.satchelFits = (id, n) => (isQuestItem(id) && g.questItemRoom(id) < Math.max(1, n | 0) ? false : fits ? fits(id, n) : true);
  g.satchelFullHere = (id) => (isQuestItem(id) ? tell(id) : fullHere?.(id));
  // nothing of a quest's own drops for one who does not have that quest open (with its step reached)
  const drop = g.dropLoot;
  if (drop) { const w = function (id, ...a) { if (isQuestItem(id) && !questItemState(g, id).state) return null; return drop.call(this, id, ...a); }; Object.assign(w, drop); g.dropLoot = w; }
  // the drops: any kill of a `hunt` type in the step's grounds (the quest's own spawns already drop it while the step is on:
  // quests.js onKill), and on past the count until she hands it in
  const Pr = Quests.prototype;
  if (!Pr._qiWrapped) {
    Pr._qiWrapped = true;
    const onKill = Pr.onKill;
    Pr.onKill = function (e) {
      const before = {}; for (const id of Object.keys(this.act)) before[id] = this.openSteps(BY0(id)); // (the open set: the steps up to its end are reached)
      const r = onKill.call(this, e);
      try {
        const G = this.g; if (!G?.dropLoot || !e?.pos) return r;
        for (const [, list] of table()) for (const [q, i, s] of list) {
          const o0 = before[q.id]; if (!o0?.length || o0[o0.length - 1] < i) continue; // (not open, or the step not reached yet)
          if (o0.includes(i) && e.questHunt === q.id) continue; // (quests.js dropped for its own spawn already)
          if (!isKind(s.hunt || [], e)) continue; // (online: the land's own species of that body too, quests.js isKind)
          const P = s.at && PLACES[s.at];
          if (s.r && P && Math.hypot(e.pos.x - P.x, e.pos.z - P.z) > s.r + 40) continue;
          if (Math.random() < (s.drop ?? .45)) G.dropLoot(s.item, 1, e.pos.x + .6, e.pos.z + .4);
        }
      } catch (err) { console.warn('questitems', err); }
      return r;
    };
  }
  // every second: never more than the count, nothing that no open quest wants (handed in, left, abandoned)
  let last = 0; // (real time: the game's dt is slowed in a level-up beat or a hit-stop)
  g.updaters?.push({ fn: () => {
    const now = performance.now(); if (now - last < 1000) return; last = now;
    const H = g.hero; if (!H || g.state !== 'play' || !g.quests) return;
    let changed = false;
    for (const id of table().keys()) {
      const have = H.count(id); if (!(have > 0)) continue;
      const S = questItemState(g, id), keep = S.state ? S.need : 0;
      if (have > keep) { H.takeItem(id, have - keep); changed = true; }
    }
    if (changed) { g.syncHud?.(true); g.autosave?.(); }
  } });
}
