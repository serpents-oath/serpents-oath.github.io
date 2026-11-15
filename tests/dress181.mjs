// dress181 (Roy 15.11): the starting clothes, in the real game (headless Chromium):
//   under    "in many of the clothes you keep seeing the black dress underneath": with a body piece of armour on (every body piece
//            of the catalogue and of the jobs, both bodies), no part of the black battle dress is drawn (models.js setDress:
//            under armour the bare body's linen wrap, the loincloth's panels folded away), whichever order the armour and the
//            dress are put on in: the world (the Player), the satchel's figure online (stillpic) and in the campaign (pvstill),
//            the select screen / inspect / other players and their baked far figures (heroes.js wearGear + setDress, as
//            avatars.js dress() makes the rig avlod bakes); ?under181=0 shows the dress again (the check is a real one)
//   stats    the three creation outfits (white, leather, dark) carry exactly the same numbers
//   dispose  online the creation outfit is an ordinary piece: sold at a shop (the sale list) and thrown (toss) once it is off,
//            kept while worn (take it off first); the chosen outfit is handed over with a new world only (onlineSave), never
//            given back after it was sold; the old battle_dress is still swapped for it; the trade window offers it. The
//            campaign's two dresses stay her keepsakes.
//   look     the three starting clothes each wear their own painted materials (startwear.js: the white linen, the black cloth,
//            the leather), on both bodies: every visible part of the outfit is a textured toon material the rig batch packs in
//            its atlas (no cut-out, no shader of its own: no draw call added), each texture at most 48 x 48; the three looks
//            share none; the campaign's Val in her home clothes wears the very same white; ?wear181=0 gives the old ones; the
//            satchel icons of the three differ. SHOTS=<dir>: the creation screen with the new clothes (dress181_creation_after)
//   PORT=10181 node tests/dress181.mjs [under|stats|dispose|look]   (serves this folder itself)
// Prints one line per check and "DRESS181: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10181), SHOTS = process.env.SHOTS || '';
const frames = (page, n) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
// in the page: is any part of the battle dress drawn on rig r (a war part, not a gear socket, visible up to the root)? A part
// of hers worn as the bare body's (userData.bm0: the hip in the linen wrap, models.js bareBody) is not the dress
const WAR = `window.__war = (r) => {
  const sock = new Set((r.warParts || []).filter((o) => /^gearSock/.test(o.name || '')));
  const up = (o) => { for (let p = o; p && p !== r.root; p = p.parent) { if (sock.has(p)) return false; if (!p.visible) return false; } return true; };
  const shown = []; for (const o of r.warParts || []) { if (sock.has(o)) continue; let any = false; o.traverse((m) => { if (m.isMesh && !m.userData.outline && !m.userData.bm0 && up(m)) any = true; }); if (any) shown.push(o.name || o.type); }
  return shown.length;
}`;
const BODIES = `async () => {
  const W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), ids = new Set();
  for (const b of Object.values(C.BASES)) if (b.cat === 'body') { try { const id = C.makeId(b.id, b.lvl || 1); if (W.itemOf(id)?.slot === 'body') ids.add(id); } catch {} }
  for (const [id, x] of Object.entries(W.GEAR)) if (x.slot === 'body' && !x.outfit) ids.add(id);
  return [...ids];
}`;

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  if (want('under') || want('stats') || want('dispose')) {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 60, w: 480, h: 300, q: '&gfx=low&god=1', label: 'online' });
    await quiet(page); await page.evaluate(WAR);
    if (want('under')) {
      // the select screen, inspect, other players and the baked far figures: heroes.js (makeHero + wearGear + setDress)
      const R = await page.evaluate(async (BODIES) => {
        const ids = await (0, eval)(`(${BODIES})`)(), H = await import('/js/online/heroes.js'), M = await import('/js/models.js'), W = await import('/js/weapons.js');
        const out = { n: ids.length, bad: [], badRev: [], fams: new Set(), dress0: 0 };
        for (const body of ['f', 'm']) {
          const look = { body, hair: body === 'f' ? 'f_braids' : 'm_crop', skin: 'skin_2', outfit: body === 'f' ? 'f_dark_dress' : 'm_dark_chiton', weapon: 'sword' };
          const r = H.makeHero(look, { weapon: false });
          H.wearGear(r, { body: null }, {}); M.setDress(r, 'war'); out.dress0 += __war(r) > 0 ? 1 : 0; // (the battle dress itself still shows when worn alone)
          let worn = { body: null };
          for (const id of ids) {
            worn = H.wearGear(r, { body: id }, worn); M.setDress(r, 'war'); // (avatars.js dress(): the gear, then the dress they say)
            if (__war(r)) out.bad.push(body + ':' + id);
            out.fams.add(W.itemOf(id)?.family || W.itemOf(id)?.setId || id.split(/[~_]/)[1]);
          }
          // the other order: the dress first, the armour after (equipGear alone)
          const r2 = H.makeHero(look, { weapon: false }); M.setDress(r2, 'war');
          for (const id of ids.slice(0, 12)) { M.equipGear(r2, 'body', W.makeGearModel(id)); if (__war(r2)) out.badRev.push(body + ':' + id); }
          M.equipGear(r2, 'body', null); out.backAfterOff = __war(r2) > 0;
        }
        out.fams = out.fams.size; return out;
      }, BODIES);
      ok(`heroes (select / inspect / other players / baked figures): no part of the black dress under any body armour, both bodies (${R.n} pieces, ${R.fams} families)`, R.n >= 20 && !R.bad.length, R.bad.slice(0, 8));
      ok('heroes: armour put on over the dress already worn (equipGear after setDress) hides it too', !R.badRev.length, R.badRev);
      ok('heroes: the battle dress itself (no armour) is still drawn, and comes back when the armour comes off', R.dress0 === 2 && R.backAfterOff);
      // the world: the Player's own wearGear, and the satchel's figure (stillpic)
      const Wd = await page.evaluate(async () => {
        const g = __g, out = {};
        g.player.hero.gear = { ...(g.player.hero.gear || {}), body: 'muscle_cuirass' }; g.player.hero.gearOwned.push('muscle_cuirass'); g.player.wearGear();
        out.world = __war(g.player.rig); out.kind = g.player.rig.dressKind;
        try { localStorage.setItem('so_invside', '1'); localStorage.setItem('so_invside_on', '1'); } catch {}
        g.openInv?.(); for (let i = 0; i < 60 && !(await import('/js/online/stillpic.js')).stillState().rig; i++) await new Promise((r) => setTimeout(r, 100));
        const st = (await import('/js/online/stillpic.js')).stillState().rig; out.pv = st ? __war(st) : -1;
        g.closeInv?.(); g.ui?.closeAll?.();
        return out;
      });
      ok('world (online): the heroine in a cuirass shows none of the black dress', Wd.world === 0 && Wd.kind === 'war', Wd);
      ok('preview (online satchel figure): none of the black dress under the cuirass', Wd.pv === 0, Wd);
    }
    if (want('stats')) {
      const S = await page.evaluate(async () => {
        const W = await import('/js/weapons.js'), A = await import('/js/online/appearance.js');
        const pick = (x) => JSON.stringify({ bonus: x.bonus, authBonus: x.authBonus, affixes: x.affixes, minLevel: x.minLevel, ilvl: x.ilvl, rarity: x.rarity, grade: x.grade, slot: x.slot });
        const ids = Object.values(A.OUTFIT_ITEM); return { ids, rows: ids.map((id) => pick(W.GEAR[id])), names: ids.map((id) => W.GEAR[id].name) };
      });
      ok('stats: the three creation outfits carry exactly the same numbers', S.ids.length === 3 && new Set(S.rows).size === 1, S.rows);
      ok('stats: each has its name in he / en / es', S.names.every((n) => n.he && n.en && n.es), S.names);
    }
    if (want('dispose')) {
      const D = await page.evaluate(async () => {
        const g = __g, H = g.hero, Dp = await import('/js/dispose.js'), P = await import('/js/online/play.js'), T = await import('/js/online/trade.js'), out = {};
        for (const id of ['val_dress', 'leather_chiton', 'dark_chiton']) if (!H.gearOwned.includes(id)) H.addGear(id);
        H.gear.body = 'dark_chiton'; g.player.wearGear();
        out.worn = Dp.disposeInfo(H, 'dark_chiton'); out.spare = Dp.disposeInfo(H, 'leather_chiton');
        out.sale = g.shops.sellList().filter((x) => /chiton|val_dress/.test(x.id)).map((x) => x.id + ':' + x.each);
        out.never = ['val_dress', 'leather_chiton', 'dark_chiton'].filter((id) => T.NEVER.has(id));
        out.battle = Dp.disposeInfo(H, 'battle_dress').sell?.key;
        // the throw: the real toss (the satchel's drag out)
        const n0 = H.copies('leather_chiton'); out.tossed = await g.toss.toss('leather_chiton', 1).catch((e) => 'err ' + e); out.n1 = H.copies('leather_chiton'); out.n0 = n0;
        // off: the bare body (never nothing), and then it can go too
        H.gear.body = null; g.player.wearGear(); out.bare = g.player.rig.dressKind; out.offInfo = Dp.disposeInfo(H, 'dark_chiton');
        // onlineSave: a new world gets the chosen outfit; a world that sold it does not get it back; the old battle dress is swapped
        const row = { appearance: { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_dark_dress', weapon: 'sword' }, level: 5, exp: 0, hp: 50, mp: 20, drachma: 10, world: {} };
        const fresh = P.onlineSave(row, []).hero;
        const sold = P.onlineSave({ ...row, world: { hero: { gearOwned: ['village_blade_x'], gear: { body: null } } } }, []).hero;
        const legacy = P.onlineSave({ ...row, world: { hero: { gearOwned: ['battle_dress', 'leather_chiton'], gear: { body: 'battle_dress' } } } }, []).hero;
        out.save = { fresh: [fresh.gearOwned, fresh.gear.body], sold: [sold.gearOwned, sold.gear.body], legacy: [legacy.gearOwned, legacy.gear.body] };
        return out;
      });
      ok('dispose (online): the worn outfit stays while worn ("take it off first"), as any worn piece', D.worn.drop?.key === 'worn' && D.worn.sell?.key === 'worn', D.worn);
      ok('dispose (online): a spare creation outfit can be thrown and sold (no "bound" reason)', !D.spare.drop && !D.spare.sell, D.spare);
      ok('dispose (online): the shop\'s sale list offers the spare outfits (not the worn one)', D.sale.some((s) => s.startsWith('leather_chiton:')) && D.sale.some((s) => s.startsWith('val_dress:')) && !D.sale.some((s) => s.startsWith('dark_chiton:')), D.sale);
      ok('dispose (online): the trade window\'s never-list holds none of the creation outfits', !D.never.length, D.never);
      ok('dispose (online): thrown through the satchel, it leaves the satchel', D.tossed === true && D.n1 === D.n0 - 1, { tossed: D.tossed, n0: D.n0, n1: D.n1 });
      ok('dispose (online): taken off, the body slot is the bare body (never nothing), and the outfit can then be thrown and sold', D.bare === 'bare' && !D.offInfo.drop && !D.offInfo.sell, { bare: D.bare, off: D.offInfo });
      ok('dispose (online): the old battle dress stays bound', D.battle === 'heir', D.battle);
      ok('onlineSave: a new world is given the chosen outfit, worn', D.save.fresh[0].includes('dark_chiton') && D.save.fresh[1] === 'dark_chiton', D.save.fresh);
      ok('onlineSave: a world that sold or traded it away does not get it back', !D.save.sold[0].includes('dark_chiton') && D.save.sold[1] === null, D.save.sold);
      ok('onlineSave: the old battle dress is still swapped for the chosen outfit; another outfit she holds stays', D.save.legacy[0].includes('dark_chiton') && !D.save.legacy[0].includes('battle_dress') && D.save.legacy[0].includes('leather_chiton') && D.save.legacy[1] === 'dark_chiton', D.save.legacy);
    }
    ok('online: no page errors', !errors.length, errors.slice(0, 3));
    await ctx.close();
  }
  if (want('under') || want('dispose')) {
    // the campaign: her world rig and the satchel's figure (pvstill) in a cuirass; her two dresses stay keepsakes
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, w: 480, h: 300, q: '&gfx=low&god=1', label: 'campaign' });
    await quiet(page); await page.evaluate(WAR);
    const C = await page.evaluate(async () => {
      const g = __g, H = g.hero, out = {}, Dp = await import('/js/dispose.js');
      if (!H.gearOwned.includes('muscle_cuirass')) H.addGear('muscle_cuirass'); H.gear.body = 'muscle_cuirass'; g.player.wearGear();
      out.world = __war(g.player.rig);
      try { localStorage.setItem('so_invside', '1'); localStorage.setItem('so_invside_on', '1'); } catch {}
      g.openInv?.(); const PV = await import('/js/pvstill.js'); for (let i = 0; i < 60 && !PV.campaignStillState().rig; i++) await new Promise((r) => setTimeout(r, 100));
      const r = PV.campaignStillState().rig; out.pv = r ? __war(r) : -1;
      out.keep = ['val_dress', 'battle_dress'].map((id) => Dp.disposeInfo(H, id).sell?.key);
      return out;
    });
    ok('world (campaign): Val in a cuirass shows none of the black dress', C.world === 0, C);
    ok('preview (campaign satchel figure, pvstill): none of the black dress under the cuirass', C.pv === 0, C);
    ok('campaign: her two dresses stay her story\'s keepsakes (unchanged)', C.keep.every((k) => k === 'heir'), C.keep);
    ok('campaign: no page errors', !errors.length, errors.slice(0, 3));
    await ctx.close();
    // the switch: ?under181=0 puts the battle dress back under armour (the checks above are real ones)
    const o = await openGame(browser, PORT, { mode: 'online', lvl: 30, w: 320, h: 200, q: '&gfx=low&god=1&under181=0', label: 'off' });
    await o.page.evaluate(WAR);
    const off = await o.page.evaluate(() => { const g = __g; g.player.hero.gear = { ...(g.player.hero.gear || {}), body: 'muscle_cuirass' }; g.player.hero.gearOwned.push('muscle_cuirass'); g.player.wearGear(); return __war(g.player.rig); });
    ok('?under181=0: the black dress is drawn under the cuirass again, as before', off > 0, off);
    await o.ctx.close();
  }
  if (want('look')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    const LOOK = async (q) => {
      await page.goto(`http://localhost:${PORT}/tests/dress181_sheet.html?rows=white&bodies=f&up=1${q}`, { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__done, null, { timeout: 300000 });
      return page.evaluate(async () => {
        const H = await import('/js/online/heroes.js'), M = await import('/js/models.js'), W = await import('/js/weapons.js'), out = { looks: {}, bad: [], big: [], val: null };
        const shown = (r, o) => { for (let p = o; p && p !== r.root; p = p.parent) if (!p.visible) return false; return true; };
        const mats = (r) => { const s = new Set(); for (const p of [...r.homeParts, ...(r.toneParts || []), ...(r.wearOwn || [])]) p.traverse((o) => { if (o.isMesh && !o.userData.outline && o.userData.wear && shown(r, o)) s.add(o.material); }); return s; };
        for (const body of ['f', 'm']) for (const [look, outfit] of [['home', body === 'f' ? 'f_white_dress' : 'm_white_chiton'], ['leather', body === 'f' ? 'f_leather_dress' : 'm_leather_chiton'], ['dark', body === 'f' ? 'f_dark_dress' : 'm_dark_chiton']]) {
          const r = H.makeHero({ body, hair: body === 'f' ? 'f_braids' : 'm_crop', skin: 'skin_2', outfit, weapon: 'sword' }, { weapon: false }), ms = [...mats(r)];
          out.looks[body + ':' + look] = ms.map((m) => m.userData.wear181 || 'plain');
          for (const m of ms) {
            if (!m.userData.wear181 || !m.map || !m.isMeshToonMaterial || m.alphaTest || m.transparent || m.onBeforeCompile !== Object.getPrototypeOf(Object.getPrototypeOf(m)).onBeforeCompile) out.bad.push(body + ':' + look + ':' + (m.userData.wear181 || m.color?.getHexString()));
            const im = m.map?.image; if (im && (im.width > 48 || im.height > 48)) out.big.push(m.userData.wear181 + ' ' + im.width + 'x' + im.height);
          }
        }
        const v = M.makeV(); M.setOutfit(v, 'home'); const f = H.makeHero({ body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_white_dress', weapon: 'sword' }, { weapon: false });
        const key = (r) => [...mats(r)].map((m) => m.userData.wear181 || m.uuid).sort().join(',');
        out.val = key(v) === key(f) && key(v).includes('home:skirt');
        out.icons = ['val_dress', 'leather_chiton', 'dark_chiton'].map((id) => W.GEAR[id].iconURL());
        out.stat = (await import('/js/startwear.js')).WEAR181.on;
        return out;
      });
    };
    const A = await LOOK('');
    const sets = Object.fromEntries(Object.entries(A.looks).map(([k, v]) => [k, new Set(v)]));
    ok('look: every visible part of each starting outfit wears its look\'s own painted material, both bodies (no flat colour)', Object.values(A.looks).every((v) => v.length >= 5) && !A.bad.length, { bad: A.bad, n: Object.fromEntries(Object.entries(A.looks).map(([k, v]) => [k, v.length])) });
    ok('look: plain textured toon materials the rig batch packs in its atlas (no cut-out, no shader of its own), each texture at most 48 x 48', !A.bad.length && !A.big.length, A.big);
    ok('look: the white, the leather and the dark share no material (three materials, not one in three tones)', ['f', 'm'].every((b) => ['home', 'leather', 'dark'].every((x, i, a) => a.every((y) => x === y || ![...sets[b + ':' + x]].some((m) => sets[b + ':' + y].has(m))))));
    ok('look: the campaign\'s Val in her home clothes wears the very same white dress as an online woman', A.val === true);
    ok('look: the three satchel icons differ', A.icons.every(Boolean) && new Set(A.icons).size === 3);
    const B = await LOOK('&wear181=0');
    ok('?wear181=0: the old clothes (no painted starting materials)', B.stat === false && Object.values(B.looks).every((v) => !v.some((x) => x !== 'plain')), B.looks);
    ok('look: no page errors', !errors.length, errors.slice(0, 3));
    await ctx.close();
    if (SHOTS) { // the creation screen, the outfit row on the black cloth (js/online/sanctuary.js, as tests/creator_preview.mjs opens it)
      const c2 = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const pg = await c2.newPage();
      await c2.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
      await pg.goto(`http://localhost:${PORT}/index.html?mode=online&lang=en&hour=10`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await pg.waitForFunction(() => document.querySelector('#title'), null, { timeout: 120000 });
      await pg.evaluate(async () => {
        const S = await import('/js/online/sanctuary.js'), ui = document.getElementById('ui');
        for (const t of [...document.querySelectorAll('#title')]) t.remove();
        const rpc = async (fn, a) => (fn === 'create_character' ? { id: 'c-new', slot: 0, name: a.p_name, appearance: a.p_appearance, level: 1 } : 'AVAILABLE');
        window.__san = S.openSanctuary(ui, { client: { user: { id: 'u-test', username: 'Tester' }, select: async () => [], rpc, signOut: async () => {} }, hour: 10 });
      });
      await pg.waitForSelector('#title.sanct .splace[data-slot="0"]', { timeout: 60000 });
      for (let i = 0; i < 3 && !(await pg.$('#title .cpanel')); i++) { await pg.click('#title .splace[data-slot="0"]'); await pg.waitForTimeout(300); }
      await pg.waitForSelector('#title .cpanel', { timeout: 15000 });
      const pick = process.env.OUTFIT || 'f_dark_dress'; await pg.click(`#title .chip[data-row="outfit"][data-v="${pick}"]`).catch(() => {});
      await pg.waitForTimeout(4000);
      await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, 'dress181_creation_after.jpg'), await pg.screenshot({ type: 'jpeg', quality: 82 })); console.log('      shot dress181_creation_after.jpg');
      await c2.close();
    }
  }
} finally {
  await browser.close(); srv.close();
}
const { pass, fail } = tally();
console.log(`DRESS181: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
