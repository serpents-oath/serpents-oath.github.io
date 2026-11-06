// Roy 06.11: "basic attacks can be done while walking; it just slows you a little if you are an archer, or a wizard doing
// the spell that replaces the basic attack. Need to make sure attacks can also be bound to the left mouse button." The real
// engine in headless Chromium:
//   walk     every weapon (campaign: sword, spear, polearm, great weapon, pair; online: dagger, bow, wand, staff, a bow with no
//            arrows): her own Player stepped by hand, walking the whole time, pressing the strike: the blow plays and lands
//            (playerHit) while she walks; her pace mid-blow over her plain walk is 1 for melee and catalog.js ATK_WALK_RANGED
//            for a bow's draw and a wand's orb; her legs walk under it (anim.moving, the stance not planted); a held press
//            before the charge walks too; standing still, a melee blow still steps in (nothing else changed)
//   wizard   online, a mage with Hecate's Spark in place of her staff's blow (g.basicIsSpell): the spark flies and her pace
//            is ATK_WALK_RANGED; again with skills v2 (?skillsv2=1&sv2cls=wizard)
//   mouse    the left button on the game fires the strike (keys.js Mouse0); bound to a skill place instead, the left button
//            fires that place and not the strike; the right and the side buttons fire what they hold; a click on a HUD button
//            fires nothing; the keys window draws the five buttons, takes an action on one, and the labels are he / en / es
//            (layout not mirrored: the board is dir=ltr in Hebrew too); an old saved table gets the buttons back
//   both     campaign and online dev start, no page errors
//   PORT=9861 node tests/walkatk.mjs        (serves this folder on PORT)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9861);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const errs = [];

// in the page: walk a blow of the weapon in hand and measure (stepped by hand, so nothing else runs between frames)
const BENCH = `window.__W = (() => {
  const g = __g, p = g.player;
  const step = (ctl = {}) => { g.time = (g.time || 0) + 1 / 60; p.update(1 / 60, { move: { x: 0, y: 0 }, attack: false, attackHeld: false, block: false, sprint: false, ...ctl }); for (let j = g.updaters.length - 1; j >= 0; j--) if (g.updaters[j].fn(1 / 60) === false) g.updaters.splice(j, 1); };
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); return H.W.style; };
  let dir = 1;
  const run = (o = {}) => {
    clear(); p.cancelAttack(); p.atkCd = 0; p.comboWin = 0; p.snareT = 0; p.knock?.set(0, 0, 0);
    dir = -dir; const mv = { x: dir, y: 0 };
    for (let i = 0; i < 40; i++) step({ move: mv }); // up to walking pace
    let x0 = p.pos.x; for (let i = 0; i < 30; i++) step({ move: mv }); const walk = Math.abs(p.pos.x - x0) / .5;
    let hits = 0; const ph = g.playerHit; g.playerHit = (...a) => { hits++; return ph(...a); };
    const H = g.hero; H.mp = H.maxMp;
    step({ move: mv, attack: true, attackHeld: !!o.hold });
    const started = p.atk >= 0; let frames = 0, moved = 0, legs = 0, planted = 0, last = p.pos.x;
    for (let i = 0; i < 120 && (p.atk >= 0 || o.hold && i < 20); i++) {
      step({ move: mv, attackHeld: !!o.hold && i < 20 });
      if (p.atk >= 0 || o.hold) { frames++; moved += Math.abs(p.pos.x - last); if (p.anim.moving) legs++; if (p.rig._plOn) planted++; }
      last = p.pos.x;
    }
    for (let i = 0; i < 60; i++) step({ move: mv });
    g.playerHit = ph; p.cancelAttack();
    return { style: H.W.style, walk: +walk.toFixed(3), atk: frames ? +(moved / (frames / 60)).toFixed(3) : 0, ratio: frames && walk ? +(moved / (frames / 60) / walk).toFixed(3) : 0, started, frames, hits, legs, planted, k: p.atkWalk };
  };
  // standing still: the melee step in is as it was
  const still = () => { clear(); p.cancelAttack(); p.atkCd = 0; for (let i = 0; i < 20; i++) step(); const x0 = p.pos.x, z0 = p.pos.z; step({ attack: true }); for (let i = 0; i < 60; i++) step(); return +Math.hypot(p.pos.x - x0, p.pos.z - z0).toFixed(3); };
  return { step, wear, run, still, clear };
})();`;

const near = (a, b, e) => Math.abs(a - b) <= e;
async function walkChecks(page, tag, list, RK) {
  for (const [weapon, off, want, label] of list) {
    const style = await page.evaluate(async ([w, o]) => window.__W.wear(w, o), [weapon, off]);
    const r = await page.evaluate(() => { __g.paused = true; return window.__W.run(); });
    const k = want === 'ranged' ? RK : 1;
    ok(`${tag} ${label} (${style}): the blow plays and lands while she walks`, r.started && r.frames > 5 && r.hits >= 1, r);
    ok(`${tag} ${label}: her pace mid-blow is ${k === 1 ? 'her full walk' : 'x' + k} of her walk`, near(r.ratio, k, .06), r);
    ok(`${tag} ${label}: her legs keep walking under the blow (not planted)`, r.legs >= r.frames * .9 && r.planted === 0, { legs: r.legs, planted: r.planted, frames: r.frames });
  }
}

try {
  const src = (await import('node:fs')).readFileSync(ROOT + '/js/catalog.js', 'utf8'), cm = /ATK_WALK_MELEE = ([\d.]+), ATK_WALK_RANGED = ([\d.]+)/.exec(src);
  const ATK_WALK_MELEE = cm ? +cm[1] : NaN, ATK_WALK_RANGED = cm ? +cm[2] : NaN;
  ok('catalog.js: melee walks at full pace through a blow, the bow / basic spell slower', ATK_WALK_MELEE === 1 && ATK_WALK_RANGED > .5 && ATK_WALK_RANGED < .8, { ATK_WALK_MELEE, ATK_WALK_RANGED });

  // ------------------------------------------------------------------------------------------------ campaign
  {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 100, w: 900, h: 500, label: 'campaign' }); errs.push(errors);
    await quiet(page); await page.addScriptTag({ content: BENCH });
    const list = await page.evaluate(async () => { const W = await import('/js/weapons.js'); const out = {}; for (const [id, w] of Object.entries(W.WEAPONS)) if (w.style && !out[w.style] && !w.hidden) out[w.style] = id; return out; });
    const names = { blade: 'sword', spear: 'spear', polearm: 'polearm', twohand: 'great weapon', dual: 'pair' };
    await walkChecks(page, 'campaign', Object.entries(names).filter(([s]) => list[s]).map(([s, n]) => [list[s], null, 'melee', n]), ATK_WALK_RANGED);
    await page.evaluate(async (id) => window.__W.wear(id), list.blade);
    const held = await page.evaluate(() => window.__W.run({ hold: true }));
    ok('campaign: a held press before its charge no longer roots her (she walks on)', held.ratio > .9, held);
    const st = await page.evaluate(() => window.__W.still());
    ok('campaign: standing still, a sword blow still steps her in', st > .15, st);
    // ---- the mouse
    await page.evaluate(() => { __g.paused = false; });
    const M = await page.evaluate(async () => {
      const { input } = await import('/js/input.js'), K = await import('/js/keys.js'), I = await import('/js/i18n.js'), g = __g;
      const rec = []; window.addEventListener('mousedown', (e) => { rec.push({ b: e.button, t: e.target.tagName, e: [...input.edges], held: input.attackHeld, blk: input.blockHeld }); input.edges.clear(); input.attackHeld = false; input.blockHeld = false; input.keys.clear(); });
      window.__rec = rec;
      const cv = document.querySelector('canvas'), r = cv.getBoundingClientRect();
      const fire = (b) => { const o = { bubbles: true, cancelable: true, button: b, clientX: r.left + r.width * .5, clientY: r.top + r.height * .6 }; cv.dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mouseup', o)); return rec[rec.length - 1]; };
      const out = { def: { m0: K.keys.actionOf('Mouse0'), m2: K.keys.actionOf('Mouse2'), hudAtk: K.actionKey('attack', true) } };
      out.right = fire(2);
      K.keys.place('skill1', 'Mouse3', { only: false }); out.side = fire(3);
      out.labels = {}; for (const l of ['he', 'en', 'es']) { I.setLang(l); out.labels[l] = K.MOUSE_CODES.map((c) => K.keyLabel(c)); out.labels[l + 's'] = K.MOUSE_CODES.map((c) => K.keyLabel(c, true)); }
      I.setLang('en');
      out.old = K.withMouse({ KeyJ: 'attack' }); K.keys.load({ v: 2, q: 1, c: 1, map: { KeyJ: 'attack', KeyL: 'block' } }); out.loaded = { m0: K.keys.actionOf('Mouse0'), m2: K.keys.actionOf('Mouse2') };
      K.keys.load({ v: 2, q: 1, c: 1, mb: 1, map: { KeyJ: 'attack', Mouse4: 'skill0' } }); out.kept = { m0: K.keys.actionOf('Mouse0'), m4: K.keys.actionOf('Mouse4') };
      K.keys.reset(); out.json = K.keys.toJSON();
      return out;
    });
    ok('mouse: by default the left button strikes and the right shields; the HUD cap still names the key (J)', M.def.m0 === 'attack' && M.def.m2 === 'block' && M.def.hudAtk === 'J', M.def);
    ok('mouse: the right button on the game raises the shield', M.right?.blk === true && !M.right.e.includes('attack'), M.right);
    ok('mouse: a side button (4) bound to a skill place fires it', M.side?.e.includes('skill1'), M.side);
    ok('mouse: the buttons are named in he / en / es (long and short)', M.labels.he[0] === 'לחצן שמאלי בעכבר' && M.labels.en[0] === 'Left mouse button' && M.labels.es[0] === 'Botón izquierdo del ratón' && M.labels.ens.join() === 'LMB,MMB,RMB,M4,M5' && M.labels.hes.every((x) => x && x !== 'Mouse0'), M.labels);
    ok('mouse: a table saved before the buttons existed gets left = strike, right = shield; a newer one keeps the player\'s', M.loaded.m0 === 'attack' && M.loaded.m2 === 'block' && M.kept.m0 === null && M.kept.m4 === 'skill0' && M.old.Mouse0 === 'attack', M);
    ok('mouse: the default table still saves as nothing (old saves read the same)', M.json === null, M.json);
    // real clicks: the left button on the game strikes; on a HUD button it fires nothing; bound to a skill place it fires that
    const box = await page.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return { x: c.left + c.width * .5, y: c.top + c.height * .62 }; });
    await page.mouse.click(box.x, box.y);
    const L1 = await page.evaluate(() => window.__rec[window.__rec.length - 1]);
    ok('mouse: a real left click on the game fires the strike (and moves dialogue on)', L1?.t === 'CANVAS' && L1.e.includes('attack') && L1.e.includes('advance') && L1.held === true, L1);
    const hud = await page.evaluate(() => { const els = [...document.querySelectorAll('#ui button, #ui .slot, #hud button')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return false; const x = r.left + r.width / 2, y = r.top + r.height / 2; return document.elementFromPoint(x, y) === e || e.contains(document.elementFromPoint(x, y)); }); const e = els.find((x) => /slot/.test(x.className)) || els[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, what: e.className || e.id }; });
    if (hud) {
      const n0 = await page.evaluate(() => window.__rec.length);
      await page.mouse.click(hud.x, hud.y);
      const H1 = await page.evaluate((n0) => window.__rec.slice(n0), n0);
      ok(`mouse: a click on a HUD button (${hud.what}) fires no strike`, H1.length >= 1 && H1.every((r) => r.t !== 'CANVAS' && !r.e.includes('attack') && !r.held), H1);
      await page.keyboard.press('Escape'); await sleep(200); await page.evaluate(() => { const g = __g; if (g.paused) document.querySelector('#pause [data-a=resume]')?.click(); });
    } else ok('mouse: a HUD button to click', false);
    await page.evaluate(async () => { const K = await import('/js/keys.js'); K.keys.place('skill0', 'Mouse0', { only: false }); });
    await page.mouse.click(box.x, box.y);
    const L2 = await page.evaluate(() => window.__rec[window.__rec.length - 1]);
    ok('mouse: the left button bound to a skill place fires that place and not the strike', L2?.t === 'CANVAS' && L2.e.includes('skill0') && !L2.e.includes('attack') && !L2.held, L2);
    // the keys window: the mouse drawn, an action put on a button by clicking it, and by pressing the real right button
    const KW = await page.evaluate(async () => {
      const K = await import('/js/keys.js'), KB = await import('/js/keyboard.js'); K.keys.reset();
      const w = KB.openKeyboard(document.getElementById('ui'), { tray: () => K.keys.unbound(['attack', 'block', 'skill0']) });
      const caps = K.MOUSE_CODES.map((c) => w.el.querySelector(`.kc[data-code="${c}"]`));
      const out = { drawn: caps.every(Boolean), m0: caps[0]?.querySelector('.lg')?.textContent, dir: w.el.querySelector('.kbd')?.getAttribute('dir') };
      const fit = () => { const b = w.el.querySelector('.kbd').getBoundingClientRect(); return caps.every((c) => { const r = c.getBoundingClientRect(); return r.right <= b.right + 1 && r.left >= b.left - 1 && r.width > 10; }); };
      out.fit = fit();
      const cap = (c) => w.el.querySelector(`.kc[data-code="${c}"]`); // (each pick redraws the board)
      cap('KeyQ').click(); cap('Mouse1').click(); out.clicked = K.keys.actionOf('Mouse1'); // Q's skill0 onto the middle button
      cap('KeyR').click(); cap('KeyA').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 })); out.pressed = K.keys.actionOf('Mouse2'); // R's skill2 onto the real right button
      w.el.querySelector('.kc[data-code="KeyE"]').click(); w.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 4 })); out.side = K.keys.actionOf('Mouse4');
      w.close(true); K.keys.reset(); return out;
    });
    ok('keys window: the mouse is drawn (five buttons, inside the board, left to right)', KW.drawn && KW.fit && KW.m0 === 'LMB' && KW.dir === 'ltr', KW);
    ok('keys window: an action goes on a mouse button by clicking the drawn button', KW.clicked === 'skill0', KW);
    ok('keys window: with an action lifted, pressing the real right / side button puts it there', KW.pressed === 'skill2' && KW.side === 'skill1', KW);
    // Hebrew: the board stays left to right
    const he = await page.evaluate(async () => { const I = await import('/js/i18n.js'), K = await import('/js/keys.js'), KB = await import('/js/keyboard.js'); I.setLang('he'); const w = KB.openKeyboard(document.getElementById('ui'), { tray: () => [] }); const a = w.el.querySelector('.kc[data-code="Mouse0"]').getBoundingClientRect(), b = w.el.querySelector('.kc[data-code="Mouse2"]').getBoundingClientRect(), q = w.el.querySelector('.kc[data-code="KeyQ"]').getBoundingClientRect(); const r = { leftOfRight: a.left < b.left, mouseRightOfKeys: a.left > q.left, dir: document.documentElement.dir, tip: w.el.querySelector('.kc[data-code="Mouse0"]').title }; w.close(true); I.setLang('en'); return r; });
    ok('keys window in Hebrew: not mirrored (the mouse right of the keys, its left button on the left), the names in Hebrew', he.leftOfRight && he.mouseRightOfKeys && he.dir === 'ltr' && /לחצן שמאלי/.test(he.tip), he);
    await page.context().close();
  }

  // ------------------------------------------------------------------------------------------------ online
  for (const v2 of [false, true]) {
    const tag = v2 ? 'online v2' : 'online';
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 39, w: 900, h: 500, label: tag, q: v2 ? '&skillsv2=1&sv2cls=wizard' : '' }); errs.push(errors);
    await quiet(page); await freshServer(page, { level: 39 }); await page.addScriptTag({ content: BENCH });
    if (!v2) {
      await walkChecks(page, tag, [
        ['sa_rog_xiphidion@39', null, 'melee', 'dagger'],
        ['sa_arc_shepherd_bow@39', 'sa_arc_bronze_arrows@40', 'ranged', 'bow'],
        ['sa_arc_shepherd_bow@39', null, 'melee', 'bow with no arrows'],
        ['sa_mag_laurel_wand@39', null, 'ranged', 'wand'],
        ['sa_mag_torch_staff@39', null, 'melee', 'staff (no basic spell)'],
      ], ATK_WALK_RANGED);
      // the bow's held draw walks too (slowed) until its charge begins
      await page.evaluate(async () => window.__W.wear('sa_arc_shepherd_bow@39', 'sa_arc_bronze_arrows@40'));
      const bh = await page.evaluate(() => { const p = __g.player, W = window.__W; W.clear(); p.cancelAttack(); p.atkCd = 0; for (let i = 0; i < 30; i++) W.step({ move: { x: 1, y: 0 } }); const x0 = p.pos.x; W.step({ move: { x: 1, y: 0 }, attack: true, attackHeld: true }); let n = 0; for (let i = 0; i < 20; i++) { W.step({ move: { x: 1, y: 0 }, attackHeld: true }); n++; } const v = (p.pos.x - x0) / ((n + 1) / 60); for (let i = 0; i < 90; i++) W.step({ move: { x: 1, y: 0 } }); p.cancelAttack(); return { v: +v.toFixed(3), sp: +(p.speed * p.speedK).toFixed(3) }; });
      ok('online: the bow held drawn walks at the slowed pace (no root)', near(bh.v / bh.sp, ATK_WALK_RANGED, .08), bh);
    }
    // the mage: her staff's blow is Hecate's Spark
    const adv = await page.evaluate(async () => { const g = __g, r = await g.jobs.advance('mage'); return { ok: r?.ok, active: g.jobs.active }; });
    ok(`${tag}: a mage at 39 (the stand-in server)`, adv.ok && adv.active === 'mage', adv);
    await sleep(1500);
    await page.evaluate(async () => window.__W.wear('sa_mag_torch_staff@39'));
    const mg = await page.evaluate(() => { const g = __g, H = g.hero; if (!H.skills.includes('mag_hecate_spark')) H.skills.push('mag_hecate_spark'); g.jobT1.refresh?.(true); H.mp = H.maxMp; let sparks = 0; const T = g.jobT1.T1S, s0 = T.spark; T.spark = (...a) => { const r = s0(...a); if (r) sparks++; return r; }; const on = !!g.basicIsSpell?.(); g.paused = true; const r = window.__W.run(); T.spark = s0; return { on, sparks, ...r, v2: !!g.skillsV2?.wizard }; });
    if (v2) ok('online v2: the wizard pack is installed', mg.v2, mg.v2);
    ok(`${tag} wizard: her basic blow is the spell (g.basicIsSpell) and it flies while she walks`, mg.on && mg.started && mg.sparks >= 1, mg);
    ok(`${tag} wizard: her pace while casting it is x${ATK_WALK_RANGED} of her walk`, near(mg.ratio, ATK_WALK_RANGED, .06), mg);
    ok(`${tag} wizard: her legs keep walking under the cast`, mg.legs >= mg.frames * .9 && mg.planted === 0, mg);
    // the left button online too
    const lm = await page.evaluate(async () => { const { input } = await import('/js/input.js'); __g.paused = false; let got = null; const f = () => { got = [...input.edges]; }; window.addEventListener('mousedown', f); const cv = document.querySelector('canvas'), r = cv.getBoundingClientRect(); cv.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height * .6 })); window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 })); window.removeEventListener('mousedown', f); return got; });
    ok(`${tag}: the left button on the game fires the strike`, lm?.includes('attack'), lm);
    await page.context().close();
  }
  ok('no page errors (campaign, online, online v2)', errs.every((e) => e.length === 0), errs.flat().slice(0, 3));
} catch (e) {
  ok('the test ran to the end', false, String(e?.stack || e).slice(0, 500));
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}
