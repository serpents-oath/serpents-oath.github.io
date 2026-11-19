// potions v1 (Roy 19.11, the "HP/MP useables 160 v1" package): the existing draughts take the package's names and pictures, ids /
// effects / prices / stock unchanged; a proposed ladder of 8 waits behind one flag, OFF (js/potions.js LADDER_V1, potionlook.js,
// potionart.js + potionart_data.js from tools/potionicons_build.py, migration 20261226120000_potions_v1.sql).
//   pure     node only: the 43 draughts against tests/potions_v1_baseline.json (master before the re-skin): ids, kind, line, tier,
//            restore, price, colour, amount sentence, every town level's stock (campaign and online-before-the-server) the same;
//            the sprite names the same but the starting two (pot-hp / pot-mp); every draught has a name and flavour in he / en /
//            es (Hebrew only in he), all names distinct, a candidate of the package, a picture in the atlas (the atlas data URL is
//            assets/ui/potions_v1.png byte for byte); flag OFF: none of the 8 is a draught, sold, dropped or drunk by the key; the
//            migration lists exactly the 8 (kind potion), setup.sql holds it; MAX_POOL is the measured largest pools
//   flagon   node, in a child with ?potv1=1: the 8 are draughts with names; each larger size dearer than the last and a point
//            never dearer; the 75% ones dearer than any size of their kind and sold nowhere; a level-300 seller stocks the two
//            largest of each kind; ladderDrops gives nothing before the server lists them, then from level 150 only
//   game     the campaign in a browser at level 30: every draught's iconFor() is its atlas picture (48 px), each HUD key's sprite
//            (--pi-<iconName>) its 36 px picture, the shared --pi-potion glyph unchanged; flag off: no ladder item in ITEMS
//   PORT=9179 node tests/potions_v1.mjs [pure|flagon|game]
// Prints one line per check and "POTIONS_V1: n passed, m failed"; exits 1 on any failure.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ok, tally, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9179);
const HEB = /[֐-׿]/;

if (process.env.POTV1_CHILD) { // (the flag-on half: location is set before potions.js is first imported)
  globalThis.location = { search: '?potv1=1' };
  const P = await import('../js/potions.js');
  const pts = (id) => { const D = P.defOf(id); return (D.add.hp || 0) + (D.add.mp || 0); };
  const flat = (k) => P.LADDER_V1.filter((x) => x.kind === k && x.line === 'flat').map((x) => x.id);
  const out = {
    on: P.LADDER_V1_ON, live: P.LADDER_LIVE.length, defs: P.LADDER_IDS.every((id) => P.defOf(id)?.name?.en && P.amountText(id).en.startsWith('Restores')),
    dearer: ['hp', 'mp'].every((k) => { const L = [P.ladder(k)[9], ...flat(k)]; return L.every((id, i) => !i || (P.price(id) > P.price(L[i - 1]) && P.price(id) / pts(id) <= P.price(L[i - 1]) / pts(L[i - 1]) + 1e-12)); }),
    pct: ['hp', 'mp'].every((k) => P.price(`potion_${k}p75`) > Math.max(...[...P.ladder(k), ...flat(k)].map((id) => P.price(id)))),
    prices: Object.fromEntries(P.LADDER_IDS.map((id) => [id, P.price(id)])),
    stock300: P.stockFor(300).filter((id) => P.LADDER_IDS.includes(id)), stock100: P.stockFor(100).filter((id) => P.LADDER_IDS.includes(id)),
    soldPct: [1, 50, 150, 300].some((lv) => P.stockFor(lv).some((id) => /p75$/.test(id))),
    key: P.bestPotion('mp', 200, (id) => ({ potion_mp10: 3, potion_mp12: 2, potion_mp13: 1 })[id] || 0),
  };
  out.dropNoServer = P.ladderDrops(200, () => 0).length; // (online, the server not asked yet)
  P.setServerIds([...P.ALL_IDS, ...P.NEW_IDS]); out.dropOld = P.ladderDrops(200, () => 0).length; out.stockOld = P.stockFor(300).filter((id) => P.LADDER_IDS.includes(id)).length;
  P.setServerIds([...P.ALL_IDS, ...P.NEW_IDS, ...P.LADDER_IDS]); out.drop200 = P.ladderDrops(200, () => 0).map(([id]) => id); out.drop149 = P.ladderDrops(149, () => 0).length; out.dropMiss = P.ladderDrops(200, () => .99).length;
  console.log(JSON.stringify(out)); process.exit(0);
}

// ------------------------------------------------------------------------------------------------ pure
if (want('pure')) {
  const P = await import('../js/potions.js'), LK = await import('../js/potionlook.js'), AD = await import('../js/potionart_data.js');
  const V = await import('../js/vitals.js'), B = await import('../js/online/balance.js');
  const base = JSON.parse(readFileSync(path.join(ROOT, 'tests/potions_v1_baseline.json'), 'utf8'));
  const ids = [...P.ALL_IDS, ...P.NEW_IDS];
  ok('pure: the same 43 draught ids as before the re-skin', ids.length === 43 && ids.slice().sort().join() === Object.keys(base.draughts).sort().join());
  const diff = ids.filter((id) => { const D = P.defOf(id), b = base.draughts[id]; return D.kind !== b.kind || D.line !== b.line || D.tier !== b.tier || JSON.stringify(P.restoreOf(id)) !== JSON.stringify(b.restore) || P.price(id) !== b.price || D.color !== b.color || P.amountText(id).en !== b.amount; });
  ok('pure: every draught\'s kind, line, tier, effect, price, colour and amount sentence unchanged', !diff.length, diff);
  const icon = ids.filter((id) => P.iconName(id) !== base.draughts[id].icon);
  ok('pure: the sprite names unchanged but the starting two (potion -> pot-hp, potion-mp -> pot-mp)', icon.sort().join() === 'potion_hp,potion_mp' && P.iconName('potion_hp') === 'pot-hp' && P.iconName('potion_mp') === 'pot-mp', icon);
  const st = Object.entries(base.stock).filter(([k, v]) => (k.endsWith('off') ? P.stockFor(+k.slice(0, -3), false) : P.stockFor(+k)).join() !== v).map(([k]) => k);
  ok('pure: every town level\'s stock unchanged (campaign and online before the server knows the new ids)', !st.length, st);
  const names = ids.map((id) => P.defOf(id));
  ok('pure: every draught has a name and flavour in he / en / es (Hebrew only in he) and the Hebrew verb of its name',
    names.every((d) => ['he', 'en', 'es'].every((l) => d.name[l] && d.flav[l]) && HEB.test(d.name.he + d.flav.he) && !HEB.test(d.name.en + d.flav.en + d.name.es + d.flav.es) && Object.values(LK.HE_VERB).includes(d.heVerb)));
  ok('pure: the 43 names (and the 8 of the ladder) are distinct in each language', ['he', 'en', 'es'].every((l) => new Set([...names, ...P.LADDER_V1].map((d) => d.name[l])).size === 51));
  ok('pure: the descriptions the items show begin with the new flavour and end with the unchanged amount', P.defOf('potion_hp3').flav.en === 'A hot drumstick off the fire, crisp and juicy.' && P.TIERS[2].hp.name.en === 'Roasted Drumstick' && P.amountText('potion_mp').he === 'משיבות 50% מהמאנה.');
  const cand = Object.entries(LK.LOOK);
  ok('pure: every draught and ladder entry wears a distinct package candidate, the same one the atlas holds', cand.length === 51 && new Set(cand.map(([, L]) => L.c)).size === 51 && cand.every(([id, L]) => AD.CELL[id]?.[1] === L.c && /^USE-(HP|MP)-0\d\d$/.test(L.c)) && Object.keys(AD.CELL).length === 51);
  ok('pure: a health draught wears a health candidate, a mana one a mana candidate (combined: any)', ids.every((id) => { const D = P.defOf(id), c = LK.LOOK[id].c; return D.kind === 'both' || c.includes('-' + D.kind.toUpperCase() + '-'); }) && P.LADDER_V1.every((x) => LK.LOOK[x.id].c.includes('-' + x.kind.toUpperCase() + '-')));
  const png = readFileSync(path.join(ROOT, 'assets/ui/potions_v1.png'));
  ok('pure: the atlas in the code is assets/ui/potions_v1.png byte for byte; 51 cells of 48 px and of 36 px fit it', AD.URL === 'data:image/png;base64,' + png.toString('base64') && png.readUInt32BE(16) === AD.COLS * AD.BIG && png.readUInt32BE(20) === AD.SMALL_Y + Math.ceil(51 / AD.COLS) * AD.SMALL);
  // the flag, off
  const allLv = Array.from({ length: 300 }, (_, i) => i + 1);
  ok('pure: flag OFF: none of the 8 is a draught (defOf, parseId, price 0), LADDER_LIVE empty', !P.LADDER_V1_ON && !P.LADDER_LIVE.length && P.LADDER_IDS.length === 8 && P.LADDER_IDS.every((id) => !P.defOf(id) && !P.parseId(id) && !P.price(id)));
  ok('pure: flag OFF: no town or seller of any level 1..300 stocks one, no boss drops one, the HUD key never picks one', allLv.every((lv) => !P.stockFor(lv).some((id) => P.LADDER_IDS.includes(id))) && (P.setServerIds([...P.ALL_IDS, ...P.NEW_IDS, ...P.LADDER_IDS]), allLv.every((lv) => !P.ladderDrops(lv, () => 0).length)) && (P.setServerIds(null), P.bestPotion('hp', 300, (id) => (id === 'potion_hp11' ? 5 : 0)) === null));
  ok('pure: the ids do not collide with any other item id the game names', (() => { const src = execFileSync('grep', ['-rhoE', 'potion_(hp1[1-9]|mp1[1-9]|hpp75|mpp75)', path.join(ROOT, 'js'), '--include=*.js']).toString().split('\n').filter(Boolean); return src.every((x) => P.LADDER_IDS.includes(x)); })());
  // the pools the prices of the 75% ones are measured on
  const pool = (k) => Math.max(...V.JOB_LIST.map((j) => { const b = B.statBonus(B.recommendedAdd(300, {}, j)); return Math.round((k === 'hp' ? V.maxHpFor(300, j) : V.maxMpFor(300, j)) * (1 + b[k])); }));
  ok('pure: MAX_POOL is the largest level-300 pool with the recommended stat points (vitals.js + online/balance.js)', P.MAX_POOL.hp === pool('hp') && P.MAX_POOL.mp === pool('mp'), { hp: pool('hp'), mp: pool('mp') });
  // the server
  const MIG = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261226120000_potions_v1.sql'), 'utf8'), SETUP = readFileSync(path.join(ROOT, 'server/supabase/setup.sql'), 'utf8');
  const rows = [...MIG.slice(MIG.indexOf('-- ac_potions_v1:begin'), MIG.indexOf('-- ac_potions_v1:end')).matchAll(/\('([a-z0-9_]+)','potion'\)/g)].map((m) => m[1]).sort();
  ok('pure: the migration lists exactly the 8 ladder ids (kind potion), re-runnable (on conflict), and grants nothing else', rows.join() === P.LADDER_IDS.slice().sort().join() && /on conflict \(id\) do update/.test(MIG) && !/\b(drop|delete|truncate|grant)\b/i.test(MIG.replace(/--.*$/gm, '')));
  ok('pure: setup.sql holds the migration', SETUP.includes(MIG.trimEnd()));
}

// ------------------------------------------------------------------------------------------------ flag on (a child process)
if (want('flagon')) {
  const R = JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, POTV1_CHILD: '1' } }).toString().trim().split('\n').pop());
  ok('flag on: the 8 are draughts, with names and amount sentences', R.on && R.live === 8 && R.defs, R);
  ok('flag on: each larger size dearer than the last (from the tenth), a point never dearer', R.dearer, R.prices);
  ok('flag on: the 75% ones dearer than every size of their kind, sold nowhere', R.pct && !R.soldPct, R.prices);
  ok('flag on: a level-300 seller stocks the two largest of each kind; a level-100 one none', R.stock300.join() === 'potion_hp11,potion_hp12,potion_mp13,potion_mp14' && !R.stock100.length, R.stock300);
  ok('flag on: the HUD key drinks the largest size whose level she has reached (mp12 at 200, not mp13 from 205)', R.key === 'potion_mp12', R.key);
  ok('flag on, online: nothing sold or dropped before the server lists the 8; then a boss of level 150+ may drop the 75% ones', !R.dropNoServer && !R.dropOld && !R.stockOld && R.drop200.join() === 'potion_hpp75,potion_mpp75' && !R.drop149 && !R.dropMiss, R);
}

// ------------------------------------------------------------------------------------------------ the game
if (want('game')) {
  const { serve, browserUp, openGame, quiet, sleep } = await import('./jobs_testkit.mjs');
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, w: 1280, h: 720, label: 'campaign' });
    await quiet(page); await sleep(1500);
    const R = await page.evaluate(async () => {
      const P = await import('/js/potions.js'), W = await import('/js/weapons.js'), A = await import('/js/potionart.js');
      const ids = [...P.ALL_IDS, ...P.NEW_IDS], cs = getComputedStyle(document.documentElement), out = { bad: [], vars: [], sizes: {} };
      const size = (u) => new Promise((res) => { const im = new Image(); im.onload = () => res(im.width + 'x' + im.height); im.onerror = () => res('err'); im.src = u; });
      for (const id of ids) {
        const u = await W.iconFor(id), want = await A.potionArt(id), small = await A.potionArt(id, true);
        if (!u || u !== want) out.bad.push(id);
        if (!cs.getPropertyValue('--pi-' + P.iconName(id)).includes(small)) out.vars.push(id);
        out.sizes[(await size(u)) + '/' + (await size(small))] = 1;
      }
      out.glyph = cs.getPropertyValue('--pi-potion').trim() !== cs.getPropertyValue('--pi-pot-hp').trim() && cs.getPropertyValue('--pi-potion').includes('data:image/png');
      out.ladder = P.LADDER_IDS.filter((id) => W.ITEMS[id]);
      return out;
    });
    ok('game: every draught\'s item icon (iconFor) is its atlas picture', !R.bad.length, R.bad);
    ok('game: every draught\'s sprite (the HUD keys, the stand-ins) is its 36 px picture', !R.vars.length, R.vars);
    ok('game: 48 px item icons, 36 px key sprites', Object.keys(R.sizes).join() === '48x48/36x36', R.sizes);
    ok('game: the shared potion glyph (--pi-potion) is not a draught\'s picture', R.glyph);
    ok('game: flag off: no ladder item in ITEMS', !R.ladder.length, R.ladder);
    ok('game: no page errors', !errors.length, errors.slice(0, 3));
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`POTIONS_V1: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
