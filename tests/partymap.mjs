// Party members on the maps (Roy 27.10 08:01), online only, against a local Supabase stand-in WITH Realtime
// (server/supabase/test/stack.mjs) and the real game in headless Chromium:
//   1. the campaign: no party map at all (no module, no style, nothing on the world map)
//   2. two real players of one party in different zones far apart (Alkmene in Elaia, Bion in Corinth, ~1.8 km): each
//      learns where the other is over the party's signed channel (their zone channels never meet), and each is drawn on
//      the other's minimap (on the rim, pointing toward them) and world map (the shield and the name)
//   3. two simulated members (messages delivered on the party topic in Alkmene's tab, signed as them): Chloris near her
//      (on her spot on the minimap), then in the underworld (gone from both maps); Doros far south in Sparta (on the rim,
//      on the world map)
//   4. Bion goes into a cave (a realm): gone from Alkmene's maps; out again: back
//   5. a member not heard from goes stale and is dropped; a member who leaves the party is dropped
//   6. still, her own messages are a beat every few seconds, not a stream
//   node tests/partymap.mjs   (env PORT default 54775; OB_PORT_BASE default 54760; SHOTS; PREVIEW: where the 2 key
//   screenshots are copied, default /mnt/project-files/serpents-oath/online/preview/partymap)
// Prints one line per check and "PARTYMAP: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStack } from '../server/supabase/test/stack.mjs';
import { createClient } from '../js/online/client.js';

const SCRATCH = '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad';
const PW = process.env.PW_CORE || SCRATCH + '/npm/node_modules/playwright-core/index.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 54775), BASE = +(process.env.OB_PORT_BASE || 54760);
const GAME = `http://localhost:${PORT}/index.html`;
const SHOTS = process.env.SHOTS || SCRATCH + '/shots/partymap';
const PREVIEW = process.env.PREVIEW ?? '/mnt/project-files/serpents-oath/online/preview/partymap';
const DOMAIN = 'players.serpents-oath.invalid';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
await mkdir(SHOTS, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const s = await startStack({ base: BASE, tag: process.env.OB_TAG || 'pm' + BASE, realtime: true, log: (m) => console.log('[stack]', m) });
const client = (store = memStore()) => Object.assign(createClient({ url: s.url, key: s.keys.publishable, emailDomain: DOMAIN, storage: store }), { store });
const LOOK = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' };
const { chromium } = await import(PW);
const launch = () => chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let browser = null, browser2 = null;
const configJs = `export const SUPABASE_URL = ${JSON.stringify(s.url)}; export const SUPABASE_KEY = ${JSON.stringify(s.keys.publishable)}; export const EMAIL_DOMAIN = ${JSON.stringify(DOMAIN)};`;

async function play(br, cl, ch, q) {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.route('**/js/online/config.js', (route) => route.fulfill({ contentType: 'text/javascript', body: configJs }));
  if (cl) await ctx.addInitScript((sess) => localStorage.setItem('so-online-session', sess), cl.store.getItem('so-online-session'));
  const page = await ctx.newPage(); const errors = [];
  page.on('crash', () => console.log('PAGECRASH')); page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`${GAME}?play=1&nohow=1&lang=en&hour=12&story=ch1&done=p_night,p_shop&${q}`, { waitUntil: 'commit', timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
  await page.evaluate(async () => { for (let i = 0; i < 1200 && (__g.cutscene || __g.ui._adv); i++) { __g.ui._adv?.(); await new Promise((r) => setTimeout(r, 100)); } });
  if (ch) {
    await page.waitForFunction(() => !!window.__social, null, { timeout: 120000 });
    await page.evaluate((c) => { __g.onlineChar = { id: c.id, name: c.name }; }, { id: ch.id, name: ch.name });
    await page.waitForFunction((id) => window.__rt?.meId() === id && __rt.status === 'on' && !!__rt.layer?.menu, ch.id, { timeout: 300000, polling: 500 });
    await page.evaluate(() => import('/tests/online_rt_testkit.js'));
    await page.evaluate(() => __social.refresh());
  }
  return { ctx, page, errors };
}
const until = async (page, fn, arg, t = 60000) => { try { await page.waitForFunction(fn, arg, { timeout: t, polling: 250 }); return true; } catch { return false; } };
// the minimap's pixels in one member's colours: how many, and how far their middle is from the minimap's middle (0..1 of the radius)
const miniPixels = (page, id) => page.evaluate(async (id) => {
  const { COLORS } = await import('/js/online/social/partymap.js');
  const m = __g.partyMap.members().find((x) => x.id === id); if (!m) return { n: 0, k: -1 };
  // (a fresh draw now, so the reading is of this moment)
  const p = __g.player.pos; __g.map.drawMinimap(p, __g.player.facing, __g.world.realm);
  const want = COLORS[m.k % COLORS.length].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const c = __g.ui.minimapCanvas, W = c.width, d = c.getContext('2d').getImageData(0, 0, W, W).data;
  let n = 0, sx = 0, sy = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4; if (want.some((w) => w[0] === d[o] && w[1] === d[o + 1] && w[2] === d[o + 2])) { n++; sx += i; sy += j; } }
  return { n, k: m.k, r: n ? Math.hypot(sx / n - W / 2, sy / n - W / 2) / (W / 2) : null, W };
}, id);
const mapMark = (page, id) => page.evaluate((id) => {
  const e = document.querySelector(`#worldmap .pm-mk[data-id="${id}"]`); if (!e) return null;
  const m = __g.partyMap.members().find((x) => x.id === id), img = document.querySelector('#worldmap .mimg').getBoundingClientRect(), vr = document.querySelector('#worldmap .mapview').getBoundingClientRect(), b = __g.map.bounds;
  const ex = img.left - vr.left + (m.x - b.x0) / (b.x1 - b.x0) * img.width, ey = img.top - vr.top + (m.z - b.z0) / (b.z1 - b.z0) * img.height;
  const t = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(e.style.transform);
  return { hidden: e.classList.contains('hidden'), name: e.querySelector('.pm-lb')?.firstChild?.textContent, aria: e.querySelector('.pm-hit')?.getAttribute('aria-label'), off: t ? Math.hypot(+t[1] - ex, +t[2] - ey) : 999 };
}, id);
const openMap = async (page) => { await page.evaluate(() => { if (!__g.ui.mapOpen) __g.ui.mapBtn.click(); }); await until(page, () => !!document.querySelector('#worldmap .pm-layer')); await sleep(600); };
const closeMap = (page) => page.evaluate(() => { if (__g.ui.mapOpen) __g.ui.closeMap(); });

try {
  // ============================================================== accounts, one party of four
  const A = client(), B = client(), C = client(), D = client();
  await A.register('pm_alkmene', 'alkmene-pass-1'); await B.register('pm_bion', 'bion-pass-11'); await C.register('pm_chloris', 'chloris-pass-1'); await D.register('pm_doros', 'doros-pass-11');
  const a = await A.rpc('create_character', { p_name: 'Alkmene', p_appearance: LOOK }), b = await B.rpc('create_character', { p_name: 'Bion', p_appearance: LOOK });
  const c = await C.rpc('create_character', { p_name: 'Chloris', p_appearance: LOOK }), d = await D.rpc('create_character', { p_name: 'Doros', p_appearance: LOOK });
  for (const [cl, ch] of [[B, b], [C, c], [D, d]]) {
    const r = await A.rpc('party_invite', { p_char: a.id, p_name: ch.name });
    await cl.rpc('invite_answer', { p_char: ch.id, p_invite: r.invite_id, p_accept: true });
  }
  const st0 = await A.rpc('social_state', { p_char: a.id, p_zone: 'w.6.4' });
  ok('setup: a party of four (Alkmene leads Bion, Chloris, Doros)', st0.party?.members?.length === 4, String(st0.party?.members?.length));
  const PARTY = st0.party.id;

  browser = await launch(); browser2 = await launch();
  // ============================================================== 1. the campaign: none of it
  {
    const { ctx, page, errors } = await play(browser, null, null, 'mode=campaign&nosave=1&place=elaia&dx=8&dz=4');
    await page.evaluate(() => { if (!__g.ui.mapOpen) __g.ui.mapBtn.click(); }); await sleep(800);
    const r = await page.evaluate(() => ({ pm: !!__g.partyMap, social: !!window.__social, css: !!document.getElementById('pm-css'), layer: !!document.querySelector('#worldmap .pm-layer'), map: !!document.getElementById('worldmap'), lg: !!document.querySelector('#worldmap .lg-pm') }));
    ok('campaign: no party map (no module, no style, nothing on the world map or its legend)', r.map && !r.pm && !r.social && !r.css && !r.layer && !r.lg, JSON.stringify(r));
    ok('campaign: no page errors', !errors.length, errors[0]?.slice(0, 200));
    await ctx.close();
  }

  // ============================================================== 2. two real members, far apart
  const PA = await play(browser, A, a, 'mode=online&place=elaia&dx=8&dz=4');
  const PB = await play(browser2, B, b, 'mode=online&place=korinthos&dx=4&dz=4');
  const pa = PA.page, pb = PB.page;
  await pa.evaluate(() => __social.refresh()); await pb.evaluate(() => __social.refresh());
  const zones = [await pa.evaluate(() => __rt.me().zone), await pb.evaluate(() => __rt.me().zone)];
  ok('real: Alkmene and Bion are in different zones, not next to each other', zones[0] !== zones[1] && zones.every((z) => /^w\./.test(z)), zones.join(' / '));
  const gotB = await until(pa, (id) => __g.partyMap.members().some((m) => m.id === id && m.w), b.id, 90000);
  const gotA = await until(pb, (id) => __g.partyMap.members().some((m) => m.id === id && m.w), a.id, 90000);
  const bWhere = await pb.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  const bSeen = await pa.evaluate((id) => ({ m: __g.partyMap.members().find((x) => x.id === id), live: __rt.players().get(id)?.x ?? null, me: { x: __g.player.pos.x, z: __g.player.pos.z } }), b.id);
  ok('real: Alkmene learns where Bion is, over the party channel', gotB && Math.hypot(bSeen.m.x - bWhere.x, bSeen.m.z - bWhere.z) < 6, JSON.stringify({ seen: bSeen.m, at: bWhere }));
  ok('real: and not from a zone channel (theirs never meet: no live position for him)', bSeen.live == null);
  ok('real: Bion learns where Alkmene is too', gotA);
  const far = Math.hypot(bSeen.m.x - bSeen.me.x, bSeen.m.z - bSeen.me.z);
  ok('real: they are far apart (more than a kilometre)', far > 1000, far.toFixed(0) + ' m');
  // the minimap: Bion rides the rim
  let mb = null; for (let i = 0; i < 20 && !(mb?.n > 0); i++) { mb = await miniPixels(pa, b.id); if (!(mb.n > 0)) await sleep(300); }
  ok('minimap: Bion is drawn, on the rim (beyond its reach)', mb.n > 10 && mb.r > .7, JSON.stringify(mb));
  const ma = await miniPixels(pb, a.id);
  ok('minimap: Alkmene on Bion\'s minimap too, on the rim', ma.n > 10 && ma.r > .7, JSON.stringify(ma));

  // ============================================================== 3. two simulated members: Chloris near, Doros far in Sparta
  const topic = 'party:' + PARTY;
  // (a simulated member says it again every 4 s, as a real one beats every 8 s, until told to stop: hush(id))
  const say = (id, p) => pa.evaluate(([t, id, p]) => {
    const S = window.__sim ||= { t, last: {}, timer: setInterval(() => { for (const [i, q] of Object.entries(__sim.last)) __rtStub.deliver(__sim.t, { type: 'pos', ...q, from: i }); }, 4000) };
    S.last[id] = p; __rtStub.deliver(t, { type: 'pos', ...p, from: id });
  }, [topic, id, p]);
  const hush = (id) => pa.evaluate((id) => { if (window.__sim) delete __sim.last[id]; }, id);
  const here = await pa.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, zn: __rt.me().zone }));
  const sparta = await pa.evaluate(async () => { const T = await import('/js/terrain.js'); const p = T.PLACES.sparta; return { x: p.x, z: p.z, zn: `w.${Math.floor((p.x + T.HALF) / 1000)}.${Math.floor((p.z + T.HALF) / 1000)}` }; });
  await say(c.id, { x: here.x + 22, z: here.z - 14, w: 1, zn: here.zn });
  await say(d.id, { x: sparta.x, z: sparta.z, w: 1, zn: sparta.zn });
  const mc = await miniPixels(pa, c.id), md = await miniPixels(pa, d.id);
  ok('minimap: Chloris, 26 m away, stands on her spot (inside the rim)', mc.n > 10 && mc.r < .7 && mc.r > .2, JSON.stringify(mc));
  ok('minimap: Doros, in Sparta, on the rim', md.n > 10 && md.r > .7, JSON.stringify(md));
  ok('minimap: each member in a colour of their own', new Set([mb.k, mc.k, md.k]).size === 3, [mb.k, mc.k, md.k].join());
  // her own arrow stays on top: Chloris right on her spot leaves the middle of the minimap as it is without her
  {
    // (the minimap's pixels where her arrow is solid: its art, from the page, drawn as ui.js draws it)
    const centre = () => pa.evaluate(async () => {
      const u = /url\("?(data:[^")]+)"?\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--pi-player'))[1];
      const im = new Image(); im.src = u; await im.decode();
      const p = __g.player.pos; __g.map.drawMinimap(p, __g.player.facing, __g.world.realm);
      const c = __g.ui.minimapCanvas, W = c.width, k = document.createElement('canvas'); k.width = k.height = W;
      const kx = k.getContext('2d'); kx.imageSmoothingEnabled = false; kx.translate(W / 2, W / 2); kx.rotate(Math.PI - __g.player.facing + __g.cam.yawCur); kx.drawImage(im, -im.width / 2, -im.height / 2);
      const mask = kx.getImageData(0, 0, W, W).data, d = c.getContext('2d').getImageData(0, 0, W, W).data, out = [];
      for (let i = 0; i < mask.length; i += 4) if (mask[i + 3] === 255) out.push(d[i], d[i + 1], d[i + 2]);
      return out.join();
    });
    await say(c.id, { x: here.x + 0.3, z: here.z + 0.3, w: 1, zn: here.zn }); await sleep(300);
    await centre(); const on = await centre();
    const mOn = await miniPixels(pa, c.id);
    await say(c.id, { x: here.x + 60, z: here.z + 60, w: 1, zn: here.zn }); const off = await centre();
    ok('minimap: a member on her very spot is drawn under her own arrow (the arrow unchanged)', mOn.n > 0 && on === off, `${mOn.n} px`);
    await say(c.id, { x: here.x + 22, z: here.z - 14, w: 1, zn: here.zn });
  }
  await pa.evaluate(() => { const p = __g.player.pos; __g.map.drawMinimap(p, __g.player.facing, __g.world.realm); });
  await pa.screenshot({ path: path.join(SHOTS, 'minimap_party.png'), clip: await pa.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: Math.max(0, r.left - 30), y: Math.max(0, r.top - 20), width: r.width + 60, height: r.height + 50 }; }) });
  await pa.screenshot({ path: path.join(SHOTS, 'minimap_party_full.png') });
  // the world map, zoomed out to the whole world
  await openMap(pa);
  await pa.evaluate(async () => { for (let i = 0; i < 6; i++) { document.querySelector('#worldmap .zout').click(); await new Promise((r) => requestAnimationFrame(r)); } });
  await sleep(800);
  const wB = await mapMark(pa, b.id), wC = await mapMark(pa, c.id), wD = await mapMark(pa, d.id);
  ok('world map: Bion\'s shield and name, on his spot', wB && !wB.hidden && wB.name === 'Bion' && wB.off < 3 && /Bion, Party member, [\d.]+ km from here/.test(wB.aria), JSON.stringify(wB));
  ok('world map: Doros in Sparta, Chloris beside her', wD && !wD.hidden && wD.name === 'Doros' && wD.off < 3 && wC && !wC.hidden && wC.off < 3, JSON.stringify([wD, wC]));
  const lg = await pa.evaluate(() => { const li = document.querySelector('#worldmap .legend .lg-pm'); return li && !li.hidden ? li.textContent : null; });
  ok('world map: the legend lists "Party member"', lg === 'Party member', String(lg));
  const zs = await pa.evaluate(() => { const z = (sel) => getComputedStyle(document.querySelector(sel)).zIndex; return { layer: z('#worldmap .pm-layer'), me: z('#worldmap .mk.t-player'), marks: z('#worldmap .mapmarks'), pop: z('#worldmap .mappop') }; });
  ok('world map: the members over the places, under her own arrow and the pop-ups', zs.marks === 'auto' && +zs.layer === 1 && +zs.me === 2 && +zs.pop === 3, JSON.stringify(zs));
  await pa.evaluate(() => document.querySelector(`#worldmap .pm-mk[data-id]`)?.scrollIntoView?.());
  await pa.screenshot({ path: path.join(SHOTS, 'worldmap_party.png') });
  // a closer look round Elaia and Corinth
  await pa.evaluate(async () => { for (let i = 0; i < 2; i++) { document.querySelector('#worldmap .zin').click(); await new Promise((r) => requestAnimationFrame(r)); } document.querySelector('#worldmap .ctr').click(); });
  await sleep(800);
  await pa.screenshot({ path: path.join(SHOTS, 'worldmap_party_near.png') });
  await closeMap(pa);
  // Chloris goes down to the underworld: off both maps
  await say(c.id, { x: 12, z: -40, w: 0, zn: 'r.underworld' });
  const mc2 = await miniPixels(pa, c.id);
  ok('underworld: Chloris is known to be there, and not drawn on the minimap', mc2.n === 0 && (await pa.evaluate((id) => __g.partyMap.members().find((m) => m.id === id)?.zn, c.id)) === 'r.underworld', JSON.stringify(mc2));
  await openMap(pa);
  ok('underworld: and not on the world map (Bion and Doros still are)', !(await mapMark(pa, c.id)) && !!(await mapMark(pa, b.id)) && !!(await mapMark(pa, d.id)));
  await closeMap(pa);
  // a forged message (unsigned, or signed by someone outside the party) moves no one
  await pa.evaluate(([t, id]) => __rt._test.deliver(t, { type: 'pos', x: 0, z: 0, w: 1, zn: 'w.5.5' }, { signed: false, from: id }), [topic, d.id]);
  await pa.evaluate(([t]) => __rt._test.deliver(t, { type: 'pos', x: 0, z: 0, w: 1, zn: 'w.5.5' }, { signed: true, from: 'not-a-member' }), [topic]);
  const dNow = await pa.evaluate((id) => __g.partyMap.members().find((m) => m.id === id), d.id);
  ok('forged: an unsigned message or a stranger\'s moves no one', Math.abs(dNow.x - sparta.x) < .2 && !(await pa.evaluate(() => __g.partyMap.members().some((m) => m.id === 'not-a-member'))));

  // ============================================================== 4. Bion goes into a cave, and out
  const inCave = await pb.evaluate(async () => { const c = __g.caves.find((q) => !q.den) || __g.caves[0]; c.level ||= 1; await __g.interiors.enterCave(c); return { realm: !!__g.world.realm, zone: __rt.me().zone }; });
  const goneB = await until(pa, (id) => !__g.partyMap.members().some((m) => m.id === id && m.w), b.id, 30000);
  const mb2 = await miniPixels(pa, b.id);
  ok('cave: Bion goes in (a realm) and is gone from Alkmene\'s minimap', inCave.realm && /^r\./.test(inCave.zone) && goneB && mb2.n === 0, JSON.stringify([inCave, mb2]));
  await openMap(pa);
  ok('cave: and from her world map', !(await mapMark(pa, b.id)));
  await closeMap(pa);
  const bSees = await pb.evaluate(() => __g.partyMap.shown(__g.world.realm).length);
  ok('cave: in there, Bion\'s minimap shows none of the party (they are on the overworld)', bSees === 0, String(bSees));
  await pb.evaluate(async () => { __g.interiors.leave(); for (let i = 0; i < 100 && __g.world.realm; i++) await new Promise((r) => setTimeout(r, 100)); });
  const backB = await until(pa, (id) => __g.partyMap.members().some((m) => m.id === id && m.w), b.id, 30000);
  ok('cave: out again, he is back on her map', backB);

  // ============================================================== 5. stale, and leaving the party
  await pa.evaluate(() => { __g.partyMap.PM.stale = 12000; }); // (more than Bion's 8 s beat)
  await say(d.id, { x: sparta.x, z: sparta.z, w: 1, zn: sparta.zn }); await hush(d.id);
  const staleGone = await until(pa, (id) => !__g.partyMap.members().some((m) => m.id === id), d.id, 30000);
  const bStays = await pa.evaluate((id) => __g.partyMap.members().some((m) => m.id === id), b.id);
  ok('stale: Doros, not heard from, is dropped (Bion, who keeps talking, stays)', staleGone && bStays);
  await pa.evaluate(() => { __g.partyMap.PM.stale = 30000; });
  await say(c.id, { x: here.x + 22, z: here.z - 14, w: 1, zn: here.zn });
  const cBack = await pa.evaluate((id) => __g.partyMap.members().some((m) => m.id === id && m.w), c.id);
  await hush(c.id); await C.rpc('party_leave', { p_char: c.id });
  await pa.evaluate(() => __social.refresh());
  const cGone = await until(pa, (id) => !__g.partyMap.members().some((m) => m.id === id), c.id, 20000);
  await say(c.id, { x: here.x + 22, z: here.z - 14, w: 1, zn: here.zn });
  const cStill = await pa.evaluate((id) => __g.partyMap.members().some((m) => m.id === id), c.id);
  ok('leave: Chloris leaves the party, and is off the map (her messages no longer count)', cBack && cGone && !cStill);

  // ============================================================== 6. her own messages: a beat while still, never a stream
  {
    const n0 = await pa.evaluate((t) => __rtStub.sent.filter((m) => m.topic === t && m.payload?.type === 'pos').length, topic);
    await sleep(10000);
    const sent = await pa.evaluate((t) => __rtStub.sent.filter((m) => m.topic === t && m.payload?.type === 'pos'), topic);
    const still = sent.slice(n0);
    ok('throttle: standing still, Alkmene tells the party where she is once or twice in 10 s', still.length >= 1 && still.length <= 2, String(still.length));
    const p = still.at(-1)?.payload || {};
    ok('message: small (x, z, on the map, zone), no name in it', p.w === 1 && p.zn === here.zn && Number.isFinite(p.x) && Number.isFinite(p.z) && Object.keys(p).sort().join() === 'type,w,x,z,zn', JSON.stringify(p));
  }
  ok('real: no page errors (Alkmene)', !PA.errors.length, PA.errors[0]?.slice(0, 200));
  ok('real: no page errors (Bion)', !PB.errors.length, PB.errors[0]?.slice(0, 200));
  if (PREVIEW) {
    try {
      await mkdir(PREVIEW, { recursive: true });
      for (const f of ['minimap_party.png', 'worldmap_party.png', 'worldmap_party_near.png', 'minimap_party_full.png']) await copyFile(path.join(SHOTS, f), path.join(PREVIEW, f));
      console.log('screenshots copied to', PREVIEW);
    } catch (e) { console.log('(could not copy the screenshots:', e.message, ')'); }
  }
  await PA.ctx.close(); await PB.ctx.close();
} catch (e) {
  fail++; console.log('FAIL  (crashed) ' + (e.stack || e));
} finally {
  await browser?.close(); await browser2?.close(); await s.stop(); srv.close();
}
console.log(`PARTYMAP: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
