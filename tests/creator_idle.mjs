// BETA ONLINE, the creator's idle (Roy 29.10: "the hero you make shouldn't just stand there": she looks round in every
// direction, a little lost, shifts her weight, examines and plays with her weapon; js/online/selectposes.js creatorIdle,
// js/online/creator.js). No server needed: the sanctuary is opened in the page with a stand-in client (no characters),
// its first place clicked, and the creator's hero stepped by hand (creator.js box.__step) through every act:
//   for each weapon (sword, spear, axe) and both bodies: the head turns far both ways (look), the weapon hand lifts it up and
//   out to her side (examine; Roy 29.10: the weapon and the hands never pass in front of her face, measured), moves through a practice cut / thrust and the play, the weapon stays in the hand, no NaN, no error;
//   a change of weapon or look mid-act goes on in the same act (no snap back to rest); turned by hand the idle steps aside
//   (calm falls, the glances shrink, the turn is the player's); reduced motion keeps it small; ?still=1 holds her at rest;
//   the live loop runs on its own (the clock moves, the act changes); English and Hebrew.
//   PORT=9871 node tests/creator_idle.mjs      (SHOTS=<dir> saves pictures: a strip per weapon, the screen in en and he)
// Prints one line per check and "CREATOR IDLE: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9871);
const SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// the sanctuary with a stand-in client, then the creator (its first place, empty)
async function openCreator(opts = {}) {
  const { lang = 'en', q = '', reduced = false } = opts;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mode=online&lang=${lang}&hour=10${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
  await page.evaluate(async (still) => {
    const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
    for (const t of [...document.querySelectorAll('#title')]) t.remove();
    window.__san = S.openSanctuary(ui, { client: { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc: async () => 'AVAILABLE', signOut: async () => {} }, hour: 10, still });
  }, /still=1/.test(q));
  await page.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 60000 });
  for (let i = 0; i < 3 && !(await page.$('#title .cpanel')); i++) { await page.click('#title .splace[data-slot="0"]'); await page.waitForTimeout(300); }
  await page.waitForSelector('#title .cpanel', { timeout: 15000 });
  if (!opts.live) await page.evaluate(() => { document.querySelector('#title .creator').__st.hold = true; }); // (stepped by hand only)
  return { ctx, page, errors };
}
// the hero now: head and chest turn (rig space), the weapon hand and the weapon's point (rig space), what holds it
const sample = (page) => page.evaluate(async () => {
  const THREE = await import('/js/three.module.min.js');
  const box = document.querySelector('#title .creator'), r = box.__rig(); r.root.updateWorldMatrix(true, true);
  const loc = (o, z) => r.root.worldToLocal(z == null ? new THREE.Vector3().setFromMatrixPosition(o.matrixWorld) : new THREE.Vector3(0, 0, z).applyMatrix4(o.matrixWorld));
  const yawOf = (o) => { const f = new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld); const inv = new THREE.Quaternion().copy(r.root.quaternion).invert(); f.applyQuaternion(inv); return Math.atan2(f.x, f.z); };
  const W = r.weaponR, h = loc(r.handR), tp = W ? loc(W, W.userData.tip || 1) : null;
  const vals = [h.x, h.y, h.z, yawOf(r.head), r.head.rotation.x, ...(tp ? [tp.x, tp.y, tp.z] : [])];
  // Roy 29.10: nothing before her face: the weapon (pommel to point) and both hands, where they are in front of the face, are at
  // least `face` m from its centre seen from the front (the head's own box, rig space)
  const bb = new THREE.Box3(); r.head.traverse((o) => { if (o.isMesh) bb.expandByObject(o); }); const fc = r.root.worldToLocal(bb.getCenter(new THREE.Vector3()));
  const pts = [loc(r.handR), loc(r.handL)]; if (W) for (let k = -.3; k <= 1.0001; k += .05) pts.push(loc(W, (W.userData.tip || 1) * k));
  let face = 9; for (const q of pts) if (q.z > fc.z) face = Math.min(face, Math.hypot(q.x - fc.x, q.y - fc.y));
  return { face, head: yawOf(r.head), headX: r.head.rotation.x, chest: yawOf(r.torso), hand: [h.x, h.y, h.z], tip: tp && [tp.x, tp.y, tp.z], inHand: !!W && W.parent === r.handR, rootYaw: r.root.rotation.y, finite: vals.every(Number.isFinite), idle: box.__idle(), st: { yaw: box.__st.yaw, weapon: box.__st.a.weapon, body: box.__st.a.body } };
});
const step = (page, dt, n = 1) => page.evaluate(([dt, n]) => { const b = document.querySelector('#title .creator'); for (let i = 0; i < n; i++) b.__step(dt); }, [dt, n]);
// run the idle for secs (steps of .1 s), sampling each step
async function run(page, secs) { const out = []; for (let t = 0; t < secs; t += .1) { await step(page, .1); out.push(await sample(page)); } return out; }
const range = (xs) => Math.max(...xs) - Math.min(...xs);
const pick = (page, row, v) => page.click(`#title .chip[data-row=${row}][data-v=${v}]`);
// a strip of the preview canvas at moments through the acts
async function strip(page, label, plan) {
  const shots = [];
  for (const [dt, cap] of plan) { await step(page, .1, Math.round(dt / .1)); shots.push(await page.evaluate((cap) => ({ url: document.querySelector('#title .cprev').toDataURL(), cap: cap + ' ' + (document.querySelector('#title .creator').__idle().act || 'rest') }), cap)); }
  return page.evaluate(async ([shots, label]) => {
    const imgs = await Promise.all(shots.map((s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = s.url; })));
    const k = 3, w = imgs[0].width * k, h = imgs[0].height * k, lab = 20;
    const c = document.createElement('canvas'); c.width = w * imgs.length; c.height = h + lab * 2; const x = c.getContext('2d');
    x.fillStyle = '#6f7d90'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false;
    x.fillStyle = '#fff'; x.font = 'bold 14px sans-serif'; x.fillText(label, 6, 15);
    imgs.forEach((im, i) => { x.drawImage(im, i * w, lab, w, h); x.font = '12px sans-serif'; x.fillText(shots[i].cap, i * w + 4, lab + h + 15); });
    return c.toDataURL('image/png');
  }, [shots, label]);
}
const save = async (name, dataUrl) => { if (SHOTS) await writeFile(path.join(SHOTS, name), Buffer.from(dataUrl.split(',')[1], 'base64')); };

try {
  // ---------------------------------------------------------------- every weapon, both bodies, every act (forced order)
  {
    const { ctx, page, errors } = await openCreator({ q: '&cidle=look,examine,practice,play,shift' });
    for (const body of ['f', 'm']) {
      if (body === 'm') await pick(page, 'body', 'm');
      for (const w of ['sword', 'spear', 'axe']) {
        await pick(page, 'weapon', w); await page.waitForTimeout(100);
        // back to the start of the forced order: run until the look begins
        for (let i = 0; i < 400; i++) { const s = (await sample(page)).idle; if (s.act === 'look' && s.a < .3) break; await step(page, .1); }
        const S = await run(page, 34), by = (a) => S.filter((s) => s.idle.act === a);
        const L = by('look'), E = by('examine'), P = by('practice'), Y = by('play'), F = by('shift');
        const tag = `${body} ${w}`;
        ok(`${tag}: every act comes round (look, examine, practice, play, shift)`, L.length && E.length && P.length && Y.length && F.length, S.map((s) => s.idle.act?.[0] || '.').join(''));
        ok(`${tag}: look: the head turns far both ways (lost, looking round)`, Math.max(...L.map((s) => s.head)) > .45 && Math.min(...L.map((s) => s.head)) < -.45, { max: Math.max(...L.map((s) => s.head)).toFixed(2), min: Math.min(...L.map((s) => s.head)).toFixed(2) });
        ok(`${tag}: look: the chest follows the head a little`, range(L.map((s) => s.chest)) > .2, range(L.map((s) => s.chest)).toFixed(2));
        const restY = S[0].hand[1];
        ok(`${tag}: examine: the weapon hand lifts it up and out in front (Roy 29.10: out to her side, not before the eyes)`, Math.max(...E.map((s) => s.hand[1])) > restY + (w === 'spear' ? .15 : .22) && Math.max(...E.map((s) => s.hand[2])) > .2, { rest: restY.toFixed(2), up: Math.max(...E.map((s) => s.hand[1])).toFixed(2) });
        ok(`${tag}: examine: the head goes to the weapon (turns and tips)`, range(E.map((s) => s.head)) > .2 || range(E.map((s) => s.headX)) > .2, { yaw: range(E.map((s) => s.head)).toFixed(2), pitch: range(E.map((s) => s.headX)).toFixed(2) });
        ok(`${tag}: practice: the weapon's point sweeps (a cut or a thrust)`, range(P.map((s) => s.tip[0])) + range(P.map((s) => s.tip[1])) + range(P.map((s) => s.tip[2])) > .8);
        ok(`${tag}: play: the weapon moves in the hand`, range(Y.map((s) => s.tip[1])) + range(Y.map((s) => s.tip[2])) > .3);
        ok(`${tag}: the weapon stays in the hand, every number finite, the hero's turn untouched`, S.every((s) => s.inHand && s.finite && s.rootYaw === S[0].rootYaw));
        const fm = S.reduce((m, s) => (s.face < m.face ? s : m), S[0]);
        ok(`${tag}: (Roy 29.10) the weapon and the hands never pass in front of her face (>= .19 m from its centre, seen from the front)`, fm.face >= .19, { min: +fm.face.toFixed(3), act: fm.idle.act, a: fm.idle.a });
        // the weapon's point never deep in the ground
        ok(`${tag}: the weapon never deep through the ground`, S.every((s) => s.tip[1] > -.12), Math.min(...S.map((s) => s.tip[1])).toFixed(2));
        // a whole act from rest to rest: the move between two steps is small (no snap)
        // smooth: between two steps of .1 s the hand moves little (a practice cut is quicker), and never at an act's start or end
        const J = S.slice(1).map((s, i) => ({ d: Math.hypot(s.hand[0] - S[i].hand[0], s.hand[1] - S[i].hand[1], s.hand[2] - S[i].hand[2]), act: s.idle.act || S[i].idle.act || 'rest', edge: (s.idle.act || '') !== (S[i].idle.act || '') }));
        const top = (f) => J.filter(f).reduce((m, j) => (j.d > m.d ? j : m), { d: 0 });
        const jc = top((j) => j.act !== 'practice' && j.act !== 'play'), jf = top((j) => true), je = top((j) => j.edge);
        ok(`${tag}: smooth: the hand never jumps (calm acts < .15 m per .1 s, a cut or a toss < .35, an act's edge < .05)`, jc.d < .15 && jf.d < .35 && je.d < .05, { calm: jc, all: jf, edge: je });
        if (SHOTS) await save(`strip-${body}-${w}.png`, await strip(page, `${body === 'f' ? 'woman' : 'man'} / ${w}`, [[0, ''], [1.5, ''], [1.6, ''], [2.6, ''], [3.5, ''], [1.8, ''], [2.2, ''], [3.4, '']]));
      }
    }
    // a change mid-act: the act goes on where it was, the hand where it was (no snap back to rest, no T-pose)
    await pick(page, 'body', 'f'); await pick(page, 'weapon', 'sword');
    for (let i = 0; i < 400; i++) { const s = (await sample(page)).idle; if (s.act === 'examine' && s.a > 2.4) break; await step(page, .1); }
    const a = await sample(page);
    await pick(page, 'weapon', 'axe'); const b = await sample(page);
    await pick(page, 'hair', 'f_bun'); const c = await sample(page);
    ok('change mid-act: the same act at the same moment after a new weapon and a new look', a.idle.act === 'examine' && b.idle.act === 'examine' && c.idle.act === 'examine' && Math.abs(b.idle.a - a.idle.a) < .01, [a.idle, b.idle, c.idle]);
    ok('change mid-act: the weapon hand stays up before the eyes (no snap to rest)', Math.hypot(b.hand[0] - a.hand[0], b.hand[1] - a.hand[1], b.hand[2] - a.hand[2]) < .15 && b.hand[1] > a.hand[1] - .15 && b.st.weapon === 'axe', { a: a.hand.map((v) => v.toFixed(2)), b: b.hand.map((v) => v.toFixed(2)) });
    ok('change mid-act: the head keeps its turn', Math.abs(b.head - a.head) < .08 && Math.abs(c.head - a.head) < .12, [a.head, b.head, c.head].map((v) => v.toFixed(2)).join());
    // turned by hand: the idle steps aside (calm falls, glances shrink, the turn is the player's)
    for (let i = 0; i < 400; i++) { const s = (await sample(page)).idle; if (s.act === 'look' && s.a > 1.2) break; await step(page, .1); }
    const box = await page.$('#title .cstage'), bb = await box.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2 + 120, bb.y + bb.height / 2, { steps: 4 });
    const D = await run(page, 1.6);
    const mid = D.at(-1);
    await page.mouse.up();
    ok('dragged: the idle steps aside (calm falls) and the turn is the player\'s', mid.idle.calm < .2 && Math.abs(mid.st.yaw) > .5, mid.idle);
    const held = []; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    for (let i = 0; i < 40; i++) { await page.mouse.move(bb.x + bb.width / 2 + (i % 2 ? 6 : -6), bb.y + bb.height / 2); await step(page, .2); held.push((await sample(page)).idle.act); }
    await page.mouse.up();
    ok('dragged: no new act starts while it is held (8 s)', held.filter((x, i) => x && x !== held[0]).length === 0, held.map((x) => x?.[0] || '.').join(''));
    const after = await run(page, 2);
    ok('let go: the idle comes back (calm rises)', after.at(-1).idle.calm > .8, after.at(-1).idle);
    ok('no page errors', !errors.length, errors[0]?.slice(0, 200) || '');
    await ctx.close();
  }
  // ---------------------------------------------------------------- the live loop on its own, the pictures, en and he
  for (const lang of ['en', 'he']) {
    const { ctx, page, errors } = await openCreator({ lang, live: true });
    if (lang === 'he') { await pick(page, 'body', 'm'); await pick(page, 'weapon', 'spear'); }
    const t0 = (await sample(page)).idle;
    const seen = new Set(), heads = [];
    const T0 = Date.now();
    while (Date.now() - T0 < 40000) { await page.waitForTimeout(700); const s = await sample(page); seen.add(s.idle.act || 'rest'); heads.push(s.head); }
    const t1 = (await sample(page)).idle;
    ok(`live ${lang}: the idle runs on its own (its clock moves, acts come and go, the head moves)`, t1.t > t0.t + 3 && seen.size >= 2 && range(heads) > .1, { t0: t0.t, t1: t1.t, seen: [...seen], head: range(heads).toFixed(2) });
    if (lang === 'he') ok('live he: laid out as in English, Hebrew lines right to left (Roy 31.10)', await page.evaluate(() => document.documentElement.dir === 'ltr' && getComputedStyle(document.body).unicodeBidi === 'plaintext'));
    ok(`live ${lang}: no page errors`, !errors.length, errors[0]?.slice(0, 200) || '');
    await ctx.close();
  }
  // ---------------------------------------------------------------- pictures: the whole screen at moments of each act (en: a
  // woman with a sword, he: a man with a spear), and a short animation of the hero alone (GIF frames, made into a GIF by ffmpeg)
  if (SHOTS) for (const [lang, body, w] of [['en', 'f', 'sword'], ['he', 'm', 'spear'], ['en', 'f', 'axe']]) {
    const { ctx, page } = await openCreator({ lang, q: '&cidle=look,examine,practice,play,shift' });
    if (body === 'm') await pick(page, 'body', 'm');
    await pick(page, 'weapon', w);
    for (let i = 0; i < 400; i++) { const s = (await sample(page)).idle; if (s.act === 'look' && s.a < .3) break; await step(page, .1); }
    if (w !== 'axe') for (const [n, [dt, name]] of [[2.2, 'look'], [2.4, 'look2'], [6.5, 'examine'], [1.6, 'examine2'], [3.2, 'practice'], [4.2, 'play']].entries()) {
      await step(page, .1, Math.round(dt / .1)); await page.screenshot({ path: path.join(SHOTS, `screen-${lang}-${w}-${n + 1}-${name}.png`) });
    }
    const fr = [];
    for (let i = 0; i < 300; i++) { await step(page, .1); fr.push(await page.evaluate(() => document.querySelector('#title .cprev').toDataURL())); }
    const dir = path.join(SHOTS, `gif-${body}-${w}`); (await import('node:fs')).mkdirSync(dir, { recursive: true });
    for (const [i, u] of fr.entries()) await writeFile(path.join(dir, `f${String(i).padStart(3, '0')}.png`), Buffer.from(u.split(',')[1], 'base64'));
    await ctx.close();
  }
  // ---------------------------------------------------------------- reduced motion: small; ?still=1: at rest
  {
    const { ctx, page, errors } = await openCreator({ reduced: true, q: '&cidle=look,examine,practice' });
    const S = await run(page, 30), acts = new Set(S.map((s) => s.idle.act).filter(Boolean));
    ok('reduced motion: only the gentle acts (look, examine), small glances', !acts.has('practice') && !acts.has('play') && Math.max(...S.map((s) => Math.abs(s.head))) < .55 && Math.max(...S.map((s) => Math.abs(s.head))) > .05, { acts: [...acts], head: Math.max(...S.map((s) => Math.abs(s.head))).toFixed(2) });
    ok('reduced motion: no page errors', !errors.length, errors[0]?.slice(0, 200) || '');
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await openCreator({ q: '&still=1', live: true });
    const a = await sample(page); await page.waitForTimeout(3000); const b = await sample(page);
    ok('?still=1: held at rest (no idle, the hand where it was, the head forward)', a.idle.t === 0 && b.idle.t === 0 && Math.abs(b.head) < .05 && Math.hypot(b.hand[0] - a.hand[0], b.hand[1] - a.hand[1], b.hand[2] - a.hand[2]) < .01, { a: a.idle, b: b.idle });
    ok('?still=1: no page errors', !errors.length, errors[0]?.slice(0, 200) || '');
    await ctx.close();
  }
} catch (e) { console.log('ERROR', e.stack || e); fail++; }
await browser.close(); srv.close();
console.log(`CREATOR IDLE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
