// BETA ONLINE JOBS, phase 5 (Roy's jobs spec, SerpentsOath_Jobs.md 16): the halls' shops, and what changes in the towns' online.
// ONLINE ONLY: jobplaces.js installs it, only online (main.js); the campaign's Shops are never wrapped, so every town sells there
// exactly as before (spec 16.4, decision 1.8).
//   job_trainer   (16.2; the skill economy, Roy 30.10: skillecon.js) every skill of the hall's job that is ever paid for (the
//                 mage: the shared ones and her path's): job 1 at JOB1_PRICE (affordable early), above it only once its quest
//                 is done (a lesson x1.5, an ultimate's trial x2, Teucer's arrows x1.5; through the server: lessons.js
//                 g.skillEcon, learn_job_skill); a lesson of a later phase "comes later", a priest's skill names its town;
//                 a gift (the oath's, an advancement's, the Herald's Road's) is never sold
//   job_outfitter (16.3) the job's weapons and off hands of [level - 10, level + 5], made at her level inside each piece's own
//                 window (the generator's, so to 300), the starter pieces always; Lykos adds the warrior's catalog weapons and
//                 shields; Teucer sells bronze arrows and makes the others from materials (6.2a) once their quest is done
//   priests       (16.4) online they stop teaching the jobs' skills (the shared ones stay: 17.1; potions, Pegasus' Bound stay), but
//                 for the skill economy's 8 (skillecon.js PRIESTS): ONE priest, in ONE town, teaches each, x3, to her active job
//   armourers     the off-hand kinds (arrows, charm, focus) are the halls' (never on a town stall)
//   weaponsmiths  keep the warrior's weapons, and now and then one job weapon on the rack (one at most a day)
//   townLevel     the halls' shops follow her level to 300 (the towns' stop at 100, as before)
import { L } from '../text.js';
import { Shops, markLevelReq } from '../shops.js';
import { SKILLS, ITEMS, GEAR, WEAPONS, iconFor, itemLevel } from '../weapons.js';
import { drachmaPrice } from '../drops.js';
import { gradeIndex } from '../progress.js';
import { BASES, BASE_IDS, CATS, makeId, resolve, isWeaponType, catOf } from '../catalog.js';
import { JOB_SKILLS } from './jobskills.js';
import { STYLE_JOB } from './jobs.js';
import { NAMED, JOB_OF_CAT, namedId } from './jobarms.js';
import { questOnly } from './questskills.js';
import * as T from '../terrain.js';
import { SOURCE, PRIESTS } from './skillecon.js';
import { LESSON_Q_BY, MASTER } from './jobs/lessons_all.js';
import { isStaff } from './staffrole.js';
import { registerHallSets, weaponShelf, clothShelf, potionShelf, isHallVendorRole, isHallSetId } from './hallwares.js'; // village175 (Roy 14.11): weapons and clothes 10-40, a clothier and a potion seller
import { online as client } from './client.js';
import { serverKnows as potionsKnown, setServerIds as setPotionIds } from '../potions.js';

// potions178 (Roy 15.11): the new draughts (potions.js LINES) are sold online only once the server lists them (migration
// 20261216100000_potions178.sql: private.ac_items and public.potion_ids()); until it answers with them every shop sells the old
// twenty as before. Asked when the shops are installed and again (at most once a minute) when a shop opens while unknown.
let potAsked = -1e9;
function askPotionIds() {
  const now = Date.now(); if (potionsKnown() || now - potAsked < 60000) return; potAsked = now;
  try { Promise.resolve(client.rpc('potion_ids', {})).then((v) => setPotionIds(v), () => {}); } catch { /* no server: the old twenty */ }
}

const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
const mat = (id, n) => ({ id, n, name: ITEMS[id]?.name || L(id, id), icon: iconFor(id) });
const lvLine = (n) => L(`החל מרמה ${n}`, `From level ${n}`);
const jobOfBase = (d) => d.job || JOB_OF_CAT[d.cat] || (STYLE_JOB[CATS[d.cat]?.style]) || 'warrior';
const isWarCat = (c) => c === 'shield' || (isWeaponType(c) && !STYLE_JOB[CATS[c]?.style] && !JOB_OF_CAT[c]);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// Teucer's arrows (6.2a): the quest that teaches each, and what he asks to make a quiver (bronze arrows: bought outright)
export const ARROW_RECIPES = {
  arc_scythian_arrows: { quest: 'q_arrows_scythian', mats: [['m_feather', 20], ['m_bronze', 10]], d: 600 },
  arc_gryphon_arrows: { quest: 'q_arrows_gryphon', mats: [['m_feather', 40], ['m_bronze', 20]], d: 4000 },
  arc_hydra_arrows: { quest: 'q_arrows_hydra', mats: [['m_feather', 60], ['m_bronze', 30]], d: 12000 },
  arc_apollo_arrows: { quest: 'q_arrows_apollo', mats: [['m_feather', 80], ['m_bronze', 40]], d: 30000 },
};

export function installJobShops(g) {
  const P = Shops.prototype;
  if (P._jobs) return; P._jobs = true;
  registerHallSets(); // (village175: the rogue's and the mage's clothes under level 40, hallwares.js)
  askPotionIds(); // (potions178)
  const townLevel0 = P.townLevel, stock0 = P.stock, state0 = P.state;
  P.townLevel = function (npc) { return npc?.hall ? Math.max(1, Math.min(300, this.g.hero?.level || 1)) : townLevel0.call(this, npc); };
  P.stock = function (npc) {
    const H = this.g.hero;
    if (npc?.role === 'priest' || npc?.role === 'job_potions') askPotionIds(); // (potions178)
    if (npc?.role === 'job_trainer' || npc?.role === 'job_outfitter' || isHallVendorRole(npc?.role)) {
      const out = npc.role === 'job_trainer' ? trainer(this.g, npc) : npc.role === 'job_outfitter' ? outfitter(this, npc) : npc.role === 'job_clothier' ? clothier(this, npc) : potionShelf(H, this.townLevel(npc));
      // shop174 (Roy 14.11: "everything can be bought"): a weapon or a piece of gear above her level is sold too, marked (shops.js
      // markLevelReq); a skill and a draught still wait for their level; a skill she knows is not listed
      const lvOk = (o) => H.noLocks || (o.min || 1) <= H.level || o.kind !== 'skill'; // (potions178, Roy 15.11: a draught waits for no level either)
      for (const o of out) if (o.can !== false) o.can = (!o.owned || o.kind === 'weapon' || o.kind === 'gear') && o.price.every((c) => H.count(c.id) >= c.n) && lvOk(o);
      if (npc.role === 'job_potions') this.qtyOffers(out); // (a number of a draught at once, as at a temple: shops.js qtyOffers)
      return decorate(this.g, markLevelReq(H, out).filter((o) => !(o.kind === 'skill' && o.owned)));
    }
    let out = stock0.call(this, npc).filter((o) => !isHallSetId(o.id)); // (village175: the halls' new clothes are the clothiers' own, never on a town's rack)
    // Roy 05.11 (A): online has no shared skill path: a town's priest and the travelling trader teach no skill that belongs to no
    // job (the Path of Ascent, the campaign's temple book, Pegasus' Bound); the priest's job skills (the economy's 8) stay
    out = out.filter((o) => !(o.kind === 'skill' && !JOB_SKILLS[o.id]));
    if (npc?.role === 'priest') { out = out.filter((o) => !(o.kind === 'skill' && JOB_SKILLS[o.id])); out.unshift(...priestOffers(this.g, npc).filter((o) => !o.owned)); } // (shop174: a skill she knows is not listed) // 16.4: the jobs' skills are the halls' (but the economy's 8: priestOffers)
    else if (npc?.role === 'armourer') out = out.filter((o) => !(o.kind === 'gear' && JOB_OF_CAT[catOf(o.id)]));
    else if (npc?.role === 'weaponsmith') { let n = 0; out = out.filter((o) => { const w = o.kind === 'weapon' && WEAPONS[o.id]; if (!w || !STYLE_JOB[w.style]) return true; return n++ < 1; }); }
    return decorate(this.g, out);
  };
  // the skill economy (Roy 30.10): a skill above job 1 (a lesson's, an ultimate's, an arrow quest's, a priest's) is paid on the
  // server (lessons.js g.skillEcon.learn -> learn_job_skill, which checks the quest and takes the fee from her purse), so its
  // buy answers later: a promise of the shop's new state (ui.js openShop waits for it); a job-1 skill is bought as before
  const buy0 = P.buy;
  P.buy = function (npc, key, qty) {
    const g = this.g, econ = g.skillEcon;
    if (econ && (npc?.role === 'job_trainer' || npc?.role === 'priest') && String(key).startsWith('s:')) {
      const o = this.stock(npc).find((x) => x.key === key), src = o?.kind === 'skill' && SOURCE[o.id];
      if (src && src.sold && src.src !== 'hall') { if (!o.can) return false; return econ.learn(o.id).then((r) => { if (!r?.ok) return false; g.jobs?.fileSkill?.(o.id); return this.state(npc); }); }
    }
    const r = buy0.call(this, npc, key, qty);
    if (r && String(key).startsWith('s:')) g.jobs?.fileSkill?.(String(key).slice(2)); // Roy r37: another profession's skill goes where it works (jobs.js)
    return r;
  };
  P.state = function (npc) {
    const r = state0.call(this, npc);
    if (npc?.hall) { r.title = npc.shopTitle || r.title; r.intro = npc.intro || r.intro; if (npc.mats) r.wallet = [...r.wallet, ...npc.mats.map((id) => ({ id, n: this.g.hero.count(id), name: ITEMS[id]?.name || L(id, id), icon: iconFor(id) }))]; }
    return r;
  };
  return { ARROW_RECIPES };
}

// Roy r36: every offer of every shop online. A skill carries its profession's tag (skillprof.js). Roy r37: one of another
// profession is SOLD after a question: `profOther` (its tag red), a note that it is not of her profession, and `confirm` (the
// dialog ui.js openShop shows before it buys); a profession's skill before she has a profession stays refused (`can` false,
// the note says why). A weapon or off hand of her job carries its stat requirements (jobs.js gearReqs: shown in the list,
// met plain and unmet red); bought, it waits in the satchel until she meets them. Roy 05.11: a weapon or off hand that is not
// for her (another job's, or hers over her stats) carries `unfit` (jobs.js fitNote): a line on the offer, before she buys, and
// a message when she buys it (shops.js buy). It is still sold: the trade between the jobs is the point (Roy r37).
function decorate(g, out) {
  const P = g.skillProf, J = g.jobs;
  for (const o of out) {
    if (o.kind === 'skill' && P) {
      o.prof = P.tag(o.id);
      const b = P.block(o.id);
      if (b?.code === 'noJob') { o.can = false; o.profBlocked = b.code; o.note = b.text; }
      else if (b?.code === 'otherProf') { o.profOther = b.code; if (!o.note) o.note = b.text; if (!o.owned) o.confirm = P.ask(o.id); }
    } else if ((o.kind === 'weapon' || o.kind === 'gear') && J?.gearReqs) { o.reqs = J.gearReqs(o.id); o.unfit = J.fitNote?.(o.id) || null; } // (Roy 05.11: unfit, a line on the offer and a message as she buys it: shops.js buy)
  }
  return out;
}
// her standing in a profession: the active one's tier and path, her second job's own, else job 1 and no path (Roy r37: another
// profession's skills are bought by that profession's tier: its job-1 skills by anyone with a profession)
function standing(g, j) {
  const J = g.jobs, row = g.onlineStats?.jobs?.[j];
  if (J?.active === j) return { tier: J.tier || 1, path: J.path || null };
  return { tier: (row && !row.archived && row.tier) || 1, path: (row && !row.archived && row.path) || null };
}

// 16.2, and the skill economy (Roy 30.10, skillecon.js SOURCE): every skill of the hall's job that is paid for
const placeName = (id) => T.PLACES[id]?.name || L(id, id);
const L3 = (he, en, es) => ({ he, en, es: es ?? en });
function questNote(src) {
  if (src.src === 'lesson') { const q = LESSON_Q_BY[src.quest], M = MASTER[q?.giver?.role]; return q ? L3(`אחרי ${q.title.he} (אצל ${M?.n.he || ''})`, `After ${q.title.en} (from ${M?.n.en || ''})`, `Después de ${q.title.es} (con ${M?.n.es || ''})`) : null; }
  if (src.src === 'arrow') return L3('אחרי המשימה של טאוקרוס שמלמדת אותו', "After Teucer's quest that teaches it", 'Después de la misión de Teucro que la enseña');
  return L3('קודם ניסיון האולטימייט', "First the ultimate's trial", 'Primero la prueba del definitivo');
}
function trainer(g, npc) {
  const H = g.hero, J = g.jobs, j = npc.job, staff = isStaff(), out = []; // (Roy r36: staff buy every job's skills, of every tier)
  // Roy r37: with a profession she buys at every hall: another profession's skills by her standing in it (standing: job 1
  // unless it is her second job), after the shop's question (decorate); before a profession, nothing here (the first oath first)
  const mine = !!J?.active || staff, st = standing(g, j), tier = staff ? 5 : mine ? st.tier : 0, path = staff ? null : mine ? st.path : null;
  const done = (q) => !!g.quests?.done?.has(q);
  for (const [id, ov] of Object.entries(JOB_SKILLS)) {
    const s = SKILLS[id], src = SOURCE[id]; if (ov.job !== j || !s || !src) continue; // (phase 6: a skill the table marks as new is sold once it is in the game: jobt1.js adds the first tier's)
    if (!src.sold || questOnly(id)) continue; // a gift (the oath's, an advancement's, a quest's: the Herald's Road's moves, questskills.js) is never sold
    if (j === 'mage' && ov.path && path && ov.path !== path) continue; // her path's and the shared ones (a mage still on job 1 sees both)
    const own = H.skills.includes(id), lvl = src.lvl;
    let note = null, can;
    if (!mine) { note = L('קודם להישבע שבועה ראשונה', 'Swear your first oath first'); can = false; }
    else if (src.tier > tier) { note = L(`דורש עבודה ${src.tier}`, `Needs job ${src.tier}`); can = false; }
    else if (src.src === 'priest') { const c = placeName(src.city); note = L3(`מלמד אותו רק הכוהן של ${c.he}`, `Only the priest of ${c.en} teaches it`, `Solo el sacerdote de ${c.es || c.en} la enseña`); can = false; }
    else if (!src.open) { note = L3('השיעור שלו יגיע בעדכון הבא', 'Its lesson comes in a later update', 'Su lección llegará en una próxima actualización'); can = false; }
    else if (src.quest && !done(src.quest) && !own) { note = questNote(src); can = false; }
    else if (lvl > H.level) note = lvLine(lvl);
    out.push({ key: 's:' + id, id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(id), rarity: ov.ult ? 'legendary' : 'epic', mana: s.mana, cd: s.cd,
      price: [coin(src.price)], owned: own, min: lvl, note, ...(can === false ? { can } : {}), tier: src.tier, src: src.src });
    g.jobExt?.[j]?.trainer?.(id, out[out.length - 1]); // phase 7 hook (Roy 28.10, 7.3): a job's own price or gate on a skill (js/online/jobs/*)
  }
  return out.sort((a, b) => a.tier - b.tier || a.min - b.min);
}
// the skill economy (Roy 30.10, proposal 2.2): this town's priest teaches his skill of skillecon.js PRIESTS, x3 (Roy r37: to any
// profession, by her standing in its own; another profession's asks first)
function priestOffers(g, npc) {
  const H = g.hero, J = g.jobs, out = [];
  if (!J?.active) return out; // (a profession's skills wait for a profession: jobtree.js profBlockCode 'noJob')
  for (const id of Object.keys(PRIESTS)) {
    const src = SOURCE[id], s = SKILLS[id]; if (!src || !s || src.city !== npc.place) continue; // Roy r37: every profession's (another's asks first: decorate)
    const st = standing(g, src.job);
    if (src.path && st.path && src.path !== st.path) continue;
    const own = H.skills.includes(id);
    let note = null, can;
    if ((st.tier || 1) < src.tier) { note = L(`דורש עבודה ${src.tier}`, `Needs job ${src.tier}`); can = false; }
    else if (src.lvl > H.level) note = lvLine(src.lvl);
    const o = { key: 's:' + id, id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(id), rarity: 'epic', mana: s.mana, cd: s.cd, price: [coin(src.price)], owned: own, min: src.lvl, note, tier: src.tier, src: 'priest' };
    o.can = can !== false && !own && H.count('drachma') >= src.price && (H.noLocks || src.lvl <= H.level);
    out.push(o);
  }
  return out;
}

// 16.3: the job's pieces round her level, the starters always
function outfitter(shops, npc) {
  const g = shops.g, H = g.hero, j = npc.job, lv = shops.townLevel(npc), out = [], seen = new Set();
  const add = (id, o = {}) => {
    if (!id || seen.has(id)) return; const x = resolve(id); if (!x) return; seen.add(id);
    const weapon = !!WEAPONS[id], d = x;
    out.push({ key: (weapon ? 'w:' : 'g:') + id, id, kind: weapon ? 'weapon' : 'gear', name: d.name, desc: d.desc, icon: iconFor(id), rarity: d.rarity || 'common', style: d.style, slot: d.slot,
      price: o.price || [coin(drachmaPrice(itemLevel(d), { gear: !weapon, grade: gradeIndex(d.rarity) }))], owned: weapon ? H.weapons.includes(id) : H.gearOwned.includes(id), min: d.minLevel || 1,
      note: o.note || ((d.minLevel || 1) > H.level ? lvLine(d.minLevel) : null), ...(o.can === false ? { can: false } : {}) });
  };
  const inJob = (x) => (JOB_OF_CAT[x.cat] || 'warrior') === j;
  // the named pieces (6.2-6.5) whose window meets [lv - 10, lv + 5], made at her level in it; the starters at their own
  for (const x of NAMED) {
    if (!inJob(x) || x.reward || x.cat === 'arrows') continue;
    const d = BASES['sa_' + x.id]; if (!d || d.retired) continue; // (combat93: the paired blades are not sold any more)
    if (x.starter) add(namedId(x.id));
    if (d.lvl > lv + 5 || d.max < lv - 10) continue;
    add(makeId(d.id, Math.max(d.lvl, Math.min(d.max, lv)), d.grade | 0));
  }
  if (j === 'warrior') { // Lykos (16.2): and the warrior's catalog weapons and shields of her level (a handful, the same all day)
    const day = shops.day(), pool = [];
    for (const b of BASE_IDS) { const d = BASES[b]; if (d.signature || d.noRoll || !isWarCat(d.cat) || d.lvl > lv + 4 || d.max < lv - 12 || jobOfBase(d) !== 'warrior') continue; pool.push(d); }
    pool.sort((a, b) => hash(a.id + day) - hash(b.id + day));
    for (const d of pool.slice(0, 8)) add(makeId(d.id, Math.max(d.lvl, Math.min(d.max, lv))));
  }
  if (j === 'archer') { // Teucer (16.4, 6.2a): bronze arrows for drachmas; the others made from materials once she knows how
    add(namedId('arc_bronze_arrows'));
    for (const [aid, R] of Object.entries(ARROW_RECIPES)) {
      const x = NAMED.find((n) => n.id === aid); if (!x) continue;
      const known = !!g.quests?.done?.has(R.quest);
      add(namedId(aid), { price: [...R.mats.map(([m, n]) => mat(m, n)), coin(R.d)], note: known ? L('טאוקרוס מכין אותם מחומרים', 'Teucer makes them from materials') : L('צריך קודם את המשימה שמלמדת להכין אותם', 'First the quest that teaches how to make them'), ...(known ? {} : { can: false }) });
    }
  }
  for (const id of weaponShelf(j)) add(id); // village175 (Roy 14.11: "weapons from level 10 to level 40"): the job's weapons and off hands at 10, 15 ... 40 (hallwares.js)
  g.jobExt?.[j]?.outfitter?.(add, lv); // phase 7 hook (Roy 28.10, 16.3): a job's own pieces (js/online/jobs/*: the rogue's set)
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'weapon' ? -1 : 1) || a.min - b.min);
}
// village175 (Roy 14.11: "clothes from level 10 to level 40; not everything has to be a perfect set, but it can be"): the clothier of
// a master's village: helmet, body armour, boots and the back slot at 10, 15 ... 40 (hallwares.js clothShelf), a piece of the job's
// own set where it has one; priced like the armourers' (drops.js drachmaPrice by item level and grade), Normal grade
const SLOT_ORD = { head: 0, body: 1, feet: 2, back: 3 };
function clothier(shops, npc) {
  const H = shops.g.hero, out = [];
  for (const id of clothShelf(npc.job)) {
    const d = resolve(id); if (!d) continue;
    out.push({ key: 'g:' + id, id, kind: 'gear', name: d.name, desc: d.desc, icon: iconFor(id), rarity: d.rarity || 'common', slot: d.slot,
      price: [coin(drachmaPrice(itemLevel(d), { gear: true, grade: gradeIndex(d.rarity) }))], owned: H.gearOwned.includes(id), min: d.minLevel || 1,
      note: (d.minLevel || 1) > H.level ? lvLine(d.minLevel) : null });
  }
  return out.sort((a, b) => a.min - b.min || (SLOT_ORD[a.slot] ?? 9) - (SLOT_ORD[b.slot] ?? 9));
}
