// WEAPONS 200 (phase 2): bake a batch's icons and take its pictures. The icon IS the game's own (weapons.js iconFor: rendered from the
// item's model with the game's ink pass, Normal grade), so icon and model match by construction; the file it writes is only a cache of
// it (the page shows it at once instead of rendering it in idle time), and tests/weapons200_models.mjs fails when a baked icon and a
// fresh render of the model differ.
//   node tools/weapons200_icons.mjs --batch w1a [--write] [--sheet out.png] [--hand out.png]
//     --write   writes js/weapons200/icons/<batch>.js (the batch's ONLY shared output besides models/<batch>.js)
//     --sheet   the contact sheet: model at the game camera's pitch, icon 48 px (x2), icon 32 px (x2), names (tools/weapons200_sheet.html)
//     --hand    each item in her hand in the game (online dev start, ?weapons200=1), a crop round her, 4 a row
//   Env: PORT (default 9896), PW_CORE, CHROMIUM (tests/jobs_testkit.mjs); for --hand: HAND_YAW (x PI from her facing), HAND_PITCH, HAND_N
import { serve, browserUp, openGame, quiet, sleep, ROOT } from '../tests/jobs_testkit.mjs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true; };
const batch = arg('--batch'); if (!batch) { console.error('--batch <name> needed'); process.exit(2); }
const PORT = +(process.env.PORT || 9896);
const { ROWS } = await import(path.join(ROOT, 'js/weapons200/data.js'));
const { batches } = await import(path.join(ROOT, 'js/weapons200/registry.js'));
const ids = batches(ROWS)[batch]; if (!ids) { console.error('no batch', batch); process.exit(2); }
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  if (arg('--write') || arg('--sheet')) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }), page = await ctx.newPage();
    page.on('pageerror', (e) => console.warn('pageerror', e.message));
    await page.goto(`http://localhost:${PORT}/tools/weapons200_sheet.html${arg('--sheet') ? '?batch=' + batch : ''}`);
    await page.waitForFunction(() => window.__ready && (!new URLSearchParams(location.search).get('batch') || window.__done), null, { timeout: 120000 });
    if (arg('--write')) {
      const icons = await page.evaluate((ids) => window.__bake(ids), ids);
      const body = ids.filter((w) => typeof icons[w] === 'string' && icons[w].startsWith('data:image/')).map((w) => `  '${w}': '${icons[w]}',`).join('\n');
      const f = path.join(ROOT, 'js/weapons200/icons', batch + '.js');
      await writeFile(f, `// WEAPONS 200, batch ${batch}: the baked icons (tools/weapons200_icons.mjs --batch ${batch} --write; never by hand): the game's own icon\n// of each item's Normal grade (weapons.js iconFor, rendered from models/${batch}.js), so the satchel shows it at once.\nexport const ICONS = {\n${body}\n};\n`);
      console.log('wrote', f, Object.keys(icons).length, 'icons', Math.round(body.length / 1024), 'KB');
      console.log('tris', JSON.stringify(await page.evaluate((ids) => window.__tris(ids), ids)));
    }
    if (arg('--sheet')) { const el = await page.$('#out'); await writeFile(arg('--sheet'), await el.screenshot({ type: 'png' })); console.log('sheet', arg('--sheet')); }
    await ctx.close();
  }
  if (arg('--hand')) {
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 100, w: 640, h: 400, label: 'hand', q: '&weapons200=1&god=1' });
    await page.waitForFunction(() => !!__g.weapons200, null, { timeout: 60000 }); await quiet(page);
    await page.evaluate(async () => { const J = __g.jobs; if (J && !J.active) await J.advance('warrior'); });
    await page.getByText('Later', { exact: true }).click({ timeout: 2000 }).catch(() => {});
    await page.evaluate(() => { const u = document.getElementById('ui'); if (u) u.style.visibility = 'hidden'; }); // (the HUD and any story panel off the picture)
    const shots = []; await sleep(1500); // (the light settles before the first crop)
    for (const w of ids.slice(0, +(process.env.HAND_N || ids.length))) {
      const r = await page.evaluate(async ([w, HAND_YAW, HAND_PITCH]) => { const g = __g, H = g.hero; H.noLocks = true; const id = g.weapons200.grant(w); if (!id) return null; H.gear.shield = null; H.stowedShield = null; g.player.equip(id); g.player.wearGear?.();
        g.storyFight = true; // (sheet only: not at peace in the town, so the weapon is in her hand, not slung on her back: main.js stowWeapons)
        if (g.cam) g.cam.zoom = .32; // (the follow camera brought in close: the weapon reads in the crop)
        if (g.cam) g.cam.yaw = g.cam.yawCur = g.player.facing + Math.PI * HAND_YAW; // (the camera swung round to her sword side)
        const P = g.player.pos; if (g.cam) g.cam.focus = { x: P.x, y: P.y + .75, z: P.z, k: 1, pitch: HAND_PITCH }; // (sheet only: low, near level, so a one-hander held at her side reads against her)
        return id; }, [w, +(process.env.HAND_YAW ?? -.4), +(process.env.HAND_PITCH ?? .25)]);
      await sleep(900);
      const box = await page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += 1; v.project(g.R.camera); const c = document.querySelector('canvas'), b = c.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; });
      const S = 150; shots.push(await page.screenshot({ type: 'png', timeout: 120000, clip: { x: Math.max(0, box.x - S / 2), y: Math.max(0, box.y - S / 2), width: S, height: S } }));
      if (!r) console.warn('no grant', w);
    }
    if (errors.length) console.warn('page errors', errors.slice(0, 3));
    // one strip of the crops, 4 a row (sharp: a canvas in a blank page)
    const pg = await ctx.newPage(); await pg.setContent('<canvas id=c></canvas>');
    const png = await pg.evaluate(async (list) => { const S = 150, cols = 4, c = document.getElementById('c'); c.width = cols * S; c.height = Math.ceil(list.length / cols) * S; const x = c.getContext('2d');
      for (let i = 0; i < list.length; i++) { const im = new Image(); await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + list[i]; }); x.drawImage(im, (i % cols) * S, Math.floor(i / cols) * S); }
      return c.toDataURL('image/png').split(',')[1]; }, shots.map((b) => b.toString('base64')));
    await writeFile(arg('--hand'), Buffer.from(png, 'base64')); console.log('hand', arg('--hand'));
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }
