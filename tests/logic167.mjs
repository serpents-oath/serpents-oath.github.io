// logic167 (Roy 14.11: "Don't stop until you reach a state where one should get above 160 FPS with my hardware"): the savings of
// the frame's work outside rendering change nothing that is seen or played (js/opt167.js; ?opt167=0 turns them all off):
//   1. seenDt: a person who can reach a pixel (animvis.js visNeed: in view, or its shadow falling into it) is animated with
//      this frame's dt exactly, every frame; otherwise the pose is held, the missed time kept (at most .25 s) and given to the first step back in view; with the switch off: dt
//   2. the hall people (online/jobplaces.js) and the banker: out of view their pose holds still, in view it moves; switch off:
//      it moves out of view too
//   3. the minimap's width is read only after the canvas changed size: the drawn canvas follows a new CSS width as before
//   4. the [E] prompt (main.js: the distance looked at before the conditions) names the same thing with the switch on and off,
//      at every step of a walk past the mage hall's people
//   5. fx.js track: a weapon's edges taken after bringing only the chain up to the weapon up to date are the edges a whole
//      rig's update gives (the trail history is the same), during a swing
//   6. the chat log (online/chat.js): its lines are looked at only when one is due to fade; each line is faded ('old') exactly
//      when it is more than CHAT.fadeAfter old, as before (a line about to fade, one fresh, one read again)
//   7. no page errors
//   8. the field's animals (spawner.js): out of view and shadow the pose is held (the walk, the clock and the hunt go on); in
//      view animated every frame; gulls and fish (their landing and splash come from the animation) always; switch off: as before
//   PORT=9867 node tests/logic167.mjs
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9867);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const fr = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
try {
  // the monster field outside the mage's master village, where Roy measured (roy_1411_quiet.txt)
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 155, w: 640, h: 360, q: '&gfx=high&god=1&story=ch2&x=714&z=-427&hour=17', label: 'field' });
  await page.evaluate(async () => { document.querySelector('#mounthelp [data-a=go]')?.click(); await __g.teleport(714, -427); });
  await fr(page, 90);

  // 1. seenDt
  const u = await page.evaluate(async () => {
    const O = await import('/js/opt167.js'), g = __g, P = g.player.pos, rig = { root: { userData: { rb: 1 } } }, out = {};
    const c = g.R.camera, fwd = { x: g.cam.look.x - c.position.x, z: g.cam.look.z - c.position.z }, L = Math.hypot(fwd.x, fwd.z);
    const behind = { x: c.position.x - fwd.x / L * 400, z: c.position.z - fwd.z / L * 400 };
    out.seen = O.seenDt(rig, .016, P.x, P.pos?.y ?? P.y, P.z);
    out.away = [O.seenDt(rig, .1, behind.x, 0, behind.z), O.seenDt(rig, .1, behind.x, 0, behind.z), O.seenDt(rig, .1, behind.x, 0, behind.z)];
    out.held = rig._alAcc; out.back = O.seenDt(rig, .016, P.x, P.y, P.z); out.after = O.seenDt(rig, .016, P.x, P.y, P.z);
    O.OPT167.on = false; out.off = O.seenDt(rig, .02, behind.x, 0, behind.z); O.OPT167.on = true;
    return out;
  });
  ok('1. seenDt: in view, this frame\'s dt', Math.abs(u.seen - .016) < 1e-9, u);
  ok('1. seenDt: out of view and shadow, 0 (the pose held)', u.away.every((x) => x === 0), u);
  ok('1. seenDt: the missed time kept, at most .25 s, given back on the first step in view', Math.abs(u.held - .25) < 1e-9 && Math.abs(u.back - .266) < 1e-9 && Math.abs(u.after - .016) < 1e-9, u);
  ok('1. seenDt: ?opt167=0 animates with dt always', Math.abs(u.off - .02) < 1e-9, u);

  // 2. the hall people: a bone of one out of view holds still, and moves with the switch off; one in view moves
  const pose = (k) => page.evaluate(([k]) => { const p = __g.jobPlaces?.people?.list?.find((q) => q.key === k); const r = p?.rig; if (!r) return null; const b = []; r.root.traverse((o) => { b.push(o.quaternion.toArray().map((x) => x.toFixed(5)).join(',') + o.position.toArray().map((x) => x.toFixed(4)).join(',')); }); return b.join(';'); }, [k]);
  const who = await page.evaluate(() => { const P = __g.player.pos; return (__g.jobPlaces?.people?.list || []).filter((p) => p.rig && Math.hypot(p.x - P.x, p.z - P.z) < 85 && !p.def.centaur).map((p) => p.key); });
  ok('2. the mage hall\'s people are about', who.length > 0, who);
  if (who.length) {
    const k = who[0];
    const vis = () => page.evaluate(async ([k]) => { const { viewSees } = await import('/js/viewcull.js'), A = await import('/js/animvis.js'); const p = __g.jobPlaces.people.list.find((q) => q.key === k); return (A.ANIMVIS.on ? A.visNeed : viewSees)(p.x, p.pos.y + 1.5, p.z, 3); }, [k]);
    const v0 = await vis(); const a0 = await pose(k); await fr(page, 20); const a1 = await pose(k);
    ok('2. out of view and shadow: the pose holds still', !v0 && a0 === a1, { k, v0 });
    await page.evaluate(async () => { (await import('/js/opt167.js')).OPT167.on = false; });
    const b0 = await pose(k); await fr(page, 20); const b1 = await pose(k);
    ok('2. ?opt167=0: the same person keeps moving out of view', b0 !== b1, { k });
    await page.evaluate(async () => { (await import('/js/opt167.js')).OPT167.on = true; });
    // in view: stand beside them
    await page.evaluate(async ([k]) => { const p = __g.jobPlaces.people.list.find((q) => q.key === k); await __g.teleport(p.x + 3, p.z + 3); }, [k]);
    await fr(page, 40);
    const v1 = await vis(); const c0 = await pose(k); await fr(page, 20); const c1 = await pose(k);
    ok('2. in view: the pose moves (breathes) as before', v1 && c0 !== c1, { k, v1 });
  }

  // 3. the minimap follows a new CSS width
  const mm = await page.evaluate(async () => {
    const c = __g.ui.minimapCanvas, w0 = c.width, css0 = c.style.width; const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const want = Math.round(c.clientWidth) + 24; c.style.width = want + 'px'; c.style.height = want + 'px'; await fr(20);
    const w1 = c.width, cw1 = Math.round(c.clientWidth); c.style.width = css0; c.style.height = css0; await fr(20);
    return { w0, w1, cw1, w2: c.width, cw2: Math.round(c.clientWidth) };
  });
  ok('3. the minimap canvas follows a new CSS width, and back', mm.w1 === Math.max(48, mm.cw1) && mm.w2 === Math.max(48, mm.cw2) && mm.w1 !== mm.w2, mm);

  // 4. the [E] prompt with the switch on and off, along a walk past the hall's people
  const pr = await page.evaluate(async () => {
    const g = __g, O = await import('/js/opt167.js'), list = (g.jobPlaces?.people?.list || []).filter((p) => p.rig), out = [];
    const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const txt = () => { const el = document.getElementById('prompt'); return el.classList.contains('hidden') ? '' : el.textContent; };
    for (const p of list) for (const [dx, dz] of [[1.5, 0], [2.4, 1], [3.5, 0], [0, -2], [6, 6]]) {
      g.player.pos.x = p.x + dx; g.player.pos.z = p.z + dz; g.player.snapGround?.();
      O.OPT167.on = true; await fr(2); const a = txt(); O.OPT167.on = false; await fr(2); const b = txt(); O.OPT167.on = true;
      out.push([p.key, dx, dz, a, b]);
    }
    return out;
  });
  const bad = pr.filter((r) => r[3] !== r[4]);
  ok('4. the [E] prompt names the same thing with the switch on and off', pr.length > 0 && bad.length === 0, bad.length ? bad : `${pr.length} spots, ${pr.filter((r) => r[3]).length} with a prompt`);
  // 5. the weapon edges during a swing
  await page.evaluate(() => { __g.player.pos.x = 714; __g.player.pos.z = -427; __g.player.snapGround?.(); });
  await page.mouse.move(320, 150); await page.keyboard.down('KeyJ'); await fr(page, 12);
  const ed = await page.evaluate(async () => {
    const M = await import('/js/models.js'), T = await import('/js/three.module.min.js'), r = __g.player.rig, out = [];
    for (let k = 0; k < 6; k++) {
      await new Promise((res) => requestAnimationFrame(res));
      const B1 = new T.Vector3(), A1 = new T.Vector3(), B2 = new T.Vector3(), A2 = new T.Vector3();
      const px = r.root.position.x, ry = r.root.rotation.y; r.root.position.x += .37; r.root.rotation.y += .21; // (stale matrices: the update must do the work)
      r.weaponR?.updateWorldMatrix(true, false); const ok1 = M.edgeAt(r, 'R', B1, A1);
      r.root.updateMatrixWorld(true); const ok2 = M.edgeAt(r, 'R', B2, A2); r.root.position.x = px; r.root.rotation.y = ry; r.root.updateMatrixWorld(true);
      out.push({ ok1, ok2, d: ok1 && ok2 ? B1.distanceTo(B2) + A1.distanceTo(A2) : -1 });
    }
    return out;
  });
  await page.keyboard.up('KeyJ');
  ok('5. fx track: the edges from the weapon\'s chain equal those of a whole-rig update', ed.length && ed.every((x) => x.ok1 === x.ok2) && ed.some((x) => x.ok1) && ed.every((x) => x.d <= 1e-9), ed);
  // 6. the chat's fading lines
  const ch = await page.evaluate(async () => {
    const C = await import('/js/online/chat.js'); let chat = globalThis.__rt?.layer?.chat, own = null;
    if (!chat) { // (the dev start has no server: a chat of its own, updated every frame as layer.js does)
      const rt = { status: 'off', rpc: async () => ({}), meId: () => 'me', me: () => ({ zone: 'elaia' }), on: () => () => {} };
      chat = C.createChat(__g, rt, null, {}); own = { on: true }; const f = () => { if (!own.on) return; chat.update(); requestAnimationFrame(f); }; requestAnimationFrame(f);
    }
    const { CHAT } = C, F = CHAT.fadeAfter, log = chat.el.querySelector('.rt-log'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    chat.system('logic167 a'); chat.system('logic167 b'); const lis = [...log.children].slice(-2);
    const due = Date.now() + 2500; lis[0].dataset.at = String(due - F); chat.system('logic167 c'); // (a new line: the log changed, looked at again)
    const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const rule = (t) => { const cut = t - F; return [...log.children].map((li) => li.classList.contains('old') === (+li.dataset.at < cut) || Math.abs(+li.dataset.at - cut) < 1500); };
    await fr(3); const t1 = Date.now(), early = [lis[0].classList.contains('old') && t1 < due, rule(t1).every(Boolean)]; // (true would be a line faded before its time) // (frames here can be slow: frame-counted)
    while (Date.now() < due + 50) await wait(100); await fr(3);
    const late = [lis[0].classList.contains('old'), lis[1].classList.contains('old'), rule(Date.now()).every(Boolean)];
    if (own) { own.on = false; chat.dispose?.(); }
    return { early, late, own: !!own };
  });
  ok('6. chat: a line fades once it is past fadeAfter, not before; every line follows the rule', (ch.early[0] === false && ch.early[1] && ch.late[0] === true && ch.late[1] === false && ch.late[2]), ch);
  // 8. the field's animals (spawner.js): one out of view and shadow holds its pose (its walk goes on); with the switch off
  //    it is animated; one in view is animated every frame
  const an = await page.evaluate(async () => {
    const { viewSees } = await import('/js/viewcull.js'), A = await import('/js/animvis.js'), O = await import('/js/opt167.js'), g = __g;
    const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const walkers = () => (g.critters || []).filter((c) => !c.dead && c.kind !== 'gull' && c.kind !== 'fish' && c.rig.root.userData.rb);
    for (let i = 0; i < 60 && walkers().length < 3; i++) await fr(10);
    const seen = (c) => { const r = c.rig.root.userData.rbCull || 3; return (A.ANIMVIS.on ? A.visNeed : viewSees)(c.pos.x, c.pos.y + r * .5, c.pos.z, r); };
    const pose = (c) => { const b = []; for (const o of c.rig.root.children) o.traverse((q) => b.push(q.quaternion.toArray().map((x) => x.toFixed(5)).join(',') + q.position.toArray().map((x) => x.toFixed(4)).join(','))); return b.join(';'); };
    const un = walkers().find((c) => !seen(c)), vis = walkers().find((c) => seen(c)), out = { n: walkers().length, kinds: walkers().map((c) => c.kind) };
    if (un) {
      un.skip = 0; const p0 = pose(un), x0 = [un.pos.x, un.pos.z, un.t]; await fr(20); out.unHeld = pose(un) === p0 && !seen(un);
      out.unLogic = x0.join() !== [un.pos.x, un.pos.z, un.t].join(); // (its own clock and walk go on)
      O.OPT167.on = false; const q0 = pose(un); await fr(20); out.unOff = pose(un) !== q0; O.OPT167.on = true;
    }
    if (vis) { await fr(2); out.visAcc = []; for (let k = 0; k < 10; k++) { await fr(1); out.visAcc.push(vis.rig._alAcc || 0); } out.visSeen = seen(vis); }
    return out;
  });
  ok('8. animals: one out of view and shadow holds its pose while its walk/clock goes on', an.unHeld === true && an.unLogic === true, an);
  ok('8. animals: ?opt167=0 animates it out of view', an.unOff === true, an);
  ok('8. animals: one in view is animated every frame (no time held)', !an.visSeen || an.visAcc.every((x) => x === 0), an);
  ok('7. no page errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close(); srv.close();
}
const { pass, fail } = tally(); console.log(`\nlogic167: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
