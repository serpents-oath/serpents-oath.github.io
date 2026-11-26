// WARRIOR & ARCHER REWORK (Roy 25.11): one case a skill for tests/skills_wa.mjs. spots: where the pinned foes stand ([angle off her
// facing, metres]); wait: game seconds until it is judged; expect: strikes (blows landed), struck (foes), per (blows per foe), dots /
// perDot (damage-over-time ticks), crit 'all' | 'none', cd (seconds on the skill after the cast), moved (her own metres);
// pre / post: page code (g, B, fs, P, out) -> true or what is wrong; more: further cases of the same skill.
// A passive has only post (g, B, fs, id).
const line = (n, d0, step, a = 0) => Array.from({ length: n }, (_, i) => [a, +(d0 + i * step).toFixed(2)]);
const ring = (n, d, a0 = 0) => Array.from({ length: n }, (_, i) => [+(a0 + i * 2 * Math.PI / n).toFixed(3), d]);
const fan = (n, d, span) => Array.from({ length: n }, (_, i) => [+((i - (n - 1) / 2) * span / Math.max(1, n - 1)).toFixed(3), d]);
const far = [[0, 40]];
// a pack for a skill that lands ON her target (the nearest foe): the first at d straight ahead, the rest beyond it within r of it
const beyond = (n, d, r) => Array.from({ length: n }, (_, i) => { if (!i) return [0, d]; const a = -1.2 + 2.4 * (i - 1) / Math.max(1, n - 2), q = r * (.45 + .45 * (i % 3) / 2), x = q * Math.sin(a), z = d + q * Math.cos(a); return [+Math.atan2(x, z).toFixed(3), +Math.hypot(x, z).toFixed(2)]; });
// n foes round a point d metres ahead, within r of it (the first one on the point itself)
const cluster = (n, d, r) => Array.from({ length: n }, (_, i) => { if (!i) return [0, d]; const a = i * 2 * Math.PI / (n - 1), q = r * (.45 + .5 * (i % 3) / 2), x = q * Math.sin(a), z = d + q * Math.cos(a); return [+Math.atan2(x, z).toFixed(3), +Math.hypot(x, z).toFixed(2)]; });
const waitG = (s) => `await new Promise((r) => { const t0 = g.time, iv = setInterval(() => { if (g.time >= t0 + ${s}) { clearInterval(iv); r(); } }, 40); });`;
const PI = Math.PI;
// a blessing of the skill that holds `dur` s and changes stat by about `add` (a share of the stat before it when rel)
const buff = (stat, add, dur, rel = false) => `const H = g.hero, b = (g.skillFx.buffs || []).find((x) => x.skill === P.id), left = b ? b.until - g.skillFx.now() : 0, v = b?.bonus?.${stat} || 0, base = H.stats.${stat} - v, got = ${rel} ? v / base : v;
  return (b && Math.abs(left - ${dur}) < 2.5 && Math.abs(got - ${add}) < ${add} * .08 + .001) || { left, got, base };`;
const RNG = (...q) => `{ const q = ${JSON.stringify(q)}; g.sv4wa.rng = () => (q.length ? q.shift() : .5); }`;

// a dragon form: its colour is one of the list and the server's; the stats it gives; the other form is refused while it holds;
// her other skills' cooldowns are shortened; first = the reveal has now been played (and is marked so on the server)
const FORM = (kind, colors, x, first) => `const W = g.sv4wa, H = g.hero, F = W.form, s0 = window.__st0; if (!F) return { no: 'form' };
  const srv = (await g.onlineStats.call('skills_wa_state', {})).r.forms[F.kind], other = Object.values((await import('/js/skillsv4/rework.js')).ID_OF).filter((id) => id === 'SKL-212' || id === 'SKL-213').find((id) => id !== P.id);
  const b = (g.skillFx.buffs || []).find((q) => q.id === 'wa:form'), base = H.stats.power - (H.temp.power || 0), left = F.until - g.time;
  const got = { speed: b.bonus.speed, power: b.bonus.power / (base - 0) * base / (H.stats.power - b.bonus.power) , atkSpeed: b.bonus.atkSpeed, guard: b.bonus.guard, hp: H.maxHp / s0.hp - 1 };
  H.cds[other] = 0; g.castSkillId(other); ${waitG(.5)} const refused = F === W.form && !(H.cds[other] > 0);
  H.cds['SKL-206'] = 0; H.gcd = 0; g.player.skillT = -1; H.mp = H.maxMp; const did = g.castSkillId('SKL-206'); const cdr = 1 - H.cds['SKL-206'] / 45; ${waitG(.5)} g.sv4wa.sanctuary?.stop();
  const seen = window.__color; window.__color = F.color;
  const ok = F.kind === '${kind}' && ${JSON.stringify(colors)}.includes(F.color) && srv && srv.color === F.color && srv.revealed === true && (${first} || seen === F.color)
    && Math.abs(got.speed - ${x.speed}) < .005 && Math.abs(got.power - ${x.power}) < .02 && Math.abs(got.atkSpeed - ${x.atkSpeed}) < .005 && Math.abs(got.guard - ${x.guard}) < .005 && Math.abs(got.hp - ${x.hp}) < .012
    && refused && Math.abs(cdr - ${x.cdr}) < .01 && left > 110 && left < 120.5;
  return ok || { kind: F.kind, color: F.color, srv, seen, got, refused, cdr, did, left };`;

export const CASES = {
  // ------------------------------------------------------------------------------------------------ warrior, job 1
  'WAR-01-01': { spots: line(4, 1.4, .6), expect: { strikes: 3, struck: 3, per: [1, 1, 1, 0], crit: 'none' }, shotAt: .2 },
  'WAR-01-02': { spots: [[0, 2], [.35, 2.2]], expect: { strikes: 1, struck: 1, crit: 'all' } },
  'WAR-01-03': { post: `const H = g.hero, W = g.sv4wa, off = () => { H.skills = H.skills.filter((x) => x !== id); W.passives(); return H.maxHp; }, on = (n) => { if (!H.skills.includes(id)) H.skills.push(id); W.st.at[id] = H.level - n; W.passives(); return H.maxHp; };
    const m0 = off(), m7 = on(7), m0b = on(0), m1 = on(1); return (Math.abs(m7 - m0 - 700) < 1.5 && Math.abs(m0b - m0) < 1.5 && Math.abs(m1 - m0 - 100) < 1.5) || { m0, m7, m0b, m1 };` },
  'WAR-01-04': { spots: [[0, 1.9], [-.8, 2.4], [-.4, 2.4], [.4, 2.4], [.8, 2.4]], expect: { strikes: 4, struck: 4, crit: 'none' }, shotAt: .25 },
  'WAR-01-05': { post: `const H = g.hero, W = g.sv4wa, p = g.player; p.calmT = 10; if (!H.skills.includes(id)) H.skills.push(id); W.passives(); const r1 = H.stats.hpRegen || 0, want = 2 * H.maxHp * .0054 + 2 * (H.equip.bonus.hpRegen || 0);
    W.passives(); const r2 = H.stats.hpRegen || 0; H.skills = H.skills.filter((x) => x !== id); W.passives(); const r0 = H.stats.hpRegen || 0; H.skills.push(id);
    return (Math.abs(r1 - r0 - want) < want * .02 + .01 && Math.abs(r2 - r1) < .01) || { r0, r1, r2, want };` },
  'WAR-01-06': { spots: far, wait: 1, expect: { strikes: 0, cd: 40 }, post: buff('guard', .15, 30) },
  'WAR-01-07': { spots: line(7, 1, .9), wait: 3.4, expect: { strikes: 30, struck: 6, per: [5, 5, 5, 5, 5, 5, 0] }, shotAt: 1 },
  'WAR-01-08': { spots: [[0, 2], [.4, 2.2], [-.4, 2.2], [.15, 2.6]], wait: 1.3, expect: { strikes: 3, struck: 3, moved: 4 } },
  // ------------------------------------------------------------------------------------------------ warrior, job 2
  'WAR-02-01': { spots: line(7, 1.2, .5), expect: { strikes: 6, struck: 6, crit: 'none' }, shotAt: .25 },
  'WAR-02-02': { spots: [[0, 2]], expect: { strikes: 2, per: [2], crit: 'all' } },
  'WAR-02-03': { spots: far, wait: 1, expect: { strikes: 0, cd: 72 }, post: buff('power', .2, 60, true) },
  'WAR-02-04': { spots: far, wait: 1.2, expect: { strikes: 0, moved: 8, movedTol: .8, cd: 4 } },
  'WAR-02-05': { spots: ring(5, 2.5, .3), wait: 2, expect: { strikes: 20, struck: 5, per: [4, 4, 4, 4, 4] }, shotAt: .5 },
  'WAR-02-06': { post: `const H = g.hero, W = g.sv4wa, e = fs[0], T0 = e.T; if (!H.skills.includes(id)) H.skills.push(id); e.boss = true; W.rng = () => .29; const hit = g.items.hurt(1000, e.pos); W.rng = () => .31; const miss = g.items.hurt(1000, e.pos);
    e.boss = false; W.rng = () => 0; const mob = g.items.hurt(1000, e.pos); e.boss = true; H.skills = H.skills.filter((x) => x !== id); const none = g.items.hurt(1000, e.pos); e.boss = false; H.skills.push(id); W.rng = null;
    return (hit < miss * .7 && Math.abs(miss - mob) < 1 && Math.abs(none - miss) < 1) || { hit, miss, mob, none };` },
  'WAR-02-07': { label: 'heads, 6', spots: ring(8, 5), pre: RNG(.1, .99), wait: 1.2, expect: { strikes: 0, cd: 12 }, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'pull').length; return n === 6 || { n };`,
    more: [{ label: 'heads, 2', spots: ring(8, 5), pre: RNG(.49, 0), wait: 1.2, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'pull').length; return n === 2 || { n };` },
      { label: 'tails', spots: ring(8, 5), pre: RNG(.5, .5), wait: 1.2, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc').length; return n === 0 || { n };` },
      { label: 'one monster: nothing invented', spots: [[0, 4]], pre: RNG(.1, .99), wait: 1.2, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc').length; return n === 0 || { n };` }] },
  'WAR-02-08': { spots: ring(13, 4.5), wait: 3.4, expect: { strikes: 60, struck: 12, cd: 90 }, shotAt: 1.2 },

  // ------------------------------------------------------------------------------------------------ warrior, job 3
  'WAR-03-01': { spots: [[0, 2], [.4, 2.2], [-.4, 2.2], [.2, 2.9]], wait: 1.8, expect: { strikes: 12, struck: 3, per: [4, 4, 4, 0], crit: 'none' }, shotAt: .6 },
  'WAR-03-02': { spots: ring(5, 3.6, .3), wait: 2.2, expect: { strikes: 20, per: [4, 4, 4, 4, 4] }, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'slow').length; return (n === 20 && fs[0].slowT > 0) || { n, slowT: fs[0].slowT };` },
  'WAR-03-03': { spots: far, wait: 1, expect: { strikes: 0, cd: 48 }, post: buff('power', .15, 30, true) },
  'WAR-03-04': { spots: cluster(8, 2.6, 3), wait: 2, expect: { strikes: 6, struck: 6 }, shotAt: .78 },
  'WAR-03-05': { spots: [[0, 1.2], [2, 1.5], [1, 6]], pre: `fs[0]._pin = null; fs[1]._pin = null;`, wait: .9, expect: { strikes: 0, cd: 45 }, shotAt: .7,
    post: `const W = g.sanctuaryT = g.sv4wa.sanctuary, p = g.player; if (!W) return { no: 'bubble' }; const left = W.until - g.time, d0 = Math.hypot(fs[0].pos.x - W.P.x, fs[0].pos.z - W.P.z), d1 = Math.hypot(fs[1].pos.x - W.P.x, fs[1].pos.z - W.P.z);
      const hurt = () => { g.godmode = false; const h0 = p.hp; p.damage(500, fs[2].pos); const d = h0 - p.hp; p.hp = h0; g.godmode = true; return d; };
      const inside = hurt(), x0 = p.pos.x; p.pos.x += 6; ${waitG(.4)} const outside = hurt(); p.pos.x = x0; ${waitG(.2)} const back = hurt();
      return (Math.abs(left - 4.4) < .5 && d0 >= W.r && d1 >= W.r && inside === 0 && outside > 0 && back === 0) || { left, d0, d1, inside, outside, back };` },
  'WAR-03-06': { spots: [...ring(4, 1.7, .3), [0, 6]], wait: 3.25, expect: { cd: 72 }, shotAt: 1, post: `const W = g.sv4wa.aegis, left = W ? W.until - g.time : 0; return (Math.abs(left - 56.9) < .6 && out.per.slice(0, 4).every((n) => n >= 4 && n <= 6) && out.per[4] === 0) || { left, per: out.per };` },
  'WAR-03-07': { spots: [[0, 2.6], [-.45, 3], [.45, 3], [-.9, 3.1], [.9, 3.1], [-.7, 3.4], [.7, 3.4]], pre: `window.__exec = 0; for (const [i, hp, boss] of [[0, 5e7 - 1, false], [1, 5e7 - 1, true], [2, 6e7, false]]) { const e = fs[i]; e.hp = hp; e.boss = boss; const d0 = e.damage; e.__d0 = d0; e.damage = (a, f, o) => { if (a >= e.hp) { window.__exec++; return false; } return d0(a, f, o); }; }`,
    expect: { strikes: 6, struck: 6 }, post: `const dbg = { hp: fs[0].hp, mx: fs[0].maxHp, st: fs[0].state, tier: [fs[0].boss, fs[0].T?.boss, fs[0].T?.bossScale, fs[0].elite, fs[0].leader], log: fs[0].__log.map((l) => Math.round(l.a)), cc: B.ev.filter((v) => v.type === 'cc').map((v) => v.k + ':' + v.e) }; for (const i of [0, 1, 2]) { fs[i].damage = fs[i].__d0; fs[i].boss = false; } const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'execute'); return (window.__exec === 1 && n.length === 1 && n[0].e === 0) || { exec: window.__exec, n, dbg };` },
  'WAR-03-08': { spots: [[0, 4], [1, 5]], wait: 4.2, expect: { cd: 300 }, shotAt: 2.5, post: `const W = g.sv4wa.brothers; if (!W) return { no: 'brothers' }; const left = W.until - g.time, sm = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.phase === 'summon');
    const r = (W.B.length === 2 && Math.abs(left - 176.3) < .8 && sm.length >= 3 && sm.length <= 8 && sm.every((v) => Math.abs(v.beu - .7) < 1e-9)) || { n: W.B.length, left, sm: sm.length, beu: sm[0]?.beu }; W.stop(); return r;` },
  // ------------------------------------------------------------------------------------------------ warrior, job 4
  'WAR-04-01': { spots: [[0, 3]], wait: 1, expect: { strikes: 0, cd: 48 }, shotAt: .8, post: `const W = g.sv4wa, H = g.hero, p = g.player, b = () => (g.skillFx.buffs || []).find((x) => x.id === 'wa:bastion' && x.until > g.skillFx.now()); const b0 = b(); if (!b0 || !W.arena) return { no: 'bastion' };
    const base = H.stats.power - (H.temp.power || 0), pw = b0.bonus.power / base, hp = H.maxHp / (H.maxHp - b0.bonus.hp * (H.maxHp / (H.maxHp - 0)) * 0 - 0), mx1 = H.maxHp; const left = W.arena.until - g.time;
    W.rng = () => .19; const blocked = g.items.hurt(1000, fs[0].pos); W.rng = () => .21; const full = g.items.hurt(1000, fs[0].pos); W.rng = null;
    const x0 = p.pos.x; p.pos.x += 10; ${waitG(1.7)} const gone = !b(), mx0 = H.maxHp; W.rng = () => .1; const outside = g.items.hurt(1000, fs[0].pos); W.rng = null; p.pos.x = x0; ${waitG(.8)} const again = !!b();
    return (Math.abs(pw - .1) < .01 && Math.abs(mx1 / mx0 - 1.1) < .012 && b0.bonus.hpRegen > 0 && Math.abs(left - 19.3) < .6 && blocked < full * .7 && gone && outside === full && again) || { pw, hpK: mx1 / mx0, regen: b0.bonus.hpRegen, left, blocked, full, gone, outside, again };` },
  'WAR-04-02': { spots: [[0, 2], [.4, 2.2], [-.4, 2.2], [.2, 2.9]], wait: 1.9, expect: { strikes: 18, per: [6, 6, 6, 0], crit: 'all' }, shotAt: .6 },
  'WAR-04-03': { spots: [...ring(3, 1.8, .3), [0, 6]], wait: 3.4, expect: { strikes: 9, per: [3, 3, 3, 0], cd: 48 }, shotAt: 1.2, post: `const W = g.sv4wa.girdle, left = W ? W.until - g.time : 0; return Math.abs(left - 26.75) < .6 || { left };` },
  'WAR-04-04': { spots: [[0, 2]], wait: 4.4, expect: { strikes: 1 }, post: `const n = fs[0].__log.filter((l) => l.dot === 'bleed').length; return n === 6 || { n };` },
  'WAR-04-05': { spots: [[0, 3], ...Array.from({ length: 8 }, (_, i) => { const a = (i + .5) * PI / 4, x = 1.4 * Math.sin(a), z = 4.6 + 1.4 * Math.cos(a); return [+Math.atan2(x, z).toFixed(3), +Math.hypot(x, z).toFixed(2)]; })], wait: 1.9, expect: { strikes: 8, struck: 8, moved: 3, movedTol: 1 }, shotAt: .5 },
  'WAR-04-06': { spots: ring(13, 8), wait: 3.4, expect: { strikes: 65, struck: 13, cd: 100 }, shotAt: 1.4 },
  // ------------------------------------------------------------------------------------------------ warrior, job 5
  'WAR-05-01': { label: 'first use: the reveal', spots: far, wait: 3.6, expect: { cd: 600 }, shotAt: 2, pre: `g.onlineStats.__waRow?.(); window.__st0 = { speed: g.hero.stats.speed, guard: g.hero.stats.guard, atk: g.hero.stats.atkSpeed, hp: g.hero.maxHp, power: g.hero.stats.power };`, post: FORM('dragon', ['green', 'red', 'blue', 'yellow', 'purple'], { speed: .15, power: .25, atkSpeed: .15, guard: .1, hp: .2, cdr: .15 }, true),
    more: [{ label: 'again: the same colour, no reveal', spots: far, wait: 1.6, pre: `window.__st0 = { speed: g.hero.stats.speed, guard: g.hero.stats.guard, atk: g.hero.stats.atkSpeed, hp: g.hero.maxHp, power: g.hero.stats.power };`, post: FORM('dragon', ['green', 'red', 'blue', 'yellow', 'purple'], { speed: .15, power: .25, atkSpeed: .15, guard: .1, hp: .2, cdr: .15 }, false) }] },
  'WAR-05-02': { label: 'first use: the reveal', spots: far, wait: 4.4, expect: { cd: 600 }, shotAt: 2.4, pre: `window.__st0 = { speed: g.hero.stats.speed, guard: g.hero.stats.guard, atk: g.hero.stats.atkSpeed, hp: g.hero.maxHp, power: g.hero.stats.power };`, post: FORM('eclipse', ['black', 'white'], { speed: .22, power: .4, atkSpeed: .22, guard: .15, hp: .3, cdr: .25 }, true) },
  // ------------------------------------------------------------------------------------------------ archer, job 1
  'ARC-01-01': { spots: [[0, 8], [.2, 9]], expect: { strikes: 1, struck: 1, crit: 'all' }, shotAt: .36 },
  'ARC-01-02': { spots: line(4, 5, 2), expect: { strikes: 3, per: [1, 1, 1, 0], crit: 'none' } },
  'ARC-01-03': { spots: far, wait: 1, expect: { strikes: 0, cd: 32 }, post: buff('crit', .15, 20) },
  'ARC-01-04': { spots: [[0, 8], [.25, 9], [-.25, 9], [.1, 11], [.5, 12], [-.5, 13]], wait: 1.6, expect: { strikes: 4, struck: 4 } },
  'ARC-01-05': { post: `const H = g.hero, W = g.sv4wa; if (!H.skills.includes(id)) H.skills.push(id); const at = (n) => { W.st.at[id] = H.level - n; W.passives(); return +(H.W.reach / H.W._waBase).toFixed(3); };
    const r = [at(0), at(1), at(10), at(20), at(60)]; H.skills = H.skills.filter((x) => x !== id); W.passives(); const off = +(H.W.reach / H.W._waBase).toFixed(3); H.skills.push(id); W.st.at[id] = H.level; W.passives();
    return (r.join() === '1,1.05,1.5,2,2' && off === 1) || { r, off };` },
  'ARC-01-06': { spots: [[0, 1.8]], expect: { strikes: 1 }, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'push').length; return n === 1 || { n };`,
    more: [{ label: 'a boss: hurt, not moved', spots: [[0, 1.8]], pre: `fs[0].boss = true;`, expect: { strikes: 1 }, post: `fs[0].boss = false; const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc').length; return n === 0 || { n };` }] },
  'ARC-01-07': { spots: [[0, 8]], expect: { strikes: 3, per: [3] } },
  'ARC-01-08': { post: `const H = g.hero, W = g.sv4wa, pick = (n, k, L) => { const c0 = H.count('drachma'); for (let i = 0; i < k; i++) g.onLoot('drachma', n, L); return H.count('drachma') - c0; };
    if (!H.skills.includes(id)) H.skills.push(id); W.passives(); const on = pick(100, 4, {}), small = pick(5, 20, {}), thrown = pick(100, 4, { tossed: true }), quest = (() => { const c0 = H.count('drachma'); g.onLoot('drachma', 100); return H.count('drachma') - c0; })();
    H.skills = H.skills.filter((x) => x !== id); const off = pick(100, 4, {}), small0 = pick(5, 20, {}), thrown0 = pick(100, 4, { tossed: true }), quest0 = (() => { const c0 = H.count('drachma'); g.onLoot('drachma', 100); return H.count('drachma') - c0; })(); H.skills.push(id);
    return (Math.abs(on / off - 1.1) < .011 && small > small0 && small / small0 <= 1.111 && thrown === thrown0 && quest === quest0) || { on, off, small, small0, thrown, thrown0, quest, quest0 };` },
  // ------------------------------------------------------------------------------------------------ archer, job 2
  'ARC-02-01': { spots: [[0, 5], [0, 8], [PI / 4, 6], [-PI / 4, 6], [.4, 7]], expect: { strikes: 3, per: [1, 0, 1, 1, 0] }, shotAt: .34 },
  'ARC-02-02': { spots: cluster(8, 8, 4), wait: 1.8, expect: { strikes: 6, struck: 6 } },
  'ARC-02-03': { spots: far, wait: 1, expect: { strikes: 0, moved: 6, cd: 4 } },
  'ARC-02-04': { spots: [[0, 8]], wait: 1.2, expect: { strikes: 1, moved: 4 }, post: `const left = fs[0]._waRev - P.t0; return (left > 2.9 && left < 3.6) || { left };`,
    more: [{ label: 'a boss is not turned', spots: [[0, 8]], pre: `fs[0].boss = true; fs[0]._waRev = 0;`, wait: 1.2, expect: { strikes: 1 }, post: `fs[0].boss = false; return !(fs[0]._waRev > 0) || { rev: fs[0]._waRev };` }] },
  'ARC-02-05': { spots: beyond(10, 6, 3), wait: 2.2, expect: { strikes: 8, struck: 8, cd: 8 }, shotAt: 1.3, post: `const L = g.sv4wa.live, slip = fs.filter((e) => e._waSlip > g.time - .2).length; return (L.length === 1 && L[0].life === 6 && slip >= 8) || { live: L.length, life: L[0]?.life, slip };` },
  'ARC-02-06': { label: '3 monsters', spots: ring(3, 5), wait: 1.8, expect: { strikes: 8, struck: 3 },
    more: [{ label: '12 monsters', spots: ring(12, 5), wait: 1.8, expect: { strikes: 8, struck: 8 } }, { label: 'none in range', spots: far, wait: 1.8, expect: { strikes: 0 } }] },
  'ARC-02-07': { spots: [[0, 6]], wait: .6, expect: { cd: 48 }, post: `const W = g.sv4wa, e = fs[0], left = W.ember ? W.ember.until - g.time : 0, key = 'burn:' + P.id; const stacks = [];
    for (let i = 0; i < 7; i++) { g.hitEnemy(e, 1, false, g.player.pos, {}); stacks.push((e._sk || []).filter((s) => s.key === key).length); }
    const n0 = e.__log.filter((l) => l.dot).length; ${waitG(3)} const ticks = e.__log.filter((l) => l.dot).length - n0, after = (e._sk || []).filter((s) => s.key === key).length;
    return (Math.abs(left - 29.5) < 1.5 && stacks.join() === '1,2,3,4,5,5,5' && ticks === 4 && after === 0) || { left, stacks, ticks, after };` },
  'ARC-02-08': { spots: beyond(12, 6, 4.2), wait: 3.4, expect: { strikes: 60, struck: 10, cd: 90 }, shotAt: 1.1 },

  // ------------------------------------------------------------------------------------------------ archer, job 3
  'ARC-03-01': { spots: far, wait: 6.5, expect: { cd: 90 }, shotAt: 1.5, pre: `const p = g.player.pos; for (const [dx, dz] of [[8, 0], [0, 9], [-7, 3]]) g.dropLoot('drachma', 10, p.x + dx, p.z + dz); window.__n0 = g.pickups.length; window.__c0 = g.hero.count('drachma');`,
    post: `const W = g.sv4wa.dwarves; if (!W) return { no: 'gatherers' }; const got = g.hero.count('drachma') - window.__c0, left = W.until - g.time, lying = g.pickups.filter((L) => L.id === 'drachma' && L.root?.parent).length;
      return (W.D.length === 2 && Math.abs(left - 53.8) < .8 && got >= 30 && lying === 0 && g.sv4wa.stats.fetched >= 3) || { n: W.D.length, left, got, lying, fetched: g.sv4wa.stats.fetched };` },
  'ARC-03-02': { spots: [[0, 8]], wait: 1.9, expect: { strikes: 10, per: [10], crit: 'all' } },
  'ARC-03-03': { spots: far, wait: 1, expect: { cd: 1800 }, post: `const b = (g.skillFx.buffs || []).filter((x) => x.id === 'wa:exp'), left = b[0] ? b[0].until - g.skillFx.now() : 0; return (b.length === 1 && b[0].bonus.exp === .05 && Math.abs(left - 299.3) < 1 && Math.abs((g.hero.stats.exp || 0) - .05) < 1e-9) || { n: b.length, exp: b[0]?.bonus.exp, left, stat: g.hero.stats.exp };` },
  'ARC-03-04': { spots: [[0, 8]], wait: 1, expect: { strikes: 0, cd: 60 }, post: `const left = fs[0]._waBlind - P.t0; return (left > 5.2 && left < 5.5 && fs[0].__log.length === 0 && B.ev.some((v) => v.id === P.id && v.k === 'blind')) || { left, log: fs[0].__log.length };`,
    more: [{ label: 'a boss too', spots: [[0, 8]], pre: `fs[0].boss = true; fs[0]._waBlind = 0;`, wait: 1, post: `fs[0].boss = false; const left = fs[0]._waBlind - P.t0; return (left > 5.2 && left < 5.5) || { left };` }] },
  'ARC-03-05': { spots: [[0, 8], [0, 44]], wait: 5.6, expect: { cd: 300 }, shotAt: 1.5, post: `const W = g.sv4wa.eagle; if (!W) return { no: 'eagle' }; const left = W.until - g.time, ea = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.phase === 'eagle');
    return (Math.abs(left - 114.8) < .8 && ea.length >= 2 && ea.length <= 4 && ea.every((v) => v.e === 0)) || { left, n: ea.length, e: ea.map((v) => v.e) };` },
  'ARC-03-06': { label: 'no eagle: refused, nothing spent', spots: far, wait: .6, expect: { cd: 0 }, post: `return (!g.sv4wa.eagle && !(g.hero.cds[P.id] > 0)) || { cd: g.hero.cds[P.id] };`,
    more: [{ label: 'the eagle fetches what it killed', spots: far, wait: .8, pre: `g.hero.cds = {}; g.castSkillId('SKL-230'); ${waitG(1.2)} g.hero.gcd = 0; g.player.skillT = -1;`,
      post: `const W = g.sv4wa, A = W.eagle?.A; if (!A || !A.gather) return { no: 'gather', eagle: !!A }; const p = g.player.pos, c0 = g.hero.count('drachma'), f0 = W.stats.eagleFetched || 0;
        A.kills.push({ x: p.x + 9, z: p.z, t: g.time }); g.dropLoot('drachma', 10, p.x + 9, p.z); g.dropLoot('drachma', 10, p.x - 9, p.z); ${waitG(5)}
        const got = g.hero.count('drachma') - c0, fetched = (W.stats.eagleFetched || 0) - f0, left = g.pickups.filter((L) => L.id === 'drachma' && L.root?.parent).length; for (const L of [...g.pickups]) if (L.id === 'drachma') { L.root.removeFromParent(); g.pickups.splice(g.pickups.indexOf(L), 1); }
        return (fetched === 1 && got > 0 && left === 1) || { fetched, got, left };` }] },
  'ARC-03-07': { spots: [...line(4, 5, 2), ...ring(10, 6, PI / 10)], wait: 1.4, expect: { strikes: 13, per: [1, 1, 1, 0] }, shotAt: .4, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'push').length; return n === 13 || { n };` },
  'ARC-03-08': { spots: [[0, 5], [.2, 5.5], [-.2, 4.5], [2.094, 5], [2.2, 5.5], [4.189, 5], [1.047, 5]], wait: 3.8, expect: { strikes: 48, per: [8, 8, 8, 8, 8, 8, 0], cd: 100 }, shotAt: 1.4 },
  // ------------------------------------------------------------------------------------------------ archer, job 4
  'ARC-04-01': { spots: ring(7, 4), wait: 4.4, expect: { strikes: 24, struck: 6, cd: 40 }, shotAt: 2.2, post: `const W = g.sv4wa.grove; if (!W) return { no: 'grove' }; const left = W.until - g.time; W.stop(); ${waitG(.3)} const cd = g.hero.cds[P.id]; return (Math.abs(left - 15.95) < .6 && cd <= 20 && cd > 19) || { left, cd };` },
  'ARC-04-02': { spots: [[0, 8]], wait: 2, expect: { strikes: 12, per: [12], crit: 'all' } },
  'ARC-04-03': { spots: far, wait: 1, expect: { cd: 2400 }, post: `const B2 = () => (g.skillFx.buffs || []).filter((x) => x.id === 'wa:exp' && x.until > g.skillFx.now()), b = B2(), left = b[0] ? b[0].until - g.skillFx.now() : 0; const first = b.length === 1 && b[0].bonus.exp === .1 && Math.abs(left - 299.3) < 1;
    g.hero.cds['SKL-228'] = 0; g.hero.gcd = 0; g.castSkillId('SKL-228'); ${waitG(.9)} const c = B2(); return (first && c.length === 1 && c[0].bonus.exp === .1 && Math.abs((g.hero.stats.exp || 0) - .1) < 1e-9 && g.hero.cds['SKL-228'] > 1700) || { first, n: c.length, exp: c[0]?.bonus.exp, stat: g.hero.stats.exp, cd: g.hero.cds['SKL-228'] };` },
  'ARC-04-04': { spots: [[0, 7], [.15, 7.5], [-.15, 6.5], [PI / 2, 7], [1.7, 7.4], [PI, 30]], pre: RNG(0, .25, .5), wait: 5.6, expect: { strikes: 20, per: [4, 4, 4, 4, 4, 0], cd: 12 }, shotAt: 2, post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'tempest').length; return n === 20 || { n };` },
  'ARC-04-05': { spots: [[0, 8]], wait: 1, expect: { strikes: 1, cd: 30 }, post: `const e = fs[0], left = e._waVuln - P.t0, hit = (on) => { const v = e._waVuln; if (!on) e._waVuln = 0; const h0 = e.hp; e.damage(1000, g.player.pos, { skill: true }); e._waVuln = v; return h0 - e.hp; }; const a = hit(true), b = hit(false);
      return (left > 10.2 && left < 10.5 && Math.abs(a / b - 1.1) < .001 && e.slowT > 8 && Math.abs(e.slow - .7) < .01) || { left, k: a / b, slowT: e.slowT, slow: e.slow };`,
    more: [{ label: 'a boss: snared less, never rooted', spots: [[0, 8]], pre: `fs[0].boss = true; fs[0].slow = 0; fs[0].slowT = 0;`, wait: 1, expect: { strikes: 1 }, post: `const e = fs[0]; e.boss = false; return (e._waVuln > g.time + 8 && e.slowT > 8 && Math.abs(e.slow - .25) < .01) || { slowT: e.slowT, slow: e.slow };` }] },
  'ARC-04-06': { spots: ring(13, 5), wait: 4.2, expect: { strikes: 192, struck: 12, cd: 60 }, shotAt: 1.6 },
  // ------------------------------------------------------------------------------------------------ archer, job 5
  'ARC-05-01': { spots: beyond(13, 6, 4), wait: 5.2, expect: { strikes: 120, struck: 12, cd: 30 }, shotAt: 1.6 },
  'ARC-05-02': { spots: cluster(8, 8, 5), wait: 8.6, expect: { strikes: 104, struck: 8, cd: 45 }, shotAt: 2.2, post: `const ev = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.hit), gr = fs.map((e, i) => ev.filter((v) => v.e === i && v.phase === 'ground').length), dir = ev.filter((v) => v.phase === 'direct'), byT = {}; for (const v of dir) byT[v.t.toFixed(2)] = (byT[v.t.toFixed(2)] || 0) + 1;
    const vol = Object.values(byT); return (gr.every((n) => n === 4) && vol.length === 12 && vol.every((n) => n === 6)) || { gr, vol };` },
};
