// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 7.4 "buffs for allies: tgt party", 12.4 "damage blessings from allies: +40% at
// most together"): a job skill's blessing on the party. GENERIC: any job's module calls g.partyBuff.send(kind, spec); the
// warrior's (js/online/jobs/warrior.js) is the first. It rides the party's own signed channel (social/rt.js 'party:<id>', which
// only takes a member's signed words), so nothing changes in the social files or on the server. ONLINE ONLY.
//   send(kind, { power, guard, heal, cleanse, dur, r, behind, color, label })   from where she stands (and faces), to the
//        members in the same zone within r m (behind: only those behind her back)
//   on a member's page: a blessing (skillbook.js bless, one per kind: the same one never stacks with itself), its power share
//        held so all the party's damage blessings come to PARTY_CAP at most; heal = a share of her health; cleanse = slows off
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { bless } from '../../skillbook.js';

export const PARTY_CAP = .40;

export function installPartyBuffs(g, { cap = PARTY_CAP } = {}) {
  if (g.partyBuff) return g.partyBuff;
  const live = {}; // kind -> { power (share), until } of the blessings from allies running on me
  const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const S = () => g.social, me = () => S()?.rt?.me?.()?.character_id || null;
  let topic = null, un = null, acc = 0;
  function apply(m) {
    const H = g.hero, p = g.player; if (!H || !p || p.dead) return false;
    if (m.wa && g.sv4wa?.partyApply) return g.sv4wa.partyApply(m); // (Roy 25.11, the warrior's and the archer's rework: an EXP boon, the Bastion's gifts; js/skillsv4/wa/runtime.js)
    if (m.rog && g.sv4rog?.partyApply) return g.sv4rog.partyApply(m); // (Roy 26.11, the rogue's rework: Haste of the Hunt; js/skillsv4/rog/runtime.js)
    if (m.wiz && g.sv4wiz?.partyApply) return g.sv4wiz.partyApply(m); // (Roy 27.11, the wizard's rework: her party blessings; js/skillsv4/wiz/runtime.js)
    const T0 = now(); let pw = 0;
    if (m.power > 0) { const others = Object.entries(live).filter(([k, v]) => k !== m.kind && v.until > T0).reduce((a, [, v]) => a + v.power, 0); pw = Math.max(0, Math.min(+m.power, cap - others)); }
    const base = H.stats.power - (H.temp?.power || 0), bonus = {};
    if (pw > 0) bonus.power = pw * base;
    if (m.guard > 0) bonus.guard = Math.min(.9, +m.guard);
    const dur = Math.max(.2, Math.min(30, +m.dur || 4));
    if (Object.keys(bonus).length) { bless(g, 'pb:' + m.kind, bonus, dur, m.color || '#ffd890', m.label ? t(m.label) : null); live[m.kind] = { power: pw, until: T0 + dur }; }
    if (m.heal > 0) { const mx = H.maxHp || p.maxHp || 100; H.hp = Math.min(mx, H.hp + mx * Math.min(.5, +m.heal)); g.floatAt?.(p.pos, '+' + Math.round(mx * Math.min(.5, +m.heal)), 'heal', 2.6); }
    if (m.cleanse) { p.snareT = 0; p.snare = 0; p.slowT = 0; p.slow = 0; }
    g.syncHud?.();
    return true;
  }
  function onMsg(m) {
    if (!m || m.type !== 'jbuff' || m.from === me()) return;
    const st = S()?.state?.(); if (!st?.party?.members?.some((x) => x.id === m.from)) return;
    if ((m.zone ?? null) !== (S()?.rt?.me?.()?.zone ?? null)) return;
    const p = g.player?.pos; if (!p) return;
    const dx = p.x - m.x, dz = p.z - m.z; if (Math.hypot(dx, dz) > (+m.r || 10)) return;
    if (m.behind && dx * Math.sin(m.f) + dz * Math.cos(m.f) > 0) return; // (behind her shields: on the side she turns her back to)
    apply(m);
  }
  // follow the party's channel as it changes (a party made, left, another joined)
  g.updaters?.push({ fn: (dt) => {
    if ((acc += dt) < 1) return; acc = 0;
    const st = S()?.state?.(), tp = st?.party ? 'party:' + st.party.id : null;
    if (tp !== topic) { un?.(); un = tp ? S().rt.on(tp, onMsg) : null; topic = tp; }
  } });
  const send = (kind, spec = {}) => {
    const p = g.player?.pos, id = me(); if (!p || !topic || !id) return false;
    S().rt.send(topic, { type: 'jbuff', from: id, kind, x: +p.x.toFixed(2), z: +p.z.toFixed(2), f: +(g.player.facing || 0).toFixed(3), zone: S()?.rt?.me?.()?.zone ?? null, ...spec, label: spec.label || null });
    return true;
  };
  return (g.partyBuff = { send, apply, live, topic: () => topic, cap, text: L('חיזוק מהפארטי', 'A blessing from the party') });
}
