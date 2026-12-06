// Roy 03.12 (CAMPAIGN ONLY): "remove the mana potions in the campaign; every skill is pure STAMINA; make it realistic to spam skills,
// but not for an hour; and every skill takes a somewhat different amount." The campaign has no mana at all now (no bar, no potions);
// a skill spends the SAME stamina the roll and the sprint spend (entities.js: Player.st / stMax, the ST bar, g.onNoStamina flash).
// Installed by main.js only when the game is not online (installCampSta); ONLINE never calls it, so online keeps mana as it was.
//
// THE NUMBERS (one table; tests/camp_stamina.mjs measures them)
//   pool      stMax = 120 + 4.5 per chapter done (Roy 06.12: ch0 120, ch10 165, ch20 210; L36 255)  (+ 40% of the gear's old mana bonus)
//   cost      a skill's stamina = 2 + 0.20 x the mana it was written with (so it scales with its power, level and tier exactly as
//             the mana did: Emberbolt 4, Bronze Thrust 6, a typical L20 skill 10, Colossus Sundering 27); an ultimate costs
//             40 + cooldown/20 (Rain of Helios 42, a 90 s one 45, Brothers of the Phalanx 55); a buff/mobility skill the same rule
//   regen     OUT of a fight the old rate (34 / s, 22 while she is "tired"), so a rest between fights fills it in seconds.
//             IN a fight (g.inCombat(), or a skill cast in the last 4 s): 3.5 + 0.07 per level above 10 a second (L10 3.5, L20 4.2, L36 5.3),
//             and only after STA_REST seconds without spending (a cast, a roll or a sprint each restart it)
//             Roy 06.12: x .7 on all of it ("SKILLS should cost 30% less STAMINA"), rounded (STA_SKILL_MUL); the Divine Paths cards carry their
//             own sta (cpdata.js, x .7 too: 5-15, ultimates 31); cooldowns x .7 likewise (campCd); the roll 11 (attackfeel.js rollCost, was 22)
//   hits      each landed basic blow gives back 1 stamina (the mana's "+2 a blow"), a skill's own blows none (as for mana)
//   shared    rolls (attackfeel.js rollCost) and the fight sprint (14-15 / s) draw on the same pool: an empty bar stops all three,
//             a refused skill flashes the ST bar like a refused roll (g.onNoStamina), and sprinting empties it for skills too
// Why this reads as "realistic for a while, never for an hour": a burst empties the pool in about 10-25 s of casting, then she gets one
// typical cast every ~2.3 s (regen / cost, plus the rest delay) instead of one every ~0.5 s; it never refills while she keeps casting.
import { isOnline } from './mode.js';
import { setStaRule, setCdRule } from './skillrules.js';

export const STA_BASE = 120, STA_BASE_LEVEL = 10;
export const STA_COST_BASE = 2, STA_COST_K = .2;           // skill stamina = 2 + .2 x written mana
export const ULT_STA_BASE = 40, ULT_STA_PER_CD = 1 / 20;    // ultimate: 40 + cooldown / 20
export const STA_REST = .6;                                 // s after a spend before it flows back (a cast; running uses .6-.7)
export const STA_OUT_RATE = 34, STA_OUT_RATE_TIRED = 22;    // out of a fight: entities.js as ever
export const STA_FIGHT_BASE = 3.5, STA_FIGHT_PER_LEVEL = .07;  // in a fight, per second
export const STA_HIT = 1;                                   // a landed basic blow
export const STA_GEAR_POOL = .4;                            // share of a piece's old mana bonus that now grows the pool
export const FIGHT_HOLD = 4;                                // s after a cast that still counts as a fight

// Roy 06.12 ("STAMINA must of course grow after CHAPTERS so it is always more fun to play"): the pool grows by STA_PER_CH with every
// chapter done. Her level in the campaign is her chapter's POWER (campttk.js POWER, copied here: this file is read in node by the tests,
// where campttk.js cannot load; tests/camp_stamina.mjs checks the two tables agree), so the chapter is read back from the level (POWER[c]:
// the chapter she is IN, so c - 1 are done); past the last chapter (the tests' L36) one more step a level. The prologue and chapter 1
// 120 (as before), then +4.5 for each chapter done: in chapter 3 129, chapter 10 160.5, chapter 20 205.5, the story over 210
// (was 120 flat until chapter 4, then +5 a level: chapter 20 200).
export const CH_LEVEL = [1, 3, 5, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
export const STA_PER_CH = 4.5;
export const chapterOfLevel = (lvl) => { const L = lvl || 1, last = CH_LEVEL.length - 1; if (L > CH_LEVEL[last]) return last + (L - CH_LEVEL[last]); let c = 0; while (c < last && CH_LEVEL[c + 1] <= L) c++; return c; };
export const staPool = (lvl) => Math.round(STA_BASE + STA_PER_CH * Math.max(0, chapterOfLevel(lvl) - 1)); // (chapters done: the one she is in is not)
export const staFightRate = (lvl) => STA_FIGHT_BASE + STA_FIGHT_PER_LEVEL * Math.max(0, (lvl || 1) - STA_BASE_LEVEL);
// Roy 06.12 ("SKILLS should cost 30% less STAMINA. It should be a game where you can spam but not too much"): every skill's stamina x
// STA_SKILL_MUL, rounded to the whole number (the Divine Paths cards carry it in their own sta, cpdata.js; this is the rule for any other)
export const STA_SKILL_MUL = .7;
export function staCostOf(written, s) {
  if (!(written > 0)) return written;
  if (s && s.ult) return Math.round((ULT_STA_BASE + (+(s.cdWritten ?? s.cd) || 0) * ULT_STA_PER_CD) * STA_SKILL_MUL);
  return Math.round((STA_COST_BASE + STA_COST_K * written) * STA_SKILL_MUL);
}
// Roy 06.12 ("reduce the CD on skills by 30%. Round to a comfortable time"): a campaign skill's cooldown x CD_SKILL_MUL, to the nearest
// .5 s under 20 s and to the whole second from 20 s (6 -> 4, 9 -> 6.5, 25 -> 17.5, 60 -> 42, 90 -> 63). The Divine Paths cards carry it
// in their own cd (cpdata.js); skillrules.js ruleCd reads every other skill (the Delphi quest's RISE) through it in the campaign.
export const CD_SKILL_MUL = .7;
export const campCd = (cd) => { if (!(cd > 0)) return cd; const r = cd * CD_SKILL_MUL; return r < 20 ? Math.round(r * 2) / 2 : Math.round(r); };

export const campSta = () => !isOnline();
let G = null, lastCast = -99, lastFlash = -99, extraPool = 0, extraRegen = 0;

// the skill's real cost in this game (campaign: stamina; the number the bar, the tooltips and the shops show as s.mana)
export const costOf = (s) => (s && s.mana) || 0;
export const canPay = (g, s) => (g.player?.st ?? 0) >= costOf(s);
export function pay(g, s) {
  const p = g.player, c = costOf(s); if (!p || !(c > 0)) return;
  p.st = Math.max(0, p.st - c); p.stT = Math.max(p.stT || 0, STA_REST); lastCast = g.time;
}
// a refused skill: flash the ST bar (at most every .3 s, so a held key does not restart the flash every frame)
export function refused(g) { if (g.time - lastFlash > .3) { lastFlash = g.time; g.onNoStamina?.(); } }
export const gain = (g, n) => { const p = g.player; if (p && n > 0) p.st = Math.min(p.stMax, p.st + n); };

// entities.js regen hook: stamina per second while it is not resting
export function regenRate(p) {
  const g = G; if (!g) return p.tired ? STA_OUT_RATE_TIRED : STA_OUT_RATE;
  if (g.inCombat?.() || g.time - lastCast < FIGHT_HOLD) return staFightRate(g.hero?.level) + extraRegen;
  return p.tired ? STA_OUT_RATE_TIRED : STA_OUT_RATE;
}
// once a frame (main.js): the pool follows her level and gear; the bar shows the numbers
export function tick(g) {
  const p = g.player, H = g.hero; if (!p || !H) return;
  const b = H.bonus || {}, ep = (b.mp || 0) * STA_GEAR_POOL;
  extraRegen = b.mpRegen || 0;
  const want = Math.round(staPool(H.level) + ep);
  if (p.stMax !== want) { const f = p.st / (p.stMax || 1); p.stMax = want; p.st = Math.min(want, f * want); }
  extraPool = ep;
}

// words: mana -> stamina in every text the campaign shows (i18n.js t)
export const swapText = (s) => s.replace(/(health potion)[,\/] ?mana potion/i, '$1').replace(/(שיקוי חיים)[,\/] ?שיקוי מאנה/, '$1')
  .replace('(the blue bar)', '(the green bar)').replace('(הפס הכחול)', '(הפס הירוק)')
  .replace(/\bmana\b/g, 'stamina').replace(/\bMana\b/g, 'Stamina').replace(/\bMP\b/g, 'ST').replace(/מאנה/g, 'סיבולת');

export async function installCampSta(g) {
  if (!campSta()) return;
  G = g;
  setStaRule(staCostOf);
  setCdRule(campCd);
  g.campSta = true;
  g.staRegen = regenRate;
  const { setTextSwap } = await import('./i18n.js'); setTextSwap(swapText);
  // the quests' rewards and chest items: a mana draught becomes its price in drachmas in the table itself (this page's copy), so the log shows it
  const [{ QUESTS }, { campGive }] = await Promise.all([import('./quests.js'), import('./rpg.js')]);
  const conv = (items, lv) => { const out = []; for (const [id, n, ...r] of items || []) { const c = campGive(id, n, lv), o = c[0] === id ? [id, n, ...r] : c, at = o[0] === 'drachma' ? out.find((x) => x[0] === 'drachma') : null; if (at) at[1] += o[1]; else out.push(o); } return out; };
  for (const q of QUESTS) { const lv = q.lvl || q.level || 10; if (q.reward?.items) q.reward.items = conv(q.reward.items, lv); for (const st of q.steps || []) if (st.items) st.items = conv(st.items, lv); }
}
