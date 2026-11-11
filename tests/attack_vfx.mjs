// Basic attacks' VFX (Roy 07.11, v38: "sometimes you don't see the VFX of the normal attacks"): every basic blow of the
// weapon in hand shows its swing effect (fx.js CombatFx.slash: the trail laid along the blade, or the old ring when no rig
// is near). The real engine in headless Chromium (as tests/attack_speed.mjs: her own update at 60 fps, the updaters, the
// combat effects' update with the camera, the hit-stop of a landed blow emulated), campaign and online, several weapons,
// standing and walking, the attack pressed every other frame (chained as fast as the combo allows) and every 20 frames,
// with no foe and with a pinned wolf in front (a landed blow: hit-stop, the hit effect). Counts the blows (main.js
// slashFx, one per blow of a move), the effects added to g.cfx.live for each, and whether each effect drew (rows of its
// band, opacity above 0) before it died. Prints one line per case: blows / effects made / effects seen, and the misses
// (a shield bash, the sword's third move's first blow, cuts no arc by design: main.js slashFx; it is counted apart).
// Result (07.11): no blow of hers ever missed its effect here; what had none was other players' MELEE blows online
// (online/remotefx.js basic drew ranged blows only): they get a swing arc now (tests/remote_vfx.mjs section 3).
//   PORT=9795 node tests/attack_vfx.mjs            (serves this folder on PORT)
//   DIAG=1                                          (env) print only, no checks
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9795), DIAG = !!process.env.DIAG;
const srv = await serve(ROOT, PORT), browser = await browserUp();

// in the page: the hooks (once)
const HOOK = async () => {
  const g = __g, F = g.cfx, T = window.__vfx = { blows: [], seen: new Map(), cur: null };
  const slash0 = g.slashFx; g.slashFx = (p, i) => { const b = { gt: g.time, combo: p.combo, i, bash: p.move?.h?.[i]?.[2]?.snd === 'bash', added: [], ret: null, rigs: 0, edge: 0 }; /* (bash: a shield bash cuts no arc, by design: main.js slashFx) */ T.blows.push(b); T.cur = b; try { slash0(p, i); } finally { T.cur = null; } };
  const trail0 = F.trail.bind(F); F.trail = (...a) => { const n = F.live.length, r = trail0(...a); if (T.cur) { T.cur.ret = r; T.cur.edge = g.player.rig?._edgeH?.length || 0; for (let k = n; k < F.live.length; k++) T.cur.added.push(F.live[k]); } return r; };
  const slashM = F.slash.bind(F); F.slash = (...a) => { const n = F.live.length; slashM(...a); if (T.cur) for (let k = n; k < F.live.length; k++) if (!T.cur.added.includes(F.live[k])) T.cur.added.push(F.live[k]); };
  // after every effects update: has each live swing effect drawn anything (rows of its band and an opacity above 0)
  T.poll = () => { for (const e of F.live) { if (e.kind !== 'trail' && e.kind !== 'slash') continue; const s = T.seen.get(e) || { rows: 0, op: 0, frames: 0 }; s.frames++; const edge = e.parts[1], n = edge.geometry.drawRange.count; s.rows = Math.max(s.rows, n > 0 ? n / 6 + 1 | 0 : 0); s.op = Math.max(s.op, n > 0 ? edge.material.opacity : 0); T.seen.set(e, s); } };
};
// a run: `secs` of game at 60 fps, the attack pressed every `every` frames, walking or not, a pinned wolf or none
const RUN = async ({ secs, every, walk, foe }) => {
  const g = __g, T = window.__vfx, p = g.player, F = g.cfx; T.blows.length = 0; T.seen.clear();
  p.cancelAttack(); p.atkCd = 0; p.inv = 0; p.hitT = 0; p.block = false; p.charge = -1; p.skillT = -1; p.facing = 0;
  const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, god = g.godmode; g.godmode = true;
  let e = null;
  if (foe) { e = g.spawnEnemy('wolf', x0, z0 + 2.2, { level: 1 }); e.maxHp = e.hp = e.baseMaxHp = 1e9; e.noNight = true; e.featCd = e.lcd = 1e9; e.state = 'idle'; e.stunT = 0; }
  let stop = 0, f = 0, wall = 0, moved = 0, hits = 0; const hit0 = g.hitEnemyRaw;
  const oph = g.playerHit; g.playerHit = (pp, combo, h, ev) => { const r = oph(pp, combo, h, ev); if (e && !e.dead) { hits++; const x = (h && h[2]) || {}; const fin = combo === pp.style.combos - 1; stop = Math.max(stop, fin ? .085 : x.heavy ? .075 : .05); } return r; };
  try {
    while (wall < secs) {
      let gdt = 1 / 60; if (stop > 0) { stop -= 1 / 60; gdt *= .16; }
      wall += 1 / 60; g.time += gdt;
      if (e) { e.pos.x = x0; e.pos.z = z0 + 2.2; e.state = 'idle'; e.knock?.set?.(0, 0, 0); }
      if (walk && Math.hypot(p.pos.x - x0, p.pos.z - z0) > 6) { moved += Math.hypot(p.pos.x - x0, p.pos.z - z0); p.pos.set(x0, y0, z0); p.snapGround(); }
      p.update(gdt, { move: walk ? { x: 0, y: 1 } : { x: 0, y: 0 }, attack: f % every === 0, attackHeld: false, block: false, sprint: false });
      for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(gdt) === false) g.updaters.splice(i, 1);
      g.fx.update(gdt); F.update(gdt, g.R.camera); g.hitFx?.update(gdt); T.poll();
      f++;
    }
  } finally { g.playerHit = oph; g.godmode = god; if (e) { e.hp = 0; e.dead = true; g.enemies = g.enemies.filter((q) => q !== e); e.rig?.root?.removeFromParent?.(); } moved += Math.hypot(p.pos.x - x0, p.pos.z - z0); p.pos.set(x0, y0, z0); p.snapGround(); p.cancelAttack(); }
  const rows = T.blows.map((b) => { const s = b.added.map((q) => T.seen.get(q) || { rows: 0, op: 0, frames: 0 }); return { combo: b.combo, i: b.i, bash: b.bash, ret: b.ret, edge: b.edge, made: b.added.length, kinds: b.added.map((q) => q.kind), seen: s.some((x) => x.rows >= 2 && x.op > .05), rows: Math.max(0, ...s.map((x) => x.rows)), op: +Math.max(0, ...s.map((x) => x.op)).toFixed(2), frames: Math.max(0, ...s.map((x) => x.frames)) }; });
  return { blows: rows.length, bash: rows.filter((r) => r.bash).length, made: rows.filter((r) => r.made > 0).length, seen: rows.filter((r) => r.seen).length, hits, moved, misses: rows.filter((r) => !r.seen && !r.bash).slice(0, 5) };
};

try {
  for (const mode of ['online', 'campaign']) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 100, label: 'attack vfx ' + mode, w: 480, h: 300 });
    await quiet(page); if (mode === 'online') await freshServer(page);
    // an open field out of town (in town she never swings: main.js townPeace), flat and clear for 11 m
    const spot = await page.evaluate(async () => {
      const g = __g, p = g.player, W = g.world, C = await import('/js/skillcore.js');
      for (let r = 60; r < 600; r += 20) for (let a = 0; a < 6.28; a += .4) {
        const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r, y0 = W.ground(x, z); let ok = !g.townAt?.(x, z, 30) && y0 > .5;
        for (let k = 0; ok && k < 24; k++) { const b = k / 24 * 6.28, d = 3 + (k % 3) * 4, X = x + Math.sin(b) * d, Z = z + Math.cos(b) * d; if (C.blockedAt(g, X, Z) || Math.abs(W.ground(X, Z) - y0) > .8 || (W.depthAt?.(X, Z) || 0) > .05) ok = false; }
        if (ok) { await g.teleport(x, z); return { x: Math.round(x), z: Math.round(z) }; }
      }
      return null;
    });
    await sleep(3000);
    await page.evaluate(() => { __g.godmode = true; __g.storyFight = true; __g.townPeace = false; });
    if (!DIAG) ok(`${mode}: an open field out of town`, !!spot, spot);
    await page.evaluate(HOOK);
    const weapons = await page.evaluate(async (mode) => {
      const C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), H = __g.hero;
      const all = Object.keys(W.WEAPONS), of = (c) => all.filter((id) => C.catOf(id) === c)[0];
      const ids = mode === 'online' ? { sword1: of('sword1'), dualSword: of('dualSword'), spear2: of('spear2'), axe2: of('axe2'), bow: 'sa_arc_shepherd_bow@40', wand: 'sa_mag_olive_wand@40' } : { village_blade: 'village_blade', village_spear: 'village_spear', current: H.weapon };
      return Object.entries(ids).filter(([, id]) => !!id);
    }, mode);
    for (const [name, id] of weapons) {
      await page.evaluate(async ([name, id]) => {
        const C = await import('/js/catalog.js'), H = __g.hero, p = __g.player;
        C.resolve(id); if (!H.weapons.includes(id)) H.weapons.push(id); H.gear.shield = null; H.stowedShield = null; p.equip(id);
        if (name === 'bow') { const ar = 'sa_arc_bronze_arrows@40'; C.resolve(ar); if (!H.gearOwned.includes(ar)) H.gearOwned.push(ar); H.wear(ar); }
        p.wearGear(); p.cancelAttack();
      }, [name, id]);
      await sleep(300);
      for (const c of [{ every: 2, walk: false, foe: false }, { every: 2, walk: true, foe: false }, { every: 20, walk: false, foe: true }, { every: 2, walk: true, foe: true }]) {
        const r = await page.evaluate(RUN, { secs: 14, ...c });
        const tag = `${mode} ${name} ${c.walk ? 'walking' : 'standing'}, a press every ${c.every} frames${c.foe ? ', a wolf in front' : ''}`;
        console.log(`      ${tag.padEnd(72)} blows ${r.blows}${r.bash ? ` (${r.bash} shield bashes: no arc by design)` : ''} effects ${r.made} seen ${r.seen}${c.foe ? ` hits ${r.hits}` : ''}${c.walk ? ` moved ${r.moved.toFixed(1)} m` : ''}${r.misses.length ? '  MISSES ' + JSON.stringify(r.misses) : ''}`);
        if (!DIAG) ok(`${tag}: every basic blow (${r.blows - r.bash}) showed its swing effect`, r.blows >= 6 && r.seen === r.blows - r.bash && r.misses.length === 0, r.misses);
        if (!DIAG && c.walk) ok(`${tag}: she walked while striking`, r.moved > 3, r.moved);
      }
    }
    if (!DIAG) ok(`${mode}: no page errors`, errors.length === 0, errors.slice(0, 2));
    await page.context().close();
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`ATTACK VFX: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
