// itemicons (Roy 19.11: "the items' icons are not always visible, I don't understand why"): weapons.js iconFor in a real browser
// (headless Chromium, a page on this folder's own server; no game started). Two ways an icon came out empty and stayed so:
//   early     an item asked for before its catalog registered it (WEAPONS 200: weapons200/online.js loads after the satchel,
//             the HUD or a shop may already ask) got the lettered stand-in, cached for good; now the stand-in is drawn again a
//             little later, the cache takes the real icon and the "so:icon" event names every id it was asked by (with @level)
//   lost      the icon renderer's WebGL context lost (here: too many contexts, the browser drops the oldest; on a real PC also
//             a driver reset or the GPU process restarting) drew fully transparent icons, cached for good; now a lost context
//             is never drawn on (a new renderer is made) and an empty picture is never kept
//   pump      an item whose drawing throws gives its stand-in and the icons queued after it still come (the pump is also
//             guarded now so a throw can never leave it marked running; on master this check fails through the lost context)
//   PORT=10973 node tests/itemicons.mjs
// Prints one line per check and "n passed, m failed"; exits 1 on any failure.
import { serve, browserUp, ok, tally, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10973);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.route(`http://127.0.0.1:${PORT}/__itemicons`, (rt) => rt.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>' }));
  await page.goto(`http://127.0.0.1:${PORT}/__itemicons`);
  const r = await page.evaluate(async () => {
    const W = await import('/js/weapons.js');
    const opaque = async (u) => { if (!u) return -1; const im = new Image(); await new Promise((r) => { im.onload = r; im.onerror = r; im.src = u; }); if (!im.naturalWidth) return -1; const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    // early: asked (with an item level, as the satchel does) before WEAPONS 200 registered it
    const events = []; document.addEventListener('so:icon', (e) => events.push(e.detail));
    const early = await W.iconFor('sa_wpn_0001@12'), standIn = await W.iconFor('s_not_an_item');
    out.earlyIsStandIn = early === standIn;
    const { registerWeapons200 } = await import('/js/weapons200/online.js');
    out.registered = registerWeapons200();
    const baked = W.EXTRA_ICONS.sa_wpn_0001?.();
    for (let i = 0; i < 100 && !events.some((d) => d.id === 'sa_wpn_0001'); i++) await wait(200);
    const ev = events.find((d) => d.id === 'sa_wpn_0001');
    out.eventCame = !!ev; out.eventUrlBaked = !!ev && ev.url === baked; out.eventIds = ev?.ids || null;
    out.cacheNowBaked = (await W.iconFor('sa_wpn_0001@12')) === baked && (await W.iconFor('sa_wpn_0001')) === baked;
    // lost: the renderer drew one icon, then the page makes more WebGL contexts than the browser keeps
    out.first = await opaque(await W.iconFor('village_spear'));
    const keep = []; for (let i = 0; i < 20; i++) { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (gl) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } keep.push(c); }
    await wait(300);
    out.afterLoss = [];
    for (const id of ['village_blade', 'keres_scythe', 'tide_trident']) out.afterLoss.push(await opaque(await W.iconFor(id)));
    // pump: an item whose model throws gives its stand-in, and the icons queued after it still come
    W.ITEMS.zz_throws = { id: 'zz_throws', name: { en: 'x' }, kind: 'mat' }; W.EXTRA_ICONS.zz_throws = () => { throw new Error('test: a broken model'); };
    const [a, b] = await Promise.race([Promise.all([W.iconFor('zz_throws'), W.iconFor('shield_round')]), wait(30000).then(() => [null, null])]);
    out.throwStandIn = await opaque(a); out.afterThrow = await opaque(b);
    return out;
  });
  ok('early: an item asked for before it was registered gets the stand-in at first', r.earlyIsStandIn, r);
  ok('early: WEAPONS 200 registered', r.registered > 100, r.registered);
  ok('early: its real icon comes later ("so:icon", the baked picture)', r.eventCame && r.eventUrlBaked, { came: r.eventCame, baked: r.eventUrlBaked });
  ok('early: the event names the id the window asked with (@level) too', Array.isArray(r.eventIds) && r.eventIds.includes('sa_wpn_0001@12'), r.eventIds);
  ok('early: iconFor now gives the real icon, with and without the level', r.cacheNowBaked);
  ok('lost: the first icon is drawn', r.first > 20, r.first);
  ok('lost: after the browser dropped the renderer\'s context, new icons are still drawn (none empty)', r.afterLoss.every((n) => n > 20), r.afterLoss);
  ok('pump: a model that throws gives a stand-in, not nothing', r.throwStandIn > 20, r.throwStandIn);
  ok('pump: the icon queued after it still comes', r.afterThrow > 20, r.afterThrow);
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
