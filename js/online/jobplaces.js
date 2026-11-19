// BETA ONLINE JOBS, phases 3 and 5 (Roy's jobs spec, SerpentsOath_Jobs.md 14, 16; Roy 28.10: "make it look good"): the four halls
// near Elaia, their people and shops, Chiron, and the quests of the jobs (jobquests.js). ONLINE ONLY: main.js imports this module
// only in online mode, in startGame, before the places are laid out and before the land streams in; nothing of it exists in the
// campaign (decision 1.8), which keeps its world, its shops and its quests exactly as they were.
//   the halls  (14.2-14.5) the Plain of Marathon (warriors), Artemis' Grove (archers: a new forest), the Den of Autolycus (rogues:
//              a pit under an abandoned olive press; its mark shows once Chiron has told of it), the Temple of Hecate at the
//              Crossroads (mages) with the healer garden behind the Door of Light. Each: a place of the map (T.PLACES, its own
//              icon), a level anchor of 5 (levels.js), its own theme (songs33 addTheme), a safe yard (no monster attacks
//              inside), a training dummy with a DPS meter, its master, its skill seller and its gear seller (jobshops.js)
//   Chiron     (14.1) at level 8 he comes to Elaia's square (or, far from it, gallops up to her and asks her there); later he
//              stands on the square for good, and at 30 also in the first job's hall (the Second Oath). At him a job is
//              replaced (5.7: Water of Lethe + drachmas, the old one archived: jobs.js chiron.replace)
// Sites are the spec's suggestions, moved to the flattest dry spot within 70 m (heightAt/roadAt/waterAt, as 14 asks).
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import * as PR from '../props.js';
import { L } from '../text.js';
import { t, NAMES, UI } from '../i18n.js';
import { audio, addSongs } from '../audio.js';
import { addTheme } from '../songs33.js';
import { animateRig, box, cyl, tcyl, ball, cone } from '../models.js';
import { seenDt } from '../opt167.js';
import { animateCentaur, animateCritter, makeDeer, makeDog } from '../bestiary.js';
import { batchRig } from '../rigbatch.js';
import { markHeight } from '../marks.js';
import { addAnchor } from './levels.js';
import { jobBiomeHook } from './jobbiome.js';
import { PEOPLE, makeChiron, makeDummy, makeHoplite, recolor, shiftHue } from './jobcast.js';
import { installJobQuests, HALL_OF, MASTER_OF } from './jobquests.js';
import { installJobShops } from './jobshops.js';
import { masterWhy } from './masterwhy.js'; // (Roy 08.11: a master with nothing to offer says why)
import { JOB_IDS } from './balance.js';
import * as BESTIARY from './bestiary.js';
import { installMastersArea } from './mastersarea.js';
import { addHallVendors, isHallVendorRole, VENDOR_TITLE, VENDOR_INTRO, hallPins } from './hallwares.js'; // village175 (Roy 14.11): a clothier and a potion seller in each master's village, every vendor on the map

const TAU = Math.PI * 2;
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };
// ------------------------------------------------------------------------------------------- the four halls
export const HALLS = {
  marathon: { job: 'warrior', x: 1000, z: 150, r: 70, pad: 26, clear: 34, mk: 'hall_warrior', name: L('שדה מרתון', 'Plain of Marathon'), sub: L('היכל הלוחמים', 'Hall of the warriors'),
    theme: { key: 'D', mode: 'aeo', V: 1, bpm: 76, prog: 'minor', feel: 'lyr', lead: 'pulse50', lv: .045, arp: 'sparse', bass: 'drone', drum: 'march', rev: 1.5, cdrum: 'combatHeavy' }, // low drums, a bronze horn, the wind
    people: { kallimachos: [0, -8], enyo: [8.5, -7], lykos: [-10.5, 4.5], chiron: [-3.5, -3] }, dummy: [10, 6, 'war'] },
  grove: { job: 'archer', x: 1080, z: -640, r: 60, pad: 24, clear: 32, mk: 'hall_archer', name: L('חורשת ארטמיס', "Artemis' Grove"), sub: L('היכל הקשתים', 'Hall of the archers'),
    theme: { key: 'G', mode: 'lyd', bpm: 92, steps: 12, prog: 'lyd', feel: 'lyr', lead: 'aulos', lv: .1, arp: 'wave', bass: 'calm', drum: 'calm', rev: 1.3 }, // flutes, a harp
    people: { atalanta: [-1, -8], iphigenia: [8.5, -3.5], teucer: [-12, 7], chiron: [2.5, -4] }, dummy: [4, 7, 'arc'] },
  den: { job: 'rogue', x: 760, z: -60, r: 40, pad: 13, clear: 22, sunk: 4.5, mk: 'hall_rogue', hidden: true, name: L('מאורת אוטוליקוס', 'Den of Autolycus'), sub: L('היכל הנוכלים', 'Hall of the rogues'),
    theme: { key: 'E', mode: 'phr', bpm: 84, prog: 'phr', feel: 'liv', lead: 'pulse12', lv: .05, arp: 'chop', bass: 'walk', drum: 'dusk', rev: 1.7 }, // quiet pizzicato, muffled drums
    people: { autolycus: [-1, -7], agamede: [7, 1], sinon: [-7.5, 1.5], chiron: [1, 3] }, dummy: [3.5, 6, 'rog'] },
  // Roy 29.10: further from the online start (the hamlet by Elaia, play.js onlineSpawn ~(1026, -181): it stood ~120 m off, in view and
  // built at the first step): out past the camera's 260 m and its own build ring (r 260), ~410 m west-south-west, beyond Athena's
  // temple; its mark, anchor, safe yard, people and quests follow the hall wherever siteSpot puts it
  hecate: { job: 'mage', x: 680, z: -400, r: 55, pad: 24, clear: 30, mk: 'hall_mage', name: L('מקדש הקטה בפרשת הדרכים', 'Temple of Hecate at the Crossroads'), sub: L('היכל האשפים', 'Hall of the mages'),
    theme: { key: 'C#', mode: 'hm', bpm: 66, prog: 'drone', feel: 'lyr', lead: 'pulse12', lv: .05, arp: 'bell', bass: 'drone', drum: 'shrine', rev: 1.8, pad: .06 }, // a dark choir, a held tone, bells
    people: { circe: [0, -2.6], sibyl: [-7.5, -1], telchis: [-6.5, 5.5], iaso: [17, 8], chiron: [3, 5] }, dummy: [-1.5, 9, 'mag'] }, // (Roy 04.11: the master stood 2 m into her temple's stepped base, sunk in it; now at the Door of Fire, between its braziers)
};
// each hall's beacon on the map (its name and colour), shown once the halls are marked (hallsMarked)
const HALL_BEACON = { warrior: { name: L("היכל הלוחמים", "Warrior Hall", "Salón del Guerrero"), hue: "#c8322f" }, archer: { name: L("היכל הקשתים", "Archer Hall", "Salón del Arquero"), hue: "#3f8f3a" }, rogue: { name: L("היכל הנוכלים", "Rogue Hall", "Salón del Pícaro"), hue: "#7e3fae" }, mage: { name: L("היכל הקוסמים", "Mage Hall", "Salón del Mago"), hue: "#2f62d0" } };
const HALL_BY_JOB = Object.fromEntries(Object.entries(HALLS).map(([id, h]) => [h.job, id]));
const SHOP_TITLE = {
  marathon: [L('מחנה מרתון: הסקילים של הלוחמים', 'The Marathon camp: the warriors\' skills'), L('מחנה מרתון: ציוד של לוחמים', 'The Marathon camp: warriors\' gear')],
  grove: [L('חורשת ארטמיס: הסקילים של הקשתים', "Artemis' Grove: the archers' skills"), L('הסככה של טאוקרוס: קשתות וחצים', "Teucer's shed: bows and arrows")],
  den: [L('המאורה: הסקילים של הנוכלים', "The den: the rogues' skills"), L('השלל של סינון: פגיונות וקמעות', "Sinon's haul: daggers and charms")],
  hecate: [L('מדפי הסיבילה: כישופים', "The Sibyl's shelves: spells"), L('הסדנה של טלכיס: שרביטים ומטות', "Telchis' workshop: wands and staves")],
};
const SHOP_INTRO = {
  enyo: L('המלחמה מלמדת מהר. אני מלמדת מהר יותר.', 'War teaches fast. I teach faster.'),
  lykos: L('מגן טוב שווה שלושה חברים. ואני מוכר מגנים.', 'A good shield is worth three friends. And I sell shields.'),
  iphigenia: L('ארטמיס רואה כל מה שזז ביער. היא תלמד אותך לראות.', 'Artemis sees all that moves in the forest. She will teach you to see.'),
  teucer: L('חיצי ארד בדרכמות. השאר, מנוצות וארד: תביאי, ואכין.', 'Bronze arrows for drachmas. The rest from feathers and bronze: bring them, and I will make them.'),
  agamede: L('כל סם שהאדמה מצמיחה. חלקם מרפאים.', 'Every drug the earth grows. Some of them heal.'),
  sinon: L('הכול כאן נקנה ביושר. כמעט הכול.', 'Everything here was bought honestly. Nearly everything.'),
  sibyl: L('כל אחד מקבל רק את הדרך שלו. המגילות יודעות מי את.', 'Each is given only her own path. The scrolls know who you are.'),
  telchis: L('שרביט טוב נבחר, לא נקנה. אבל גם נקנה.', 'A good wand chooses you. It is also bought.'),
};

// the flattest dry spot within 70 m of the spec's point, off the roads, clear of the sea and of other sites (deterministic)
function siteSpot(h) {
  const ok = (x, z, r) => { const c = T.heightAt(x, z); if (c < 1.6 || T.coastDist(x, z) < r + 12 || T.roadAt(x, z) < r + 4 || T.waterAt(x, z, c, T.coastDist(x, z)) != null) return null; let lo = c, hi = c; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, hh = T.heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r); lo = Math.min(lo, hh); hi = Math.max(hi, hh); } return hi - lo; };
  let best = null, bs = Infinity;
  for (let ring = 0; ring <= 7; ring++) for (let k = 0; k < Math.max(1, ring * 6); k++) {
    const a = k / Math.max(1, ring * 6) * TAU, x = h.x + Math.cos(a) * ring * 10, z = h.z + Math.sin(a) * ring * 10;
    const v = ok(x, z, h.pad * .8); if (v == null) continue; const s = v + ring * .35;
    if (s < bs) { bs = s; best = { x, z }; }
  }
  return best || { x: h.x, z: h.z };
}

export async function installJobPlaces(g, { ui } = {}) {
  if (g.jobPlaces) return g.jobPlaces;
  const W = g.world, F = () => (g.flags.jp ||= {});
  installJobShops(g);
  // ---- the halls on the land (before any chunk of them is built)
  for (const [id, h] of Object.entries(HALLS)) {
    const s = siteSpot(h); h.x = s.x; h.z = s.z; h.id = id;
    const h0 = Math.max(1.6, T.heightAt(h.x, h.z)); h.y = h0 - (h.sunk || 0);
    T.addFlat(h.x, h.z, h.pad, h.sunk ? 7 : 16, h.y);
    W.chunks.reserve(h.x, h.z, h.clear);
    g.claims.push({ x: h.x, z: h.z, r: h.clear + 6 });
    h.known = () => !h.hidden || !!F().denKnown;
    h.place = { id, u: h.x / T.HALF, v: h.z / T.HALF, x: h.x, z: h.z, kind: 'landmark', r: h.r, name: h.name, sub: h.sub, mk: h.mk, mkPlain: 'village', jobHall: h.job, beacon: false, beaconName: HALL_BEACON[h.job].name, beaconHue: HALL_BEACON[h.job].hue };
    if (!T.PLACES[id]) T.PLACES[id] = h.place; // Roy 08.11: all four halls are on the map from the start (the den too); h.known() still gates the quests' targets
    addAnchor(id, 5); // 14: "a level anchor online (~5), so the place does not change the area's levels"
    try { const songs = addTheme('lm_' + id, h.theme); if (songs) addSongs(songs); } catch (e) { console.warn('jobplaces theme', e); }
    UI.mk[h.mk] ||= L(`${h.sub.he}`, `${h.sub.en}`);
  }
  installMastersArea(g, HALLS, BESTIARY);
  // ---- phase 6 (Roy's brief 28.10: "roads from the main roads to the four halls, online only"): a spur from the nearest main
  // road to each hall's pad (terrain.js addRoad, before the land streams); Hecate's meets the paved arm before her steps; the
  // den's, a goat track, ends 55 m short (the den stays hidden: the sneak trial starts about there)
  for (const h of Object.values(HALLS)) {
    let bd = Infinity, b = null; for (const r of T.roads) if (!r.spur) for (const p of r.pts) { const d = Math.hypot(p[0] - h.x, p[1] - h.z); if (d < bd) { bd = d; b = p; } }
    if (!b || bd < h.pad + 12) continue;
    const ux = (b[0] - h.x) / bd, uz = (b[1] - h.z) / bd, stop = h.job === 'mage' ? null : h.hidden ? 55 : h.pad + 2;
    const end = stop == null ? [h.x, h.z + 2 + 36] : [h.x + ux * stop, h.z + uz * stop];
    try { h.road = T.addRoad([[b[0], b[1]], end], { hall: h.id }); } catch (e) { console.warn('jobplaces road', e); }
  }
  // (Roy 3.11 put the Temple of the Four Paths by Elaia, the four masters together from level 1 (jobtour.js); Roy 09.11: removed from the
  // big map, "like on the beginners' map": the four together stand on the starting island only; here each keeps her own village)
  UI.mk.chiron ||= L('כירון', 'Chiron');
  // the grove is a new forest (14.3: "biome forest, oaks, pines and cypresses, dense; the rest of the world stays as it is"), with
  // its clearing; Marathon an open plain of grass; the healer garden green
  const G = HALLS.grove, M = HALLS.marathon, HK = HALLS.hecate, DN = HALLS.den, garden = { x: HK.x + 17, z: HK.z + 9 };
  // (the hook is jobbiome.js, made from these numbers, which the chunk worker makes it from too: cores, Roy 29.10)
  const biome = { G: { x: G.x, z: G.z, clear: G.clear }, M: { x: M.x, z: M.z }, garden: { x: garden.x, z: garden.z }, DN: { x: DN.x, z: DN.z, pad: DN.pad }, HK: { x: HK.x, z: HK.z } };
  T.setBiomeHook(jobBiomeHook(biome), { mod: 'jobbiome', spec: biome });
  // ---- their buildings, people and dummies, built as she comes near (world features)
  for (const h of Object.values(HALLS)) W.addFeature({ id: 'jobhall_' + h.id, x: h.x, z: h.z, r: 260, build: () => buildHall(g, h) });
  addHallVendors(HALLS); // (village175: the two new vendors of each hall join its people)
  const P = new People(g, ui);
  for (const h of Object.values(HALLS)) for (const [key, [dx, dz]] of Object.entries(h.people)) if (key !== 'chiron') P.add(key, h.x + dx, h.z + dz, h);
  hallPins(g, P, HALLS);
  // ---- the quests (before g.quests is made) and their hooks into the halls
  const ctx = {
    hall: (job) => { const h = HALLS[HALL_BY_JOB[job]]; return h && { x: h.x, z: h.z, job, known: h.known, name: h.name }; },
    npcPos: (key) => P.posOf(key), elaia: () => ({ x: T.PLACES.elaia.x, z: T.PLACES.elaia.z }),
    placeTiresias: (on, at) => P.tiresias(on, at),
  };
  const JQ = installJobQuests(g, ctx);
  P.jq = JQ;
  // the four halls' beacons on the map: on once Chiron marked them (or a job is taken, or the Four Paths are past Chiron)
  const hallsMarked = () => !!F().hallsMarked || !!g.jobs?.active || JQ.done('q_four_paths') || JQ.act('q_four_paths') && JQ.stepOf('q_four_paths') !== 'chiron';
  // map148 (Roy 13.11: "it should be like this only after talking to CHIRON the first time, and again when taking a second
  // profession ... it should show on the map exactly like other towns"): the beacons from Chiron's first talk until the first
  // oath, and again while the second oath is open (flags.secondOath >= 1) without a second job; otherwise each hall is drawn
  // as a plain village under its own name (place.mkPlain, maps.js)
  const talked = () => !!F().hallsMarked || JQ.done('q_four_paths') || JQ.act('q_four_paths') && JQ.stepOf('q_four_paths') !== 'chiron';
  const beaconOn = () => { const J = g.jobs; return (talked() && !J?.active) || ((g.flags.secondOath | 0) >= 1 && !!J?.active && !J?.second); };
  const markHalls = () => { F().hallsMarked = 1; const on = beaconOn(); for (const h of Object.values(HALLS)) h.place.beacon = on; g.map?.refresh?.(); };
  let beaconT = 1;
  g.updaters.push({ fn: (dt) => {
    if ((beaconT += dt) < .5) return; beaconT = 0;
    const on = beaconOn(); let changed = false;
    for (const h of Object.values(HALLS)) if (h.place.beacon !== on) { h.place.beacon = on; changed = true; }
    if (changed) g.map?.refresh?.();
  } });
  P.markHalls = markHalls;
  // Chiron's "!" on the Four Paths, once she met him (quests.js extOffer)
  let offerSet = false;
  g.updaters.push({ fn: () => {
    if (offerSet || !g.quests) return;
    offerSet = true;
    (g.quests.extOffer ||= {}).q_four_paths = () => { const e = P.elaia; return F().chironMet && e && P.chironSign() === '!' ? { x: e.x, z: e.z, sub: PEOPLE.chiron.n } : null; };
  } });
  // ---- the safe yards (14: "no attacking monsters inside the place"): one that gets in is gone, in a puff of dust
  let safeT = 0;
  g.updaters.push({ fn: (dt) => {
    if ((safeT += dt) < .5 || g.state !== 'play' || g.world.realm) return; safeT = 0;
    for (const h of Object.values(HALLS)) for (const e of g.enemies || []) {
      if (e.dead || e.animal || e.trialFoe || e.lairGuard || e.story || e.boss) continue;
      if (Math.hypot(e.pos.x - h.x, e.pos.z - h.z) > h.r * .8) continue;
      g.fx?.spawn?.(new THREE.Vector3(e.pos.x, e.pos.y + .8, e.pos.z), 16, { colors: ['#e8d9a0', '#c8b080', '#ffffff'], speed: 3, life: .8, gravity: -1, size: .18, spread: .8 });
      e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e);
    }
  } });
  // ---- the map: the Den's mark once Chiron told of it; Chiron's own pin
  const showDen = () => { const h = HALLS.den; if (!T.PLACES.den) T.PLACES.den = h.place; F().denKnown = 1; };
  // Roy 07.11 (fix41): the den is known as soon as the rogue's own quest is on or she is at its village (the halls are live
  // villages online), not only after Chiron told of it; hidden as before for everyone else
  g.updaters.push({ fn: () => {
    if (F().denKnown || g.state !== 'play' || g.world?.realm) return;
    const h = HALLS.den, p = g.player?.pos; if (!p) return;
    if (JQ.act('q_job_rog_1') || Math.hypot(p.x - h.x, p.z - h.z) < h.r + 30) showDen();
  } });
  g.jobsHallsOnMap = () => { if (JQ.act('q_second_oath')) JQ.track('q_second_oath'); else if (JQ.act('q_four_paths')) JQ.track('q_four_paths'); };
  g.jobPlaces = { HALLS, people: P, showDen, ctx, hallsMarked, markHalls, beaconOn };
  P.showDen = showDen;
  return g.jobPlaces;
}

// ------------------------------------------------------------------------------------------- the people of the halls
class People {
  constructor(g, ui) {
    this.g = g; this.ui = ui; this.list = []; this.acc = 0; this.elaia = null; this.hallChiron = null; this.tir = null;
    g.updaters.push({ fn: (dt) => this.tick(dt) });
  }
  add(key, x, z, hall, o = {}) {
    const g = this.g, def = PEOPLE[key], p = { key, def, hall, x, z, ry: o.ry ?? Math.atan2(hall ? hall.x - x : 0, hall ? hall.z - z : 1), rig: null, st: { moving: false, talk: false }, on: o.on || (() => true), pos: new THREE.Vector3(x, 0, z) };
    NAMES[key] ||= { n: def.n, c: def.c };
    if (o.sign) p.sign = o.sign; // (a quest sign over the head: "?" / "!", see signs)
    p.it = g.addInteract({ pos: p.pos, r: def.centaur ? 3.4 : 2.6, get h() { return p.rig?.markH ?? 2.6; }, // (the talk mark over the head: a master's own height, masterrigs.js)
      get kind() { return p.questSign ? 'quiet' : 'social'; }, label: () => t(L(`לדבר עם ${def.n.he}`, `Talk to ${def.n.en}`)), cond: () => !!p.rig && p.on() && !g.cutscene && !p.busy, onUse: () => this.talk(p) });
    if (def.role === 'job_trainer' || def.role === 'job_outfitter') {
      const tr = def.role === 'job_trainer', hid = hall.id;
      p.shop = { key, role: def.role, place: 'hall_' + hid, hall: hid, job: hall.job, name: def.n, pos: p.pos, shopTitle: SHOP_TITLE[hid][tr ? 0 : 1], intro: SHOP_INTRO[key], mats: key === 'teucer' ? ['m_feather', 'm_bronze'] : null, anim: p.st };
    }
    else if (isHallVendorRole(def.role)) p.shop = { key, role: def.role, place: 'hall_' + hall.id, hall: hall.id, job: hall.job, name: def.n, pos: p.pos, shopTitle: VENDOR_TITLE[def.role][hall.id], intro: VENDOR_INTRO[key], anim: p.st }; // village175: the clothier and the potion seller (jobshops.js, hallwares.js)
    this.list.push(p); (g.talkFolk ||= new Set()).add(p); return p; // (hover.js: the mouse over them shows the talk cursor)
  }
  posOf(key) { const p = this.list.find((q) => q.key === key && q.on()); return p ? { x: p.x, z: p.z } : null; }
  // the rig appears within 170 m and leaves past 230 m; within 90 m it lives (turns to her, breathes, talks)
  tick(dt) {
    const g = this.g, pl = g.player?.pos; if (!pl || g.state !== 'play') return;
    this.chiron(dt); this.signs();
    for (const p of this.list) {
      const d = Math.hypot(pl.x - p.x, pl.z - p.z), want = p.on() && d < 170 && !g.world.realm;
      if (want && !p.rig) this.spawn(p);
      else if (p.rig && (!p.on() || d > 230 || g.world.realm)) { p.rig.root.removeFromParent(); p.rig = null; }
      if (!p.rig || d > 90) continue;
      p.pos.y = g.world.ground(p.x, p.z); p.rig.root.position.copy(p.pos);
      const want2 = d < 7 ? Math.atan2(pl.x - p.x, pl.z - p.z) : p.ry; let da = want2 - p.rig.root.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); p.rig.root.rotation.y += da * Math.min(1, dt * 3);
      p.st.talk = this.ui?.speaker === p.key;
      const ad = seenDt(p.rig, dt, p.x, p.pos.y, p.z, p.def.centaur ? 4 : 3, p.st.talk, p.def.centaur ? animateCentaur : animateRig, p.st); // logic167: out of view and shadow, the pose is held (opt167.js)
      if (!ad) { if (p.pet) p.pet.root.position.set(p.x + .9, g.world.ground(p.x + .9, p.z + .6), p.z + .6); continue; }
      if (p.def.centaur) { if (!p.rig.root.userData.rb) batchRig(p.rig); animateCentaur(p.rig, ad, p.st); } else animateRig(p.rig, ad, p.st); // (perf: Chiron's still parts merged like everyone else's, rigbatch.js: ~170 draws a frame down to a few dozen)
      if (p.rig.glows) for (const m of p.rig.glows) m.material.opacity = .3 + Math.sin((g.time || 0) * 2 + p.x) * .12;
      if (p.pet) { p.pet.root.position.set(p.x + .9, g.world.ground(p.x + .9, p.z + .6), p.z + .6); animateCritter(p.pet, ad, { moving: false }); }
    }
  }
  spawn(p) {
    const g = this.g; let rig;
    try { rig = p.def.make(); } catch (e) { console.warn('jobplaces npc', p.key, e); p.on = () => false; return; }
    p.rig = rig; p.pos.y = g.world.ground(p.x, p.z); rig.root.position.copy(p.pos); rig.root.rotation.y = p.ry; g.scene.add(rig.root);
    g.speakers[p.key] = rig;
    if (p.def.centaur && rig.markH == null) { rig.root.updateMatrixWorld(true); rig.markH = Math.min(4.5, Math.max(2.6, markHeight(new THREE.Box3().setFromObject(rig.hHead || rig.root).max.y - rig.root.position.y))); }
    if (p.key === 'atalanta' && !p.pet) { p.pet = makeDog(); recolor(p.pet, [['#c8955a', '#a8a8b0'], ['#5a3e26', '#6a6a72']]); } // Laelaps, the hound that never misses
    if (p.pet && !p.pet.root.parent) g.scene.add(p.pet.root);
  }
  // Chiron's sign over his head: "?" when the starting island's letter or the Four Paths lead to him, "!" when he has the
  // Four Paths or the Second Oath to give
  chironSign() {
    const g = this.g, J = g.jobs, jq = this.jq;
    if (!jq || !J) return null;
    if (g.quests?.extStep?.('q_si_letter') === 'chiron' || jq.stepOf('q_four_paths') === 'chiron') return '?';
    if (!jq.act('q_four_paths') && !jq.done('q_four_paths') && !J.active || (g.flags.secondOath | 0) >= 1 && J.active && !J.second && !jq.act('q_second_oath') && !jq.done('q_second_oath')) return '!';
    return null;
  }
  // the folk with a quest sign join g.questFolk (the head marks), once
  signs() {
    const g = this.g;
    for (const p of this.list) if (p.sign) p.questSign = p.rig && p.on() ? p.sign() : null;
    const prev = g.questFolk;
    if (prev?.jp) return;
    const mine = [], all = [];
    g.questFolk = Object.assign(() => {
      all.length = 0;
      for (const f of prev ? prev() : []) all.push(f);
      mine.length = 0;
      for (const p of this.list) {
        if (!p.questSign || !p.rig) continue;
        if (p.markY == null) { const b = new THREE.Box3().setFromObject(p.rig.root); p.markY = p.rig.markH ?? Math.min(4.5, Math.max(2.6, b.max.y - p.rig.root.position.y + .25)); }
        p.fv ||= { pos: p.pos, rig: { root: null, markH: 0 }, questSign: null, key: p.key };
        p.fv.rig.root = p.rig.root; p.fv.rig.markH = p.markY; p.fv.questSign = p.questSign;
        mine.push(p.fv);
      }
      for (const f of mine) all.push(f);
      return all;
    }, { jp: true });
  }
  // ---- Chiron: in Elaia's square from level 8 (after his arrival), and at 30 in the first job's hall
  chiron(dt) {
    const g = this.g, H = g.hero, J = g.jobs, F = g.flags.jp ||= {}; if (!H || !J) return;
    if (!this.elaia && g.poi?.towns) {
      const S0 = g.poi.towns.find((s) => s.id === 'elaia');
      if (S0) {
        const pr = (g.tradeSpots?.(S0) || []).find((m) => m.role === 'priest') || { x: S0.cx, z: S0.cz };
        let best = null, bd = Infinity; for (const q of S0.spots?.plaza || []) { if (g.world.collide?.blocked?.(q.x, q.z, 1.2) || g.standClear && !g.standClear(S0, q.x, q.z, 2.6)) continue; const d = Math.abs(Math.hypot(q.x - pr.x, q.z - pr.z) - 6); if (d < bd) { bd = d; best = q; } } // (Roy 04.11: clear of the trades, the guild master, the banker: a centaur is long)
        best ||= { x: S0.cx + 5, z: S0.cz - 4 };
        g.reserveStand?.(S0, best);
        const sign = () => this.chironSign();
        this.elaia = this.add('chiron', best.x, best.z, null, { on: () => !!F.chironMet, ry: Math.atan2(S0.cx - best.x, S0.cz - best.z), sign });
        const hc = {}; for (const h of Object.values(HALLS)) { const [dx, dz] = h.people.chiron; hc[h.job] = this.add('chiron', h.x + dx, h.z + dz, h, { on: () => !!F.chironMet && (g.flags.secondOath | 0) >= 1 && J.active === h.job && !J.second, sign }); }
        this.hallChiron = hc;
      }
    }
    if (F.chironMet && this.elaia) { const pin = (g.mapPins ||= new Map()); if (!pin.has('chiron')) pin.set('chiron', { x: this.elaia.x, z: this.elaia.z, kind: 'chiron', name: t(PEOPLE.chiron.n), sub: t(PEOPLE.chiron.title) }); }
    // his arrival (14.1): level 8 and no job yet (17.4: a beta character past 10 without one meets him at once)
    if (!F.chironMet && this.elaia && (H.level >= 8 || J.active) && !g.startIsle?.here?.() && g.state === 'play' && !g.cutscene && !g.world.realm && !g.storyFight && !g.inCombat?.() && !this.arriving && !g.ui?.modal) this.arrive(); // (not in the middle of a fight: he waits until she is free)
  }
  async arrive() {
    const g = this.g, F = g.flags.jp, pl = g.player.pos, E = this.elaia; this.arriving = true;
    try {
      const far = Math.hypot(pl.x - E.x, pl.z - E.z) > 260;
      if (!far) { // hoofbeats, gold dust, and he is on the square
        F.chironMet = 1; sfx('mount', { vol: 1 }); sfx('discover');
        this.dust(E.x, E.z, 60);
        this.ui?.toast?.(t(L('קול פרסות על אבני הכיכר: כירון הגיע לאליאה.', "Hoofbeats on the square's stones: Chiron has come to Elaia.")), 6000);
      } else { // far away: he gallops up to her, asks her to Elaia, and is gone in a cloud of gold
        const rig = makeChiron(), a = (g.player.facing || 0) + .6, sx = pl.x + Math.sin(a) * 16, sz = pl.z + Math.cos(a) * 16;
        rig.root.position.set(sx, g.world.ground(sx, sz), sz); g.scene.add(rig.root); g.speakers.chiron = rig; NAMES.chiron ||= { n: PEOPLE.chiron.n, c: PEOPLE.chiron.c };
        sfx('mount'); this.dust(sx, sz, 30);
        await new Promise((res) => { let k = 0; g.updaters.push({ fn: (dt) => { k += dt; const p = g.player.pos, r = rig.root.position, d = Math.hypot(p.x - r.x, p.z - r.z); rig.root.rotation.y = Math.atan2(p.x - r.x, p.z - r.z); const mv = d > 3.5 && k < 3; if (mv) { r.x += Math.sin(rig.root.rotation.y) * 9 * dt; r.z += Math.cos(rig.root.rotation.y) * 9 * dt; r.y = g.world.ground(r.x, r.z); } animateCentaur(rig, dt, { moving: mv, run: true }); if (!mv) { res(); return false; } return true; } }); });
        await g.S.talk([['chiron', L('גיבורה! אני כירון, המורה של אכילס ושל יאסון. את גדלה מהר.', 'Heroine! I am Chiron, who taught Achilles and Jason. You are growing fast.')],
          ['chiron', L('בואי אליי לכיכר של אליאה. יש לי מה לספר לך על הדרכים שלפנייך.', "Come to me on Elaia's square. I have things to tell you about the paths before you.")]]);
        F.chironMet = 1; this.jq?.begin('q_four_paths', PEOPLE.chiron.n);
        this.dust(rig.root.position.x, rig.root.position.z, 50); sfx('fast_travel', { vol: .6 }); rig.root.removeFromParent(); delete g.speakers.chiron;
        this.ui?.toast?.(t(L('כירון מחכה לך בכיכר של אליאה (מסומן במפה).', "Chiron waits for you on Elaia's square (marked on the map).")), 6000);
      }
      g.autosave?.();
    } finally { this.arriving = false; }
  }
  dust(x, z, n) { const g = this.g; for (let i = 0; i < 3; i++) g.fx?.spawn?.(new THREE.Vector3(x, g.world.ground(x, z) + .5 + i * .6, z), Math.round(n / 3), { colors: ['#ffe08a', '#e8c070', '#fff6d8'], speed: 3.5, life: 1.4, gravity: -.6, size: .2, spread: 1.6 }); }
  // the seer by Thebes, while the mage's trial asks for him (jobquests.js)
  tiresias(on, at) {
    if (!on) { if (this.tir) this.tir.x = 1e9; return; }
    if (!at) return;
    if (!this.tir) this.tir = this.add('tiresias', at.x, at.z, null, { on: () => this.jq?.stepOf('q_oath_mage') === 'tiresias' });
    this.tir.x = at.x; this.tir.z = at.z; this.tir.pos.x = at.x; this.tir.pos.z = at.z;
  }
  // ---- talking
  async talk(p) {
    const g = this.g; if (p.busy) return; p.busy = true;
    try {
      if (p.key === 'chiron') await this.talkChiron(p);
      else if (p.key === 'tiresias') await this.talkTiresias();
      else if (p.def.role === 'job_master') await this.talkMaster(p);
      else if (await g.jobExt?.[p.def.job]?.talk?.(p)) { /* phase 7 hook (Roy 28.10): a job's own quest line with a hall person (js/online/jobs/*) */ }
      else if (p.shop) { if (p.def.shifts) shiftHue(p.rig, .07); await g.shops?.open(p.shop); }
    } catch (e) { console.warn('jobplaces talk', e); }
    finally { p.busy = false; g.autosave?.(); }
  }
  async talkChiron(p) {
    const g = this.g, S = g.S, J = g.jobs, H = g.hero, jq = this.jq, say = (x) => S.say('chiron', x);
    await g.startIsle?.chironHandoff?.(); // (Roy 05.11: Lykon's letter from the starting island first, then his words as ever)
    if (!jq.done('q_four_paths') && !jq.act('q_four_paths') || jq.stepOf('q_four_paths') === 'chiron') {
      if (!jq.act('q_four_paths')) jq.begin('q_four_paths', PEOPLE.chiron.n);
      await S.talk([...CHIRON_LINES.slice(0, 7), ...LEVEL10_SAID(H.level), HALLS_MARKED_SAID, ...CHIRON_LINES.slice(7)].map((l) => ['chiron', l]));
      this.showDen?.(); this.hallsShown();
      jq.advance('q_four_paths', 'chiron'); jq.track('q_four_paths');
      return;
    }
    // at 30 (5.2, 15.1): the Second Oath
    if ((g.flags.secondOath | 0) >= 1 && J.active && !J.second && !jq.act('q_second_oath') && !jq.done('q_second_oath')) {
      await S.talk([['chiron', L('האלים שמעו אותך, גיבורה. ברמה 30 מותרת לך שבועה שנייה.', 'The gods have heard you, heroine. At level 30 a second oath is allowed you.')],
        ['chiron', L('לכי להיכל של דרך אחרת ועברי את הניסיון של המדריך שם. מי שעוברת, נשבעת שוב.', 'Go to the hall of another path and pass its master\'s trial. Pass, and you swear again.')],
        ['chiron', L('ומה שתלמדי באחת, השנייה תלמד ממנו קצת: שלושים מכל מאה.', 'And what you learn in one, the other learns a little of: thirty in every hundred.')]]);
      jq.begin('q_second_oath', PEOPLE.chiron.n); jq.advance('q_second_oath', 'chiron'); jq.track('q_second_oath');
      return;
    }
    const herald = g.heraldRoad?.option?.(p, true) || null; // (Roy 30.10: the Herald's Road, the mobility skills' quest: js/online/jobs/mobility_quest.js)
    const opts = [...(herald ? [herald.label] : []), L('על ארבע הדרכים', 'About the four paths'), L('להחליף מקצוע (מי לתה + דרכמות)', 'Replace a job (Water of Lethe + drachmas)'), L('להתראות', 'Goodbye')];
    let c = await S.choose('chiron', L('מה תרצי לדעת, גיבורה?', 'What would you know, heroine?'), opts);
    if (herald) { if (c === 0) { await herald.run(); return; } if (c >= 0) c--; }
    if (c === 0) { await S.talk([...CHIRON_LINES.slice(2, 6), ...(J.active ? [] : LEVEL10_SAID(H.level)), HALLS_MARKED_SAID].map((l) => ['chiron', l])); this.showDen?.(); this.hallsShown(); return; }
    if (c !== 1) return;
    if (!J.active) { await say(L('עוד לא נשבעת לשום דרך. קודם שבועה ראשונה, ברמה 10.', 'You have sworn to no path yet. First a first oath, at level 10.')); return; }
    const held = [J.active, J.second].filter(Boolean), free = JOB_IDS.filter((j) => !held.includes(j));
    const io = await S.choose('chiron', L('איזו דרך לעזוב? היא לא הולכת לאיבוד: הרמה והדף שלה נשמרים בצד.', 'Which path will you leave? It is not lost: its level and page are set aside.'), [...held.map((j) => J.jobName(j)), L('לא עכשיו', 'Not now')]);
    if (io < 0 || io >= held.length) return;
    const old = held[io];
    const inw = await S.choose('chiron', L('ואיזו דרך לקחת במקומה?', 'And which path will you take in its place?'), [...free.map((j) => J.jobName(j)), L('לא עכשיו', 'Not now')]);
    if (inw < 0 || inw >= free.length) return;
    const nw = free[inw], d = J.chiron.price(old), lethe = H.count('lethe_water');
    const ok = await S.choose('chiron', L(`זה יעלה מי לתה אחד (יש לך ${lethe}) ו־${d} דרכמות. ${J.jobName(old)} יישמר בצד, ו${J.jobName(nw)} יתחיל ${''}לפי מה שהיה לו.`, `It costs one Water of Lethe (you have ${lethe}) and ${d} drachmas. The ${J.jobName(old)} is set aside, and the ${J.jobName(nw)} starts where it stood.`), [L('להחליף', 'Replace'), L('לא עכשיו', 'Not now')]);
    if (ok !== 0) return;
    const r = await J.chiron.replace(old, nw);
    if (r?.ok) { this.dust(g.player.pos.x, g.player.pos.z, 40); await say(L('הדרך החדשה פתוחה. לכי בה בעיניים פקוחות.', 'The new path is open. Walk it with open eyes.')); }
  }
  // the halls marked on the map (Chiron's words): the first time, a sound and a toast
  hallsShown() {
    const was = !!this.g.flags.jp?.hallsMarked;
    this.markHalls?.();
    if (!was) { sfx('discover'); this.ui?.toast?.(t(HALLS_MARKED_HINT), 6000); }
  }
  async talkMaster(p) {
    const g = this.g, S = g.S, J = g.jobs, H = g.hero, jq = this.jq, j = p.def.job, key = p.key, say = (x) => S.say(key, x), name = J.jobName(j);
    const F = g.flags.jp ||= {}, met = (F.met ||= {});
    if (!met[key]) { met[key] = 1; await say(MASTER_HELLO[key]); }
    const opts = [], acts = [];
    const add = (label, fn) => { opts.push(label); acts.push(fn); };
    // the Second Oath's trial, back from it
    if (jq.trialBack(j)) add(L('עברתי את הניסיון', 'I passed the trial'), async () => {
      const r = await J.chiron.secondOath(j);
      if (r?.ok) { jq.trialDone(j); this.dust(g.player.pos.x, g.player.pos.z, 50); await say(L(`נשבעת. עכשיו את גם ${name}.`, `You are sworn. Now you are a ${name} too.`)); }
    });
    // the first oath (level 10): phase 6 (spec 15.2-15.5) the master's trial first, the oath when she comes back from it
    const fq = jq.firstOf(j);
    if (!J.active && jq.firstBack(j)) add(L('עברתי את הניסיון', 'I passed your trial'), async () => {
      const c = await S.choose(key, L(`השבועה הראשונה קובעת את הדרך שלך. אפשר יהיה להחליף רק אצל כירון, תמורת מי לתה ודרכמות. להישבע בתור ${name}?`, `The first oath sets your path. Only Chiron can change it later, for Water of Lethe and drachmas. Swear as a ${name}?`), [L('להישבע', 'Swear'), L('לא עכשיו', 'Not now')]);
      if (c !== 0) return;
      const r = await J.chiron.firstOath(j);
      if (r?.ok) { jq.firstDone(j); this.dust(g.player.pos.x, g.player.pos.z, 50); await say(OATH_SAID[j]); await g.kneelShot?.afterOath?.(j, say, p); } // (charge65: Atalanta teaches the Kneeling Shot, kneelshot.js)
    });
    else if (!J.active && jq.act(fq)) add(L('על הניסיון שלי', 'About my trial'), async () => { await say(TRIAL1_HINT[j]); jq.track(fq); });
    else if (!J.active) add(L(`הניסיון של ה${name}`, `The ${name}'s trial`), async () => {
      if (H.level < 10) { await say(L('עוד מוקדם. חזרי אליי ברמה 10.', 'It is too early. Come back to me at level 10.')); return; }
      const other = jq.firstActive();
      if (other && other !== fq) {
        const c = await S.choose(key, L('את כבר בניסיון של מדריך אחר. לעזוב אותו ולקחת את שלי?', "You are already on another master's trial. Leave it and take mine?"), [L('לעזוב ולקחת את שלך', 'Leave it, take yours'), L('לא עכשיו', 'Not now')]);
        if (c !== 0) return; jq.drop(other);
      }
      await S.talk(TRIAL1_SAID[j].map((l) => [key, l]));
      jq.begin(fq, p.def.n); jq.track(fq);
    });
    // a tier of this job (her active one): mage tier 2 by the path of the master she asks (Damnameneus: Hecate, Iaso: Asclepius)
    let lessonsOffered = 0; // (how many lessons this master offers her now; none: she can ask why, masterwhy.js)
    const nt = J.active === j ? J.nextTier() : null;
    const pathOk = j !== 'mage' || !p.def.path || (J.tier === 1 ? true : J.path === p.def.path);
    const ownTier = g.jobMasterHooks?.[j]?.({ p, add, say, nt, pathOk, key }) === true; // BETA ONLINE JOBS phase 7: a job's own module adds its master's options (warrior/mage: jobMasterHooks; the warrior's: tier quests, ultimate trials, jobs/warrior_quests.js); true = it gives "Advance" itself
    g.kneelShot?.masterOptions?.({ p, add, say, key }); // charge65: Atalanta's Kneeling Shot lesson, for an archer who has not learnt it (kneelshot.js)
    g.jobExt?.[j]?.masterOptions?.({ p, add, say, key, jq, nt }); // phase 7 hook (the rogue: js/online/jobs/rogue*.js), and its gate below
    if (nt && pathOk && !ownTier && g.jobExt?.[j]?.tierGate?.(nt.tier) !== false) add(L(`לעלות לעבודה ${nt.tier}`, `Advance to job ${nt.tier}`), async () => {
      if (!nt.ready) { await say(nt.primary > 0 ? L(`עוד לא. צריך רמה ${nt.level} ו־${nt.primary} ${String(nt.stat).toUpperCase()}.`, `Not yet. You need level ${nt.level} and ${nt.primary} ${String(nt.stat).toUpperCase()}.`) : L(`עוד לא. צריך רמה ${nt.level}.`, `Not yet. You need level ${nt.level}.`)); return; }
      const path = j === 'mage' && nt.tier === 2 ? p.def.path : null;
      const r = await J.chiron.advance(path);
      if (r?.ok) { this.dust(g.player.pos.x, g.player.pos.z, 50); await say(L('עלית בדרגה. אל תעצרי כאן.', 'You have risen. Do not stop here.')); }
    });
    // the Herald's Road (Roy 30.10: the mobility skills' quest, the same for every job): the master of her active job gives it too
    if (J.active === j) { const hr = g.heraldRoad?.option?.(p); if (hr) add(hr.label, hr.run); }
    // the skill economy's lessons (Roy 30.10, lessons.js): the master of her active job gives each, and hears she is back
    if (J.active === j) for (const o of g.lessons?.options?.(p) || []) { add(o.label, o.run); lessonsOffered++; }
    // the Second Oath's trial, given (15.6)
    if (jq.trialOpen(j)) add(L('ניסיון השבועה השנייה', 'The Second Oath trial'), async () => {
      await say(TRIAL_SAID[j]); jq.begin('q_oath_' + j, p.def.n); jq.track('q_oath_' + j);
    });
    // Atalanta's arrows (15.8)
    if (key === 'atalanta') {
      if (jq.stepOf('q_arrows_scythian') === 'back') add(L('הבאתי את הנוצות', 'I brought the feathers'), async () => { jq.advance('q_arrows_scythian', 'back'); await say(L('קחי. וטאוקרוס כבר יודע להכין עוד.', 'Take them. And Teucer knows how to make more now.')); });
      else if (J.active === 'archer' && H.level >= 30 && !jq.act('q_arrows_scythian') && !jq.done('q_arrows_scythian')) add(L('חצים טובים יותר', 'Better arrows'), async () => { await say(L('"חיצי ארד טובים לצבאים. לא למה שמחכה לך." נוצות גדולות מסביב לדלפי, ועשר ציפורי סטימפלוס מרחוק.', '"Bronze arrows are fine for deer. Not for what waits for you." Great feathers from round Delphi, and ten Stymphalian birds from afar.')); jq.begin('q_arrows_scythian', p.def.n); jq.track('q_arrows_scythian'); });
    }
    if (!lessonsOffered) { // Roy 08.11: no lesson offered, so the master says what holds every lesson back (level, job tier, the lesson before it)
      const why = masterWhy(key, { job: J.active, second: J.second, tier: J.tier || 1, path: J.path, level: H.level, done: (id) => !!g.quests?.done?.has(id) });
      if (why.length) { await S.talk(why.map((l) => [key, l])); add(L('מה אפשר ללמוד ממך?', 'What can you teach me?', '¿Qué puedes enseñarme?'), async () => { await S.talk(why.map((l) => [key, l])); }); } // (Roy 08.11: said on its own when she opens the talk, the entry repeats it)
    }
    add(L(`על ה${J.jobName(j)}`, `About the ${name}`), async () => { await S.talk(ABOUT[j].map((l) => [key, l])); });
    add(L('להתראות', 'Goodbye'), async () => {});
    if (p.def.shifts) shiftHue(p.rig, .07);
    const c = await S.choose(key, L('מה תרצי?', 'What would you like?'), opts);
    if (c >= 0 && acts[c]) await acts[c]();
  }
  async talkTiresias() {
    const g = this.g, S = g.S;
    await S.talk([['tiresias', L('אני לא רואה אותך, אבל אני רואה מה תהיי.', 'I cannot see you, but I see what you will be.')],
      ['tiresias', L('הביאי לי חמישה עשבים מהסלעים שליד קירה, והדליקי בהם שני מבערים כאן, ליד תבאי. העשן יגיד לי אם את מוכנה.', 'Bring me five herbs from the rocks near Kirrha, and burn them in two braziers here, by Thebes. The smoke will tell me if you are ready.')]]);
    this.jq.advance('q_oath_mage', 'tiresias');
  }
}

// ------------------------------------------------------------------------------------------- the words (14.1; 15)
const CHIRON_LINES = [
  L('את גדלה מהר, גיבורה. בקרוב הנשק הפשוט הזה לא יספיק.', 'You are growing fast, heroine. Soon that simple weapon will not be enough.'),
  L('יש ארבע דרכים. לכל דרך יש מדריך, וכל מדריך שומר על כפר משלו, לא רחוק מכאן.', 'There are four paths. Each path has its master, and each master keeps a village of their own, not far from here.', 'Hay cuatro caminos. Cada camino tiene su maestro, y cada maestro guarda una aldea propia, no lejos de aquí.'),
  L('הלוחמים מתאמנים בשדה מרתון, דרומה לאורך החוף: כוח ואומץ, STR ו־DEX.', 'The warriors train on the Plain of Marathon, south along the coast: strength and courage, STR and DEX.'),
  L('הקשתים חיים ביער החדש של ארטמיס, צפונה: זריזות ועין חדה, DEX ו־STR.', "The archers live in Artemis' new forest, to the north: quickness and a sharp eye, DEX and STR."),
  L('הנוכלים, אם תמצאי אותם, מתחת לאדמה, בדרך לאתונה: מזל וידיים מהירות, LUK ו־DEX. למי שיש מזל, המכות פשוט מחטיאות אותה.', 'The rogues, if you can find them, are underground, on the way to Athens: luck and quick hands, LUK and DEX. Blows simply miss the lucky.'),
  L('האשפים משרתים את הקטה במקדש בפרשת הדרכים: תבונה ומזל, INT ו־LUK.', 'The mages serve Hecate at the temple by the crossroads: wisdom and luck, INT and LUK.'),
  L('כשתגיעי לרמה 10, אחד מהם ייתן לך ניסיון. מי שתעבור, נשבעת שבועה ראשונה.', 'When you reach level 10, one of them will test you. Pass, and you swear a first oath.'),
  L('ועוד דבר: ברמה 30 האלים יאפשרו לך שבועה שנייה, לדרך נוספת. תוכלי לעבור בין שתי הדרכים מתי שתרצי, ומה שתלמדי באחת, השנייה תלמד ממנו קצת.', 'One more thing: at level 30 the gods will allow you a second oath, for another path. You can switch between the two whenever you like, and what you learn in one, the other learns a little of.'),
  L('כשתישבעי, אתן לך מים מהלתה. אם חילקת את הנקודות שלך לא נכון, הם ישכיחו מגופך את מה שלמד.', 'When you swear, I will give you water from the Lethe. If you spent your points wrong, it makes your body forget what it learned.'),
];
// (Roy: no oath before level 10) Chiron's words on it, and on the halls he marks on her map
const LEVEL10_SAID = (lv) => [L("שימי לב: אף מדריך לא יקבל אותך לפני רמה 10. עד רמה 10 אין שבועה ואין עלייה בדרגה, רק אימון.", "Mark this well: no master will take you before level 10. Until level 10 there is no oath and no advancement, only training.", "Tenlo bien presente: ningún maestro te aceptará antes del nivel 10. Hasta el nivel 10 no hay juramento ni ascenso, solo entrenamiento."), (lv | 0) < 10 ? L(`את ברמה ${lv | 0}. עוד ${10 - (lv | 0)} ${10 - (lv | 0) === 1 ? "רמה" : "רמות"}, ואז לכי לאחד ההיכלים.`, `You are level ${lv | 0} now: ${10 - (lv | 0)} more ${10 - (lv | 0) === 1 ? "level" : "levels"}, then go to one of the halls.`, `Ahora tienes nivel ${lv | 0}: ${10 - (lv | 0) === 1 ? "un nivel más" : `${10 - (lv | 0)} niveles más`}, y luego ve a uno de los salones.`) : L("ואת כבר ברמה 10 ומעלה: את מוכנה. לכי לאחד ההיכלים.", "And you are level 10 or more already: you are ready. Go to one of the halls.", "Y ya tienes nivel 10 o más: estás lista. Ve a uno de los salones.")];
const HALLS_MARKED_SAID = L("סימנתי לך על המפה את ארבעת ההיכלים, כל אחד בצבע שלו. פתחי את המפה ותראי אותם.", "I have marked the four halls on your map, each in its own colour. Open your map and you will see them.", "He marcado los cuatro salones en tu mapa, cada uno con su color. Abre el mapa y los verás.");
const HALLS_MARKED_HINT = L("ארבעת ההיכלים מסומנים עכשיו על המפה ועל המפה הקטנה.", "The four halls are now marked on your map and minimap.", "Los cuatro salones están ahora marcados en tu mapa y en el minimapa.");
const MASTER_HELLO = {
  kallimachos: L('נפלתי בשדה הזה, כשהאמזונות שלי באו לאטיקה, ומעולם לא עזבתי אותו. כוח מחזיק את השורה, ואומץ שומר עליה.', 'I fell on this field when my Amazons came to Attica, and I never left it. Strength holds the line, and courage keeps it.'),
  atalanta: L('אף אחד לא עוקף אותי בריצה, ושום דבר לא בורח מהחץ שלי. נסי לעמוד בקצב.', 'Nobody outruns me, and nothing outruns my arrow. Try to keep up.'),
  autolycus: L('מצאת אותנו. זו התחלה. רובם לא מוצאים אפילו את הארנק שלהם אחרי שעברתי לידם.', "You found us. That's a start. Most can't even find their own purse once I have walked past."),
  circe: L('להקטה שלוש דרכים ושלושה פנים. בחרי היטב במה שתהיי.', 'Hecate keeps three roads and three faces. Choose well what you would become.'),
  iaso: L('אבי ריפא אפילו מתים. אנחנו מתחילים בקטן: בנשימה, במים, בסבלנות.', 'My father healed even the dead. We begin smaller: with breath, with water, with patience.'),
};
const OATH_SAID = {
  warrior: L('השורה פתוחה לך. עמדי בה, ואל תזוזי.', 'The line is open to you. Stand in it, and do not move.'),
  archer: L('ארטמיס רואה אותך עכשיו. אל תחטיאי.', 'Artemis sees you now. Do not miss.'),
  rogue: L('ברוכה הבאה למשפחה. תבדקי שהארנק עוד אצלך.', 'Welcome to the family. Check you still have your purse.'),
  mage: L('הקטה מחזיקה את המפתח. את מחזיקה את הלפיד.', 'Hecate holds the key. You hold the torch.'),
};
// the first oath's trials (15.2-15.5)
const TRIAL1_SAID = {
  warrior: [L('כל אחד יכול להחזיק חנית. לוחם מחזיק את הקו.', 'Anyone can hold a spear. A warrior holds the line.'), L('שתים־עשרה שוורים מסתובבים בשדה. הפילי אותם. אחר כך אספי חמישה חלקי מגן מהקרב הישן, וחזרי לתל: נראה אם את מחזיקה את הקו.', 'Twelve bulls roam the plain. Bring them down. Then gather five shield pieces from the old battle, and come to the mound: we shall see if you hold the line.')],
  archer: [L('הקשת לא מתחילה בקשת. היא מתחילה ברגליים.', 'An archer does not begin with the bow. She begins with her legs.'), L('שמונה צבאים בחורשה, שישה ניבים של חזירי בר סביב אליאה, ואז הדלעות שלי: שש, מתנדנדות, תשעים שניות.', 'Eight deer in the grove, six tusks from the wild boars round Elaia, and then my gourds: six, swinging, ninety seconds.')],
  rogue: [L('כולם רוצים להיות גנבים. מעטים יודעים לא להיתפס.', 'Everyone wants to be a thief. Few know how not to get caught.'), L('החבאתי שלושה מפתחות, באתונה ובפיראוס. מצאי אותם, ואז היכנסי לחדר האוצר שלי בלי שהכלבים ישמעו. מה שתמצאי בתיבה, תחזירי לי.', 'I hid three keys, in Athens and in Piraeus. Find them, then get into my treasure room without the dogs hearing. What you find in the chest, you bring back to me.')],
  mage: [L('מולי. העשב היחיד שהכשפים של קירקה לא עוברים דרכו. אשף טוב מכיר גם את מה שעוצר כשפים.', 'Moly. The one herb Circe\'s spells cannot get through. A good mage knows what stops magic, too.'), L('שישה עשבים ליד מקדש אתנה. שלושה מבערים בפרשות הדרכים של אליאה. ובלילה, עשר מאינדות. הקטה אוהבת את הלילה.', "Six herbs by Athena's temple. Three braziers at the crossroads of Elaia. And by night, ten maenads. Hecate loves the night.")],
};
const TRIAL1_HINT = {
  warrior: L('שוורים, חלקי מגן, ואז הקו ליד התל. אל תזוזי ממנו.', 'Bulls, shield pieces, then the line by the mound. Do not step back from it.'),
  archer: L('הצבאים, הניבים, ואז הדלעות. מהר יותר.', 'The deer, the tusks, then the gourds. Faster.'),
  rogue: L('שלושה מפתחות, ואז חדר האוצר. בשקט.', 'Three keys, then the treasure room. Quietly.'),
  mage: L('המולי, המבערים, ואז הלילה.', 'The moly, the braziers, then the night.'),
};
const TRIAL_SAID = {
  warrior: L('בשדות ליד תבאי, שיני הדרקון של קדמוס עוד בוערות באדמה. שלושה ספרטוי יצמחו כשתתקרבי. יש לך שתי דקות וחצי.', "In the fields near Thebes, the teeth of Cadmus' dragon still smoulder in the earth. Three Spartoi will rise when you come near. You have two and a half minutes."),
  archer: L('חמש־עשרה ציפורי נחושת מעל הביצות של סטימפלוס. הנוצות שלהן חדות כמו סכינים. אל תתני להן להתקרב.', 'Fifteen bronze birds over the marshes of Stymphalos. Their feathers are sharp as knives. Do not let them close.'),
  rogue: L('הספינקס ישנה ליד תבאי, על מגילת החידות שלה. תגיעי מהסימן אל המאורה בלי שאיש יראה אותך, ותביאי לי את המגילה.', "The sphinx sleeps near Thebes, on her scroll of riddles. Get from the mark to her lair without anyone seeing you, and bring me the scroll."),
  mage: L('טירסיאס, הנביא העיוור, מחכה ליד תבאי. הוא יגיד לך מה לעשות. תעשי בדיוק את זה.', 'Tiresias, the blind seer, waits near Thebes. He will tell you what to do. Do exactly that.'),
};
const ABOUT = {
  warrior: [L('הלוחם עומד מקדימה: STR מכה, DEX מחזיק את הנשק. חרבות, חניתות, גרזנים ומגן.', 'The warrior stands in front: STR strikes, DEX holds the weapon. Swords, spears, axes and a shield.'), L('אניו מלמדת את הסקילים, וליקוס מוכר את הציוד.', 'Enyo teaches the skills, and Lykos sells the gear.')],
  archer: [L('הקשתת פוגעת מרחוק: DEX מכוון, STR מותח. קשת בלי חצים היא סתם מקל.', 'The archer strikes from afar: DEX aims, STR draws. A bow without arrows is just a stick.'), L('איפיגניה מלמדת, וטאוקרוס מוכר קשתות וחצים.', 'Iphigenia teaches, and Teucer sells bows and arrows.')],
  rogue: [L('הנוכלת מהירה ובת מזל: LUK מכה ומתחמק, DEX מחזיק את הפגיון. מאחור זה כואב יותר.', 'The rogue is quick and lucky: LUK strikes and dodges, DEX holds the dagger. From behind it hurts more.'), L('אגמדה מלמדת, וסינון מוכר. אל תשאלי מאיפה.', "Agamede teaches, and Sinon sells. Don't ask where from.")],
  mage: [L('האשפית מכשפת: INT לכישופים, LUK למזל. בעבודה 2 בוחרים: הקטה או אסקלפיוס.', 'The mage casts: INT for the spells, LUK for luck. At job 2 you choose: Hecate or Asclepius.'), L('דמנמנאוס מוביל את דרך הקטה, ויאסו את דרך המרפא בגן. הסיבילה מלמדת, וטלכיס מוכר שרביטים.', "Damnameneus leads Hecate's path, and Iaso the healer's path in the garden. The Sibyl teaches, and Telchis sells wands.")],
};

// ------------------------------------------------------------------------------------------- the halls' buildings
// one feature a hall: the props of props.js and a few made here, the dummy, the moving parts (fires, gourds, smoke, ghosts)
export function buildHall(g, h) { // (exported: online/masterarea.js builds the same hall again as a master's own map)
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat); root.name = 'jobhall_' + h.id;
  const cols = [], lamps = [], live = [], R = PR.rng(h.id.length * 7 + 3);
  const gy = (dx, dz) => g.world.ground(h.x + dx, h.z + dz);
  const put = (p, dx, dz, ry = 0, s = 1, o = {}) => {
    if (!p) return null; const r = p.root || p; r.position.set(h.x + dx, (o.y ?? gy(dx, dz)) + (o.dy || 0), h.z + dz); r.rotation.y = ry; r.scale.setScalar(s); r.updateMatrix();
    ((p.update || o.dyn) ? root : stat).add(r);
    if (p.colliders && !o.noCol) cols.push(...PR.collidersToWorld(p, r));
    if (p.light && o.lamp !== false) { const v = new THREE.Vector3(); p.light.getWorldPosition?.(v); r.updateMatrixWorld(true); p.light.getWorldPosition(v); lamps.push({ x: v.x, y: v.y, z: v.z, color: p.lightColor || '#ffb35a', r: 15, i: 2.4, flicker: !!p.flames || undefined }); }
    if (p.update) live.push(p); return r;
  };
  const grp = (dx, dz, ry = 0, o = {}) => { const q = new THREE.Group(); q.position.set(h.x + dx, (o.y ?? gy(dx, dz)) + (o.dy || 0), h.z + dz); q.rotation.y = ry; (o.dyn ? root : stat).add(q); return q; };
  const col = (dx, dz, r) => cols.push({ type: 'circle', x: h.x + dx, z: h.z + dz, r });
  // a fire that flickers (torches, braziers): colours from the core out
  const fires = [];
  const fire = (parent, x, y, z, s = 1, C = ['#ff6a1a', '#ffb02e', '#fff2a8'], lamp = '#ff9a4a') => {
    const f = new THREE.Group(); f.position.set(x, y, z); parent.add(f);
    const a = cone(f, .16 * s, .5 * s, C[0], 0, .25 * s, 0, 6, { basic: true, noShadow: true }), b = cone(f, .1 * s, .36 * s, C[1], .02 * s, .2 * s, 0, 5, { basic: true, noShadow: true }), c = cone(f, .05 * s, .22 * s, C[2], 0, .14 * s, 0, 4, { basic: true, noShadow: true });
    fires.push({ f, a, b, c, ph: R() * 9 });
    const v = new THREE.Vector3(); parent.updateMatrixWorld(true); f.getWorldPosition(v); lamps.push({ x: v.x, y: v.y + .4, z: v.z, color: lamp, r: 14, i: 2.6, flicker: true });
    return f;
  };
  const brazier = (dx, dz, C, lamp, hgt = 1.1) => { const q = grp(dx, dz, 0, { dyn: true }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, l = tcyl(q, .03, .03, hgt + .1, '#3a3640', Math.cos(a) * .18, hgt / 2, Math.sin(a) * .18, 4); l.rotation.z = Math.cos(a) * .18; l.rotation.x = -Math.sin(a) * .18; } tcyl(q, .34, .22, .2, '#4a3a2a', 0, hgt, 0, 9); fire(q, 0, hgt + .1, 0, 1.3, C, lamp); col(dx, dz, .4); return q; };
  const spear = (q, x, z, tilt, rot) => { const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.set(tilt, rot, 0); q.add(s); tcyl(s, .028, .032, 2.4, '#6a4a2a', 0, 1.1, 0, 5); cone(s, .06, .26, '#b07a3a', 0, 2.4, 0, 4); return s; };

  if (h.id === 'marathon') {
    // the Soros: the mound of the fallen of Marathon, its stele on top
    const sor = grp(0, -17); ball(sor, 1, '#5f6e3a', 0, 0, 0, 3).scale.set(8.6, 3.4, 8.6); ball(sor, 1, '#71813f', 0, .2, 0, 3).scale.set(6.6, 3.3, 6.6); ball(sor, 1, '#879a4f', 0, .45, 0, 3).scale.set(4.2, 3.1, 4.2); col(0, -17, 8.2);
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; box(sor, 1.1, .5, .55, i % 3 ? '#a59a82' : '#948a74', Math.cos(a) * 8.7, .2, Math.sin(a) * 8.7).rotation.y = -a; } // the krepis: a ring of laid stones round its foot
    for (let i = 0; i < 7; i++) { const a = .4 + i * .3; const w = ball(sor, .24, i % 2 ? '#c94a3a' : '#e8d25a', Math.cos(a) * 2.2, 3.05, Math.sin(a) * 2.2, 1); w.scale.y = .4; } // wreaths and poppies left at the top
    put(PR.makeStele(3), 0, -16.5, 0, 1.2, { y: gy(0, -17) + 3.1, noCol: true });
    // the training ring: posts, a rope, sand
    const ring = grp(10, 6); cyl(ring, 6.2, .06, '#d8c08a', 0, .03, 0, 20);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; cyl(ring, .11, 1.3, '#6a4a2a', Math.cos(a) * 6.3, .65, Math.sin(a) * 6.3, 5); const b = ((i + 1) / 12) * TAU, mx = (Math.cos(a) + Math.cos(b)) * 3.15, mz = (Math.sin(a) + Math.sin(b)) * 3.15; const rp = box(ring, .04, .04, 3.3, '#c9ab6e', mx, 1.15, mz); rp.rotation.y = Math.atan2(Math.cos(b) - Math.cos(a), Math.sin(b) - Math.sin(a)); }
    // the camp: tents with red banners, the fire, the anvil, a rack of spears
    put(PR.makeTent(1), -14, 7, .7); put(PR.makeTent(1), -17, -3, 1.4); put(PR.makeBanner('#9e1b1b', 2), -9.5, 0); put(PR.makeBanner('#9e1b1b', 3), -15, 12);
    put(PR.makeCampfire(), -7.5, 9);
    const anv = grp(-10, 2.4); box(anv, .5, .5, .4, '#5a4a3a', 0, .25, 0); box(anv, .9, .22, .34, '#45454e', 0, .6, 0); cone(anv, .17, .35, '#45454e', .55, .6, 0, 4).rotation.z = -Math.PI / 2; col(-10, 2.4, .5);
    const rack = grp(-12, -8, .4); box(rack, 2.4, .1, .1, '#5e3d22', 0, 1.2, 0); box(rack, 2.4, .1, .1, '#5e3d22', 0, .4, 0); for (const sx of [-1.15, 1.15]) box(rack, .1, 1.5, .1, '#5e3d22', sx, .75, 0); for (let i = 0; i < 6; i++) spear(rack, -1 + i * .4, 0, -.12, 0); col(-12, -8, 1.2);
    // the altar of Ares, a fire each side
    put(PR.makeAltar(4), 8.5, -10, 0); brazier(6.4, -10.2, undefined, '#ff8a4a'); brazier(10.6, -10.2, undefined, '#ff8a4a');
    // broken spears stuck in the ground, shields left where they fell (black, Athens' white owl)
    const field = grp(0, 0);
    for (let i = 0; i < 16; i++) { const a = R() * TAU, d = 14 + R() * 18, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - 10, z - 6) < 8 || Math.hypot(x, z + 17) < 10) continue; const s = spear(field, x, z, (R() - .5) * .9, R() * TAU); s.position.y = gy(x, z) - gy(0, 0) - .3; s.scale.setScalar(.6 + R() * .5); }
    for (let i = 0; i < 7; i++) { const a = R() * TAU, d = 12 + R() * 16, x = Math.cos(a) * d, z = Math.sin(a) * d; const sh = new THREE.Group(); sh.position.set(x, gy(x, z) - gy(0, 0) + .12, z); sh.rotation.set(-1.2 + R() * .4, R() * TAU, 0); field.add(sh); cyl(sh, .5, .07, '#1a1a1a', 0, 0, 0, 12); cyl(sh, .52, .05, '#b07a3a', 0, -.01, 0, 12); ball(sh, .1, '#f2efe6', 0, .05, .08, 0).scale.set(1, .4, 1.2); }
    // at night the ghost hoplites drill in a row (the Road of Dead Heroes' lore)
    h.ghosts = [];
  } else if (h.id === 'grove') {
    // Artemis' altar: white marble, a silver crescent, a stag's antlers
    const alt = grp(9, -6, -.5); box(alt, 1.8, 1, 1.1, '#eee8d8', 0, .5, 0); box(alt, 2, .12, 1.3, '#dcd3c0', 0, 1.05, 0); const cr = new THREE.Mesh(new THREE.TorusGeometry(.42, .06, 6, 20, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: '#d8dde3' })); cr.position.set(0, 1.6, 0); cr.rotation.z = Math.PI * .85; alt.add(cr);
    for (const sx of [-1, 1]) { const an = new THREE.Group(); an.position.set(sx * .5, 1.12, .2); an.rotation.z = sx * -.4; alt.add(an); tcyl(an, .03, .04, .7, '#e8dcc0', 0, .35, 0, 4); for (let i = 0; i < 3; i++) { const b = tcyl(an, .02, .03, .3, '#e8dcc0', 0, .3 + i * .15, 0, 4); b.position.x = sx * .1; b.rotation.z = sx * -.9; } }
    col(9, -6, 1.1); brazier(7, -7.8, ['#9fd8ff', '#e8f6ff', '#ffffff'], '#c8e8ff');
    // the great tree and Atalanta's platform
    const tr = grp(-4, -13); tcyl(tr, .75, 1.05, 9, '#5a4028', 0, 4.5, 0, 9); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ball(tr, 2.4 + R(), i % 2 ? '#3f6b3a' : '#4f7a42', Math.cos(a) * 2.3, 9 + R() * 1.5, Math.sin(a) * 2.3, 1); } ball(tr, 3, '#3a6236', 0, 10.5, 0, 1);
    cyl(tr, 2.6, .22, '#7a5230', 0, 4.6, 0, 12); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cyl(tr, .05, .9, '#5e3d22', Math.cos(a) * 2.5, 5.1, Math.sin(a) * 2.5, 4); }
    for (let i = 0; i < 9; i++) box(tr, .7, .06, .08, '#7a5230', 0, .45 + i * .5, 1.05).rotation.x = .12; for (const sx of [-.33, .33]) box(tr, .07, 4.6, .07, '#5e3d22', sx, 2.3, 1.1);
    col(-4, -13, 1.1);
    // the straw targets
    for (let i = 0; i < 4; i++) { const q = grp(-5 + i * 4.2, 13, Math.PI); for (const sx of [-.4, .4]) { const l = tcyl(q, .05, .05, 1.6, '#6a4a2a', sx, .8, -.15, 4); l.rotation.x = .15; } cyl(q, .62, .2, '#d2b062', 0, 1.35, 0, 14).rotation.x = Math.PI / 2; for (const [r, c] of [[.45, '#f2efe6'], [.3, '#b42a2a'], [.14, '#e5b43a']]) cyl(q, r, .21, c, 0, 1.35, 0, 14).rotation.x = Math.PI / 2; col(-5 + i * 4.2, 13, .5); }
    // the gourds that swing on a beam (a moving target), and Teucer's shed with bows hung inside
    const gb = grp(15, 1, .3); for (const sx of [-2, 2]) cyl(gb, .1, 3, '#5e3d22', sx, 1.5, 0, 5); box(gb, 4.4, .12, .12, '#5e3d22', 0, 3, 0); col(15, 1, .3);
    h.gourds = []; for (let i = 0; i < 3; i++) { const pv = new THREE.Group(); pv.position.set(h.x + 15 + Math.cos(.3) * (-1.2 + i * 1.2), gy(15, 1) + 2.95, h.z + 1 - Math.sin(.3) * (-1.2 + i * 1.2)); root.add(pv); box(pv, .02, .9, .02, '#c9ab6e', 0, -.45, 0); ball(pv, .2, i % 2 ? '#e5b43a' : '#d8902a', 0, -1.0, 0, 1).scale.set(1, 1.25, 1); h.gourds.push({ pv, ph: i * 1.7 }); }
    const sh = grp(-13, 4, .5); for (const [sx, sz] of [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]]) cyl(sh, .1, sz < 0 ? 2.8 : 2.3, '#6a4a2a', sx, sz < 0 ? 1.4 : 1.15, sz, 5); const rf = box(sh, 4.6, .12, 3.8, '#8a6a42', 0, 2.6, 0); rf.rotation.x = .14; box(sh, 4.2, 2.2, .08, '#7a5230', 0, 1.2, -1.55);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.TorusGeometry(.5, .03, 4, 14, Math.PI * .9), new THREE.MeshToonMaterial({ color: '#6a4428' })); b.position.set(-1.2 + i * 1.2, 1.5, -1.45); b.rotation.z = Math.PI * .55; sh.add(b); }
    tcyl(sh, .12, .1, .6, '#6a4428', 1.6, .3, -.8, 6); for (let i = 0; i < 4; i++) cone(sh, .03, .1, '#efe8d6', 1.6 + (i - 1.5) * .04, .66, -.8, 4); cols.push({ type: 'box', x: h.x - 13, z: h.z + 4, hw: 2.1, hd: 1.6, rot: -.5 });
    // deer in the clearing, ferns and rocks round it
    h.deer = [0, 1].map((i) => { const d = makeDeer(); d.root.position.set(h.x + 12 - i * 22, gy(12 - i * 22, -14 + i * 4), h.z - 14 + i * 4); root.add(d.root); return { c: d, home: { x: h.x + 12 - i * 22, z: h.z - 14 + i * 4 }, tx: 0, tz: 0, t: 0 }; });
    for (let i = 0; i < 18; i++) { const a = R() * TAU, d = 20 + R() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d; const q = grp(x, z); if (i % 3) for (let k = 0; k < 5; k++) { const f = cone(q, .14, .9, '#4f8a3e', 0, .3, 0, 3); f.rotation.set(.9, k / 5 * TAU, 0); } else ball(q, .5 + R() * .4, '#8a8478', 0, .2, 0, 0).scale.y = .6; }
  } else if (h.id === 'den') {
    // the olive press on the rim (the way in), its millstone; rocks round the pit's edge; beams over a corner of it
    const ru = grp(0, 22, Math.PI); box(ru, 6, 2.4, .5, '#b9b19f', 0, 1.2, -2.5); box(ru, .5, 1.8, 5, '#9d9686', -2.9, .9, 0); box(ru, .5, 1.2, 3, '#9d9686', 2.9, .6, -1); cyl(ru, 1.1, .45, '#8a8478', 0, .23, -.6, 14); const ms = cyl(ru, .8, .3, '#7f796c', 0, .9, -.6, 14); ms.rotation.x = Math.PI / 2; cols.push({ type: 'box', x: h.x, z: h.z + 24.5, hw: 3, hd: .3, rot: 0 });
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + R() * .1; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < .35) continue; const r0 = 15.5 + R() * 2.5, x = Math.cos(a) * r0, z = Math.sin(a) * r0; const q = grp(x, z); ball(q, 1.2 + R() * .8, i % 3 ? '#6a6458' : '#5a5448', 0, .2, 0, 0).scale.set(1, .9 + R() * .5, 1.2); }
    for (let i = 0; i < 3; i++) { const q = grp(-6 + i * 3, -9); const b = box(q, .3, .3, 12, '#4a3220', 0, h.sunk + .3, 0); b.rotation.y = .2 * i; }
    // torches with a violet halo; the old cistern; the heaps of stolen things; the dice table; the balance beams; the herm
    for (const [dx, dz] of [[-9, -6], [9, -6], [-10, 4], [10, 4], [0, -11]]) { const q = grp(dx, dz, 0, { dyn: true }); tcyl(q, .05, .06, 2.2, '#4a3220', 0, 1.1, 0, 5); fire(q, 0, 2.2, 0, 1, ['#ff6a1a', '#ffb02e', '#fff2a8'], '#c88aff'); }
    const cis = grp(-5, -1); cyl(cis, 1.4, .6, '#7f796c', 0, .3, 0, 14); cyl(cis, 1.15, .02, '#1a2a3a', 0, .55, 0, 14); col(-5, -1, 1.4);
    const loot = grp(-1, -9.5); ball(loot, 1.3, '#6a5a3a', 0, 0, 0, 1).scale.set(2, .7, 1.4);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = Math.cos(a) * 1.6, z = Math.sin(a) * 1; const am = new THREE.Group(); am.position.set(x, .5, z); am.rotation.z = (R() - .5) * .8; loot.add(am); ball(am, .28, '#bc5a33', 0, .3, 0, 1).scale.set(1, 1.4, 1); tcyl(am, .08, .12, .25, '#9a4426', 0, .75, 0, 6); }
    ball(loot, .45, '#eee8d8', .6, 1.0, .3, 1); box(loot, .12, .2, .1, '#dcd3c0', .6, 1.0, .74); tcyl(loot, .14, .07, .25, '#e2ab38', -.6, 1.05, .2, 8); tcyl(loot, .02, .02, .2, '#e2ab38', -.6, .85, .2, 4);
    for (let i = 0; i < 14; i++) cyl(loot, .07, .02, '#f7d67e', (R() - .5) * 2.4, .9 + R() * .2, (R() - .5) * 1.2, 8); col(-1, -9.5, 2.2);
    const tb = grp(6, -3.5); box(tb, 1.6, .08, 1, '#7a5230', 0, .8, 0); for (const [sx, sz] of [[-.7, -.4], [.7, -.4], [-.7, .4], [.7, .4]]) box(tb, .08, .8, .08, '#5e3d22', sx, .4, sz); for (let i = 0; i < 5; i++) box(tb, .07, .05, .05, '#efe6d6', (R() - .5) * .8, .86, (R() - .5) * .5).rotation.y = R() * 3; box(tb, .5, .45, .5, '#6a4a2a', -1.2, .22, 0); col(6, -3.5, 1);
    const bm = grp(-7.5, 7, .3); for (const [x, y] of [[-2, .6], [2, .6], [0, 1]]) box(bm, .12, y, .12, '#5e3d22', x, y / 2, 0); box(bm, 4.4, .1, .14, '#7a5230', 0, .65, 0); box(bm, .12, 1.4, .12, '#5e3d22', 0, .7, 1.2); box(bm, 3, .06, .06, '#c9ab6e', 0, 1.35, 1.2);
    const hm = grp(-9.5, -2.5); box(hm, .35, 1.4, .35, '#dcd3c0', 0, .7, 0); ball(hm, .22, '#dcd3c0', 0, 1.6, 0, 1); col(-9.5, -2.5, .3);
    const dg = makeDog(); recolor(dg, [['#c8955a', '#3a3036'], ['#5a3e26', '#241e22']]); dg.root.position.set(h.x + 2.5, gy(2.5, -6.5), h.z - 6.5); dg.root.rotation.y = 1.2; dg.root.scale.set(1, .7, 1); root.add(dg.root); // the watchdog, asleep
    put(PR.makeMarketStall(3), -8, -1, Math.PI / 2);
  } else if (h.id === 'hecate') {
    // the temple of dark basalt: a stepped base, columns, a roof, the crescent and keys on the front; the triple Hecate inside
    const tp = grp(0, -10); const BS = '#2f2d37', BS2 = '#403c49', BS3 = '#23212a';
    box(tp, 12.5, .4, 9.5, BS3, 0, .2, 0); box(tp, 11.8, .4, 8.8, BS2, 0, .6, 0); box(tp, 11, .3, 8, BS, 0, .95, 0);
    for (let i = 0; i < 4; i++) for (const sz of [-3.6, 3.6]) { cyl(tp, .36, 4, BS2, -4.2 + i * 2.8, 3.1, sz, 10); box(tp, .9, .2, .9, BS3, -4.2 + i * 2.8, 5.1, sz); }
    for (const sx of [-5, 5]) for (const sz of [-1.2, 1.2]) cyl(tp, .36, 4, BS2, sx, 3.1, sz, 10);
    box(tp, 11.6, .5, 8.6, BS3, 0, 5.45, 0); const ped = box(tp, 11.8, 1.3, 8.8, BS, 0, 6.1, 0); ped.scale.y = 1; for (const sx of [-1, 1]) { const rf = box(tp, 6.2, .25, 9, BS3, sx * 2.9, 6.6, 0); rf.rotation.z = -sx * .2; }
    box(tp, 9, 3.6, .2, BS3, 0, 3, -3.4);
    const cr = new THREE.Mesh(new THREE.TorusGeometry(.6, .08, 6, 20, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: '#c9cfdc' })); cr.position.set(0, 6.2, 4.45); cr.rotation.z = Math.PI * .85; tp.add(cr);
    for (const sx of [-1.6, 1.6]) { const k = new THREE.Group(); k.position.set(sx, 6.1, 4.45); tp.add(k); box(k, .08, .6, .05, '#e2b84a', 0, 0, 0); cyl(k, .14, .05, '#e2b84a', 0, .32, 0, 10).rotation.x = Math.PI / 2; box(k, .2, .08, .05, '#e2b84a', .1, -.25, 0); }
    const st = new THREE.Group(); st.position.set(0, 1.1, -1.5); tp.add(st); cyl(st, .7, .6, BS2, 0, .3, 0, 10);
    for (let i = 0; i < 3; i++) { const f = new THREE.Group(); f.rotation.y = i / 3 * TAU; st.add(f); tcyl(f, .18, .28, 1.9, '#c8c4d0', 0, 1.55, .2, 7); ball(f, .16, '#d8d4e0', 0, 2.65, .22, 1); tcyl(f, .05, .05, .7, '#c8c4d0', .18, 1.9, .35, 4).rotation.x = -.5; }
    cols.push({ type: 'box', x: h.x, z: h.z - 10, hw: 6, hd: 4.6, rot: 0 });
    // the Door of Fire (the inner sanctum) and the Door of Light (the healer garden), with the two violet torches of the gate
    const door = (dx, dz, ry, C, glow) => { const d = grp(dx, dz, ry); for (const sx of [-1.1, 1.1]) box(d, .35, 3, .35, C, sx, 1.5, 0); box(d, 2.9, .4, .45, C, 0, 3.15, 0); const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.8), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); pl.position.set(0, 1.45, 0); d.add(pl); cols.push({ type: 'circle', x: h.x + dx + Math.cos(ry) * 1.1, z: h.z + dz - Math.sin(ry) * 1.1, r: .3 }, { type: 'circle', x: h.x + dx - Math.cos(ry) * 1.1, z: h.z + dz + Math.sin(ry) * 1.1, r: .3 }); return d; };
    door(0, -4.6, 0, BS2, '#ff7a2a'); door(10, 2, Math.PI / 2, '#eee8d8', '#fff1b0');
    brazier(-2.6, -3.6, ['#6a2aff', '#a66bff', '#f0e0ff'], '#a66bff', 1.5); brazier(2.6, -3.6, ['#6a2aff', '#a66bff', '#f0e0ff'], '#a66bff', 1.5);
    // the cauldron with its violet smoke, the scroll shelves, Hecate's black dogs
    const ca = grp(5, -1); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; box(ca, .06, .9, .06, '#3a3640', Math.cos(a) * .55, .45, Math.sin(a) * .55); } const bowl = ball(ca, .7, '#b0702f', 0, .9, 0, 1); bowl.scale.y = .6; cyl(ca, .62, .05, '#2a1840', 0, 1.2, 0, 14); col(5, -1, .8); h.smoke = { x: h.x + 5, z: h.z - 1, y: gy(5, -1) + 1.3, t: 0 };
    const sv = grp(-8.5, -2, Math.PI / 2); box(sv, 3, 2.4, .6, '#5e3d22', 0, 1.2, 0); for (let r = 0; r < 4; r++) { box(sv, 2.9, .06, .6, '#3e2816', 0, .35 + r * .55, .02); for (let k = 0; k < 7; k++) cyl(sv, .08, .5, k % 2 ? '#e7ddc4' : '#d8c8a0', -1.2 + k * .4, .5 + r * .55, .12, 6).rotation.z = Math.PI / 2; } cols.push({ type: 'box', x: h.x - 8.5, z: h.z - 2, hw: .4, hd: 1.5, rot: 0 });
    for (const [dx, dz, ry] of [[-3.5, -2.5, .4], [3.5, -2.5, -.4]]) { const d = makeDog(); recolor(d, [['#c8955a', '#1e1a22'], ['#5a3e26', '#141018'], ['#efe6d6', '#2a2430']]); d.root.position.set(h.x + dx, gy(dx, dz), h.z + dz); d.root.rotation.y = ry + Math.PI; root.add(d.root); }
    // the healer garden behind the Door of Light: the snake fountain, the stone beds of the sick, laurels
    put(PR.makeFountain(3), 17, 12, 0, .8);
    for (let i = 0; i < 3; i++) { const q = grp(13 + i * 3, 4.5, 0); box(q, 1, .5, 2.1, '#dcd3c0', 0, .25, 0); box(q, .9, .1, .5, '#eee8d8', 0, .55, -.75); col(13 + i * 3, 4.5, 1); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = grp(17 + Math.cos(a) * 8, 9 + Math.sin(a) * 6.5); ball(q, .7 + R() * .3, '#4f7a42', 0, .6, 0, 1); ball(q, .5, '#5e8a46', .3, 1.1, .2, 1); }
    for (let i = 0; i < 10; i++) { const q = grp(14 + R() * 7, 7 + R() * 7); ball(q, .09, ['#f2efe6', '#e8b8d8', '#fff1b0'][i % 3], 0, .15, 0, 0); }
  }
  // the dummy, its DPS meter
  const [ddx, ddz, kind] = h.dummy, dum = makeDummy(kind), dg = grp(ddx, ddz, Math.PI, { dyn: true }); dg.add(dum.root); col(ddx, ddz, .35);
  const D = dummyOf(g, h, dum, dg);
  PR.bake(stat, { keepGeo: true });
  let tt = 0;
  return {
    root, colliders: cols, lamps,
    update: (dt, t0) => {
      tt += dt;
      for (const p of live) p.update(dt, t0);
      for (const f of fires) { const k = Math.sin(tt * 13 + f.ph) * .12 + Math.sin(tt * 7.3 + f.ph * 2) * .08; f.a.scale.set(1 + k, 1 + k * 1.6, 1 + k); f.b.scale.set(1 - k, 1 + k, 1 - k); f.c.rotation.y = tt * 3; }
      if (h.gourds) for (const q of h.gourds) { q.pv.rotation.z = Math.sin(tt * 1.6 + q.ph) * .35; q.pv.rotation.x = Math.sin(tt * 1.1 + q.ph) * .12; }
      if (h.deer) for (const d of h.deer) { d.t -= dt; const r = d.c.root.position; if (d.t <= 0) { d.t = 4 + Math.random() * 6; const a = Math.random() * TAU, rr = Math.random() * 6; d.tx = d.home.x + Math.cos(a) * rr; d.tz = d.home.z + Math.sin(a) * rr; } const dx = d.tx - r.x, dz = d.tz - r.z, dd = Math.hypot(dx, dz), mv = dd > .4; if (mv) { r.x += dx / dd * 1.2 * dt; r.z += dz / dd * 1.2 * dt; d.c.root.rotation.y = Math.atan2(dx, dz); r.y = g.world.ground(r.x, r.z); } animateCritter(d.c, dt, { moving: mv, speed: .5 }); }
      if (h.smoke && (h.smoke.t -= dt) <= 0) { h.smoke.t = .18; g.fx?.spawn?.(new THREE.Vector3(h.smoke.x, h.smoke.y, h.smoke.z), 2, { colors: ['#a66bff', '#6a3a9a', '#d8c0ff'], speed: .5, life: 2.2, gravity: -1.1, size: .3, spread: .3 }); }
      if (h.id === 'marathon') ghosts(g, h, root, dt, tt);
      D.tick(dt);
    },
    dispose: () => { const i = g.dummies?.indexOf(D); if (i >= 0) g.dummies.splice(i, 1); for (const q of h.ghosts || []) q.rig.root.removeFromParent(); h.ghosts = []; },
  };
}
// the ghost hoplites of Marathon, at night only: a line of five drilling with their spears, pale and gold
function ghosts(g, h, root, dt, tt) {
  const night = !!g.world.sky?.isNight;
  if (night && !h.ghosts.length && !h.ghostFail) try { for (let i = 0; i < 5; i++) {
    const rig = makeHoplite(); const pale = (m) => { if (!m?.clone) return m; m = m.clone(); m.transparent = true; m.opacity = .38; m.depthWrite = false; m.color?.lerp?.(new THREE.Color('#e8d9a0'), .55); return m; }; rig.root.traverse((o) => { if ((o.isMesh || o.isSprite) && o.material) o.material = Array.isArray(o.material) ? o.material.map(pale) : pale(o.material); }); // (a material may be a list)
    const x = h.x - 6 + i * 3, z = h.z + 16; rig.root.position.set(x, g.world.ground(x, z), z); rig.root.rotation.y = 0; root.add(rig.root); h.ghosts.push({ rig, ph: i * .35 });
  } } catch (e) { h.ghostFail = true; console.warn('jobplaces ghosts', e); } // (once: never a failure every frame)
  if (!night && h.ghosts.length) { for (const q of h.ghosts) q.rig.root.removeFromParent(); h.ghosts = []; }
  for (const q of h.ghosts) { const k = Math.sin(tt * 1.6 + q.ph); q.rig.root.position.z = h.z + 16 + Math.max(0, k) * .5; if (q.rig.spear) q.rig.spear.rotation.x = -Math.max(0, k) * .9; animateRig(q.rig, dt, { moving: false }); }
}
// the training dummy (16.1): takes every blow (an arrow, an orb, a swing) like a foe, never falls, and shows her damage per
// second over the last five seconds; Autolycus' shows a blow from behind, Hecate's the element of each spell
export function dummyOf(g, h, dum, grp0) { // (exported: online/mastervil.js puts the hall's dummy in the master's village)
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const cx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv), spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); spr.scale.set(2.4, .6, 1); spr.position.set(0, 2.75, 0); spr.renderOrder = 5; grp0.add(spr);
  const draw = (txt) => { cx.clearRect(0, 0, 256, 64); cx.fillStyle = 'rgba(28,18,12,.72)'; cx.beginPath(); cx.roundRect ? cx.roundRect(8, 8, 240, 48, 12) : cx.rect(8, 8, 240, 48); cx.fill(); cx.strokeStyle = '#c9973f'; cx.lineWidth = 3; cx.stroke(); cx.fillStyle = '#fbe7a1'; cx.font = 'bold 26px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(txt, 128, 33); tex.needsUpdate = true; };
  const label = () => t(L('אימון · DPS', 'Training · DPS'));
  draw(label());
  const log = []; let wob = 0, shown = -1, idle = 99;
  const D = {
    dummy: true, pos: new THREE.Vector3(grp0.position.x, grp0.position.y, grp0.position.z), radius: .45, T: { height: 2.1, noStagger: true, hy: 1.3, heavy: true }, level: 1, hp: 1e9, maxHp: 1e9, story: true, mats: [], state: 'idle', facing: grp0.rotation.y, knock: new THREE.Vector3(),
    addDot() {}, slowBy() {}, alert() {},
    struck(s, extra) { D.level = g.hero?.level || 1; g.basicHit?.(D, s.mul, s.heavy, s.from, extra); },
    damage(amount, from, o = {}) {
      amount = Math.max(1, Math.round(amount)); log.push([g.time || 0, amount]); idle = 0; wob = 1;
      g.floatAt?.(D.pos, amount, o.crit ? 'crit' : 'dmg', 2.1);
      if (h.id === 'den' && from) { const a = Math.atan2(from.x - D.pos.x, from.z - D.pos.z), df = Math.abs(Math.atan2(Math.sin(a - D.facing), Math.cos(a - D.facing))); if (df > 2.2) g.floatAt?.(D.pos, t(L('מאחור!', 'Behind!')), 'crit', 2.7, { word: 'BEHIND' }); /* behindfont (Roy 19.11): the yellow BEHIND word */ }
      if (h.id === 'hecate' && o.el) g.floatAt?.(D.pos, t({ fire: L('אש', 'Fire'), frost: L('קרח', 'Frost'), lightning: L('ברק', 'Lightning'), poison: L('רעל', 'Poison'), shadow: L('צל', 'Shadow'), holy: L('אור', 'Holy') }[o.el] || L(o.el, o.el)), 'miss', 2.7);
      try { audioHit(); } catch { /* */ }
      return true;
    },
    dps() { const now = g.time || 0, l = log.filter(([t0]) => now - t0 <= 5); return l.length ? Math.round(l.reduce((a, [, n]) => a + n, 0) / Math.max(1, Math.min(5, now - l[0][0] + .6))) : 0; },
    tick(dt) {
      idle += dt; wob = Math.max(0, wob - dt * 3); dum.body.rotation.z = Math.sin((g.time || 0) * 20) * .12 * wob; dum.body.rotation.x = -wob * .1;
      const now = g.time || 0; while (log.length && now - log[0][0] > 5) log.shift();
      if (idle > 6) { if (shown !== -1) { shown = -1; draw(label()); } return; }
      const sum = log.reduce((a, [, n]) => a + n, 0), span = Math.max(1, Math.min(5, log.length ? now - log[0][0] + .6 : 1)), dps = Math.round(sum / span);
      if (dps !== shown) { shown = dps; draw(`DPS ${dps.toLocaleString()}`); }
    },
  };
  const audioHit = () => audio.sfxPlay('hit', { vol: .5 });
  (g.dummies ||= []).push(D);
  return D;
}
