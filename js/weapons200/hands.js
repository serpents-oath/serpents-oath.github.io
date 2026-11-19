// WEAPONS 200, phase 2: the hand rules of the 200-item catalog (Roy's package, its equip_rules; the coordinator's decisions 16.11, which
// Roy may overrule: /mnt/project-files/serpents-oath/docs/weapons-v1-review.md section 4). Only with ?weapons200=1 (online.js), and only
// for a hold with one of ITS items in it: every other hold (today's items in both hands) keeps today's rules, unchanged (catalog.js
// setHands: each rule here answers undefined for it).
//   warrior  two one-handers (two real items) from 70, as today; a two-hander in one hand beside a shield (the heavy shield) or a
//            two-hander in each hand from 180 (rules.js UNLOCK; today 70 / none)
//   rogue    two daggers from 110 (today 70)
//   wizard   to 39 the wand or the staff alone; from 40 the wand with an orb (the damage path, Hecate) or a WPN staff, held in one
//            hand, with a flying book (the support path, Asclepius). A character with no path yet may take either
//   damage   rules.js LOADOUTS: the heavy shield deals .95 of the two-hander held in both hands (today's mastery .85 in a one-hander's
//            rhythm); two two-handers 1.05 of it (the pair's moves at a two-hander's pace: style 'dual2h', anims.js)
import { CATS, STYLE_T, TEMPO_FIT, DUAL_GRIP, HERO_SLOT, UNLOCK as CAT_UNLOCK, EQUIP_TEXT, MASTERY_DMG, parseId, catOf, setHands, styleRate, sustained } from '../catalog.js';
import { Hero } from '../rpg.js';
import { isAdmin } from '../online/staffrole.js';
import { UNLOCK, LOADOUTS, NEW_CATS } from './rules.js';

const L3 = (he, en, es) => ({ he, en, es });
export const isW = (id) => !!id && !!parseId(id)?.def?.w200;
const TWO = new Set(['sword2', 'axe2']), ONE = new Set(['sword1', 'axe1']);
const PATH = { damage: 'hecate', support: 'asclepius' }; // (the game's mage paths, online/jobs.js)
// the refusals (catalog.js EQUIP_TEXT keys; rpg.js / ui.js show them)
export const W200_TEXT = {
  w200Heavy: L3('נשק דו־ידני ביד אחת לצד מגן: מרמה 180.', 'A two-handed weapon in one hand beside a shield: from level 180.', 'Un arma a dos manos en una mano junto a un escudo: desde el nivel 180.'),
  w200Dual2h: L3('נשק דו־ידני בכל יד: מרמה 180, ללוחמים.', 'A two-handed weapon in each hand: from level 180, for warriors.', 'Un arma a dos manos en cada mano: desde el nivel 180, para guerreros.'),
  w200Dagger: L3('שני פגיונות: מרמה 110, לנוכלים.', 'Two daggers: from level 110, for rogues.', 'Dos dagas: desde el nivel 110, para pícaros.'),
  w200Wizard: L3('יד שנייה לקוסם: מרמה 40.', "A wizard's off hand: from level 40.", 'La segunda mano del mago: desde el nivel 40.'),
  w200Orb: L3('כדור אנרגיה: ליד שרביט, בדרך הנזק.', 'An energy orb: beside a wand, on the damage path.', 'Un orbe de energía: junto a una varita, en la senda del daño.'),
  w200Book: L3('ספר מרחף: ליד מטה מהקטלוג החדש, בדרך התמיכה.', 'A levitating book: beside a staff of the new catalog, on the support path.', 'Un libro levitante: junto a un bastón del nuevo catálogo, en la senda de apoyo.'),
};
const ok = { ok: true, why: null }, no = (why) => ({ ok: false, why });

// the heavy shield's damage factor: .95 x the two-hander in both hands, in the mastery stance's rhythm (catalog.js sustained)
const heavyK = (cat) => { const two = sustained(cat, 180), m = sustained(cat, 180, 'mastery'); return two > 0 && m > 0 ? MASTERY_DMG * LOADOUTS.warrior.heavy_shield.edge * two / m : MASTERY_DMG; };

// the two new off-hand kinds (rules.js NEW_CATS orb / book): the focus's slot and share, their own names. Before the items are
// registered (online.js registerWeapons200: their bases' cat), after the job catalog (CATS.focus)
export function addHandCats() {
  for (const k of ['orb', 'book']) {
    if (!CATS[k]) CATS[k] = { ...CATS.focus, name: { he: NEW_CATS[k].name.he, en: NEW_CATS[k].name.en, es: NEW_CATS[k].name.es }, nameHe: NEW_CATS[k].name.he };
    HERO_SLOT[k] = 'shield'; CAT_UNLOCK[k] = UNLOCK.wizardOff;
  }
}
export function installHands(g) {
  addHandCats();
  Object.assign(EQUIP_TEXT, W200_TEXT);
  // two two-handers: the pair's moves at the two-hander's pace, K = 1.05 x the two-hander in both hands (catalog.js fitDualGrip's way)
  if (!STYLE_T.dual2h) { STYLE_T.dual2h = STYLE_T.twohand.map((x) => [x[0], x[1], x[2], [...x[3]]]); TEMPO_FIT.dual2h = TEMPO_FIT.twohand; }
  DUAL_GRIP.dual2h = Math.round(LOADOUTS.warrior.dual_2h.edge * styleRate('twohand', TEMPO_FIT.twohand) / styleRate('dual2h', TEMPO_FIT.dual2h) * 1e4) / 1e4;
  // (gmcmds, Roy 19.11: "ADMIN is a job of its own that can use all weapons": an admin's holds have no job and no path; the server's role)
  const job = () => (isAdmin() ? '' : g.jobs?.active || ''), path = () => (isAdmin() ? null : g.jobs?.path || null);
  const lvl = (L) => L | 0;
  // a hold this file decides: one of the two pieces is a WPN item
  const mine = (a, b) => isW(a) || isW(b);
  const H = {
    isOff: (id) => isW(id) && TWO.has(catOf(id)), // (a WPN two-hander can go in the off hand: the dual-2H grip)
    offRule(main, off, level) {
      if (!mine(main, off)) return undefined;
      const mc = catOf(main), oc = catOf(off);
      if (TWO.has(oc)) { if (!TWO.has(mc)) return no('offSwordMain'); if (lvl(level) < UNLOCK.dual2h) return no('w200Dual2h'); const j = job(); if (j && j !== 'warrior') return no('w200Dual2h'); return ok; }
      if (oc === 'dagger' && mc === 'dagger') { if (lvl(level) < UNLOCK.dualDagger) return no('w200Dagger'); const j = job(); if (j && j !== 'rogue') return no('w200Dagger'); return ok; }
      return undefined; // (two one-handers: today's rule, level 70, the warrior's)
    },
    shield(main, level, off) {
      if (!mine(main, off)) return undefined;
      const mc = catOf(main), oc = off ? catOf(off) : null, L = lvl(level);
      if (oc && TWO.has(oc) && isW(off)) return H.offRule(main, off, level)?.ok ?? false;
      if (TWO.has(mc) && (!oc || oc === 'shield')) return L >= UNLOCK.heavyShield; // (the slot itself, or a shield: the heavy shield)
      if (mc === 'wand' || mc === 'staff') {
        if (L < UNLOCK.wizardOff) return false;
        const p = path();
        if (!oc) return mc === 'wand' || isW(main); // (the slot: a wand's, or a WPN staff's)
        if (oc === 'orb') return mc === 'wand' && p !== PATH.support;
        if (oc === 'book') return mc === 'staff' && isW(main) && p !== PATH.damage;
        return isW(main) ? false : undefined; // (a WPN wand takes the orb, not today's focus; today's wand and focus: today's rule)
      }
      if (oc === 'orb' || oc === 'book') return false; // (an orb / a book beside anything else)
      return undefined;
    },
    stance(main, off, level) {
      if (!mine(main, off)) return undefined;
      const mc = catOf(main), oc = off ? catOf(off) : null;
      if (mc === 'staff' && oc === 'book' && H.shield(main, level, off)) return 'one';
      if (TWO.has(mc) && oc === 'shield') return lvl(level) >= UNLOCK.heavyShield ? 'mastery' : 'two';
      return undefined;
    },
    grip(main, off, level) {
      if (!mine(main, off)) return undefined;
      const mc = catOf(main), oc = off ? catOf(off) : null;
      if (TWO.has(mc) && oc && TWO.has(oc) && H.offRule(main, off, level)?.ok) return 'DUAL_TWO_HANDED';
      if (mc === 'staff' && oc === 'book' && H.shield(main, level, off)) return 'STAFF_AND_BOOK';
      if (mc === 'wand' && oc === 'orb' && H.shield(main, level, off)) return 'WAND_AND_ORB';
      return undefined;
    },
    gripMul(hero, stance) {
      if (stance !== 'mastery' || !mine(hero.weapon, hero.gear?.shield)) return undefined;
      return heavyK(catOf(hero.weapon));
    },
  };
  setHands(H);
  // two two-handers play 'dual2h' (heroEquip's cat is the main hand's: its dual style is the WPN one only while the off hand holds a WPN
  // two-hander): DUAL_STYLE is read by the cat, so the main hand's cat maps to dual2h only for that hold (Hero.W below)
  const D = Object.getOwnPropertyDescriptor(Hero.prototype, 'W');
  Object.defineProperty(Hero.prototype, 'W', { configurable: true, get() {
    const w = D.get.call(this); if (!w || w.grip !== 'DUAL_TWO_HANDED') return w; // (that grip is only ever this file's: two two-handers)
    if (this._w2b === w) return this._w2;
    // effectiveWeapon gave the 'dual' style with today's pair K (DUAL_STYLE has no two-hander): the two-hander pair's own style and K
    const k = DUAL_GRIP.dual2h, o = { ...w, style: 'dual2h', dualK: k, dmg: Math.round((w.dmg / (w.dualK || 1)) * k * 10) / 10 };
    this._w2b = w; this._w2 = o; return o;
  } });
  return H;
}
// the hands line of an item card (ui.js UI_HANDS.lines): what the item's own rule is and whether she meets it now; null: today's lines
export function handsLines(e, level, job, path) {
  const id = e?.id; if (!isW(id)) return null;
  const c = catOf(id), L = level | 0, out = [], need = (n) => (L >= n ? 'ok' : 'warn');
  const T = (he, en, es) => ({ t: L3(he, en, es) });
  if (ONE.has(c)) { out.push(T('ביד אחת. מגן ביד השנייה, או מרמה 70 נשק שני ביד אחת.', 'One-handed. A shield in the other hand, or from level 70 a second one-handed weapon.', 'A una mano. Un escudo en la otra, o desde el nivel 70 una segunda arma a una mano.')); out.push({ ...T(`נשק בכל יד: מרמה 70`, 'A weapon in each hand: level 70', 'Un arma en cada mano: nivel 70'), cls: need(70) }); }
  else if (TWO.has(c)) {
    out.push(T('דו־ידני: תופס את שתי הידיים.', 'Two-handed: takes both hands.', 'A dos manos: ocupa ambas manos.'));
    out.push({ ...T(`שליטה (ביד אחת לצד מגן, 95% מהנזק): מרמה ${UNLOCK.heavyShield}`, `Mastery (one-handed beside a shield, 95% of the damage): level ${UNLOCK.heavyShield}`, `Maestría (a una mano junto a un escudo, 95% del daño): nivel ${UNLOCK.heavyShield}`), cls: need(UNLOCK.heavyShield) });
    out.push({ ...T(`נשק דו־ידני בכל יד (לוחמים): מרמה ${UNLOCK.dual2h}`, `A two-handed weapon in each hand (warriors): level ${UNLOCK.dual2h}`, `Un arma a dos manos en cada mano (guerreros): nivel ${UNLOCK.dual2h}`), cls: need(UNLOCK.dual2h) });
  } else if (c === 'shield') out.push(T(`ליד נשק ביד אחת; ליד נשק דו־ידני מרמה ${UNLOCK.heavyShield}. חוסם לפעמים גם בלי להתגונן.`, `Beside a one-handed weapon; beside a two-handed one from level ${UNLOCK.heavyShield}. Sometimes blocks even when not guarding.`, `Junto a un arma a una mano; junto a una a dos manos desde el nivel ${UNLOCK.heavyShield}. A veces bloquea sin cubrirse.`));
  else if (c === 'dagger') { out.push(T('ביד אחת, קמע ביד השנייה.', 'One-handed, a charm in the other hand.', 'A una mano, un amuleto en la otra.')); out.push({ ...T(`פגיון בכל יד (נוכלים): מרמה ${UNLOCK.dualDagger}`, `A dagger in each hand (rogues): level ${UNLOCK.dualDagger}`, `Una daga en cada mano (pícaros): nivel ${UNLOCK.dualDagger}`), cls: need(UNLOCK.dualDagger) }); }
  else if (c === 'wand') out.push({ ...T(`יד שנייה: כדור אנרגיה, מרמה ${UNLOCK.wizardOff}, בדרך הנזק.`, `Off hand: an energy orb, from level ${UNLOCK.wizardOff}, on the damage path.`, `Segunda mano: un orbe de energía, desde el nivel ${UNLOCK.wizardOff}, en la senda del daño.`), cls: need(UNLOCK.wizardOff) });
  else if (c === 'staff') out.push({ ...T(`דו־ידני; מרמה ${UNLOCK.wizardOff}, בדרך התמיכה, ביד אחת עם ספר מרחף.`, `Two-handed; from level ${UNLOCK.wizardOff}, on the support path, one-handed with a levitating book.`, `A dos manos; desde el nivel ${UNLOCK.wizardOff}, en la senda de apoyo, a una mano con un libro levitante.`), cls: need(UNLOCK.wizardOff) });
  else if (c === 'orb') out.push({ ...T(`ליד שרביט, מרמה ${UNLOCK.wizardOff}, בדרך הנזק. מרחף סביב היד.`, `Beside a wand, from level ${UNLOCK.wizardOff}, on the damage path. It circles the hand.`, `Junto a una varita, desde el nivel ${UNLOCK.wizardOff}, en la senda del daño. Gira alrededor de la mano.`), cls: path === PATH.support ? 'warn' : need(UNLOCK.wizardOff) });
  else if (c === 'book') out.push({ ...T(`ליד מטה מהקטלוג החדש, מרמה ${UNLOCK.wizardOff}, בדרך התמיכה. הדפים מתהפכים לבד.`, `Beside a staff of the new catalog, from level ${UNLOCK.wizardOff}, on the support path. Its pages turn by themselves.`, `Junto a un bastón del nuevo catálogo, desde el nivel ${UNLOCK.wizardOff}, en la senda de apoyo. Sus páginas pasan solas.`), cls: path === PATH.damage ? 'warn' : need(UNLOCK.wizardOff) });
  else return null;
  return out;
}
