// WIZARD REWORK (Roy 27.11): what lives outside a cast. ONLINE ONLY (online.js installs it after the rogue's; g.sv4wiz). The
// effects that outlive a cast run on ../wa/prims.js persist (the one live list, stepped by ../wa/runtime.js).
//   her normal attack  with a wand or a staff in hand, her basic blow is the newest basic spell of her calling she owns
//              (Emberbolt, then Solar Lance or Lucent Bolt, then Brushstroke Barrage or Apollo's Lightbow: x.replaces), cast as a
//              skill (its entry's run, its mana) from g.playerHit, as the old mage's spells were (online/jobs/mage.js).
//   passives   Well of Aether (+50 max mana a level gained after it was learnt: the level is the server's, skills_wa_state's
//              learnt_at, read through g.sv4wa), Beyond the Elements (+1% a level gained on every non-classical element),
//              Critical Reprise (a critical blow makes its skill ready again, once a cast), Astral Precision (+0.1 pp crit a level
//              gained), Living Embers (her blows burn while her phoenix or dragon lives), Twin Prey (the companion strikes two),
//              Endless Aether (mana regeneration x5: one modifier, never compounding), Twins of the Eclipse (the two demons come
//              by themselves). Never cast, never on the bar.
//   her blows  one wrapper on the core's strike and dot (re-made if the core is replaced): Spell Ascendant's x2 on the cast it
//              marked at its windup, Beyond the Elements; and one on g.items.post (Critical Reprise, Living Embers).
//   her guard  one hurtMods entry: Stone Sanctuary (no damage), Burden of Atlas (x1.2 on her, x0.9 on the party), then the mana
//              shields (Aether Shield 60%, Aether Transposition 80% IN ITS PLACE, never added): a damage point a mana point.
//   companions one small engine: the owl, the phoenix (the dragon takes its place), the grove's guardian, the twins and the
//              Eclipse's merged being. Each is ONE pooled billboard (../vfx.js pv: one draw) and a ghost of its cast for its blows.
//   the long waits  Eclipse Incarnate's 420 s and Blessing of the Muses' hour are the SERVER's (skills_wiz_state / skills_wiz_use,
//              20270103100000_skills_wizard.sql); the Drakon's colour is rolled there once (skills_wa_form 'drakon').
//   party      her party's blessings ride partybuff.js (m.wiz): a member's page applies them here (partyApply).
// Nothing allocates per frame: scratch objects, one updater, recomputes four times a second.
import { alive, Cast } from '../../skillcore.js';
import { bless, tickBuffs } from '../../skillbook.js';
import { statLayerOf } from '../../rpg.js';
import { MP_REGEN_PCT } from '../../vitals.js';
import { SKILLS } from '../../weapons.js';
import { t } from '../../i18n.js';
import { audio } from '../../audio.js';
import { DEV_RPC } from '../../online/jobsdev.js';
import { castCatalog } from '../../skillpacks/index.js';
import { hitR } from '../../hitbox.js';
import { OLD_PATH } from '../index.js';
import { WIZ_ON, WIZ_ID_OF, WRW, CLASSICAL, WIZ_BASIC } from '../rework_wiz.js';
import { hurtMods, mote, pv, fade, glowBeam, glowDot, glowRing, glowBurst } from '../vfx.js';
import { persist, stop, ghost, flat, gy, isBoss } from '../wa/prims.js';

const L = (he, en, es) => ({ he, en, es });
const X = (spec) => WRW.get(WIZ_ID_OF[spec]).x;
const PI = Math.PI, TAU = PI * 2;
export const WID = {
  ember: WIZ_ID_OF['WIZ-S-01-01'], well: WIZ_ID_OF['WIZ-S-01-03'], owl: WIZ_ID_OF['WIZ-S-01-04'], hourglass: WIZ_ID_OF['WIZ-S-01-06'], shield: WIZ_ID_OF['WIZ-S-01-07'], ascend: WIZ_ID_OF['WIZ-S-01-08'],
  conclave: WIZ_ID_OF['WIZ-D-02-03'], beyond: WIZ_ID_OF['WIZ-D-02-06'], reprise: WIZ_ID_OF['WIZ-D-02-07'], precision: WIZ_ID_OF['WIZ-D-03-01'], phoenix: WIZ_ID_OF['WIZ-D-03-05'],
  sunfire: WIZ_ID_OF['WIZ-D-03-06'], embers: WIZ_ID_OF['WIZ-D-03-07'], apotheosis: WIZ_ID_OF['WIZ-D-03-08'], prey: WIZ_ID_OF['WIZ-D-04-01'], sanctuary: WIZ_ID_OF['WIZ-D-04-02'],
  brush: WIZ_ID_OF['WIZ-D-04-04'], drakon: WIZ_ID_OF['WIZ-D-05-01'], eclipseDrakon: WIZ_ID_OF['WIZ-D-05-02'],
  aegis: WIZ_ID_OF['WIZ-H-02-06'], economy: WIZ_ID_OF['WIZ-H-02-07'], tree: WIZ_ID_OF['WIZ-H-03-02'], gate: WIZ_ID_OF['WIZ-H-03-03'], transpose: WIZ_ID_OF['WIZ-H-03-04'],
  burden: WIZ_ID_OF['WIZ-H-03-05'], guardian: WIZ_ID_OF['WIZ-H-03-06'], swift: WIZ_ID_OF['WIZ-H-03-07'], muses: WIZ_ID_OF['WIZ-H-04-02'], endless: WIZ_ID_OF['WIZ-H-04-04'],
  twins: WIZ_ID_OF['WIZ-H-05-01'], incarnate: WIZ_ID_OF['WIZ-H-05-02'],
};
// the long waits the server keeps (key -> skill)
export const LONG = { eclipse: WID.incarnate, muses: WID.muses };
export const WIZ_TX = {
  noPhoenix: L('אין עוף חול או דרקון', 'No phoenix or dragon', 'No hay fénix ni dragón'), noGuardian: L('אין שומר חורש', 'No Guardian of the Grove', 'No hay Guardián de la arboleda'),
  empKept: L('טעינה כבר מחכה', 'A charge already waits', 'Ya hay una carga esperando'), emp: L('פי 2!', 'x2!', '¡x2!'), reprise: L('מוכן שוב!', 'Ready again!', '¡Lista otra vez!'),
  waiting: L('עוד לא מוכן', 'Not ready yet', 'Aún no está lista'), noGate: L('רק בעולם הפתוח, הרחק מהעיר', 'Only in the open world, away from the city', 'Solo en el mundo abierto, lejos de la ciudad'),
  mana: L('מאנה', 'Mana', 'Maná'), stone: L('אבן!', 'Stone!', '¡Piedra!'), expKept: L('ברכת EXP חזקה יותר כבר פועלת', 'A stronger EXP blessing holds', 'Ya hay una bendición de EXP más fuerte'),
};
const play = (n, vol = 1) => { try { audio?.sfxPlay(n, { vol }); } catch { /* audio not ready */ } };
// the dragon's four colours (Roy): blue lightning, yellow light, red sun, green earth
export const DRAKON = {
  blue: { el: 'lightning', c: '#5ab8ff', d: '#1a4a9a', hit: '#c8ecff' }, yellow: { el: 'light', c: '#ffe070', d: '#a07a10', hit: '#fff8d0' },
  red: { el: 'fire', c: '#ff5a2a', d: '#8a1a0a', hit: '#ffd0a0' }, green: { el: 'earth', c: '#6ad04a', d: '#2a6a1a', hit: '#d8ffb0' },
};

// ================================================================================================ the companions' looks (pooled sprites)
const mirror = (half) => half.map((r) => r + [...r.slice(0, -1)].reverse().join(''));
const OWL = ['..H...H..', '.HHHHHHH.', 'HWEWHWEWH', 'HWKWHWKWH', '.HHHYHHH.', 'BHHHHHHHB', 'BBHHHHHBB', '.BBHHHBB.', '..BBBBB..', '...T.T...'];
const OWL_PAL = { H: '#c8a070', W: '#f4ecd8', E: '#ffd04a', K: '#20140a', Y: '#e0a030', B: '#8a6040', T: '#e0a030' };
export const PHOENIX = mirror(['F.........', 'FF........', '.FFO......', '.YFFOO....', '..YYFFOO.H', '...YYFFOOH', '....YYOOHW', '......OOHH', '.....FOOOO', '....F.FFOO', '...F..F..F', '..F..F...F']); // (visual pass: wider wings, a long tail; Phoenix Apotheosis draws it larger, wiz.js)
export const PHOENIX_PAL = { F: '#ff5a1a', O: '#ff9a2a', Y: '#ffd04a', H: '#fff0b0', W: '#ffffff' };
// (visual pass, Roy 27.11 "higher jobs more impressive": the dragon drawn larger and in four tones, outlined, wings spread, horns, tail;
// the masks below are a left half and its centre column, mirrored once at load)
const DRAGON = mirror(['K.............', 'KK........H...', 'KWK.......HH..', 'KWWK.......KKK', '.KWWK.....KMMM', '.KWRWK....KMEM', '..KWRWK...KMMH', '..KWWRWKKKKMHH',
  '...KWWWRMMMMHH', '...KWWWKKMMMHH', '....KWK..KMMHH', '....KK...KMMMH', '.........KM.KM', '.........K...M', '.............M', '............TT']);
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
const dragonPal = (k, dark) => { const D = DRAKON[k] || DRAKON.red; return dark ? { K: '#2a1c44', W: '#3a2a5e', R: D.c, M: '#30224e', H: D.c, E: '#ffffff', T: D.c } : { K: shade(D.d, .8), W: D.c, R: D.hit, M: D.d, H: D.hit, E: '#ffffff', T: D.c }; };
const GUARD = ['....LLLLL....', '..LLGLLLGLL..', '.LLGGLLLGGLL.', 'LLGLLLGLLLGLL', '.LL.BBBBB.LL.', '...BBEBEBB...', '...BBBBBBB...', '..BB.BBB.BB..', '.BB..BBB..BB.', 'LB...BBB...BL', '.....BBB.....', '.....BBB.....', '....BB.BB....', '...BB...BB...', '..BBB...BBB..', '.RRR.....RRR.'];
const GUARD_PAL = { L: '#4aa03a', G: '#8ad85a', B: '#6a4a2a', E: '#d8ff9a', R: '#3a2a14' };
const DEMON = ['.H.....H.', '.HH...HH.', '..HDDDH..', '.DDEDEDD.', '.DDDDDDD.', '..DDMDD..', 'W.DDDDD.W', 'WWDDDDDWW', '.WWDDDWW.', '..D.D.D..', '..D...D..'];
const demonPal = (white) => (white ? { H: '#ffe9a0', D: '#f4f0ff', E: '#5ab8ff', M: '#c8c0e0', W: '#ffffff' } : { H: '#c8c0e0', D: '#160c22', E: '#ff4a8a', M: '#3a2050', W: '#3a2a5a' }); // (the black one's horns silver: vfx.js litPal lifts her dark toward the brightest colour, so grey, never pink)
// Eclipse Incarnate: the merged being, its light half and its night half (a template coloured by side once at load), and the
// eclipse behind it: a dark disc in a crown of gold light, turning
const MERGED_T = ['A...................A', 'AA.................AA', '.AA......CCC......AA.', '..AA....CXXXC....AA..', '...AA..CXEXEXC..AA...', '....AAACXXXXXCAAA....',
  '.....AAACXMXCAAA.....', 'AA....AXXXXXXXA....AA', '.AAA.AXXXXXXXXXA.AAA.', '..AAAXXXXXXXXXXXAAA..', '...AAXXXXXCXXXXXAA...', '....AXXXXXCXXXXXA....',
  '.....XXXXXCXXXXX.....', '.....XXXXXCXXXXX.....', '......XXXXCXXXX......', '......XXX.C.XXX......', '.....XXX..C..XXX.....', '....XXX...C...XXX....', '...XX.....C.....XX...'];
const MERGED = MERGED_T.map((r) => [...r].map((ch, i) => (ch === 'A' ? (i < 10 ? 'W' : 'D') : ch === 'X' ? (i < 10 ? 'L' : 'N') : ch === 'E' ? (i < 10 ? 'B' : 'R') : ch === 'M' ? 'C' : ch)).join(''));
const MERGED_PAL = { W: '#fff8e8', L: '#e8e4ff', D: '#3a4a7a', N: '#1e2a4a', C: '#ffd060', B: '#6ad0ff', R: '#ff4a8a' }; // (the night half navy: it stands out of the eclipse's violet)
const ECLIPSE = (() => { const n = 17, o = []; for (let y = 0; y < n; y++) { let r = ''; for (let x = 0; x < n; x++) { const d = Math.hypot(x - 8, y - 8);
  r += d < 5.4 ? 'D' : d < 6.3 ? 'R' : d < 7.6 ? 'C' : '.'; } o.push(r); } return o; })();
const ECLIPSE_PAL = { D: '#2e2050', R: '#fff4d0', C: '#ffc850' };
// a companion's sprite: the pool's, in the scene directly (not the kit's: a realm change or a teleport clears the kit, a companion
// lives on through it), turned to the camera each frame
function spriteOf(g, key, rows, pal, px) { const o = pv(key, rows, pal, { px }); o.userData.wizLook = true; g.scene?.add(o); return o; } // (wizLook: the tests count its draws)

export function installWiz(g, { S, toast } = {}) {
  if (g.sv4wiz) return g.sv4wiz;
  const H = () => g.hero, now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const owns = (id) => WIZ_ON && !!H()?.skills?.includes(id);
  const gained = (id) => (owns(id) ? g.sv4wa?.gained?.(id) || 0 : 0);
  const R = {
    emp: 0, cur: null, basic: 0, quiet: 0, shield: 0, transpose: 0, burden: 0, burdenParty: 0, burdenK: 1, stone: null, econ: 0, econK: 1, sunfire: 0, swift: 0,
    tree: null, trees: [], slows: [], gates: [], apo: null, inc: null, pets: { owl: null, fire: null, guardian: null, twins: null, twinW: null }, drakonCol: null,
    long: { eclipse: 0, muses: 0, loaded: false, asked: false }, stats: { basics: 0, emp: 0, resets: 0, burns: 0, petHits: 0, executes: 0, manaTaken: 0, stoned: 0, gates: 0, heals: 0 },
  };
  // ---------------------------------------------------------------- a blessing with a HUD timer (skillcore.js activeBuffs reads b.skill / b.dur)
  function timed(key, skill, bonus, dur, color, label = null) {
    bless(g, 'wiz:' + key, bonus, dur, color, label);
    const b = (g.skillFx?.buffs || []).find((x) => x.id === 'wiz:' + key); if (b) { b.skill = skill; b.dur = dur; }
  }
  const unbless = (key) => { const fx = g.skillFx, list = fx?.buffs; if (!list) return; const i = list.findIndex((b) => b.id === 'wiz:' + key); if (i >= 0) { list.splice(i, 1); tickBuffs(fx); } };
  // a cast refused before it did anything: its mana back, its cooldown cleared, a word over her
  function refuse(c, tx, cd = 0) {
    const h = H(), p = g.player; if (!h) return;
    h.cds[c.id] = cd; h.mp = Math.min(h.maxMp, h.mp + (c.s?.mana || 0)); g.syncHud?.(true); if (tx && p) g.floatAt?.(p.pos, t(tx), 'miss', 2.9); c.flags.refused = true;
  }

  // ---------------------------------------------------------------- her normal attack: the newest basic spell of her calling
  function basicId() {
    const h = H(), J = g.jobs; if (!WIZ_ON || !h || J?.active !== 'mage') return null;
    let best = null, bt = -1;
    for (const id of WIZ_BASIC) { const r = WRW.get(id); if (!h.skills.includes(id) || r.tier > (J.tier || 1) || (r.path && OLD_PATH[r.path] !== J.path)) continue; if (r.tier > bt) { bt = r.tier; best = id; } }
    return best;
  }
  const magicHand = () => (g.jobT1?.MEETS?.magic ? !!g.jobT1.MEETS.magic() : ['wand', 'staff'].includes(H()?.W?.family || H()?.W?.cat));
  const basicReady = () => { const id = basicId(); if (!id || !magicHand()) return null; const s = SKILLS[id], h = H(); return s && h.mp >= (s.mana || 0) && !g.jobs?.skillLock?.(id) ? id : null; };
  function fireBasic(id, tgt) {
    const p = g.player, h = H(), s = SKILLS[id]; if (!p || !h || p.dead || !g.skillCore) return false;
    const r = (s.cat?.range || WRW.get(id).e.range || 12) + 1;
    const e = alive(tgt) && flat(tgt.pos, p.pos) <= r ? tgt : g.nearestEnemy?.(p.pos, r) || null;
    if (e) p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    h.mp -= s.mana || 0; R.basic++; R.stats.basics++;
    try { castCatalog(g, id, e, false); } finally { R.basic--; }
    g.onSkillCast?.(id, e); g.syncHud?.();
    return true;
  }
  function hookBasic() {
    if (R.basicHooked || !g.playerHit) return; R.basicHooked = true;
    const ph0 = g.playerHit;
    g.playerHit = (p, combo, h, ev) => { if (p === g.player && !ev) { const id = basicReady(); if (id && fireBasic(id, p._shotTgt)) return true; } return ph0(p, combo, h, ev); }; // (ev: a swept melee contact: never a spell)
    const bis0 = g.basicIsSpell; g.basicIsSpell = () => !!basicReady() || !!bis0?.();
  }

  // ---------------------------------------------------------------- her blows: the core's strike and dot
  const isDamaging = (c) => !!((c.e?.hits || []).some((x) => x.beu > 0) || c.e?.dot || (c.e?.budget > 0));
  const elK = (el) => (el && !CLASSICAL.includes(el) && owns(WID.beyond) ? 1 + X('WIZ-D-02-06').perLevel * gained(WID.beyond) : 1);
  let coreOn = null;
  const EMB = { cast: null };
  function hookCore() {
    const core = g.skillCore; if (!core || coreOn === core) return; coreOn = core;
    const s0 = core.strike.bind(core), d0 = core.dot.bind(core);
    core.strike = (c, e, beu, o = {}) => {
      if (!WIZ_ON || R.quiet || !c) return s0(c, e, beu, o);
      const k = (c.wizEmp ? X('WIZ-S-01-08').mul : 1) * elK(o.el || c.e?.el);
      const prev = R.cur; R.cur = c; let r;
      try { r = s0(c, e, beu * k, o); } finally { R.cur = prev; }
      if (r && !c.wizPet && owns(WID.embers) && fireAlive() && alive(e)) embers(c, e);
      return r;
    };
    core.dot = (c, e, spec) => {
      if (!WIZ_ON || !c || !spec) return d0(c, e, spec);
      const k = (c.wizEmp ? X('WIZ-S-01-08').mul : 1) * elK(c.e?.el);
      return d0(c, e, k === 1 ? spec : { ...spec, beu: spec.beu * k });
    };
    // Spell Ascendant / Conclave Ascendant: the charge marks her next damaging cast (never a basic blow, a remote one); Aether
    // Economy gives back a fifth of a skill's mana the moment it is cast
    core.on((ev) => {
      if (ev.type !== 'windup' || ev.cast?.remote) return; const c = ev.cast, T = now(), h = H();
      if (R.basic) c.wizBasic = true;
      if (R.emp > T && !c.wizBasic && isDamaging(c)) { c.wizEmp = true; R.emp = 0; R.stats.emp++; unbless('emp'); }
      if (R.econ > T && h && !c.wizBasic && (c.s?.mana || 0) > 0) { h.mp = Math.min(h.maxMp, h.mp + c.s.mana * (1 - R.econK)); }
    });
  }
  // Living Embers: a burn on the foe her blow struck (one burn a foe, refreshed), the passive's own entry for its numbers
  function embers(c, e) {
    const id = WID.embers; if (!EMB.cast || EMB.cast.core !== g.skillCore) { EMB.cast = ghost(new Cast(g.skillCore, id, { pose: false })); EMB.cast.wizPet = true; }
    EMB.cast.k = c.k || EMB.cast.k; EMB.cast.hitsOn.clear(); R.quiet++;
    try { g.skillCore.dot(EMB.cast, e, X('WIZ-D-03-07').dot); R.stats.burns++; } finally { R.quiet--; }
  }
  // Critical Reprise: a critical blow of one of her casts makes it ready again, once a cast (never an ultimate, the long waits,
  // a companion's or a burn's)
  let itemsOn = null;
  function hookItems() {
    const it = g.items; if (!it || itemsOn === it || it._wizWrapped) return; itemsOn = it; it._wizWrapped = true;
    const post0 = it.post.bind(it);
    it.post = (e, amount, info) => {
      const r = post0(e, amount, info), c = R.cur, h = H();
      if (WIZ_ON && c && info?.crit && !c.wizPet && !c.wizReset && h && owns(WID.reprise) && !c.remote) {
        const s = SKILLS[c.id];
        if (s && !s.ult && !s.passive && c.id !== WID.incarnate && c.id !== WID.muses && c.id !== WID.apotheosis && (h.cds[c.id] || 0) > 0) { c.wizReset = true; h.cds[c.id] = 0; R.stats.resets++; g.floatAt?.(g.player.pos, t(WIZ_TX.reprise), 'exp', 2.9); g.syncHud?.(true); }
      }
      return r;
    };
  }

  // ---------------------------------------------------------------- her guard
  function hookHurt() {
    if (R.hurt) return; R.hurt = true;
    hurtMods(g).list.push({ until: Infinity, fn: (amount, from) => {
      if (!WIZ_ON || !(amount > 0)) return amount;
      const T = now(), h = H(), p = g.player; if (!h || !p) return amount;
      if (R.stone && R.stone.until > T) return 0; // (Stone Sanctuary: no damage)
      if (R.burden > T) amount *= X('WIZ-H-03-05').self;
      if (R.burdenParty > T) amount *= R.burdenK;
      const share = R.transpose > T ? X('WIZ-H-03-04').share : R.shield > T ? X('WIZ-S-01-07').share : 0;
      if (share > 0 && h.mp > 0) { const want = amount * share, take = Math.min(h.mp, want); h.mp -= take; amount -= take; R.stats.manaTaken += take; if (take > 0 && (R.manaFx = (R.manaFx || 0) + 1) % 3 === 1) mote(g, p.pos.x, p.pos.y + 1.2, p.pos.z, '#6ab8ff', .5, .25, 1, 1.4); }
      return amount;
    } });
  }

  // ---------------------------------------------------------------- the passives' one blessing entry (skillbook.js buffs -> Hero.temp)
  const entry = { id: 'wiz:passive', bonus: {}, until: Infinity, fade: 0 };
  let lastKey = '';
  function passives() {
    const h = H(), fx = g.skillFx, p = g.player; if (!h || !fx || !p) return;
    const list = fx.buffs || (fx.buffs = []), b = entry.bonus, T = now();
    let mp = 0, crit = 0, mpR = 0, hpR = 0;
    if (owns(WID.well)) mp = X('WIZ-S-01-03').mpPerLevel * gained(WID.well) / (1 + (statLayerOf(h).mp || 0)); // (exactly +50 a level)
    if (owns(WID.precision)) crit = X('WIZ-D-03-01').perLevel * gained(WID.precision);
    if (owns(WID.endless)) { // x5 of everything that regenerates her mana: four times more of it, counted once
      let other = h.equip?.bonus?.mpRegen || 0; for (const x of list) if (x !== entry && x.bonus?.mpRegen && x.until > T) other += x.bonus.mpRegen;
      const base = .5 * (1.1 + (h.level || 1) * .05 + other) + h.maxMp * MP_REGEN_PCT;
      mpR = (X('WIZ-H-04-04').k - 1) * base / .5;
    }
    // Tree of Renewal: +80% of the health she regenerates, while she stands near her tree (or a party member's)
    let near = null; for (const tr of R.trees) if (tr.until > T && flat(p.pos, tr) <= tr.r) { near = tr; break; }
    if (near) { let other = h.equip?.bonus?.hpRegen || 0; for (const x of list) if (x !== entry && x.bonus?.hpRegen && x.until > T) other += x.bonus.hpRegen; if (p.calmT > 6) other += h.maxHp * 54e-4; hpR = near.k * other; }
    const key = (mp | 0) + '|' + crit.toFixed(4) + '|' + mpR.toFixed(2) + '|' + hpR.toFixed(2);
    if (mp > 0) b.mp = mp; else delete b.mp;
    if (crit > 0) b.crit = crit; else delete b.crit;
    if (mpR > 0) b.mpRegen = mpR; else delete b.mpRegen;
    if (hpR > 0) b.hpRegen = hpR; else delete b.hpRegen;
    const need = mp > 0 || crit > 0 || mpR > 0 || hpR > 0, at = list.indexOf(entry); entry.until = Infinity;
    if (need && at < 0) list.push(entry); else if (!need && at >= 0) list.splice(at, 1);
    if (key !== lastKey || (need && at < 0)) { lastKey = key; tickBuffs(fx); }
  }

  // ================================================================================================ the companions
  const fireAlive = () => !!R.pets.fire && !R.pets.fire.st.dead;
  // a pet: { kind, obj, x, y, z, cd, G (the ghost its blows are dealt as), x (its numbers), st (its persist), mul, color }
  // o: { kind, key, rows, pal, px, x, G, dur, mul, el, color, hit, side }
  function petStart(slot, o) {
    const p = g.player; if (!p) return null;
    const old = R.pets[slot]; if (old) stop(old.st);
    const P = { kind: o.kind, obj: spriteOf(g, o.key, o.rows, o.pal, o.px), x: p.pos.x, y: p.pos.y + (o.x.hover || 2), z: p.pos.z, cd: .6, G: o.G, X: o.x, mul: o.mul || 1, el: o.el || null, color: o.color || '#ffffff', hit: o.hit || '#ffffff', side: o.side || 0, q: [], healT: 0, dur: o.dur };
    P.G.wizPet = true;
    P.st = persist(g, o.dur, (st, dt) => petStep(P, st, dt), () => { P.obj.removeFromParent(); if (R.pets[slot] === P) R.pets[slot] = null; });
    R.pets[slot] = P; return P;
  }
  const foeNear = (P, r, at, not = null) => { let best = null, bd = r; for (const e of g.enemies || []) { if (!alive(e) || e.peaceful || e === not) continue; const d = flat(e.pos, at) - hitR(e); if (d < bd) { bd = d; best = e; } } return best; };
  function petBlow(P, e, beu) {
    if (!alive(e)) return false; P.G.hitsOn.clear(); P.G.done = false;
    const r = g.skillCore?.strike(P.G, e, beu, { phase: 'pet', from: P, knock: .15, el: P.el || undefined }); R.stats.petHits++;
    const y = e.pos.y + (e.T?.height || 1.8) * .55;
    glowBeam(P.G, { x: P.x, y: P.y, z: P.z }, { x: e.pos.x, y, z: e.pos.z }, { w: P.kind === 'guardian' ? .5 : P.dragon ? .75 : .3, color: P.color, life: P.dragon ? .24 : .16, light: false, sparks: false, raw: true });
    glowDot(g, { x: e.pos.x, y, z: e.pos.z }, { color: P.hit, size: P.dragon ? 1.7 : 1.1, life: .2, flare: true });
    if (P.dragon) { glowBurst(P.G, { x: e.pos.x, y, z: e.pos.z }, { color: P.color, size: 1.4, r: 1.6, n: 10, light: false, smoke: false }); // (the dragon's breath: a cone of motes, then its burst)
      for (let k = 0; k < 8; k++) { const f = k / 8; mote(g, P.x + (e.pos.x - P.x) * f, P.y + (y - P.y) * f, P.z + (e.pos.z - P.z) * f, k % 2 ? P.color : P.hit, .4 + f * .5, .3, 1, 1.4, (Math.random() - .5) * 2, Math.random() * 1.5, (Math.random() - .5) * 2); } }
    else if (P.kind === 'fire') for (let k = 0; k < 5; k++) mote(g, e.pos.x, y, e.pos.z, k % 2 ? '#ffd04a' : P.color, .45, .35, 2, 1.4, (Math.random() - .5) * 5, 1 + Math.random() * 3, (Math.random() - .5) * 5, .08);
    return r;
  }
  function petStep(P, st, dt) {
    const p = g.player, X0 = P.X, T = now(); if (!p) return false;
    const inc = R.inc && R.inc.until > T && P.kind === 'twin';
    let speedK = 1;
    if (P.kind === 'guardian' && R.swift > T) speedK = X('WIZ-H-03-07').speed;
    // where it flies: round her (the owl and the fire ones), beside her on the ground (the guardian), at her shoulders (the twins)
    let tx, ty, tz;
    if (P.kind === 'guardian') { const a = (p.facing || 0) + PI * .62; tx = p.pos.x + Math.sin(a) * 2.2; tz = p.pos.z + Math.cos(a) * 2.2; ty = gy(g, tx, tz, p.pos.y); }
    else if (P.kind === 'twin') { const a = (p.facing || 0) + P.side * PI * .5; tx = p.pos.x + Math.sin(a) * 1.1; tz = p.pos.z + Math.cos(a) * 1.1; ty = p.pos.y + X0.hover + Math.sin(st.t * 2.4 + P.side) * .15; }
    else { const w = P.kind === 'owl' ? 1.6 : 1.1, rr = P.kind === 'owl' ? 1.4 : 2.2; tx = p.pos.x + Math.sin(st.t * w) * rr; tz = p.pos.z + Math.cos(st.t * w) * rr; ty = p.pos.y + X0.hover + Math.sin(st.t * 2) * .2; }
    if (P.lunge && alive(P.lunge)) { tx = P.lunge.pos.x; tz = P.lunge.pos.z; ty = P.lunge.pos.y + 1.2; }
    const dx = tx - P.x, dy = ty - P.y, dz = tz - P.z, d = Math.hypot(dx, dy, dz);
    if (d > 30) { P.x = tx; P.y = ty; P.z = tz; } else if (d > .01) { const s = Math.min(d, (X0.speed || 10) * speedK * dt); P.x += dx / d * s; P.y += dy / d * s; P.z += dz / d * s; }
    const o = P.obj; if (!o.parent) g.scene?.add(o); // (a teleport cleared the kit: the companion stays)
    o.visible = !inc; o.position.set(P.x, P.y, P.z); const cam = g.skillFx?.camera; if (cam?.quaternion) o.quaternion.copy(cam.quaternion);
    if (P.kind === 'fire') { const w = Math.sin(st.t * (P.dragon ? 5 : 8)); o.scale.set(1 + w * .05, 1 - Math.abs(w) * .16, 1); } else o.scale.setScalar(P.kind === 'guardian' ? 1 : 1 + Math.sin(st.t * 9) * .05);
    fade(o, Math.min(1, st.t / .4) * Math.min(1, (st.life - st.t) / .6));
    if (P.kind === 'fire' && (st.b = (st.b || 0) + dt) > (P.dragon ? .04 : .05)) { st.b = 0; const s0 = P.dragon ? 2.4 : 1.1; // (its trail: embers, the dragon's a wider aura; the Eclipse Drakon's night motes in its colour)
      mote(g, P.x + (Math.random() - .5) * s0, P.y - .3 + (Math.random() - .5) * s0 * .5, P.z + (Math.random() - .5) * s0, (st.e = (st.e || 0) + 1) % 3 ? P.color : P.hit, P.dragon ? .5 : .38, .45, 1, 1.3, 0, -.8, 0);
      if (P.dark && st.e % 2) mote(g, P.x + (Math.random() - .5) * 3, P.y + (Math.random() - .5) * 1.5, P.z + (Math.random() - .5) * 3, '#3a2a5e', .6, .6, 2, .7, 0, .5, 0); }
    if (inc) return true;
    // the queued ticks (Triple Sunfire's three)
    for (let i = P.q.length - 1; i >= 0; i--) { const q = P.q[i]; if ((q.t -= dt) > 0) continue; P.q.splice(i, 1); petBlow(P, q.e, q.beu); }
    // the white twin heals her
    if (P.kind === 'twin' && P.side > 0) { if ((P.healT += dt) >= X0.healEvery) { P.healT = 0; const h = H(); if (h && !p.dead && h.hp < h.maxHp) { const add = h.maxHp * X0.heal; h.hp = Math.min(h.maxHp, h.hp + add); g.floatAt?.(p.pos, Math.max(1, Math.round(add)), 'heal', 2.2); R.stats.heals++; glowDot(g, { x: P.x, y: P.y, z: P.z }, { color: '#fff8e0', size: .9, life: .3 }); } } return true; }
    if ((P.cd -= dt * speedK) > 0) { if (P.cd < X0.every - .25) P.lunge = null; return true; }
    const at = P.kind === 'guardian' ? p.pos : p.pos, r = P.kind === 'guardian' ? X0.guard : X0.seek;
    const e = foeNear(P, r, at); if (!e) { P.cd = .25; return true; }
    P.cd = X0.every; P.lunge = P.kind === 'guardian' ? e : null;
    const beu = X0.beu * P.mul, two = P.kind === 'fire' && owns(WID.prey), e2 = two ? foeNear(P, r, at, e) : null;
    for (const f of e2 ? [e, e2] : [e]) {
      if (P.kind === 'fire' && R.sunfire > T) { const k = X('WIZ-D-03-06').tickK; petBlow(P, f, beu * k); P.q.push({ t: .12, e: f, beu: beu * k }, { t: .24, e: f, beu: beu * k }); }
      else petBlow(P, f, beu);
    }
    if (P.kind === 'owl') play('wiz_owl', .35); else if (P.kind === 'fire') play('wiz_phoenix', .35); else if (P.kind === 'guardian') play('wiz_wood', .5);
    return true;
  }
  // the ghost a companion's blows are dealt as: its cast's, or (a passive) its own skill's
  const ghostOf = (id, c = null) => { const G = ghost(c || new Cast(g.skillCore, id, { pose: false })); G.wizPet = true; return G; };
  function summonOwl(c) { const x = X('WIZ-S-01-04'); return petStart('owl', { kind: 'owl', key: 'wiz_owl', rows: OWL, pal: OWL_PAL, px: .06, x, G: ghostOf(c.id, c), dur: x.dur, el: 'light', color: '#ffe9b0', hit: '#fff8e0' }); }
  function summonPhoenix(c) { const x = X('WIZ-D-03-05'); return petStart('fire', { kind: 'fire', key: 'wiz_phoenix', rows: PHOENIX, pal: PHOENIX_PAL, px: .13, x, G: ghostOf(c.id, c), dur: x.dur, el: 'fire', color: '#ff8a2a', hit: '#ffe0a0' }); }
  function summonDragon(c, dark) {
    const x = X('WIZ-D-05-01'), col = R.drakonCol || 'red', D = DRAKON[col] || DRAKON.red, ex = X('WIZ-D-05-02');
    const P = petStart('fire', { kind: 'fire', key: 'wiz_dragon_' + col + (dark ? '_dark' : ''), rows: DRAGON, pal: dragonPal(col, dark), px: .17, x, G: ghostOf(c.id, c), dur: dark ? ex.dur : x.dur, mul: dark ? ex.mul : 1, el: D.el, color: dark ? '#8a5aff' : D.c, hit: D.hit });
    if (P) { P.dragon = true; P.dark = !!dark; P.colorKey = col; }
    return P;
  }
  function summonGuardian(c) { const x = X('WIZ-H-03-06'); return petStart('guardian', { kind: 'guardian', key: 'wiz_guardian', rows: GUARD, pal: GUARD_PAL, px: .34, x: { ...x, hover: 0 }, G: ghostOf(c.id, c), dur: x.dur, el: 'earth', color: '#8ad85a', hit: '#e0ffb0' }); }
  // the twins (a passive): they come by themselves while the skill is hers; the black one attacks, the white one heals her
  function twins() {
    const p = g.player; if (!p || p.dead || !owns(WID.twins) || !g.skillCore) return;
    const T = R.pets.twins; if (T && !T.st.dead) return;
    const x = X('WIZ-H-05-01'), G = ghostOf(WID.twins);
    const black = petStart('twins', { kind: 'twin', key: 'wiz_demon_b', rows: DEMON, pal: demonPal(false), px: .07, x, G, dur: 1e9, el: 'void', color: '#8a5aff', hit: '#ff8ad0', side: -1 });
    const white = petStart('twinW', { kind: 'twin', key: 'wiz_demon_w', rows: DEMON, pal: demonPal(true), px: .07, x, G: ghostOf(WID.twins), dur: 1e9, el: 'light', color: '#fff8e0', hit: '#ffffff', side: 1 });
    if (black) black.mate = white;
  }

  // ---------------------------------------------------------------- Eclipse Incarnate: the merged being, a beam every 2 s on every monster of her world
  function incarnate(c) {
    const x = X('WIZ-H-05-02'), p = g.player, G = ghostOf(c.id, c);
    if (R.inc) stop(R.inc.st);
    const obj = spriteOf(g, 'wiz_merged', MERGED, MERGED_PAL, .2), disc = pv('wiz_eclipse', ECLIPSE, ECLIPSE_PAL, { px: .3, order: 7, opacity: .85 }); disc.userData.wizLook = true; g.scene?.add(disc);
    const I = { until: now() + x.dur, obj, G, list: null, i: 0, next: .8, x: p.pos.x, y: p.pos.y + 4, z: p.pos.z, beams: 0 };
    I.st = persist(g, x.dur, (st, dt) => {
      const q = g.player; I.x += (q.pos.x - I.x) * Math.min(1, dt * 3); I.z += (q.pos.z - I.z) * Math.min(1, dt * 3); I.y = q.pos.y + 4.2 + Math.sin(st.t * 1.5) * .25;
      if (!obj.parent) g.scene?.add(obj);
      if (!disc.parent) g.scene?.add(disc);
      const cam = g.skillFx?.camera, k = Math.min(1, st.t / .6) * Math.min(1, (st.life - st.t) / .8), fl = (I.fl = Math.max(0, (I.fl || 0) - dt * 2.5));
      obj.position.set(I.x, I.y, I.z); if (cam?.quaternion) obj.quaternion.copy(cam.quaternion); fade(obj, k); obj.scale.setScalar(Math.max(.02, Math.min(1, st.t / .5)) * (1 + fl * .08));
      disc.position.set(I.x, I.y + 1.3, I.z); if (cam?.quaternion) disc.quaternion.copy(cam.quaternion); disc.rotateZ(st.t * .35); fade(disc, k * (.75 + fl * .25)); disc.scale.setScalar(Math.max(.02, Math.min(1, st.t / .7)) * (1 + fl * .18));
      if ((st.m = (st.m || 0) + dt) > .05) { st.m = 0; const a = Math.random() * TAU, r = 3 + Math.random(), w = Math.random() < .5; mote(g, I.x + Math.cos(a) * r, I.y + .6 + Math.sin(a) * r, I.z, w ? '#fff8e0' : '#ffc850', .45, .5, 1, 1.4, -Math.cos(a) * 1.5, -Math.sin(a) * 1.5, 0); // (the corona's motes falling in, and night below)
        if (w) mote(g, I.x + (Math.random() - .5) * 3, I.y - 2.2, I.z + (Math.random() - .5) * 3, '#3a2a5e', .7, .7, 2, .6, 0, -1, 0); }
      if ((I.next -= dt) <= 0) { I.next = x.every; I.list = (g.enemies || []).slice(); I.i = 0; I.beams = 0; I.fl = 1; play('wiz_void', .5); glowRing(g, q.pos, { color: '#fff8e0', r: 10, life: .6, w: .06 }); glowRing(g, q.pos, { color: '#8a5aff', r: 7, r0: 1, life: .5, w: .1, delay: .08 }); glowDot(g, { x: I.x, y: I.y + .6, z: I.z }, { color: '#fff4d0', size: 3.2, life: .3, flare: true }); }
      if (I.list) { // (a pulse is dealt 12 monsters a frame)
        let n = 0;
        while (I.i < I.list.length && n < x.chunk) {
          const e = I.list[I.i++]; if (!alive(e) || e.peaceful) continue; n++;
          if (isBoss(e)) { G.hitsOn.clear(); g.skillCore?.strike(G, e, x.bossBeu, { phase: 'beam', from: I, knock: 0 }); }
          else { e.damage(e.hp * 12 + 10, q.pos.clone(), { skill: true, knock: 0, el: 'light', sid: c.id }); R.stats.executes++; }
          const y = e.pos.y + (e.T?.height || 1.8) * .55;
          if (I.beams < 6 && flat(e.pos, q.pos) < 40) { I.beams++; glowBeam(G, { x: I.x, y: I.y + .6, z: I.z }, { x: e.pos.x, y, z: e.pos.z }, { w: .7, color: I.beams % 2 ? '#fff8e0' : '#ffd060', life: .34, light: false, sparks: false, raw: true });
            glowRing(g, e.pos, { color: '#fff4d0', r: 1.6, life: .35, w: .14 }); for (let k2 = 0; k2 < 6; k2++) mote(g, e.pos.x, e.pos.y + k2 * .5, e.pos.z, k2 % 2 ? '#fff8e0' : '#8a5aff', .5, .4, 1, 1.4, 0, 2, 0); }
          else if (flat(e.pos, q.pos) < 60) glowDot(g, { x: e.pos.x, y, z: e.pos.z }, { color: '#fff8e0', size: 1.4, life: .3, flare: true });
        }
        if (I.i >= I.list.length) I.list = null;
      }
    }, () => { obj.removeFromParent(); disc.removeFromParent(); if (R.inc === I) R.inc = null; });
    R.inc = I; return I;
  }

  // ---------------------------------------------------------------- zones and gates (hers or a party member's)
  // a slow zone (Hourglass of Stillness): she is slowed while inside (the monsters by the cast itself)
  function slowZone(z) { R.slows.push(z); }
  // the Waygate: two gates; stepping into one takes her to the other (both kept until their time ends)
  function gatePair(G0) {
    const A = { x: G0.ax, z: G0.az }, B = { x: G0.bx, z: G0.bz }, r = X('WIZ-H-03-03').r;
    const ga = { A, B, until: now() + G0.dur, r, inside: true, objA: null, objB: null };
    R.gates.push(ga);
    const step = (st, dt) => {
      const p = g.player; if (!p) return false;
      if ((st.m = (st.m || 0) + dt) > .06) { st.m = 0; for (const P of [A, B]) { const a = Math.random() * TAU; if (flat(P, p.pos) < 60) mote(g, P.x + Math.sin(a) * r, gy(g, P.x, P.z, p.pos.y) + .2 + Math.random() * 2.2, P.z + Math.cos(a) * r, Math.random() < .5 ? '#ffe9a0' : '#8ad0ff', .35, .5, 1, 1.4, 0, .6, 0); } }
      if ((st.r = (st.r || 0) + dt) > .5) { st.r = 0; for (const P of [A, B]) if (flat(P, p.pos) < 60) glowRing(g, { x: P.x, y: gy(g, P.x, P.z, p.pos.y), z: P.z }, { color: '#ffe9a0', r: r * 1.2, r0: r, life: .5, w: .12 }); }
      const dA = flat(p.pos, A), dB = flat(p.pos, B), inA = dA < r, inB = dB < r;
      if (!inA && !inB) ga.inside = false;
      else if (!ga.inside && !p.dead && !g.cutscene && !g.world?.realm) { ga.inside = true; const to = inA ? B : A; R.stats.gates++; play('wiz_gate', .8); g.teleport?.(to.x + 1.6, to.z + .4); }
      return true;
    };
    ga.st = persist(g, G0.dur, step, () => { const i = R.gates.indexOf(ga); if (i >= 0) R.gates.splice(i, 1); });
    return ga;
  }
  // the nearest city or town (its open square) and whether she stands in one already
  function nearestTown(x, z) { let best = null, bd = Infinity; for (const S0 of g.poiTowns || []) { if (S0.cx == null) continue; const d = Math.hypot(x - S0.cx, z - S0.cz); if (d < bd) { bd = d; best = S0; } } return best ? { x: best.cx, z: best.cz, d: bd, r: Math.max(best.Rw || 0, best.r || 0, 40) } : null; }

  // ---------------------------------------------------------------- the EXP boon (one at a time, the stronger stays: ../wa/runtime.js's rule)
  function expBoon(share, dur, quiet = false) {
    const fx = g.skillFx; if (!fx || !H()) return false;
    const cur = (fx.buffs || []).find((b) => b.id === 'wa:exp' && b.until > now());
    if (cur && cur.bonus.exp > share) { if (!quiet) g.floatAt?.(g.player.pos, t(WIZ_TX.expKept), 'miss', 2.9); return false; }
    bless(g, 'wa:exp', { exp: share }, dur, '#ffe070', quiet ? null : 'EXP x' + (1 + share));
    const b = (fx.buffs || []).find((x) => x.id === 'wa:exp'); if (b) { b.skill = WID.muses; b.dur = dur; }
    return true;
  }
  // Aegis of the Fellowship: 20% of her own defense, for its time
  function aegis(k, dur) { const h = H(); if (!h) return; const base = Math.max(0, (h.stats.guard || 0) - (h.temp?.guard || 0)); timed('aegis', WID.aegis, { guard: k * base }, dur, '#ffe08a', null); }
  // a charge (Spell Ascendant / Conclave Ascendant): one at a time, never two
  function charge(hold, quiet = false) { const T = now(); if (R.emp > T) { if (!quiet) g.floatAt?.(g.player.pos, t(WIZ_TX.empKept), 'miss', 2.9); return false; } R.emp = T + hold; timed('emp', WID.ascend, {}, hold, '#b88aff', quiet ? null : t(WIZ_TX.emp)); return true; }
  // a party member's blessing (partybuff.js apply: m.wiz); every number is clamped to the skill's own
  function partyApply(m) {
    const w = m.wiz || {}, T = now(), p = g.player; if (!H() || !p) return false;
    const dur = (v, max) => Math.max(.5, Math.min(max, +v || 0));
    if (w.emp) return charge(dur(w.emp, X('WIZ-D-02-03').hold));
    if (w.aegis) { aegis(Math.min(X('WIZ-H-02-06').guard, +w.aegis), dur(m.dur, X('WIZ-H-02-06').dur)); return true; }
    if (w.econ) { R.econ = T + dur(m.dur, X('WIZ-H-02-07').dur); R.econK = Math.max(X('WIZ-H-02-07').mana, +w.econ); timed('econ', WID.economy, {}, R.econ - T, '#6ab8ff', null); return true; }
    if (w.burden) { R.burdenParty = T + dur(m.dur, X('WIZ-H-03-05').dur); R.burdenK = Math.max(X('WIZ-H-03-05').party, +w.burden); timed('burden', WID.burden, {}, R.burdenParty - T, '#c8a070', null); return true; }
    if (w.exp) return expBoon(Math.min(X('WIZ-H-04-02').exp, +w.exp), dur(m.dur, X('WIZ-H-04-02').dur));
    if (w.slow) { slowZone({ x: +w.slow.x, z: +w.slow.z, r: Math.min(X('WIZ-S-01-06').r, +w.slow.r), until: T + dur(m.dur, X('WIZ-S-01-06').dur) }); return true; }
    if (w.tree) { R.trees.push({ x: +w.tree.x, z: +w.tree.z, r: Math.min(X('WIZ-H-03-02').r, +w.tree.r), until: T + dur(m.dur, X('WIZ-H-03-02').dur), k: X('WIZ-H-03-02').regen }); return true; }
    if (w.gate && !g.world?.realm) { // (a gate from a member near her, to a real town square: never a teleport to anywhere a message names)
      const tw = nearestTown(+w.gate.bx, +w.gate.bz); if (!tw || tw.d > 4 || !(flat(p.pos, { x: +w.gate.ax, z: +w.gate.az }) < 40)) return false;
      gatePair({ ax: +w.gate.ax, az: +w.gate.az, bx: +w.gate.bx, bz: +w.gate.bz, dur: dur(m.dur, X('WIZ-H-03-03').dur) }); return true; }
    return false;
  }

  // ---------------------------------------------------------------- the long waits: the server's
  async function loadLong() {
    const s = S?.(); if (!s?.call) return false;
    const r = await s.call('skills_wiz_state', {}); if (!r?.ok) return false;
    const h = H(), ri = r.r?.ready_in || {};
    for (const [k, id] of Object.entries(LONG)) { const left = Math.max(0, +ri[k] || 0); R.long[k] = Date.now() + left * 1000; if (h && left > 0) h.cds[id] = Math.max(h.cds[id] || 0, left); }
    R.long.loaded = true; if (owns(WID.drakon) && !R.drakonCol) rollDrakon().catch(() => null);
    return true;
  }
  // a long wait's use: refused here when the page knows it is not up; the server's word decides (refused there: undone)
  function longUse(key, undo) {
    const id = LONG[key], h = H();
    if (Date.now() < R.long[key]) return false;
    R.long[key] = Date.now() + (SKILLS[id]?.cd || 0) * 1000;
    const s = S?.(); if (!s?.call) return true;
    s.call('skills_wiz_use', { p_key: key }).then((r) => {
      if (r?.ok) { R.long[key] = Date.now() + (+r.r?.ready_in || 0) * 1000; return; }
      if (r && r.code === 'WIZ_COOLDOWN') { const left = +r.r?.ready_in || SKILLS[id]?.cd || 0; R.long[key] = Date.now() + left * 1000; if (h) h.cds[id] = left; undo?.(); toast?.(t(WIZ_TX.waiting), 3000); }
    }).catch(() => {});
    return true;
  }
  const longLeft = (key) => Math.max(0, (R.long[key] - Date.now()) / 1000);
  // the Drakon's colour: the server rolls it once (skills_wa_form 'drakon'); until it answers, the last one known
  async function rollDrakon() {
    const r = await g.sv4wa?.form_?.('drakon'); if (r?.color && DRAKON[r.color]) { R.drakonCol = r.color; if (!r.revealed) g.sv4wa.form_('drakon', true); }
    return R.drakonCol;
  }
  // the dragon now: with its colour known at once, else when the server has answered (its first cast; offline: red)
  function dragon(c, dark) { if (R.drakonCol) { summonDragon(c, dark); return; } rollDrakon().catch(() => null).then(() => { R.drakonCol ||= 'red'; summonDragon(c, dark); }); }

  // ---------------------------------------------------------------- the one updater (after the live list, stepped by ../wa/runtime.js)
  let acc = 1;
  g.updaters?.push({ fn: (dt) => {
    if (!WIZ_ON) return;
    const p = g.player, T = now(), h = H();
    // Stone Sanctuary: her figure 30% larger, stone motes; health and mana come back evenly; any action ends it
    const Sx = R.stone;
    if (Sx) {
      const act = !p || p.dead || p.atk >= 0 || p.roll >= 0 || (p.skillT >= 0 && p.skillId !== WID.sanctuary) || flat(p.pos, Sx) > .35;
      if (act || Sx.until <= T) sanctEnd();
      else if (h) { const k = Math.min(dt, Sx.until - T) / Sx.dur; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * Sx.hp * k); h.mp = Math.min(h.maxMp, h.mp + h.maxMp * Sx.mp * k);
        if ((Sx.m += dt) > .05) { Sx.m = 0; Sx.a = (Sx.a || 0) + .55; // (a ring of stone shards turning round her at three heights, a glint on each, and dust: motes)
          for (let k = 0; k < 6; k++) { const a = Sx.a * (k % 2 ? -1 : 1) + k * TAU / 6, r = 1.35 - (k % 3) * .2; mote(g, p.pos.x + Math.sin(a) * r, p.pos.y + .5 + (k % 3) * .85, p.pos.z + Math.cos(a) * r, k % 3 === 1 ? '#f0e4c8' : '#b8b0a0', .7, .3, 3, 1.2, 0, 0, 0, .12); }
          if (Math.random() < .3) mote(g, p.pos.x + (Math.random() - .5), p.pos.y + .1, p.pos.z + (Math.random() - .5), '#c8c0b0', .7, .8, 2, .6, 0, .4, 0); } }
    }
    // the slow zones she stands in
    if (p && R.slows.length) { for (let i = R.slows.length - 1; i >= 0; i--) { const z = R.slows[i]; if (z.until <= T) { R.slows.splice(i, 1); continue; } if (flat(p.pos, z) <= z.r) p.slowBy?.(X('WIZ-S-01-06').slow, .3, '#d8c8ff'); } }
    if ((acc += dt) < .25) return; acc = 0;
    hookBasic(); hookCore(); hookItems(); hookHurt(); passives(); twins();
    for (let i = R.trees.length - 1; i >= 0; i--) if (R.trees[i].until <= T) R.trees.splice(i, 1);
    // Phoenix Apotheosis: 20 s after the first of the three, the wait starts
    if (R.apo && h && T > R.apo.until) { h.cds[WID.apotheosis] = Math.max(h.cds[WID.apotheosis] || 0, SKILLS[WID.apotheosis]?.cd || 120); R.apo = null; }
    if (!R.long.loaded && !R.long.asked && h && S?.()?.call) { R.long.asked = true; loadLong(); }
  } });
  function sanct(dur, x) {
    const p = g.player; if (!p) return;
    sanctEnd(); R.stats.stoned++;
    R.stone = { x: p.pos.x, z: p.pos.z, until: now() + dur, dur, hp: x.hp, mp: x.mp, m: 0, k: x.scale };
    if (p.rig?.root) p.rig.root.scale.multiplyScalar(x.scale); // (multiplied, never overwritten; undone the same way)
    timed('sanct', WID.sanctuary, {}, dur, '#b8b0a0', t(WIZ_TX.stone));
  }
  function sanctEnd() { const Sx = R.stone; if (!Sx) return; R.stone = null; const p = g.player; if (p?.rig?.root) p.rig.root.scale.multiplyScalar(1 / Sx.k); unbless('sanct'); }
  const endAll = () => { R.emp = 0; R.shield = 0; R.transpose = 0; R.burden = 0; R.burdenParty = 0; R.econ = 0; R.sunfire = 0; R.swift = 0; R.slows.length = 0; R.trees.length = 0; sanctEnd(); for (const k of Object.keys(R.pets)) if (R.pets[k]) stop(R.pets[k].st); if (R.inc) stop(R.inc.st); for (const ga of [...R.gates]) stop(ga.st); };
  Object.assign(R, { owns, gained, timed, unbless, refuse, basicId, basicReady, fireBasic, charge, aegis, expBoon, partyApply, slowZone, gatePair, nearestTown, sanct, sanctEnd, summonOwl, summonPhoenix, summonDragon, summonGuardian, twins, incarnate, fireAlive, longUse, longLeft, loadLong, rollDrakon, dragon, passives, endAll, hookCore, hookItems, hookHurt, hookBasic });
  return (g.sv4wiz = R);
}

// ---------------------------------------------------------------- the dev start's stand-in (jobsdev.js): the same RPCs on the page's row
// (first in the list: the warrior's stand-in refuses a form it does not know, the Drakon's 'drakon')
DEV_RPC.unshift((name, a, { row, err }) => {
  const left = (key) => { const id = LONG[key], cd = WRW.get(id).cdFixed; return Math.max(0, Math.ceil((((row.wizLong || {})[key] || 0) + cd * 1000 - Date.now()) / 1000)); };
  if (name === 'skills_wiz_state') return { ready_in: { eclipse: left('eclipse'), muses: left('muses') } };
  if (name === 'skills_wiz_use') {
    const id = LONG[a.p_key]; if (!id) throw err('BAD_KEY');
    if (!(row.learnt || []).includes(id)) throw err('NOT_LEARNT');
    if (left(a.p_key) > 0) throw err('WIZ_COOLDOWN');
    (row.wizLong ||= {})[a.p_key] = Date.now(); return { key: a.p_key, ready_in: WRW.get(id).cdFixed };
  }
  if (name === 'skills_wa_form' && a.p_form === 'drakon') {
    const id = WIZ_ID_OF['WIZ-D-05-01'];
    if (!(row.learnt || []).includes(id)) throw err('NOT_LEARNT');
    const f = (row.waForms ||= {}), colors = WRW.get(id).x.colors;
    if (!f.drakon) f.drakon = { color: colors[Math.floor(Math.random() * colors.length)], revealed: false };
    const was = f.drakon.revealed; if (a.p_done) f.drakon.revealed = true;
    return { form: 'drakon', color: f.drakon.color, revealed: was };
  }
  return undefined;
});
