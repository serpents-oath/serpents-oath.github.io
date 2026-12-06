// Roy 05.12 (CAMPAIGN ONLY): "add optional background quests that tell more of our story; worth doing even without EXP; make
// people want to keep playing after the game is finished: some optional quests between the chapters and some after."
// Design: /mnt/project-files/serpents-oath/sidequests-0512/SIDEQUESTS.md (approved by Roy 05.12). The quests, items, keepsakes and
// titles are js/sidequests_data.js; this module installs them on the campaign's page (main.js, before the hero and the quests are
// made; never online) and runs the small mechanics the design lists:
//   N1  a story person as giver: q.face (a NAMES key) speaks for the townsperson who gives the quest (quests.js talk);
//       Myrine, Philon and Doros appear so after their chapter (Roy: yes). Their name and voice; the townsperson's body
//   N2  a choice flag: q.flag gates a quest on a chapter's choice (the campfire memory picks one of three givers), q.vary swaps
//       its words by a flag or a beat (quests.js flagOk / vary)
//   N3  keepsakes: a quest's reward.keep goes to g.flags.sq.keep, kept forever (never an item: nothing sells, tosses or loses it),
//       read in the quest log (Keepsakes n / N); 20 of them open the shelf quest (g.flags.sq_keep20)
//   N4  titles: reward.title adds to g.flags.sq.titles; one is worn (g.flags.sq.title), chosen in the quest log (Titles)
//   N5  the save's difficulty tier (g.camp.id): a Heroes' Trial cape comes Normal (MORTAL), Epic (HERO) or Legendary (DEMIGOD,
//       TITAN), and the road's title names the tier ("Of the Road (TITAN)" only on a TITAN save)
//   N7  a race timer: q.race.par seconds over the quest's run of visits (g.flags.sq.race[id], game time while it is under way);
//       under par adds the title "Faster Than the Message"
//   N8  the world remembers: reward.world sets g.flags.sq.world[k]; the bronze hound sits by Val's gate in Elaia (qs_hound) and the
//       keepsake shelf stands in her yard (qs_shelf), each a world feature (overworld addFeature) baked to one mesh per material
//   Gear: reward.gear names a piece made by tools/campgear_data.mjs (js/campgear/data.js X, installed by campgear.js) or the wedding
//   dress (an outfit, look only); tierCape a Heroes' Trial cape (N5). A piece waits in g.flags.sq.owe until the satchel has room,
//   so a full satchel never loses it (campgear.js cgverify). Mounts: the existing ones (vehicles.js giveMount).
//   No EXP anywhere (q.noExp: quests.js settle gives 0). Online: nothing here is ever imported (main.js: !isOnline()).
// N6 (the boss-refight "echo arena" for the second phase of the Heroes' Trials) is NOT built: the chapter bosses live only in their
// chapters' stages (campaign/chapter.js C.boss), which close for good once a chapter ends; a refight outside them would need its own
// arena, boss loop and reward rules. The Trials end with the road's fire (phase 1), as the design allows.
// Cost (PERFORMANCE_RULES.md): a 1 Hz poll on integers (the owed pieces, the race clock adds dt every frame: one add); the two props
// are built once when she is near (world features, frozen), baked to a handful of draws, no per-frame work.
import { L } from './text.js';
import { t, NAMES } from './i18n.js';
import { ITEMS, GEAR, ITEM_BUILD } from './weapons.js';
import { matIcon } from './species/kit.js';
import { HEIRLOOMS } from './catalog.js';
import { DRESS_TONES, box, ball, cone, tcyl } from './models.js';
import * as PR from './props.js';
import * as THREE from './three.module.min.js';
import { addQuests } from './quests.js';
import { HALF } from './terrain.js';
import { storySites } from './story.js';
import { QS, QI, KEEP, TITLES, SONG, SHELF_AT } from './sidequests_data.js';

const TX = {
  keep: (n) => L(`<b>מזכרת:</b> ${n.he}`, `<b>Keepsake:</b> ${n.en}`),
  title: (n) => L(`<b>תואר חדש:</b> ${n.he}. אפשר לבחור אותו ביומן המשימות.`, `<b>New title:</b> ${n.en}. Choose it in the quest log.`),
  wait: (n) => L(`<b>מחכה לך כשיתפנה מקום בתרמיל:</b> ${n.he}`, `<b>Waiting for room in your satchel:</b> ${n.en}`),
  fast: L('<b>ניצחת את ההודעה.</b>', '<b>You beat the message.</b>'),
  shelf: L('מזכרות', 'Keepsakes'),
  noteKeep: (n) => L(`מזכרת: ${n.he}`, `Keepsake: ${n.en}`),
  noteTitle: (n) => L(`תואר: ${n.he}`, `Title: ${n.en}`),
};
// the quest items' shapes (species/kit.js matIcon: the drops' small models, in the item's own colour)
const QI_SHAPE = { qs_roye_tin: 'plate', qs_captain_shield: 'plate', qs_asphodel: 'leaf', qs_swallow_knot: 'spool', qs_swallow_figurehead: 'scrap',
  qs_fire_clay: 'pile', qs_kiln_stone: 'shard', qs_talos_nail: 'fang', qs_unsigned_contract: 'tablet', qs_doros_crook: 'branch', qs_sailor_token: 'medal',
  qs_eryx_adze: 'scrap', qs_ark_plank: 'scrap', qs_net_twine: 'spool', qs_lanterns: 'core', qs_shutter_pegs: 'bundle', qs_bronze_plate: 'plate',
  qs_wedding_wreath: 'leaf', qs_dragon_tooth: 'tooth', qs_fish: 'scale', qs_pan_reed: 'branch', qs_sluice_key: 'seal', qs_fennel_stalk: 'branch',
  qs_trial_token: 'medal', qs_firewood: 'bundle', qs_fire_fish: 'scale' };
const TIER_NAME = { mortal: 'MORTAL', hero: 'HERO', demigod: 'DEMIGOD', titan: 'TITAN' };
const TIER_GRADE = { mortal: 0, hero: 1, demigod: 2, titan: 2 };
const GRADE_SUF = ['', '_E', '_L'];

let G = null, UI = null;
const S0 = () => { const f = G.flags || (G.flags = {}); return f.sq || (f.sq = { keep: [], titles: [], title: null, race: {}, world: {}, owe: [] }); };
const tierOf = () => (G?.camp?.id && TIER_GRADE[G.camp.id] != null ? G.camp.id : 'hero');
// a title's words: the road's carries the tier it was earned on ("road:titan")
export function titleName(key) {
  const [id, tier] = String(key).split(':'), T = TITLES[id]; if (!T) return null;
  return T.tier && tier ? L(`${T.name.he} (${TIER_NAME[tier] || tier})`, `${T.name.en} (${TIER_NAME[tier] || tier})`) : T.name;
}
// the keepsake slots a save can fill (versions of one count once: the campfire promise)
export const keepSlots = () => new Set(Object.entries(KEEP).map(([id, k]) => k.slot || id));
// a keepsake's words, a song note with its line(s)
export function keepText(id) {
  const k = KEEP[id]; if (!k) return null;
  const lines = k.song === 'all' ? SONG : Number.isInteger(k.song) ? [SONG[k.song]] : [];
  return { name: k.name, text: k.text, lines };
}

// ---------------------------------------------------------------------------------------------- the yard's spots (story.js storySites)
// u across the yard, f toward the sea (story.js layout yd); read the first time a step needs it, after the story laid the house out
const SITES = {
  gate: (S) => S.yd(.9, 4.8), door: (S) => S.yd(-.6, -1.8), lamp: (S) => S.yd(-1.2, 3.3), yard: (S) => S.yd(1.2, .6),
  hound: (S) => S.yd(-.9, 6.8), shelf: (S) => S.yd(3.1, 3.3), lane: (S) => S.yd(0, 12),
};
const HOUND_AT = (S) => S.yd(-2.2, 6.6), SHELF_AT_POS = (S) => S.yd(3.2, 4.1); // (the hound outside the front wall, west of the gate; the shelf inside the front wall, east of it: story.js yard)
const site = (k) => { const S = storySites(), p = SITES[k](S); return p; };
function bindSite(s) {
  const k = s.site; let uv = null;
  Object.defineProperty(s, 'uv', { enumerable: true, configurable: true, get: () => { if (!uv) { const p = site(k); uv = [p.x / HALF, p.z / HALF]; } return uv; } });
  s.fixed = true;
}

// ---------------------------------------------------------------------------------------------- install (campaign only, before the quests)
export function installSideQuests(g, ui) {
  if (G) return g.side; G = g; UI = ui;
  Object.assign(NAMES, {
    sq_myrine: { n: L('מירינה', 'Myrine'), c: '#e8a05a' },
    sq_doros: { n: L('דורוס', 'Doros'), c: '#b8a070' },
  });
  for (const [id, [color, name, desc]] of Object.entries(QI)) {
    if (!ITEMS[id]) ITEMS[id] = { id, kind: 'quest', color, name, desc, stack: true, sideQuest: true };
    if (!ITEM_BUILD[id]) ITEM_BUILD[id] = (root) => matIcon(root, QI_SHAPE[id] || 'medal', color); // (its icon and its model on the ground: the drops' small shapes, species/kit.js)
  }
  // the wedding himation: a third dress for Val (an outfit, look only: weapons.js OUTFIT), dyed saffron (models.js DRESS_TONES)
  if (!DRESS_TONES.wedding) DRESS_TONES.wedding = '#e0b45a';
  if (!GEAR.sq_wedding_himation) {
    Object.defineProperty(GEAR, 'sq_wedding_himation', { enumerable: false, configurable: true, writable: true, value: { id: 'sq_wedding_himation', slot: 'body', outfit: 'wedding', rarity: 'common', origin: 'legendary', grade: 0,
      baseId: 'sq_wedding_himation', minLevel: 1, ilvl: 1, bonus: {}, authBonus: {}, affixes: [], gift: true, color: '#e0b45a', name: L('הימטיון החתונה', 'Wedding Himation'),
      desc: L('הבגד שלבשה בחתונה, צבוע זעפרן, עם זר זית רקום בשוליים. בלי שריון ובלי כוח: רק היא, ביום ההוא.', 'What she wore at the wedding, dyed saffron, an olive wreath worked at the hem. No armour and no strength: only her, on that day.'),
      iconURL: () => GEAR.val_dress?.iconURL?.() } });
    HEIRLOOMS.sq_wedding_himation = { cat: 'body' };
  }
  for (const q of QS) {
    q.noExp = true;
    for (const s of q.steps) if (s.site) bindSite(s);
    const R = q.reward, note = [];
    for (const k of R.keep || []) note.push(TX.noteKeep(KEEP[k].name));
    if (R.title) note.push(TX.noteTitle(TITLES[R.title].name));
    if (R.tierCape) Object.defineProperty(R, 'gear', { enumerable: true, configurable: true, get: () => [tierPiece(R.tierCape)] }); // (N5: the save's tier, read when shown and when paid)
    if (note.length) R.note = { he: note.map((x) => x.he).join(' · '), en: note.map((x) => x.en).join(' · ') };
  }
  addQuests(QS);
  g.questReward = reward;
  const api = g.side = { QS, KEEP, TITLES, keeps, titles, wear, titleName, keepText, keepSlots, state: S0, owed: () => S0().owe.slice(), tierPiece, poll, props: () => props };
  g.updaters?.push?.({ fn: tick });
  return api;
}

// ---------------------------------------------------------------------------------------------- rewards (quests.js complete -> g.questReward)
const tierPiece = (id) => id + GRADE_SUF[TIER_GRADE[tierOf()]];
function reward(q) {
  if (!q?.id?.startsWith('qs_')) return;
  const st = S0(), R = q.reward, say = (x, ms = 5000) => UI?.toast?.(t(x), ms);
  for (const id of R.gear || []) owe(id);
  for (const k of R.keep || []) if (KEEP[k] && !st.keep.includes(k)) { st.keep.push(k); say(TX.keep(KEEP[k].name)); }
  if (keepCount() >= SHELF_AT) G.flags.sq_keep20 = 1;
  if (R.title) earn(TITLES[R.title].tier ? `${R.title}:${tierOf()}` : R.title);
  if (q.race) { const s = st.race[q.id] ?? Infinity; if (s <= q.race.par) { say(TX.fast, 4000); earn('faster'); } }
  if (R.mount) G.vehicles?.giveMount?.(R.mount);
  if (R.world) { st.world[R.world] = 1; placeProps(true); }
  poll(); G.autosave?.();
}
function earn(key) {
  const st = S0(); if (st.titles.includes(key)) return;
  st.titles.push(key); if (!st.title) st.title = key;
  const n = titleName(key); if (n) UI?.toast?.(t(TX.title(n)), 6000);
}
function owe(id) { const st = S0(); if (!st.owe.includes(id)) st.owe.push(id); }
const keepCount = () => { const st = S0(), seen = new Set(); for (const k of st.keep) seen.add(KEEP[k]?.slot || k); return seen.size; };
// the quest log's lists (questlog.js)
function keeps() { const st = S0(); return { have: st.keep.filter((k) => KEEP[k]).map((id) => ({ id, ...keepText(id), color: KEEP[id].color })), n: keepCount(), of: keepSlots().size }; }
function titles() { const st = S0(); return { list: st.titles.map((key) => ({ key, name: titleName(key), worn: st.title === key })).filter((x) => x.name), worn: st.title ? titleName(st.title) : null }; }
function wear(key) { const st = S0(); if (key && !st.titles.includes(key)) return false; st.title = key || null; G.autosave?.(); return true; }

// ---------------------------------------------------------------------------------------------- the 1 Hz poll and the race clock
let acc = 0, waitSaid = '';
function tick(dt) {
  if (!G.flags || !G.quests) return true;
  const st = S0();
  for (const q of RACES) if (G.quests.act[q.id]) st.race[q.id] = (st.race[q.id] || 0) + dt; // (N7: game time while the race is under way)
  acc += dt; if (acc < 1) return true; acc = 0;
  poll(); placeProps(false);
  return true;
}
const RACES = QS.filter((q) => q.race);
// owed pieces go into the satchel once there is room (never onto the ground: the ground is not saved)
function poll() {
  const st = S0(); if (!st.owe.length || !G.hero) return;
  const left = [];
  for (const id of st.owe) {
    if (G.satchelFits && !G.satchelFits(id, 1)) { left.push(id); continue; }
    G.give?.(id, 1);
  }
  const was = st.owe.length; st.owe = left;
  if (left.length) { const k = left.join(); if (k !== waitSaid) { waitSaid = k; const d = GEAR[left[0]] || null; UI?.toast?.(t(TX.wait(d?.name || L(left[0], left[0]))), 6000); } }
  if (was !== left.length) G.autosave?.();
}

// ---------------------------------------------------------------------------------------------- N8: the world remembers
// Built as world features (overworld.js addFeature: made when she is near, frozen, dropped when far), each baked (props.js bake) to one
// mesh per material kind: the hound a few draws, the shelf a few (its keepsakes are small parts of the same bake).
const props = { hound: null, shelf: null, shelfN: -1, shelfIt: null };
function placeProps(now) {
  const W = G.world; if (!W?.addFeature || !G.flags) return;
  const st = S0(), S = storySites();
  if (st.world.hound && !props.hound) {
    const at = HOUND_AT(S);
    props.hound = W.addFeature({ id: 'sq_hound', x: at.x, z: at.z, r: 140, build: () => {
      const root = houndStatue(); root.position.set(at.x, W.ground(at.x, at.z), at.z); root.rotation.y = S.sea + .5;
      const baked = PR.bake(root); baked.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
      return { root: baked, colliders: [{ type: 'circle', x: at.x, z: at.z, r: .75 }] };
    } });
  }
  if (st.world.shelf) {
    const n = keepCount();
    if (props.shelf && n !== props.shelfN && props.shelf.built) W.unbuild(props.shelf); // (a keepsake more: built again, once)
    props.shelfN = n;
    if (!props.shelf) {
      const at = SHELF_AT_POS(S);
      props.shelf = W.addFeature({ id: 'sq_shelf', x: at.x, z: at.z, r: 120, build: () => {
        const root = shelf(S0().keep); root.position.set(at.x, W.ground(at.x, at.z), at.z); root.rotation.y = S.sea + Math.PI; // (its face to the yard)
        const baked = PR.bake(root); baked.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
        return { root: baked, colliders: [{ type: 'box', x: at.x, z: at.z, hw: .7, hd: .25, rot: -S.sea }] };
      }, onBuilt: () => { if (!props.shelfIt) props.shelfIt = G.addInteract({ pos: { x: at.x, z: at.z }, label: TX.shelf, r: 2.4, h: 1.6, onUse: () => G.questLog?.open?.('keep') }); },
      onUnbuilt: () => { if (props.shelfIt) { G.removeInteract(props.shelfIt); props.shelfIt = null; } } });
    }
  }
  void now;
}
// the bronze hound of chapter 5, sitting on a low plinth, its amber eye a soft light (ch05.js makeBronzeHound's look, sitting)
function houndStatue() {
  const root = new THREE.Group(), B = '#a8763a', B2 = '#7a5226', D = '#3a2c20', AM = '#ffb040', ST = '#cfc2a2';
  box(root, 1.3, .3, 1.7, ST, 0, .15, 0);
  const torso = ball(root, .34, B, 0, .9, -.05, 1); torso.scale.set(.86, 1.05, 1.2); torso.rotation.x = -.5;
  for (let i = 0; i < 3; i++) box(root, .46, .05, .09, B2, 0, 1.12 - i * .12, -.25 - i * .06);
  for (const s of [-1, 1]) { ball(root, .15, B2, s * .2, .95, .12, 1); tcyl(root, .08, .08, .05, D, s * .27, .78, -.2, 8).rotation.z = Math.PI / 2; }
  ball(root, .2, B, 0, 1.38, .25, 1).scale.set(1, .9, 1.1);
  box(root, .15, .12, .28, B2, 0, 1.32, .48); box(root, .13, .03, .26, D, 0, 1.24, .48);
  for (const s of [-1, 1]) { box(root, .05, .035, .02, AM, s * .08, 1.43, .43, { basic: true, noShadow: true }); cone(root, .055, .2, B2, s * .1, 1.58, .2, 4); }
  for (const [x, z] of [[-.15, .3], [.15, .3]]) { tcyl(root, .06, .05, .55, B, x, .58, z, 6); box(root, .1, .05, .14, B2, x, .32, z + .03); }
  for (const x of [-.2, .2]) { box(root, .16, .12, .42, B, x, .38, -.3); }
  tcyl(root, .035, .02, .5, D, 0, .45, -.6, 5).rotation.x = -1.3;
  return root;
}
// the shelf: two posts and three boards, and on them one small thing for each keepsake (its own colour)
function shelf(keep) {
  const root = new THREE.Group(), WD = '#8a6a44', WD2 = '#6e5236';
  for (const x of [-.66, .66]) box(root, .07, 1.5, .3, WD2, x, .75, 0);
  for (const y of [.35, .8, 1.25]) box(root, 1.4, .05, .32, WD, 0, y, 0);
  box(root, 1.4, .06, .04, WD2, 0, 1.5, -.14);
  const list = keep.filter((k) => KEEP[k]);
  list.forEach((k, i) => {
    const row = Math.floor(i / 9), col = i % 9, x = -.56 + col * .14, y = [.35, .8, 1.25][Math.min(2, row)] + .025, c = KEEP[k].color;
    if (i % 3 === 0) ball(root, .045, c, x, y + .045, 0, 0);
    else if (i % 3 === 1) box(root, .07, .1, .05, c, x, y + .05, 0);
    else tcyl(root, .035, .03, .09, c, x, y + .045, 0, 6);
  });
  return root;
}
