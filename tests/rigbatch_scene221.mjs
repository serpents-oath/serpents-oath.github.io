// bugs221 (Roy 21.11: "the character starts completely black until hit", "monsters disappear completely", a transparent NPC):
// js/rigbatch.js's pools (one SkinnedMesh per shared material, RBPOOL) outlived the home screen's title scene. That scene is drawn
// while the world loads (main.js 'loading' draws g.scene), so its rigs made pools there; main.js startGame then makes a new scene,
// and every rig of the world that joined such a pool hid its own merged parts and was drawn by a pool mesh left in the old scene:
// not drawn at all. The check: the title scene drawn some frames (pools made there), Continue, and in the world every pooled part
// belongs to a pool that is in the scene drawn.
// PORT=8790 node tests/rigbatch_scene221.mjs   (starts its own static server; one headless Chromium, 960x540)
import { ROOT, serve, browserUp, sleep, ok, tally } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 8790);
const rec = { v: 2, wh: 5018, hero: { level: 7 }, story: { ch: 'ch2', done: [] }, stage: 1, flags: {}, discovered: [], pt: 1000, t: Date.now() - 60000, sum: { ch: 'ch2', lv: 7, area: { he: 'x', en: 'Elaia' } }, campaignDifficulty: { id: 'hero', locked: true, selectedAt: new Date().toISOString(), configVersionAtSelection: 1 } }; // (Roy 03.12: a save carries its permanent difficulty, else Continue asks for it)
const server = await serve(ROOT, PORT), browser = await browserUp();
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  await page.goto(`http://localhost:${PORT}/index.html?lang=en&hour=11&mouse=0&nohow=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('serpents-oath-lang', 'en'); localStorage.setItem('serpents-oath-player', JSON.stringify({ music: false, sfx: false, t: 1, how: 1 })); localStorage.setItem('serpents-oath-save-1', JSON.stringify(s)); }, rec);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#title [data-a=continue]', { timeout: 180000 });
  await sleep(1500);
  // the title scene drawn by the main view for some frames, as a fast PC does while the world loads
  const t = await page.evaluate(async () => { const g = window.__g; for (let i = 0; i < 40; i++) { g.R.render(g.scene); await new Promise((r) => requestAnimationFrame(r)); } return { pools: g.scene.children.filter((c) => c.userData.rbPool).length }; });
  ok('title scene: pools made there (the case set up)', t.pools > 0, t);
  await page.click('[data-a=continue]'); await sleep(400); await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__g?.state === 'play' && window.__g.player?.rig, null, { timeout: 300000 });
  // until the hero joined the pools (a few frames on a fast PC; this sandbox draws ~2 frames a second)
  await page.waitForFunction(() => { let n = 0; window.__g.player.rig.root.traverse((o) => { if (o.userData.inPool) n++; }); return n > 0; }, null, { timeout: 200000, polling: 500 }).catch(() => {});
  await sleep(3000);
  const r = await page.evaluate(() => {
    const g = window.__g, out = { hero: null, rigs: 0, stale: 0, staleRigs: [] };
    const look = (root) => { let n = 0, st = 0; root.traverse((o) => { if (o.userData.rbProxy && o.userData.inPool) { n++; const P = o.geometry.userData.pl?.P; if (P && P.mesh.parent !== g.scene) st++; } }); return { pooled: n, stale: st }; };
    out.hero = look(g.player.rig.root);
    g.scene.traverse((o) => { const b = o.userData.rb; if (b && typeof b === 'object') { out.rigs++; const L = look(o); if (L.stale) { out.stale++; if (out.staleRigs.length < 8) out.staleRigs.push((o.name || '?') + ':' + L.stale + '/' + L.pooled); } } });
    return out;
  });
  ok('world: the hero is drawn through pools', r.hero.pooled > 0, r.hero);
  ok('world: no pooled part is drawn by a pool outside the scene drawn (hero, monsters, townsfolk)', r.stale === 0 && r.hero.stale === 0, r);
} finally { await browser.close(); server.close(); }
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
