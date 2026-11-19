// pq172 (Roy 14.11, the level 20-30 party quest, "The Lost Grove of Pan", boss Melanthos): what his request asked for, checked.
//   * the three quest rooms are about twice the area, and each sends 5 waves of its own monsters (each as many as the room
//     had), the first as the party sets foot in it and one every 10 s of the clock after, without waiting: they stack;
//     a room is clear only when its tasks are done AND every wave is out and down (the clock here is the page's game time);
//   * the tasks complete only by doing them: a creature's guards hold it (the host checks too); the flute stones wait for
//     the listening stones; the echo stone sings only the note the creatures did not tell; a wrong note that is the
//     tune's first starts it again; the stream trickles until the wheel turns and runs full when the roots are cleared, a
//     cleared tangle sinks away; the way in says no "room clear" and has two things to read;
//   * the boss: 1.5x the HP (hpX 3 -> 4.5), every blow +35% (blow 68 -> 92), none of them takes a level-20 hero of the
//     test's kit from full in one blow outside its throes (printed); about 3x the adds over a fight (printed);
//   * PHASE 4, his death throes: at 0 HP he does not fall: 20 s in which no blow hurts him, a banner and a dying bar; he is
//     2x as fast and hits 2x as hard; his death cry takes ~70% of her life in the open and nothing behind a standing stone;
//     the server's word that he fell waits for the throes; at 20 s he falls and the quest is won.
//   * pq172b (Roy 15.11): the whole party down during his throes: he still falls at 20 s and gives his kill EXP, but no
//     PQ prize (dungeon_claim never called), a word in three languages, and the run ends as a failed run ends.
// The fights are stepped by hand (g.paused, 1/30 s frames): every time here is the game's own.
//   PORT=9817 node tests/pq172.mjs
import { ok, tally, serve, browserUp, openGame, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9817);
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };

// ------------------------------------------------------------------ the data (no browser)
const { CONTENT } = await import(`${ROOT}/js/online/dungeons/content.js`);
const { DUNGEONS, BOSSES } = await import(`${ROOT}/js/online/dungeons/data.js`);
const G = CONTENT.rootbound, D = DUNGEONS.find((d) => d.id === 'rootbound'), B = BOSSES.melanthos;
const OLD = { gr_glade: [30, 24, 7], gr_stones: [26, 22, 6], gr_stream: [28, 22, 8] }; // (master: w, len, monsters the room had)
for (const [id, [w, len, n]] of Object.entries(OLD)) {
  const r = G.route.find((x) => x.id === id), k = (r.w * r.len) / (w * len), cnt = r.wv.foes.reduce((a, f) => a + f[1], 0);
  ok(`${id}: about twice the area (${w}x${len} -> ${r.w}x${r.len}: x${k.toFixed(2)})`, k > 1.9 && k < 2.15, k);
  ok(`${id}: 5 waves, 10 s apart, each as many as the room had (${cnt})`, r.wv.n === 5 && r.wv.every === 10 && cnt === n, [r.wv.n, r.wv.every, cnt]);
}
ok('boss: 1.5x the HP (hpX 3 -> 4.5)', D.hpX === 4.5, D.hpX);
ok('boss: every blow +35% (68 -> 92)', B.blow === 92 && Math.abs(92 / 68 - 1.35) < .01, B.blow);
// the adds over a reference fight of TARGET_S (420 s), the party killing them as they come (the caps bound how many stand at
// once, not how many come): the wild summons (every cd s, n each, in the two later phases, taken as 2/3 of the fight), the
// quest's own calls (every `every` s in the listed phases, a third each) and the roar's
{
  const fight = 420, wild = B.parts.wild, sum = G.pqx.summon, per = (n) => (n[0] + n[1]) / 2;
  const nowWild = fight * (2 / 3) / wild.cd * per(wild.n), oldWild = fight * (2 / 3) / 24 * per([3, 4]);
  const nowSum = sum.phases.length / 3 * fight / sum.every * sum.foes.length, oldSum = 2 / 3 * fight / 32 * 2;
  const nowRoar = B.parts.roar.adds.reduce((a, f) => a + f[1], 0), oldRoar = 1;
  const k = (nowWild + nowSum + nowRoar) / (oldWild + oldSum + oldRoar);
  console.log(`      adds over a ${fight} s fight, about: before ${Math.round(oldWild + oldSum + oldRoar)}, now ${Math.round(nowWild + nowSum + nowRoar)} (x${k.toFixed(2)}); standing at once at most: wild ${wild.cap.join('/')} (was 4/7), calls ${sum.cap.join('/')} (was 2/3) (solo/party)`);
  ok('boss: about 3x the summoned adds over a fight', k > 2.5 && k < 3.6, k);
}
ok('boss: death throes of 20 s, 2x stronger and faster, a death cry and a stampede of ~70% each', B.agony?.dur === 20 && B.agony.dmgX === 2 && B.agony.speedX === 2 && B.parts.dirge?.kind === 'nova' && B.parts.trample?.kind === 'trample' && Math.abs(B.parts.dirge.pm - .7) < .01 && Math.abs(B.parts.trample.pm - .7) < .01);
for (const k of ['agony', 'agonyBar', 'agonySpent', 'novaSay', 'trampleSay']) ok(`text ${k} in he/en/es`, ['he', 'en', 'es'].every((l) => G.dx[k]?.[l]), G.dx[k]);

// ------------------------------------------------------------------ in the game
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 20, w: 640, h: 400, label: 'pq172' });
  try {
    await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; window.__toasts = []; const T = __g.ui.toast.bind(__g.ui); __g.ui.toast = (h, ms, w) => { window.__toasts.push(String(h).replace(/<[^>]+>/g, '')); return T(h, ms, w); }; window.__banners = []; const D = __g.ui.discover?.bind(__g.ui); __g.ui.discover = (a, b) => { window.__banners.push(JSON.stringify(b)); return D?.(a, b); }; });
    await page.evaluate(async () => { const { DUNGEONS } = await import('/js/online/dungeons/data.js'), { PLACES } = await import('/js/terrain.js'); const P = PLACES[DUNGEONS[0].near]; await __g.teleport(P.x + 30, P.z + 30); });
    await until(page, () => !!__g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound')?.rig, null, 120);
    await page.evaluate(async () => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound'), C = __g.dungeons.lobbies.circleOf(L); await __g.teleport(C.x, C.z); });
    await sleep(1200);
    await page.evaluate(() => __g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound').it.onUse());
    await sleep(500); await page.evaluate(() => document.querySelector('#dg-info [data-a=enter]').click());
    ok('in the grove', await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene && !!__g.dungeons.run?.pq, null, 120));
    // the stepper: the run's clock is the page's game time from here on
    await page.evaluate(() => {
      const g = __g, run = g.dungeons.run; run.net.now = () => g.time; g.paused = true;
      window.__step = async (secs, each) => { const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { const dt = 1 / 30; g.time += dt; g.tick = (g.tick || 0) + 1; for (const e of [...g.enemies]) if (!e.dead) e.update(dt); run.update(dt); g.proj.update(dt); g.fx.update(dt); g.skillFx?.update?.(dt, g.R.camera); each?.(i); if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0)); } };
      window.__inRoom = (id, fz = .5) => { const R = run.R.layout.rooms.find((r) => r.id === id); g.player.pos.x = R.cx; g.player.pos.z = R.z0 - (R.z0 - R.z1) * fz; g.player.pos.y = g.world.ground(g.player.pos.x, g.player.pos.z); return R; };
      window.__alive = (pre) => g.enemies.filter((e) => !e.dead && String(e.netId || '').includes(pre)).length;
      window.__kill = (pre = '') => { for (const e of g.enemies) if (!e.dead && e.dgRun === run.id && !e.boss && String(e.netId || '').includes(pre)) e.damage(1e9, g.player.pos, {}); };
    });
    // ---------------------------------------------------------------- the way in
    const E = await page.evaluate(async () => { const run = __g.dungeons.run; __inRoom('gr_arch'); await __step(2); return { toasts: window.__toasts.splice(0), its: __g.interactables.filter((it) => { try { return it.cond?.() && Math.abs(it.pos.z - run.R.layout.rooms[0].cz) < 8; } catch { return false; } }).map((it) => typeof it.label === 'function' ? it.label() : it.label) }; });
    ok('the way in: no "room clear" toast for a hall nobody fought in', !E.toasts.some((t) => /clear/i.test(t)), E.toasts);
    ok('the way in: two things to read (Thyra\'s note, the spring)', E.its.filter((l) => /Read/.test(l)).length === 2, E.its);
    // ---------------------------------------------------------------- the glade: the waves
    const W = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, pq = run.pq, out = {};
      __inRoom('gr_glade', .02); await __step(1); out.before = pq.S.wv?.gr_glade ?? null; // (in the doorway: not in it yet)
      __inRoom('gr_glade', .2); const t0 = g.time; await __step(.5); out.t0 = (pq.S.wv?.gr_glade ?? -1) - t0;
      // a creature's guards hold it: the host's own check (the presser's page is not the only gate)
      const gl = pq.d.route.find((x) => x.id === 'gr_glade'), RS = gl.tasks.find((x) => x.id === 'rescue'), T0 = pq.ts('gr_glade', 'rescue');
      out.guards = pq.alive(pq.itemGuards(gl, RS, 0)); pq.apply({ r: 'gr_glade', t: 'rescue', a: 'take', i: 0, who: 'x' }); out.tookGuarded = !!(T0.got & 1);
      __kill(':gr_glade:rescue:g:0:'); await __step(.3); pq.apply({ r: 'gr_glade', t: 'rescue', a: 'take', i: 0, who: 'x' }); out.tookFree = !!(T0.got & 1);
      // (counted as sent: some of them burst or fall on their own; the stacking is what came, not what still stands)
      const sent = () => [...run.spawned.keys()].filter((k) => k.includes(':gr_glade:wv:')).length;
      const at = async (s) => { await __step(pq.S.wv.gr_glade + s - g.time); return sent(); };
      out.n = [await at(.6), await at(9.6), await at(10.6), await at(20.6), await at(40.6), await at(60)]; out.standing = __alive(':gr_glade:wv:');
      out.toasts = window.__toasts.splice(0).filter((t) => /wave/i.test(t)).length;
      out.obj = document.getElementById('dg-obj')?.innerText.replace(/\n/g, ' | ');
      // the tasks done while waves stand: not clear; every wave down: clear
      const T = pq.ts('gr_glade', 'rescue'); T.got = 7; pq.ts('gr_glade', 'reed').ok = 1; __kill(':gr_glade:rescue:'); __kill(':gr_glade:reed:');
      await __step(1); out.doneWithWaves = run.done[1];
      __kill(':gr_glade:wv:'); await __step(1.5); out.doneAfter = run.done[1];
      return out;
    });
    console.log('      glade waves:', JSON.stringify(W));
    ok('a guarded creature cannot be freed (the host checks too)', W.guards && !W.tookGuarded, W);
    ok('...and is freed once its guards are down', W.tookFree);
    ok('waves: none before the party is in the room (the doorway does not count)', W.before == null, W.before);
    ok('waves: the first comes as the party sets foot in it', Math.abs(W.t0) < .2, W.t0);
    ok('waves: 7 at once, 10 s later 14, 20 s 21 (they stack), 5 waves in all (35 sent), no sixth', JSON.stringify(W.n) === JSON.stringify([7, 7, 14, 21, 35, 35]), W.n);
    ok('waves: each one announced', W.toasts === 5, W.toasts);
    ok('waves: the HUD counts them', /Wave \d\/5|All waves are out/.test(W.obj || ''), W.obj);
    ok('the room is not clear while a wave stands, though its tasks are done', W.doneWithWaves === false);
    ok('the room is clear once every wave is down', W.doneAfter === true);
    // ---------------------------------------------------------------- the tasks: done only by doing them
    const K = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, pq = run.pq, out = {}, d = pq.d, rt = (r, t) => d.route.find((x) => x.id === r).tasks.find((x) => x.id === t);
      pq.ts('gr_glade', 'rescue').got = 7; run.done[1] = true; run.stage = Math.max(run.stage, 3);
      // the flute stones wait for the listening stones; the echo stone sings only the forgotten note
      const st = d.route.find((x) => x.id === 'gr_stones'), M = rt('gr_stones', 'melody');
      out.melodyEarly = pq.avail(st, M);
      run.waves['gr_stones:thorns'] = 99; pq.ts('gr_stones', 'listen').ok = 1; Object.assign(pq.ts('gr_stones', 'listen'), { ok: 1, done: 1 });
      out.listenDone = pq.taskDone(st, rt('gr_stones', 'listen'));
      out.melodyLate = pq.avail(st, M);
      // pq1melody (Roy 19.11): the echo stone sings by sound only: no glyph or name in its words, no stone lights up
      window.__toasts.length = 0; pq.playSeq(st, M); const seq = pq.seqOf(M, 0), S = pq.seqStones(M);
      await new Promise((r) => setTimeout(r, 400 + seq.length * 800)); const lit = pq.props.filter((p) => p.stone != null && p.fl > 0).length;
      const said = window.__toasts.join(' '); out.echo = said; out.echoGlyphs = S.map((s) => s.glyph).filter((gl) => said.includes(gl)).length + S.filter((s) => said.includes(s.name.en)).length; out.lit = lit;
      out.obj = pq.objective(st);
      // a wrong note that is the first starts the tune again from it
      run.done[2] = false; const ms = pq.ts('gr_stones', 'melody'); ms.n = 0; ms.ok = 0; ms.rd = 0;
      pq.apply({ r: 'gr_stones', t: 'melody', a: 'stone', i: seq[0], who: 'x' }); pq.apply({ r: 'gr_stones', t: 'melody', a: 'stone', i: seq[0], who: 'x' });
      out.again = ms.n; for (const i of seq.slice(1)) pq.apply({ r: 'gr_stones', t: 'melody', a: 'stone', i, who: 'x' }); out.rd1 = ms.rd;
      // three songs, each longer: 3, 4, 5 notes; the last one ends the task
      out.lens = [0, 1, 2].map((r) => pq.seqOf(M, r).length);
      for (const r of [1, 2]) for (const i of pq.seqOf(M, r)) pq.apply({ r: 'gr_stones', t: 'melody', a: 'stone', i, who: 'x' }); out.played = !!ms.ok;
      run.done[2] = true;
      // the stream: a trickle until the wheel turns, half while roots choke it, full once they are cleared; a tangle cleared sinks
      const sr = d.route.find((x) => x.id === 'gr_stream'), w = []; let water = null; run.R.root.traverse((o) => { if (o.userData?.pqWater) water = o; });
      __inRoom('gr_stream', .3); await __step(.5); w.push(water?.userData.flow);
      for (let i = 0; i < 3; i++) { pq.apply({ r: 'gr_stream', t: 'stream', a: 'step', i, who: 'x' }); __kill(':gr_stream:'); await __step(.5); w.push(water?.userData.flow); }
      await __step(2); out.flow = w; out.rootsGone = pq.props.filter((p) => p.look === 'roots').map((p) => p.grp.visible);
      return out;
    });
    console.log('      tasks:', JSON.stringify(K));
        ok('the flute stones wait for the listening stones', K.melodyEarly === false && K.listenDone && K.melodyLate === true, [K.melodyEarly, K.listenDone, K.melodyLate]);
    ok('pq1melody: the echo stone sings by ear only (no stone named, no glyph, no stone lit)', K.echoGlyphs === 0 && K.lit === 0, [K.echo, K.lit]);
    ok('pq1melody: the HUD shows the song and the notes, not the order', /Song 1\/3 · 0\/3 notes/.test(K.obj || ''), K.obj);
    ok('pq1melody: three songs of 3, 4 and 5 notes', JSON.stringify(K.lens) === '[3,4,5]', K.lens);
    ok('a wrong note that is the tune\'s first counts as its first; the first song done opens the second; all three: played', K.again === 1 && K.rd1 === 1 && K.played, [K.again, K.rd1, K.played]);
    ok('the stream trickles until the wheel turns, runs half while the roots choke it, full when cleared', JSON.stringify(K.flow) === JSON.stringify([.12, .55, .55, 1]), K.flow);
    ok('a cleared tangle of roots sinks away', K.rootsGone.length === 2 && K.rootsGone.every((v) => v === false), K.rootsGone);
    // ---------------------------------------------------------------- the boss
    await page.evaluate(async () => { const g = __g, run = g.dungeons.run, ai = run.d.route.findIndex((r) => r.kind === 'arena'); __kill(); for (let k = 0; k < ai; k++) run.done[k] = true; const A = run.R.props.arena; g.player.pos.x = A.x; g.player.pos.z = A.z + A.r * .55; await __step(1); });
    const up = await page.evaluate(async () => { for (let i = 0; i < 60; i++) { const B = __g.dungeons.run.boss; if (B?.engaged && B.state !== 'spawn' && B.state !== 'trans') return true; await __step(.5); } return false; });
    ok('the boss rises and fights', up);
    const Bn = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, B = run.boss, H = g.player, B0 = B.B, out = {};
      out.maxHp = B.maxHp; out.hero = { lv: g.hero.level, maxHp: g.hero.maxHp, guard: +g.hero.stats.guard.toFixed(3) };
      // every blow of his, the hardest form outside the throes (the last phase's enrage), through the game's own path (landed)
      g.godmode = false; const ph = B.ph; B.ph = B0.phases.findIndex((p) => p.enrage); out.raw = Math.round(B.raw()); out.hits = {};
      for (const [k, P] of Object.entries(B0.parts)) {
        if (!(P.mul > 0)) continue;
        H.hp = H.maxHp; H.inv = 0; H.hurtUntil = -1; const h0 = H.hp;
        run.landed({ s: 'c', x: H.pos.x, z: H.pos.z, r: 2, m: B.raw() * P.mul });
        out.hits[k] = h0 - H.hp;
      }
      B.ph = ph; H.hp = H.maxHp; H.inv = 0; H.hurtUntil = -1; g.godmode = true;
      out.worst = Math.max(...Object.values(out.hits)); out.share = Math.round(out.worst / H.maxHp * 100);
      return out;
    });
    console.log(`      boss: HP ${Bn.maxHp}; level-${Bn.hero.lv} hero ${Bn.hero.maxHp} HP, guard ${Bn.hero.guard}; blow ${Bn.raw} (enraged); taken per blow:`, JSON.stringify(Bn.hits), `worst ${Bn.worst} (${Bn.share}% of her life)`);
    ok('boss: HP from hpX 4.5 (801500 x 4.5 x 0.12 solo)', Math.abs(Bn.maxHp - 801500 * 4.5 * .12) < 2, Bn.maxHp);
    ok('boss: no blow takes a level-20 hero from full in one (outside the throes)', Bn.worst < Bn.hero.maxHp, Bn);
    // the throes: at 0 HP
    const P4 = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, B = run.boss, H = g.player, Ar = run.R.props.arena, out = {};
      __kill(':add:'); B.cancelPart?.(); const t0 = g.time; B.hp = 0; await __step(.5);
      out.on = B.p4T >= 0; out.state = B.state; out.dead = !!B.dead;
      out.banner = window.__banners.some((b) => /is not dead/.test(b) && /hide behind the standing stones/.test(b));
      const bar = document.querySelector('.dg-agony'); out.bar = !!bar; out.barText = document.body.innerText.match(/Dying · \d+ s/)?.[0] || '';
      // no blow hurts him
      const hp0 = B.hp; out.hurt = B.damage(1e6, H.pos, {}); out.hpSame = B.hp === hp0 && !B.dead;
      // 2x: his blows (raw) and his chase
      out.dmgX = B.raw() / (B._dmg * (B.B.phases[B.ph]?.enrage ? 1.15 : 1));
      // the server's word that he fell: it waits for the throes
      run.apply({ state: 'done', boss_hp: 0 }); await __step(.2); out.wonEarly = !!run.won;
      // the death cry: in the open it takes ~70%; behind a standing stone, nothing
      const B0 = B.B; B.B = { ...B0, agony: { ...B0.agony, parts: ['dirge'] } }; B.cancelPart?.(); B.gap = .1;
      const P = Ar.pillars[0], dx = P.x - B.pos.x, dz = P.z - B.pos.z, dd = Math.hypot(dx, dz) || 1;
      const hide = () => { H.pos.x = P.x + dx / dd * (P.r + .9); H.pos.z = P.z + dz / dd * (P.r + .9); };
      const open = () => { H.pos.x = Ar.x + (B.pos.x > Ar.x ? -1 : 1) * Ar.r * .5; H.pos.z = Ar.z; };
      const cry = async (place) => { g.godmode = false; H.hp = H.maxHp; H.inv = 0; H.hurtUntil = -1; let landed = 0; const h0 = run.ctx.hit; run.ctx.hit = (S) => { if (S.s === 'n') landed++; return h0(S); }; let lost = 0; const start = landed;
        for (let i = 0; i < 300 && landed === start; i++) { place(); await __step(1 / 30); }
        lost = H.maxHp - H.hp; run.ctx.hit = h0; g.godmode = true; H.hp = H.maxHp; return { landed: landed - start, lost: Math.round(lost), share: +(lost / H.maxHp).toFixed(2) }; };
      out.open = await cry(open); out.hidden = await cry(hide);
      B.B = B0;
      out.speedX = B0.agony.speedX;
      // at 20 s he falls and the quest is won
      let fellAt = null; for (let i = 0; i < 30 * 30 && !run.won; i++) { await __step(1 / 30); if (B.dead || B.dyingT >= 0) fellAt ??= g.time - t0; }
      out.fellAt = fellAt; out.won = !!run.won;
      return out;
    });
    console.log('      throes:', JSON.stringify(P4));
    ok('PHASE 4: at 0 HP he does not fall: his throes begin', P4.on && !P4.dead, P4);
    ok('PHASE 4: a banner (survive / run) and the dying bar counting down', P4.banner && P4.bar && /Dying · \d+ s/.test(P4.barText), [P4.banner, P4.bar, P4.barText]);
    ok('PHASE 4: no blow hurts him', P4.hurt === false && P4.hpSame);
    ok('PHASE 4: his blows x2', Math.abs(P4.dmgX - 2) < .05, P4.dmgX);
    ok('PHASE 4: the server\'s word that he fell waits for the throes', P4.wonEarly === false);
    ok('PHASE 4: the death cry takes about 70% of her life in the open', P4.open.landed > 0 && P4.open.share > .6 && P4.open.share < .8, P4.open);
    ok('PHASE 4: behind a standing stone the death cry takes nothing', P4.hidden.landed > 0 && P4.hidden.lost === 0, P4.hidden);
    ok('PHASE 4: after 20 s he falls and the quest is won', P4.won && P4.fellAt != null && P4.fellAt >= 19.5 && P4.fellAt < 21.5, [P4.won, P4.fellAt]);
    // ---------------------------------------------------------------- PHASE 4 lost (pq172b, Roy 15.11): the whole party down in his throes
    // the boss still falls at 20 s and gives its kill EXP; the EXP already earned stays; no PQ prize (dungeon_claim never called); a word
    // in three languages; the run ends as a failed run ends (out to the lobby)
    await page.evaluate(async () => { const g = __g; g.paused = false; await g.dungeons.run.leave(); });
    ok('lost case: out of the won run', await until(page, () => !__g.dungeons.run || __g.dungeons.run.gone || __g.world.realm?.kind !== 'dungeon', null, 120));
    await page.evaluate(async () => { const L = __g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound'), C = __g.dungeons.lobbies.circleOf(L); await __g.teleport(C.x, C.z); });
    await sleep(1200);
    await page.evaluate(() => __g.dungeons.lobbies.list.find((L) => L.d.id === 'rootbound').it.onUse());
    await sleep(500); await page.evaluate(() => document.querySelector('#dg-info [data-a=enter]').click());
    ok('lost case: in the grove again', await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene && !!__g.dungeons.run?.pq && !__g.dungeons.run.gone, null, 120));
    const LO = await page.evaluate(async () => {
      const g = __g, run = g.dungeons.run, H = g.player, out = {}; run.net.now = () => g.time; g.paused = true;
      const step = async (secs) => { const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { const dt = 1 / 30; g.time += dt; g.tick = (g.tick || 0) + 1; for (const e of [...g.enemies]) if (!e.dead) e.update(dt); run.update(dt); g.proj.update(dt); g.fx.update(dt); if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0)); } };
      const ai = run.d.route.findIndex((r) => r.kind === 'arena'); for (let k = 0; k < ai; k++) run.done[k] = true; const A = run.R.props.arena; H.pos.x = A.x; H.pos.z = A.z + A.r * .55;
      for (let i = 0; i < 120; i++) { const B = run.boss; if (B?.engaged && B.state !== 'spawn' && B.state !== 'trans') break; await step(.5); }
      const B = run.boss; out.up = !!B?.engaged;
      const exp = []; const gx = g.giveExp; g.giveExp = (n, p) => { exp.push(n); return gx(n, p); };
      const calls = []; const sc = run.server.call.bind(run.server); run.server.call = (fn, a) => { calls.push(fn); return sc(fn, a); };
      window.__banners.length = 0; window.__toasts.length = 0;
      for (const e of g.enemies) if (!e.dead && e.dgRun === run.id && !e.boss) e.damage(1e9, H.pos, {});
      B.cancelPart?.(); const t0 = g.time; B.hp = 0; await step(.5); out.on = B.p4T >= 0;
      run.apply({ state: 'done', boss_hp: 0 }); // (the server's word that he fell)
      H.dead = true; await step(2); out.lostFlag = !!run.agonyLost;
      let fellAt = null; for (let i = 0; i < 30 * 30 && !(B.dead || B.dyingT >= 0); i++) await step(1 / 30); fellAt = g.time - t0;
      await step(1);
      out.fellAt = +fellAt.toFixed(2); out.won = !!run.won; out.exp = exp; out.claims = calls.filter((c) => c === 'dungeon_claim').length;
      out.claimed = run.claimed; out.said = window.__banners.concat(window.__toasts).filter((x) => /no prize/.test(x)).length;
      out.cache = g.interactables.filter((it) => { try { return it.cond?.() && /gifts/i.test(typeof it.label === 'function' ? it.label() : it.label); } catch { return false; } }).length;
      H.dead = false; g.paused = false; window.__lostCalls = calls;
      return out;
    });
    console.log('      lost:', JSON.stringify(LO));
    ok('lost case: the throes begin, then the whole party is down: the run is lost for its prize', LO.up && LO.on && LO.lostFlag, LO);
    ok('lost case: the boss still falls at 20 s', LO.fellAt >= 19.5 && LO.fellAt < 21.5, LO.fellAt);
    ok('lost case: his kill EXP is given (25% of the quest\'s EXP: 1300)', LO.exp.includes(1300), LO.exp);
    ok('lost case: no victory, no prize: dungeon_claim never called, the cache never offered', !LO.won && LO.claims === 0 && LO.claimed?.lost && LO.cache === 0, LO);
    ok('lost case: the party is told (boss fell, no prize)', LO.said > 0, LO.said);
    ok('lost case: the run ends as a failed run (out to the lobby), still no claim', await until(page, () => __g.world.realm?.kind !== 'dungeon' && !__g.cutscene, null, 60) && await page.evaluate(() => window.__lostCalls.filter((c) => c === 'dungeon_claim').length === 0));
    ok('he/en/es: the lost word', ['he', 'en', 'es'].every((l) => G.dx.agonyLost?.[l]), G.dx.agonyLost);
    ok('no page errors', errors.length === 0, errors.slice(0, 3));
  } finally { await ctx.close(); }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
