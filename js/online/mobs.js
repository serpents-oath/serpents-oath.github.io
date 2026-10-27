// BETA ONLINE monster rules (Roy 26.10, spec-2610.md): "the more people on the map, the more monsters: each person adds
// 20%, so there are enough for everyone to kill. Add many monster spots, but the weak ones must not attack you when you only
// walk past them: only when you are right on them or attack them. From level 30 they can be more aggressive."
//   * sight: a monster under level 30 never picks a fight by sight. It fights back when struck (a blow, an area skill, a burn
//     or poison from her side; entities.js damage / addDot) and when she practically touches it (TOUCH_PAD past its body).
//     From level 30 it sees her again, at half its usual sight radius, growing to the full radius at level 40 and above.
//     Struck, it fights as it always did, and calls its own as the game always has (species/ai.js alerted: a pack, herd, band
//     or swarm brings the rest of its group within 16 m). Nothing here changes how a fight goes, only when one starts.
//   * exempt (exactly as before): bosses and named giants, the Stone Knights, story fights, anything a manager runs (giants,
//     knights, the Hamadryad oaks, the kraken) and staged set pieces that are meant to come at her (the road director's
//     ambushes, a shrine's curse, the cart's guards, a vista's guards, a monster's summoned brood: all spawned with aggroBonus).
//   * spawn scale: density = base x (1 + 0.2 x (players in her zone - 1)), at most SCALE_CAP (spawner.js, online/mobspots.js).
// THE SWITCH: MOB_RULES. Online only for now; giving the campaign the same rules is changing this one line to `true`.
// Everything that reads these rules (entities.js, spawner.js, online/mobspots.js) asks MOB_RULES and does exactly what it
// did before when it is off.
import { isOnline } from '../mode.js';
import { playersInZone } from './zonecount.js';

export const MOB_RULES = isOnline();

export const PASSIVE_BELOW = 30; // under this level: no fight by sight
export const RAMP_TO = 40; // sight grows from RAMP_K0 of the usual radius at PASSIVE_BELOW to the whole radius here
export const RAMP_K0 = .5;
export const TOUCH_PAD = .9; // "practically on it": her centre within its body radius + this (her own body is ~.4 of it)

// the player count's share of the density, and its cap (FPS: 6 players and more all get x2)
export const SCALE_PER_PLAYER = .2;
export const SCALE_CAP = 2;
// Roy 27.10 ("some have monsters and some don't... the world must be the same world for everyone"): the spawner's ring of
// packs round her is drawn with Math.random about where she stands, so no two players ever had the same ones. Online it is
// off: every wild monster comes from a spot (online/mobspots.js: the big spots, and the small ones that took the ring's
// place), the same for everyone. `true` brings the ring back on top of them.
export const RING_ONLINE = false;
// all wild monsters alive at once (the campaign's spawner keeps its own 80): the hard ceiling that protects the frame rate
export const WILD_CAP = 110;

const SAME = Object.freeze({ k: 1, touch: 0 });
// how a monster sees: k scales its sight radius (1: as it always did; 0: never by sight), touch: the body-contact radius
export function sightOf(e, opts = {}) {
  if (!MOB_RULES || exempt(e, opts)) return SAME;
  const L = e.level || 1;
  const k = L < PASSIVE_BELOW ? 0 : L >= RAMP_TO ? 1 : RAMP_K0 + (1 - RAMP_K0) * (L - PASSIVE_BELOW) / (RAMP_TO - PASSIVE_BELOW);
  return { k, touch: (e.radius || .5) + TOUCH_PAD };
}
export function exempt(e, opts = {}) {
  const T = e.T || {};
  return !!(e.story || opts.story || opts.boss || T.boss || T.bossScale || T.mimic || T.seaFoe || e.giant || opts.mgr || opts.kraken || opts.hd
    || opts.aggroBonus || opts.staged);
}

// the road director (encounters.js): may it stage a fight that comes at her where the land's monsters are this level? Online,
// not under PASSIVE_BELOW (Roy: weak monsters never start a fight with someone passing by): no ambush there, and a cart's
// guards are left to the passive rule. Off (the campaign): always, as before.
export function stagesFights(level) { return !MOB_RULES || (level || 1) >= PASSIVE_BELOW; }

// the spawn density factor where she is (1 outside online; setSpawnScale overrides it for tests and tuning)
let forced = null;
export function setSpawnScale(k) { forced = k == null ? null : Math.max(1, Math.min(SCALE_CAP, +k || 1)); }
export function scaleFor(n) { return Math.min(SCALE_CAP, 1 + SCALE_PER_PLAYER * (Math.max(1, n | 0) - 1)); }
export function spawnScale() {
  if (!MOB_RULES) return 1;
  if (forced != null) return forced;
  return scaleFor(playersInZone());
}
