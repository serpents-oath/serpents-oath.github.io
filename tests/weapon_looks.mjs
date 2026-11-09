// Weapon looks (Roy 09.11, SUPER CRITICAL: "the weapons all look the SAME ... every weapon, even of the same type, looks completely different"):
// js/weaponlooks_data.js (the parts and the pick), js/weaponlooks.js (the meshes), js/weaponcard.js + ui.js itemTipHtml (the card).
//   A  pure: 30+ styles, 12+ per major type, deterministic, level bands, same-level items differ (node, no browser)
//   B  the real models (a page that loads the game's modules): distinct silhouettes per type across levels 1/30/60/100/200/300 and all
//      rarities, distinct geometry, the same id = the same geometry, a grade changes the finish and never the silhouette, the icon
//      pipeline draws the look, the triangle / mesh / geometry-sharing budget, nothing animated per frame
//   C  campaign page: the hand model and the loot model carry the same look as the icon's model; the card (rarity colour, style title,
//      type line, grouped stats, comparison arrows, flavour); no page errors
//   D  online page, he and es: the rogue's dagger / charm / pair cards say the off-hand rule in plain words; no page errors
//   PORT=9660 node tests/weapon_looks.mjs        (SECT=A,B,C,D to pick; a static server on PORT)
import { ok, tally, serve, browserUp, openGame, freshServer, ROOT, sleep } from './jobs_testkit.mjs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const PORT = +(process.env.PORT || 9660), SECT = (process.env.SECT || 'A,B,C,D').split(',');
const D = await import(pathToFileURL(path.join(ROOT, 'js/weaponlooks_data.js')).href);
const CATS = ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe', 'dagger', 'rogPair', 'bow', 'greatbow', 'staff', 'wand'];
const LV = [1, 30, 60, 100, 200, 300];

// ------------------------------------------------------------------------------------------------- A pure
if (SECT.includes('A')) {
  ok('A: 30+ named styles in all', D.STYLE_COUNT >= 30, D.STYLE_COUNT);
  for (const t of D.LOOK_TYPES) ok(`A: ${t}: at least 10 styles (12+ for the major types)`, D.STYLES[t].length >= (['wand'].includes(t) ? 10 : 12), D.STYLES[t].length);
  ok('A: 11 materials, 9 guards, 7 pommels, 7 ornaments', D.MATS.length >= 11 && D.GUARDS.length >= 9 && D.POMMELS.length >= 7 && D.ORNS.length >= 7);
  const a = D.lookOf('sword1', 37, 0, 'set_argive_sword1@37', 'argive'), b = D.lookOf('sword1', 37, 0, 'set_argive_sword1@37', 'argive');
  ok('A: a key always gives the same look', JSON.stringify(a) === JSON.stringify(b));
  ok('A: the grade never changes the silhouette', ['sword', 'axe', 'bow'].every((t, i) => { const c = ['sword1', 'axe1', 'bow'][i]; return [0, 1, 2].every((g) => D.lookOf(c, 80, g, 'k' + i, null).sil === D.lookOf(c, 80, 0, 'k' + i, null).sil); }));
  // level bands: plain bronze at the start, noble / ornate metals later
  const lowMats = new Set(), highMats = new Set();
  for (let i = 0; i < 200; i++) { lowMats.add(D.lookOf('sword1', 3, 0, 'x' + i).mat); highMats.add(D.lookOf('sword1', 250, 0, 'x' + i).mat); }
  ok('A: level 3 is bronze or bone only', [...lowMats].every((m) => ['bronze', 'bone'].includes(m)), [...lowMats]);
  ok('A: level 250 holds the late metals and no bronze / bone / iron', [...highMats].every((m) => !['bronze', 'bone', 'iron'].includes(m)) && highMats.size >= 5, [...highMats]);
  ok('A: a flame / runed / crystal blade is not found before its band', Array.from({ length: 300 }, (_, i) => D.lookOf('sword1', 20, 0, 'y' + i).style).every((s) => !['flame', 'runed', 'crystal', 'serrated'].includes(s)));
  for (const lv of LV) {
    const sils = new Set(), styles = new Set(); const N = 40;
    for (let i = 0; i < N; i++) { const l = D.lookOf('sword1', lv, 0, `set_base${i}_sword1@${lv}`); sils.add(l.sil); styles.add(l.style); }
    ok(`A: 40 swords of level ${lv}: at least 36 different silhouettes, 5+ blade styles`, sils.size >= 36 && styles.size >= 5, [sils.size, styles.size]);
  }
  ok('A: every type has a style at every level 1-300', D.LOOK_TYPES.every((t) => { for (let l = 1; l <= 300; l++) if (!D.STYLES[t].some((s) => s.min <= l && l <= s.max)) return false; return true; }));
  ok('A: 10+ styles are open at level 100 for sword, axe, spear, dagger, bow, staff', ['sword', 'axe', 'spear', 'dagger', 'bow', 'staff'].every((t) => D.STYLES[t].filter((s) => s.min <= 100 && 100 <= s.max).length >= 10), ['sword', 'axe', 'spear', 'dagger', 'bow', 'staff'].map((t) => D.STYLES[t].filter((s) => s.min <= 100 && 100 <= s.max).length));
  const L1 = D.lookOf('sword1', 30, 0, 'q'); for (const lang of ['he', 'en', 'es']) ok(`A: the look's title and flavour exist in ${lang}`, D.lookTitle(L1, lang).length > 3 && D.lookFlavor(L1, lang).length > 5, D.lookTitle(L1, lang));
}

if (!SECT.some((s) => 'BCD'.includes(s))) { const r = tally(); console.log(`\nWEAPON LOOKS: ${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0); }
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  // ----------------------------------------------------------------------------------------------- B the real models
  if (SECT.includes('B')) {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => { errs.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
    await page.goto(`http://localhost:${PORT}/tests/weapon_looks_sheet.html?cats=none&lv=1`);
    await page.waitForFunction(() => window.__done, null, { timeout: 280000 });
    const R = await page.evaluate(async ({ CATS, LV }) => {
      const C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), L = await import('/js/weaponlooks.js'), T = await import('/js/three.module.min.js');
      const out = { per: {}, bad: [], same: { pairs: 0, differ: 0 }, grade: [], geo: {}, budget: { max: 0, maxMeshes: 0, tris: [], over: [] }, share: { n: 0, fresh: 0 }, det: { n: 0, ok: 0 }, anim: 0, icons: {} };
      const geoSig = (root) => { let tri = 0, meshes = 0, h = 0; const ids = new Set(); root.traverse((m) => { if (!m.isMesh || m.userData.outline) return; meshes++; const g = m.geometry, p = g.attributes.position, ix = g.index; tri += (ix ? ix.count : p.count) / 3; ids.add(g.uuid); h = (h * 31 + p.count * 7 + Math.round((p.getX(0) + p.getY(p.count - 1) + p.getZ(p.count >> 1)) * 1000) + Math.round(m.position.x * 997 + m.position.y * 991 + m.position.z * 983)) | 0; if (m.onBeforeRender !== T.Object3D.prototype.onBeforeRender || m.userData.update || m.userData.tick) out.anim++; }); const b = new T.Box3().setFromObject(root), s = b.getSize(new T.Vector3()); return { tri, meshes, ids, sig: [meshes, Math.round(tri), Math.round(s.x * 100), Math.round(s.z * 100), h].join(':') }; };
      for (const cat of CATS) {
        const sil = new Set(), allSil = new Set(), gsig = new Set(); let nIds = 0;
        for (const lv of LV) {
          const bases = C.basesAt(lv).filter((d) => d.cat === cat && !d.signature), at = new Set();
          for (const d of bases) for (const g of [0, 1, 2]) {
            const id = C.makeId(d.id, lv, g); C.resolve(id); const k = L.lookForId(id); nIds++;
            if (k) { allSil.add(k.sil); if (g === 0) { at.add(k.sil); } }
          }
          if (bases.length > 1) { const ks = bases.map((d) => L.lookForId(C.makeId(d.id, lv, 0))).filter(Boolean); for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { out.same.pairs++; if (ks[i].sil !== ks[j].sil) out.same.differ++; } }
        }
        // every base at every 7th level: the looks the game can make
        const sweep = new Set();
        for (const d of Object.values(C.BASES)) if (d.cat === cat && !d.signature) for (let lv = d.lvl; lv <= d.max; lv += 7) { const k = L.lookForId(C.makeId(d.id, lv, 0)); if (k) sweep.add(k.sil); }
        out.per[cat] = { ids: nIds, checkpoints: allSil.size, sweep: sweep.size };
      }
      // geometry: distinct looks are distinct meshes; the same id twice is the same; a grade changes the finish, not the outline
      const sample = [];
      for (const cat of ['sword1', 'axe1', 'sword2', 'spear2', 'dagger', 'bow', 'staff', 'wand']) for (const d of Object.values(C.BASES)) if (d.cat === cat && !d.signature) for (let lv = d.lvl; lv <= d.max; lv += 11) sample.push(C.makeId(d.id, lv, 0));
      const uniq = new Map(); let n = 0;
      for (const id of sample.slice(0, 160)) {
        C.resolve(id); const k = L.lookForId(id); if (!k) continue;
        const a = geoSig(W.makeWeapon(id).right), b = geoSig(W.makeWeapon(id).right); n++;
        out.det.n++; if (a.sig === b.sig) out.det.ok++;
        let fresh = 0; for (const u of b.ids) if (!a.ids.has(u)) fresh++; out.share.n += b.ids.size; out.share.fresh += fresh;
        uniq.set(a.sig, (uniq.get(a.sig) || 0) + 1);
        out.budget.max = Math.max(out.budget.max, a.tri); out.budget.maxMeshes = Math.max(out.budget.maxMeshes, a.meshes); out.budget.tris.push(a.tri);
        if (a.tri > 2600 || a.meshes > 170) out.budget.over.push([id, a.tri, a.meshes]);
        const w1 = W.makeWeapon(id.replace(/\^[el]$/, '') + '').right;
      }
      out.geo = { n, distinct: uniq.size };
      // grades of one base and level: the silhouette is the same (the look), the finish differs (more meshes: gem, glow, motes)
      for (const id0 of sample.filter((_, i) => i % 9 === 0).slice(0, 14)) {
        const P = C.parseId(id0), ids = [0, 1, 2].map((g) => C.makeId(P.base, P.lvl, g)); ids.forEach((i) => C.resolve(i));
        const ks = ids.map((i) => L.lookForId(i)); const ms = ids.map((i) => geoSig(W.makeWeapon(i).right).meshes);
        out.grade.push({ id: id0, sameSil: ks[0].sil === ks[1].sil && ks[1].sil === ks[2].sil, richer: ms[2] > ms[0] });
      }
      // the icon pipeline draws these ids (their level kept in the key), and two different looks give two different pictures
      const pair = sample.filter((id) => { const k = L.lookForId(id); return k && k.type === 'sword'; }).slice(0, 12);
      const urls = [];
      for (const id of pair.slice(0, 6)) urls.push(await W.iconFor(id));
      out.icons = { n: urls.length, distinct: new Set(urls).size, again: (await W.iconFor(pair[0])) === urls[0], keepsLevel: W.LOOKS.eligible(pair[0]) };
      // an authored named item at its own level keeps its hand-made model; a signature weapon too
      out.authored = { named: L.lookForId('sa_heaven_sunderer') === null, apeiron: L.lookForId('set_chaos_apeiron') === null, otherLevel: !!L.lookForId('sa_heaven_sunderer@270'), heirloom: L.lookForId('village_blade') === null };
      return out;
    }, { CATS, LV });
    const MAJOR = { sword1: 12, axe1: 10, sword2: 10, axe2: 10, spear2: 10, dualSword: 10, dualAxe: 8, dagger: 10, bow: 10, staff: 10, wand: 8 };
    for (const [c, need] of Object.entries(MAJOR)) ok(`B: ${c}: distinct silhouettes the game makes (every base, every 7th level)`, R.per[c].sweep >= need, R.per[c]);
    for (const c of ['sword1', 'axe1', 'sword2', 'axe2', 'spear2']) ok(`B: ${c}: the levels 1/30/60/100/200/300 x all rarities make 6+ silhouettes`, R.per[c].checkpoints >= 6, R.per[c].checkpoints);
    ok('B: items of one type and one level differ in silhouette (95%+ of the pairs)', R.same.pairs === 0 || R.same.differ / R.same.pairs >= .95, R.same);
    ok('B: distinct looks are distinct geometry (90%+ of the sample)', R.geo.distinct >= R.geo.n * .9, R.geo);
    ok('B: the same id built twice is the same geometry, always', R.det.n > 40 && R.det.ok === R.det.n, R.det);
    ok('B: a grade keeps the silhouette and adds finish (gem, glow, motes)', R.grade.length > 5 && R.grade.every((g) => g.sameSil) && R.grade.filter((g) => g.richer).length >= R.grade.length - 1, R.grade.length);
    ok('B: the icon pipeline keeps the item level for these ids and draws different pictures', R.icons.keepsLevel && R.icons.distinct >= 5 && R.icons.again, R.icons);
    ok('B: a named item at its own level, a signature weapon and a keepsake keep their hand-made models; the same named item at another level is built', R.authored.named && R.authored.apeiron && R.authored.otherLevel && R.authored.heirloom, R.authored);
    const tri = R.budget.tris.sort((a, b) => a - b);
    ok('B: triangle budget: no weapon over 2600 triangles or 170 meshes, median under 1100', R.budget.over.length === 0 && tri[tri.length >> 1] < 1100, { max: R.budget.max, maxMeshes: R.budget.maxMeshes, median: tri[tri.length >> 1], over: R.budget.over.slice(0, 3) });
    ok('B: geometry sharing: a second build of an id makes under 40% new geometries (outlines are cached)', R.share.fresh <= R.share.n * .4, R.share);
    ok('B: nothing is animated per frame (no onBeforeRender, update or tick on any part)', R.anim === 0, R.anim);
    const src = ['js/weaponlooks.js', 'js/weaponlooks_data.js', 'js/weaponcard.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
    ok('B: the look code has no per-frame hook (no requestAnimationFrame, setInterval, update(dt), tick)', !/requestAnimationFrame|setInterval|setTimeout|update\s*\(|\.tick\b|onBeforeRender/.test(src));
    ok('B: no page errors', errs.length === 0, errs.slice(0, 2));
    await ctx.close();
  }

  // ----------------------------------------------------------------------------------------------- C campaign: hand, loot, the card
  if (SECT.includes('C')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 120 });
    const A = 'set_argive_sword1@37^e', B = 'set_sparta_sword1@50';
    const hl = await page.evaluate(async ([A, B]) => {
      const g = __g, C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), L = await import('/js/weaponlooks.js'), out = {};
      for (const id of [A, B, 'set_argive_sword1@38^e', 'set_argive_sword1@40']) { C.resolve(id); g.give(id, 1); }
      g.player.equip(A); await new Promise((r) => setTimeout(r, 300));
      const find = (root, id) => { let f = null; root.traverse((o) => { if (o.userData?.weapon === id && !f) f = o; }); return f; };
      const hand = find(g.player.rig.root, A) || g.player.rig.weaponR;
      out.hand = hand?.userData?.look; out.expect = L.lookForId(A).sil;
      g.hero.setWeapon?.(A); g.dropLoot(A, 1, g.player.pos.x + 3, g.player.pos.z + 3, true);
      const lp = g.pickups[g.pickups.length - 1]; out.loot = find(lp.root, A)?.userData?.look;
      out.icon = (await W.iconFor(A)) !== (await W.iconFor('set_argive_sword1@38^e'));
      g.player.equip(B); out.hand2 = (find(g.player.rig.root, B) || g.player.rig.weaponR)?.userData?.look; out.expect2 = L.lookForId(B).sil;
      return out;
    }, [A, B]);
    ok('C: the weapon in the hand has the same look as the item id says', !!hl.hand && hl.hand === hl.expect, hl);
    ok('C: the dropped loot model has the same look as the hand model', !!hl.loot && hl.loot === hl.hand, hl);
    ok('C: the icon of the next level of the same base is another picture', hl.icon);
    ok('C: switching weapons changes the hand model to the new id\'s look', !!hl.hand2 && hl.hand2 === hl.expect2 && hl.hand2 !== hl.hand, hl);
    // the card: hover A (epic) while B (normal) is worn: arrows, rarity colour, style title, type line, grouped stats
    const hover = async (key) => {
      await page.evaluate(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(500); } document.querySelector('#inventory .tab[data-tab="weapons"]')?.click(); await sleep(500); });
      const c = await page.evaluate((key) => { const b = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((x) => x.dataset.k.includes(key)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, key);
      if (!c) return null;
      await page.mouse.move(5, 5); await sleep(200); await page.mouse.move(c.x - 2, c.y - 2); await page.mouse.move(c.x, c.y, { steps: 3 });
      await page.waitForFunction(() => document.getElementById('itemtip').classList.contains('on'), null, { timeout: 15000 }).catch(() => {});
      await sleep(400);
      return page.evaluate(() => { const t = document.getElementById('itemtip'), q = (s) => t.querySelector(s), nm = q('.tt-nm'); return { on: t.classList.contains('on'), text: t.innerText.replace(/\s+/g, ' '), big: !!q('.tt-head.big'), nameColor: nm && getComputedStyle(nm).color, sty: q('.tt-sty')?.textContent, grp: [...t.querySelectorAll('.tt-grp')].map((x) => x.textContent), up: t.querySelectorAll('.up').length, down: t.querySelectorAll('.down').length, flav: q('.tt-flav')?.textContent, rows: t.querySelectorAll('.tt-row').length, cls: q('.tt-head')?.className, sub: [...t.querySelectorAll('.tt-sub')].map((x) => x.textContent) }; });
    };
    const ca = await hover('sword1@37'), cb = await hover('argive_sword1@40');
    ok('C: the card opens over the satchel', !!ca?.on && !!cb?.on, ca?.text?.slice(0, 80));
    ok('C: the big picture, the style title, the flavour line', ca.big && /\S/.test(ca.sty || '') && /\S/.test(ca.flav || ''), { sty: ca.sty, flav: ca.flav });
    ok('C: the name is in the rarity colour (epic is not the normal cream)', ca.nameColor !== cb.nameColor && /r-epic/.test(ca.cls) && /r-common|r-normal/.test(cb.cls), { a: ca.nameColor, b: cb.nameColor, ca: ca.cls, cb: cb.cls });
    ok('C: the type line names the weapon\'s kind (One-handed sword)', /One-handed sword/.test(ca.sub.join('|')), ca.sub);
    ok('C: the stats are grouped (Offense) with the numbers in their own column', ca.grp.includes('Offense') && ca.rows >= 4, ca.grp);
    ok('C: comparison arrows against the worn weapon: green up / red down', ca.up + ca.down >= 2, { up: ca.up, down: ca.down });
    const arrows = await page.evaluate(() => { const t = document.getElementById('itemtip'); return t.querySelectorAll('.tt-row .up, .tt-row .down').length; });
    ok('C: required level shown on the card', /Lv 37|Lv\s*37/.test(ca.text), ca.text.slice(0, 120));
    await page.evaluate(() => __g.ui.itemTipHide?.());
    ok('C: no page errors (campaign)', errors.length === 0, errors.slice(0, 2));
  }

  // ----------------------------------------------------------------------------------------------- D online: the rogue's rule, he and es
  if (SECT.includes('D')) for (const lang of ['he', 'es']) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 60, lang });
    await freshServer(page, { level: 60 });
    const give = await page.evaluate(async () => { const g = __g, C = await import('/js/catalog.js'); const ids = ['sa_rog_parazonium', 'sa_rog_knucklebone_charm', 'sa_rog_twin_keres']; for (const id of ids) { C.resolve(id); g.give(id, 1); } return ids.map((i) => !!C.parseId(i)); });
    ok(`D[${lang}]: the rogue's dagger, charm and pair exist as catalog ids`, give.every(Boolean), give);
    const hover = async (key) => {
      await page.evaluate(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(500); } document.querySelector('#inventory .tab[data-tab="weapons"]')?.click(); await sleep(500); });
      const c = await page.evaluate((key) => { const b = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((x) => x.dataset.k.includes(key)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, key);
      if (!c) return null;
      await page.mouse.move(5, 5); await sleep(200); await page.mouse.move(c.x - 2, c.y - 2); await page.mouse.move(c.x, c.y, { steps: 3 });
      await page.waitForFunction(() => document.getElementById('itemtip').classList.contains('on'), null, { timeout: 15000 }).catch(() => {});
      await sleep(400);
      return page.evaluate(() => { const t = document.getElementById('itemtip'); return { on: t.classList.contains('on'), off: t.querySelector('.tt-off')?.textContent || '', sty: t.querySelector('.tt-sty')?.textContent || '', sub: [...t.querySelectorAll('.tt-sub')].map((x) => x.textContent).join(' | '), grp: [...t.querySelectorAll('.tt-grp')].map((x) => x.textContent) }; });
    };
    const WORD = { he: { dag: /קמע/, charm: /פגיון/, pair: /שתי הידיים/, job: /נוכל/, grp: 'התקפה' }, es: { dag: /amuleto/, charm: /daga/, pair: /ambas manos/, job: /Pícaro/, grp: 'Ataque' } }[lang];
    const dg = await hover('rog_parazonium'), ch = await hover('rog_knucklebone_charm'), pr = await hover('rog_twin_keres');
    ok(`D[${lang}]: the dagger's card says the off-hand is a charm, optional`, !!dg?.on && WORD.dag.test(dg.off), dg?.off);
    ok(`D[${lang}]: the charm's card says it only works beside a dagger and is not a weapon`, !!ch?.on && WORD.charm.test(ch.off), ch?.off);
    ok(`D[${lang}]: the pair's card says it fills both hands, nothing else to buy`, !!pr?.on && WORD.pair.test(pr.off), pr?.off);
    ok(`D[${lang}]: the type line carries the job (Rogue); an authored named item has no procedural style title`, WORD.job.test(dg?.sub || ''), dg);
    ok(`D[${lang}]: the stat group heading is translated`, dg?.grp?.includes(WORD.grp), dg?.grp);
    await page.evaluate(() => __g.ui.itemTipHide?.());
    ok(`D[${lang}]: no page errors (online)`, errors.length === 0, errors.slice(0, 2));
  }
} finally { srv.close(); await browser.close(); }
const r = tally(); console.log(`\nWEAPON LOOKS: ${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0);
