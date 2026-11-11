// combat93 (Roy 11.11, "Do exactly what is written in the MD": the combat spec 8, "HitReactionController"). ONE pure module (no DOM,
// no three.js) so Enemy.damage (entities.js), knockback.js decide and the node tests read the same rules.
//
// Spec 8 separates five responses; this is where each comes from:
//   flinch      every blow that lands: the body's recoil (hitreact.js / combatfeel.js RECOIL, entities.js flinch) - always, never
//               suppressed, so a boss or a stun-locked foe still SHOWS the hit
//   hitStun     a short interruption of a vulnerable foe (only while it chases or walks; its own wind-ups keep the old rules),
//               FAMILY.stun seconds, with DIMINISHING RETURNS (STUNLOCK): the n-th stun inside STUNLOCK.win s lasts x fall^n and
//               after STUNLOCK.max of them none until the window clears (spec 8.4 "rapid repeated hits cannot trivially stun-lock")
//   stagger     the POISE pool (spec 8.3 "poiseAfterHit = max(0, poise - attack.poiseDamage x defenses)"): every blow takes
//               amount x the family's poise multiplier; at 0 the stance breaks (POISE.breakDur, bosses POISE.bossBreak) and the
//               pool refills; it regenerates after POISE.regenDelay s without a blow
//   knockback   a basic blow's displacement by WEAPON FAMILY (spec 8.2's table, metres, for a lightweight foe), x the body's mass
//               response (MASS: small 1, humanoid .75, heavy .35; flyers, turrets and bosses 0: they never move, they flinch) x the
//               rank's distK x the anti-stunlock factor; a plain blow lands low in the family's range (by its knock weight), a
//               finisher / qualifying blow at its top. Collision-safe: Enemy.moveBy (walls, slopes, water, realm) as every slide.
//   knockdown   only a blow tagged knockdown (a skill's explicit metadata); no basic blow does it
// Skills keep knockback.js's threshold / push rules (their own metadata); this table is for the basic blows (spec 8.2 "normal").
// World units are metres (the game's own: reach 2.3 m, a hound's radius .5 m), so the spec's distances are used as they stand.

// spec 8.2: [knockback min, max] m for a lightweight foe, poise multiplier, hit-stun s (the stun is ours: the spec gives none)
export const FAMILY = Object.freeze({
  dagger:  { kb: [.03, .10], poise: .45, stun: .08, resp: 'short recoil' },
  claw:    { kb: [.02, .08], poise: .40, stun: .07, resp: 'compact recoil' },
  sword1:  { kb: [.08, .20], poise: 1.00, stun: .14, resp: 'noticeable recoil' },
  sword2:  { kb: [.15, .40], poise: 1.65, stun: .22, resp: 'heavy recoil' },
  spear:   { kb: [.10, .30], poise: 1.10, stun: .16, resp: 'straight backward recoil' },
  shield:  { kb: [.20, .55], poise: 1.50, stun: .30, resp: 'firm shove' },
  arrow:   { kb: [0, .08], poise: .65, stun: .06, resp: 'small local response' },
  magic:   { kb: [0, .20], poise: 1.00, stun: .12, resp: 'varies by spell' }, // (spec .75-1.25: the middle; a spell's own metadata may override)
  staff:   { kb: [.08, .22], poise: 1.00, stun: .14, resp: 'blunt recoil' },    // (not in 8.2: a wand / staff PHYSICAL blow, between sword and spear)
  bowbash: { kb: [.10, .30], poise: .80, stun: .12, resp: 'shove' },           // (not in 8.2: the bow's body, a lighter shield bash)
});
export const MASS = Object.freeze({ small: 1, humanoid: .75, heavy: .35, flyer: 0, stationary: 0, boss: 0 });
export const STUNLOCK = Object.freeze({ win: 2.5, fall: .55, max: 3 });
export const POISE = Object.freeze({ refs: 2.2, bossK: 3, regenDelay: 1.8, regenRate: .5, breakDur: .7, bossBreak: .9 });
export const SKILL_POISE = 1.2; // a skill's blow (no family): its damage x this

// the family of the weapon in hand, from its style and catalog kind (main.js g.combatFamily). geo: a dagger's geometry archetype
export function familyOf(style, cat, geo) {
  if (style === 'dagger' || style === 'dagger2') return geo === 'KNUCKLE_CLAW' || geo === 'WRIST_CLAW' ? 'claw' : 'dagger';
  if (style === 'twohand') return 'sword2';
  if (style === 'polearm' || style === 'spear') return 'spear';
  if (style === 'staff' || style === 'wand') return 'staff';
  if (style === 'bowmelee') return 'bowbash';
  if (style === 'bow' || style === 'greatbow') return 'arrow';
  return 'sword1'; // blade (sword / axe in one hand), the pair, a two-hander held one-handed (its moves are the sword's)
}
// the displacement of a basic blow (m), before the anti-stunlock factor; 0 = it does not move
export function familyKnock(fam, body, rankDistK, k = 1, top = false) {
  const F = FAMILY[fam]; if (!F) return 0;
  const m = (MASS[body] ?? 0) * (rankDistK ?? 1); if (!(m > 0)) return 0;
  const u = top ? 1 : Math.max(0, Math.min(1, ((Number.isFinite(k) ? k : 1) - .6) / .8));
  return (F.kb[0] + (F.kb[1] - F.kb[0]) * u) * m;
}
// the anti-stunlock state of one foe: st = { at: [times of recent stuns] } (kept on the monster); returns the factor (0..1) for
// this blow's stun and push, and records it when > 0
export function stunFactor(st, now) {
  const a = st.at || (st.at = []);
  while (a.length && now - a[0] > STUNLOCK.win) a.shift();
  if (a.length >= STUNLOCK.max) return 0;
  const f = Math.pow(STUNLOCK.fall, a.length); a.push(now); return f;
}
// the poise of one foe: st = { p, max, last }; thMax: its knockback threshold (knockback.js configFor th, the size of a big blow
// for its level, body and rank); boss: x bossK. Returns { broke, p, max }.
export function poiseHit(st, thMax, boss, amount, mul, now) {
  const max = Math.max(1, thMax * POISE.refs * (boss ? POISE.bossK : 1));
  if (st.max !== max) { st.p = st.p == null ? max : Math.min(max, st.p * max / (st.max || max)); st.max = max; }
  if (st.last != null && now - st.last > POISE.regenDelay) st.p = Math.min(max, st.p + max * POISE.regenRate * (now - st.last - POISE.regenDelay));
  st.last = now; st.p -= Math.max(0, amount * mul);
  if (st.p <= 0) { st.p = max; return { broke: true, p: 0, max }; }
  return { broke: false, p: st.p, max };
}
