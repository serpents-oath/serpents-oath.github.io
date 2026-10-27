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

try {
  const ctx = await newContext();
  { const p0 = await ctx.newPage(); await p0.goto(GAME, { waitUntil: 'domcontentloaded' }); await p0.evaluate((c) => { localStorage.clear(); for (const [k, v] of Object.entries(c)) localStorage.setItem(k, v); }, CAMPAIGN); await p0.close(); }

  // ============================================================== creator (stage 1)
  for (const lang of ['en', 'he']) {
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
    await page.click('#title [data-a=turnR]'); await sleep(900);
    const t = await creatorHero(page);
    await page.click('#title [data-a=turnL]'); await sleep(900);
    const back = await creatorHero(page);
    ok(`creator ${lang}: turning the hero by hand still works, and turns back to face the camera`, t && Math.abs(t.yawTo) > .7 && back && Math.abs(back.yaw) < .01 && back.chest > .97, JSON.stringify({ t: t?.yawTo, back: back?.yaw }));
    if (lang === 'he') ok('creator he: right to left', (await page.evaluate(() => document.documentElement.dir)) === 'rtl');
    await shot(page, `creator-forward-${lang}.png`);
    ok(`creator ${lang}: no page errors`, !errors.length, errors[0]?.slice(0, 200));
    ok(`creator ${lang}: the campaign's saves are untouched`, await sameCampaign(page));
    await page.close();
  }
  await ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser.close(); await s.stop(); srv.close();
}
console.log(`SELECT POSES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
