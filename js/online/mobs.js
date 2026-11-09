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
import { lvl51On } from '../cityprofile.js'; // Roy 09.11 (lvl51): the aggression table by level (aggression.js) replaces the old level-30 rule while the city profile is on
import * as AGG from '../aggression.js';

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
// Roy 27.10 ("make all the monsters in the game x1.5 HP"): every monster's hit points online, bosses, giants and story foes
// included (entities.js Enemy reads it once, at birth; the night layer and a leader's strength go on top as before). 1: the campaign.
export const HP_MUL = isOnline() ? 1.5 : 1;
// Roy 27.10 ("the monster that appears at night and attacks if you look at it must not be near cities, only in areas relatively
// far from cities"): online, the Mormo (roamers.js) comes only where she is at least STALKER_CLEAR metres from the edge of every
// city, town, village and hamlet (and the starting hamlet), and melts away if she brings it within STALKER_KEEP of one.
export const STALKER_CLEAR = 300, STALKER_KEEP = 250;
const SETTLED = new Set(['city', 'town', 'village', 'home']);
// metres from (x, z) to the nearest settlement's edge (a place's radius; a hamlet's r, 24 m): Infinity when there is none
export function settlementGap(g, T, x, z) {
  let d = Infinity;
  for (const p of T.placeList || []) if (p.x != null && SETTLED.has(p.kind)) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - (p.r || 40));
  for (const h of g?.poiHamlets || []) d = Math.min(d, Math.hypot(x - h.cx, z - h.cz) - (h.r || 24));
  return d;
}
// may the night stalker be at (x, z)? (keep: it is already out, the smaller berth) Always yes in the campaign.
export function stalkerOk(g, T, x, z, keep = false) { return !MOB_RULES || settlementGap(g, T, x, z) >= (keep ? STALKER_KEEP : STALKER_CLEAR); }
// Roy r36 ("in general there should be 2x the monsters there are now"): the online world holds DENSITY times the monster spots
// it held in round 36 (online/mobspots.js: both grids' cells shrink by its square root, so twice the spots on the same land; the
// packs keep their size, Roy 27.10). 1: round 36's spots.
export const DENSITY = 2;
// all wild monsters alive at once (the campaign's spawner keeps its own 80): the hard ceiling that protects the frame rate
// (round 36: 110; x DENSITY's share that reaches her: tests/online_mobs_r36.mjs measures the frame time at the cap)
export const WILD_CAP = 180;
// Roy r36 #8 ("monsters run away from you"): a monster under PASSIVE_BELOW never saw her (sight k 0), so one she struck that
// went home (its leash, entities.js chase -> 'return') walked off, healing, and never turned on her again while she stood by it.
// Online, a monster she provoked (a blow, a burn, a touch) is ANGRY for this many seconds: it sees as it always did (k 1) and
// follows at least LEASH_MIN metres from home, so it turns back on her as in the campaign. Off (the campaign): nothing changes.
export const ANGRY = 20, LEASH_MIN = 40;
export function provoke(e) { if (MOB_RULES && e?.g) e.angryT = (e.g.time || 0) + ANGRY; }
export const angry = (e) => MOB_RULES && e.angryT > (e.g?.time || 0);
// how far from home it follows (base: its own leash, species/ai.js or 45)
export function leashOf(e, base) { if (lvl51On() && MOB_RULES && !exempt(e)) base *= AGG.leashK(e.level, e.cave); return angry(e) ? Math.max(base, LEASH_MIN) : base; }

const SAME = Object.freeze({ k: 1, touch: 0 });
// how a monster sees: k scales its sight radius (1: as it always did; 0: never by sight), touch: the body-contact radius
export function sightOf(e, opts = {}) {
  if (!MOB_RULES || exempt(e, opts)) return SAME;
  const L = e.level || 1;
  const k = lvl51On() ? AGG.sightK(L, !!(e.cave || opts.cave)) : L < PASSIVE_BELOW ? 0 : L >= RAMP_TO ? 1 : RAMP_K0 + (1 - RAMP_K0) * (L - PASSIVE_BELOW) / (RAMP_TO - PASSIVE_BELOW);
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
