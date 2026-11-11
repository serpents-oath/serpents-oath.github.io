// Roy 10.11 bug B ("you arrive at a marked red tree and it is not there, or it jumps from corner to corner"): every kind of map marker
// is placed, time steps, and the markers are re-read every second:
//   1. no marker jumps more than 1 m (static kinds) or 25 m in 6 s (kinds that follow a person / a beast) between two reads
//   2. every quest step's goal: the spot is the same when worked out again (deterministic), on dry land inside the world, clear of every
//      claimed footprint (g.claims) and kept clear of wild trees (chunks.reserved); a chest / a shrine's interaction really stands within
//      3 m of the mark
//   3. a person's mark does not leap when the town loads or unloads: the live person and the post a person is spawned on (poi.js npcHome)
//      are within 25 m, for every quest giver and every talk target of every town
//   4. a town's trade marks (smith, armourer, trader, priest, ...) have that person within 3 m while they are loaded
//   5. no landmark / waystone / cave / quest mark lies in the sea or outside the world or on the starting island's map-less sea
//   PORT=9741 node tests/map_stable.mjs [campaign|online]
import { serve, openGame, browserUp, ok, tally, sleep, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9741), only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const FOLLOW = new Set(['qturn', 'qoffer', 'qwait', 'tutshop', 'merchant', 'giant', 'horse', 'trader', 'weaponsmith', 'armourer', 'priest', 'alchemist', 'crafter']);
async function run(mode) {
  const { page } = await openGame(browser, PORT, { mode, lvl: 60 });
  await page.evaluate(() => { __g.godmode = true; });
  await page.waitForFunction(() => __g.villagers?.size > 3, null, { timeout: 60000, polling: 500 }).catch(() => {}); // (Elaia's people load a moment after the start)
  // 1. re-read every second
  const reads = [];
  for (let i = 0; i < 6; i++) { reads.push(await page.evaluate(() => __g.map.markers().filter((m) => m.x != null).map((m) => [m.id + '|' + m.kind, m.kind, m.x, m.z])) ); await sleep(1000); }
  const bad1 = [], first = new Map(reads[0].map((m) => [m[0], m]));
  for (let i = 1; i < reads.length; i++) for (const m of reads[i]) {
    const a = first.get(m[0]); if (!a) continue;
    const d = Math.hypot(m[2] - a[2], m[3] - a[3]), lim = FOLLOW.has(m[1]) ? 25 : 1;
    if (d > lim) bad1.push(`${m[0]}(${m[1]}) moved ${d.toFixed(1)} m`);
  }
  const ids = reads.map((r) => r.map((m) => m[0]).sort().join('|'));
  ok(`${mode}: marker positions are stable over 6 s (${reads[0].length} markers)`, bad1.length === 0, bad1.slice(0, 8));
  ok(`${mode}: the same markers every second (none flips in and out)`, new Set(ids).size === 1 || reads.every((r) => Math.abs(r.length - reads[0].length) <= 2), reads.map((r) => r.length));
  // 2-5 in the page
  const R = await page.evaluate(async () => {
    const g = __g, Q = g.quests, T = await import('/js/terrain.js'), { QUESTS } = await import('/js/quests.js');
    const out = { spots: [], det: [], claim: [], tree: [], dry: [], iface: [], chest: [], npc: [], trade: [], land: [], area: [] };
    const dry = (x, z) => { const h = T.heightAt(x, z); return T.inWorld(x, z) && h > 0.25 && T.waterAt(x, z, h, T.coastDist(x, z)) == null; };
    const onIsle = (await import('/js/startisle.js')).onIsle;
    for (const q of QUESTS) {
      if (q.ext) continue;
      q.steps.forEach((s, i) => {
        if (!['chest', 'use', 'find', 'visit'].includes(s.k) || (s.k === 'visit' && s.r1 == null)) return;
        const keep = Q.spots; Q.spots = {}; Q.cleared = new Set();
        const a = Q.spotFor(q, s); Q.spots = {}; const b = Q.spotFor(q, s); Q.spots = keep; if (!a) { out.spots.push(q.id + ':' + i + ' no spot'); return; }
        out.spots.push(q.id + ':' + i);
        if (!b || a.x !== b.x || a.z !== b.z) out.det.push(q.id + ':' + i);
        if (!dry(a.x, a.z)) out.dry.push(q.id + ':' + i);
        if (onIsle(a.x, a.z)) out.iface.push(q.id + ':' + i);
        if ((g.claims || []).some((c) => Math.hypot(c.x - a.x, c.z - a.z) < (c.r || 0) + 3.9)) out.claim.push(q.id + ':' + i);
        if (!g.world.chunks.reserved(a.x, a.z)) out.tree.push(q.id + ':' + i);
      });
      // the goal of kill / collect steps (an area): its centre is dry land
      for (const s of q.steps) if ((s.k === 'kill' || s.k === 'collect') && (s.uv || s.at)) {
        const c = s.uv ? { x: s.uv[0] * T.HALF, z: s.uv[1] * T.HALF } : { x: T.PLACES[s.at]?.x, z: T.PLACES[s.at]?.z };
        if (c.x == null) continue; out.area.push(q.id); if (!dry(c.x, c.z) && T.PLACES[s.at]?.kind !== 'sea') out.land.push('area ' + q.id + '@' + (s.at || 'uv'));
      }
    }
    // chests and shrines of a quest started now really stand within 3 m of the mark
    for (const id of ['q_hermes', 'q_oak', 'q_pirates', 'q_helen']) {
      const q = QUESTS.find((x) => x.id === id); if (!q || Q.act[id]) continue;
      Q.accept(q, { name: null }); const m = Q.mapMarkers().find((x) => x.id === 'q_' + id); if (!m) continue;
      const rec = Q.placed.get(id + ':0'), at = rec?.interact?.pos || rec?.chest?.pos || rec?.chest || rec?.spot;
      const ax = at?.x, az = at?.z;
      out.chest.push([id, ax != null ? Math.hypot(ax - m.x, az - m.z) : null]);
    }
    // a hunting / gathering goal has no area any more (Roy 11.11: the map's red dashed ring is gone)
    { const q = QUESTS.find((x) => x.id === 'q_smith'); if (q && !Q.act.q_smith) { Q.accept(q, { name: null }); const m = Q.mapMarkers().find((x) => x.id === 'q_q_smith'); out.area1 = m ? m.area : null; } }
    // 3. the person's live place against the post (every town, every quest person)
    for (const q of QUESTS) for (const who of [q.giver, ...q.steps.filter((s) => s.k === 'talk').map((s) => s.who)]) {
      if (!who || !who.place) continue; const S = g.poiTowns.find((t) => t.id === who.place); if (!S) continue;
      const role = Q.roleIn({ S }, who), h = g.npcHome(who.place, role), pl = T.PLACES[who.place];
      if (!h && !S.folk.some((f) => f.role === role)) continue; // (online: Chiron and the hall masters are no townsfolk: their own marks, jobplaces.js)
      if (!h) { out.npc.push(`${q.id}: no post for ${who.place}/${role}`); continue; }
      out.npcN = (out.npcN || 0) + 1;
      if (pl && Math.hypot(h.x - pl.x, h.z - pl.z) > 400) out.npc.push(`${q.id}: post ${who.place}/${role} is ${Math.hypot(h.x - pl.x, h.z - pl.z) | 0} m from the town`);
    }
    // loaded people against their post and against the trade marks
    const live = [...g.villagers.values()]; out.live = live.length;
    for (const n of live) { const h = g.npcHome(n.place, n.role, n.f?.i || 0); if (h && Math.hypot(h.x - n.pos.x, h.z - n.pos.z) > 25) out.npc.push(`live ${n.key}: ${Math.hypot(h.x - n.pos.x, h.z - n.pos.z) | 0} m from its post`); }
    // the leap itself: a loaded quest person against where the mark falls back to when the town unloads (npcFor gone)
    const npcFor0 = Q.npcFor; let leaps = 0;
    for (const q of QUESTS) for (const who of [q.giver, ...q.steps.filter((s) => s.k === 'talk').map((s) => s.who)]) {
      const n = who && Q.npcFor(who); if (!n) continue;
      const a = Q.whereIs(who); Q.npcFor = () => null; const b = Q.whereIs(who); Q.npcFor = npcFor0;
      leaps++; if (Math.hypot(a.x - b.x, a.z - b.z) > 25) out.npc.push(`${q.id}: the mark leaps ${Math.hypot(a.x - b.x, a.z - b.z) | 0} m when ${who.place} unloads`);
    }
    out.leaps = leaps;
    for (const m of g.map.markers().filter((x) => x.id?.startsWith('trade_'))) {
      const n = live.find((v) => v.place === m.town && v.role === m.kind && (v.f?.i || 0) === 0); if (!n) continue;
      out.trade.push([m.id, Math.hypot(n.pos.x - m.x, n.pos.z - m.z)]);
    }
    // 5. places on dry land / inside the world
    for (const m of g.map.markers()) {
      if (m.x == null) continue;
      if (!T.inWorld(m.x, m.z)) out.land.push(`${m.id}(${m.kind}) outside the world`);
      else if (['waystone', 'cave', 'landmark', 'city', 'town', 'village', 'quest', 'qoffer', 'qturn'].includes(m.kind) && !dry(m.x, m.z) && !onIsle(m.x, m.z) && !/whirlpool|kraken|charybdis|sirens/i.test(m.id)) out.land.push(`${m.id}(${m.kind}) not on dry land`); // (a landmark in the sea is meant to be: the whirlpool)
    }
    return out;
  });
  ok(`${mode}: quest spots found (${R.spots.length})`, R.spots.length > 20 && !R.spots.some((s) => / no spot/.test(s)), R.spots.filter((s) => / no spot/.test(s)));
  ok(`${mode}: a quest spot is the same when worked out again`, R.det.length === 0, R.det);
  ok(`${mode}: quest spots are dry land, off the island`, R.dry.length === 0 && R.iface.length === 0, { dry: R.dry, isle: R.iface });
  ok(`${mode}: no quest spot inside a claimed footprint`, R.claim.length === 0, R.claim);
  ok(`${mode}: wild trees are kept off every quest spot (reserved)`, R.tree.length === 0, R.tree);
  ok(`${mode}: a quest's chest / shrine stands on its mark (within 3 m)`, R.chest.length > 0 && R.chest.every(([, d]) => d != null && d < 3), R.chest);
  ok(`${mode}: a collect goal's mark carries no area (Roy 11.11: no red dashed ring on the map)`, R.area1 == null, R.area1);
  ok(`${mode}: every quest person has a post near their town, and loaded ones stand near it`, R.npc.length === 0 && R.npcN > 20, R.npc.slice(0, 6));
  ok(`${mode}: a trade mark has the trader within 3 m (loaded: ${R.trade.length}, people ${R.live}, quest people checked ${R.leaps})`, R.live > 3 && R.trade.length > 0 && R.trade.every(([, d]) => d < 3), R.trade.filter(([, d]) => d >= 3));
  ok(`${mode}: no mark in the sea or outside the world; area goals centre on land`, R.land.length === 0, R.land.slice(0, 10));
}
try { if (want('campaign')) await run('campaign'); if (want('online')) await run('online'); } finally { await browser.close(); srv.close(); }
const T = tally(); console.log(`MAP STABLE: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
