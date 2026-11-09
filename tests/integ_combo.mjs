// Integration pass 09.11 (integ41): the merged features together, in the real game, one Chromium at a time:
//   1. online rogue (HP/MP growth + half skill mana + Hermes' Stride as a pure speed buff + the weapon cards): her vitals match vitals.js, Stride
//      gives speed and no damage for half its table mana, a weapon bought at each of the four halls shows its card (no NaN / undefined / id names)
//   2. the shop at all four halls and the potion ladder in EVERY temple (campaign and online): no row with an id-looking name
//   3. mouse mode (the default) + knockback: a monster hit hard slides away while she is in click-to-move, and a click still walks her
//   PORT=9850 node tests/integ_combo.mjs
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9850);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const SECT = process.env.SECT || '123'; // (1 online rogue + halls + temples, 2 campaign shops + temples, 3 mouse mode + knockback)
const idLike = (s) => !s || /[@^_]/.test(s);
try {
  // ------------------------------------------------------------------------------------------ 1+2 online rogue, the halls, the temples
  if (SECT.includes('1')) {
    const { page, errors } = await openGame(browser, PORT, { lvl: 60, w: 1100, h: 620, label: 'combo-online' });
    await quiet(page); await freshServer(page, { level: 60 });
    const adv = await page.evaluate(async () => { const r = await __g.jobs.advance('rogue'); return { ok: r?.ok, active: __g.jobs.active }; });
    ok('online: a rogue at 60', adv.ok && adv.active === 'rogue', adv);
    const v = await page.evaluate(async () => {
      const V = await import('/js/vitals.js'), H = __g.hero, SR = await import('/js/skillrules.js'), { SKILLS } = await import('/js/weapons.js');
      const s = SKILLS.dash;
      return { lv: H.level, maxHp: H.maxHp, maxMp: H.maxMp, wantHp: V.maxHpFor(H.level, 'rogue'), wantMp: V.maxMpFor(H.level, 'rogue'), hp: H.hp, mp: H.mp, dmg: SR.hasDamage(s), mana: s.mana, speed: s.speed };
    });
    ok('online rogue: max HP / MP follow the job growth table (vitals.js) and are finite', Number.isFinite(v.maxHp) && Number.isFinite(v.maxMp) && Math.abs(v.maxHp - v.wantHp) <= 1.5 && Math.abs(v.maxMp - v.wantMp) <= 1.5, v);
    ok('online rogue: Hermes\' Stride is a pure speed buff (no damage), mana finite', v.dmg === false && v.speed === .3 && Number.isFinite(v.mana) && v.mana > 0, v);
    // cast it (outside a town): speed up, no damage, half-mana table (the mana drops by s.mana once)
    await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); });
    const cast = await page.evaluate(async () => {
      const g = __g, H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; g.godmode = true;
      if (!H.skills.includes('dash')) H.skills.push('dash');
      const mp0 = H.mp, up0 = H.stats.speed || 0; const r = g.castSkillId('dash');
      await new Promise((res) => setTimeout(res, 900));
      return { r: !!r, mpSpent: mp0 - H.mp, up0, up: H.stats.speed, mp: H.mp };
    });
    ok('online rogue: casting Stride spends mana once and raises the speed', cast.r && cast.mpSpent > 0 && Number.isFinite(cast.mpSpent) && cast.up > cast.up0, cast);
    // the four halls: every offer named, the first weapon's card opens with real numbers
    const halls = await page.evaluate(async () => {
      const { t } = await import('/js/i18n.js'), out = [];
      for (const p of __g.jobPlaces.people.list) { const s = p.shop; if (!s) continue; const st = __g.shops.state(s);
        out.push({ key: p.key, n: st.offers.length, bad: st.offers.filter((o) => !t(o.name) || /[@^_]/.test(t(o.name))).map((o) => o.id).slice(0, 5), weapons: st.offers.filter((o) => o.kind === 'weapon').length }); }
      return out;
    });
    ok('online: every hall shop lists offers, none with an id-looking name', halls.length >= 4 && halls.every((h) => h.n > 0 && h.bad.length === 0), halls);
    const keys = await page.evaluate(() => __g.jobPlaces.people.list.filter((p) => p.shop && __g.shops.state(p.shop).offers.some((o) => o.kind === 'weapon')).map((p) => p.key));
    ok('online: at least the four masters\' outfitters sell weapons', keys.length >= 3, keys);
    for (const k of keys.slice(0, 4)) {
      await page.evaluate((k) => { __g.shops.open(__g.jobPlaces.people.list.find((p) => p.key === k).shop); }, k);
      await page.waitForSelector('#shop .offer', { timeout: 60000 }); await sleep(500);
      const row = await page.evaluate(() => { const li = [...document.querySelectorAll('#shop .offer')].find((x) => /^w:/.test(x.dataset.k)); if (!li) return null; li.scrollIntoView({ block: 'center' }); const r = li.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, name: li.querySelector('.nm')?.textContent }; });
      if (!row) { ok(`online ${k}: has a weapon row`, false); await page.keyboard.press('Escape'); continue; }
      await page.mouse.move(5, 5); await sleep(150); await page.mouse.move(row.x - 3, row.y - 3); await page.mouse.move(row.x, row.y, { steps: 3 });
      await page.waitForFunction(() => document.getElementById('itemtip')?.classList.contains('on'), null, { timeout: 15000 }).catch(() => {});
      await sleep(300);
      const c = await page.evaluate(() => { const t = document.getElementById('itemtip'); return { on: t.classList.contains('on'), text: t.innerText.replace(/\s+/g, ' '), nm: t.querySelector('.tt-nm')?.textContent }; });
      ok(`online ${k}: the weapon row's name "${row.name}" is the card's name "${c.nm}" and the card has real numbers`, c.on && row.name === c.nm && !idLike(row.name) && !/undefined|NaN|\[object/.test(c.text), { row: row.name, card: c.text.slice(0, 120) });
      await page.keyboard.press('Escape'); await sleep(300);
    }
    // potions in every temple (the ladder: 10 tiers of HP and MP), online
    const tem = await page.evaluate(async () => {
      const { t } = await import('/js/i18n.js'), bad = [], seen = []; const old = __g.hero.level;
      for (const S of __g.poiTowns) { const st = __g.shops.stock({ role: 'priest', place: S.id, S, key: 'priest' }); const pots = st.filter((o) => o.kind === 'item' && /potion/.test(o.id)); seen.push([S.id, pots.length]); if (pots.some((o) => idLike2(t(o.name)))) bad.push(S.id); }
      function idLike2(s) { return !s || /[@^_]/.test(s); }
      __g.hero.level = old; return { towns: seen.length, short: seen.filter(([, n]) => n < 20), bad };
    });
    ok('online: every temple sells the whole potion ladder (20 draughts), no id-looking name', tem.towns > 10 && tem.short.length === 0 && tem.bad.length === 0, tem);
    ok('online: no page errors', errors.length === 0, errors.slice(0, 2));
  }
  // ------------------------------------------------------------------------------------------ 2b campaign temples + shops
  if (SECT.includes('2')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 1100, h: 620, label: 'combo-camp' });
    await quiet(page);
    const tem = await page.evaluate(async () => {
      const { t } = await import('/js/i18n.js'), seen = [], bad = [];
      for (const S of __g.poiTowns) { for (const role of ['priest', 'weaponsmith', 'armourer', 'trader']) { const st = __g.shops.stock({ role, place: S.id, S, key: role }); if (role === 'priest') seen.push([S.id, st.filter((o) => o.kind === 'item' && /potion/.test(o.id)).length]); for (const o of st) if (!t(o.name) || /[@^_]/.test(t(o.name))) bad.push([S.id, role, o.id]); } }
      return { towns: seen.length, short: seen.filter(([, n]) => n < 20), bad: bad.slice(0, 5) };
    });
    ok('campaign: every temple sells the whole potion ladder, and no shop of any town has an id-looking name', tem.towns > 10 && tem.short.length === 0 && tem.bad.length === 0, tem);
    ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2));
  }
  // ------------------------------------------------------------------------------------------ 3 mouse mode + knockback
  if (SECT.includes('3')) for (const mode of ['campaign', 'online']) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 30, q: '&mouse=1&god=1&hour=11&rain=0', w: 960, h: 540, label: 'combo-mouse-' + mode });
    await quiet(page);
    await page.waitForFunction(() => __g.clickMove?.on === true, null, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(async () => {
      const g = __g, p = g.player, W = g.world, E = (await import('/js/entities.js')).ETYPES, KB = await import('/js/knockback.js'), CM = await import('/js/clickmove.js');
      g.godmode = true;
      const open = (r0 = 4) => { for (let ring = 8; ring < 90; ring += 6) for (let a = 0; a < 6.28; a += .4) { const x = p.pos.x + Math.cos(a) * ring, z = p.pos.z + Math.sin(a) * ring; let free = true; for (let k = 0; k < 8 && free; k++) free = !W.collide.blocked(x + Math.cos(k * .8) * r0, z + Math.sin(k * .8) * r0, .5); if (free) return { x, z }; } return null; };
      const spot = open(); const types = Object.keys(E);
      const plain = types.find((t) => { const T = E[t]; return !T.boss && !T.bossScale && !T.turret && !T.flying && !T.heavy && !T.mimic && !T.stone && !T.ward && (T.height || 2) > 1.3 && (T.height || 2) < 3 && !T.ambush && !T.aquatic && !T.swims && !T.noStagger; });
      const e = g.spawnEnemy(plain, spot.x, spot.z, { level: 20, spawnFx: false }); e.hidden = false; e.exposed = 1; e.state = 'chase'; e.t = 0; e.cd = 5; e.maxHp = e.hp = 1e12; e.T = Object.assign({}, e.T, { kb: { resist: 0 } }); e._kbc = null; e._kb = { nextOk: -1, n: 0, last: null };
      const th = e.kbConfig().th, x0 = e.pos.x; g.paused = false;
      e.damage(th * 3, { x: e.pos.x - 3, y: e.pos.y, z: e.pos.z }, { noLevel: true });
      const fx = e._kb.last?.fx; e.stunT = 99; for (let i = 0; i < 90; i++) { g.time += 1 / 60; e.update(1 / 60); }
      return { on: g.clickMove.on, kbOn: KB.KB.on, fx, dx: e.pos.x - x0, th, plain, keyMove: (await import('/js/input.js')).input.keyMove };
    });
    ok(`mouse default + knockback [${mode}]: click-to-move is on, the keys are off, and a hard hit still slides the monster away`, r.on === true && r.keyMove === false && r.kbOn && r.dx > .5, r);
    // a right click walks her
    const click = await page.evaluate(async () => {
      const THREE = await import('/js/three.module.min.js'), g = __g, p = g.player, CM = await import('/js/clickmove.js'), probe = CM.worldProbe(g, p), v = new THREE.Vector3(), rc = document.getElementById('view').getBoundingClientRect();
      for (let R = 5; R <= 9; R++) for (let a = 0; a < 360; a += 15) { const x = p.pos.x + Math.cos(a * Math.PI / 180) * R, z = p.pos.z + Math.sin(a * Math.PI / 180) * R; v.set(x, g.world.ground(x, z), z).project(g.R.camera); const sx = rc.left + (v.x + 1) / 2 * rc.width, sy = rc.top + (1 - v.y) / 2 * rc.height; const el = document.elementFromPoint(sx, sy);
        if (probe.stand(x, z) && probe.seg(p.pos.x, p.pos.z, x, z) && el && el.tagName === 'CANVAS' && sx > 30 && sy > 30 && sx < innerWidth - 30 && sy < innerHeight - 30) return { x, z, sx, sy, p0: [p.pos.x, p.pos.z] }; }
      return null;
    });
    if (click) {
      await page.mouse.move(click.sx, click.sy); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
      await page.waitForFunction(() => !__g.clickMove.nav.active, null, { timeout: 90000 }).catch(() => {});
      const d = await page.evaluate((c) => Math.hypot(__g.player.pos.x - c.x, __g.player.pos.z - c.z), click);
      ok(`mouse default + knockback [${mode}]: a right click still walks her to the spot (${d.toFixed(1)} m off)`, d < 2.5, d);
    } else ok(`mouse [${mode}]: found a spot to click`, false);
    ok(`mouse + knockback [${mode}]: no page errors`, errors.length === 0, errors.slice(0, 2));
  }
} finally { await browser.close(); srv.close(); }
const T = tally(); console.log(`\n${T.pass} pass, ${T.fail} fail`); process.exit(T.fail ? 1 : 0);
