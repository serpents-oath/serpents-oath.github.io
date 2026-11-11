// MapleStory-style monster knockback (Roy 08.11, skillrefs/SerpentsOath_MapleStyle_Knockback_System.md; docs/knockback/).
// ONE pure module (no DOM, no three.js) so Enemy.damage (entities.js) and the node tests read the same rules.
//
// The rule: a monster has a damage THRESHOLD in absolute numbers, tested on ONE resolved hit (what Enemy.damage has after the
// level gate, the leader's hide, the shell and the guard, and before HP is touched): resolved >= threshold qualifies (not a
// share of its max HP, never a sum of hits). A qualifying hit may slide it back 0.4-1.2 m; everything else is told apart:
//   hitLight   below the threshold: the white flash and the animators' flinch, no movement (and no hop)
//   nudge      (swing73) below the threshold, a plain blow: a short slide (NUDGE) and a short stagger
//   hitHeavy   qualified but it does not move: resisted, inside its immunity window, busy in a move, stationary or flying
//   knockback  the short collision-safe slide (Enemy.moveBy: the world's own ground / blocked / realm checks), dust, a beat's recovery
//   poise      a boss (or a giant): it keeps the flash and never moves
//   push       an explicit skill push (o.push, metres): its own path, not the threshold (no skill sets it yet)
//   none       a damage-over-time tick, a killing blow, a zero hit, a skill that says knock: 0
// The threshold comes from the damage curve, not from the monster's HP: refHit(level) is what a level-matched Normal weapon plain
// blow does on a level-matched hero (progress.js weaponDmgRef x pacing.js heroStats power); body type x rank multiply it.
// Online the monster's runner (authority.js) is the only page that moves it; the others see the slide through the monster sync.
//
// THE SWITCH: ?kb=0 (one page) / ?kb=1, else the pref monsterKnockback (prefs.js, on by default). Off, Enemy.damage runs its
// old lines exactly (every non-DOT hit shoves, bosses a little).
import { lvlGrowth, MAX_LEVEL } from './progress.js';
import { pref, onPref } from './prefs.js';
import { FAMILY, familyKnock } from './impact.js'; // combat93: the basic blow's displacement by weapon family (spec 8.2)

const qv = (() => { try { return new URLSearchParams(location.search).get('kb'); } catch { return null; } })();
const qOn = qv === '1' ? true : qv === '0' ? false : null;
export const KB = { on: qOn ?? pref('monsterKnockback') !== false, stats: { checked: 0, fx: {}, why: {} } };
try { onPref((k, v) => { if (k === 'monsterKnockback' && qOn == null) KB.on = v !== false; }); } catch { /* no prefs: the page's own value stays */ }

// ---------------------------------------------------------------- the numbers (all PROPOSALS, to be play-tested)
// swing73 (Roy 10.11: "the monster needs a bit more KNOCKBACK"): every slide x1.3 (MIN .4 -> .55, MAX 1.2 -> 1.6, the bodies' dist), and NUDGE below
export const MIN_DIST = .55, MAX_DIST = 1.6, PUSH_MAX = 2; // m: a knockback slides this far (forced pushes up to PUSH_MAX)
export const SLIDE_RATE = -Math.log(.003); // Enemy.update decays its knock by .003^dt: a start speed v slides v / SLIDE_RATE metres
export const speedFor = (dist) => dist * SLIDE_RATE;
// what a level-matched Normal weapon's plain blow does on a level-matched hero (progress.js, pacing.js): the unit of every threshold
export const refHit = (L) => { const l = Math.max(1, Math.min(MAX_LEVEL, Math.round(L) || 1)); return 11 * lvlGrowth(l) * (1 + .06 * (l - 1)); };
// body: f = threshold in refHits; dist (m); dur = the beat of recovery (s); gap = the immunity window after an accepted slide (s);
// resist = the chance a qualifying hit does not move it; move: false = never translated (hit feedback only)
export const BODIES = {
  small:      { f: 1.10, dist: .80, dur: .20, gap: .60, resist: 0,   move: true },   // rats, crabs, chicks, imps: any crit or heavy blow
  humanoid:   { f: 1.40, dist: 1.05, dur: .24, gap: .80, resist: .05, move: true },   // the middle: crits, finishers, strong skills
  heavy:      { f: 1.95, dist: .55, dur: .28, gap: 1.10, resist: .20, move: true },  // golems, bulls, cyclopes: only the big ones, a short step
  flyer:      { f: 1.30, dist: 0,   dur: .22, gap: .70, resist: 0,   move: false },  // wings: an air recoil (hitreact.js), never a ground push
  stationary: { f: 1.30, dist: 0,   dur: .20, gap: .70, resist: 0,   move: false },  // turrets, blooms: feedback, no translation
  boss:       { f: 2.40, dist: 0,   dur: .20, gap: 1.00, resist: 1,   move: false, immune: true }, // bosses and giants: flash and poise, never displaced
};
export const RANKS = {
  normal:   { fm: 1,    resist: 0,   gapK: 1,   distK: 1 },
  elite:    { fm: 1.30, resist: .30, gapK: 1.6, distK: .8 },   // a stronger, more stubborn body
  miniboss: { fm: 1.75, resist: .55, gapK: 2.2, distK: .65 },  // a group's leader (mlevels.js rollLeader)
};

// swing73: the NUDGE. A plain (basic) blow below the threshold used to only flash it; now it slides it back a little (dist m by body, x the rank's
// distK, x the blow's knock 0.6-1.4) with a short stagger (dur s), MapleStory-style. Not a skill's blow, a tick, a killing blow (corpse.js throws
// the body), a boss / giant / flyer / turret (no translation), a copy online (its runner decides: authority.js), nor a body busy in a move.
// It sets no immunity window, so the big knockback still comes on the next qualifying hit. Through the same collision-safe slide.
export const NUDGE = { on: true, dist: { small: .5, humanoid: .38, heavy: .16 }, dur: .14 };
// the body from the monster's own type fields (no table to keep in step: a new species gets its body here)
export function bodyOf(s) {
  if (s.boss) return 'boss';
  if (s.turret) return 'stationary';
  if (s.flying) return 'flyer';
  if (s.heavy || s.mimic || s.stone || (s.height || 0) >= 3.2) return 'heavy';
  if ((s.height || 2) <= 1.25) return 'small';
  return 'humanoid';
}
export const rankOf = (s) => (s.leader ? 'miniboss' : s.elite ? 'elite' : 'normal');
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
// the full config of one monster. s: {boss, turret, flying, heavy, mimic, stone, height, elite, leader, level, kb}; s.kb: an optional
// per-monster override from the type row {off, th, dist, gap, resist, dur, body}
export function configFor(s) {
  const o = s.kb || {};
  const body = BODIES[o.body] ? o.body : bodyOf(s), B = BODIES[body], rank = body === 'boss' ? 'normal' : rankOf(s), R = RANKS[rank];
  const move = B.move && !o.off && num(o.dist, 1) > 0;
  const th = Math.max(1, Math.round(num(o.th, refHit(s.level) * B.f * R.fm)));
  const dist = move ? Math.min(MAX_DIST, Math.max(MIN_DIST, num(o.dist, B.dist * R.distK))) : 0;
  return {
    body, rank, th, dist, move, immune: !!B.immune,
    dur: num(o.dur, B.dur), gap: num(o.gap, B.gap * R.gapK), resist: Math.min(1, Math.max(0, num(o.resist, 1 - (1 - B.resist) * (1 - R.resist)))),
    level: s.level | 0, ref: Math.round(refHit(s.level)),
  };
}
// a deterministic roll in [0,1) for the resistance (the same monster and hit count give the same answer: testable, no Math.random)
export function roll01(seed, n) {
  let h = 2166136261 ^ Math.imul((n | 0) + 1, 2654435761);
  const t = String(seed); for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- the decision (section 4 of the spec)
// cfg: configFor(); st: the monster's own {nextOk, n} (changed here when a slide is accepted); h:
//   {amount (the resolved hit), dot, dead (this hit kills it), now (s), busy (in a move that must not be broken), push (m, a skill's own),
//    noKnock (the skill says knock: 0), seed}
// returns {fx, why, q (it met the threshold), dist}
export function decide(cfg, st, h) {
  const R = (fx, why, extra) => ({ fx, why, q, dist: 0, ...extra });
  const a = h.amount, ok = Number.isFinite(a) && a > 0, q = ok && a >= cfg.th;
  if (!ok) return R('none', 'no-damage');
  if (h.dot) return R('none', 'dot');
  if (h.dead) return R('none', 'dead');
  const forced = Number.isFinite(h.push) && h.push > 0;
  // combat93 (Roy's combat spec 8.2, js/impact.js): a BASIC blow of a known weapon family moves the foe by that family's own distance
  // (a dagger barely, a great sword clearly, a shield bash a shove), scaled by its body's mass; bosses, flyers and turrets never move
  if (!forced && h.basic && h.fam && FAMILY[h.fam]) {
    if (h.noKnock) return R('light', 'no-knock');
    if (cfg.immune) return R('poise', 'immune');
    if (!cfg.move) return R('light', 'no-translation');
    if (h.busy) return R('light', 'busy');
    const d = familyKnock(h.fam, cfg.body, RANKS[cfg.rank]?.distK ?? 1, h.k, q || !!h.fin);
    return d > 0 ? R('impact', 'family', { dist: d, dur: FAMILY[h.fam].stun }) : R('light', 'family-none');
  }
  if (!forced) {
    if (h.noKnock) return R('light', 'no-knock');
    if (!q) {
      const nd = NUDGE.on && h.basic && cfg.move && !cfg.immune && !h.busy ? (NUDGE.dist[cfg.body] || 0) * (RANKS[cfg.rank]?.distK ?? 1) : 0;
      return nd > 0 ? R('nudge', 'basic', { dist: nd * Math.min(1.4, Math.max(.6, Number.isFinite(h.k) ? h.k : 1)), dur: NUDGE.dur }) : R('light', 'below');
    }
  }
  if (cfg.immune) return R('poise', 'immune');
  if (!cfg.move) return R('heavy', 'no-translation');
  if (h.busy) return R('heavy', 'busy');
  if (h.now < st.nextOk) return R('heavy', 'window');
  if (!forced && cfg.resist > 0 && roll01(h.seed, st.n) < cfg.resist) { st.n++; return R('heavy', 'resisted'); }
  st.n++; st.nextOk = h.now + cfg.gap;
  if (forced) return R('push', 'forced', { dist: Math.min(PUSH_MAX, Math.max(MIN_DIST, h.push)) });
  return R('knockback', 'threshold', { dist: Math.min(MAX_DIST, Math.max(MIN_DIST, cfg.dist * Math.min(1.4, Math.max(.6, Number.isFinite(h.k) ? h.k : 1)))) });
}
export function count(r) { const S = KB.stats; S.checked++; S.fx[r.fx] = (S.fx[r.fx] || 0) + 1; S.why[r.why] = (S.why[r.why] || 0) + 1; }
