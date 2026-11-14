// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 4.4, 7.1-7.3, 11 "job 2-5", 12, 13; Roy 28.10: "make it look
// good"): the mage's tiers 2-5 (levels 40-300), both paths, made playable. ONLINE ONLY: main.js installs it only in online mode
// (after jobt1.js); the campaign's SKILLS records are only changed here, so the campaign never sees any of it.
//   the new ones (37)   js/online/jobs/mage_skills.js: catalog entries cast on the combat core through their own packs; here
//                       they are registered (SKILLS, the cast table, the packs, the icons) like jobt1.js's
//   the old ones (35)   keep their casts and looks; their numbers follow the tables (magedata.js MT): cooldown, mana by her
//                       level (7.2; an ultimate 250), damage = the table's BEU x tierK x JOB_MUL.mage (7.1); the old ones with
//                       a party version (11 "גרסת פארטי") get it: Holy Heal's share (job 1's), Hera, the Dome, the Phoenix,
//                       the Prophecy, Gaia's Embrace, Phoenix Blood, the Mantle, the Furnace, Chronos Guard, Elysium's Judgment
//   the tier's knob     13.4 knob 1 by tier and path: JOB_MUL.mage = job 1's x magedata.js TIER_MUL[path][tier] while she is a
//                       mage of that tier (tools/jobsim_mage.mjs; balance-mage.md)
//   the basic spells    each tier's own, in place of Hecate's Spark: her path's newest one she has (11: "each job brings a new,
//                       stronger basic spell"); a .75 s cast, no cooldown, the table's flat mana (magedata.js basicMana)
//   the masteries       11 "שליטה אוטומטית", per tier and path (magedata.js MASTERY)
//   the reactions       12.1-12.2: frozen + a heavy blow = shatter (+60%, ice shards round it); lightning on a marked foe
//                       jumps to every marked one within 12 m; fire on a chilled foe (or ice on a burning one) = a steam burst;
//                       Elemental Overload, Spell Echo, the Theurgy's +6% on a foe with two elements
//   healing             4.4: a share of the target's max HP x HealMult (1 + INT x .001 + LUK x .00025), x the masteries, the
//                       Asclepius set (on allies), the Rod (+15%) / the Staff of Paean (+20%); crit x1.5 by her crit chance
//   the named items     6.4 specials jobarms.js left as stubs: the Thyrsus, Tiresias' Staff, Circe's Wand, the Rod of Asclepius,
//                       the Sibylline Book, Hecate's Mirror, the Key of Hecate, Ouranos' Wand, the Staff of Paean
import * as THREE from '../../three.module.min.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SKILLS, EXTRA_ICONS, iconFor } from '../../weapons.js';
import { toSkill, CAT } from '../../skillcat.js';
import { catalogTile } from '../../skillicons.js';
import { PACKS, castCatalog } from '../../skillpacks/index.js';
import { addCast } from '../../skills.js';
import { BOOK_CAST } from '../../skillbook.js';
import { skillBase } from '../../rpg.js';
import { setCounts } from '../../catalog.js';
import { audio } from '../../audio.js';
import { orbMesh } from '../jobmodels.js';
import { LOOKS, SHAPE_OF, flyLook, twinOf } from './mage_bolts.js'; // Roy 30.10: each basic spell its own projectile (was one orb in eight colours)
import { T1, JOB_MUL, STATUS, tierK, manaFor } from '../jobt1data.js';
import { MT, ULT_MANA, basicMana, TIER_MUL, masteryOf, healMult, HEAL, PARTY, EL_OF, OVERLOAD, ECHO, SET_HECATE, SET_ASCLEPIUS } from './magedata.js';
import { NEW, NEW_BY, RUN, ICON, MG, BASIC_IDS, segDist, ray } from './mage_skills.js';
import { installAllies } from './allies.js';
import { installMageQuests } from './mage_quests.js';
import { hitR } from '../../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return Math.abs(d); };
const hand = (p) => { const h = p.rig?.handR; if (h) { const v = V3(); h.getWorldPosition(v); return v; } return V3(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + 1.25, p.pos.z + Math.cos(p.facing) * .4); };
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const SRC = L('נלמד אצל הסיבילה במקדש הקטה (האולטימייט: אצל המדריכה, אחרי הניסיון שלו), או ניתן בעלייה בעבודה', "Taught by the Sibyl at the Temple of Hecate (the ultimate: by the master, after its trial), or given with the tier");
const ELS = ['fire', 'ice', 'lightning'];
// the old skills' blows on one foe in units of their power (skillbook.js / skills.js casts) and the share their burn carries
const MOLD = {
  blizzard: { per: 8, fields: ['power'] }, // (4 s, a tick every .5 s)
  meteor: { per: 1, fields: ['power'], dot: { field: 'burn', time: (s) => s.time || 4, share: .3 } },
  thunder: { per: 1, fields: ['power'] },
  iceprison: { per: 1, fields: ['power'] },
  chimaera: { per: 5.6, fields: ['power'], dot: { field: 'burn', time: (s) => (s.time || 4) + 1.4, share: .3 } }, // (a tick every .25 s in its 1.4 s of flame)
};
// the first two skills of each tier and path, given with the tier (16.2: "the first two of each job free on advancing")
export const TIER_GIFTS = {
  hecate: { 2: ['blizzard', 'mag_twin_bolt'], 3: ['skill_031', 'mag_triad_bolt'], 4: ['skill_041', 'mag_moonfire_bolt'], 5: ['mag_primordial_flame', 'mag_chaos_shard'] },
  asclepius: { 2: ['heal_asclepius_touch', 'heal_serpent_dart'], 3: ['heal_holy_lance', 'heal_dawn_ray'], 4: ['heal_paean', 'heal_laurel_dart'], 5: ['heal_panacea', 'heal_elysian_dart'] },
};

export function installMage(g, { ui } = {}) {
  if (g.mage) return g.mage;
  const J1 = g.jobT1; if (!J1) return null; // (jobt1.js first: its statuses, its spark, its weapon rule)
  const T1S = J1.T1S, A = installAllies(g);
  const now = () => g.time || 0;
  const BASE_MUL = JOB_MUL.mage, T1_0 = Object.fromEntries(Object.entries(T1).map(([id, x]) => [id, { beu: x.beu, cd: x.cd }])), ST_0 = { chill: STATUS.chill.dur, shock: STATUS.shock.dur };
  // her state here: the Overload, the Echo, the last spell's element, the basic spells' rhythm
  const S = { ovUntil: -1, ovEls: new Set(), echo: 0, lastEl: null, lastBasic: -9, recent: {}, tier: 1, path: null, M: masteryOf(null, 1) };
  const mageOn = () => g.jobs?.active === 'mage';
  const MB = {}; // each MT skill's budget now (the table's, x a mastery)

  // ------------------------------------------------------------------ the new skills: SKILLS records, casts, packs, icons
  for (const d of NEW) {
    const T = MT[d.id], ult = !!T.ult, e = { ...d, lvl: T.lvl, cost: T.cost, budget: T.beu, slot: ult ? 'ult' : 'job', ult: ult ? d.ult || 2 : undefined, seg: 0, mana: ult ? ULT_MANA : T.basic ? basicMana(T.cost) : manaFor(T.cost, T.lvl, T.tier), cdS: T.cd || .01, k: tierK(T.lvl, T.tier), ready: true, vfx: 'vfx_' + d.id, sfx: 'sfx_' + d.id, icon: 'icon_' + d.id, node: { req: [] } }; // (node: toSkill's SOURCE asks an ultimate's prerequisite; ours have none)
    e.hits = (d.hits || []).map((h) => ({ ...h, beu: +(h.beu * T.beu).toFixed(4) })); e._b0 = { budget: T.beu, hits: e.hits.map((h) => h.beu) };
    const s = toSkill(e);
    s.anim = d.anim; s.source = SRC; s.cd = T.cd; s.unlock = T.lvl; s.onMove = !!d.onMove; s.carry = !!d.carry; s.jobT1 = true; s.mageT = T.tier; s.tags = d.tags; if (ult) s.ult = true;
    SKILLS[d.id] = s;
    PACKS[d.id] = { run: (c) => { const K = c.kit?.raw, was = K?.owner; if (K) K.owner = null; try { return RUN[d.id](c); } finally { if (K) K.owner = was; } }, icon: ICON[d.id] }; // (c.kit.raw's pieces outlive the cast: the pack may run inside the cast's own kit call)
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
  }
  // Breath of Asclepius asks first whether anyone has fallen (no mana, no cooldown for nothing)
  SKILLS.heal_breath_of_asclepius.onCast = (gg, p, sk) => {
    if (!A.fallen({ r: HEAL.heal_breath_of_asclepius.r })) { g.floatAt?.(p.pos, L('אין מי להקים', 'No one to raise'), 'miss', 2.4); return false; }
    const c = castCatalog(gg, sk.id, null, true); p.castSerial = c.serial; return true;
  };
  // the old ones: as the campaign has them (what their numbers are worked out from)
  const ORIG = {};
  for (const id of Object.keys(MT)) if (!NEW_BY[id] && SKILLS[id]) { ORIG[id] = { ...SKILLS[id] }; SKILLS[id].needs = null; SKILLS[id].jobNeeds = MT[id].needs || null; SKILLS[id].mageT = MT[id].tier; }

  // ------------------------------------------------------------------ the numbers by her level, tier and path (7.1, 7.2, 13.4)
  let key = '';
  const unit = () => { const H = g.hero, W = H?.W; return W ? skillBase(W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true, tags: ['magic'] }) : 1) : 1; };
  const kNow = (id) => tierK(g.hero?.level || 1, MT[id]?.tier || (T1[id] ? 1 : S.tier)) * (JOB_MUL.mage || 1); // (a skill: its own tier window; a reaction: the tier she holds)
  function refresh(force) {
    const H = g.hero, J = g.jobs; if (!H) return;
    const on = mageOn(), tier = on ? J.tier || 1 : 1, path = on && tier >= 2 ? J.path || 'hecate' : null, L0 = H.level || 1, u = unit();
    const k2 = `${L0}|${tier}|${path}|${on}|${H.weapon}|${Math.round(u * 100)}`; if (k2 === key && !force) return; key = k2;
    S.tier = tier; S.path = path; const M = S.M = masteryOf(path, tier);
    // the tier's knob (13.4), then job 1's numbers again with the masteries in them (jobt1.js reads T1)
    JOB_MUL.mage = BASE_MUL * (path ? TIER_MUL[path][tier] || 1 : 1);
    for (const [id, x] of Object.entries(T1_0)) { if (T1[id].job !== 'mage') continue; T1[id].beu = x.beu * (M.beu[id] || 1); T1[id].cd = x.cd; }
    T1.heal.cd = Math.max(4, T1_0.heal.cd + (M.healCd || 0));
    STATUS.chill.dur = ST_0.chill + (M.statusDur || 0); STATUS.shock.dur = ST_0.shock + (M.statusDur || 0);
    J1.refresh(true);
    for (const [id, T] of Object.entries(MT)) {
      const s = SKILLS[id]; if (!s) continue;
      const K = tierK(L0, T.tier) * JOB_MUL.mage; // (the skill's own tier window: jobt1data.js)
      let cd = T.cd; if (id === 'heal_asclepius_touch') cd += M.touchCd || 0; if (id === 'prophecy' && heldNamed('mag_sibylline_book')) cd *= .9;
      s.cd = cd; s.mana = T.ult ? ULT_MANA : T.basic ? basicMana(T.cost) : manaFor(T.cost, L0, T.tier);
      const e = s.cat; if (e) { e.cdS = cd || .01; e.mana = s.mana; e.k = K; }
      const B = MB[id] = T.beu * (M.beu[id] || 1);
      if (!T.beu) continue;
      if (e && (CAT[id] || NEW_BY[id])) { // a catalog skill (a Path of Ascent one moved to the job, or a new one): its blows and burn scaled to the budget
        const b0 = (e._b0 ||= { budget: e.budget, hits: (e.hits || []).map((h) => h.beu), dot: e.dot?.beu });
        const f = B / Math.max(.001, b0.budget); (e.hits || []).forEach((h, i) => { h.beu = +(b0.hits[i] * f).toFixed(4); }); if (e.dot && b0.dot != null) e.dot.beu = +(b0.dot * f).toFixed(4); e.budget = B;
        s.power = +((e.hits?.[0]?.beu || 0) * K).toFixed(3);
      } else if (MOLD[id] && ORIG[id]) { // an old one: its power fields so its blows on one foe come to (1 - the burn's share) of the budget
        const o = ORIG[id], Mo = MOLD[id], share = Mo.dot?.share || 0, f = B * K * (1 - share) / Math.max(.001, o.power * Mo.per);
        for (const fl of Mo.fields) if (o[fl] != null) s[fl] = +(o[fl] * f).toFixed(4);
        if (Mo.dot) { const tm = Mo.dot.time(o), lvlMul = 1 + (L0 - 1) * .06; s[Mo.dot.field] = +(B * K * share * u / (tm * lvlMul)).toFixed(3); }
      }
    }
    // the party versions' own numbers on the old records (the casts read them)
    if (SKILLS.hera) Object.assign(SKILLS.hera, { boost: PARTY.hera.power, ward: PARTY.hera.ward, time: PARTY.hera.time });
    if (SKILLS.sunshield) Object.assign(SKILLS.sunshield, { time: PARTY.sunshield.immune, radius: PARTY.sunshield.r, power: .05 });
    if (SKILLS.phoenix) Object.assign(SKILLS.phoenix, { heal: PARTY.phoenix.rise, safe: PARTY.phoenix.safe });
    if (SKILLS.prophecy) Object.assign(SKILLS.prophecy, { radius: PARTY.prophecy.r, time: PARTY.prophecy.time + (heldNamed('mag_tiresias_staff') ? 4 : 0), crit: PARTY.prophecy.crit });
  }
  let acc = 0;
  g.updaters?.push({ fn: (dt) => { if ((acc += dt) < .5) return; acc = 0; refresh(); hookCore(); hookJobs(); gifts(); thyrsus(); } });
  setTimeout(() => refresh(true), 0);

  // ------------------------------------------------------------------ the named items she holds (6.4: the stubs jobarms.js left)
  function heldNamed(id) { const H = g.hero, sp = g.jobArms?.specOf; if (!H || !sp) return false; return sp(H.weapon)?.id === id || sp(H.gear?.shield)?.id === id; }
  const reactK = () => 1 + (heldNamed('mag_key_of_hecate') ? .15 : 0) + (heldNamed('mag_ouranos_wand') ? .20 : 0);
  const setPieces = (sid) => { try { return setCounts(g.hero).counts[sid] | 0; } catch { return 0; } };
  let thyAcc = 0;
  function thyrsus() { // +5% attack speed to the party near her, while she holds it (a short blessing renewed)
    if ((thyAcc += .5) < 4) return; thyAcc = 0; if (!mageOn() || !heldNamed('mag_thyrsus')) return;
    A.many(A.list({ r: 10 }), { k: 'buff', id: 'thyrsus', atkSpeed: .05, time: 5, color: '#b06ae8' });
  }

  // ------------------------------------------------------------------ healing (4.4)
  function healK(h, o = {}) {
    const al = g.onlineStats?.alloc || {}, M = S.M;
    let k = healMult(al.int | 0, al.luk | 0) * (1 + (M.heal || 0)) * (o.t12 ? 1 + (M.healT12 || 0) : 1);
    k *= 1 + (heldNamed('mag_rod_of_asclepius') ? .15 : 0) + (heldNamed('mag_staff_of_paean') ? .20 : 0);
    if (h && h.kind !== 'self') k *= 1 + (SET_ASCLEPIUS[Math.min(5, setPieces('asclepius_vestments'))] || 0);
    if (!o.noCrit && Math.random() < Math.min(.85, g.hero?.stats?.crit || 0)) { k *= 1.5; o.crit = true; }
    return k;
  }
  const healFx = (h, pct, o = {}) => ({ k: 'heal', pct: pct * healK(h, o), over: S.M.overShield || 0 });
  // a damage skill's heal: share of the damage it dealt (its blows' BEU x her unit now), to whom `who` names
  function leech(c, foes, beu, share, who, r = 8) {
    const amount = foes.length * beu * (c.k || kNow(c.id)) * unit() * share * (1 + (S.M.heal || 0)); if (!(amount > 0)) return;
    const at = c.primary?.pos || foes[0]?.pos || g.player.pos;
    let hs = [];
    if (who === 'lowest') { const h = A.lowest({ r }); if (h) hs = [h]; }
    else if (who === 'nearTarget') { const l = A.list({ r, at }).sort((a, b) => flat(a.pos, at) - flat(b.pos, at)); if (l[0]) hs = [l[0]]; }
    else if (who === 'aroundTarget') hs = A.list({ r, at });
    else if (who === 'split') { hs = A.list({ r, at }); }
    const each = who === 'split' ? amount / Math.max(1, hs.length) : amount;
    for (const h of hs) { const k = h.kind !== 'self' ? 1 + (SET_ASCLEPIUS[Math.min(5, setPieces('asclepius_vestments'))] || 0) : 1; A.apply(h, { k: 'heal', pct: each * k / Math.max(1, h.maxHp), over: S.M.overShield || 0 }); }
  }
  const party = (r, fx) => { for (const h of A.list({ r })) { const x = typeof fx === 'function' ? fx(h) : fx; for (const f of Array.isArray(x) ? x : [x]) A.apply(h, f); } };

  // ------------------------------------------------------------------ the elements on a foe (12.1) and the reactions (12.2)
  const mg = (e) => (e._mg ||= {});
  const dur = () => 5 + (S.M.statusDur || 0);
  function elOn(e, el) {
    if (!e || !ELS.includes(el)) return; mg(e)[el] = now() + dur(); S.recent[el] = now();
    if (S.ovUntil > now()) S.ovEls.add(el);
  }
  const elsOn = (e) => { const m = e?._mg; if (!m) return []; const t0 = now(); return ELS.filter((el) => m[el] > t0); };
  const frozen = (e) => (e.stunT || 0) > 0 && (mg(e).ice > now() || mg(e).az > now());
  function chill(e) { if (!alive(e)) return; T1S.chill(g, e, g.skillCore); elOn(e, 'ice'); }
  function shock(e) { if (!alive(e)) return; T1S.shock(g, e); elOn(e, 'lightning'); }
  function frozenFor(e, tm) { mg(e).az = now() + tm; elOn(e, 'ice'); }
  function consume(e) { // Elemental Convergence: every element on it, taken off it
    const used = elsOn(e), m = mg(e);
    for (const el of used) m[el] = 0;
    if (used.includes('fire') && e._sk) e._sk = e._sk.filter((s) => s.kind !== 'burn');
    if (used.includes('ice') && e._t1) e._t1.chill = null;
    if (used.includes('lightning') && e._t1) e._t1.shock = 0;
    return used;
  }
  function blind(e, tm, k) { e._blind = now() + tm; e._blindK = (e.boss || e.T?.boss) ? k / 2 : k; g.floatAt?.(e.pos, L('מסונוור', 'Blinded'), 'miss', (e.T?.height || 2) + .3); }
  function strip(e) { // Dispel: one blessing off a foe (Cutpurse's rule, jobt1.js, without the theft)
    const t0 = now();
    if (e.buffUntil > t0) { e.buffUntil = 0; e.buffK = 1; if (e.slow < 0) e.slow = 0; return 'rage'; }
    if (e.shellUntil > t0) { e.shellUntil = 0; return 'shell'; }
    if (e.wallUntil > t0) { e.wallUntil = 0; return 'wall'; }
    return null;
  }
  const pseudo = (c) => ({ id: c.id, k: c.k, s: c.s, e: c.e, color: c.color, g, p: g.player, done: false, hitsOn: new Map(), flags: {}, set: () => new Set() });
  function dot(c, e, spec) { const core = g.skillCore; if (!core || !alive(e)) return; const sp = { ...spec }; if (sp.kind === 'burn') { sp.n += S.M.statusDur || 0; elOn(e, 'fire'); } core.dot(c.done ? pseudo(c) : c, e, sp); }

  // the blow being dealt now (its extra), set round g.hitEnemy; the reactions after it
  let cur = null, shatterOn = null;
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    const was = cur; cur = { ...extra, heavy }; shatterOn = null;
    let r; try { r = hit0(e, mul, heavy, from, extra); } finally { cur = was; }
    if (!mageOn() || !e || extra.reaction) return r;
    const el = EL_OF[extra.el] || (ELS.includes(extra.el) ? extra.el : null);
    if (r === true && el) {
      const before = elsOn(e);
      elOn(e, el); if (!extra.basicMg) S.lastEl = el;
      // fire on a chilled foe, ice on a burning one: a burst of steam (once in 4 s a foe)
      if (((el === 'fire' && before.includes('ice')) || (el === 'ice' && before.includes('fire'))) && !(mg(e).steam > now())) {
        mg(e).steam = now() + 4; const at = e.pos.clone ? e.pos.clone() : V3(e.pos.x, e.pos.y, e.pos.z);
        queueMicrotask(() => { for (const f of g.skillCore?.targets({ kind: 'circle', x: at.x, z: at.z, r: 2.5, cap: 6 }) || []) g.hitEnemy(f, .35 * kNow() * reactK(), false, at, { magic: true, el: 'water', reaction: true, knock: .4, tags: ['magic'] }); });
        g.fx?.spawn?.(V3(at.x, at.y + 1, at.z), 26, { colors: ['#ffffff', '#e8f4ff', '#ffb070'], speed: 3.5, gravity: -2, life: .9, size: .2, spread: 1 }); g.floatAt?.(at, L('אדים!', 'Steam!'), 'exp', 2.6); play('fire_boom', .4);
      }
      // lightning on a marked foe leaps to every marked one within 12 m
      if (el === 'lightning' && !extra.jumped && (e._t1?.mark > now() || e._mgProph > now())) {
        const at = { x: e.pos.x, y: e.pos.y, z: e.pos.z }, tgts = (g.enemies || []).filter((f) => f !== e && alive(f) && (f._t1?.mark > now() || f._mgProph > now()) && flat(f.pos, at) < 12).slice(0, 5);
        for (const f of tgts) { g.skillFx?.bolt?.(V3(at.x, at.y + 1.2, at.z), V3(f.pos.x, f.pos.y + 1.2, f.pos.z), { color: '#bfe4ff' }); queueMicrotask(() => g.hitEnemy(f, mul * .5 * reactK(), false, at, { ...extra, jumped: true, reaction: true })); }
        if (tgts.length) play('thunder_bolt', .4);
      }
    }
    // Circe's Wand (6.4): 3% of her blows turn an ordinary foe into a piglet for 2 s
    if (r === true && !extra.tick2 && heldNamed('mag_circe_wand') && !(e.elite || e.boss || e.T?.boss) && Math.random() < .03 && alive(e)) {
      e.stunT = Math.max(e.stunT || 0, 2); mg(e).pig = now() + 2; g.floatAt?.(e.pos, L('חזרזיר!', 'Piglet!'), 'exp', (e.T?.height || 2) + .4);
      g.fx?.spawn?.(V3(e.pos.x, e.pos.y + 1, e.pos.z), 24, { colors: ['#ffb0c8', '#ff8aa8', '#ffffff', '#6aff9a'], speed: 3, gravity: -1, life: .8, size: .16, spread: 1 }); play('magic', .7);
    }
    if (shatterOn === e) { // the shatter: ice shards round it, and the foe thaws
      shatterOn = null; e.stunT = 0; mg(e).az = 0; mg(e).ice = 0;
      const at = { x: e.pos.x, y: e.pos.y, z: e.pos.z };
      g.fx?.spawn?.(V3(at.x, at.y + 1, at.z), 30, { colors: ['#bff0ff', '#ffffff', '#6ab8ff'], speed: 6, gravity: 9, life: .8, size: .16, spread: 1 }); g.floatAt?.(at, L('ניפוץ!', 'Shatter!'), 'crit', 2.8); play('glass', 1);
      queueMicrotask(() => { for (const f of g.skillCore?.targets({ kind: 'circle', x: at.x, z: at.z, r: 3, cap: 6, not: new Set([e]) }) || []) g.hitEnemy(f, .3 * kNow() * reactK(), false, at, { magic: true, el: 'ice', reaction: true, knock: .5, tags: ['magic', 'ice'] }); });
    }
    return r;
  };
  // the blow's multiplier (the items' pre: main.js hitEnemy asks it for every blow) and crit
  const wrapItems = (v) => {
    if (!v || v._mage) return; v._mage = true;
    const pre0 = v.pre.bind(v), crit0 = v.critAdd.bind(v);
    v.pre = (e, info = {}) => {
      const P = pre0(e, info); if (!e || !mageOn() || !cur) return P;
      let k = 1; const magic = !!cur.magic || (cur.tags || []).includes('magic'), el = EL_OF[cur.el] || (ELS.includes(cur.el) ? cur.el : null), t0 = now();
      if (S.M.twoEl && el && elsOn(e).length >= 2) k *= 1 + S.M.twoEl; // the Theurgy (11, tier 3)
      if (magic && S.ovUntil > t0) k *= 1 + OVERLOAD.per * Math.min(OVERLOAD.max, S.ovEls.size); // Elemental Overload
      if (magic) { const n = setPieces('hecate_robes'); if (n >= 2) { const els = ELS.filter((x) => S.recent[x] > t0 - SET_HECATE.window).length; k *= 1 + SET_HECATE.per * (n - 1) / 4 * els; } }
      if (el && heldNamed('mag_hecate_mirror')) k *= 1.08;
      if (!cur.reaction && !(cur.tags || []).includes('shatter') && frozen(e) && (info.heavy || S.ovUntil > t0 || mg(e).az > t0)) { k *= 1 + .6 * reactK(); shatterOn = e; }
      return k === 1 ? P : { ...P, mul: P.mul * k };
    };
    v.critAdd = (e) => crit0(e) + (e?._mgProph > now() ? PARTY.prophecy.crit : 0);
  };
  const D = Object.getOwnPropertyDescriptor(g, 'items');
  let items = D?.get ? null : g.items; wrapItems(D?.get ? D.get() : items);
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => (D?.get ? D.get() : items), set: (v) => { if (D?.set) D.set(v); else items = v; wrapItems(D?.get ? D.get() : v); } });
  // a chill's freeze and a shock from job 1's own skills count as the elements too
  const chill0 = T1S.chill, shock0 = T1S.shock;
  T1S.chill = (gg, e, core) => { const r = chill0(gg, e, core); if (mageOn()) elOn(e, 'ice'); return r; };
  T1S.shock = (gg, e) => { const r = shock0(gg, e); if (mageOn()) elOn(e, 'lightning'); return r; };

  // ------------------------------------------------------------------ the core's events: elements, the Echo, the party parts
  let hooked = null, echoing = false;
  function hookCore() {
    const core = g.skillCore; if (!core || hooked === core) return; hooked = core;
    core.on((ev) => {
      if (!mageOn()) return;
      const c = ev.cast; if (!c) return;
      if (ev.type === 'status' && ev.st?.kind === 'burn') { elOn(ev.e, 'fire'); if (S.M.statusDur && !ev.st._mg) { ev.st._mg = 1; ev.st.left += S.M.statusDur; ev.st.owe = (ev.st.owe || 0) + S.M.statusDur; } } // (dmg155: the debt grows with it, skillcore.js)
      if (ev.type === 'strike' && ev.r === true && c.id === 'skill_008' && S.M.chillX > 1) { const s = c.set('chillX'); if (!s.has(ev.e)) { s.add(ev.e); for (let i = 1; i < S.M.chillX; i++) T1S.chill(g, ev.e, core); } }
      if (ev.type !== 'windup') return;
      const el = EL_OF[c.e?.el]; if (el) S.lastEl = el;
      if (heldNamed('mag_sibylline_book') && c.e?.tags?.includes('magic') && !c.s?.ult && g.hero?.cds?.[c.id] > 0) g.hero.cds[c.id] *= .9;
      // Spell Echo: the next two spells come again at half strength, a moment later
      if (S.echo > 0 && !echoing && c.s?.catalog && (c.e?.tags || []).includes('magic') && !c.s?.ult && !c.e?.basic && c.id !== 'mag_spell_echo') {
        S.echo--; const id = c.id, tg = c.tgt, wait = (c.e.dur || .6) + .25; let tt = 0;
        g.updaters?.push({ fn: (dt) => { if ((tt += dt) < wait) return; if (g.player?.dead) return false; echoing = true; try { const c2 = castCatalog(g, id, tg, false); c2.k *= ECHO.k; c2.kit.afterimage(g.player.rig, { color: '#b08aff', op: .35, life: .5 }); } finally { echoing = false; } play('magic', .5); return false; } });
      }
      partyOf(c);
    });
  }
  // the old catalog skills' party versions (11 "חדש: לכל הפארטי"): on top of what they do to her
  function partyOf(c) {
    const p = g.player, others = (r, at) => A.list({ r, at, self: false });
    switch (c.id) {
      case 'skill_016': for (let i = 0; i < 4; i++) c.at(.5 + i * .4, null, () => { const at = c.point || c.markTgt?.pos || p.pos; for (const h of A.list({ r: HEAL.skill_016.r + 1, at })) A.apply(h, healFx(h, HEAL.skill_016.per, { noCrit: true })); }); break;
      case 'skill_063': for (let i = 0; i < 5; i++) c.at(.7 + i * .6, null, () => { const at = c.point || c.markTgt?.pos || p.pos; for (const h of A.list({ r: HEAL.skill_063.r + 1, at })) A.apply(h, healFx(h, HEAL.skill_063.per, { noCrit: true })); }); break;
      case 'skill_017': c.at(.3, null, () => { for (const h of others(HEAL.skill_017.r)) { A.apply(h, healFx(h, HEAL.skill_017.now)); A.apply(h, { k: 'hot', pct: HEAL.skill_017.per * HEAL.skill_017.n * healK(h, { noCrit: true }), time: HEAL.skill_017.n, every: 1 }); } }); break;
      case 'skill_077': c.at(.3, null, () => { for (const h of others(PARTY.skill_077.r)) A.apply(h, { k: 'buff', id: 'mantle', guard: PARTY.skill_077.guard, time: PARTY.skill_077.time, color: '#fff2c0' }); }); break;
      case 'skill_065': c.at(.3, null, () => { const h = A.lowest({ r: PARTY.skill_065.r }); if (!h) return; if (h.kind !== 'self') A.apply(h, { k: 'buff', id: 'chronos', guard: PARTY.skill_065.guard, time: PARTY.skill_065.time, color: '#e8c070' }); A.apply(h, { k: 'save', kind: 'guard', time: PARTY.skill_065.time }); }); break;
      case 'skill_094': c.at(3.6, null, () => { for (const h of A.list({ r: HEAL.skill_094.r })) A.apply(h, healFx(h, HEAL.skill_094.now)); }); break;
      default: break;
    }
  }

  // ------------------------------------------------------------------ the old casts' party versions
  // Holy Heal (11 job 1, Roy's "new: allies within 6 m get half"; the Asclepius mastery: 75%): her own pillar and ankh, 35% over
  // 2.5 s in five ticks x HealMult, and the share to the allies near her, as a heal over the same time
  addCast('heal', (gg, p, s) => {
    let done = false;
    return (dt, k) => {
      if (done || k < .3) return; done = true;
      const H = g.hero, fx = g.skillFx, me = A.list({ r: 1 }).find((h) => h.kind === 'self'), K0 = healK(me, { t12: true }), n = 5, part = H.maxHp * HEAL.heal.pct * K0 / n;
      fx?.pillar?.(p, HEAL.heal.time + .5); fx?.ankh?.(p, HEAL.heal.time + .3);
      for (let i = 0; i < n; i++) fx?.after?.(i * HEAL.heal.time / (n - 1), () => { if (p.dead) return; play('heal_tick', { i }); H.hp = Math.min(H.maxHp, H.hp + part); g.floatAt?.(p.pos, Math.round(part), 'heal', 2.2); g.syncHud?.(); });
      const share = S.M.shareAllies || HEAL.heal.share;
      for (const h of A.list({ r: HEAL.heal.r, self: false })) { A.apply(h, { k: 'hot', pct: HEAL.heal.pct * share * healK(h, { t12: true, noCrit: true }), time: HEAL.heal.time, every: HEAL.heal.time / (n - 1) }); g.skillFx?.ring?.(V3(h.pos.x, h.pos.y ?? p.pos.y, h.pos.z), { r0: .3, r1: 1.2, color: '#8affa0', life: .5 }); }
      g.flash?.(.12, '#8affa0');
    };
  });
  // Hera's Blessing, the party version: +30% damage and 30% less damage taken for 12 s to the party within 15 m (the record's
  // numbers are set in refresh; the old cast's own '+80%' line says +30% here)
  if (BOOK_CAST.hera) addCast('hera', (gg, p, s, tg) => {
    const tick = BOOK_CAST.hera(gg, p, s, tg); let given = false;
    return (dt, k) => {
      const f0 = g.floatAt; g.floatAt = (pos, txt, ...r) => f0?.(pos, txt === '+80%' ? '+30%' : txt, ...r);
      try { tick?.(dt, k); } finally { g.floatAt = f0; }
      if (!given && k >= .5) { given = true; const P = PARTY.hera; for (const h of A.list({ r: P.r, self: false })) A.apply(h, { k: 'buff', id: 'hera', power: P.power, ward: P.ward, time: P.time, label: L('+30% (הרה)', '+30% (Hera)'), color: '#5ad8c8' }); }
    };
  });
  // the Dome of Helios: allies inside are untouchable for 2.5 s too
  if (BOOK_CAST.sunshield) addCast('sunshield', (gg, p, s, tg) => {
    const tick = BOOK_CAST.sunshield(gg, p, s, tg); let given = false;
    return (dt, k) => { tick?.(dt, k); if (!given && k >= .3) { given = true; for (const h of A.list({ r: PARTY.sunshield.r, self: false })) A.apply(h, { k: 'immune', time: PARTY.sunshield.immune }); } };
  });
  // Rise of the Phoenix, the party version: on the most wounded ally near her (else on her, as before)
  if (BOOK_CAST.phoenix) addCast('phoenix', (gg, p, s, tg) => {
    const h = A.list({ r: PARTY.phoenix.r, self: false }).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (!h) return BOOK_CAST.phoenix(gg, p, s, tg);
    let done = false;
    return (dt, k) => {
      if (done || k < .5) return; done = true;
      A.apply(h, { k: 'save', kind: 'rise', pct: PARTY.phoenix.rise, safe: PARTY.phoenix.safe, time: 0 });
      const at = V3(h.pos.x, h.pos.y ?? p.pos.y, h.pos.z); g.skillFx?.ring?.(at, { r0: .4, r1: 3, color: '#ff8a2a', life: .5 }); g.skillFx?.beam?.(at, .9, '#ff8a2a');
      g.fx?.spawn?.(V3(at.x, at.y + 1.2, at.z), 30, { colors: ['#ffd04a', '#ff6a1a', '#ffffff'], speed: 3, gravity: -2, life: .8, size: .12, spread: .8 });
      g.floatAt?.(p.pos, L('הפניקס שומרת עליו', 'The phoenix watches over them'), 'exp', 2.9); play('fire_conjure', .7);
    };
  });
  // Tiresias' Prophecy, the party version (12.1 mark: +8% from everyone, +10% crit on them): the eye over each foe within 15 m,
  // the 12.1 mark on it (jobt1.js's, inside the 12.4 cap), the party's crit, hidden things shown
  addCast('prophecy', (gg, p, s) => {
    let done = false;
    return (dt, k) => {
      if (done || k < .5) return; done = true;
      const fx = g.skillFx, until = now() + s.time, R = s.radius;
      const seen = (g.enemies || []).filter((e) => alive(e) && !e.peaceful && flat(e.pos, p.pos) < R + hitR(e));
      for (const e of seen) { (e._t1 ||= {}).mark = until; e.revealUntil = until; e._mgProph = until; T1S.markFx(g, e); }
      if (seen.length) play('prophecy_mark', { n: seen.length });
      fx?.glyphs?.(p, 1.8); fx?.ring?.(p.pos, { r0: 1, r1: R, color: '#ffd88a', life: 1 }); g.revealHidden?.(R); g.flash?.(.12, '#ffe8b0');
      for (const h of A.list({ r: R, self: false })) A.apply(h, { k: 'buff', id: 'prophecy', crit: PARTY.prophecy.crit, time: s.time, color: '#ffd88a' });
    };
  });
  // Kronos' Stillness: the foes it stops count as frozen (12.2: a heavy blow shatters them)
  if (BOOK_CAST.kronos) addCast('kronos', (gg, p, s, tg) => {
    const tick = BOOK_CAST.kronos(gg, p, s, tg); let marked = false;
    return (dt, k) => { tick?.(dt, k); if (!marked && k >= .55) { marked = true; for (const e of g.enemies || []) if (alive(e) && (e.stunT || 0) > 0 && flat(e.pos, p.pos) < (s.radius || 14) + 1) frozenFor(e, s.time || 4); } };
  });

  // ------------------------------------------------------------------ the basic spells (11: in place of the basic blow)
  const bolts = []; let boltsOn = false;
  const MEETS_MAGIC = () => J1.MEETS?.magic?.() ?? true;
  function basicNow() { // her path's newest basic spell she has, of a tier she holds
    const H = g.hero, J = g.jobs; if (!H || !mageOn() || !J.path || !MEETS_MAGIC()) return null;
    let best = null; for (const id of BASIC_IDS) { const T = MT[id]; if (T.path !== J.path || T.tier > (J.tier || 1) || !H.skills.includes(id)) continue; if (!best || T.tier > MT[best].tier) best = id; }
    return best;
  }
  const canBasic = (id) => g.hero.mp >= (SKILLS[id]?.mana || 1) && !g.jobs?.skillLock?.(id);
  function aimFoe(tgt, R = 15) {
    const p = g.player; if (alive(tgt) && flat(tgt.pos, p.pos) <= R + 1) return tgt;
    let e = null, bs = Infinity;
    for (const f of [...(g.enemies || []), ...(g.dummies || [])]) { if (!alive(f) || f.noAim || f.peaceful) continue; const d = flat(f.pos, p.pos); if (d > R) continue; const da = angDiff(Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z), p.facing), sc = d + da * 9 + (da > 1.2 ? 30 : 0); if (sc < bs) { bs = sc; e = f; } }
    return e;
  }
  const near = (e, R, not) => { let b = null, bd = R; for (const f of g.enemies || []) { if (!alive(f) || not.has(f) || f.peaceful) continue; const d = flat(f.pos, e.pos); if (d < bd) { bd = d; b = f; } } return b; };
  // a bolt: an orb that homes on its foe and lands on whatever it meets first
  function launch(o) {
    const look = LOOKS[o.shape], m = look ? look.make() : orbMesh(o.col, o.size || .15); if (look && o.twin) twinOf(m, o.col); m.position.copy(o.from); g.scene?.add(m); // (Roy 30.10: "no attack should look like another": mage_bolts.js)
    const tg = o.tgt, dir = tg ? V3(tg.pos.x - o.from.x, tg.pos.y + 1.1 - o.from.y, tg.pos.z - o.from.z).normalize() : V3(Math.sin(g.player.facing + (o.spread || 0)), 0, Math.cos(g.player.facing + (o.spread || 0)));
    if (o.spread && tg) dir.applyAxisAngle(V3(0, 1, 0), o.spread);
    bolts.push({ m, pos: o.from.clone(), dir, tgt: tg, left: o.range || 15, speed: o.speed || 24, col: o.col, col2: o.col2 || '#ffffff', land: o.land, t: 0, delay: o.delay || 0, shape: look ? o.shape : null, twin: !!o.twin });
    if (o.delay) m.visible = false;
    if (!boltsOn) { boltsOn = true; g.updaters?.push({ fn: tickBolts }); }
  }
  function tickBolts(dt) {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; if (b.delay > 0) { b.delay -= dt; if (b.delay <= 0) b.m.visible = true; continue; }
      b.t += dt;
      if (alive(b.tgt)) { const want = V3(b.tgt.pos.x - b.pos.x, b.tgt.pos.y + 1.1 - b.pos.y, b.tgt.pos.z - b.pos.z).normalize(); b.dir.lerp(want, Math.min(1, dt * (b.t > .12 ? 10 : 3))).normalize(); }
      const st = b.speed * dt; b.pos.addScaledVector(b.dir, st); b.left -= st;
      if (!flyLook(g, b, dt)) { b.m.position.copy(b.pos); b.m.rotation.z += dt * 9; if (Math.random() < .8) g.fx?.spawn?.(b.pos.clone(), 1, { colors: [b.col, b.col2], speed: .3, life: .25, gravity: 0, size: .07 }); } // (the path b.pos and the hit test below are the same for every look)
      let done = b.left <= 0;
      if (!done) for (const e of [...(g.enemies || []), ...(g.dummies || [])]) {
        if (!alive(e) || e.peaceful) continue; const r = (g.dummies?.includes(e) ? e.radius || .5 : hitR(e)) + .45;
        if (Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) > r || b.pos.y < e.pos.y - .3 || b.pos.y > e.pos.y + (e.T?.height || 2) + .4) continue;
        try { b.land(e, b.pos.clone()); } catch (err) { console.warn('mage bolt', err); }
        const L = LOOKS[b.shape]; if (L) { L.land(g, b, b.pos.clone()); play(L.hit[0], L.hit[1]); } else { g.fx?.spawn?.(b.pos.clone(), 12, { colors: [b.col, b.col2, '#ffffff'], speed: 3, life: .35, gravity: 0, size: .1 }); play('orb_hit', .9); }
        done = true; break;
      }
      if (done) { b.m.removeFromParent(); bolts.splice(i, 1); }
    }
    if (!bolts.length) { boltsOn = false; return false; }
  }
  // her basic blow lands: a dummy is struck, a foe hit (a basic spell: the job's knob only, no tier factor; 13.3)
  function landOn(e, mul, el, id, from) {
    if (e.dummy) { e.struck?.({ mul, heavy: false, from: g.player.pos }, { el, orb: true }); return 0; }
    const r = g.hitEnemy(e, mul, false, from || g.player.pos, { magic: true, el, knock: .2, tags: ['magic', el], basicMg: id });
    return r === true ? mul * unit() : 0;
  }
  const SPARKP = () => ({ id: 'mag_hecate_spark', k: JOB_MUL.mage, s: SKILLS.mag_hecate_spark, e: CAT.mag_hecate_spark || SKILLS.mag_hecate_spark?.cat || {}, color: '#ff8a3a', g, p: g.player, done: false, hitsOn: new Map(), flags: {}, set: () => new Set() });
  function layer(e, el) { // the small layer of an element a basic spell leaves (11)
    if (!alive(e) || e.dummy) return;
    if (el === 'fire') dot(SPARKP(), e, { kind: 'burn', n: 3, every: 1, beu: .03, rule: 'refresh', max: 1 });
    else if (el === 'ice') chill(e);
    else if (el === 'lightning') shock(e);
  }
  const ELC = { fire: ['#ff8a3a', '#ffe06a'], ice: ['#bff0ff', '#ffffff'], lightning: ['#bfe4ff', '#8ac8ff'], void: ['#b08aff', '#e0ccff'] };
  function fireBasic(id, tgt, fromBar) {
    const p = g.player, H = g.hero; if (!p || !H || p.dead) return false;
    if (!fromBar) { if (!canBasic(id)) return false; H.mp -= SKILLS[id].mana; }
    const t0 = now(), gap = Math.min(1, Math.max(.2, (t0 - S.lastBasic) / .75)); S.lastBasic = t0; // (faster than the .75 s cast weighs less)
    const K = JOB_MUL.mage * (S.M.beu[id] || 1) * gap, B = MT[id].beu;
    const e = aimFoe(tgt, id === 'heal_dawn_ray' ? 12 : 15); if (e) p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    const from = hand(p); play('wand_cast', 1.1);
    { const v = LOOKS[SHAPE_OF[id] || (id === 'mag_twin_bolt' ? S.lastEl || 'void' : id === 'mag_triad_bolt' ? 'lightning' : '')]?.snd; if (v) play(v[0], v[1]); } // (each spell's own voice over the wand's)
    switch (id) {
      case 'mag_twin_bolt': {
        const el = S.lastEl || 'void', [c1, c2] = ELC[el];
        launch({ from, tgt: e, col: c1, col2: c2, shape: el, twin: true, land: (f) => { landOn(f, B * .5 * K, el, id); layer(f, el); } });
        const e2 = e && !e.dummy ? near(e, 6, new Set([e])) || e : e;
        launch({ from, tgt: e2, col: c1, col2: c2, shape: el, twin: true, delay: .12, land: (f) => { landOn(f, B * .5 * K, el, id); layer(f, el); } });
        break;
      }
      case 'mag_triad_bolt': {
        const used = new Set(e ? [e] : []), side = [e && !e.dummy ? near(e, 6, used) : null]; if (side[0]) used.add(side[0]); side.push(e && !e.dummy ? near(e, 6, used) : null);
        [['fire', side[0] || e, -.35], ['ice', e, 0], ['lightning', side[1] || e, .35]].forEach(([el, f0, sp], i) => { const [c1, c2] = ELC[el]; launch({ from, tgt: f0, col: c1, col2: c2, shape: el, spread: f0 ? 0 : sp, delay: i * .05, land: (f) => { landOn(f, B / 3 * K, el, id); layer(f, el); } }); });
        break;
      }
      case 'mag_moonfire_bolt':
        launch({ from, tgt: e, col: '#c88aff', col2: '#c9cfdc', size: .17, shape: SHAPE_OF[id], land: (f, at) => {
          landOn(f, B * .85 / .99 * K, 'void', id);
          const n = f._mgMoon = ((f._mgMoon || 0) + 1) % 3;
          if (n === 0) { // the third: a ring of moonfire
            g.skillFx?.ring?.(V3(at.x, f.pos.y, at.z), { r0: .3, r1: 2.5, color: '#c88aff', life: .45 }); g.fx?.spawn?.(at, 20, { colors: ['#c88aff', '#c9cfdc', '#ffffff'], speed: 4, gravity: 0, life: .5, size: .12 }); play('glass', .4);
            for (const x of [f, ...(g.skillCore?.targets({ kind: 'circle', x: at.x, z: at.z, r: 2.5, cap: 6, not: new Set([f]) }) || [])]) if (alive(x)) landOn(x, B * .42 / .99 * K, 'void', id, at);
          }
        } });
        break;
      case 'mag_chaos_shard':
        launch({ from, tgt: e, col: '#ff5ad8', col2: '#2a1438', size: .17, shape: SHAPE_OF[id], land: (f) => { landOn(f, B * K, 'void', id); for (const el of ELS) layer(f, el); } });
        break;
      case 'heal_serpent_dart':
        launch({ from, tgt: e, col: '#5aff8a', col2: '#2a8a4a', shape: SHAPE_OF[id], land: (f) => { const dmg = landOn(f, B * K, 'poison', id); leechAmt(dmg, HEAL.heal_serpent_dart.leech, 'lowest', HEAL.heal_serpent_dart.r, f); } });
        break;
      case 'heal_dawn_ray': {
        const to = e ? topOf(e, .55) : { x: p.pos.x + Math.sin(p.facing) * 12, y: from.y, z: p.pos.z + Math.cos(p.facing) * 12 };
        ray({ kit: g.skillCore.kit, g }, from, to, '#fff2c0', .22, .12); g.fx?.spawn?.(V3(to.x, to.y, to.z), 10, { colors: ['#fff2c0', '#ffffff'], speed: 2.5, life: .3, gravity: 0, size: .1 });
        if (e) { const dmg = landOn(e, B * K, 'light', id); if (dmg > 0 || e.dummy) { const a = { x: p.pos.x, z: p.pos.z }, b = { x: e.pos.x, z: e.pos.z }; const hs = A.list({ r: flat(a, b) + 2, self: false }).filter((h) => segDist(h.pos, a, b) < HEAL.heal_dawn_ray.w); for (const h of hs) A.apply(h, { k: 'heal', pct: (dmg || 0) * HEAL.heal_dawn_ray.leech * (1 + (S.M.heal || 0)) / Math.max(1, h.maxHp) }); } }
        break;
      }
      case 'heal_laurel_dart':
        launch({ from, tgt: e, col: '#ffd04a', col2: '#c8a050', shape: SHAPE_OF[id], land: (f) => { landOn(f, B * K, 'light', id); const h = A.other({ r: HEAL.heal_laurel_dart.r }); if (h) A.apply(h, { k: 'shield', pct: HEAL.heal_laurel_dart.shield * healK(h, { noCrit: true }), cap: HEAL.heal_laurel_dart.cap, time: HEAL.heal_laurel_dart.time }); } });
        break;
      case 'heal_elysian_dart':
        launch({ from, tgt: e, col: '#ffffff', col2: '#fff2c0', shape: SHAPE_OF[id], land: (f) => { const dmg = landOn(f, B * K, 'light', id); leechAmt(dmg, HEAL.heal_elysian_dart.leech, 'split', HEAL.heal_elysian_dart.r, f); } });
        break;
      default: return false;
    }
    g.syncHud?.();
    return true;
  }
  function leechAmt(dmg, share, who, r, f) {
    if (!(dmg > 0)) return; const amount = dmg * share * (1 + (S.M.heal || 0)), at = f.pos;
    const hs = who === 'lowest' ? [A.lowest({ r })].filter(Boolean) : A.list({ r, at });
    const each = who === 'split' ? amount / Math.max(1, hs.length) : amount;
    for (const h of hs) { const k = h.kind !== 'self' ? 1 + (SET_ASCLEPIUS[Math.min(5, setPieces('asclepius_vestments'))] || 0) : 1; A.apply(h, { k: 'heal', pct: each * k / Math.max(1, h.maxHp), over: S.M.overShield || 0 }); }
  }
  // her basic blow with a wand or a staff is her tier's basic spell (the spark when she has none of hers)
  const ph0 = g.playerHit;
  g.playerHit = (p, combo, h, ev) => { if (p === g.player && !ev) { const id = basicNow(); if (id && canBasic(id)) { fireBasic(id, p._shotTgt, false); return true; } } return ph0(p, combo, h, ev); }; // (ev: combat93's swept melee contact, main.js combatSweep)
  // Roy 06.11: while her basic blow is a spell she walks through it slower (entities.js Player.atkWalkK, catalog.js ATK_WALK_RANGED)
  const bis0 = g.basicIsSpell; g.basicIsSpell = () => { const id = basicNow(); return !!(id && canBasic(id)) || !!bis0?.(); };

  // ------------------------------------------------------------------ the weapon each needs (7.3) joins the job lock; the gifts
  const hookJobs = () => {
    const J = g.jobs; if (!J || J._mage) return; J._mage = true;
    const lock0 = J.skillLock;
    J.skillLock = (id) => { const r = lock0(id); if (r || !J.active) return r; const n = MT[id]?.needs; return n && J1.MEETS?.[n] && !J1.MEETS[n]() ? 'need_' + n : null; };
    const met0 = J.needsMet; J.needsMet = (id) => (MT[id] ? !MT[id].needs || J1.MEETS?.[MT[id].needs]?.() !== false : met0 ? met0(id) : true);
  };
  hookJobs();
  // 16.2: the first two skills of a tier, free with it (on the bar if there is room); once a tier and path
  function gifts() {
    const J = g.jobs, H = g.hero; if (!J?.active || J.active !== 'mage' || !H || g.state !== 'play' || !g.flags) return;
    const tier = J.tier || 1, path = J.path; if (tier < 2 || !path) return;
    const F = (g.flags.mgGift ||= {});
    for (let tr = 2; tr <= tier; tr++) {
      const k = path + tr; if (F[k]) continue; F[k] = 1;
      const got = []; for (const id of TIER_GIFTS[path][tr] || []) { if (!SKILLS[id] || H.skills.includes(id)) continue; H.skills.push(id); got.push(id); const i = H.slots.indexOf(null); if (i >= 0 && !MT[id].basic) H.slots[i] = id; }
      if (got.length) { ui?.toast?.(t(L(`מתנת העבודה: ${got.map((id) => SKILLS[id].name.he).join(', ')}`, `The tier's gift: ${got.map((id) => SKILLS[id].name.en).join(', ')}`)), 6000); J.refresh?.(); g.autosave?.(); }
    }
  }

  // ------------------------------------------------------------------ the live state the packs read (mage_skills.js MG)
  Object.assign(MG, {
    g, A, S, B: (id) => MB[id] ?? MT[id]?.beu ?? 0, kNow, unit, M: () => S.M, healK, healFx, leech, party, elOn, elsOn, chill, shock, frozenFor, frozen, consume, blind, strip, dot, pseudo,
    overload: () => { S.ovUntil = now() + OVERLOAD.time; S.ovEls = new Set(); }, overloadOn: () => S.ovUntil > now(),
    echoArm: () => { S.echo = ECHO.n; }, basic: (id, tg, fromBar) => fireBasic(id, tg, fromBar),
    mark: (e, tm) => { (e._t1 ||= {}).mark = now() + tm; },
  });
  g.mage = { MT, NEW: Object.fromEntries(NEW.map((d) => [d.id, true])), MG, S, refresh, basicNow, fireBasic, healK, heldNamed, reactK, ORIG, MB, TIER_GIFTS, unit, kNow };
  installMageQuests(g, { ui }); // (its roads, trials, sets and shops: jobs/mage_quests.js, before the Quests are made)
  for (const d of NEW) iconFor(d.id).catch(() => {});
  return g.mage;
}
