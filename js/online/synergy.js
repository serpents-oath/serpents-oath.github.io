// BETA ONLINE JOBS, phase 8 (Roy's jobs spec, SerpentsOath_Jobs.md 12 "party combo and synergy", 18.1 step 8, 18.2 "armor break /
// marked / exposed are seen and take effect for every party member"): the statuses the jobs leave on a foe, shared by the whole
// party, the reactions between jobs, the boss Break gauge and the caps. ONLINE ONLY: main.js installs it only in online mode
// (after the job modules it hooks), online/layer.js hands it the realtime connection; the campaign never loads it.
//   12.1 statuses    the job modules (jobt1.js, jobs/archer.js, rogue.js, mage.js) keep writing their statuses where they always
//                    did (e._t1, e._arc, e._rog, e._blind, e.marked, e.stunT...). FIELDS below reads and writes each of them; a
//                    page that sees one of them rise (its own player's skill) tells the zone ('sy' s), and every other page writes
//                    the same status on its own copy of that foe (the same name, authority.js), so every member's blows read it:
//                    sunder +10/15%, mark +8%, expose (3 crits of EACH member +25%: the count is kept per page), shock, chill
//                    layers, taunt, blind (mage's and Nyx's), vuln (the core's mark), stun / root / frozen, burn / poison (seen)
//                    A status never stacks with itself: the later end wins (max), as Olympian Focus' rule
//                    A copy's stun and slow wear off here too (a copy has no update of its own: they used to stick for ever)
//                    Every foe with a status shows a row of small pixel badges over its head, on every page
//   12.2 reactions   shatter (frozen + a heavy blow of a warrior, or the mage's own: +60%, ice shards 3 m, the ice ends); ambush
//                    without stealth (rogue.js CONTROL, now true for a stun or root from any member); the taunt turns the foe's
//                    runner to the warrior (authority.js focus) so the back is free; conductor (mage.js / archer.js: lightning
//                    leaps to the marked, now any member's marks); mark + Backstab: always a critical; toxic smoke (burning +
//                    poisoned: a 3 m cloud spreads both); firestorm (a wind skill of the archer on a burning foe spreads the burn)
//   12.3 Break       every boss has a poise gauge (100, +25% after each break) under its health bar, every elite a smaller one
//                    (Roy 29.10: x BREAK_DEF.elite = 50, a thin gold strip under its HP plate, eliteStrip); SYN_SKILLS' brk, the
//                    archer's brk(), the warrior's own (warrior.js), chill layers and the cc spec {k:'break'} take it, all through
//                    g.breakMeter.add (breakmeter.js, hooked here). At 0: BROKEN 6 s (+20% damage taken by everyone, a stun 1 s / a freeze 1.5 s land; Erebus Strike
//                    +50%, the Club of Heracles +40% in warrior.js). The foe's runner keeps the gauge (one number for all): another page sends what
//                    its blow took ('sy' b) and shows it at once; the runner sends the gauge ('sy' k)
//   12.4 caps        +% damage taken: +30% (jobt1.js takenMul, unchanged); allies' damage blessings: +40% together (Hero.temp);
//                    no self-stacking; control: after 3 in 10 s (any member's) half as long, on a normal foe, and (Roy 29.10)
//                    on an elite and a boss too (a boss's: its soft slow, and the stun / freeze of a broken boss)
// The table SYN_SKILLS is keyed by skill id: brk (Break: a number or light / mid / high), st (statuses the skill leaves, for a
// skill whose own code does not), vsBroken (extra against a broken boss), wind (firestorm), role (prep / pay: the spec's column).
// A later skill (the warrior's tiers 2-5) is joined by an entry here; or by the core's cc spec (spec 7.4: {k: 'sunder' | 'expose'
// | 'taunt' | 'break', amt}), which this file understands.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { t } from '../i18n.js';
import { tierOf, BOSS_SOFT } from '../skillcore.js';
import { breakable, poiseOf, BREAK_DEF } from './jobs/breakmeter.js';
import { pixTex } from '../skillkit.js';
import { STATUS } from './jobt1data.js';
import { audio } from '../audio.js';
import { hitR } from '../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

export const SYN = {
  poise: 100, brokenDur: 6, brokenAdd: .20, brokenStun: 1, brokenFreeze: 1.5, // 12.3
  BRK: { light: 6, mid: 12, high: 20 },          // the spec's "Break light / medium / high" (the archer's table: 6, 12-18, 30)
  chillLayer: 3, chillFreeze: 10,                 // a chill layer on a boss; its third layer (no freeze on a boss: "-20% speed + Break")
  shatter: { add: .60, r: 3, shard: .35 },        // 12.2
  smoke: { r: 3, icd: 4, n: 4 },                  // 12.2 toxic smoke: 3 m, once in 4 s on one foe, 4 ticks
  storm: { r: 4 },                                // 12.2 firestorm
  allyCap: .40,                                   // 12.4
  ccN: 3, ccWin: 10, ccHalf: .5,                  // 12.4
  backstabMarkCrit: 1,                            // 12.2 marked + Backstab: always a critical
  send: .12,                                      // s (real): the shared statuses go out at most this often
  beat: 2,                                        // s: a boss's gauge, again, while it is not full (a page that came late)
};

// ------------------------------------------------------------------------------------------- the table (by skill id)
export const SYN_SKILLS = {
  // warrior (spec 8, tiers 1-5): her Break is her own (warrior.js: warrior_data.js BREAK.cast x each skill's brk, her basic blows
  // BREAK.basic, the Club x1.4 on a broken boss) and goes through g.breakMeter.add, which this file makes the party's one gauge
  // (hookMeter). Her statuses too are her own (T1S.sunder / taunt / the core's stun): FIELDS sees them and shares them. Here: the
  // role each skill plays in 12.2 (prep / pay), and heavy (a two-handed blow that shatters the frozen, 12.2)
  pierce: { role: 'Break light' }, bluearc: { role: 'aoe filler' },
  war_shield_bash: { role: 'prep: sunder (jobt1.js)' }, leap: { role: 'prep: stun -> rogue ambush' },
  quake: { heavy: true, role: 'pay: shatter on the frozen; Break high' }, stoneskin: { role: 'defence' },
  war_challenge: { role: 'prep: taunt -> the boss\'s back free (jobt1.js)' }, riposte: { role: 'Break medium' },
  cleave: { heavy: true, role: 'pay: shatter (two-handed)' }, crescent: { role: 'Break light' },
  earthsplit: { heavy: true, role: 'pay: shatter; Break high' }, phalanx: { role: 'defence: the party behind her shields (partybuff)' },
  skill_085: { heavy: true, role: 'ultimate: Break' }, impale: { role: 'Break light' }, myrmidons: { role: 'Break medium' },
  warcry: { role: 'party blessing +10% (partybuff, inside the +40% cap)' }, skill_007: { role: 'prep: Break high on one boss' },
  war_ajax_rush: { role: 'move: ploughs the small foes aside, staggered (mobility.js, Roy 30.10)' },
  skill_032: { role: 'pay: the Minotaur Charge knocks a sundered foe down' }, harvest: { heavy: true, role: 'pay: shatter (two-handed)' },
  titanedge: { role: 'Break medium' }, skill_088: { heavy: true, role: 'ultimate: gathers the foes (prep for the mage\'s area)' },
  athena: { role: 'Break medium' }, colossus: { heavy: true, role: 'pay: shatter; Break high' }, skill_015: { role: 'Break medium' },
  skill_028: { role: 'defence' }, war_marathon_spirits: { role: 'prep: sunder all around + party guard' },
  skill_038: { role: 'prep: Break high on one boss' }, skill_043: { heavy: true, role: 'pay: shatter (two-handed)' },
  skill_061: { role: 'prep: gathers the foes; Break medium' }, skill_091: { heavy: true, role: 'ultimate: Break' },
  skill_067: { role: 'Break medium' }, skill_081: { role: 'Break medium' }, skill_036: { role: 'defence' }, skill_053: { role: 'defence' },
  war_ares_banner: { role: 'prep: sunder zone + party blessing (partybuff)' },
  skill_014: { role: 'Break light' }, skill_055: { heavy: true, role: 'pay: shatter; Break medium' },
  skill_066: { heavy: true, role: 'pay: shatter; Break medium' }, skill_049: { role: 'Break light' },
  war_twelve_labours: { heavy: true, role: 'ultimate: Break' }, war_hydra_cleave: { heavy: true, role: 'pay: sunder (twice on the sundered)' },
  war_heracles_club: { heavy: true, role: 'pay: Break 5x; +40% on a broken boss (warrior.js)' },
  war_nemean_hide: { role: 'prep: taunt' }, war_heroes_rally: { role: 'party blessing + heal (partybuff)' },
  // archer: her own Break is in archer.js (brk -> g.jobBreak); here the wind of 12.2's firestorm
  zephyr: { wind: true, role: 'pay: firestorm' },
  storm: { wind: true, role: 'pay: firestorm' },
  // rogue: a little Break (12.3 "rogue and Asclepius little, but they use the window best")
  rog_backstab: { brk: 2, role: 'pay: from behind / marked: always a critical' },
  rog_erebus_strike: { brk: 4, vsBroken: .5, role: 'pay: +50% against a broken boss (12.3)' },
  // mage of Hecate: medium (and her chill layers, SYN.chillLayer)
  mag_static_bolt: { brk: 4, role: 'prep: shock' },
  skill_002: { brk: 5 }, fireball: { brk: 5 }, skill_008: { role: 'prep: chill (Break by its layers)' },
};
const brkOfSkill = (id) => { const v = SYN_SKILLS[id]?.brk; return typeof v === 'number' ? v : SYN.BRK[v] || 0; };

const bossy = (e) => !!e && (tierOf(e) === 'boss' || !!e.giant);
const alive = (e) => !!e && !e.dead && e.state !== 'spawn';
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function installSynergy(g, { ui } = {}) {
  if (g.synergy) return g.synergy;
  const now = () => g.time || 0;
  const syn = (e) => (e._syn ||= { seen: {}, ext: {}, cc: [], hitT: new Map() });
  const st1 = (e) => (e._t1 ||= {});
  const T1S = () => g.jobT1?.T1S;
  let rt = null; // the realtime connection (attachNet)
  const on = () => !!rt && rt.status === 'on' && !!rt.meId?.();
  const meId = () => rt?.meId?.() || g.onlineChar?.id || 'me';
  const owns = (e) => !e?._n || !g.netAuth || g.netAuth.owns(e); // (unnamed, or offline: this page's own)
  const copy = (e) => !!e?._n && !!g.netAuth?.on?.() && !e._n.own;
  const stats = { sent: 0, recv: 0, applied: 0, breaks: 0, shatter: 0, smoke: 0, storm: 0 };
  const out = { s: [], c: [], b: [], k: new Map() };
  const job = () => g.jobs?.active || null;

  // ----------------------------------------------------------------------------------------- the statuses, read and written
  const dotUntil = (e, kind) => {
    let u = 0;
    for (const s of e._sk || []) if (s.kind === kind && s.left > 0) u = Math.max(u, now() + (s.left - 1) * (s.every || 1) + Math.max(0, s.next || 0));
    for (const d of e.dots || []) if (d.kind === kind && d.t > 0) u = Math.max(u, now() + d.t);
    return u;
  };
  const rawSlow = (e, k, d) => { const SB = e._n?.orig?.SB; if (SB) SB.call(e, k, d); else e.slowBy?.(k, d); }; // (a copy's slow, not sent on again)
  // key -> { get(e): until (game s), set(e, until, x), x(e): one extra number, cc: a control (12.4), look: shown only }
  const FIELDS = {
    sunder: { get: (e) => e._t1?.sunder, set: (e, u) => { st1(e).sunder = u; } },
    mark: { get: (e) => e._t1?.mark, set: (e, u) => { st1(e).mark = u; e.revealUntil = Math.max(e.revealUntil || 0, u); try { T1S()?.markFx?.(g, e); } catch { /* no core yet */ } } },
    expose: { get: (e) => e._t1?.expose?.until, set: (e, u) => { st1(e).expose = { until: u, n: STATUS.expose.n }; } }, // (each member's own 3)
    shock: { get: (e) => e._t1?.shock, set: (e, u) => { st1(e).shock = u; } },
    taunt: { get: (e) => e._t1?.taunt, x: (e) => syn(e).tauntBy || null, set: (e, u, x) => { st1(e).taunt = u; syn(e).tauntBy = typeof x === 'string' ? x : null; } },
    chill: { get: (e) => e._t1?.chill?.until, x: (e) => e._t1?.chill?.n || 0, set: (e, u, x) => { const s = st1(e), c = s.chill && s.chill.until > now() ? s.chill : (s.chill = { n: 0, until: 0 }); c.until = u; c.n = Math.max(c.n, Math.min(2, x | 0)); } },
    star: { get: (e) => e._arc?.star, set: (e, u) => { (e._arc ||= {}).star = u; e.revealUntil = Math.max(e.revealUntil || 0, u); } },
    eagle: { get: (e) => e._arc?.eagle, set: (e, u) => { (e._arc ||= {}).eagle = u; } },
    vuln: { get: (e) => e.marked, set: (e, u) => { e.marked = u; } },
    proph: { get: (e) => e._mgProph, set: (e, u) => { e._mgProph = u; st1(e).mark = Math.max(st1(e).mark || 0, u); e.revealUntil = Math.max(e.revealUntil || 0, u); } },
    blind: { get: (e) => e._blind, x: (e) => e._blindK || .2, set: (e, u, x) => { e._blind = u; e._blindK = Math.min(.5, Math.max(0, +x || .2)); } },
    nyx: { get: (e) => e._rog?.blind, set: (e, u) => { (e._rog ||= {}).blind = u; } },
    stun: { cc: true, get: (e) => ((e.stunT || 0) > 0 ? now() + e.stunT : 0), set: (e, u) => { if (owns(e) && e.feat) e.endFeat?.(); e.stunT = Math.max(e.stunT || 0, u - now()); } },
    root: { cc: true, get: (e) => (e.slow >= 1 && e.slowT > 0 ? now() + e.slowT : 0), set: (e, u) => rawSlow(e, 1, u - now()) },
    frozen: { cc: true, get: (e) => e._syn?.frozen, set: (e, u) => { syn(e).frozen = u; try { g.skillCore?.kit?.frost?.(e, u - now()); } catch { /* */ } } },
    burn: { look: true, get: (e) => Math.max(dotUntil(e, 'burn'), e._syn?.ext?.burn || 0), set: (e, u) => { syn(e).ext.burn = u; } },
    poison: { look: true, get: (e) => Math.max(dotUntil(e, 'poison'), e._syn?.ext?.poison || 0), set: (e, u) => { syn(e).ext.poison = u; } },
  };
  const KEYS = Object.keys(FIELDS);
  const until = (e, k) => { const v = FIELDS[k].get(e); return Number.isFinite(v) ? v : 0; };
  const has = (e, k) => until(e, k) > now();
  const frozen = (e) => has(e, 'frozen') && ((e.stunT || 0) > 0 || copy(e));
  const burning = (e) => has(e, 'burn');
  const poisoned = (e) => has(e, 'poison');
  const controlled = (e) => (e.stunT || 0) > 0 || (e.slow >= 1 && e.slowT > 0);

  // a status written on this page by its own player: seen here (observe) and sent; one from another page: written (recvStatus)
  function observe(e) {
    const S = syn(e), t0 = now();
    for (const k of KEYS) {
      const u = until(e, k), seen = S.seen[k] || 0;
      if (u > t0 && u > seen + .25) { // (risen: a fresh one, or one renewed; a renewal sent at most every quarter second of its end)
        S.seen[k] = u;
        if (k === 'taunt') S.tauntBy = meId(); // (a rise not from the network: this page's own warrior called)
        onStatus(e, k, u, true);
        if (e.netId && on() && !FIELDS[k].noSend) out.s.push([e.netId, k, +(u - t0).toFixed(2), FIELDS[k].x ? FIELDS[k].x(e) : 0]);
      } else if (u < seen && u <= t0 && seen > t0) S.seen[k] = u; // (cleared here: a shatter, a cleanse)
    }
  }
  function recvStatus(e, k, rem, x, from, beat = false) {
    const F = FIELDS[k]; if (!F || !(rem > 0)) return;
    const u = now() + Math.min(rem, 30), S = syn(e);
    if (u <= until(e, k) + (beat ? .75 : .05)) { S.seen[k] = Math.max(S.seen[k] || 0, u); return; } // (no stronger than what is here: the later end holds)
    if (k === 'taunt') x = typeof x === 'string' ? x.slice(0, 64) : from;
    if (F.cc && u - Math.max(now(), S.seen[k] || 0) > 1) S.cc.push(now()); // (12.4: another member's control counts too)
    F.set(e, u, x); S.seen[k] = Math.max(until(e, k), u); stats.applied++;
    onStatus(e, k, u, false);
  }
  function clearStatus(e, k) {
    const S = syn(e);
    if (k === 'frozen') { S.frozen = 0; }
    else if (k === 'stun') { e.stunT = 0; }
    S.seen[k] = 0;
  }
  // what a status starts (wherever it came from)
  function onStatus(e, k, u, local) {
    // 12.2 toxic smoke: burning and poisoned together; the foe's runner makes the cloud (once in SYN.smoke.icd)
    if ((k === 'poison' || k === 'burn') && burning(e) && poisoned(e) && owns(e)) toxicSmoke(e);
    void u; void local;
  }

  // ----------------------------------------------------------------------------------------- applying a status (an API for skills)
  // id: sunder | mark | expose | shock | taunt | chill | blind | break; for a skill's table entry `st`, and the core's cc spec
  function apply(e, id, o = {}) {
    if (!alive(e)) return false; const T = T1S();
    switch (id) {
      case 'sunder': T ? T.sunder(g, e) : (st1(e).sunder = now() + STATUS.sunder.dur); break;
      case 'mark': if (T) { T.mark(g, e); T.markFx?.(g, e); } else st1(e).mark = now() + STATUS.mark.dur; break;
      case 'expose': T ? T.expose(g, e) : (st1(e).expose = { until: now() + STATUS.expose.dur, n: STATUS.expose.n }); break;
      case 'shock': T ? T.shock(g, e) : (st1(e).shock = now() + STATUS.shock.dur); break;
      case 'taunt': if (T) T.taunt(g, e); syn(e).tauntBy = meId(); break;
      case 'chill': T?.chill?.(g, e, g.skillCore); break;
      case 'blind': e._blind = now() + (o.dur || 4); e._blindK = bossy(e) ? (o.amt || .2) / 2 : o.amt || .2; break;
      case 'break': addBreak(e, o.amt || SYN.BRK.mid); break;
      default: return false;
    }
    return true;
  }

  // ----------------------------------------------------------------------------------------- 12.3 the Break gauge
  // The gauge itself is jobs/breakmeter.js (the warrior's branch: e._brk = { max, poise, n, until }, g.breakMeter.add, the stun
  // at the break, the bar grows 25%). Here it is made ONE gauge for the whole party: its add() is wrapped so that on a copy
  // (another page runs the boss) the points go to the runner ('sy' b) and show here at once; the runner's add() is the real one,
  // and it sends the gauge ('sy' k) that every copy takes as it is. The bar under the boss's bar is drawn here (drawBreak).
  const M = () => g.breakMeter;
  const brkOf = (e) => (e._brk && typeof e._brk === 'object' ? e._brk : (e._brk = { max: poiseOf(e, { ...BREAK_DEF, poise: SYN.poise }), poise: poiseOf(e, { ...BREAK_DEF, poise: SYN.poise }), n: 0, until: -1 }));
  const broken = (e) => !!M()?.broken?.(e);
  const pred = (e) => (syn(e).pred ||= []);
  const meterBoss = (e) => breakable(e); // (breakmeter.js's: a boss, or an elite (Roy 29.10))
  let addRaw = null; // breakmeter.js's own add (the runner's)
  function addBreak(e, amt, heard = false) {
    const m = M(); if (!m || !meterBoss(e) || !(amt > 0) || !alive(e)) return false;
    if (broken(e)) return false; // (broken: the gauge waits to come back full)
    if (!owns(e)) { // another page runs it: the runner takes it down; here at once, until its word comes
      pred(e).push({ a: amt, t: performance.now() }); out.b.push([e.netId, +amt.toFixed(2)]); drawBreak(e);
      return true;
    }
    const n0 = brkOf(e).n, r = addRaw.call(m, e, amt);
    if (r) { dirty(e, brkOf(e).n > n0); if (brkOf(e).n > n0) stats.breaks++; }
    if (r && e.netId && on() && !heard) out.b.push([e.netId, +amt.toFixed(2)]); // (sent too: a page that runs it while this one thinks it does, in a hand-over, takes it as well; a copy ignores it)
    return r;
  }
  function brokeFx(e) { // (a copy's: the runner's own page had breakmeter.js's)
    g.floatAt?.(e.pos, t(L('שבור!', 'Broken!')), 'crit', (e.T?.height || 3) + .6);
    try { audio.sfxPlay('quake_slam', { vol: .8 }); } catch { /* audio not started */ }
    const core = g.skillCore;
    if (core) core.kit.shock(e.pos, { color: '#ffd24a', r0: .6, r1: (e.radius || 1) + 3, life: .6 });
    g.shake?.(.3);
  }
  const dirty = (e, now_) => { if (e.netId && on() && owns(e)) out.k.set(e.netId, { e, now: !!now_ || out.k.get(e.netId)?.now }); };
  const gaugeOf = (e) => { const B = brkOf(e); return [e.netId, +Math.max(0, B.poise).toFixed(1), B.max, B.n, +Math.max(0, B.until - now()).toFixed(2)]; };
  function recvGauge(e, [, p, max, n, bu]) {
    const B = brkOf(e), was = broken(e);
    B.max = Math.max(1, Math.min(1e4, +max || SYN.poise)); B.poise = Math.max(0, Math.min(B.max, +p || 0)); B.n = Math.max(0, n | 0);
    B.until = bu > 0 ? now() + Math.min(+bu, SYN.brokenDur + 1) : -1;
    const tn = performance.now(); syn(e).pred = pred(e).filter((x) => tn - x.t < 250); // (my blows sent a moment ago: not in its word yet)
    if (!was && broken(e)) brokeFx(e);
    drawBreak(e);
  }
  const shownPoise = (e) => { const B = brkOf(e), tn = performance.now(), P = (syn(e).pred = pred(e).filter((x) => tn - x.t < 1500)); return Math.max(0, B.poise - P.reduce((a, x) => a + x.a, 0)); };
  const hookMeter = () => {
    const m = M(); if (!m || m._syn) return; m._syn = true;
    addRaw = m.add; m.add = (e, pts, heard) => addBreak(e, pts, heard);
  };

  // ----------------------------------------------------------------------------------------- the blows (items' pre / critAdd / post)
  let cur = null; // the skill whose blow is being dealt (the core's strike, or an old skill's cast)
  const skillNow = () => cur || (g.player?.skillT >= 0 ? g.player.skillId : null);
  let shat = null;
  const wrapItems = (v) => {
    if (!v || v._syn) return; v._syn = true;
    const pre0 = v.pre.bind(v), crit0 = v.critAdd.bind(v), post0 = v.post.bind(v);
    v.pre = (e, info = {}) => {
      const P = pre0(e, info); if (!e?._syn && !e?._t1 && !e?._brk) return P; // (_brk: a boss with only a Break gauge, breakmeter.js leaves its +20% to this file)
      let k = 1; const id = skillNow(); shat = null;
      if (broken(e)) { k *= 1 + (M()?.D?.taken ?? SYN.brokenAdd); const vb = SYN_SKILLS[id]?.vsBroken; if (vb) k *= 1 + vb; } // (12.3: outside the +30% cap, the gauge is its own)
      // 12.2 shatter: a frozen foe, a heavy blow (the warrior's; the mage's own heavy spells too, 12.2's "self combo")
      // (a mage's blow on a foe her own ice froze: mage.js shatters it itself, +60% x reactK with its shards and thaw; a
      // second +60% here made her heavy spells x2.56 on her own frozen foes, Three Faces x1.36 of its budget)
      if ((info.heavy || SYN_SKILLS[id]?.heavy) && frozen(e) && (job() === 'warrior' || (job() === 'mage' && !g.mage?.MG?.frozen?.(e)))) { k *= 1 + SYN.shatter.add; shat = e; }
      return k === 1 ? P : { ...P, mul: P.mul * k };
    };
    // 12.2: marked + Backstab: always a critical (any member's mark, the Hunter's, the stars', the Prophecy's)
    v.critAdd = (e) => crit0(e) + (e && skillNow() === 'rog_backstab' && (has(e, 'mark') || has(e, 'star') || has(e, 'proph') || has(e, 'vuln')) ? SYN.backstabMarkCrit : 0);
    v.post = (e, amount, info = {}) => {
      const r = post0(e, amount, info);
      if (shat === e) { shat = null; shatter(e, amount); }
      return r;
    };
  };
  const D = Object.getOwnPropertyDescriptor(g, 'items');
  let items = g.items; wrapItems(items);
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => (D?.get ? D.get() : items), set: (v) => { if (D?.set) D.set(v); else items = v; wrapItems(D?.get ? D.get() : v); } });

  // a skill's blow: its Break (once a second a foe), its table statuses, the firestorm
  function skillHit(e, id, r) {
    if (!id || !alive(e) || (r !== true && r !== undefined)) return;
    const S = syn(e), last = S.hitT.get(id) || -9;
    if (now() - last < .9) return; S.hitT.set(id, now());
    const E = SYN_SKILLS[id]; if (!E) return;
    const b = brkOfSkill(id); if (b) addBreak(e, b);
    for (const s of E.st || []) apply(e, s);
    if (E.wind && job() === 'archer' && burning(e)) firestorm(e);
  }
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => { const r = hit0(e, mul, heavy, from, extra); if (!cur && !extra.echo && !extra.jumped) skillHit(e, skillNow(), r); return r; };
  const raw0 = g.hitRaw;
  if (raw0) g.hitRaw = (e, amount, from, extra = {}) => { const r = raw0(e, amount, from, extra); if (!extra.shard) skillHit(e, skillNow(), r); return r; };

  // ----------------------------------------------------------------------------------------- 12.2 reactions
  function shatter(e, amount) {
    stats.shatter++;
    g.floatAt?.(e.pos, t(L('ניפוץ!', 'Shatter!')), 'crit', (e.T?.height || 2) + .7);
    const core = g.skillCore;
    if (core) { core.kit.impact(e.pos, { color: '#bff0ff', r: 1.6, ringR: SYN.shatter.r, chips: 12, h: 1 }); core.kit.debris?.({ x: e.pos.x, y: e.pos.y + 1, z: e.pos.z }, { n: 12, colors: ['#ffffff', '#bff0ff', '#7fd0ff'], size: .14, speed: 5, up: 3, life: .7 }); }
    for (const f of g.enemies || []) { if (f === e || !alive(f) || f.peaceful || flat(f.pos, e.pos) > SYN.shatter.r + hitR(f)) continue; g.hitRaw?.(f, amount * SYN.shatter.shard, e.pos.clone ? e.pos.clone() : e.pos, { magic: true, el: 'ice', shard: true }); }
    // the ice ends, on every page
    clearStatus(e, 'frozen'); clearStatus(e, 'stun'); if (e.netId && on()) out.c.push([e.netId, 'frozen'], [e.netId, 'stun']);
  }
  function toxicSmoke(e) {
    const S = syn(e); if (now() - (S.smokeT || -99) < SYN.smoke.icd) return; S.smokeT = now(); stats.smoke++;
    smokeLook(e.pos);
    if (e.netId && on()) out.c.push([e.netId, 'smoke']); // (the cloud seen on every page)
    // both damages over time to the foes round it: what burns and poisons it now (the runner's), else a share of its life
    const d = (kind) => Math.max(...(e.dots || []).filter((x) => x.kind === kind).map((x) => x.dps), Math.max(1, (e.level || 1) * .8));
    for (const f of g.enemies || []) {
      if (f === e || !alive(f) || f.peaceful || flat(f.pos, e.pos) > SYN.smoke.r + hitR(f)) continue;
      syn(f).smokeT = now(); // (a foe the cloud reached makes no cloud of its own: no chain across a crowd)
      f.addDot?.('poison', d('poison'), SYN.smoke.n, 1); f.addDot?.('burn', d('burn'), SYN.smoke.n, 1);
    }
  }
  function smokeLook(pos) {
    g.floatAt?.(pos, t(L('עשן רעיל!', 'Toxic smoke!')), 'poison', 2.6);
    const core = g.skillCore; if (core) { core.kit.shock(pos, { color: '#8fe05a', r0: .4, r1: SYN.smoke.r, life: .8 }); core.kit.groundMark?.(pos, { kind: 'venom', color: '#7ac040', r: SYN.smoke.r, life: 2.5 }); }
    for (let i = 0; i < 3; i++) g.fx?.spawn?.(V3(pos.x + (Math.random() - .5) * 3, pos.y + .6, pos.z + (Math.random() - .5) * 3), 6, { colors: ['#8fe05a', '#ff8a3a', '#3a5a2a'], speed: .8, gravity: -1, life: 1.4, size: .2 });
  }
  function firestorm(e) {
    const S = syn(e); if (now() - (S.stormT || -99) < 1) return; S.stormT = now(); stats.storm++;
    g.floatAt?.(e.pos, t(L('סופת אש!', 'Firestorm!')), 'crit', (e.T?.height || 2) + .5);
    const core = g.skillCore; if (!core) return;
    core.kit.shock(e.pos, { color: '#ff8a3a', r0: .5, r1: SYN.storm.r, life: .5 });
    const c = { id: 'syn_firestorm', k: core.casts?.[0]?.k || 1, s: null, e: { el: 'fire' }, color: '#ff6a1a', g, p: g.player, done: false, hitsOn: new Map() };
    for (const f of [e, ...(g.enemies || [])]) { if (!alive(f) || f.peaceful || flat(f.pos, e.pos) > SYN.storm.r + hitR(f)) continue; core.dot(c, f, { kind: 'burn', n: 3, every: 1, beu: .05, rule: 'refresh', max: 1 }); }
  }

  // ----------------------------------------------------------------------------------------- the core: cc, Break, current skill
  let hooked = null;
  function hookCore() {
    const core = g.skillCore; if (!core || hooked === core) return; hooked = core;
    const strike0 = core.strike.bind(core), cc0 = core.cc.bind(core);
    core.strike = (c, e, beu, o) => { const w = cur; cur = c?.id || null; let r; try { r = strike0(c, e, beu, o); } finally { cur = w; } skillHit(e, c?.id, r ? true : false); return r; };
    core.cc = (c, e, spec, from) => {
      if (!spec || !alive(e)) return cc0(c, e, spec, from);
      // spec 7.4's new cc kinds, for a skill that writes them in its table
      if (spec.k === 'break') return addBreak(e, +spec.amt || SYN.BRK.mid);
      if (spec.k === 'sunder' || spec.k === 'expose' || spec.k === 'taunt') return apply(e, spec.k);
      const hard = ['stun', 'freeze', 'root'].includes(spec.k);
      // 12.4 (Roy 29.10: "applies to elites as well as bosses"): 3 controls in 10 s (anyone's) on any foe, the next half as long
      const S = syn(e); if (hard) S.cc = S.cc.filter((x) => now() - x < SYN.ccWin);
      const ccK = hard && S.cc.length >= SYN.ccN ? SYN.ccHalf : 1;
      // 12.3: a broken boss can be stunned (1 s) or frozen (1.5 s) (a broken elite: its controls as ever, below)
      if (hard && bossy(e) && meterBoss(e) && broken(e) && spec.k !== 'root') {
        const d = Math.min(spec.dur || 1, spec.k === 'freeze' ? SYN.brokenFreeze : SYN.brokenStun) * ccK; S.cc.push(now());
        if (e.feat && owns(e)) e.endFeat?.(); e.stunT = Math.max(e.stunT || 0, d);
        if (spec.k === 'freeze') { syn(e).frozen = now() + d; core.kit.frost?.(e, d); }
        core.emit('cc', { cast: c, e, k: spec.k, f: 1, dur: d }); return true;
      }
      // 12.4: a boss: its soft slow (the core's) half as long after 3 in 10 s
      if (hard && bossy(e)) {
        const bs = spec.bossSlow || [BOSS_SOFT.slow, Math.min(BOSS_SOFT.dur, spec.dur || BOSS_SOFT.dur)];
        e._skDR = null; const r = cc0(c, e, ccK < 1 ? { ...spec, dur: (spec.dur || 0) * ccK, bossSlow: [bs[0], bs[1] * ccK] } : spec, from);
        if (r) S.cc.push(now());
        return r;
      }
      // 12.4: a normal foe or an elite under control 3 times in 10 s (anyone's): half as long (in place of the core's own halving)
      if (hard) {
        const sp = ccK < 1 ? { ...spec, dur: (spec.dur || 0) * ccK } : spec;
        e._skDR = null; const r = cc0(c, e, sp, from);
        if (r === true) { S.cc.push(now()); if (spec.k === 'freeze') syn(e).frozen = now() + (e.stunT || 0); }
        return r;
      }
      return cc0(c, e, spec, from);
    };
  }
  // the chill on a boss: no freeze (12.1: "-20% speed + Break"): each layer a little Break, the third more
  const hookChill = () => {
    const T = T1S(); if (!T || T._syn) return; T._syn = true;
    const ch0 = T.chill;
    T.chill = (gg, e, core) => { const n0 = e?._t1?.chill && e._t1.chill.until > now() ? e._t1.chill.n : 0; const r = ch0(gg, e, core); if (meterBoss(e)) addBreak(e, n0 >= STATUS.chill.n - 1 ? SYN.chillFreeze : SYN.chillLayer); return r; };
  };
  g.jobBreak = (e, amt) => addBreak(e, amt); // (an older name for g.breakMeter.add; archer.js now calls the meter)

  // ----------------------------------------------------------------------------------------- 12.4 allies' blessings: +40% together
  // (allies.js gives a member's blessing as bless('jb_...'), partybuff.js as bless('pb:...'): Hero.temp sums them; past +40% of her power the rest is cut)
  const capAllies = () => {
    const H = g.hero; if (!H || H._synTemp) return; Object.defineProperty(H, '_synTemp', { value: true, enumerable: false });
    let tv = H.temp ?? null;
    Object.defineProperty(H, 'temp', { configurable: true, enumerable: false, get: () => tv, set: (v) => {
      if (v && v.power > 0) {
        let ally = 0; const fx = g.skillFx, tn = fx?.now?.() ?? now();
        for (const b of fx?.buffs || []) if (/^(jb_|pb:)/.test(String(b.id)) && b.bonus?.power > 0 && b.until > tn) ally += b.bonus.power * (b.fade ? Math.max(0, (b.until - tn) / b.fade) : 1);
        if (ally > 0) { const base = Math.max(.01, H.stats.power - (tv?.power || 0)), over = ally - SYN.allyCap * base; if (over > 0) v = { ...v, power: v.power - over }; }
      }
      tv = v;
    } });
  };

  // ----------------------------------------------------------------------------------------- the badges over a foe's head
  const ICONS = ['broken', 'sunder', 'mark', 'expose', 'vuln', 'shock', 'chill', 'frozen', 'burn', 'poison', 'blind', 'taunt', 'stun', 'root'];
  const COL = { broken: '#ffffff', sunder: '#e0883a', mark: '#ffd24a', expose: '#ff5a8a', vuln: '#ffb0d0', shock: '#8ac8ff', chill: '#bff0ff', frozen: '#5ad8ff', burn: '#ff6a1a', poison: '#7ad04a', blind: '#a88ae8', taunt: '#ff3a3a', stun: '#ffe866', root: '#c8a878' };
  function glyph(x, k, ox) {
    const c = COL[k], P = (a, b, w = 1, h = 1) => x.fillRect(ox + a, b, w, h);
    x.fillStyle = '#140c08'; x.fillRect(ox, 0, 16, 16); x.fillStyle = c; x.fillRect(ox, 0, 16, 1); x.fillRect(ox, 15, 16, 1); x.fillRect(ox, 0, 1, 16); x.fillRect(ox + 15, 0, 1, 16);
    x.fillStyle = c;
    switch (k) {
      case 'broken': for (let i = 0; i < 6; i++) P(3 + i, 3 + (i % 2 ? 2 : 0) + i, 2, 1); P(9, 3, 1, 10); x.fillStyle = '#ffd24a'; P(4, 11, 3, 2); P(11, 4, 2, 3); break;
      case 'sunder': P(4, 3, 8, 2); P(4, 5, 2, 6); P(10, 5, 2, 6); P(6, 11, 4, 2); x.fillStyle = '#140c08'; P(7, 3, 1, 4); P(8, 7, 1, 4); break;
      case 'mark': P(5, 3, 6, 1); P(5, 12, 6, 1); P(3, 5, 1, 6); P(12, 5, 1, 6); P(4, 4); P(11, 4); P(4, 11); P(11, 11); x.fillStyle = '#ff5a3a'; P(7, 7, 2, 2); break;
      case 'expose': P(3, 7, 10, 2); P(5, 5, 6, 1); P(5, 10, 6, 1); x.fillStyle = '#ffffff'; P(7, 6, 2, 4); break;
      case 'vuln': P(7, 3, 2, 7); P(5, 8, 6, 2); P(6, 10, 4, 1); P(7, 11, 2, 1); break;
      case 'shock': P(9, 2, 2, 3); P(7, 5, 2, 3); P(5, 8, 6, 1); P(8, 9, 2, 2); P(6, 11, 2, 3); break;
      case 'chill': P(7, 3, 2, 10); P(3, 7, 10, 2); P(4, 4); P(11, 4); P(4, 11); P(11, 11); P(5, 5); P(10, 5); P(5, 10); P(10, 10); break;
      case 'frozen': for (let i = 0; i < 5; i++) { P(8 - i, 3 + i, 2 * i, 1); P(8 - i, 12 - i, 2 * i, 1); } x.fillStyle = '#ffffff'; P(7, 5, 1, 2); break;
      case 'burn': P(7, 3, 2, 2); P(6, 5, 4, 2); P(5, 7, 6, 3); P(6, 10, 4, 2); x.fillStyle = '#ffe06a'; P(7, 8, 2, 3); break;
      case 'poison': P(7, 3, 2, 2); P(6, 5, 4, 2); P(5, 7, 6, 4); P(6, 11, 4, 1); x.fillStyle = '#d8ffb0'; P(6, 8, 1, 2); break;
      case 'blind': P(3, 7, 10, 2); P(5, 5, 6, 1); P(5, 10, 6, 1); x.fillStyle = '#ff5a5a'; for (let i = 0; i < 10; i++) P(3 + i, 3 + i); break;
      case 'taunt': P(7, 3, 2, 7); P(7, 11, 2, 2); break;
      case 'stun': P(7, 3, 2, 10); P(3, 7, 10, 2); P(5, 5, 6, 6); x.fillStyle = '#140c08'; P(7, 7, 2, 2); break;
      case 'root': for (let i = 0; i < 3; i++) { P(3 + i * 4, 6, 3, 1); P(3 + i * 4, 9, 3, 1); P(3 + i * 4, 6, 1, 4); P(5 + i * 4, 6, 1, 4); } break;
      default: break;
    }
  }
  const activeOf = (e) => {
    const t0 = now(), a = [];
    if (broken(e)) a.push('broken');
    if (has(e, 'sunder')) a.push('sunder');
    if (has(e, 'mark') || has(e, 'star') || has(e, 'eagle') || has(e, 'proph')) a.push('mark');
    if (e._t1?.expose && e._t1.expose.until > t0) a.push('expose');
    if (has(e, 'vuln')) a.push('vuln');
    if (has(e, 'shock')) a.push('shock');
    if (frozen(e)) a.push('frozen'); else if (has(e, 'chill')) a.push('chill');
    if (burning(e)) a.push('burn');
    if (poisoned(e)) a.push('poison');
    if (has(e, 'blind') || has(e, 'nyx')) a.push('blind');
    if (has(e, 'taunt')) a.push('taunt');
    if ((e.stunT || 0) > 0 && !frozen(e)) a.push('stun');
    if (e.slow >= 1 && e.slowT > 0) a.push('root');
    return a.sort((p, q) => ICONS.indexOf(p) - ICONS.indexOf(q)).slice(0, 8);
  };
  const badges = new Map(); // e -> { spr, key }
  function badge(e) {
    const B = badges.get(e), list = alive(e) && !e.hidden ? activeOf(e) : [], key = list.join(',');
    if (!list.length) { if (B) { B.spr.removeFromParent(); B.spr.material.dispose(); badges.delete(e); } return; }
    let b = B;
    if (!b) { const m = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false }); m.userData.own = true; const spr = new THREE.Sprite(m); spr.renderOrder = 999; spr.userData.fx = true; g.scene?.add(spr); b = { spr, key: '' }; badges.set(e, b); }
    if (b.key !== key) { b.key = key; const tex = pixTex('syn:' + key, 16 * list.length + (list.length - 1) * 2, 16, (x) => list.forEach((k, i) => glyph(x, k, i * 18))); b.spr.material.map = tex; b.spr.material.needsUpdate = true; const s = .46; b.spr.scale.set(s * list.length + (list.length - 1) * s / 8, s, 1); b.n = list.length; }
    const hTop = (e.T?.height || 1.8) * (e.rig?.root?.scale?.y || 1) / (e.baseScale || 1) * (e.baseScale || 1);
    b.spr.position.set(e.pos.x, e.pos.y + (e.hop || 0) + hTop + 1.75, e.pos.z); // (above its name and level)
  }

  // ----------------------------------------------------------------------------------------- the gauge under the boss's bar
  // (breakmeter.js asks g.synergy.drawBreak for its bar when it is here: one bar, with its words, the same on every page)
  let css = false;
  const durOf = () => M()?.D?.dur || SYN.brokenDur;
  function drawBreak(e) {
    const bar = e?.ui; if (!bar || typeof document === 'undefined' || !e._brk) return;
    if (!css) { css = true; const s = document.createElement('style'); s.id = 'syn-css'; s.textContent = '.bossbar .bb-poise{position:relative;height:13px;margin:5px auto 0;width:62%;border:2px solid #1a120a;background:#2a2016;box-shadow:0 0 0 1px #8a7048}.bossbar .bb-poise .bbk-fill{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#fff2c0 0 2px,#c89a30 2px);transition:width .12s linear}html[dir="rtl"] .bossbar .bb-poise .bbk-fill{left:auto;right:0}.bossbar .bb-poise.broken .bbk-fill{background:linear-gradient(#ffffff 0 2px,#ff7a2a 2px);animation:bbk .5s steps(2) infinite}.bossbar .bb-poise .bbk-lbl{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 10px/1 var(--font-body,sans-serif);color:#fff6dc;text-shadow:0 1px 0 #000,0 -1px 0 #000,1px 0 0 #000,-1px 0 0 #000;white-space:nowrap;letter-spacing:.03em}html[lang="he"] .bossbar .bb-poise .bbk-lbl{font-family:"Rubik",sans-serif;letter-spacing:0}@keyframes bbk{50%{opacity:.65}}'; document.head.appendChild(s); }
    let el = bar.querySelector('.bb-poise');
    if (!el) { el = document.createElement('div'); el.className = 'bb-poise'; el.innerHTML = '<div class="bbk-fill"></div><span class="bbk-lbl"></span>'; bar.appendChild(el); }
    el.hidden = false; el.owner = e;
    const B = brkOf(e), br = broken(e), fill = el.firstChild, lbl = el.lastChild, left = B.until - now();
    el.classList.toggle('broken', br);
    const w = br ? left / durOf() : shownPoise(e) / Math.max(1, B.max);
    fill.style.width = (Math.max(0, Math.min(1, w)) * 100).toFixed(1) + '%';
    const txt = br ? t(L(`שבור! +20% נזק · ${Math.ceil(left)}`, `BROKEN! +20% damage · ${Math.ceil(left)}`)) : t(L('יציבות', 'Poise')) + (B.n ? ` ×${B.n}` : '');
    if (lbl.textContent !== txt) lbl.textContent = txt;
    el.dataset.p = Math.round(shownPoise(e)); el.dataset.max = Math.round(B.max);
  }
  // Roy 29.10: an elite's smaller gauge: a thin gold strip under its HP plate (entities.js plate: 48 x 12 px at 1.6 x .4 m), the
  // same 33 px as its HP fill; orange and shrinking while it is broken. Shown with its plate.
  const strips = new Map(); // elite -> { sp, c, tex, k }
  function eliteStrip(e) {
    let S = strips.get(e);
    if (e.dead || !g.enemies.includes(e) || !e.bar) { if (S) { S.sp.removeFromParent(); S.tex.dispose(); S.sp.material.dispose(); strips.delete(e); } return; }
    if (!S) {
      const c = document.createElement('canvas'); c.width = 48; c.height = 4;
      const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false })); sp.scale.set(1.6, 4 / 30, 1); sp.renderOrder = 20; sp.name = 'eliteBreak';
      g.scene.add(sp); strips.set(e, (S = { sp, c, tex, k: '' }));
    }
    const B = brkOf(e), br = broken(e), w = br ? (B.until - now()) / durOf() : shownPoise(e) / Math.max(1, B.max), px = Math.round(33 * Math.max(0, Math.min(1, w)));
    S.sp.visible = !!e.bar.visible; S.sp.position.set(e.bar.position.x, e.bar.position.y - .22, e.bar.position.z);
    const key = px + (br ? 'b' : '');
    if (S.k !== key) {
      S.k = key; const x = S.c.getContext('2d'); x.clearRect(0, 0, 48, 4);
      x.fillStyle = '#1a120a'; x.fillRect(12, 0, 35, 4); x.fillStyle = '#2a2016'; x.fillRect(13, 1, 33, 2);
      x.fillStyle = br ? '#ff7a2a' : '#c89a30'; x.fillRect(13, 1, px, 2); x.fillStyle = br ? '#ffffff' : '#fff2c0'; x.fillRect(13, 1, px, 1);
      S.tex.needsUpdate = true;
    }
    S.sp.userData.poise = Math.round(shownPoise(e)); S.sp.userData.max = Math.round(B.max); S.sp.userData.broken = br;
  }
  function gauge() { // the boss whose bar is up: its gauge every frame (the timer, a copy's word); another's gone
    const bar = typeof document !== 'undefined' ? document.querySelector('.bossbar') : null; if (!bar) return;
    const e = bar.hidden || bar.classList.contains('gone') ? null : (g.enemies || []).find((x) => x.ui === bar && !x.dead && meterBoss(x));
    const el = bar.querySelector('.bb-poise');
    if (!e) { if (el) el.hidden = true; return; }
    brkOf(e); drawBreak(e);
  }

  // ----------------------------------------------------------------------------------------- every frame
  let acc = 0, beatT = 0;
  g.updaters?.push({ fn: (dt) => {
    hookCore(); hookChill(); capAllies(); hookMeter();
    const p = g.player; if (!p || !g.enemies) return;
    const t0 = now();
    for (const e of g.enemies) {
      if (!e || e.dead) continue;
      // a copy (another page runs it) has no update of its own: its stun and slow wear off here (they stuck for ever before)
      if (copy(e)) {
        if (e.stunT > 0) e.stunT = Math.max(0, e.stunT - dt);
        if (e.slowT > 0) { e.slowT = Math.max(0, e.slowT - dt); if (e.slowT <= 0) e.slow = 0; }
      }
      // the taunt: whoever runs the foe turns it to the warrior who called (authority.js focus)
      if (e._syn?.tauntBy && e._n && owns(e) && has(e, 'taunt') && g.netAuth?.on?.()) e._n.focus = e._syn.tauntBy === 'me' ? meId() : e._syn.tauntBy; // (logic167: the cheap test first, the same answer)
    }
    if ((acc += dt) >= .1) {
      acc = 0;
      for (const e of g.enemies) if (e && !e.dead && (e._t1 || e._syn || e._arc || e._rog || e.marked || e._blind || e.stunT > 0 || e.slowT > 0 || e._sk?.length || e.dots?.length)) { if (flat(e.pos, p.pos) < 120) observe(e); }
    }
    for (const e of g.enemies) if (e && !e.dead && (badges.has(e) || e._t1 || e._syn || e._arc || e.stunT > 0 || e.slowT > 0)) badge(e);
    for (const e of [...badges.keys()]) if (e.dead || !g.enemies.includes(e)) badge(e);
    gauge();
    for (const e of g.enemies) if (e && !e.dead && e.elite && !bossy(e) && meterBoss(e) && !strips.has(e) && flat(e.pos, p.pos) < 60) eliteStrip(e);
    for (const e of [...strips.keys()]) eliteStrip(e);
    // the network: at most every SYN.send s
    if (rt) {
      const tn = performance.now();
      if (tn - (flush.last || 0) >= SYN.send * 1000) flush(tn);
      if ((beatT -= dt) <= 0) {
        beatT = SYN.beat;
        for (const e of g.enemies) if (e?.netId && !e.dead && e._brk && meterBoss(e) && owns(e) && (e._brk.poise < e._brk.max || broken(e) || e._brk.n)) dirty(e);
        // a beat of what is on the foes near this page (a word lost on the way, a page that came late): taken only when it is
        // clearly longer than what is there (no fresh expose for a member who used it)
        if (on()) for (const e of g.enemies) {
          if (!e?.netId || e.dead || !e._syn || flat(e.pos, p.pos) > 120) continue; // (every page: a copy's own word may be the lost one)
          for (const k of KEYS) { const u = until(e, k); if (u > now() + .5 && !FIELDS[k].look) out.s.push([e.netId, k, +(u - now()).toFixed(2), FIELDS[k].x ? FIELDS[k].x(e) : 0, 1]); }
        }
      }
    }
    void t0;
  } });

  // ----------------------------------------------------------------------------------------- the network ('sy' on the zone channel)
  function flush(tn) {
    if (!on()) { out.s.length = out.c.length = out.b.length = 0; out.k.clear(); return; }
    if (!out.s.length && !out.c.length && !out.b.length && !out.k.size) return;
    flush.last = tn;
    const msg = {};
    if (out.s.length) msg.s = out.s.splice(0, 60);
    if (out.c.length) msg.c = out.c.splice(0, 30);
    if (out.b.length) { const sum = new Map(); for (const [id, a] of out.b.splice(0)) sum.set(id, (sum.get(id) || 0) + a); msg.b = [...sum].map(([id, a]) => [id, +a.toFixed(2)]); }
    if (out.k.size) { msg.k = []; for (const { e } of out.k.values()) if (!e.dead && e.netId) msg.k.push(gaugeOf(e)); out.k.clear(); if (!msg.k.length) delete msg.k; }
    if (!Object.keys(msg).length) return;
    stats.sent++; rt.sendZone('sy', msg);
  }
  function onSy(p, from) {
    if (!p || typeof from !== 'string' || from === meId()) return;
    stats.recv++;
    const by = (id) => (typeof id === 'string' && id.length < 80 ? g.netAuth?.byNet?.get(id) || (g.enemies || []).find((x) => x.netId === id) : null);
    if (Array.isArray(p.s)) for (const r of p.s.slice(0, 80)) { if (!Array.isArray(r) || !FIELDS[r[1]]) continue; const e = by(r[0]); if (e && alive(e)) recvStatus(e, r[1], +r[2], r[3], from, r[4] === 1); }
    if (Array.isArray(p.c)) for (const r of p.c.slice(0, 40)) {
      if (!Array.isArray(r)) continue; const e = by(r[0]); if (!e || !alive(e)) continue;
      if (r[1] === 'smoke') smokeLook(e.pos); else if (r[1] === 'frozen' || r[1] === 'stun') clearStatus(e, r[1]);
    }
    if (Array.isArray(p.b)) for (const r of p.b.slice(0, 40)) { if (!Array.isArray(r)) continue; const e = by(r[0]); if (e && owns(e) && meterBoss(e)) addBreak(e, Math.min(60, Math.max(0, +r[1] || 0)), true); }
    if (Array.isArray(p.k)) for (const r of p.k.slice(0, 20)) { if (!Array.isArray(r)) continue; const e = by(r[0]); if (e && !owns(e) && meterBoss(e)) recvGauge(e, r); }
  }
  function attachNet(r) {
    if (rt === r) return; rt = r;
    r.onZone('sy', onSy);
  }

  const api = g.synergy = {
    SYN, SYN_SKILLS, FIELDS, stats, apply, addBreak, drawBreak, brkOf, broken, shownPoise, activeOf, has, frozen, burning, poisoned, controlled, attachNet,
    owns, observe: (e) => observe(e), flush: () => flush(performance.now()), _out: out, _badges: badges, _strips: strips,
  };
  void ui;
  return api;
}
