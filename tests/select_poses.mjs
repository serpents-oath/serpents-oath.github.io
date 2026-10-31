// BETA ONLINE, select poses (Roy 27.10 09:19, js/online/selectposes.js), in the real game against a local Supabase stand-in
// (server/supabase/test/stack.mjs), in headless Chromium:
//   creator (stage 1): the new hero faces the one making it (chest and face toward the camera, no 3/4 turn) with every weapon
//     (sword, spear, axe) held low at rest: a sword's or an axe's point well below the hand and clear of the ground, the spear
//     standing on its butt beside the foot, the hand at the hip; turning it by hand still works; the same in Hebrew; no page errors; the campaign's saves untouched
//   node tests/select_poses.mjs     (PORT default 8964, the stack's ports from OB_PORT_BASE; SHOTS=<dir> saves screenshots)
// Prints one line per check and "SELECT POSES: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8964);
const GAME = `http://localhost:${PORT}/index.html`;
const DOMAIN = 'players.serpents-oath.invalid';
const SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const s = await startStack({ log: (m) => console.log('[stack]', m) });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;
async function newContext() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  return ctx;
}
const CAMPAIGN = {
  'serpents-oath-save-1': JSON.stringify({ v: 2, hero: { level: 12 }, story: { ch: 'ch2' }, t: 1700000000000 }),
  'serpents-oath-active': '1', 'serpents-oath-player': JSON.stringify({ music: false, t: 1 }),
};
const sameCampaign = (page) => page.evaluate((c) => Object.entries(c).every(([k, v]) => localStorage.getItem(k) === v), CAMPAIGN);
const H = { apikey: s.keys.publishable, 'content-type': 'application/json' };
async function player(user, pass, chars = []) {
  const r = await (await fetch(s.url + '/auth/v1/signup', { method: 'POST', headers: H, body: JSON.stringify({ email: `${user.toLowerCase()}@${DOMAIN}`, password: pass, data: { username: user } }) })).json();
  for (const [name, look] of chars) {
    const c = await (await fetch(s.url + '/rest/v1/rpc/create_character', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + r.access_token }, body: JSON.stringify({ p_name: name, p_appearance: look }) })).json();
    if (!c?.id) throw new Error('setup: ' + JSON.stringify(c));
  }
  return r.user.id;
}
const place = (i) => `#title .splace[data-slot="${i}"]`;
async function signIn(ctx, user, pass, q = 'lang=en&hour=10&still=1') {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`${GAME}?mode=online&${q}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#title.sanct .splace') || document.querySelector('#title form.login'), null, { timeout: 90000 });
  if (await page.$('#title form.login')) {
    await page.fill('#title input[name=username]', user); await page.fill('#title input[name=password]', pass); await page.keyboard.press('Enter');
  }
  await page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(500);
  return { page, errors };
}
// the creator's hero, read from its rig (creator.js box.__rig): where its chest and face point (world z toward the camera:
// 1 = square to it), and the weapon's point against the hand that holds it (metres; below = negative)
const creatorHero = (page) => page.evaluate(async () => {
  const THREE = await import('./js/three.module.min.js');
  const box = document.querySelector('#title .creator'), r = box?.__rig?.(); if (!r) return null;
  r.root.updateWorldMatrix(true, true);
  const fwd = (o) => new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld);
  const loc = (v) => r.root.worldToLocal(v); // (the rig's own space: the ground is y = 0)
  const W = r.weaponR, hand = loc(new THREE.Vector3().setFromMatrixPosition(r.handR.matrixWorld));
  const tip = W ? loc(new THREE.Vector3(0, 0, W.userData.tip || 1).applyMatrix4(W.matrixWorld)) : null;
  const butt = W ? loc(new THREE.Vector3(0, 0, W.userData.butt ?? 0).applyMatrix4(W.matrixWorld)) : null;
  const st = box.__st;
  return { yaw: +st.yaw.toFixed(3), yawTo: +st.yawTo.toFixed(3), weapon: st.a.weapon, style: r.style, chest: +fwd(r.torso).z.toFixed(3), face: +fwd(r.head).z.toFixed(3), hips: +fwd(r.hip).z.toFixed(3),
    drop: tip ? +(tip.y - hand.y).toFixed(2) : null, tipY: tip ? +tip.y.toFixed(2) : null, buttY: butt ? +butt.y.toFixed(2) : null, handY: +hand.y.toFixed(2) };
});
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) }); };

await player('Iris', 'iris-pass-123'); // no characters yet: the creator
const LOOKS = [
  ['Ariadne', { body: 'f', hair: 'f_braids', hair_color: 'teal', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' }],
  ['Leon', { body: 'm', hair: 'm_curls', skin: 'skin_3', outfit: 'm_dark_chiton', weapon: 'axe' }],
  ['Thalia', { body: 'f', hair: 'f_loose', hair_color: 'white', skin: 'skin_1', outfit: 'f_dark_dress', weapon: 'spear' }],
  ['Kastor', { body: 'm', hair: 'm_locks', hair_color: 'auburn', skin: 'skin_2', outfit: 'm_white_chiton', weapon: 'sword' }],
  ['Melas', { body: 'm', hair: 'm_crop', hair_color: 'black', skin: 'skin_3', outfit: 'm_dark_chiton', weapon: 'spear' }],
];
await player('Kleio', 'kleio-pass-123', LOOKS);
s.psql(`update public.characters set updated_at = now() + interval '5 minutes' where name = 'Melas'`, { user: 'supabase_admin' }); // (Melas chosen when it opens)
const sp = (page, i) => page.evaluate((i) => document.querySelector('#title .heroes').__sp.pose(i), i);
const poses = (page) => page.evaluate(() => [0, 1, 2, 3, 4].map((i) => document.querySelector('#title .heroes').__sp.pose(i)));
// where each hero's weapon is: in its hand, on its back, or planted (and how high its lowest point is, in the rig's own space)
const weapons = (page) => page.evaluate(async () => {
  const THREE = await import('./js/three.module.min.js'), H = document.querySelector('#title .heroes').__sp;
  return [0, 1, 2, 3, 4].map((i) => {
    const r = H.rig(i); if (!r?.weaponR) return null; const W = r.weaponR; r.root.updateWorldMatrix(true, true);
    const pt = (z) => r.root.worldToLocal(new THREE.Vector3(0, 0, z).applyMatrix4(W.matrixWorld));
    const a = pt(W.userData.tip || 1), b = pt(W.userData.butt ?? 0);
    return { where: W.parent === r.handR ? 'hand' : r._stowed ? 'back' : 'planted', low: +Math.min(a.y, b.y).toFixed(2), chest: +new THREE.Vector3(0, 0, 1).transformDirection(r.torso.matrixWorld).z.toFixed(2) };
  });
});

try {
  let ctx = await newContext();
  { const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' }); await p0.evaluate((c) => { localStorage.clear(); for (const [k, v] of Object.entries(c)) localStorage.setItem(k, v); }, CAMPAIGN); await p0.close(); }

  // ============================================================== creator (stage 1)
  for (const lang of process.env.ONLY === 'select' ? [] : ['en', 'he']) {
    const { page, errors } = await signIn(ctx, 'Iris', 'iris-pass-123', `lang=${lang}&hour=10&still=1`);
    await page.click(place(0)); await sleep(150);
    if (!(await page.$('#title .cpanel'))) await page.click(place(0));
    await page.waitForSelector('#title .cpanel', { timeout: 15000 }); await sleep(300);
    for (const w of ['sword', 'spear', 'axe']) {
      await page.click(`#title .chip[data-row=weapon][data-v=${w}]`); await sleep(250);
      const h = await creatorHero(page);
      ok(`creator ${lang} ${w}: the hero faces the one making it (no 3/4 turn: chest, hips and face square to the camera)`, h && h.weapon === w && h.yaw === 0 && h.chest > .97 && h.face > .97 && h.hips > .97, JSON.stringify(h));
      if (w === 'spear') // far too long to hold point-down: it stands on its butt beside the foot, the hand round it at the hip
        ok(`creator ${lang} spear: at rest, standing on its butt on the ground, the hand at the hip (not raised)`, h && Math.abs(h.buttY) < .05 && h.handY < 1.15 && h.tipY > 2 && h.tipY < 2.75, JSON.stringify(h && { butt: h.buttY, tip: h.tipY, hand: h.handY }));
      else ok(`creator ${lang} ${w}: the weapon held low, at rest (its point well below the hand, clear of the ground)`, h && h.drop < -.45 && h.tipY >= .08, JSON.stringify(h && { drop: h.drop, tip: h.tipY, hand: h.handY }));
    }
    // the look for the picture: the default (Val's look, a sword) in English; a man with a spear in Hebrew
    if (lang === 'he') {
      await page.click('#title .chip[data-row=body][data-v=m]'); await sleep(150);
      await page.click('#title .chip[data-row=weapon][data-v=spear]'); await sleep(250);
    } else { await page.click('#title .chip[data-row=weapon][data-v=sword]'); await sleep(250); }
    // (the turn eases in frame by frame: on a busy machine 900 ms is a few frames, so the yaw is given up to 15 s to settle)
    const settled = () => page.waitForFunction(() => { const st = document.querySelector('#title .creator')?.__st; return st && Math.abs(st.yawTo - st.yaw) < .005; }, null, { timeout: 15000, polling: 100 }).catch(() => {});
    await page.click('#title [data-a=turnR]'); await sleep(900); await settled();
    const t = await creatorHero(page);
    await page.click('#title [data-a=turnL]'); await sleep(900); await settled();
    const back = await creatorHero(page);
    ok(`creator ${lang}: turning the hero by hand still works, and turns back to face the camera`, t && Math.abs(t.yawTo) > .7 && back && Math.abs(back.yaw) < .01 && back.chest > .97, JSON.stringify({ t: t?.yawTo, back: back?.yaw }));
    if (lang === 'he') ok('creator he: laid out as in English, Hebrew lines right to left (Roy 31.10)', await page.evaluate(() => document.documentElement.dir === 'ltr' && getComputedStyle(document.body).unicodeBidi === 'plaintext'));
    await shot(page, `creator-forward-${lang}.png`);
    ok(`creator ${lang}: no page errors`, !errors.length, errors[0]?.slice(0, 200));
    ok(`creator ${lang}: the campaign's saves are untouched`, await sameCampaign(page));
    await page.close();
  }
  // ============================================================== select (stage 2): another browser (Iris stays signed in on the first)
  await ctx.close();
  ctx = await newContext();
  { const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' }); await p0.evaluate((c) => { localStorage.clear(); for (const [k, v] of Object.entries(c)) localStorage.setItem(k, v); }, CAMPAIGN); await p0.close(); }
  {
    const F = 'lang=en&hour=10&still=1&selpose=lean,cross,back,play&selposet=0.84';
    const { page, errors } = await signIn(ctx, 'Kleio', 'kleio-pass-123', F);
    let P = await poses(page), Wp = await weapons(page);
    ok('select: the four poses forced by place (lean, cross, back, play; the fifth place lean)', P.map((p) => p?.kind).join() === 'lean,cross,back,play,lean', P.map((p) => p?.kind).join());
    ok('select: the chosen hero (Melas, played last) in its stance (s 1), the others in their poses (s 0)', P.map((p) => p?.s).join() === '0,0,0,0,1', P.map((p) => p?.s).join());
    ok('select: lean: the weapon held in the hand (a sword, low)', Wp[0]?.where === 'hand' && Wp[0].low > .05, JSON.stringify(Wp[0]));
    ok('select: cross: the weapon planted in the floor beside the hero, out of the hands', Wp[1]?.where === 'planted' && Math.abs(Wp[1].low) < .08, JSON.stringify(Wp[1]));
    ok('select: back: the weapon slung on the back', Wp[2]?.where === 'back', JSON.stringify(Wp[2]));
    ok('select: play: the weapon in the hand', Wp[3]?.where === 'hand', JSON.stringify(Wp[3]));
    ok('select: the chosen one holds its weapon in its stance', Wp[4]?.where === 'hand', JSON.stringify(Wp[4]));
    ok('select: every hero in its pose still faces the front (chest toward the camera)', Wp.slice(0, 4).every((w) => w && w.chest > .8), Wp.map((w) => w?.chest).join());
    await shot(page, 'select-idle-en.png');
    // choosing the hero with the planted weapon: it takes it up, the one chosen before goes back to its pose
    await page.click(place(1)); await sleep(300);
    P = await poses(page); Wp = await weapons(page);
    ok('select: chosen, the hero with the planted weapon is in its stance with it in hand; the one before back in its pose', P[1].s === 1 && Wp[1].where === 'hand' && P[4].s === 0, JSON.stringify({ s: P.map((p) => p?.s), w: Wp[1].where }));
    await shot(page, 'select-selected-en.png');
    await page.click(place(2)); await sleep(300);
    P = await poses(page); Wp = await weapons(page);
    ok('select: chosen, the hero with the weapon on the back draws it (in hand); the planted one put back', P[2].s === 1 && Wp[2].where === 'hand' && Wp[1].where === 'planted', JSON.stringify({ w: Wp.map((w) => w?.where) }));
    // the change itself, step by step (frames.png): the planted weapon pulled out, the slung one drawn, the play stopped
    const strip = await page.evaluate(async () => {
      const H = document.querySelector('#title .heroes').__sp, cvs = [...document.querySelectorAll('#title .heroes canvas.hero')];
      const S = [0, .2, .42, .65, 1], rows = [1, 2, 3], w = cvs[0].width, h = cvs[0].height, k = 3, lab = 18;
      const out = document.createElement('canvas'); out.width = S.length * w * k; out.height = rows.length * (h * k + lab);
      const x = out.getContext('2d'); x.fillStyle = '#7d8a9c'; x.fillRect(0, 0, out.width, out.height); x.imageSmoothingEnabled = false;
      const seen = [];
      for (const [ri, i] of rows.entries()) {
        H.at(i, 0, 40); let cur = 0;
        for (const [si, s] of S.entries()) {
          while (cur < s - 1e-6) { cur = Math.min(s, cur + 1 / 30); H.at(i, cur, 1); } // (the change at 30 steps a second, as on screen)
          H.at(i, s, 1); seen.push(H.pose(i));
          x.drawImage(cvs[i], si * w * k, ri * (h * k + lab) + lab, w * k, h * k);
          x.fillStyle = '#fff'; x.font = 'bold 13px sans-serif'; x.fillText(`${H.pose(i).kind}  s=${s}`, si * w * k + 6, ri * (h * k + lab) + 14);
        }
      }
      return { png: out.toDataURL('image/png'), seen };
    });
    if (SHOTS) (await import('node:fs')).writeFileSync(path.join(SHOTS, 'frames.png'), Buffer.from(strip.png.split(',')[1], 'base64'));
    ok('select: the change runs through the grab (s 0.42) with no error', strip.seen.length === 15 && strip.seen.every((p) => p && p.s >= 0), strip.seen.map((p) => p?.s).join());
    ok('select: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await page.close();
  }
  // a new draw on every visit (Roy 27.10: something else each time the screen opens, whoever the hero), neighbours never alike
  {
    const a = await signIn(ctx, 'Kleio', 'kleio-pass-123', 'lang=en&hour=10&still=1');
    const visits = [(await poses(a.page)).map((p) => p?.kind)];
    for (let n = 0; n < 4 && visits.every((v) => v.join() === visits[0].join()); n++) {
      await a.page.reload({ waitUntil: 'domcontentloaded' }); await a.page.waitForSelector('#title.sanct .splace', { timeout: 60000 }); await sleep(800);
      visits.push((await poses(a.page)).map((p) => p?.kind));
    }
    ok('select: the poses are drawn again on each visit (they change after a reload)', visits.every((v) => v.every(Boolean)) && new Set(visits.map((v) => v.join())).size > 1, visits.map((v) => v.join()).join(' / '));
    ok('select: no two neighbours in the same pose', visits.every((v) => v.every((k, i) => i === 0 || k !== v[i - 1])), visits.map((v) => v.join()).join(' / '));
    ok('select: no page errors (unforced)', !a.errors.length, a.errors[0]?.slice(0, 200));
    await a.page.close();
    const b = await signIn(ctx, 'Kleio', 'kleio-pass-123', 'lang=en&hour=10&still=1&selpose=ready');
    const P = await poses(b.page), Wp = await weapons(b.page);
    ok('select: ready: already in the fighting stance, the weapon in hand (chosen or not)', P.every((p) => p?.kind === 'ready') && Wp.every((w) => w?.where === 'hand'), JSON.stringify(Wp.map((w) => w?.where)));
    ok('select: ready: no page errors', !b.errors.length, b.errors[0]?.slice(0, 200));
    await b.page.close();
  }
  // in motion: the change takes time (not a snap), and the hero lives in its pose
  {
    const m = await signIn(ctx, 'Kleio', 'kleio-pass-123', 'lang=en&hour=10&selpose=cross');
    await sleep(600);
    const before = await sp(m.page, 0), t2 = await sp(m.page, 2);
    // chosen with a click in the page, the hero's s read every 40 ms until it is there
    const seen = await m.page.evaluate(() => new Promise((done) => {
      const H = document.querySelector('#title .heroes').__sp, out = [], t0 = performance.now();
      document.querySelector('#title .splace[data-slot="0"]').click();
      const tick = () => { out.push(H.pose(0).s); if (out[out.length - 1] >= 1 || performance.now() - t0 > 8000) done(out); else setTimeout(tick, 40); };
      tick();
    }));
    const mids = [...new Set(seen.filter((v) => v > 0 && v < 1))];
    ok('select (motion): chosen, the hero goes into its stance over time, not at once (several steps between)', before.s === 0 && mids.length >= 3 && seen[seen.length - 1] === 1, `${mids.length} steps: ${seen.map((v) => v.toFixed(2)).join(' ')}`);
    // (its clock moves by the frames drawn: on a busy machine a second of the page's time can be fewer frames, so it is given up to 15 s)
    await m.page.waitForFunction((t0) => document.querySelector('#title .heroes').__sp.pose(2).t > t0 + 1, t2.t, { timeout: 15000, polling: 200 }).catch(() => {});
    const last = await sp(m.page, 2);
    ok('select (motion): the pose\'s own clock runs (breathing, the play)', last.t > t2.t + 1, [t2.t, last.t].join());
    ok('select (motion): no page errors', !m.errors.length, m.errors[0]?.slice(0, 200));
    await m.page.close();
  }
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await s.stop(); srv.close();
}
console.log(`SELECT POSES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
