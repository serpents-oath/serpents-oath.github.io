// Roy 07.11: a skill's blow lands in several lines ("ticks", today's MapleStory), each with its own crit roll, the numbers stacked
// in a column over the foe (overlapping at most 10%); the total and everything else the blow does stay as they were.
// (js/skilllines.js the table, js/main.js hitLines, js/entities.js / js/ui.js / style.css the column, js/online/authority.js the wire)
//   table    every count 1..15, every listed id a real skill, ultimates 8-15 on their main blow, a v4 skill its own count
//            (skillsv4/ticks.js V4_LINES, by its job tier's tick cap; not selected: 1), Charge / Call Mount / the mage's
//            basic spells one line, a smaller blow of a skill fewer lines (the share rule)
//   lines    a cast of a table skill on a foe: its count of blows on the foe, one column key, lines 0..n-1, a quick beat apart
//            (40-80 ms); a blow of no skill (and a basic blow) is one line
//   total    the blow's total equals the one-blow expectation: crit off (exact in the mean), and with her natural crit (statistical)
//   crit     each line rolls its own crit: 0% -> none, 100% -> all, 50% -> about half, and most blows mixed; a high-crit rogue
//            sees most lines crit, a low-crit one few
//   once     on-hit things happen once a blow: the items' pre and post, a weapon's mana special, the shove / stun on the first
//            line only (later lines: knock 0, mline), lifesteal sums to the lines' total, one kill reward, no line after death
//   numbers  one column a blow, its lines stacked bottom-up, each overlapping the one below by 10-15% of its height (Roy 19.11; and
//            not floating apart), crits styled crit; a second blow on the same foe starts a new column beside it; the
//            dmgNums setting off shows none
//   online   two pages (A runs a shared monster, B strikes it with a skill): A applies B's lines as lines (one column of n), the
//            monster's hit points end the same on both pages
//   PORT=<free port> node tests/multihit.mjs [table lines total crit once numbers online]   (serves this folder on PORT and PORT+1)
// Waits are on the game's own clock (frames), never fixed sleeps. Prints one line per check and "MULTIHIT: n passed, m failed".
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = +(process.env.PORT || 10440);
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const LN = await import(pathToFileURL(path.join(ROOT, 'js/skilllines.js')).href);

// ------------------------------------------------------------------ table (no browser)
if (want('table')) {
  const vals = Object.entries(LN.LINES);
  ok('table: every count is a whole number 1..15', vals.every(([, n]) => Number.isInteger(n) && n >= 1 && n <= LN.MAX_LINES && LN.MAX_LINES === 15), vals.filter(([, n]) => !(n >= 1 && n <= 15)));
  ok('table: an unlisted skill (Charge, Call Mount, a basic spell) keeps one line', ['charge', 'call_mount', 'switch_main', 'mag_twin_bolt', 'heal_serpent_dart', 'mag_hecate_spark', 'nothing'].every((id) => LN.linesFor(id) === 1));
  { // (Roy 19.11, later the same day: ticks by job tier. A v4 skill lands in its own lines, skillsv4/ticks.js; no longer its predecessor's)
    const TK = await import(pathToFileURL(path.join(ROOT, 'js/skillsv4/ticks.js')).href), bad = Object.entries(TK.V4_LINES).filter(([id, n]) => LN.linesFor(id) !== n);
    ok(`table: a v4 skill lands in its own lines (skillsv4/ticks.js, ${Object.keys(TK.V4_LINES).length} selected skills; the others: 1)`, bad.length === 0 && LN.linesFor('SKL-080') === 1 && LN.linesFor('SKL-112') === 1 && LN.linesFor('SKL-091') === 2, bad.slice(0, 5)); }
  ok('table: the beat between lines is 40-80 ms for any count', [2, 3, 5, 6, 8, 10, 12, 15].every((n) => LN.lineGap(n) >= .04 && LN.lineGap(n) <= .08));
  ok('table: a smaller blow of a skill gets fewer lines (share squared, at least 1)', LN.linesFor('skill_085') === 12 && LN.linesFor('skill_085', .35 / 2) === 1 && LN.linesFor('skill_089', .55 / 1.4) === 2 && LN.linesFor('pierce', 1.3) === 4 && LN.linesFor('pierce', 0) === 1);
}

const srv = [await serve(ROOT, PORT)];
const browser = await browserUp();
const errorsAll = [];
const WEAPON = { archer: 'bow', rogue: 'dagger', mage: 'wand', warrior: 'sword1' };
// the game clock: resolve once g.time has run `secs` further (frame by frame)
const gameWait = (page, secs) => page.evaluate((secs) => new Promise((r) => { const g = __g, t = g.time + secs; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); }), secs);

try {
  if (['table', 'lines', 'total', 'crit', 'once', 'numbers'].some(want)) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 200, w: 960, h: 540, label: 'rogue' });
    errorsAll.push(errors);
    await page.evaluate(async ([job, cat]) => {
      const g = __g, H = g.hero, p = g.player; if (g.spawner) g.spawner.update = () => {};
      const { devServer } = await import('/js/online/jobsdev.js');
      const dv = devServer(g, { level: 200, exp: 0, lethe: 1, active: job, jobs: { [job]: { level: 200, exp: 0, tier: 5, path: null, alloc: {}, frac: 0 } } });
      g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); H.clamp?.(); g.jobs.refresh();
      const C = await import('/js/catalog.js'), b = g.jobArms.baseAtLevel(cat, 190), w = C.makeId(b, 190, 0); C.resolve(w); if (!H.weapons.includes(w)) H.weapons.push(w); H.gear.shield = null; p.equip(w);
      p.wearGear(); g.jobs.refresh?.(); g.godmode = true; g.townPeace = false;
      const T = await import('/js/terrain.js'), q = T.roads[0].pts[Math.floor(T.roads[0].pts.length / 2)]; await g.teleport(q[0], q[1]);
      for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0;
      window.__pins = new Set(); g.updaters.push({ fn: () => { for (const e of window.__pins) { if (e.dead) continue; e.pos.x = e.__home.x; e.pos.z = e.__home.z; e.hp = e.maxHp; } } });
      // a foe of her level right in front of her (no level rule), pinned, its every damage() call recorded
      window.__foe = (dz = 3.2, dx = 0, pin = true) => {
        p.facing = 0; const e = g.spawnEnemy('skeleton', p.pos.x + dx, p.pos.z + dz, { level: H.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.__home = { x: e.pos.x, z: e.pos.z }; e.facing = Math.PI;
        if (pin) window.__pins.add(e); e.__rec = []; const d0 = e.damage.bind(e);
        e.damage = (amount, from, o = {}) => { const r = d0(amount, from, o); e.__rec.push({ t: g.time, amount, crit: !!o.crit, col: o.col ? { k: o.col.k, i: o.col.i, n: o.col.n } : null, mline: !!o.mline, knock: o.knock ?? 1, stun: o.stun || 0, r }); return r; };
        return e;
      };
      window.__critBase = (e) => Math.max(.1, H.W.crit || 0) + (H.stats.crit || 0) + (g.items?.critAdd(e) || 0);
    }, ['rogue', WEAPON.rogue]);

    // ------------------------------------------------------------ lines: a real cast
    if (want('lines') || want('table')) {
      const T = await page.evaluate(async () => {
        const { SKILLS } = await import('/js/weapons.js'), { LINES } = await import('/js/skilllines.js');
        // (ultimates that already strike each foe many times: their own strikes are the lines: two moonvolleys and the twins' hunt rain
        // arrows, Wrath of Olympus calls three bolts and a last one, the Three Faces strike three times, lightning thrice)
        const MANY = ['arc_moonvolley', 'arc_twins_hunt', 'zeus', 'mag_three_faces'];
        return { missing: Object.keys(LINES).filter((id) => !SKILLS[id]), ults: Object.keys(LINES).filter((id) => SKILLS[id]?.ult && !MANY.includes(id) && (LINES[id] < 8 || LINES[id] > 15)), n: Object.keys(LINES).length };
      });
      ok(`table: every listed id (${T.n}) is a real skill`, T.missing.length === 0, T.missing);
      ok('table: ultimates land their main blow in 8-15 lines (the four that already strike many times aside)', T.ults.length === 0, T.ults);
    }
    if (want('lines')) {
      // (online her kit is v4: the kit watcher, skillsv4/online.js, swaps an old rogue skill for its successor, so the cast goes to
      // a v4 skill through the game's own cast. Roy 19.11, ticks by job tier: a v4 skill's lines are its own, skillsv4/ticks.js:
      // Ebon Fan SKL-091, a job-2 skill, lands its one blow in 2)
      for (const id of ['SKL-091']) {
        const R = await page.evaluate(async (id) => {
          const g = __g, H = g.hero, castSkill = (g, id) => g.castSkillId(id), { linesFor } = await import('/js/skilllines.js');
          g.skillFx.clear(); g.player.skillT = -1; for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; window.__pins.clear();
          const e = window.__foe(2.2); if (!H.skills.includes(id)) H.skills.push(id); H.cds = {}; H.mp = H.maxMp = 99999;
          await new Promise((r) => { const f = () => (e.state !== 'spawn' ? r() : requestAnimationFrame(f)); f(); }); // (risen from the ground: the core strikes only a foe that is up)
          const ok = castSkill(g, id);
          await new Promise((r) => { const t = g.time + 2.5; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
          return { ok: !!ok, want: linesFor(id), rec: e.__rec };
        }, id);
        const rec = R.rec, ks = new Set(rec.map((x) => x.col?.k)), is = rec.map((x) => x.col?.i), span = rec.length ? rec[rec.length - 1].t - rec[0].t : 0;
        ok(`lines: ${id} casts and lands in ${R.want} lines on the foe`, R.ok && rec.length === R.want && R.want > 1, { ok: R.ok, got: rec.length });
        ok(`lines: ${id}: one column key, lines 0..${R.want - 1} in order, the later ones mline with no shove`, ks.size === 1 && is.every((v, i) => v === i) && rec.slice(1).every((x) => x.mline && x.knock === 0 && x.stun === 0) && !rec[0].mline, { is, ks: [...ks] });
        ok(`lines: ${id}: all inside ${((R.want - 1) * LN.lineGap(R.want) * 1000).toFixed(0)} ms (+ a frame or two)`, span >= (R.want - 1) * LN.lineGap(R.want) - .02 && span <= (R.want - 1) * LN.lineGap(R.want) + .25, { span: +span.toFixed(3) });
      }
      const one = await page.evaluate(async () => {
        const g = __g, p = g.player; window.__pins.clear(); const e = window.__foe(2.6, 2); p.skillT = -1;
        g.hitEnemy(e, 1, false, p.pos.clone(), {}); g.basicHit(e, 1, false, p.pos.clone(), {});
        await new Promise((r) => { const t = g.time + .8; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
        return e.__rec.length;
      });
      ok('lines: a blow of no skill, and a basic blow, land as one line each', one === 2, { calls: one });
    }

    // a batch of blows, alternating the lines way and the one-blow way, on the game clock; the damage() amounts summed per way
    const batch = (o) => page.evaluate(async ({ id, n, bonus, crit }) => {
      const g = __g, H = g.hero, p = g.player; p.skillT = -1; window.__pins.clear();
      const e = window.__foe(3, -2);
      // bonus: the chance she rolls at, all told; crit: her crit stat as if it were this (both through the blow's own critAdd: the
      // game sets g.critBonus every frame, and her stats when they are refreshed)
      const add = () => (bonus != null ? bonus - (window.__critBase(e) + (g.critBonus || 0)) : crit != null ? crit - (H.stats.crit || 0) : 0);
      const at = p.pos.clone();
      for (let i = 0; i < n; i++) {
        g.hitEnemy(e, 1, false, at, { sid: id, critAdd: add() });
        g.hitEnemy(e, 1, false, at, { sid: id, lines: 1, critAdd: add() });
        if (i % 25 === 24) await new Promise((r) => { const t = g.time + .05; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
      }
      await new Promise((r) => { const t = g.time + 1.2; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
      const rec = e.__rec, blows = new Map(); for (const x of rec) if (x.col) (blows.get(x.col.k) || blows.set(x.col.k, []).get(x.col.k)).push(x);
      const lines = [...blows.values()], ones = rec.filter((x) => !x.col);
      return { lines: lines.map((L) => ({ n: L.length, sum: L.reduce((a, x) => a + x.amount, 0), crits: L.filter((x) => x.crit).length })), ones: ones.map((x) => ({ sum: x.amount, crit: x.crit })) };
    }, o);
    const mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);

    if (want('total')) {
      const A = await batch({ id: 'rog_backstab', n: 150, bonus: -5 });
      const mL = mean(A.lines.map((x) => x.sum)), m1 = mean(A.ones.map((x) => x.sum));
      ok('total: crit off: a blow in 6 lines deals what one blow dealt (mean of 150 each, within 1.5%)', A.lines.length === 150 && A.lines.every((x) => x.n === 6) && Math.abs(mL / m1 - 1) < .015, { lines: Math.round(mL), one: Math.round(m1), ratio: +(mL / m1).toFixed(4) });
      const B = await batch({ id: 'rog_backstab', n: 700, bonus: null });
      const mB = mean(B.lines.map((x) => x.sum)), m1B = mean(B.ones.map((x) => x.sum));
      ok('total: her natural crit: the same mean (700 blows each, within 5%)', Math.abs(mB / m1B - 1) < .05, { lines: Math.round(mB), one: Math.round(m1B), ratio: +(mB / m1B).toFixed(4) });
      const U = await batch({ id: 'skill_095', n: 60, bonus: -5 });
      const mU = mean(U.lines.map((x) => x.sum)), m1U = mean(U.ones.map((x) => x.sum));
      ok('total: an ultimate in 15 lines: the same total (crit off, within 1.5%)', U.lines.every((x) => x.n === 15) && Math.abs(mU / m1U - 1) < .015, { lines: Math.round(mU), one: Math.round(m1U) });
      // (Roy 19.11: a v4 skill lands in its own lines, skillsv4/ticks.js: Prism Rupture SKL-144 in 5; the same total)
      const V = await batch({ id: 'SKL-144', n: 150, bonus: -5 });
      const mV = mean(V.lines.map((x) => x.sum)), m1V = mean(V.ones.map((x) => x.sum));
      ok('total: a v4 skill (SKL-144) in its 5 lines: the same total (crit off, within 1.5%)', V.lines.length === 150 && V.lines.every((x) => x.n === 5) && Math.abs(mV / m1V - 1) < .015, { lines: Math.round(mV), one: Math.round(m1V) });
    }

    if (want('crit')) {
      const z = await batch({ id: 'rog_backstab', n: 30, bonus: -5 }), a = await batch({ id: 'rog_backstab', n: 30, bonus: 5 }), h = await batch({ id: 'rog_backstab', n: 200, bonus: .5 });
      ok('crit: 0% chance: no line crits', z.lines.every((x) => x.crits === 0), z.lines.map((x) => x.crits).join(''));
      ok('crit: 100% chance: every line crits', a.lines.every((x) => x.crits === x.n));
      const lines = h.lines.reduce((s, x) => s + x.n, 0), crits = h.lines.reduce((s, x) => s + x.crits, 0), mixed = h.lines.filter((x) => x.crits > 0 && x.crits < x.n).length;
      ok('crit: 50% chance: about half the lines crit, rolled per line (most blows mixed)', Math.abs(crits / lines - .5) < .06 && mixed / h.lines.length > .8, { frac: +(crits / lines).toFixed(3), mixed: `${mixed}/${h.lines.length}` });
      const lo = await batch({ id: 'rog_backstab', n: 120, bonus: null, crit: 0 }), hi = await batch({ id: 'rog_backstab', n: 120, bonus: null, crit: .75 });
      const f = (b) => b.lines.reduce((s, x) => s + x.crits, 0) / b.lines.reduce((s, x) => s + x.n, 0);
      ok('crit: a high-crit rogue (+75%) sees most lines crit, a low-crit one few', f(hi) > .75 && f(lo) < .25, { low: +f(lo).toFixed(3), high: +f(hi).toFixed(3) });
    }

    if (want('once')) {
      const O = await page.evaluate(async () => {
        const g = __g, H = g.hero, p = g.player; p.skillT = -1; window.__pins.clear();
        const e = window.__foe(3, 2), it = g.items, n = { pre: 0, post: 0 }, pre0 = it.pre, post0 = it.post;
        it.pre = (...a) => { n.pre++; return pre0.apply(it, a); }; it.post = (...a) => { n.post++; return post0.apply(it, a); };
        const W = H.W, sp0 = W.specials, so0 = g.jobs?.specialsOff; W.specials = [...(sp0 || []), { type: 'mana', perHit: 3 }]; if (g.jobs) g.jobs.specialsOff = () => false;
        const SD = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(H), 'stats'); Object.defineProperty(H, 'stats', { configurable: true, get: () => ({ ...SD.get.call(H), lifesteal: .1 }) }); // (10% lifesteal)
        let healed = 0; Object.defineProperty(p, 'hp', { configurable: true, get: () => H.hp, set: (v) => { if (v > H.hp) healed += v - H.hp; } }); // (what the blows give back, counted, not applied)
        H.mp = 100; H.maxMp = 99999; const mp0 = H.mp;
        for (let i = 0; i < 10; i++) g.hitEnemy(e, 1, false, p.pos.clone(), { sid: 'rog_backstab', knock: .8, stun: .5 });
        const mana = H.mp - mp0; // (the specials come with the first line, at once)
        await new Promise((r) => { const t = g.time + 1; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
        const dealt = e.__rec.reduce((s, x) => s + x.amount, 0);
        it.pre = pre0; it.post = post0; W.specials = sp0; if (g.jobs) g.jobs.specialsOff = so0; delete H.stats; delete p.hp;
        // a kill: a foe with little life left, felled by a middle line
        const k = window.__foe(3.4, -2.5, false); let kills = 0; const ok0 = g.onEnemyKilled; g.onEnemyKilled = (x) => { if (x === k) kills++; return ok0(x); };
        const plain = e.__rec.filter((x) => !x.crit), one = plain.reduce((s, x) => s + x.amount, 0) / Math.max(1, plain.length); k.maxHp = k.hp = one * 2.5; // (a plain line's size: felled by the third)
        g.hitEnemy(k, 1, false, p.pos.clone(), { sid: 'rog_backstab', critAdd: -5 });
        await new Promise((r) => { const t = g.time + 1; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
        g.onEnemyKilled = ok0;
        const first = e.__rec.filter((x) => x.col?.i === 0), later = e.__rec.filter((x) => x.col?.i > 0);
        return { n, mana, healed, dealt, lines: e.__rec.length, firstKnock: first.every((x) => x.knock === .8 && x.stun === .5), laterKnock: later.every((x) => x.knock === 0 && x.stun === 0 && x.mline), kills, kLines: k.__rec.length, kDead: k.dead };
      });
      ok('once: the items\' pre and post run once a blow, not once a line (10 blows of 6 lines)', O.n.pre === 10 && O.n.post === 10 && O.lines === 60, O.n);
      ok('once: a weapon\'s mana special gives once a blow (10 x 3)', Math.abs(O.mana - 30) < 1e-6, { mana: O.mana });
      ok('once: lifesteal heals 10% of the lines\' total (the same as of the one blow)', Math.abs(O.healed - O.dealt * .1) < 1, { healed: Math.round(O.healed), dealt: Math.round(O.dealt) });
      ok('once: the shove and the stun ride the first line only; the later lines carry none', O.firstKnock && O.laterKnock);
      ok('once: a foe felled by a middle line: one kill reward, no line lands on it after', O.kills === 1 && O.kDead && O.kLines >= 2 && O.kLines <= 4, { kills: O.kills, lines: O.kLines });
    }

    if (want('numbers')) {
      const N = await page.evaluate(async () => {
        const g = __g, H = g.hero, p = g.player, { setPref } = await import('/js/prefs.js'); p.skillT = -1; window.__pins.clear();
        const wait = (s) => new Promise((r) => { const t = g.time + s; const f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
        setPref('dmgNums', true); document.querySelectorAll('#floats > *').forEach((x) => x.remove());
        const e = window.__foe(4.5, 0), it = g.items, ca0 = it.critAdd,  half = .5 - (window.__critBase(e) + (g.critBonus || 0)); it.critAdd = (x) => ca0.call(it, x) + half; // (a 50% chance: some lines crit, some not)
        const frames = (cond, max = 900) => new Promise((r) => { let n = 0; const f = () => (cond() || ++n > max ? r() : requestAnimationFrame(f)); f(); });
        // (the column is measured the moment its last line is in, its pop jumped to its end and its fade held: on a loaded machine a
        // frame can outlast the column's 1.1 s fade, so a later look could find it gone)
        const snap = () => { const cols = [...document.querySelectorAll('#floats .ftcol')]; return { cols, rows: cols.map((c) => [...c.querySelectorAll('.ft')].sort((a, b) => +a.style.order - +b.style.order).map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, cx: (r.left + r.right) / 2, crit: el.classList.contains('crit'), dmg: el.classList.contains('dmg'), text: el.textContent }; })) }; };
        const hold = (want) => new Promise((res) => {
          const mo = new MutationObserver(() => { if (!want()) return; mo.disconnect(); for (const a of document.querySelector('#floats').getAnimations({ subtree: true })) { if (a.animationName === 'ftln') a.finish(); else a.pause(); } res(snap()); });
          mo.observe(document.querySelector('#floats'), { childList: true, subtree: true });
        });
        await frames(() => e.state !== 'spawn', 1e5); await frames(() => false, 3); // (risen, and on screen a few frames: its numbers have a place to show)
        const one = hold(() => document.querySelectorAll('#floats .ftcol .ft').length >= 7);
        g.hitEnemy(e, 1, false, p.pos.clone(), { sid: 'rog_erebus_strike' });
        const S1 = await Promise.race([one, new Promise((r) => setTimeout(() => r(snap()), 60000))]);
        const cols = S1.cols, rows = S1.rows;
        await frames(() => e.__rec.length >= 7);
        const crits = e.__rec.map((x) => x.crit);
        const left1 = cols[0]?.getBoundingClientRect().left;
        const two = hold(() => document.querySelectorAll('#floats .ftcol').length >= 2);
        g.hitEnemy(e, 1, false, p.pos.clone(), { sid: 'rog_erebus_strike' });
        const S2 = await Promise.race([two, new Promise((r) => setTimeout(() => r(snap()), 60000))]);
        const cols2 = S2.cols.map((c) => (c.getBoundingClientRect().left + c.getBoundingClientRect().right) / 2);
        for (const a of document.querySelector('#floats').getAnimations({ subtree: true })) a.play();
        await frames(() => !document.querySelector('#floats .ftcol'), 2400); const gone = document.querySelectorAll('#floats .ftcol').length;
        setPref('dmgNums', false); g.hitEnemy(e, 1, false, p.pos.clone(), { sid: 'rog_erebus_strike' }); await wait(.6);
        const off = document.querySelectorAll('#floats .ftcol, #floats .ft').length; setPref('dmgNums', true); it.critAdd = ca0;
        return { n: cols.length, rows, crits, cols2, left1, gone, off };
      });
      const R = N.rows[0] || [], over = [], apart = [];
      for (let i = 1; i < R.length; i++) { const lo = R[i - 1], up = R[i], ov = up.bottom - lo.top; over.push(+(ov / Math.min(lo.h, up.h)).toFixed(3)); apart.push(up.top < lo.top && Math.abs(up.cx - lo.cx) < 2); }
      ok('numbers: one blow, one column of its 7 lines', N.n === 1 && R.length === 7, { cols: N.n, lines: R.length });
      ok('numbers: each line sits above the one before, centred on it', apart.length === 6 && apart.every(Boolean), apart);
      ok('numbers: each overlaps the one below by 10-15% of its height (Roy 19.11)', over.length === 6 && over.every((v) => v >= .09 && v <= .155), over);
      ok('numbers: crit lines are styled as crits, the rest as plain damage', R.length === N.crits.length && R.every((r, i) => r.crit === N.crits[i] && r.dmg === !N.crits[i]) && N.crits.some(Boolean) && N.crits.some((c) => !c), { crits: N.crits.map(Number).join('') });
      ok('numbers: a second blow on the same foe starts its own column beside the first', N.cols2.length === 2 && Math.abs(N.cols2[0] - N.cols2[1]) >= 20, N.cols2.map(Math.round));
      ok('numbers: the columns rise and fade away', N.gone === 0, { left: N.gone });
      ok('numbers: with the damage numbers setting off, none show', N.off === 0, { shown: N.off });
    }
    await page.context().close();
  }

  if (want('online')) await online();
} finally {
  await browser.close(); for (const s of srv) s.close();
}

const errs = errorsAll.flat();
ok('no page errors', errs.length === 0, errs.slice(0, 3).map((e) => e.slice(0, 200)));
const T = tally();
console.log(`MULTIHIT: ${T.pass} passed, ${T.fail} failed`);
process.exit(T.fail ? 1 : 0);


// ------------------------------------------------------------------ online: two pages over the stand-in Realtime (as
// tests/online_authority.mjs: every broadcast really signed). A runs the shared monsters; B strikes one with a skill
async function online() {
  const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' }, NAME = { A: 'Alkmene', B: 'Bias' };
  const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {};
  const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
  const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
  const bus = (name, m) => {
    const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
    if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
    else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
    else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
    else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
    else if (m.t === 'bc') for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
  };
  const rpc = (name, fn, a) => {
    if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
    if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
    if (fn === 'rt_guilds') return [];
    return null;
  };
  const STUB = ({ me, name }) => {
    if (!/^https?:$/.test(location.protocol)) return;
    const bus = (m) => window.__bus(m);
    class FakeCh {
      constructor(sock, topic, opts) { this.sock = sock; this.topic = topic; this.opts = opts; this.hs = []; this.state = {}; this.st = 'closed'; }
      on(type, filter, cb) { this.hs.push([type, filter, cb]); return this; }
      subscribe(cb) { this.cb = cb; this.sock.chans.add(this); this.join(); return this; }
      join() { if (this.sock.down) return; bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (this.sock.down || !this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); }
      async send({ event, payload }) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
      async track(meta) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
      presenceState() { return this.state; }
      in(m) {
        if (this.st !== 'joined') return;
        if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload });
        if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); }
      }
    }
    class FakeRC {
      constructor() { this.chans = new Set(); this.down = false; window.__sock = this; }
      async setAuth() {}
      channel(topic, opts) { return new FakeCh(this, topic, opts); }
      removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
      disconnect() { for (const c of [...this.chans]) this.removeChannel(c); }
      isConnected() { return !this.down; }
      connect() { this.down = false; }
    }
    window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
    (async () => {
      const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
      Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
      R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
      R.RT.rejoin = 3000; R.RT.heal = 1000;
    })();
  };
  const open = async (name, extra) => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    await ctx.exposeBinding('__bus', (src, m) => bus(name, m));
    await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a));
    await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
    const page = await ctx.newPage(); pages[name] = page; const errors = []; errorsAll.push(errors);
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 400)); });
    await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
    return { name, page, ctx };
  };
  const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 'raf' }); return true; } catch { return false; } };
  const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10'), open('B', '&mode=online&dx=49&dz=12')]);
  await Promise.all([A, B].map((P) => P.page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 })));
  const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id) && __g.netAuth), other, 240);
  ok('online: both pages see each other, the authority layer is in', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));
  const SPOT = await A.page.evaluate(async () => { const T = await import('/js/terrain.js'), MS = await import('/js/online/mobspots.js'); const e = T.PLACES.elaia; const all = MS.allSpots().filter((q) => Math.hypot(q.x - e.x, q.z - e.z) > 700 && Math.hypot(q.x - e.x, q.z - e.z) < 1400); const q = all[Math.floor(all.length / 2)]; return { x: q.x + 55, z: q.z + 10 }; });
  const sec = Math.floor(Date.now() / 1000);
  const fill = (P, dx) => P.page.evaluate(async ({ x, z, sec, dx }) => {
    const g = __g, S = g.spawner, Z = await import('/js/online/zonecount.js'); Z.fakePlayers(2); g.godmode = true;
    S.spots.clock = () => sec;
    for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); S.spots.state.clear(); S.safe = null;
    g.teleport(x + dx, z); g.player.pos.set(x + dx, g.world.ground(x + dx, z), z);
    const net = S.spots.net, others = net?.others; if (net) net.others = () => [];
    for (let i = 0; i < 60; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
    if (net) net.others = others;
  }, { ...SPOT, sec, dx });
  await fill(A, 0); await fill(B, 4);
  // a monster A runs and B shows as A's copy
  let V = null;
  for (let i = 0; i < 40 && !V; i++) {
    V = await B.page.evaluate((idA) => { const p = __g.player.pos, L = __g.enemies.filter((e) => e.netId && !e.dead && e._n && !e._n.own && __g.netAuth.ownerOf(e) === idA && !e.T.flying).sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z)); return L[0]?.netId || null; }, ID.A);
    if (!V) await B.page.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 30 ? r() : requestAnimationFrame(f)); f(); }));
  }
  const runs = V && await A.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); return !!e && !e.dead && e._n.own; }, V);
  ok('online: a monster A runs, shown on B as A\'s copy', !!V && runs, { V });
  if (!V || !runs) { await A.ctx.close(); await B.ctx.close(); return; }
  // A: a monster of many hit points that stays put, every blow it is dealt recorded; A beside it, looking at it
  await A.page.evaluate((id) => {
    const g = __g, e = g.netAuth.byNet.get(id), N = e._n, D0 = N.orig.D; e.maxHp = e.hp = 5e6; window.__vrec = []; // (its own update keeps running: it is what sends its state to B)
    N.orig.D = function (amount, from, o = {}) { window.__vrec.push({ amount, net: o.net || null, col: o.col || null, mline: !!o.mline, knock: o.knock ?? 1 }); return D0.call(this, amount, from, o); };
    const x = e.pos.x, z = e.pos.z - 4; g.player.pos.set(x, g.world.ground(x, z), z); g.player.facing = 0;
    document.querySelectorAll('#floats > *').forEach((x) => x.remove());
    // every line put into a column, and which column (the page runs a few frames a second here, two games in one machine: a
    // column may fade before a straggling line arrives, and that line then starts its own)
    window.__lnCols = []; const ids = new WeakMap(); let nid = 0;
    new MutationObserver((ms) => { for (const m of ms) for (const el of m.addedNodes) if (el.classList?.contains('ln')) { const c = el.closest('.ftcol'); if (!ids.has(c)) ids.set(c, ++nid); window.__lnCols.push(ids.get(c)); } }).observe(document.getElementById('floats'), { childList: true, subtree: true });
  }, V);
  await until(B.page, (id) => { const e = __g.netAuth.byNet.get(id); return !!e && e.maxHp >= 5e6 && e.hp > 4e6; }, V, 60); // (A's word reached B)
  await until(B.page, (id) => { const e = __g.netAuth.byNet.get(id); return !!e && !e._n.own && performance.now() - e._n.recv < 250; }, V, 30); // (A's word fresh on B: A is running it right now)
  const hit = await B.page.evaluate(async (id) => {
    const g = __g, e = g.netAuth.byNet.get(id), { linesFor } = await import('/js/skilllines.js'), h0 = e.hp, dm0 = g.netAuth.stats.dmg;
    let n = 0; const d0 = e.damage; window.__own = []; e.damage = (a, f, o = {}) => { n = Math.max(n, o.col?.n || 1); window.__own.push(e._n.own); return d0(a, f, o); }; // (__own: B's lines dealt so far) // (her lines: the table's 7, fewer for a blow too small to split that far)
    g.hitEnemy(e, 1, false, g.player.pos.clone(), { sid: 'rog_erebus_strike' }); setTimeout(() => { e.damage = d0; }, 8000);
    return { n, want: linesFor('rog_erebus_strike'), h0, d0: dm0 };
  }, V);
  const sentB = () => B.page.evaluate(() => __g.netAuth.stats.dmg), d0B = hit.d0;
  await until(B.page, () => (window.__own || []).length >= 1, null, 30);
  const all = await until(A.page, (n) => window.__vrec.filter((x) => x.net).length >= n, hit.n, 60);
  const R = await A.page.evaluate(() => window.__vrec.filter((x) => x.net));
  const ks = new Set(R.map((x) => x.col?.k));
      const sent = (await sentB()) - d0B, is = R.map((x) => x.col?.i);
  // (on this slow two-game machine A may fall quiet a moment and B take the monster over mid-blow: B's lines from then on are its own,
  // never sent. Every line B did send must reach A as a line of the one blow; when nothing went over, all of them)
  ok(`online: A settles B's blow as its lines (${hit.n}, table ${hit.want}): every line B sent, one column key from B, in order`, hit.n > 1 && sent >= 2 && R.length === sent && ks.size === 1 && String([...ks][0]).startsWith(ID.B + ':') && is.every((v, i) => !i || v > is[i - 1]) && R.every((x) => x.col?.n === hit.n), { sent, got: R.length, all, ks: [...ks], is });
  ok('online: on A only the first line shoves; the later ones are lines (knock 0, mline)', R.length > 1 && !R[0].mline && R.slice(1).every((x) => x.mline && x.knock === 0));
  const lc = await A.page.evaluate(() => window.__lnCols), runs2 = lc.filter((c, i) => i && c === lc[i - 1]).length;
  ok('online: A shows B\'s lines in a column, stacked (each line that came while its column was up went into it)', lc.length === R.length && runs2 >= Math.ceil(R.length / 2) && new Set(lc).size <= 2, { columnsOfLines: lc });
  // the hit points: B's lines taken off on A (the runner), and B shows A's number
  const hpA = await A.page.evaluate((id) => __g.netAuth.byNet.get(id).hp, V), dealt = R.reduce((s, x) => s + x.amount, 0);
  const synced = await until(B.page, ([id, hp]) => { const e = __g.netAuth.byNet.get(id); return !!e && Math.abs(e.hp - hp) <= 1; }, [V, hpA], 60);
  const hpB = await B.page.evaluate((id) => __g.netAuth.byNet.get(id).hp, V);
  ok('online: the monster\'s hit points end the same on both pages, the lines taken off on its runner', synced && hpA < 5e6 && Math.abs(hpA - hpB) <= 1, { hpA: Math.round(hpA), hpB: Math.round(hpB), sentAmounts: Math.round(dealt) }); // (its guard, a leader's hide: the runner's own rules, line by line)
  await A.ctx.close(); await B.ctx.close();
}
