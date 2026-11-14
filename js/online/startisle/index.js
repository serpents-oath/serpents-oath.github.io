// BETA ONLINE: Prote, the starting island (Roy 05.11, /mnt/project-files/serpents-oath/starting-island-brief.md). ONLINE ONLY:
// main.js installs it in startGame, beside the job halls (online/jobplaces.js), before the places are laid out and before the
// land streams in. Every newly created online character wakes here; characters that already have a place keep it.
//   the land     the island itself is in the one world (terrain.js BLOBS.prote, the 'isle' biome); js/startisle.js has its
//                sites, pier, spawn and roads. Here: the roads (terrain.js addRoad), the places (T.PLACES, hidden from the
//                mainland's world map; on the island the map shows the island alone, Roy 07.11: maps.js), the Circle of the
//                Masters (Roy 09.11: the Sanctuary of the Four Paths, its plaza raised on the land itself: a second flat) and
//                the old watch-post (build.js), the moored boat
//   the village  the starting hamlet, laid out by poi.js planHamlets on the island instead of beside Elaia (hamletSpots: the
//                same plan, the statue, Elder Kleon's tutorial), and Skala, the harbour hamlet (build.js planSkala)
//   the people   the four masters (copies of the halls' masters: jobcast.js PEOPLE; Roy 07.11: one a profession, Circe for the
//                mage), each with the path's trailer
//                (js/jobtrailer.js, Roy 07.11); Phaedra (Skala), Lykon (on the road to the old tower), Nausithous the boatman
//                (the landing below the watch-post, the island's far end: Roy 10.11, route79, one way across, never back)
//   the quests   content.js: three lines from level 1 to the level-9 letter for Chiron; their `ext` steps run here
//   the monsters 1-6 only: online/levels.js (the island's own levels), online/bestiary.js (the Fields of Elaia's species, none
//                above 6), and the guard on g.spawnEnemy below (whatever spawns here: a pack leader, a quest's quarry)
//   the guide    guide.js: what to do and why at every step, the gold marks over the people, advice by her level
//   leaving      the boat (voyage.js): once, to Elaia's quay; the server's half in
//                server/supabase/migrations/20261123120000_starting_island.sql
// THE SWITCH: js/startisle.js START_ISLE_ON (false, or ?oldstart=1: the old start beside Elaia, nothing built here).
import * as THREE from '../../three.module.min.js';
import * as T from '../../terrain.js';
import { t, NAMES, UI } from '../../i18n.js';
import { animateRig } from '../../models.js';
import { makeTrader, makeGuard, makeFisherman, makeScholar } from '../../cast.js';
import { addQuests } from '../../quests.js';
import { ETYPES } from '../../entities.js';
import { audio } from '../../audio.js';
import { ISLE, startIsleOn, onIsle, isleCentre, isleLevelAt, siteOf, pierOf, boatPier, spawnOf, arrivalOf, roadsOf } from '../../startisle.js';
import { PEOPLE } from '../jobcast.js';
import { NAMES_SI, FOLK, MASTERS, MASTER_TELL, TX, SAY, islandQuests, CHAIN, GIVER } from './content.js';
import { talkRiddler, QUIZ_ID } from './riddler.js';
import { CIRCLE, daisSpot, buildCircle, buildRuins, buildBoat, planSkala } from './build.js';
import { sail, voyageBusy, VOYAGE, EARLY_FARE } from './voyage.js';
import { installGuide } from './guide.js';

const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };
// the island's own species (online/bestiary.js 'elaia' band) by level: what a spawn above the island's top level becomes
export const ISLE_SPECIES = ['obFieldRat', 'obGrainBeetle', 'obHenThief', 'obOliveCrow', 'obGoose', 'obBilly', 'obOliveBoar'];
export const SAFE = { village: 27, skala: 30, circle: CIRCLE.safe };

export function installStartIsle(g, { ui } = {}) {
  if (g.startIsle) return g.startIsle;
  const on = startIsleOn();
  const here = () => { const p = g.player?.pos; return !!p && !g.world?.realm && onIsle(p.x, p.z); };
  const SI = g.startIsle = { on, here, spawn: spawnOf, hamletSpots: () => [], kleonEnd: TX.kleonEnd };
  // Roy 07.11: ?trailer=1&job=<warrior|archer|rogue|mage> plays one master's trailer on its own (tests/jobtrailer.mjs, the previews)
  try { const q = new URLSearchParams(location.search); if (q.get('trailer') === '1') import('../../jobtrailer.js').then((M) => M.autoPlay(g, q.get('job'))).catch((e) => console.warn('[jobtrailer]', e)); } catch { /* no location */ }
  if (!on) return SI;
  const W = g.world, F = () => (g.flags.si ||= {}), Fr = () => g.flags.si || {}; // Fr: read without creating (an old save stays as it was)
  const C = isleCentre(), V = siteOf('village'), M = siteOf('masters'), K = siteOf('skala'), RU = siteOf('ruins'), P = pierOf(), BP = boatPier(), sp = spawnOf();

  // ---- the roads (before the land streams; poi.js planHamlets leaves roads marked isle alone)
  for (const pts of roadsOf()) { try { T.addRoad(pts, { isle: true }); } catch (e) { console.warn('[startisle] road', e); } }
  // ---- the places: the island, the village, Skala, the Circle, the watch-post (discovered as she comes; never on the mainland's
  // world map; the island's own map shows them: maps.js isleMarkers, Roy 07.11)
  const place = (id, s, r, name, sub, mk = 'landmark') => { T.PLACES[id] ||= { id, u: s.x / T.HALF, v: s.z / T.HALF, x: s.x, z: s.z, kind: 'isle', r, name, sub, mk, isle: true }; };
  place(ISLE.id, C, 380, NAMES_SI.prote, NAMES_SI.proteSub);
  place('si_village', V, 30, NAMES_SI.village, NAMES_SI.villageSub, 'village');
  place('si_skala', K, 40, NAMES_SI.skala, NAMES_SI.skalaSub);
  place('si_circle', M, CIRCLE.r + 4, NAMES_SI.circle, NAMES_SI.circleSub);
  place('si_ruins', RU, 30, NAMES_SI.ruins, NAMES_SI.ruinsSub);
  // ---- the Circle of the Masters and the watch-post: flat ground, kept clear of the hamlets' lots and of trees
  const circle = { x: M.x, z: M.z, y: Math.max(1.6, T.heightAt(M.x, M.z)), ry: Math.atan2(sp.x - M.x, sp.z - M.z) };
  T.addFlat(circle.x, circle.z, CIRCLE.pad, 16, circle.y); T.addFlat(circle.x, circle.z, CIRCLE.base, CIRCLE.ramp, circle.y + CIRCLE.rise); W.chunks.reserve(circle.x, circle.z, CIRCLE.clear); g.claims.push({ x: circle.x, z: circle.z, r: CIRCLE.clear + 6 });
  const ruins = { x: RU.x, z: RU.z, y: Math.max(1.4, T.heightAt(RU.x, RU.z)) };
  T.addFlat(ruins.x, ruins.z, 8, 10, ruins.y); W.chunks.reserve(ruins.x, ruins.z, 12); g.claims.push({ x: ruins.x, z: ruins.z, r: 16 });
  g.claims.push({ x: P.shore.x, z: P.shore.z, r: 5 }); // (the pier's foot: no house on it)
  g.claims.push({ x: BP.shore.x, z: BP.shore.z, r: 6 }); W.chunks.reserve(BP.shore.x, BP.shore.z, 6); // (the landing's: route79)
  W.addFeature({ id: 'si_circle', x: circle.x, z: circle.z, r: 260, build: () => buildCircle(g, circle) });
  W.addFeature({ id: 'si_ruins', x: ruins.x, z: ruins.z, r: 240, build: () => buildRuins(g, ruins, { lit: () => !!Fr().fire }) });
  let boatF = null;
  W.addFeature({ id: 'si_boat', x: BP.moor.x, z: BP.moor.z, r: 220, build: () => (boatF = buildBoat(g)) });
  // ---- the hamlets: the starting village (the same plan as the old one beside Elaia) and Skala (its own)
  SI.hamletSpots = () => [{ x: V.x, z: V.z, start: true, isle: true }, { x: K.x, z: K.z, id: 'hamletSkala', isle: true, plan: planSkala }];
  UI.mk ||= {};

  // ---- the people
  const folk = new Folk(g, ui);
  for (const m of MASTERS) {
    const def = { ...PEOPLE[m.key], role: 'isle_master' }, s = daisSpot(circle, m.key);
    folk.add('si_' + m.key, def, s.x, s.z, s.ry, { yOff: .38, talk: (p) => talkMaster(p, m) });
  }
  const offset = (o, a, d, side = 0) => ({ x: o.x + Math.sin(a) * d + Math.cos(a) * side, z: o.z + Math.cos(a) * d - Math.sin(a) * side });
  const toPier = Math.atan2(P.shore.x - K.x, P.shore.z - K.z), dPier = Math.hypot(P.shore.x - K.x, P.shore.z - K.z);
  const ph = offset(K, toPier, Math.min(12, dPier * .35), 2.5), bm = offset(BP.shore, BP.a + Math.PI, 2.2, 1.6);
  // (route79: Lykon on the road to the old tower, facing the way she comes; was by the Circle, toward the eastern meadows)
  const ly = siteOf('lykon'), RD = siteOf('road');
  folk.add('si_phaedra', { ...FOLK.si_phaedra, make: () => makeTrader(17, '#3a7ab0') }, ph.x, ph.z, toPier + Math.PI, { talk: () => talkPhaedra() });
  folk.add('si_lykon', { ...FOLK.si_lykon, make: () => makeGuard(23, '#7a6a4a', 'attica') }, ly.x, ly.z, Math.atan2(RD.x - ly.x, RD.z - ly.z), { talk: () => talkLykon() });
  // (Roy 07.11: before the letter his label names the fare; with it, the free crossing as before)
  folk.add('si_boatman', { ...FOLK.si_boatman, make: () => makeFisherman() }, bm.x, bm.z, BP.a + Math.PI, { talk: () => talkBoatman(), label: () => (Q()?.extStep('q_si_letter') === 'boat' ? TX.boatLabel : !Fr().left && !act('q_si_letter') && !done('q_si_letter') ? TX.boatEarlyLabel(EARLY_FARE) : TX.talkTo(FOLK.si_boatman.n)) });
  // Kleoboulina the riddler, on the quay by Phaedra (q_si_quiz: riddler.js)
  const rd = offset(K, toPier, 9, -7);
  folk.add('si_riddler', { ...FOLK.si_riddler, make: () => makeScholar(33) }, rd.x, rd.z, toPier + Math.PI, { talk: () => talkRiddler({ g, S: S(), Q: Q(), F, begin }) });
  // the watch-fire (q_si_letter's first step)
  g.addInteract({ pos: { x: ruins.x, z: ruins.z }, r: 3.2, h: 2.4, kind: 'quest', label: () => t(TX.fireLabel), cond: () => Q()?.extStep('q_si_letter') === 'fire' && !g.cutscene,
    onUse: () => {
      if (Q()?.extStep('q_si_letter') !== 'fire') return;
      F().fire = 1; sfx('fire_boom', { vol: .6 }); sfx('discover');
      g.fx?.spawn?.(new THREE.Vector3(ruins.x, W.ground(ruins.x, ruins.z) + 1.6, ruins.z), 40, { colors: ['#ff7a2a', '#ffd06a', '#ffffff'], speed: 4, life: 1.3, gravity: -2, size: .25, spread: .8 });
      g.ui?.toast?.(t(TX.fireLit), 5000);
      Q().advanceExt('q_si_letter', 'fire');
    } });

  // ---- the quests (before g.quests is made); their ext steps: where they are (the arrow), filled in once the Quests exist
  addQuests(islandQuests());
  const Q = () => g.quests;
  const posOf = (key) => folk.posOf(key);
  const EXT = {
    q_si_masters: (s) => (s.id === 'masters' ? { x: circle.x, z: circle.z } : posOf('si_phaedra')),
    q_si_nets: () => posOf('si_phaedra'), q_si_crows: () => posOf('si_phaedra'),
    q_si_billy: () => posOf('si_lykon'), q_si_boars: () => posOf('si_lykon'), q_si_tusk: () => posOf('si_lykon'),
    q_si_letter: (s) => (s.id === 'fire' ? { x: ruins.x, z: ruins.z } : s.id === 'lykon' ? posOf('si_lykon') : s.id === 'boat' ? posOf('si_boatman')
      : g.jobPlaces?.people?.posOf?.('chiron') || (T.PLACES.elaia ? { x: T.PLACES.elaia.x, z: T.PLACES.elaia.z } : null)),
    [QUIZ_ID]: () => posOf('si_riddler'),
  };
  let wired = false;
  const wire = () => { if (wired || !Q()) return; wired = true; for (const [id, fn] of Object.entries(EXT)) Q().ext[id] = fn; };

  // ---- the people's talks
  const S = () => g.S;
  const lvl = () => g.hero?.level || 1;
  const step = (id) => Q()?.extStep(id);
  const act = (id) => !!Q()?.act?.[id], done = (id) => !!Q()?.done?.has?.(id);
  const QS = islandQuests(), offerLvl = (id) => { const q = QS.find((x) => x.id === id); return q?.takeLvl ?? Math.max(1, (q?.lvl ?? 1) - 1); }; // (a quest one level early; the letter at its own takeLvl, 8)
  const begin = (id, who) => { const ok = Q()?.begin(id, FOLK[who]?.n); if (ok) Q().track(id); return ok; };
  const met = () => (F().met ||= {});
  async function talkMaster(p, m) {
    const key = p.key, first = !met()[m.key], tell = MASTER_TELL[m.key];
    if (first) await S().talk(tell.map((l) => [key, l])); else await S().say(key, tell[tell.length - 1]);
    const c = await S().choose(key, TX.ask, [first || !met()[m.key + '_shown'] ? TX.watch : TX.again, TX.bye]);
    if (c === 0) {
      met()[m.key] = 1; // (seen: the path shown to her)
      // Roy 07.11: the path's trailer (js/jobtrailer.js: a real-time cinematic of 2-3 of the job's skills against monsters and a
      // boss, the job's name and its stat requirements), in place of the skill-by-skill stage (masterdemo.js)
      const D = await import('../../jobtrailer.js');
      await D.playJobTrailer(g, m.job);
      met()[m.key + '_shown'] = 1;
      await S().say(key, TX.masterBye);
    } else met()[m.key] = 1;
    const n = MASTERS.filter((x) => met()[x.key]).length;
    if (step('q_si_masters') === 'masters') {
      g.ui?.toast?.(t(TX.metN(n)), 3000);
      if (n >= MASTERS.length) { Q().advanceExt('q_si_masters', 'masters'); g.ui?.toast?.(t(TX.mastersAll), 6000); }
    }
  }
  // the next quest of a giver's line she may take now (null: none; a number: the level it waits for)
  const nextOf = (who) => { for (const id of CHAIN) if (GIVER[id] === who && !done(id) && !act(id)) { const prev = CHAIN[CHAIN.indexOf(id) - 1]; if (prev && !done(prev)) return null; return lvl() >= offerLvl(id) ? id : offerLvl(id); } return null; };
  const LINES = { q_si_nets: SAY.phaedra.nets, q_si_crows: SAY.phaedra.crows, q_si_billy: SAY.phaedra.billy, q_si_boars: SAY.lykon.boars, q_si_tusk: SAY.lykon.tusk, q_si_letter: SAY.lykon.letter };
  async function offerNext(who) {
    const n = nextOf(who);
    if (typeof n === 'number') { await S().say(who, (who === 'si_phaedra' ? SAY.phaedra : SAY.lykon).notYet(n)); return true; }
    if (!n) return false;
    await S().talk(LINES[n].map((l) => [who, l]));
    begin(n, who); return true;
  }
  async function talkPhaedra() {
    const who = 'si_phaedra';
    if (step('q_si_masters') === 'phaedra') { await S().talk(SAY.phaedra.hello.map((l) => [who, l])); Q().advanceExt('q_si_masters', 'phaedra'); await offerNext(who); return; }
    for (const id of ['q_si_nets', 'q_si_crows']) if (step(id) === 'phaedra') { await S().say(who, id === 'q_si_nets' ? SAY.phaedra.netsDone : SAY.phaedra.crowsDone); Q().advanceExt(id, 'phaedra'); await offerNext(who); return; }
    if (['q_si_nets', 'q_si_crows', 'q_si_billy'].some((id) => act(id) && step(id) == null)) { await S().say(who, SAY.phaedra.busy); return; }
    if (!done('q_si_masters') && !act('q_si_masters')) { await S().talk(SAY.phaedra.hello.map((l) => [who, l])); }
    if (await offerNext(who)) return;
    await S().say(who, SAY.phaedra.after);
  }
  async function talkLykon() {
    const who = 'si_lykon';
    if (step('q_si_billy') === 'lykon') { await S().talk(SAY.lykon.hello.map((l) => [who, l])); Q().advanceExt('q_si_billy', 'lykon'); await offerNext(who); return; }
    for (const id of ['q_si_boars', 'q_si_tusk']) if (step(id) === 'lykon') { await S().say(who, id === 'q_si_boars' ? SAY.lykon.boarsDone : SAY.lykon.tuskDone); Q().advanceExt(id, 'lykon'); await offerNext(who); return; }
    if (step('q_si_letter') === 'lykon') { await S().talk(SAY.lykon.letterGive.map((l) => [who, l])); Q().advanceExt('q_si_letter', 'lykon'); return; }
    if (['q_si_boars', 'q_si_tusk', 'q_si_letter'].some((id) => act(id) && step(id) !== 'boat' && step(id) !== 'chiron' && step(id) !== 'lykon')) { await S().say(who, SAY.lykon.busy); return; }
    if (!done('q_si_billy')) { await S().say(who, SAY.lykon.early); return; }
    if (await offerNext(who)) return;
    await S().say(who, SAY.lykon.after);
  }
  async function talkBoatman() {
    const who = 'si_boatman';
    if (Fr().left || done('q_si_letter')) { await S().say(who, SAY.boatman.idle); return; }
    if (step('q_si_letter') !== 'boat') {
      // Roy 07.11: before the letter (the quests not done) the boat sails all the same, for a fare: the purse must hold it
      // (the server checks and takes it: voyage.js early). The free crossing with the letter is below, as it was
      if (voyageBusy()) { g.ui?.toast?.(t(TX.boatBusy), 3000); return; }
      await S().say(who, act('q_si_letter') ? SAY.boatman.idle : TX.boatNotYet);
      const c = await S().choose(who, TX.boatEarlyAsk(EARLY_FARE), [TX.boatEarlyGo(EARLY_FARE), TX.boatWait]);
      if (c !== 0) return;
      if ((g.hero?.count?.('drachma') || 0) < EARLY_FARE) { await S().say(who, TX.boatEarlyPoor(EARLY_FARE)); return; }
      await sail(g, boatF, { onArrive: arrived, early: true });
      return;
    }
    if (voyageBusy()) { g.ui?.toast?.(t(TX.boatBusy), 3000); return; }
    const c = await S().choose(who, TX.boatAsk, [TX.boatGo, TX.boatWait]);
    if (c !== 0) return;
    await sail(g, boatF, { onArrive: arrived });
  }
  // across: the quest moves on, Chiron is on the square already (he came to meet the boat: no gallop up to her, jobplaces.js)
  function arrived() {
    if (step('q_si_letter') === 'boat') Q().advanceExt('q_si_letter', 'boat');
    dropQuiz();
    const jp = (g.flags.jp ||= {}); jp.chironMet = 1;
    Q()?.track?.('q_si_letter');
    guide.arrive();
  }
  SI.arrived = arrived;
  // the riddler's quest stays on the island: dropped (not done) when she leaves it
  function dropQuiz() {
    const q = Q();
    if (q?.act?.[QUIZ_ID]) { delete q.act[QUIZ_ID]; if (q.tracked === QUIZ_ID) q.tracked = Object.keys(q.act)[0] || null; q.refreshMarks?.(); }
  }
  // ---- the guide (guide.js): the tips, the advice, the gold marks over the people
  const guide = SI.guide = installGuide(g, ui, { here, step, act, done, nextOf, folk, circle, met: () => Fr().met || {}, left: () => !!Fr().left });
  // the letter in Chiron's hands (jobplaces.js talkChiron asks this first): then his own words on the four paths go on
  SI.chironHandoff = async () => {
    if (step('q_si_letter') !== 'chiron') return false;
    await S().talk(SAY.chiron.map((l) => ['chiron', l]));
    Q().advanceExt('q_si_letter', 'chiron');
    return true;
  };
  // the tutorial's end (online/tutorial.js): Kleon sends her to the Circle
  SI.afterTutorial = () => { if (here() && !act('q_si_masters') && !done('q_si_masters')) begin('q_si_masters', 'si_kleon'); };
  NAMES.si_kleon ||= { n: { he: 'הזקן קלאון', en: 'Elder Kleon', es: 'El anciano Kleon' }, c: '#d9c08a' };
  FOLK.si_kleon = { n: NAMES.si_kleon.n };

  // ---- a fall on the island wakes her in the village (or Skala, if nearer), not on the mainland (main.js nearestHaven)
  SI.haven = (at) => {
    if (!at || !onIsle(at.x, at.z)) return null;
    const a = { x: sp.x, z: sp.z }, b = { x: K.x, z: K.z };
    return Math.hypot(at.x - a.x, at.z - a.z) <= Math.hypot(at.x - b.x, at.z - b.z) ? a : b;
  };
  // ---- whatever spawns on the island is of its levels (1-6), and of its species
  const spawn0 = g.spawnEnemy;
  if (spawn0 && !spawn0.siGuard) {
    const guard = (type, x, z, o = {}) => {
      if (!onIsle(x, z)) return spawn0(type, x, z, o);
      const E = ETYPES[type];
      if (E?.fixedLv > ISLE.LV[1]) { let h = 0; for (const ch of String(type)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; type = ISLE_SPECIES[h % ISLE_SPECIES.length]; }
      const L0 = o.level || ETYPES[type]?.fixedLv || isleLevelAt(x, z);
      return spawn0(type, x, z, { ...o, level: Math.max(ISLE.LV[0], Math.min(ISLE.LV[1], L0)) });
    };
    guard.siGuard = true; g.spawnEnemy = guard;
  }
  // ---- the tick: the safe yards, the quests' arrows, and (once) the settling of a loaded character
  const yards = [{ x: V.x, z: V.z, r: SAFE.village }, { x: K.x, z: K.z, r: SAFE.skala }, { x: circle.x, z: circle.z, r: SAFE.circle }];
  let acc = 0, settled = false;
  g.updaters.push({ fn: (dt) => {
    wire();
    if (g.state !== 'play' || !g.player?.pos || g.world.realm) return;
    if (!settled) { settled = true; settleOnLoad(); }
    if ((acc += dt) < .5) return; acc = 0;
    const p = g.player.pos; if (Math.hypot(p.x - C.x, p.z - C.z) > ISLE.R + 200) return;
    for (const y of yards) for (const e of g.enemies || []) {
      if (e.dead || e.animal || e.story || e.boss) continue;
      if (Math.hypot(e.pos.x - y.x, e.pos.z - y.z) > y.r) continue;
      g.fx?.spawn?.(new THREE.Vector3(e.pos.x, e.pos.y + .8, e.pos.z), 14, { colors: ['#e8d9a0', '#c8b080', '#ffffff'], speed: 3, life: .8, gravity: -1, size: .18, spread: .8 });
      e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e);
    }
  } });
  // a character that has left (the flag saved) but loads on the island (a reload half-way, the server's place not taken): on
  // the quay; and the boat step done if the save missed it. One that finished the tutorial here without the masters' quest: given
  function settleOnLoad() {
    const f = Fr();
    migrate();
    if (f.left) {
      if (step('q_si_letter') === 'boat') arrived(); else dropQuiz();
      const AR = arrivalOf();
      if (here() && AR) { g.teleport?.(AR.x, AR.z); g.player.facing = AR.facing; g.checkpoint = { x: AR.x, z: AR.z }; g.autosave?.(); }
      return;
    }
    // Roy 10.11 (route79: the island 20% smaller): one saved out where the land no longer reaches (open sea now, not by a pier)
    // wakes at the nearest haven, the village gate or Skala, as after a fall
    if (here()) {
      const p = g.player.pos, nearPier = [P.shore, BP.shore].some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 26);
      if (!nearPier && T.coastDist(p.x, p.z) < -6) { const hv = SI.haven(p); if (hv) { g.teleport?.(hv.x, hv.z); g.checkpoint = { x: hv.x, z: hv.z }; g.autosave?.(); } }
    }
    if (here() && g.flags.tutDone && !CHAIN.some((id) => act(id) || done(id))) begin('q_si_masters', 'si_kleon');
    if (here() && !f.woke) { F().woke = 1; setTimeout(() => g.ui?.toast?.(t(TX.wake), 7000), 2500); }
  }
  // saves from before v2 of the island's quests (the crows and the boars folded into the billies and Old Tusk): the quests under
  // way moved onto their new steps
  function migrate() {
    const q = Q(), f = Fr();
    if (!q || f.v >= 2 || !CHAIN.some((id) => act(id) || done(id)) && !here()) return;
    const b = q.act.q_si_billy;
    if (b) { if (b.s === 0) { b.x = { 1: Math.min(3, b.n | 0) }; b.n = 3; } else if (b.s === 1) b.s = 2; }
    F().v = 2;
    for (const id of ['q_si_nets', 'q_si_billy', 'q_si_tusk']) if (q.act[id]) { try { q.checkGroup(QS.find((x) => x.id === id)); } catch (e) { console.warn('[startisle] migrate', id, e); } }
    q.refreshMarks?.(); g.autosave?.();
  }
  SI.migrate134 = migrate; SI.settleOnLoad = settleOnLoad; SI.offerLvl = offerLvl;
  SI.folk = folk; SI.circle = circle; SI.ruins = ruins; SI.boat = () => boatF; SI.Q = Q; SI.VOYAGE = VOYAGE;
  SI.talk = { master: (key) => { const p = folk.list.find((q) => q.key === 'si_' + key); return p && folk.use(p); }, phaedra: () => folk.use(folk.list.find((q) => q.key === 'si_phaedra')), lykon: () => folk.use(folk.list.find((q) => q.key === 'si_lykon')), riddler: () => folk.use(folk.list.find((q) => q.key === 'si_riddler')), boatman: () => folk.use(folk.list.find((q) => q.key === 'si_boatman')) };
  return SI;
}

// ------------------------------------------------------------------------------------------- the island's people
// as the halls' (jobplaces.js People): the rig appears within 170 m and goes past 230 m; within 90 m it lives (turns to her,
// breathes, talks); a talk at a time
class Folk {
  constructor(g, ui) { this.g = g; this.ui = ui; this.list = []; g.updaters.push({ fn: (dt) => this.tick(dt) }); }
  add(key, def, x, z, ry, o = {}) {
    const g = this.g, p = { key, def, x, z, ry, yOff: o.yOff || 0, rig: null, st: { moving: false, talk: false }, pos: new THREE.Vector3(x, 0, z), talk: o.talk, busy: false };
    NAMES[key] ||= { n: def.n, c: def.c };
    p.it = g.addInteract({ pos: p.pos, r: 2.6, get h() { return p.rig?.markH ?? 2.6; }, // (the talk mark over the head: a master's own height, masterrigs.js)
      kind: 'social', label: () => t(o.label ? o.label() : TX.talkTo(def.n)), cond: () => !!p.rig && !g.cutscene && !p.busy && !g.siDemo, onUse: () => this.use(p) });
    this.list.push(p); (g.talkFolk ||= new Set()).add(p);
    return p;
  }
  posOf(key) { const p = this.list.find((q) => q.key === key); return p ? { x: p.x, z: p.z } : null; }
  async use(p) {
    const g = this.g; if (!p || p.busy) return; p.busy = true;
    try { await p.talk?.(p); } catch (e) { console.warn('[startisle] talk', p.key, e); }
    finally { p.busy = false; g.autosave?.(); }
  }
  tick(dt) {
    const g = this.g, pl = g.player?.pos; if (!pl || g.state !== 'play') return;
    for (const p of this.list) {
      const d = Math.hypot(pl.x - p.x, pl.z - p.z), want = d < 170 && !g.world.realm;
      if (want && !p.rig) this.spawn(p);
      else if (p.rig && (d > 230 || g.world.realm)) { p.rig.root.removeFromParent(); p.rig = null; delete g.speakers[p.key]; }
      if (!p.rig || d > 90) continue;
      p.pos.y = g.world.ground(p.x, p.z) + p.yOff; p.rig.root.position.copy(p.pos);
      const want2 = d < 7 ? Math.atan2(pl.x - p.x, pl.z - p.z) : p.ry; let da = want2 - p.rig.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); p.rig.root.rotation.y += da * Math.min(1, dt * 3);
      p.st.talk = this.ui?.speaker === p.key;
      animateRig(p.rig, dt, p.st);
    }
  }
  spawn(p) {
    const g = this.g; let rig;
    try { rig = p.def.make(); } catch (e) { console.warn('[startisle] npc', p.key, e); return; }
    p.rig = rig; p.pos.y = g.world.ground(p.x, p.z) + p.yOff; rig.root.position.copy(p.pos); rig.root.rotation.y = p.ry; g.scene.add(rig.root);
    g.speakers[p.key] = rig;
  }
}
