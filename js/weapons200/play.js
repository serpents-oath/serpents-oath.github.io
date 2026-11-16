// WEAPONS 200, phase 2 (Roy 16.11; the coordinator's decisions 16.11): how the 200-item catalog's holds PLAY, only with ?weapons200=1
// (online.js). Every piece here acts only while one of its items is in her hands; today's items play exactly as before.
//   moves     'dual2h' (a two-hander in each hand, from 180: the pair's alternating cuts, wider and lower, at the two-hander's pace;
//             models.js plays them as 'dual', new poses KEYS.dual[10..13]); 'crossbow' (a WPN crossbow with arrows: each shot cranks
//             the string back first, the hands low at the stock, then aims; the charged shot a burst of three bolts, the same total
//             as the greatbow's one, the cadence the greatbow's, so the damage is the greatbow's rule; models.js plays it as
//             'greatbow', new pose KEYS.greatbow[5])
//   arrows    its 8 grades are ONE pool for bow and crossbow, counted: 1 a shot (jobarms.js fire -> g.onArrowShot), a stack of 500;
//             at 0 the arrows come off (the bow then plays its weak close blow, as today with none); hero.w200arrows {base: n} rides
//             the world save, and the server lets a count only fall (migration 20261219100000_weapons200_arrows.sql). Today's arrows
//             are never counted
//   block     a WPN shield sometimes stops a blow she is not guarding (rules.js SHIELD.blockChance: .025 + .0002 L, x rarity, at
//             most 12%), the same stop as her guard; today's active guard is unchanged
//   orb/book  the orb circles her hand, the book's pages turn by themselves (named nodes of kit.js orbOff / bookOff, moved in place:
//             one small walk when the off hand changes, none per frame, no allocation; their pivots become bones of her merged rig)
import { STYLE, buildStyle, Player } from '../entities.js';
import { POSES } from '../models.js';
import { STYLE_T, TEMPO_FIT, catOf, parseId, EQUIP_TEXT } from '../catalog.js';
import { Hero } from '../rpg.js';
import { t } from '../i18n.js';
import { BY_ID } from './data.js';
import { ARROW, SHIELD } from './rules.js';
import { isW } from './hands.js';

const L3 = (he, en, es) => ({ he, en, es });
export const PLAY_TEXT = {
  w200NoArrows: L3('נגמרו החצים.', 'Out of arrows.', 'Sin flechas.'),
  w200ArrowsEmpty: L3('אין חצים בצרור הזה.', 'This quiver is empty.', 'Este carcaj está vacío.'),
};
const hit = (at, m, x = {}) => [at, m, x];
export const rowOf = (id) => { const P = parseId(id); return P?.def?.w200 ? BY_ID.get(P.def.spec) || null : null; };
const isArrowW = (id) => isW(id) && catOf(id) === 'arrows';
const isCrossbow = (id) => rowOf(id)?.cat === 'crossbow';

// ------------------------------------------------------------------ the moves (once: the styles and the poses join today's tables)
let movesDone = false;
export function addMoves() {
  if (movesDone) return; movesDone = true;
  const { KEYS, DRAW, keyVary } = POSES;
  // two two-handers: the pair's four cuts, the hands lower and the arcs wider (heavier blades), at the two-hander's pace
  for (let i = 0; i < 4; i++) KEYS.dual[10 + i] = keyVary(KEYS.dual[4 + i], { hy: -.06, dy: .12, y: 1.25 });
  if (!STYLE.dual2h && STYLE_T.dual2h) {
    const s = { block: .5, step: .4, arc: 1.5, anim: 'dual', hit0: .42 * .42, x: { heavy: true }, sfx0: 'heavy_swing', loop: [{ pose: 10, hand: 'R' }, { pose: 11, hand: 'L' }, { pose: 12, hand: 'R' }, { pose: 13, hand: 'L' }],
      heavy: { dur: .62, h: [hit(.5, 1, { arc: 1.8, slam: 2.2 })], sfx: 'heavy_swing', pose: 3, ss: 3, step: .5 } };
    buildStyle('dual2h', s); STYLE.dual2h = s;
  }
  // a crossbow: the greatbow's cadence and power (STYLE_T / TEMPO_FIT copied), each shot cranked first (pose 5: the hands drop to
  // the stock, then rise to aim; the bolt leaves at the greatbow's own fraction), the charged shot a burst of three
  if (KEYS.greatbow && STYLE.greatbow && !STYLE.crossbow) {
    KEYS.greatbow[5] = keyVary(KEYS.greatbow[0], { hy: -.14, dy: -.3 });
    DRAW.greatbow[5] = DRAW.greatbow[0];
    STYLE_T.crossbow = STYLE_T.greatbow; TEMPO_FIT.crossbow = TEMPO_FIT.greatbow;
    const G = STYLE.greatbow;
    const s = { block: G.block, step: 0, arc: G.arc, ranged: true, drawHold: true, anim: 'greatbow', hit0: G.hit0, x: { shot: 1, heavy: true }, sfx0: 'bow_draw', loop: [{ pose: 5 }, { pose: 5 }, { pose: 5, x: { pierce: 4 } }, { pose: 5 }],
      heavy: { dur: .6, h: [hit(.1, .34, { shot: 1, pierce: 4, heavy: true }), hit(.22, .33, { shot: 1, heavy: true }), hit(.34, .33, { shot: 1, heavy: true })], sfx: 'bow_draw', pose: 3, step: 0 } };
    s.hit0 = G.hit0; buildStyle('crossbow', s); STYLE.crossbow = s;
  }
}

// ------------------------------------------------------------------ install (online.js, after hands.js)
export function installPlay(g, { ui, hands: H = null } = {}) {
  addMoves();
  Object.assign(EQUIP_TEXT, PLAY_TEXT);
  const toast = (x, ms = 3200) => ui?.toast?.(t(x), ms);
  // a WPN crossbow with arrows on plays 'crossbow' (jobarms.js gives the greatbow's style: same numbers, its own moves)
  const D = Object.getOwnPropertyDescriptor(Hero.prototype, 'W');
  Object.defineProperty(Hero.prototype, 'W', { configurable: true, get() {
    const w = D.get.call(this); if (!w || w.style !== 'greatbow' || !STYLE.crossbow) return w;
    if (this._wxb === w) return this._wx; // (W is read many times a frame: the item is looked at once per new weapon record)
    this._wxb = w; this._wx = isCrossbow(this.weapon) ? { ...w, style: 'crossbow' } : w; return this._wx;
  } });

  // ---- arrows: the count of each WPN arrow kind she owns (hero.w200arrows), 1 a shot
  const count = (hero, id) => { const b = parseId(id)?.base; return b ? hero?.w200arrows?.[b] | 0 : 0; };
  const clean = (o) => { const out = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (/^sa_wpn_\d{4}$/.test(k) && Number.isFinite(+v)) out[k] = Math.max(0, Math.min(ARROW.stack, Math.floor(+v))); return out; };
  const seat = (hero, d) => {
    if (!hero || hero._w200seat) return; hero._w200seat = true;
    hero.w200arrows = clean(d?.w200arrows ?? hero.w200arrows);
    const base = hero.toJSON.bind(hero);
    hero.toJSON = () => { const o = base(); o.w200arrows = { ...hero.w200arrows }; return o; };
  };
  if (g.jobs?.attach) { const a = g.jobs.attach; g.jobs.attach = (hero, d) => { const r = a(hero, d); seat(hero, d); return r; }; }
  if (g.hero) seat(g.hero, g.onlineChar?.world?.hero);
  g.onArrowShot = (p) => {
    const hero = p?.hero, id = hero?.gear?.shield; if (!isArrowW(id)) return;
    const b = parseId(id).base, n = Math.max(0, (hero.w200arrows?.[b] | 0) - ARROW.perShot);
    hero.w200arrows[b] = n;
    if (n <= 0) { hero.wear(null, 'shield'); p.wearGear?.(); toast(PLAY_TEXT.w200NoArrows, 3500); }
  };
  // a WPN quiver with none left cannot be worn (asked before the hand rules: catalog.js shieldAllowed -> hands.js)
  if (H) { const s0 = H.shield; H.shield = (main, level, off) => (off && isArrowW(off) && count(g.hero, off) <= 0 ? false : s0(main, level, off)); }

  // ---- the shield's passive block: a blow she is not guarding against, from in front or the side, sometimes stopped
  const dmg0 = Player.prototype.damage;
  Player.prototype.damage = function (amount, from, o = {}) {
    const hero = this.hero, sh = hero?.gear?.shield;
    if (this.block || !from || o.pierce || o.tick || o.ground || this.dead || !isW(sh) || catOf(sh) !== 'shield') return dmg0.call(this, amount, from, o);
    const st = hero.equip?.stance; if (st !== 'one' && st !== 'mastery') return dmg0.call(this, amount, from, o);
    const P = parseId(sh); if (!(Math.random() < SHIELD.blockChance(P.lvl, P.rarity))) return dmg0.call(this, amount, from, o);
    // her guard's own branch (sparks, the clang, the stop), the shield turned to the blow for this one call
    const f = this.facing; this.facing = Math.atan2(from.x - this.pos.x, from.z - this.pos.z); this.block = true;
    try { return dmg0.call(this, amount, from, o); } finally { this.block = false; this.facing = f; }
  };

  // ---- the orb circles her hand, the book's pages turn: found once per off hand, moved in place every frame
  const orbs = [], orbBase = [], pages = [];
  let key = null, kind = null, rigOf = null, T = 0;
  const scan = (rig) => {
    orbs.length = 0; orbBase.length = 0; pages.length = 0;
    rig.root?.traverse((o) => { if (o.name === 'w200orb') { orbs.push(o); orbBase.push(o.position.x, o.position.y, o.position.z); } else if (o.name === 'w200page') pages.push(o); });
  };
  const inRig = (o, root) => { for (let i = 0; o && i < 16; i++, o = o.parent) if (o === root) return true; return false; };
  g.updaters?.push({ fn: (dt) => {
    const rig = g.player?.rig, id = g.player?.hero?.gear?.shield || null;
    if (id !== key) { key = id; kind = isW(id) ? catOf(id) : null; rigOf = null; } // (the item is looked at only when the off hand changes)
    if (!rig || (kind !== 'orb' && kind !== 'book')) return;
    if (rigOf !== rig || (orbs.length ? !inRig(orbs[0], rig.root) : pages.length ? !inRig(pages[0], rig.root) : false)) { rigOf = rig; scan(rig); } // (a rebuilt model: found again)
    T += dt;
    for (let i = 0; i < orbs.length; i++) { const a = T * 2.2 + i * 2.1; orbs[i].position.set(orbBase[3 * i] + Math.cos(a) * .09, orbBase[3 * i + 1] + Math.sin(T * 1.7 + i) * .02, orbBase[3 * i + 2] + Math.sin(a) * .09); }
    for (let i = 0; i < pages.length; i++) { const u = (T * .9 + i * .37) % 1; pages[i].rotation.z = u < .5 ? -1.4 + u * 5.6 : 1.4; } // (a page lifts from the right, falls over to the left, waits for its turn)
  } });
  return { count, seat, clean };
}
