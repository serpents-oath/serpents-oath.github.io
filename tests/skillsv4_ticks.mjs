// SKILLS V4: the ticks of a cast by job tier (Roy 19.11: "in the FIRST job of a profession do not make skills with more than 2
// ticks, and of course not every skill does ticks! Job 2 up to 4, job 3 up to 6, job 4 up to 8, job 5 up to 12. Selected skills.
// Job 5 can also get a skill that does 3 ticks. Keep it varied."; js/skillsv4/ticks.js). Node only, a second, no browser, no server.
//   cap      every authored v4 skill: the ticks one cast shows on one foe (its blows in their lines + its damage-over-time's
//            ticks, ticks.js castTicks) <= its job tier's cap (2 / 4 / 6 / 8 / 12; Salmon Toss as job 1)
//   step     ticks.js counts what the game does: blowLines = skilllines.js linesFor for every blow, the damage-over-time's ticks
//            = skillcore.js dotPlan; a skill whose run() lands blows of its own is one the count knows (ticks.js EXTRA, or a
//            blow the entry already has)
//   totals   nothing but the split moved: every skill's damage per cast (hits + damage over time, BEU), its cost and its
//            cooldown are what they were before the caps (tests/skillsv4_ticks_totals.json: [beu, dot beu, cost, cd, ticks then],
//            taken from master 74eb3ea), within .1% (Twilight Execution's 2.0 in three cuts is 3 x .6667)
//   taste    in every tier the skills that tick are never more than half (the rest: one number or none); the ticking ones are varied (several different
//            counts a tier, at most a third of them at the cap); a single blow stays single unless ticks.js selects it; job 5
//            has a skill of 3 ticks
//   node tests/skillsv4_ticks.mjs
import '../tools/skillsv4_pre_wa.mjs'; // (Roy 25.11: the 193 as they were; the warrior's and the archer's 64 of today are tests/skills_wa_data.mjs)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const [S4, I4, TK, SL, SC] = await Promise.all(['js/skillsv4/skills/index.js', 'js/skillsv4/index.js', 'js/skillsv4/ticks.js', 'js/skilllines.js', 'js/skillcore.js'].map(imp));
const WAS = JSON.parse(readFileSync(path.join(ROOT, 'tests/skillsv4_ticks_totals.json'), 'utf8'));

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || info === '' ? '' : '  ' + JSON.stringify(info)}`); };

const rows = I4.SKILLS_V4.map((r) => { const e = S4.AUTHORED[r.id]?.e; return { r, e, t: e ? TK.castTicks(r.id, e, r.tier) : null }; });
ok('all 193 skills are authored and have their totals on record', rows.length === 193 && rows.every((x) => x.e && WAS[x.r.id]), rows.filter((x) => !x.e || !WAS[x.r.id]).map((x) => x.r.id));

// ---- cap
{ const over = rows.filter((x) => x.t.total > TK.TICK_CAP[x.r.tier]).map((x) => [x.r.id, x.r.name.en, 'job ' + x.r.tier, x.t.total]);
  ok('cap: no skill shows more ticks on a foe than its job tier allows (2 / 4 / 6 / 8 / 12)', over.length === 0 && [2, 2, 4, 6, 8, 12].every((c, i) => TK.TICK_CAP[i] === c), over); }

// ---- step
{ const bad = [];
  for (const { r, e } of rows) { const max = Math.max(0, ...(e.hits || []).map((h) => +h.beu || 0)); for (const h of e.hits || []) if (TK.blowLines(r.id, h.beu, max) !== SL.linesFor(r.id, max ? h.beu / max : 1)) bad.push([r.id, h.beu]); }
  ok('step: a blow\'s lines are the game\'s (skilllines.js linesFor), a skill not selected lands every blow in one line', bad.length === 0 && rows.every((x) => SL.linesOf(x.r.id) === (TK.V4_LINES[x.r.id] || 1)), bad.slice(0, 5));
  const dots = rows.filter((x) => x.e.dot), dbad = dots.filter((x) => SC.dotPlan(x.r.id, x.e.dot.kind)[0] !== x.t.dot || SC.dotPlan(x.r.id, x.e.dot.kind)[1] !== (['bleed', 'poison'].includes(x.e.dot.kind) ? .4 : .5)).map((x) => x.r.id);
  ok(`step: a damage-over-time's ticks are the game's (skillcore.js dotPlan), ${dots.length} skills; an old skill's keep 4 half a second apart`, dots.length > 0 && dbad.length === 0 && SC.dotPlan('venom', 'poison').join() === '4,0.5', dbad);
  ok('step: the selected skills and the counted extra blows are real v4 skills', [...Object.keys(TK.V4_LINES), ...Object.keys(TK.V4_DOT_TICKS), ...Object.keys(TK.EXTRA)].every((id) => I4.BY_ID.has(id))
    && Object.values(TK.V4_LINES).every((n) => Number.isInteger(n) && n >= 2 && n <= SL.MAX_LINES) && Object.keys(TK.V4_DOT_TICKS).every((id) => S4.AUTHORED[id].e.dot));
  // a run() with a blow of its own (core.strike / resolveHit / g.hitEnemy): each one is known to the count. `data` = it lands
  // the entry's own hits itself (already counted); `proc` = a blessing's answer to a later blow, one blow, not this cast's ticks
  const OWN = { 'SKL-019': 'proc', 'SKL-032': 'data', 'SKL-037': 'data', 'SKL-060': 'data', 'SKL-075': 'data', 'SKL-076': 'data', 'SKL-078': 'extra', 'SKL-133': 'proc', 'SKL-140': 'proc',
    'SKL-142': 'proc', 'SKL-150': 'extra', 'SKL-173': 'data', 'SKL-182': 'extra' };
  const found = new Set();
  for (const f of ['ref', 'b01', 'b02', 'b03', 'b04', 'b05', 'b06', 'b07', 'b08', 'b09', 'b10']) {
    let id = null;
    for (const line of readFileSync(path.join(ROOT, 'js/skillsv4/skills', f + '.js'), 'utf8').split('\n')) {
      const m = /^ {2}'(SKL-\d{3})': \{/.exec(line); if (m) id = m[1];
      if (id && /\.strike\(|resolveHit\(|hitEnemy\(/.test(line)) found.add(id);
    }
  }
  const unknown = [...found].filter((id) => !OWN[id]), gone = Object.keys(OWN).filter((id) => !found.has(id));
  ok('step: every skill whose run() lands a blow of its own is one the count knows', unknown.length === 0 && gone.length === 0 && Object.entries(OWN).every(([id, k]) => (k === 'extra') === !!TK.EXTRA[id]), { unknown, gone });
}

// ---- totals
{ const bad = [], near = (a, b) => Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(b));
  for (const { r, e } of rows) {
    const [beu, dot, cost, cd] = WAS[r.id], now = (e.hits || []).reduce((s, h) => s + h.beu * (h.n || 1), 0), d = e.dot ? e.dot.beu * e.dot.n : 0;
    if (!near(now, beu) || !near(d, dot) || (e.cost ?? null) !== cost || (e.cd ?? null) !== cd) bad.push([r.id, +now.toFixed(4), beu, d, dot, e.cost, cost, e.cd, cd]);
  }
  ok('totals: every skill\'s damage per cast (hits and damage over time), cost and cooldown are what they were (within .1%)', bad.length === 0, bad.slice(0, 8));
  const moved = rows.filter((x) => x.t.total !== WAS[x.r.id][4]).length;
  ok(`totals: the ticks moved on ${moved} skills, the totals on none`, moved > 0); }

// ---- taste
for (let T = 1; T <= 5; T++) {
  const all = rows.filter((x) => x.r.tier === T), multi = all.filter((x) => x.t.total > 1), counts = [...new Set(multi.map((x) => x.t.total))].sort((a, b) => a - b), cap = TK.TICK_CAP[T];
  const atCap = multi.filter((x) => x.t.total === cap).length;
  ok(`taste: job ${T}: ${all.length} skills, ${multi.length} tick (counts ${counts.join(' ')}; ${atCap} at the cap ${cap}); at most half tick`, multi.length > 0 && multi.length * 2 <= all.length
    && (T === 1 ? counts.join() === '2' : counts.length >= 3 && atCap * 3 <= multi.length), { multi: multi.length, of: all.length, counts, atCap });
}
ok('taste: job 5 has a skill of 3 ticks', rows.some((x) => x.r.tier === 5 && x.t.total === 3));
{ const single = rows.filter((x) => x.t.blows === 1 && !x.e.dot && x.t.total > 1).map((x) => x.r.id);
  ok('taste: a single blow stays one number, but for the selected skills (ticks.js V4_LINES)', single.every((id) => TK.V4_LINES[id]) && single.length <= 4, single); }

console.log(`SKILLS V4 TICKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
