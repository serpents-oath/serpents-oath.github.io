// Page-side extractor for tools/site/wiki-gen.mjs: runs inside the live game (index.html?play=1...) and reads the game's own
// data modules and running world into one JSON for the website's wiki, plus pictures (data URLs) drawn with the game's own
// renderer. Every section is optional: a module that does not exist yet (js/monsterdb.js, js/skilltree.js...) or a field
// that moved is skipped and noted in `warnings`, so the generator can be re-run as the game changes.
//   const X = await import('/tools/site/wiki-extract.js'); const { data, images } = await X.extract({ portraits: true });
import * as THREE from '../../js/three.module.min.js';

const L = (he, en) => ({ he: he ?? en ?? '', en: en ?? he ?? '' });
const opt = async (p) => { try { return await import(p); } catch (e) { return null; } };
const nm = (x) => (x == null ? null : typeof x === 'string' ? L(x, x) : x.he != null || x.en != null ? L(x.he, x.en) : null);
const nm3 = (x) => (x == null ? null : typeof x === 'string' ? L(x, x) : (x.he != null || x.en != null) ? (x.es ? { ...L(x.he, x.en), es: x.es } : L(x.he, x.en)) : null); // (keeps the Spanish where the game has it)
const r1 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10);
const r3 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 1000) / 1000);
const W = []; // warnings
const warn = (where, e) => { W.push(`${where}: ${e?.message || e}`); console.warn('[wiki]', where, e); };
async function part(name, fn) { try { return await fn(); } catch (e) { warn(name, e); return null; } }
const tick = () => new Promise((r) => setTimeout(r, 0));

// ---------------------------------------------------------------- pictures: the game's pixel renderer, bigger than its 48px icons
let PR = null;
async function portraitRig(size) {
  if (PR && PR.size === size) return PR;
  const R0 = await import('../../js/render.js');
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const R = R0.createRenderer(canvas, { fixed: [size, size], alpha: true, shadows: false, fov: 12, outlinePx: 1 });
  try { R.post.uniforms.vig.value = 0; R.post.uniforms.dither.value = .3; R.post.uniforms.sat.value = 1.12; } catch (e) { /* older post */ }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e8', '#4a3a58', 1.45));
  const key = new THREE.DirectionalLight('#fff1dc', 1.9); key.position.set(-4, 6, 7); scene.add(key);
  const rim = new THREE.DirectionalLight('#bcd4ff', 1.0); rim.position.set(5, 2, -4); scene.add(rim);
  const holder = new THREE.Group(); scene.add(holder);
  const out = document.createElement('canvas'); out.width = out.height = size;
  PR = { size, R, scene, holder, canvas, out, ctx: out.getContext('2d', { willReadFrequently: true }), outlineMat: R0.outlineMat };
  return PR;
}
// obj is posed already; it is turned to a three-quarter view, fitted and drawn; returns a PNG data URL
async function portrait(obj, { size = 96, yaw = -.55, pitch = .32, margin = 1.08 } = {}) {
  const I = await portraitRig(size);
  const turn = new THREE.Group(); turn.add(obj); turn.rotation.y = yaw;
  const tilt = new THREE.Group(); tilt.add(turn); tilt.rotation.x = pitch;
  const content = new THREE.Group(); content.add(tilt); I.holder.add(content);
  I.scene.updateMatrixWorld(true);
  const bb = new THREE.Box3(), v = new THREE.Vector3();
  obj.traverse((m) => {
    if (!m.isMesh || m.userData?.outline || !m.visible) return;
    let vis = true; for (let q = m; q; q = q.parent) if (q.visible === false) { vis = false; break; } if (!vis) return;
    const pos = m.geometry?.attributes?.position; if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) bb.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
  });
  if (bb.isEmpty()) { I.holder.remove(content); return null; }
  const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), s = 2 / Math.max(sz.x, sz.y, .01);
  content.scale.setScalar(s); content.position.copy(c).multiplyScalar(-s);
  const cam = I.R.camera; cam.position.set(0, 0, margin / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) + 2); cam.lookAt(0, 0, 0);
  const om = I.outlineMat, ov = om?.visible; if (om) om.visible = false;
  try { I.R.render(I.scene); } finally { if (om) om.visible = ov; I.holder.remove(content); }
  const ctx = I.ctx; ctx.clearRect(0, 0, size, size); ctx.drawImage(I.canvas, 0, 0);
  ink(ctx, size);
  return I.out.toDataURL('image/png');
}
function ink(ctx, N) { // 1px dark outline round the opaque pixels (as the game's icons)
  const img = ctx.getImageData(0, 0, N, N), d = img.data, op = (x, y) => x >= 0 && y >= 0 && x < N && y < N && d[(y * N + x) * 4 + 3] > 128, add = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!op(x, y) && (op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1))) add.push((y * N + x) * 4);
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 128 ? 255 : 0;
  for (const i of add) { d[i] = 26; d[i + 1] = 16; d[i + 2] = 12; d[i + 3] = 255; }
  ctx.putImageData(img, 0, 0);
}
// a monster / NPC rig in its idle pose
function idle(rig, animate, st = {}) {
  const S = { moving: false, speed: 0, windup: -1, attackT: -1, flinch: 0, stagger: 0, ...st };
  for (let i = 0; i < 4; i++) { try { animate?.(rig, 1 / 30, S); } catch (e) { break; } }
  return rig;
}

// ---------------------------------------------------------------- the extraction
export async function extract(o = {}) {
  const g = window.__g, images = {}, img = (k, url) => { if (url) { images[k] = url; return k; } return null; };
  const T = await import('../../js/terrain.js');
  const ENT = await import('../../js/entities.js');
  const WPN = await import('../../js/weapons.js');
  const RPG = await opt('../../js/rpg.js');
  const CAT = await opt('../../js/catalog.js');
  const PROG = await opt('../../js/progress.js');
  const SELL_T = await opt('../../js/shops.js');
  const UPD = await opt('../../js/update.js');
  const I18N = await opt('../../js/i18n.js');
  const BEST = await opt('../../js/bestiary.js');
  const ML = await opt('../../js/mlevels.js'); // (the mini-boss leaders' +4, Roy 29.10)
  const DB = await opt('../../js/monsterdb.js'); // round 33 (MONSTERS spec): ~170 species; shape not fixed yet, read generically
  const D = { generated: new Date().toISOString(), build: UPD?.BUILD_ROUND ?? null, maxLevel: PROG?.MAX_LEVEL ?? 300 };
  const placeName = (id) => nm(T.PLACES[id]?.name) || L(id, id);

  // ------------------------------------------------ places, regions and the map
  D.places = await part('places', () => Object.entries(T.PLACES).filter(([, p]) => p.x != null).map(([id, p]) => ({
    id, kind: p.kind, name: nm(p.name), sub: nm(p.sub), x: Math.round(p.x), z: Math.round(p.z), r: p.r,
    level: RPG?.regionLevel ? Math.round(RPG.regionLevel(p.x, p.z)) : null,
  })));
  D.half = T.HALF;
  D.map = await part('map', async () => {
    const M = g.map; if (!M) return null;
    if (!M.done) { M.startBuilding?.(); for (let i = 0; i < 1200 && !M.done; i++) await new Promise((r) => setTimeout(r, 100)); }
    const c = M.image || M.canvas; if (!c) return null;
    let url = null; try { url = c.toDataURL('image/png'); } catch (e) { warn('map image', e); }
    return { img: img('map', url), bounds: M.bounds, size: c.width };
  });
  D.markers = await part('markers', () => (g.map?.markers?.() || []).filter((m) => m.kind && m.x != null && !/^(quest|qoffer|qlock|story|tutshop|horse)$/.test(m.kind) && !String(m.id).startsWith('pin_'))
    .map((m) => ({ id: m.id, kind: m.kind, x: Math.round(m.x), z: Math.round(m.z) })));

  // ------------------------------------------------ monsters
  const BIOME = { SEA: L('ים', 'Open sea'), BEACH: L('חופים', 'Beaches'), MEADOW: L('אחו', 'Meadows'), OLIVE: L('מטעי זיתים', 'Olive groves'), FOREST: L('יערות', 'Forests'),
    PINE: L('יערות אורן', 'Pine woods'), SCRUB: L('חורש יבש', 'Dry scrub'), ROCK: L('גבעות סלע', 'Rocky hills'), SNOW: L('פסגות מושלגות', 'Snowy peaks'), MARSH: L('ביצות', 'Marshes'),
    DARK: L('אדמות אפלות', 'Dark lands'), GARDEN: L('גנים קסומים', 'Enchanted gardens'), VOLCANIC: L('אדמה געשית', 'Volcanic land'), HEROES: L('דרך הגיבורים המתים', 'Road of Dead Heroes'),
    FARM: L('שדות וחוות', 'Farmland'), ROAD: L('צידי הדרכים', 'Roadsides') };
  D.biomes = Object.entries(T.B || {}).map(([k, v]) => ({ id: k.toLowerCase(), n: v, name: BIOME[k] || L(k, k) }));
  const biomeById = Object.fromEntries((D.biomes || []).map((b) => [b.n, b]));
  // Roy 29.10 (the wiki's level bands): the levels each land is met at (the world sampled every 60 m, the story's floor at its start;
  // the 5th to 95th in a hundred), so a kind that lives by its land and not a region still has a level range to be banded by
  await part('biome levels', () => {
    const H = T.HALF || 2000, acc = {};
    for (let x = -H; x <= H; x += 60) for (let z = -H; z <= H; z += 60) { const h = T.heightAt(x, z), b = T.biomeAt(x, z, h); (acc[b] ||= []).push(RPG.monsterLevel(x, z, 0)); }
    for (const b of D.biomes) { const l = (acc[b.n] || []).sort((a, c) => a - c); if (l.length) b.level = [l[Math.floor(l.length * .05)], l[Math.min(l.length - 1, Math.floor(l.length * .95))]]; }
  });
  // where each kind lives: the spawner's own tables, read through its methods (biome lists by sampling, regions from regionAt)
  const where = {}; // id -> { biomes: {b: {day, night}}, regions: Set, elite: Set(biome/region) }
  const W0 = (id) => (where[id] ||= { biomes: {}, regions: {}, eliteIn: [] });
  D.regions = await part('spawn regions', () => {
    const sp = g.spawner; if (!sp?.regionAt) return [];
    const seen = new Map();
    for (const [pid, p] of Object.entries(T.PLACES)) {
      if (p.x == null) continue;
      const r = sp.regionAt(p.x, p.z); if (!r?.R || r.k < 1 || !r.R.at?.includes(pid)) continue;
      if (!seen.has(r.R)) seen.set(r.R, r.R);
    }
    return [...seen.values()].map((R) => {
      const tot = (R.list || []).reduce((s, e) => s + e[1], 0) || 1;
      for (const [id, w, a, b] of R.list || []) W0(id).regions[R.id] = { share: r3((w / tot) * (R.mix || 1)), pack: [a, b] };
      if (R.elite) W0(R.elite).eliteIn.push({ region: R.id });
      const lv = R.at.map((pid) => T.PLACES[pid]).filter((p) => p?.x != null).map((p) => RPG?.regionLevel?.(p.x, p.z) || 1);
      return { id: R.id, places: R.at, name: L(R.at.map((p) => placeName(p).he).join(', '), R.at.map((p) => placeName(p).en).join(', ')), density: R.dens, mix: R.mix, elite: R.elite || null,
        level: lv.length ? [Math.round(Math.min(...lv)), Math.round(Math.max(...lv))] : null, kinds: (R.list || []).map((e) => e[0]) };
    });
  });
  await part('spawn biomes', () => {
    const sp = g.spawner; if (!sp?.pick) return;
    const rnd0 = Math.random;
    for (const b of D.biomes) {
      for (const night of [false, true]) {
        const cnt = {}; let n = 0;
        for (let i = 0; i < 1500; i++) { const e = sp.pick(b.n, night); if (!e) break; cnt[e[0]] = (cnt[e[0]] || 0) + 1; n++; }
        for (const [id, c] of Object.entries(cnt)) { const B = (W0(id).biomes[b.id] ||= {}); B[night ? 'night' : 'day'] = r3(c / n); }
      }
      // the biome's elite: force the elite roll once (no region, cooldown off, the dice at 0)
      try {
        let got = null; const mk = sp.make, ra = sp.regionAt, cd = sp.eliteCd;
        sp.make = (type, x, z, q) => { if (q?.elite) got = type; return null; }; sp.regionAt = () => null; sp.eliteCd = 0; Math.random = () => 0;
        try { sp.spawnPack(0, 0, b.n, false); } finally { Math.random = rnd0; sp.make = mk; sp.regionAt = ra; sp.eliteCd = cd; }
        if (got) W0(got).eliteIn.push({ biome: b.id });
      } catch (e) { warn('elite of ' + b.id, e); }
    }
  });
  const CLS = { beast: L('חיות', 'Beasts'), folk: L('בני אדם ועמים', 'Folk'), undead: L('מתים־חיים', 'Undead'), spirit: L('רוחות', 'Spirits'), construct: L('מבנים חיים', 'Constructs'),
    crawler: L('זוחלים וחרקים', 'Crawlers'), sea: L('יצורי ים', 'Sea creatures'), sky: L('יצורי שמיים', 'Sky creatures'), myth: L('יצורים מיתולוגיים', 'Mythic beasts'),
    giant: L('ענקים', 'Giants'), boss: L('בוסים', 'Bosses'), underworld: L('השאול', 'The Underworld'), other: L('אחרים', 'Others') };
  D.monsterClasses = Object.entries(CLS).map(([id, name]) => ({ id, name }));
  const SHOT = { wisp: L('אור נוהה', 'pale wisps'), feather: L('נוצות', 'feathers'), bone: L('עצמות', 'bones'), rock: L('אבנים', 'stones'), boulder: L('סלעים', 'boulders'),
    venom: L('ארס', 'venom'), sting: L('עוקץ', 'stings'), spear: L('חניתות', 'spears'), arrow: L('חיצים', 'arrows') };
  const UF = await opt('../../js/underfoes.js'), ISLE = await opt('../../js/isle_foes.js'), BOSS = await opt('../../js/boss.js');
  const dbList = await part('monsterdb', () => {
    if (!DB) return null;
    const cands = Object.values(DB).filter((v) => v && typeof v === 'object');
    let best = null;
    for (const v of cands) { const arr = Array.isArray(v) ? v : Object.entries(v).map(([id, x]) => (x && typeof x === 'object' ? { id, ...x } : null)).filter(Boolean); if (arr.length && arr.filter((x) => x.id).length > (best?.length || 0)) best = arr; }
    return best;
  });
  const dbBy = Object.fromEntries((dbList || []).map((x) => [x.id, x]));
  const levels = [1, 5, 10, 20, 30, 50, 75, 100, 150, 200, 250, 300].filter((l) => l <= D.maxLevel);
  D.monsterLevels = levels;
  D.monsters = [];
  await part('monsters', async () => {
    const ids = [...new Set([...Object.keys(ENT.ETYPES), ...Object.keys(dbBy)])];
    for (const id of ids) {
      const E = ENT.ETYPES[id] || {}, B = BEST?.BESTIARY?.[id], X = dbBy[id] || {};
      const name = nm(X.name) || nm(B?.name) || nm(E.name); if (!name) continue;
      const boss = !!(E.boss || BOSS?.BOSSES?.[id]), under = !!UF?.UNDERFOES?.[id], isle = !!ISLE?.FOES?.[id];
      const cls = X.family || X.cls || X.class || (boss ? 'boss' : B?.cls || (under ? 'underworld' : isle ? 'sea' : 'other'));
      const m = { id, name, info: nm(X.desc || X.description || X.info) || nm(B?.info) || null, title: nm(E.title), cls: CLS[cls] ? cls : 'other', boss, elite: !!(E.elite || X.elite), story: id === 'mimic' || boss || isle,
        flying: !!E.flying, swims: !!E.swims, ranged: E.ranged ? (nm(SHOT[E.ranged.kind]) || L(E.ranged.kind, E.ranged.kind)) : null };
      m.traits = [];
      const tr = (c, he, en) => { if (c) m.traits.push(L(he, en)); };
      tr(E.flying, 'עף', 'Flies'); tr(E.swims, 'נכנס למים', 'Wades into water'); tr(E.ranged, 'תוקף מרחוק', 'Attacks from range'); tr(E.ranged?.kite, 'שומר מרחק', 'Keeps its distance');
      tr(E.leap, 'קופץ אל עיגול מסומן', 'Pounces into a marked ring'); tr(E.charge, 'מסתער בקו ישר', 'Charges in a straight line'); tr(E.noStagger, 'לא נרתע ממכות קלות', 'Light blows do not stagger it');
      tr(E.heavy, 'מכות כבדות', 'Heavy blows'); tr(E.combo, 'מכה כמה פעמים ברצף', 'Strikes in combos'); tr(E.guard, 'מתגונן מלפנים', 'Guards its front'); tr(E.mimic, 'מחקה את התנועות שלך', 'Copies your moves');
      m.base = { hp: E.hp ?? null, dmg: E.dmg ?? null, speed: r1(E.speed), range: r1(E.range), aggro: E.aggro ?? null, expMul: E.expMul ?? 1 };
      if (RPG?.scaleMonster && E.hp) m.levels = levels.map((lv) => { const s = RPG.scaleMonster(E, lv, false, false, 0, boss); return [lv, Math.round(s.hp), Math.round(s.dmg), Math.round(s.exp)]; });
      // where
      const w = where[id];
      if (w) {
        m.biomes = Object.entries(w.biomes).map(([b, v]) => ({ b, day: v.day || 0, night: v.night || 0 })).sort((a, b) => (b.day + b.night) - (a.day + a.night));
        m.regions = Object.entries(w.regions).map(([r, v]) => ({ r, ...v }));
        m.eliteIn = w.eliteIn;
      }
      if (under) m.realm = L('השאול וטרטרוס (פרק 3)', 'The Underworld and Tartarus (chapter 3)');
      if (isle) m.realm = L('האי (פרק 4)', 'The island (chapter 4)');
      // level range: the spec's catalog, else the regions it lives in
      const lr = X.levelRange || X.levels || X.level || X.lvl;
      if (Array.isArray(lr)) m.levelRange = [lr[0], lr[lr.length - 1]];
      else if (lr && typeof lr === 'object' && (lr.min != null)) m.levelRange = [lr.min, lr.max ?? lr.min];
      else if (m.regions?.length && D.regions) { const ls = m.regions.map((r) => D.regions.find((q) => q.id === r.r)?.level).filter(Boolean).flat(); if (ls.length) m.levelRange = [Math.min(...ls), Math.max(...ls)]; }
      if (!m.levelRange && m.biomes?.length) { const ls = m.biomes.filter((b) => (b.day || 0) + (b.night || 0) >= .01).map((b) => D.biomes.find((q) => q.id === b.b)?.level).filter(Boolean).flat(); if (ls.length) { m.levelRange = [Math.min(...ls), Math.max(...ls)]; m.levelFrom = 'biomes'; } } // (Roy 29.10: by its lands)
      // Roy 29.10: a mini-boss (a pack's leader, mlevels.js LEADER: 45% of the packs of 2+ from level 15) stands LEADER.lvl (4) over its kind
      if (ML?.LEADER && m.levelRange && !boss && !m.story && !m.elite && m.levelRange[1] >= ML.LEADER.minLevel && (!m.regions?.length || m.regions.some((r) => (r.pack?.[1] ?? 2) >= ML.LEADER.minGroup)))
        m.leader = { level: [Math.max(m.levelRange[0], ML.LEADER.minLevel), m.levelRange[1]].map((l) => ML.leaderLevel(l)), plus: ML.LEADER.lvl, chance: ML.LEADER.chance };
      // drops: the spec's table when there is one, else the game's own roll (rpg.js lootFor), tallied over many kills
      m.drops = await part('drops ' + id, () => dropsOf(id, X, m, RPG, WPN, CAT));
      // anything else the monster catalog says about it (shown as-is, labelled by key)
      const skip = new Set(['id', 'name', 'desc', 'description', 'info', 'family', 'cls', 'class', 'levelRange', 'levels', 'level', 'lvl', 'drops', 'loot', 'dropTable', 'make', 'animate', 'stats', 'model', 'rig', 'materials', 'anim', 'animations']);
      const extra = {};
      for (const [k, v] of Object.entries(X)) {
        if (skip.has(k) || typeof v === 'function') continue;
        if (v == null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') extra[k] = v;
        else if (Array.isArray(v) && v.every((q) => typeof q === 'string' || typeof q === 'number')) extra[k] = v.join(', ');
        else if (v.he != null || v.en != null) extra[k] = nm(v);
      }
      if (Object.keys(extra).length) m.db = extra;
      D.monsters.push(m);
    }
    D.monsters.sort((a, b) => (a.boss - b.boss) || ((a.levelRange?.[0] ?? 999) - (b.levelRange?.[0] ?? 999)) || a.name.en.localeCompare(b.name.en));
  });
  if (o.portraits !== false) await part('monster portraits', async () => {
    let n = 0;
    for (const m of D.monsters) {
      const E = ENT.ETYPES[m.id]; if (!E?.make) continue;
      try {
        const rig = E.make(); const root = rig.root || rig;
        idle(rig, E.animate, { fly: !!E.flying });
        root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
        m.img = img('mon-' + m.id, await portrait(root, { size: 96, yaw: -.6, pitch: .3 }));
      } catch (e) { warn('portrait ' + m.id, e); }
      if (++n % 8 === 0) await tick();
    }
  });

  // ------------------------------------------------ BETA ONLINE bestiary (js/online/bestiary.js, Roy 28.10): online every monster has ONE
  // level and lives in its home region only, so its page shows that level and region, never a level-scaling table. The table is
  // read as data; the bodies are built with its own maker (nothing is registered: this page runs the campaign, which stays as it is)
  const OB = await opt('../../js/online/bestiary.js');
  if (OB?.ROWS) {
    D.onlineRegions = [...OB.BANDS, ...(OB.SEA_BANDS || [])].map((B) => ({ id: B.id, name: nm(B.name), level: B.lv.slice(), anchors: (B.at || []).slice(), wild: B.wild || null, elite: B.elite || null, sea: !B.at || undefined, species: (B.rows || OB.ROWS.filter((r) => r.band === B.id)).map((r) => r.id) })); // (the seas too, Roy 29.10)
    D.onlineMonsters = await part('online monsters', () => OB.ROWS.map((R) => {
      const E = ENT.ETYPES[R.b] || {}, X = dbBy[R.b] || {}, B = OB.BAND_BY_ID[R.band], k = OB.scaleOf(R) * (R.elite ? 1.25 : 1), hum = X.humanoidness ?? 0, hk = OB.humK(hum, R.lv);
      return { id: R.id, name: nm(R.name), level: R.lv, region: { id: B.id, name: nm(B.name), level: B.lv.slice() }, body: R.b, bodyName: nm(X.name) || nm(BEST?.BESTIARY?.[R.b]?.name),
        elite: !!R.elite, night: !!R.night, cave: R.hab === 'cave', ground: R.hab && R.hab !== 'cave' ? R.hab : null,
        size: { scale: Math.round(k * 100) / 100, height: r1((E.height || 1.8) * k) }, humanoid: hum, speedBonus: Math.round(OB.HUM.speed * hum * hk * 100), dmgBonus: Math.round(OB.HUM.dmg * hum * hk * 100),
        behaviour: { role: X.combatRole || null, aggression: X.aggressionProfile || null, group: X.groupingType || null, size: X.sizeClass || null },
        skills: (R.sk || []).map((s) => ({ id: s, name: nm(OB.SKILLS[s]?.name) })), info: nm(BEST?.BESTIARY?.[R.b]?.info), sea: !!R.sea || undefined,
        leader: ML?.LEADER && !R.elite && R.lv >= ML.LEADER.minLevel ? { level: ML.leaderLevel(R.lv), plus: ML.LEADER.lvl, chance: ML.LEADER.chance } : undefined }; // (a mini-boss leader: +4, Roy 29.10)
    }));
    if (o.portraits !== false && D.onlineMonsters) await part('online monster portraits', async () => {
      const SL = await opt('../../js/species/list.js'), K = await opt('../../js/species/kit.js'), SPEC = Object.fromEntries((SL?.SPECIES || []).map((s) => [s.id, s]));
      let n = 0;
      for (const m of D.onlineMonsters) {
        const R = OB.BY_ID[m.id], E = ENT.ETYPES[R.b]; if (!E?.make) continue;
        try {
          const rig = OB.makerOf(R, E, SPEC[R.b], K?.PLANS)(); const root = rig.root || rig;
          idle(rig, E.animate, { fly: !!E.flying }); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
          m.img = img('omon-' + m.id, await portrait(root, { size: 96, yaw: -.6, pitch: .3 }));
        } catch (e) { warn('portrait ' + m.id, e); }
        if (++n % 8 === 0) await tick();
      }
    });
  }

  // ------------------------------------------------ equipment: the catalog (round 33), else the old tables
  const { iconOf, piece, setOf } = gearKit(CAT, WPN, o, img);
  if (CAT?.SETS) {
    D.rarities = (CAT.RARITIES || []).map((r) => ({ id: r, name: nm(CAT.RARITY_NAME?.[r]), mult: CAT.RARITY_MULT?.[r] || null }));
    D.weaponTypes = await part('weapon types', () => Object.entries(CAT.CATS).map(([id, C]) => ({ id, name: nm(C.name), armor: !!C.armor, hands: C.hands ?? null, unlock: CAT.UNLOCK?.[id] ?? null,
      tempo: C.tempo ?? null, reach: C.reach ?? null, cleave: C.cleave ?? null, handling: nm(CAT.HANDLING?.[id]) })));
    D.families = await part('families', () => Object.entries(CAT.FAMILIES).map(([id, F]) => ({ id, name: nm(F.name), colors: F.colors, passive: F.passive ? { name: nm(F.passive.name), desc: nm(F.passive.desc) } : null })));
    D.sets = await part('sets', async () => {
      const out = [];
      for (const s of CAT.SETS) out.push(await setOf(s));
      return out;
    });
    D.standalone = await part('standalone', async () => {
      const out = [];
      for (const x of [...(CAT.STANDALONE || []), ...(CAT.CAPES || [])]) { const p = await piece(x.id); if (p) out.push(p); await tick(); } // (the capes listed with them, marked cape)
      return out;
    });
    D.heirlooms = await part('heirlooms', async () => {
      const out = [];
      for (const id of WPN.HEIRLOOM_IDS || Object.keys(CAT.HEIRLOOMS || {})) {
        const I = CAT.itemInfo(id); if (!I) continue;
        out.push({ id, name: nm(I.name), desc: nm(I.desc), cat: I.weaponType || I.slot, family: I.family, lvl: I.reqLevel, stats: { power: r1(I.stats?.power), defense: r3(I.stats?.defense), crit: r3(I.stats?.crit), atkSpeed: r3(I.stats?.atkSpeed) },
          img: o.icons !== false ? await iconOf('item-' + id, id) : null });
      }
      return out;
    });
  } else warn('catalog', 'js/catalog.js not found: no sets or items');

  // ------------------------------------------------ items: potions (ten tiers of health and mana), the EXP potion, trophies, quest items, keys, scrolls...
  // (js/weapons.js ITEMS: everything that is not worn; the gear lives in the catalog above)
  D.items = await part('items', async () => {
    const out = [];
    for (const [id, I] of Object.entries(WPN.ITEMS || {})) {
      const x = { id, kind: I.kind, name: nm3(I.name), desc: nm3(I.desc), color: I.color || null, stack: !!I.stack, tier: I.tier ?? null, rarity: I.rarity || null };
      if (I.restore) x.restore = { hp: I.restore.hp ?? null, hpMin: I.restore.hpMin ?? null, mp: I.restore.mp ?? null, mpMin: I.restore.mpMin ?? null };
      if (SELL_T?.SELL?.[id] != null) x.sell = SELL_T.SELL[id];
      if (o.icons !== false) x.img = await iconOf('items-' + id, id);
      out.push(x); await tick();
    }
    const TIER_FROM = (await opt('../../js/potions.js'))?.TIER_FROM; if (TIER_FROM) for (const x of out) if (x.tier && /^potion_/.test(x.id)) x.from = TIER_FROM[x.tier - 1];
    return out;
  });

  // ------------------------------------------------ skills
  const ST = await opt('../../js/skilltree.js'), SB = await opt('../../js/skillbook.js');
  D.branches = ST?.BRANCHES ? ST.BRANCHES.map((b) => ({ id: b.id, name: nm(b.name), color: b.color, blurb: nm(b.blurb) })) : null;
  D.skills = await part('skills', async () => {
    const nodes = ST?.treeNodes ? ST.treeNodes() : {}, out = [];
    for (const s of Object.values(WPN.SKILLS)) {
      const n = nodes[s.id];
      const k = { id: s.id, name: nm(s.name), desc: nm(s.desc), mana: s.mana ?? null, cd: s.cd ?? null, unlock: ST?.skillLevel ? ST.skillLevel(s.id) : s.unlock ?? 1, ult: !!s.ult,
        source: nm(s.source), color: s.color || null, branch: n?.branch || null, req: n?.req || [], story: !!SB?.STORY_GIFTS?.includes(s.id), mount: s.id === 'call_mount',
        power: s.power ?? null, range: s.range ?? null, affinity: s.affinity || s.needs || null };
      if (o.icons !== false) k.img = await iconOf('skill-' + s.id, s.id);
      out.push(k);
    }
    return out.sort((a, b) => (a.ult - b.ult) || (a.unlock - b.unlock));
  });

  // ------------------------------------------------ mounts
  const MT = await opt('../../js/mounts.js');
  D.mountSpecies = MT?.SPECIES ? Object.entries(MT.SPECIES).map(([id, s]) => ({ id, name: nm(s.name), plural: nm(s.plural) })) : null;
  D.mounts = await part('mounts', async () => {
    const out = [];
    for (const M of MT?.MOUNT_DEFS || []) {
      const mv = M.movementConfig || {};
      const m = { id: M.id, name: nm(M.name), desc: nm(M.description), species: M.species, lvl: M.requiredLevel ?? 1, source: nm(M.source),
        speed: { walk: mv.walk, trot: mv.trot, canter: mv.canter, gallop: mv.gallop, sprint: mv.sprint }, flying: !!mv.flying, waterWalk: mv.waterWalk || 0, wade: mv.wade || 0, stomp: !!mv.stomp };
      if (o.portraits !== false) {
        try { const h = MT.makeMount(M.id); for (const q of h.noIcon || []) q.visible = false; if (M.species === 'dragon') MT.animateDragon?.(h, 0, { pose: 'icon' }); m.img = img('mount-' + M.id, await portrait(h.root, { size: 96, yaw: -1.05, pitch: .22 })); }
        catch (e) { warn('mount portrait ' + M.id, e); }
      }
      out.push(m);
    }
    return out.sort((a, b) => a.lvl - b.lvl);
  });

  // ------------------------------------------------ towns, their people and the quests they give
  const QS = await opt('../../js/quests.js');
  const ROLE = { elder: L('זקן העיר', 'Elder'), smith: L('נפח', 'Smith'), fisher: L('דייג', 'Fisher'), shepherd: L('רועה', 'Shepherd'), merchant: L('סוחר', 'Merchant'),
    priest: L('כוהן', 'Priest'), acolyte: L('שומר המקדש', 'Temple keeper'), alchemist: L('אלכימאי', 'Alchemist'), weaponsmith: L('מוכר נשק', 'Weaponsmith'),
    armourer: L('שריונאי', 'Armourer'), trader: L('סוחר נודד', 'Trader'), villager: L('תושב', 'Villager') };
  D.roles = Object.entries(ROLE).map(([id, name]) => ({ id, name }));
  const folk = g.poi?.folk;
  D.towns = await part('towns', async () => {
    const out = [];
    for (const S of g.poiTowns || []) {
      const P = T.PLACES[S.id] || S.p || {};
      const trades = (g.tradeSpots?.(S) || []).map((m) => ({ role: m.role, x: Math.round(m.x), z: Math.round(m.z), text: nm(m.text) }));
      const people = [];
      for (const f of S.folk || []) {
        if (f.role === 'villager') continue;
        let npc = [...(g.villagers?.values?.() || [])].find((n) => n.id === f.id);
        if (!npc && folk?.spawn) { try { npc = folk.spawn(S, f); if (npc?.rig?.root) npc.rig.root.visible = false; } catch (e) { warn('spawn ' + f.id, e); } }
        const tr = trades.find((q) => q.role === f.role);
        const at = tr || (npc?.pos ? { x: Math.round(npc.pos.x), z: Math.round(npc.pos.z) } : { x: Math.round(S.cx ?? P.x), z: Math.round(S.cz ?? P.z) });
        // (site r34) each person's own portrait from their own rig (the role pictures made every elder, priest... look alike)
        let pic = null;
        if (o.portraits !== false && npc?.rig?.root) {
          const root = npc.rig.root, keep = { p: root.position.clone(), r: root.rotation.y, v: root.visible, parent: root.parent };
          try { root.position.set(0, 0, 0); root.rotation.y = 0; root.visible = true; if (npc.badge) npc.badge.visible = false; idle(npc.rig, (await import('../../js/models.js')).animateRig);
            pic = img('npc-' + f.id, await portrait(root, { size: 96, yaw: -.45, pitch: .12 })); }
          catch (e) { warn('portrait ' + f.id, e); }
          finally { root.position.copy(keep.p); root.rotation.y = keep.r; root.visible = keep.v; if (npc.badge) npc.badge.visible = true; keep.parent?.add(root); }
        }
        people.push({ id: f.id, role: f.role, name: nm(npc?.name) || ROLE[f.role] || L(f.role, f.role), x: at.x, z: at.z, inside: !!npc?.inside, img: pic });
        if (people.length % 6 === 0) await tick();
      }
      out.push({ id: S.id, img: (people.find((q) => q.role === 'elder') || people[0])?.img || null, kind: P.kind || (S.landmark ? 'landmark' : 'village'), name: nm(P.name) || L(S.id, S.id), sub: nm(P.sub), x: Math.round(P.x ?? S.cx), z: Math.round(P.z ?? S.cz),
        level: RPG?.regionLevel ? Math.round(RPG.regionLevel(P.x ?? S.cx, P.z ?? S.cz)) : null, temple: !!S.templeDoor, trades, people });
    }
    return out;
  });
  const jobQ = (q) => q.jobs || /^q_(job|ult|oath|arrows)_|^q_(four_paths|second_oath)$/.test(q.id); // Roy 29.10: the job quests have their own section (O.quests), never in the campaign's list
  D.quests = await part('quests', () => (QS?.QUESTS || []).filter((q) => !jobQ(q)).map((q) => ({ id: q.id, title: nm(q.title), lvl: q.lvl ?? null, giver: q.giver || null, after: q.after || [],
    offer: nm(q.offer), steps: (q.steps || []).map((s) => nm(s.text)).filter(Boolean),
    reward: { items: (q.reward?.items || []).map(([id, n]) => ({ id, n, name: nm(WPN.ITEMS?.[id]?.name) || nm(CAT?.itemInfo?.(id)?.name) || nm(WPN.WEAPONS?.[id]?.name) || nm(WPN.GEAR?.[id]?.name) || L(id, id) })),
      exp: q.reward?.exp ?? null, drachma: q.reward?.drachma ?? q.reward?.money ?? null } })));
  // role portraits: one face per trade, as the towns dress them
  D.rolePics = {};
  if (o.portraits !== false) await part('role portraits', async () => {
    const CA = await import('../../js/cast.js'), MD = await import('../../js/models.js');
    const mk = { elder: CA.makeElder, smith: CA.makeBlacksmith, fisher: CA.makeFisherman, shepherd: CA.makeShepherd, priest: () => CA.makeTemplePriest(3), acolyte: () => CA.makeTemplePriest(8),
      alchemist: () => CA.makeAlchemist(3), weaponsmith: () => CA.makeWeaponsmith(3), armourer: () => CA.makeArmourer(3), trader: () => CA.makeTrader(3), merchant: () => CA.makeVillager(17), villager: () => CA.makeVillager(5) };
    for (const [role, f] of Object.entries(mk)) {
      try { const r = f?.(); if (!r) continue; idle(r, MD.animateRig); D.rolePics[role] = img('role-' + role, await portrait(r.root, { size: 96, yaw: -.45, pitch: .12 })); } catch (e) { warn('role portrait ' + role, e); }
    }
  });
  // the story's characters (the speakers' registry), with a line each says in the story
  D.characters = await part('characters', async () => {
    const NAMES = I18N?.NAMES || {}, out = [];
    const src = (await Promise.all(['story.js', 'opening.js', 'isle.js', 'portals.js', 'quests.js', 'giants.js', 'knights.js', 'ferry.js'].map((f) => fetch('/js/' + f).then((r) => (r.ok ? r.text() : '')).catch(() => '')))).join('\n');
    const CA = await opt('../../js/cast.js'), MD = await opt('../../js/models.js'), BO = await opt('../../js/boss.js');
    const IF = await opt('../../js/isle_foes.js'), BE = await opt('../../js/bestiary.js'), EN = await opt('../../js/encounters.js');
    // (site r34) the rest of the cast, as the game makes them (Echo is see-through and doesn't survive the ink pass; the
    // captain's maker isn't exported; Roye's voice has no body)
    const makers = { ...(CA?.CAST || {}), kampe: BO?.makeKampe, V: MD?.makeV, rain: MD?.makeRain, philon: MD?.makePhilon, priestess: MD?.makePriestess, rider: MD?.makeRider, raven: MD?.makeRaven, soul: CA?.makeLostSoul,
      atropos: () => MD.makeStatue('#d7d2c6', false), helmsman: IF?.makeHelmsman, damalis: BE?.makeHeifer, brontes: () => BE.makeCyclops({ giant: true }),
      steropes: () => { const r = BE.makeCyclops({ giant: true }), tint = new THREE.Color(.6, .68, .82); r.root.traverse((q) => { if (q.isMesh && q.material?.color) { q.material = q.material.clone(); q.material.color.multiply(tint); } }); return r; },
      enc_trader: () => EN.makeWanderer(800), enc_wounded: () => { for (let k = 0; ; k++) { const r = CA.makeVillager(4000 + k * 7); if ((!r.info?.female && !r.info?.child) || k > 12) return r; } },
      vista_caravan: () => CA.makeTrader(4), vista_pyre: () => CA.makeElder(), vista_flock: () => CA.makeShepherd(), vista_fallen: () => CA.makeVillager(38) };
    for (const [key, v] of Object.entries(NAMES)) {
      if (key.startsWith('tf_') || key === 'none' || key === 'voice') continue;
      const name = nm(v.n); if (!name || !(name.en || name.he)) continue; // (a speaker with no name, such as the veiled one, isn't a character to list)
      const q = quoteOf(src, key);
      const c = { key, name, color: v.c || null, quote: q };
      if (o.portraits !== false && makers[key]) {
        try { const r = makers[key](); idle(r, MD.animateRig); c.img = img('char-' + key, await portrait(r.root || r, { size: 96, yaw: -.4, pitch: .1 })); } catch (e) { warn('character portrait ' + key, e); }
      }
      out.push(c);
    }
    return out;
  });

  // ------------------------------------------------ dungeons: caves (each its own map) and the story's realms
  D.dungeons = await part('dungeons', () => {
    const out = (g.caves || []).map((c) => ({ id: c.id, kind: c.den ? 'den' : 'cave', name: nm(c.name) || L('מערה', 'Cave'), x: Math.round(c.x), z: Math.round(c.z),
      level: RPG?.monsterLevel ? RPG.monsterLevel(c.x, c.z, 0) : null, near: nearest(T, c.x, c.z) }));
    const R = [[L('השאול', 'The Underworld'), L('מעבר לנהר אכרון, בסירה של כארון. פרק 3.', "Across the Acheron in Charon's boat. Chapter 3."), 'acheron'],
      [L('טרטרוס', 'Tartarus'), L('התהום שמתחת לשאול: נהר האש, כלא הטיטאנים והזירה של קאמפה.', "The pit beneath the Underworld: the river of fire, the Titans' prison and Kampe's arena."), 'acheron'],
      [L('המבוך', 'The Labyrinth'), L('בכרתים, ליד קנוסוס.', 'On Crete, near Knossos.'), 'labyrinth']];
    for (const [name, sub, at] of R) { const p = T.PLACES[at]; if (p?.x != null) out.push({ id: 'realm_' + name.en.toLowerCase().replace(/\W+/g, '_'), kind: 'realm', name, sub, x: Math.round(p.x), z: Math.round(p.z), level: RPG?.regionLevel ? Math.round(RPG.regionLevel(p.x, p.z)) : null }); }
    return out;
  });

  D.warnings = W;
  D.counts = { monsters: D.monsters?.length || 0, onlineMonsters: D.onlineMonsters?.length || 0, onlineRegions: D.onlineRegions?.length || 0, sets: D.sets?.length || 0, setPieces: (D.sets || []).reduce((n, s) => n + s.pieces.length, 0), standalone: D.standalone?.length || 0, capes: (D.standalone || []).filter((p) => p.cape).length, flightWings: [...(D.standalone || []), ...(D.sets || []).flatMap((s) => s.pieces)].filter((p) => p.flight).length,
    skills: D.skills?.length || 0, items: D.items?.length || 0, mounts: D.mounts?.length || 0, towns: D.towns?.length || 0, people: (D.towns || []).reduce((n, t) => n + t.people.length, 0),
    characters: D.characters?.length || 0, quests: D.quests?.length || 0, dungeons: D.dungeons?.length || 0, images: Object.keys(images).length };
  return { data: D, images };
}

// ---------------------------------------------------------------- BETA ONLINE: the jobs (phase 9b, spec 18.1 step 9: "update the wiki: add jobs,
// tiers and the trainers") and the online bestiary's numbers. Runs in a SECOND page, opened in online mode (index.html?...&mode=online,
// wiki-gen.mjs), because the jobs exist only there: main.js installs js/online/jobs*.js, the halls, their people, quests, weapons and
// sets only online (decision 1.8), and the campaign's page above must stay as it is. Everything is read from the running online game:
// the tables (jobs.js, balance.js, jobskills.js, jobquests.js, jobarms.js, jobcast.js, jobplaces.js) and what the install made of them
// (SKILLS with the job skills' mana / cooldown / text, the quests as quests.js holds them, the halls where siteSpot put them, the
// catalog's online sets and named pieces). Returns { data: { online }, images }; every image key here is distinct from the campaign's.
export async function extractOnline(o = {}) {
  const g = window.__g, images = {}, img = (k, url) => { if (url) { images[k] = url; return k; } return null; };
  const MODE = await import('../../js/mode.js');
  if (!MODE.isOnline?.()) throw new Error('extractOnline needs the game in online mode (?mode=online)');
  const WPN = await import('../../js/weapons.js'), CAT = await import('../../js/catalog.js'), QS = await import('../../js/quests.js'), T = await import('../../js/terrain.js');
  const JB = await import('../../js/online/jobs.js'), BAL = await import('../../js/online/balance.js'), JS = await import('../../js/online/jobskills.js');
  const JQ = await import('../../js/online/jobquests.js'), JA = await import('../../js/online/jobarms.js'), JC = await import('../../js/online/jobcast.js');
  const JP = await opt('../../js/online/jobplaces.js'), OL = await opt('../../js/online/levels.js'), MOBS = await opt('../../js/online/mobs.js'), RPG = await import('../../js/rpg.js');
  const ENT = await import('../../js/entities.js'), OB = await opt('../../js/online/bestiary.js'), MD = await import('../../js/models.js'), BE = await opt('../../js/bestiary.js');
  const { iconOf, piece, setOf } = gearKit(CAT, WPN, o, img);
  const O = { onlineOnly: true, maxLevel: RPG.MAX_LEVEL ?? 300, secondOathLevel: BAL.SECOND_OATH_LEVEL, share: JB.SHARE, switchCd: JB.SWITCH_CD };
  const mf = (x) => (x ? { m: nm(x.m), f: nm(x.f) } : null);
  const placeName = (id) => nm(T.PLACES[id]?.name) || nm(JP?.HALLS?.[id]?.name) || L(id, id);
  const itemName = (id) => nm(WPN.ITEMS?.[id]?.name) || nm(CAT.itemInfo?.(id)?.name) || nm(WPN.WEAPONS?.[id]?.name) || nm(WPN.GEAR?.[id]?.name) || L(id, id);
  const HALL_OF = JQ.HALL_OF, MASTER_OF = JQ.MASTER_OF, HALLS = g.jobPlaces?.HALLS || JP?.HALLS || {};

  // ---- the people of the halls and Chiron (jobcast.js PEOPLE), where they stand (jobplaces.js People), their shops' titles
  const P = g.jobPlaces?.people, at = (key) => (P?.list || []).filter((p) => p.key === key);
  for (let i = 0; i < 300 && P && !P.elaia; i++) await new Promise((r) => setTimeout(r, 100)); // (Chiron's spot on Elaia's square is found on the people's first tick)
  const rolesOf = { job_master: L('מדריך: קידום, משימות וניסיון האולטימייט', 'Master: advancement, quests and the ultimate trial'), job_trainer: L('מוכר הכישורים של המקצוע', "Sells the job's skills"),
    job_outfitter: L('מוכר הציוד: נשקים, יד שנייה וסטים של המקצוע', "Outfitter: the job's weapons, off hands and sets"), chiron: L('מוביל לכל ארבע הדרכים; כאן מחליפים מקצוע שני', 'Guide to all four paths; the second job is replaced with him'),
    seer: L('הניסיון של השבועה השנייה (אשף)', "The Second Oath's trial (mage)") };
  O.roles = Object.entries(rolesOf).map(([id, name]) => ({ id, name }));
  O.people = await part('job people', async () => {
    const out = [];
    for (const [key, def] of Object.entries(JC.PEOPLE)) {
      const spots = at(key), sp = spots[0], hallId = sp?.hall?.id || (def.job ? HALL_OF[def.job] : null);
      const p = { key, name: nm(def.n), color: def.c || null, title: nm(def.title), role: def.role, job: def.job || null, path: def.path || null, hall: key === 'chiron' ? null : hallId,
        x: sp ? Math.round(sp.x) : null, z: sp ? Math.round(sp.z) : null, shopTitle: nm(sp?.shop?.shopTitle), intro: nm(sp?.shop?.intro) };
      if (key === 'chiron') {
        // he comes to Elaia's square at level 8 and stays there; from the Second Oath he also stands in the first job's hall
        const E = P?.elaia, hc = P?.hallChiron || {};
        p.spots = [E && { place: 'elaia', x: Math.round(E.x), z: Math.round(E.z), when: L('מרמה 8, על הכיכר של אליאה', "From level 8, on Elaia's square") },
          ...Object.entries(HALLS).map(([hid, h]) => { const q = Object.values(hc).find((c) => c?.hall?.id === hid); const [dx, dz] = h.people?.chiron || [0, 0];
            return { hall: hid, x: Math.round(q?.x ?? h.x + dx), z: Math.round(q?.z ?? h.z + dz), when: L('ברמה 30, בהיכל של המקצוע הראשון (השבועה השנייה)', "At level 30, in the first job's hall (the Second Oath)") }; })].filter(Boolean);
      }
      if (o.portraits !== false && def.make) {
        try { const r = def.make(); if (def.centaur) BE?.animateCentaur?.(r, 1 / 30, { moving: false }); else idle(r, MD.animateRig); p.img = img('jnpc-' + key, await portrait(r.root || r, { size: 96, yaw: -.45, pitch: .12 })); }
        catch (e) { warn('job portrait ' + key, e); }
      }
      out.push(p); await tick();
    }
    return out;
  });
  const PEOPLE_BY = Object.fromEntries((O.people || []).map((p) => [p.key, p]));

  // ---- the halls (14.2-14.5): where they stand on the map, their level anchor, who works there
  O.halls = await part('job halls', () => Object.entries(HALLS).map(([id, h]) => ({ id, job: h.job, name: nm(h.name), sub: nm(h.sub), x: Math.round(h.x), z: Math.round(h.z), r: h.r,
    hidden: !!h.hidden, anchor: OL?.ANCHORS?.[id] ?? null, near: (() => { let b = null, bd = Infinity; for (const [pid, q] of Object.entries(T.PLACES)) { if (q.x == null || q.jobHall || pid === id || q.kind === 'sea') continue; const d = Math.hypot(q.x - h.x, q.z - h.z); if (d < bd) { bd = d; b = pid; } } return b ? { id: b, name: placeName(b), d: Math.round(bd) } : null; })(),
    people: Object.keys(h.people || {}), dummy: !!h.dummy })));

  // ---- the four jobs and their five tiers (spec 2, 3.2, 3.9)
  O.jobs = await part('jobs', () => BAL.JOB_IDS.map((id) => {
    const tiers = [];
    for (let k = 1; k <= 5; k++) {
      const lvl = BAL.TIER_LEVEL[k], to = k < 5 ? BAL.TIER_LEVEL[k + 1] - 1 : O.maxLevel, base = { tier: k, level: lvl, to, advancePrimary: BAL.ADVANCE_PRIMARY[k] || 0 };
      if (id === 'mage' && k >= 2) for (const path of ['hecate', 'asclepius']) tiers.push({ ...base, path, name: mf(JB.TIER_NAME[path]?.[k]) });
      else tiers.push({ ...base, path: null, name: mf(JB.TIER_NAME[id]?.[k]) });
    }
    const hall = HALL_OF[id], staff = (role) => (O.people || []).filter((p) => p.job === id && p.role === role).map((p) => p.key);
    return { id, name: mf(JB.JOB_NAME[id]), primary: BAL.JOB_STATS[id].primary, secondary: BAL.JOB_STATS[id].secondary, hall, master: MASTER_OF[id], masters: staff('job_master'),
      trainers: staff('job_trainer'), outfitters: staff('job_outfitter'), tiers, paths: id === 'mage' ? ['hecate', 'asclepius'].map((p) => ({ id: p, master: (O.people || []).find((q) => q.role === 'job_master' && q.path === p)?.key || null })) : null,
      img: PEOPLE_BY[MASTER_OF[id]]?.img || null };
  }));

  // ---- every job skill (jobskills.js: job, tier, path, level, weapon need) with what the online game made of it (SKILLS: mana, cooldown, text)
  const needText = Object.fromEntries(Object.entries(JB.JX?.lock || {}).filter(([k]) => k.startsWith('need_')).map(([k, v]) => [k.slice(5), nm(v)]));
  O.needs = needText;
  O.skills = await part('job skills', async () => {
    const out = [];
    for (const [id, J] of Object.entries(JS.JOB_SKILLS)) {
      const s = WPN.SKILLS[id] || {};
      const k = { id, job: J.job, tier: J.tier, path: J.path || null, lvl: J.lvl, ult: !!J.ult, basic: !!J.basic, needs: J.needs || null, name: nm(s.name) || nm(J.name), specName: nm(J.name), desc: nm(s.desc),
        mana: s.mana ?? null, cd: s.cd ?? null, color: s.color || null, campaign: !!J.exists, inGame: !!WPN.SKILLS[id] };
      if (o.icons !== false && WPN.SKILLS[id]) k.img = await iconOf('jskill-' + id, id);
      out.push(k); if (out.length % 10 === 0) await tick();
    }
    return out.sort((a, b) => BAL.JOB_IDS.indexOf(a.job) - BAL.JOB_IDS.indexOf(b.job) || a.tier - b.tier || a.lvl - b.lvl);
  });

  // ---- the quests of the jobs (jobquests.js and js/online/jobs/*_quests.js, as quests.js holds them after the install)
  const ABBR = { war: 'warrior', arc: 'archer', rog: 'rogue', mag: 'mage' };
  O.quests = await part('job quests', () => (QS.QUESTS || []).filter((q) => q.jobs || /^q_(job|ult|oath|arrows)_|^q_(four_paths|second_oath)$/.test(q.id)).map((q) => {
    const m = /^q_(job|ult)_(war|arc|rog|mag)_(\d)/.exec(q.id), mo = /^q_oath_(\w+)$/.exec(q.id);
    const kind = q.id === 'q_four_paths' ? 'paths' : q.id === 'q_second_oath' || mo ? 'second' : /^q_arrows_/.test(q.id) ? 'arrows' : m?.[1] === 'ult' ? 'ult' : 'job';
    const job = q.first || (m && ABBR[m[2]]) || mo?.[1] || (kind === 'arrows' ? 'archer' : null) || (q.giver?.role && PEOPLE_BY[q.giver.role]?.job) || null;
    const tier = kind === 'paths' ? 0 : kind === 'second' ? 1 : q.tier ?? (q.first ? 1 : m ? +m[3] : null);
    return { id: q.id, kind, job: kind === 'paths' || q.id === 'q_second_oath' ? null : job, tier, path: q.path || null, ult: q.ult || null, lvl: q.lvl ?? null, title: nm(q.title), offer: nm(q.offer), hint: nm(q.hint),
      giver: q.giver ? { place: q.giver.place, role: q.giver.role } : null, after: q.after || [], steps: (q.steps || []).map((s) => nm(s.text)).filter(Boolean),
      reward: { items: (q.reward?.items || []).map(([id, n]) => ({ id, n, name: itemName(id) })), skill: q.reward?.skill || null, exp: q.reward?.exp ?? null, drachma: q.reward?.drachma ?? null } };
  }).sort((a, b) => (a.lvl || 0) - (b.lvl || 0)));
  // ---- Roy 29.10: the bosses have their own section on the bestiary page (not in the level bands): the boss caves (bosscaves.js
  // BOSS_CAVES, each at its one level) and the job quests' bosses (a step's boss: {id, base, name}, the archer's ARC_BOSSES, the
  // rogue's ROG_BOSSES). A quest boss without a level of its own comes at her level: the quest's level is shown for it
  O.bosses = await part('bosses', async () => {
    const out = [], BC = await opt('../../js/online/bosscaves.js'), AQ = await opt('../../js/online/jobs/archer_quests.js'), RQ = await opt('../../js/online/jobs/rogue_quests.js');
    for (const B of BC?.BOSS_CAVES || []) out.push({ id: 'cave:' + B.id, kind: 'cave', name: nm(B.name), title: nm(B.title), level: B.lv, party: B.party, body: B.base, near: B.near, nearName: nm(T.PLACES[B.near]?.name) });
    const jq = (QS.QUESTS || []).filter((q) => q.jobs || /^q_(job|ult|oath|arrows)_/.test(q.id)), QB = Object.fromEntries(jq.map((q) => [q.id, q])), seen = new Set();
    const add = (q, B, lv) => { const id = 'job:' + (B.id || q.id + ':' + (B.base || B.type)); if (seen.has(id)) return; seen.add(id); out.push({ id, kind: 'job', name: nm(B.name), title: nm(B.title), level: Math.round(lv ?? B.lv ?? q.lvl), atHer: B.lv == null && lv == null, body: B.base || B.type || null, quest: q.id, questTitle: nm(q.title) }); };
    const walk = (q, v, d = 0) => { if (!v || typeof v !== 'object' || d > 6) return; if (Array.isArray(v)) { for (const x of v) walk(q, x, d + 1); return; }
      for (const [k, x] of Object.entries(v)) { if ((k === 'boss' || k === 'bosses') && x && typeof x === 'object') { for (const B of [].concat(x)) if (B?.name && (B.base || B.type)) add(q, B); } else if (k !== 'name' && k !== 'title') walk(q, x, d + 1); } };
    for (const q of jq) walk(q, q.steps);
    for (const [qid, kind] of AQ?.ARC_BOSSES?.at || []) { const q = QB[qid], B = AQ.ARC_BOSSES.kinds[kind]; if (q && B) add(q, { ...B, id: 'arc_' + kind }, q.lvl + (B.dl || 0)); }
    for (const B of RQ?.ROG_BOSSES || []) { const q = QB[B.q]; if (q) add(q, { ...B, id: 'rog_' + B.q }, q.lvl + (B.dl || 0)); }
    return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'cave' ? -1 : 1) || a.level - b.level);
  });
  O.stubQuests = (JQ.STUB_QUESTS || []).filter((s) => !(O.quests || []).some((q) => q.id === s.id)).map((s) => ({ id: s.id, lvl: s.lvl, giver: s.giver, title: nm(s.title) }));

  // ---- the jobs' weapons (6.1-6.5): the new kinds, every named piece as the catalog made it ('sa_' + its spec id)
  O.weaponKinds = await part('job weapon kinds', () => Object.entries(JA.JOB_CATS).map(([id, C]) => ({ id, name: nm(C.name), job: JA.JOB_OF_CAT[id] || null, hands: C.hands ?? null, ranged: !!C.ranged,
    tempo: C.tempo ?? null, reach: C.reach ?? null, offs: C.offs || [], unlock: CAT.UNLOCK?.[id] ?? null, handling: nm(CAT.HANDLING?.[id]) })).concat(CAT.CATS.rogPair ? [{ id: 'rogPair', name: nm(CAT.CATS.rogPair.name), job: 'rogue', hands: 'pair', unlock: CAT.UNLOCK?.rogPair ?? null, handling: nm(CAT.HANDLING?.rogPair) }] : []));
  const ARROWS = (await opt('../../js/online/jobshops.js'))?.ARROW_RECIPES || {};
  O.weapons = await part('job weapons', async () => {
    const out = [];
    for (const x of JA.NAMED) {
      const base = 'sa_' + x.id, p = await piece(base, 'jitem-'); if (!p) continue;
      const B = CAT.BASES[base];
      // where it comes from (jobshops.js: the hall's outfitter sells every piece of [level - 10, level + 5] but the rewards and the arrows; catalog.js: a piece that
      // is not noRoll is also rolled as a drop; Teucer makes the arrows from materials once their quest is done)
      const R = ARROWS[base.slice(3)] || ARROWS[x.id], obtain = [];
      if (x.starter) obtain.push('starter');
      if (x.reward) obtain.push('reward');
      if (R) obtain.push('craft');
      if (!x.reward && x.cat !== 'arrows') obtain.push('hall');
      if (!B.noRoll) obtain.push('drop');
      out.push({ ...p, spec: x.id, job: B.job || JA.JOB_OF_CAT[x.cat] || 'warrior', rar: x.rar, special: nm(x.sp), starter: x.starter || null, reward: !!x.reward, stub: !!x.stub, noRoll: !!B.noRoll, obtain,
        recipe: R ? { quest: R.quest, drachma: R.d, mats: R.mats.map(([id, n]) => ({ id, n, name: itemName(id) })) } : null });
    }
    return out.sort((a, b) => BAL.JOB_IDS.indexOf(a.job) - BAL.JOB_IDS.indexOf(b.job) || a.lvl - b.lvl);
  });
  // ---- the jobs' 5-piece sets (6.6): the catalog's sets that carry a job (the warrior wears the campaign's heavy sets)
  O.sets = await part('job sets', async () => { const out = []; for (const s of CAT.SETS.filter((x) => x.job)) out.push({ ...(await setOf(s, 'jitem-')), job: s.job, path: s.path || null }); return out; });

  // ---- the online bestiary's numbers: each species' hit points, blow and EXP at its one level, as entities.js makes them online
  // (rpg.js scaleMonster on the registered online type, x HP_MUL, js/online/mobs.js: 1.5 online, Roy 27.10)
  O.hpMul = MOBS?.HP_MUL ?? null;
  O.monsterStats = await part('online monster stats', () => {
    const out = {};
    for (const R of OB?.ROWS || []) {
      const E = ENT.ETYPES[R.id]; if (!E) continue;
      const S = RPG.scaleMonster(E, R.lv, false, !!R.elite, 0, !!(E.boss || E.bossScale)), mul = O.hpMul || 1;
      out[R.id] = { hp: mul === 1 ? S.hp : Math.round(S.hp * mul), hpBase: S.hp, dmg: S.dmg, exp: S.exp, speed: r1(E.speed), range: r1(E.range), aggro: E.aggro ?? null };
    }
    return out;
  });
  // ---- the online items the campaign does not have (the monster materials m_*, the crafting materials and their cores), and CRAFTING (js/online/craft/data.js):
  // the materials by tier (which monster level drops them), the recipes (a catalog set at one level and grade: every piece for the same materials and drachmas;
  // a town's artificer, or a hidden forge) and the forges' names. The forges' places and riddles are the game's secrets: the wiki says they exist, not where.
  const CR = await opt('../../js/online/craft/data.js'), skip = new Set(o.skipIds || []);
  O.items = await part('online items', async () => {
    const out = [];
    for (const [id, I] of Object.entries(WPN.ITEMS || {})) {
      if (skip.has(id)) continue;
      const x = { id, kind: I.kind, name: nm3(I.name), desc: nm3(I.desc), color: I.color || null, stack: !!I.stack, rarity: I.rarity || null };
      if (o.icons !== false) x.img = await iconOf('oitems-' + id, id);
      out.push(x); await tick();
    }
    return out;
  });
  if (CR) O.craft = await part('crafting', async () => {
    const GR = ['normal', 'epic', 'legendary'], mats = [], byId = {};
    for (const T of CR.TIERS) for (const [k, id, nme, dsc] of [['mat', T.mat, T.name, T.desc], ['core', T.coreId, T.coreName, T.coreDesc]]) {
      const m = { id, tier: T.id, core: k === 'core', min: T.min, chance: k === 'core' ? T.core : T.p, color: k === 'core' ? T.coreColor : T.color, name: nm3(nme), desc: nm3(dsc) };
      if (o.icons !== false) m.img = await iconOf('oitems-' + id, id);
      mats.push(m); byId[id] = m;
    }
    const recipes = CR.RECIPES.map((r) => { const S = CAT.SETS.find((x) => x.id === r.set);
      return { id: r.id, set: r.set, name: nm3(S?.name), lvl: r.lvl, grade: GR[r.g] || 'normal', at: r.at, drachma: r.drachma, mats: Object.entries(r.mats).map(([id, n]) => ({ id, n, name: byId[id]?.name || itemName(id) })), extra: r.extra || null }; });
    return { materials: mats, recipes, forges: CR.FORGES.map((f) => ({ id: f.id, name: nm3(f.name), kind: f.kind, hintLvl: f.hintLvl })), drop: CR.DROP, costMul: CR.CAT_COST, showAhead: CR.SHOW_AHEAD };
  });
  O.warnings = W.slice();
  O.counts = { jobs: O.jobs?.length || 0, tiers: (O.jobs || []).reduce((n, j) => n + j.tiers.length, 0), skills: O.skills?.length || 0, people: O.people?.length || 0, halls: O.halls?.length || 0,
    quests: O.quests?.length || 0, weapons: O.weapons?.length || 0, items: O.items?.length || 0, recipes: O.craft?.recipes?.length || 0, materials: O.craft?.materials?.length || 0, sets: O.sets?.length || 0, monsterStats: Object.keys(O.monsterStats || {}).length, images: Object.keys(images).length };
  return { data: { online: O }, images };
}

// an icon the game drew into a blob (the online jobs' skill icons, js/online/jobt1.js and the job modules) as a data URL, as the generator
// writes only data URLs; a data URL comes back as it is
async function asData(u) {
  if (typeof u !== 'string' || !u.startsWith('blob:')) return u;
  const b = await (await fetch(u)).blob();
  return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
}
// the catalog's pieces and sets as the wiki shows them (shared by the campaign's pass and the online one: extractOnline)
function gearKit(CAT, WPN, o, img) {
  const iconOf = async (k, id) => { try { return img(k, await asData(await WPN.iconFor(id))); } catch (e) { warn('icon ' + id, e); return null; } };
  const statsAt = (base, lvl, gi) => { const id = CAT.makeId(base, lvl, gi), I = id && CAT.itemInfo(id); if (!I) return null;
    const s = I.stats || {}; return { id, lvl: I.reqLevel, power: I.powerKind === 'percent' ? r3(s.power) : r1(s.power), atkSpeed: r3(s.atkSpeed), crit: r3(s.crit), defense: r3(s.defense), hp: r1(s.hp), move: r3(s.move), block: r3(I.block), dps: r1(I.loadout?.dps) }; };
  const piece = async (base, pre = 'item-') => {
    const B = CAT.BASES[base]; if (!B) return null;
    const I = CAT.itemInfo(CAT.makeId(base, B.lvl, 0)) || {};
    const p = { id: base, cat: B.cat, setId: B.setId || null, family: B.family || null, name: nm(B.name), desc: nm(B.desc), lvl: B.lvl, max: B.max, signature: B.signature || null,
      slot: I.slot || null, stats: {} };
    for (const [gi, r] of (CAT.RARITIES || ['normal']).entries()) p.stats[r] = [statsAt(base, B.lvl, gi), B.max !== B.lvl ? statsAt(base, B.max, gi) : null].filter(Boolean);
    if (B.perk) p.perk = Object.fromEntries(Object.entries(B.perk).map(([k, v]) => [k, v]));
    if (B.cape) p.cape = true; // (v31b: a cape, worn in the wings' place below their levels)
    if (B.cat === 'wings' && !B.cape) { p.flight = !!B.flight; p.span = [WPN.wingSpan?.(!!B.flight, B.lvl) ?? null, WPN.wingSpan?.(!!B.flight, B.max) ?? null]; } // (capes2: small wings 30-69 for show, flight wings 70+ drawn bigger with their level)
    if (o.icons !== false) p.img = await iconOf(pre + base, base);
    return p;
  };
  const setOf = async (s, pre) => {
    const pieces = [];
    for (const base of Object.keys(CAT.BASES).filter((b) => CAT.BASES[b].setId === s.id)) { const p = await piece(base, pre); if (p) pieces.push(p); await tick(); }
    const max = CAT.setMax?.(s) || pieces.length, P = CAT.SET_PASSIVES?.[s.id];
    const stages = [];
    for (let k = 2; k <= max; k++) stages.push({ pieces: k, pct: CAT.setPct?.(s, k) ?? null, text: P?.text ? nm(P.text(CAT.setStage(s, k) - 1, P.v)) : null });
    return { id: s.id, lvl: s.lvl, wings: !!s.wings, name: nm(s.name), theme: nm(s.theme), material: nm(s.mat), family: s.family, colors: s.pal ? [s.pal.m, s.pal.mL, s.pal.a, s.pal.g] : null,
      pkg: CAT.setPackage?.(s) || null, passive: P ? { name: nm(P.name), stages } : null, max, pieces };
  };
  return { iconOf, statsAt, piece, setOf };
}

function nearest(T, x, z) {
  let best = null, bd = Infinity;
  for (const [id, p] of Object.entries(T.PLACES)) { if (p.x == null || p.kind === 'sea') continue; const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = id; } }
  return best ? { id: best, d: Math.round(bd) } : null;
}
// the first line a speaker says in the story sources: ['key', L('he', 'en')] or S.say('key', L('he', 'en'))
function quoteOf(src, key) {
  const k = key.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&'), s = `'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)"`;
  const re = new RegExp(`(?:\\[\\s*'${k}'\\s*,|say\\(\\s*'${k}'\\s*,)\\s*L\\(\\s*(?:${s})\\s*,\\s*(?:${s})\\s*\\)`);
  const m = re.exec(src); if (!m) return null;
  const un = (x) => (x || '').replace(/\\(.)/g, '$1');
  const he = un(m[1] ?? m[2]), en = un(m[3] ?? m[4]);
  return he || en ? { he, en } : null;
}
// what a kill leaves: the spec's own table when the monster catalog has one; else the game's roll, tallied over many kills
function dropsOf(id, X, m, RPG, WPN, CAT) {
  const tbl = X.drops || X.loot || X.dropTable;
  const nameOf = (iid) => nm(WPN.ITEMS?.[iid]?.name) || nm(CAT?.itemInfo?.(iid)?.name) || nm(WPN.WEAPONS?.[iid]?.name) || nm(WPN.GEAR?.[iid]?.name) || L(iid, iid);
  if (Array.isArray(tbl) && tbl.length) {
    return tbl.map((d) => {
      const iid = d.id || d.item || d[0], ch = d.chance ?? d.p ?? d.rate ?? d[1];
      return { id: iid, name: nm(d.name) || nameOf(iid), chance: ch != null ? r3(ch) : null, qty: d.qty || d.n || d.count || null };
    });
  }
  if (!RPG?.lootFor) return null;
  const lvl = Math.max(1, Math.round(m.levelRange ? (m.levelRange[0] + m.levelRange[1]) / 2 : 10)), N = 3000, got = {};
  for (let i = 0; i < N; i++) {
    const seen = new Set();
    for (const [iid, n] of RPG.lootFor(id, lvl, Math.random, !!m.elite, lvl)) {
      let k = iid, label = null;
      const I = CAT?.itemInfo?.(iid);
      if (I && iid !== 'drachma' && !WPN.ITEMS?.[iid]) { k = 'gear:' + (I.slot === 'weapon' ? (I.weaponType === 'shield' ? 'shield' : 'weapon') : 'armor') + ':' + I.rarity; label = k; }
      const e = (got[k] ||= { id: k, kind: label ? 'equip' : 'item', n: 0, q: 0 });
      if (!seen.has(k)) { e.n++; seen.add(k); } e.q += n || 1;
    }
  }
  return Object.values(got).map((e) => ({ id: e.id, kind: e.kind, name: e.kind === 'item' ? nameOf(e.id) : null, chance: r3(e.n / N), qty: e.id === 'drachma' ? Math.round(e.q / Math.max(1, e.n)) : null, atLevel: lvl }))
    .sort((a, b) => b.chance - a.chance);
}
