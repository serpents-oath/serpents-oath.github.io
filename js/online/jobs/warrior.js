// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 7, 8 "warrior, jobs 2-5", 12.1-12.4; the coordinator 28.10:
// "every skill of tiers 2-5, fully playable: effects, VFX and animations in the game's style, mana, cooldowns, the BEU budget,
// weapon needs, tags"): the warrior from level 40 to 300, ONLINE ONLY (main.js installs it after jobt1.js, only online; the
// campaign's SKILLS records are only changed here, so the campaign never sees any of it).
//   the old ones (25)   keep their casts and looks; their numbers join jobt1.js's table (T1): cooldown, mana by her job level
//                       (7.2), damage = the table's BEU x tierK x JOB_MUL (7.1); the weapon each needs joins the job lock.
//                       Changes the spec asks: Selene's Crescent with any weapon; the Phalanx shields the allies behind her;
//                       the War Cry +10% to the party in 12 m; the Minotaur Charge knocks a sundered foe down; Nemean Rush and
//                       Ladon's Descent named so (were Lionheart Rush, Dragon Soul Descent)
//   the new ones (7)    Spirits of Marathon, Banner of Ares, The Twelve Labours (ult), Hydra Cleave, Club of Heracles, Nemean
//                       Hide, Rally of Heroes: catalog-style entries cast on the combat core with their own look (packs here)
//   ultimates (4)       a flat 250 mana (7.2); bought from Hippolyta after the ultimate trial (warrior_quests.js)
//   masteries (8)       Myrmidon's Discipline (sunder 15%, Thrust and Arc -1 s), Polemarch's Command (Challenge guards the
//                       party, Axe Smash Break x1.5), Grace of Ares (+6% on a sundered foe, Leap -2 s), Blood of Heracles
//                       (jobs 1-2 +15% BEU, Challenge -6 s): while the warrior is the active job, from her tier
//   Break (12.3)        js/online/jobs/breakmeter.js; each warrior skill's Break is warrior_data.js brk
//   party (7.4, 12.4)   js/online/jobs/partybuff.js: War Cry, Challenge (job 3), Phalanx, Spirits, Banner, Rally
//   the tier's gifts    the two first skills of each tier (7.3, FREE_WAR) once she reaches it
import * as THREE from '../../three.module.min.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SKILLS, EXTRA_ICONS, iconFor } from '../../weapons.js';
import { toSkill } from '../../skillcat.js';
import { catalogTile } from '../../skillicons.js';
import { PACKS, castCatalog } from '../../skillpacks/index.js';
import { runStd } from '../../skillstd.js';
import { addCast } from '../../skills.js';
import { bless } from '../../skillbook.js';
import { audio } from '../../audio.js';
import { JX } from '../jobs.js';
import { T1, OLD_HITS, STATUS, tierK, manaFor } from '../jobt1data.js';
import { T1S } from '../jobt1.js';
import { WAR, OLD_WAR, MASTERY, FREE_WAR, ULT_MANA, BREAK, PARTY_BUFF, TIER_K } from './warrior_data.js';
import { installBreakMeter } from './breakmeter.js';
import { installPartyBuffs } from './partybuff.js';
import { hitR } from '../../hitbox.js'; // Roy 13.11: the monsters' hitbox x1.3 (her hit tests only)

const PI = Math.PI, TAU = PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ahead = (p, d, y = 1.2, a = 0) => ({ x: p.pos.x + Math.sin(p.facing + a) * d, y: p.pos.y + y, z: p.pos.z + Math.cos(p.facing + a) * d });
const topOf = (e, k = .6) => ({ x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * k, z: e.pos.z });
const own = (m) => { m.material.userData.own = true; m.geometry.userData.own = true; return m; };
const glow = (color, op = .6, add = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
const solid = (color) => new THREE.MeshLambertMaterial({ color });
const SRC = L('נלמד אצל אניו, כוהנת ארס, בשדה מרתון (או ניתן בעלייה בדרגה)', 'Taught by Enyo, priestess of Ares, on the Plain of Marathon (or given with the tier)');
const SRC_ULT = L('אולטימייט: היפוליטה מלמדת אותו אחרי ניסיון האולטימייט', 'Ultimate: Hippolyta teaches it after the ultimate trial');
const sundered = (e) => (e?._t1?.sunder || 0) > (T1S.g?.time || 0);

// ------------------------------------------------------------------------------------------- the new skills (catalog format)
// beu: the table's budget split over the blows (7.1); refresh (jobt1.js) scales them to WAR[id].beu as she plays
const NEW = [
  { id: 'war_marathon_spirits', name: L('רוחות מרתון', 'Spirits of Marathon'), el: 'light', tags: ['buff', 'party', 'sunder', 'defense'],
    desc: L('שורת הופליטים רפאים מתייצבת לצידך ל־8 שניות: את ובעלי ברית ב־10 מ׳ סופגים 12% פחות נזק, וכל אויב שהרוחות נוגעות בו מקבל שבירת שריון.', 'A row of ghostly hoplites forms up beside you for 8 s: you and the allies within 10 m take 12% less damage, and every foe the spirits touch is Sundered.'),
    tgt: 'self', anim: 'rise', dur: .6, buff: { guard: .12, dur: 8, group: 'spirits', rank: 1 }, hits: [] },
  { id: 'war_ares_banner', name: L('דגל ארס', 'Banner of Ares'), el: 'fire', tags: ['buff', 'party', 'sunder', 'zone'],
    desc: L('את נועצת דגל מלחמה באדמה ל־12 שניות: בעלי ברית ב־6 מ׳ ממנו מקבלים 8% נזק ו־8% הגנה, וכל אויב בתוך המעגל נשאר עם שבירת שריון.', 'You drive a war banner into the ground for 12 s: allies within 6 m of it deal 8% more damage and have 8% more defence, and every foe inside the circle stays Sundered.'),
    tgt: 'self', anim: 'smash', dur: .7, hits: [] },
  { id: 'war_twelve_labours', name: L('שנים עשר האתגרים', 'The Twelve Labours'), el: 'earth', tags: ['ultimate', 'physical', 'aoe', 'multihit'], slot: 'ult', ult: 4,
    desc: L('שתים־עשרה מכות ברצף מהיר, כל אחת בדמות אתגר אחר של הרקלס: האריה, ההידרה, האיילה, החזיר, האורוות, הציפורים, השור, הסוסות, החגורה, הבקר, התפוחים; והאחרונה, קרברוס, חבטת קרקע של 10 מ׳.', "Twelve blows in quick succession, each in the shape of another of Heracles' labours: the lion, the hydra, the hind, the boar, the stables, the birds, the bull, the mares, the girdle, the cattle, the apples; and the last, Cerberus, a ground slam 10 m across."),
    tgt: 'around', radius: 10, cap: 10, anim: 'ult', dur: 3.4,
    hits: [{ at: .35, beu: .25, n: 11, every: .21, r: 3.4, cap: 4, once: 'pulse', phase: 'labour' }, { at: 2.95, beu: 1.6, r: 10, phase: 'cerberus', heavy: true }] },
  { id: 'war_hydra_cleave', name: L('ביקוע ההידרה', 'Hydra Cleave'), el: 'poison', tags: ['physical', 'cone', 'sunder'], budget: 4.83,
    desc: L('חיתוך רחב לפנייך. מכל אויב שנפגע ״צומח״ חיתוך הד אחרי חצי שנייה, כמו ראש של הידרה; נגד אויב עם שבירת שריון ההד כפול.', 'A wide cut in front of you. From every foe it strikes an echo cut "grows" half a second later, like a hydra\'s head; against a Sundered foe the echo is doubled.'),
    tgt: 'cone', range: 5, arc: 2.2, cap: 8, anim: 'sweep', dur: .8, hits: [{ at: .32, beu: 2.9, heavy: true }], echo: 1.93 },
  { id: 'war_heracles_club', name: L('האלה של הרקלס', 'Club of Heracles'), el: 'earth', tags: ['physical', 'single', 'control', 'break'],
    desc: L('אלת עץ זית ענקית נוחתת מלמעלה: אויב רגיל מוכה בהלם, ובוס סופג Break עצום. נגד בוס שבור: 40% יותר נזק.', 'A huge olive-wood club comes down from above: a normal foe is stunned, a boss takes an enormous Break. Against a Broken boss: 40% more damage.'),
    tgt: 'melee', range: 3.4, arc: 1.4, cap: 1, anim: 'smash', dur: 1, hits: [{ at: .55, beu: 6.82, heavy: true }], cc: [{ k: 'stun', dur: 1.5, elite: .5, boss: 0 }] },
  { id: 'war_nemean_hide', name: L('עור האריה הנמאי', 'Nemean Hide'), el: 'light', tags: ['buff', 'defense', 'taunt'], onMove: true,
    desc: L('את עוטה את עור האריה ל־6 שניות: שום מכה לא הודפת או מטלטלת אותך, את סופגת 30% פחות נזק, וכל המפלצות ב־8 מ׳ נמשכות אלייך ותוקפות אותך.', 'You wear the lion\'s hide for 6 s: no blow pushes or staggers you, you take 30% less damage, and every monster within 8 m is dragged to you and attacks you.'),
    tgt: 'self', anim: 'cast', dur: .5, buff: { guard: .30, dur: 6, group: 'defense', rank: 4 }, hits: [] },
  { id: 'war_heroes_rally', name: L('קריאת הגיבורים', 'Rally of Heroes'), el: 'light', tags: ['buff', 'party', 'heal', 'cleanse'],
    desc: L('קריאה שמעירה גיבורים: את ובעלי ברית ב־12 מ׳ מתרפאים ב־10% מהחיים, כל האטה נמחקת, ו־8 שניות של 10% יותר נזק.', 'A call that wakes heroes: you and the allies within 12 m heal 10% of your health, every slow is cleared, and 8 s of 10% more damage.'),
    tgt: 'self', anim: 'rise', dur: .7, buff: { power: .10, dur: 8, group: 'rally', rank: 1 }, hits: [] },
];
const NEW_BY = Object.fromEntries(NEW.map((e) => [e.id, e]));
const budgetOf = (e) => e.budget ?? (e.hits || []).filter((h) => h.cond !== 'others').reduce((a, h) => a + h.beu * Math.max(1, h.n | 0), 0);

// ------------------------------------------------------------------------------------------- shapes for the looks
function hopliteGhost(color = '#cfe8ff') { // a hoplite of light: crest, helm, shield and spear (box voxels, the game's style)
  const grp = new THREE.Group(), m = glow(color, .5), m2 = glow('#ffffff', .65);
  const box = (w, h, d, x, y, z, mat = m) => { const b = own(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)); b.position.set(x, y, z); grp.add(b); return b; };
  box(.42, .7, .26, 0, 1.15, 0); box(.16, .62, .18, -.1, .4, 0); box(.16, .62, .18, .1, .4, 0); box(.3, .3, .3, 0, 1.7, 0, m2); box(.06, .22, .42, 0, 1.92, -.02);
  const sh = own(new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .06, 12), glow('#e8c070', .55))); sh.rotation.z = PI / 2; sh.position.set(-.34, 1.15, .12); sh.rotation.y = .2; grp.add(sh);
  box(.05, .05, 2.4, .28, 1.3, .4, m2).rotation.x = -.15;
  return grp;
}
function bannerOfAres() { // a bronze pole, a red cloth that waves, a crested finial
  const grp = new THREE.Group(), bronze = solid('#b07a3a');
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 3.6, 6), bronze); pole.position.y = 1.8; grp.add(pole);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, .07, .07), bronze); bar.position.set(.6, 3.3, 0); grp.add(bar);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(.12, .4, 4), solid('#e8c060')); fin.position.y = 3.8; grp.add(fin);
  const cg = new THREE.PlaneGeometry(1.2, 1.5, 8, 4), cloth = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ color: '#a8221e', side: THREE.DoubleSide })); cloth.position.set(.62, 2.52, 0); grp.add(cloth);
  const em = new THREE.Mesh(new THREE.BoxGeometry(.36, .42, .02), solid('#e8c060')); em.position.set(.62, 2.6, .02); grp.add(em); // (Ares' helm on it)
  const base = cg.attributes.position.array.slice();
  for (const o of [pole, bar, fin, cloth, em]) { o.material.userData.own = true; o.geometry.userData.own = true; }
  return { grp, wave: (tt) => { const a = cg.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = base[i] + .6; a[i + 2] = Math.sin(tt * 4 + x * 3) * .12 * x; } cg.attributes.position.needsUpdate = true; } };
}
function olympicClub() { // an olive trunk torn up by the roots: knots, and leaves at its head
  const grp = new THREE.Group(), wood = solid('#6a4a2a');
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.42, .16, 3.4, 7), wood); trunk.position.y = 1.7; grp.add(trunk);
  for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .2), solid('#4a3220')); const a = i * 2.1; k.position.set(Math.sin(a) * .34, 1.6 + i * .3, Math.cos(a) * .34); grp.add(k); }
  for (let i = 0; i < 5; i++) { const lf = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, .16), solid('#6a8a3a')); const a = i * 1.3; lf.position.set(Math.sin(a) * .5, 3.3, Math.cos(a) * .5); lf.rotation.y = a; grp.add(lf); }
  grp.traverse((o) => { if (o.isMesh) { o.material.userData.own = true; o.geometry.userData.own = true; } });
  return grp;
}
const LABOURS = [
  [L('האריה הנמאי', 'Nemean Lion'), '#ffd24a'], [L('ההידרה', 'Hydra'), '#7ae05a'], [L('האיילה', 'Ceryneian Hind'), '#ffe9a0'],
  [L('החזיר', 'Erymanthian Boar'), '#c8905a'], [L('האורוות', 'Augean Stables'), '#5ad8e0'], [L('הציפורים', 'Stymphalian Birds'), '#d8b070'],
  [L('השור', 'Cretan Bull'), '#ff6a4a'], [L('הסוסות', 'Mares of Diomedes'), '#c84a3a'], [L('החגורה', 'Girdle of Hippolyta'), '#ff9ad8'],
  [L('הבקר', 'Cattle of Geryon'), '#e05a3a'], [L('התפוחים', 'Golden Apples'), '#ffd040'], [L('קרברוס', 'Cerberus'), '#b08aff'],
];

// ------------------------------------------------------------------------------------------- the packs: look and sound
const RUN = {
  war_marathon_spirits(c) {
    const p = c.p, g = c.g; play('rise_cry', .8); play('aegis_brace', .7); play('bell', .4);
    c.kit.runes(p.pos, { n: 6, r: 1.4, color: '#cfe8ff', life: 1, rise: 1 }); c.kit.wall(p.pos, { color: '#cfe8ff', r0: .4, r1: 10, h: .9, life: .7, layers: 3 });
    const ghosts = [], until = (g.time || 0) + 8;
    for (let i = 0; i < 5; i++) { const gh = hopliteGhost(); g.scene.add(gh); ghosts.push({ gh, side: (i - 2) * 1.25, rise: i * .08 }); }
    let pulse = 0;
    c.kit.raw.add(null, 8.2, (en, k, dt) => {
      const tt = g.time || 0, f = p.facing, rx = Math.cos(f), rz = -Math.sin(f), op = k < .05 ? k / .05 : k > .9 ? (1 - k) / .1 : 1;
      for (const s of ghosts) { const x = p.pos.x + rx * s.side * 1.0 - Math.sin(f) * 1.3, z = p.pos.z + rz * s.side - Math.cos(f) * 1.3; s.gh.position.set(x, g.world.ground(x, z) + Math.sin(tt * 2 + s.side) * .05, z); s.gh.rotation.y = f; s.gh.traverse((o) => { if (o.material) o.material.opacity = (o.material.userData.op ??= o.material.opacity) * op; }); }
      if ((pulse -= dt) <= 0 && tt < until) { // the spirits' spears touch the foes near them (12.1 sunder)
        pulse = .5;
        for (const e of g.enemies || []) { if (!alive(e) || e.peaceful) continue; if (ghosts.some((s) => flat(s.gh.position, e.pos) < 2.4 + hitR(e))) { if (!sundered(e)) c.kit.raw.flash(topOf(e), { color: '#cfe8ff', r: .9, life: .2 }); T1S.sunder(g, e); } }
      }
      if (tt >= until || p.dead) { for (const s of ghosts) s.gh.removeFromParent(); return false; }
    });
    runStd(c, { buff(c) { g.partyBuff?.send('war_marathon_spirits', { ...PARTY_BUFF.war_marathon_spirits, color: '#cfe8ff', label: L('רוחות מרתון', 'Spirits of Marathon') }); g.floatAt?.(p.pos, L('רוחות מרתון!', 'Spirits of Marathon!'), 'exp', 2.8); } });
  },
  war_ares_banner(c) {
    const p = c.p, g = c.g, B = PARTY_BUFF.war_ares_banner; play('aegis_brace', .8);
    runStd(c, {});
    c.at(.38, 'impact', () => {
      const at = { x: p.pos.x + Math.sin(p.facing) * 1.2, z: p.pos.z + Math.cos(p.facing) * 1.2 }, gy = g.world.ground(at.x, at.z), until = (g.time || 0) + B.dur;
      const { grp, wave } = bannerOfAres(); grp.position.set(at.x, gy, at.z); grp.rotation.y = p.facing; g.scene.add(grp);
      play('quake_slam', .7); play('warcry', .6); g.shake?.(.25);
      c.kit.raw.impact({ x: at.x, y: gy, z: at.z }, { color: '#ff6a3a', r: 1.6, ringR: 2.2, chips: 8, h: .4 });
      c.kit.raw.groundMark({ x: at.x, y: gy, z: at.z }, { kind: 'sigil', color: '#ff5a3a', r: B.r, life: B.dur, fade: .1, grow: .05, opacity: .7 });
      c.kit.raw.wall({ x: at.x, y: gy, z: at.z }, { color: '#ff7a3a', r0: .5, r1: B.r, h: 1, life: .6, layers: 3 });
      let tick = 0, said = 0;
      c.kit.raw.add(null, B.dur + .1, (en, k, dt) => {
        const tt = g.time || 0; wave(tt);
        if ((tick -= dt) <= 0) {
          tick = .5;
          for (const e of g.enemies || []) if (alive(e) && !e.peaceful && flat(e.pos, at) < B.r + hitR(e)) T1S.sunder(g, e);
          if (!p.dead && flat(p.pos, at) < B.r) { const base = g.hero.stats.power - (g.hero.temp?.power || 0); bless(g, 'war_banner', { power: B.power * base, guard: B.guard }, .7, '#ff6a3a', null); }
          if ((said -= .5) <= 0) { said = 1.5; g.partyBuff?.send('war_ares_banner', { power: B.power, guard: B.guard, r: B.r, dur: 2, color: '#ff6a3a', x: +at.x.toFixed(2), z: +at.z.toFixed(2) }); }
          if (Math.random() < .8) g.fx?.spawn?.(V3(at.x + (Math.random() - .5) * B.r * 1.4, gy + .3, at.z + (Math.random() - .5) * B.r * 1.4), 1, { colors: ['#ff8a3a', '#ffd04a'], speed: .6, gravity: -1.5, life: .9, size: .1 });
        }
        if (tt >= until) { grp.removeFromParent(); c.kit.raw.flash({ x: at.x, y: gy + 2, z: at.z }, { color: '#ff8a3a', r: 1.6, life: .3 }); return false; }
      });
      g.floatAt?.(p.pos, L('דגל ארס!', 'Banner of Ares!'), 'exp', 2.8);
    });
  },
  war_twelve_labours(c) {
    const p = c.p, g = c.g; let n = 0; play('oath_crouch', .8); play('rise_cry', .6);
    c.kit.runes(p.pos, { n: 12, r: 2.2, color: '#ffd24a', life: 3.2, rise: 1.6, spin: 2 });
    runStd(c, {
      impact(c, h, ctr, foes) {
        if (h.phase === 'labour') {
          const [nm, col] = LABOURS[n++ % 12], f = foes[0];
          const at = f ? topOf(f, .55) : ahead(p, 2, 1.1, (n % 2 ? 1 : -1) * .5);
          if (f) { p.facing = Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z); }
          c.kit.afterimage(p.rig, { color: col, op: .45, life: .3 });
          c.kit.flash(at, { color: col, r: 1.6, life: .2 }); c.kit.shock({ x: at.x, y: p.pos.y, z: at.z }, { color: col, r0: .3, r1: 2.2, life: .3 });
          c.kit.debris({ x: at.x, y: at.y - .6, z: at.z }, { n: 4, colors: [col, '#ffffff'], size: .09, speed: 3, up: 3, life: .5 });
          g.floatAt?.(f ? f.pos : p.pos, `${n}. ${t(nm)}`, 'exp', (f?.T?.height || 1.8) + .6);
          play(n % 3 ? 'swing3' : 'heavy_swing', .8); if (foes.length) g.hitstop?.(.025);
        } else { // the twelfth: Cerberus, three heads of dark fire and the ground split 10 m round her
          const [nm] = LABOURS[11]; g.floatAt?.(p.pos, `12. ${t(nm)}`, 'crit', 3);
          play('quake_slam', 1); play('boss_roar', .6); play('quake_wave', .8); g.shake?.(.7); g.flash?.(.15, '#b08aff'); g.hitstop?.(.1);
          c.kit.wall(p.pos, { color: '#b08aff', r0: .6, r1: 10, h: 1.6, life: .7, layers: 4 }); c.kit.shock(p.pos, { color: '#ff7a3a', r0: .5, r1: 10, life: .6 });
          c.kit.groundMark(p.pos, { kind: 'crack', color: '#3a1a4a', r: 5, life: 3, fade: .3 }); c.kit.groundMark(p.pos, { kind: 'scorch', color: '#6a3aa0', r: 3.5, life: 2.4 });
          for (let i = 0; i < 3; i++) { const a = p.facing + (i - 1) * .7, x = p.pos.x + Math.sin(a) * 2.6, z = p.pos.z + Math.cos(a) * 2.6; c.kit.flash({ x, y: p.pos.y + 1.6, z }, { color: '#b08aff', r: 2.2, life: .45 }); g.fx?.spawn?.(V3(x, p.pos.y + 1, z), 14, { colors: ['#b08aff', '#ff7a3a', '#2a0e3a'], speed: 3, gravity: -2, life: .8, size: .16 }); }
          c.kit.debris({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, { n: 16, colors: ['#5a4a6a', '#8a7058', '#b08aff'], size: .2, speed: 7, up: 6, life: 1.1, r0: 2 });
          for (const f of foes) c.core.cc(c, f, { k: 'stun', dur: .8, elite: .5, boss: 0 }, p.pos);
        }
      },
    });
  },
  war_hydra_cleave(c) {
    const p = c.p, g = c.g, e = c.e; play('heavy_swing', 1);
    runStd(c, {
      tail: .75,
      windup(c) { c.kit.afterimage(p.rig, { color: '#7ae05a', op: .35, life: .3 }); },
      impact(c, h, ctr, foes) {
        c.kit.shock(ahead(p, 1.8, 0), { color: '#7ae05a', r0: .5, r1: e.range, life: .3 }); play('swing3', 1);
        for (const f of foes) { c.kit.flash(topOf(f), { color: '#c8e08a', r: 1.1, life: .2 }); }
        // each struck foe grows its echo half a second later (a hydra's head snapping down); doubled on a sundered one
        const echo = (e.hits[0].beu || 0) * (e.echo / 2.9);
        c.at(h.at + .5, 'impact', () => {
          for (const f of foes) {
            if (!alive(f)) continue; const two = sundered(f), at = topOf(f, .8);
            for (let i = 0; i < (two ? 3 : 2); i++) { const a = i * 2.1 + Math.random(), hx = at.x + Math.sin(a) * 1.2, hz = at.z + Math.cos(a) * 1.2; const head = own(new THREE.Mesh(new THREE.ConeGeometry(.18, .7, 5), glow(two ? '#ffe06a' : '#7ae05a', .8))); head.position.set(hx, at.y + 1, hz); head.lookAt(at.x, at.y, at.z); head.rotateX(PI / 2); c.kit.add(head, .25, (en, k) => { head.position.set(hx + (at.x - hx) * k, at.y + 1 - k, hz + (at.z - hz) * k); }); }
            c.core.strike(c, f, echo * (two ? 2 : 1), { phase: 'echo', from: p.pos, heavy: two });
            c.kit.flash(at, { color: two ? '#ffe06a' : '#7ae05a', r: two ? 1.6 : 1.1, life: .2 });
            if (two) g.floatAt?.(f.pos, L('הד כפול!', 'Double echo!'), 'crit', (f.T?.height || 1.8) + .4);
          }
          if (foes.length) play('proc_execute', .5);
        });
      },
    });
  },
  war_heracles_club(c) {
    const p = c.p, g = c.g, tg = alive(c.tgt) ? c.tgt : c.core.targets({ kind: 'cone', x: p.pos.x, z: p.pos.z, f: p.facing, r: 4, arc: 1.6, cap: 1 })[0];
    if (tg) { p.facing = Math.atan2(tg.pos.x - p.pos.x, tg.pos.z - p.pos.z); c.origin.f = p.facing; }
    play('oath_crouch', .7);
    const club = olympicClub(), piv = new THREE.Group(); piv.add(club); club.position.set(0, 0, 0); g.scene.add(piv);
    c.kit.add(null, .75, (en, k) => { piv.position.set(p.pos.x + Math.sin(p.facing) * .4, p.pos.y + .9, p.pos.z + Math.cos(p.facing) * .4); piv.rotation.set(0, p.facing, 0); const sw = k < .55 ? -1.2 - .5 * (k / .55) : -1.7 + 3.3 * Math.min(1, (k - .55) / .2); club.rotation.x = sw; club.scale.setScalar(1.1); if (k >= 1 - 1e-6) { piv.removeFromParent(); return false; } });
    runStd(c, {
      impact(c, h, ctr, foes) {
        const P = ahead(p, 2.4, 0); play('quake_slam', 1); play('rock_land', .9); g.shake?.(.6); g.hitstop?.(.1);
        c.kit.impact({ x: P.x, y: p.pos.y, z: P.z }, { color: '#e0b070', r: 2.4, ringR: 3, chips: 12, h: .6 });
        c.kit.groundMark({ x: P.x, y: p.pos.y, z: P.z }, { kind: 'crack', color: '#5a3a20', r: 2.4, life: 3 });
        c.kit.debris({ x: P.x, y: p.pos.y, z: P.z }, { n: 12, colors: ['#6a4a2a', '#8a7058', '#6a8a3a'], size: .18, speed: 6, up: 6, life: 1 });
        for (const f of foes) if (g.breakMeter?.broken(f)) { g.floatAt?.(f.pos, L('+40%!', '+40%!'), 'crit', (f.T?.height || 3) + .8); }
      },
    });
  },
  war_nemean_hide(c) {
    const p = c.p, g = c.g, R = 8; play('boss_roar', .5); play('aegis_brace', .8);
    W.hideUntil = (g.time || 0) + 6;
    const cape = own(new THREE.Mesh(new THREE.ConeGeometry(.75, 1.5, 7, 1, true), glow('#e8b040', .45, false)));
    c.kit.raw.follow(cape, () => ({ x: p.pos.x, y: p.pos.y + 1.15, z: p.pos.z }), 6, (en, k) => { if (p.dead || (g.time || 0) > W.hideUntil) return false; cape.rotation.y = -p.facing; cape.material.opacity = .32 + .1 * Math.sin((g.time || 0) * 6); if (Math.random() < .5) g.fx?.spawn?.(V3(p.pos.x + (Math.random() - .5) * .9, p.pos.y + 1.6, p.pos.z + (Math.random() - .5) * .9), 1, { colors: ['#ffd24a', '#e8b040'], speed: .5, gravity: -1, life: .5, size: .08 }); });
    c.kit.wall(p.pos, { color: '#ffd24a', r0: R, r1: 1, h: 1.2, life: .6, layers: 3 }); c.kit.shock(p.pos, { color: '#ffd24a', r0: R, r1: .5, life: .5 });
    let n = 0;
    for (const e of g.enemies || []) { if (!alive(e) || e.peaceful || flat(e.pos, p.pos) > R + hitR(e)) continue; c.core.cc(c, e, { k: 'pull', amt: Math.max(0, flat(e.pos, p.pos) - 1.6), elite: .6, boss: 0 }, p.pos); T1S.taunt(g, e); n++; }
    runStd(c, { buff() { g.floatAt?.(p.pos, n ? L(`עור האריה! (${n})`, `Nemean Hide! (${n})`) : L('עור האריה!', 'Nemean Hide!'), 'exp', 2.8); } });
  },
  war_heroes_rally(c) {
    const p = c.p, g = c.g, B = PARTY_BUFF.war_heroes_rally; play('rise_cry', 1); play('heal_call', .7);
    c.kit.wall(p.pos, { color: '#ffe9a0', r0: .5, r1: B.r, h: 1.3, life: .8, layers: 4 }); c.kit.shock(p.pos, { color: '#ffd24a', r0: .5, r1: B.r, life: .7 });
    c.kit.runes(p.pos, { n: 8, r: 1.6, color: '#ffe9a0', life: 1.2, rise: 1.4 });
    runStd(c, { buff() {
      const H = g.hero, mx = H.maxHp; H.hp = Math.min(mx, H.hp + mx * B.heal); g.floatAt?.(p.pos, '+' + Math.round(mx * B.heal), 'heal', 2.4);
      p.snareT = 0; p.snare = 0; g.fx?.spawn?.(V3(p.pos.x, p.pos.y + 1, p.pos.z), 20, { colors: ['#ffe9a0', '#ffffff', '#8aff9a'], speed: 3, gravity: -2, life: .9, size: .12 });
      g.partyBuff?.send('war_heroes_rally', { power: B.power, heal: B.heal, cleanse: true, r: B.r, dur: B.dur, color: '#ffe9a0', label: L('קריאת הגיבורים', 'Rally of Heroes') });
      g.syncHud?.();
    } });
  },
};
const W = { hideUntil: -1 }; // (Nemean Hide's clock: Player.damage's knock and stagger are undone while it lasts)
// the icons (24 px, the catalog's tile and frame round them)
const ICON = {
  war_marathon_spirits(d, c) { for (let i = 0; i < 3; i++) { const x = 5 + i * 7; d.rect(x - 1, 9, 3, 9, '#cfe8ff'); d.disk(x, 7, 2, '#ffffff'); d.disk(x - 2, 13, 2.5, '#e8c070'); d.line(x + 2, 3, x + 2, 20, c); } },
  war_ares_banner(d, c) { d.line(5, 2, 5, 22, '#b07a3a'); d.line(5, 4, 19, 4, '#b07a3a'); d.poly([[6, 5], [19, 5], [19, 16], [12, 13], [6, 16]], '#a8221e'); d.disk(12, 9, 2.5, '#e8c060'); d.p(5, 1, c); },
  war_twelve_labours(d, c) { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU - PI / 2; d.disk(12 + Math.cos(a) * 8.5, 12 + Math.sin(a) * 8.5, 1.4, i === 11 ? '#b08aff' : LABOURS[i][1]); } d.disk(12, 12, 4, '#8a5a2a'); d.line(9, 15, 15, 9, '#e8c060'); d.disk(12, 12, 1.5, c); },
  war_hydra_cleave(d, c) { d.line(3, 20, 20, 4, '#e8ecf2'); for (const [x, y] of [[8, 6], [14, 12], [18, 18]]) { d.disk(x, y, 2.4, '#5aa03a'); d.p(x + 1, y - 1, '#ffe06a'); } d.line(4, 21, 7, 18, '#6a4a2a'); void c; },
  war_heracles_club(d, c) { d.poly([[4, 21], [7, 22], [17, 7], [13, 4]], '#6a4a2a'); d.disk(15, 6, 4.5, '#7a5a3a'); d.disk(13, 5, 1.2, '#4a3220'); d.disk(17, 8, 1.2, '#4a3220'); d.disk(19, 3, 2, '#6a8a3a'); d.p(4, 21, c); },
  war_nemean_hide(d, c) { d.disk(12, 12, 9, '#c8902a'); d.disk(12, 13, 6, '#e8b040'); d.disk(9, 11, 1.2, '#2a1a0a'); d.disk(15, 11, 1.2, '#2a1a0a'); d.poly([[10, 15], [14, 15], [12, 17]], '#5a3a1a'); d.ring(12, 12, 10, c); },
  war_heroes_rally(d, c) { d.line(4, 21, 11, 6, '#e8ecf2', 2); d.line(20, 21, 13, 6, '#e8ecf2', 2); d.line(3, 17, 8, 19, '#c8902a', 2); d.line(21, 17, 16, 19, '#c8902a', 2); for (let i = 0; i < 6; i++) { const a = -PI / 2 + (i - 2.5) * .45; d.line(12 + Math.cos(a) * 3, 6 + Math.sin(a) * 3, 12 + Math.cos(a) * 6, 6 + Math.sin(a) * 6, i % 2 ? c : '#ffe9a0'); } d.rect(11, 12, 2, 6, '#8aff9a'); d.rect(9, 14, 6, 2, '#8aff9a'); }, // (Roy 30.10, no look-alikes: two blades raised together, not a sun like Solar Flare's)
};

// ------------------------------------------------------------------------------------------- the old ones: what changes online
const ONLINE_TEXT = {
  crescent: { add: L('עם כל נשק של לוחם.', 'With any warrior weapon.') },
  phalanx: { add: L('בעלי ברית שעומדים מאחורייך מוגנים גם הם.', 'Allies standing behind you are shielded too.') },
  warcry: { add: L('וכל הפארטי ב־12 מ׳ מקבל 10% נזק.', 'And the whole party within 12 m gets 10% more damage.') },
  skill_032: { add: L('יעד עם שבירת שריון מופל לרגע.', 'A Sundered foe is knocked down for a moment.') },
  skill_085: { add: L('מול בוס: Break פי 3.', 'Against a boss: Break x3.') },
  skill_014: { name: L('הסתערות הנמאי', 'Nemean Rush'), desc: L('רעמת אריה רפאים סביבך: ריצה בנתיב קצר, מכה לאויב הראשון בדרך, וסיום במכת טופר צולבת.', 'A ghostly lion\'s mane round you: a short rush along a path, a blow to the first foe on the way, and a crossed claw strike to finish.') },
  skill_066: { name: L('הצלילה של לאדון', "Ladon's Descent"), desc: L('קומבו יורד של שלוש מכות, כמו הדרקון שעל עץ התפוחים; האחרונה איטית מספיק כדי להתחמק ממנה, עם התזה קטנה.', 'A descending combo of three blows, like the dragon of the apple tree; the last is slow enough to dodge, with a small splash.') },
};
const NEED_TEXT_BLADE2 = L('הכישור הזה דורש חרב או נשק דו־ידני.', 'This skill needs a sword or a two-handed weapon.');

export function installJobWarrior(g, { ui } = {}) {
  if (g.jobWarrior) return g.jobWarrior;
  const X = g.jobT1; if (!X) return null; // (jobt1.js first: its table, refresh and statuses are what this builds on)
  const now = () => g.time || 0;
  installBreakMeter(g, BREAK); installPartyBuffs(g);
  // ---- the table: tiers 2-5 join jobt1's T1 (refresh numbers them by her level); the old ones' blows join OLD_HITS
  for (const [id, w] of Object.entries(WAR)) T1[id] = { ...w };
  Object.assign(OLD_HITS, OLD_WAR);
  for (const id of Object.keys(OLD_WAR)) { const s = SKILLS[id]; if (s && !X.ORIG[id]) X.ORIG[id] = { ...s, hits: s.hits }; }
  // ---- the new skills: SKILLS records, casts, packs, icons (jobt1.js's pattern)
  for (const d of NEW) {
    const T = WAR[d.id], e = { ...d, job: 'warrior', lvl: T.lvl, cost: T.cost, budget: +budgetOf(d).toFixed(3), slot: d.slot || 'job', seg: 0, mana: T.ult ? ULT_MANA : manaFor(T.cost, T.lvl, T.tier), cdS: T.cd || .01, k: tierK(T.lvl, T.tier), ready: true, vfx: 'vfx_' + d.id, sfx: 'sfx_' + d.id, icon: 'icon_' + d.id };
    const s = toSkill(T.ult ? { ...e, slot: 'job' } : e); // (skillcat's ult source reads a tree node it has not: the ult's marks set here)
    if (T.ult) { s.ult = true; s.rank = +(T.lvl / 10).toFixed(1); s.ultTier = e.ult || 1; }
    s.anim = d.anim; s.source = T.ult ? SRC_ULT : SRC; s.cd = T.cd; s.unlock = T.lvl; s.onMove = !!d.onMove; s.carry = !!d.carry; s.jobT1 = true; s.tags = d.tags;
    SKILLS[d.id] = s; PACKS[d.id] = { run: RUN[d.id], icon: ICON[d.id] }; X.NEW[d.id] = d; // (X.NEW: jobt1.js refresh scales a new skill's blows to the table's budget)
    addCast(d.id, (gg, p, sk, tgt) => { const c = castCatalog(gg, sk.id, tgt, !sk.onMove); if (!sk.onMove) p.castSerial = c.serial; return null; });
    EXTRA_ICONS[d.id] = () => catalogTile(e, ICON[d.id], true);
  }
  for (const id of Object.keys(WAR)) { const s = SKILLS[id]; if (!s) continue; s.needs = null; s.jobNeeds = WAR[id].needs || null; if (WAR[id].ult && !NEW_BY[id]) s.source = SRC_ULT; }
  // the online names and lines (7.3: "where it says 'was:' only the name, the text and the look change")
  for (const [id, o] of Object.entries(ONLINE_TEXT)) {
    const s = SKILLS[id]; if (!s) continue;
    if (o.name) { s.name = o.name; if (s.cat) s.cat.name = o.name; } // (in place: a cast reads CAT[id], the same record jobt1.js scales to the table; a copy left Nemean Rush and Ladon's Descent on their campaign numbers, x1.31 / x0.79 in balance-warrior.md)
    if (o.desc) { s.desc = o.desc; if (s.cat) s.cat.desc = o.desc; }
    if (o.add && s.desc?.en) s.desc = L(`${s.desc.he} ${o.add.he}`, `${s.desc.en} ${o.add.en}`);
  }
  // 8 (job 4): Olympus Cleaver takes a sword or a two-hander
  X.MEETS.blade2 = () => ['blade', 'twohand', 'polearm'].includes(g.hero?.W?.style);
  JX.lock.need_blade2 = NEED_TEXT_BLADE2;

  // ---- the masteries and the ultimates' mana, by her tier while the warrior is the active job
  const BASE = {}; for (const [id, T] of Object.entries(T1)) if (T.job === 'warrior') BASE[id] = { cd: T.cd, beu: T.beu };
  const tierNow = () => (g.jobs?.active === 'warrior' ? (g.jobs.tier || 1) : 0);
  let applied = -1;
  function mastery(tier) {
    const K = tier ? TIER_K[tier] || 1 : 1; // (13.4 knob 1 by her tier: balance-warrior.md)
    for (const [id, b] of Object.entries(BASE)) { T1[id].cd = b.cd; T1[id].beu = +(b.beu * K).toFixed(4); }
    STATUS.sunder.add = .10; STATUS.sunder.ctl = .15;
    for (let k = 2; k <= tier; k++) {
      const M = MASTERY[k];
      for (const [id, d] of Object.entries(M.cd || {})) if (T1[id]) T1[id].cd = Math.max(1, BASE[id].cd + d);
      if (M.beuTiers) for (const [id, T] of Object.entries(T1)) if (T.job === 'warrior' && M.beuTiers.includes(T.tier || 1) && T.beu) T1[id].beu = +(T1[id].beu * (1 + M.beu)).toFixed(4);
      if (M.sunder) { STATUS.sunder.add = M.sunder; STATUS.sunder.ctl = Math.max(.15, M.sunder); }
    }
    applied = tier; X.refresh(true); ultMana();
  }
  const ultMana = () => { for (const [id, T] of Object.entries(WAR)) if (T.ult && SKILLS[id]) { SKILLS[id].mana = ULT_MANA; if (SKILLS[id].cat) SKILLS[id].cat.mana = ULT_MANA; } };
  const brkOf = (id) => { const T = T1[id]; if (!T || T.job !== 'warrior') return 0; let b = T.brk ?? BRK_T1[id] ?? 0; if (id === 'quake' && applied >= 3) b *= MASTERY[3].brk.quake; return b; };

  // ---- which of her skills is landing now: a cooldown that jumps up is a cast (castSkill sets H.cds[id] = s.cd)
  const IDS = Object.keys(BASE), lastCd = {}; let cur = null;
  function onCast(id) {
    const s = SKILLS[id]; cur = { id, until: now() + (s?.dur || 1) + 1.4 };
    const P = PARTY_BUFF[id];
    if (id === 'warcry') g.partyBuff?.send('warcry', { ...P, color: '#ff5a4a', label: L('זעקת הקרב', 'War Cry') });
    if (id === 'war_challenge' && applied >= 3) { const M = MASTERY[3].challengeGuard; g.partyBuff?.send('war_challenge', { guard: M.add, r: M.r, dur: M.dur, color: '#ff8a4a', label: L('פיקוד הפולמרך', "Polemarch's Command") }); }
    if (id === 'phalanx') g.partyBuff?.send('phalanx', { ...P, color: '#e0a858' });
  }
  // ---- every blow of a warrior skill: +6% on a sundered foe (job 4), the Club's +40% on a broken boss, and its Break
  const hit0 = g.hitEnemy;
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    const id = cur && now() < cur.until && applied > 0 ? cur.id : null;
    if (id && e && !e.dead) {
      const T = T1[id], brk = brkOf(id);
      if (brk && T?.beu) { const full = T.beu * X.kOf(id); g.breakMeter.add(e, BREAK.cast * brk * Math.min(1.5, mul / Math.max(.01, full))); }
      if (applied >= 4 && sundered(e)) mul *= 1 + MASTERY[4].vsSunder;
      if (id === 'war_heracles_club' && g.breakMeter.broken(e)) mul *= 1.4;
    }
    return hit0(e, mul, heavy, from, extra);
  };
  // her basic blows put a little Break on a boss (12.3: "the warrior's heavy blows most of all")
  const ph0 = g.playerHit;
  g.playerHit = (p, combo, h, ev) => { // (ev: combat93's swept melee contact, main.js combatSweep: passed on)
    if (p !== g.player || applied <= 0) return ph0(p, combo, h, ev);
    const bs = (g.enemies || []).filter((e) => (e.boss || e.T?.boss) && !e.dead && flat(e.pos, p.pos) < 8).map((e) => [e, e.hp]);
    const r = ph0(p, combo, h, ev);
    for (const [e, hp] of bs) if (e.hp < hp) g.breakMeter.add(e, BREAK.basic * (combo >= 2 ? 1.5 : 1));
    return r;
  };
  // the core's events: the Minotaur Charge knocks a sundered foe down (8, job 3)
  let hooked = null;
  function hookCore() {
    const core = g.skillCore; if (!core || hooked === core) return; hooked = core;
    core.on((ev) => {
      if (ev.type !== 'strike' || ev.r !== true || ev.id !== 'skill_032' || !sundered(ev.e) || !alive(ev.e)) return;
      if (core.cc(ev.cast, ev.e, { k: 'stun', dur: 1, elite: .5, boss: 0 }, g.player.pos)) { ev.e.vy = Math.max(ev.e.vy || 0, 3); g.floatAt?.(ev.e.pos, L('הופל!', 'Knocked down!'), 'crit', (ev.e.T?.height || 1.8) + .3); }
    });
  }
  // Nemean Hide: no knock, no stagger while it lasts (her own Player.damage, after it lands)
  const hookPlayer = () => {
    const p = g.player; if (!p || p._warHide) return; p._warHide = true;
    const d0 = p.damage.bind(p);
    p.damage = (amount, from, o = {}) => { const r = d0(amount, from, o); if (W.hideUntil > now() && r && r !== 'blocked') { p.knock?.set?.(0, 0, 0); p.hitT = 0; p.hitW = 0; } return r; };
  };

  // ---- the tier's gifts (7.3): its two first skills, once (a warrior already past a tier when this came in gets them too)
  const giveTier = (tier) => {
    const H = g.hero, got = [];
    for (const id of FREE_WAR[tier] || []) { if (!SKILLS[id] || H.skills.includes(id)) continue; H.skills.push(id); got.push(id); const i = H.slots.indexOf(null); if (i >= 0 && i !== 3) H.slots[i] = id; }
    if (got.length) { ui?.toast?.(t(L(`מתנת הדרגה: ${got.map((id) => SKILLS[id].name.he).join(', ')}`, `The tier's gift: ${got.map((id) => SKILLS[id].name.en).join(', ')}`)), 6000); g.jobs?.refresh?.(); g.syncHud?.(true); }
    return got;
  };

  // ---- every frame: the casts; every quarter second: the masteries, the gifts, the hooks
  let acc = 0;
  g.updaters?.push({ fn: (dt) => {
    const H = g.hero; if (!H) return;
    for (const id of IDS) { const v = H.cds?.[id] || 0; if (v > (lastCd[id] || 0) + .4) onCast(id); lastCd[id] = v; }
    if ((acc += dt) < .25) return; acc = 0;
    const tier = tierNow(); if (tier !== applied) mastery(tier); else ultMana();
    hookCore(); hookPlayer();
    if (tier >= 2 && g.state === 'play' && g.flags) { const F = (g.flags.warFree ||= {}); for (let k = 2; k <= tier; k++) if (!F[k]) { F[k] = 1; giveTier(k); g.autosave?.(); } }
  } });
  setTimeout(() => mastery(tierNow()), 0);
  for (const id of Object.keys(NEW_BY)) iconFor(id).catch(() => {});
  return (g.jobWarrior = { NEW: NEW_BY, RUN, mastery, tierNow, applied: () => applied, brkOf, cur: () => cur, giveTier, W });
}
// 12.3: the first tier's Break (spec 8, job 1: "light" .5, "medium" 1.2, "high" 1.5)
const BRK_T1 = { pierce: .5, bluearc: .5, war_shield_bash: 1, leap: .8, quake: 1.5, riposte: 1.2 };
