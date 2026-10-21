import { actionKey } from './keys.js';
import * as THREE from './three.module.min.js';
import { makeRain, makePhilon, makePriestess, makeRider, makeHorse, makeRaven, makeStatue, box, cyl, mat } from './models.js';

// he / en helper
const L = (he, en) => ({ he, en });
const kb = (k) => `<kbd>${actionKey({ Space: 'dodge', M: 'map' }[k] || k)}</kbd>`; // round 23: the key as the player bound it (keys.js)

// ---------------------------------------------------------------- themes
const NIGHT = {
  bg: '#141a40', fog: [28, 64], hemi: ['#8aa0ff', '#2a2440', 1.7], sun: ['#b8c8ff', 1.35], sunDir: [-6, 20, 8],
  grass: ['#3d6a50', '#38624a', '#447257'], grass2: '#38624a', path: ['#7d725e', '#756a57'], sand: ['#8e8468', '#867c61'],
  cliff: ['#4a5250', '#424a48'], cliffTop: '#2f4c3a', water: '#1c2f6b', water2: '#1a2a5e', foam: '#9fb8ff', waterGlow: '#05081a',
  tuft: '#3d6248', pebble: '#6e6650', leaves: ['#2f4a35', '#365640', '#294030'], rock: '#4a4c5e', rock2: '#3e4052', roof: '#6a3428',
  houseWall: '#d8d4e0', houseTrim: '#2f5a96', houseBase: '#6a6878', waterBed: '#1a2448', bark: '#3a2c22', cypress: .35, cypressCol: '#24402e', cypressCol2: '#2c4a36',
  flowers: .14, flowerCols: ['#c84a5a', '#e8d8a0', '#8a7ad8'],
};
const DAWN = {
  bg: '#e8b98a', fog: [30, 75], hemi: ['#ffd9b0', '#6a5a48', 1.0], sun: ['#fff0d0', 1.25], sunDir: [-10, 18, 6],
  grass: ['#8a9a52', '#7f9049', '#94a35a'], grass2: '#7f9049', path: ['#c8ad7f', '#bfa375'], marble: ['#e6ddca', '#ddd3be'],
  cliff: ['#b39a7a', '#a88f70'], cliffTop: '#8a9a52', tuft: '#6f8040', pebble: '#a08a62', statue: '#e4ddcc', plinth: '#b8ad98',
  leaves: ['#6a7a46', '#7a8a52', '#5c6c3e'], rock: '#9a8f80', marble2: '#ebe4d4',
  cypress: .5, flowers: .3, flowerCols: ['#e04848', '#f2e6c4', '#e8a33a', '#b06ad8'], waterBed: '#6a8a8a',
};
const DUSK_VALLEY = {
  bg: '#3a2a48', fog: [26, 62], hemi: ['#c9a6e6', '#3a3038', 1.15], sun: ['#ffbf8a', 1.2], sunDir: [12, 16, 6],
  grass: ['#8a7656', '#816e50', '#93805e'], grass2: '#7a6850', path: '#9a8866', dirt: ['#6a5a46', '#645442'],
  cliff: ['#6a5c76', '#62546e'], cliffTop: '#7a6a52', tuft: '#5e6a3c', pebble: '#86735a', statue: '#a8a296', plinth: '#7a7468',
  water: '#2a5a4a', water2: '#24503f', foam: '#9fd08a', waterGlow: '#0a2a1a', abyss: '#07050c', rock: '#7a7080', rock2: '#6a6272', tuftChance: .25,
  ruined: true, flowers: .06, flowerCols: ['#c84a5a', '#d8c8a0'], cypress: .4, cypressCol: '#3a4a34', cypressCol2: '#44543c', waterBed: '#1a3028', tufts: 6,
};

// ---------------------------------------------------------------- shared helpers
function lampsDim(g, on) { for (const l of g.world.dyn.lamps) { l.dim = on ? 1 : 0; l.f.visible = !!on; } }
function makeStars(g) {
  const n = 220, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - .5) * 140 + 24; pos[i * 3 + 1] = 18 + Math.random() * 40; pos[i * 3 + 2] = -30 - Math.random() * 40; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setDrawRange(0, n);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff6d8', size: 1.4, sizeAttenuation: false, fog: false }));
  g.scene.add(pts); return { pts, n };
}
function chariot(g) {
  const root = new THREE.Group();
  const cart = new THREE.Group(); root.add(cart);
  box(cart, 2, .9, 1.6, '#121218', 0, 1, 0); box(cart, 2.2, .2, 1.8, '#1e1e28', 0, .5, 0);
  for (const sx of [-1, 1]) { const w = cyl(cart, .7, .16, '#2a2a34', sx * 1.15, .7, 0, 10); w.rotation.z = Math.PI / 2; }
  box(cart, .1, .1, 2.6, '#2a2a34', 0, .8, 2);
  const h1 = makeHorse(), h2 = makeHorse(); h1.root.position.set(-.8, 0, 3.4); h2.root.position.set(.8, 0, 3.4); root.add(h1.root, h2.root);
  const rider = makeRider(); rider.root.position.set(0, .6, -.1); root.add(rider.root);
  rider.armR.rotation.x = -1.1;
  root.traverse((o) => { if (o.isMesh) o.castShadow = false; }); // the chariot casts no shadow
  g.scene.add(root);
  g.speakers.rider = rider;
  return { root, h1, h2, rider };
}
function glyphRing(g, pos) {
  const grp = new THREE.Group(); grp.position.set(pos.x, .05, pos.z);
  const m = mat('#f4f1ff', { basic: true });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2; const gg = new THREE.Group(); gg.position.set(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6); gg.rotation.y = -a; grp.add(gg);
    const shapes = [[.3, .06], [.06, .3], [.2, .06]];
    shapes.forEach(([w, d], j) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, .04, d), m); b.position.set((j - 1) * .1, 0, (j % 2) * .08); gg.add(b); });
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, .05, 4, 32), m); ring.rotation.x = Math.PI / 2; grp.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, .04, 4, 28), m); ring2.rotation.x = Math.PI / 2; grp.add(ring2);
  g.scene.add(grp);
  const light = new THREE.PointLight('#dfe6ff', 0, 10, 1.5); light.position.set(pos.x, 1, pos.z); g.scene.add(light);
  return { grp, light };
}
function ring(g, pos) {
  const r = new THREE.Mesh(new THREE.TorusGeometry(.16, .05, 4, 10), mat('#e8c35a', { basic: true }));
  r.rotation.x = Math.PI / 2; r.position.set(pos.x, .08, pos.z); g.scene.add(r); return r;
}

function combatToast(S) {
  if (S.isTouch()) S.toast(L('<b>מכה</b> לתקוף (3 ברצף לקומבו) · החזיקי <b>מגן</b> לחסום · <b>גלגול</b> להתחמק', 'Tap <b>ATK</b> to strike (3 in a row for a combo). Hold <b>SHIELD</b> to block. <b>ROLL</b> to dodge.'), 7000);
  else S.toast(L(`לחיצה שמאלית לתקוף (3 ברצף לקומבו) · החזקת לחיצה ימנית למגן · ${kb('Space')} לגלגול`, `Left click to strike (3 in a row for a combo). Hold right click to shield. ${kb('Space')} to roll.`), 7000);
}

// ================================================================ PROLOGUE
const prologue = {
  theme: NIGHT, music: 'village', markerFloor: ',', seed: 11, startFacing: Math.PI,
  map: [
    'wwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwcwwwwwwwwwwww',
    'ssssssssssssssssssssssss',
    '#rssss,,ssssss,,sssssrr#',
    '#r,,,,,,,,,a,,,,,,,,,,r#',
    '#T,,,,,,,,,~,,,,,,,,,,T#',
    '#,,,T,,,,,,~,,,,,T,,,,,#',
    '#,,,,,,,,,,~~,,,,,,,,,,#',
    '#,,T,,,,,,,,~,,,,,,T,,,#',
    '#,,,,,,,,,,,~,,,,,,,,,,#',
    '#,,,,,,L,,,,~,,,L,,,,,,#',
    '#,T,,,,,,,,,~,,,,,,,T,,#',
    '#,,,,HHHHH,,~,,,,,,,,,,#',
    '#,,,,HHHHH,,~,,,,,,,,,,#',
    '#,,,,HHHHH,,~,,,,,,,,,,#',
    '#,,,,,,d,,R,~~P,,L,,,,,#',
    '#,,T,,,,,,,,,,,,,,,,T,,#',
    '#,,,,,,,,,,,,,,,,,,,,,,#',
    '########################',
  ].map((r) => r.replace('d', ',')),
  async script(S, g) {
    const { V3 } = S;
    S.setCutscene(true);
    lampsDim(g, false);
    const stars = makeStars(g);
    const rain = S.npc('rain', makeRain(), S.pt('R').clone(), Math.PI * .5);
    S.face(g.player, rain.pos);

    await S.narrate([
      L('בכפר קטן לחופי הים האגאי, בין עצי זית לאבנים עתיקות, חיו Val ו-Roye.', 'In a small village on the Aegean shore, among olive trees and ancient stones, lived Val and Roye.'),
      L('לא היו להם מרכבות זהב או נבואות על לוחות שיש. היו להם בית קטן, גינה, ויכוחים על דברים חסרי חשיבות, ובדיחות שרק שניהם הבינו.', 'They had no golden chariots, no prophecies carved in marble. They had a small house, a garden, arguments about nothing, and jokes only the two of them understood.'),
      L('והבטחה אחת פשוטה: לא משנה מה יקרה, הם יעברו את זה יחד.', 'And one simple promise: whatever happens, they would get through it together.'),
    ], { clear: true });
    S.card(L('פרולוג', 'Prologue'), L('היום שבו השמש נעצרה', 'The Day the Sun Stood Still'));
    await S.wait(1.2);
    await S.talk([
      ['rain', L('את שומעת את הים? הוא נשמע כמו אל ישן שנושם בשנתו.', 'Hear the sea? It sounds like an old god breathing in his sleep.')],
      ['V', L('אתה אומר את זה כל לילה.', 'You say that every night.')],
      ['rain', L('וכל לילה זה נכון. תדליקי את הפנסים בחצר? אני אסיים עם הרשתות.', 'And every night it\'s true. Light the lanterns in the yard? I\'ll finish with the nets.')],
    ]);
    S.setCutscene(false);
    await S.howTo();
    S.objective(L('הדליקי את שלושת הפנסים בחצר', 'Light the three lanterns in the yard'));
    let lit = 0;
    await Promise.all(g.world.dyn.lamps.map(async (l) => {
      await S.interact(l.f.position, L('להדליק את הפנס', 'Light the lantern'), 2.6);
      l.dim = 1; l.f.visible = true; lit++; S.sfx('pickup'); S.fx(l.f.position, 8, { colors: ['#ffd04a', '#ff8a2a'], speed: 2, gravity: -1 });
      S.objective(L(`הדליקי את שלושת הפנסים בחצר (${lit}/3)`, `Light the three lanterns in the yard (${lit}/3)`));
    }));
    S.objective(null);
    await S.wait(.6);
    S.walk(rain, V3(g.player.pos.x - 1.6, 0, g.player.pos.z + .6), 3);
    await S.wait(1.2);
    await S.talk([
      ['rain', L('הנה. עכשיו זה נראה כמו בית.', 'There. Now it looks like home.')],
      ['V', L('זה תמיד נראה כמו בית. גם בלי פנסים.', 'It always looks like home. Even without the lanterns.')],
    ]);

    // ---- the night the stars vanished
    S.setCutscene(true);
    S.music(null);
    await S.wait(.6);
    const pp = g.player.pos.clone();
    S.camTo(V3(pp.x, 3, pp.z + 6), V3(pp.x, 22, pp.z - 40), 1.2);
    await S.wait(2.2);
    let shown = stars.n;
    S.every((dt) => { shown = Math.max(0, shown - dt * 70); stars.pts.geometry.setDrawRange(0, Math.floor(shown)); return shown > 0; });
    await S.narrate([L('הכול התחיל בלילה שבו נעלמו הכוכבים. הם לא כוסו בעננים. הם פשוט נעלמו, אחד אחרי השני.', 'It began the night the stars disappeared. Not hidden by clouds. They simply vanished, one after another.')], { clear: true });
    S.setCutscene(true);
    g.level.frozenSea = true;
    for (const l of g.world.dyn.lamps) { l.f.rotation.x = -.7; l.f.scale.set(.75, 1.7, .75); }
    S.camFollow(2);
    await S.wait(1.4);
    S.sfx('crack'); S.shake(.8); S.flash(.4, '#ffffff');
    await S.wait(1);
    await S.talk([
      ['V', L('הגלים... הם נעצרו באמצע.', 'The waves... they stopped mid-break.')],
      ['rain', L('והלהבות נוטות צפונה. אל האולימפוס.', 'And the flames are leaning north. Toward Olympus.')],
      ['rain', L('תישארי כאן. אני הולך לבדוק.', 'Stay here. I\'m going to look.')],
      ['V', L('Roye, חכה—', 'Roye, wait—')],
    ]);
    S.music('dread');
    await S.walk(rain, V3(rain.pos.x + 2.6, 0, rain.pos.z), 5);
    S.walk(rain, S.pt('a').clone().add(V3(0, 0, 1)), 5);
    S.setCutscene(false);
    S.objective(L('לכי אחרי Roye אל קצה השביל', 'Follow Roye to the end of the path'));
    await S.reach('a', 5);
    S.objective(null);
    S.setCutscene(true);

    // ---- the black chariot
    const ch = chariot(g);
    const cp = S.pt('c');
    ch.root.position.set(cp.x, 14, cp.z - 6); ch.root.rotation.y = Math.PI;
    const rp = rain.pos.clone();
    S.camTo(V3(rp.x + 3, 9, rp.z + 13), V3(rp.x, 3, rp.z - 2), 1.6);
    S.sfx('rumble'); S.shake(1);
    let ct = 0;
    S.every((dt) => {
      ct += dt;
      for (const h of [ch.h1, ch.h2]) { h.legs.forEach((l, i) => (l.rotation.x = Math.sin(ct * 12 + i) * .6)); h.mane.forEach((m) => { m.scale.y = .8 + Math.random() * .6; }); }
      ch.rider.flame.scale.set(1, 1, .8 + Math.random() * .5);
      if (Math.random() < .5) S.fx(new THREE.Vector3(ch.root.position.x + (Math.random() - .5) * 2, ch.root.position.y + 2, ch.root.position.z - 3.4), 1, { colors: ['#ff8a2a', '#ffd04a'], speed: 1, life: .6, gravity: -1, size: .12 });
      return ch.root.parent != null;
    });
    await S.until(() => { ch.root.position.y += (3.2 - ch.root.position.y) * .03; ch.root.position.z += (cp.z + 1 - ch.root.position.z) * .03; return ch.root.position.y < 3.4; });
    S.face(rain, ch.root.position);
    await S.say('none', L('המרכבה לא הטילה צל.', 'The chariot cast no shadow.'));
    await S.say('rider', L('מצאנו אותו.', 'We found him.'));
    // glyph circle
    const gr = glyphRing(g, rain.pos);
    S.sfx('glyph');
    S.every((dt) => { gr.grp.rotation.y += dt * 1.4; gr.light.intensity = Math.min(14, gr.light.intensity + dt * 12); return gr.grp.parent != null; });
    S.flash(.6, '#ffffff');
    await S.say('V', L('Roye!', 'Roye!'));
    S.camTo(V3(rp.x, 7, rp.z + 9), V3(rp.x, 1, rp.z), 2);
    g.player.walkTarget = true;
    await S.walk(g.player, V3(rp.x + .9, 0, rp.z + .5), 8);
    S.face(g.player, rain.pos); S.face(rain, g.player.pos);
    g.player.anim.reach = true; rain.anim.reach = true;
    await S.say('none', L('לרגע אחד, האצבעות שלהם ננעלו זו בזו.', 'For one moment, their fingers locked together.'));
    S.sfx('crack'); S.shake(.6);
    let sink = 0;
    await S.until(() => { sink += .012; rain.pos.y = -sink * 2.4; if (Math.random() < .6) S.fx(V3(rain.pos.x, .3, rain.pos.z), 2, { colors: ['#ffffff', '#dfe6ff'], speed: 3, gravity: -3, life: .7 }); return sink >= 1; });
    S.flash(1, '#ffffff');
    rain.rig.root.visible = false; g.player.anim.reach = false;
    g.scene.remove(gr.grp); g.scene.remove(gr.light);
    await S.wait(.8);
    await S.say('rider', L('אם תעקבי אחריו, לא תצילי אותו. רק תגרמי לו לסבול יותר.', 'If you follow him, you won\'t save him. You\'ll only make him suffer more.'));
    S.sfx('rumble');
    await S.until(() => { ch.root.position.y += .12; ch.root.position.z -= .05; return ch.root.position.y > 18; });
    g.scene.remove(ch.root);
    // the world resumes
    shown = 0; S.every((dt) => { shown = Math.min(stars.n, shown + dt * 120); stars.pts.geometry.setDrawRange(0, Math.floor(shown)); return shown < stars.n; });
    g.level.frozenSea = false;
    for (const l of g.world.dyn.lamps) { l.f.rotation.x = 0; l.f.scale.set(1, 1, 1); }
    S.music('fate');
    S.camFollow(1.5);
    await S.wait(1.2);
    const rr = ring(g, rp);
    g.player.walkTarget = false;
    S.setCutscene(false);
    S.objective(L('הרימי את מה שנפל', 'Pick up what fell'));
    await S.interact(rp, L('להרים את הטבעת', 'Pick up the ring'), 2, 1.1);
    g.scene.remove(rr); S.sfx('pickup');
    S.objective(null);
    S.setCutscene(true);
    g.player.anim.kneel = true;
    await S.wait(1.2);
    await S.narrate([
      L('היא לא ידעה מי חטף אותו. לא ידעה לאן נלקח. לא ידעה אם הוא חי.', 'She did not know who took him. Where he was taken. Whether he was alive.'),
      L('היא ידעה רק דבר אחד: היא תחזיר אותו הביתה.', 'She knew only one thing: she would bring him home.'),
      L('גם אם תצטרך לעבור דרך ממלכת המתים. גם אם תצטרך לעמוד מול זאוס עצמו.', 'Even if she had to cross the kingdom of the dead. Even if she had to stand before Zeus himself.'),
      L('וגם אם תצטרך לבקש עזרה מהיצור המסוכן ביותר בכל יוון.', 'Even if she had to ask for help from the most dangerous creature in all of Greece.'),
      { big: true, text: L('ממדוזה.', 'Medusa.') },
    ]);
    g.player.anim.kneel = false;
    await S.fade(1, 1.2);
  },
};

// ================================================================ CHAPTER 1
const ch1 = {
  theme: DAWN, music: 'temple', markerFloor: ',', seed: 23, startFacing: Math.PI, statueFace: 0,
  map: [
    '########################',
    '#######mmmmmAmmmm#######',
    '#######CmmmmmmmmC#######',
    '#######mmmmmqmmmm#######',
    '#######CmmmmmmmmC#######',
    '#######mmmmmmmmmm#######',
    '#######CmmmmmmmmC#######',
    '#######mmmmmmmmmm#######',
    '########S,mmmm,S########',
    '#######,,,mmmm,,,#######',
    '######T,,,,~~,,,,T######',
    '######,,S,,~~,,S,,######',
    '#####,,,,,,~~,,,,,,#####',
    '#####T,,u,,~~,,,,T,#####',
    '#####,,,,,,~~,,,u,,#####',
    '#####,,,,,,~2,,,,,,#####',
    '#####,,S,,,~~,,,S,,#####',
    '######,,,,,~~,,,,,######',
    '######,T,,,~~,,,T,######',
    '#####,,,,,~~,,,,,,,#####',
    '####,,,,,~~,,,,u,,,,####',
    '####,T,,,~~,,,,,,,T,####',
    '####,,,,,~1,,,,,,,,,####',
    '####,,,,,~~,,,,,,,,,####',
    '####,,u,,~~,,,,,,u,,####',
    '#####,,,,~~,,,,,,,,#####',
    '######,,,~~,,,,,,,######',
    '######T,,~~,,f,,,T######',
    '######,,,~~,,,,,,,######',
    '######,,,~P,,,,,,,######',
    '######,,,~~,,,,,,,######',
    '########################',
  ],
  async script(S, g) {
    const { V3 } = S;
    const q = S.pt('q');
    const pr = S.npc('priestess', makePriestess(), q.clone(), 0);
    S.setCutscene(true);
    await S.wait(.5);
    S.card(L('מערכה ראשונה — האלים אינם עונים', 'Act One — The Gods Do Not Answer'), L('פרק 1: מקדש אתנה ללא פנים', 'Chapter 1: The Temple of Faceless Athena'));
    await S.wait(3.8);
    await S.talk([
      ['V', L('בבוקר שאחרי, הכפר המשיך כרגיל. כאילו אף אחד לא נעלם.', 'The morning after, the village carried on. As if no one had vanished.')],
      ['V', L('אם מישהו יודע למה כוחות של אלים לוקחים אדם, זו אתנה. אלת החוכמה.', 'If anyone knows why divine powers take a man, it\'s Athena. Goddess of wisdom.')],
    ]);
    S.setCutscene(false);
    await S.howTo();
    S.objective(L('עלי אל מקדש אתנה שעל הגבעה', 'Climb to Athena\'s temple on the hill'));

    await S.reach('1', 7);
    S.setCutscene(true);
    await S.say('V', L('עקבות שחורות על השביל... המרכבה השאירה משהו מאחוריה.', 'Black tracks on the path... the chariot left something behind.'));
    S.setCutscene(false);
    combatToast(S);
    await S.fight([{ type: 'hound', at: '1', dx: -3, dz: -6 }, { type: 'hound', at: '1', dx: 3, dz: -7 }, { type: 'hound', at: '1', dx: 0, dz: -9, delay: 1.5 }], { after: 'temple' });
    S.toast(L('כדים שבורים לפעמים מסתירים לב שמרפא.', 'Broken urns sometimes hide a heart that heals.'), 4000);

    await S.reach('2', 7);
    S.toast(S.isTouch() ? L('אויב מרים יד? החזיקי <b>מגן</b> או <b>גלגול</b> הצידה.', 'An enemy raising its claws? Hold <b>SHIELD</b> or <b>ROLL</b> aside.') : L('אויב מתכונן לתקוף? החזיקי לחיצה ימנית למגן, או התגלגלי עם ' + kb('Space'), 'Enemy winding up? Hold right click to shield, or roll with ' + kb('Space')), 6000);
    await S.fight([{ type: 'hound', at: '2', dx: -4, dz: -5 }, { type: 'hound', at: '2', dx: 4, dz: -5 }, { type: 'hound', at: '2', dx: -2, dz: 4, delay: 1 }, { type: 'hound', at: '2', dx: 2, dz: -8, delay: 1 }], { after: 'temple' });

    await S.goTo(V3(q.x, 0, 17), () => g.player.pos.z < 9 * 2 + 1);
    S.setCutscene(true);
    await S.say('V', L('הפסלים... אין להם פנים. לא שבורים, לא שחוקים. כאילו הפנים מעולם לא נוצרו.', 'The statues... they have no faces. Not broken, not worn. As if the faces were never made.'));
    S.setCutscene(false);
    S.objective(L('דברי עם הכוהנת', 'Speak with the priestess'));
    await S.interact(q, L('לדבר עם הכוהנת', 'Speak with the priestess'), 3.4);
    S.objective(null);
    S.setCutscene(true);
    S.face(g.player, pr.pos); S.face(pr, g.player.pos);
    S.music('temple');
    S.camTo(V3(q.x + 4, 6, q.z + 9), V3(q.x, 1.4, q.z + 1.2), 2);
    await S.talk([
      ['V', L('אני צריכה לדעת מי לקח את בעלי. קוראים לו Roye.', 'I need to know who took my husband. His name is Roye.')],
      ['priestess', L('הטבעת הזאת שבידך... היא נגעה במקום שאליו אין לאלים רשות להיכנס.', 'That ring in your hand... it has touched a place the gods are not permitted to enter.')],
      ['V', L('לאלים אין רשות?', 'The gods aren\'t permitted?')],
      ['priestess', L('יש מקומות שבהם גם האלים מפחדים.', 'There are places even the gods fear.')],
      ['priestess', L('לפני מלחמות הטיטאנים, לפני שזאוס, פוסידון והאדס חילקו את העולם, היה כוח קדום יותר: הראשית. המקום שממנו נולדו הגבולות בין חיים למוות, בין זיכרון לשכחה.', 'Before the Titan wars, before Zeus, Poseidon and Hades divided the world, there was an older power: the Origin. The place where the borders were born — between life and death, between memory and forgetting.')],
      ['priestess', L('במעמקי העולם נשמרו שבעה חותמים. כל עוד הם שלמים, האלים שולטים בתחומם. ומישהו התחיל לשבור אותם.', 'Seven seals were kept in the depths of the world. While they hold, the gods rule their realms. And someone has begun to break them.')],
      ['V', L('ומה Roye קשור לזה?', 'What does Roye have to do with it?')],
      ['priestess', L('אולי הוא נלקח כי הוא יכול לפתוח את החותם האחרון. אולי כי הוא הדבר היחיד שיכול לעצור את מי ששובר אותם. ואולי...', 'Perhaps he was taken because he can open the last seal. Perhaps because he is the only thing that can stop the one breaking them. Or perhaps...')],
      ['V', L('אולי מה?', 'Perhaps what?')],
      ['priestess', L('אולי מישהו רוצה שאת תצאי לדרך.', 'Perhaps someone wants you to set out.')],
      ['V', L('אז הוא הצליח.', 'Then he got his wish.')],
      ['priestess', L('אל המקום שאליו נלקח אין דרך רגילה. תצטרכי שלושה דברים: מטבע שמכיר את המתים, חוט שיכול לעקוב אחר גורל שנקרע, ואבן שאינה הופכת אדם לפסל.', 'There is no ordinary road to where he was taken. You will need three things: a coin that knows the dead, a thread that can follow a torn fate, and a stone that does not turn a person into a statue.')],
      ['priestess', L('את הראשון תמצאי אצל כארון, משיט המתים. את השני אצל המוירות, אלות הגורל. ואת השלישי... רק אצל מדוזה.', 'The first, from Charon, ferryman of the dead. The second, from the Moirai, the Fates. And the third... only from Medusa.')],
    ]);
    const c = await S.choose('V', L('מדוזה. שמבטה הופך אנשים לאבן.', 'Medusa. Whose gaze turns people to stone.'), [
      L('איך מפלצת כזאת תעזור לי להציל אותו?', 'How could a monster like that help me save him?'),
      L('אז אלך אליה.', 'Then I\'ll go to her.'),
    ]);
    if (c === 0) await S.say('priestess', L('זאת השאלה הלא נכונה. השאלה היא מי לימד אותך שמדוזה היא המפלצת בסיפור הזה.', 'That is the wrong question. The question is who taught you that Medusa is the monster in this story.'));
    else await S.say('priestess', L('טוב. רק זכרי: מי שלימד אותך לפחד ממנה, לא בהכרח סיפר לך את כל הסיפור.', 'Good. Only remember: whoever taught you to fear her did not necessarily tell you the whole story.'));
    await S.say('priestess', L('קחי את המפה הזאת. והמגן שלך, תלמדי להשתמש בו לא רק כדי להגן על עצמך.', 'Take this map. And your shield — learn to use it for more than protecting yourself.'));
    S.sfx('magic'); S.flash(.3, '#ffe2b0');
    S.toast(L('קיבלת: מפה עתיקה', 'Received: an ancient map'), 3000);
    S.camFollow(3);
    S.setCutscene(false);
    S.objective(L('רדי מן הגבעה', 'Head back down the hill'));

    // the raven
    await S.reach('f', 5);
    S.setCutscene(true);
    const fp = S.pt('f').clone();
    const feather = box(g.scene, .1, .04, .45, '#15131c', fp.x, .06, fp.z);
    await S.say('V', L('נוצה שחורה...', 'A black feather...'));
    S.sfx('magic');
    for (let i = 0; i < 18; i++) S.fx(V3(fp.x, .3, fp.z), 3, { colors: ['#2a2440', '#15131c'], speed: 1.5, gravity: -2, life: 1.2, size: .2 });
    g.scene.remove(feather);
    await S.wait(.8);
    const rv = makeRaven(); rv.root.position.set(fp.x, .2, fp.z); rv.root.rotation.y = Math.PI; g.scene.add(rv.root); S.speaker('raven', rv);
    S.every((dt) => { const t = performance.now() / 1000; rv.wl.rotation.z = Math.sin(t * 14) * .5 * (rv.fly ? 1 : .1); rv.wr.rotation.z = -rv.wl.rotation.z; return rv.root.parent != null; });
    S.sfx('caw');
    await S.say('raven', L('אם את רוצה להגיע למתים, לכי למקום שבו נהר אחד נשפך לתוך נהר אחר. ואל תסמכי על מי שמציע לך דרך קצרה.', 'If you want to reach the dead, go where one river pours into another. And do not trust anyone who offers you a shortcut.'));
    rv.fly = true; S.sfx('caw');
    await S.until(() => { rv.root.position.x += .14; rv.root.position.y += .05; rv.root.rotation.y = Math.PI / 2; return rv.root.position.x > fp.x + 16; });
    g.scene.remove(rv.root);
    await S.say('V', L('מזרחה. בסדר. Roye, אני באה.', 'East. All right. Roye, I\'m coming.'));
    await S.fade(1, 1.2);
  },
};

// ================================================================ CHAPTER 2
const ch2 = {
  theme: DUSK_VALLEY, music: 'valley', markerFloor: ',', seed: 41, startFacing: Math.PI,
  map: [
    '#########################',
    'wwwwwwwwwwwwwwwwwwwwwwwww',
    'wwwwwwwwwwwkwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwwwwwwwwwwww',
    '#dddddddddddzdddddddddd##',
    '#r,ddddddddddddddddd,r###',
    '###,,,,,,ddddd,,,,,,####',
    '####,,,,,,,Y,,,,,,,,####',
    '####,,x,,,,,,,,,,o,,####',
    '####,,,,,,,,,,,,,,,,####',
    '#####,,,,,,a,,,,,,,#####',
    '######,,,,,,,,,,,,######',
    '######vvvvv==vvvvv######',
    '######vvvvv==vvvvv######',
    '######vvvvv==vvvvv######',
    '######vvvvv==vvvvv######',
    '#####,,,,,,b,,,,,,,#####',
    '####,,,,,,,,,,,,,,,,####',
    '####,,S,,,,,,,,,,S,,####',
    '####,,,,,,,,,,,,,,,,####',
    '####,o,,,,,,,,,,,,x,####',
    '#####,,,,,,2,,,,,,,#####',
    '#####,,S,,,,,,,,S,,#####',
    '####,,,,,,,,,,,,,,,,####',
    '####x,,,,,,,,,,,,,,o####',
    '####,,,,,,,,,,,,,,,,####',
    '#####,,,,,,1,,,,,,,#####',
    '#####,,S,,,,,,,,,S,#####',
    '######,,,,,,,,,,,,######',
    '######,,,x,c,,o,,,######',
    '#####rr,,,,,,,,,,rr#####',
    '####rrrrr,,F,,rrrrr#####',
    '####rrrrr,,,p,rrrrr#####',
    '####rrrrr,,,,,rrrrr#####',
    '####rrrrr,,P,,rrrrr#####',
    '####rrrrrrrrrrrrrrr#####',
    '#########################',
  ],
  async script(S, g) {
    const { V3 } = S;
    const pp = S.pt('p');
    const ph = S.npc('philon', makePhilon(), pp.clone(), -Math.PI * .75);
    ph.anim.kneel = true;
    // Atropos statue
    const yp = S.pt('Y');
    const at = makeStatue('#d7d2c6', false); at.root.position.set(yp.x, .5, yp.z); at.root.scale.setScalar(1.6); g.scene.add(at.root); S.speaker('atropos', at);
    box(g.scene, 1.6, .5, 1.6, '#8f887a', yp.x, .25, yp.z);
    box(at.handR, .06, .06, .5, '#b9bec8', 0, 0, .25); // shears
    const spindle = box(at.handL, .12, .5, .12, '#a07a4a', 0, 0, .1);
    at.armR.rotation.x = -.6; at.armL.rotation.x = -.8;
    // Charon in his boat
    const kp = S.pt('k');
    const boat = new THREE.Group(); boat.position.set(kp.x, -.35, kp.z); g.scene.add(boat);
    box(boat, 1.4, .4, 4, '#3a2a1e', 0, 0, 0); box(boat, 1.1, .3, 3.6, '#2a1e14', 0, .15, 0);
    const charon = makePhilon(); charon.root.position.set(0, .2, .6); charon.root.rotation.y = Math.PI; boat.add(charon.root); S.speaker('charon', charon, true);
    charon.root.traverse((o) => { if (o.isMesh && o.material.color) { o.material = mat('#2a2a2a'); } });
    box(charon.head, .5, .5, .5, '#1b1b1b', 0, .25, -.02);
    box(charon.head, .1, .06, .02, '#9fd08a', -.09, .25, .24, { basic: true }); box(charon.head, .1, .06, .02, '#9fd08a', .09, .25, .24, { basic: true });
    const lantern = box(boat, .3, .36, .3, '#b6ff8a', .5, 1.6, -1.6, { basic: true });
    const lpl = new THREE.PointLight('#9fd08a', 8, 14, 1.4); lpl.position.set(kp.x + .5, 1.6, kp.z - 1.6); g.scene.add(lpl);

    S.setCutscene(true);
    await S.wait(.5);
    S.card(L('מערכה ראשונה — האלים אינם עונים', 'Act One — The Gods Do Not Answer'), L('פרק 2: דרך הגיבורים המתים', 'Chapter 2: The Road of Dead Heroes'));
    await S.wait(3.8);
    await S.say('V', L('הדרך אל שערי השאול עוברת בעמק הזה. הרקלס, אורפאוס ותזאוס צעדו כאן פעם. הלילה אני אמצא מחסה.', 'The road to the gates of the dead runs through this valley. Heracles, Orpheus and Theseus once walked it. Tonight I\'ll find shelter.'));
    S.setCutscene(false);
    await S.howTo();
    S.objective(L('גשי אל המדורה', 'Approach the campfire'));
    await S.interact(pp, L('לדבר עם הזקן', 'Speak with the old man'), 3);
    S.objective(null);
    S.setCutscene(true);
    ph.anim.kneel = false; S.face(ph, g.player.pos); S.face(g.player, ph.pos);
    await S.talk([
      ['philon', L('אל תפחדי. אילו רציתי לפגוע בך, הייתי עושה את זה לפני שראית את האש.', 'Don\'t be afraid. If I meant you harm, I\'d have done it before you saw the fire.')],
      ['philon', L('שמי פילון. הייתי חייל בצבא של מלך שנלחם נגד תבאי. עכשיו אני רק מחפש את הדרך הביתה.', 'My name is Philon. I was a soldier in a king\'s army, in the war against Thebes. Now I\'m only looking for the way home.')],
      ['V', L('אני Val. אני מחפשת את בעלי. הוא נלקח, ואני הולכת אל המתים כדי למצוא אותו.', 'I\'m Val. I\'m looking for my husband. He was taken, and I\'m going to the dead to find him.')],
      ['philon', L('אל המתים. ובחרב שאת עוד מחזיקה כמו מטאטא.', 'To the dead. With a sword you still hold like a broom.')],
      ['philon', L('הדרך שלי עוברת באותו עמק. אם תרשי לי, אצטרף. ואלמד אותך להקשיב לצעדים שמאחורי הסלעים.', 'My road runs through the same valley. If you\'ll allow it, I\'ll come along. And I\'ll teach you to listen for footsteps behind the rocks.')],
    ]);
    const philon = S.ally(ph.rig, ph.pos.x, ph.pos.z); delete g.npcs.philon;
    S.music('valley');
    S.setCutscene(false);
    S.toast(L('פילון נלחם לצדך.', 'Philon fights at your side.'), 3500);
    S.objective(L('לכי צפונה דרך עמק הגיבורים', 'Head north through the valley of heroes'));

    await S.reach('1', 7);
    S.setCutscene(true);
    await S.say('philon', L('שקט. את שומעת? מתכת חלודה. צללים של מי שנפלו כאן ושכחו את שמם.', 'Quiet. Hear that? Rusted metal. Shades of those who fell here and forgot their names.'));
    S.setCutscene(false);
    await S.fight([{ type: 'shade', at: '1', dx: -4, dz: -6 }, { type: 'shade', at: '1', dx: 4, dz: -6 }, { type: 'hound', at: '1', dx: 0, dz: -9, delay: 1.2 }, { type: 'hound', at: '1', dx: -5, dz: 2, delay: .5 }], { after: 'valley' });
    S.setCutscene(true);
    await S.talk([
      ['philon', L('אכילס היה כמעט בלתי מנוצח, ובכל זאת נפל. אורפאוס הגיע אל המתים, ובכל זאת איבד את אהובתו. אפילו הרקלס שילם מחיר.', 'Achilles was nearly invincible, and still he fell. Orpheus reached the dead, and still he lost his love. Even Heracles paid a price.')],
      ['philon', L('כוח אינו מבטיח ניצחון. לפעמים הוא רק גורם לך להאמין שמותר לך לקחת כל מה שאתה רוצה.', 'Strength doesn\'t promise victory. Sometimes it only makes you believe you may take whatever you want.')],
      ['V', L('איבדת מישהו, פילון?', 'Did you lose someone, Philon?')],
      ['philon', L('כל מי שממשיך ללכת מספיק זמן, מאבד מישהו.', 'Everyone who keeps walking long enough loses someone.')],
    ]);
    S.setCutscene(false);

    await S.reach('2', 7);
    await S.fight([{ type: 'shade', at: '2', dx: -4, dz: -5 }, { type: 'shade', at: '2', dx: 4, dz: -5 }, { type: 'shade', at: '2', dx: 0, dz: -8, delay: 1 }, { type: 'hound', at: '2', dx: 5, dz: 3, delay: 1 }, { type: 'hound', at: '2', dx: -5, dz: 3 }], { after: 'valley' });

    // the bridge: mimics
    await S.reach('b', 6);
    S.setCutscene(true);
    const bp = S.pt('b');
    S.camTo(V3(bp.x, 12, bp.z + 10), V3(bp.x, 0, bp.z - 3), 2);
    for (let i = 0; i < 40; i++) S.fx(V3(bp.x + (Math.random() - .5) * 10, .4, bp.z - 4 + (Math.random() - .5) * 4), 1, { colors: ['#9a94a8', '#b4aec0'], speed: .5, gravity: -.25, life: 2.5, size: .2 });
    await S.wait(1.2);
    S.camFollow(3);
    await S.say('philon', L('מן הערפל... תתרחקי! אלה לא צללים!', 'Out of the mist... get back! Those aren\'t shades!'));
    S.setCutscene(false);
    S.objective(L('שרדי את הלוחמים שבלי פנים', 'Survive the faceless warriors'));
    let hinted = false;
    g.onMimicBlock = async () => {
      if (hinted) return; hinted = true;
      S.toast(S.isTouch()
        ? L('המגן הענק שלהם עוצר כל מכה מלפנים, והם מחקים כל תנועה שלך. לחצי <b>גלגול</b>: הם יחקו גם אותו, יסתובבו ויחשפו את הגב.', 'Their huge shields stop every blow from the front, and they copy your every move. Press <b>ROLL</b>: they\'ll copy it too, turn, and bare their backs.')
        : L(`המגן הענק שלהם עוצר כל מכה מלפנים, והם מחקים כל תנועה שלך. התגלגלי עם ${kb('Space')}: הם יחקו גם את זה, יסתובבו ויחשפו את הגב.`, `Their huge shields stop every blow from the front, and they copy your every move. Roll with ${kb('Space')}: they'll copy that too, turn, and bare their backs.`), 9000);
    };
    await S.fight([{ type: 'mimic', at: 'b', dx: -3, dz: -1 }, { type: 'mimic', at: 'b', dx: 3, dz: -1 }, { type: 'mimic', at: 'b', dx: 0, dz: -2.5, delay: 2 }], { after: 'valley' });
    S.objective(null);
    S.setCutscene(true);
    await S.talk([
      ['V', L('הם לא תקפו מיד. הם... למדו איך אני נלחמת.', 'They didn\'t attack right away. They... learned how I fight.')],
      ['V', L('פילון, תראה. על הכתף שלו. שלושה ראשים. אותו סימן שהיה על המרכבה.', 'Philon, look. On its shoulder. Three heads. The same mark that was on the chariot.')],
    ]);
    S.face(philon, bp);
    await S.say('none', L('פילון מתכופף ובוחן את הסימן. לרגע קצר, משהו בפניו משתנה.', 'Philon kneels and studies the mark. For a brief moment, something in his face changes.'));
    await S.say('philon', L('אנחנו צריכים להמשיך.', 'We need to keep moving.'));
    const c = await S.choose('V', L('הוא לא מסביר למה.', 'He doesn\'t explain why.'), [L('אתה מכיר את הסימן הזה?', 'Do you know this mark?'), L('(לא לשאול. עדיין.)', '(Don\'t ask. Not yet.)')]);
    if (c === 0) await S.say('philon', L('אני מכיר הרבה סימנים של דברים שעדיף לשכוח. בואי. הגשר לא יחכה.', 'I know many marks of things better forgotten. Come. The bridge won\'t wait.'));
    else await S.say('V', L('(יש לו סוד. אבל גם לי יש מטרה.)', '(He has a secret. But I have a purpose.)'));
    S.setCutscene(false);
    S.objective(L('חצי את הגשר', 'Cross the bridge'));

    // Atropos
    await S.reach('a', 4);
    S.objective(null);
    S.setCutscene(true);
    S.music('fate');
    S.camTo(V3(yp.x + 3, 6, yp.z + 9), V3(yp.x, 2.2, yp.z), 1.5);
    await S.say('none', L('בקצה העמק עומד פסל של אישה המחזיקה מספריים, חוט ופלך. אטרופוס, אחת המוירות.', 'At the valley\'s end stands a statue of a woman holding shears, thread and spindle. Atropos, one of the Fates.'));
    await S.walk(g.player, V3(yp.x, 0, yp.z + 3.2), 3);
    S.face(g.player, yp);
    // eyes open
    const e1 = box(at.head, .1, .06, .02, '#cfe6ff', -.09, .25, .21, { basic: true }); const e2 = box(at.head, .1, .06, .02, '#cfe6ff', .09, .25, .21, { basic: true });
    S.sfx('magic'); S.flash(.3, '#cfe6ff');
    await S.talk([
      ['atropos', L('הגעת מוקדם מדי.', 'You have come too early.')],
      ['V', L('אני מחפשת את בעלי.', 'I\'m looking for my husband.')],
      ['atropos', L('כולם מחפשים את מי שאיבדו. מעטים מוכנים לשמוע מה המחיר של מציאתם.', 'Everyone searches for the ones they lost. Few are willing to hear the price of finding them.')],
      ['V', L('מה המחיר?', 'What is the price?')],
      ['atropos', L('הגורל אינו דלת שאפשר לפתוח ולסגור. כל חוט שתשני ימשוך אחריו חוט אחר.', 'Fate is not a door to open and close. Every thread you change pulls another behind it.')],
      ['V', L('אני לא זזה מכאן בלי תשובות.', 'I\'m not leaving without answers.')],
    ]);
    // silver thread
    const thread = box(g.scene, .04, .04, 2.6, '#e8eef8', yp.x, 1.3, yp.z + 1.8, { basic: true });
    S.sfx('thread');
    await S.say('none', L('אטרופוס מושיטה לה חוט כסוף. כש-V אוחזת בו, היא שומעת קול רחוק.', 'Atropos offers her a silver thread. When Val takes hold of it, she hears a distant voice.'));
    await S.say('rain', L('אל תתני להם לכתוב את הסוף שלנו.', 'Don\'t let them write our ending.'));
    await S.say('V', L('Roye...!', 'Roye...!'));
    S.sfx('crack'); S.flash(.6, '#ffffff'); S.shake(.3);
    g.scene.remove(thread);
    for (const s of [-1, 1]) { const half = box(g.scene, .04, .04, 1.2, '#e8eef8', yp.x + s * .4, 1.1, yp.z + 1.8 + s * .5, { basic: true }); setTimeout(() => g.scene.remove(half), 1600); }
    at.head.remove(e1); at.head.remove(e2);
    await S.say('atropos', L('עכשיו את חלק מן הסיפור. והסיפור כבר הבחין בך.', 'Now you are part of the story. And the story has already noticed you.'));
    S.toast(L('קיבלת: חוט גורל קרוע', 'Received: a torn thread of fate'), 3000);
    S.camFollow(3);
    S.setCutscene(false);
    S.objective(L('רדי אל גדת נהר אכרון', 'Go down to the bank of the Acheron'));

    // Charon
    await S.reach('z', 4);
    S.objective(null);
    S.setCutscene(true);
    S.camTo(V3(kp.x + 4, 7, kp.z + 11), V3(kp.x, 1, kp.z + 2), 1.5);
    S.every((dt) => { lantern.scale.y = .36 * (.9 + Math.random() * .2); return lantern.parent != null; });
    await S.talk([
      ['charon', L('אישה חיה. בלי מטבע של מתים. בלי הזמנה. ועם חוט גורל קרוע.', 'A living woman. No coin of the dead. No invitation. And a torn thread of fate.')],
      ['charon', L('מי את, שאת מעזה להגיע לכאן?', 'Who are you, to dare come here?')],
      ['V', L('אישה שבאה לקחת את בעלה הביתה.', 'A woman who came to take her husband home.')],
      ['charon', L('אז כדאי שתדעי: לא כל מי שנכנס לממלכת האדס מסוגל לצאת ממנה.', 'Then you should know: not everyone who enters the kingdom of Hades is able to leave it.')],
    ]);
    await S.fade(1, 1.5);
  },
};

export const LEVELS = { prologue, ch1, ch2 };
export const ORDER = ['prologue', 'ch1', 'ch2'];
