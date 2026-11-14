// pq159 (Roy 14.11: "the boss in the PQ again broke through the borders of the map.. he is too boring in his attack: more kinds
// of attacks, and harder"). For each of the five party quests (online dev start, the page's stand-in server), in its arena:
//   * every part of its boss (the old ones and the added moves of pqmoves.js), forced one at a time for a while, with the hero
//     standing by the wall at a new spot every 2 s AND the boss shoved toward the wall every frame (what main.js's bodies'
//     shove did unchecked): after every frame of its own the boss's whole body is inside the arena (centre + radius within
//     the rim) and never on a wall, a pillar or the void (realm.blocked); every monster of the run stands on open floor;
//   * every added move draws its telegraph and lands, and every blow that lands has had a red shape at that spot for at least
//     MIN_WIND (0.8 s) of game time (each wave / each lane its own);
//   * the summons bring adds and never more than their cap; the leaps put the body on open floor;
//   * it prints the numbers that make it a party's fight: a blow of each part as a share of a level-min hero's life.
// The fight is stepped by hand (g.paused, 1/30 s frames) so the numbers are the game's own time, not the machine's.
//   PORT=9791 node tests/pq159_bosses.mjs        ONLY=rootbound,helike (env) runs only those; PARTS=fray,leap only those parts; PER=7 s each
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9791);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PER = +(process.env.PER || 7); // game seconds per forced part
const PARTS = process.env.PARTS ? process.env.PARTS.split(',') : null; // (only these parts)
const LIST = ['rootbound', 'kabeiroi', 'anemoi', 'helike', 'starfall'].filter((d) => !ONLY || ONLY.includes(d));
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
try {
  for (const did of LIST) {
    const lv = { rootbound: 27, kabeiroi: 45, anemoi: 85, helike: 125, starfall: 155 }[did];
    const { page, ctx, errors } = await openGame(browser, PORT, { lvl: lv, w: 640, h: 400, label: did });
    try {
      // the lobby, its window, in; then every room's goal taken as done, into the arena
      await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
      await page.evaluate(async (did) => { const { DUNGEONS } = await import('/js/online/dungeons/data.js'), { PLACES } = await import('/js/terrain.js'); const P = PLACES[DUNGEONS.find((x) => x.id === did).near]; await __g.teleport(P.x + 30, P.z + 30); }, did);
      await until(page, (did) => !!__g.dungeons.lobbies.list.find((L) => L.d.id === did)?.rig, did, 90);
      await page.evaluate(async (did) => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === did), C = __g.dungeons.lobbies.circleOf(L); await __g.teleport(C.x, C.z); }, did);
      await sleep(1500);
      await page.evaluate((did) => __g.dungeons.lobbies.list.find((L) => L.d.id === did).it.onUse(), did);
      await sleep(500); await page.click('#dg-info [data-a=enter]');
      ok(`${did}: in the party quest`, await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene, null, 90));
      await page.evaluate(async () => { const run = __g.dungeons.run, ai = run.d.route.findIndex((r) => r.kind === 'arena'); for (let k = 0; k < ai; k++) run.done[k] = true; const A = run.R.props.arena; await __g.teleport(A.x, A.z + A.r * .55); });
      ok(`${did}: the boss rises and fights`, await until(page, () => { const B = __g.dungeons.run.boss; return B?.engaged && B.state !== 'spawn' && B.state !== 'trans'; }, null, 90));
      const R = await page.evaluate(async ([PER, PARTS]) => {
        const g = __g, run = g.dungeons.run, B = run.boss, Ar = run.R.props.arena, RM = g.world.realm, { MIN_WIND } = await import('/js/online/dungeons/data.js'), { isMove } = await import('/js/online/dungeons/pqmoves.js');
        g.paused = true; g.godmode = true;
        const out = { parts: {}, bad: [], mobBad: 0, unfair: [], maxAdds: 0, moves: [] };
        // the telegraphs and the blows, in game time
        const teles = [];
        for (const k of ['circle', 'cone', 'lane']) { const f = g.proj[k].bind(g.proj); g.proj[k] = (...a) => {
          const T = { k, x: a[0], z: a[1], a: k === 'circle' ? 0 : a[2], t: g.time }; teles.push(T); const tl = f(...a);
          // a shape that rides on the boss (the rush's lane after a shove) is where it was last moved to
          if (tl?.move) { const m = tl.move.bind(tl); tl.move = (x, z, an) => { T.x = x; T.z = z; if (an != null && Math.abs(an - T.a) > .02) { T.a = an; T.t = g.time; } return m(x, z, an); }; } // (turned: a new warning from now)
          return tl;
        }; }
        const hits = []; const h0 = run.ctx.hit; run.ctx.hit = (S) => { hits.push({ ...S, t: g.time, key: B.part?.key }); return h0(S); };
        const step = async (n, dt = 1 / 30, each) => {
          for (let i = 0; i < n; i++) {
            g.time += dt; g.tick = (g.tick || 0) + 1;
            // the bodies' shove toward the wall (main.js pushPairs, unchecked for walls), then its frame
            const dx = B.pos.x - Ar.x, dz = B.pos.z - Ar.z, d = Math.hypot(dx, dz) || 1; B.pos.x += dx / d * .35; B.pos.z += dz / d * .35;
            for (const e of [...g.enemies]) if (!e.dead) e.update(dt);
            const p = B.pos, dd = Math.hypot(p.x - Ar.x, p.z - Ar.z);
            if (!B.dead && B.dyingT < 0 && (RM.blocked(p.x, p.z) || dd + Math.min(B.radius * .9, Ar.r * .3) > Ar.r + .25)) out.bad.push({ k: B.part?.key || B.state, d: +dd.toFixed(2), r: B.radius, ar: Ar.r, pd: !!RM.plateDown?.(p.x, p.z), bl: RM.blocked(p.x, p.z) });
            run.update(dt);
            for (const e of g.enemies) if (!e.dead && e !== B && e.dgRun === run.id && RM.blocked(e.pos.x, e.pos.z)) out.mobBad++;
            out.maxAdds = Math.max(out.maxAdds, g.enemies.filter((e) => !e.dead && String(e.netId || '').includes(':add:')).length);
            g.proj.update(dt); g.fx.update(dt); g.skillFx.update(dt, g.R.camera);
            each?.(i);
            if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0));
          }
        };
        const B0 = B.B, keys = Object.keys(B0.parts).filter((k) => k !== 'roar' && (!PARTS || PARTS.includes(k)));
        for (const key of keys) {
          for (const e of g.enemies) if (!e.dead && String(e.netId || '').includes(':add:')) e.damage(1e9, e.pos, {});
          B.B = { ...B0, phases: B0.phases.map((P) => ({ ...P, parts: [key] })) }; B.cancelPart?.(); B.exposedT = 0; B.gap = .2;
          const h1 = hits.length, t1 = teles.length;
          await step(Math.round(PER * 30), 1 / 30, (i) => {
            B.next = {}; if (i % 60 === 0) { const a = Math.random() * Math.PI * 2, rr = Ar.r - 1.2; const H = g.player; H.pos.x = Ar.x + Math.sin(a) * rr; H.pos.z = Ar.z + Math.cos(a) * rr; g.world.resolve?.(H.pos, .4); }
          });
          const mine = hits.slice(h1).filter((h) => h.key === key);
          out.parts[key] = { kind: B0.parts[key].kind, move: isMove(B0.parts[key]), teles: teles.length - t1, hits: mine.length };
          // every blow of this part had a red shape at its spot >= MIN_WIND before (circles by centre, cones/lanes by origin+angle)
          for (const h of mine) {
            if (!['c', 'o', 'l'].includes(h.s)) continue;
            const want = h.s === 'c' ? 'circle' : h.s === 'o' ? 'cone' : 'lane';
            const okT = teles.some((T) => T.k === want && Math.hypot(T.x - h.x, T.z - h.z) < (h.s === 'c' ? .6 : 1.5) && (h.s === 'c' || Math.abs(Math.atan2(Math.sin(T.a - h.a), Math.cos(T.a - h.a))) < .25) && h.t - T.t >= MIN_WIND - .04);
            if (!okT && isMove(B0.parts[key])) out.unfair.push({ key, s: h.s, t: +h.t.toFixed(2) });
          }
        }
        B.B = B0;
        // the numbers: a blow of each part against a hero of the quest's floor level, as a share of her life
        const H = g.player, hp = H.maxHp || g.hero?.maxHp; out.hp = hp; out.raw = Math.round(B.raw());
        out.share = Object.fromEntries(keys.filter((k) => B0.parts[k].mul > 0).map((k) => [k, Math.round(B.raw() * B0.parts[k].mul / hp * 100)]));
        g.paused = false;
        return out;
      }, [PER, PARTS]);
      const moves = Object.entries(R.parts).filter(([, v]) => v.move);
      console.log(`      ${did}: hero hp ${R.hp}, boss blow ${R.raw}; % of her life per blow:`, JSON.stringify(R.share));
      console.log(`      parts:`, JSON.stringify(R.parts));
      ok(`${did}: at least 3 added moves of 3 different kinds`, moves.length >= 3 && new Set(moves.map(([, v]) => v.kind)).size >= 3, moves.map(([k, v]) => `${k}:${v.kind}`));
      ok(`${did}: every added move draws its telegraph and lands`, moves.every(([, v]) => v.teles > 0 && v.hits > 0), moves.filter(([, v]) => !(v.teles > 0 && v.hits > 0)));
      ok(`${did}: every added move's blow had its red shape there >= 0.8 s before`, R.unfair.length === 0, R.unfair.slice(0, 6));
      ok(`${did}: the boss stays inside the arena through every part, shoved toward the wall every frame`, R.bad.length === 0, R.bad.slice(0, 6));
      ok(`${did}: every monster of the run stays on open floor`, R.mobBad === 0, R.mobBad);
      ok(`${did}: the summons bring adds, never past the party cap`, R.maxAdds > 0 && R.maxAdds <= 7, R.maxAdds);
      ok(`${did}: no page errors`, errors.length === 0, errors.slice(0, 3));
    } finally { await ctx.close(); }
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
