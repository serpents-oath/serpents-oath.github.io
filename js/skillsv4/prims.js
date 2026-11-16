// SKILLS V4, batch 0: the five new combat primitives the manifest's skills need, for any v4 pack to call (ONLINE ONLY: loaded
// by js/skillsv4/online.js, only when the switch is on). Built on what the game already has, so nothing old changes:
//   shield(g, {pct, time, cap, r, party})   an ABSORB SHIELD: pct of max HP that takes blows before her health, time s. On her
//                                            and (party) the members of her party within r m, through the jobs' allies layer
//                                            (js/online/jobs/allies.js g.mageAllies: its 'shield' effect, its hurt hook and its
//                                            signed party message, clamped on the receiving page)
//   partyHeal(g, {pct, time, every, r, mana, manaTime})   a PARTY HEAL over time: pct of max HP in ticks on her and her party
//                                            within r (allies.js 'hot'); mana: pct of her max mana over manaTime (allies.js 'mana').
//                                            pct x (1 + the healing share of her running v4 blessings: healBoost, e.g. Spell Focus
//                                            SKL-125 buff.heal .15), worked out on her page as allies.js's heals carry her HealMult
//   debt(g, {share, time, r})               a DAMAGE REDIRECT to her: for time s, share of every blow a party member within r takes
//                                            is taken off them and paid by her (Guardian's Debt). Its own signed zone event 'sv4'
//                                            (realtime.js sendZone / onZone): a page without v4 has no handler for it and ignores it
//   pull(c, foes, to, o)                    a PULL toward a point (skillcore.js cc 'pull' measured from that point, so a hook drags
//                                            foes to where it lands, not only toward her); boss / elite rules are the core's
//   trap(c, pt, o)                          a PLACED TRAP: a mark on the ground for o.life s that springs once when a foe comes within
//                                            o.r (o.fire(foes, pt)); it outlives a skill that cuts into the cast (owned, `launched`)
// The receiving side (a member who took a debt, the guardian who pays) checks the sender is in her party and near, and clamps
// every number: one page cannot make another a god or kill her (a debt's payment never takes her under 1 HP).
import { L } from '../text.js';
import { SKILLS } from '../weapons.js';

export const DEBT = { maxShare: .5, maxTime: 12, recvR: 40, payCap: .25, totalCap: .6 };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const cl = (v, a, b) => Math.max(a, Math.min(b, +v || 0));

// ---------------------------------------------------------------- the four that need no state of their own
export function shield(g, { pct = .1, time = 6, cap = null, r = 10, party = false } = {}) {
  const A = g.mageAllies; if (!A) return 0;
  const fx = { k: 'shield', pct, time, cap: cap ?? pct };
  return A.many(A.list({ r, peer: party, npc: party, self: true }), fx);
}
// the healing share of her running v4 blessings (the core's buffs: skillFx.buffs entries with their skill, buff.heal in its entry)
export function healBoost(g) {
  const fx = g.skillFx, t0 = fx?.now?.() ?? 0; let k = 0;
  for (const b of fx?.buffs || []) if (b.skill && b.until > t0) k += +SKILLS[b.skill]?.cat?.buff?.heal || 0;
  return k;
}
export function partyHeal(g, { pct = .12, time = 4, every = 1, r = 10, mana = 0, manaTime = 2 } = {}) {
  const A = g.mageAllies; if (!A) return 0;
  pct *= 1 + healBoost(g);
  const n = A.many(A.list({ r }), { k: 'hot', pct, time, every });
  if (mana > 0) A.apply(A.list({ r: 0.01, peer: false, npc: false })[0] || null, { k: 'mana', pct: mana, time: manaTime });
  return n;
}
export function pull(c, foes, to, { amt = 4, elite = .5, boss = 0 } = {}) {
  let n = 0;
  for (const e of foes) if (c.core.cc(c, e, { k: 'pull', amt, elite, boss }, to)) n++;
  return n;
}
export function trap(c, pt, { life = 8, r = 1.6, arm = .3, every = .1, fire, look } = {}) {
  let acc = 0, sprung = false;
  const ent = c.kit.add(null, life, (e, k, dt) => {
    if (sprung) return false;
    if (e.t < arm || (acc += dt) < every) return; acc = 0;
    const foes = c.core.targets({ kind: 'circle', x: pt.x, z: pt.z, r, cap: 6, los: false });
    if (!foes.length) return;
    sprung = true; fire?.(foes, pt); return false;
  });
  ent.launched = true; // (a skill cutting into this cast leaves the trap where it lies: skillcore.js Cast.interrupt)
  look?.(pt, life);
  c.finish(c.t + life + .1);
  return { ent, get sprung() { return sprung; } };
}

// ---------------------------------------------------------------- the debt (redirect), with its messages
// install once (online.js): the zone event, her hurt hook, and the state on both sides. rtOf(): the realtime layer or null
export function installDebt(g, { rtOf = () => null } = {}) {
  if (g.sv4Debt) return g.sv4Debt;
  const now = () => g.time || 0;
  const owe = new Map(); // guardian id -> { share, until } : the debts I hold (a share of my blows goes to them)
  const issued = new Map(); // member id -> { until, paid } : the debts I gave (I pay what they send, within the caps)
  const me = () => { try { return rtOf()?.meId?.() || null; } catch { return null; } };
  const party = () => { try { return rtOf()?.myState?.()?.party_id || null; } catch { return null; } };
  const near = (from) => { // a member of my party, near me
    try { const rt = rtOf(), P = party(), x = rt?.players?.()?.get?.(from), p = g.player; return !!(P && x && x.party_id === P && p && flat({ x: x.x, z: x.z }, p.pos) <= DEBT.recvR); } catch { return false; }
  };
  const send = (msg) => { try { const rt = rtOf(); if (rt?.status === 'on') rt.sendZone('sv4', msg); return true; } catch { return false; } };
  // what arrives (also the tests' way in: D.handle(msg, from, trust))
  function handle(m, from, trust = false) {
    if (!m || typeof m.k !== 'string' || !from || (!trust && (m.to !== me() || !near(from)))) return false;
    if (m.k === 'debt') { owe.set(from, { share: cl(m.share, 0, DEBT.maxShare), until: now() + cl(m.time, 0, DEBT.maxTime) }); return true; }
    if (m.k === 'pay') {
      const d = issued.get(from), p = g.player, H = g.hero; if (!d || d.until < now() - 1 || !p || !H || p.dead) return false;
      const room = Math.max(0, H.maxHp * DEBT.totalCap - d.paid), amt = Math.min(cl(m.amt, 0, H.maxHp * DEBT.payCap), room);
      if (!(amt > 0)) return false;
      d.paid += amt; H.hp = Math.max(1, H.hp - amt); // (a debt never fells her)
      g.floatAt?.(p.pos, Math.max(1, Math.round(amt)), 'hurt', 2.3); g.syncHud?.();
      return true;
    }
    return false;
  }
  try { rtOf()?.onZone?.('sv4', (m, from) => handle(m, from)); } catch { /* offline */ }
  // her blows: after her guard and every other protection (the items' hurt, which allies.js also wraps), the debts she holds
  // take their share off and send it to their guardians
  let wrapped = null;
  const hook = () => {
    const it = g.items; if (!it || wrapped === it) return; wrapped = it;
    const hurt0 = it.hurt.bind(it);
    it.hurt = (amount, from) => {
      let a = hurt0(amount, from); if (!(a > 0) || !owe.size) return a;
      const t0 = now();
      for (const [gid, d] of owe) {
        if (d.until < t0) { owe.delete(gid); continue; }
        const part = a * d.share; if (!(part > 0)) continue;
        a -= part; D.sent += part; send({ k: 'pay', to: gid, amt: +part.toFixed(1) }); D.onPay?.(gid, part);
      }
      return a;
    };
  };
  hook();
  g.updaters?.push({ fn: () => { hook(); } }); // (g.items may be replaced: a check a frame, no allocation)
  // give: to every member of her party within r (A.list peers), a share of their blows for time s
  function give({ share = .3, time = 8, r = 10 } = {}) {
    const A = g.mageAllies, peers = A ? A.list({ r, self: false, npc: false }) : [];
    share = cl(share, 0, DEBT.maxShare); time = cl(time, 0, DEBT.maxTime);
    for (const h of peers) { issued.set(h.id, { until: now() + time, paid: 0 }); send({ k: 'debt', to: h.id, share, time }); }
    return peers.length;
  }
  const D = { give, handle, owe, issued, sent: 0, text: L('חוב השומר', "Guardian's Debt") };
  g.sv4Debt = D;
  return D;
}
export const debt = (g, o) => g.sv4Debt?.give(o) ?? 0;
