// BETA ONLINE JOBS, phase 6 (Roy's jobs spec, SerpentsOath_Jobs.md 7, 8-11 "job 1", 12.1, 12.4, 13; Roy 28.10: "make it look
// good"): every skill of the four jobs' first tier (levels 10-39) made playable, ONLINE ONLY (main.js installs it only in online
// mode; the campaign's SKILLS records are only changed here, so the campaign never sees any of it).
//   the new ones (15)  Shield Bash, Challenge; Double Shot, Piercing Arrow, Hunter's Mark, Snare Arrow, Scatter Shot, Backstep
//                      Shot, Ember Arrows; Backstab, Cutpurse; Hecate's Spark (the mage's basic spell), Static Bolt, Blink,
//                      Mana Ward: catalog-style entries (skillcat.js format) cast on the combat core (skillcore.js) through
//                      their own pack here (look, sound, icon), registered in SKILLS, the cast table (skills.js addCast), the
//                      packs (skillpacks/index.js) and the icons (weapons.js EXTRA_ICONS)
//   the old ones (19)  keep their casts and looks; their numbers follow the spec tables (jobt1data.js T1): cooldown, mana by the
//                      job's level (7.2), damage = the table's BEU x tierK(job level) x the job's knob (7.1, 13.4), the share
//                      carried by a damage over time worked out from her weapon and power now (they are flat numbers in the
//                      campaign); the weapon each needs (7.3: reach, twohand, shield, bow, short, magic) joins the job lock
//   statuses (12.1)    sunder, mark, expose, chill (3 = frozen), shock, taunt, with the 12.4 cap (+30% damage taken in all)
//   the oath's gifts   the two first skills of the job for free (7.3, 15.2-15.5; the mage: her basic spell too)
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { t } from '../i18n.js';
import { SKILLS, EXTRA_ICONS, hasShield, NEEDS, iconFor } from '../weapons.js';
import { toSkill, CAT } from '../skillcat.js';
import { catalogTile } from '../skillicons.js';
import { PACKS, castCatalog } from '../skillpacks/index.js';
import { runStd } from '../skillstd.js';
import { addCast } from '../skills.js';
import { skillBase } from '../rpg.js';
import { catOf } from '../catalog.js';
import { audio } from '../audio.js';
import { planOf } from '../hitreact.js';
import { arrowMesh, orbMesh } from './jobmodels.js';
import { JX } from './jobs.js';
import { T1, JOB_MUL, OLD_HITS, FREE, STATUS, STRIDE, tierK, manaFor, beuOf } from './jobt1data.js';
import { bless } from '../skillbook.js';
import { hitR } from '../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return Math.abs(d); };
const hand = (p, side = 'R') => { const h = p.rig?.['hand' + side]; if (h) { const v = V3(); h.getWorldPosition(v); return v; } return V3(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + 1.25, p.pos.z + Math.cos(p.facing) * .4); };
const ahead = (p, d, y = 1.2, a = 0) => ({ x: p.pos.x + Math.sin(p.facing + a) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(p.facing + a) * d });
const SRC = L('נלמד בהיכל המקצוע (מוכר הסקילים), או ניתן בשבועה', "Taught at the job's hall (the skill seller), or given with the oath");

// ------------------------------------------------------------------------------------------- the new skills (catalog format)
// beu here is the table's budget split over the blows (7.1 "divided over hits[].beu by the animation"); k (tierK x the job's
// knob) is set from her job level as she plays (refresh)
const NEW = [
  { id: 'war_shield_bash', job: 'warrior', name: L('מכת מגן', 'Shield Bash'), el: 'earth', tags: ['physical', 'single', 'control', 'sunder'],
    desc: L('מכה במגן (בלי מגן: בידית הנשק). עם מגן: הלם של שנייה לאויב רגיל; בלי מגן: טלטול. תמיד משאירה שבירת שריון ל־6 שניות: כל מקור פוגע בו ב־10% יותר.', 'A blow with the shield (without one: with the weapon\'s pommel). With a shield: a 1 s stun on a normal foe; without: a stagger. It always leaves the foe Sundered for 6 s: 10% more damage from every source.'),
    tgt: 'melee', range: 2.9, arc: 1.5, cap: 1, anim: 'aegis', dur: .55, hits: [{ at: .24, beu: 2.66, heavy: true }] },
  { id: 'war_challenge', job: 'warrior', name: L('קריאת תיגר', 'Challenge'), el: 'fire', tags: ['physical', 'utility', 'taunt'],
    desc: L('את מכה בנשק על המגן וקוראת לקרב: כל המפלצות ב־8 מטרים תוקפות אותך 4 שניות (בוס פונה אלייך 3 שניות), ובזמן הזה את מקבלת 15% פחות נזק.', 'You beat your weapon on your shield and call them out: every monster within 8 m attacks you for 4 s (a boss turns to you for 3 s), and meanwhile you take 15% less damage.'),
    tgt: 'self', anim: 'fate', dur: .6, buff: { guard: .15, dur: 4, group: 'challenge' } },
  { id: 'arc_double_shot', job: 'archer', name: L('ירייה כפולה', 'Double Shot'), el: 'physical', tags: ['physical', 'single', 'arrow', 'projectile'], arrow: true,
    desc: L('שני חצים מהירים, אחד אחרי השני, באותו יעד.', 'Two quick arrows, one after the other, at the same foe.'),
    tgt: 'proj', range: 18, speed: 42, cap: 1, anim: 'bowshot', dur: .55, hits: [{ at: .26, beu: .53, n: 2, every: .15, travel: true }] },
  // Roy 05.11 ("the archer has 2 starting skills that are pretty much the same; change one"): Piercing Arrow (a heavy arrow down
  // an 18 m line) read as a second Double Shot. Same id, level, cost and budget; now a RICOCHET: the arrow strikes the foe she
  // aims at, then glances off to up to three more within 6 m of it (each 60% of the first blow). Double Shot stays her one-foe
  // shot; this is her small-crowd one.
  { id: 'arc_piercing_arrow', job: 'archer', name: L('חץ ניתז', 'Ricochet Arrow', 'Flecha de rebote'), el: 'physical', tags: ['physical', 'multi', 'arrow', 'ricochet'], arrow: true,
    desc: L('חץ שפוגע ביעד, ניתז ממנו וקופץ לעוד עד שלושה אויבים ב־6 מטרים סביבו. כל קפיצה פוגעת ב־60% מהמכה הראשונה.', 'An arrow that strikes its foe, then glances off to up to three more foes within 6 m of it. Each bounce deals 60% of the first blow.', 'Una flecha que golpea a su objetivo y luego rebota hasta a tres enemigos más a 6 m de él. Cada rebote inflige el 60% del primer golpe.'),
    tgt: 'mark', range: 18, radius: 6, cap: 1, anim: 'bowshot', dur: .6, hits: [{ at: .34, beu: 1.53 }, { at: .46, beu: .918, cond: 'others', cap: 3 }] },
  { id: 'arc_hunters_mark', job: 'archer', name: L('סימן הצייד', "Hunter's Mark"), el: 'light', tags: ['utility', 'mark', 'arrow'], arrow: true,
    desc: L('חץ מסמן יעד ל־10 שניות: כל מי שפוגע בו מוריד לו 8% יותר, רואים אותו גם בתוך ערפל, ולך יש 10% יותר סיכוי לפגיעה קריטית נגדו.', 'An arrow marks a foe for 10 s: everyone who strikes it deals 8% more, it shows even inside fog, and you have 10% more chance to land a critical hit on it.'),
    tgt: 'mark', range: 22, cap: 1, anim: 'bowshot', dur: .5, hits: [] },
  { id: 'arc_snare_arrow', job: 'archer', name: L('חץ מלכודת', 'Snare Arrow'), el: 'physical', tags: ['physical', 'single', 'control', 'arrow', 'projectile'], arrow: true,
    desc: L('חץ עם חבל ומשקולות: אויב רגיל ננעץ במקומו לשתי שניות, ובוס מואט ב־20%.', 'An arrow trailing a weighted cord: a normal foe is pinned in place for 2 s; a boss is slowed by 20%.'),
    tgt: 'proj', range: 18, speed: 34, cap: 1, anim: 'bowshot', dur: .6, hits: [{ at: .3, beu: 2.75, travel: true }], cc: [{ k: 'root', dur: 2, elite: .5, bossSlow: [.2, 2] }] },
  { id: 'arc_scatter_shot', job: 'archer', name: L('פיזור חצים', 'Scatter Shot'), el: 'physical', tags: ['physical', 'cone', 'arrow', 'control'], arrow: true,
    desc: L('מניפה של חמישה חצים לטווח 8 מטרים, שהודפת קלות את מי שהיא פוגעת בו.', 'A fan of five arrows out to 8 m that pushes back whoever it hits a little.'),
    tgt: 'cone', range: 8, arc: 1.25, cap: 8, anim: 'bowshot', dur: .6, hits: [{ at: .3, beu: 1.75 }], cc: [{ k: 'push', amt: 1.2, elite: .4, boss: 0 }] },
  { id: 'arc_backstep_shot', job: 'archer', name: L('קפיצה לאחור', 'Backstep Shot'), el: 'wind', tags: ['physical', 'single', 'arrow', 'movement', 'projectile'], arrow: true,
    desc: L('קפיצה של 6 מטרים לאחור, וחץ באוויר אל האויב שמולך.', 'A 6 m leap backwards, and an arrow in mid-air at the foe in front of you.'),
    tgt: 'proj', range: 20, speed: 42, cap: 1, anim: 'bowshot', dur: .6, carry: true, hits: [{ at: .34, beu: 1.82, travel: true }] },
  { id: 'arc_ember_arrows', job: 'archer', name: L('חיצי גחלת', 'Ember Arrows'), el: 'fire', tags: ['buff', 'fire', 'dot'], arrow: true, onMove: true,
    desc: L('ל־8 שניות כל חץ שלך מצית את היעד: בעירה של 3 פעימות.', 'For 8 s every arrow you shoot sets its foe alight: a burn of 3 pulses.'),
    tgt: 'self', anim: 'cast', dur: .4, hits: [] },
  { id: 'rog_backstab', job: 'rogue', name: L('דקירה בגב', 'Backstab'), el: 'shadow', tags: ['physical', 'single', 'expose'],
    desc: L('דקירה מהירה. מאחורי היעד (יותר מ־120 מעלות מהכיוון שהוא פונה אליו): כפול נזק, והוא נחשף ל־6 שניות: 3 הפגיעות הקריטיות הבאות בו חזקות ב־25%. מלפנים: מכה רגילה.', 'A quick stab. From behind the foe (more than 120 degrees from where it faces): double damage, and it is Exposed for 6 s: the next 3 critical hits on it are 25% stronger. From the front: a plain blow.'),
    tgt: 'melee', range: 2.7, arc: 1.4, cap: 1, anim: 'dash', dur: .5, hits: [{ at: .2, beu: 1.56 }] },
  { id: 'rog_cutpurse', job: 'rogue', name: L('כייסות', 'Cutpurse'), el: 'shadow', tags: ['physical', 'single', 'steal'],
    desc: L('מכה מהירה ויד זריזה עוד יותר: מבני אדם היא גונבת דרכמות, ומכל אויב מסירה חיזוק אחד (זעם, שריון, חומה).', 'A quick blow and a quicker hand: from people it steals drachmas, and from any foe it strips one blessing (a rage, a shell, a wall).'),
    tgt: 'melee', range: 2.9, arc: 1.5, cap: 1, anim: 'dash', dur: .45, hits: [{ at: .18, beu: 3.4 }] },
  { id: 'mag_hecate_spark', job: 'mage', name: L('ניצוץ הקטה', "Hecate's Spark"), el: 'void', tags: ['magic', 'single', 'basic', 'projectile'], basic: true, onMove: true,
    desc: L('הכישוף הבסיסי שלך, במקום המכה הרגילה (עם שרביט או מטה): ניצוץ שעף 14 מטרים. כל הטלה מתחלפת, אש, קרח, ברק, ומוסיפה שכבה קטנה של אותו יסוד: בעירה, צינה או הלם חשמלי.', 'Your basic spell, in place of the basic attack (with a wand or a staff): a spark that flies 14 m. Each cast turns, fire, ice, lightning, and adds a small layer of that element: a burn, a chill or a shock.'),
    tgt: 'self', anim: 'cast', dur: .3, hits: [] },
  { id: 'mag_static_bolt', job: 'mage', name: L('ברק סטטי', 'Static Bolt'), el: 'lightning', tags: ['magic', 'lightning', 'multi', 'shock'],
    desc: L('ברק שקופץ מהיעד לעוד שני אויבים (עד 6 מטרים ממנו) ומשאיר על כולם הלם חשמלי ל־5 שניות: מכת הברק הבאה בהם חזקה ב־20% וקופצת ליעד נוסף.', 'A bolt that leaps from its foe to two more (within 6 m of it) and leaves them all Shocked for 5 s: the next lightning blow on them is 20% stronger and jumps to one more foe.'),
    tgt: 'mark', range: 16, radius: 6, cap: 1, anim: 'thunder', dur: .5, hits: [{ at: .26, beu: 1.44 }, { at: .32, beu: 1.44, cond: 'others', cap: 2 }] },
  { id: 'mag_blink', job: 'mage', name: L('הבזק', 'Blink'), el: 'void', tags: ['movement', 'utility'],
    desc: L('את נעלמת בהבזק סגול ומופיעה 8 מטרים קדימה, לכיוון שאליו את הולכת.', 'You vanish in a violet flash and appear 8 m ahead, the way you are going.'),
    tgt: 'self', anim: 'cast', dur: .3, hits: [] },
  { id: 'mag_mana_ward', job: 'mage', name: L('מגן מאנה', 'Mana Ward'), el: 'water', tags: ['buff', 'defense'], onMove: true,
    desc: L('ל־6 שניות כדור של אור כחול סביבך: 30% מכל נזק שאת סופגת יורד מהמאנה במקום מהחיים (כשהמאנה נגמרת, המגן נשבר).', 'For 6 s a sphere of blue light surrounds you: 30% of every blow you take comes off your mana instead of your health (when the mana runs out, the ward breaks).'),
    tgt: 'self', anim: 'heal', dur: .4, hits: [] },
];
const NEW_BY = Object.fromEntries(NEW.map((e) => [e.id, e]));
const budgetOf = (e) => (e.hits || []).filter((h) => h.cond !== 'others').reduce((a, h) => a + h.beu * Math.max(1, h.n | 0), 0);

// ------------------------------------------------------------------------------------------- the packs: look and sound
const ARROW = (A) => arrowMesh(A?.arrow || {});
function flyArrow(c, from, to, o = {}) { // a quick arrow along a line (a skill's look; the damage is the runner's)
  const m = ARROW(c.g.jobArms?.arrowSpec?.()); m.position.set(from.x, from.y, from.z); m.lookAt(to.x, to.y, to.z);
  const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), T = Math.max(.06, d / (o.speed || 60));
  const ent = c.kit.add(m, T, (e, k) => { m.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k); });
  if (o.trail) c.kit.trail(() => (ent.dead ? null : m.position), { color: o.trail, size: .07, life: .22, dur: T + .1, every: .012 });
  if (o.spiral) c.kit.add(null, T, (e) => { if (ent.dead) return false; const a = e.t * 40, q = m.position; for (const s of [0, PI]) c.g.fx?.spawn?.(V3(q.x + Math.sin(a + s) * .22, q.y + Math.cos(a + s) * .22, q.z + Math.cos(a + s) * .22 * (Math.sin(m.rotation.y))), 1, { colors: [o.spiral, '#ffffff'], speed: .1, gravity: 0, life: .3, size: .07 }); }); // (Piercing Arrow: a drill of wind round the shaft)
  return ent;
}
function bolt(c, a, b, color = '#bfe4ff', life = .22, w = .07) { // a jagged bolt of light from a to b (thin glowing boxes)
  const grp = new THREE.Group(), n = 6, mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), core = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false });
  mat.userData.own = core.userData.own = true;
  let prev = V3(a.x, a.y, a.z);
  for (let i = 1; i <= n; i++) {
    const k = i / n, j = i < n ? .45 : 0, q = V3(a.x + (b.x - a.x) * k + (Math.random() - .5) * j, a.y + (b.y - a.y) * k + (Math.random() - .5) * j, a.z + (b.z - a.z) * k + (Math.random() - .5) * j);
    const len = prev.distanceTo(q), mid = prev.clone().add(q).multiplyScalar(.5);
    for (const [mm, s] of [[mat, w * 2.2], [core, w]]) { const seg = new THREE.Mesh(new THREE.BoxGeometry(s, s, len), mm); seg.geometry.userData.own = true; seg.position.copy(mid); seg.lookAt(q); grp.add(seg); }
    prev = q;
  }
  return c.kit.add(grp, life, (e, k) => { mat.opacity = 1 - k; core.opacity = 1 - k * .8; });
}
function shieldIcon(c, p, color = '#e0b070') { const m = c.kit.groundMark(p.pos, { kind: 'shield', color, r: 1.2, life: .7 }); return m; }
const RUN = {
  war_shield_bash(c) {
    const p = c.p, H = c.g.hero, sh = hasShield(H); c.flags.shield = sh; if (!sh) c.k *= .85; // (no shield: the pommel, a little lighter)
    play('aegis_brace', .7);
    runStd(c, {
      windup(c) { c.kit.flash(ahead(p, .6, 1.1), { color: '#e0b070', r: .9, life: .2 }); },
      impact(c, h, ctr, foes) {
        const P = ahead(p, 1.4, 1.1);
        c.kit.impact({ x: P.x, y: p.pos.y, z: P.z }, { color: sh ? '#ffd890' : '#e0b070', r: 1.8, ringR: 1.8, chips: 7, h: 1.1 });
        c.kit.wall({ x: P.x, y: p.pos.y, z: P.z }, { color: '#e0b070', r0: .3, r1: 2.2, h: .8, life: .35 });
        play(sh ? 'block_shield' : 'parry', 1); play('swing3', .8);
        for (const f of foes) { T1S.sunder(c.g, f); c.core.cc(c, f, sh ? { k: 'stun', dur: 1, elite: .5, boss: 0 } : { k: 'stagger', dur: .6, elite: .5, boss: 0 }, p.pos); c.kit.groundMark(f.pos, { kind: 'crack', color: '#c8a070', r: 1.1, life: 1.4 }); }
        if (foes.length) { c.g.shake?.(.25); c.g.hitstop?.(.07); }
      },
    });
  },
  war_challenge(c) {
    const p = c.p, g = c.g;
    play('warcry', .9); play('block_shield', .6);
    c.kit.wall(p.pos, { color: '#ff7a3a', r0: .6, r1: STATUS.taunt.r, h: 1.1, life: .6, layers: 4 });
    c.kit.shock(p.pos, { color: '#ffb04a', r0: .5, r1: STATUS.taunt.r, life: .55 });
    c.kit.runes(p.pos, { n: 6, r: 1.3, color: '#ff8a4a', life: 1.2, rise: 1.2 });
    runStd(c, { buff(c) {
      let n = 0; const until = (g.time || 0);
      for (const e of g.enemies || []) { if (!alive(e) || e.peaceful || flat(e.pos, p.pos) > STATUS.taunt.r + hitR(e)) continue; T1S.taunt(g, e, until); n++; c.kit.flash({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) + .3, z: e.pos.z }, { color: '#ff6a3a', r: .9, life: .5 }); }
      g.floatAt?.(p.pos, n ? L(`תיגר! (${n})`, `Challenge! (${n})`) : L('תיגר!', 'Challenge!'), 'exp', 2.8); g.shake?.(.15);
    } });
  },
  arc_double_shot(c) {
    const p = c.p; play('bow_draw', { sp: 1.6 });
    runStd(c, {
      // Roy 30.10 ("no attack should look like another"): the pair flies one above the other in cold silver (it shared the pale
      // gold trail of Piercing Arrow, Scatter Shot and Hunter's Mark), the second string a little higher
      launch(c, from, dir, i) { play('bow_twang', { vol: 1, sp: i ? 1.25 : 1 }); const m = ARROW(c.g.jobArms?.arrowSpec?.()); m.position.set(from.x, from.y + (i % 2 ? .32 : -.05), from.z); const ent = c.kit.add(m, 2); c.kit.trail(() => (ent.dead ? null : m.position), { color: i % 2 ? '#ffffff' : '#bfd8ff', size: .06, life: .26, dur: 1, every: .012 }); return ent; },
      contact(c, at, foe) { play('arrow_hit', 1); c.kit.flash({ x: at.x, y: at.y, z: at.z }, { color: '#cfe0ff', r: .8, life: .16 }); if (foe) c.kit.debris({ x: at.x, y: at.y, z: at.z }, { n: 3, colors: ['#e8d8b8', '#8a6a4a'], size: .05, speed: 2.5, up: 2, life: .4 }); },
    });
    void p;
  },
  arc_piercing_arrow(c) { // Roy 05.11: Ricochet Arrow (was Piercing Arrow's line): the first arrow, then the bounces off that foe
    const p = c.p; play('bow_draw', { sp: 1.1 });
    runStd(c, {
      impact(c, h, ctr, foes) {
        const from = h.cond === 'others' ? c.primary : null;
        for (const f of foes) {
          const b = { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * .55, z: f.pos.z };
          if (!from) { play('bow_twang', 1.1); flyArrow(c, hand(p), b, { speed: 80, trail: '#8af0d0' }); }
          else { flyArrow(c, { x: from.pos.x, y: from.pos.y + (from.T?.height || 1.8) * .55, z: from.pos.z }, b, { speed: 55, trail: '#bff0e0', spiral: '#8af0d0' }); }
          c.kit.flash(b, { color: '#bff0e0', r: from ? .8 : 1.1, life: .18 }); c.g.fx?.spawn?.(V3(b.x, b.y, b.z), 5, { colors: ['#8af0d0', '#ffffff'], speed: 3, gravity: 0, life: .3, size: .08 });
        }
        if (foes.length) play(from ? 'parry' : 'arrow_hit', from ? .45 : .9); // (a glancing ping on each bounce)
      },
    });
  },
  arc_hunters_mark(c) {
    const p = c.p, g = c.g, R = c.e.range;
    const tg = alive(c.tgt) && flat(c.tgt.pos, p.pos) <= R ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: R, arc: 1.6, cap: 1 })[0];
    if (tg) { p.facing = Math.atan2(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z); c.origin.f = p.facing; }
    play('bow_draw', { sp: 1.3 });
    c.at(.3, 'launch', () => {
      const a = hand(p), b = tg ? { x: tg.pos.x, y: tg.pos.y + (tg.T?.height || 1.8) * .6, z: tg.pos.z } : ahead(p, R, 1.3); play('bow_twang', 1);
      flyArrow(c, a, b, { speed: 55, trail: '#ffe08a' });
      c.at(.3 + Math.min(.4, flat(a, b) / 55), 'impact', () => {
        if (!alive(tg)) return; T1S.mark(g, tg); play('magic', .8); play('bell', .4);
        c.kit.runes({ x: tg.pos.x, y: tg.pos.y + (tg.T?.height || 1.8) * .5, z: tg.pos.z }, { n: 5, r: .9, color: '#ffe08a', life: 1.1, rise: 1 });
        T1S.markFx(g, tg);
      });
    });
    c.finish(1);
  },
  arc_snare_arrow(c) {
    play('bow_draw', { sp: 1 });
    runStd(c, {
      launch(c, from) {
        play('bow_twang', 1.2);
        const grp = new THREE.Group(), m = ARROW(c.g.jobArms?.arrowSpec?.()); grp.add(m); // the arrow, and the cord's two weights spinning round it
        const wts = []; for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.07, 0), new THREE.MeshBasicMaterial({ color: '#7a6a5a' })); b.material.userData.own = true; b.geometry.userData.own = true; grp.add(b); wts.push(b); }
        grp.position.set(from.x, from.y, from.z);
        const ent = c.kit.add(grp, 2, (e, k, dt) => { e.t2 = (e.t2 || 0) + dt * 14; wts.forEach((b, i) => b.position.set(Math.cos(e.t2 + i * PI) * .32, Math.sin(e.t2 + i * PI) * .32, -.2)); });
        c.kit.trail(() => (ent.dead ? null : grp.position), { color: '#c8b090', size: .05, life: .25, dur: 1, every: .015 });
        return ent;
      },
      contact(c, at, foe) {
        play('arrow_hit', 1); play('heavy_swing', .4);
        c.kit.shock({ x: at.x, y: at.y, z: at.z }, { color: '#c8b090', r0: .2, r1: 1.4, life: .35 });
        if (foe) { c.kit.groundMark(foe.pos, { kind: 'sigil', color: '#c8a070', r: 1.1, life: 2.1, fade: .25 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; c.kit.debris({ x: foe.pos.x + Math.sin(a) * .7, y: foe.pos.y + .3, z: foe.pos.z + Math.cos(a) * .7 }, { n: 2, colors: ['#7a6a5a', '#c8b090'], size: .08, speed: 1, up: 1, life: .5 }); } }
      },
    });
  },
  arc_scatter_shot(c) {
    const p = c.p; play('bow_draw', { sp: 1.4 });
    runStd(c, {
      windup(c) { c.at(.28, null, () => { const a = hand(p); play('bow_twang', 1.2); play('bow_twang', .8); for (let i = 0; i < 5; i++) { const ang = (i - 2) * .14, b = { x: p.pos.x + Math.sin(p.facing + ang) * 8.5, y: a.y - .2, z: p.pos.z + Math.cos(p.facing + ang) * 8.5 }; flyArrow(c, a, b, { speed: 48, trail: i % 2 ? '#ffb060' : '#ff8a3a' }); }
        // Roy 30.10: a burst of amber splinters fanning off the bow (the fan of five had the same pale gold trail as the single shots)
        for (let i = 0; i < 9; i++) { const ang = p.facing + (i - 4) * .09; c.g.fx?.spawn?.(V3(a.x + Math.sin(ang) * .5, a.y, a.z + Math.cos(ang) * .5), 1, { colors: ['#ffb060', '#ff8a3a', '#fff2c0'], speed: 3.5, gravity: 2, life: .3, size: .07, spread: .2 }); } }); },
      impact(c, h, ctr, foes) { for (const f of foes) { c.kit.flash({ x: f.pos.x, y: f.pos.y + 1, z: f.pos.z }, { color: '#ffb060', r: .9, life: .18 }); } if (foes.length) play('arrow_hit', 1.1); },
    });
  },
  arc_backstep_shot(c) {
    const p = c.p, g = c.g;
    play('dash_zip', .8);
    runStd(c, {
      windup(c) {
        const o = c.origin, bx = -Math.sin(o.f), bz = -Math.cos(o.f), D = 6, T = .26; let went = 0; c.liftOwner = true;
        p.inv = Math.max(p.inv || 0, .32);
        c.kit.afterimage(p.rig, { color: '#d8f4ff', op: .5, life: .4 });
        c.kit.add(null, T + .02, (e, k, dt) => { const st = Math.min(D - went, D / T * dt); if (st > 0 && !p.moveBy(bx * st, bz * st)) went = D; else went += st; p.lift = Math.sin(Math.min(1, went / D) * PI) * 1.1; if (went >= D) { p.lift = 0; return false; } });
        c.at(T + .03, null, () => { p.lift = 0; c.kit.shock(p.pos, { color: '#d8f4ff', r0: .3, r1: 1.4, life: .3 }); g.fx?.spawn?.(V3(p.pos.x, p.pos.y + .2, p.pos.z), 10, { colors: ['#d8f4ff', '#ffffff', '#a8c8a0'], speed: 3, life: .5, gravity: 2, size: .1, spread: 1 }); });
      },
      launch(c, from) { play('bow_twang', 1.1); const m = ARROW(c.g.jobArms?.arrowSpec?.()); m.position.set(from.x, from.y, from.z); const ent = c.kit.add(m, 2); c.kit.trail(() => (ent.dead ? null : m.position), { color: '#d8f4ff', size: .07, life: .22, dur: 1, every: .012 }); return ent; },
      contact(c, at, foe) { play('arrow_hit', 1); c.kit.flash({ x: at.x, y: at.y, z: at.z }, { color: '#d8f4ff', r: 1, life: .18 }); void foe; },
    });
  },
  arc_ember_arrows(c) {
    const p = c.p, g = c.g;
    T1S.emberUntil = (g.time || 0) + 8; play('fire', .7); play('proc_burn', .8);
    c.kit.runes(p.pos, { n: 5, r: 1, color: '#ff8a3a', life: .9, rise: 1 });
    c.kit.shock(p.pos, { color: '#ff8a3a', r0: .3, r1: 1.8, life: .4 });
    // the bow burns while it lasts (small flames at her hands)
    c.kit.raw.add(null, 8, () => { if (p.dead || (g.time || 0) > T1S.emberUntil) return false; if (Math.random() < .55) { const h = hand(p, Math.random() < .5 ? 'R' : 'L'); g.fx?.spawn?.(h, 1, { colors: ['#ff8a3a', '#ffd04a', '#ff5a1a'], speed: .5, gravity: -2.5, life: .35, size: .09 }); } });
    c.finish(.5);
  },
  rog_backstab(c) {
    const p = c.p, g = c.g, tg = alive(c.tgt) ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.4, arc: 1.6, cap: 1 })[0];
    const behind = !!tg && angDiff(Math.atan2(p.pos.x - tg.pos.x, p.pos.z - tg.pos.z), tg.facing || 0) > 2.094; // spec 10: "more than 120 degrees from where the foe faces"
    c.flags.behind = behind; if (behind) c.k *= 2;
    if (tg) { p.facing = Math.atan2(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z); const d = flat(tg.pos, p.pos) - (tg.radius || .5) - 1; if (d > .1) c.at(.04, null, () => p.moveBy(Math.sin(p.facing) * Math.min(3, d), Math.cos(p.facing) * Math.min(3, d))); }
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: '#9a8ad0', op: .45, life: .35 }); play('dash_zip', .6); },
      impact(c, h, ctr, foes) {
        for (const f of foes) {
          const at = { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * .55, z: f.pos.z };
          c.kit.flash(at, { color: behind ? '#ff5a8a' : '#9a8ad0', r: behind ? 1.6 : 1, life: .22 });
          if (behind) { T1S.expose(g, f); g.floatAt?.(f.pos, L('מאחור!', 'Behind!'), 'crit', 2.8, { word: 'BEHIND' }); c.kit.groundMark(f.pos, { kind: 'sigil', color: '#ff5a8a', r: 1, life: 1.2 }); play('proc_execute', .7); g.hitstop?.(.06); }
        }
        play('swing3', .7);
      },
    });
  },
  rog_cutpurse(c) {
    const p = c.p, g = c.g;
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: '#ffd24a', op: .4, life: .3 }); play('dash_zip', .6); },
      impact(c, h, ctr, foes) {
        for (const f of foes) {
          const at = { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * .55, z: f.pos.z }; c.kit.flash(at, { color: '#ffd24a', r: 1.1, life: .2 });
          const stolen = T1S.cutpurse(g, f);
          if (stolen.d) { g.fx?.spawn?.(V3(at.x, at.y, at.z), 12, { colors: ['#ffd24a', '#fff2b0', '#c8902a'], speed: 3, life: .7, gravity: 6, size: .1 }); play('pickup', .8); }
          if (stolen.buff) { c.kit.shock(f.pos, { color: '#ff5ad8', r0: .4, r1: 1.6, life: .35 }); play('magic', .6); }
        }
        play('swing3', .7);
      },
    });
  },
  mag_hecate_spark(c) { T1S.spark(c.g, c.tgt, true); c.finish(.3); },
  mag_static_bolt(c) {
    const p = c.p, g = c.g; play('lightning', .5); play('wand_cast', .8);
    c.kit.runes(p.pos, { n: 4, r: .8, color: '#bfe4ff', life: .5, rise: .6 });
    runStd(c, {
      impact(c, h, ctr, foes) {
        const from = h.cond === 'others' ? c.primary : null;
        for (const f of foes) {
          const a = from ? { x: from.pos.x, y: from.pos.y + 1.2, z: from.pos.z } : hand(p), b = { x: f.pos.x, y: f.pos.y + (f.T?.height || 1.8) * .55, z: f.pos.z };
          bolt(c, a, b); bolt(c, a, b, '#8ac8ff', .16, .04); c.kit.flash(b, { color: '#e8f4ff', r: 1.2, life: .18 });
          T1S.shock(g, f);
        }
        if (foes.length) { play('thunder_bolt', from ? .5 : .8); g.flash?.(.06, '#d8ecff'); }
      },
    });
  },
  mag_blink(c) {
    const p = c.p, g = c.g, f = p.facing, dx = Math.sin(f), dz = Math.cos(f), from = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    c.kit.afterimage(p.rig, { color: '#b08aff', op: .6, life: .45 });
    c.kit.flash({ x: from.x, y: from.y + 1, z: from.z }, { color: '#b08aff', r: 1.6, life: .25 });
    play('magic', 1); play('dash_zip', .7);
    c.at(.06, 'launch', () => {
      let went = 0; while (went < 8) { if (!p.moveBy(dx * .5, dz * .5)) break; went += .5; }
      p.inv = Math.max(p.inv || 0, .25);
      const to = p.pos; c.kit.flash({ x: to.x, y: to.y + 1, z: to.z }, { color: '#e0ccff', r: 1.6, life: .25 }); c.kit.shock(to, { color: '#b08aff', r0: .2, r1: 1.6, life: .35 });
      for (let i = 0; i <= 6; i++) { const k = i / 6; g.fx?.spawn?.(V3(from.x + (to.x - from.x) * k, from.y + 1, from.z + (to.z - from.z) * k), 2, { colors: ['#b08aff', '#e0ccff', '#ffffff'], speed: .8, life: .4, gravity: -1, size: .09 }); }
    });
    c.finish(.4);
  },
  mag_mana_ward(c) {
    const p = c.p, g = c.g; T1S.wardUntil = (g.time || 0) + 6; play('heal_call', .7); play('magic', .7);
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), new THREE.MeshBasicMaterial({ color: '#5ad8e0', transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, wireframe: true }));
    m.material.userData.own = true; m.geometry.userData.own = true;
    c.kit.raw.follow(m, () => ({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z }), 6, (e, k, dt) => { if (p.dead || (g.time || 0) > T1S.wardUntil) return false; m.rotation.y += dt * 1.2; m.material.opacity = .16 + .08 * Math.sin((g.time || 0) * 5) + (T1S.wardHit = Math.max(0, (T1S.wardHit || 0) - dt * 2)) * .4; });
    c.kit.runes(p.pos, { n: 6, r: 1.2, color: '#5ad8e0', life: 1, rise: .9 });
    c.finish(.5);
  },
};
// the icons (24 px, the catalog's tile and frame round them)
const ICON = {
  war_shield_bash(d, c) { d.disk(10, 12, 7, '#8a5a2a'); d.disk(10, 12, 5.5, '#c8902a'); d.disk(10, 12, 2, '#ffe9a0'); d.line(16, 6, 21, 3, '#ffffff'); d.line(17, 10, 22, 9, c); d.line(16, 15, 21, 18, '#ffffff'); },
  war_challenge(d, c) { d.disk(12, 13, 6.5, '#8a5a2a'); d.disk(12, 13, 5, '#c8902a'); for (let i = 0; i < 7; i++) { const a = -PI / 2 + (i - 3) * .38; d.line(12 + Math.cos(a) * 8, 13 + Math.sin(a) * 8, 12 + Math.cos(a) * 11, 13 + Math.sin(a) * 11, i % 2 ? c : '#ffe08a'); } d.poly([[9, 11], [15, 11], [12, 17]], '#ff5a3a'); },
  arc_double_shot(d, c) { for (const y of [8, 15]) { d.line(3, y + 3, 19, y - 3, '#c8a878'); d.poly([[18, y - 5], [22, y - 4.5], [19, y - 1]], '#e8e8e8'); d.line(3, y + 3, 5, y + 5, '#ffffff'); } d.p(21, 4, c); },
  arc_piercing_arrow(d, c) { d.line(2, 20, 11, 8, '#c8a878'); d.poly([[10, 5], [14, 7], [11, 10]], '#ffffff'); d.disk(12, 7, 2.6, '#bff0e0'); for (const [x, y] of [[19, 4], [21, 13], [16, 20]]) { d.line(12, 7, x, y, '#8af0d0'); d.disk(x, y, 2.2, '#e8e0d0'); d.disk(x, y, 1.2, '#c8302a'); } d.p(3, 21, c); }, // (Roy 05.11: an arrow head with three bounces off it)
  arc_hunters_mark(d, c) { d.ring(12, 12, 8, c); d.ring(12, 12, 4.5, '#ffe9a0'); d.disk(12, 12, 1.5, '#ff5a3a'); d.line(12, 1, 12, 6, c); d.line(12, 18, 12, 23, c); d.line(1, 12, 6, 12, c); d.line(18, 12, 23, 12, c); },
  arc_snare_arrow(d, c) { for (let i = 0; i < 4; i++) { d.line(3 + i * 4, 10, 3 + i * 4, 22, '#a8906a'); d.line(2, 11 + i * 3.6, 16, 11 + i * 3.6, '#a8906a'); } d.line(8, 15, 20, 3, '#c8a878'); d.poly([[18, 2], [23, 1], [21, 6]], '#e8e8e8'); void c; }, // (Roy 30.10, no look-alikes: an arrow over a hunter's net)
  arc_scatter_shot(d, c) { for (let i = 0; i < 5; i++) { const a = -PI / 4 + (i - 2) * .3, x1 = 4 + Math.cos(a) * 17, y1 = 20 + Math.sin(a) * 17; d.line(4, 20, x1, y1, i === 2 ? '#ffffff' : '#c8a878'); d.disk(x1, y1, 1.2, '#e8e8e8'); } d.disk(4, 20, 2, c); },
  arc_backstep_shot(d, c) { for (const x of [3, 8]) { d.line(x + 4, 13, x, 17, c, 2); d.line(x, 17, x + 4, 21, c, 2); } d.line(8, 11, 21, 4, '#c8a878'); d.poly([[19, 2], [23, 3], [20, 6]], '#e8e8e8'); d.line(8, 11, 9, 13, '#ffffff'); }, // (Roy 30.10, no look-alikes: a step back (the chevrons) and a shot)
  arc_ember_arrows(d, c) { for (const [x, y] of [[4, 21], [8, 22], [12, 22]]) { d.line(x, y, x + 8, y - 14, '#c8a878'); d.poly([[x + 6, y - 15], [x + 11, y - 18], [x + 10, y - 12]], '#ff8a3a'); d.disk(x + 9, y - 15, 1.8, '#ffe06a'); } d.poly([[3, 14], [7, 9], [6, 13], [10, 10], [8, 16]], '#ff5a1a'); d.p(6, 13, c); }, // (Roy 30.10, no look-alikes: a sheaf of three burning arrows)
  rog_backstab(d, c) { d.poly([[4, 6], [12, 4], [16, 10], [12, 20], [5, 18]], '#3a3050'); d.line(20, 20, 11, 9, '#e8ecf2'); d.line(21, 21, 18, 18, '#6a4a2a'); d.disk(11, 10, 2, '#ff5a8a'); void c; },
  rog_cutpurse(d, c) { d.disk(10, 15, 6, '#8a6a3a'); d.rect(8, 8, 4, 3, '#6a4a2a'); d.disk(17, 9, 2.5, '#ffd24a'); d.disk(20, 13, 2, '#ffd24a'); d.line(4, 4, 14, 12, c); d.p(17, 9, '#fff2b0'); },
  mag_hecate_spark(d, c) { d.disk(8, 16, 3, '#ff8a3a'); d.disk(16, 16, 3, '#bff0ff'); d.disk(12, 8, 3, '#bfe4ff'); d.disk(12, 13, 2, '#ffffff'); d.ring(12, 13, 9, c); },
  mag_static_bolt(d, c) { d.poly([[11, 2], [6, 12], [10, 12], [7, 22], [17, 9], [12, 9], [15, 2]], c); d.line(11, 4, 8, 11, '#ffffff'); d.line(17, 9, 22, 6, c); d.line(17, 9, 21, 15, c); },
  mag_blink(d, c) { d.disk(6, 14, 4, '#4a2a6a'); d.disk(18, 10, 4, c); d.disk(18, 10, 2, '#ffffff'); for (let i = 0; i < 4; i++) d.p(9 + i * 2, 13 - i, '#e0ccff'); },
  mag_mana_ward(d, c) { d.ring(12, 12, 9, c); d.ring(12, 12, 7, '#5ad8e0'); d.disk(12, 12, 3.5, '#2a5a8a'); d.p(11, 11, '#ffffff'); },
};

// ------------------------------------------------------------------------------------------- statuses (12.1), shared state
// e._t1 = { sunder, mark, expose: {until, n}, chill: {n, until}, shock, taunt } (game seconds)
export const T1S = { emberUntil: -1, wardUntil: -1, sparkEl: 0, lastSpark: -9, g: null };
const st = (e) => (e._t1 ||= {});
const now = () => T1S.g?.time || 0;
T1S.sunder = (g, e) => { st(e).sunder = now() + STATUS.sunder.dur; };
T1S.mark = (g, e) => { st(e).mark = now() + STATUS.mark.dur; e.revealUntil = now() + STATUS.mark.dur; };
T1S.expose = (g, e) => { st(e).expose = { until: now() + STATUS.expose.dur, n: STATUS.expose.n }; };
T1S.shock = (g, e) => { st(e).shock = now() + STATUS.shock.dur; };
T1S.taunt = (g, e) => {
  const boss = !!(e.boss || e.T?.boss), d = boss ? STATUS.taunt.boss : STATUS.taunt.dur; st(e).taunt = now() + d;
  if (['idle', 'lurk', 'return', 'wander'].includes(e.state)) e.state = 'chase';
  e.faceTo?.(g.player.pos, 1); e.tauntBy = g.player;
};
// chill: a layer slows; the third freezes 1.5 s (a boss: 20% slower instead, 12.1)
T1S.chill = (g, e, core) => {
  const s = st(e), c = s.chill && s.chill.until > now() ? s.chill : (s.chill = { n: 0, until: 0 });
  c.n++; c.until = now() + STATUS.chill.dur; e.slowBy?.(Math.min(.45, .15 * c.n), STATUS.chill.dur);
  if (c.n >= STATUS.chill.n) {
    c.n = 0; const fake = pseudo(g, 'skill_008', '#bff0ff');
    core?.cc(fake, e, { k: 'freeze', dur: STATUS.chill.freeze, elite: .5, bossSlow: [STATUS.chill.bossSlow, STATUS.chill.freeze] });
    g.floatAt?.(e.pos, L('קפוא!', 'Frozen!'), 'miss', (e.T?.height || 2) + .3);
  }
};
// Cutpurse: drachmas from people (once a foe), and one of the foe's blessings
T1S.cutpurse = (g, e) => {
  const out = { d: 0, buff: null }, H = g.hero, s = st(e);
  if (!s.robbed && planOf(e.type, e.T || {}) === 'humanoid' && H) { s.robbed = true; out.d = Math.round((4 + (e.level || 1) * 1.5) * (.8 + Math.random() * .4)); H.addItem('drachma', out.d); g.floatAt?.(e.pos, `+${out.d} ₯`, 'exp', 2.6); }
  const t0 = now();
  if (e.buffUntil > t0) { e.buffUntil = 0; e.buffK = 1; if (e.slow < 0) e.slow = 0; out.buff = 'rage'; }
  else if (e.shellUntil > t0) { e.shellUntil = 0; out.buff = 'shell'; }
  else if (e.wallUntil > t0) { e.wallUntil = 0; out.buff = 'wall'; }
  if (out.buff) g.floatAt?.(e.pos, L('החיזוק נגנב', 'Blessing stolen'), 'miss', (e.T?.height || 2) + .5);
  return out;
};
// a stand-in cast for a status the core applies outside a skill's own cast (a spark's burn, the third chill)
function pseudo(g, id, color) { return { id, k: kOf(g, id), s: SKILLS[id], e: CAT[id] || SKILLS[id]?.cat || {}, color, g, p: g.player, done: false, hitsOn: new Map() }; }
// the hunter's mark on a foe: a gold sigil turning over its head while it lasts
T1S.markFx = (g, e) => {
  const core = g.skillCore; if (!core) return;
  const m = new THREE.Mesh(new THREE.RingGeometry(.22, .32, 4), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  m.material.userData.own = true; m.geometry.userData.own = true;
  core.kit.add(m, STATUS.mark.dur, (en, k) => { if (!alive(e) || !(st(e).mark > now())) return false; m.position.set(e.pos.x, e.pos.y + (e.T?.height || 1.8) + .55 + Math.sin(now() * 3) * .08, e.pos.z); m.rotation.y += .05; m.material.opacity = k > .85 ? (1 - k) / .15 : .95; });
};
// the 12.4 cap: everything "more damage taken" on one foe, +30% at most (Prophecy's mark counts in it: Enemy.damage x1.25)
function takenMul(e) {
  const s = e?._t1; if (!s) return 1;
  const t0 = now(); let add = 0;
  if (s.sunder > t0) add += (e.stunT > 0 || (e.slow >= 1 && e.slowT > 0)) ? STATUS.sunder.ctl : STATUS.sunder.add;
  if (s.mark > t0) add += STATUS.mark.add;
  const room = Math.max(0, STATUS.cap - (e.marked > t0 ? .25 : 0));
  return 1 + Math.min(room, add);
}

// ------------------------------------------------------------------------------------------- the job level's numbers
const jobOf = (id) => T1[id]?.job;
function kOf(g, id) { const L0 = g.hero?.level || 1; return tierK(L0, T1[id]?.tier || 1) * (JOB_MUL[jobOf(id)] || 1); } // (by the skill's own tier: jobt1data.js)
const ORIG = {}; // an old skill's numbers as the campaign has them (what the online ones are worked out from)
function remember(id) { const s = SKILLS[id]; if (!s || ORIG[id]) return; ORIG[id] = { ...s, hits: s.hits }; }

export function installJobT1(g, { ui } = {}) {
  if (g.jobT1) return g.jobT1;
  T1S.g = g;
  // ---- the new skills: SKILLS records, casts, packs, icons
  for (const d of NEW) {
    const T = T1[d.id], e = { ...d, lvl: T.lvl, cost: T.cost, budget: +budgetOf(d).toFixed(3), slot: 'job', seg: 0, mana: manaFor(T.cost, T.lvl, 1), cdS: T.cd || .01, k: tierK(T.lvl, 1), ready: true, vfx: 'vfx_' + d.id, sfx: 'sfx_' + d.id, icon: 'icon_' + d.id };
    const s = toSkill(e);
    s.anim = d.anim; s.source = SRC; s.cd = T.cd; s.unlock = T.lvl; s.onMove = !!d.onMove; s.carry = !!d.carry; s.jobT1 = true; s.tags = d.tags;
    if (d.id === 'mag_hecate_spark') s.onCast = (gg) => T1S.spark(gg, null, true) !== false; // (on the bar too: one spark, as the basic blow)
    SKILLS[d.id] = s;
    PACKS[d.id] = { run: RUN[d.id], icon: ICON[d.id] };
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
  }
  // ---- Hermes' Stride (`dash`, the winged boot): ONLY speed (Roy 09.11: "not every skill needs to give DMG"). The campaign keeps its dash;
  // online it is a self blessing cast on the move: no blow, no projectile, no damage number, no hit star. Same id, same slot, same saved
  // points. Its cooldown and mana are the table's (T1.dash; the mana halving is skillrules.js's, once).
  const stride = SKILLS.dash;
  if (stride) {
    for (const f of ['power', 'range', 'width']) stride[f] = undefined;
    Object.assign(stride, { speed: STRIDE.speed, time: STRIDE.time, buff: true, onMove: true, anim: 'cast', dur: .4, jobT1: true,
      desc: L(`מגפי הרמס המכונפים: מהירות הריצה שלך גבוהה ב־${Math.round(STRIDE.speed * 100)}% למשך ${STRIDE.time} שניות. הכישור נותן מהירות בלבד: בלי נזק ובלי פגיעה.`,
        `Hermes' winged boots: you run ${Math.round(STRIDE.speed * 100)}% faster for ${STRIDE.time} s. It gives speed only: no damage and no hit.`,
        `Las botas aladas de Hermes: corres un ${Math.round(STRIDE.speed * 100)} % más rápido durante ${STRIDE.time} s. Solo da velocidad: sin daño y sin golpe.`) });
    let trail = null;
    addCast('dash', (gg, p, sk) => {
      let done = false;
      return (dt, k) => {
        if (done || k < .25) return; done = true;
        const fx = gg.skillFx, H = gg.hero; if (!fx || !H) return;
        bless(gg, 'stride', { speed: sk.speed }, sk.time, '#ffd24a', t(L(`+${Math.round(sk.speed * 100)}% מהירות`, `+${Math.round(sk.speed * 100)}% speed`, `+${Math.round(sk.speed * 100)} % velocidad`)));
        fx.ring(p.pos, { r0: .3, r1: 1.7, color: '#ffd24a', life: .4 });
        fx.windTrail(p, .7, { color: '#ffd24a', deep: '#6a4a9a' });
        gg.fx.spawn(new THREE.Vector3(p.pos.x, p.pos.y + .2, p.pos.z), 14, { colors: ['#ffd24a', '#fff2b0', '#6a4a9a', '#2a1a40'], speed: 2.6, gravity: -1, life: .6, size: .1, spread: .5 });
        if (trail) trail.t = 1e9; // (a recast replaces the old trail)
        const last = p.pos.clone(); let acc2 = 0;
        trail = fx.add(null, sk.time, (e, kk, d2) => { // gold and shadow dust shed at her heels while the blessing lasts and she moves
          if (p.dead || !fx.buffs?.some((b) => b.id === 'stride')) return false;
          const moved = last.distanceTo(p.pos); last.copy(p.pos);
          if (moved > 0.01 && (acc2 += d2) > .05) { acc2 = 0; gg.fx.spawn(new THREE.Vector3(p.pos.x, p.pos.y + .15, p.pos.z), 2, { colors: ['#ffd24a', '#fff2b0', '#6a4a9a'], speed: .5, gravity: -.4, life: .5, size: .09, spread: .3 }); }
          return true;
        });
      };
    });
  }
  // ---- the old ones: remembered as they are, re-numbered as she plays (refresh)
  for (const id of Object.keys(T1)) if (!NEW_BY[id]) remember(id);
  for (const id of Object.keys(T1)) { const s = SKILLS[id]; if (!s) continue; s.needs = null; s.jobNeeds = T1[id].needs || null; } // (7.3: the weapon each needs is the job lock's, below; castSkill's own check stays out of it)

  // ---- the numbers by her job level: cooldown, mana, damage (7.1, 7.2)
  let key = '';
  const refresh = (force) => {
    const H = g.hero; if (!H) return;
    const L0 = H.level || 1, W = H.W, unit = W ? skillBase(W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1) : 1;
    const k2 = `${L0}|${H.weapon}|${Math.round(unit * 100)}|${g.jobs?.active}`; if (k2 === key && !force) return; key = k2;
    for (const [id, T] of Object.entries(T1)) {
      const s = SKILLS[id]; if (!s) continue;
      const K = tierK(L0, T.tier || 1) * (JOB_MUL[T.job] || 1); // (the skill's own tier window: jobt1data.js)
      s.cd = T.cd; s.mana = T.ult ? 250 : manaFor(T.cost, L0, T.tier || 1); // (7.2: an ultimate (the warrior's tiers 2-5 join T1) costs a flat 250; manaFor here left it at its cost x the level until warrior.js's next quarter second)
      const e = s.cat;
      if (e) { e.cdS = T.cd || .01; e.mana = s.mana; e.k = K; }
      if (!T.beu) continue;
      const B = beuOf(id); // (13.4 knob 3: AOE_MUL on the skills that reach a crowd)
      if (e && (CAT[id] || NEW_BY[id])) { // a Path of Ascent skill moved to a job (or a new one): its blows and its burn scaled to the table's budget
        const b0 = (e._b0 ||= { budget: e.budget, hits: (e.hits || []).map((h) => h.beu), dot: e.dot?.beu });
        const f = B / b0.budget; (e.hits || []).forEach((h, i) => { h.beu = +(b0.hits[i] * f).toFixed(4); }); if (e.dot) e.dot.beu = +(b0.dot * f).toFixed(4); e.budget = B;
        s.power = +((e.hits?.[0]?.beu || 0) * K).toFixed(3);
      } else if (OLD_HITS[id]) { // an old skill: its power fields so its blows on one foe come to (1 - dot share) of the budget
        const o = ORIG[id], M = OLD_HITS[id], per = typeof M.per === 'function' ? M.per(o) : M.per, share = M.dot?.share || 0;
        const f = B * K * (1 - share) / Math.max(.001, o.power * per);
        for (const fl of M.fields) if (o[fl] != null) s[fl] = +(o[fl] * f).toFixed(4);
        if (M.dot) { // the damage over time: flat dps in the campaign (x lvlMul); here the rest of the budget, in her own numbers
          const tm = typeof M.dot.time === 'function' ? M.dot.time(o) : o[M.dot.time] || 4, lvlMul = 1 + (L0 - 1) * .06;
          s[M.dot.field] = +(B * K * share * unit / (tm * lvlMul)).toFixed(3);
        }
      }
    }
    // the mage's spells are spells (7.3: tag magic)
    for (const id of ['fireball', 'skill_002', 'skill_008', 'skill_073']) { const e = SKILLS[id]?.cat; if (e && !(e.tags || []).includes('magic')) e.tags = [...(e.tags || []), 'magic']; }
  };
  let acc = 0;
  g.updaters?.push({ fn: (dt) => { if ((acc += dt) < .5) return; acc = 0; refresh(); hookCore(); } });
  setTimeout(() => refresh(true), 0);

  // ---- the weapon each skill needs (7.3) joins the job lock (jobs.js skillLock: 'job' | 'tier' | 'path' | 'weapon' | 'arrows')
  const styleOf = () => g.hero?.W?.style, catNow = () => catOf(g.hero?.weapon);
  const MEETS = {
    reach: () => NEEDS.reach.includes(styleOf()),
    twohand: () => NEEDS.twohand.includes(styleOf()),
    shield: () => hasShield(g.hero),
    sword: () => NEEDS.sword.includes(styleOf()),
    bow: () => ['bow', 'greatbow'].includes(catNow()),
    short: () => ['dagger', 'rogPair'].includes(catNow()) || ['dagger', 'dual'].includes(styleOf()),
    magic: () => ['wand', 'staff'].includes(catNow()),
  };
  const NEED_TEXT = {
    reach: L('הכישור הזה דורש חנית או רומח.', 'This skill needs a spear or a polearm.'),
    twohand: L('הכישור הזה דורש נשק דו־ידני.', 'This skill needs a two-handed weapon.'),
    shield: L('הכישור הזה דורש מגן.', 'This skill needs a shield.'),
    sword: L('הכישור הזה דורש חרב.', 'This skill needs a sword.'),
    bow: L('הכישור הזה דורש קשת.', 'This skill needs a bow.'),
    short: L('הכישור הזה דורש פגיון או זוג להבים.', 'This skill needs a dagger or a pair of blades.'),
    magic: L('הכישור הזה דורש שרביט או מטה.', 'This skill needs a wand or a staff.'),
  };
  for (const [k, v] of Object.entries(NEED_TEXT)) JX.lock['need_' + k] = v;
  const hookJobs = () => {
    const J = g.jobs; if (!J || J._t1) return; J._t1 = true;
    const lock0 = J.skillLock;
    J.skillLock = (id) => { const r = lock0(id); if (r || !J.active) return r; const n = T1[id]?.needs; return n && MEETS[n] && !MEETS[n]() ? 'need_' + n : null; };
    J.needsMet = (id) => { const n = T1[id]?.needs; return !n || !MEETS[n] || MEETS[n](); };
    // the oath's gifts (7.3, 15.2-15.5): the job's two first skills (the mage: her basic spell too), on the bar if there is room.
    // Given once a job, when it is the active one (the first oath at once; a second job when she first switches to it, since
    // its skills live in its own kit; a character sworn before phase 6 gets them too)
    J.giveFree = (jobId) => {
      const H = g.hero; if (!H) return [];
      const got = [];
      for (const id of FREE[jobId] || []) { if (!SKILLS[id] || H.skills.includes(id)) continue; H.skills.push(id); got.push(id); const i = H.slots.indexOf(null); if (i >= 0 && id !== 'mag_hecate_spark') H.slots[i] = id; }
      if (got.length) { ui?.toast?.(t(L(`מתנת השבועה: ${got.map((id) => SKILLS[id].name.he).join(', ')}`, `The oath's gift: ${got.map((id) => SKILLS[id].name.en).join(', ')}`)), 6000); J.refresh?.(); }
      return got;
    };
  };
  hookJobs();
  g.updaters?.push({ fn: () => { hookJobs(); const J = g.jobs; if (!J?.active || !g.hero || g.state !== 'play' || !g.flags) return; const F = (g.flags.t1Free ||= {}); if (!F[J.active]) { F[J.active] = 1; J.giveFree(J.active); g.autosave?.(); } } });

  // ---- the statuses on every blow: the items' pre (main.js hitEnemy asks it for every hit, basic or skill) and crit
  let cur = null; // the blow being dealt now (its extra: el, tags), set round g.hitEnemy
  const wrapItems = (v) => {
    if (!v || v._t1) return; v._t1 = true;
    const pre0 = v.pre.bind(v), crit0 = v.critAdd.bind(v), hurt0 = v.hurt.bind(v);
    v.pre = (e, info = {}) => {
      const P = pre0(e, info); if (!e?._t1) return P;
      let k = takenMul(e); const s = e._t1, t0 = now();
      if (s.expose && s.expose.until > t0 && s.expose.n > 0) { s.expose.n--; if (info.crit) k *= 1 + STATUS.expose.critDmg; }
      if (cur?.el === 'lightning' && s.shock > t0) { s.shock = 0; k *= 1 + STATUS.shock.add; T1S.jump = e; }
      return k === 1 ? P : { ...P, mul: P.mul * k };
    };
    v.critAdd = (e) => crit0(e) + (e?._t1?.mark > now() && g.jobs?.active === 'archer' ? STATUS.mark.crit : 0);
    // Mana Ward: 30% of the blow off her mana (as long as there is mana); after her guard, before it lands (entities.js)
    v.hurt = (amount, from) => {
      let a = hurt0(amount, from); const H = g.hero;
      if (H && T1S.wardUntil > now() && a > 0) { const want = a * .3, take = Math.min(want, H.mp); H.mp -= take; a -= take; T1S.wardHit = 1; if (H.mp < 1) T1S.wardUntil = -1; g.syncHud?.(); }
      return a;
    };
  };
  const D = Object.getOwnPropertyDescriptor(g, 'items');
  let items = g.items; wrapItems(items);
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => (D?.get ? D.get() : items), set: (v) => { if (D?.set) D.set(v); else items = v; wrapItems(D?.get ? D.get() : v); } });
  // the blow's own extra (el), and the shock's jump to one more foe (12.1: "the next lightning blow +20% and jumps")
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    const was = cur; cur = extra; T1S.jump = null;
    let r; try { r = hit0(e, mul, heavy, from, extra); } finally { cur = was; }
    const j = T1S.jump; T1S.jump = null;
    if (j && !extra.jumped) { let best = null, bd = 6; for (const f of g.enemies || []) { if (f === j || !alive(f)) continue; const d = flat(f.pos, j.pos); if (d < bd) { bd = d; best = f; } } if (best) { const core = g.skillCore; if (core) { const c = pseudo(g, 'mag_static_bolt', '#bfe4ff'); bolt({ kit: core.kit }, { x: j.pos.x, y: j.pos.y + 1.2, z: j.pos.z }, { x: best.pos.x, y: best.pos.y + 1.2, z: best.pos.z }); void c; } g.hitEnemy(best, mul, heavy, j.pos, { ...extra, jumped: true }); } }
    return r;
  };
  // Ember Arrows: every arrow (her basic shots, her bow skills) leaves a burn of 3 pulses (12.1 burn, 3-5 s)
  const EMBER = { kind: 'burn', n: 3, every: 1, beu: .05, rule: 'refresh', max: 1 };
  const ember = (e) => { const core = g.skillCore; if (!core || !alive(e) || !(T1S.emberUntil > now())) return; core.dot(pseudo(g, 'arc_ember_arrows', '#ff8a3a'), e, EMBER); };
  const basic0 = g.basicHit;
  if (basic0) g.basicHit = (e, mul, heavy, from, extra = {}) => { const r = basic0(e, mul, heavy, from, extra); if (extra.shot && r === true) ember(e); return r; };
  // the core's events: a bow skill's arrow carries the embers; a frost spell chills (once a cast a foe)
  let hooked = null;
  function hookCore() {
    const core = g.skillCore; if (!core || hooked === core) return; hooked = core;
    core.on((ev) => {
      if (ev.type !== 'strike' || ev.r !== true || !ev.cast) return;
      const c = ev.cast, e = c.e || {};
      if (e.arrow) ember(ev.e);
      if (e.el === 'ice' || c.id === 'skill_008') { const s = c.set('chill'); if (!s.has(ev.e)) { s.add(ev.e); T1S.chill(g, ev.e, core); } }
    });
  }

  // ---- Hecate's Spark (11, 7.1): the mage's basic spell in place of her basic blow, with a wand or a staff
  const sparkOn = () => {
    const H = g.hero, J = g.jobs; if (!H || J?.active !== 'mage' || !H.skills.includes('mag_hecate_spark') || !MEETS.magic()) return false;
    return H.mp >= (SKILLS.mag_hecate_spark?.mana || 3) && !J.skillLock?.('mag_hecate_spark');
  };
  const SPARK_EL = [['fire', '#ff8a3a', '#ffe06a'], ['ice', '#bff0ff', '#ffffff'], ['lightning', '#bfe4ff', '#8ac8ff']];
  const sparks = []; let sparksOn = false;
  T1S.spark = (gg, tgt, fromBar) => {
    const p = g.player, H = g.hero; if (!p || !H || p.dead) return false;
    if (fromBar && !sparkOn()) { if (H.mp < (SKILLS.mag_hecate_spark?.mana || 3)) g.floatAt?.(p.pos, 'MP', 'miss', 2.4); return false; }
    const t0 = now(), gap = Math.min(1, Math.max(.2, (t0 - T1S.lastSpark) / .75)); T1S.lastSpark = t0; // (a spark faster than the .75 s cast weighs less: never more than .8 BEU in .75 s)
    if (!fromBar) H.mp -= SKILLS.mag_hecate_spark?.mana || 3;
    const [el, col, col2] = SPARK_EL[T1S.sparkEl++ % 3];
    let e = alive(tgt) ? tgt : null;
    const am = g.mouseAim?.(15) || (alive(tgt) ? null : g.assistAim?.(15)); // (Roy 05.11: the controller / Keyboard only: the aim assist, aimassist.js)
    // Roy 03.11: Mouse and keyboard: the foe under the cursor, else the spark flies at the cursor (mouseaim.js)
    if (am) { e = am.foe; if (!e && Math.hypot(am.pt.x - p.pos.x, am.pt.z - p.pos.z) > .05) p.facing = Math.atan2(am.pt.x - p.pos.x, am.pt.z - p.pos.z); }
    else if (!e) { let bs = Infinity; for (const f of [...(g.enemies || []), ...(g.dummies || [])]) { if (!alive(f) || f.noAim) continue; const d = flat(f.pos, p.pos); if (d > 15) continue; const da = angDiff(Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z), p.facing), s = d + da * 9 + (da > 1.2 ? 30 : 0); if (s < bs) { bs = s; e = f; } } }
    if (e) p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    const from = hand(p); const m = orbMesh(col, .15); m.position.copy(from); g.scene?.add(m);
    const dir = e ? V3(e.pos.x - from.x, e.pos.y + 1.1 - from.y, e.pos.z - from.z).normalize() : V3(Math.sin(p.facing), 0, Math.cos(p.facing));
    sparks.push({ m, pos: from.clone(), dir, tgt: e, left: 14, el, col, col2, mul: gap, t: 0 });
    play('wand_cast', 1.1); g.fx?.spawn?.(from, 5, { colors: [col, '#ffffff'], speed: 1.4, life: .3, gravity: 0, size: .09 });
    if (!sparksOn) { sparksOn = true; g.updaters?.push({ fn: tickSparks }); }
    g.syncHud?.();
    return true;
  };
  function tickSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.t += dt;
      if (alive(s.tgt)) { const want = V3(s.tgt.pos.x - s.pos.x, s.tgt.pos.y + 1.1 - s.pos.y, s.tgt.pos.z - s.pos.z).normalize(); s.dir.lerp(want, Math.min(1, dt * 10)).normalize(); }
      const step = 24 * dt; s.pos.addScaledVector(s.dir, step); s.left -= step; s.m.position.copy(s.pos); s.m.rotation.z += dt * 9;
      if (Math.random() < .7) g.fx?.spawn?.(s.pos.clone(), 1, { colors: [s.col, s.col2], speed: .3, life: .25, gravity: 0, size: .07 });
      let done = s.left <= 0;
      if (!done) for (const e of [...(g.enemies || []), ...(g.dummies || [])]) {
        if (!alive(e)) continue; const r = (g.dummies?.includes(e) ? e.radius || .5 : hitR(e)) + .45;
        if (Math.hypot(e.pos.x - s.pos.x, e.pos.z - s.pos.z) > r || s.pos.y < e.pos.y - .3 || s.pos.y > e.pos.y + (e.T?.height || 2) + .4) continue;
        landSpark(s, e); done = true; break;
      }
      if (done) { s.m.removeFromParent(); sparks.splice(i, 1); }
    }
    if (!sparks.length) { sparksOn = false; return false; }
  }
  function landSpark(s, e) {
    // (her basic spell: basic-blow units, 13.3 "the best basic spell she has" in place of the 1.0 BEU a second of a blow, so no
    // tier factor; only the job's knob)
    const K = JOB_MUL.mage || 1, beu = T1.mag_hecate_spark.beu * s.mul;
    if (e.dummy) e.struck({ mul: beu * K, heavy: false, from: g.player.pos }, { el: s.el, orb: true });
    else {
      g.hitEnemy(e, beu * K, false, g.player.pos, { magic: true, el: s.el, knock: .2, tags: ['magic', s.el] });
      const core = g.skillCore;
      if (alive(e) && core) { // the element's small layer (11: "a small layer of the same element")
        if (s.el === 'fire') core.dot({ ...pseudo(g, 'mag_hecate_spark', '#ff8a3a'), k: K }, e, { kind: 'burn', n: 3, every: 1, beu: .03, rule: 'refresh', max: 1 });
        else if (s.el === 'ice') T1S.chill(g, e, core);
        else T1S.shock(g, e);
      }
    }
    play('orb_hit', 1); if (s.el === 'lightning') play('thunder_bolt', .25);
    g.fx?.spawn?.(s.pos.clone(), 12, { colors: [s.col, s.col2, '#ffffff'], speed: 3, life: .35, gravity: 0, size: .1 });
  }
  // her basic blow with a wand or a staff becomes the spark while she has it and the mana (jobarms.js fires a wand's orb here)
  const ph0 = g.playerHit;
  g.playerHit = (p, combo, h, ev) => { if (p === g.player && !ev && sparkOn()) { T1S.spark(g, p._shotTgt, false); return true; } return ph0(p, combo, h, ev); }; // (ev: combat93's swept melee contact, main.js combatSweep: never a spell)
  // Roy 06.11: while her basic blow is the spark she walks through it slower (entities.js Player.atkWalkK, catalog.js ATK_WALK_RANGED)
  const bis0 = g.basicIsSpell; g.basicIsSpell = () => sparkOn() || !!bis0?.();

  // ---- the trainer and the satchel see them as the job's (jobshops.js reads SKILLS: nothing else to do)
  g.jobT1 = { T1, T1S, refresh, NEW: NEW_BY, MEETS, ORIG, sparkOn, takenMul, budgetOf, kOf: (id) => kOf(g, id) };
  for (const id of Object.keys(NEW_BY)) iconFor(id).catch(() => {});
  return g.jobT1;
}
