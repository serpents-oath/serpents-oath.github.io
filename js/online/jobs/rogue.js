// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 7.1-7.3, 10 "jobs 2-5", 12.1-12.2, 13; Roy 28.10: "make it
// look good"): the rogue's tiers 2-5 (levels 40-300) made playable, ONLINE ONLY (main.js installs it only in online mode, after
// jobt1.js; the campaign's SKILLS records are only changed here, so the campaign never sees any of it).
//   the new ones (13)  Hermes' Heist (ult 2), Hamstring, Night of Nyx (ult 3), Night Cloak, Erebus Strike, Smoke Screen,
//                      Talaria Dash, Caduceus Cut, Storm of Blades, Coup de Grace, Lethe Poison, Shadows of Hermes, Theft from
//                      the Gods: catalog-style entries (skillcat.js format) cast on the combat core (skillcore.js) through their
//                      own pack here (look, sound, icon), registered like jobt1.js's (SKILLS, addCast, PACKS, EXTRA_ICONS)
//   the old ones (23)  keep their casts and looks (three renamed, 7.3 "was:"); their numbers follow the spec tables
//                      (rogue_data.js R): cooldown, mana by the job level (7.2; an ultimate a flat 250), damage = the table's
//                      BEU x tierK(job level) x the knob of the tier she holds (ROG_MUL, 13.4), a poison's share worked out from her unit now
//   stealth (12.1)     monsters do not see her (g.playerVeiled while it lasts: they lose her, never strike); her first blow
//                      breaks it and is an ambush: +50% (+80% from tier 3) and a sure critical. Hades' Veil counts in combat
//                      (10: "the first blow breaks it and counts as an ambush"); Night of Nyx: every blow in the dome
//   blind (12.1)       a blinded foe misses (30%; a boss half of it): J.evade asks it first
//   control (12.2)     a rooted, stunned or frozen foe: a sure critical and +30% for the rogue
//   masteries (10)     Son of Shadows, Daughter of Night (and Thieves' Luck), Shade of Erebus, Hand of Hermes (rogue_data.js)
//   charges            Talaria Dash 3; Hermes' Stride 2 from tier 5 (the cooldown counts one charge back at a time)
//   the named pieces   jobarms.js's rogue stubs played here: Autolycus' Dagger, Thorn of Nyx, Fang of Hermes, Eclipse of Nyx,
//                      Hypnos and Thanatos, Ring of Gyges, Shard of Hades' Cap
import * as THREE from '../../three.module.min.js';
import { softSprite } from '../../softfx.js'; // (Roy 05.11: the dome's stars are soft dots, not cubes)
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SKILLS, EXTRA_ICONS, iconFor } from '../../weapons.js';
import { toSkill, CAT, TEMPLE_PRICE } from '../../skillcat.js';
import { catalogTile } from '../../skillicons.js';
import { PACKS, castCatalog } from '../../skillpacks/index.js';
import { runStd } from '../../skillstd.js';
import { addCast } from '../../skills.js';
import { skillBase } from '../../rpg.js';
import { catOf } from '../../catalog.js';
import { audio } from '../../audio.js';
import { Enemy } from '../../entities.js';
import { JX } from '../jobs.js';
import { T1, JOB_MUL, tierK, manaFor } from '../jobt1data.js';
import { R, ROG_MUL, FREE_T, ULT_OF, ULT_PRICE_MUL, ULT_MANA, MASTERY, STEALTH, BLIND, CONTROL, OLD_HITS, RENAME } from './rogue_data.js';
import { installRogueGear, nightthiefStage, NIGHTTHIEF } from './rogue_gear.js';
import { addRogueQuests, installRogueQuests, ULT_QUEST } from './rogue_quests.js';
import { priceOf } from '../skillecon.js';
import { dotPending, clearDots } from '../../dotticks.js'; // dmg155: Coup de Grace bursts what the poison's 4 ticks still owe

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const isBoss = (e) => !!(e?.boss || e?.T?.boss || e?.T?.bossScale);
const topOf = (e, k = .55) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const hand = (p, side = 'R') => { const h = p.rig?.['hand' + side]; if (h) { const v = V3(); h.getWorldPosition(v); return v; } return V3(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + 1.25, p.pos.z + Math.cos(p.facing) * .4); };
const ahead = (p, d, y = 1.2, a = 0) => ({ x: p.pos.x + Math.sin(p.facing + a) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(p.facing + a) * d });
const SRC = L('נלמד אצל אגמדה במאורת אוטוליקוס, או ניתן בעלייה בדרגה', "Taught by Agamede in Autolycus' den, or given at an advancement");
const VIOLET = '#9a8ad0', NYX = '#c04ad8', VENOM = '#8fe05a', GOLD = '#ffd24a', LETHE = '#bfe8f0', SMOKE = '#5a5868';

// ------------------------------------------------------------------------------------------- the new skills (catalog format)
// beu: the table's budget split over the blows (7.1); k (tierK x the tier's knob) is set from her job level as she plays
const NEW = [
  { id: 'rog_hermes_heist', name: L('השוד של הרמס', "Hermes' Heist"), el: 'shadow', tags: ['physical', 'ultimate', 'multi', 'steal', 'stealth'], slot: 'ult', ult: 2,
    desc: L('את נעלמת ומדלגת בין עד 8 אויבים ב־12 מטרים, שלוש מכות לכל אחד, וגונבת מכל אחד חיזוק (זעם, שריון, חומה). בסוף: התגנבות של 2 שניות.', 'You vanish and skip between up to 8 foes within 12 m, three blows each, stealing a blessing from each (a rage, a shell, a wall). At the end: 2 s of stealth.'),
    tgt: 'self', anim: 'ult', dur: 1.1, hits: [{ at: .3, beu: 1, n: 3, every: .07 }] },
  { id: 'rog_hamstring', name: L('חיתוך גיד', 'Hamstring'), el: 'shadow', tags: ['physical', 'single', 'control', 'expose'],
    desc: L('חיתוך נמוך בגיד: האטה של 40% ל־4 שניות (בוס: 10%), והיעד נחשף: 3 הפגיעות הקריטיות הבאות בו חזקות ב־25%.', 'A low cut at the tendon: a 40% slow for 4 s (a boss: 10%), and the foe is Exposed: the next 3 critical hits on it are 25% stronger.'),
    tgt: 'melee', range: 2.8, arc: 1.4, cap: 1, anim: 'sweep', dur: .5, hits: [{ at: .22, beu: 2.94 }], cc: [{ k: 'slow', amt: .4, dur: 4, elite: .75, boss: .25 }] },
  { id: 'rog_night_of_nyx', name: L('הלילה של ניקס', 'Night of Nyx'), el: 'shadow', tags: ['ultimate', 'aoe', 'stealth', 'blind'], slot: 'ult', ult: 3,
    desc: L('כיפת חושך של 10 מטרים ל־6 שניות: בפנים את בלתי נראית, כל מכה שלך היא מארב, ואויבים בפנים מסונוורים (מחטיאים 30%). הכיפה עצמה פוגעת בכל מי שבתוכה חמש פעמים.', 'A dome of darkness 10 m wide for 6 s: inside it you cannot be seen, every blow of yours is an ambush, and foes inside are blinded (they miss 30%). The dome itself strikes everyone in it five times.'),
    tgt: 'point', range: .1, radius: STEALTH.nyxR, anim: 'ult', dur: .8, hits: [{ at: .5, beu: 1.15 }, { at: 1.6, beu: .575, n: 4, every: 1.1 }] },
  { id: 'rog_night_cloak', name: L('גלימת הלילה', 'Night Cloak'), el: 'shadow', tags: ['utility', 'stealth'], onMove: true,
    desc: L('גלימה של לילה נסגרת עלייך באמצע הקרב: 3 שניות של התגנבות, והמפלצות מאבדות אותך. המכה הבאה שלך היא מארב.', 'A cloak of night closes round you mid-fight: 3 s of stealth, and the monsters lose you. Your next blow is an ambush.'),
    tgt: 'self', anim: 'cast', dur: .4, hits: [] },
  { id: 'rog_erebus_strike', name: L('המכה של ארבוס', 'Erebus Strike'), el: 'shadow', tags: ['physical', 'single', 'execute', 'expose'],
    desc: L('מכה מוציאה להורג: +150% נגד יעד מתחת ל־30% חיים (בוס: +50%). מתוך התגנבות היא גם חושפת את היעד.', 'An executioner\'s blow: +150% against a foe under 30% health (a boss: +50%). Out of stealth it also Exposes the foe.'),
    tgt: 'melee', range: 3, arc: 1.4, cap: 1, anim: 'smash', dur: .55, hits: [{ at: .3, beu: 4.96, heavy: true }] },
  { id: 'rog_smoke_screen', name: L('מסך עשן', 'Smoke Screen'), el: 'shadow', tags: ['utility', 'stealth', 'party'],
    desc: L('בקבוק עשן מתנפץ לענן של 6 מטרים: מי שבפנים מקבלת התגנבות של 2 שניות, והמפלצות סביב מאבדות את העוינות.', 'A bottle of smoke bursts into a 6 m cloud: whoever stands in it gets 2 s of stealth, and the monsters round it lose their anger.'),
    tgt: 'self', anim: 'throw', dur: .5, hits: [] },
  { id: 'rog_talaria_dash', name: L('סנדלי הטלאריה', 'Talaria Dash'), el: 'wind', tags: ['physical', 'line', 'movement', 'charges'],
    desc: L('הסנדלים המכונפים של הרמס: שלוש טעינות של זינוק קצר (3.9 מטרים), וכל טעינה חוזרת אחרי 6 שניות. כל זינוק חותך את המפלצת הראשונה שבדרך.', "Hermes' winged sandals: three charges of a short dash (3.9 m), each charge back after 6 s. Every dash cuts the first monster in the way."),
    tgt: 'dash', move: 3.9, width: 1.5, first: true, cap: 6, iframes: .25, anim: 'dash', dur: .35, hits: [{ at: .05, beu: 1.38, phase: 'path', once: 'cast' }] },
  { id: 'rog_caduceus_cut', name: L('חתך הקדוקאוס', 'Caduceus Cut'), el: 'poison', tags: ['physical', 'single', 'poison', 'combo'],
    desc: L('שני חתכים בצורת נחשים שמצטלבים כמו על מטה הקדוקאוס. אם שניהם פוגעים: פיצוץ רעל מיידי.', 'Two serpent cuts that cross like the snakes on the caduceus. If both land: an instant burst of poison.'),
    tgt: 'melee', range: 2.9, arc: 1.4, cap: 1, anim: 'flurry', dur: .7, hits: [{ at: .16, beu: 1.2 }, { at: .36, beu: 1.2 }, { at: .58, beu: 1.12, cond: 'full', phase: 'burst' }] },
  { id: 'rog_storm_of_blades', name: L('סערת להבים', 'Storm of Blades'), el: 'physical', tags: ['physical', 'aoe', 'multihit'],
    desc: L('שנייה וחצי של סערת להבים סביבך: 20 מכות על כל מי שב־4 מטרים. אפשר לזוז לאט בזמן הסערה.', 'A second and a half of whirling blades round you: 20 blows on everyone within 4 m. You can move slowly while it lasts.'),
    tgt: 'around', radius: 4, cap: 8, anim: 'whirl', dur: 1.5, hits: [{ at: .08, beu: .171, n: 20, every: .07, r: 4, once: 'pulse' }] },
  { id: 'rog_coup_de_grace', name: L('מכת החסד', 'Coup de Grâce'), el: 'poison', tags: ['physical', 'single', 'poison', 'execute'],
    desc: L('צורכת את כל שכבות הרעל שלך על היעד ומפוצצת אותן מיד: כל מה שנשאר להן קורה עכשיו, והמכה חזקה ב־20% לכל שכבה.', 'Consumes every layer of your poison on the foe and bursts them at once: whatever they had left happens now, and the blow is 20% stronger for each layer.'),
    tgt: 'melee', range: 2.9, arc: 1.4, cap: 1, anim: 'smash', dur: .5, hits: [{ at: .28, beu: 4.69, heavy: true }] },
  { id: 'rog_lethe_poison', name: L('רעל הלתה', 'Lethe Poison'), el: 'poison', tags: ['poison', 'single', 'control', 'projectile', 'dot'],
    desc: L('טיפה ממי הלתה, נהר השכחה, נזרקת על היעד: אויב רגיל שוכח את כולם ל־3 שניות; בוס מכה 10% חלש יותר ל־6 שניות. ואחר כך רעל של 4 פעימות.', 'A drop of Lethe, the river of forgetting, flung at the foe: an ordinary foe forgets everyone for 3 s; a boss strikes 10% weaker for 6 s. Then a poison of 4 pulses.'),
    tgt: 'proj', range: 14, speed: 24, cap: 1, anim: 'throw', dur: .6, hits: [{ at: .28, beu: 4.008, travel: true }], dot: { kind: 'poison', n: 4, every: 1, beu: .668, rule: 'refresh', max: 1 } },
  { id: 'rog_shadows_of_hermes', name: L('בבואות הרמס', 'Shadows of Hermes'), el: 'shadow', tags: ['summon', 'buff'], onMove: true,
    desc: L('שתי בבואות צל קמות לצדך ומחקות את 5 הסקילים הבאים שלך: כל מכה שלהם חוזרת עוד פעמיים ב־30% עוצמה (עד 20 שניות).', 'Two shadow doubles rise at your sides and copy your next 5 skills: each of their blows strikes twice more at 30% strength (up to 20 s).'),
    tgt: 'self', anim: 'summon', dur: .5, hits: [] },
  { id: 'rog_theft_from_gods', name: L('גניבה מהאלים', 'Theft from the Gods'), el: 'shadow', tags: ['physical', 'single', 'steal', 'control'],
    desc: L('שתי מכות ויד אחת מהירה מכולן: מבוס או מעילית היא גונבת את החיזוק החזק שלו (זעם או מגן) ולוקחת אותו לעצמך ל־8 שניות; מאויב רגיל, 10% מהחיים שלך חוזרים אלייך.', "Two blows and a hand faster than both: from a boss or an elite it steals its strongest blessing (a rage or a ward) and makes it yours for 8 s; from an ordinary foe, 10% of your health comes back to you."),
    tgt: 'melee', range: 3, arc: 1.4, cap: 1, anim: 'flurry', dur: .8, hits: [{ at: .2, beu: 4.04 }, { at: .5, beu: 4.04 }] },
];
const NEW_BY = Object.fromEntries(NEW.map((e) => [e.id, e]));
const budgetOf = (e) => (e.hits || []).filter((h) => h.cond !== 'others').reduce((a, h) => a + h.beu * Math.max(1, h.n | 0), 0) + (e.dot ? e.dot.beu * e.dot.n : 0);

// ------------------------------------------------------------------------------------------- shared state
// RS: stealth {until}, Nyx's dome {x, z, r, until}, Thieves' Luck, the shadows' echoes, the charges; e._rog on a foe:
// { blind, forget, weak } (game seconds)
export const RS = { g: null, until: -1, nyx: null, luck: -1, echo: null, pend: null, ch: {}, sleepIcd: -1 };
const now = () => RS.g?.time || 0;
const fs = (e) => (e._rog ||= {});

// ------------------------------------------------------------------------------------------- little pieces of the look
// a shadow step: from where she was to a point (collision-checked in short steps), with smoke at both ends
function stepTo(p, x, z) {
  const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < .05) return 0;
  let went = 0; while (went < d - 1e-6) { const s = Math.min(.5, d - went); if (!p.moveBy(dx / d * s, dz / d * s)) break; went += s; }
  return went;
}
function smokePuff(c, at, n = 14, colors = ['#2a2834', '#4a4658', '#8a84a8']) { c.g.fx?.spawn?.(V3(at.x, at.y + .7, at.z), n, { colors, speed: 2.2, gravity: -1.2, life: .8, size: .2, spread: .7 }); }
function slashArc(c, at, f, color = VIOLET, o = {}) { // a curved slash of light in the air (thin glowing boxes on an arc)
  const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); mat.userData.own = true;
  const r = o.r ?? .9, n = 7, tilt = o.tilt ?? .6;
  for (let i = 0; i < n; i++) { const a = -.9 + 1.8 * i / (n - 1), b = new THREE.Mesh(new THREE.BoxGeometry(.05 + (i === 3 ? .03 : 0), .05, r * .32), mat); b.geometry.userData.own = true; b.position.set(Math.sin(a) * r, Math.cos(a) * r * .2, Math.cos(a) * r * .35); b.rotation.y = a; grp.add(b); }
  grp.position.set(at.x, at.y, at.z); grp.rotation.set(0, f, tilt);
  return c.kit.add(grp, o.life ?? .22, (e, k) => { mat.opacity = 1 - k; grp.scale.setScalar(1 + k * .35); });
}
// Nyx's dome: a dark half-sphere with stars in it, standing where she cast it
function dome(c, at, r, life) {
  const grp = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 14, 0, TAU, 0, PI / 2), new THREE.MeshBasicMaterial({ color: '#140a24', transparent: true, opacity: .0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  const rim = new THREE.Mesh(new THREE.SphereGeometry(r * 1.002, 28, 14, 0, TAU, 0, PI / 2), new THREE.MeshBasicMaterial({ color: NYX, transparent: true, opacity: 0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  for (const m of [shell, rim]) { m.material.userData.own = true; m.geometry.userData.own = true; grp.add(m); }
  const stars = []; for (let i = 0; i < 26; i++) { const a = i * 2.39996, el = .15 + (i * .37 % 1) * 1.25, rr = r * (.55 + (i * .53 % 1) * .4); const s = softSprite(i % 4 ? '#e8d8ff' : '#ff9af0'); s.scale.setScalar(.17); s.position.set(Math.cos(a) * rr * Math.cos(el * .6), Math.sin(el) * rr * .7 + .4, Math.sin(a) * rr * Math.cos(el * .6)); grp.add(s); stars.push(s); }
  grp.position.set(at.x, c.kit.raw.ground(at.x, at.z, at.y), at.z);
  return c.kit.add(grp, life, (e, k, dt) => {
    const fade = k < .08 ? k / .08 : k > .9 ? (1 - k) / .1 : 1;
    shell.material.opacity = .46 * fade; rim.material.opacity = (.16 + .06 * Math.sin(e.t * 4)) * fade; grp.rotation.y += dt * .15;
    stars.forEach((s, i) => { s.material.opacity = fade * (.5 + .5 * Math.sin(e.t * (2 + i % 5) + i)); });
  });
}
// a cloud of smoke standing a while (Smoke Screen): puffs rolling out from the bottle
function smokeCloud(c, at, r, life) {
  const g = c.g; let acc = 0;
  return c.kit.add(null, life, (e, k, dt) => {
    if ((acc += dt) < .05) return; acc = 0; const n = k < .2 ? 6 : k > .8 ? 1 : 3;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r * Math.min(1, .3 + k * 3); g.fx?.spawn?.(V3(at.x + Math.sin(a) * d, at.y + .3 + Math.random() * 1.6, at.z + Math.cos(a) * d), 1, { colors: ['#3a3844', '#5a5868', '#8a8898', '#2a2834'], speed: .5, gravity: -.4, life: 1.6, size: .55 }); }
  });
}
// two shadow doubles beside her (Shadows of Hermes): an echo of her pose on each side now and then
function doubles(c, life) {
  const g = c.g, p = c.p; let acc = 0, side = 1;
  return c.kit.raw.add(null, life, () => {
    if (!RS.echo || RS.echo.n <= 0 || RS.echo.until < now() || p.dead) return false;
    if ((acc += 1 / 60) < .22) return; acc = 0; side = -side;
    const ai = c.kit.raw.afterimage(p.rig, { color: '#3a2a5a', op: .5, life: .5 }); if (!ai?.obj) return;
    const a = p.facing + side * PI / 2; ai.obj.position.x += Math.sin(a) * 1.1 - Math.sin(p.facing) * .4; ai.obj.position.z += Math.cos(a) * 1.1 - Math.cos(p.facing) * .4;
  });
}
// a stolen blessing (Heist, Theft): the foe's rage, shell or wall goes; returns which
function stealBuff(g, e) {
  const t0 = g.time || 0;
  if (e.buffUntil > t0) { e.buffUntil = 0; e.buffK = 1; if (e.slow < 0) e.slow = 0; return 'rage'; }
  if (e.shellUntil > t0) { e.shellUntil = 0; return 'shell'; }
  if (e.wallUntil > t0) { e.wallUntil = 0; return 'wall'; }
  return null;
}
const poisonsOn = (core, e) => [...core.statusOn(e, 'poison'), ...(e.dots || []).filter((d) => d.kind === 'poison')];

// ------------------------------------------------------------------------------------------- the packs: look and sound
const RUN = {
  rog_hermes_heist(c) {
    const p = c.p, g = c.g, h = c.e.hits[0], foes = c.core.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 12, cap: 8 }), gap = .3;
    play('fog_gather', .8); play('magic', .6); c.kit.afterimage(p.rig, { color: VIOLET, op: .6, life: .5 }); smokePuff(c, p.pos, 20);
    c.kit.runes(p.pos, { n: 6, r: 1.2, color: GOLD, life: 1, rise: 1.1 }); p.inv = Math.max(p.inv || 0, .3 + foes.length * gap + .3);
    foes.forEach((f, i) => {
      const t0 = .25 + i * gap;
      c.at(t0, 'launch', () => {
        if (!alive(f)) return; const from = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, a = f.facing || 0, d = (f.radius || .5) + .9;
        smokePuff(c, from, 10); c.kit.afterimage(p.rig, { color: '#4a3a7a', op: .45, life: .4 });
        stepTo(p, f.pos.x - Math.sin(a) * d, f.pos.z - Math.cos(a) * d); p.facing = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z);
        smokePuff(c, p.pos, 8); play('dash_zip', .7);
        for (let k = 0; k <= 4; k++) { const q = k / 4; g.fx?.spawn?.(V3(from.x + (p.pos.x - from.x) * q, from.y + 1, from.z + (p.pos.z - from.z) * q), 2, { colors: ['#9a8ad0', '#e8d8ff', GOLD], speed: .6, life: .35, gravity: -1, size: .08 }); }
      });
      for (let k = 0; k < (h.n || 3); k++) c.at(t0 + .06 + k * (h.every || .07), 'impact', () => {
        if (!alive(f)) return; c.core.strike(c, f, c.e.hits[0].beu, { phase: 'heist', heavy: k === 2 });
        slashArc(c, topOf(f), p.facing + (k - 1) * .9, k % 2 ? GOLD : VIOLET, { tilt: (k - 1) * .9 }); play('swing3', .45);
      });
      c.at(t0 + .26, null, () => {
        if (!alive(f) && !f.dead) return; const s = stealBuff(g, f);
        if (s) { g.floatAt?.(f.pos, L('החיזוק נגנב', 'Blessing stolen'), 'miss', (f.T?.height || 2) + .5); g.fx?.spawn?.(V3(f.pos.x, f.pos.y + 1.4, f.pos.z), 12, { colors: [GOLD, '#fff2b0', '#c8902a'], speed: 3, life: .6, gravity: 6, size: .1 }); play('pickup', .7); }
      });
    });
    const tEnd = .25 + Math.max(1, foes.length) * gap + .1;
    c.at(tEnd, 'impact', () => { RS.stealth(STEALTH.heist); smokePuff(c, p.pos, 26); c.kit.shock(p.pos, { color: VIOLET, r0: .3, r1: 3.2, life: .45 }); play('fog_burst', .7); if (foes.length) g.shake?.(.2); });
    c.finish(tEnd + .3);
  },
  rog_hamstring(c) {
    const p = c.p, g = c.g;
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: VIOLET, op: .4, life: .3 }); play('dash_zip', .5); },
      impact(c, h, ctr, foes) {
        for (const f of foes) {
          const at = { x: f.pos.x, y: f.pos.y + .35, z: f.pos.z }; slashArc(c, at, p.facing, '#ff5a8a', { tilt: 1.35, r: .8 }); c.kit.flash(at, { color: '#ff5a8a', r: 1.1, life: .2 });
          c.kit.groundMark(f.pos, { kind: 'crack', color: '#8a2a4a', r: 1, life: 1.6 }); g.jobT1?.T1S?.expose(g, f); g.floatAt?.(f.pos, L('גיד חתוך', 'Hamstrung'), 'miss', (f.T?.height || 2) + .3);
          g.fx?.spawn?.(V3(f.pos.x, f.pos.y + .3, f.pos.z), 8, { colors: ['#c82a4a', '#ff5a8a', '#5a1a2a'], speed: 2, life: .5, gravity: 7, size: .08 });
        }
        play('swing3', .8); if (foes.length) { play('proc_execute', .4); g.hitstop?.(.04); }
      },
    });
  },
  rog_night_of_nyx(c) {
    const p = c.p, g = c.g, at = { x: p.pos.x, y: p.pos.y, z: p.pos.z }, r = STEALTH.nyxR, dur = STEALTH.nyxDur;
    play('fog_gather', 1); play('warcry', .4); c.kit.runes(at, { n: 8, r: 1.6, color: NYX, life: 1.2, rise: 1.6 });
    c.kit.shock(at, { color: NYX, r0: .4, r1: r, life: .6 }); c.kit.wall(at, { color: '#5a2a8a', r0: .5, r1: r, h: 1.2, life: .55, layers: 4 });
    c.at(.3, 'launch', () => { RS.nyx = { x: at.x, z: at.z, r, until: now() + dur }; dome(c, at, r, dur); g.flash?.(.12, '#1a0a2a'); play('fog_burst', .8); });
    const hs = c.e.hits;
    const pulse = (h, i) => () => {
      const foes = c.core.targets({ kind: 'circle', x: at.x, z: at.z, r, cap: 12 });
      for (const f of foes) { c.core.strike(c, f, h.beu, { phase: 'nyx', from: at }); slashArc(c, topOf(f), Math.random() * TAU, i % 2 ? NYX : '#e8d8ff', { tilt: Math.random() * 2 - 1, r: .7 }); }
      c.kit.shock(at, { color: NYX, r0: r * .2, r1: r, life: .4, opacity: .6 }); if (foes.length) play('swing3', .4); play('magic', .25);
    };
    c.at(hs[0].at, 'impact', pulse(hs[0], 0));
    for (let i = 0; i < (hs[1].n || 4); i++) c.at(hs[1].at + i * (hs[1].every || 1.1), 'impact', pulse(hs[1], i + 1));
    c.finish(dur + .4);
  },
  rog_night_cloak(c) {
    const p = c.p, g = c.g;
    play('fog_gather', .8); play('ward_drain', .4); RS.stealth(STEALTH.cloak, true);
    c.kit.raw.afterimage(p.rig, { color: '#1a1030', op: .7, life: .6 }); smokePuff(c, p.pos, 22, ['#140a24', '#2a1a44', '#6a5a9a']);
    c.kit.raw.runes(p.pos, { n: 5, r: 1, color: VIOLET, life: .9, rise: 1.2 }); c.kit.raw.shock(p.pos, { color: '#4a3a7a', r0: 1.6, r1: .2, life: .4 });
    dropAnger(g, p.pos, 14); c.finish(.4);
  },
  rog_erebus_strike(c) {
    const p = c.p, g = c.g, hid = RS.hidden(), tg = alive(c.tgt) && flat(c.tgt.pos, p.pos) < 4 ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.4, arc: 1.6, cap: 1 })[0];
    const low = !!tg && tg.hp / Math.max(1, tg.maxHp) < .3; c.flags.execute = low; c.flags.stealth = hid;
    if (low) c.k *= isBoss(tg) ? 1.5 : 2.5;
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: '#1a1030', op: .55, life: .4 }); c.kit.runes(p.pos, { n: 4, r: .8, color: low ? '#ff3a5a' : VIOLET, life: .5, rise: .9 }); play('heavy_swing', .6); },
      impact(c, h, ctr, foes) {
        for (const f of foes) {
          const at = topOf(f, .6); slashArc(c, at, p.facing, low ? '#ff3a5a' : '#2a1a44', { tilt: -1.2, r: 1.3, life: .3 }); slashArc(c, at, p.facing, '#e8d8ff', { tilt: -1.2, r: 1.1, life: .2 });
          c.kit.impact(f.pos, { color: low ? '#ff3a5a' : VIOLET, r: 1.8, ringR: 2, chips: 6, h: 1.1 });
          if (hid) { g.jobT1?.T1S?.expose(g, f); c.kit.groundMark(f.pos, { kind: 'sigil', color: '#ff5a8a', r: 1.1, life: 1.4 }); }
          if (low) { g.floatAt?.(f.pos, L('הוצאה להורג', 'Execute'), 'crit', 3); play('proc_execute', 1); g.hitstop?.(.08); g.shake?.(.25); }
        }
        play('swing3', 1);
      },
    });
  },
  rog_smoke_screen(c) {
    const p = c.p, g = c.g; play('throw', .6);
    c.at(.3, 'impact', () => {
      const at = ahead(p, 1.2, 0), R0 = STEALTH.smokeR; play('fog_burst', 1); play('glass', .5);
      c.kit.raw.shock(at, { color: '#8a8898', r0: .3, r1: R0, life: .5 }); smokeCloud({ ...c, kit: c.kit.raw }, at, R0, 4);
      if (flat(p.pos, at) <= R0) RS.stealth(STEALTH.smoke, true);
      dropAnger(g, at, R0 + 8);
    });
    c.finish(.5);
  },
  rog_talaria_dash(c) {
    const p = c.p, g = c.g; play('dash_zip', 1); play('wind', .3);
    runStd(c, {
      dashStart(c) { c.kit.afterimage(p.rig, { color: '#fff2c0', op: .55, life: .35 }); c.kit.shock(p.pos, { color: GOLD, r0: .2, r1: 1.2, life: .25 }); c.kit.trail(() => ({ x: p.pos.x, y: p.pos.y + .25, z: p.pos.z }), { color: '#fff6d0', size: .09, life: .3, dur: .35, every: .012 }); },
      dashStep(c, pos) { if (Math.random() < .5) g.fx?.spawn?.(V3(pos.x, pos.y + .2, pos.z), 1, { colors: ['#ffffff', '#ffe9a0', '#d8f4ff'], speed: .8, life: .4, gravity: -1, size: .08 }); },
      dashEnd(c, pos) { c.kit.shock(pos, { color: GOLD, r0: .2, r1: 1.4, life: .3 }); },
      impact(c, h, ctr, foes) { for (const f of foes) { slashArc(c, topOf(f), p.facing + PI / 2, GOLD, { tilt: .2 }); c.kit.flash(topOf(f), { color: '#fff2c0', r: .9, life: .16 }); } if (foes.length) play('swing3', .6); },
    });
  },
  rog_caduceus_cut(c) {
    const p = c.p, g = c.g;
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: VENOM, op: .35, life: .3 }); play('dash_zip', .5); },
      full(c) { return !!c.primary && (c.hitsOn.get(c.primary) || 0) >= 2; },
      impact(c, h, ctr, foes, i) {
        if (h.phase === 'burst') {
          const f = c.primary; if (!f) return; const at = topOf(f, .5);
          c.kit.impact(f.pos, { color: VENOM, r: 2, ringR: 2.6, chips: 8, h: 1 }); c.kit.groundMark(f.pos, { kind: 'venom', color: VENOM, r: 1.8, life: 2 });
          g.fx?.spawn?.(V3(at.x, at.y, at.z), 26, { colors: [VENOM, '#c8ff8a', '#2a5a1a', GOLD], speed: 4, life: .8, gravity: -1, size: .14, spread: .6 }); play('proc_poison', 1); play('boss_hiss', .4); return;
        }
        for (const f of foes) { const first = (c.hitsOn.get(f) || 0) <= 1; slashArc(c, topOf(f), p.facing, first ? VENOM : GOLD, { tilt: first ? .8 : -.8, r: 1 }); }
        play('swing3', .6);
      },
    });
  },
  rog_storm_of_blades(c) {
    const p = c.p, g = c.g, blades = new THREE.Group(), mats = [];
    for (let i = 0; i < 6; i++) { const m = new THREE.MeshBasicMaterial({ color: i % 2 ? '#e8ecf2' : '#c8d0e0', transparent: true, fog: false }); m.userData.own = true; mats.push(m); const b = new THREE.Mesh(new THREE.BoxGeometry(.06, .04, .55), m); b.geometry.userData.own = true; const a = i / 6 * TAU; b.position.set(Math.sin(a) * 2.2, .9 + (i % 3) * .25, Math.cos(a) * 2.2); b.rotation.y = a + PI / 2; blades.add(b); }
    play('flurry_start', .8); play('whirl', .6);
    c.kit.follow(blades, () => ({ x: p.pos.x, y: p.pos.y, z: p.pos.z }), 1.55, (e, k, dt) => { blades.rotation.y += dt * 14; blades.children.forEach((b, i) => { const rr = 1.6 + Math.sin(e.t * 9 + i) * .6 + (k < .1 ? -1.4 * (1 - k * 10) : 0); const a = i / 6 * TAU; b.position.x = Math.sin(a) * rr; b.position.z = Math.cos(a) * rr; }); mats.forEach((m) => { m.opacity = k > .9 ? (1 - k) * 10 : 1; }); });
    c.kit.trail(() => { const a = (g.time || 0) * 14; return { x: p.pos.x + Math.sin(a) * 2, y: p.pos.y + 1, z: p.pos.z + Math.cos(a) * 2 }; }, { color: '#e8ecf2', size: .07, life: .2, dur: 1.5, every: .01 });
    runStd(c, {
      impact(c, h, ctr, foes, i) {
        if (i % 3 === 0) c.kit.shock(p.pos, { color: '#e8ecf2', r0: 1.5, r1: 4, life: .25, opacity: .5 });
        for (const f of foes) if ((i + f.pos.x | 0) % 2 === 0) slashArc(c, topOf(f), Math.random() * TAU, i % 2 ? '#ffffff' : VIOLET, { tilt: Math.random() * 2 - 1, r: .7, life: .15 });
        if (foes.length && i % 2 === 0) play('swing', .35);
      },
    });
  },
  rog_coup_de_grace(c) {
    const p = c.p, g = c.g, core = c.core, tg = alive(c.tgt) && flat(c.tgt.pos, p.pos) < 4 ? c.tgt : core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.4, arc: 1.6, cap: 1 })[0];
    const layers = tg ? poisonsOn(core, tg) : [];
    c.flags.layers = layers.length; c.k *= 1 + .2 * layers.length;
    if (tg && layers.length) c.kit.runes(topOf(tg), { n: Math.min(8, layers.length * 2 + 2), r: 1.1, color: VENOM, life: .35, rise: -.4, spin: 2 });
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: '#2a5a1a', op: .5, life: .35 }); play('heavy_swing', .5); },
      impact(c, h, ctr, foes) {
        for (const f of foes) {
          slashArc(c, topOf(f, .6), p.facing, '#1a2a10', { tilt: 1.3, r: 1.3, life: .3 }); slashArc(c, topOf(f, .6), p.facing, VENOM, { tilt: 1.3, r: 1.1, life: .25 });
          if (f === tg && layers.length) { // the layers burst now: whatever they had left, all at once
            let rest = dotPending(f, 'poison'); for (const s of layers) if (s.left != null) rest += (s.owe ?? s.left) * core.dotAmount(s, f); // (dmg155: what the 4-tick queues still owe)
            const list = f._sk || []; for (let i = list.length - 1; i >= 0; i--) if (list[i].kind === 'poison') list.splice(i, 1);
            if (f.dots) f.dots = f.dots.filter((d) => d.kind !== 'poison'); clearDots(f, 'poison'); if (f._skq) delete f._skq.poison;
            if (rest > 0 && !f.dead) f.damage(rest, f.pos, { skill: true, knock: 0, dot: 'poison', el: 'poison' });
            c.kit.impact(f.pos, { color: VENOM, r: 2.2, ringR: 3, chips: 10, h: 1.1 }); g.fx?.spawn?.(V3(f.pos.x, f.pos.y + 1, f.pos.z), 30, { colors: [VENOM, '#c8ff8a', '#1a3a10'], speed: 5, life: .8, gravity: 2, size: .14 });
            g.floatAt?.(f.pos, L(`×${layers.length} רעל`, `x${layers.length} poison`), 'crit', 3.1); play('proc_poison', 1); g.hitstop?.(.07);
          } else c.kit.impact(f.pos, { color: VENOM, r: 1.4, ringR: 1.6, chips: 4, h: 1 });
        }
        play('swing3', 1);
      },
    });
  },
  rog_lethe_poison(c) {
    const p = c.p, g = c.g; play('throw', .6);
    runStd(c, {
      launch(c, from) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.16, 1), new THREE.MeshBasicMaterial({ color: LETHE, transparent: true, opacity: .9, fog: false })); m.material.userData.own = true; m.geometry.userData.own = true;
        m.position.set(from.x, from.y, from.z); const ent = c.kit.add(m, 2, (e, k, dt) => { m.rotation.x += dt * 6; m.rotation.y += dt * 9; });
        c.kit.trail(() => (ent.dead ? null : m.position), { color: LETHE, size: .08, life: .4, dur: 1.2, every: .015, rise: .4 }); play('wand_cast', .5); return ent;
      },
      contact(c, at, foe) {
        play('glass', .6); play('magic', .5); c.kit.flash(at, { color: '#e8f8ff', r: 1.4, life: .25 });
        g.fx?.spawn?.(V3(at.x, at.y, at.z), 22, { colors: [LETHE, '#ffffff', '#7ac8d8'], speed: 2.4, life: 1, gravity: -1.5, size: .12 });
        if (!foe) return;
        if (isBoss(foe)) { fs(foe).weak = now() + 6; g.floatAt?.(foe.pos, L('נחלש', 'Weakened'), 'miss', (foe.T?.height || 2) + .4); }
        else forget(g, foe, foe.elite ? 1.5 : 3);
        c.kit.runes(topOf(foe, 1), { n: 4, r: .7, color: LETHE, life: 1.2, rise: .5, spin: 1.5 });
      },
    });
  },
  rog_shadows_of_hermes(c) {
    const p = c.p, g = c.g; RS.echo = { n: 5, until: now() + 20 };
    play('fog_gather', .7); play('magic', .7); c.kit.raw.runes(p.pos, { n: 6, r: 1.3, color: VIOLET, life: 1, rise: 1 });
    for (const s of [-1, 1]) { const ai = c.kit.raw.afterimage(p.rig, { color: '#2a1a44', op: .75, life: .9 }); if (ai?.obj) { const a = p.facing + s * PI / 2; ai.obj.position.x += Math.sin(a) * 1.1; ai.obj.position.z += Math.cos(a) * 1.1; } smokePuff(c, { x: p.pos.x + Math.sin(p.facing + s * PI / 2) * 1.1, y: p.pos.y, z: p.pos.z + Math.cos(p.facing + s * PI / 2) * 1.1 }, 10); }
    doubles(c, 20); g.floatAt?.(p.pos, L('5 בבואות', '5 shadows'), 'exp', 2.6); c.finish(.4);
  },
  rog_theft_from_gods(c) {
    const p = c.p, g = c.g;
    runStd(c, {
      windup(c) { c.kit.afterimage(p.rig, { color: GOLD, op: .4, life: .3 }); play('dash_zip', .6); },
      impact(c, h, ctr, foes) {
        const last = h === c.e.hits[c.e.hits.length - 1];
        for (const f of foes) {
          slashArc(c, topOf(f), p.facing, last ? GOLD : VIOLET, { tilt: last ? -.8 : .8, r: 1.1 }); c.kit.flash(topOf(f), { color: GOLD, r: 1.1, life: .2 });
          if (!last) continue;
          const hi = isBoss(f) || f.elite, s = hi ? stealBuff(g, f) : null;
          if (s) { c.core.buff(c, s === 'rage' ? { power: .2, dur: 8, group: 'godtheft' } : { guard: .25, dur: 8, group: 'godtheft' }); g.floatAt?.(p.pos, s === 'rage' ? L('הזעם שלך', 'Its rage is yours') : L('המגן שלך', 'Its ward is yours'), 'exp', 2.8); }
          else if (!hi) { const H = g.hero, mx = H?.maxHp || p.maxHp || 100; p.hp = Math.min(mx, (p.hp || 0) + mx * .1); g.floatAt?.(p.pos, `+${Math.round(mx * .1)}`, 'heal', 2.6); }
          // the theft streams from the foe to her hand
          for (let i = 0; i <= 8; i++) { const k = i / 8, a = topOf(f), b = hand(p); g.fx?.spawn?.(V3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + Math.sin(k * PI) * .6, a.z + (b.z - a.z) * k), 2, { colors: [GOLD, '#fff2b0', s ? '#ff5ad8' : '#8dff9a'], speed: .4, life: .5, gravity: -.5, size: .1 }); }
          c.kit.runes(p.pos, { n: 5, r: 1, color: GOLD, life: .9, rise: 1 }); play('pickup', .9); play('magic', .5);
        }
        play('swing3', .7);
      },
    });
  },
};
// a foe forgets everyone (Lethe): no target for a while, back on its heels
function forget(g, e, dur) {
  const s = fs(e); s.forget = now() + dur;
  if (!Object.prototype.hasOwnProperty.call(e, 'target')) e.target = function () { if ((this._rog?.forget || 0) > (this.g.time || 0)) return null; delete this.target; return this.target(); };
  if (['chase', 'windup', 'attack'].includes(e.state)) { e.state = 'idle'; e.t = 0; }
  g.floatAt?.(e.pos, '?', 'miss', (e.T?.height || 2) + .4);
}
// the monsters round a point lose their anger at her (Night Cloak, Smoke Screen): a boss keeps it
function dropAnger(g, at, r) {
  for (const e of g.enemies || []) { if (!alive(e) || isBoss(e) || flat(e.pos, at) > r) continue; if (['chase', 'windup', 'aim'].includes(e.state)) { e.state = 'idle'; e.t = 0; } }
}

// the icons (24 px, the catalog's tile and frame round them)
const ICON = {
  rog_hermes_heist(d, c) { d.disk(12, 12, 8, '#2a1a44'); d.poly([[4, 10], [9, 6], [7, 12]], '#ffffff'); d.poly([[20, 10], [15, 6], [17, 12]], '#ffffff'); d.disk(12, 14, 4, '#c8902a'); d.disk(12, 14, 2.6, GOLD); d.p(12, 13, '#fff2b0'); for (const [x, y] of [[5, 19], [19, 19], [12, 4]]) d.disk(x, y, 1.6, c); },
  rog_hamstring(d, c) { d.poly([[7, 3], [12, 3], [12, 15], [18, 17], [18, 21], [6, 21]], '#5a4a3a'); d.rect(6, 19, 12, 2, '#3a3050'); d.line(3, 16, 16, 11, '#ff3a5a', 2); d.line(20, 4, 14, 10, '#e8ecf2'); d.line(21, 3, 22, 2, '#6a4a2a'); d.p(15, 9, '#ffffff'); void c; }, // (Roy 30.10, no look-alikes: a leg cut at the ankle)
  rog_night_of_nyx(d, c) { d.disk(12, 15, 10, '#140a24'); d.ring(12, 15, 10, c); for (const [x, y] of [[7, 11], [12, 8], [17, 12], [9, 15], [15, 16]]) d.p(x, y, '#ffffff'); d.disk(17, 8, 2.4, '#e8d8ff'); d.disk(18, 7.4, 2.2, '#140a24'); d.line(2, 22, 22, 22, NYX); },
  rog_night_cloak(d, c) { d.poly([[12, 3], [20, 21], [12, 18], [4, 21]], '#1a1030'); d.poly([[12, 6], [17, 19], [12, 16], [7, 19]], '#3a2a5a'); d.disk(12, 8, 2.5, '#0a0614'); d.p(11, 8, c); d.p(13, 8, c); },
  rog_erebus_strike(d, c) { d.disk(12, 12, 9, '#100c1c'); d.line(19, 4, 6, 17, '#e8ecf2'); d.line(20, 3, 22, 1, '#6a4a2a'); d.line(5, 18, 3, 20, '#ff3a5a'); d.ring(12, 12, 9, c); d.disk(7, 16, 2, '#ff3a5a'); },
  rog_smoke_screen(d, c) { d.disk(8, 14, 5, '#5a5868'); d.disk(15, 12, 6, '#8a8898'); d.disk(12, 17, 5, '#4a4658'); d.rect(10, 3, 4, 5, '#6a8a9a'); d.rect(11, 2, 2, 2, '#c8a878'); void c; },
  rog_talaria_dash(d, c) { d.poly([[4, 18], [16, 18], [18, 14], [8, 13]], '#c8902a'); d.poly([[8, 13], [3, 6], [11, 10]], '#ffffff'); d.poly([[10, 12], [8, 4], [14, 10]], '#e8ecf2'); for (let i = 0; i < 3; i++) d.line(15, 8 + i * 3, 22, 8 + i * 3, c); },
  rog_caduceus_cut(d, c) { d.line(12, 2, 12, 22, GOLD); for (let i = 0; i < 4; i++) { const y = 6 + i * 4; d.line(7, y, 17, y + 4, i % 2 ? VENOM : '#2a8a3a'); d.line(17, y, 7, y + 4, i % 2 ? '#2a8a3a' : VENOM); } d.poly([[6, 4], [12, 7], [18, 4], [12, 3]], '#ffffff'); void c; },
  rog_storm_of_blades(d, c) { d.ring(12, 12, 9, c); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = 12 + Math.cos(a) * 7, y = 12 + Math.sin(a) * 7; d.line(x, y, x + Math.cos(a + 1.9) * 5, y + Math.sin(a + 1.9) * 5, '#e8ecf2'); } d.disk(12, 12, 2, '#ffffff'); },
  rog_coup_de_grace(d, c) { d.disk(9, 15, 6, '#1a3a10'); for (const [x, y] of [[6, 13], [10, 18], [12, 12]]) d.disk(x, y, 1.6, VENOM); d.line(21, 3, 9, 15, '#e8ecf2'); d.line(22, 2, 23, 1, '#6a4a2a'); d.ring(9, 15, 7, c); },
  rog_lethe_poison(d, c) { d.disk(12, 14, 6, '#2a5a6a'); d.disk(12, 14, 4, LETHE); d.rect(10, 4, 4, 5, '#9ac8d8'); d.rect(11, 3, 2, 2, '#c8a878'); d.p(10, 12, '#ffffff'); d.line(3, 21, 21, 21, c); },
  rog_shadows_of_hermes(d, c) { for (const [x, col] of [[6, '#2a1a44'], [18, '#2a1a44'], [12, c]]) { d.disk(x, 7, 2.6, col); d.poly([[x - 3, 21], [x - 2, 10], [x + 2, 10], [x + 3, 21]], col); } d.p(12, 7, '#ffffff'); },
  rog_theft_from_gods(d, c) { d.disk(12, 7, 5, '#ffe9a0'); d.disk(12, 7, 3, '#ffffff'); d.poly([[5, 21], [8, 13], [12, 15], [16, 13], [19, 21]], '#c8902a'); d.line(8, 13, 9, 9, '#c8902a'); d.line(16, 13, 15, 9, '#c8902a'); d.ring(12, 7, 7, c); },
};

// ------------------------------------------------------------------------------------------- the job level's numbers
const ORIG = {}; // an old skill's numbers as the campaign has them (what the online ones are worked out from)
function remember(id) { const s = SKILLS[id]; if (!s || ORIG[id]) return; ORIG[id] = { ...s, hits: s.hits }; }
const MOVES = new Set(['dash', 'skill_005', 'blink', 'shuttle', 'skill_027', 'skill_079', 'skill_046', 'skill_057', 'rog_talaria_dash', 'rog_echidna_slide']); // (the Fang of Hermes: "dashes"; Echidna's Slide, the tier-2 move: mobility.js)

export function installJobRogue(g, { ui } = {}) {
  if (g.jobRogue) return g.jobRogue;
  RS.g = g;
  const toast = (x, ms = 4000) => ui?.toast?.(t(x), ms);
  const J = () => g.jobs, rogueOn = () => J()?.active === 'rogue', tierNow = () => (rogueOn() ? J().tier || 1 : 0), M = (k) => tierNow() >= k;
  const spec = (id) => g.jobArms?.specOf?.(id)?.id || null, wSpec = () => spec(g.hero?.weapon), oSpec = () => spec(g.hero?.gear?.shield);
  installRogueGear(g, ui);
  addRogueQuests();

  // ---- the new skills: SKILLS records, casts, packs, icons
  for (const d of NEW) {
    const T = R[d.id], e = { ...d, lvl: T.lvl, cost: T.cost, budget: +budgetOf(d).toFixed(3), seg: 0, mana: T.ult ? ULT_MANA : manaFor(T.cost, T.lvl, T.tier), cdS: T.cd || .01, k: tierK(T.lvl, T.tier) * ROG_MUL[T.tier], ready: true, vfx: 'vfx_' + d.id, sfx: 'sfx_' + d.id, icon: 'icon_' + d.id };
    if (!e.slot) e.slot = 'job'; e.node ||= { req: [] }; // (toSkill's temple line reads an ultimate's tree node)
    const s = toSkill(e); s.source = SRC;
    s.anim = d.anim; s.source = SRC; s.cd = T.cd; s.unlock = T.lvl; s.onMove = !!d.onMove; s.jobRogue = true; s.phase7 = true; s.tags = d.tags; // (phase7: a skill new in jobs 2-5, tests/jobs_core.mjs counts them)
    SKILLS[d.id] = s;
    PACKS[d.id] = { run: RUN[d.id], icon: ICON[d.id] };
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
  }
  for (const id of Object.keys(R)) if (!NEW_BY[id]) remember(id);
  for (const id of Object.keys(R)) { const s = SKILLS[id]; if (!s) continue; s.needs = null; s.jobNeeds = R[id].needs || null; }
  // the renamed ones (7.3 "was:"): the name, the text, the look's element
  for (const [id, x] of Object.entries(RENAME)) { const s = SKILLS[id]; if (!s) continue; s.name = x.name; s.desc = x.desc; if (s.cat) { s.cat.name = x.name; s.cat.desc = x.desc; if (x.el) { s.cat.el = x.el; s.el = x.el; } } }

  // ---- the numbers by her job level: cooldown, mana, damage (7.1, 7.2)
  let key = '';
  const refresh = (force) => {
    const H = g.hero; if (!H) return;
    const L0 = H.level || 1, W = H.W, tr = tierNow(), unit = W ? skillBase(W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1) : 1;
    const k2 = `${L0}|${H.weapon}|${Math.round(unit * 100)}|${g.jobs?.active}|${tr}`; if (k2 === key && !force) return; key = k2;
    for (const [id, T] of Object.entries(R)) {
      const s = SKILLS[id]; if (!s) continue;
      const K = tierK(L0, T.tier) * (ROG_MUL[tr] || 1) * (tr >= 5 && T.tier <= 2 ? 1 + MASTERY[5].lowTier : 1); // (13.4 knob 1 by the tier she holds, on every rogue skill, as the other three jobs: balance-all.md)
      s.cd = Math.max(.5, T.cd - (id === 'skill_057' && tr >= 4 ? MASTERY[4].stepCd : 0)); s.mana = T.ult ? ULT_MANA : manaFor(T.cost, L0, T.tier);
      const e = s.cat;
      if (e) { e.cdS = s.cd; e.mana = s.mana; e.k = K; }
      if (!T.beu) continue;
      const B = T.beu;
      if (e && (CAT[id] || NEW_BY[id])) { // a catalog skill (old or new): its blows and its poison scaled to the table's budget
        const b0 = (e._b0 ||= { budget: e.budget, hits: (e.hits || []).map((h) => h.beu), dot: e.dot?.beu });
        const f = B / b0.budget; (e.hits || []).forEach((h, i) => { h.beu = +(b0.hits[i] * f).toFixed(4); }); if (e.dot) e.dot.beu = +(b0.dot * f).toFixed(4); e.budget = B;
        s.power = +((e.hits?.[0]?.beu || 0) * K).toFixed(3);
      } else if (OLD_HITS[id]) { // an old skillbook skill: its power fields so its blows on one foe come to (1 - dot share) of the budget
        const o = ORIG[id], Mh = OLD_HITS[id], per = typeof Mh.per === 'function' ? Mh.per(o) : Mh.per, share = Mh.dot?.share || 0;
        const f = B * K * (1 - share) / Math.max(.001, o.power * per);
        for (const fl of Mh.fields) if (o[fl] != null) s[fl] = +(o[fl] * f).toFixed(4);
        if (Mh.dot) { const tm = typeof Mh.dot.time === 'function' ? Mh.dot.time(o) : o[Mh.dot.time] || 4, lvlMul = 1 + (L0 - 1) * .06; s[Mh.dot.field] = +(B * K * share * unit / (tm * lvlMul)).toFixed(3); }
      }
    }
    // the first tier's skills under the masteries (10) and her tier's knob: Viper's Bite -1 s from tier 2; tiers 1-2 +15% BEU from tier 5
    const fcd = T1_0.fangs - (tr >= 2 ? MASTERY[2].fangsCd : 0), mul = T1_0.mul * (ROG_MUL[tr] || 1) * (tr >= 5 ? 1 + MASTERY[5].lowTier : 1);
    if (T1.fangs.cd !== fcd || JOB_MUL.rogue !== mul) { T1.fangs.cd = fcd; JOB_MUL.rogue = mul; g.jobT1?.refresh?.(true); }
  };
  const T1_0 = { fangs: T1.fangs.cd, mul: JOB_MUL.rogue };
  let acc = 0;
  g.updaters?.push({ fn: (dt) => { if ((acc += dt) < .5) return; acc = 0; refresh(); hookCore(); hookJobs(); giveTier(); } });
  setTimeout(() => refresh(true), 0);

  // ---- the weapon each skill needs (7.3: short = a dagger or a pair; pair = a pair only) joins the job lock
  const MEETS = { short: () => g.jobT1?.MEETS?.short?.() ?? ['dagger', 'rogPair'].includes(catOf(g.hero?.weapon)), pair: () => catOf(g.hero?.weapon) === 'rogPair' || g.hero?.W?.style === 'dual' };
  JX.lock.need_pair = L('הכישור הזה דורש זוג להבים.', 'This skill needs a pair of blades.');
  JX.lock.need_short ||= L('הכישור הזה דורש פגיון או זוג להבים.', 'This skill needs a dagger or a pair of blades.');
  // ---- the free skills of each advancement (7.3: the tier's two first), and the tier's starter piece (18.2)
  const giveFree = (tier) => {
    const H = g.hero; if (!H) return [];
    const got = []; for (const id of FREE_T[tier] || []) { if (!SKILLS[id] || H.skills.includes(id)) continue; H.skills.push(id); got.push(id); const i = H.slots.indexOf(null); if (i >= 0 && i !== 3) H.slots[i] = id; }
    if (got.length) { toast(L(`מתנת הדרגה: ${got.map((id) => SKILLS[id].name.he).join(', ')}`, `The advancement's gift: ${got.map((id) => SKILLS[id].name.en).join(', ')}`), 6000); J()?.refresh?.(); }
    return got;
  };
  function giveTier() {
    const j = J(); if (!j || !rogueOn() || !g.hero || g.state !== 'play' || !g.flags) return;
    const F = (g.flags.rogFree ||= {}); for (let tr = 2; tr <= (j.tier || 1); tr++) if (!F[tr]) { F[tr] = 1; giveFree(tr); g.autosave?.(); }
  }
  function hookJobs() {
    const j = J(); if (!j || j._rog) return; j._rog = true;
    const lock0 = j.skillLock;
    j.skillLock = (id) => { const r = lock0(id); if (r || !j.active) return r; const n = R[id]?.needs; return n && MEETS[n] && !MEETS[n]() ? 'need_' + n : null; };
    const met0 = j.needsMet; j.needsMet = (id) => { const n = R[id]?.needs; return (!met0 || met0(id)) && (!n || MEETS[n]()); };
    // a later tier of the rogue: the starter piece of the tier (rogue_gear.js) beside jobarms.js's dagger of the tier's level
    const adv = j.advance;
    j.advance = async (jobId, path) => { const before = j.active === 'rogue' ? j.tier : 0; const r = await adv(jobId, path); if (r?.ok && jobId === 'rogue' && j.active === 'rogue' && j.tier > before && before >= 1) g.rogueGear?.tierStarter?.(j.tier); return r; };
    // blind (12.1): a blinded foe misses before her luck is asked; Thieves' Luck (10, tier 3): an evade readies a sure critical
    const ev0 = j.evade;
    j.evade = (from, o = {}) => {
      const e = o.src?.level ? o.src : nearestFoe(from);
      const b = e?._rog?.blind > now() ? BLIND.nyx * (isBoss(e) ? BLIND.boss : 1) : 0;
      if (b && Math.random() < b) { play('dodge', .5); return t(L('החטאה (מסונוור)', 'Miss (blinded)')); }
      const r = ev0(from, o);
      if (r && M(3)) { RS.luck = now() + MASTERY[3].thievesLuck; g.floatAt?.(g.player.pos, L('מזל הגנבים', "Thieves' Luck"), 'exp', 2.6); }
      return r;
    };
    // a charm's LUK and the Night Thief's (6.6: "counted in evasion")
    const gs0 = j.gearStat; j.gearStat = (k) => (gs0 ? gs0(k) : 0) + (k === 'luk' ? NIGHTTHIEF.luk[nightthiefStage(g.hero) - 1] || 0 : 0);
  }
  hookJobs();
  function nearestFoe(from) { if (!from) return null; let best = null, bd = 12; for (const e of g.enemies || []) { if (e.dead) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd) { bd = d; best = e; } } return best; }

  // ---- stealth (12.1): RS.stealth(seconds, midFight); a blow breaks it (the ambush), the time runs out, Nyx's dome holds it
  let ghost = null;
  RS.stealth = (dur, mid) => {
    const st = nightthiefStage(g.hero), extra = (NIGHTTHIEF.stealth[st - 1] || 0) + (mid && (wSpec() === 'rog_nyx_eclipse' || oSpec() === 'rog_ring_of_gyges') ? 1 : 0);
    RS.until = Math.max(RS.until, now() + dur + extra); RS.broke = false;
  };
  RS.inNyx = () => { const N = RS.nyx, p = g.player; return !!N && N.until > now() && !!p && Math.hypot(p.pos.x - N.x, p.pos.z - N.z) < N.r; };
  RS.hidden = () => RS.until > now() || RS.inNyx();
  const ghostOn = (p) => {
    if (!p?.rig) return; ghost ||= { orig: new Map(), hid: new Set(), mats: new Set(), t: 0 };
    p.rig.root.traverse((o) => {
      if (!o.isMesh || o.userData.fx || ghost.orig.has(o)) return;
      if (o.userData.outline && !o.userData.hd) { if (o.visible) { o.visible = false; ghost.hid.add(o); } return; }
      const m = o.material; if (!m || m.userData?.rogGhost) return;
      const mk = (x) => { const n = x.clone(); n.transparent = true; n.opacity = .32; n.depthWrite = false; n.userData = { ...n.userData, rogGhost: true, own: true }; if (n.color) n.color.lerp(new THREE.Color('#2a1a44'), .55); ghost.mats.add(n); return n; };
      ghost.orig.set(o, m); o.material = Array.isArray(m) ? m.map(mk) : mk(m);
    });
  };
  const ghostOff = () => { if (!ghost) return; for (const [o, m] of ghost.orig) o.material = m; for (const o of ghost.hid) o.visible = true; for (const m of ghost.mats) m.dispose?.(); ghost = null; };
  let wasHidden = false, mote = 0;
  g.updaters?.push({ fn: (dt) => {
    const p = g.player; if (!p) return;
    const on = rogueOn() && RS.hidden() && !p.dead;
    if (on) {
      g.playerVeiled = true; ghostOn(p);
      if ((ghost.t -= dt) <= 0) { ghost.t = .5; ghostOn(p); } // (a weapon changed: its meshes too)
      for (const m of ghost.mats) m.opacity = (RS.until - now() < 1 && !RS.inNyx() ? (Math.floor(now() * 8) % 2 ? .5 : .22) : .3 + Math.sin(now() * 5) * .04);
      if ((mote -= dt) <= 0) { mote = .08; g.fx?.spawn?.(V3(p.pos.x + (Math.random() - .5) * .6, p.pos.y + .3 + Math.random() * 1.4, p.pos.z + (Math.random() - .5) * .6), 1, { colors: ['#1a1030', '#3a2a5a', '#9a8ad0'], speed: .3, gravity: -1.4, life: .6, size: .09 }); }
    } else if (wasHidden) { if (!p.veiled) g.playerVeiled = false; ghostOff(); if (RS.until > -1 && !RS.broke) { RS.until = -1; } try { g.skillFx?.ring?.(p.pos, { r0: .3, r1: 1.6, color: VIOLET, life: .3 }); } catch { /* no fx */ } }
    wasHidden = on;
    // Nyx's dome blinds whoever is in it
    const N = RS.nyx; if (N && N.until > now()) for (const e of g.enemies || []) { if (!e.dead && Math.hypot(e.pos.x - N.x, e.pos.z - N.z) < N.r) fs(e).blind = now() + .4; }
    else if (N) RS.nyx = null;
    tickCds(dt);
  } });

  // ---- every blow: the ambush, control (12.2), Thieves' Luck, the named pieces (the items' critAdd and pre, main.js hitEnemy)
  const ambushK = () => (M(3) ? MASTERY[3].ambush : STEALTH.ambush) + (NIGHTTHIEF.ambush[nightthiefStage(g.hero) - 1] || 0) + (wSpec() === 'rog_nyx_thorn' ? .15 : 0) + (oSpec() === 'rog_hades_cap_shard' ? .2 : 0);
  const controlled = (e) => (e.stunT || 0) > 0 || (e.slow >= 1 && e.slowT > 0);
  const wrapItems = (v) => {
    if (!v || v._rog) return; v._rog = true;
    const crit0 = v.critAdd.bind(v), pre0 = v.pre.bind(v), hurt0 = v.hurt.bind(v);
    v.critAdd = (e) => {
      let a = crit0(e); if (!e || !rogueOn()) return a;
      let k = 1; const fx = g.skillFx, p = g.player;
      const veil = !!p?.veiled && !!fx?.veil;
      if (RS.hidden() || veil) { // the ambush (12.1): a sure critical and +50% (+80%); a stealth (not Nyx's dome) breaks
        k *= 1 + ambushK(); a += 1;
        if (!RS.inNyx()) { RS.until = -1; RS.broke = true; if (veil) fx.veil.until = fx.now(); }
        g.floatAt?.(e.pos, L('מארב!', 'Ambush!'), 'crit', (e.T?.height || 2) + .6); play('proc_execute', .5);
      }
      if (controlled(e)) { k *= 1 + CONTROL.add; a += CONTROL.crit; } // 12.2: rooted, stunned, frozen
      if (RS.luck > now()) { RS.luck = -1; a += 1; }
      RS.pend = k !== 1 ? { e, k } : null;
      return a;
    };
    v.pre = (e, info = {}) => {
      const P = pre0(e, info); let k = 1;
      if (RS.pend && RS.pend.e === e) { k *= RS.pend.k; RS.pend = null; }
      // Hypnos and Thanatos: one puts to sleep (6% a blow, an ordinary foe, 2 s; once in 4 s), one kills (+15% on a sleeper)
      if (rogueOn() && wSpec() === 'rog_hypnos_thanatos' && e && !isBoss(e) && !e.elite) {
        if ((e._rog?.sleep || 0) > now()) k *= 1.15;
        else if (RS.sleepIcd < now() && Math.random() < .06) { RS.sleepIcd = now() + 4; fs(e).sleep = now() + 2; e.stunT = Math.max(e.stunT || 0, 2); g.floatAt?.(e.pos, 'Zzz', 'miss', (e.T?.height || 2) + .4); }
      }
      return k === 1 ? P : { ...P, mul: P.mul * k };
    };
    // Lethe on a boss: its blows 10% weaker for 6 s
    v.hurt = (amount, from) => { let a = hurt0(amount, from); const e = from && nearestFoe(from); if (a > 0 && e?._rog?.weak > now()) a *= .9; return a; };
  };
  const D = Object.getOwnPropertyDescriptor(g, 'items');
  let items = g.items; wrapItems(items);
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => (D?.get ? D.get() : items), set: (v) => { if (D?.set) D.set(v); else items = v; wrapItems(D?.get ? D.get() : v); } });
  // Shadows of Hermes: a skill's blow strikes twice more at 30% (the doubles), for her next 5 skills
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    const r = hit0(e, mul, heavy, from, extra);
    const E = RS.echo;
    if (E && E.n > 0 && E.until > now() && !extra.echo && rogueOn() && e && !e.dead) {
      for (const k of [1, 2]) g.skillFx?.after?.(k * .12, () => {
        if (!alive(e)) return; g.hitEnemy(e, mul * .3, false, from, { ...extra, echo: true, knock: 0, stun: 0, stagger: 0, critAdd: 0 });
        const core = g.skillCore; if (core) { const ai = core.kit.afterimage(g.player.rig, { color: '#2a1a44', op: .55, life: .3 }); if (ai?.obj) { const a = Math.atan2(g.player.pos.x - e.pos.x, g.player.pos.z - e.pos.z) + (k === 1 ? .9 : -.9); ai.obj.position.set(e.pos.x + Math.sin(a) * 1.3, ai.obj.position.y, e.pos.z + Math.cos(a) * 1.3); } }
      });
    }
    return r;
  };
  // Autolycus' Dagger: Cutpurse steals double
  const cp0 = g.jobT1?.T1S?.cutpurse;
  if (cp0) g.jobT1.T1S.cutpurse = (gg, e) => { const out = cp0(gg, e); if (out?.d && rogueOn() && wSpec() === 'rog_autolycus_dagger') { g.hero.addItem('drachma', out.d); out.d *= 2; } return out; };
  // Son of Shadows (10, tier 2): Backstab counts as "behind" against a stunned, rooted or marked foe
  if (PACKS.rog_backstab?.run) {
    const bs0 = PACKS.rog_backstab.run;
    PACKS.rog_backstab.run = (c) => {
      const p = c.p, tg = alive(c.tgt) ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 3.4, arc: 1.6, cap: 1 })[0];
      const marked = tg && ((tg.marked || 0) > (g.skillFx?.now?.() ?? now()) || (tg._t1?.mark || 0) > now());
      if (!(M(2) && tg && (controlled(tg) || marked))) return bs0(c);
      const f0 = tg.facing; tg.facing = Math.atan2(p.pos.x - tg.pos.x, p.pos.z - tg.pos.z) + PI; // (the angle test reads it once, at the start)
      try { return bs0(c); } finally { tg.facing = f0; }
    };
  }
  // ---- the poisons (10): they stack to 3 from tier 3; +10% from tier 4 (the core's and the old skills' alike)
  let hooked = null;
  function hookCore() {
    const core = g.skillCore; if (!core || hooked === core) return; hooked = core;
    const dot0 = core.dot.bind(core), amt0 = core.dotAmount.bind(core);
    core.dot = (c, e, sp) => (sp?.kind === 'poison' && M(3) && rogueSkill(c?.id) ? dot0(c, e, { ...sp, rule: 'stack', max: Math.max(sp.max || 1, MASTERY[3].poisonStacks) }) : dot0(c, e, sp));
    core.dotAmount = (st, e) => amt0(st, e) * (st?.kind === 'poison' && M(4) && rogueSkill(st.id) ? 1 + MASTERY[4].poison : 1);
  }
  const rogueSkill = (id) => !!R[id] || T1[id]?.job === 'rogue';
  const addDot0 = Enemy.prototype.addDot;
  if (!addDot0._rog) {
    Enemy.prototype.addDot = function (kind, dps, dur, stacks = 1) { if (kind === 'poison' && this.g === g && rogueOn()) { if (M(4)) dps *= 1 + MASTERY[4].poison; if (M(3)) stacks = Math.max(stacks, MASTERY[3].poisonStacks); } return addDot0.call(this, kind, dps, dur, stacks); };
    Enemy.prototype.addDot._rog = true;
  }

  // ---- casts seen through the cooldowns (any skill: the old ones have no core event): charges, the Fang of Hermes, the shadows
  const prev = {};
  function tickCds(dt) {
    const H = g.hero; if (!H?.cds) return;
    const wantCh = { rog_talaria_dash: R.rog_talaria_dash.charges, dash: 0 }; // (Roy 09.11: Hermes' Stride is a speed blessing now; two casts of a blessing in a row are no charges: the mastery's second charge no longer applies)
    for (const id of Object.keys(wantCh)) if (!(SKILLS[id]?.cd > 0)) wantCh[id] = 0; // (Roy 05.11, skillrules.js: a move with no cooldown needs no charges)
    for (const [id, n] of Object.entries(wantCh)) { const C = RS.ch[id] ||= { n: n || 1, max: n || 1, t: 0 }; if (C.max !== (n || 1)) { C.max = n || 1; C.n = Math.min(C.n, C.max); } }
    for (const id of Object.keys(H.cds)) {
      const v = H.cds[id] || 0, was = prev[id] || 0;
      if (v > was + .25 && rogueOn()) cast(id, H);
      prev[id] = H.cds[id] || 0;
    }
    for (const [id, C] of Object.entries(RS.ch)) {
      if (C.max <= 1 || C.n >= C.max) continue;
      C.t -= dt; if (C.t <= 0) { C.n++; C.t = C.n < C.max ? (SKILLS[id]?.cd || 6) * cdMul(id) : 0; if ((H.cds[id] || 0) > .3) { H.cds[id] = 0; prev[id] = 0; } }
    }
  }
  const cdMul = (id) => (MOVES.has(id) && wSpec() === 'rog_hermes_fang' ? .8 : 1);
  function cast(id, H) {
    const C = RS.ch[id];
    if (C && C.max > 1) {
      if (C.n >= C.max) C.t = (SKILLS[id]?.cd || 6) * cdMul(id);
      C.n = Math.max(0, C.n - 1);
      H.cds[id] = C.n > 0 ? .3 : C.t;
    } else if (cdMul(id) !== 1) H.cds[id] *= cdMul(id);
    prev[id] = H.cds[id];
    if (RS.echo && id !== 'rog_shadows_of_hermes' && RS.echo.n > 0) { RS.echo.n--; if (RS.echo.n <= 0) RS.echo = null; }
  }

  // ---- the hall: the trainer's ultimate (7.3: after the master's trial, x1.5), Autolycus' options (the quests), Agamede's
  (g.jobExt ||= {}).rogue = {
    trainer(id, o) {
      const tier = Object.entries(ULT_OF).find(([, u]) => u === id)?.[0]; if (!tier) return o;
      o.price = [{ ...o.price[0], n: priceOf(id) }]; // the skill economy (Roy 30.10): an ultimate x2 (skillecon.js; was ULT_PRICE_MUL x1.5)
      if (!o.owned && !g.quests?.done?.has(ULT_QUEST[tier]) && o.can !== false) { o.note = L('קודם הניסיון של אוטוליקוס (האולטימייט)', "First Autolycus' trial (the ultimate)"); o.can = false; }
      return o;
    },
    // Sinon (16.3): the set's pieces at her level (jobshops.js outfitter hook)
    outfitter(add, lv) { for (const id of g.rogueGear?.stock?.(lv) || []) add(id); },
  };
  g.jobRogueQ = installRogueQuests(g, { ui, RS }); // (its state() and shut() for the tests)

  g.jobRogue = { R, RS, NEW: NEW_BY, refresh, MEETS, ORIG, budgetOf, giveFree, kOf: (id) => tierK(g.hero?.level || 1, R[id]?.tier || tierNow() || 1) * (ROG_MUL[tierNow()] || 1), ambushK, stealBuff, forget };
  for (const id of Object.keys(NEW_BY)) iconFor(id).catch(() => {});
  return g.jobRogue;
}
