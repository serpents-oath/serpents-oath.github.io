// PARTY DUNGEONS 4 and 5 in the game (online dev start, ?mode=online&play=1: the page's stand-in server, server.js): for each
// of The Drowned Reliquary (level 140) and The Starfall Abyss (level 170), alone: the lobby by its village (NPC, circle, map
// mark), the way in, the combat room's waves, the mechanic room alone (the tide locks' valves within the solo window / the
// orrery by its hint), the current that drags her, the mini-boss (its own kind), the ready check, the boss: its rise, its
// telegraphs (every blow after >= 0.8 s), its own shapes (the words every page draws), a weak point broken (a stagger), the
// phases with their short look at it (the camera comes back), the server's hold, its death; the reward once (a roll of its loot table),
// the way out and nothing left behind (monsters, interactions, meshes, the camera).
//   PORT=9671 node tests/dungeons_deep_flow.mjs
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const http = await import('node:http'), fs = await import('node:fs/promises'), path = await import('node:path'), url = await import('node:url');
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9671);
const ONLY = process.env.ONLY || null; // (helike | starfall: one of them)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await fs.readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 640 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const errors = [];
const open = async (q) => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  page.on('console', (m) => { if (/\[dungeons\]|dungeons /.test(m.text()) && !/server dungeon_|pending/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&story=ch2&place=elaia&hour=11${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(800);
  return page;
};
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 200 }); return true; } catch { return false; } };
const SHOTS = process.env.SHOTS || null;
const shot = async (page, name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 70 }); };

async function runOne(id, lvl, near, look) {
  console.log(`\n--- ${id} (level ${lvl})`);
  const e0 = errors.length;
  const page = await open(`&mode=online&lvl=${lvl}`);
  await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
  // 1 the lobby
  const P = await page.evaluate(async (near) => { const { PLACES } = await import('/js/terrain.js'), P = PLACES[near]; await __g.teleport(P.x + 30, P.z + 30); return { x: P.x, z: P.z }; }, near);
  ok(`${id}: its lobby is placed and its keeper built`, await until(page, (id) => !!__g.dungeons.lobbies.byId(id)?.rig, id, 180));
  const L0 = await page.evaluate(([id, P]) => {
    const g = __g, L = g.dungeons.lobbies.byId(id), C = g.dungeons.lobbies.circleOf(L);
    return { C, d: Math.hypot(L.at.x - P.x, L.at.z - P.z), pin: !!g.mapPins?.get('dg_' + id), it: g.interactables.includes(L.it), own: L.props.own.length, n: g.dungeons.lobbies.list.length };
  }, [id, P]);
  ok(`${id}: lobby 55-80 m from the village, a map mark, a talk interaction, its own way in`, L0.d > 55 && L0.d < 80 && L0.pin && L0.it && L0.own > 0, L0);
  await page.evaluate(async (C) => { await __g.teleport(C.x, C.z); }, L0.C);
  await sleep(1200); await shot(page, `${id}-lobby.jpg`);
  await page.evaluate((id) => __g.dungeons.lobbies.byId(id).it.onUse(), id);
  ok(`${id}: the keeper's window`, await until(page, () => !!document.querySelector('#dg-info [data-a=enter]'), null, 120));
  const base = await page.evaluate(() => ({ its: __g.interactables.length, kids: __g.scene.children.length }));
  await page.click('#dg-info [data-a=enter]');
  ok(`${id}: in: the realm is the dungeon, in its own look`, await until(page, (look) => __g.world.realm?.kind === 'dungeon' && __g.world.realm.style === look && !__g.cutscene, look, 120));
  ok(`${id}: the run is this dungeon's (stand-in server)`, await page.evaluate((id) => __g.dungeons.run?.d.id === id && __g.dungeons.run.life.state === 'run' && !!__g.dungeons.run.X, id));
  await shot(page, `${id}-entry.jpg`);
  const toRoom = (i) => page.evaluate(async (i) => { const r = __g.dungeons.run, s = r.spotOf(i); await __g.teleport(s.x, s.z - 2); }, i);
  const killAll = () => page.evaluate(() => { const r = __g.dungeons.run; let n = 0; for (const e of [...__g.enemies]) if (e.dgRun === r.id && !e.dead && e !== r.boss && e !== r.mini) { e.damage(1e12, __g.player.pos, {}); n++; } return n; });
  // 2 the combat room
  await toRoom(1);
  ok(`${id}: the combat room wakes`, await until(page, () => __g.enemies.some((e) => e.dgRun === __g.dungeons.run.id && !e.dead), null, 120));
  await shot(page, `${id}-combat.jpg`);
  let waves = 0;
  for (let k = 0; k < 10; k++) { const n = await killAll(); if (n) waves++; await sleep(900); if (await page.evaluate(() => __g.dungeons.run.done[1])) break; }
  ok(`${id}: every wave down, the gate opens`, await page.evaluate(() => __g.dungeons.run.done[1]), { waves });
  // 3 the mechanic room, alone
  await toRoom(2); await sleep(800);
  await shot(page, `${id}-mechanic.jpg`);
  let mech;
  if (id === 'helike') {
    mech = await page.evaluate(async () => {
      const g = __g, r = g.dungeons.run, W = r.winches, S = r.R.props.winchSpots, C = r.R.props.current, wait = (ms) => new Promise((s) => setTimeout(s, ms));
      // the current: standing in its channel she drifts west
      await g.teleport((C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2); const x0 = g.player.pos.x, t0 = g.time; await wait(1200); const drift = (x0 - g.player.pos.x) / Math.max(.01, g.time - t0);
      const win = W.window(1), kind = W.constructor.name;
      for (let i = 0; i < 3; i++) { await g.teleport(S[i].x, S[i].z); r.winchPull(i, r.now(), true); await wait(500); }
      return { kind, win, open: W.open, done: r.done[2], drift, label: r.its.map((it) => it.label?.()).filter(Boolean) };
    });
    ok('helike: the tide locks are Valves; the solo window covers the walk', mech.kind === 'Valves' && mech.win > 5, mech);
    ok('helike: the current drags her west in its channel (m/s of the game\'s clock)', mech.drift > 1, mech.drift);
    ok('helike: three valves alone in time: the locks open', mech.open && mech.done, mech);
  } else {
    mech = await page.evaluate(async () => {
      const g = __g, r = g.dungeons.run, W = r.winches, S = r.R.props.winchSpots, wait = (ms) => new Promise((s) => setTimeout(s, ms));
      const kind = W.constructor.name, start = [0, 1, 2].map((i) => W.pos(i)); let turns = 0, hintSeen = '';
      for (let k = 0; k < 40 && !W.open; k++) {
        const h = W.hint(); if (!h) break;
        hintSeen ||= document.querySelector('#dg-obj')?.textContent || '';
        await g.teleport(S[h.i].x, S[h.i].z); r.winchPull(h.i, r.now(), true); turns++; await wait(120);
      }
      await wait(400);
      return { kind, start, turns, open: W.open, done: r.done[2], misses: W.misses, hintSeen };
    });
    ok('starfall: the orrery is an Orrery, never aligned at the start', mech.kind === 'Orrery' && mech.start.every((p) => p !== 0), mech);
    ok('starfall: the hint names the next ring on the tracker', /Ring \d/.test(mech.hintSeen), mech.hintSeen);
    ok('starfall: alone, the rings keep their place: aligned by the hint, the way opens', mech.open && mech.done && mech.misses === 0, mech);
  }
  await killAll();
  // 4 the mini-boss: its own kind
  await toRoom(3);
  ok(`${id}: the mini-boss stands in its room`, await until(page, () => !!__g.dungeons.run.mini && !__g.dungeons.run.mini.dead, null, 120));
  const mini = await page.evaluate(() => { const m = __g.dungeons.run.mini; return { type: m.type || m.T?.dgBoss, key: m.T?.dgBoss, hp: m.maxHp, cls: m.constructor.name }; });
  ok(`${id}: its mini-boss is its own (${id === 'helike' ? 'strategos' : 'shade'}), DeepBoss, its HP from data x hpSolo`, mini.key === (id === 'helike' ? 'strategos' : 'shade') && mini.cls === 'DeepBoss' && mini.hp === await page.evaluate(async () => { const R = await import('/js/online/dungeons/rules.js'), d = __g.dungeons.run.d; return Math.round(d.miniHp * R.hpFactor(d, 1)); }), mini);
  await page.evaluate(async () => { const m = __g.dungeons.run.mini, p = __g.player.pos; await __g.teleport(m.pos.x, m.pos.z + 6); for (let i = 0; i < 30 && !m.dead; i++) m.damage(m.maxHp / 6, __g.player.pos, {}); });
  ok(`${id}: the mini-boss down, its gate opens`, await until(page, () => __g.dungeons.run.done[3], null, 120), await page.evaluate(() => { const m = __g.dungeons.run.mini; return m && { hp: m.hp, max: m.maxHp, dead: m.dead, st: m.state, dy: m.dyingT, tr: m.transT, ph: m.ph }; }));
  await killAll();
  // 5 the ready check
  await toRoom(4); await sleep(500);
  await page.evaluate(() => { const r = __g.dungeons.run; r.ready.say(r.me(), r.now()); });
  ok(`${id}: the ready check alone opens the boss gate`, await until(page, () => __g.dungeons.run.done[4], null, 120));
  ok(`${id}: the boss waits in the arena`, await until(page, () => !!__g.dungeons.run.boss, null, 120));
  // 6 the boss
  await toRoom(5); await page.evaluate(async () => { const A = __g.dungeons.run.R.props.arena; await __g.teleport(A.x, A.z + 8); });
  await page.evaluate(() => {
    const g = __g, r = g.dungeons.run, log = (window.__tl = []);
    for (const k of ['circle', 'cone', 'lane']) { const f = g.proj[k].bind(g.proj); g.proj[k] = (...a) => { log.push({ k: 'tele', s: k }); return f(...a); }; }
    const h = r.ctx.hit; r.ctx.hit = (S) => { log.push({ k: 'hit', s: S.s }); return h(S); };
    window.__fx = []; const fx = r.fx.bind(r); r.fx = (k, e, x) => { window.__fx.push(k); return fx(k, e, x); };
  });
  ok(`${id}: the boss rises when she steps in, the server is told`, await until(page, () => { const B = __g.dungeons.run.boss; return B?.engaged && B.state !== 'spawn' && __g.dungeons.run.serverState === 'boss'; }, null, 120));
  const kind = await page.evaluate(() => ({ key: __g.dungeons.run.boss.T.dgBoss, hp: __g.dungeons.run.boss.maxHp, dhp: __g.dungeons.run.d.hp, solo: __g.dungeons.run.d.hpSolo, cls: __g.dungeons.run.boss.constructor.name }));
  ok(`${id}: the boss is ${id === 'helike' ? 'Keteios' : 'Ouranos'} with the calibrated HP x hpSolo (solo)`, kind.key === (id === 'helike' ? 'keteios' : 'ouranos') && kind.hp === Math.round(kind.dhp * (kind.solo ?? 1)) && kind.cls === 'DeepBoss', kind);
  ok(`${id}: the boss bar shows`, await until(page, () => !!document.querySelector('.bossbar'), null, 120));
  await page.evaluate(() => { const B = __g.dungeons.run.boss, land = B.land.bind(B); B.land = () => { const P = B.part; window.__tl.push({ k: 'land', key: P?.key, kind: P?.A?.kind, t: P?.t, wind: P?.wind }); return land(); }; });
  // she stays in the fight (moved about the arena so its parts vary)
  const samp = [];
  // (the game's clock: a slow machine runs it slower than the wall's; the fight is watched for 14 s of its own clock, at most 6 min)
  const gt0 = await page.evaluate(() => __g.time);
  for (let i = 0; i < 360 && (await page.evaluate((t0) => __g.time - t0, gt0)) < 14; i++) {
    await sleep(1000);
    samp.push(await page.evaluate(() => { const B = __g.dungeons.run.boss; return `${B.state}/${B.anim.act}/${B.part?.key || '-'}/g${B.gap?.toFixed(1)}/s${(B.stunT || 0).toFixed(1)}/t${__g.time.toFixed(1)}`; }));
    await page.evaluate((i) => { const A = __g.dungeons.run.R.props.arena, a = i * 1.1, r = 6 + (i % 3) * 4; __g.player.pos.x = A.x + Math.sin(a) * r; __g.player.pos.z = A.z + Math.cos(a) * r; }, i);
    if (i === 6) await shot(page, `${id}-boss.jpg`);
  }
  const cam = await page.evaluate(() => ({ wide: __g.camWide }));
  ok(`${id}: the camera steps back in the fight`, cam.wide > 1.1, cam);
  const tl = await page.evaluate(() => window.__tl);
  const lands = tl.filter((x) => x.k === 'land'), hits = tl.filter((x) => x.k === 'hit');
  ok(`${id}: it fights: telegraphs and blows`, tl.filter((x) => x.k === 'tele').length >= 3 && hits.length >= 3, { lands: lands.map((x) => x.key), hits: [...new Set(hits.map((x) => x.s))], samp });
  ok(`${id}: every blow after a wind-up of at least 0.8 s`, lands.length > 0 && lands.every((x) => x.t >= .8 - 1e-6 && x.wind >= .8 - 1e-6), lands.map((x) => `${x.key} ${x.t?.toFixed(2)}`));
  ok(`${id}: its own shapes heard (capital-letter words drawn on every page)`, hits.some((x) => /[A-Z]|g|a/.test(x.s) && !['c', 'o', 'l'].includes(x.s)) || lands.some((x) => ['quake', 'gaze', 'flood', 'meteor', 'beam', 'well', 'shatter', 'pull'].includes(x.kind)), [...new Set(hits.map((x) => x.s))]);
  // a weak point: Keteios's lantern from the front (phase 1); Ouranos's crown needs its last phase, so: its heart after a beam (phase 2+), below
  if (id === 'helike') {
    const wk = await page.evaluate(async () => {
      const B = __g.dungeons.run.boss; B.cancelPart(); B.gap = 3; const f = B.toWorld(0, 10), THREE = await import('/js/three.module.min.js');
      for (let i = 0; i < 4 && !B.wkS.lure.broken; i++) B.transT = 0, B.damage(B.maxHp * .012, new THREE.Vector3(f.x, 0, f.z), {});
      for (let i = 0; i < 300 && !(B.anim.wk & 1); i++) await new Promise((s) => setTimeout(s, 100));
      return { broken: B.wkS.lure.broken, stun: B.stunT > 0 || B.state === 'stag', vuln: B.vulnT > 0, wk: B.anim.wk, off: B.offT.lure > 0, fx: window.__fx.includes('break') };
    });
    ok('helike: the lantern (a weak point) breaks from the front: a stagger, a damage window, the gaze off for a while', wk.broken && wk.stun && wk.vuln && (wk.wk & 1) && wk.off && wk.fx, wk);
  }
  // the phases: its HP down past each threshold; a short look at it each time (g.cam.focus), then back on her
  const ph = await page.evaluate(async () => {
    const r = __g.dungeons.run, B = r.boss, out = [], wait = (ms) => new Promise((s) => setTimeout(s, ms));
    const to = async (f, want) => {
      while (B.frac() > f && !B.dead) { if (B.transT > 0) { await wait(100); continue; } B.damage(B.maxHp * .03, __g.player.pos, {}); await wait(50); }
      for (let i = 0; i < 600 && B.ph < want; i++) await wait(100); // (the phase turns on its next frame)
      let focus = false; for (let i = 0; i < 100 && !focus; i++) { focus = !!__g.cam.focus; await wait(50); }
      for (let i = 0; i < 1200 && __g.cam.focus; i++) await wait(100);
      out.push({ ph: B.ph, enr: !!B.B.phases[B.ph]?.enrage, focus, back: !__g.cam.focus, banner: document.querySelector('.dg-banner')?.textContent || '' });
    };
    for (const [i, P] of B.B.phases.slice(1).entries()) await to(P.at - .03, i + 1);
    return out;
  });
  const nph = await page.evaluate(() => __g.dungeons.run.boss.B.phases.length);
  ok(`${id}: every phase reached in order (${nph})`, ph.length === nph - 1 && ph.every((p, i) => p.ph === i + 1), ph);
  ok(`${id}: each phase turn: a short look at the boss, then the camera is hers again`, ph.every((p) => p.focus && p.back), ph);
  ok(`${id}: the last phase is enraged`, ph[ph.length - 1]?.enr, ph[ph.length - 1]);
  if (id === 'starfall') {
    const st = await page.evaluate(async () => {
      const B = __g.dungeons.run.boss, wait = (ms) => new Promise((s) => setTimeout(s, ms)), po = B.anim.po;
      // its heart opens after a beam: force one, then strike from the front
      B.cancelPart(); B.stunT = 0; B.next = {}; const A = B.B.parts.beam; B.heartT = 0;
      B.part = null; B.endPart = B.endPart.bind(B);
      B.part = { key: 'beam', A, ph: 'strike', t: A.wind, wind: A.wind, tele: [], spots: [], a: B.facing, T: null, t2: 99 }; B.endPart();
      const open = B.weakOpen('heart'), f = B.toWorld(0, 9), THREE = await import('/js/three.module.min.js');
      for (let i = 0; i < 6 && !B.wkS.heart.broken; i++) B.transT = 0, B.damage(B.maxHp * .01, new THREE.Vector3(f.x, 0, f.z), {});
      await wait(200);
      return { open, broken: B.wkS.heart.broken, crownOpen: B.weakOpen('crown'), po, wo: B.anim.wo };
    });
    ok('starfall: its heart opens after a beam and breaks from the front', st.open && st.broken, st);
    ok('starfall: the plates have turned with the phases, the crown is open in the last', st.po > 0 && st.crownOpen, st);
  }
  // the server holds it at 1, then its word: Complete
  const held = await page.evaluate(async () => { const B = __g.dungeons.run.boss; for (let i = 0; i < 40; i++) { B.transT = 0; B.damage(B.maxHp * .05, __g.player.pos, {}); } await new Promise((s) => setTimeout(s, 400)); return { hp: B.hp, dead: B.dead }; });
  ok(`${id}: the page cannot kill it: held at 1 HP`, held.hp >= 1 && !held.dead, held);
  ok(`${id}: the boss's HP is hp x hpSolo (the stand-in's row and the page's boss)`, await page.evaluate(async () => { const R = await import('/js/online/dungeons/rules.js'), r = __g.dungeons.run, I = r.server.local.inst.get(r.id); return I.hp === R.bossHpFor(r.d, 1) && r.boss.maxHp === I.hp && I.hp === Math.round(r.d.hp * r.d.hpSolo); }));
  await page.evaluate(() => { const r = __g.dungeons.run, S = r.server.local, I = S.inst.get(r.id); I.bossAt -= 900; for (const m of S.mem.values()) if (m.i === r.id) { m.credit = 1e12; m.creditAt = Date.now() / 1000; } I.dmg = I.hp - 10; r.boss.mine = 50; });
  ok(`${id}: the server's word: Complete`, await until(page, () => __g.dungeons.run.won && __g.dungeons.run.life.state === 'done', null, 120));
  ok(`${id}: its death plays out`, await until(page, () => { const B = __g.dungeons.run.boss; return !B || B.dead; }, null, 240));
  // 7 the reward, once
  await toRoom(6);
  const before = await page.evaluate(() => ({ exp: __g.hero.exp, lv: __g.hero.level, relic: __g.hero.count?.('relic') ?? 0 }));
  await page.evaluate(() => __g.dungeons.run.claim());
  ok(`${id}: the reward screen`, await until(page, () => !!document.querySelector('#dg-reward'), null, 120));
  await shot(page, `${id}-reward.jpg`);
  const after = await page.evaluate(() => ({ exp: __g.hero.exp, lv: __g.hero.level, relic: __g.hero.count?.('relic') ?? 0, roll: [...__g.dungeons.run.server.local.rewards.values()][0]?.reward, pot: __g.dungeons.run.d.reward.potion, label: __g.dungeons.run.its.map((it) => it.label?.()) }));
  const rows = await (async () => { const { byId: byIdOf } = await import('../js/online/dungeons/data.js'), L = byIdOf(id).loot; return [...L.etc, ...L.potions].map((r) => r[0]); })(), gotRelic = after.roll?.items?.find(([i]) => i === 'relic')?.[1] || 0;
  ok(`${id}: reward: EXP up, a roll of its own loot table (its items given)`, (after.exp !== before.exp || after.lv > before.lv) && after.roll?.items?.length >= 1 && after.roll.items.every(([i]) => rows.includes(i)) && after.relic - before.relic === gotRelic, { before, after: { ...after, label: undefined } });
  await page.evaluate(async () => { const r = __g.dungeons.run; r.claimed = null; await r.claim(); });
  await sleep(500);
  const again = await page.evaluate(() => ({ exp: __g.hero.exp, lv: __g.hero.level, relic: __g.hero.count?.('relic') ?? 0, R: __g.dungeons.run.server.local.rewards.size }));
  ok(`${id}: a second claim pays nothing more`, again.exp === after.exp && again.lv === after.lv && again.relic === after.relic && again.R === 1, again);
  // 8 out: nothing left
  await page.evaluate(() => { window.__its = [...__g.dungeons.run.its]; __g.dungeons.run.leave(); });
  ok(`${id}: out: back at the lobby, the realm gone`, await until(page, () => !__g.world.realm && !__g.dungeons.run && !__g.cutscene, null, 120));
  const out = await page.evaluate(() => { const g = __g, M = g.dungeons.LEAKS; return { left: window.__its.filter((it) => g.interactables.includes(it)).length, open: M.open, foes: g.enemies.filter((e) => String(e.netId || '').startsWith('dg:')).length, focus: !!g.cam.focus, wide: g.camWide, its: g.interactables.length, kids: g.scene.children.length }; });
  ok(`${id}: cleanup: no run open, no monster, no interaction, the camera hers (no focus, not wide)`, out.open === 0 && out.foes === 0 && out.left === 0 && !out.focus && out.wide <= 1, { out, base });
  ok(`${id}: no page errors`, errors.length === e0, errors.slice(e0, e0 + 3));
  await page.close();
}

if (!ONLY || ONLY === 'helike') await runOne('helike', 140, 'kastoria', 'drowned');
if (!ONLY || ONLY === 'starfall') await runOne('starfall', 170, 'chios', 'starfall');
await browser.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
