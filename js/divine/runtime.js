// Roy 05.12 (CAMPAIGN ONLY, DIVINE PATHS): the runtime. main.js imports it only when the game is not online (installDivine) and
// calls it before the hero is made; nothing here runs online, and the online skill tables (weapons.js SKILLS' own entries, the jobs'
// trees, skillsv2/v4) are never written: the 60 CP records are added under their own ids, only on this page.
// What it does:
//   SKILLS     the 60 CP skills as campaign skill records: the existing cast engine plays them (skills.js castSkill: the pose, the
//              stamina, the cooldown, interrupt rules), their blows go through g.hitEnemy (crit, weapon, the one difficulty factor,
//              hit numbers: never a second damage system). Coefficients are per full cast per target over one normalized blow
//              (skillBase), split over the authored ticks (Houndbreaker 40/60); each AoE tick hits up to its cap, nearest first.
//   STAMINA    each skill its own cost (cpdata.js sta: 3 + 2 x coefficient + 0.3 x cooldown; buffs 8 + 0.3 x cooldown; ultimates
//              40 + cooldown / 20, as campsta.js's ultimates; + the element's weight), paid from the pool the roll and the sprint use
//   ULTIMATES  the three ULTIMATE cards are ultimates as the old ones were (record .ult): a roll cannot cut one, nor another skill once
//              its impact began (skills.js skillNoRoll / skillLocked); they sit in the loadout's active places (rpg.js assign,
//              main.js bindSkill let a campaign CP ultimate into a regular place); RISE keeps place 3 (F)
//   EFFECTS    Roy 07.12 ("the skills don't look, in animation, like the ONLINE ones"): a cast is drawn with the online skills' own
//              machinery. Her BODY: choreo.js, a pose sequence per shape over the cast's own time (the online poses, models.js
//              skillPose: wind-up, the stroke on the blow's tick, follow-through, recovery; a buff: on her arms while she walks).
//              Its LIGHT: glowfx.js (skillsv4/glow.js's crescent / beam / wall and its one particle draw, pooled: 16 pieces made
//              once) and vfx.js's ground pieces (scorch, cracks, rock, bolt: 51, one batched run, fxrun.js); vfxshapes.js is what
//              each of the 31 shapes draws. Nothing made or disposed per cast or per frame; a CP cast takes no 2D layer (fx2d.js),
//              as an online v4 cast does not
//   MARKS      Scorch/Wet/Fracture/Exposed/Charged (base) and Radiant/Umbral (overlay), 6 s, one base and one overlay per enemy,
//              applied after the impact; reactions (+12%, a shared 6 s per-target ICD, overlay first, never on the same event)
//   BONUSES    next-cast, marked-boss, element mantle, field combo, reaction, conditional: the highest of each group, summed, capped
//              at +35% (BONUS_CAP) on one hit; difficulty and crit stay the engine's own single application
//   PASSIVES   only while the card sits on the skill bar (either row) or in the mobility slot (state.js enabled)
//   BAR        Roy 06.12, later: the skill bar IS the loadout (state.js v2): 20 cells, the HUD's row (cells 0-9) and the row its arrow
//              opens (10-19); each cell a card, RISE, an item ('i:id') or an action ('a:id', 'a:potion0' the health potion key). Cell c
//              sits on the hero's place CELL_PLACE[c] (Q E R X Z F, then places 6-19, keys.js CELL_KEYS); main.js casts a place's
//              skill or uses its thing (thingAt). A save's old quick slots (quickbar.js g.flags.quick) move into free cells (adoptQuick)
//   ROLL       Roy 06.12: no mobility slot. Space is the roll (entities.js Player) always; a mobility card is a skill of the bar like any other and
//              acts instead of the roll only if she binds its cell to Space herself (keys.js). Safety net: any mobility cast counts as a dodge for
//              the story's mirroring hoplites (onEvent 'cast'), so a roll puzzle can never be stuck behind a replaced roll
//   FIRST      Roy 06.12: the first skill at the start, no temple: the start pick (gate 1, three AOE cards) at the end of the prologue's
//              morning (story.js -> firstSkill); a new game only (state.js first)
//   CHAPTERS   story.js run: after each chapter, its reward (once), then the next gate's pick before the story goes on (draft.js);
//              a legacy save's missed picks wait for the next safe moment (no fight, no scene, not dead), oldest first. Roy 06.12: the
//              pick is mandatory (the window has no Later; the null paths below stay as guards), and the reward and "joins your
//              skills" messages are quiet cards in the drops' feed on the right (ui.itemGet), no longer toasts in the middle
//   OLD SKILLS the v4 campaign skills (campv4.js) are no longer installed in the campaign; a save's old skills are dropped (RISE, the
//              Delphi quest's ultimate, stays on its F key: not part of this request), story gifts and quest skill rewards turn
//              into the drachmas / relics / items of GIFT_SWAP and QUEST_SWAP (this page's copy of the quests only)
//   BOSSES     each chapter boss's signature move (registry.js REWARDS) shows the skill she will earn from it (bossEcho: its name
//              over the boss and the skill's own effect; telegraph, damage and timing unchanged)
import * as THREE from '../three.module.min.js';
import { SKILLS, EXTRA_ICONS } from '../weapons.js';
import { addCast, sfx } from '../skills.js';
import { bless } from '../skillbook.js';
import { fxrunWarm } from '../fxrun.js';
import { t } from '../i18n.js';
import { CP_ICONS } from './icons.js';
import { QUESTS } from '../quests.js';
import * as campSta from '../campsta.js';
import { keys } from '../keys.js';
import { BY, SKILLS_CP, isCP, STARTER, START_GATE, BASE, OVERLAY, MARK_OF, MARK_NAME, EL_LOOK, BOSS_MOVE, LAST_CH } from './registry.js';
import * as ST from './state.js';
import { DesignBug } from './picker.js';
import * as VX from './vfx.js';
import * as SH from './vfxshapes.js';
import * as GL from './glowfx.js';
import * as FL from './flames.js';
import * as CH from './choreo.js';

const L = (he, en) => ({ he, en });
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PI = Math.PI;
export const MARK_T = 6, REACT_ICD = 6, REACT_BONUS = .12, BONUS_CAP = .35;
const ICON = (id) => CP_ICONS[id.toLowerCase()] || ''; // (the icons travel in the code: the release ships no loose images, tools/divine_icons.py)

// ---------------------------------------------------------------- the old rewards' replacements (campaign only)
// story gifts of chapters 1-4 (story.js / isle.js learnSkill ids) and the quests that gave a skill or an ultimate
export const GIFT_SWAP = {
  stoneskin: [['drachma', 150]], 'SKL-005': [['drachma', 150]], // (Athena's first gift: FIRST_GIFT may name either)
  whirl: [['drachma', 200]], fate: [['drachma', 250]], hellfire: [['drachma', 300]], venomtrail: [['drachma', 350]], wave: [['drachma', 400]],
};
export const QUEST_SWAP = {
  q_hermes: [['drachma', 300]], q_moly: [['drachma', 400]], q_amazons2: [['drachma', 600]], q_quake: [['drachma', 900], ['relic', 1]],
  q_forge: [['drachma', 900], ['relic', 1]], q_seer: [['drachma', 900], ['relic', 1]], q_thunder: [['drachma', 1200], ['relic', 2]],
  q_oath: [['drachma', 800], ['relic', 2]], q_zeus: [['drachma', 1500], ['relic', 3]], q_inferno: [['drachma', 2000], ['relic', 4]],
  q_gaia: [['drachma', 2500], ['relic', 5]], q_void: [['drachma', 3000], ['relic', 6]],
};

// ---------------------------------------------------------------- shapes -> poses and looks
// Roy 06.12 (CAMPAIGN: "all the campaign skills are sword skills, there are no wands / staffs / bows"): every shape plays a pose that
// holds the sword (skills.js / models.js skillPose): dash = a forward lunge with the blade leading (the thrust), sweep = a cut across,
// smash = an overhead chop, slam / quake = the blade driven into the ground, whirl = a spinning cut, thunder / heal / summon / ult =
// the sword raised (ult: raised, then brought down). No pose with an empty spell hand (cast), a throw or a fling (fate). A BUFF plays
// no pose at all (onMove: she keeps walking), its look is the ring / beam round her.
// Roy 07.12: this is the cast's BASE pose only (what the engine starts it with); choreo.js lays the shape's own sequence of poses
// over it each frame of the cast (castOf: CH.pose), and a buff's pose on her upper body while she walks (CH.upper).
const ANIM = { dash: 'dash', portal: 'dash', arc: 'sweep', wave: 'sweep', triple: 'sweep', prism: 'smash', bolt: 'thunder', spikes: 'quake', fang: 'smash',
  hammer: 'smash', chainbreak: 'smash', chains: 'smash', mark: 'smash', beam: 'dash', spear: 'dash', mirror: 'smash', maze: 'slam', vortex: 'whirl',
  roots: 'slam', cage: 'thunder', fountain: 'heal', spiral: 'whirl', anvil: 'slam', phalanx: 'summon', sun: 'ult', dome: 'summon', shield: 'aegis',
  knot: 'aegis', halo: 'heal', wings: 'heal', ring: 'heal' };
const DUR = { MOBILITY: .5, AOE: .7, BOSS: .75, BUFF: .45, UTILITY: .6, ULTIMATE: 1.1 };
const SND = { MOBILITY: ['dash_start', 'skill_dash'], AOE: ['whirl_start', 'skill_whirl'], BOSS: ['quake_lift', 'skill_smash'], BUFF: ['heal_call', 'skill_heal'],
  UTILITY: ['glyph', 'magic'], ULTIMATE: ['zeus_rise', 'oath_crouch'] };
const HIT_SND = { fire: 'fire_boom', water: 'splash', earth: 'quake_slam', wind: 'whirl_spin', lightning: 'thunder_bolt', light: 'oath_beam', dark: 'magic', neutral: 'heavy_swing' };
const ENGINE_EL = { fire: 'fire', lightning: 'lightning' }; // (the engine's own element words: the hit's colour and sound; the rest neutral)
const col = (s) => EL_LOOK[s.el]?.c || '#ffffff';
// visual tier by the chapter she is in (spec 5: milestones 5 / 9 / 13 / 17 add staging, never damage)
const tierNow = (g) => { const n = g.story?.chN?.() ?? 1; return n >= 17 ? 4 : n >= 13 ? 3 : n >= 9 ? 2 : n >= 5 ? 1 : 0; };

let G = null, D = null;
const fxState = { next: [], mantle: [], fields: [], shield: null, dr: [], healMul: [], mirror: null, icd: {}, lastEl: null, lastRole: null, lastCastT: -99, lastMobT: -99, lastBaseT: -99, guardT: -99, hurtT: -99 };
const serial = new WeakMap(); let serialN = 0;
const sid = (e) => { let n = serial.get(e); if (!n) serial.set(e, (n = ++serialN)); return n; };
const alive = (e) => e && !e.dead && e.state !== 'spawn' && !e.hidden;
const now = () => G?.time ?? 0;
const on = (id) => !!D && ST.enabled(D).has(id);
const enabledList = () => (D ? [...ST.enabled(D)] : []);
const icdOk = (k, s) => { const t0 = fxState.icd[k] ?? -99; if (now() < t0) return false; fxState.icd[k] = now() + s; return true; };

// ---------------------------------------------------------------- marks
export function markOn(e, kind) { const m = e._cpm; if (!m) return null; const x = OVERLAY_MARKS.has(kind) ? m.ov : m.base; return x && x.k === kind && x.until > now() ? x : null; }
const OVERLAY_MARKS = new Set(['Radiant', 'Umbral']);
function applyMark(e, kind) {
  if (!kind || !alive(e)) return;
  const m = e._cpm || (e._cpm = { base: null, ov: null }), slot = OVERLAY_MARKS.has(kind) ? 'ov' : 'base';
  const fresh = !m[slot] || m[slot].k !== kind || m[slot].until <= now();
  m[slot] = { k: kind, until: now() + MARK_T, at: now() };
  if (fresh) G.floatAt?.(e.pos, t(MARK_NAME[kind]), 'miss', (e.T?.height || 2) + .4);
}
const elOfMark = (k) => Object.keys(MARK_OF).find((el) => MARK_OF[el] === k);

// ---------------------------------------------------------------- the bonus of one direct hit
// ctx: { s (the skill), e (target), first (the cast's first eligible impact on this target), tick, ticks, cast (cast-level state) }
function bonusFor(ctx) {
  const { s, e, cast } = ctx, grp = { next: cast.next || 0, boss: 0, mantle: 0, field: cast.field || 0, react: 0, cond: 0 };
  // mantles: an element buff (Hestia's Mantle, Spring, Bastion, Aeolus, Stormheart, the two aegises for the attuned element)
  for (const m of fxState.mantle) if (m.until > now() && m.el === s.el) grp.mantle = Math.max(grp.mantle, m.amt);
  if (ctx.first) {
    // marked boss (+8% once per 6 s per card): the base cards by their own mark, the overlay ones by base-element hits
    if (e.boss) for (const id of enabledList()) {
      const P = PASSIVE[id]; if (P?.k !== 'markedBoss') continue;
      if (P.overlay ? !BASE.includes(s.el) : false) continue;
      if (markOn(e, P.mark) && icdOk(id + ':' + sid(e), 6)) grp.boss = Math.max(grp.boss, .08);
    }
    // Kampe's Sting's mark: her next three direct hits on it
    if (e._cpVow && e._cpVow.until > now() && e._cpVow.n > 0) { e._cpVow.n--; grp.boss = Math.max(grp.boss, .10); }
    // reactions: a qualifying hit consumes a matching mark (+12%), shared per-target ICD, overlay first, never the mark this event applied
    if (!e._cpRx || e._cpRx <= now()) {
      let done = false;
      for (const pass of ['ov', 'base']) {
        if (done) break;
        for (const id of enabledList()) {
          const P = PASSIVE[id]; if (P?.k !== 'react') continue;
          const m = markOn(e, P.mark); if (!m || (pass === 'ov') !== OVERLAY_MARKS.has(P.mark) || m.at >= ctx.t0) continue;
          const ok = P.overlay ? BASE.includes(s.el) : s.el !== elOfMark(P.mark) && s.el !== 'neutral';
          if (!ok) continue;
          e._cpm[pass] = null; e._cpRx = now() + REACT_ICD; grp.react = REACT_BONUS; done = true;
          G.floatAt?.(e.pos, '+' + Math.round(REACT_BONUS * 100) + '%', 'exp', (e.T?.height || 2) + .7); break;
        }
      }
    }
  }
  if (ctx.cond) grp.cond = Math.max(grp.cond, ctx.cond);
  const sum = grp.next + grp.boss + grp.mantle + grp.field + grp.react + grp.cond;
  return Math.min(BONUS_CAP, sum);
}

// ---------------------------------------------------------------- one direct hit of a CP skill
function strike(s, e, w, cast, o = {}) {
  if (!alive(e)) return false;
  const first = !cast.hit.has(e); cast.hit.add(e);
  const b = bonusFor({ s, e, cast, first, cond: o.cond || 0, t0: cast.t0 });
  const boss = !!(e.boss || e.T?.boss);
  const r = G.hitEnemy(e, s.coef * w * (1 + b), !!o.heavy, o.from || G.player.pos, { lines: 1, sid: s.id, cp: true, el: ENGINE_EL[s.el] || null,
    knock: boss ? 0 : o.knock || 0, stun: boss ? 0 : o.stun || 0, stagger: boss ? 0 : o.stagger || 0, snd: o.snd });
  if (r === true) {
    if (first && s.mark && !s.echo) applyMark(e, s.mark); // after the impact (never consumed by the event that applied it)
    if (o.slow && !boss) e.slowBy?.(o.slow, o.slowT || 3);
    cast.landed = (cast.landed || 0) + 1; if (first) cast.targets = (cast.targets || 0) + 1;
    if (fxState.mirror && fxState.mirror.until > now() && first && !o.secondary) { // Mirror Verdict: one secondary hit, 35%, no procs
      fxState.mirror = null; G.skillFx?.after(.15, () => { if (alive(e)) G.hitEnemy(e, s.coef * w * .35, false, G.player.pos, { lines: 1, cp: true, tick2: true, echo: true }); }, null);
      GL.flare(G.player.pos.x, G.player.pos.y + 1.2, G.player.pos.z, '#e8eef8', 1.4, .3);
    }
    onEvent('hit', { s, e, cast, first });
  }
  return r === true;
}
// the foes in a circle / cone / lane, nearest first then by a stable serial, at most cap
function foesIn(test, cap, from) {
  const out = []; for (const e of G.enemies || []) if (alive(e) && test(e)) out.push(e);
  out.sort((a, b) => (Math.hypot(a.pos.x - from.x, a.pos.z - from.z) - Math.hypot(b.pos.x - from.x, b.pos.z - from.z)) || sid(a) - sid(b));
  return cap > 0 ? out.slice(0, cap) : [];
}
const R = (e) => (e.T?.radius || .6);
const inCircle = (c, r) => (e) => Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < r + R(e);
const inCone = (p, a, r, half) => (e) => { const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz); if (d > r + R(e)) return false; if (d < 1) return true; let da = Math.abs(Math.atan2(dx, dz) - a) % (2 * PI); if (da > PI) da = 2 * PI - da; return da < half; };
const inLane = (p, a, len, w) => (e) => { const dx = e.pos.x - p.x, dz = e.pos.z - p.z, f = dx * Math.sin(a) + dz * Math.cos(a), s = -dx * Math.cos(a) + dz * Math.sin(a); return f > -.5 && f < len + R(e) && Math.abs(s) < w / 2 + R(e); };

// ---------------------------------------------------------------- the cast of each role / shape
function castOf(s) {
  return (g, p, sk, tgt) => {
    const cast = { s, hit: new Set(), t0: now(), next: takeNext(s), field: 0, landed: 0, targets: 0 };
    onEvent('cast', { s, cast });
    const tier = tierNow(g), c = col(s);
    const fwd = () => [Math.sin(p.facing), Math.cos(p.facing)];
    const ticksAt = (n, a, b) => Array.from({ length: n }, (_, i) => a + (b - a) * (n === 1 ? 0 : i / (n - 1)));
    const W = (i) => (s.id === 'CP-006' ? [.4, .6][i] : 1 / Math.max(1, s.ticks));
    const at = (k, fn) => { let done = false; return (t) => { if (!done && t >= k) { done = true; fn(); } }; };
    const seq = []; const tick = (dt, tt) => { for (const f of seq) f(tt, dt); };
    // (Roy 06.12, the look: the gather before the release, as long as the engine's own wait for the first blow)
    const first = s.role === 'BOSS' ? (s.id === 'CP-012' ? .45 : .42) : s.role === 'UTILITY' ? .45 : s.dur > 0 ? .5 : .4;
    SH.castStart(s, p, first * (DUR[s.role] || .6), tier);
    // (Roy 07.12: her body's sequence for this shape, laid on the engine's pose each frame of the cast, and the light on her blade while
    // it strikes; a buff has no cast pose: its own on her upper body, while she walks)
    if (s.role !== 'BUFF') seq.push((t) => SH.frame(s, p, t, CH.pose(p, s, t), first));
    else { let k = 0; g.updaters.push({ fn: (dt) => CH.upper(p, s, (k += dt / CH.UPPER_T)) }); }
    if (s.role === 'MOBILITY') { mobility(s, cast, p, tgt, seq, tier); return tick; }
    if (s.role === 'BUFF') { seq.push(at(.35, () => buff(s, cast, p, tier))); return tick; }
    // where it lands: the foe aimed at, else ahead of her
    const aimPt = () => { if (alive(tgt)) return { x: tgt.pos.x, z: tgt.pos.z }; const [fx, fz] = fwd(); const d = Math.min(s.range, 3.5); return { x: p.pos.x + fx * d, z: p.pos.z + fz * d }; };
    if (s.role === 'BOSS') {
      const T0 = alive(tgt) ? tgt : g.nearestEnemy?.(p.pos, s.range + 1);
      if (s.id === 'CP-012') { // a strike, then three ribbons over 4 s
        seq.push(at(.45, () => { if (!alive(T0)) return; const cond = fxState.lastEl && fxState.lastEl !== s.el && on('CP-012') && icdOk('CP-012', 8) ? .10 : 0; strike(s, T0, .25, cast, { heavy: true, cond }); bossFx(s, T0, tier, 0); }));
        seq.push(at(.5, () => { for (let i = 1; i <= 3; i++) g.skillFx.after(i * 1.3, () => { if (alive(T0)) { strike(s, T0, .25, cast, {}); bossFx(s, T0, tier, i); } }, null); }));
        return tick;
      }
      const n = Math.max(1, s.ticks), times = ticksAt(n, .42, .82);
      times.forEach((k, i) => seq.push(at(k, () => {
        if (!alive(T0)) return;
        let cond = 0; const last = i === n - 1;
        if (last && s.id === 'CP-020' && fxState.lastMobT > now() - 4 && on('CP-020') && icdOk('CP-020', 10)) cond = .12;
        if (i === 0 && (s.id === 'CP-053' || s.id === 'CP-060') && on(s.id) && fxState.lastEl && fxState.lastEl !== s.el && BASE.includes(fxState.lastEl) && icdOk(s.id, 8)) cond = .10;
        strike(s, T0, W(i), cast, { heavy: last, cond, stagger: s.id === 'CP-006' && last ? .5 : 0 });
        bossFx(s, T0, tier, i);
        if (s.id === 'CP-004' && i === 0) { T0._cpVow = { until: now() + 8, n: 3 }; GL.ring(T0.pos.x, T0.pos.y, T0.pos.z, '#ffd27a', .3, 1.2, 1.2, .08, .8); }
      })));
      return tick;
    }
    if (s.role === 'AOE' || s.role === 'ULTIMATE') {
      const n = Math.max(1, s.ticks);
      const around = s.shape === 'spiral' || s.role === 'ULTIMATE' || s.shape === 'dome';
      const span = s.dur > 0 ? s.dur : 0;
      const pt = s.shape === 'anvil' ? aimPt() : null;
      // a field combo: an AoE cast into one of her own fields (+8%, once per field)
      { const c0 = pt || p.pos; for (const f of fxState.fields) if (f.until > now() && !f.used && f.amp && Math.hypot(c0.x - f.c.x, c0.z - f.c.z) < f.r + 1 && (!f.attOnly || s.el === D.att)) { f.used = true; cast.field = .08; break; } }
      const doTick = (i) => {
        const last = i === n - 1; let list;
        const pos = { x: p.pos.x, z: p.pos.z }, a = p.facing;
        if (around) list = foesIn(inCircle(pos, s.range), s.cap, pos);
        else if (pt) list = foesIn(inCircle(pt, Math.max(3, s.range * .5)), s.cap, pt);
        else if (s.shape === 'phalanx') { const adv = 1.5 + i * 2; const c0 = { x: pos.x + Math.sin(a) * adv, z: pos.z + Math.cos(a) * adv }; list = foesIn(inCircle(c0, 2.6), s.cap, pos); }
        else if (s.shape === 'bolt') list = foesIn(inCircle(pos, s.range), s.cap, pos);
        else list = foesIn(inCone(pos, a, s.range * (s.id === 'CP-003' && cast.wide ? 1.15 : 1), s.shape === 'spikes' ? .55 : 1.05), s.cap, pos);
        let mul = 1;
        for (const e of list) {
          let cond = 0;
          if (s.id === 'CP-007' && i === 0 && markOn(e, 'Wet')) cond = .12;
          if (s.id === 'CP-017' && last && markOn(e, 'Scorch')) cond = .15;
          strike(s, e, W(i) * mul, cast, { knock: s.id === 'CP-007' || s.id === 'CP-014' ? (last ? 1.4 : .5) : last ? .6 : 0, heavy: last });
        }
        aoeFx(s, i, n, pos, a, pt, list, tier);
      };
      if (span > 0) { seq.push(at(.5, () => { doTick(0); for (let i = 1; i < n; i++) g.skillFx.after(i * span / Math.max(1, n - 1), () => doTick(i), null); })); }
      else ticksAt(n, .4, .85).forEach((k, i) => seq.push(at(k, () => doTick(i))));
      seq.push(at(.95, () => onEvent('aoeDone', { s, cast })));
      return tick;
    }
    if (s.role === 'UTILITY') { seq.push(at(.45, () => field(s, cast, p, aimPt(), tier))); return tick; }
    return tick;
  };
}
// the dash family: along her facing up to the range, stopped by walls, water and edges like her roll (Player.moveBy), the roll's i-frames
function mobility(s, cast, p, tgt, seq, tier) {
  const g = G, legs = s.id === 'CP-016' ? 1 : 1, dist = s.range, w = 2.2;
  let moved = 0; const x0 = p.pos.x, z0 = p.pos.z; const hit = new Set();
  p.inv = Math.max(p.inv || 0, .36);
  if (s.shape === 'portal' || s.id === 'CP-037' || s.id === 'CP-042' || s.id === 'CP-047' || s.id === 'CP-054') GL.flare(p.pos.x, p.pos.y + 1.1, p.pos.z, col(s), 1.5, .3);
  SH.dash(s, p, .45, tier);
  fxState.lastMobT = now();
  seq.push((t, dt) => {
    if (t < .08 || t > .86 || moved >= dist) return;
    const fx = Math.sin(p.facing), fz = Math.cos(p.facing), step = Math.min(dist - moved, dist / (.5 * .78) * dt);
    if (!p.moveBy(fx * step, fz * step)) moved = dist; else { moved += step; SH.wake(s, p, step); }
    if (hit.size >= s.cap) return;
    for (const e of foesIn(inCircle(p.pos, w / 2), s.cap, { x: x0, z: z0 })) if (!hit.has(e) && hit.size < s.cap) { hit.add(e); strike(s, e, 1 / legs, cast, { knock: .3 }); }
  });
  seq.push((t) => { if (t >= .9 && !cast.ended) { cast.ended = true; SH.dashEnd(s, p, tier); onEvent('mobilityDone', { s, cast, hits: hit.size }); } });
  if (s.id === 'CP-016' && !cast.second) { // Hermes' Relay: a second leg on the next press within 3 s
    const fx = g.skillFx; fx.recasts ||= {};
    fx.recasts[s.id] = { ready: true, fire: () => { delete fx.recasts[s.id]; if (p.dead || p.skillT >= 0 || p.roll >= 0) return false; secondLeg(s, p); return true; } };
    fx.after(3, () => { delete fx.recasts?.[s.id]; }, null);
  }
}
function secondLeg(s, p) {
  const g = G, cast = { s, hit: new Set(), t0: now(), next: 0, field: 0, second: true };
  let moved = 0, k = 0; p.inv = Math.max(p.inv || 0, .36); SH.dash(s, p, .4, 0);
  g.updaters.push({ fn: (dt) => {
    k += dt; if (p.dead || k > .5) return false;
    const step = Math.min(s.range - moved, s.range / .4 * dt); if (step <= 0) return false;
    if (!p.moveBy(Math.sin(p.facing) * step, Math.cos(p.facing) * step)) return false; moved += step; SH.wake(s, p, step);
    for (const e of foesIn(inCircle(p.pos, 1.1), s.cap, p.pos)) if (!cast.hit.has(e) && cast.hit.size < s.cap) strike(s, e, .5, cast, {});
    return true;
  } });
}
// self buffs (and the shields): their stats live and die with the effect (bless: H.temp; mantles / shields / DR here)
function buff(s, cast, p, tier) {
  const g = G, H = g.hero, mx = H.maxHp, c = col(s);
  SH.buff(s, p, tier); // (the look of each buff's shape: vfxshapes.js)
  const healOver = (frac, T) => { const n = 4, part = mx * frac / n; for (let i = 0; i < n; i++) g.skillFx.after(i * T / (n - 1), () => heal(part), null); };
  const mantle = (el, amt, T, extra) => { const m = { el, amt, until: now() + T, src: s.id, ext: 0 }; fxState.mantle.push(m); if (extra) bless(g, s.id, extra, T, c, null); return m; };
  switch (s.id) {
    case 'CP-002': shield(mx * .12, 6, s.id, () => { if (on('CP-002')) pushNext({ amt: .08, until: now() + 30, match: () => true, src: 'CP-002' }); }); break;
    case 'CP-005': heal(mx * .08); dr(.10, 5); break;
    case 'CP-013': dr(.18, 7); { const list = foesIn(inCircle(p.pos, s.range), s.cap, p.pos); for (const e of list) strike(s, e, 1, cast, { knock: .5 }); } break;
    case 'CP-015': shield(mx * .08, 6, s.id); fxState.sentinel = { until: now() + 6, n: 0 }; break;
    case 'CP-018': shield(mx * .10, 8, s.id); healOver(.10, 8); break;
    case 'CP-025': fxState.fireMantle = mantle('fire', .12, 8); healOver(.05, 8); break;
    case 'CP-030': mantle('water', .12, 8); healOver(.08, 8); fxState.spring = now() + 8; break;
    case 'CP-035': shield(mx * .10, 8, s.id); mantle('earth', .12, 8); break;
    case 'CP-040': mantle('wind', .12, 8, { speed: .15 }); break;
    case 'CP-045': mantle('lightning', .12, 8, { atkSpeed: .10 }); break;
    case 'CP-050': case 'CP-057': shield(mx * .10, 8, s.id); if (D.att) mantle(D.att, .12, 8); break;
    default: break;
  }
  g.floatAt?.(p.pos, t(s.n), 'exp', 2.9);
}
// persistent fields (utility): four ticks over the duration (Labyrinth Thread: a line, one hit per foe)
function field(s, cast, p, c, tier) {
  const g = G, r = s.shape === 'maze' ? 0 : 3, n = Math.max(1, s.ticks), T = s.dur || 4;
  const F = { c: { x: c.x, z: c.z }, r: r || 1.5, until: now() + T, used: false, amp: PASSIVE[s.id]?.k === 'fieldAmp' && on(s.id), attOnly: !!PASSIVE[s.id]?.att, src: s.id };
  fxState.fields.push(F);
  const y = g.world?.ground ? g.world.ground(c.x, c.z) : p.pos.y;
  if (s.shape === 'maze') { // a thread along her facing: crossing it costs one hit and a 30% slow
    const a = p.facing, o = { x: p.pos.x, z: p.pos.z }, len = s.range, hitOnce = new Set();
    SH.thread(s, o, y, a, len, T);
    let k = 0; g.updaters.push({ fn: (dt) => { k += dt; if (k > T) return false; for (const e of foesIn(inLane(o, a, len, 1.4), s.cap, o)) if (!hitOnce.has(e)) { hitOnce.add(e); e._cpThread = now() + 6; strike(s, e, 1, cast, { slow: .3, slowT: 3 }); } return true; } });
    return;
  }
  SH.fieldOpen(s, c, y, r, T, tier);
  for (let i = 0; i < n; i++) g.skillFx.after(i * T / Math.max(1, n - 1) * .95, () => {
    const pull = s.shape === 'vortex';
    for (const e of foesIn(inCircle(c, r), s.cap, c)) {
      const from = pull ? V3(e.pos.x * 2 - c.x, 0, e.pos.z * 2 - c.z) : null; // (a shove away from a point beyond her: inward)
      strike(s, e, 1 / n, cast, { slow: s.shape === 'roots' || s.shape === 'cage' || s.id === 'CP-031' ? .3 : 0, slowT: 1.2, knock: pull ? .4 : 0, from });
    }
    if (s.id === 'CP-051' || s.id === 'CP-058') heal(G.hero.maxHp * .05 / n);
    SH.fieldTick(s, c, y, r, i, n, tier);
  }, null);
}
function aoeFx(s, i, n, pos, a, pt, list, tier) {
  const g = G, y = g.player.pos.y;
  SH.aoe(s, i, n, pos, y, a, pt, list, tier, g.player); // (the look of each shape's tick: vfxshapes.js)
  if (list.length) { sfx(HIT_SND[s.el]); g.shake?.(i === n - 1 ? .2 + tier * .04 : .08); }
}
function bossFx(s, e, tier, i) {
  const g = G;
  SH.boss(s, e, i, Math.max(1, s.ticks), tier, g.player); // (the look of each shape's blow: vfxshapes.js)
  sfx(HIT_SND[s.el]); if (i === s.ticks - 1) g.hitstop?.(.04);
}

// ---------------------------------------------------------------- defence: shields (strongest only), damage reduction, healing
function shield(amt, T, src, onEnd) {
  const cur = fxState.shield;
  if (cur && cur.until > now() && cur.amt >= amt) return;
  fxState.shield = { amt, max: amt, until: now() + T, src, onEnd };
  G.skillFx?.after(T, () => { const S = fxState.shield; if (S && S.src === src && S.until <= now() + .01) { fxState.shield = null; S.onEnd?.(); } }, null);
}
const dr = (amt, T) => fxState.dr.push({ amt, until: now() + T });
function heal(n) {
  const p = G.player, H = G.hero; if (!p || p.dead || !(n > 0)) return;
  let k = 1; for (const h of fxState.healMul) if (h.until > now()) k = Math.max(k, 1 + h.amt);
  const v = Math.round(n * k); p.hp = Math.min(H.maxHp, p.hp + v); G.floatAt?.(p.pos, v, 'heal', 2.2); G.syncHud?.();
}
// the player's damage through her shields and reductions (installed once on the Player); scripted blows (pierce) pass untouched
function wrapPlayer(p) {
  if (!p || p._cpWrapped) return; p._cpWrapped = true;
  const orig = p.damage;
  p.damage = function (n, from, o = {}) {
    if (!(n > 0) || o.pierce || this.inv > 0 || this.dead) return orig.call(this, n, from, o);
    let k = 0; for (const x of fxState.dr) if (x.until > now()) k = Math.max(k, x.amt);
    n *= 1 - k;
    const S = fxState.shield;
    if (S && S.until > now() && S.amt > 0) {
      const took = Math.min(S.amt, n); S.amt -= took; n -= took; onEvent('shieldAbsorb', { took });
      if (S.amt <= 0) { fxState.shield = null; S.onEnd?.(); }
      if (n <= 0) { G.floatAt?.(this.pos, t(L('נבלע', 'Absorbed')), 'miss', 2.3); return false; }
    }
    return orig.call(this, n, from, o);
  };
}

// ---------------------------------------------------------------- next-cast boosts and passives
function pushNext(x) { fxState.next.push(x); }
function takeNext(s) {
  let best = 0;
  for (let i = fxState.next.length - 1; i >= 0; i--) { const x = fxState.next[i]; if (x.until < now()) { fxState.next.splice(i, 1); continue; } if (x.match(s)) { best = Math.max(best, x.amt); fxState.next.splice(i, 1); } }
  return best;
}
// the passive of each card (spec 8): k = its trigger kind; handled in onEvent / bonusFor
const PASSIVE = {};
for (const s of SKILLS_CP) {
  if (s.src === 'draft' && s.role === 'MOBILITY') PASSIVE[s.id] = { k: 'nextEl', amt: .10, el: OVERLAY.includes(s.el) ? 'base' : s.el };
  if (s.src === 'draft' && s.role === 'AOE') PASSIVE[s.id] = { k: 'react', mark: MARK_OF[s.el], overlay: OVERLAY.includes(s.el) };
  if (s.src === 'draft' && s.role === 'BOSS' && !['CP-053', 'CP-060'].includes(s.id)) PASSIVE[s.id] = { k: 'markedBoss', mark: MARK_OF[s.el], overlay: OVERLAY.includes(s.el) };
  if (s.src === 'draft' && s.role === 'UTILITY') PASSIVE[s.id] = { k: 'fieldAmp', att: OVERLAY.includes(s.el) };
}
function onEvent(kind, x) {
  const g = G, s = x?.s;
  if (kind === 'cast') {
    // Sentinel's Lesson: two different roles in a row
    if (on('CP-015') && fxState.lastRole && fxState.lastRole !== s.role && icdOk('CP-015p', 10)) dr(.05, 4);
    // Pilgrim's Cleave: wider after a mobility skill
    if (s.id === 'CP-003' && on('CP-003') && fxState.lastMobT > now() - 6 && !fxState.cleaveUsed) { x.cast.wide = true; fxState.cleaveUsed = true; }
    if (s.role === 'MOBILITY') {
      // Roy 06.12 (safety net): a mobility card she put on Space acts instead of the roll, so for the story's roll puzzles its cast counts as
      // her dodge: the mirroring Faceless Hoplites turn and bare their backs (entities.js onPlayerDodge) however she moved
      try { const p = g.player; if (p && !p.dead) { const d = V3(Math.sin(p.facing), 0, Math.cos(p.facing)); for (const e of g.enemies || []) if (e.T?.mimic) e.onPlayerDodge?.(d); } } catch { /* the puzzle only */ }
      fxState.cleaveUsed = false;
      const P = PASSIVE[s.id];
      if (P?.k === 'nextEl' && on(s.id)) pushNext({ amt: .10, until: now() + 4, src: s.id, match: (k) => k.id !== s.id && (P.el === 'base' ? BASE.includes(k.el) : k.el === P.el) });
      if (s.el === 'fire' && on('CP-025') && fxState.fireMantle && fxState.fireMantle.until > now() && fxState.fireMantle.ext < 1) { fxState.fireMantle.ext = 1; fxState.fireMantle.until += 1; }
      if (on('CP-030') && (fxState.spring || 0) > now()) shield(g.hero.maxHp * .03, 4, 'CP-030p');
      if (s.el === 'earth' && on('CP-035') && fxState.shield?.src === 'CP-035') fxState.shield.amt = Math.min(g.hero.maxHp * .10, fxState.shield.amt + g.hero.maxHp * .03);
      if (s.el === 'lightning' && on('CP-045')) heal(g.hero.maxHp * .03);
      if (BASE.includes(s.el) && (on('CP-050') || on('CP-057')) && ['CP-050', 'CP-057'].includes(fxState.shield?.src)) heal(g.hero.maxHp * .03);
      if (s.id === 'CP-010' && on('CP-010') && icdOk('CP-010', 10)) dr(.10, 3);
    }
    if (s.role === 'BOSS' && on('CP-006') && fxState.guardT > now() - 8 && icdOk('CP-006', 8)) x.cast.next = Math.max(x.cast.next, .10);
    if (s.role === 'BOSS' && fxState.vowReady) { x.cast.next = Math.max(x.cast.next, .10); fxState.vowReady = false; }
    if (s.id === 'CP-008') fxState.mirror = { until: now() + 5 };
    fxState.lastEl = s.el; fxState.lastRole = s.role; fxState.lastCastT = now(); if (BASE.includes(s.el)) fxState.lastBaseT = now();
  } else if (kind === 'hit') {
    const e = x.e;
    if (s.id === 'CP-001' && x.first && on('CP-001') && !x.cast.primed) { x.cast.primed = true; pushNext({ amt: .08, until: now() + 4, src: s.id, match: (k) => k.el !== 'neutral' }); }
    if (on('CP-004') && e._cpVow && e._cpVow.until > now() && (e.boss || e.elite) && icdOk('CP-004p', 8)) campSta.gain(g, (g.player.stMax || 120) * .03);
    if (s.role === 'MOBILITY' && x.first) {
      if (on('CP-009') && (e._cpThread || 0) > now() && icdOk('CP-009', 12)) shield(g.hero.maxHp * .06, 4, 'CP-009p');
      if (on('CP-016') && icdOk('CP-016', 8)) bless(g, 'CP-016p', { speed: .12 }, 4, col(s), null);
      if (on('CP-040') && !x.cast.breath) { x.cast.breath = true; shield(g.hero.maxHp * .05, 4, 'CP-040p'); }
    }
    if (s.el === 'water' && on('CP-014') && markOn(e, 'Wet') && icdOk('CP-014', 12)) fxState.healMul.push({ amt: .10, until: now() + 5 });
    if (fxState.sentinel && fxState.sentinel.n > 0 && fxState.sentinel.until > now()) fxState.sentinel.n--;
  } else if (kind === 'aoeDone') {
    const c = x.cast;
    if (s.id === 'CP-011' && on('CP-011') && c.landed >= 3 && c.targets === 1) pushNext({ amt: .10, until: now() + 10, src: s.id, match: () => true });
    if (s.id === 'CP-019' && on('CP-019') && c.targets >= 3) pushNext({ amt: .10, until: now() + 10, src: s.id, match: (k) => k.el !== 'neutral' });
    if ((s.id === 'CP-021') && on(s.id)) pushNext({ amt: .15, until: now() + 15, src: s.id, match: (k) => k.el !== 'neutral' && k.role !== 'BUFF' });
    if ((s.id === 'CP-052' || s.id === 'CP-059') && on(s.id)) pushNext({ amt: .15, until: now() + 15, src: s.id, match: (k) => BASE.includes(k.el) });
  } else if (kind === 'guard') {
    fxState.guardT = now();
    if (on('CP-005') && icdOk('CP-005', 8)) heal(g.hero.maxHp * .01);
    if (fxState.sentinel && fxState.sentinel.until > now()) { fxState.sentinel.n = 2; pushNext({ amt: .15, until: fxState.sentinel.until, src: 'CP-015', match: () => true }); }
  } else if (kind === 'dodge') {
    if (on('CP-008') && x.real && icdOk('CP-008', 15)) fxState.mirror = { until: now() + 5 };
  } else if (kind === 'shieldAbsorb') {
    if (on('CP-018') && icdOk('CP-018', 12)) fxState.vowReady = true;
  } else if (kind === 'hurt') {
    fxState.hurtT = now();
    if (on('CP-013') && !fxState.zoneWatch) { fxState.zoneWatch = true; G.skillFx?.after(2, () => { fxState.zoneWatch = false; if (now() - fxState.hurtT >= 1.9 && icdOk('CP-013', 15)) { for (const id of D.load.bar) { const k = id && BY.get(id); if (k && (k.role === 'BUFF' || k.role === 'UTILITY') && G.hero.cds[id] > 0) { G.hero.cds[id] = Math.max(0, G.hero.cds[id] - 1); break; } } } }, null); }
  }
}

// ---------------------------------------------------------------- the skill records (this page only)
function register() {
  for (const s of SKILLS_CP) {
    const rec = {
      id: s.id, name: s.n, desc: L(s.a.he + ' · ' + s.p.he, s.a.en + ' · ' + s.p.en), cd: s.cd, mana: s.sta, dur: DUR[s.role] || .6, anim: ANIM[s.shape] || 'cast',
      color: col(s), aim: Math.max(4, s.range + 1), cp: true, campCP: true, el: s.el, role: s.role, power: s.coef, source: null, carry: s.role === 'MOBILITY',
      onMove: s.role === 'BUFF', mobility: s.role === 'MOBILITY', buff: s.role === 'BUFF', tags: [s.role.toLowerCase(), s.el], noCap: true,
      // (coordinator for Roy 05.12: an ULTIMATE card is an ultimate as the old ones were: a roll cannot cut it, nor another skill once
      // its impact began, skills.js skillNoRoll / skillLocked; it still sits in an active slot, syncHero sets the bar from the loadout)
      ...(s.role === 'ULTIMATE' ? { ult: true } : {}),
    };
    SKILLS[s.id] = rec;
    // the table's proxy wraps cd and mana in the old rules' getters (skillrules.js ruleCd/ruleMana): a CP skill keeps the spec's own
    for (const [k, v] of [['cd', s.cd], ['mana', s.sta]]) Object.defineProperty(rec, k, { value: v, writable: true, enumerable: true, configurable: true });
    EXTRA_ICONS[s.id] = Object.assign(() => ICON(s.id), { baked: true });
    addCast(s.id, castOf(s));
  }
}

// ---------------------------------------------------------------- the hero's bar from the loadout
// the bar's cells on the hero's places: cells 0-4 on Q E R X Z (places 0 1 2 4 5), cell 5 on F (place 3), cells 6-19 on places 6-19
export const CELL_PLACE = [0, 1, 2, 4, 5, 3, ...Array.from({ length: ST.CELLS - 6 }, (_, i) => 6 + i)];
export const cellOf = (place) => CELL_PLACE.indexOf(place);
const isThing = (v) => typeof v === 'string' && /^[ia]:/.test(v);
export function syncHero(g = G) {
  const H = g.hero; if (!H || !D) return;
  const rise = H.skills.includes('rise') ? 'rise' : null, bar = D.load.bar;
  H.skills = [...D.owned.filter((id) => SKILLS[id]), ...(rise ? [rise] : [])];
  // RISE (the Delphi quest's ultimate, not a card): on F (cell 5) when that is free, else the first free cell; a skill she no longer has leaves
  if (rise && !bar.includes(rise)) { const c = bar[5] == null ? 5 : bar.indexOf(null); if (c >= 0) bar[c] = rise; }
  for (let c = 0; c < bar.length; c++) if (bar[c] && !isCP(bar[c]) && !isThing(bar[c]) && !H.skills.includes(bar[c])) bar[c] = null;
  const slots = Array(ST.CELLS).fill(null);
  bar.forEach((v, c) => { if (v && SKILLS[v] && H.skills.includes(v)) slots[CELL_PLACE[c]] = v; });
  H.slots = slots; H.ult = rise;
  g.syncHud?.(true);
  try { g.divine?.onSync?.(); } catch { /* the skills window redraws when opened */ }
}
// the item / action on a hero's place (null: a skill or nothing)
const thingAt = (place) => { const v = D?.load.bar[cellOf(place)]; return isThing(v) ? v : null; };
// a save's quick slots (the bar's extra slots before Roy 06.12): into the first free cells, in order; their own keys freed for the cells
function adoptQuick(g = G) {
  const q = g.flags?.quick; if (!D || !Array.isArray(q) || !q.length) return;
  q.forEach((v, i) => {
    if (isThing(v) && !D.load.bar.includes(v)) { const c = D.load.bar.indexOf(null); if (c >= 0) D.load.bar[c] = v; }
    for (const code of keys.keysOf('quick' + i)) keys.clear(code);
  });
  g.flags.quick = []; keys.fillCells?.();
  syncHero(g);
}

// ---------------------------------------------------------------- safe moments and the gates
export const safe = (g = G) => !!g && g.state === 'play' && !g.cutscene && !g.storyFight && !g.inCombat?.() && !!g.player && !g.player.dead && !g.paused && !g.world?.realmLock;
let presenting = false, retryAt = 0;
async function present(gate) {
  presenting = true;
  try {
    let x;
    try { x = ST.openGate(D, gate); } catch (e) {
      if (e instanceof DesignBug) { console.error('Divine Paths design bug', e.message); G.ui?.toast?.(t(L('שגיאת תכנון בבחירת הכישורים: ההתקדמות נשמרה.', 'Skill draft design error: your progress is saved.')), 6000); return 'bug'; }
      throw e;
    }
    save(); // the offer is on disk before it is shown (a crash shows the same three)
    const ui = await import('./draft.js');
    const pick = await ui.showDraft(G, D, gate, x, gate === START_GATE ? { sub: ui.TXT.first } : {}); // (the start pick says it is her first skill)
    if (!pick) return null; // closed: the same three come back
    if (!ST.confirmPick(D, gate, pick)) return null;
    save(); syncHero();
    // (Roy 06.12: a reward message is quiet, on the right, where the drops show: ui.itemGet's feed, not a toast in the middle)
    try { G.ui?.itemGet?.({ name: BY.get(pick).n, icon: ICON(pick), rarity: 'epic', id: pick, sub: L('נוסף לכישורים שלך', 'Joins your skills'), ms: 4500 }); } catch { /* the skills window shows it */ }
    return pick;
  } finally { presenting = false; }
}
const save = () => { try { G.autosave?.(); } catch { /* the next autosave */ } };
// main loop, 2 Hz: a legacy save's (or a cancelled) pick waits for a safe moment
function watch() {
  if (presenting || !D || !safe() || now() < retryAt) return;
  const pend = ST.pendingGates(D, ST.chaptersDone(G.story?.state?.())).filter((gt) => gt !== START_GATE || G.story?.ch !== 'prologue'); // (the start pick: the morning shows it)
  if (!pend.length) return;
  present(pend[0]).then((r) => { if (!r) retryAt = now() + 20; });
}
// Roy 06.12 ("no need to go through the temple to buy a skill: the first skill comes before the first chapter starts, or right from
// the start"): story.js morning, once she is armed and ready, before chapter 1: the start pick (gate 1, a new game only: three base AOE
// cards of three elements, picker.js), in the draft window like every gate (mandatory, saved before it shows). A save that is past the
// start, or that already owns a skill, has no start pick (state.js first); a start pick missed (a reload) waits for the next safe moment
// after the prologue (watch)
async function firstSkill() {
  for (let guard = 0; guard < 40; guard++) {
    if (!D || !ST.pendingGates(D, 0).includes(START_GATE)) return;
    while (!safe() || presenting) await new Promise((r) => setTimeout(r, 250));
    const r = await present(START_GATE);
    if (r === 'bug') return;
    if (!r) await new Promise((res) => setTimeout(res, 1500));
  }
}
// story.js run(): chapter n is over. Its reward, then every pick due, before the story goes on (the gate cannot be passed unpicked)
async function chapterDone(n) {
  if (!D || n < 1) return;
  if (ST.grantReward(D, n)) {
    const id = D.rewards[n], s = BY.get(id);
    save(); syncHero();
    // (Roy 06.12: quiet, on the right, where the drops show: one feed card, the chapter on its small line; the giver is in the skills window)
    try { G.ui?.itemGet?.({ name: s.n, icon: ICON(id), rarity: 'legendary', id, sub: L(`פרס פרק ${n}`, `Chapter ${n} reward`), ms: 6500 }); } catch { /* the skills window shows it */ }
  }
  for (let guard = 0; guard < 40; guard++) {
    const pend = ST.pendingGates(D, n); if (!pend.length) return;
    while (!safe() || presenting) await new Promise((r) => setTimeout(r, 250));
    const r = await present(pend[0]);
    if (r === 'bug') return;
    if (!r) await new Promise((res) => setTimeout(res, 1500)); // closed: offered again shortly (the story waits)
  }
}

// ---------------------------------------------------------------- bosses: the reward skill in the boss's hands
function bossEcho(boss, move) {
  const k = BOSS_MOVE.get((boss?.type || '') + ':' + move); if (!k || !boss?.pos) return;
  const s = BY.get(k.id), c = col(s), at = V3(boss.pos.x, boss.pos.y, boss.pos.z);
  if (!boss._cpTold) { boss._cpTold = true; G.floatAt?.(boss.pos, t(s.n), 'exp', (boss.T?.height || 3) + 1); }
  GL.ring(at.x, at.y, at.z, c, .5, 3 + (BY.get(k.id).tier || 1) * .6, .6, .08, .8);
  G.fx?.spawn(V3(at.x, at.y + 1.2, at.z), 10, { colors: [c, '#ffffff'], speed: 3, life: .6, gravity: -1, spread: 1 });
}

// ---------------------------------------------------------------- per-frame (cheap: expiry sweeps only)
function frame() {
  const t0 = now();
  for (let i = fxState.mantle.length - 1; i >= 0; i--) if (fxState.mantle[i].until < t0) fxState.mantle.splice(i, 1);
  for (let i = fxState.fields.length - 1; i >= 0; i--) if (fxState.fields[i].until < t0) fxState.fields.splice(i, 1);
  for (let i = fxState.dr.length - 1; i >= 0; i--) if (fxState.dr[i].until < t0) fxState.dr.splice(i, 1);
  for (let i = fxState.healMul.length - 1; i >= 0; i--) if (fxState.healMul[i].until < t0) fxState.healMul.splice(i, 1);
  if (fxState.shield && fxState.shield.until < t0) { const S = fxState.shield; fxState.shield = null; S.onEnd?.(); }
}
// everything timed ends with her death, a map change or a load (spec 5: no residual effects)
export function clearAll() { fxState.next.length = 0; fxState.mantle.length = 0; fxState.fields.length = 0; fxState.dr.length = 0; fxState.healMul.length = 0; fxState.shield = null; fxState.mirror = null; fxState.sentinel = null; VX.clear(); GL.clear(); FL.clear(); }

// ---------------------------------------------------------------- install
// Roy 06.12 (the look; PERFORMANCE_RULES 6: nothing compiles in play): every pooled piece is made now, and the batched program fxrun.js
// draws them with is made ahead (fxrunWarm, as skillsv4/warm.js does online), in the scene while the world's first frames compile
// (main.js warmWorld runs after this), then taken out again. The pieces' own program is the combat effects' (fx.js probes).
// Roy 07.12: the glow pieces (glowfx.js: 16, made now) and their three programs and the particle draw's, linked now (GL.warm)
function warmFx(g) {
  try { GL.installGlow(g); GL.warm().catch(() => { /* drawn as before */ }); } catch (e) { console.warn('divine glow warm', e); }
  try { FL.installFlames(g); FL.warm().catch(() => { /* drawn as before */ }); } catch (e) { console.warn('divine flames warm', e); }
  try {
    VX.warm(); const one = g.scene.children.find((o) => o.name === 'cpfx'); if (!one) return;
    const grp = new THREE.Group(); grp.name = 'cpfxWarm'; grp.position.y = -500; for (const m of fxrunWarm([one])) grp.add(m);
    if (!grp.children.length) return; g.scene.add(grp); let k = 0;
    g.updaters.push({ fn: (dt) => { if ((k += dt) < 3) return true; grp.removeFromParent(); g.cpfxWarm = grp; return false; } }); // (kept: it holds the program)
  } catch (e) { console.warn('divine warm', e); }
}
export function divineSeed() { return Math.floor(Math.random() * 2 ** 31).toString(36) + Date.now().toString(36); }
export async function installDivine(g, sv = {}) {
  G = g; VX.installVfx(g);
  warmFx(g);
  register();
  // the save's state: its own, else a legacy save's migration (Charge + the completed chapters' rewards; missed picks wait), else new
  D = ST.validate(sv.divine);
  if (!D) D = sv.hero ? ST.migrateLegacy(divineSeed(), ST.chaptersDone(sv.story)) : ST.fresh(divineSeed());
  // a developer / test start at a chapter (?story=chN, no saved Divine Paths; seed 'dev' or ?dpseed=): the chapters before it count as done, and their picks are
  // made at once (the first card of each persisted offer) so no draft window pauses a test; ?dpui=1 leaves them to the draft window
  const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (!sv.divine && qs?.get('story')) {
    // (Roy 06.12: a dev start in the prologue is a new game: no skill, the start pick in the morning; a later chapter also made its start pick)
    if ((sv.story?.ch || 'prologue') === 'prologue') D = ST.fresh(qs.get('dpseed') || 'dev');
    else { D = ST.migrateLegacy(qs.get('dpseed') || 'dev', ST.chaptersDone(sv.story), 'dev'); D.first = true; }
    if (qs.get('dpui') !== '1' && D.legacy) for (const gt of ST.pendingGates(D, ST.chaptersDone(sv.story))) { try { const x = ST.openGate(D, gt); ST.confirmPick(D, gt, x.ids[0]); } catch (e) { console.warn('divine dev pick', e); break; } }
  }
  g.divine = {
    get state() { return D; }, BY, isCP, safe: () => safe(g), chapterDone, firstSkill, syncHero: () => syncHero(g), clearAll, bossEcho,
    record: () => JSON.parse(JSON.stringify(D)),
    // a card joining or leaving the bar (its passive turning on or off) waits for a safe moment; a move along the bar, an item or an action does not
    equip: (id, kind, i) => {
      const cur = D.load.bar?.[i], from = id ? ST.placeOf(D, id) : null;
      if (((isCP(id) && !from) || (isCP(cur) && !from)) && !safe(g)) return 'unsafe';
      const r = ST.equip(D, id, kind, i); if (!r) { syncHero(g); save(); } return r;
    },
    thingAt, cellOf, CELL_PLACE, adoptQuick: () => adoptQuick(g),
    attune: (el) => { if (!safe(g)) return 'unsafe'; const r = ST.attune(D, el); if (!r) save(); return r; },
    enabled: () => ST.enabled(D), pending: () => ST.pendingGates(D, ST.chaptersDone(g.story?.state?.())), present: (gate) => present(gate),
    passiveOf: (id) => PASSIVE[id] || null, fx: fxState,
  };
  // Athena's first gift (story.js FIRST_GIFT, chapter 1): the priestess names Hearthguard, the chapter's reward (granted when it ends)
  for (const k of Object.values(SKILLS)) if (k && k.firstGift) k.firstGift = false;
  SKILLS['CP-002'].firstGift = true;
  g.onBossMove = (boss, move) => { try { bossEcho(boss, move); } catch { /* cosmetic */ } };
  // the old campaign skill grants: a story gift becomes its replacement (story.js / isle.js call learnSkill with the old ids)
  const learn0 = g.learnSkill;
  g.learnSkill = (id, quiet) => {
    if (isCP(id)) return; // CP skills come only by the rewards and the draft (state.js)
    const sw = GIFT_SWAP[id];
    if (sw) { for (const [it, n] of sw) g.give?.(it, n, quiet); return; }
    if (id === 'rise') { const r = learn0?.(id, quiet); syncHero(g); return r; } // (the Delphi quest's RISE: unchanged; it takes a cell of the bar, F when free)
    // any other old skill id: nothing (the campaign's skills are the Divine Paths now)
  };
  // the quests' rewards on this page: a skill or an ultimate (RISE aside) becomes QUEST_SWAP's drachmas / relics
  for (const q of QUESTS) {
    const Rw = q.reward; if (!Rw || !(Rw.skill || (Rw.ult && Rw.ult !== 'rise'))) continue;
    const add = QUEST_SWAP[q.id] || [['drachma', 500]];
    delete Rw.skill; if (Rw.ult !== 'rise') delete Rw.ult;
    Rw.items = [...(Rw.items || []), ...add.map(([i, n]) => [i, n])];
  }
  // the guard and dodge events (real game events: a blow taken on the shield, a roll that started while a foe was swinging)
  const hurt0 = g.onPlayerHurt;
  g.onPlayerHurt = (amount, blocked) => { try { if (blocked) onEvent('guard', {}); else onEvent('hurt', {}); } catch { /* */ } return hurt0?.(amount, blocked); };
  const dodge0 = g.onPlayerDodge;
  g.onPlayerDodge = (dir) => { try { const p = g.player; const real = (g.enemies || []).some((e) => alive(e) && (e.state === 'windup' || e.state === 'attack') && p && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 5); onEvent('dodge', { real }); } catch { /* */ } return dodge0?.(dir); };
  let acc = 0;
  g.updaters?.push?.({ fn: (dt) => {
    if (g.player && !g.player._cpWrapped) wrapPlayer(g.player);
    // Roy 07.12: a CP cast takes no 2D layer (the rune ring, the pixel motifs and the hit star of fx2d.js), as an online v4 cast takes none
    // (fx2d.js cast: SMOOTH): its look is all vfxshapes.js. Every other cast of this page (RISE, an item) keeps it
    if (g.fx2d && !g.fx2d._cpSkip) { const X = g.fx2d, cast0 = X.cast; X._cpSkip = true; X.cast = function (id, ...r) { return isCP(id) ? false : cast0.call(this, id, ...r); };
      const hit0 = X.hit; X.hit = function (e, extra) { if (extra?.cp) return; return hit0.call(this, e, extra); }; } // (its blows: the soft flare of glowfx.js hit, not the pixel star)
    if (g.player?.dead && (fxState.shield || fxState.mantle.length)) clearAll();
    frame();
    if ((acc += dt) >= .5) { acc = 0; watch(); }
  } });
  return g.divine;
}
// (tests) the module's state
export const _test = { get D() { return D; }, set D(v) { D = v; }, fxState, PASSIVE, bonusFor, strike };
