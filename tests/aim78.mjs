// aim78 (Roy 10.11): 1. "when you SPAM Q it shows some kind of unclear square on the floor, other skills too": the aim mark
// (mouseaim.js createAimMark) flashed at the cursor on every skill-key press (the skill had already cast on the press); it now
// shows only for a skill key held MARK_HOLD s. 2. "wherever the mouse is, the character looks there" (main.js ctl.look,
// entities.js Player): standing she turns to the cursor, a blow snaps to it, walking she faces the walk.
//   square   campaign: Q spammed with three skills (whirl, quake, fireball): the mark never shows, no visible untextured /
//            opaque plane lies near her, and the screen around the cursor gains no mark pixels; a deliberate hold still
//            shows the mark
//   online   the same spam with a warrior job skill online (dev server)
//   facing   the cursor at 4 places round her: standing she turns to each (within ~8 deg); over the HUD she does not;
//            Keyboard only ignores the cursor; walking (W) she faces the walk; a click while walking snaps the blow to the cursor
//            motion221 (Roy 21.11): she turns to the cursor only while she attacks or holds the attack button: standing she
//            turns to each place with the button held (no blow: its press already struck) and NOT without it; walking she faces
//            the walk; a click while walking still snaps the blow to the cursor; once the blow's linger is over, the walk again
//   errors   no page errors
//   PORT=9790 node tests/aim78.mjs [square|online|facing]
import { serve, browserUp, openGame, quiet, freshServer, ok, tally, sleep, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9790);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), b = await browserUp();
const allErr = [];

const helpers = (page) => page.evaluate(async () => {
  const M = await import('/js/mouseaim.js'), C = await import('/js/controls.js');
  window.__T = {
    M, C,
    scr: () => { const g = __g, v = g.player.pos.clone(); v.y += .9; v.project(g.R.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; },
    angTo: (sx, sy) => { const g = __g, p = g.player.pos, pt = M.groundAt(g.R.camera, sx, sy, p.y); return pt ? Math.atan2(pt.x - p.x, pt.z - p.z) : null; },
    // visible flat meshes near her that would read as a plain square: no texture map, or the aim mark itself
    squares: () => {
      const g = __g, p = g.player.pos, out = [];
      g.scene.traverseVisible((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.geometry?.type !== 'PlaneGeometry') return;
        const wp = o.getWorldPosition(o.position.clone()); if (Math.hypot(wp.x - p.x, wp.z - p.z) > 12) return;
        if (o.name === 'aimMark' || !o.material?.map) out.push({ n: o.name, map: !!o.material?.map, op: o.material?.opacity });
      });
      return out;
    },
  };
});
// the software renderer runs a few frames a second: wait in frames of the game, not in ms
const frames = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const dAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// pixels of the mark (tinted magenta by the test, see spam()) in a box round (x, y) of a screenshot (PNG decoded in the page)
async function goldAround(page, x, y, r = 40) {
  const buf = await page.screenshot({ clip: { x: Math.max(0, x - r), y: Math.max(0, y - r), width: r * 2, height: r * 2 } });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 70 && d[i + 2] > 70 && d[i + 2] < 200 && d[i] - d[i + 2] > 60) n++; // (the mark tinted magenta for the test: gold x #ff00ff, a colour no skill draws)
    return n;
  }, buf.toString('base64'));
}

async function spam(page, label, ids, cur) {
  await page.evaluate(() => { const m = __g.scene.getObjectByName('aimMark'); if (m) m.material.color.set('#ff00ff'); }); // (its pixels: unlike any skill's)
  for (const id of ids) {
    await page.evaluate((id) => { const H = __g.hero; if (!H.skills.includes(id)) H.skills.push(id); H.slots[0] = id; if ((H.level | 0) < 10) H.level = 10; }, id);
        let vis = 0, sq = [], gold = 0, casts = 0;
    for (let i = 0; i < 8; i++) {
      await page.evaluate(() => { const H = __g.hero, p = __g.player; H.mp = H.maxMp = 9999; for (const k in H.cds) H.cds[k] = 0; H.gcd = 0; p.skillT = -1; p.atk = -1; });
      await page.keyboard.down('KeyQ'); await sleep(70);
      const s = await page.evaluate(() => ({ v: __g.scene.getObjectByName('aimMark')?.visible, sq: __T.squares(), cast: __g.player.skillT >= 0 }));
      if (i === 3) gold = Math.max(gold, await goldAround(page, cur.x, cur.y));
      await page.keyboard.up('KeyQ'); await sleep(80);
      vis += s.v ? 1 : 0; sq.push(...s.sq); casts += s.cast ? 1 : 0;
    }
    ok(`[${label}] ${id}: Q spammed 8x (${casts} casts): the aim mark never flashes`, vis === 0, { vis });
    ok(`[${label}] ${id}: no untextured / mark plane near her during the spam`, sq.length === 0, sq.slice(0, 3));
    ok(`[${label}] ${id}: no mark pixels at the cursor during the spam`, gold < 6, { gold });
    await sleep(600);
  }
  // a deliberate hold still shows the mark (the existing feature, aimHint)
  await page.keyboard.down('KeyQ'); await frames(page, 4); await sleep(400); await frames(page, 4);
  const held = await page.evaluate(() => __g.scene.getObjectByName('aimMark')?.visible);
  const mp = await page.evaluate(() => { const m = __g.scene.getObjectByName('aimMark'), v = m.position.clone().project(__g.R.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  const px = await goldAround(page, mp.x, mp.y);
  ok(`[${label}] (control) the held mark's pixels are found on the screen`, px >= 6, { px });
  await page.keyboard.up('KeyQ'); await sleep(200);
  ok(`[${label}] a skill key held ${'>'}0.3 s still shows the mark`, held === true, { held });
}

if (want('square')) {
  const { page, ctx, errors } = await openGame(b, PORT, { mode: 'campaign', lvl: 40, w: 800, h: 450, q: '&god=1&mouse=1&dx=45&dz=10' });
  await quiet(page); await helpers(page); await page.evaluate(() => { __g.storyFight = true; });
  const c = await page.evaluate(() => __T.scr()); const cur = { x: c.x - 150, y: c.y - 70 };
  await page.mouse.move(cur.x, cur.y); await sleep(400);
  await spam(page, 'campaign', ['whirl', 'quake', 'fireball'], cur);
  allErr.push(...errors); await ctx.close();
}

if (want('online')) {
  const { page, ctx, errors } = await openGame(b, PORT, { mode: 'online', lvl: 40, w: 800, h: 450, q: '&god=1&mouse=1&dx=45&dz=10' });
  await quiet(page); await freshServer(page, { level: 40, active: 'warrior', jobs: { warrior: { level: 40, exp: 0, tier: 2, path: null, alloc: {}, frac: 0 } } });
  await helpers(page); await page.evaluate(() => { __g.storyFight = true; });
  const c = await page.evaluate(() => __T.scr()); const cur = { x: c.x - 150, y: c.y - 70 };
  await page.mouse.move(cur.x, cur.y); await sleep(400);
  await spam(page, 'online', ['pierce', 'bluearc'], cur);
  allErr.push(...errors); await ctx.close();
}

if (want('facing')) {
  const { page, ctx, errors } = await openGame(b, PORT, { mode: 'campaign', lvl: 40, w: 800, h: 450, q: '&god=1&mouse=1&dx=45&dz=10' });
  await quiet(page); await helpers(page);
  const c = await page.evaluate(() => __T.scr());
  const pts = [[160, 0], [-160, 0], [0, -110], [0, 35]];
  const btn = (on) => page.evaluate(async (on) => { const I = (await import('/js/input.js')).input; if (on) { __g.storyFight = true; __g._cg = __g.chargeGate; __g.chargeGate = () => false; I.keys.add('Mouse0'); I.attackHeld = true; } else { I.keys.delete('Mouse0'); I.attackHeld = false; __g.chargeGate = __g._cg; __g.storyFight = false; } }, on); // (the button held after its press: no blow, no charge; out of the town's peace, which drops a held strike)
  { // motion221: no button: standing she does not turn to the cursor
    const f0 = await page.evaluate(() => __g.player.facing);
    const x = c.x - 160, y = c.y; await page.mouse.move(x - 5, y); await page.mouse.move(x, y); await frames(page, 25);
    const r = await page.evaluate(([x, y]) => ({ f: __g.player.facing, want: __T.angTo(x, y) }), [x, y]);
    ok('[facing] standing, no button: the cursor does not turn her (motion221)', dAng(r.f, f0) < .05 && dAng(f0, r.want) > .3, { f0, ...r });
  }
  await btn(true);
  for (const [dx, dy] of pts) {
    const x = c.x + dx, y = c.y + dy;
    await page.mouse.move(x - 5, y); await page.mouse.move(x, y); await frames(page, 25);
    const r = await page.evaluate(([x, y]) => ({ f: __g.player.facing, want: __T.angTo(x, y), at: [Math.round(x), Math.round(y)], el: document.elementFromPoint(x, y)?.tagName }), [x, y]);
    ok(`[facing] standing, button held, cursor at (${dx},${dy}): she faces it`, r.want != null && dAng(r.f, r.want) < .15, r);
  }
  // smooth: one frame after a big jump of the cursor she has not snapped all the way
  {
    const a = await page.evaluate(() => __g.player.facing);
    await page.mouse.move(c.x - 160, c.y); const r = await page.evaluate(async ([x, y]) => { await new Promise((q) => requestAnimationFrame(q)); return { f: __g.player.facing, want: __T.angTo(x, y) }; }, [c.x - 160, c.y]);
    ok('[facing] the turn is smooth (not a one-frame snap)', dAng(r.f, r.want) > .05 || dAng(a, r.want) < .2, { a, ...r });
    await frames(page, 25);
  }
  // over the HUD: the cursor is ignored
  {
    const hud = await page.evaluate(() => { for (let y = innerHeight - 30; y > innerHeight * .6; y -= 20) for (let x = innerWidth * .3; x < innerWidth * .7; x += 20) { const el = document.elementFromPoint(x, y); if (el && el.tagName !== 'CANVAS' && el !== document.body) return { x, y, hit: el.tagName }; } return null; });
    const f0 = await page.evaluate(() => __g.player.facing);
    if (hud) { await page.mouse.move(hud.x, hud.y); await frames(page, 25); }
    const f1 = await page.evaluate(() => __g.player.facing);
    ok('[facing] the cursor over the HUD is ignored', !!hud && hud.hit !== 'CANVAS' && dAng(f0, f1) < .05, { hud, f0, f1 });
  }
  // Keyboard only: no cursor facing
  {
    await page.mouse.move(c.x + 160, c.y); await frames(page, 25);
    await page.evaluate(() => __T.C.setCtlMode('keyboard', { store: false }));
    const f0 = await page.evaluate(() => __g.player.facing);
    await page.mouse.move(c.x - 5, c.y + 35); await page.mouse.move(c.x, c.y + 35); await frames(page, 25);
    const f1 = await page.evaluate(() => __g.player.facing);
    ok('[facing] Keyboard only: the cursor does not turn her', dAng(f0, f1) < .05, { f0, f1 });
    await page.evaluate(() => __T.C.setCtlMode('mouse', { store: false }));
  }
  await btn(false);
  // walking (motion221, Roy 21.11: she faces the cursor only while attacking or holding the button; movefeel had her face the
  // cursor): W walks her up the screen, not toward the cursor, and she faces the walk; a click snaps the blow to the cursor
  {
    const cx = c.x + 160, cy = c.y;
    await page.evaluate(() => { __g.storyFight = true; });
    await page.mouse.move(cx, cy); await frames(page, 10);
    const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
    await page.keyboard.down('KeyW'); await frames(page, 20);
    const r = await page.evaluate(([x, y]) => ({ f: __g.player.facing, x: __g.player.pos.x, z: __g.player.pos.z, cur: __T.angTo(x, y) }), [cx, cy]);
    const walk = Math.atan2(r.x - p0.x, r.z - p0.z);
    ok('[facing] walking with W she faces the walk, not the cursor, and W walks her the screen\'s way, not toward it', Math.hypot(r.x - p0.x, r.z - p0.z) > .5 && dAng(r.f, walk) < .3 && dAng(r.cur, walk) > .6, { ...r, walk });
    await page.mouse.down(); await frames(page, 1); await page.mouse.up();
    const a = await page.evaluate(async ([x, y]) => { for (let i = 0; i < 1; i++) await new Promise((q) => requestAnimationFrame(q)); return { f: __g.player.facing, atk: __g.player.atk, cur: __T.angTo(x, y) }; }, [cx, cy]);
    ok('[facing] a click while walking: the blow goes toward the cursor', a.atk >= 0 && dAng(a.f, a.cur) < .3, a);
    await page.evaluate(() => new Promise((r) => { const f = () => (__g.player.atk < 0 ? r() : requestAnimationFrame(f)); f(); })); await frames(page, 20);
    // move154 (Roy 13.11): a blow begun on the move keeps her facing the cursor for AIM_LINGER s after it (the chain's gap): wait that out
    await page.evaluate(async () => { const { AIM_LINGER } = await import('/js/entities.js'), g = __g, t0 = g.time; await new Promise((r) => { const f = () => (g.time - t0 > AIM_LINGER + .4 ? r() : requestAnimationFrame(f)); f(); }); });
    const w = await page.evaluate(([x, y]) => ({ f: __g.player.facing, atk: __g.player.atk, cur: __T.angTo(x, y) }), [cx, cy]);
    ok('[facing] after the blow and its linger, still walking: she faces the walk again (motion221)', w.atk < 0 && dAng(w.f, walk) < .35, { ...w, walk });
    await page.keyboard.up('KeyW');
  }
  allErr.push(...errors); await ctx.close();
}

ok('no page errors', allErr.length === 0, allErr.slice(0, 3).map((e) => e.slice(0, 200)));
await b.close(); srv.close();
const { pass, fail } = tally(); console.log(`AIM78: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
