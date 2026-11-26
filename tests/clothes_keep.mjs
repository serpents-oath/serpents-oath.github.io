// clothes_keep (Roy 25.11: "today I bought clothes in ONLINE, put them on, and when I left they were simply deleted"):
// buy -> wear -> leave -> enter, in the real game (headless Chromium, the online dev start) and through the real world save
// (save_character_world on a plain local Postgres, tests/sql/pg.mjs; skipped when there is none: the world then goes straight
// from the first page to the second).
//   buy     in each master's village the clothier's pieces (helmet, body, boots) of every shelf level up to hers, and the
//           outfitter's weapons and off hands: each buy takes the coins and gives the piece
//   wear    the rogue's clothier's newest three pieces are put on (the two sets that exist online only, hallwares.js, are the
//           rogue's and the mage's)
//   leave   the world as the game saves it (g.onlineRecord), cut down to what she bought, saved with save_character_world and
//           read back as the game reads the row: the server keeps every piece and what is worn
//   enter   a NEW page (no shop, no village installed yet), exactly the order of main.js: play.js onlineSave(row) and then
//           new Hero(save.hero) (startGame builds the hero BEFORE installJobPlaces): every bought piece is still owned, the
//           three are still worn, the coins are what the row says, and the next save holds them all again
// The cause it guards: a piece whose identity is registered later than the hero is read is dropped by the Hero (rpg.js) and the
// next save writes the world back without it.
//   PORT=8891 node tests/clothes_keep.mjs      (serves this folder itself; NODRAW=1 is fine: it never looks at the picture)
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';

const PORT = +(process.env.PORT || 8891);
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  // ---- buy and wear
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 40, w: 960, h: 540 });
  const A = await page.evaluate(async () => {
    const g = __g, H = g.hero, P = g.jobPlaces.people, out = { buys: [], bad: [] };
    const { VAL_LOOK } = await import('/js/online/appearance.js'); out.look = VAL_LOOK;
    g.give('drachma', 5000000, true);
    for (const [job, keys] of Object.entries({ warrior: ['lykos', 'melanippe'], archer: ['teucer', 'kyrene'], rogue: ['sinon', 'myrrhine'], mage: ['telchis', 'philyra'] })) for (const k of keys) {
      const shop = P.list.find((q) => q.key === k)?.shop; if (!shop) { out.bad.push('no shop ' + k); continue; }
      for (const o of g.shops.stock(shop).filter((x) => (x.kind === 'gear' || x.kind === 'weapon') && (x.min || 0) <= H.level && x.price?.length === 1 && x.price[0].id === 'drachma')) {
        const d0 = H.count('drachma'), n0 = H.copies(o.id), done = !!g.shops.buy(shop, o.key);
        if (!done || H.count('drachma') !== d0 - o.price[0].n || H.copies(o.id) !== n0 + 1) out.bad.push(`buy ${k} ${o.id}`);
        else out.buys.push({ job, k, id: o.id, kind: o.kind, slot: o.slot || null, min: o.min });
      }
    }
    // the rogue's clothier's newest helmet, body and boots go on
    out.worn = {};
    for (const sl of ['head', 'body', 'feet']) {
      const p = out.buys.filter((b) => b.k === 'myrrhine' && b.slot === sl).sort((a, b) => b.min - a.min)[0];
      if (p && H.gear[sl] !== p.id) H.wear(p.id, sl);
      out.worn[sl] = H.gear[sl]; if (!p || H.gear[sl] !== p.id) out.bad.push('wear ' + sl);
    }
    g.player?.wearGear?.();
    out.rec = g.onlineRecord();
    return out;
  });
  const ids = [...new Set(A.buys.map((b) => b.id))], gearIds = [...new Set(A.buys.filter((b) => b.kind === 'gear').map((b) => b.id))], weaponIds = [...new Set(A.buys.filter((b) => b.kind === 'weapon').map((b) => b.id))];
  ok('buy: every clothier and outfitter sold its pieces for the coins', A.bad.length === 0 && gearIds.length >= 30 && weaponIds.length >= 12, { bad: A.bad.slice(0, 6), gear: gearIds.length, weapons: weaponIds.length });
  ok('buy: all four villages, the two online-only sets among them', ['warrior', 'archer', 'rogue', 'mage'].every((j) => A.buys.some((b) => b.job === j && b.kind === 'gear')) && ids.some((x) => /^set_cutpurse_/.test(x)) && ids.some((x) => /^set_acolyte_/.test(x)));
  ok('wear: the rogue clothier\'s helmet, body and boots are on', ['head', 'body', 'feet'].every((sl) => /^set_cutpurse_/.test(A.worn[sl] || '')), A.worn);
  ok('leave: the saved world holds what she bought and wears', ids.every((x) => A.rec.hero.gearOwned.includes(x) || A.rec.hero.weapons.includes(x)) && ['head', 'body', 'feet'].every((sl) => A.rec.hero.gear[sl] === A.worn[sl]));
  ok('no page errors (first page)', errors.length === 0, errors.slice(0, 2));
  await ctx.close();

  // ---- leave: the world a real character would save (the dev start owns every weapon and piece of the game: only what she
  // bought, her weapon and what she wears go to the server, so the anticheat's kit bucket sees an honest shopping trip)
  const h0 = A.rec.hero, purse = 123456;
  const hero = { ...h0, weapons: [...new Set([h0.weapon, ...weaponIds])].filter(Boolean), gearOwned: gearIds, newWeapons: [], newGear: [], spare: {}, items: {}, skills: [], slots: [], jobKit: undefined, stowedShield: null };
  const world = { hero, pos: A.rec.pos, flags: {}, quests: {} };
  let row = { id: 'local', name: 'Tailor', level: 40, exp: 0, hp: 100, mp: 50, drachma: purse, appearance: A.look, world: JSON.parse(JSON.stringify(world)), rev: 1 };
  if (!pgAvailable()) ok('server: (skipped: no local Postgres; the world goes straight to the second page)', true);
  else {
    const pg = await startPg({ db: 'clothes_keep_test' });
    const api = (uid, sql) => `set request.jwt.claims = '${JSON.stringify({ role: 'authenticated', sub: uid })}'; set role authenticated; ${sql}`;
    pg.q(`insert into auth.users (email, raw_user_meta_data) values ('tailor@x.com', '{"username":"tailor"}')`);
    const U = pg.one(`select id from auth.users where email = 'tailor@x.com'`);
    const c = pg.one(`insert into public.characters (account_id, slot, name, name_norm, level, hp, mp, drachma, appearance, world) values ('${U}', 0, 'Tailor', 'tailor', 40, 100, 50, ${purse}, ${lit(JSON.stringify(A.look))}, '{}') returning id`);
    const rev0 = +pg.one(`select rev from public.characters where id = '${c}'`);
    const e = pg.err(api(U, `select public.save_character_world('${c}', ${lit(JSON.stringify(world))}::jsonb, ${rev0})`), U);
    ok('server: save_character_world takes the world', e === 'NO_ERROR', e);
    // (read as play.js fetchCharacter reads it)
    const got = JSON.parse(pg.one(api(U, `select row_to_json(t) from (select id, name, level, exp, hp, mp, drachma, appearance, world, rev from public.characters where id = '${c}') t`), U));
    const sh = got.world?.hero || {};
    ok('server: every bought piece is in the saved world', gearIds.every((x) => (sh.gearOwned || []).includes(x)) && weaponIds.every((x) => (sh.weapons || []).includes(x)), { lostGear: gearIds.filter((x) => !(sh.gearOwned || []).includes(x)).slice(0, 5), lostWeapons: weaponIds.filter((x) => !(sh.weapons || []).includes(x)).slice(0, 5) });
    ok('server: what she wears is in the saved world', ['head', 'body', 'feet'].every((sl) => sh.gear?.[sl] === A.worn[sl]), sh.gear);
    ok('server: the purse is untouched by the save', +got.drachma === purse, got.drachma);
    const flags = pg.q(`select kind from private.anticheat_flags where character_id = '${c}'`);
    ok('server: the shopping trip raised no anticheat flag', flags.length === 0, flags);
    row = got;
  }

  // ---- enter: a new page, the order of main.js startOnline -> startGame
  const ctx2 = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx2.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const p2 = await ctx2.newPage(), errors2 = [];
  p2.on('pageerror', (e) => errors2.push(String(e.stack || e)));
  await p2.goto(`http://localhost:${PORT}/index.html?mode=online&lang=en`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p2.waitForFunction(() => window.__g, null, { timeout: 600000 });
  await p2.waitForFunction(() => __g.weapons200, null, { timeout: 600000 }); // (WEAPONS 200 loads on its own; main.js startOnline waits for it too)
  const B = await p2.evaluate(async (row) => {
    const g = __g, P = await import('/js/online/play.js'), { Hero } = await import('/js/rpg.js');
    const shopsUp = !!g.jobPlaces; // (must be false: the villages and their shops are installed after the hero, main.js startGame)
    const sv = P.onlineSave(row, []), H = new Hero(sv.hero), again = JSON.parse(JSON.stringify(H.toJSON()));
    return { shopsUp, gearOwned: H.gearOwned, weapons: H.weapons, gear: H.gear, drachma: H.count('drachma'), again: { gearOwned: again.gearOwned, weapons: again.weapons, gear: again.gear } };
  }, row);
  ok('enter: the hero is read before the villages and shops are installed (as in main.js)', B.shopsUp === false);
  const lostG = gearIds.filter((x) => !B.gearOwned.includes(x)), lostW = weaponIds.filter((x) => !B.weapons.includes(x));
  ok('enter: every bought piece of clothing is still owned', lostG.length === 0, lostG.slice(0, 8));
  ok('enter: every bought weapon and off hand is still owned', lostW.length === 0, lostW.slice(0, 8));
  ok('enter: the helmet, body and boots are still worn', ['head', 'body', 'feet'].every((sl) => B.gear[sl] === A.worn[sl]), B.gear);
  ok('enter: the coins are the row\'s', B.drachma === +row.drachma, B.drachma);
  ok('enter: the next save holds them all again', gearIds.every((x) => B.again.gearOwned.includes(x)) && weaponIds.every((x) => B.again.weapons.includes(x)) && ['head', 'body', 'feet'].every((sl) => B.again.gear[sl] === A.worn[sl]));
  ok('no page errors (second page)', errors2.length === 0, errors2.slice(0, 2));
  await ctx2.close();
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`CLOTHES_KEEP: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
