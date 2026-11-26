// WARRIOR & ARCHER REWORK (Roy 25.11): what lives outside a cast. ONLINE ONLY (online.js installs it; g.sv4wa).
//   passives   Titan's Vitality (+100 max HP a level gained after it was learnt), Enduring Blood (HP regeneration x3: one
//              modifier, never compounding), Titan's Guard (30% to block a boss's blow), Farshot Mastery (+5% of the original
//              arrow range a level gained after it was learnt, +100% at most), Golden Quarry (+10% drachmas picked up from the
//              ground, applied once as they are collected). Never cast, never on the bar (online.js guardBar); they hold while
//              the skill is hers and stop the moment it is not (another profession's kit).
//   state      the level each was learnt at and the two dragon colours are the SERVER's (20270101100000_skills_war_arc.sql:
//              skills_wa_state, skills_wa_form; the dev start's stand-in below). The colour is rolled there once and never again.
//   blessings  the EXP boons (one at a time, the stronger stays), the Bastion's ring, the dragon forms, the chance to block.
//   live       the one updater that steps every effect that outlives its cast (prims.js persist).
// Nothing allocates per frame: one updater, a recompute four times a second.
import { hasShield } from '../../weapons.js';
import { statLayerOf } from '../../rpg.js';
import { tierOf, alive } from '../../skillcore.js';
import { bless, tickBuffs } from '../../skillbook.js';
import { t } from '../../i18n.js';
import { DEV_RPC } from '../../online/jobsdev.js';
import { REWORK_ON, ID_OF, RW } from '../rework.js';
import { hurtMods, mote } from '../vfx.js';
import { tickLive, LIVE, stop } from './prims.js';

const L = (he, en, es) => ({ he, en, es });
const X = (spec) => RW.get(ID_OF[spec]).x;
const ID = { vital: ID_OF['WAR-01-03'], blood: ID_OF['WAR-01-05'], guard: ID_OF['WAR-02-06'], far: ID_OF['ARC-01-05'], gold: ID_OF['ARC-01-08'], dragon: ID_OF['WAR-05-01'], eclipse: ID_OF['WAR-05-02'] };
const NO_SHIELD = .85 * .4, CALM_REGEN = 54e-4; // (entities.js: a guard with no shield; the calm regeneration's share of max HP a second)
export const WA_TX = {
  block: L('חסימה!', 'Blocked!', '¡Bloqueado!'), expKept: L('ברכת EXP חזקה יותר כבר פועלת', 'A stronger EXP blessing holds', 'Ya hay una bendición de EXP más fuerte'),
  exp: L('EXP +{n}%', 'EXP +{n}%', 'EXP +{n} %'), formBusy: L('צורת דרקון כבר פועלת', 'A dragon form already holds', 'Ya hay una forma de dragón activa'),
  noEagle: L('אין נשר מלווה', 'No eagle companion', 'No hay águila compañera'),
};

export function installWA(g, { S, toast } = {}) {
  if (g.sv4wa) return g.sv4wa;
  const H = () => g.hero, now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const st = { at: {}, forms: { dragon: null, eclipse: null }, loaded: false, seen: {} };
  const owns = (id) => REWORK_ON && !!H()?.skills?.includes(id);
  // the level a passive was learnt at: the server's; unknown (no SQL yet, offline): the level she is first seen with it this
  // session, so nothing is ever given for levels that may have come before it
  const atOf = (id) => st.at[id] ?? (st.seen[id] ??= H()?.level || 1);
  const gained = (id) => (owns(id) ? Math.max(0, (H().level || 1) - atOf(id)) : 0);
  const far = () => { const x = X('ARC-01-05'); return Math.min(x.cap, x.perLevel * gained(ID.far)); };
  const W = { st, owns, far, gained, blockUntil: 0, blockChance: 0, form: null, eagle: null, live: LIVE, stats: { blocks: 0, coins: 0 } };

  // ---------------------------------------------------------------- the passives' one blessing entry (skillbook.js buffs -> Hero.temp)
  const entry = { id: 'wa:passive', bonus: {}, until: Infinity, fade: 0 };
  let acc = 1, lastKey = '';
  function passives() {
    const h = H(), fx = g.skillFx, p = g.player; if (!h || !fx || !p) return;
    const list = fx.buffs || (fx.buffs = []), b = entry.bonus; let hp = 0, regen = 0;
    if (owns(ID.vital)) hp += X('WAR-01-03').hpPerLevel * gained(ID.vital) / (1 + (statLayerOf(h).hp || 0)); // (the stat points' share is taken of the level's HP only: exactly +100 a level)
    if (W.form) hp += W.form.hpAdd;
    if (owns(ID.blood)) { // x3: twice more of everything that regenerates her (gear, other blessings, the calm regeneration), counted once
      let other = h.equip?.bonus?.hpRegen || 0; for (const x of list) if (x !== entry && x.bonus?.hpRegen && x.until > now()) other += x.bonus.hpRegen;
      if (p.calmT > 6) other += h.maxHp * CALM_REGEN;
      regen = (X('WAR-01-05').regenMul - 1) * other;
    }
    const key = (hp | 0) + '|' + regen.toFixed(2);
    if (hp > 0) b.hp = hp; else delete b.hp;
    if (regen > 0) b.hpRegen = regen; else delete b.hpRegen;
    const need = hp > 0 || regen > 0, at = list.indexOf(entry); entry.until = Infinity;
    if (need && at < 0) list.push(entry); else if (!need && at >= 0) list.splice(at, 1);
    if (key !== lastKey || (need && at < 0)) { lastKey = key; tickBuffs(fx); }
    // Farshot Mastery: the bow's reach (the cached weapon record: restored the moment the share changes or the weapon does)
    const Wp = h.W, k = Wp?.ranged ? 1 + far() : 1;
    if (Wp && Wp.ranged) { if (Wp._waBase == null) Wp._waBase = Wp.reach; if (Wp._waK !== k) { Wp._waK = k; Wp.reach = Wp._waBase * k; } }
  }
  // ---------------------------------------------------------------- blocks by chance: Titan's Guard (a boss's blow), the Bastion's ring
  const attackerBoss = (from) => { if (!from) return false; for (const e of g.enemies || []) if (alive(e) && tierOf(e) === 'boss' && Math.hypot(e.pos.x - from.x, e.pos.z - from.z) < 4.5) return true; return false; };
  function hookHurt() {
    if (W.hurt) return; W.hurt = true;
    hurtMods(g).list.push({ until: Infinity, fn: (amount, from) => {
      if (!REWORK_ON || !(amount > 0)) return amount;
      // one roll a blow, by the larger of the chances that hold (they never add)
      const c = Math.max(owns(ID.guard) && attackerBoss(from) ? X('WAR-02-06').bossBlock : 0, now() < W.blockUntil ? W.blockChance : 0);
      if (!(c > 0) || (W.rng ? W.rng() : Math.random()) >= c) return amount;
      const h = H(), p = g.player, stop2 = hasShield(h) ? Math.min(.95, (p.style?.block || .8) + (h.bonus.block || 0)) : NO_SHIELD;
      W.stats.blocks++; g.floatAt?.(p.pos, t(WA_TX.block), 'miss', 2.9);
      for (let i = 0; i < 8; i++) mote(g, p.pos.x + (Math.random() - .5) * .8, p.pos.y + 1 + Math.random() * .6, p.pos.z + (Math.random() - .5) * .8, '#ffe9a0', .18, .22, 2, 1.4, (Math.random() - .5) * 5, 2 + Math.random() * 2, (Math.random() - .5) * 5);
      return amount * (1 - stop2);
    } });
  }
  // ---------------------------------------------------------------- Golden Quarry: drachmas picked up from the ground, +10%, once
  let carry = 0;
  function hookLoot() {
    const f = g.onLoot; if (typeof f !== 'function' || f._wa) return;
    const w = (id, n, Lt) => {
      if (id === 'drachma' && Lt && !Lt.tossed && n > 0 && owns(ID.gold)) { const more = n * X('ARC-01-08').coins + carry, add = Math.floor(more + 1e-9); carry = more - add; n += add; W.stats.coins += add; }
      return f(id, n, Lt);
    };
    Object.assign(w, f); w._wa = true; g.onLoot = w;
  }
  // ---------------------------------------------------------------- the EXP boons: one at a time, the stronger stays
  function expBoon(share, dur, quiet = false) {
    const fx = g.skillFx; if (!fx || !H()) return false;
    const cur = (fx.buffs || []).find((b) => b.id === 'wa:exp' && b.until > now());
    if (cur && cur.bonus.exp > share) { if (!quiet) g.floatAt?.(g.player.pos, t(WA_TX.expKept), 'miss', 2.9); return false; }
    bless(g, 'wa:exp', { exp: share }, Math.min(300, dur), '#ffe070', quiet ? null : t(WA_TX.exp).replace('{n}', Math.round(share * 100)));
    return true;
  }
  // a blessing sent by a party member's rework skill (partybuff.js apply: m.wa)
  function partyApply(m) {
    const w = m.wa || {}, h = H(); if (!h) return false;
    if (w.exp > 0) return expBoon(Math.min(.1, +w.exp), +m.dur || 300);
    if (w.bastion) { bastion(w.bastion); return true; }
    return false;
  }
  // the Bastion's gifts for `hold` seconds (re-given while she stands in the ring): power, max HP, regeneration, the chance to block
  function bastion(x) {
    const h = H(); if (!h) return;
    const base = h.stats.power - (h.temp?.power || 0), mx0 = h.maxHp - (h.temp?.hp || 0) * (1 + (statLayerOf(h).hp || 0));
    bless(g, 'wa:bastion', { power: Math.min(.25, +x.power || 0) * base, hp: Math.min(.3, +x.hp || 0) * mx0 / (1 + (statLayerOf(h).hp || 0)), hpRegen: Math.min(.05, +x.regen || 0) * mx0 }, +x.hold || 1.2, '#ffd890', null);
    W.blockUntil = now() + (+x.hold || 1.2); W.blockChance = Math.min(.5, +x.block || 0);
  }
  // ---------------------------------------------------------------- the server's state
  async function load() {
    const s = S?.(); if (!s?.call) return false;
    const r = await s.call('skills_wa_state', {}); if (!r?.ok) return false;
    st.at = { ...(r.r?.learnt_at || {}) }; st.forms = { dragon: r.r?.forms?.dragon || null, eclipse: r.r?.forms?.eclipse || null }; st.loaded = true; acc = 1;
    return true;
  }
  // the dragon form's colour: the server rolls it once (never the page); done = the reveal has played to its end
  async function form(kind, done = false) {
    const s = S?.(); if (!s?.call) return null;
    const r = await s.call('skills_wa_form', { p_form: kind, p_done: !!done }); if (!r?.ok) return null;
    st.forms[kind] = { color: r.r.color, revealed: !!r.r.revealed }; return { color: r.r.color, revealed: !!r.r.revealed, first: !r.r.revealed };
  }
  const learnt = (id, r) => { st.at[id] = +r?.learnt_level || H()?.level || 1; acc = 1; };

  g.updaters?.push({ fn: (dt) => {
    if (!REWORK_ON) return;
    tickLive(g, dt);
    if ((acc += dt) < .25) return; acc = 0;
    hookHurt(); hookLoot(); passives();
    if (!st.loaded && !st.asked && g.hero && S?.()?.call) { st.asked = true; load(); }
  } });
  // the dragon forms shorten her other skills' cooldowns while they hold (never their own)
  const hookCore = () => { if (W.core || !g.skillCore?.on) return; W.core = true; g.skillCore.on((ev) => {
    if (ev.type !== 'windup' || !W.form || ev.cast?.remote) return; const id = ev.cast.id, h = H();
    if (id === ID.dragon || id === ID.eclipse || !h?.cds?.[id]) return; h.cds[id] *= 1 - W.form.cdr;
  }); };
  g.updaters?.push({ fn: () => { hookCore(); return W.core ? false : undefined; } });
  Object.assign(W, { load, form_: form, learnt, expBoon, partyApply, bastion, passives, endAll: () => { for (const x of [...LIVE]) stop(x); } });
  return (g.sv4wa = W);
}

// ---------------------------------------------------------------- the dev start's stand-in (jobsdev.js): the same two RPCs on the page's row
const FORM_OF = { dragon: 'WAR-05-01', eclipse: 'WAR-05-02' };
DEV_RPC.push((name, a, { row, err }) => {
  if (name === 'skills_wa_state') { const f = row.waForms || {}; const show = (k) => (f[k]?.revealed ? { color: f[k].color, revealed: true } : null);
    return { learnt_at: { ...(row.learntAt || {}) }, forms: { dragon: show('dragon'), eclipse: show('eclipse') } }; }
  if (name === 'skills_wa_form') {
    const spec = FORM_OF[a.p_form]; if (!spec) throw err('BAD_FORM');
    if (!(row.learnt || []).includes(ID_OF[spec])) throw err('NOT_LEARNT');
    const f = (row.waForms ||= {}), colors = RW.get(ID_OF[spec]).x.colors;
    if (!f[a.p_form]) f[a.p_form] = { color: colors[Math.floor(Math.random() * colors.length)], revealed: false };
    const was = f[a.p_form].revealed; if (a.p_done) f[a.p_form].revealed = true;
    return { form: a.p_form, color: f[a.p_form].color, revealed: was };
  }
  return undefined;
});
