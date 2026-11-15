// pose170 (Roy 14.11): how the heroes stand, in the real game (headless Chromium):
//   world    out of a fight and standing still, the heroine stands upright and square whatever she holds (spear / polearm,
//            great weapon, a pair, hoplite spear, sword, dagger, bow, staff, wand, empty hands): hips and chest to the front,
//            the feet under the hips (no stagger of a guard, no crossing), the knees nearly straight, the soles on the floor,
//            the hips at standing height; every elbow bends the way an elbow bends (one way, under 150 degrees) and no wrist
//            is turned past what a wrist does (models.js calmStill; online BETA field, the man's body too); ?stand=0 gives
//            the old guard legs (the check is a real one); in a fight she keeps her guard (unchanged); with a spear, dagger or
//            wand the empty left hand hangs on its forearm's line (the hand Roy circled); pose170c (Roy 15.11): a spear, polearm
//            or staff stands point up at ease, its head above her hand and shoulder, a spear's or polearm's butt at the floor
//   preview  the satchel's figure: online (online/stillpic.js) and in the campaign (NEW js/pvstill.js) a figure of her own,
//            standing at ease, the same whatever her live rig does (running, mid-blow); turned all the way round by hand her
//            body keeps one size and one place in the window (preview.js turnSets), where ?pvturn=0 zooms in and out
//   select   the chosen hero stands at ease (upright, square), not in the fighting stance (selectposes.js CHOSEN); the temple
//            is drawn 1.3x (temple.js geo.tk): bays and plinths 1.3x, the heroes' canvases the same size, the soles on the
//            plinths' tops, every hero between two columns, the annex (the buttons' panel) where it was
//   PORT=10970 node tests/pose170.mjs [world|preview|select]   (serves this folder itself; SHOTS=<dir> pictures)
// Prints one line per check and "POSE170: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10970), SHOTS = process.env.SHOTS || '';
const shot = async (page, name, clip) => { if (!SHOTS) return; await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, name), await page.screenshot({ ...(clip ? { clip } : {}), type: 'jpeg', quality: 84, timeout: 300000 })); console.log('      shot', name); };
const frames = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const openSat = (page) => page.evaluate(async () => { try { localStorage.setItem('so_invside', '1'); localStorage.setItem('so_invside_on', '1'); } catch {} __g.openInv(); for (let i = 0; i < 80 && !document.querySelector('#inventory .bcell[data-k]'); i++) await new Promise((r) => setTimeout(r, 100)); });

// a rig's stance, in its own frame (in the page): hips / chest turn, feet, knees, elbows, wrists
const STANCE = `(r) => {
  const R = r.root; R.updateMatrixWorld(true);
  const inv = R.matrixWorld.clone().invert(), V = R.position.clone(), D = 180 / Math.PI;
  const P = (o, y = 0) => { const v = o.localToWorld(V.set(0, y, 0)).applyMatrix4(inv); return [v.x, v.y, v.z]; };
  const fL = P(r.kneeL, -.342), fR = P(r.kneeR, -.342), hL = P(r.legL), hR = P(r.legR);
  const yawOf = (o) => { const q = o.getWorldQuaternion(new R.quaternion.constructor()).premultiply(R.getWorldQuaternion(new R.quaternion.constructor()).invert()); const z = new V.constructor(0, 0, 1).applyQuaternion(q); return Math.atan2(z.x, z.z) * D; };
  // a wrist: the hand's turn against the forearm (its local rotation), split into the bend (the hand's axis off the forearm's)
  // and the twist about the forearm (which the forearm's roll can carry)
  const wrist = (H) => { const y = new V.constructor(0, -1, 0).applyQuaternion(H.quaternion); return Math.acos(Math.max(-1, Math.min(1, -y.y))) * D; };
  const elbow = (E) => E.rotation.x * D;
  return { hipYaw: yawOf(r.hip), chestYaw: yawOf(r.torso), stagger: Math.abs(fL[2] - fR[2]), feetApart: fL[0] - fR[0], hipsApart: hL[0] - hR[0],
    footL: fL, footR: fR, kneeL: r.kneeL.rotation.x * D, kneeR: r.kneeR.rotation.x * D, hipY: r.hip.position.y,
    elbowL: elbow(r.elbowL), elbowR: elbow(r.elbowR), wristL: wrist(r.handL), wristR: wrist(r.handR) };
}`;
// upright and square: the checks of a standing hero (s: STANCE's numbers)
const upright = (s) => Math.abs(s.hipYaw) < 6 && Math.abs(s.chestYaw) < 9 && s.stagger < .14 && s.kneeL < 20 && s.kneeR < 20 && s.feetApart > .1 && s.feetApart < .4 && Math.abs(s.footL[1] - s.footR[1]) < .03;
const jointsOk = (s) => [s.elbowL, s.elbowR].every((e) => e <= 1 && e > -150) && s.wristL < 95 && s.wristR < 95;
const r1 = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => +x.toFixed(2)) : +v.toFixed(2)]));
const STYLES = ['polearm', 'twohand', 'dual', 'spear', 'blade', 'dagger', 'bow', 'staff', 'wand', 'fists'];

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  if (want('world')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 60, w: 480, h: 300, q: '&gfx=low&god=1&dx=90&dz=60', label: 'world' });
    await quiet(page);
    await page.evaluate(() => { const g = __g; g.player.hero.gear = { ...(g.player.hero.gear || {}), head: 'corinthian_helm', body: 'muscle_cuirass', feet: 'bronze_greaves' }; g.player.wearGear(); });
    const take = (style) => page.evaluate(async (style) => {
      const g = __g, W = await import('/js/weapons.js');
      const id = style === 'fists' ? W.FISTS : Object.keys(W.WEAPONS).find((k) => W.WEAPONS[k].style === style);
      if (!id) return null; if (g.player.hero.weapons && !g.player.hero.weapons.includes(id)) g.player.hero.weapons.push(id);
      g.player.equip(id); return id;
    }, style);
    const now = () => page.evaluate(`(${STANCE})(__g.player.rig)`);
    for (const style of STYLES) {
      const id = await take(style); if (!id) { console.log('      (no weapon of style', style + ')'); continue; }
      await frames(page, +(process.env.FRAMES || 70));
      const s = await now(), calm = await page.evaluate(() => __g.player.anim.calm);
      ok(`world: calm and still with ${style} (${id}): upright and square, feet under the hips, knees nearly straight`, calm && upright(s), r1(s));
      ok(`world: ${style}: elbows bend one way, wrists within a wrist's reach`, jointsOk(s), r1(s));
      if (['spear', 'polearm', 'staff'].includes(style)) { // pose170c (Roy 15.11): a shafted weapon at ease stands point up, its butt on the floor
        const L = await page.evaluate(() => {
          const g = __g, r = g.player.rig, W = r.weaponR, V = W.position.clone(), gy = g.player.pos.y; r.root.updateMatrixWorld(true);
          const at = (z) => W.localToWorld(V.set(0, 0, z)).y - gy;
          return { head: +at(W.userData.tip).toFixed(2), butt: +at(W.userData.butt).toFixed(2), hand: +(r.handR.getWorldPosition(V).y - gy).toFixed(2), shoulder: +(r.armR.getWorldPosition(V).y - gy).toFixed(2) };
        });
        ok(`world: ${style}: at ease the head up, above her hand and her shoulder; the butt at the floor (above it, within 25 cm)`, L.head > L.hand + .3 && L.head > L.shoulder && L.butt > -.02 && (style === 'staff' || L.butt < .25), L);
      }
      if (['spear', 'dagger', 'wand'].includes(style)) ok(`world: ${style}: the empty left hand hangs on its forearm's line (the hand Roy circled)`, s.wristL < 12, r1(s));
    }
    // the switch: the old guard legs (the check above is a real one)
    await take('polearm');
    await page.evaluate(async () => { (await import('/js/models.js')).STAND.on = false; });
    await frames(page, +(process.env.FRAMES || 70));
    const old = await now();
    ok('world: ?stand=0 (STAND off): the polearm\'s guard legs as before (turned, staggered)', !upright(old) && (old.stagger > .25 || Math.abs(old.hipYaw) > 10), r1(old));
    await page.evaluate(async () => { (await import('/js/models.js')).STAND.on = true; });
    // in a fight: her guard is kept
    await page.evaluate(() => { __g.__ic = __g.inCombat; __g.inCombat = () => true; });
    await frames(page, +(process.env.FRAMES || 70));
    const fight = await now();
    ok('world: in a fight the polearm keeps its guard (unchanged)', !upright(fight) && (fight.stagger > .25 || Math.abs(fight.hipYaw) > 10), r1(fight));
    await page.evaluate(() => { __g.inCombat = __g.__ic; });
    // the man's body, and the woman's, built as the online heroes are (heroes.js), settled at ease
    const M = await page.evaluate(async (STANCE) => {
      const H = await import('/js/online/heroes.js'), W = await import('/js/weapons.js'), f = eval(STANCE), out = {};
      for (const body of ['m', 'f']) for (const style of ['polearm', 'twohand', 'blade']) {
        const id = Object.keys(W.WEAPONS).find((k) => W.WEAPONS[k].style === style);
        const r = H.heroOf({ appearance: { body }, gear: { head: 'corinthian_helm', body: 'muscle_cuirass' }, weapon: id }); H.settle(r, 60, { moving: false, calm: true }, false);
        out[body + ' ' + style] = f(r); H.dropHero(r);
      }
      return out;
    }, STANCE);
    for (const [k, s] of Object.entries(M)) ok(`world: hero body ${k} at ease: upright and square, joints within reach`, upright(s) && jointsOk(s), r1(s));
    ok('world: no page errors', !errors.length, errors.slice(0, 2));
    await page.context().close();
  }

  if (want('preview')) {
    for (const mode of ['online', 'campaign']) {
      const { page, errors } = await openGame(browser, PORT, { mode, lvl: 60, w: 1280, h: 720, q: '&gfx=medium&god=1&dx=90&dz=60', label: 'preview ' + mode });
      await quiet(page);
      await page.evaluate(async () => { const g = __g, W = await import('/js/weapons.js'); const id = Object.keys(W.WEAPONS).find((k) => W.WEAPONS[k].style === 'polearm'); if (g.player.hero.weapons && !g.player.hero.weapons.includes(id)) g.player.hero.weapons.push(id); g.player.equip(id); });
      await openSat(page);
      const mod = mode === 'online' ? '/js/online/stillpic.js' : '/js/pvstill.js', fn = mode === 'online' ? 'stillState' : 'campaignStillState';
      const draws = () => page.evaluate(async ({ mod, fn }) => (await import(mod))[fn]().draws, { mod, fn });
      for (let i = 0; i < 240 && !(await draws()); i++) await sleep(500);
      await frames(page, 6);
      // the figure is her own, at ease, whatever her live rig does
      const A = await page.evaluate(async ({ mod, fn, STANCE }) => {
        const S = (await import(mod))[fn]().rig, f = eval(STANCE), g = __g;
        const a = f(S); g.player.anim.moving = true; g.player.atkQ = 1; // (her live rig asked to run and strike: an attack queued, as a click queues one)
        return { own: S && S !== g.player.rig, a };
      }, { mod, fn, STANCE });
      await frames(page, 10);
      const B = await page.evaluate(async ({ mod, fn, STANCE }) => { const S = (await import(mod))[fn]().rig; return (eval(STANCE))(S); }, { mod, fn, STANCE });
      ok(`preview (${mode}): a figure of her own (not her live rig), standing at ease`, A.own && upright(A.a) && jointsOk(A.a), r1(A.a));
      ok(`preview (${mode}): the same pose while her live rig moves and strikes`, Math.abs(A.a.hipYaw - B.hipYaw) < .5 && Math.abs(A.a.footL[2] - B.footL[2]) < .01, [r1(A.a).footL, r1(B).footL]);
      // turned all the way round: one size, one place
      const ring = [];
      for (let k = 0; k < 16; k++) {
        await page.evaluate((y) => { const s = __g.ui.previewState(); s.yaw = s.yaw0 + y; }, k / 16 * Math.PI * 2);
        await frames(page, 4);
        ring.push(await page.evaluate(() => { const F = __g.ui.previewFrame(); return F && { h: F.body.y1 - F.body.y0, cy: (F.body.y1 + F.body.y0) / 2, hx: F.hipX, d: F.camD }; }));
        if (k === 3) await shot(page, `pose170_preview_${mode}_side.jpg`, await (await page.$('#previewwin')).boundingBox());
        if (k === 0) await shot(page, `pose170_preview_${mode}.jpg`, await (await page.$('#previewwin')).boundingBox());
      }
      const hs = ring.filter(Boolean).map((x) => x.h), cys = ring.filter(Boolean).map((x) => x.cy), hx = ring.filter(Boolean).map((x) => x.hx);
      const spread = (a) => Math.max(...a) - Math.min(...a);
      const ds = ring.filter(Boolean).map((x) => x.d);
      ok(`preview (${mode}): turned round in 16 steps the camera keeps one distance (no zoom in and out)`, ds.length === 16 && spread(ds) / Math.max(...ds) < .005, ds.map((x) => +x.toFixed(3)));
      ok(`preview (${mode}): ... and her body one size (height within 6%: only her own shape turning)`, hs.length === 16 && spread(hs) / Math.max(...hs) < .06, hs.map((x) => +x.toFixed(3)));
      ok(`preview (${mode}): ... and its place (centre within 3% of the window, hips on the centre line)`, spread(cys) < .06 && Math.max(...hx.map(Math.abs)) < .06, { cy: cys.map((x) => +x.toFixed(3)), hx: hx.map((x) => +x.toFixed(3)) });
      await page.evaluate(() => { const s = __g.ui.previewState(); s.yaw = s.yaw0; });
      ok(`preview (${mode}): no page errors`, !errors.length, errors.slice(0, 2));
      await page.context().close();
    }
  }

  if (want('select')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
    const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(300000);
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=en&hour=10&selpose=lean,cross,back,play,ready`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
    await page.evaluate(async () => {
      const S = await import('/js/online/sanctuary.js'), W = await import('/js/weapons.js'), ui = document.getElementById('ui');
      const pick = (s) => Object.keys(W.WEAPONS).find((k) => W.WEAPONS[k].style === s);
      const CH = [['polearm', 'f'], ['blade', 'm'], ['twohand', 'f'], ['dual', 'm'], ['bow', 'f']].map(([s, body], i) => ({ id: 'c' + i, slot: i, name: 'Hero' + i, level: 60, appearance: { body }, gear: { head: 'corinthian_helm', body: 'muscle_cuirass', feet: 'bronze_greaves' }, weapon: pick(s) }));
      for (const t of [...document.querySelectorAll('#title')]) t.remove();
      const client = { user: { id: 'u-test', username: 'Tester' }, select: async () => CH, rpc: async () => 'AVAILABLE', signOut: async () => {} };
      window.__san = S.openSanctuary(ui, { client, still: true, hour: 10 });
    });
    await page.waitForSelector('#title.sanct canvas.hero[data-slot="4"]', { timeout: 300000 });
    await sleep(3000);
    const Q = await page.evaluate(async (STANCE) => {
      const T = await import('/js/online/temple.js'), S = await import('/js/online/sanctuary.js'), f = eval(STANCE);
      const G = S.LAYOUT.geo, B = T.templeBox(G), A0 = T.templeBox({ ...G, tk: 0 }), sp = document.querySelector('#title .heroes').__sp;
      const cv = [...document.querySelectorAll('#title canvas.hero')].map((c) => { const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, w: c.style.width, h: c.style.height }; });
      const chosen = [...document.querySelectorAll('#title canvas.hero')].findIndex((c) => c.classList.contains('sel'));
      const r = sp.rig(chosen), st = f(r);
      // the columns' x (temple px) and the bays between them
      const k = G.k * G.tk, cols = [-100, -60, -20, 20, 60, 100].map((d) => G.tx + (G.tdx || 0) + Math.round(d * k));
      const bays = [0, 1, 2, 3, 4].map((i) => T.bayX(i, T.tgeo(G)));
      const between = bays.every((x, i) => x > cols[i] && x < cols[i + 1]);
      const stage = document.querySelector('#title .hstage').getBoundingClientRect(), kk = stage.width / 1280;
      const ax = document.querySelector('#title .sbot.annex'); const axs = ax && { left: ax.style.left, top: ax.style.top, width: ax.style.width, height: ax.style.height };
      return { tk: G.tk, bay: B.bay, bay0: A0.bay, plinth: B.plinth.w, plinth0: A0.plinth.w, annex: B.annex, annex0: A0.annex, axs, chosen, st, between, cols, bays, cv };
    }, STANCE);
    ok('select: the chosen hero stands at ease: upright and square, joints within reach (not the fighting stance)', upright(Q.st) && jointsOk(Q.st), r1(Q.st));
    ok('select: the temple drawn 1.3x: bays and plinths 1.3x', Q.tk === 1.3 && Math.abs(Q.bay / Q.bay0 - 1.3) < .01 && Math.abs(Q.plinth / Q.plinth0 - 1.3) < .08, [Q.bay, Q.bay0, Q.plinth, Q.plinth0]);
    ok('select: every hero stands between two columns', Q.between, { cols: Q.cols, bays: Q.bays });
    ok('select: the heroes\' canvases keep their size', Q.cv.every((c) => c.w === '158px' && c.h === '282px') || Q.cv.every((c) => c.w === Q.cv[0].w), Q.cv.map((c) => c.w + 'x' + c.h));
    ok('select: the annex (the buttons\' panel) where it was', JSON.stringify(Q.annex) === JSON.stringify(Q.annex0), [Q.annex, Q.annex0]);
    await shot(page, 'pose170_select.jpg');
    ok('select: no page errors', !errors.length, errors.slice(0, 2));
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`POSE170: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
