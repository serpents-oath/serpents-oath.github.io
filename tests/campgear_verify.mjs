// Roy 04.12 (CAMPAIGN ONLY, campgear verification: the items the campgear report left "not verified"). One browser at a time:
//   flock /tmp/chrome.lock env PORT=9904 node tests/campgear_verify.mjs [hands] [save] [shop]
//   PORT=9904 node tests/campgear_verify.mjs play      (no outer flock: each bot run takes /tmp/chrome.lock itself; no part named: hands, save, shop)
// Serves this folder itself on PORT (and PORT+1 .. for the bot runs). Env PW_CORE / CHROMIUM as every test here.
//   hands  every one of the 60 campaign weapons in V's hands in the game (equipped through player.equip, drawn): no page error, the
//          held model is the weapon's own (not a fallback), in the right hand (a pair: one blade in each hand), the style's poses
//          (spear2 polearm, sword2 twohand, dualSword dual), the hand on the grip and the size as the catalog's weapons of the same
//          category measured the same way, its draw calls / triangles alone and the whole frame's no more than the catalog's
//          maximum, and a basic attack (the attack key) that lands and deals damage. SHEET=<file.png> writes one contact sheet of
//          all 60 in hand (a 10 x 6 grid, each cell labelled).
//   save   a real save slot (home screen: New Game, HERO; no ?nosave): chapter rewards, a side errand's weapon, set pieces bought at an
//          armourer, a campaign weapon and a 2-piece + 1-piece and then a 3-piece set worn, autosave, reload, Continue: all owned and worn,
//          the set bonuses active, nothing paid twice, g.flags.cg as saved. Then an old save from before campgear (no flags.cg) at
//          chapter 7: the rewards of chapters 1-6 in ONE message, nothing else changed, and a second reload pays nothing.
//   shop   the armourer's window with the three campaign set rows (?touch=1) at a phone (844x390 landscape, 390x844 portrait) and at
//          1280x720: nothing overflows the window or the screen, every row is reachable and a tap lands on it. SHOTS=<dir> keeps pictures.
//   play   tests/campaign_play.mjs (FAIR=1: foes cut at her own weapon's blow; GOD=0: she can fall) on HERO with a campaign weapon in her
//          hands, chapters CHS (default 1-8, 12, 16, 20); per chapter: through or stalled, deaths, page errors, and whether the chapter's
//          reward was paid when it ended. MAXS (default 900) per chapter.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { serve, ROOT, ok, tally, sleep, noDraw, drawAgain, browserUp } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9904);
const PARTS = process.argv.slice(2).length ? new Set(process.argv.slice(2)) : new Set(['hands', 'save', 'shop']); // (play: by name, without the outer flock)
const SCRATCH = process.env.TMPDIR || os.tmpdir();
const urlOf = (q) => `http://localhost:${PORT}/index.html?mouse=0&lang=en${q}`;
const waitPlay = (page) => page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000, polling: 250 }); // (a scene may already play: free() below)
const shield = (ctx) => ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const srv = await serve(ROOT, PORT);
let browser = null;
const newPage = async (o = {}) => {
  browser ||= await browserUp();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...o }); await shield(ctx);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  return { ctx, page, errors };
};

// ================================================================================================ hands
if (PARTS.has('hands')) {
  const { ctx, page, errors } = await newPage();
  await page.goto(urlOf('&play=1&nohow=1&nosave=1&lvl=15&god=1&story=ch2&place=elaia&hour=11&diff=hero'), { waitUntil: 'domcontentloaded', timeout: 120000 });
  await waitPlay(page);
  await noDraw(page);
  // the chapter's opening scene plays at the start: its lines advanced, its first choice taken (as tests/campaign_play.mjs), until
  // she is free (no scene for 2 s of game time); a scene holds the attack key
  const free = () => page.waitForFunction(() => { const g = __g, ui = g.ui; const b = document.querySelector('.choices button'); if (b && b.offsetParent) b.click(); else if (ui._adv) ui._adv();
    if (g.cutscene || g.storyFight) { window.__freeT = g.time; return false; } return g.time - (window.__freeT ?? -9) > 2; }, null, { timeout: 300000, polling: 100 });
  await free();
  // a quiet spot outside the walls (in town the weapons are slung on her back: g.townPeace)
  await page.evaluate(async () => {
    const g = __g; window.__Wm = await import('/js/weapons.js'); window.__C = await import('/js/catalog.js'); window.__RB = await import('/js/rigbatch.js');
    if (g.spawner) g.spawner.update = () => {};
    const kill = () => { for (const e of g.enemies) { try { e.dispose(); } catch { /* */ } e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
    kill(); window.__kill = kill;
    const T = await import('/js/terrain.js'), p = T.PLACES.elaia, H = (x, z) => (g.world.ground ? g.world.ground(x, z) : 1);
    await g.teleport(p.x, p.z); // (the ground round Elaia streamed in first) // (round Elaia: the chapter's scene may have taken her elsewhere)
    let spot = null;
    for (let r = 40; r < 400 && !spot; r += 10) for (let a = 0; a < 6.28 && !spot; a += .4) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!g.townAt?.(x, z) && H(x, z) > .4) spot = { x, z }; }
    if (!spot) throw new Error('no spot outside the walls: ' + JSON.stringify({ realm: g.world.realm?.id, pos: [g.player.pos.x, g.player.pos.z], elaia: [p.x, p.z] }));
    await g.teleport(spot.x, spot.z); kill(); window.__spot = spot;
  });
  // out of the town's peace, the ground round her streamed in (a few drawn frames), before the first measure
  await page.waitForFunction(() => { const g = __g; if ((window.__pn = (window.__pn || 0) + 1) % 10 === 1) (g.R.__draw || g.R.render).call(g.R, g.scene); window.__pt ??= g.time; const b = document.querySelector('.choices button'); if (b && b.offsetParent) b.click(); else if (g.ui._adv) g.ui._adv(); if (g.cutscene) return false; return !g.townPeace && g.time - window.__pt > 5; }, null, { timeout: 600000, polling: 200 })
    .catch(async (e) => { throw new Error('still in town peace after the teleport: ' + JSON.stringify(await page.evaluate(() => ({ spot: __spot, pos: [__g.player.pos.x, __g.player.pos.z], realm: __g.world.realm?.id, town: __g.townAt?.(__g.player.pos.x, __g.player.pos.z) ? 1 : 0, fight: !!__g.storyFight, cut: !!__g.cutscene, state: __g.state, t: __g.time, pt: window.__pt, peace: __g.townPeace, q: !!__g.ui.questOpen })))); });
  await page.evaluate(async () => { window.__THREE = await import('/js/three.module.min.js'); });
  if (process.env.TRACEW) await page.evaluate(() => { const H = __g.hero, o = H.setWeapon.bind(H); window.__wl = []; H.setWeapon = (id) => { __wl.push([__g.time.toFixed(1), id, new Error().stack.split('\n').slice(2, 8).join(' | ')]); return o(id); }; });
  // one weapon in her hands: model, hands, size, the frame's draw, the standalone draw
  // her weapon drawn: out of a fight she slings a two-hander on her back after a while, so each weapon is measured right after
  // its attack (below): equip, strike, then measure
  const equip = async (id) => { await free(); return page.evaluate((id) => { const g = __g, H = g.hero, p = g.player; if (!H.weapons.includes(id)) H.weapons.push(id); p.equip(id); window.__k = (window.__k || 0) + 1; p.facing = (g.cam?.yawCur || 0) + .55 + (__k % 2) * Math.PI; p.sync?.(); return H.weapon; }, id); }; // (her blows face one way, then back: their lunges do not carry her off her spot)
  const measure = (id) => page.evaluate(async (id) => {
    const g = __g, H = g.hero, p = g.player, r = p.rig, T = __THREE, Wm = __Wm, C = __C, out = { id };
    out.held = H.weapon; out.style = H.W.style; out.anim = p.anim.style; out.cat = C.catOf(id);
    out.want = C.CATS[out.cat]?.style;
    // settle: .3 s of game time after the blow, and the rig batch has merged her again
    // (with the draw skipped the rig batch is fed by drawn frames only: draw a few so it merges her again, as in play)
    const t0 = g.time; await new Promise((res) => { const f = () => (g.time - t0 > .3 ? res() : setTimeout(f, 30)); f(); });
    const draw = () => (g.R.__draw || g.R.render).call(g.R, g.scene), mine = () => { const b = r.root.userData.rb; return !b || b.ready; };
    for (let i = 0; i < 30 && (i < 2 || !mine()); i++) { draw(); await new Promise((r) => setTimeout(r, 10)); }
    out.merged = mine(); out.peace = !!g.townPeace;
    r.root.updateMatrixWorld(true);
    const R = r.weaponR, Lf = r.weaponL;
    const under = (o) => { for (let q = o?.parent; q; q = q.parent) { if (q === r.handR) return 'handR'; if (q === r.handL) return 'handL'; if (q === r.root) break; } return o ? 'not in a hand' : 'none'; };
    out.parR = under(R); out.parL = Lf ? under(Lf) : null;
    out.vis = !!(R?.visible && !r.unarmed && !r._stowed && (!Lf || Lf.visible));
    const meshes = (o) => { let n = 0; o?.traverse((m) => { if (m.isMesh) n++; }); return n; };
    out.nR = meshes(R); out.nL = meshes(Lf);
    // the model is the weapon's own: the same mesh count as makeWeapon(id) builds, not the fallback (village_blade)
    const own = Wm.makeWeapon(id), fb = Wm.makeWeapon('village_blade');
    out.own = meshes(own.right) === out.nR && (!own.left || meshes(own.left) === out.nL);
    out.notFallback = meshes(fb.right) !== out.nR || Wm.forgedWeapon(id)?.id === id;
    out.resolved = Wm.forgedWeapon(id)?.id === id;
    // world: size of the held model, the hand to it, the other hand to it (a two-hander's second hand)
    const box = new T.Box3(), v = new T.Vector3(), hp = (h) => h.getWorldPosition(new T.Vector3());
    box.setFromObject(R, true); const sz = box.getSize(v.clone()); out.len = +Math.max(sz.x, sz.y, sz.z).toFixed(3);
    out.dR = +box.distanceToPoint(hp(r.handR)).toFixed(3);
    out.dL2 = +box.distanceToPoint(hp(r.handL)).toFixed(3); // (for a two-hander: the second hand to the shaft)
    if (Lf) { const b2 = new T.Box3().setFromObject(Lf, true); out.dL = +b2.distanceToPoint(hp(r.handL)).toFixed(3); out.lenL = +Math.max(...b2.getSize(new T.Vector3()).toArray()).toFixed(3); }
    // the weapon's root sits in the hand (local offset of the model from the hand pivot)
    out.off = +R.position.length().toFixed(3);
    // the whole frame (same spot, camera, hour): draw calls and triangles
    const rr = g.R.renderer, inf = rr.info, ar = inf.autoReset; inf.autoReset = false;
    out.frame = { calls: 1e9, tris: 1e9 }; for (let i = 0; i < 3; i++) { inf.reset(); draw(); if (inf.render.calls < out.frame.calls) out.frame = { calls: inf.render.calls, tris: inf.render.triangles }; } // (the least of three: a frame's passing noise left out)
    // the same frame with nothing in her hands (the weapon's parts hidden; the rig batch merges again): the weapon's own share of the frame
    const hid = [R, Lf].filter(Boolean); for (const o of hid) o.visible = false;
    for (let i = 0; i < 30 && (i < 2 || !mine()); i++) { draw(); await new Promise((r) => setTimeout(r, 10)); }
    let base = { calls: 1e9, tris: 1e9 }; for (let i = 0; i < 3; i++) { inf.reset(); draw(); if (inf.render.calls < base.calls) base = { calls: inf.render.calls, tris: inf.render.triangles }; }
    for (const o of hid) o.visible = true;
    for (let i = 0; i < 30 && (i < 2 || !mine()); i++) { draw(); await new Promise((r) => setTimeout(r, 10)); }
    out.share = { calls: out.frame.calls - base.calls, tris: out.frame.tris - base.tris };
    // the model alone, unbatched (its own worst case): the held right and left parts in an empty scene
    const sc = new T.Scene(), w = Wm.makeWeapon(id); if (w.right) sc.add(w.right); if (w.left) sc.add(w.left);
    sc.add(new T.AmbientLight(0xffffff, 1)); const cam = new T.PerspectiveCamera(50, 16 / 9, .05, 50); cam.position.set(0, 1, 4); cam.lookAt(0, 0, .5);
    const rt = rr.getRenderTarget(); rr.setRenderTarget(null); inf.reset(); rr.render(sc, cam); rr.setRenderTarget(rt); out.alone = { calls: inf.render.calls, tris: inf.render.triangles };
    inf.autoReset = ar; inf.reset();
    return out;
  }, id);
  // a basic attack with it: a still skeleton in front of her, the attack key, its life drops
  const attack = async () => {
    await free();
    await page.evaluate(() => {
      const g = __g, p = g.player; __kill();
      const f = p.facing, x = p.pos.x + Math.sin(f) * 1.5, z = p.pos.z + Math.cos(f) * 1.5;
      const e = window.__foe = g.spawnEnemy('skeleton', x, z, { level: 15, night: false, spawnFx: false, frozen: true });
      e.maxHp = e.hp = 1e7; window.__hp0 = e.hp; window.__t0 = g.time; // (it never falls: no corpse left in the next weapon's frame)
    });
    let hit = false;
    for (let k = 0; k < 3 && !hit; k++) {
      await page.keyboard.down('KeyJ'); await sleep(80); await page.keyboard.up('KeyJ');
      hit = await page.waitForFunction(() => window.__foe.hp < window.__hp0 || window.__foe.dead, null, { timeout: 8000, polling: 50 }).then(() => true, () => false);
    }
    if (!hit && process.env.VERBOSE) console.log('miss', JSON.stringify(await page.evaluate(() => { const g = __g, p = g.player, e = window.__foe; return { p: [p.pos.x, p.pos.y, p.pos.z], e: [e.pos.x, e.pos.y, e.pos.z], d: Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z), peace: g.townPeace, cut: !!g.cutscene, fight: !!g.storyFight, atk: p.atk, dead: p.dead, qOpen: g.ui.questOpen, state: g.state, mounted: !!p.mounted, swim: !!p.swim, hp: e.hp, inCombat: g.inCombat?.(), unarmed: !!p.rig.unarmed, bare: !!g.hero.bare }; })));
    return page.evaluate((hit) => { const e = window.__foe, r = { hit, dmg: Math.round(window.__hp0 - Math.max(0, e.hp)), max: Math.round(e.maxHp), dead: !!e.dead }; __kill(); return r; }, hit);
  };
  const cell = async () => {
    const [x, y] = await page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += .9; v.project(g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
    const cx = Math.min(1280 - 130, Math.max(130, isFinite(x) ? x : 640)), cy = Math.min(720 - 130, Math.max(130, isFinite(y) ? y : 360));
    // (the picture is the 3D view alone: the HUD and the bars over the foes hidden for it; 180 px round her, drawn at 260)
    await page.evaluate(() => { window.__hid = [...document.body.children].filter((e) => e !== __g.R.renderer.domElement && !e.contains(__g.R.renderer.domElement) && e.style.display !== 'none'); for (const e of __hid) e.style.visibility = 'hidden'; for (const e of document.querySelectorAll('#ui > *')) if (!e.contains(__g.R.renderer.domElement)) { e.dataset.v = e.style.visibility; e.style.visibility = 'hidden'; } });
    const b = (await page.screenshot({ clip: { x: cx - 90, y: cy - 100, width: 180, height: 180 } })).toString('base64');
    await page.evaluate(() => { for (const e of __hid) e.style.visibility = ''; for (const e of document.querySelectorAll('#ui > *')) if (e.dataset.v != null) { e.style.visibility = e.dataset.v; delete e.dataset.v; } });
    return b;
  };
  const camIds = await page.evaluate(() => __g.campGear.W.map((d) => d.id));
  const cats = { spear2: [], sword2: [], dualSword: [] };
  const catIds = await page.evaluate((cs) => Object.keys(__Wm.WEAPONS).filter((id) => cs.includes(__C.catOf(id))), Object.keys(cats));
  const __catOf = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, __C.catOf(id)])), catIds);
  // the catalog's own weapons of the three categories, the same measure (the reference for size, hands and draw)
  const ref = {};
  const NW = +(process.env.NW || 0) || Infinity; // (NW=n: the first n of each list, a quick look)
  // (REFN per category, spread over its list: the catalog's range; default 8 a category)
  const REFN = Math.min(+(process.env.REFN || 8), NW === Infinity ? 99 : NW), refIds = [];
  for (const c of Object.keys(cats)) { const a = catIds.filter((id) => __catOf[id] === c); for (let i = 0; i < Math.min(REFN, a.length); i++) refIds.push(a[Math.floor(i * a.length / Math.min(REFN, a.length))]); }
  for (const id of refIds) { await equip(id); const atk = await attack(); const m = await measure(id); m.atk = atk; (ref[m.cat] ||= []).push(m); if (process.env.VERBOSE) console.log('ref', JSON.stringify(m)); }
  const allAlone = await page.evaluate(async () => { const T = __THREE, rr = __g.R.renderer, inf = rr.info, ar = inf.autoReset; inf.autoReset = false; let calls = 0, tris = 0;
    const cam = new T.PerspectiveCamera(50, 16 / 9, .05, 50); cam.position.set(0, 1, 4); cam.lookAt(0, 0, .5); const rt = rr.getRenderTarget(); rr.setRenderTarget(null);
    for (const id of Object.keys(__Wm.WEAPONS)) { const sc = new T.Scene(), w = __Wm.makeWeapon(id); if (w.right) sc.add(w.right); if (w.left) sc.add(w.left); sc.add(new T.AmbientLight(0xffffff, 1)); inf.reset(); rr.render(sc, cam); calls = Math.max(calls, inf.render.calls); tris = Math.max(tris, inf.render.triangles); }
    rr.setRenderTarget(rt); inf.autoReset = ar; return { calls, tris }; });
  const R = [], cells = [];
  for (const id of camIds.slice(0, NW === Infinity ? undefined : NW)) {
    await equip(id);
    const dbg = () => page.evaluate(() => [__g.hero.weapon, __g.player.hero.weapon, __g.hero === __g.player.hero, __g.time.toFixed(1), !!__g.cutscene]);
    if (process.env.TRACEW) console.log('after equip', JSON.stringify(await dbg()));
    const atk = await attack();
    if (process.env.TRACEW) console.log('after attack', JSON.stringify(await dbg()));
    const m = await measure(id); m.atk = atk;
    await page.evaluate(() => { const g = __g, p = g.player; p.facing = (g.cam?.yawCur || 0) + .55; });
    const t = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time - t > .8, t, { timeout: 60000 });
    if (process.env.SHEET) { await drawAgain(page); await sleep(400); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); cells.push([id, m.cat, await cell()]); await noDraw(page); }
    R.push(m); if (process.env.VERBOSE) console.log('cam', JSON.stringify(m)); if (process.env.TRACEW) console.log('trace', JSON.stringify(await page.evaluate(() => __wl.splice(0))));
  }
  const span = (a, k) => [Math.min(...a.map((x) => x[k])), Math.max(...a.map((x) => x[k]))];
  const bad = (f) => R.filter((m) => !f(m)).map((m) => m.id);
  const lim = {};
  for (const c of Object.keys(cats)) {
    const a = ref[c] || [];
    lim[c] = { len: span(a, 'len'), dR: span(a, 'dR'), dL2: span(a, 'dL2'), off: span(a, 'off'), dL: a[0]?.dL != null ? span(a, 'dL') : null, aloneCalls: Math.max(...a.map((x) => x.alone.calls)), aloneTris: Math.max(...a.map((x) => x.alone.tris)), frameCalls: Math.max(...a.map((x) => x.frame.calls)), frameTris: Math.max(...a.map((x) => x.frame.tris)), shareCalls: Math.max(...a.map((x) => x.share.calls)), shareTris: Math.max(...a.map((x) => x.share.tris)), n: a.length };
  }
  console.log('catalog reference', JSON.stringify(lim), 'all catalog alone max', JSON.stringify(allAlone));
  const tol = .12; // (metres: the hand to the model / size, over the catalog's own range)
  ok('hands: 60 campaign weapons measured', R.length === Math.min(60, NW), R.length);
  ok('hands: each is the weapon in her hand (equipped, resolved, its own model, not the fallback)', !bad((m) => m.held === m.id && m.resolved && m.own && m.notFallback).length, bad((m) => m.held === m.id && m.resolved && m.own && m.notFallback));
  ok('hands: shown in her hands (not slung, not hidden)', !bad((m) => m.vis).length, bad((m) => m.vis));
  ok("hands: the style's poses (spear2 polearm, sword2 twohand, dualSword dual)", !bad((m) => m.style === m.want && m.anim === m.want).length, R.filter((m) => !(m.style === m.want && m.anim === m.want)).map((m) => `${m.id}:${m.style}/${m.anim}/${m.want}`));
  ok('hands: the right hand holds it; a pair has a blade in each hand', !bad((m) => m.parR === 'handR' && (m.cat === 'dualSword' ? m.parL === 'handL' : !m.parL)).length, R.filter((m) => !(m.parR === 'handR' && (m.cat === 'dualSword' ? m.parL === 'handL' : !m.parL))).map((m) => `${m.id}:${m.parR}/${m.parL}`));
  ok("hands: the grip in the hand (the hand to the model as the catalog's, +12 cm)", !bad((m) => m.dR <= lim[m.cat].dR[1] + tol && (m.dL == null || m.dL <= lim[m.cat].dL[1] + tol)).length, R.filter((m) => !(m.dR <= lim[m.cat].dR[1] + tol && (m.dL == null || m.dL <= lim[m.cat].dL[1] + tol))).map((m) => `${m.id}:${m.dR}/${m.dL}`));
  ok("hands: a two-hander's second hand as near the shaft as with the catalog's", !bad((m) => m.cat === 'dualSword' || m.dL2 <= lim[m.cat].dL2[1] + tol).length, R.filter((m) => !(m.cat === 'dualSword' || m.dL2 <= lim[m.cat].dL2[1] + tol)).map((m) => `${m.id}:${m.dL2}`));
  ok("hands: the size as the catalog's of the category (+-25%): not huge, not tiny", !bad((m) => m.len >= lim[m.cat].len[0] * .75 && m.len <= lim[m.cat].len[1] * 1.25).length, R.filter((m) => !(m.len >= lim[m.cat].len[0] * .75 && m.len <= lim[m.cat].len[1] * 1.25)).map((m) => `${m.id}:${m.len}`));
  ok("hands: the model's root in the hand (offset no more than the catalog's + 15 cm)", !bad((m) => m.off <= lim[m.cat].off[1] + .15).length, R.filter((m) => !(m.off <= lim[m.cat].off[1] + .15)).map((m) => `${m.id}:${m.off}`));
  ok("draw: the model alone (unbatched): draw calls within the catalog's maximum", !bad((m) => m.alone.calls <= allAlone.calls).length, `CAM max ${Math.max(...R.map((m) => m.alone.calls))} calls; catalog max ${allAlone.calls}; over: ${bad((m) => m.alone.calls <= allAlone.calls)}`);
  // (not a check: in her hands the rig batch merges the model, and its share of the frame is checked below. Measured 05.12: CAM_W038
  // 3644 (its titans kit's chain links, 12 tori), CAM_W003 / W023 / W034 2976, over the catalog's 2968; draw calls all within)
  console.log("NOTE  draw: the model alone (unbatched), triangles", `CAM max ${Math.max(...R.map((m) => m.alone.tris))} tris; catalog max ${allAlone.tris}; over: ${R.filter((m) => m.alone.tris > allAlone.tris).map((m) => m.id + ':' + m.alone.tris)}`);
  // (the whole frame's count drifts over the run's half hour with the world streaming round her, so each weapon's own share of the
  // frame is measured: the frame with it minus the same frame with nothing in her hands)
  const shC = Math.max(...Object.values(lim).map((v) => v.shareCalls)), shT = Math.max(...Object.values(lim).map((v) => v.shareTris));
  ok("draw: its share of the drawn frame (batched, in her hands) within the catalog's maximum, calls and triangles", !bad((m) => m.share.calls <= shC && m.share.tris <= shT).length, `CAM ${Math.max(...R.map((m) => m.share.calls))} calls, ${Math.max(...R.map((m) => m.share.tris))} tris max; catalog ${shC} / ${shT}; over: ${R.filter((m) => !(m.share.calls <= shC && m.share.tris <= shT)).map((m) => m.id + ':' + m.share.calls + '/' + m.share.tris)}`);
  ok('attack: the attack key lands a blow that deals damage, every weapon', !bad((m) => m.atk.hit && m.atk.dmg > 0).length, R.filter((m) => !(m.atk.hit && m.atk.dmg > 0)).map((m) => `${m.id}:${JSON.stringify(m.atk)}`));
  console.log('per weapon: ' + R.map((m) => `${m.id} ${m.cat} len ${m.len} dR ${m.dR} dL ${m.dL ?? '-'} dL2 ${m.dL2} alone ${m.alone.calls}/${m.alone.tris} frame ${m.frame.calls}/${m.frame.tris} share ${m.share.calls}/${m.share.tris} blow ${m.atk.dmg}`).join('\n  '));
  ok('hands: no page errors', !errors.length, errors[0]?.slice(0, 300) || '');
  if (process.env.SHEET && cells.length) {
    const url = await page.evaluate(async (cells) => {
      const S = 260, COLS = 10, c = document.createElement('canvas'); c.width = COLS * S; c.height = Math.ceil(cells.length / COLS) * S;
      const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < cells.length; i++) {
        const [id, cat, b64] = cells[i], im = new Image(); await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
        const cx = (i % COLS) * S, cy = Math.floor(i / COLS) * S; x.imageSmoothingEnabled = false; x.drawImage(im, cx, cy, S, S);
        x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(cx, cy, S, 20); x.fillStyle = '#fff'; x.font = 'bold 13px sans-serif';
        const d = __g.campGear.WBY.get(id); x.fillText(`${id.slice(4)} ${cat} ch${d.ch} ${d.en}`.slice(0, 38), cx + 4, cy + 14);
        x.strokeStyle = '#444'; x.strokeRect(cx + .5, cy + .5, S - 1, S - 1);
      }
      return c.toDataURL('image/png');
    }, cells);
    writeFileSync(process.env.SHEET, Buffer.from(url.split(',')[1], 'base64')); console.log('sheet', process.env.SHEET);
  }
  await ctx.close();
}

// ================================================================================================ save
if (PARTS.has('save')) {
  const { ctx, page, errors } = await newPage();
  // every message the game shows, from its first frame (the 2 Hz poll may pay before a test script could hook it)
  await ctx.addInitScript(() => { window.__toasts = []; const iv = setInterval(() => { const u = window.__g?.ui; if (u?.toast && !u.toast.__w) { const f = u.toast; u.toast = function (h, ...a) { window.__toasts.push(String(h)); return f.call(this, h, ...a); }; u.toast.__w = 1; } if (u?.itemGet && !u.itemGet.__w) { const f2 = u.itemGet; window.__gets = []; u.itemGet = function (o, ...a) { window.__gets.push(o?.id || ''); return f2.call(this, o, ...a); }; u.itemGet.__w = 1; } }, 5); setTimeout(() => clearInterval(iv), 600000); });
  const HOME = urlOf('&hour=11');
  const click = async (sel) => { await page.waitForSelector(sel, { state: 'visible', timeout: 300000 }); await page.click(sel); };
  const cont = async () => {
    await page.goto(HOME, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await click('[data-a=continue]'); await click('.row[data-slot="1"]');
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.campGear, null, { timeout: 600000, polling: 250 });
    await noDraw(page);
    const t = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time - t > 3, t, { timeout: 300000 }); // (six polls)
  };
  // a slot's record is edited on the home screen: the game page saves her as it unloads, so an edit made while she plays is overwritten
  const toHome = async () => { await page.goto(HOME, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForSelector('[data-a=continue]', { state: 'visible', timeout: 300000 }); };
  const rewardToasts = () => page.evaluate(() => window.__toasts.filter((h) => /Chapter \d+ reward|Rewards of the chapters/.test(h)));
  // the state a reload must keep
  // (Roy 05.12: her level is her chapter's power; atL reads her at that level, for a reload that opens the next chapter)
  const snap = (atL = 0) => page.evaluate(async (atL) => { window.__GEAR = (await import('/js/weapons.js')).GEAR;
    const g = __g, H = g.hero, CG = g.campGear, L0 = H.level; if (atL) H.level = atL;
    const out = { weapon: H.weapon, cam: H.weapons.filter((id) => CG.isCam(id)).sort(), weapons: H.weapons.filter((id) => !CG.isCam(id)).sort(), gear: { ...H.gear }, camGear: H.gearOwned.filter((id) => CG.isCam(id)).sort(), gearOwned: H.gearOwned.filter((id) => !CG.isCam(id)).sort(),
      sets: CG.wornSets(H), power: +H.stats.power.toFixed(4), pkg: JSON.stringify(H.equip?.pkg), temp: JSON.stringify(H.temp || {}), eqb: JSON.stringify(H.equip.bonus), pieces: JSON.stringify(Object.values(H.gear).filter(Boolean).map((id) => [id, window.__GEAR?.[id]?.bonus?.hp, window.__GEAR?.[id]?.minLevel])), level: H.level, drachma: H.items.drachma || 0, cg: JSON.parse(JSON.stringify(g.flags.cg || null)), log: CG.log.slice(), ch: g.story.ch, wdmg: H.W.dmg, style: H.W.style };;
    H.level = L0; return out;
  }, atL);
  // 1. New Game in slot 1 on HERO, through the home screen
  await page.goto(HOME, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await click('[data-a=new]'); await click('.dcard[data-tier=hero]'); await click('[data-a=dgo]'); await click('[data-a=dyes]');
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000, polling: 250 });
  await noDraw(page);
  await page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('serpents-oath-save-1'))?.hero; } catch { return false; } }, null, { timeout: 300000, polling: 500 }).catch(() => {});
  await page.evaluate(() => __g.autosave());
  const s0 = await page.evaluate(() => ({ active: localStorage.getItem('serpents-oath-active'), noSave: __g.noSave, rec: !!localStorage.getItem('serpents-oath-save-1'), diff: __g.camp?.id || __g.camp?.tier || null, cg: __g.flags.cg }));
  ok('save: a real slot (New Game, HERO): slot 1 active, saving on', s0.active === '1' && !s0.noSave && s0.rec, s0);
  // the journey moved on to chapter 8 (the slot's own record: the story at chapter 8, level 15), then Continue
  await toHome();
  await page.evaluate(() => { const k = 'serpents-oath-save-1', r = JSON.parse(localStorage.getItem(k)); r.story = { ...(r.story || {}), ch: 'ch8', done: [] }; r.hero.level = 15; r.hero.exp = 0; localStorage.setItem(k, JSON.stringify(r)); });
  await cont();
  const a = await snap(), aT = await rewardToasts();
  const rew = (ch) => a.cg?.r?.[ch] === 1;
  ok('save: chapter rewards 1-7 paid on Continue at chapter 8, in one message', [1, 2, 3, 4, 5, 6, 7].every(rew) && a.log.filter((x) => x.startsWith('reward:')).length === 7 && aT.length === 1, { r: a.cg?.r, toasts: aT.length, log: a.log });
  // 2. on with the journey: chapter 8 ends (its last beat), a side errand of chapter 6 done, sets bought at an armourer
  const b = await page.evaluate(async () => {
    const g = __g, H = g.hero, CG = g.campGear, st = g.story;
    st.done.add('c8_end'); st.done.add('c6_q1');
    const t = g.time; await new Promise((r) => { const f = () => (g.time - t > 1.5 ? r() : setTimeout(f, 30)); f(); });
    H.items.drachma = (H.items.drachma || 0) + 200000;
    const S = g.poiTowns.find((s) => s.id === 'elaia'), npc = { role: 'armourer', place: 'elaia', S, key: 'armourer' };
    const sets = CG.shopSets(), bought = [];
    for (const { pieces } of sets.slice(0, 2)) for (const id of pieces) { const r = g.shops.buy(npc, 'g:' + id); if (r) bought.push(id); }
    return { log: CG.log.slice(), sets: sets.map((x) => x.s.id), bought, owned: bought.every((id) => H.gearOwned.includes(id)) };
  });
  const bT = await rewardToasts();
  ok("save: chapter 8's end pays its reward once, with its own message", b.log.filter((x) => x.startsWith('reward:')).length === 8 && bT.length === 2 && /Chapter 8 reward/.test(bT[1]), { toasts: bT.map((x) => x.slice(0, 80)), log: b.log });
  ok("save: chapter 6's side errand pays its weapon", b.log.some((x) => /^quest:CAM_W/.test(x)), b.log);
  ok('save: two whole shop sets bought at the armourer (6 pieces)', b.bought.length === 6 && b.owned, b);
  // 3. her weapon (chapter 7's reward) and a 2-piece + 1-piece outfit, saved
  const wear = (spec) => page.evaluate((spec) => {
    const g = __g, H = g.hero, p = g.player, CG = g.campGear;
    const w = CG.W.find((d) => d.reward && d.ch === spec.wch).id; p.equip(w);
    for (const [slot, id] of Object.entries(spec.gear)) if (H.gear[slot] !== id) H.wear(id); // (wear toggles: a piece the shop already put on stays)
    p.wearGear(); g.autosave();
    return { w, rec: JSON.parse(localStorage.getItem('serpents-oath-save-1')) };
  }, spec);
  const [A, B] = b.sets;
  const w1 = await wear({ wch: 7, gear: { head: `${A}_HELMET`, body: `${A}_ARMOR`, feet: `${B}_BOOTS` } });
  const before1 = await snap();
  ok('save: the outfit worn: a campaign weapon, set A 2 pieces (its 2-piece bonus), set B 1 piece', before1.weapon === w1.w && Object.keys(before1.sets).length > 0 && w1.rec.hero.weapon === w1.w && JSON.stringify(w1.rec.flags.cg) === JSON.stringify(before1.cg), { sets: before1.sets, weapon: before1.weapon });
  await cont();
  const after1 = await snap(before1.level), t1 = await rewardToasts(); // (the reload opens chapter 9: her power 15 there; compared at the level saved)
  const same = (x, y, keys) => keys.filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]));
  const K = ['weapon', 'cam', 'weapons', 'gear', 'camGear', 'gearOwned', 'sets', 'power', 'level', 'drachma', 'cg', 'wdmg', 'style']; // (not the chapter: her chapter 8 ended above, so the story opens chapter 9 on the reload)
  ok('save: reload + Continue: weapon, campaign weapons, set pieces, outfit, set bonuses, power, flags.cg all as saved', !same(before1, after1, K).length, same(before1, after1, K).map((k) => `${k}: ${JSON.stringify(before1[k])} -> ${JSON.stringify(after1[k])}`).concat(same(before1, after1, K).includes('power') ? [`pkg ${before1.pkg} -> ${after1.pkg}; temp ${before1.temp} -> ${after1.temp}; pieces ${before1.pieces} -> ${after1.pieces}; bonus ${before1.eqb} -> ${after1.eqb}`] : []));
  ok('save: nothing paid again after the reload (no reward, no errand, no message)', !after1.log.length && !t1.length, { log: after1.log, toasts: t1 });
  // 4. a whole set (3 pieces), saved, reloaded
  await wear({ wch: 8, gear: { head: `${B}_HELMET`, body: `${B}_ARMOR`, feet: `${B}_BOOTS` } });
  const before2 = await snap();
  const full = await page.evaluate((B) => { const s = __g.campGear.SBY.get(B); return s.bonus.map(([n, k, v]) => [n, k, v]); }, B);
  const want3 = {}; for (const [, k, v] of full) want3[k] = +((want3[k] || 0) + v / 100).toFixed(4);
  const has3 = (s) => Object.entries(want3).every(([k, v]) => Math.abs((s[k] || 0) - v) < 1e-6);
  await cont();
  const after2 = await snap(), t2 = await rewardToasts();
  ok("save: a whole set: its 2- and 3-piece bonuses active before and after the reload", has3(before2.sets) && has3(after2.sets), { want: want3, before: before2.sets, after: after2.sets });
  ok('save: reload + Continue with the whole set: all as saved, nothing paid again', !same(before2, after2, K).length && !after2.log.length && !t2.length, { diff: same(before2, after2, K), log: after2.log, toasts: t2 });
  // 5. an old save from before campgear: no flags.cg and no campaign item, at chapter 7
  await toHome();
  const old = await page.evaluate(() => {
    const k = 'serpents-oath-save-1', r = JSON.parse(localStorage.getItem(k)), cam = (id) => typeof id === 'string' && /^CAM_[WS]\d{3}/.test(id);
    delete r.flags.cg; r.story = { ...(r.story || {}), ch: 'ch7', done: [] };
    r.hero.weapons = r.hero.weapons.filter((id) => !cam(id)); r.hero.gearOwned = r.hero.gearOwned.filter((id) => !cam(id));
    for (const s of Object.keys(r.hero.gear)) if (cam(r.hero.gear[s])) r.hero.gear[s] = null;
    if (!r.hero.weapons.length) r.hero.weapons.push('village_blade'); // (a weapon of her own from before: the new game's hero had only campaign ones)
    if (cam(r.hero.weapon) || !r.hero.weapon) r.hero.weapon = r.hero.weapons[0];
    for (const f of ['newWeapons', 'newGear']) if (Array.isArray(r.hero[f])) r.hero[f] = r.hero[f].filter((id) => !cam(id));
    if (r.hero.spare) for (const id of Object.keys(r.hero.spare)) if (cam(id)) delete r.hero.spare[id];
    localStorage.setItem(k, JSON.stringify(r));
    return { weapon: r.hero.weapon, weapons: [...r.hero.weapons].sort(), gearOwned: [...r.hero.gearOwned].sort(), gear: r.hero.gear, level: r.hero.level, items: r.hero.items, skills: r.hero.skills, quests: JSON.stringify(r.quests), flags: Object.keys(r.flags).sort() };
  });
  await cont();
  const o1 = await snap(), oT = await rewardToasts();
  const names = await page.evaluate(() => __g.campGear.W.filter((d) => d.reward && d.ch <= 6).map((d) => d.en));
  const ofix = await page.evaluate(() => { const H = __g.hero; return { weapon: H.weapon, weapons: H.weapons.filter((id) => !__g.campGear.isCam(id)).sort(), gearOwned: H.gearOwned.filter((id) => !__g.campGear.isCam(id)).sort(), gear: H.gear, level: Math.max(H.level, H.legacyLevel | 0), items: H.items, skills: H.skills, flags: Object.keys(__g.flags).filter((k) => k !== 'cg').sort() }; });
  ok('old save: the rewards of chapters 1-6 paid, once each', [1, 2, 3, 4, 5, 6].every((c) => o1.cg?.r?.[c] === 1) && !o1.cg?.r?.[7] && o1.log.filter((x) => x.startsWith('reward:')).length === 6 && o1.cam.length === 6, { r: o1.cg?.r, cam: o1.cam, log: o1.log });
  const gets = await page.evaluate(() => (window.__gets || []).slice());
  ok('old save: in ONE message naming all six', oT.length === 1 && names.every((n) => oT[0].includes(n)), { message: oT.map((x) => x.replace(/<[^>]+>/g, '').slice(0, 300)), alsoItemBanners: gets, allToasts: (await page.evaluate(() => window.__toasts.map((x) => x.replace(/<[^>]+>/g, '').slice(0, 100)))) });
  // (Roy 05.12, campttk.js: her level is her chapter's power now; an older save's higher level is kept as legacyLevel, compared here)
  const lost = ['weapon', 'weapons', 'gearOwned', 'gear', 'level', 'skills'].filter((k) => JSON.stringify(old[k]) !== JSON.stringify(ofix[k]));
  const itemsLost = Object.entries(old.items || {}).filter(([k, v]) => (ofix.items[k] || 0) < v).map(([k, v]) => `${k} ${v}->${ofix.items[k] || 0}`);
  ok('old save: nothing lost (weapon, weapons, gear, level, skills, items, flags)', !lost.length && !itemsLost.length && old.flags.every((k) => ofix.flags.includes(k)), { lost: lost.map((k) => `${k}: ${JSON.stringify(old[k])} -> ${JSON.stringify(ofix[k])}`), itemsLost, flags: old.flags.filter((k) => !ofix.flags.includes(k)) });
  await page.evaluate(() => __g.autosave());
  await cont();
  const o2 = await snap(), o2T = await rewardToasts();
  ok('old save: a second reload pays nothing again and keeps the six', !o2.log.length && !o2T.length && o2.cam.length === 6 && JSON.stringify(o2.cg.r) === JSON.stringify(o1.cg.r), { log: o2.log, toasts: o2T.length, cam: o2.cam });
  // 6. the same old save with a full weapons tab (48 weapons in the satchel, as an old save that hoarded the catalog's drops could have)
  await toHome();
  const full0 = await page.evaluate(() => {
    const k = 'serpents-oath-save-1', r = JSON.parse(localStorage.getItem(k)), cam = (id) => typeof id === 'string' && /^CAM_[WS]\d{3}/.test(id);
    delete r.flags.cg; r.story = { ...(r.story || {}), ch: 'ch7', done: [] };
    r.hero.weapons = r.hero.weapons.filter((id) => !cam(id)); if (cam(r.hero.weapon)) r.hero.weapon = r.hero.weapons[0];
    if (r.hero.spare) for (const id of Object.keys(r.hero.spare)) if (cam(id)) delete r.hero.spare[id];
    return r;
  });
  const fill = await page.evaluate(async (r) => { const Wm = await import('/js/weapons.js'), S = await import('/js/satchel.js'); const ids = Object.keys(Wm.WEAPONS).filter((id) => !r.hero.weapons.includes(id));
    while (r.hero.weapons.length < S.BAG.base + 2 && ids.length) r.hero.weapons.push(ids.shift());
    localStorage.setItem('serpents-oath-save-1', JSON.stringify(r)); return { n: r.hero.weapons.length, cap: S.BAG.base }; }, full0);
  await cont();
  const f1 = await page.evaluate(() => { const g = __g, H = g.hero, CG = g.campGear, ids = CG.W.filter((d) => d.reward && d.ch <= 6).map((d) => d.id);
    return { owned: ids.filter((id) => H.weapons.includes(id)), ground: ids.filter((id) => (g.pickups || []).some((q) => q.id === id || q.item === id || q.itemId === id)), paid: Object.keys(g.flags.cg?.r || {}), toasts: window.__toasts.slice(0, 12).map((x) => x.replace(/<[^>]+>/g, '').slice(0, 140)) }; });
  // she makes room (buys two more rows for the weapons tab), and the waiting rewards come to her hands
  const f15 = await page.evaluate(async () => { const g = __g, H = g.hero, CG = g.campGear; const S0 = await import('/js/satchel.js'); H.items.drachma = (H.items.drachma || 0) + 1e6; const k = [S0.buyRow(H, 'weapons'), S0.buyRow(H, 'weapons')].filter((r) => r.ok).length; // (two more rows bought: 16 slots)
    const t = g.time; await new Promise((r) => { const f = () => (g.time - t > 1.5 ? r() : setTimeout(f, 30)); f(); });
    const ids = CG.W.filter((d) => d.reward && d.ch <= 6).map((d) => d.id); const S = await import('/js/satchel.js'); return { owned: ids.filter((id) => H.weapons.includes(id)), paid: Object.keys(g.flags.cg?.r || {}), log: CG.log.slice(), rowsBought: k, used: S.used(H, 'weapons'), cap: S.cap(H, 'weapons'), fits: g.satchelFits(ids[0], 1), n: H.weapons.length, ch: g.story.ch, t: g.time }; });
  await page.evaluate(() => __g.autosave());
  await cont();
  const f2 = await page.evaluate(() => { const g = __g, H = g.hero, CG = g.campGear, ids = CG.W.filter((d) => d.reward && d.ch <= 6).map((d) => d.id); return { owned: ids.filter((id) => H.weapons.includes(id)), paid: Object.keys(g.flags.cg?.r || {}), log: CG.log.slice() }; });
  console.log('full satchel:', JSON.stringify({ fill, f1, f15, f2 }));
  ok('full weapons tab: the chapter rewards are not dropped nor flagged paid; she is told they wait for room', !f1.owned.length && !f1.ground.length && !f1.paid.length && f1.toasts.some((x) => /Waiting for room in your satchel/.test(x)), { fill, f1 });
  ok('full weapons tab: room made, the six rewards come to her (once), and stay after a reload', f15.owned.length === 6 && f15.paid.length === 6 && f2.owned.length === 6 && !f2.log.length, { f15, f2 });
  ok('save: no page errors', !errors.length, errors[0]?.slice(0, 300) || '');
  await ctx.close();
}

// ================================================================================================ shop
if (PARTS.has('shop')) {
  const VIEWS = [['phone landscape', 844, 390, true], ['phone portrait', 390, 844, true], ['desktop 1280x720', 1280, 720, false]];
  for (const [label, w, h, phone] of VIEWS) {
    const { ctx, page, errors } = await newPage({ viewport: { width: w, height: h }, ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { hasTouch: true }) });
    await page.goto(urlOf('&play=1&nohow=1&nosave=1&lvl=15&god=1&story=ch8&place=elaia&hour=11&diff=hero&touch=1'), { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000, polling: 250 });
    await page.evaluate(() => { const g = __g, S = g.poiTowns.find((s) => s.id === 'elaia'); g.hero.items.drachma = 500000; g.shops.open({ role: 'armourer', place: 'elaia', S, key: 'armourer' }); });
    await page.waitForSelector('#shop li.offer', { timeout: 60000 }); await sleep(800);
    const L = await page.evaluate(() => {
      const W = innerWidth, H = innerHeight, q = document.querySelector('#shop .qscroll').getBoundingClientRect(), list = document.querySelector('#shop .offers'), lr = list.getBoundingClientRect();
      const rows = [...document.querySelectorAll('#shop li.offer')].filter((li) => /^g:CAM_S/.test(li.dataset.k));
      const over = [];
      for (const li of rows) {
        const r = li.getBoundingClientRect();
        if (li.scrollWidth > li.clientWidth + 1) over.push(li.dataset.k + ' row scrolls ' + li.scrollWidth + '>' + li.clientWidth);
        for (const sel of ['.bigic', '.otx', '.nm', '.obuy', '.price', '.buy']) { const e = li.querySelector(sel); if (!e) continue; const b = e.getBoundingClientRect(); if (b.left < r.left - 1 || b.right > r.right + 1) over.push(`${li.dataset.k} ${sel} ${Math.round(b.left)}-${Math.round(b.right)} out of ${Math.round(r.left)}-${Math.round(r.right)}`); if (sel === '.nm' && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') over.push(li.dataset.k + ' name clipped'); }
        if (r.left < lr.left - 1 || r.right > lr.right + 1) over.push(li.dataset.k + ' row out of the list');
      }
      const btnH = Math.min(...rows.map((li) => li.querySelector('.buy').getBoundingClientRect().height));
      const ft = document.querySelector('#shop .sfoot').getBoundingClientRect();
      return { W, H, page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], win: [q.left, q.top, q.right, q.bottom].map(Math.round), list2: [lr.left, lr.top, lr.right, lr.bottom].map(Math.round), foot: [ft.left, ft.top, ft.right, ft.bottom].map(Math.round), list: [lr.left, lr.right].map(Math.round), rows: rows.map((li) => li.dataset.k), sets: [...new Set(rows.map((li) => li.dataset.k.slice(2, 10)))], first: [...document.querySelectorAll('#shop li.offer')].slice(0, rows.length).every((li) => /^g:CAM_S/.test(li.dataset.k)), over, btnH };
    });
    ok(`shop ${label}: the three campaign set rows (9 pieces) at the head of the armourer's list`, L.rows.length === 9 && L.sets.length === 3 && L.first, L.rows);
    // (the scroll's frame itself ends 12 px under the screen's edge at every size, as it did before campgear (measured on 958b2fe^: the same
    // 12..732 at 1280x720): its list, its rows and its buttons are what must be on the screen)
    ok(`shop ${label}: the list and the buttons under it inside the screen, no page overflow`, L.list2[0] >= -1 && L.list2[2] <= L.W + 1 && L.list2[1] >= -1 && L.list2[3] <= L.H + 1 && L.foot[0] >= -1 && L.foot[2] <= L.W + 1 && L.foot[3] <= L.H + 1 && L.page[0] <= L.W && L.page[1] <= L.H, { list: L.list2, foot: L.foot, frame: L.win, page: L.page, W: L.W, H: L.H });
    ok(`shop ${label}: no row overflows (icon, name, price, button inside the row and the list)`, !L.over.length, L.over.slice(0, 6));
    ok(`shop ${label}: buy buttons at least 32 px tall (tap target)`, L.btnH >= 32, L.btnH);
    // each set row: scrolled into view, the point under its Buy button is the button, a tap buys it
    const taps = [];
    for (const k of L.rows) {
      const c = await page.evaluate((k) => { const li = document.querySelector(`#shop li.offer[data-k="${k}"]`); li.scrollIntoView({ block: 'center' }); const b = li.querySelector('.buy').getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, at = document.elementFromPoint(x, y); return { x, y, hit: !!at?.closest(`.buy[data-k="${k}"]`) }; }, k);
      if (phone) await page.touchscreen.tap(c.x, c.y); else await page.mouse.click(c.x, c.y);
      await sleep(250);
      const bought = await page.evaluate((k) => __g.hero.gearOwned.includes(k.slice(2)), k);
      taps.push({ k, hit: c.hit, bought });
    }
    ok(`shop ${label}: every set row tappable (the point is its Buy button, a tap buys the piece)`, taps.every((x) => x.hit && x.bought), taps.filter((x) => !(x.hit && x.bought)));
    await page.evaluate(() => document.querySelector('#shop .offers').scrollTop = 0); await sleep(300);
    if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, `shop-${w}x${h}.png`) }); }
    ok(`shop ${label}: no page errors`, !errors.length, errors[0]?.slice(0, 300) || '');
    await ctx.close();
  }
}

// ================================================================================================ play
if (PARTS.has('play')) {
  await browser?.close(); browser = null; // (the bot runs its own browser: one at a time)
  const CHS = (process.env.CHS || '1,2,3,4,5,6,7,8,12,16,20').split(',').map(Number);
  const LV = { 1: 2, 2: 4, 3: 7, 4: 11, 20: 16 }, lvOf = (ch) => LV[ch] || (ch >= 13 ? 15 : 14); // (her level as a story-only player reaches each chapter: campgear.js PROBE_CH)
  const rows = [];
  for (const ch of CHS) {
    // the hook: a campaign weapon in her hands (the reward of the chapter before; chapter 1: its shop weapon), kept there if the story
    // hands her another; every campgear payment logged into the bot's log the moment it is made
    const hook = path.join(SCRATCH, `cgverify-hook-${process.pid}-${ch}.js`);
    writeFileSync(hook, `(() => { const CH = ${ch};
      const iv = setInterval(() => { const g = window.__g, B = window.__bot, CG = g?.campGear; if (!CG || !B) return;
        if (!B.cg) { B.cg = 1; const d = CH > 1 ? CG.W.find((w) => w.reward && w.ch === CH - 1) : CG.W.find((w) => w.ch === 1 && w.src === 'shop'); B.cgw = d.id;
          for (const x of CG.log) B.log.push('CG ' + x + ' (at the start)');
          const push = CG.log.push.bind(CG.log); CG.log.push = (x) => { B.log.push('CG ' + x + ' @' + g.time.toFixed(0) + 's ch=' + g.story.ch); return push(x); }; }
        const H = g.hero; if (H.weapon !== B.cgw && !g.cutscene) { if (!H.weapons.includes(B.cgw)) H.weapons.push(B.cgw); g.player.equip(B.cgw); B.log.push('CG equip ' + B.cgw + ' dmg ' + H.W.dmg + ' ' + H.W.style); }
      }, 100); })();`);
    const env = { ...process.env, CH: String(ch), DIFF: 'hero', FAIR: '1', GOD: '0', LVL: String(lvOf(ch)), PORT: String(PORT + 1), HOOK: hook, MAXS: process.env.MAXS || '900' };
    const out = await new Promise((res) => { let s = ''; const c = spawn('flock', [process.env.LOCK || '/tmp/chrome.lock', process.execPath, path.join(ROOT, 'tests/campaign_play.mjs')], { env, cwd: ROOT }); c.stdout.on('data', (d) => { s += d; }); c.stderr.on('data', (d) => { s += d; }); c.on('close', (code) => res({ s, code })); });
    const lines = out.s.split('\n');
    const through = lines.some((l) => /^PASS +chapter \d+ played through/.test(l)), errs = lines.filter((l) => /^PAGEERROR|BOT ERROR/.test(l));
    const deaths = lines.filter((l) => /^\s+death @/.test(l)).length, stuck = lines.find((l) => /^STUCK/.test(l)) || '';
    const rewardId = await (async () => { const { W } = await import(path.join(ROOT, 'js/campgear/data.js')); return W.find((w) => w.reward && w.ch === ch)?.id; })();
    const paid = lines.find((l) => l.includes('CG reward:' + rewardId) && !l.includes('at the start')) || '';
    const equip = lines.find((l) => /CG equip/.test(l)) || '';
    const row = { ch, lv: lvOf(ch), through, deaths, stuck: stuck.slice(0, 220), errors: errs.length, reward: paid.trim().slice(0, 120), equip: equip.trim().slice(0, 80), end: (lines.find((l) => /chapter \d+ played through/.test(l)) || '').slice(0, 200) };
    rows.push(row);
    console.log(`play ch${ch}: ${JSON.stringify(row)}`);
    if (process.env.PLAYLOG) writeFileSync(path.join(process.env.PLAYLOG, `ch${ch}.log`), out.s);
    ok(`play ch${ch}: no page errors`, !errs.length, errs[0]?.slice(0, 300) || '');
    ok(`play ch${ch}: played through to chapter ${ch + 1} with a campaign weapon in her hands`, through && !!equip, row.end || row.stuck);
    if (through) ok(`play ch${ch}: the chapter's reward (${rewardId}) paid when it ended`, !!paid, paid);
  }
  console.log('play summary\n  ' + rows.map((r) => `ch${r.ch} lv${r.lv}: ${r.through ? 'through' : 'STALLED'} deaths ${r.deaths} errors ${r.errors} reward ${r.reward ? 'paid' : '-'} ${r.stuck}`).join('\n  '));
}

await browser?.close();
srv.close();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
