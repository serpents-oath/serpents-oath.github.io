// Round 60 (Roy 09.11: "people's names need to be bigger and more prominent; for proportions see MU Online"): the names over
// the monsters (js/entities.js tagPass, tagFont), over the other players (js/online/overhead.js, style.css .rt-name / .rt-line /
// .rt-guild, entities.js playerFont) and the quest arrow over them (js/mobmarks.js MOBMARK.gap).
//   PORT=9712 node tests/names60_nameplates.mjs [campaign] [online] [hebrew] [hd]     (own static server, one Chromium)
// Checks:
//   pure     the sizes against round 59's (monsters 15 / 16 / 17 px, players 18 / 19 / 20): >= 1.25x at 720 lines, the share
//            of the screen's height ~2.6-3.2% (MU's), clamped 18..30 / 20..32 on tiny and huge windows
//   campaign a pack of boars and an elite wolf: the names are the computed size, bold (800), on the dark name box, in the
//            monsters' colour (the elite's gold), at most 5, no two boxes overlap; a monster of a kill quest: its arrow's point
//            sits over its name's box; the name's height to the body's height on screen (reported)
//   online   a packed crowd of other players (guilds with emblems, a party member, Hebrew names): the name is the computed
//            size, near-white (party green), on the name box; the guild on its own line UNDER the name, in gold; in the crowd
//            no two un-dimmed name boxes lie on each other and my party is never dimmed; Hebrew names read right to left;
//            the layer's frame cost with 24 players; no layout read per frame once measured
//   hebrew   the campaign in Hebrew: the monsters' names are Hebrew and right to left, the same size
//   hd       1920x1080: the sizes from the clamps (30 / 32 px)
//   every run: no page errors. Pictures (SHOTS): names60_*.png
import { serve, browserUp, openGame, shot, ok, tally, ROOT, sleep, SHOTS } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9712);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), br = await browserUp();

// ------------------------------------------------------------------ pure (in the page: entities.js needs a browser)
async function pure(page) {
  const E = await page.evaluate(async () => { const E = await import('/js/entities.js'); return Object.fromEntries([540, 600, 720, 900, 1080, 1440, 2160].map((H) => [H, [E.tagFont(H), E.playerFont(H)]])); }).catch(() => null);
  const old = { mob: (H) => 15 + Math.round(Math.max(0, Math.min(2, (H - 720) / 180))), pl: (H) => (H >= 1040 ? 20 : H >= 900 ? 19 : 18) };
  if (E) {
    const rows = Object.entries(E).map(([H, [mob, pl]]) => ({ H: +H, mob, mobWas: old.mob(+H), pl, plWas: old.pl(+H) }));
    console.log('  sizes', JSON.stringify(rows));
    const r720 = rows.find((r) => r.H === 720), r1080 = rows.find((r) => r.H === 1080);
    ok('pure: at 720 lines the monsters\' names are >= 1.25x round 59\'s (20 vs 15) and the players\' (23 vs 18)', r720.mob / r720.mobWas >= 1.25 && r720.pl / r720.plWas >= 1.25, r720);
    ok('pure: at 1080 lines 30 / 32 px (was 17 / 20)', r1080.mob === 30 && r1080.pl === 32, r1080);
    ok('pure: between 720 and 1080 lines the name is 2.6-3.2% of the screen\'s height (MU\'s share)', rows.filter((r) => r.H >= 720 && r.H <= 1080).every((r) => r.mob / r.H >= .026 && r.mob / r.H <= .032 && r.pl / r.H >= .028 && r.pl / r.H <= .033), rows);
    ok('pure: clamps (never under 18 / 20 px, never over 30 / 32)', rows.every((r) => r.mob >= 18 && r.mob <= 30 && r.pl >= 20 && r.pl <= 32 && r.mob >= r.mobWas && r.pl >= r.plWas));
    ok('pure: a player\'s name is a step larger than a monster\'s', rows.every((r) => r.pl > r.mob));
  } else ok('pure: entities.js loads', false);
}

// the visible monster tags (not the level numbers) and their boxes
const mobTags = (page) => page.evaluate(() => [...document.querySelectorAll('#nametags span')].filter((s) => s.style.display !== 'none' && s.textContent && !/^\d+$/.test(s.textContent)).map((s) => {
  const r = s.getBoundingClientRect(), cs = getComputedStyle(s);
  return { t: s.textContent, fs: parseFloat(cs.fontSize), wt: +cs.fontWeight, color: cs.color, bg: cs.backgroundColor, rtl: s.matches(':dir(rtl)'), op: +s.style.opacity, l: r.left, r: r.right, top: r.top, b: r.bottom };
}));
const overlap = (a, b, m = 2) => a.l + m < b.r && a.r - m > b.l && a.top + m < b.b && a.b - m > b.top;
// a pack round her, held still; one of them the quarry of a kill quest
const pack = (page, quest) => page.evaluate(async (quest) => {
  const g = __g, P = g.player.pos;
  if (g.spawner) g.spawner.update = () => {};
  for (const e of [...g.enemies]) { e.dead = true; e.rig?.root?.removeFromParent(); e.bar?.removeFromParent(); } g.enemies.length = 0;
  const began = quest ? g.quests.begin('q_boars', 'x') : null;
  const still = (e) => { e.update = ((u) => function () { this.state = 'idle'; return u.call(this, 0); })(e.update); return e; };
  const mk = (t, dx, dz, o = {}) => still(g.spawnEnemy(t, P.x + dx, P.z + dz, { level: 4, spawnFx: false, ...o }));
  const L = [mk('boar', 4, -4), mk('boar', 5.2, -4.6), mk('boar', 6, -3.2), mk('boar', 3.5, -6), mk('wolf', -4.5, -4, { elite: true }), mk('wolf', -6, -2.5), mk('boar', -3, -7.5)];
  for (const e of L) { e.hp = e.maxHp * .7; e.updateBar?.(); }
  await new Promise((r) => setTimeout(r, 1500));
  return { n: L.length, began, act: Object.keys(g.quests.act || {}) };
}, quest);
const frames = (page, n = 4) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// the body's height on screen vs the names' height (for the report: "proportions")
const proportions = (page) => page.evaluate(async () => {
  const g = __g, THREE = await import('/js/three.module.min.js'), cam = g.R.camera, v = new THREE.Vector3();
  const sy = (x, y, z) => { v.set(x, y, z).project(cam); return (-v.y * .5 + .5) * innerHeight; };
  const P = g.player.pos, hero = sy(P.x, P.y, P.z) - sy(P.x, P.y + 1.8, P.z); // (her body, 1.8 m, without the weapon)
  return { heroPx: +hero.toFixed(1), H: innerHeight };
});

// (the campaign at chapter 1, as tests/mob_marks.mjs: openGame's story=ch2 comes first in its query)
async function openAt(q, w, h, label) {
  const ctx = await br.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', label, String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  return { page, ctx, errors };
}
async function campaign(lang, w, h, label) {
  const { page, ctx, errors } = await openAt(`lang=${lang}&god=1&place=elaia&hour=15&lvl=6&story=ch1&done=c1_card`, w, h, label);
  await sleep(5000); // (the town's title card on arrival: gone before the pictures)
  if (label === 'campaign-720') await pure(page);
  console.log('  pack', JSON.stringify(await pack(page, true))); await sleep(800);
  const E = await page.evaluate(async () => { const E = await import('/js/entities.js'); return { fs: E.tagFont(innerHeight), col: E.TAG_COLOR }; });
  await frames(page);
  const T = await mobTags(page), pr = await proportions(page);
  console.log(`  ${label}: ${T.length} names`, JSON.stringify(T.map((x) => [x.t, x.fs, Math.round(x.b - x.top), x.color])), 'hero', pr.heroPx, 'px');
  ok(`${label}: names show (1..5) at the computed size ${E.fs}px, heavy`, T.length >= 1 && T.length <= 5 && T.every((x) => x.fs === E.fs && x.wt >= 700), T);
  ok(`${label}: each name sits on a dark see-through name box`, T.every((x) => /rgba\(14, 9, 6, 0\.6\)/.test(x.bg)), T.map((x) => x.bg));
  const rgb = (hex) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
  ok(`${label}: monsters in their colour, the elite in gold`, T.every((x) => x.color === rgb(E.col.mob) || x.color === rgb(E.col.elite)) && T.some((x) => x.color === rgb(E.col.elite)) && T.some((x) => x.color === rgb(E.col.mob)), T.map((x) => [x.t, x.color]));
  ok(`${label}: no two name boxes overlap`, T.every((a, i) => T.every((b, j) => i >= j || !overlap(a, b))));
  const boxH = Math.max(...T.map((x) => x.b - x.top));
  ok(`${label}: the name box is 3-5% of the screen's height (${boxH.toFixed(1)} px of ${pr.H}); the name ${(E.fs / pr.heroPx * 100).toFixed(0)}% of her 1.8 m body (${pr.heroPx} px)`, boxH / pr.H >= .03 && boxH / pr.H <= .05, { boxH, pr });
  if (lang === 'he') ok(`${label}: the names are Hebrew and read right to left`, T.every((x) => /[֐-׿]/.test(x.t) && x.rtl), T.map((x) => [x.t, x.rtl]));
  // the quest arrow over its boar: its point above the boar's name box
  const arrow = await page.evaluate(async () => {
    const g = __g, M = await import('/js/mobmarks.js'), E = await import('/js/entities.js'), THREE = await import('/js/three.module.min.js');
    const st = M.mobMarkState(); if (!st.marked.length) return { none: true, goals: st.goals.length, act: Object.keys(g.quests.act || {}), story: g.story?.id };
    const v = new THREE.Vector3(), cam = g.R.camera, out = [];
    for (const e of st.marked) {
      v.set(e.pos.x, M.markY(e, E.PLATE ? E.PLATE.lift + E.PLATE.sy / 2 : .62), e.pos.z).project(cam);
      out.push({ x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight });
    }
    return out;
  });
  if (arrow?.none) console.log('  no marks', JSON.stringify(arrow));
  const T2 = await mobTags(page), boars = T2.filter((x) => x.color === rgb(E.col.mob) && /Boar|חזיר/.test(x.t));
  // each arrow that has a name box right under it (same column): its point at or above the box's top
  const pairs = (Array.isArray(arrow) ? arrow : []).map((a) => [a, boars.find((b) => a.x > b.l && a.x < b.r && a.y < b.b + 4 && a.y > b.top - 60)]).filter((p) => p[1]);
  ok(`${label}: a quest monster's arrow points down on its name box, not into it (${pairs.length} pairs)`, pairs.length >= 1 && pairs.every(([a, b]) => a.y <= b.top + 3), pairs.map(([a, b]) => [Math.round(a.y), Math.round(b.top)]));
  await shot(page, `names60_monsters_${label}.png`);
  ok(`${label}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

async function online(lang, w, h, label) {
  const { page, ctx, errors } = await openGame(br, PORT, { mode: 'online', lvl: 30, lang, w, h, q: '&god=1&hour=15', label });
  await sleep(5000); // (the town's title card on arrival: gone before the pictures)
  await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; });
  // a packed crowd: 24 players in a tight ring round her, some in guilds (one with an emblem), one in my party, Hebrew names
  const setup = await page.evaluate(async () => {
    const g = __g, C = await import('/tools/crowd-probe.js'), { rt } = await import('/js/online/realtime.js');
    await C.crowd(g, 24, { radius: 7, moving: false, gear: false });
    const names = ['Atalanta', 'אטלנטה', 'Kastor', 'פוליקס', 'Theseus', 'Ariadne', 'הרקלס', 'Medea'];
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const c2 = cv.getContext('2d'); c2.fillStyle = '#c8323c'; c2.fillRect(0, 0, 16, 16); c2.fillStyle = '#ffd56a'; c2.fillRect(4, 4, 8, 8);
    const emb = cv.toDataURL('image/png');
    for (let i = 0; i < 24; i++) {
      const id = 'crowd-' + i, guild = i % 3 === 0 ? (i % 2 ? 'בני הנחש' : 'Argonauts') : null; rt._test.add({ character_id: id, name: names[i % names.length] + (i >= names.length ? ' ' + i : ''), guild_name: guild, guild_emblem: i % 6 === 0 ? emb : null }); // (as the server gives them: rt_guilds)
      if (i === 5) rt.setOverhead(id, { hpBar: true }); // (my party member: the social layer's flag)
    }
    await new Promise((r) => setTimeout(r, 3500));
    const E = await import('/js/entities.js');
    return { n: rt.players().size, fs: E.playerFont(innerHeight) };
  });
  const R = await page.evaluate(() => [...document.querySelectorAll('#rt-over .rt-tag:not([hidden])')].map((el) => {
    const line = el.querySelector('.rt-line'), nm = el.querySelector('.rt-name'), gd = el.querySelector('.rt-guild'), cs = getComputedStyle(nm), lr = line.getBoundingClientRect(), nr = nm.getBoundingClientRect(), gr = gd.getBoundingClientRect();
    return { id: el.dataset.id, t: nm.textContent, fs: parseFloat(cs.fontSize), wt: +cs.fontWeight, color: cs.color, bg: getComputedStyle(line).backgroundColor, rtl: nm.matches(':dir(rtl)'), party: el.classList.contains('party'), dim: el.classList.contains('dim'), me: el.classList.contains('me'),
      guild: gd.hidden ? null : { t: gd.textContent, top: gr.top, color: getComputedStyle(gd).color, fs: parseFloat(getComputedStyle(gd).fontSize) }, nb: nr.bottom, l: lr.left, r: lr.right, top: lr.top, b: lr.bottom, w: lr.width };
  }).filter((x) => x.w > 0));
  const P = R.filter((x) => !x.me);
  if (P.length < 8) console.log('  debug', JSON.stringify(await page.evaluate(() => { const L = document.querySelectorAll('#rt-over'), t = document.querySelectorAll('.rt-tag'); const e = t[1]; return { layers: L.length, tags: t.length, hidden: [...t].filter((x) => x.hidden).length, e: e && { cls: e.className, html: e.outerHTML.slice(0, 300), w: e.querySelector('.rt-line').getBoundingClientRect().width, disp: getComputedStyle(e.querySelector('.rt-line')).display } }; })));
  console.log(`  ${label}: ${P.length} names shown of ${setup.n}, ${P.filter((x) => x.dim).length} dimmed`);
  ok(`${label}: the players' names show at the computed size ${setup.fs}px, heavy (800)`, P.length >= 8 && P.every((x) => x.fs === setup.fs && x.wt >= 800), P.slice(0, 3));
  ok(`${label}: near-white names (my party member green) on the dark name box`, P.every((x) => (x.party ? x.color === 'rgb(185, 240, 168)' : x.color === 'rgb(255, 253, 246)') && /rgba\(14, 9, 6, 0\.6\)/.test(x.bg)), P.map((x) => [x.t, x.color, x.bg]).slice(0, 4));
  const G = P.filter((x) => x.guild);
  ok(`${label}: the guild on its own gold line under the name (${G.length})`, G.length >= 4 && G.every((x) => x.guild.top >= x.nb - 2 && x.guild.color === 'rgb(255, 213, 106)' && x.guild.fs >= 13), G.slice(0, 2));
  const live = P.filter((x) => !x.dim);
  const clash = []; live.forEach((a, i) => live.forEach((b, j) => { if (i < j && overlap(a, b, 5)) clash.push([a.t, b.t, [a.l, a.top, a.r, a.b].map(Math.round), [b.l, b.top, b.r, b.b].map(Math.round)]); }));
  ok(`${label}: in the crowd no two un-dimmed name boxes lie on each other (${live.length} un-dimmed)`, !clash.length, clash);
  ok(`${label}: some names in the packed crowd are dimmed (declutter works), my party member never`, P.some((x) => x.dim) && P.filter((x) => x.party).every((x) => !x.dim), P.filter((x) => x.party));
  const he = P.filter((x) => /[֐-׿]/.test(x.t));
  ok(`${label}: Hebrew names read right to left, Latin ones left to right`, he.length >= 3 && he.every((x) => x.rtl) && P.filter((x) => /^[A-Za-z]/.test(x.t)).every((x) => !x.rtl), he.map((x) => x.t));
  // the cost: the layer's update with 24 players, and no layout read per frame once measured (offsetWidth counted)
  const cost = await page.evaluate(async () => {
    let reads = 0; const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { reads++; return d.get.call(this); } });
    await new Promise((r) => setTimeout(r, 1500)); // (~frames at headless speed)
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', d);
    return { reads };
  });
  ok(`${label}: no per-frame layout reads for the name boxes once measured (${cost.reads} in 1.5 s)`, cost.reads <= 2, cost);
  await shot(page, `names60_crowd_${label}.png`);
  // the monsters beside the players: a pack at the town's edge (same screen)
  await pack(page, false); await sleep(600); await frames(page);
  // the monsters' names among the players': a monster's name on a NEARER player's name box is dimmed (g.nameBoxes)
  const mix = await page.evaluate(() => {
    const B = __g.nameBoxes || [], out = { mobs: 0, dimmed: 0, bad: [] };
    for (const s of document.querySelectorAll('#nametags span')) {
      if (s.style.display === 'none' || !s.textContent || /^\d+$/.test(s.textContent)) continue;
      out.mobs++; const r = s.getBoundingClientRect(), op = +s.style.opacity;
      const hit = B.find((b) => b[4] < s._d && r.left < b[2] && r.right > b[0] && r.top < b[3] && r.bottom > b[1]);
      if (hit && op > .35) out.bad.push([s.textContent, op]); if (hit && op <= .35) out.dimmed++;
    }
    return out;
  });
  ok(`${label}: a monster's name on a nearer player's name is dimmed (${mix.mobs} monster names, ${mix.dimmed} dimmed)`, mix.mobs >= 1 && !mix.bad.length, mix);
  await shot(page, `names60_crowd_monsters_${label}.png`);
  ok(`${label}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}

if (want('campaign')) await campaign('en', 1280, 720, 'campaign-720');
if (want('hebrew')) await campaign('he', 1280, 720, 'campaign-he-720');
if (want('online')) await online('en', 1280, 720, 'online-720');
if (want('hd')) { await campaign('en', 1920, 1080, 'campaign-1080'); await online('he', 1920, 1080, 'online-he-1080'); }
console.log('shots in', SHOTS);
await br.close(); srv.close();
const t = tally(); console.log(`\nNAMES60: ${t.pass} pass, ${t.fail} fail`); process.exit(t.fail ? 1 : 0);
