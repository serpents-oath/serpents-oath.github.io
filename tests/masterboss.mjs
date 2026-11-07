// The masters' duels (js/online/jobs/masterboss.js): the last step of each job-4 quest ('back') is a boss fight with the path's
// master. For the warrior, the archer, the rogue and both mage paths, through the master's own talk option (the real hook,
// with the talk's lines answered "Fight"):
//   * the option starts the duel (the boss up, her bar, the arena; the quest still on 'back')
//   * the phases change at their thresholds (2, then 3) and her moves run without an error
//   * a loss (she falls) ends the duel, keeps the quest on 'back' with no win mark, and the option offers the duel again
//   * a win marks the step, and the master raises her to job 4 (the quest done)
// and it prints the difficulty numbers (the boss's hit points in the hero's plain blows, a x1 blow as a share of her life).
// Every wait is in the game's frames: real frames while the duel starts (the fade, the teleport), then hand-stepped frames
// (g.paused, as tests/skillsv2_rogue.mjs) for the fight itself.
//   PORT=9795 node tests/masterboss.mjs            ONLY=warrior,mage-asclepius (env) runs only those
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9795);
const ALL = [['warrior'], ['archer'], ['rogue'], ['mage', 'hecate'], ['mage', 'asclepius']];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const srv = await serve(ROOT, PORT), browser = await browserUp();

// in the page: helpers (real frames, hand-stepped frames, the master's talk option answered "Fight")
const KIT = () => {
  const g = __g;
  window.__mb = {
    // n of the game's own frames (g.tick counts them)
    frames: (n) => new Promise((r) => { const t0 = g.tick || 0; const f = () => ((g.tick || 0) - t0 >= n ? r() : requestAnimationFrame(f)); f(); }),
    async until(fn, n = 900) { for (let i = 0; i < n; i++) { if (fn()) return true; await this.frames(1); } return !!fn(); },
    // the world stepped by hand, frame by frame (the updaters, the monsters, the shots, the effects); every few frames the
    // page's promises run (the duel's own frame waits and its talk)
    async step(n, dt = 1 / 30, stop = null) {
      for (let i = 0; i < n; i++) {
        g.time += dt; g.tick = (g.tick || 0) + 1;
        for (let j = g.updaters.length - 1; j >= 0; j--) if (g.updaters[j].fn(dt) === false) g.updaters.splice(j, 1);
        for (const e of [...g.enemies]) if (!e.dead) e.update(dt);
        g.enemies = g.enemies.filter((e) => !e.dead || e === g.masterBoss.fight?.boss);
        g.proj.update(dt); g.fx.update(dt); g.skillFx.update(dt, g.R.camera);
        if (i % 5 === 4) await new Promise((r) => setTimeout(r, 0));
        if (stop && stop()) return i + 1;
      }
      return n;
    },
    person: (key) => g.jobPlaces.people.list.find((p) => p.key === key),
    // the master's option for the last step, run as her talk runs it ("Fight" chosen); returns what it returned
    async back(job, path) {
      const S = g.S, s0 = S.say, c0 = S.choose; S.say = async () => {}; S.choose = async () => 0;
      try {
        const key = g.masterBoss.keyOf(job, path), p = this.person(key), opts = [], add = (l, fn) => opts.push([l.en || l, fn]);
        if (job === 'archer') return await g.jobExt.archer.talk(this.person('iphigenia')); // (her talk: true when it ran)
        if (job === 'rogue') { g.jobExt.rogue.masterOptions({ p, add, say: async () => {}, key }); const o = opts.find(([l]) => /I'm back/.test(l)); return o ? await o[1]() : 'no option'; }
        g.jobMasterHooks[job]({ p, add, say: async () => {}, nt: g.jobs.nextTier(), pathOk: true, key });
        const o = opts.find(([l]) => /back from the road/.test(l)); return o ? await o[1]() : 'no option ' + opts.map(([l]) => l).join('|');
      } finally { S.say = s0; S.choose = c0; }
    },
  };
};

try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 155, w: 640, h: 360, label: 'masterboss' });
  await page.evaluate(KIT);
  for (const [job, path] of ALL) {
    const tag = job + (path ? '-' + path : '');
    if (ONLY && !ONLY.includes(tag) && !ONLY.includes(job)) continue;
    // ---- a job-3 character of the path at level 155 in on-level gear, the quest on its last step; the option starts the duel
    const a = await page.evaluate(async ([job, path]) => {
      const g = __g, M = __mb, mb = g.masterBoss; g.paused = false; g.godmode = false;
      const { qid } = await mb.prep(job, { path, lvl: 155 });
      const out = { qid, step0: g.quests.extStep(qid), tier0: g.jobs.tier };
      out.ret = await M.back(job, path);
      out.started = await M.until(() => mb.state()?.state === 'fight', 1500);
      const s = mb.state() || {}, B = mb.fight?.boss;
      out.state = s.state; out.phase = s.phase; out.step = g.quests.extStep(qid); out.storyFight = !!g.storyFight;
      const bar = document.querySelector('.bossbar'); out.bar = !!bar && getComputedStyle(bar).display !== 'none' && /\S/.test(bar.textContent);
      out.inArena = B ? Math.hypot(g.player.pos.x - s.arena.x, g.player.pos.z - s.arena.z) < s.arena.r : false;
      out.mf = B?.mf;
      // the difficulty numbers: her hit points in the hero's plain blows, a x1 blow after guard as a share of the hero's life
      const { swingDamage } = await import('/js/rpg.js'), H = g.hero; let sw = 0; for (let i = 0; i < 300; i++) sw += swingDamage(H, 1).dmg; sw /= 300;
      sw *= g.statDamage ? g.statDamage({}) : 1;
      out.num = { level: H.level, heroHp: Math.round(H.maxHp), guard: +H.stats.guard.toFixed(3), weapon: H.W?.id, style: H.W?.style, bossHp: B?.maxHp, swing: Math.round(sw), blows: Math.round(B?.maxHp / sw), blow1: +(B?.dmg * (1 - H.stats.guard) / H.maxHp).toFixed(3) };
      return out;
    }, [job, path]);
    ok(`${tag}: the master's last-step option starts the duel`, (a.ret === 'duel' || (job === 'archer' && a.ret === true)) && a.started && a.state === 'fight' && a.phase === 1, a);
    ok(`${tag}: the duel holds the quest on its last step, a story fight, the boss bar up, her in the arena`, a.step === 'back' && a.storyFight && a.bar && a.inArena, a);
    console.log(`      ${tag} difficulty:`, JSON.stringify(a.num));

    // ---- the phases, hand-stepped: hit points under each threshold, the phase turns when her move ends; the moves run
    const b = await page.evaluate(async () => {
      const g = __g, M = __mb, mb = g.masterBoss, B = mb.fight.boss, out = { moves: [] }; g.paused = true; g.godmode = true;
      const seen = () => { const k = B.act?.kind; if (k && out.moves.at(-1) !== k) out.moves.push(k); return false; };
      await M.step(240, 1 / 30, seen); // eight seconds of phase 1
      const at = mb.PHASE_AT[B.job];
      B.hp = B.maxHp * (at[0] - .02); await M.step(600, 1 / 30, () => (seen(), B.phase === 2)); out.p2 = B.phase;
      await M.step(240, 1 / 30, seen);
      B.hp = B.maxHp * (at[1] - .02); await M.step(600, 1 / 30, () => (seen(), B.phase === 3)); out.p3 = B.phase;
      await M.step(300, 1 / 30, seen);
      out.state = mb.state()?.state; out.hp = B.hp > 0; return out;
    });
    ok(`${tag}: phase 2 and phase 3 at their thresholds, the moves run`, b.p2 === 2 && b.p3 === 3 && b.state === 'fight' && b.moves.length >= 4, { p2: b.p2, p3: b.p3, moves: b.moves.join(',') });

    // ---- a loss: she falls; the duel ends, the step stays, no mark; she rises and the option offers the duel again
    const c = await page.evaluate(async () => {
      const g = __g, M = __mb, mb = g.masterBoss, f = mb.fight, qid = f.qid, p = g.player, out = {}; g.godmode = false; p.inv = 0; p.hurtUntil = -1;
      p.damage(g.hero.hp * 10 + 1e6, f.boss.pos, { pierce: true });
      await M.step(10);
      out.dead = p.dead; out.fight = !!mb.fight; out.storyFight = !!g.storyFight; out.step = g.quests.extStep(qid); out.won = mb.won(qid); out.bossGone = !g.enemies.includes(f.boss);
      g.paused = false;
      await M.until(() => !!document.querySelector('[data-a=retry]'), 900); document.querySelector('[data-a=retry]')?.click();
      out.rose = await M.until(() => !p.dead && !g.cutscene, 900);
      return out;
    });
    ok(`${tag}: a loss ends the duel and keeps the quest on its last step (no win mark)`, c.dead && !c.fight && !c.storyFight && c.step === 'back' && !c.won && c.bossGone && c.rose, c);

    // ---- the retry and the win: the option again starts the duel; she brings the master down; the step ends, job 4
    const d = await page.evaluate(async ([job, path]) => {
      const g = __g, M = __mb, mb = g.masterBoss, out = {};
      out.ret = await M.back(job, path);
      out.again = await M.until(() => mb.state()?.state === 'fight', 1500);
      const f = mb.fight, qid = f?.qid; if (!f) return out;
      const S = g.S, s0 = S.say, c0 = S.choose; S.say = async () => {}; S.choose = async () => 0; // (her last words and the master's, read through)
      g.paused = true; g.godmode = true;
      f.boss.hp = 1; f.boss.trans = 0; f.boss.hidden2 = false; f.boss.damage(1e9, g.player.pos, {});
      out.marked = false; await M.step(400, 1 / 30, () => { out.marked ||= mb.won(qid); return !mb.fight; });
      out.marked ||= mb.won(qid); g.paused = false;
      await M.until(() => g.jobs.tier === 4 && !g.cutscene, 900);
      S.say = s0; S.choose = c0;
      out.tier = g.jobs.tier; out.done = g.quests.done.has(qid); out.fight = !!mb.fight; out.storyFight = !!g.storyFight;
      return out;
    }, [job, path]);
    ok(`${tag}: after a loss the option offers the duel again`, (d.ret === 'duel' || (job === 'archer' && d.ret === true)) && d.again, d);
    ok(`${tag}: a win marks the step and the master raises her to job 4 (the quest done)`, d.marked && d.tier === 4 && d.done && !d.fight && !d.storyFight, d);
  }
  ok('masterboss: no page errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
