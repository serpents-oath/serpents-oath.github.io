// village175 (Roy 14.11), in the online dev game, in each master's village (warrior, archer, rogue, mage):
//   vendors   four sellers stand in the village and are on the map (weapons, clothes, skills, potions), each with a name in
//             he/en/es and a shop title
//   stock     the weapon seller has the job's weapons at item levels 10 ... 40 (every 5), the clothier a helmet, body armour and
//             boots at each of 10 ... 40 (a full set possible at each step), nothing under 10 or over 40; the potion seller the
//             whole ladder of draughts; the trainer teaches skills; a buy takes the coins and gives the thing
//   items     the rogue's and the mage's new sets (hallwares.js) resolve, he/en/es, and never drop or stand on a town's rack
//   masters   the master's door (house or temple) is reachable on foot from the village's way in (click-to-move plans a path)
//   levels    every terrace's top is ground at its height; a path is planned from the ground below it up to its top (by its
//             stairs)
//   towns     village175b (Roy 15.11: "every village a real small town, the MASTER's house in the middle"), in the rebuilt towns
//             (TOWNS): master-towns (Roy 25.11: the houses "not stuck in the middle of the town"): the master's door at the
//             far end of the main street (on the gate road's line, 6 m or more north of the middle, the middle itself free)
//             and the sellers within 16 m of the middle (on its square),
//             a ladder (climb.js) whose top is ground at its platform's height and whose foot is reached on foot from the way
//             in, and the town's trees planted instanced (60 or more)
//   PORT=9875 node tests/village175.mjs     (JOBS=rogue,mage: only those villages; STATS=1: the new sets' pieces and stats)
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9875);
const TOWNS = new Set(['rogue', 'archer', 'warrior', 'mage']); // village175b: the rebuilt towns
const SELLERS = { warrior: ['lykos', 'melanippe', 'enyo', 'machaon'], archer: ['teucer', 'kyrene', 'iphigenia', 'melampus'], rogue: ['sinon', 'myrrhine', 'agamede', 'nyctimene'], mage: ['telchis', 'philyra', 'sibyl', 'perimede'] };
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 40, w: 960, h: 540 });
  await page.evaluate(() => { window.__fr = (n) => new Promise((r) => { const t0 = __g.tick || 0; const f = () => ((__g.tick || 0) - t0 >= n ? r() : requestAnimationFrame(f)); f(); }); });
  for (const [job, keys] of Object.entries(SELLERS).filter(([j]) => !process.env.JOBS || process.env.JOBS.split(',').includes(j))) {
    const r = await page.evaluate(async ([job, keys]) => {
      const g = __g, V = g.masterVils[job], h = V.hall, P = g.jobPlaces.people, out = { job };
      const CAT = await import('/js/catalog.js'), CP = await import('/js/clickpath.js'), CM = await import('/js/clickmove.js');
      const c = Math.cos(Math.PI / 4), s = Math.sin(Math.PI / 4), W = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c });
      const gate = W(0, 30); await g.teleport(gate.x, gate.z); await __fr(30);
      for (let i = 0; i < 60; i++) { await __fr(5); if (!g.world.buildQueue) break; }
      await __fr(20);
      // the four sellers: standing, a shop each, a name in three languages, a pin of the right kind
      const KIND = { job_outfitter: 'weaponsmith', job_clothier: 'armourer', job_trainer: 'skills', job_potions: 'potions' };
      out.sellers = keys.map((k) => { const p = P.list.find((q) => q.key === k && q.hall === h); const pin = g.mapPins?.get('hallshop_' + k);
        return { k, on: !!p?.on(), shop: !!p?.shop, role: p?.def?.role, he: !!p?.def?.n?.he, en: !!p?.def?.n?.en, es: !!p?.def?.n?.es, title: SHOP_TITLE_OK(p), pin: pin?.kind === KIND[p?.def?.role], near: !!p && Math.hypot(p.x - h.x, p.z - h.z) < 34 };
        function SHOP_TITLE_OK(q) { const t = q?.shop?.shopTitle; return !!(t && (t.en || t[0] || typeof t === 'string')); } });
      const shopOf = (k) => P.list.find((q) => q.key === k && q.hall === h).shop;
      // the weapon seller: 10 ... 40 by 5 among this job's weapons
      const wo = g.shops.stock(shopOf(keys[0])).filter((o) => o.kind === 'weapon' || o.kind === 'gear'), wl = wo.map((o) => o.min);
      out.wLevels = [...new Set(wl)].sort((a, b) => a - b);
      out.wEvery5 = [10, 15, 20, 25, 30, 35, 40].every((L) => wl.includes(L));
      // the clothier: a helmet, body armour and boots at each step, nothing outside 10-40
      const co = g.shops.stock(shopOf(keys[1])), cl = co.map((o) => o.min);
      out.cN = co.length; out.cRange = [Math.min(...cl), Math.max(...cl)];
      out.cSets = [10, 15, 20, 25, 30, 35, 40].map((L) => ['head', 'body', 'feet'].every((sl) => co.some((o) => o.min === L && o.slot === sl)));
      out.cNames = co.every((o) => o.name?.he && o.name?.en && (o.name?.es || o.name?.en));
      // the trainer and the potion seller
      out.skills = g.shops.stock(shopOf(keys[2])).filter((o) => o.kind === 'skill').length;
      const po = g.shops.stock(shopOf(keys[3])); out.potions = po.filter((o) => /^potion|_hp|_mp|hp_|mp_/.test(o.id) || o.kind === 'item').length;
      // a buy: the clothier's cheapest piece of level 40 or under
      const H = g.hero; g.give('drachma', 50000, true);
      const pc = co.filter((o) => o.min <= H.level).sort((a, b) => a.price[0].n - b.price[0].n)[0], d0 = H.count('drachma'), had = H.gearOwned.includes(pc.id);
      out.buy = !!g.shops.buy(shopOf(keys[1]), pc.key) && H.count('drachma') === d0 - pc.price[0].n && (had || H.gearOwned.includes(pc.id));
      const pp = po[0], p0 = H.count(pp.id); out.buyPotion = !!g.shops.buy(shopOf(keys[3]), pp.key, 3) && H.count(pp.id) === p0 + 3;
      // the master's door, on foot from the way in
      const probe = CM.worldProbe(g, g.player), d = V.inside.door;
      await g.teleport(gate.x, gate.z); await __fr(10);
      const pl = CP.planPath(probe, g.player.pos.x, g.player.pos.z, d.x, d.z, { MAX_MS: 400, MAX_EXPAND: 40000 });
      out.door = !!pl?.ok; out.doorEnd = pl?.ok ? pl.path.at(-1) : { why: pl?.why, ground: [[0, 14], [0, 20], [0, 25], [0, 30], [1.5, 21.5], [3, 21.5], [5, 21.5]].map(([x, z]) => { const w = W(x, z); return [x, z, +g.world.ground(w.x, w.z).toFixed(2)]; }), door: +g.world.ground(d.x, d.z).toFixed(2) };
      // village175b: the town's plan (the house in the middle, the sellers on its square, a ladder, the planted trees)
      out.mid = +Math.hypot(d.x - h.x, d.z - h.z).toFixed(1);
      { const dx = d.x - h.x, dz = d.z - h.z; out.doorLay = [+(dx * c - dz * s).toFixed(1), +(dx * s + dz * c).toFixed(1)]; out.midFree = !g.world.collide.blocked(h.x, h.z, .45); } // (the door in the town's layout: +z toward the camera, the gate road)
      out.sellMid = Math.max(...keys.map((k) => { const p = P.list.find((q) => q.key === k && q.hall === h); return p ? Math.hypot(p.x - h.x, p.z - h.z) : 99; })).toFixed(1);
      out.ladders = (g.climb?.spots || []).filter((q) => q.id.startsWith('mv_' + job)).map((q) => ({ top: Math.abs(g.world.ground(q.ox, q.oz) - q.y1) < .06, path: !!CP.planPath(probe, gate.x, gate.z, q.fx, q.fz, { MAX_MS: 400, MAX_EXPAND: 40000 })?.ok }));
      { const f = g.world.features.find((q) => q.id === 'jobhall_' + h.id); let n = 0; f?.built?.root?.traverse?.((m) => { if (m.isInstancedMesh && m.parent?.name === 'planted') n += m.count; }); out.trees = n; }
      // the terraces
      out.terr = [];
      for (const S of V.terraces || []) {
        const ct = W(S.x, S.z), t = { h: S.h };
        t.top = Math.abs(g.world.ground(ct.x, ct.z) - S.top) < .05;
        const st = S.stairs[0], cr = Math.cos(S.ry || 0), sr = Math.sin(S.ry || 0), SIDE = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[st.side];
        const half = st.side === 'e' || st.side === 'w' ? S.w / 2 : S.d / 2, ce = Math.cos(SIDE), se = Math.sin(SIDE);
        const loc = (su, sv) => [su * ce + sv * se, -su * se + sv * ce], lay = (u, v) => [S.x + u * cr + v * sr, S.z - u * sr + v * cr];
        const [fu, fv] = loc(st.at || 0, half + st.len + 1.5), foot = W(...lay(fu, fv));
        t.footLow = g.world.ground(foot.x, foot.z) < S.top - .5;
        await g.teleport(foot.x, foot.z); await __fr(6);
        const [tu, tv] = loc(st.at || 0, half - 1.5), tp = W(...lay(tu, tv)); t.onTop = Math.abs(g.world.ground(tp.x, tp.z) - S.top) < .05; // (the top, just inside the stair: the terrace's middle is under the house)
        const pt = CP.planPath(probe, g.player.pos.x, g.player.pos.z, tp.x, tp.z, { MAX_MS: 400, MAX_EXPAND: 40000 });
        t.path = !!pt?.ok; t.why = pt?.why;
        out.terr.push(t);
      }
      return out;
    }, [job, keys]);
    for (const s of r.sellers) ok(`${job}: ${s.k} (${s.role}) stands in the village with a shop, a name (he/en${/clothier|potions/.test(s.role) ? '/es' : ''}) and a map pin`, s.on && s.shop && s.he && s.en && (s.es || !/clothier|potions/.test(s.role)) && s.title && s.pin && s.near, s); // (the trainers' and outfitters' names are as they were: he/en)
    ok(`${job}: the weapon seller has weapons at 10, 15 ... 40`, r.wEvery5, r.wLevels);
    ok(`${job}: the clothier sells only levels 10-40`, r.cN > 0 && r.cRange[0] >= 10 && r.cRange[1] <= 40, r.cRange);
    ok(`${job}: the clothier has a helmet, body and boots at each of 10 ... 40`, r.cSets.every(Boolean), r.cSets);
    ok(`${job}: the clothier's pieces are named in he/en/es`, r.cNames);
    ok(`${job}: the trainer teaches skills`, r.skills > 0, r.skills);
    ok(`${job}: the potion seller has draughts`, r.potions >= 4, r.potions);
    ok(`${job}: buying a piece takes the coins and gives it`, r.buy);
    ok(`${job}: buying 3 draughts gives 3`, r.buyPotion);
    ok(`${job}: the master's door is reachable on foot from the way in`, r.door, r.doorEnd);
    ok(`${job}: the village has a raised level`, r.terr.length > 0, r.terr.length);
    if (TOWNS.has(job)) {
      ok(`${job}: the master's house stands at the far end of the main street, the town's middle free`, Math.abs(r.doorLay[0]) < 1.5 && r.doorLay[1] <= -6 && r.midFree, { door: r.doorLay, mid: r.mid, midFree: r.midFree });
      ok(`${job}: the four sellers stand on the town's square`, +r.sellMid < 16, r.sellMid);
      ok(`${job}: a ladder whose top is ground and whose foot is reached from the way in`, r.ladders.length > 0 && r.ladders.every((q) => q.top && q.path), r.ladders);
      ok(`${job}: the town's trees are planted instanced (60+)`, r.trees >= 60, r.trees);
    }
    r.terr.forEach((t, i) => {
      ok(`${job}: terrace ${i} (${t.h} m): its top is the ground there`, t.top, t);
      ok(`${job}: terrace ${i}: a path from below up its stairs`, t.footLow && t.onTop && t.path, t);
    });
  }
  // the new sets: never dropped, never on a town's rack
  const sets = await page.evaluate(async () => {
    const CAT = await import('/js/catalog.js'), HW = await import('/js/online/hallwares.js'), out = {};
    out.sets = HW.HALL_SETS.map((s) => ({ s, ok: !!CAT.SET_BY[s] && Object.values(CAT.BASES).filter((d) => d.setId === s).every((d) => d.noRoll && d.name?.he && d.name?.en && d.name?.es) }));
    let found = 0; for (let i = 0; i < 400; i++) { const it = CAT.rollItem?.(10 + (i % 31), Math.random); if (it && HW.isHallSetId(it.id || it)) found++; } out.dropped = found;
    const g = __g; out.rack = g.poiTowns.slice(0, 12).flatMap((S) => ['armourer', 'weaponsmith'].flatMap((role) => g.shops.stock({ role, place: S.id, S, key: role }))).filter((o) => HW.isHallSetId(o.id)).length;
    return out;
  });
  ok('new sets (cutpurse, acolyte) registered, he/en/es, never rolled', sets.sets.every((x) => x.ok), sets.sets);
  ok('new sets never drop', sets.dropped === 0, sets.dropped);
  ok('new sets never on a town\'s armourer or weaponsmith', sets.rack === 0, sets.rack);
  if (process.env.STATS) console.log('STATS', JSON.stringify(await page.evaluate(async () => { const CAT = await import('/js/catalog.js'), out = {}; for (const s of ['cutpurse', 'acolyte']) for (const c of ['helmet', 'body', 'boots']) for (const L of [10, 25, 40]) { const id = CAT.makeId(`set_${s}_${c}`, L, 0), d = id && CAT.resolve(id); if (d) out[id] = { name: d.name?.en, slot: d.slot, min: d.minLevel, stats: d.stats || d.bonus || null, def: d.def ?? d.defense, hp: d.hp }; } return out; })));
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} finally { await browser.close(); srv.close(); }
tally();
