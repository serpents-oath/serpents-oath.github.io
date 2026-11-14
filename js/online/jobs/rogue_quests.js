// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 15.4 "q_job_rog_2..5", 15.7): the rogue's advancement quests
// and the trials of her ultimates, ONLINE ONLY (rogue.js adds them to jobquests.js's list before it installs; nothing in the
// campaign reads them). They use the step kinds the game has (visit, kill, use, chest, sneak; ext for what is run here):
//   q_job_rog_2  The Cattle of Apollo (40, Pylos, ~50 min): the cave by Pylos · 20 werewolves by night · open the 3 pens · back
//   q_job_rog_3  The Heart of the Labyrinth (80): Agamede · the chest with Ariadne's golden thread · sneak into the heart past the
//                minotaur-kin · assassinate the matriarch before she calls for help (seen: 12 s, then the step starts over) · back
//   q_job_rog_4  The Cap of Hades (150, at the Confluence of the Acheron): pay Charon an obol (100 drachmas) · the cap's chest
//                and its strong guards · run from Cerberus back to Charon's boat in 50 s (caught: back to the cave) · back
//   q_job_rog_5  The Hand of Hermes (200, Hephaistia): 60 bronze bulls by the forge (Roy 11.11: was 30) · sneak into Hephaestus' hall of keys ·
//                Argus of the hundred eyes (new, a boss: every blow shuts eyes; all shut, he sleeps 8 s and she is hidden
//                again; then they open one by one) · back
//   q_ult_rog_N  15.7: Autolycus sends her to one elite of an area at the ultimate's level, then back; after it Agamede sells
//                the ultimate (x1.5, rogue.js)
// Autolycus gives them all (jobplaces.js talkMaster asks g.jobExt.rogue.masterOptions) and the tier's quest gates the tier
// (tierGate): "the quests in front of these are the game's" (the server's job_advance does not check them).
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { ITEMS } from '../../weapons.js';
import { audio } from '../../audio.js';
import { makeCerberus, makeCharon } from '../../cast.js';
import { JQ, JQ_BY, SNEAKS } from '../jobquests.js';
import { R, ULT_OF } from './rogue_data.js';
import { longTrial } from './ult_long.js';

export const TIER_QUEST = { 2: 'q_job_rog_2', 3: 'q_job_rog_3', 4: 'q_job_rog_4', 5: 'q_job_rog_5' };
export const ULT_QUEST = { 2: 'q_ult_rog_2', 3: 'q_ult_rog_3', 4: 'q_ult_rog_4', 5: 'q_ult_rog_5' };
// the quests' bosses (the wiki's Bosses section, Roy 29.10): Argus rises at her own level + 2, a cyclops' body
export const ROG_BOSSES = [{ q: 'q_job_rog_5', type: 'cyclops', dl: 2, name: L('ארגוס בעל מאה העיניים', 'Argus of the Hundred Eyes') }];
const back = { k: 'ext', id: 'back', job: 'rogue', text: L('חזרי לאוטוליקוס במאורה', 'Go back to Autolycus in his den') };
const Q = (o) => ({ ext: true, giver: { place: 'den', role: 'autolycus' }, noReturn: true, jobs: true, rogue: true, ...o });
export const QUESTS = [
  Q({ id: 'q_job_rog_2', lvl: 40, expMul: .8, tier: 2, title: L('הבקר של אפולו', 'The Cattle of Apollo'),
    offer: L('"אבא שלי עשה את זה ביום שנולד. את בת כמה?" הרמס התינוק גנב את הבקר של אפולו והחביא אותו במערה ליד פילוס. מישהו שם עליו שומרים מאז.', '"My father did this the day he was born. How old are you?" The infant Hermes stole the cattle of Apollo and hid them in a cave near Pylos. Someone has set guards on them since.'),
    steps: [
      { k: 'visit', at: 'pylos', r0: 70, r1: 160, msg: L('פתח מערה, ומבפנים נשמעת געייה.', 'A cave mouth, and lowing from inside.'), text: L('מצאי את המערה ליד פילוס', 'Find the cave near Pylos') },
      { k: 'kill', type: ['lycan'], n: 20, at: 'pylos', r: 600, night: true, text: L('הביסי 20 זאבי־אדם, השומרים, בלילה סביב פילוס', 'Defeat 20 werewolves, the guards, at night round Pylos') },
      { k: 'use', at: 'pylos', r0: 70, r1: 170, pen: true, label: L('לפתוח את הדיר', 'Open the pen'), msg: L('הבריח זז. פרה לבנה עם קרני זהב מציצה החוצה.', 'The bolt slides. A white cow with golden horns peers out.'), text: L('פתחי את הדיר הראשון, ליד המערה שליד פילוס', 'Open the first pen, by the cave near Pylos') },
      { k: 'use', at: 'pylos', r0: 70, r1: 170, pen: true, label: L('לפתוח את הדיר', 'Open the pen'), msg: L('עוד דיר. הבקר של אפולו הולך אחרייך כמו כלב.', "Another pen. Apollo's cattle follow you like dogs."), text: L('פתחי את הדיר השני, ליד המערה שליד פילוס', 'Open the second pen, by the cave near Pylos') },
      { k: 'use', at: 'pylos', r0: 70, r1: 170, pen: true, label: L('לפתוח את הדיר', 'Open the pen'), msg: L('הדיר האחרון. אפולו עוד יחפש אותם הרבה זמן.', 'The last pen. Apollo will be looking for them a long while.'), text: L('פתחי את הדיר השלישי, ליד המערה שליד פילוס', 'Open the third pen, by the cave near Pylos') },
      back,
    ],
    reward: { items: [['potion_hp', 4], ['potion_mp', 3], ['drachma', 800]] } }),
  Q({ id: 'q_job_rog_3', lvl: 80, expMul: .8, tier: 3, title: L('הלב של המבוך', 'The Heart of the Labyrinth'),
    offer: L('"במבוך של כרתים יש לב, ובלב יש מי שמגדלת בני מינוטאור. אגמדה יודעת עליה דבר או שניים."', '"The Labyrinth of Crete has a heart, and in the heart one who raises the minotaur-kin. Agamede knows a thing or two about her."'),
    steps: [
      { k: 'ext', id: 'agamede', text: L('דברי עם אגמדה במאורה', 'Talk to Agamede in the den') },
      { k: 'chest', at: 'labyrinth', r0: 60, r1: 140, guards: [{ type: 'minotaurKin', n: 2 }], items: [['ariadne_thread', 1]], text: L('מצאי את התיבה עם חוט הזהב של אריאדנה, ליד המבוך', "Find the chest with Ariadne's golden thread, by the Labyrinth") },
      { k: 'sneak', id: 'heart', at: 'labyrinth', r0: 0, r1: 22, toward: 'knossos', startD: 60, guards: 4, guardType: 'minotaurKin', guardName: L('בן מינוטאור', 'Minotaur-kin'), guardSeen: L('בן מינוטאור הריח אותך! חזרי לנקודת ההתחלה.', 'A minotaur-kin smelled you! Back to the starting point.'), guardDone: L('הגעת ללב המבוך בלי שאף אחד מהם הריח אותך.', 'You reached the heart of the Labyrinth without one of them smelling you.'), text: L('התגנבי אל לב המבוך בלי שיבחינו בך (החוט מוביל)', 'Sneak to the heart of the Labyrinth unseen (the thread leads)') },
      { k: 'ext', id: 'assassin', text: L('התנקשי באם בני המינוטאור בלב המבוך בכרתים לפני שהיא מזעיקה עזרה', 'Assassinate the mother of the minotaur-kin in the heart of the Labyrinth, on Crete, before she calls for help') },
      back,
    ],
    reward: { items: [['potion_hp', 5], ['potion_mp', 4], ['drachma', 2000]] } }),
  Q({ id: 'q_job_rog_4', lvl: 150, expMul: .8, tier: 4, title: L('הכובע של האדס', 'The Cap of Hades'),
    offer: L('"יש כובע שמי שחובש אותו לא נראה. הוא שייך להאדס. כמובן." הכובע מוחבא ליד מפגש הנהרות של האכרון, וכרון לוקח מטבע ממי שעובר.', '"There is a cap that makes whoever wears it unseen. It belongs to Hades. Of course." It is hidden by the Confluence of the Acheron, and Charon takes a coin from anyone who passes.'),
    steps: [
      { k: 'ext', id: 'charon', at: 'acheron', r0: 20, r1: 60, text: L('שלמי לכרון מטבע ליד האכרון (100 דרכמות)', 'Pay Charon a coin by the Acheron (100 drachmas)') },
      { k: 'chest', at: 'acheron', r0: 80, r1: 160, guards: [{ type: 'shade', n: 3 }, { type: 'keres', n: 2, elite: true }], items: [['hades_cap', 1]], text: L('קחי את הכובע של האדס מהתיבה, ומשומריה החזקים', 'Take the Cap of Hades from its chest, and from its strong guards') },
      { k: 'ext', id: 'flee', text: L('ברחי מקרברוס בחזרה לסירה של כרון ליד האכרון לפני שהוא תופס אותך', "Run from Cerberus back to Charon's boat by the Acheron before he catches you") },
      { ...back, text: L('חזרי למאורה: הדו־קרב האחרון מחכה לך', 'Go back to the den: the last duel waits for you', 'Vuelve a la guarida: te espera el último duelo') }, // (the duel: masterboss.js)
    ],
    reward: { items: [['potion_hp', 6], ['potion_mp', 5], ['drachma', 5000]] } }),
  Q({ id: 'q_job_rog_5', lvl: 200, expMul: .8, tier: 5, title: L('היד של הרמס', 'The Hand of Hermes'),
    offer: L('"השוד הגדול: אצל האלים עצמם." בהפייסטיה, באי של הנפח, יש אולם מפתחות. ארגוס בעל מאה העיניים שומר עליו, וכל עין שלו ערה.', '"The great heist: from the gods themselves." At Hephaistia, on the smith\'s island, there is a hall of keys. Argus of the hundred eyes guards it, and every eye of his is awake.'),
    steps: [
      { k: 'kill', type: ['khalkotauros'], n: 60, at: 'hephaistia', r: 600, text: L('הביסי 60 שוורי ארד ליד הכבשן של הפייסטיה', 'Defeat 60 bronze bulls by the forge of Hephaistia') },
      { k: 'sneak', id: 'keys', at: 'hephaistia', r0: 90, r1: 150, toward: 'hephaistia', startD: 60, guards: 4, guardType: 'khalkotauros', guardName: L('שור ארד', 'Bronze Bull'), guardSeen: L('שור ארד שמע אותך! חזרי לנקודת ההתחלה.', 'A bronze bull heard you! Back to the starting point.'), guardDone: L('הגעת לאולם המפתחות בלי שאף שור שמע.', 'You reached the hall of keys without a bull hearing you.'), text: L('התגנבי אל אולם המפתחות של הפייסטוס', "Sneak into Hephaestus' hall of keys") },
      { k: 'ext', id: 'argus', text: L('הביסי את ארגוס בעל מאה העיניים באולם המפתחות בהפייסטיה: כל מכה עוצמת עיניים, וכשכולן עצומות הוא נרדם', 'Defeat Argus of the hundred eyes in the hall of keys at Hephaistia: every blow shuts eyes, and with all of them shut he sleeps') },
      back,
    ],
    reward: { items: [['potion_hp', 8], ['potion_mp', 6], ['drachma', 12000]] } }),
  // 15.7: the ultimates' trials (an elite of an area at the ultimate's level, then back)
  ...[[2, 'olympia', 'lion', L('אריה הגבעות', 'Lion of the Hills')], [3, 'knossos', 'minotaurKin', L('הבכור של בני המינוטאור', 'Eldest of the Minotaur-kin')], [4, 'acheron', 'keres', L('הקר של האכרון', 'Ker of the Acheron')], [5, 'olympus', 'cyclops', L('הקיקלופ של האולימפוס', 'Cyclops of Olympus')]].map(([tr, at, type, name]) => {
    const u = ULT_OF[tr], lv = R[u].lvl;
    return Q({ id: ULT_QUEST[tr], lvl: lv, expMul: .5, ult: tr, title: L(`ניסיון האולטימייט: ${name.he}`, `The Ultimate's Trial: ${name.en}`),
      offer: L(`"רוצה את ${'{u}'}? תביאי לי הוכחה." עילית אחת, ${name.he}, ליד ${'{p}'}.`, `"You want {u}? Bring me proof." One elite, the ${name.en}, near {p}.`),
      steps: [{ k: 'ext', id: 'elite', at, r0: 60, r1: 150, type, lv, name, text: L(`הביסי את ${name.he} (עילית, רמה ${lv})`, `Defeat the ${name.en} (an elite, level ${lv})`) }, back],
      reward: { items: [['potion_hp', 3], ['potion_mp', 3]] } });
  }),
];
// the skill economy (Roy 30.10): each ultimate's trial ~2 h (ult_long.js; steps[0] stays the elite, which this module reads)
for (const q of QUESTS) if (/^q_ult_rog_\d$/.test(q.id)) longTrial(q, { job: 'rogue', tier: +q.id.slice(-1) });
const BY = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

// the quests' own items
function addItems() {
  const reg = (id, o) => { ITEMS[id] ||= { id, kind: 'quest', stack: true, ...o }; };
  reg('ariadne_thread', { color: '#ffd24a', name: L('חוט הזהב של אריאדנה', "Ariadne's Golden Thread", 'El hilo de oro de Ariadna'), desc: L('סליל של חוט זהב. מי שמחזיקה בו לא הולכת לאיבוד במבוך.', 'A spool of golden thread. Whoever holds it is never lost in the Labyrinth.', 'Un carrete de hilo de oro. Quien lo lleva nunca se pierde en el Laberinto.') });
  reg('hades_cap', { color: '#3a3448', name: L('הכובע של האדס', 'The Cap of Hades', 'El casco de Hades'), desc: L('קסדת עור כהה. כשחובשים אותה, הצל שלך נעלם קודם.', 'A dark leather helm. When you put it on, your shadow goes first.', 'Un casco de cuero oscuro. Al ponértelo, tu sombra se va primero.') });
}
// jobquests.js's lists: the quests, the sneaks it runs (rogue.js calls this before jobplaces.js installs jobquests.js)
let added = false;
export function addRogueQuests() {
  if (added) return; added = true; addItems();
  for (const q of QUESTS) { if (JQ_BY[q.id]) continue; for (const s of q.steps) if (s.k === 'ext' && s.id === 'elite') s.text = s.text; JQ.push(q); JQ_BY[q.id] = q; }
  for (const [id, sid] of [['q_job_rog_3', 'heart'], ['q_job_rog_5', 'keys']]) if (!SNEAKS.some(([a, b]) => a === id && b === sid)) SNEAKS.push([id, sid]);
}

// ------------------------------------------------------------------------------------------- install
export function installRogueQuests(g, { ui = null, RS } = {}) {
  const Qs = () => g.quests, act = (id) => !!Qs()?.act?.[id], stepOf = (id) => Qs()?.extStep(id), done = (id) => !!Qs()?.done?.has(id);
  const toast = (x, ms = 4500) => ui?.toast?.(t(x), ms);
  const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
  const alive = (e) => !!e && !e.dead;
  const J = () => g.jobs, H = () => g.hero;
  const spotOf = (id, i) => { const q = BY[id], s = q?.steps[i]; return q && s ? Qs()?.spotFor(q, s) : null; };
  const placeOf = (id) => { const p = T.PLACES[id]; return p ? { x: p.x, z: p.z } : null; };
  const fill = (x, u, p) => L(x.he.replace('{u}', u.he).replace('{p}', p.he), x.en.replace('{u}', u.en).replace('{p}', p.en));

  // ---- where each of our ext steps is (the arrow, the map)
  const where = (q, s) => {
    const cx = g.jobPlaces?.ctx;
    if (s.id === 'agamede') return cx?.npcPos('agamede') || cx?.hall('rogue') || null;
    if (s.id === 'back') return cx?.npcPos('autolycus') || cx?.hall('rogue') || null;
    if (s.id === 'charon' || s.id === 'elite') return Qs().spotFor(q, s);
    if (s.id === 'flee') return spotOf('q_job_rog_4', 0);
    if (s.id === 'assassin') return spotOf('q_job_rog_3', 2);
    if (s.id === 'argus') return spotOf('q_job_rog_5', 1);
    return null;
  };
  const hookExt = (Q0) => { for (const q of QUESTS) { const f = Q0.ext[q.id]; if (f?._rog) continue; const w = (s) => where(q, s) || (f ? f(s) : null); w._rog = true; Q0.ext[q.id] = w; } };

  // ---- the pens by Pylos (q_job_rog_2): a fence ring, a gate, two of Apollo's white cattle; the gate swings open once it is done
  const pens = new Map();
  function makePen(at) {
    const root = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: '#7a5a3a' }), hide = new THREE.MeshLambertMaterial({ color: '#f2eee4' }), gold = new THREE.MeshLambertMaterial({ color: '#e5b43a', emissive: '#4a3a10' });
    const gy = g.world.ground(at.x, at.z); root.position.set(at.x, gy, at.z);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; if (i === 0) continue; const post = new THREE.Mesh(new THREE.BoxGeometry(.14, 1.2, .14), wood); post.position.set(Math.sin(a) * 3.2, .6, Math.cos(a) * 3.2); root.add(post); const rail = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, 1.45), wood); rail.position.set(Math.sin(a + .224) * 3.1, .85, Math.cos(a + .224) * 3.1); rail.rotation.y = a + .224 + Math.PI / 2; root.add(rail); }
    const gate = new THREE.Group(); gate.position.set(Math.sin(-.224) * 3.2, 0, Math.cos(-.224) * 3.2); root.add(gate);
    for (const y of [.35, .8]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, .1, .08), wood); b.position.set(.7, y, 0); gate.add(b); }
    const cows = [];
    for (let i = 0; i < 2; i++) { const cow = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(.7, .6, 1.3), hide); body.position.y = .75; cow.add(body); const head = new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .45), hide); head.position.set(0, 1, .8); cow.add(head); for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.BoxGeometry(.06, .3, .06), gold); h.position.set(sx * .18, 1.3, .8); h.rotation.z = -sx * .4; cow.add(h); } for (const [x, z] of [[-.22, -.45], [.22, -.45], [-.22, .45], [.22, .45]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.14, .45, .14), hide); l.position.set(x, .22, z); cow.add(l); } cow.position.set(i ? 1 : -1, 0, i ? -.6 : .5); cow.rotation.y = i * 2.4 + .3; root.add(cow); cows.push(cow); }
    g.scene.add(root);
    // the fence blocks walking: one box per rail section, the gate's own until it opens
    const col = g.world.collide, wall = (a0, a1) => {
      const x0 = at.x + Math.sin(a0) * 3.2, z0 = at.z + Math.cos(a0) * 3.2, x1 = at.x + Math.sin(a1) * 3.2, z1 = at.z + Math.cos(a1) * 3.2;
      return col?.add({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.hypot(x1 - x0, z1 - z0) / 2 + .07, hd: .08, rot: Math.atan2(z1 - z0, x1 - x0), fence: true });
    }, step = Math.PI * 2 / 14, cols = [];
    for (let i = 1; i < 14; i++) { const c = wall(i * step, (i + 1) * step); if (c) cols.push(c); }
    const gateCol = wall(0, step);
    return { root, gate, cows, open: 0, cols, gateCol };
  }
  const dropPen = (P) => {
    P.root.removeFromParent();
    const col = g.world.collide;
    if (col) { for (const c of P.cols || []) col.remove(c); if (P.gateCol) col.remove(P.gateCol); P.cols = []; P.gateCol = null; }
  };
  function tickPens(p, dt) {
    const q = BY.q_job_rog_2, st = Qs().act[q.id];
    if (!st) { for (const P of pens.values()) dropPen(P); pens.clear(); return; }
    q.steps.forEach((s, i) => {
      if (!s.pen) return; const at = Qs().spotFor(q, s); if (!at) return;
      const near = Math.hypot(p.x - at.x, p.z - at.z) < 220;
      let P = pens.get(i); if (!P && near) { P = makePen(at); pens.set(i, P); }
      if (!P) return;
      if (st.s > i && P.gateCol) { g.world.collide?.remove(P.gateCol); P.gateCol = null; }
      if (st.s > i && P.open < 1) { P.open = Math.min(1, P.open + dt * .8); P.gate.rotation.y = -P.open * 1.6; P.cows.forEach((c, k) => { c.position.z += dt * 1.4 * (k ? -1 : 1) * .3; c.position.x += dt * .8; }); }
    });
  }

  // ---- Charon at the Acheron (q_job_rog_4): he stands by the water while the quest is on; an obol for passing
  let charon = null;
  function tickCharon(p) {
    const on = act('q_job_rog_4') && ['charon', 'flee', 'back'].includes(stepOf('q_job_rog_4')) || stepOf('q_job_rog_4') === null && act('q_job_rog_4');
    const at = spotOf('q_job_rog_4', 0);
    if (!on || !at || Math.hypot(p.x - at.x, p.z - at.z) > 220) { if (charon) { charon.root.removeFromParent(); g.removeInteract?.(charon.it); charon = null; } return; }
    if (charon) return;
    const r = makeCharon(); r.root.position.set(at.x, g.world.ground(at.x, at.z), at.z); r.root.rotation.y = Math.atan2(p.x - at.x, p.z - at.z); g.scene.add(r.root);
    const lamp = new THREE.PointLight('#9fd08a', 2.2, 10); lamp.position.set(at.x + .5, g.world.ground(at.x, at.z) + 2.2, at.z); g.scene.add(lamp); r.root.userData.lamp = lamp;
    charon = { root: r.root, at };
    charon.it = g.addInteract?.({ pos: { x: at.x, z: at.z }, r: 3, h: 2.6, kind: 'social', label: () => t(L('לדבר עם כרון', 'Talk to Charon')), cond: () => stepOf('q_job_rog_4') === 'charon' && !g.cutscene, onUse: () => payCharon() });
  }
  async function payCharon() {
    const S = g.S, Hh = H(); if (!S || !Hh) return;
    if (Hh.count('drachma') < 100) { await S.talk([['', L('כרון מושיט יד אפורה ומחכה. צריך מטבע: 100 דרכמות.', 'Charon holds out a grey hand and waits. You need a coin: 100 drachmas.')]]); return; }
    Hh.takeItem('drachma', 100); sfx('pickup', { vol: .7 });
    await S.talk([['', L('כרון סוגר את האצבעות על המטבע. "הכובע בצד השני של המים. הכלב ישן. בינתיים."', 'Charon closes his fingers over the coin. "The cap is across the water. The dog sleeps. For now."')]]);
    Qs().advanceExt('q_job_rog_4', 'charon');
  }
  // ---- Cerberus (q_job_rog_4 'flee'): asleep by the cap's cave; awake, he runs her down; Charon's boat is safety
  let hound = null;
  function tickHound(p, dt) {
    const q = BY.q_job_rog_4, on = stepOf(q.id) === 'flee', den = on && spotOf(q.id, 1), goal = on && spotOf(q.id, 0); // (perf: a spot is only looked for on its step: one that is not found is searched for again every call, quests.js spotFor)
    if (!on || !den || !goal) { if (hound) { hound.rig.root.removeFromParent(); hound = null; } return; }
    if (!hound) { const rig = makeCerberus(); rig.root.scale.setScalar(1.6); g.scene.add(rig.root); hound = { rig, mode: 'wait', x: den.x + 4, z: den.z + 4, t: 0, f: 0 }; }
    const P = g.player, run = (P.speed || 6) * (P.speedK || 1), sp = run * .92, pos = hound.rig.root.position; // (combat57: online she no longer sprints, so the hound is a touch slower than her WALK, as it was slower than her run)
    if (hound.mode === 'wait') {
      if (Math.hypot(p.x - den.x, p.z - den.z) < 14) { hound.mode = 'run'; hound.t = 50; toast(L('קרברוס התעורר! רוצי לסירה של כרון!', "Cerberus wakes! Run to Charon's boat!"), 4500); sfx('boss_roar', { vol: .9 }); g.shake?.(.4); }
    } else {
      hound.t -= dt; const dx = p.x - hound.x, dz = p.z - hound.z, d = Math.hypot(dx, dz) || 1;
      if (d > 1.6) { const s = Math.min(d - 1.4, sp * dt); hound.x += dx / d * s; hound.z += dz / d * s; hound.f = Math.atan2(dx, dz); }
      if (Math.hypot(p.x - goal.x, p.z - goal.z) < 9) { toast(L('עלית לסירה. קרברוס נובח מהגדה, ונשאר שם.', 'You are in the boat. Cerberus barks from the bank, and stays there.'), 5000); sfx('quest_done'); Qs().advanceExt(q.id, 'flee'); return; }
      const caught = d < 2.4 && !P.dead, late = hound.t <= 0;
      if (caught || late) {
        if (caught) { const mx = H()?.maxHp || P.maxHp || 100; P.damage?.(mx * .15, { x: hound.x, y: P.pos.y, z: hound.z }, { heavy: true, pierce: true }); }
        toast(caught ? L('קרברוס תפס אותך! חזרי למערה ונסי שוב.', 'Cerberus caught you! Go back to the cave and try again.') : L('הזמן עבר: קרברוס חוזר למערה. נסי שוב.', 'Time is up: Cerberus goes back to the cave. Try again.'), 5000);
        hound.mode = 'wait'; hound.x = den.x + 4; hound.z = den.z + 4; sfx('bell');
      } else if (Math.ceil(hound.t) % 10 === 0 && Math.ceil(hound.t) !== hound.said) { hound.said = Math.ceil(hound.t); toast(L(`${hound.said} שניות`, `${hound.said} seconds`), 1500); }
    }
    pos.set(hound.x, g.world.ground(hound.x, hound.z) + (hound.mode === 'run' ? Math.abs(Math.sin((g.time || 0) * 12)) * .25 : 0), hound.z); hound.rig.root.rotation.y = hound.f;
    if (hound.mode === 'run' && Math.random() < .3) g.fx?.spawn?.(new THREE.Vector3(hound.x, pos.y + .4, hound.z), 2, { colors: ['#ff6a2a', '#2a2026', '#ffb04a'], speed: 1.4, life: .5, gravity: -1, size: .14 });
  }
  // ---- the matriarch of the minotaur-kin (q_job_rog_3 'assassin'): seen, she has 12 s before help comes
  let mother = null;
  function tickMother(p, dt) {
    const on = stepOf('q_job_rog_3') === 'assassin', at = on && spotOf('q_job_rog_3', 2);
    if (!on || !at) { if (mother) { drop(mother.e); mother = null; } return; }
    if (mother?.wait > 0) { mother.wait -= dt; return; }
    if (!mother || (!alive(mother.e) && !mother.e?.dead)) {
      if (Math.hypot(p.x - at.x, p.z - at.z) > 60) return;
      const e = g.spawnEnemy?.('minotaurKin', at.x + 6, at.z + 6, { level: (H()?.level || 80) + 3, elite: true }); if (!e) return;
      e.maxHp = e.hp = Math.round(e.maxHp * 1.6); e.name = e.title = L('אם בני המינוטאור', 'Mother of the Minotaur-kin'); e.aggro = 9; e.lairGuard = true; e.rogQuest = true; mother = { e, alarm: -1, wait: 0 }; return;
    }
    const e = mother.e;
    if (e.dead) { toast(L('היא לא הספיקה לקרוא לאף אחד. הלב של המבוך שקט.', 'She never got to call anyone. The heart of the Labyrinth is quiet.'), 5000); sfx('quest_done'); mother = null; Qs().advanceExt('q_job_rog_3', 'assassin'); return; }
    if (mother.alarm < 0 && ['chase', 'windup', 'attack'].includes(e.state)) { mother.alarm = 12; toast(L('היא ראתה אותך ושואגת לעזרה! 12 שניות!', 'She has seen you and roars for help! 12 seconds!'), 3500); sfx('boss_roar', { vol: .7 }); }
    if (mother.alarm >= 0) {
      mother.alarm -= dt;
      if (mother.alarm <= 0) { drop(e); mother = { e: null, alarm: -1, wait: 8 }; toast(L('העזרה הגיעה והיא נעלמה במבוך. התרחקי, חזרי, ונסי שוב.', 'Help came and she vanished into the maze. Step away, come back, and try again.'), 5500); sfx('bell'); }
    }
  }
  // ---- Argus of the hundred eyes (q_job_rog_5 'argus'): a cyclops-kin giant scattered with eyes; a blow shuts two of them;
  // all shut: he sleeps 8 s and she is hidden; then they open, four a second
  let argus = null;
  function makeEyes(e) {
    const grp = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: '#f4f0e0' }), pupil = new THREE.MeshBasicMaterial({ color: '#1a3a8a' }), lid = new THREE.MeshLambertMaterial({ color: '#8a6a52' }), eyes = [];
    const h = (e.T?.height || 3) / (e.rig.root.scale.y || 1);
    for (let i = 0; i < 24; i++) {
      const a = i * 2.39996, y = h * (.3 + (i * .618 % 1) * .6), r = .55 * (1 - Math.abs(y / h - .55) * .6);
      const eye = new THREE.Group(); eye.position.set(Math.sin(a) * r, y, Math.cos(a) * r); eye.rotation.y = a;
      const w = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), white); w.position.z = .02; eye.add(w);
      const pp = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), pupil); pp.position.z = .08; eye.add(pp);
      const l = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), lid); l.scale.set(1.05, .15, 1.05); l.position.z = .02; eye.add(l);
      grp.add(eye); eyes.push({ w, pp, l, open: true });
    }
    e.rig.root.add(grp);
    return eyes;
  }
  function tickArgus(p, dt) {
    const on = stepOf('q_job_rog_5') === 'argus', at = on && spotOf('q_job_rog_5', 1);
    if (!on || !at) { if (argus) { drop(argus.e); argus = null; } return; }
    if (!argus) {
      if (Math.hypot(p.x - at.x, p.z - at.z) > 60) return;
      const e = g.spawnEnemy?.('cyclops', at.x + 8, at.z + 8, { level: (H()?.level || 200) + 2, boss: true }); if (!e) return;
      e.boss = true; e.maxHp = e.hp = Math.round(e.maxHp * 2.2); e.name = e.title = ROG_BOSSES[0].name; e.rogQuest = true; e.aggro = 16;
      const eyes = makeEyes(e); argus = { e, eyes, sleep: 0, open: 0 };
      const dm = e.damage.bind(e);
      e.damage = (amt, from, o = {}) => { const r = dm(amt, from, o); if (r === true && !o.dot && argus?.sleep <= 0) shut(2); return r; };
      toast(L('ארגוס פוקח מאה עיניים. כל מכה עוצמת כמה מהן.', 'Argus opens a hundred eyes. Every blow shuts a few.'), 5000); sfx('boss_roar', { vol: 1 }); return;
    }
    const e = argus.e;
    if (e.dead) { toast(L('ארגוס נפל, כמו בימים של הרמס. אולם המפתחות שלך.', "Argus has fallen, as in Hermes' day. The hall of keys is yours."), 6000); sfx('quest_done'); argus = null; Qs().advanceExt('q_job_rog_5', 'argus'); return; }
    if (argus.sleep > 0) {
      argus.sleep -= dt; e.stunT = Math.max(e.stunT || 0, .3);
      if (Math.random() < .2) g.fx?.spawn?.(new THREE.Vector3(e.pos.x, e.pos.y + (e.T?.height || 3) + .4, e.pos.z), 1, { colors: ['#e8f0ff', '#a8b8f0'], speed: .4, gravity: -1, life: 1, size: .14 });
      if (argus.sleep <= 0) toast(L('ארגוס מתעורר. העיניים נפתחות אחת אחת.', 'Argus wakes. The eyes open one by one.'), 3000);
    } else { argus.open += dt * 4; while (argus.open >= 1) { argus.open -= 1; const x = argus.eyes.find((y) => !y.open); if (!x) break; x.open = true; x.l.scale.y = .15; x.pp.visible = true; } }
  }
  function shut(n) {
    const list = argus.eyes.filter((x) => x.open); for (let i = 0; i < n && list.length; i++) { const x = list.splice(Math.floor(Math.random() * list.length), 1)[0]; x.open = false; x.l.scale.y = 1; x.pp.visible = false; }
    if (!argus.eyes.some((x) => x.open)) { argus.sleep = 8; RS?.stealth?.(4); g.floatAt?.(argus.e.pos, L('נרדם', 'Asleep'), 'miss', (argus.e.T?.height || 3) + .5); toast(L('כל העיניים עצומות: ארגוס ישן, ואת שוב נסתרת.', 'Every eye is shut: Argus sleeps, and you are hidden again.'), 4000); sfx('magic', { vol: .8 }); }
  }
  // ---- the ultimates' trials: the elite stands at its spot while she is near
  const elites = {};
  function tickElites(p) {
    for (const [tr, id] of Object.entries(ULT_QUEST)) {
      const q = BY[id], s = q.steps[0], on = stepOf(id) === 'elite', at = on ? Qs().spotFor(q, s) : null; let E = elites[tr];
      if (!on || !at) { if (E) { drop(E); delete elites[tr]; } continue; }
      if (E?.dead) { delete elites[tr]; toast(L(`${s.name.he} הובס. חזרי לאוטוליקוס.`, `The ${s.name.en} is beaten. Go back to Autolycus.`), 4500); sfx('quest_done'); Qs().advanceExt(id, 'elite'); continue; }
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (!E && d < 70) { E = g.spawnEnemy?.(s.type, at.x, at.z, { level: s.lv, elite: true }); if (E) { E.name = s.name; E.rogQuest = true; E.lairGuard = true; elites[tr] = E; } }
      else if (E && d > 260) { drop(E); delete elites[tr]; }
    }
  }
  function drop(e) { if (!e || e.dead) return; e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }

  let acc = 0;
  g.updaters?.push({ fn: (dt) => {
    const Q0 = Qs(); if (!Q0 || !g.hero || g.state !== 'play') return;
    hookExt(Q0);
    acc += dt; const p = g.player?.pos; if (!p || g.world?.realm) return;
    tickHound(p, dt); tickArgus(p, dt); tickMother(p, dt);
    if (acc < .25) return; const step = acc; acc = 0;
    tickPens(p, step); tickCharon(p); tickElites(p);
  } });

  // ---- Autolycus (jobplaces.js talkMaster) and Agamede (People.talk)
  const ext = (g.jobExt ||= {}).rogue ||= {};
  ext.tierGate = (tier) => tier < 2 || done(TIER_QUEST[tier]);
  ext.masterOptions = ({ add, say, key }) => {
    const j = J(); if (!j || j.active !== 'rogue') return;
    const S = g.S, name = (q) => t(q.title);
    // back from a quest: it ends; the tier's quest takes her up at once when she is ready (or says what is missing)
    for (const q of QUESTS) if (stepOf(q.id) === 'back') add(L(`חזרתי: ${q.title.he}`, `I'm back: ${q.title.en}`), async () => (q.tier === 4 && !q.ult && g.masterBoss ? g.masterBoss.gate({ job: 'rogue' }, () => back(q)) : back(q))); // (job 4: the duel with him first, masterboss.js)
    async function back(q) {
      Qs().advanceExt(q.id, 'back');
      if (q.ult) { await say(L(`טוב. אגמדה תמכור לך את ${SKILLS_NAME(ULT_OF[q.ult]).he} עכשיו.`, `Good. Agamede will sell you ${SKILLS_NAME(ULT_OF[q.ult]).en} now.`)); return; }
      const nt = j.nextTier();
      if (nt?.tier === q.tier && nt.ready) { const r = await j.chiron.advance(null); if (r?.ok) { g.jobPlaces?.people?.dust?.(g.player.pos.x, g.player.pos.z, 50); await say(L('עלית בדרגה. אבא שלי היה גאה. ואז גונב לך משהו.', 'You have risen. My father would be proud. Then steal something from you.')); } }
      else if (nt?.tier === q.tier) await say(nt.primary > 0 ? L(`עשית את זה. עכשיו רמה ${nt.level} ו־${nt.primary} ${String(nt.stat).toUpperCase()}, ותעלי בדרגה.`, `You did it. Now level ${nt.level} and ${nt.primary} ${String(nt.stat).toUpperCase()}, and you rise.`) : L(`עשית את זה. עכשיו רמה ${nt.level}, ותעלי בדרגה.`, `You did it. Now level ${nt.level}, and you rise.`));
    }
    // the tier's quest
    const nt = j.nextTier(), tq = nt && TIER_QUEST[nt.tier];
    if (tq && !done(tq)) {
      const q = BY[tq];
      if (act(tq) && stepOf(tq) !== 'back') add(L(`על המשימה: ${q.title.he}`, `About the task: ${q.title.en}`), async () => { await say(q.offer); Qs().track(tq); Qs().refreshMarks(); });
      else if (!act(tq)) add(L(`המשימה של עבודה ${nt.tier}: ${q.title.he}`, `The task of job ${nt.tier}: ${q.title.en}`), async () => {
        if ((H()?.level || 1) < q.lvl) { await say(L(`עוד מוקדם. חזרי אליי ברמה ${q.lvl}.`, `It is too early. Come back to me at level ${q.lvl}.`)); return; }
        await say(q.offer); Qs().begin(tq, t(L('אוטוליקוס', 'Autolycus'))); Qs().track(tq); Qs().refreshMarks();
      });
    }
    // the ultimates' trials (15.7): every tier she holds whose ultimate's level she has
    for (const [tr, id] of Object.entries(ULT_QUEST)) {
      if (+tr > (j.tier || 1) || done(id) || act(id) || (H()?.level || 1) < BY[id].lvl) continue;
      const u = SKILLS_NAME(ULT_OF[tr]), q = BY[id], s = q.steps[0], p = T.PLACES[s.at]?.name || L(s.at, s.at);
      add(L(`ניסיון האולטימייט: ${u.he}`, `The ultimate's trial: ${u.en}`), async () => { await say(fill(q.offer, u, p)); Qs().begin(id, t(L('אוטוליקוס', 'Autolycus'))); Qs().track(id); Qs().refreshMarks(); });
    }
    void S; void key; void name;
  };
  ext.talk = async (p) => {
    if (p.key !== 'agamede' || stepOf('q_job_rog_3') !== 'agamede') return false;
    await g.S.talk([[p.key, L('"אם בני המינוטאור? היא לא מינוטאור. היא מה שנשאר אחרי שהוא מת: רעב, וקרניים."', '"The mother of the minotaur-kin? She is no minotaur. She is what was left after he died: hunger, and horns."')],
      [p.key, L('"קחי את חוט הזהב של אריאדנה מהתיבה ליד המבוך. בלי החוט, את לא יוצאת משם. ואם היא רואה אותך: יש לך כמה שניות לפני שכל הצאצאים שלה באים."', '"Take Ariadne\'s golden thread from the chest by the Labyrinth. Without it you do not come out. And if she sees you, you have seconds before all her brood arrive."')]]);
    Qs().advanceExt('q_job_rog_3', 'agamede'); return true;
  };
  return { QUESTS, BY, TIER_QUEST, ULT_QUEST, state: () => ({ hound: hound && { mode: hound.mode, t: hound.t, x: hound.x, z: hound.z }, mother: mother && { alarm: mother.alarm, wait: mother.wait, e: !!mother.e && !mother.e.dead }, argus: argus && { sleep: argus.sleep, open: argus.eyes.filter((x) => x.open).length, e: argus.e }, elites: Object.keys(elites), pens: pens.size, charon: !!charon }), shut: (n) => argus && shut(n), hound: () => hound };
}
import { SKILLS } from '../../weapons.js';
const SKILLS_NAME = (id) => SKILLS[id]?.name || L(id, id);
