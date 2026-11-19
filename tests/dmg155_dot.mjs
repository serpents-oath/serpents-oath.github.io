// dmg155 (Roy 13.11): the floating damage numbers x1.15 again, and every damage-over-time in 4 ticks half a second apart.
//   A. js/combattext.js FLOAT_TEXT_K = 1.61 (1.4 x 1.15), since dmg130 (Roy 18.11) 2.093 (x1.3 more); #floats' --ftk follows it, a plain number is 24 x 2.093 px
//   B1 (node, js/dotticks.js against the old accumulator, copied here): fresh applications, full stacks refreshed, a refresh
//      that cuts a stack short, applications merged: the total is the old total, in 4 ticks per (re)start, 0.5 s apart,
//      the remainder on the last tick, never a tick of 0
//   B2 (page, campaign): Enemy.addDot (weapon specials, passives, campaign skills): exactly 4 numbers over 2 s, its old total;
//      two kinds at once tick separately; a re-application while ticking merges (no extra numbers past 4 per restart)
//   B3 (page): skillcore statuses (job / catalog skills, core.dot): 4 ticks 0.5 s apart, total = n x dotAmount as before;
//      the status' old countdown (left) still runs as it did
//   B5 (page, Roy 19.11): a v4 skill's damage-over-time in its job tier's ticks (skillsv4/ticks.js: 1 at job 1, 4 at job 3, 10 at
//      job 5, Ares' Brand 7), a bleed / poison every 0.4 s, a burn every 0.5 s, same total;
//      the ticks one column of numbers
//   B4 (page): the tooltips say "in 4 ticks over 2s" in he / en / es (weapon special, set, family passive, skill pattern)
// Usage: PORT=<free port> node tests/dmg155_dot.mjs   (serves the worktree itself; ~1 minute)
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = +process.env.PORT || 8955;
const D = await import(pathToFileURL(path.join(ROOT, 'js/dotticks.js')).href);
const CT = await import(pathToFileURL(path.join(ROOT, 'js/combattext.js')).href);

// ---- A
ok('A: FLOAT_TEXT_K = 1.4 x 1.15 x 1.3 = 2.093 (dmg130, Roy 18.11: x1.3 more)', Math.abs(CT.FLOAT_TEXT_K - 2.093) < 1e-9 && Math.abs(1.4 * 1.15 * 1.3 - 2.093) < 1e-9, CT.FLOAT_TEXT_K);
ok('A: the monsters\' tags keep COMBAT_TEXT_K 1.4', CT.COMBAT_TEXT_K === 1.4);

// ---- B1: the old accumulator (entities.js before dmg155) against the new queue, frame by frame (dt .25: exact in binary)
function oldRun(apps, T = 30, dt = .25) {
  const e = { dots: [] }; let sum = 0, t = 0; const ticks = [];
  const add = (kind, dps, dur, stacks = 1) => { const same = e.dots.filter((d) => d.kind === kind); if (same.length >= stacks) { same[0].t = dur; return; } e.dots.push({ kind, dps, t: dur, acc: 0 }); };
  for (let f = 0; t < T; f++, t += dt) {
    for (const a of apps) if (a.at === t) add(a.kind, a.dps, a.dur, a.stacks);
    for (let i = e.dots.length - 1; i >= 0; i--) { const d = e.dots[i]; d.t -= dt; d.acc += d.dps * dt; if (d.acc >= 1) { const n = Math.floor(d.acc); d.acc -= n; sum += n; ticks.push(n); } if (d.t <= 0) e.dots.splice(i, 1); }
  }
  return { sum, ticks };
}
function newRun(apps, T = 30, dt = .25) {
  const e = { dots: [] }; let sum = 0, t = 0; const ticks = [];
  for (let f = 0; t < T; f++, t += dt) {
    for (const a of apps) if (a.at === t) D.applyDot(e, a.kind, a.dps, a.dur, a.stacks);
    for (let i = e.dots.length - 1; i >= 0; i--) { const d = e.dots[i]; d.t -= dt; if (d.t <= 0) e.dots.splice(i, 1); }
    for (const d of D.dotTicks(e, dt)) { sum += d.n; ticks.push({ t: t + dt, ...d }); }
  }
  return { sum, ticks };
}
ok('B1: 4 ticks, one every 0.5 s', D.DOT_TICKS === 4 && D.DOT_EVERY === .5);
const CASES = {
  'one poison 7.3/s x 4 s': [{ at: 0, kind: 'poison', dps: 7.3, dur: 4, stacks: 3 }],
  'one burn 1/s x 3 s (the old three 1s)': [{ at: 0, kind: 'burn', dps: 1, dur: 3 }],
  'tiny burn .6/s x 3 s': [{ at: 0, kind: 'burn', dps: .6, dur: 3 }],
  'big poison 413.7/s x 5 s': [{ at: 0, kind: 'poison', dps: 413.7, dur: 5 }],
  'three stacks then a refresh': [0, .5, 1, 2.5].map((at) => ({ at, kind: 'poison', dps: 12.5, dur: 4, stacks: 3 })),
  'refresh of one stack every second': [0, 1, 2, 3, 4].map((at) => ({ at, kind: 'burn', dps: 9, dur: 3, stacks: 1 })),
  'a long one cut short by a short refresh': [{ at: 0, kind: 'poison', dps: 10, dur: 4 }, { at: .5, kind: 'poison', dps: 10, dur: 1.5 }],
  'burn and poison at once': [{ at: 0, kind: 'burn', dps: 8, dur: 3 }, { at: 0, kind: 'poison', dps: 6, dur: 4, stacks: 3 }],
};
for (const [name, apps] of Object.entries(CASES)) {
  const o = oldRun(apps), n = newRun(apps), sumOld = o.sum, sumNew = n.sum;
  // the old one dropped each stack's last fraction: the new one drops the pool's at its last tick, so the two may differ by
  // under one point per merged stretch; a single application must be exact
  const single = apps.length === 1 || name === 'burn and poison at once';
  ok(`B1 ${name}: total ${sumNew} = old ${sumOld}`, single ? sumNew === sumOld : Math.abs(sumNew - sumOld) < apps.length, { sumOld, sumNew });
  ok(`B1 ${name}: no tick of 0, ticks on the half second`, n.ticks.every((x) => x.n > 0 && Math.abs(x.t * 2 - Math.round(x.t * 2)) < 1e-9), n.ticks.map((x) => x.t + ':' + x.n).join(' '));
  if (apps.length === 1) {
    ok(`B1 ${name}: at most 4 numbers, 0.5 / 1 / 1.5 / 2 s`, n.ticks.length <= 4 && n.ticks.every((x, i) => Math.abs(x.t - [.5, 1, 1.5, 2][4 - n.ticks.length + i]) < 1e-9), n.ticks.map((x) => x.t + ':' + x.n).join(' '));
    ok(`B1 ${name}: the remainder on the last tick`, n.ticks.every((x) => x.n <= n.ticks.at(-1).n), n.ticks.map((x) => x.n).join(' '));
  }
}
{ const n = newRun(CASES['burn and poison at once']); ok('B1 two kinds tick apart (4 numbers each)', n.ticks.filter((x) => x.kind === 'burn').length === 4 && n.ticks.filter((x) => x.kind === 'poison').length === 4); }
{ const n = newRun(CASES['refresh of one stack every second']); ok('B1 a re-application while ticking merges (4 ticks after the last one, none extra)', n.ticks.length <= 4 + 4 * 2 && n.ticks.at(-1).t === 6, n.ticks.map((x) => x.t + ':' + x.n).join(' ')); }

// ---- B2..B4 in the page
const server = await serve(ROOT, PORT), browser = await browserUp();
const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, q: '&god=1' });
const A = await page.evaluate(() => { const f = document.getElementById('floats'); const el = document.createElement('div'); el.className = 'ft'; el.textContent = '9'; f.appendChild(el); const fs = parseFloat(getComputedStyle(el).fontSize); el.remove(); return { ftk: getComputedStyle(f).getPropertyValue('--ftk').trim(), fs }; });
ok('A: #floats --ftk 2.093, a number 24 x 2.093 px', A.ftk === '2.093' && Math.abs(A.fs - 24 * 2.093) < .6, A);

const B2 = await page.evaluate(async () => {
  const g = __g, p = g.player; if (g.spawner) g.spawner.update = () => {};
  for (const e of g.enemies) if (e !== p) { e.dead = true; }
  const e = g.spawnEnemy('boar', p.pos.x + 3, p.pos.z, { level: g.hero.level, spawnFx: false }); e.maxHp = e.hp = 1e7; e.update0 = e.update;
  e.attack = () => {}; e.state = 'idle';
  const log = [], f0 = g.floatAt; g.floatAt = (pos, n, kind, ...r) => { if ((kind === 'poison' || kind === 'burn') && pos === e.pos) log.push({ t: g.time, n, kind }); return f0.call(g, pos, n, kind, ...r); };
  const wait = (s) => new Promise((r) => { const t0 = g.time; const k = () => (g.time - t0 >= s ? r() : setTimeout(k, 30)); k(); });
  const hp0 = e.hp; e.addDot('poison', 7.3, 4, 3); const t0 = g.time; await wait(3);
  const one = log.splice(0), hp1 = e.hp;
  e.addDot('burn', 11, 3); e.addDot('poison', 6, 4, 3); const t1 = g.time; await wait(3);
  const two = log.splice(0), hp2 = e.hp;
  g.floatAt = f0;
  return { one: one.map((x) => ({ ...x, t: x.t - t0 })), lost1: hp0 - hp1, two: two.map((x) => ({ ...x, t: x.t - t1 })), lost2: hp1 - hp2, stacks: e.dots.length };
});
ok('B2 Enemy.addDot poison 7.3/s x 4 s: 4 numbers', B2.one.length === 4, B2.one);
ok('B2 ... the old total 29, all of it off its health', B2.one.reduce((a, x) => a + x.n, 0) === 29 && B2.lost1 === 29, { lost: B2.lost1 });
ok('B2 ... one every 0.5 s, done by 2 s', B2.one.every((x, i) => i === 0 || Math.abs(x.t - B2.one[i - 1].t - .5) < .12) && B2.one.at(-1).t < 2.2, B2.one.map((x) => x.t.toFixed(2)).join(' '));
ok('B2 burn 11 x 3 + poison 6 x 4 at once: 4 numbers each, totals 33 and 24', B2.two.filter((x) => x.kind === 'burn').length === 4 && B2.two.filter((x) => x.kind === 'poison').length === 4
  && B2.two.filter((x) => x.kind === 'burn').reduce((a, x) => a + x.n, 0) === 33 && B2.lost2 === 57, B2.two);
ok('B2 the old stacks still count their own time (4 s poison still listed after 3 s)', B2.stacks >= 1, B2.stacks);

const B3 = await page.evaluate(async () => {
  const g = __g, p = g.player, core = g.skillCore, { SKILLS } = await import('/js/weapons.js');
  const id = Object.keys(SKILLS).find((k) => SKILLS[k].cat?.dot?.kind === 'poison' && SKILLS[k].cat.dot.rule === 'refresh') || 'skill_003';
  const spec = SKILLS[id]?.cat?.dot || { kind: 'poison', n: 4, every: 1, beu: .18, rule: 'refresh', max: 1 };
  const e = g.spawnEnemy('boar', p.pos.x - 3, p.pos.z, { level: g.hero.level, spawnFx: false }); e.maxHp = e.hp = 1e7; e.attack = () => {};
  const c = { id, k: 1, s: SKILLS[id], color: '#8f8', e: {} };
  const hits = [], D0 = e.damage; e.damage = function (amt, from, o) { if (o?.dot) hits.push({ t: g.time, amt, kind: o.dot }); return D0.call(this, amt, from, o); };
  const wait = (s) => new Promise((r) => { const t0 = g.time; const k = () => (g.time - t0 >= s ? r() : setTimeout(k, 30)); k(); });
  const st = core.dot(c, e, spec), per = core.dotAmount(st, e), t0 = g.time, lefts = [];
  for (let i = 0; i < 12; i++) { await wait(.25); lefts.push(st.left); }
  // a second skill's poison while one ticks: merged into one number a tick
  const c2 = { ...c, id: id + '_x' }; const sA = core.dot(c, e, spec); await wait(.6); const before = hits.length; core.dot(c2, e, { ...spec }); await wait(2.6);
  return { id, spec, per, hits: hits.slice(0, before).map((h) => ({ ...h, t: h.t - t0 })), after: hits.slice(before).map((h) => ({ ...h, t: h.t - t0 })), lefts, sA: !!sA };
});
{ const first = B3.hits.slice(0, 4), sum = first.reduce((a, h) => a + h.amt, 0), exp = B3.spec.n * B3.per;
  ok(`B3 core.dot (${B3.id}, ${B3.spec.n} ticks of ${B3.per.toFixed(2)} before): 4 ticks, 0.5 s apart`, first.length === 4 && first.every((h, i) => i === 0 || Math.abs(h.t - first[i - 1].t - .5) < .12), first.map((h) => h.t.toFixed(2) + ':' + h.amt.toFixed(2)).join(' '));
  ok('B3 ... the same total as its old ticks', Math.abs(sum - exp) < 1e-6 * Math.max(1, exp), { sum, exp });
  ok('B3 ... the old countdown (left) still runs at its own rhythm', B3.lefts[0] === B3.spec.n && B3.lefts.at(-1) < B3.spec.n, B3.lefts.join(','));
  const two = B3.after; ok('B3 two skills\' poison on one foe: one number a tick, 4 ticks after the merge', two.length === 4, two.map((h) => h.t.toFixed(2) + ':' + h.amt.toFixed(1)).join(' ')); }

// B5 (Roy 19.11): a v4 skill's damage-over-time (core.dot, skillcore.js dotPlan) in the ticks its job tier allows (skillsv4/ticks.js
// dotTicks: 1 at job 1, 4 at job 3, 10 at job 5; Ares' Brand, job 4, 7), a bleed / poison every 0.4 s, a burn every 0.5 s, the
// same total; a skill's ticks show as one column of numbers (ui.js)
const B5 = await page.evaluate(async () => {
  const g = __g, p = g.player, core = g.skillCore, wait = (s) => new Promise((r) => { const t0 = g.time; const k = () => (g.time - t0 >= s ? r() : setTimeout(k, 30)); k(); });
  const run = async (id, spec, secs) => {
    const e = g.spawnEnemy('boar', p.pos.x - 3, p.pos.z + 2, { level: g.hero.level, spawnFx: false }); e.maxHp = e.hp = 1e7; e.attack = () => {};
    const hits = [], D0 = e.damage; e.damage = function (amt, from, o) { if (o?.dot) hits.push({ t: g.time, amt, col: o.col ? { ...o.col } : null }); return D0.call(this, amt, from, o); };
    const c = { id, k: 1, s: null, color: '#8f8', e: {} }, st = core.dot(c, e, spec), per = core.dotAmount(st, e), t0 = g.time;
    await wait(secs); e.dead = true; e.rig?.root?.removeFromParent();
    return { per, n: spec.n, hits: hits.map((h) => ({ ...h, t: h.t - t0 })) };
  };
  return { norm: await run('SKL-082', { kind: 'poison', n: 4, every: 1, beu: .2, rule: 'refresh' }, 2.4), bleed: await run('SKL-084', { kind: 'bleed', n: 4, every: 1, beu: .25, rule: 'refresh' }, 2.4),
    five: await run('SKL-112', { kind: 'bleed', n: 6, every: 1, beu: .3, rule: 'refresh' }, 4.8), burn: await run('SKL-082', { kind: 'burn', n: 4, every: 1, beu: .2, rule: 'refresh' }, 2.8),
    three: await run('SKL-056', { kind: 'poison', n: 4, every: 1, beu: .3, rule: 'stack', max: 3 }, 2.4), brand: await run('SKL-028', { kind: 'burn', n: 8, every: 1, beu: .35, rule: 'refresh' }, 4.4) };
});
for (const [k, want, gap] of [['norm', 1, .4], ['bleed', 1, .4], ['three', 4, .4], ['five', 10, .4], ['burn', 1, .5], ['brand', 7, .5]]) {
  const R = B5[k], sum = R.hits.reduce((a, h) => a + h.amt, 0), exp = R.n * R.per;
  ok(`B5 v4 ${{ norm: 'job-1 poison', bleed: 'job-1 bleed', three: 'job-3 poison', five: 'job-5 bleed', burn: 'job-1 burn', brand: 'Ares\' Brand' }[k]}: ${want} tick(s) ${gap} s apart, the same total`, R.hits.length === want && Math.abs(R.hits[0].t - gap) < .25 && R.hits.every((h, i) => i === 0 || Math.abs(h.t - R.hits[i - 1].t - gap) < .12) && Math.abs(sum - exp) < 1e-6 * Math.max(1, exp),
    { n: R.hits.length, t: R.hits.map((h) => h.t.toFixed(2)).join(' '), sum: +sum.toFixed(3), exp: +exp.toFixed(3) });
  ok(`B5 v4 ${k}: its ticks one column of numbers, lines 0..${want - 1}`, R.hits.every((h, i) => h.col && h.col.k === R.hits[0].col.k && h.col.i === i && h.col.n === want), R.hits.map((h) => h.col && `${h.col.i}/${h.col.n}`).join(' '));
}

const B4 = await page.evaluate(async () => {
  const W = await import('/js/weapons.js'), C = await import('/js/catalog.js'), U = await import('/js/skillui.js');
  const sp = W.specialText({ type: 'poison', chance: .2, dps: 5, dur: 4, stacks: 3 }), sb = W.specialText({ type: 'burn', chance: .2, dps: 6, dur: 3 });
  const all = JSON.stringify(C), out = { sp, sb, cat: [] };
  for (const [k, v] of Object.entries(C)) { if (!v || typeof v !== 'object') continue; try { const s = JSON.stringify(v); if (/4 ticks over 2s/.test(s)) out.cat.push(k); } catch { /* */ } }
  out.set = [];
  for (const v of Object.values(C)) if (v && typeof v === 'object') for (const x of Object.values(v)) if (x && typeof x.text === 'function') { try { const r = x.text(1, x.v); if (/ticks/.test(r.en)) out.set.push(r); } catch { /* */ } }
  out.ui = Object.keys(U).length; void all;
  return out;
});
ok('B4 weapon special: poison 20 dmg in 4 ticks over 2s (he / en / es)', /20 dmg in 4 ticks over 2s/.test(B4.sp.en) && /4 טיקים לאורך 2/.test(B4.sp.he) && /4 tics durante 2 s/.test(B4.sp.es), B4.sp);
ok('B4 weapon special: burn 18 dmg in 4 ticks over 2s', /18 dmg in 4 ticks over 2s/.test(B4.sb.en) && B4.sb.es && B4.sb.he, B4.sb);
ok('B4 family passives (Delphic Serpent, Helios) say it', B4.cat.length >= 1, B4.cat);
ok('B4 set bonuses (Pythian Venom, Solar Crown) say it in he / en / es', B4.set.length >= 2 && B4.set.every((r) => r.he.includes('4 טיקים') && r.es.includes('4 tics')), B4.set.map((r) => r.en));
ok('B no page errors', errors.length === 0, errors.slice(0, 3));
await ctx.close(); await browser.close(); server.close();
const T = tally(); console.log(`\n${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
