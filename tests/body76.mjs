// body76 (Roy 10.11): the starter weapon, the bare body, a hand, a weapon left in the air. Campaign and BETA ONLINE (dev start:
// ?mode=online, the in-page stand-in server js/online/jobsdev.js), each at the Heroes' grounds (out of town: blows land):
//   - the weapon in hand comes off into the satchel (the paper doll's main slot, Delete): she is bare-handed (Hero.weapon
//     'fists', bare), the satchel keeps it, a starter weapon out of the hand can be dropped (toss.js) but never sold, and
//     the save keeps her bare-handed (no free spear back)
//   - the bare-handed blow: it starts, the hands close into fists, the blow's numbers are the fists' (weapons.js FISTS)
//   - the bare body: nothing in the body slot is her own skin (chest, shoulders, shins, feet) and a linen loincloth, a linen
//     breast band on a woman (none on a man), the battle dress hidden; the presence says 'bare', and a rig built from a save
//     or a presence (online/heroes.js heroOf: other players, the inspect window, the sanctuary) shows it too
//   - a weapon swapped for one held the same way (one child of the hand off, one on: rigbatch.js saw no change and kept the
//     old weapon merged into the rig; Roy: "the weapon I had stayed floating in the air forever"): the batch lets the old one
//     go and watches the new one
//   - both hands are there through every weapon style, the unequip, a blow and the stow
//   PORT=9790 node tests/body76.mjs [campaign|online]     SHOT=1 also saves one close-up (scratchpad shots/body76.png)
// Prints one line per check and "BODY76: n passed, m failed"; exits 1 on any failure.
import { serve, browserUp, sleep, quiet, freshServer, ok, tally, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9790), only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const SHOT = process.env.SHOT ? (process.env.SHOT_DIR || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/shots/') + 'body76.png' : '';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

async function open(mode) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', mode, String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=${mode}&lvl=12&story=ch2&place=heroes&hour=11`, { timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500); await quiet(page);
  if (mode === 'online') await freshServer(page);
  await page.evaluate(() => {
    // both hands of a rig: shown, in the scene, a real transform and a body of vertices (merged or drawn by itself)
    window.__hands = (r) => {
      const bad = [];
      for (const s of ['L', 'R']) {
        const h = r.hands?.[s]; if (!h) { bad.push(s + ':none'); continue; }
        const m = h.skin; let vis = true, scene = false; for (let a = m; a; a = a.parent) { if (!a.visible && !(a === m && r.root.userData.rb?.sources?.has(m))) vis = false; if (a.isScene) scene = true; }
        m.updateWorldMatrix(true, false);
        if (!vis) bad.push(s + ':hidden'); if (!scene) bad.push(s + ':detached'); if (Math.abs(m.matrixWorld.determinant()) < 1e-9) bad.push(s + ':flat');
        if (!(m.geometry?.attributes?.position?.count > 20)) bad.push(s + ':empty');
      }
      return bad;
    };
    // n frames drawn (the software renderer of the tests draws a frame in up to a second or more)
    window.__frames = (n) => new Promise((r) => { const f = () => (--n > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); });
    // what the rig batch (rigbatch.js) holds that is no longer on the rig
    window.__stale = (r) => {
      const b = r.root.userData.rb; if (!b || typeof b !== 'object' || !b.ready) return null;
      const inT = (m) => { for (let x = m; x; x = x.parent) if (x === r.root) return true; return false; };
      let unwatched = 0; r.weaponR?.traverse((o) => { if (o.isMesh && !o.userData.outline && !b.snaps.has(o)) unwatched++; });
      const bones = b.proxies.flatMap((p) => p.skeleton?.bones || []).filter((x) => !inT(x)).length;
      return { snaps: b.sn.filter((m) => !inT(m)).length, sources: [...b.sources].filter((m) => !inT(m)).length, anchors: [...b.cache.keys()].filter((a) => !inT(a)).length, bones, unwatched };
    };
  });
  return { page, ctx, errors };
}

async function run(mode) {
  console.log(`--- ${mode}`);
  const { page, ctx, errors } = await open(mode);
  const P = (f, a) => page.evaluate(f, a);
  // a scene of the place (online: someone there speaks to her) holds the satchel and the blows: moved on with Space
  const calm = async () => { for (let i = 0; i < 120 && (await P(() => !!__g.cutscene)); i++) { await page.keyboard.press('Space'); await sleep(500); } };
  const start = await P(() => ({ weapon: __g.hero.weapon, bare: __g.hero.bare }));
  ok(`${mode}: she starts with a weapon in hand`, !!start.weapon && start.weapon !== 'fists' && !start.bare, start);

  // ---- a weapon swapped for one held the same way: nothing of the old one stays with the rig batch
  await page.waitForFunction(() => __g.player.rig.root.userData.rb?.ready, null, { timeout: 120000 }).catch(() => {});
  for (const id of ['village_blade', 'minoan_labrys']) {
    await P(async (id) => { __g.give(id, 1); __g.player.equip(id); await __frames(4); }, id);
    const s = await P(() => __stale(__g.player.rig));
    ok(`${mode}: after taking ${id} in hand, the rig batch holds nothing of the old weapon and watches the new one`, s && !s.snaps && !s.sources && !s.anchors && !s.bones && !s.unwatched, s);
  }

  // ---- both hands through every weapon style
  const styles = await P(async () => { const W = await import('/js/weapons.js'); const by = {}; for (const w of Object.values(W.WEAPONS)) if (!by[w.style] && !w.online) by[w.style] = w.id; return Object.values(by); });
  const lost = [];
  for (const id of styles) { await P(async (id) => { __g.give(id, 1); __g.player.equip(id); await __frames(3); }, id); const b = await P(() => __hands(__g.player.rig)); if (b.length) lost.push([id, b]); }
  ok(`${mode}: both hands shown with every weapon style (${styles.length})`, !lost.length, lost);
  await P(async (id) => { __g.player.equip(id); await __frames(3); }, start.weapon);

  // ---- the weapon off, through the paper doll (its main slot, Delete)
  await calm();
  // (the satchel is opened again if something put it away meanwhile: online, a scene or a window of the place may)
  const un = await P(async () => {
    const q = () => document.querySelector('#previewwin .pdslot[data-slot="main"].filled');
    for (let i = 0; i < 200 && !q(); i++) { if (!document.getElementById('inventory')) __g.openInv('weapons'); await new Promise((r) => setTimeout(r, 100)); }
    const cut = !!__g.cutscene, b = q(); if (!b) return { slot: false, win: !!document.getElementById('previewwin'), slots: [...document.querySelectorAll('.pdslot')].map((x) => x.dataset.slot + ':' + x.className).join(' '), open: !!document.getElementById('inventory'), cut };
    b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); for (let i = 0; i < 100 && __g.hero.weapon !== 'fists'; i++) await new Promise((r) => setTimeout(r, 100)); await __frames(2);
    const H = __g.hero, r = __g.player.rig;
    return { slot: true, weapon: H.weapon, bare: H.bare, owned: H.weapons.slice(), hand: !!(r.weaponR && r.weaponR.visible !== false), unarmed: !!r.unarmed };
  });
  ok(`${mode}: the main slot's Delete takes the weapon off: bare-handed, nothing in the hand, she can still fight`, un.slot && un.weapon === 'fists' && un.bare && !un.hand && !un.unarmed, un);
  ok(`${mode}: the weapon taken off stays in the satchel`, un.owned?.includes(start.weapon), un.owned);
  await P(() => __g.closeInv()); await sleep(400);
  ok(`${mode}: both hands shown bare-handed`, !(await P(() => __hands(__g.player.rig))).length);

  // ---- the bare-handed blow
  await calm();
  const blow = await P(async () => {
    const { input } = await import('/js/input.js'), p = __g.player, out = { W: { fists: !!p.W.fists, dmg: p.W.dmg, style: p.W.style }, atk: false, fist: false };
    for (let i = 0; i < 300 && __g.cutscene; i++) await new Promise((r) => setTimeout(r, 100)); // (online: a scene of the place may be playing; no blows in a scene)
    out.scene = !!__g.cutscene; input.edges.add('attack');
    for (let i = 0; i < 90 && !(out.atk && out.fist); i++) { await new Promise((r) => requestAnimationFrame(r)); if (p.atk >= 0) out.atk = true; if (p.rig.hands?.R?.pose === 'fist' || p.rig.hands?.L?.pose === 'fist') out.fist = true; }
    return out;
  });
  ok(`${mode}: a bare-handed blow starts, with the fists' numbers, the hand closed into a fist`, blow.atk && blow.fist && blow.W.fists && blow.W.dmg > 0, blow);
  await sleep(800);
  ok(`${mode}: both hands shown after the blow`, !(await P(() => __hands(__g.player.rig))).length);

  // ---- a starter weapon out of the hand: dropped, never sold; the save keeps her bare-handed
  const disp = await P(async (id) => {
    const D = await import('/js/dispose.js'), H = __g.hero, info = D.disposeInfo(H, id);
    const save = JSON.parse(JSON.stringify(H)), { Hero } = await import('/js/rpg.js'), H2 = new Hero(save);
    return { block: __g.toss.tossBlock(id), sell: info.sell?.key || null, back: { weapon: H2.weapon, bare: H2.bare, weapons: H2.weapons.slice() } };
  }, start.weapon);
  ok(`${mode}: a starter weapon out of the hand may be dropped, not sold`, disp.block === null && disp.sell === 'heir', disp);
  ok(`${mode}: the save keeps her bare-handed (no free spear)`, disp.back.weapon === 'fists' && disp.back.bare && disp.back.weapons.includes(start.weapon) && disp.back.weapons.length === un.owned.length, disp.back);
  if (mode === 'campaign') { // (online the throw waits for the server's yes to the save first: tests/inv_drop.mjs online, on its stand-in server)
    const tossed = await P(async (id) => { const n0 = __g.toss.have(id); const r = await __g.toss.toss(id, 1); return { r, n0, n1: __g.toss.have(id), weapon: __g.hero.weapon }; }, start.weapon);
    ok(`${mode}: the starter weapon thrown on the ground leaves the satchel`, tossed.r === true && tossed.n1 === tossed.n0 - 1 && tossed.weapon === 'fists', tossed);
  }

  // ---- the bare body: nothing in the body slot
  const body = await P(() => {
    const H = __g.hero; H.gear.body = null; __g.player.wearGear();
    const r = __g.player.rig, T = r.torso, chest = T.children.find((o) => o.isMesh && o.geometry.parameters?.radiusTop === .25), skin = r.legL.children.find((o) => o.isMesh)?.material;
    const K = r.bareKit;
    return { kind: r.dressKind, chestSkin: chest?.material === skin, chestShown: !!chest?.visible, kit: !!K, kitShown: !!K && K.parts.every((o) => o.visible), band: !!K && K.parts.length > 2,
      warHidden: r.warParts.filter((o) => !/^gearSock/.test(o.name || '') && !K?.swap.some(([m]) => m === o)).every((o) => !o.visible), presence: r.dressKind };
  });
  ok(`${mode}: an empty body slot shows her skin and a linen loincloth with a breast band, the battle dress hidden`, body.kind === 'bare' && body.chestSkin && body.chestShown && body.kitShown && body.band && body.warHidden, body);
  const back = await P(() => { const H = __g.hero, id = (H.gearOwned || []).find((x) => ['val_dress', 'leather_chiton', 'dark_chiton'].includes(x)) || 'val_dress'; __g.give(id, 1); H.gear.body = id; __g.player.wearGear(); const r = __g.player.rig; return { id, kind: r.dressKind, kit: r.bareKit?.parts.some((o) => o.visible) }; });
  ok(`${mode}: a dress back on hides the bare body again`, back.kind !== 'bare' && back.kind !== 'war' && !back.kit, back);
  await P(() => { __g.hero.gear.body = null; __g.player.wearGear(); });

  if (mode === 'online') {
    // what the others see: a rig from a presence / a save (heroes.js heroOf), a woman and a man, bare-handed
    const others = await P(async () => {
      const Hs = await import('/js/online/heroes.js'), A = await import('/js/online/appearance.js'), out = {};
      for (const body of ['f', 'm']) {
        const a = A.withBody(A.VAL_LOOK, body), r = Hs.heroOf({ appearance: a, gear: { head: null, body: null }, weapon: 'fists' }), T = r.torso;
        const chest = T.children.find((o) => o.isMesh && o.geometry.parameters?.radiusTop === .25), skin = r.legL.children.find((o) => o.isMesh)?.material;
        const r2 = Hs.heroOf({ appearance: a, gear: {}, weapon: 'fists', dress: 'bare' });
        out[body] = { kind: r.dressKind, chestSkin: chest?.material === skin, kit: r.bareKit?.parts.filter((o) => o.visible).length || 0, weapon: !!r.weaponR, presence: r2.dressKind };
      }
      return out;
    });
    ok('online: a woman from a save with no body piece: bare body, loincloth and band, no weapon', others.f.kind === 'bare' && others.f.chestSkin && others.f.kit > 2 && !others.f.weapon && others.f.presence === 'bare', others.f);
    ok('online: a man the same: bare chest, a loincloth, no band', others.m.kind === 'bare' && others.m.chestSkin && others.m.kit === 2 && !others.m.weapon && others.m.presence === 'bare', others.m);
    if (SHOT) { // one close-up: she, bare-handed in the bare body, and a man beside her
      await P(async () => {
        const Hs = await import('/js/online/heroes.js'), A = await import('/js/online/appearance.js'), p = __g.player, m = Hs.heroOf({ appearance: A.withBody(A.VAL_LOOK, 'm'), gear: { body: null }, weapon: 'fists' });
        m.root.position.set(p.pos.x + Math.cos(p.facing) * 1.1, p.pos.y, p.pos.z - Math.sin(p.facing) * 1.1); m.root.rotation.y = p.facing; __g.scene.add(m.root); window.__man = m;
        __g.cam.zoom = .09; __g.cam.pitch = .3; __g.cam.yaw = __g.cam.yawCur = p.facing; const u = document.getElementById('ui'); if (u) u.style.visibility = 'hidden';
        const tick = () => { if (window.__man) { Hs.settle(window.__man, 1); requestAnimationFrame(tick); } }; tick();
      });
      await P(() => __frames(8)); await page.screenshot({ path: SHOT }); console.log('      shot', SHOT);
    }
  }
  ok(`${mode}: no page errors`, !errors.length, errors.slice(0, 2).map((e) => e.slice(0, 200)));
  await ctx.close();
}

try {
  if (want('campaign')) await run('campaign');
  if (want('online')) await run('online');
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`BODY76: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
