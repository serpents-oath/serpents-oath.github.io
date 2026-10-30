// BETA ONLINE, the character creator's looks (Roy 29.10, js/online/creator.js, appearance.js, heroes.js, models.js setDress):
//   1. "the appearance window: much smaller, or at least much narrower": the window is narrow (404 px, was 600) and not as
//      tall as the screen; every row fits on its line, nothing runs out of it (English, Hebrew, Spanish)
//   2. "every time something is changed, the model's animation restarts: it must be static and stable": a change of outfit,
//      eyes, eye colour, skin, hair colour or weapon goes on the same rig, in the same moment of the idle (its clock, its
//      act, the pose, the turn untouched); a new body or hairstyle is a new rig that takes over the pose and the idle; in the
//      live loop the idle's clock keeps running across a change
//   3. "no Dress / Battle dress: three simple outfits, the white dress, light-brown leather, dark cloth" (a man the same):
//      three per body, each drawn (the white brightest, the dark darkest), no battle dress among them; an older look with
//      the battle dress / kit wears the dark cloth
//   4. "skin tone: exactly 4, the first Pale, the last Dark"
//   5. "eye type (3 kinds) and eye colour (3 colours)": each on the rig's eyes; sent to the server with the look
// No server needed: the sanctuary is opened with a stand-in client, as tests/creator_idle.mjs does.
//   PORT=9834 node tests/creator_looks.mjs
// Prints one line per check and "CREATOR LOOKS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9834);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function openCreator({ lang = 'en', q = '', live = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=${lang}&hour=10${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
  await page.evaluate(async () => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    window.__calls = [];
    const rpc = async (fn, a) => { __calls.push([fn, JSON.parse(JSON.stringify(a || {}))]); if (fn === 'create_character') return { id: 'c-new', slot: 0, name: a.p_name, appearance: a.p_appearance, level: 1 }; return 'AVAILABLE'; };
    window.__san = S.openSanctuary(ui, { client: { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc, signOut: async () => {} }, hour: 10 });
  });
  await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 60000 });
  for (let i = 0; i < 3 && !(await page.$('#title .cpanel')); i++) { await page.click('#title .splace[data-slot="0"]'); await page.waitForTimeout(300); }
  await page.waitForSelector('#title .cpanel', { timeout: 15000 });
  if (!live) await page.evaluate(() => { document.querySelector('#title .creator').__st.hold = true; });
  return { ctx, page, errors };
}
const pick = (page, row, v) => page.click(`#title .chip[data-row=${row}][data-v=${v}]`);
const step = (page, dt, n = 1) => page.evaluate(([dt, n]) => { const b = document.querySelector('#title .creator'); for (let i = 0; i < n; i++) b.__step(dt); }, [dt, n]);
// the hero now: which rig (a mark put on it), the idle, the pose (bones' turns, the hand in rig space), the turn, the feet
const now = (page) => page.evaluate(async () => {
  const THREE = await import('/js/three.module.min.js');
  const b = document.querySelector('#title .creator'), r = b.__rig(); r.root.updateWorldMatrix(true, true);
  r.__mark ||= Math.random().toString(36).slice(2);
  const q = (o) => o.quaternion.toArray().map((v) => +v.toFixed(6));
  const h = r.root.worldToLocal(new THREE.Vector3().setFromMatrixPosition(r.handR.matrixWorld));
  return { mark: r.__mark, idle: b.__idle(), t: b.__idle().t, head: q(r.head), torso: q(r.torso), armR: q(r.armR), hand: [h.x, h.y, h.z].map((v) => +v.toFixed(5)), yaw: +r.root.rotation.y.toFixed(5), stYaw: +b.__st.yaw.toFixed(5), feet: r.root.position.toArray(), how: { ...b.__how }, dress: r.dressKind, a: { ...b.__st.a } };
});
const same = (a, b, eps = 1e-5) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);
// the preview's mean colour over the hero's skirt (its lower half, the drawn pixels only)
const skirt = (page) => page.evaluate(() => {
  const c = document.querySelector('#title .cprev'), x = c.getContext('2d'), d = x.getImageData(0, Math.round(c.height * .52), c.width, Math.round(c.height * .3)).data;
  let n = 0, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
  const m = s.map((v) => v / Math.max(1, n)); return { lum: +(.299 * m[0] + .587 * m[1] + .114 * m[2]).toFixed(1), rgb: m.map(Math.round), n };
});

// ======================================================== 1. the window, 4. the skins, 5. the eye rows (three languages)
const NAMES = { en: { pale: 'Pale', dark: 'Dark' }, he: { pale: 'חיוור', dark: 'כהה' }, es: { pale: 'Pálida', dark: 'Oscura' } };
for (const lang of ['en', 'he', 'es']) {
  const { ctx, page, errors } = await openCreator({ lang });
  const v = await page.evaluate(() => {
    const P = document.querySelector('#title .cpanel'), pr = P.getBoundingClientRect();
    const rows = [...P.querySelectorAll('.crow')].map((r) => ({ k: r.dataset.row, v: [...r.querySelectorAll('.chip')].map((c) => c.dataset.v), names: [...r.querySelectorAll('.chip')].map((c) => c.getAttribute('aria-label') || c.textContent.trim()), fits: r.scrollWidth <= r.clientWidth + 1, h: r.getBoundingClientRect().height }));
    const inside = [...P.querySelectorAll('button, input, .chip')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= pr.left - .5 && b.right <= pr.right + .5; });
    const body = P.querySelector('.cbody');
    return { w: pr.width, h: pr.height, right: 1280 - pr.right, rows, inside, hscroll: body.scrollWidth > body.clientWidth + 1, text: P.textContent };
  });
  ok(`1. ${lang}: the window is narrow (at most 420 px wide, was 600) and shorter than the screen`, v.w <= 420 && v.h < 720 - 60, { w: v.w, h: v.h });
  ok(`1. ${lang}: every row fits on its line (no row taller than two lines of chips), no button or chip out of the window`, v.rows.every((r) => r.fits && r.h < 80) && v.inside && !v.hscroll, v.rows.map((r) => [r.k, r.fits, Math.round(r.h)]));
  ok(`1. ${lang}: the rows in order, the eyes and their colour among them`, v.rows.map((r) => r.k).join() === 'body,hair,hair_color,skin,eyes,eye_color,outfit,weapon', v.rows.map((r) => r.k));
  const sk = v.rows.find((r) => r.k === 'skin'), ey = v.rows.find((r) => r.k === 'eyes'), ec = v.rows.find((r) => r.k === 'eye_color'), of = v.rows.find((r) => r.k === 'outfit');
  ok(`4. ${lang}: exactly four skin tones, "${NAMES[lang].pale}" first and "${NAMES[lang].dark}" last`, sk.v.join() === 'skin_2,skin_1,skin_4,skin_3' && sk.names[0] === NAMES[lang].pale && sk.names[3] === NAMES[lang].dark && new Set(sk.names).size === 4, sk.names);
  ok(`5. ${lang}: three eye types and three eye colours, each named`, ey.v.join() === 'round,almond,narrow' && ec.v.join() === 'brown,blue,green' && new Set([...ey.names, ...ec.names]).size === 6 && [...ey.names, ...ec.names].every((n) => n && !/^(round|almond|narrow|iris_)/.test(n) || lang === 'en'), [ey.names, ec.names]);
  ok(`3. ${lang}: three outfits, no battle dress`, of.v.join() === 'f_white_dress,f_leather_dress,f_dark_dress' && !/battle|קרב|batalla/i.test(v.text), of.names);
  await pick(page, 'body', 'm'); await page.waitForTimeout(150);
  const m = await page.evaluate(() => [...document.querySelectorAll('#title .crow[data-row=outfit] .chip')].map((c) => c.dataset.v).join());
  ok(`3. ${lang}: a man has his three, the same idea`, m === 'm_white_chiton,m_leather_chiton,m_dark_chiton', m);
  ok(`${lang}: no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ======================================================== 2. no restart: stepped by hand, mid-act
{
  const { ctx, page, errors } = await openCreator({ q: '&cidle=examine,look' });
  await page.evaluate(() => { const b = document.querySelector('#title .creator'); b.__st.yaw = b.__st.yawTo = .4; });
  await step(page, .1, 22); // (well into the examine: the weapon up before her)
  let A = await now(page);
  ok('2. setup: the idle is in an act, the hero turned', !!A.idle.act && A.idle.a > .5 && Math.abs(A.yaw - .4) < 1e-4, A.idle);
  const changes = [['outfit', 'f_leather_dress'], ['outfit', 'f_dark_dress'], ['eyes', 'almond'], ['eye_color', 'green'], ['skin', 'skin_4'], ['hair_color', 'auburn'], ['skin', 'skin_3'], ['eyes', 'narrow'], ['outfit', 'f_white_dress']];
  for (const [row, val] of changes) {
    await pick(page, row, val); await page.waitForTimeout(60);
    const B = await now(page);
    ok(`2. ${row} -> ${val}: the same rig, the idle where it was (act, its moment, the clock), the pose and the turn untouched`,
      B.a[row] === val && B.mark === A.mark && B.idle.act === A.idle.act && B.idle.a === A.idle.a && B.t === A.t && same(B.head, A.head) && same(B.torso, A.torso) && same(B.armR, A.armR) && same(B.hand, A.hand, 1e-4) && B.yaw === A.yaw && B.stYaw === A.stYaw && same(B.feet, A.feet) && B.how.rebuild === 0,
      { A: { ...A, a: undefined }, B: { ...B, a: undefined } });
    A = B;
  }
  ok('2. ... the eyes and the outfit changed on the rig itself, the skin and hair colour by taking the new materials (never rebuilt)', A.how.inPlace >= 6 && A.how.graft >= 3 && A.how.rebuild === 0, A.how);
  // a weapon: the same rig and the same moment; the hands then hold the new one (the act's keys are the weapon's)
  await pick(page, 'weapon', 'axe'); await page.waitForTimeout(60);
  let B = await now(page);
  ok('2. weapon -> axe: the same rig, the idle where it was, the turn untouched', B.mark === A.mark && B.idle.act === A.idle.act && B.idle.a === A.idle.a && B.t === A.t && B.yaw === A.yaw && same(B.head, A.head) && B.how.rebuild === 0, { A: A.idle, B: B.idle });
  // the clock runs on from where it was
  await step(page, .1, 5); const C = await now(page);
  ok('2. stepped on after the changes, the idle\'s clock runs on from where it was (+0.5 s)', Math.abs(C.t - B.t - .5) < 1e-6 && C.mark === B.mark, [B.t, C.t]);
  // a new body or hairstyle: a new rig, which stands in the pose the old one stood in, the idle going on
  for (const [row, val] of [['hair', 'f_bun'], ['body', 'm'], ['hair', 'm_locks']]) {
    A = await now(page);
    await pick(page, row, val); await page.waitForTimeout(60);
    B = await now(page);
    ok(`2. ${row} -> ${val}: a new rig (other parts), taking over the pose (head and chest turned as they were), the idle and the turn going on`,
      B.a[row] === val && B.mark !== A.mark && B.how.rebuild === A.how.rebuild + 1 && B.idle.act === A.idle.act && B.idle.a === A.idle.a && B.t === A.t && same(B.head, A.head, 1e-4) && same(B.torso, A.torso, 1e-4) && B.yaw === A.yaw,
      { A: [A.idle, A.head, A.how], B: [B.idle, B.head, B.how] });
  }
  ok('2. no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ======================================================== 2. the live loop: the clock keeps running across a change
{
  const { ctx, page, errors } = await openCreator({ live: true });
  await page.waitForFunction(() => document.querySelector('#title .creator').__idle().t > 1, null, { timeout: 120000 });
  const A = await now(page);
  const ts = [];
  for (const [row, val] of [['outfit', 'f_dark_dress'], ['skin', 'skin_1'], ['eye_color', 'brown']]) { await pick(page, row, val); ts.push(await page.evaluate(() => document.querySelector('#title .creator').__idle().t)); }
  await page.waitForFunction((t) => document.querySelector('#title .creator').__idle().t > t + .3, ts.at(-1), { timeout: 120000 });
  const B = await now(page);
  ok('2. live: three changes, the idle\'s clock never went back and kept running, the same rig', ts.every((t, i) => t >= (i ? ts[i - 1] : A.t)) && B.t > ts.at(-1) && B.mark === A.mark && B.dress === 'dark', { a: A.t, ts, b: B.t });
  ok('2. live: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

// ======================================================== 3, 4, 5: what each choice puts on the rig; sent with the look
{
  const { ctx, page, errors } = await openCreator({ q: '&cidle=look' });
  const lums = {};
  for (const body of ['f', 'm']) {
    await pick(page, 'body', body); await page.waitForTimeout(60);
    const outs = await page.evaluate(() => [...document.querySelectorAll('#title .crow[data-row=outfit] .chip')].map((c) => c.dataset.v));
    for (const o of outs) {
      await page.evaluate(() => { const b = document.querySelector('#title .creator'); b.__st.yaw = b.__st.yawTo = 0; });
      await pick(page, 'outfit', o); await step(page, .05, 2);
      const r = await page.evaluate(() => { const b = document.querySelector('#title .creator'), r = b.__rig(); return { kind: r.dressKind, home: r.homeParts.every((p) => p.visible), toned: !!r._toned }; });
      lums[o] = { ...(await skirt(page)), ...r };
    }
    const [w, l, d] = outs.map((o) => lums[o]);
    ok(`3. ${body}: white, leather, dark: each worn (the white one's cut), the white brightest, the dark darkest, the leather brown`, w.kind === 'home' && l.kind === 'leather' && d.kind === 'dark' && w.home && l.home && d.home && !w.toned && l.toned && d.toned
      && w.lum > l.lum + 15 && l.lum > d.lum + 15 && l.rgb[0] > l.rgb[2] + 20, outs.map((o) => [o, lums[o]]));
  }
  // the skins: four, on the rig (the face painted from it too)
  await pick(page, 'body', 'f'); await page.waitForTimeout(60);
  const sk = [];
  for (const s of ['skin_2', 'skin_1', 'skin_4', 'skin_3']) {
    await pick(page, 'skin', s); await page.waitForTimeout(40);
    sk.push(await page.evaluate(async () => { const { SKIN_HEX } = await import('/js/online/appearance.js'); const b = document.querySelector('#title .creator'), r = b.__rig(); return { want: SKIN_HEX[b.__st.a.skin], skin: r.s?.skin, face: r.hd?.skin?.[0], skull: r.skull.material.uuid }; }));
  }
  ok('4. each of the four skins on the rig and its face, four different', sk.every((x) => x.skin === x.want && x.face === x.want) && new Set(sk.map((x) => x.skull)).size === 4, sk);
  // the eyes: the shape and the iris, for both bodies
  const eyes = [];
  for (const body of ['f', 'm']) {
    await pick(page, 'body', body); await page.waitForTimeout(60);
    for (const e of ['round', 'almond', 'narrow']) for (const c of ['brown', 'blue', 'green']) {
      await pick(page, 'eyes', e); await pick(page, 'eye_color', c);
      eyes.push(await page.evaluate(async () => { const { EYE_HEX } = await import('/js/online/appearance.js'); const b = document.querySelector('#title .creator'), r = b.__rig(), eo = r.hd.eo; return { k: b.__st.a.body + ':' + b.__st.a.eyes + ':' + b.__st.a.eye_color, iris: eo.iris === EYE_HEX[b.__st.a.eye_color], style: eo.vv ? 'v' : eo.st, tex: r.hd.eyeMeshes[0].material.map?.uuid }; }));
    }
  }
  ok('5. the eye colour is the iris; the three types are three shapes (Val\'s own round one for a woman)', eyes.every((x) => x.iris) && eyes.filter((x) => x.k.startsWith('f:round')).every((x) => x.style === 'v') && new Set(eyes.map((x) => x.k.split(':').slice(0, 2).join() + x.style)).size === 6 && new Set(eyes.map((x) => x.style)).size === 6, eyes.map((x) => x.k + '=' + x.style));
  ok('5. all eighteen eyes are drawn differently (3 types x 3 colours x 2 bodies)', new Set(eyes.map((x) => x.tex)).size === 18, eyes.map((x) => x.tex).length);
  // an older look: the battle dress / kit wears the dark cloth
  const leg = await page.evaluate(async () => {
    const { makeHero, dropHero } = await import('/js/online/heroes.js'), { safeAppearance } = await import('/js/online/appearance.js');
    const f = makeHero({ body: 'f', hair: 'f_bun', skin: 'skin_1', outfit: 'f_battle_dress', weapon: 'spear' }), m = makeHero({ body: 'm', hair: 'm_crop', skin: 'skin_3', outfit: 'm_battle_kit', weapon: 'axe' });
    const out = { f: [f.look.outfit, f.dressKind, f.look.hair], m: [m.look.outfit, m.dressKind, m.look.skin], val: safeAppearance({ body: 'f', hair: 'f_bun', skin: 'skin_9', outfit: 'f_battle_dress', weapon: 'axe' }).outfit };
    dropHero(f); dropHero(m); return out;
  });
  ok('3. an older look with the battle dress / kit wears the dark cloth, the rest of it as it was', leg.f.join() === 'f_dark_dress,dark,f_bun' && leg.m.join() === 'm_dark_chiton,dark,skin_3' && leg.val === 'f_white_dress', leg);
  // the confirm window names every row; Create sends the eyes with the look
  await page.fill('#title input[name=cname]', 'Glaukopis'); await page.click('#title [data-a=check]');
  await page.waitForSelector('#title [data-a=create]:not([disabled])', { timeout: 10000 });
  await page.click('#title [data-a=create]'); await page.waitForSelector('#title .cconf', { timeout: 10000 });
  const sum = await page.evaluate(() => [...document.querySelectorAll('#title .cconf .csum li')].map((li) => li.textContent));
  ok('5. "Create?" lists the look with the eyes and their colour', sum.length === 8 && sum.some((s) => /^Eyes/.test(s)) && sum.some((s) => /^Eye colour/.test(s)), sum);
  await page.click('#title .cconf [data-a=confirm]');
  await page.waitForFunction(() => __calls.some(([fn]) => fn === 'create_character'), null, { timeout: 30000 });
  const sent = await page.evaluate(() => __calls.find(([fn]) => fn === 'create_character')[1].p_appearance);
  ok('5. create_character gets the look with its eyes, eye colour, skin and outfit', sent.eyes === 'narrow' && sent.eye_color === 'green' && sent.body === 'm' && /^skin_/.test(sent.skin) && /^m_(white|leather|dark)_chiton$/.test(sent.outfit), sent);
  ok('no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
}

await browser.close(); srv.close();
console.log(`CREATOR LOOKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
