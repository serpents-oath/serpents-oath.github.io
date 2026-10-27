// BETA ONLINE Phase I (social): the rules' numbers and the party EXP share, as pure data and pure functions (node can
// import it). The server keeps its own copy of the numbers (private.online_config 'social', in
// server/supabase/migrations/20261027150000_social.sql); tests/online_social.mjs checks the two agree.

export const PARTY_MAX = 8;          // Roy 26.10: up to eight in a party
export const GUILD_FEE = 500;        // drachmas to found a guild (symbolic: ~an hour's hunting at level 5, two Elaia swords)
export const GUILD_MAX = 100;
export const FRIENDS_MAX = 100;
export const PARTY_BONUS = 0.04;     // Roy 26.10: +4% of the kill's base EXP for every member beyond the first, not compounded
export const EMBLEM_PX = 32;         // the emblem is drawn on a 32 x 32 grid (the server takes up to 256 x 256, <= 30 KB)
export const POLL_MS = 20000;        // social_state every 20 s while playing (it also marks the character online)

// The party's share of one kill (Roy 26.10 22:51): everyone in the party gets EXP from a kill, even if only one of them
// struck it; the whole is the base plus 4% of the base for each member beyond the first (linear, up to eight), split
// evenly. n: the members who share (those in the killer's zone; see sharers()).
//   partyTotal(60, 2) = 62.4, partyShare(60, 2) = 31.2
export function partyTotal(base, n) {
  const b = Math.max(0, +base || 0), k = Math.max(1, Math.min(PARTY_MAX, Math.floor(+n || 1)));
  return b * (1 + PARTY_BONUS * (k - 1));
}
export function partyShare(base, n) {
  const k = Math.max(1, Math.min(PARTY_MAX, Math.floor(+n || 1)));
  return partyTotal(base, k) / k;
}
// who shares a kill: the party's members who are in the killer's zone right now (decision: out-of-zone members get
// nothing, and the share is split among those present). members: [{id, zone}], zone: the killer's.
export function sharers(members, zone) {
  return (members || []).filter((m) => m && m.id && (m.zone ?? null) === (zone ?? null)).map((m) => m.id);
}

export const SERVER_COPY = { party_max: PARTY_MAX, guild_fee: GUILD_FEE, guild_max: GUILD_MAX, friends_max: FRIENDS_MAX };
