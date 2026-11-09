// npc_overlap (Roy 04.11: "in many towns lots of NPCs stand inside each other, so you can't click them"), in the real game in
// headless Chromium, campaign and online. For every settlement (g.poi: cities, towns, villages, Elaia, Olympus' temple house)
// and, online, the four job halls and the Temple of the Four Paths, V is teleported there; once its people are in, every person
// she can talk to (g.speakers: the townsfolk of poi.js, the story's and the quests' people, the halls' and the tour's masters,
// Chiron, the guild master, the banker...) is collected with its world position and its pick radius (the half width hover.js
// tests the mouse against). Then the town is lived for a while (the townsfolk choose, walk and rest: Townsfolk.update, with a
// seeded Math.random) and it is sampled once a second. Reported, by place and names:
//   pairs   two people at rest (not walking) closer than max(MIN, their pick radii summed): the hover capsules and the
//           "nearest talk spot" overlap, so the mouse and [E] cannot tell them apart. Fixed people are always at rest.
//   idlers  a person at rest inside a standing figure of the town crowd (citykit Crowds idle spots, not clickable)
//   props   a fixed person standing, at the end of the visit, more than 0.25 m inside a solid (a wall, a forge, a fountain:
//           world.collide; a stall's keeper behind its counter is meant to be there)
//   picks   the mouse on a person's own capsule (projected) picks someone else (hover.js), for the people in view
// Each list must be empty. Env: PORT (default 10790), MODES=campaign,online, ONLY=<place ids, comma separated>, SIM=<s of life>.
//   PORT=10790 node tests/npc_overlap.mjs        (serves this folder itself on PORT)
import { ROOT, serve, browserUp, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10790);
const MODES = (process.env.MODES || 'campaign,online').split(',');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const SIM = +(process.env.SIM || 90); // seconds of town life, sampled each second
const MIN = 1.2; // m between two people's feet, at least
const srv = await serve(process.env.SERVE || ROOT, PORT); // SERVE=<another tree> (e.g. master unpacked) to compare
const browser = await browserUp();

async function open(mode) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  // one seeded Math.random for the page: the same choices on every run (who walks where)
  await ctx.addInitScript(() => { let s = 0x9e3779b9; Math.random = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', mode, String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=${mode}&lvl=12&story=ch2&place=elaia&hour=11`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1000);
  return { page, ctx, errors };
}

// the page's side: who is here, and the checks
const PROBE = () => {
  const g = __g;
  if (window.__no) return window.__no;
  const inScene = (o) => { for (let n = o; n; n = n.parent) if (n === g.scene) return true; return false; };
  const box = new g.R.THREE_Box3();
  const nameOf = (k) => { const n = (window.__NAMES || {})[k]?.n; return n ? (n.en || n.he || k) : k; };
  const people = (cx, cz, R) => {
    const out = [], seen = new Set(), vil = new Map();
    for (const v of g.villagers.values()) vil.set(v.rig, v);
    for (const [key, rig] of Object.entries(g.speakers || {})) {
      const root = rig?.root; if (!root || seen.has(root) || root === g.player?.rig?.root || g.allies.some((a) => a.rig === rig)) continue; seen.add(root);
      if (!inScene(root) || !root.visible) continue;
      const v = vil.get(rig); if (v && (v.hidden || v.inside)) continue;
      root.updateMatrixWorld(true);
      const e = root.matrixWorld.elements, x = e[12], z = e[14];
      if (Math.hypot(x - cx, z - cz) > R) continue;
      box.setFromObject(root); const w = box.isEmpty() ? .32 : Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
      out.push({ key, name: nameOf(key), x, z, r: Math.max(.32, Math.min(1.6, w)), v, fixed: !v || !archWander(v), walk: !!v && v.mode === 'walk' });
    }
    return out;
  };
  // the roles that keep one spot (npcs.js: the trades, the acolyte, the guard's posts...) vs those who wander
  const archWander = (v) => !['priest', 'weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter', 'acolyte'].includes(v.role);
  return (window.__no = { people });
};

async function visit(page, place) {
  // V to the place; wait for its townsfolk (one a frame) and the halls' people (within 170 m)
  await page.evaluate(async (P) => { const g = __g; g.player.hp = g.player.maxHp ?? g.player.hp; await g.teleport(P.x, P.z); }, place);
  await page.waitForFunction((id) => { const S = __g.poi.folk.towns.find((s) => s.id === id); return !S || (S.live && S.npcs.length >= S.folk.length && !__g.poi.folk.queue.length); }, place.id, { timeout: 120000, polling: 250 }).catch(() => console.log('      (not all townsfolk of', place.id, 'came)'));
  await sleep(1500);
  return page.evaluate(async ({ P, MIN, SIM }) => {
    const g = __g, NO = window.__no, W = g.world, R = P.r + 25;
    const key2 = (a, b) => [a.name, b.name].sort().join(' + ');
    const pairs = new Map(), idlers = new Map(), props = new Map(), picks = new Map();
    const crowd = (g.poiCrowds?.towns || []).filter((t) => Math.hypot(t.cx - P.x, t.cz - P.z) < R + 40).flatMap((t) => t.idle || []);
    // a stall's keeper stands behind its counter, under the awning (inside the stall's solid by design)
    const backs = g.poi.folk.towns.filter((S) => Math.hypot(S.cx - P.x, S.cz - P.z) < R + 60).flatMap((S) => (S.spots?.stalls || []).map((s) => s.back));
    const look = (list, t) => {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]; if (a.walk || b.walk) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z), lim = Math.max(MIN, a.r + b.r);
        if (d < lim) { const k = key2(a, b), o = pairs.get(k); if (!o || d < o.d) pairs.set(k, { d: +d.toFixed(2), lim: +lim.toFixed(2), t, fixed: a.fixed && b.fixed, at: [+a.x.toFixed(1), +a.z.toFixed(1)], modes: [a, b].map((q) => q.v ? q.v.name.en + ':' + q.v.mode : q.name + ':fixed').join(', ') }); }
      }
      for (const a of list) {
        if (a.walk) continue;
        for (const q of crowd) { const d = Math.hypot(a.x - q.x, a.z - q.z); if (d < a.r + .45) { const o = idlers.get(a.name); if (!o || d < o.d) idlers.set(a.name, { d: +d.toFixed(2), t }); } }
        if (a.fixed && t === SIM && !backs.some((q) => Math.hypot(q.x - a.x, q.z - a.z) < .6)) { const q = { x: a.x, z: a.z }; if (W.collide.resolve(q, .15, false)) { const d = Math.hypot(q.x - a.x, q.z - a.z); if (d > .4) props.set(a.name, { at: [+a.x.toFixed(1), +a.z.toFixed(1)], d: +(d - .15).toFixed(2) }); } }
      }
    };
    const pickCheck = (list) => {
      // the mouse on each person's middle (projected): hover.js must pick that person, not one beside it
      const H = g.hover, cam = g.R.camera, inp = window.__input; if (!H || !cam || !inp) return;
      cam.updateMatrixWorld(); const v = new (cam.position.constructor)();
      for (const a of list) {
        if (a.walk) continue;
        const root = g.speakers[a.key]?.root; if (!root) continue;
        v.set(a.x, root.matrixWorld.elements[13] + 1.1, a.z).project(cam);
        if (v.z > 1 || Math.abs(v.x) > .95 || Math.abs(v.y) > .95) continue;
        if (Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) > 30) continue;
        inp.mx = (v.x + 1) / 2 * innerWidth; inp.my = (1 - v.y) / 2 * innerHeight; inp.mouseMoved = true; H.t = -1e9; H.mx = -1;
        H.tick(cam, true, false);
        const who = H.who; if (!who || who.rig?.root === root) continue;
        const wp = who.rig.root.matrixWorld.elements, d = Math.hypot(wp[12] - a.x, wp[14] - a.z);
        if (d < MIN) { const wn = list.find((b) => g.speakers[b.key]?.root === who.rig.root)?.name || '?'; picks.set(a.name, { got: wn, d: +d.toFixed(2) }); }
      }
      inp.mouseMoved = false;
    };
    let list = NO.people(P.x, P.z, R);
    look(list, 0); pickCheck(list);
    const n0 = list.length, F = g.poi.folk;
    // the town lives: Townsfolk.update in 0.2 s steps, V standing on the square (the nearest ten move), a look each second
    for (let s = 1; s <= SIM; s++) {
      for (let k = 0; k < 5; k++) F.update(.2);
      list = NO.people(P.x, P.z, R); look(list, s);
    }
    pickCheck(list);
    return { n: n0, pairs: [...pairs].map(([k, o]) => ({ who: k, ...o })), idlers: [...idlers].map(([k, o]) => ({ who: k, ...o })), props: [...props].map(([k, o]) => ({ who: k, ...o })), picks: [...picks].map(([k, o]) => ({ who: k, ...o })) };
  }, { P: place, MIN, SIM });
}

const all = {};
for (const mode of MODES) {
  const { page, ctx, errors } = await open(mode);
  await quiet(page);
  await page.evaluate(async () => { const { NAMES } = await import('/js/i18n.js'); const THREE = await import('/js/three.module.min.js'); window.__NAMES = NAMES; __g.R.THREE_Box3 = THREE.Box3; window.__input = (await import('/js/input.js')).input; });
  await page.evaluate(PROBE);
  const places = await page.evaluate(() => {
    const g = __g, out = [];
    for (const S of g.poi.folk.towns) out.push({ id: S.id, x: S.cx, z: S.cz, r: S.r || 30, kind: 'town' });
    const JP = g.jobPlaces;
    if (JP) { for (const h of Object.values(JP.HALLS)) out.push({ id: 'hall_' + h.id, x: h.x, z: h.z, r: h.r || 40, kind: 'hall' }); if (JP.tour) out.push({ id: 'jobtour', x: JP.tour.x, z: JP.tour.z, r: JP.tour.r || 34, kind: 'hall' }); }
    return out;
  });
  const res = all[mode] = {};
  for (const P of places) {
    if (ONLY && !ONLY.includes(P.id)) continue;
    const t0 = Date.now();
    const r = await visit(page, P).catch((e) => ({ err: String(e.message || e).slice(0, 200) }));
    res[P.id] = r;
    const bad = (r.pairs?.length || 0) + (r.idlers?.length || 0) + (r.props?.length || 0) + (r.picks?.length || 0);
    console.log(`  ${mode} ${P.id.padEnd(14)} people ${String(r.n ?? '?').padStart(3)}  overlaps ${bad}${r.err ? '  ERR ' + r.err : ''}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    for (const q of r.pairs || []) console.log(`      pair   ${q.who}  ${q.d} m < ${q.lim}${q.fixed ? '  (both fixed)' : ''}  at ${q.at} (t ${q.t} s)  [${q.modes}]`);
    for (const q of r.idlers || []) console.log(`      idler  ${q.who} in a crowd figure  ${q.d} m (t ${q.t} s)`);
    for (const q of r.props || []) console.log(`      prop   ${q.who} inside a solid at ${q.at} (${q.d} m deep)`);
    for (const q of r.picks || []) console.log(`      pick   the mouse on ${q.who} picks ${q.got} (${q.d} m away)`);
  }
  const towns = Object.entries(res), n = (k) => towns.reduce((s, [, r]) => s + (r[k]?.length || 0), 0);
  const where = (k) => towns.filter(([, r]) => r[k]?.length).map(([id]) => id).join(' ');
  ok(`${mode}: every place visited (${towns.length})`, towns.length > 0 && towns.every(([, r]) => !r.err), towns.filter(([, r]) => r.err).map(([id]) => id).join(' '));
  ok(`${mode}: no two people at rest inside each other (${n('pairs')})`, n('pairs') === 0, where('pairs'));
  ok(`${mode}: nobody at rest inside a crowd figure (${n('idlers')})`, n('idlers') === 0, where('idlers'));
  ok(`${mode}: no fixed person inside a wall or a prop (${n('props')})`, n('props') === 0, where('props'));
  ok(`${mode}: the mouse on a person picks that person (${n('picks')})`, n('picks') === 0, where('picks'));
  ok(`${mode}: no page errors`, errors.length === 0, errors[0]?.slice(0, 200) || '');
  await ctx.close();
}
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
