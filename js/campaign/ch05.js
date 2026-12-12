// Chapter 5: Ashes at the Door (Roy 25.11, campaign package CH05). Smoke over Elaia calls Val home from the shore below the
// Underworld gate: the hearth is cold, a torn cloak clasp of Roye's lies in the ash, and a bronze hound is burning every
// trace of the night he was taken. Stage: Elaia's potters' market, the orchard ruins, the old threshing floor (arena).
// Boss: THE BRONZE HOUND (baiting its charge into a pillar). Beats: c5_open c5_market c5_orchard c5_courier c5_boss c5_end.
// Optional: c5_q1 (Myrine: A Place to Stand), c5_q2 (The Broken Clasp). Flags: cf_hound_core, cf_port_route, cf_myrine.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone, mat } from '../models.js';
import { addOutline } from '../render.js';
import { makeCrafter, makeVillager, makeFarmer } from '../cast.js';
import { storySites } from '../story.js';
import { registerCBoss } from './cboss.js';
import { V3, off, angOf, dist } from './stage.js';

Object.assign(NAMES, {
  myrine: { n: { he: 'מירינה', en: 'Myrine' }, c: '#e8a05a' },
  courier: { n: { he: 'השליח', en: 'The courier' }, c: '#b8a890' },
  c5_hound: { n: { he: 'כלב הארד', en: 'The Bronze Hound' }, c: '#ffb040' },
});

// ---------------------------------------------------------------- the hound: riveted bronze plates over gears, an amber lamp in the shoulder
function makeBronzeHound() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const B = '#a8763a', B2 = '#7a5226', D = '#3a2c20', AM = '#ffb040';
  const torso = ball(body, .34, B, 0, .62, 0, 1); torso.scale.set(.86, .8, 1.65);
  for (let i = 0; i < 4; i++) box(body, .5, .05, .09, B2, 0, .86 - Math.abs(i - 1.5) * .03, .36 - i * .24).rotation.z = 0; // back plates
  for (const s of [-1, 1]) { ball(body, .17, B2, s * .2, .7, .3, 1); tcyl(body, .1, .1, .05, D, s * .27, .62, -.05, 8).rotation.z = Math.PI / 2; } // shoulder guards, flank gears
  const lamp = ball(body, .085, AM, .2, .82, .34, 1, { basic: true, noShadow: true }); lamp.material = lamp.material.clone(); // the amber shoulder: bright before a charge
  const head = new THREE.Group(); body.add(head); head.position.set(0, .8, .52);
  ball(head, .2, B, 0, 0, .06, 1).scale.set(1, .9, 1.1);
  box(head, .15, .12, .28, B2, 0, -.05, .3); box(head, .13, .03, .26, D, 0, -.13, .3);
  for (const s of [-1, 1]) { box(head, .05, .035, .02, AM, s * .08, .05, .245, { basic: true, noShadow: true }); cone(head, .055, .2, B2, s * .1, .2, -.02, 4); cone(head, .016, .07, '#e8dcc0', s * .045, -.13, .4, 3, { noShadow: true }).rotation.x = Math.PI; }
  const legs = [];
  for (const [x, z] of [[-.15, .32], [.15, .32], [-.15, -.34], [.15, -.34]]) { const p = new THREE.Group(); p.position.set(x, .47, z); body.add(p); tcyl(p, .065, .05, .46, B, 0, -.22, 0, 6); ball(p, .07, D, 0, 0, 0, 0); box(p, .1, .05, .14, B2, 0, -.44, .03); legs.push(p); }
  const tail = tcyl(body, .035, .02, .55, D, 0, .74, -.64, 5); tail.rotation.x = -1;
  addOutline(root, (m) => m.material.isMeshBasicMaterial);
  return { root, body, head, legs, tail, lamp, phase: 0, quad: true, s: { scale: 1 } };
}

// ---------------------------------------------------------------- the arena's three pillars (the stage builds them, the boss breaks them)
const AR = { c: { x: 0, z: -50 }, r: 15, pillars: [] };
const PIL_AT = [[-7.5, -45], [7.5, -46.5], [0, -58]];
function pillarAt(x, z, r = 1.25) { for (const P of AR.pillars) if (P.up && Math.hypot(x - P.x, z - P.z) < r) return P; return null; }
function breakPillar(g, P) {
  P.up = false; P.grp.visible = false; P.stub.visible = true; P.mark.visible = false;
  g.fx.spawn(V3(P.x, 1.6, P.z), 30, { colors: ['#d8d2c2', '#a8a294', '#6a665e'], speed: 6, life: .9, gravity: 10, spread: 1.2 }); g.shake?.(.7);
}
function resetPillars() { for (const P of AR.pillars) { P.up = true; P.grp.visible = true; P.stub.visible = false; P.mark.visible = false; } AR.marked = null; }

function setup() {
  registerCBoss('c5_hound', {
    name: L('כלב הארד', 'The Bronze Hound'), title: L('מכונת ההשבה של האלים', 'Retrieval engine of the gods'),
    make: makeBronzeHound, hp: 760, dmg: 20, speed: 4.6, radius: 1.4 /* (Roy 12.12: was 1.15; the hound's body is long: p85 of its vertices from its middle is 1.4) */, height: 1.5, scale: 2.3, keep: 3.2, color: '#a8763a', splash: ['#ffffff', '#ffb040', '#a8763a'],
    leash: { x: AR.c.x, z: AR.c.z, r: 12 }, yield: true, gap: 1,
    phases: [
      { hp: 1, attacks: ['charge', 'sweep'] },
      { hp: .7, attacks: ['charge', 'sweep', 'vent'] },
      { hp: .35, attacks: ['charge', 'sweep', 'vent', 'recall'], speed: 1.15, onEnter: (b) => { if (!AR.pillars.some((P) => P.up)) resetOne(b.g); } },
    ],
    attacks: {
      // Amber Charge: the shoulder lamp flares, a straight lane; into a pillar it stuns itself (2.5 s exposed gear)
      charge: { wind: 1.4, rec: 1.1, min: 4, max: 40, weight: 2, shapes: [{ t: 'lane', len: 17, w: 2.7, track: .55 }], mul: 1.25, dash: true, dashSpeed: 28, sfxWind: 'stone_grind', sfxHit: 'charge_slam',
        begin: (b) => { b.rig.lamp.scale.setScalar(2.4); }, end: (b) => { b.rig.lamp.scale.setScalar(1); } },
      // Hind Sweep: the tail rattles, a half ring behind it
      sweep: { wind: 1.1, rec: 1.4, max: 5.5, shapes: [{ t: 'sector', r: 5.2, half: 1.5, back: true }], mul: .9, sfxWind: 'clang' },
      // Ash Vent: two fixed circles hiss, then burst; stand between them
      vent: { wind: .5, rec: 1.5, cd: 7, noHit: true, sfxWind: 'boss_hiss', shapes: () => [],
        strike: (b) => { const p = b.g.player.pos, a = b.rnd() * Math.PI; for (const s of [-1, 1]) b.zone({ x: p.x + Math.sin(a) * 3.1 * s, z: p.z + Math.cos(a) * 3.1 * s, r: 2.6, delay: 1.5, mul: .8, color: '#c8c0b0', sfx: 'stone_whoosh' }); } },
      // Recall Pulse: it marks a pillar, then charges: lead it into that pillar for a long stun
      recall: { wind: 2, rec: 1.2, cd: 12, min: 3, max: 40, shapes: [{ t: 'lane', len: 19, w: 2.7, track: .7 }], mul: 1.35, dash: true, dashSpeed: 30, sfxWind: 'stone_grind', sfxHit: 'charge_slam',
        can: () => AR.pillars.some((P) => P.up),
        begin: (b) => { const ups = AR.pillars.filter((P) => P.up); AR.marked = ups[Math.floor(b.rnd() * ups.length)]; AR.marked.mark.visible = true; b.rig.lamp.scale.setScalar(3); b.say(L('מסמן עמוד!', 'It marks a pillar!'), 'miss'); },
        end: (b) => { b.rig.lamp.scale.setScalar(1); if (AR.marked) { AR.marked.mark.visible = false; AR.marked = null; } } },
    },
    dashStop: (b, x, z) => pillarAt(x, z, 1.3 + b.radius * .4),
    onDashEnd(b, A, hit) {
      if (hit && hit !== 'wall') {
        const marked = hit === AR.marked;
        if (b.phase < 2 || marked || AR.pillars.filter((P) => P.up).length > 1) breakPillar(b.g, hit); // (phase 3: the last pillar stands unless it was the marked one)
        b.stun(marked ? 3.2 : 2.5); if (marked) { b.hp = Math.max(2, b.hp - b.maxHp * .05); b.drawHp(); }
        b.g.onHoundStun?.();
      } else b.vuln = 1;
      if (!AR.pillars.some((P) => P.up)) resetOne(b.g); // "the last pillar respawns if all are lost"
    },
    animate: null,
  });
}
function resetOne(g) { const P = AR.pillars[2]; P.up = true; P.grp.visible = true; P.stub.visible = false; g.fx.spawn(V3(P.x, 1, P.z), 14, { colors: ['#d8d2c2', '#ffffff'], speed: 3, life: .6 }); }

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 44, face: Math.PI }, market: { x: 0, z: 22 }, myrine: { x: -5.5, z: 20 }, child: { x: -6.4, z: 19.2 },
  ash1: { x: 4.5, z: 26 }, ash2: { x: 6, z: 15.5 }, ash3: { x: -1.5, z: 9 }, ash4: { x: -8.5, z: 27.5 },
  well: { x: 7.5, z: 22 }, hurt: { x: -9.5, z: 14 }, alley: { x: -13, z: 20 },
  orchardIn: { x: -3, z: -2 }, orchard: { x: -6, z: -14 }, patrol2: { x: -9, z: -22 }, courier: { x: -12.5, z: -17 },
  gateOut: { x: -2, z: -30 }, bossIn: { x: 0, z: -38.5 }, boss: { x: 0, z: -53 }, cyl: { x: 0, z: -57.5 },
};
function stage() {
  return {
    name: L('אלאיה: שוק הקדרים', "Elaia: the Potters' Market"), points: PT, music: 'village', surface: 'dirt', seed: 5,
    shapes: [{ c: [0, 44], r: 6 }, { a: [0, 40], b: [0, 30], w: 3.2 }, { c: [0, 20], r: 12 }, { a: [-9, 18], b: [-14, 21], w: 3 }, { a: [-1, 10], b: [-4, -4], w: 3.2 },
      { c: [-6, -15], r: 12 }, { a: [-3, -25], b: [0, -36], w: 3 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-4.2, -34.2], b: [2.6, -32.6] } },
    sky: { sun: '#ffd9a0', sunI: 1.05, sky: '#c8b89a', ground: '#5a4a38', hemiI: 1.9, fog: '#8a7a66', night: 0, fogNear: 16, fogFar: 78 },
    pal: { floor: '#b0a084', floor2: '#a6967a', out: '#6e6a4c', out2: '#646244' },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .4 ? '#6a7048' : h < .75 ? '#737850' : '#5e6442';
      if (z < -34) { const r = Math.hypot(x - AR.c.x, z - AR.c.z); return r < AR.r - 1 ? ((Math.floor(r / 1.6) & 1) ? '#c2b494' : '#b8aa8a') : '#9a8e74'; } // the threshing floor: rings of worn stone
      if (z < 4) return h < .3 ? '#7a8052' : h < .6 ? '#848a58' : '#8e8a60'; // orchard grass
      if (Math.hypot(x, z - 20) < 12) return (Math.floor(x / 1.5) + Math.floor(z / 1.5)) & 1 ? '#b8a88c' : '#ae9e82'; // market paving
      return h < .5 ? '#a89878' : '#9e8e70';
    },
    build(K) {
      const { P } = K;
      // the market: stalls, the well, crates and jars, scorched patches where the ash marks lie
      K.prop(P.makeMarketStall(1), -6.5, 24.5, .5); K.prop(P.makeMarketStall(2), 6.8, 27, -.6); K.prop(P.makeMarketStall(3), -8.5, 15, 1.2); K.prop(P.makeWell(), PT.well.x, PT.well.z);
      K.prop(P.makeCart(1), 9, 17, .8); K.prop(P.makeLampPost(0), 3, 30.5); K.prop(P.makeLampPost(0), -3.4, 11.2); K.prop(P.makeBench(1), 3.5, 12.5, 2.2);
      for (const [x, z] of [[-4.2, 22], [-4.8, 22.6], [5.2, 24.2], [8.2, 25.6], [-9.6, 16.4]]) { K.tcyl(K.stat, .2, .14, .5, '#b86a3a', x, .25, z, 7); K.tcyl(K.stat, .12, .2, .14, '#8a4a28', x, .57, z, 7); K.circ(x, z, .25); }
      K.crate(-12, 23.2, .45); K.crate(-11.2, 23.6, .35); K.crate(10.2, 20.4, .45);
      for (const a of [PT.ash1, PT.ash2, PT.ash3, PT.ash4]) K.slab(a.x, a.z, 1.5, 1.2, .04, '#2e2a26', a.x);
      // the orchard ruins: old olives, tumbled walls, broken columns
      for (const [x, z, s] of [[-12, -8, 1.2], [1.5, -10, 1], [-14.5, -17, 1.1], [-1, -20, 1.2], [-9, -5.5, .9], [3, -17, 1], [-15, -11.5, 1]]) K.tree(x, z, s, '#6a7a4a', '#4a3e2e');
      K.prop(P.makeRuinedColumns(3), -4, -13.5, .4); K.prop(P.makeBrokenArch(2), -10.5, -22.5, .9);
      K.wall([-16, -22], [-12.5, -24.5], 1.3, '#9a927e'); K.wall([2, -24], [4.5, -20.5], 1.1, '#9a927e'); K.rock(-13.5, -15.8, .7, '#8a8474');
      // the threshing floor: a low rim wall, braziers the hound lit, the dispatch cylinder on a plinth
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .22 && Math.cos(a) > 0) continue; K.rock(AR.c.x + Math.sin(a) * (AR.r + .9), AR.c.z + Math.cos(a) * (AR.r + .9), .75 + K.R() * .35, '#8e8672'); }
      for (const [x, z] of [[-10.5, -41], [10.5, -41.5], [-11, -58], [11, -57.5]]) K.brazier(x, z, '#ffa040');
      K.tcyl(K.stat, .5, .6, .7, '#9a927e', PT.cyl.x, .35, PT.cyl.z - 1.5, 8); K.circ(PT.cyl.x, PT.cyl.z - 1.5, .6);
      const cyl = K.tcyl(K.root, .11, .11, .5, '#c89a4a', PT.cyl.x, .95, PT.cyl.z - 1.5, 8); cyl.rotation.z = Math.PI / 2; cyl.userData.dynamic = true; AR.cyl = cyl;
      // the pillars: whole (a group that hides when it breaks), a stub left behind, a red ring for the recall pulse
      AR.pillars = PIL_AT.map(([x, z]) => {
        const grp = K.dyn(x, 0, z), stub = K.dyn(x, 0, z);
        tcyl(grp, .95, 1.05, .3, '#cfc8b6', 0, .15, 0, 10); tcyl(grp, .72, .8, 3.6, '#d8d2c2', 0, 2.1, 0, 10).castShadow = true; box(grp, 1.9, .3, 1.9, '#cfc8b6', 0, 4.05, 0);
        tcyl(stub, .95, 1.05, .3, '#cfc8b6', 0, .15, 0, 10); tcyl(stub, .6, .8, .5, '#bcb6a6', 0, .55, 0, 7); stub.visible = false;
        const mark = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.7, 28), new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: .75, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.set(x, .12, z); mark.visible = false; K.root.add(mark);
        K.P.bake(grp); K.P.bake(stub);
        return { x, z, grp, stub, mark, up: true };
      });
      K.tick((dt, tt) => { if (AR.marked) AR.marked.mark.scale.setScalar(1 + Math.sin(tt * 9) * .08); });
    },
  };
}

// ---------------------------------------------------------------- the opening, in the overworld: smoke over Elaia, the cold hearth
async function open(C) {
  const { g, S0: S, p } = C, ST = storySites(), sky = g.world.sky;
  S.setCutscene(true); S.objective(null);
  const a = angOf(p.pos, ST.home), far = off(p.pos, a, 60), gy = g.world.ground(p.pos.x, p.pos.z);
  S.camTo(V3(p.pos.x - Math.sin(a) * 5 + Math.cos(a) * 2, gy + 2.8, p.pos.z - Math.cos(a) * 5 - Math.sin(a) * 2), V3(far.x, gy + 9, far.z), 1.4);
  C.card();
  await S.wait(3.4);
  await S.talk([
    ['none', L('מעבר לים, מעל הגבעות של הבית, עולה עמוד עשן דק ושחור.', 'Across the water, over the hills of home, a thin black column of smoke is rising.')],
    ['V', L('עשן. צפונה... מעל אלאיה.', 'Smoke. North... over Elaia.')],
    ['V', L('מדוזה חיכתה עידן שלם. היא תחכה עוד יום. קודם הביתה.', 'Medusa has waited an age. She can wait one more day. Home first.')],
  ]);
  await g.fade(1, 1.2);
  const door = ST.yd(.4, 2.2); await g.teleport(door.x, door.z); p.facing = ST.sea + Math.PI;
  sky.hour = 17.4;
  const hy = g.world.ground(ST.home.x, ST.home.z), hs = ST.yd(0, -1.5);
  S.camTo(V3(door.x + Math.sin(ST.sea) * 6 + 2.5, hy + 3.4, door.z + Math.cos(ST.sea) * 6), V3(hs.x, hy + 1.3, hs.z), 50);
  S.music('omen'); await g.fade(0, 1.6);
  await S.talk([
    ['none', L('הבית עומד. הדלת פתוחה. האח קרה, ומישהו גרף ממנה את האפר אל הסף.', 'The house stands. The door is open. The hearth is cold, and someone has raked its ash out across the threshold.')],
    ['V', L('לא שרפו את הבית. שרפו רק את מה שהיה שלו. הרשת. המעיל. המכתבים.', "They didn't burn the house. Only what was his. The net. The cloak. The letters.")],
    ['none', L('בתוך האפר, אבזם ארד קרוע: האבזם של המעיל של Roye. הוא עדיין חם.', "In the ash, a torn bronze clasp: the clasp of Roye's cloak. It is still warm.")],
    ['V', L('מישהו חזר לכאן אחריי. מישהו מוחק אותו.', 'Someone came back here after me. Someone is erasing him.')],
    ['none', L('שלושה כתמי אפר מובילים מהשער אל שוק הקדרים. לכל אחד צורה של כף רגל גדולה מדי.', "Three smears of ash lead from the gate toward the potters' market. Each has the shape of a paw far too large.")],
  ]);
  g.flags.cf_clasp = 1;
  g.flags.cf_gate = [Math.round(door.x * 10) / 10, Math.round(door.z * 10) / 10];
  S.camFollow(50);
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C, R = st.realm;
  const myr = C.npc('myrine', makeCrafter(4, '#c8703a'), PT.myrine, angOf(PT.myrine, PT.market));
  C.npc('c5_child', makeVillager(23), PT.child, angOf(PT.child, PT.market)).rig.root.scale.setScalar(.62);
  if (!done('c5_q1')) C.npc('c5_hurt', makeFarmer(6), PT.hurt, 1.2);
  let seen = C.flag('ash') || 0;
  const ashLook = async (i, lines) => { await C.scene(async () => { C.shot(PT['ash' + i], 3, 3.2, 4.5); await S.talk(lines); }); seen = C.flag('ash', seen | (1 << i)); };

  // ---- the market: three ash marks, and Myrine
  await C.beat('c5_market', async () => {
    await C.scene(async () => {
      C.shot(PT.market, 9, 9, 13, 1.2);
      await S.talk([
        ['none', L('שוק הקדרים של אלאיה. חצי מהדוכנים סגורים. אנשים מדברים בשקט ומביטים בקרקע.', "Elaia's potters' market. Half the stalls are shut. People speak low and watch the ground.")],
        ['V', L('הם ראו משהו. ואף אחד לא רוצה להיות הראשון שיגיד.', 'They saw something. And nobody wants to be the first to say it.')],
      ]);
    });
    await C.use(PT.ash1, L('לבחון את כתם האפר', 'Examine the ash mark'), L('עקבי אחרי כתמי האפר בשוק', 'Follow the ash marks through the market'));
    await ashLook(1, [['none', L('האפר חם. מתחתיו האבן נסדקה, כאילו משהו כבד מאוד עמד כאן ונשם.', 'The ash is warm. Under it the paving has cracked, as if something very heavy stood here and breathed.')]]);
    await C.use(PT.ash2, L('לבחון את כתם האפר', 'Examine the ash mark'), L('עקבי אחרי כתמי האפר בשוק', 'Follow the ash marks through the market'));
    await ashLook(2, [['none', L('ארנק עור שרוף למחצה. המטבעות שבתוכו נשארו במקומם. מה ששרף אותו לא חיפש כסף.', 'A half-burned leather purse. The coins inside were left where they lay. Whatever burned it was not after money.')]]);
    // speak to Myrine or read the third mark: either tells it (the package: speak or inspect, not both)
    S.objective(L('דברי עם מירינה הקדרית, או בחני את הכתם השלישי', 'Speak to Myrine the potter, or examine the third mark'));
    const how = await new Promise((res) => {
      const a = g.addInteract({ pos: PT.myrine, label: L('לדבר עם מירינה', 'Speak to Myrine'), r: 2.8, h: 1.7, kind: 'story', cond: st.here, onUse: () => fin(0) });
      const b = g.addInteract({ pos: PT.ash3, label: L('לבחון את כתם האפר', 'Examine the ash mark'), r: 2.6, h: 1.2, kind: 'story', cond: st.here, onUse: () => fin(1) });
      const fin = (k) => { g.removeInteract(a); g.removeInteract(b); res(k); };
    });
    S.objective(null);
    if (how === 1) await ashLook(3, [['none', L('סרט חתונה כחול, חרוך בקצה אחד. הכתם נעצר כאן, כאילו החיה מצאה את מה שחיפשה.', 'A blue wedding ribbon, scorched at one end. The trail stops here, as if the beast had found what it wanted.')],
      ['V', L('הסרט שלנו. הוא קשר אותו על המשקוף ביום שנכנסנו לבית.', 'Our ribbon. He tied it on the lintel the day we moved in.')]]);
    await C.scene(async () => {
      C.shot(PT.myrine, 3.5, 2.6, 5); S.face(p, PT.myrine);
      await S.talk([
        ['myrine', L('את אשתו של הדייג. חשבנו שגם אותך לקחו.', "You're the fisherman's wife. We thought they'd taken you too.")],
        ['V', L('מה בא לכאן, מירינה?', 'What came here, Myrine?')],
        ['myrine', L('חיה מארד. גדולה משור. היא עברה בין הדוכנים בלילה, ואני החזקתי את הילד מתחת לשולחן.', 'A beast of bronze. Bigger than a bull. It walked between the stalls at night, and I held the boy under the table.')],
        ['myrine', L('היא עברה על פני הזהב. היא רצתה משהו שיש לו את הריח שלו.', 'It walked past the gold. It wanted something that smelled of him.')],
        ['V', L('הסרט מהחתונה.', 'The wedding ribbon.')],
        ['myrine', L('היא רחרחה אותו, ושרפה את כל השאר. אחר כך הלכה אל הגורן הישנה, מעבר לבוסתן. היא עדיין שם.', 'It sniffed it, and burned everything else. Then it went to the old threshing floor, past the orchard. It is still there.')],
        ['V', L('אז היא תצטרך לעבור דרכי.', 'Then it will have to come through me.')],
      ]);
    });
    C.flag('myrine', 1);
  });

  // ---- optional: Myrine's errand, and the fourth ash mark
  C.side('c5_q1', { at: PT.myrine, label: L('מירינה: מקום לעמוד בו', 'Myrine: A Place to Stand'), cond: () => done('c5_market'), run: async () => {
    await C.scene(async () => { await S.talk([
      ['myrine', L('לפני שאת הולכת. דמאס נפצע כשהחיה עברה, והסמטה אל הבאר מלאה בכלבים שבאו אחריה.', 'Before you go. Damas was hurt when the beast passed, and the alley is full of the dogs that came in its wake.')],
      ['myrine', L('קחי לו כד מים מהבאר. אני לא יכולה להשאיר את הילד.', "Take him a jar of water from the well. I can't leave the boy.")],
    ]); });
    await C.use(PT.well, L('למלא כד מים', 'Fill a water jar'), L('מלאי כד מים בבאר', 'Fill a water jar at the well'));
    S.sfx('splash'); S.objective(L('פני את הסמטה', 'Clear the alley'));
    const l = C.lv(0);
    await C.fight([{ type: 'hound', at: PT.alley, dx: -1, dz: 0, level: l }, { type: 'hound', at: PT.alley, dx: 1.5, dz: 1.5, level: l }, { type: 'hound', at: PT.alley, dx: 0, dz: -1.5, level: l, delay: .8 }]);
    await C.use(PT.hurt, L('לתת לדמאס את המים', 'Give Damas the water'), L('הביאי את המים לדמאס', 'Bring the water to Damas'));
    await C.scene(async () => {
      C.shot(PT.hurt, 3, 2.4, 4.5);
      await S.talk([['none', L('דמאס שותה לאט. היד שלו רועדת, אבל הוא מחייך.', 'Damas drinks slowly. His hand shakes, but he smiles.')]]);
      const k = await S.choose('myrine', L('הוא ראה אותה מקרוב. תשאלי אותו דבר אחד, הוא חלש.', 'He saw it up close. Ask him one thing; he is weak.'), [L('על הסרט', 'About the ribbon'), L('על השליח', 'About the courier')]);
      if (k === 0) await S.say('none', L('"היא החזיקה את הסרט בין השיניים בזהירות. כמו כלב שמחזיר משהו לבעלים."', '"It held the ribbon in its teeth, gently. Like a dog bringing something back to its master."'));
      else await S.say('none', L('"היה איתה אדם. שליח, עם גליל ארד על הגב. הוא לא נתן לה פקודות. הוא רץ אחריה."', '"There was a man with it. A courier, a bronze cylinder on his back. He gave it no orders. He ran after it."'));
      C.flag('damas', k + 1);
      await S.say('myrine', L('תודה. כשתחזרי, יהיה לך כאן מקום לעמוד בו.', 'Thank you. When you come back, there will be a place for you to stand here.'));
    });
    C.removeNpc('c5_hurt');
  } });
  C.side('c5_q2', { at: PT.ash4, label: L('האבזם השבור', 'The Broken Clasp'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.ash4, 3, 3, 4.5);
      await S.talk([
        ['none', L('כתם רביעי, רחוק מהאחרים. Val מניחה לידו את האבזם הקרוע. הסימן שנצרב באבן זהה לחריטה שעל האבזם.', 'A fourth mark, apart from the others. Val sets the torn clasp beside it. The sign burned into the stone matches the engraving on the clasp.')],
        ['none', L('היא נזכרת: Roye מהדק את האבזם בבוקר, צוחק, ואומר שזה הדבר היחיד שנשאר לו מהבית הקודם.', 'She remembers: Roye fastening the clasp one morning, laughing, saying it was the only thing he had left of the home before this one.')],
        ['V', L('אף פעם לא שאלתי איזה בית.', 'I never asked which home.')],
      ]);
    });
  } });

  // ---- the orchard ruins: two patrols, and the amber shoulder
  await C.beat('c5_orchard', async () => {
    C.checkpoint('market');
    await C.reach(PT.orchardIn, 4, L('לכי אל הגורן הישנה, דרך הבוסתן', 'Go to the old threshing floor, through the orchard'));
    const l = C.lv(0);
    await S.say('V', L('כלבים. קטנים ממנה, מאותו ארד.', 'Hounds. Smaller than it, of the same bronze.'));
    await C.fight([{ type: 'hound', at: PT.orchard, dx: 2, dz: 4, level: l }, { type: 'hound', at: PT.orchard, dx: -3, dz: 2, level: l }, { type: 'boar', at: PT.orchard, dx: 0, dz: -2, level: l, delay: 1 }]);
    S.toast(L('<b>כתף ענבר בוהקת</b> מבשרת הסתערות בקו ישר. זוזי הצידה, או התגלגלי לרוחב הקו.', 'A <b>bright amber shoulder</b> means a charge down a straight line. Step aside, or roll across it.'), 8000);
    C.checkpoint('orchard');
    await C.reach(PT.patrol2, 5, L('המשיכי בין החורבות אל הגורן הישנה', 'Go on through the ruins toward the old threshing floor'));
    await C.fight([{ type: 'boar', at: PT.patrol2, dx: -2, dz: -1, level: l }, { type: 'hound', at: PT.patrol2, dx: 2, dz: 0, level: l }, { type: 'hound', at: PT.patrol2, dx: 0, dz: 3, level: l, delay: .8 }, { type: 'boar', at: PT.patrol2, dx: 3, dz: -3, level: l, delay: 1.2 }]);
  });
  await C.beat('c5_courier', async () => {
    C.checkpoint('orchard');
    const cr = C.npc('courier', makeVillager(41), PT.courier, 1.9); cr.rig.root.rotation.x = -1.35; cr.rig.root.position.y += .25; cr.rig.static = true; // lying against the wall
    await C.reach(PT.courier, 3.2, L('מישהו שוכב ליד הקיר', 'Someone lies by the wall'));
    await C.scene(async () => {
      C.shot(PT.courier, 3, 2.2, 4.2); S.face(p, PT.courier);
      await S.talk([
        ['none', L('שליח בבגדי דרך, פצוע קשה. בידו לוח שעווה עם חותם. כשהוא רואה את Val, הוא מוחק את החותם באגודל.', 'A courier in road clothes, badly hurt. In his hand, a wax tablet with a seal. When he sees Val, he rubs the seal out with his thumb.')],
        ['V', L('חכה. מי שלח אותך?', 'Wait. Who sent you?')],
        ['courier', L('היא לא... צדה אתכם. היא מנקה. מה שנשאר ממנו... לא אמור להישאר.', "It isn't... hunting you. It is cleaning. What's left of him... is not meant to stay.")],
        ['courier', L('הגליל... עוד אצלה. אל תקראי אותו.', "The cylinder... it still has it. Don't read it.")],
        ['none', L('הוא עוצם עיניים. Val מביטה בשעווה המרוחה. היא מזהה את צורת החותם, ואינה אומרת דבר.', 'He closes his eyes. Val looks at the smeared wax. She knows the shape of that seal, and says nothing.')],
      ]);
      await g.fade(1, .8); C.removeNpc('courier'); await g.fade(0, .8);
    });
  });

  // ---- the Bronze Hound
  let b = null;
  if (!done('c5_boss')) {
    C.checkpoint('orchard');
    resetPillars(); st.gate('arena', false);
    S.objective(L('היכנסי אל הגורן הישנה', 'Enter the old threshing floor'));
    g.markTarget = PT.bossIn;
    await S.until(() => p.pos.z < -37 && !p.dead);
    g.markTarget = null; S.objective(null);
    let told = false; g.onHoundStun = () => { if (told) return; told = true; S.toast(L('הוא התנגש בעמוד וה<b>גלגלים חשופים</b>. עכשיו!', 'It hit the pillar and its <b>gears are bare</b>. Now!'), 5000); };
    b = await C.boss({
      type: 'c5_hound', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 12 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetPillars,
      hint: L('משכי את ההסתערות שלו <b>אל תוך עמוד</b>: עמדי כשהעמוד מאחורייך, וזוזי ברגע האחרון.', 'Lead its charge <b>into a pillar</b>: stand with the pillar behind you and step away at the last moment.'),
      intro: async (bb) => {
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 1.6 }, 3.5, 2.6, 6, 1.2);
        await S.talk([
          ['none', L('בלב הגורן, מעל גליל ארד שלם, רובץ הכלב. הגלגלים שבצווארו מסתובבים לאט אל Val.', "At the heart of the threshing floor, over an unbroken bronze cylinder, the hound lies. The gears in its neck turn slowly toward Val.")],
          ['V', L('אתה שומר על הדבר היחיד שלא שרפת. אז זה מה שאני צריכה.', "You're guarding the one thing you didn't burn. So that's what I need.")],
        ]);
        bb.rig.lamp.scale.setScalar(2.2); S.sfx('stone_grind'); await S.wait(.9); bb.rig.lamp.scale.setScalar(1);
        S.toast(L('<b>שלושה עמודים</b> בגורן. הכלב מסתער בקו ישר: תני לו לפגוע בעמוד.', '<b>Three pillars</b> stand on the floor. The hound charges in a straight line: let it hit one.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>פתחי האפר</b> נפתחים: עמדי בין העיגולים.', 'The <b>ash vents</b> open: stand between the circles.') : L('<b>אות ההשבה:</b> הוא מסמן עמוד ומסתער. הובילי אותו אל העמוד המסומן.', '<b>Recall pulse:</b> it marks a pillar and charges. Lead it into the marked one.'), 6000),
    });
    g.onHoundStun = null;
    C.story.done.add('c5_boss'); g.autosave();
  }

  // ---- the core opens: the cylinder
  await C.beat('c5_end', async () => {
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      C.shot({ ...at, y: 1.2 }, 4, 3, 6, 1.4); S.music('fate');
      await S.talk([
        ['none', L('הכלב קורס על ברכיו. לוחות החזה נפתחים, והאור הענברי שבתוכו דועך ונכבה.', "The hound sinks to its knees. The plates of its chest fold open, and the amber light inside gutters and goes out.")],
        ['none', L('בתוך הליבה, קשור בחוט ארד: הסרט הכחול מהחתונה. לא שרוף.', 'Inside the core, tied with bronze wire: the blue wedding ribbon. Unburned.')],
        ['V', L('לא שרפת אותו. שמרת אותו. בשביל מי?', "You didn't burn it. You kept it. For whom?")],
      ]);
      if (b) { b.holdDeath = false; b.yielded = false; b.D = { ...b.D, yield: false }; b.die(); }
      C.shot({ x: PT.cyl.x, z: PT.cyl.z - 1.5, y: 1 }, 2.4, 2.2, 3.6, 1.6); S.face(p, { x: PT.cyl.x, z: PT.cyl.z - 1.5 });
      await S.wait(.8);
      await S.talk([
        ['none', L('Val פותחת את הגליל. לוח ארד דק, ושלוש שורות חקוקות:', 'Val opens the cylinder. A thin bronze leaf, and three lines cut into it:')],
        ['none', L('״העברה. יורש חי. לא לפגוע.״ ומתחת, סימן של נמל: עוגן בתוך גל.', '"TRANSFER. LIVING HEIR. NOT TO BE HARMED." And beneath, the sign of a port: an anchor inside a wave.')],
        ['V', L('יורש. של מי, Roye?', 'Heir. Of whom, Roye?')],
        ['V', L('לא חטפו אותך. העבירו אותך. כמו מטען.', "They didn't take you. They shipped you. Like cargo.")],
        ['none', L('היא קושרת את הסרט סביב פרק היד, מעל הטבעת שלו. הנמל שעל הלוח נמצא יום הליכה לאורך החוף.', "She ties the ribbon round her wrist, above his ring. The port on the leaf lies a day's walk down the coast.")],
      ]);
      if (AR.cyl) AR.cyl.visible = false;
      C.flag('hound_core', 1); C.flag('port_route', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('באותו לילה, רחוק על הים, פנס אחד נדלק על סיפון של ספינה שמחכה.', 'That night, far out on the water, a single lantern is lit on the deck of a ship that waits.'));
    });
  });
}

export default { n: 5, title: L('אפר על הסף', 'Ashes at the Door'), setup, stage, open, run };
