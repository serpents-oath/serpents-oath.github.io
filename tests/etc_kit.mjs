// ETC (Roy 19.11, js/etc.js): the tables of tests/etc_names.mjs, read in node with no browser.
// Run as a child process, one per mode (js/mode.js reads the address once, at import):
//   node tests/etc_kit.mjs <campaign|online> [root]      prints one JSON object on stdout
// It boots the monster tables in the order of js/main.js startGame (bosses, the Underworld's, the bestiary, the species,
// the Hamadryad, decorateOld, online: the online bestiary's rows, then registerItems), adds the online quests the way their
// modules do, and reports: every item (kind, names, whether it has a model), every species' drop table, the smiths'
// prices, the gear tables (js/drops.js DROPS and seeded rolls of lootFor, killDrops and bossDrops), the quests' collect
// steps, and for every material and trophy the parts its model is built from (ITEM_BUILD run on an empty group).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const mode = process.argv[2] === 'online' ? 'online' : '';
const ROOT = process.argv[3] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = (f) => pathToFileURL(path.join(ROOT, 'js', f)).href;

// ---- a page's globals, as little as the modules ask for at import
const noop = () => {};
const ctx = new Proxy({}, { get: (t, k) => (k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'canvas' ? { width: 64, height: 64 } : noop), set: () => true });
const el = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : k === 'getContext' ? () => ctx : k === 'classList' ? { add: noop, remove: noop, toggle: noop, contains: () => false } : k === 'children' || k === 'childNodes' ? [] : k === Symbol.toPrimitive ? () => '' : k === 'width' || k === 'height' ? 64 : el()), apply: () => el(), set: () => true });
const q = mode ? '?mode=' + mode : '';
globalThis.location = { search: q, href: 'http://localhost/index.html' + q, hash: '', pathname: '/index.html', origin: 'http://localhost', protocol: 'http:', host: 'localhost', hostname: 'localhost' };
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), key: () => null, length: 0 };
globalThis.sessionStorage = globalThis.localStorage;
globalThis.document = { createElement: () => el(), createElementNS: () => el(), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop, body: el(), head: el(), documentElement: el(), hidden: false, visibilityState: 'visible', cookie: '', fonts: { ready: Promise.resolve(), add: noop } };
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.addEventListener = noop; globalThis.removeEventListener = noop;
try { Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'en', languages: ['en'], maxTouchPoints: 0, hardwareConcurrency: 4, getGamepads: () => [], platform: 'x' }, configurable: true }); } catch { /* as it is */ }
globalThis.requestAnimationFrame = noop; globalThis.cancelAnimationFrame = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
globalThis.Image = class { set src(v) {} }; globalThis.Audio = class { play() { return Promise.resolve(); } pause() {} };
globalThis.AudioContext = undefined; globalThis.devicePixelRatio = 1; globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx; } };
globalThis.HTMLCanvasElement = class {}; globalThis.HTMLElement = class {};
globalThis.screen = { width: 1280, height: 720 }; globalThis.history = { replaceState: noop, pushState: noop };
const log = console.log; console.log = (...a) => console.error(...a); // (stdout carries the JSON alone)
console.warn = noop;

// ---- the monster tables, in main.js's order
const THREE = await import(R('three.module.min.js'));
const { ETYPES, registerMonsters } = await import(R('entities.js'));
const g = { flags: {}, enemyClass: {} };
(await import(R('boss.js'))).registerBosses(g);
(await import(R('underfoes.js'))).registerUnderfoes(g);
const B = await import(R('bestiary.js')); registerMonsters(B.MONSTERS);
const MD = await import(R('monsterdb.js')), W = await import(R('weapons.js')), SH = await import(R('shops.js')), K = await import(R('species/kit.js')), RP = await import(R('rpg.js')), DR = await import(R('drops.js'));
const MON = MD.buildSpecies(); registerMonsters(MON);
for (const [id, M] of Object.entries(MON)) if (!B.BESTIARY[id]) B.BESTIARY[id] = { name: M.name, info: M.info, cls: M.stats.kind, r33: true };
(await import(R('hamadryad.js'))).registerHamadryad(ETYPES, B.BESTIARY);
MD.decorateOld(ETYPES, B.BESTIARY);
if (mode) {
  const OB = await import(R('online/bestiary.js')), AB = await import(R('species/abilities.js')), SL = await import(R('species/list.js'));
  OB.register({ ETYPES, META: MD.META, BESTIARY: B.BESTIARY, SPECIES: SL.SPECIES, PLANS: K.PLANS, ABIL: AB.ABIL, FEATS: AB.FEATS });
}
MD.registerItems(W.ITEMS, W.ITEM_BUILD, SH.SELL, K.matIcon);

// ---- the quests (online: the jobs', the island's, the lessons' and the tutorial's are added by their own modules)
const QM = await import(R('quests.js'));
if (mode) {
  const perm = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : perm()), apply: () => perm(), set: () => true, construct: () => perm() });
  const tryIt = async (f) => { try { await f(); } catch { /* a module that needs the page: its quests are not counted */ } };
  await tryIt(async () => (await import(R('online/jobs/rogue_quests.js'))).addRogueQuests());
  for (const [m, fn] of [['online/jobquests.js', 'installJobQuests'], ['online/jobs/warrior_quests.js', 'installWarriorQuests'], ['online/jobs/archer_quests.js', 'installArcherQuests'], ['online/jobs/mage_quests.js', 'installMageQuests'], ['online/jobs/mobility_quest.js', 'installMobilityQuest'], ['online/kneelshot.js', 'installKneelShot'], ['online/lessons.js', 'installLessons'], ['online/tutorial.js', null], ['online/jobs/ult_long.js', null]]) {
    await tryIt(async () => { const M = await import(R(m)); for (const f of fn ? [fn] : Object.keys(M).filter((k) => /^install/.test(k))) { try { M[f](g, perm()); } catch { /* needs the page */ } } });
  }
  await tryIt(async () => QM.addQuests((await import(R('online/startisle/content.js'))).islandQuests()));
}

// ---- the report
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const out = { mode: mode || 'campaign', items: {}, meta: {}, sell: SH.SELL, drops: JSON.parse(JSON.stringify(DR.DROPS)), rolls: {}, collect: [], late: {} };
const sigOf = (id) => { // the parts of an item's model: what its silhouette is made of
  const f = W.ITEM_BUILD[id]; if (typeof f !== 'function') return null;
  try {
    const root = new THREE.Group(); f(root); const parts = []; let bad = false, glow = 0;
    root.updateMatrixWorld(true);
    root.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.parameters || {}, s = m.scale, e = m.matrixWorld.elements; if (e.some((v) => !Number.isFinite(v))) bad = true; if (m.material?.isMeshBasicMaterial) glow++;
      parts.push(m.geometry.type.replace('Geometry', '') + ':' + Object.values(p).map((v) => (typeof v === 'number' ? +v.toFixed(3) : '')).join(',') + '@' + [s.x, s.y, s.z].map((v) => +v.toFixed(3)).join(',')); });
    return { n: parts.length, bad, glow, gold: (() => { let k = 0; root.traverse((m) => { if (m.isMesh && m.material?.color?.getHexString() === 'e0b040') k++; }); return k; })(), sig: parts.sort().join('|') };
  } catch (e) { return { n: 0, bad: true, err: String(e.message || e) }; }
};
for (const [id, I] of Object.entries(W.ITEMS)) out.items[id] = { kind: I.kind, name: I.name, rarity: I.rarity ?? null, monster: !!I.monster, stack: !!I.stack, price: SH.SELL[id] ?? null, model: I.kind === 'trophy' ? sigOf(id) : undefined };
for (const [id, M] of Object.entries(MD.META)) out.meta[id] = { name: M.name, drops: M.drops, family: M.family, lv: M.fixedLv ?? null, base: M.base || null, ai: true };
for (const id of ['mormo', 'isleDrowned', 'isleSquall', 'isleCyclops', 'isleEcholing']) { // (the kinds registered after the catalog: what a kill leaves, and that they are still no species)
  const r = rng(7), got = {}; for (let i = 0; i < 4000; i++) for (const [d] of MD.dropsFor({ type: id, level: 20 }, r)) got[d] = (got[d] || 0) + 1;
  out.late[id] = { meta: !!MD.META[id], got };
}
for (const lv of [1, 9, 10, 25, 60, 120, 300]) for (const elite of [false, true]) for (const hero of [lv, lv + 40]) {
  const r = rng(lv * 131 + (elite ? 7 : 0) + hero), a = [];
  for (let i = 0; i < 400; i++) { a.push(RP.lootFor('wolf', lv, r, elite, hero).map((d) => d.join('*')).join('+')); a.push(DR.killDrops(lv, r, elite, hero).map((d) => d.join('*')).join('+')); }
  for (const kind of ['boss', 'giant', 'cave']) for (let i = 0; i < 40; i++) { try { a.push(DR.bossDrops(kind, lv, r, hero).map((d) => d.join('*')).join('+')); } catch { a.push('x'); } }
  let h = 2166136261; for (const ch of a.join(';')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); out.rolls[`${lv}:${elite}:${hero}`] = h >>> 0;
}
for (const Q of QM.QUESTS) (Q.steps || []).forEach((s, i) => { if (s.k === 'collect') out.collect.push({ q: Q.id, i, item: s.item, n: s.n, hunt: s.hunt || null, own: !!(s.scatter || s.elites || s.drop || s.questItem || s.feed || s.herd), at: s.at || null, text: s.text || null }); });
out.quests = QM.QUESTS.length;
process.stdout.write(JSON.stringify(out) + '\n', () => process.exit(0)); // (a pipe is written in pieces: leave only once it is all out)
