// gm157 (the rebuild of map148, Roy 13.11: "I liked what you did with the MASTER HALLS. But it should be like this only after
// talking to CHIRON the first time and then again when taking a second profession ... It should show on the map exactly like
// other towns. The PQS should be marked differently from all the other CAVES. Make it an icon of its own."), the real game
// online in headless Chromium:
//   1. a fresh character: the four halls are plain villages under their own names (no beacon), on the map and the minimap
//   2. after Chiron's first talk (flags.jp.hallsMarked) and before the first oath: the four halls marked. Roy 19.11 ("tone
//      them down!! ... like a normal city/village, just with a different marking"): marked = the same plain village pin under
//      its own name with one small mark in the hall's hue (marker.hall), no beacon (marker.beacon is never set)
//   3. a job taken (the first oath): plain villages again
//   4. the Second Oath open (flags.secondOath >= 1) with no second job: the beacons; with the second job: plain again
//   5. every party quest's entrance is a 'pq' pin (its own three-companions icon, never the cave mouth), the legend says
//      "Party dungeon (PQ)" right after Portal; the caves keep their own icon; on the minimap too
//   PORT=9769 node tests/gm157_map.mjs        SHOTS=/dir/ saves gm157_halls.png and gm157_pq.png
// Prints one line per check and "n passed, m failed"; exits 1 on any failure.
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9769), SHOTS = process.env.SHOTS || '';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 1, label: 'map' });
  await quiet(page);
  const HALLS = ['marathon', 'grove', 'hecate', 'den'];
  const read = () => page.evaluate(async (H) => {
    // (the beacons follow the state every half second of game time; under the software renderer a frame can take seconds, so
    // wait until the game's own updater has caught up with the rule: every hall's beacon equal to jobPlaces.beaconOn())
    const JP = __g.jobPlaces, want = () => JP.beaconOn();
    for (let i = 0; i < 360 && Object.values(JP.HALLS).some((h) => h.place.beacon !== want()); i++) await new Promise((r) => setTimeout(r, 250));
    const mk = __g.map.markers();
    return H.map((id) => { const m = mk.find((x) => x.id === id); return m ? `${id}:${m.kind}${m.hall ? '*' : ''}${m.beacon ? '!' : ''}:${m.name}` : id + ':-'; });
  }, HALLS);
  const plain = (r) => r.every((x) => /^\w+:village:[^*]/.test(x) && !x.includes('*'));
  const lit = (r) => r.every((x) => /^\w+:village\*:/.test(x)); // (Roy 19.11: marked = the plain village pin + its small mark (m.hall); never the loud beacon (m.beacon))
  const J = (o) => page.evaluate((o) => {
    const g = __g; g.flags.jp ||= {};
    if ('marked' in o) { if (o.marked) g.flags.jp.hallsMarked = 1; else delete g.flags.jp.hallsMarked; }
    if ('second' in o) g.flags.secondOath = o.second;
    for (const k of ['active', 'second']) if (k + 'Job' in o) Object.defineProperty(g.jobs, k, { get: () => o[k + 'Job'], configurable: true }); // (a stand-in for the oath's state)
  }, o);

  const r1 = await read();
  ok('1: a fresh character: the halls are plain villages under their own names', plain(r1) && r1.some((x) => /Plain of Marathon/.test(x)), r1);
  await J({ marked: true });
  const r2 = await read();
  ok('2: after Chiron\'s first talk, before the first oath: the four marked villages (plain pins, own names, a small mark)', lit(r2) && r2.some((x) => /Plain of Marathon/.test(x)), r2);
  if (SHOTS) { await page.evaluate(() => __g.map.open({})); await sleep(2500); await page.screenshot({ path: SHOTS + 'gm157_halls_on.png' }); await page.evaluate(() => __g.map.close?.()); await sleep(500); }
  await J({ activeJob: 'warrior' });
  const r3 = await read();
  ok('3: the first oath taken: plain villages again', plain(r3), r3);
  await J({ second: 1 });
  const r4 = await read();
  ok('4: the Second Oath open with no second job: the marked villages again', lit(r4), r4);
  await J({ secondJob: 'archer' });
  const r5 = await read();
  ok('4: the second job taken: plain villages', plain(r5), r5);
  await J({ secondJob: null, second: 0 });
  ok('4: no Second Oath (flags.secondOath 0) with a job: plain', plain(await read()));
  const mm = await page.evaluate(() => { __g.ui?.drawMinimap?.(); return __g.ui.minimapPins?.().beacons?.length ?? -1; });
  ok('1: the minimap draws no hall beacon then', mm === 0 || mm === -1, mm);

  // ---- the party quests
  const pq = await page.evaluate(async () => {
    for (let i = 0; i < 40 && ![...(__g.mapPins || new Map()).keys()].some((k) => /^dg_/.test(k)); i++) await new Promise((r) => setTimeout(r, 250));
    const mk = __g.map.markers();
    return { pins: [...(__g.mapPins || new Map())].filter(([k]) => /^dg_/.test(k)).map(([k, m]) => k + ':' + m.kind), pqm: mk.filter((m) => m.kind === 'pq').map((m) => m.id + ':' + m.tip), caves: mk.filter((m) => m.kind === 'cave').length,
      icon: getComputedStyle(document.documentElement).getPropertyValue('--pi-party').trim().length, cave: getComputedStyle(document.documentElement).getPropertyValue('--pi-cave').trim().slice(0, 80) };
  });
  ok('5: every party quest entrance is a "pq" pin (not a cave)', pq.pins.length >= 5 && pq.pins.every((x) => x.endsWith(':pq')) && pq.pqm.length === pq.pins.length && pq.pqm.every((x) => x.endsWith(':dungeon')), pq);
  ok('5: the caves keep the cave mouth; the PQ has its own picture', pq.caves > 5 && pq.icon > 40, { caves: pq.caves, icon: pq.icon });
  await page.evaluate(async () => { const P = __g.mapPins.get('dg_rootbound'); if (P) await __g.teleport(P.x + 40, P.z + 30); });
  await sleep(1500);
  await page.evaluate(() => __g.map.open({})); await sleep(2500);
  const lg = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.legend li span')].map((e) => e.textContent), marks: document.querySelectorAll('.mk.t-pq').length }));
  ok('5: the legend: "Party dungeon (PQ)" right after Portal (or where Portal would be); the pins drawn', lg.rows.includes('Party dungeon (PQ)') && (!lg.rows.includes('Portal') || lg.rows.indexOf('Party dungeon (PQ)') === lg.rows.indexOf('Portal') + 1) && lg.marks >= 1, lg);
  if (SHOTS) await page.screenshot({ path: SHOTS + 'gm157_pq.png' });
  await page.evaluate(() => __g.map.close?.()); await sleep(600);
  const he = await page.evaluate(async () => { const I = await import('/js/i18n.js'); return [I.UI.mk.pq.he, I.UI.mk.pq.es]; });
  ok('5: the legend in Hebrew and Spanish', he[0] === 'מבוך קבוצתי (PQ)' && he[1] === 'Mazmorra de grupo (PQ)', he);
  const mini = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 800)); return (__g.ui.minimapPins?.().pins || []).map((p) => p.kind || p.m?.kind || p).filter((k) => k === 'pq').length; });
  ok('5: the minimap draws the PQ pin', mini >= 1, mini);
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} finally {
  await browser.close(); srv.close?.();
}
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
