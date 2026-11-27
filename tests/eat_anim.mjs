// Roy 27.11 ("Potions: whatever looks like it is eaten and not drunk needs an eating animation instead of drinking"): a food
// draught (js/eatfood.js, by the picture it wears) plays the eating pose with the food in her hand; a drink keeps the drink
// pose with its flask. Campaign and BETA ONLINE (dev start). The others' view of it: tests/online_looks.mjs section 6.
//   1. pure: the food list (every entry a real draught's picture; exp_potion and the flasks are not food)
//   2. per mode: the real use (the HUD key): a food draught sets anim.eat, her rig shows the food (not the flask), the heal lands
//      at the drink's time; a flask draught: anim.eat null, the flask (no food); the EXP potion after a meal: the flask
//   3. per mode: the pose, posed by hand on a fresh rig: mid-bite the food is at her mouth (the hand up by the head), the head
//      dips onto it; drinking at the same moment tilts the head back with the flask; no meshes are made after the first meal
//   PORT=9944 node tests/eat_anim.mjs      SHOTS=<dir> also saves close-ups of mid-bite and mid-drink
// Prints one line per check and "EAT ANIM: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { FOOD, eatOf } from '../js/eatfood.js';
import { LOOK } from '../js/potionlook.js';

const PORT = +(process.env.PORT || 9944), SHOTS = process.env.SHOTS || '';
const fr = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

// ---- 1. pure
const cands = new Set(Object.values(LOOK).map((l) => l.c));
ok('pure: every food entry is the picture of a draught', Object.keys(FOOD).every((c) => cands.has(c)), Object.keys(FOOD).filter((c) => !cands.has(c)));
ok('pure: food: the pomegranate, the drumstick, the figs, the cake; drink: the flasks, the amphora, the EXP potion',
  ['potion_hp', 'potion_hp3', 'potion_both2', 'potion_both8'].every((id) => eatOf(id)) && ['potion_hp7', 'potion_hp8', 'potion_hp9', 'potion_mp9', 'potion_hpp50', 'exp_potion', 'nope'].every((id) => !eatOf(id)));
ok('pure: one record per draught (made once)', eatOf('potion_hp') === eatOf('potion_hp') && eatOf('potion_hp').id === 'potion_hp');

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  for (const mode of ['campaign', 'online']) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 40, w: 640, h: 400, q: '&god=1', label: 'eat-' + mode });
    await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; g.paused = false; });
    // ---- 2. the real use
    const use = (items, key = 0) => page.evaluate(async ({ items, key }) => {
      const g = __g, H = g.hero, p = g.player;
      for (let i = 0; i < 100 && p.drinkT >= 0; i++) await new Promise((r) => setTimeout(r, 50));
      for (const k of Object.keys(H.items)) if (/^potion_/.test(k)) delete H.items[k]; Object.assign(H.items, items);
      H.hp = 1; H.mp = 1; const hp0 = H.hp;
      if (key === 'exp') g.expPotion.drink(); else g.ui.onPotion(key);
      const seen = { eat: p.anim.eat?.id || null, food: false, flask: false, frames: 0 };
      const t0 = performance.now();
      while (p.drinkT >= 0 && performance.now() - t0 < 20000) {
        await new Promise((r) => requestAnimationFrame(r));
        if (p.drinkT >= 0 || p.anim.drink >= 0) { seen.frames++; seen.food ||= !!p.rig.food?.visible; seen.flask ||= !!p.rig.flask?.visible; }
      }
      await new Promise((r) => setTimeout(r, 600));
      return { ...seen, dhp: H.hp - hp0, after: { food: !!p.rig.food?.visible, flask: !!p.rig.flask?.visible } };
    }, { items, key });
    // (on this machine's software GL a frame can be longer than the whole drink: then no frame sees it mid-way; the pose itself is checked in 3)
    let r = await use({ potion_hp: 1 });
    ok(`${mode}: the HP key on a Cracked Pomegranate: eaten (anim.eat), the food in her hand, never the flask`, r.eat === 'potion_hp' && !r.flask && (r.food || r.frames === 0), r);
    ok(`${mode}: ... it heals as before (40%)`, r.dhp > 0, r.dhp);
    ok(`${mode}: ... and after it neither the food nor the flask is left in her hand`, !r.after.food && !r.after.flask, r.after);
    r = await use({ potion_hp8: 1 });
    ok(`${mode}: the HP key on a Crimson Flask: drunk (no anim.eat), the flask, never the food`, r.eat === null && !r.food && (r.flask || r.frames === 0), r);
    ok(`${mode}: ... it heals as before`, r.dhp > 0, r.dhp);
    await use({ potion_mp2: 1 });
    r = await use({ exp_potion: 1 }, 'exp');
    ok(`${mode}: the EXP potion right after a meal (Crisp Cucumber): drunk with the flask`, r.eat === null && !r.food && (r.flask || r.frames === 0), r);

    // ---- 3. the pose, by hand on a fresh rig (the campaign heroine; online, a creator hero)
    const P = await page.evaluate(async ({ mode, shots }) => {
      const g = __g, M = await import('/js/models.js'), T = await import('/js/three.module.min.js'), E = await import('/js/eatfood.js');
      const r = mode === 'online' ? (await import('/js/online/heroes.js')).makeHero({ body: 'f' }) : M.makeV();
      const p = g.player; r.root.position.set(p.pos.x + 2.5, p.pos.y, p.pos.z); r.root.rotation.y = 0; g.scene.add(r.root);
      const v = new T.Vector3(), w = new T.Vector3(), inv = new T.Matrix4();
      const look = (st, n = 30) => { for (let i = 0; i < n; i++) M.animateRig(r, 1 / 60, st); r.root.updateMatrixWorld(true); inv.copy(r.root.matrixWorld).invert();
        const head = v.setFromMatrixPosition(r.head.matrixWorld).applyMatrix4(inv).clone(), held = (st.eat ? r.food : r.flask);
        const at = held ? w.setFromMatrixPosition(held.matrixWorld).applyMatrix4(inv).clone() : null;
        let meshes = 0; r.root.traverse((o) => { if (o.isMesh) meshes++; });
        return { headX: +r.head.rotation.x.toFixed(2), d: at ? +at.distanceTo(head).toFixed(2) : 9, up: at ? +(at.y - head.y).toFixed(2) : -9, fwd: at ? +at.z.toFixed(2) : 0, food: !!r.food?.visible, flask: !!r.flask?.visible, meshes }; };
      const out = { rest: look({ moving: false }) };
      out.bite = look({ moving: false, drink: .37, eat: E.eatOf('potion_hp3') });
      out.between = look({ moving: false, drink: .5, eat: E.eatOf('potion_hp3') });
      out.drink = look({ moving: false, drink: .6 });
      out.bite2 = look({ moving: false, drink: .6, eat: E.eatOf('potion_both8') });
      out.end = look({ moving: false, drink: -1 });
      if (shots) { // close-ups: the rig before the camera, held at a moment (g.extraRigs animates it each frame)
        const cam = g.cam; p.rig.root.visible = false; r.root.position.set(p.pos.x, p.pos.y, p.pos.z);
        const st = { moving: false, drink: .37, eat: E.eatOf('potion_hp3') }; g.extraRigs.push({ rig: r, anim: st }); window.__eatRig = { r, st };
        cam.zoom = .22; cam.pitch = .12; cam.yaw = cam.yawCur = Math.PI * .72; // (from her front right)
      } else r.root.removeFromParent();
      return out;
    }, { mode, shots: !!SHOTS });
    ok(`${mode}: mid-bite the food is at her mouth (by her head, in front), the head dips onto it`, P.bite.food && !P.bite.flask && P.bite.d < .32 && P.bite.fwd > .05 && P.bite.headX > .15, P.bite);
    ok(`${mode}: between the bites the head comes up off it`, P.between.food && P.between.headX < P.bite.headX - .1, P.between);
    ok(`${mode}: drinking at the same moment: the flask, the head tilted back (unchanged)`, P.drink.flask && !P.drink.food && P.drink.headX < -.3, P.drink);
    ok(`${mode}: another food (the Starfruit Pastry) on the same rig: no new meshes after the first meal`, P.bite2.food && P.bite2.meshes === P.drink.meshes, { bite: P.bite.meshes, drink: P.drink.meshes, bite2: P.bite2.meshes });
    ok(`${mode}: done: nothing left in the hand`, !P.end.food && !P.end.flask, P.end);
    if (SHOTS) {
      const { mkdir } = await import('node:fs/promises'); await mkdir(SHOTS, { recursive: true });
      await page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; });
      for (const [name, set] of [['eat_bite', { drink: .37, eat: 'potion_hp3' }], ['eat_pastry', { drink: .59, eat: 'potion_both8' }], ['eat_pomegranate', { drink: .37, eat: 'potion_hp' }], ['drink', { drink: .6, eat: null }]]) {
        await page.evaluate(async (set) => { const E = await import('/js/eatfood.js'); __eatRig.st.drink = set.drink; __eatRig.st.eat = set.eat ? E.eatOf(set.eat) : null; }, set);
        await fr(page, 2);
        const c = await page.evaluate(async () => { const T = await import('/js/three.module.min.js'), { r } = __eatRig, cam = __g.R.camera, q = r.root.position;
          r.root.rotation.y = Math.atan2(cam.position.x - q.x, cam.position.z - q.z) + 1.1; // (three-quarters from her right: the hand and the face both seen)
          const v = new T.Vector3(q.x, q.y + 1.15, q.z).project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
        await fr(page, 3);
        await page.screenshot({ path: `${SHOTS}/${mode}_${name}.png`, timeout: 120000, clip: { x: Math.max(0, c.x - 110), y: Math.max(0, c.y - 100), width: 220, height: 220 } });
      }
    }
    ok(`${mode}: no page errors`, !errors.length, errors.slice(0, 2).map((e) => e.slice(0, 200)));
    await page.context().close();
  }
} finally { await browser.close(); srv.close?.(); }
const { pass, fail } = tally();
console.log(`EAT ANIM: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
