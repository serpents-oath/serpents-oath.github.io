// ROGUE REWORK (Roy 26.11): one case a skill for tests/skills_rog.mjs, in tests/skills_wa_cases.mjs's way. spots: where the pinned
// foes stand ([angle off her facing, metres]); wait: game seconds until it is judged; expect: strikes (blows landed), struck (foes),
// per (blows per foe), crit 'all' | 'none', cd (seconds on the skill after the cast: a blessing's is the table's x.8, skillrules.js), moved (her own metres); pre / post: page code
// (g, B, fs, P, out) -> true or what is wrong; more: further cases of the same skill. A passive has only post (g, B, fs, id).
const line = (n, d0, step, a = 0) => Array.from({ length: n }, (_, i) => [a, +(d0 + i * step).toFixed(2)]);
const ring = (n, d, a0 = 0) => Array.from({ length: n }, (_, i) => [+(a0 + i * 2 * Math.PI / n).toFixed(3), d]);
const fan = (n, d, span) => Array.from({ length: n }, (_, i) => [+((i - (n - 1) / 2) * span / Math.max(1, n - 1)).toFixed(3), d]);
const far = [[0, 40]];
const cluster = (n, d, r) => Array.from({ length: n }, (_, i) => { if (!i) return [0, d]; const a = i * 2 * Math.PI / (n - 1), q = r * (.45 + .5 * (i % 3) / 2), x = q * Math.sin(a), z = d + q * Math.cos(a); return [+Math.atan2(x, z).toFixed(3), +Math.hypot(x, z).toFixed(2)]; });
const waitG = (s) => `await new Promise((r) => { const t0 = g.time, iv = setInterval(() => { if (g.time >= t0 + ${s}) { clearInterval(iv); r(); } }, 40); });`;
// a blessing of the skill that holds about `dur` s more and changes stat by about `add`
const buff = (stat, add, dur) => `const H = g.hero, b = (g.skillFx.buffs || []).find((x) => x.skill === P.id && x.until > g.skillFx.now()), left = b ? b.until - g.skillFx.now() : 0, v = b?.bonus?.${stat} || 0;
  return (b && Math.abs(left - ${dur}) < 2.5 && Math.abs(v - ${add}) < ${add} * .08 + .001) || { left, v, b: b?.id };`;
// the multiplier her blows on e take now (g.items.pre, the wrapper's scratch read at once), with and without a crit
const MUL = `const mul = (e, crit = false) => g.items.pre(e, { crit, skill: true }).mul;`;
const left = (k) => `(g.sv4rog.${k} ? (typeof g.sv4rog.${k} === 'number' ? g.sv4rog.${k} : g.sv4rog.${k}.until) - g.skillFx.now() : 0)`;
const lead = 1.0; // (the window of game time a case's wait runs past its cast before it is judged)

export const CASES = {
  // ------------------------------------------------------------------------------------------------ job 1
  'ROG-01-01': { spots: [[0, 1.6], [.3, 1.8], [-.3, 2.2]], expect: { strikes: 4, struck: 2, per: [2, 2, 0], crit: 'none' }, shotAt: .2 },
  'ROG-01-02': { spots: cluster(5, 4, 1.4), wait: 4, expect: { strikes: 16, struck: 4, crit: 'none' }, shotAt: 1,
    post: `const ph = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.phase === 'tick').length; return ph === 16 || { ph };` },
  'ROG-01-03': { spots: [[0, 1.8]], pre: `g.godmode = false; g.player.hp = g.hero.maxHp * .5; window.__hp0 = g.player.hp;`, wait: 1,
    expect: { strikes: 1, struck: 1 }, post: `const p = g.player, H = g.hero, d = p.hp - window.__hp0; g.godmode = true; p.hp = H.maxHp; return (d > 0 && d <= H.maxHp * .08 + H.maxHp * .01) || { d, max: H.maxHp * .08 };` },
  'ROG-01-04': { spots: far, wait: 1, expect: { strikes: 0, cd: 24 }, post: buff('speed', .2, 12) },
  'ROG-01-05': { spots: [[0, 1.8]], wait: 1, expect: { strikes: 1 },
    post: `const e = fs[0], a = g.jobs.evade(e.pos, { src: e }), b = g.jobs.evade(e.pos, { src: e }); return (/Feint/.test(a || '') && !/Feint/.test(b || '')) || { a, b };` },
  'ROG-01-06': { spots: [[0, 4]], wait: 1, expect: { strikes: 0, cd: 10 },
    post: `${MUL} const R = g.sv4rog, m = R.mark, e = fs[0]; if (!m || m.e !== e) return { mark: !!m }; const on = mul(e); R.mark = null; const off = mul(e); R.mark = m;
      const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'mark').length, l = ${left('mark')};
      return (Math.abs(on / off - 1.3) < .01 && n === 1 && Math.abs(l - 9.25) < .6) || { on, off, n, l };` },
  'ROG-01-08': { spots: fan(4, 2.5, .6), wait: 1.6, expect: { strikes: 9, struck: 3 }, shotAt: .45 },
  // ------------------------------------------------------------------------------------------------ job 2
  'ROG-02-01': { spots: [[0, 3]], wait: 1, expect: { strikes: 0, cd: 45 }, shotAt: .8,
    post: `const e = fs[0], a = g.jobs.evade(e.pos, { src: e }), l = ${left('veil')}; return (/Smoke/.test(a || '') && Math.abs(l - 9.3) < .6) || { a, l };` },
  'ROG-02-02': { spots: [[0, 1.8]], wait: 1.4, expect: { strikes: 3, per: [3], crit: 'all' }, shotAt: .4 },
  'ROG-02-03': { spots: [[0, 3]], wait: 1, expect: { strikes: 0, cd: 40 },
    post: `const R = g.sv4rog, n0 = R.stats.poisons, l = ${left('viper')}; g.items.post(fs[0], 100, { skill: true }); const n1 = R.stats.poisons; ${waitG(2.2)}
      const ticks = fs[0].__log.filter((x) => x.dot).length + B.ev.filter((v) => v.type === 'dotTick' && v.e === 0).length;
      return (n1 === n0 + 1 && Math.abs(l - 29.3) < .6 && ticks >= 1) || { n0, n1, l, ticks };` },
  'ROG-02-04': { spots: far, wait: 1.2, expect: { strikes: 0, cd: 4 }, post: `return out.moved > 3 || { moved: out.moved };` },
  'ROG-02-05': { spots: far, wait: 1, expect: { strikes: 0, cd: 40 },
    post: `const p = g.player, l = ${left('unseen')}; let op = null; p.rig.root.traverse((o) => { if (op == null && o.isMesh && o.material?.userData?.rogUnseen) op = o.material.opacity; });
      return (p._rogUnseen === true && Math.abs(op - .7) < .001 && Math.abs(l - 14.3) < .6) || { u: p._rogUnseen, op, l };` },
  'ROG-02-07': { spots: [[0, 12], [0, 19.5]], wait: 1.8, expect: { strikes: 1, per: [1, 0] }, shotAt: .45 },
  'ROG-02-08': { spots: ring(9, 4, .2), wait: 2.6, expect: { strikes: 8, struck: 8, cd: 90 }, shotAt: .9,
    post: `const p = g.player; return (p.rig.root.visible === true && !p.dead) || { visible: p.rig.root.visible };` },
  // ------------------------------------------------------------------------------------------------ job 3
  'ROG-03-01': { spots: fan(4, 1.8, .5), wait: 1.8, expect: { strikes: 15, struck: 3, crit: 'none' }, shotAt: .5 },
  'ROG-03-02': { spots: far, wait: 1, expect: { strikes: 0, cd: 48 }, post: buff('speed', .25, 20) },
  'ROG-03-04': { spots: ring(7, 5, .2), wait: 1, expect: { strikes: 0, cd: 30 }, shotAt: .8,
    post: `${MUL} const p = g.player, n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'flank').length, e = fs.find((x) => x._rogFlank); if (!e) return { n, none: true };
      const F = e._rogFlank, a0 = F.a, toHer = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
      F.a = toHer; const cOn = g.items.critAdd(e), mOn = mul(e, true), mOnN = mul(e, false); F.a = toHer + Math.PI; const cOff = g.items.critAdd(e), mOff = mul(e, true); F.a = a0;
      return (n === 6 && cOn - cOff >= 5 && Math.abs(mOn / mOff - 1.25) < .01 && Math.abs(mOnN / mOff - 1) < .01) || { n, cOn, cOff, mOn, mOff, mOnN };` },
  'ROG-03-05': { spots: [[0, 3]], wait: 1, expect: { strikes: 0, cd: 180 },
    post: `const e = fs[0]; e.__log.length = 0; g.items.post(e, 1000, { skill: true }); ${waitG(.5)} const echo = e.__log.filter((x) => Math.abs(x.a - 600) < 1).length, l = ${left('echo')};
      return (echo === 1 && Math.abs(l - 118.7) < 1) || { echo, log: e.__log.map((x) => x.a), l };` },
  'ROG-03-06': { spots: fan(7, 2.5, 1.2), wait: 1.2, expect: { strikes: 6, struck: 6 }, shotAt: .25 },
  'ROG-03-07': { spots: ring(4, 3, .3), wait: 2.6, expect: { strikes: 24, struck: 4, per: [6, 6, 6, 6] }, shotAt: .7 },
  'ROG-03-08': { spots: [[0, 3], [.6, 4]], wait: 4.5, expect: { cd: 180 }, shotAt: 2.5,
    post: `const R = g.sv4rog, S = R.shades; if (!S) return { no: 'shades' }; const sm = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.hit && v.phase === 'summon').length, n = S.S.length; S.stop();
      return (n === 7 && sm >= 7 && sm <= 7 * 5) || { n, sm };` },
  // ------------------------------------------------------------------------------------------------ job 4
  'ROG-04-01': { spots: far, wait: 1, expect: { strikes: 0, cd: 90 },
    post: `const H = g.hero, p = g.player, l = ${left('chronos')}; H.cds['SKL-083'] = 0; H.gcd = 0; p.skillT = -1; H.mp = H.maxMp; const did = g.castSkillId('SKL-083'); ${waitG(.6)} const cd = H.cds['SKL-083'];
      return (did && Math.abs(l - 19.3) < .6 && Math.abs(cd - 11.4) < .3) || { did, l, cd };` },
  'ROG-04-03': { spots: [[0, 4]], wait: 1.6, expect: { strikes: 1, crit: 'all' }, shotAt: .45,
    post: `const p = g.player; return (p.rig.root.visible === true) || { visible: p.rig.root.visible };` },
  'ROG-04-04': { spots: [[0, 4], [.8, 6]], wait: 2.6, expect: { strikes: 30, per: [30, 0] }, shotAt: 1 },
  'ROG-04-05': { spots: ring(5, 3, .3), wait: 2.2, expect: { strikes: 30, struck: 5, per: [6, 6, 6, 6, 6] }, shotAt: .6 },
  'ROG-04-06': { spots: [[0, 3]], wait: 1.5, expect: { strikes: 0, cd: 240 }, shotAt: 1.2,
    post: `${MUL} const R = g.sv4rog, e = fs[0], p = g.player; if (!R.dome) return { no: 'dome' }; const on = mul(e), d = R.dome; R.rng = () => .5; const a = g.jobs.evade(e.pos, { src: e }); R.rng = () => .05; const b = g.jobs.evade(e.pos, { src: e });
      const x0 = p.pos.x; p.pos.x += 20; const out = g.jobs.evade(e.pos, { src: e }), off = mul(e); p.pos.x = x0; R.rng = null; const l = ${left('dome')};
      return (Math.abs(on / off - 2.5) < .01 && /dome/.test(a || '') && !/dome/.test(b || '') && !/dome/.test(out || '') && Math.abs(l - 14) < .7) || { on, off, a, b, out, l };` },
  // ------------------------------------------------------------------------------------------------ job 5
  'ROG-05-02': { spots: ring(4, 8, .3), wait: 21, expect: { strikes: 32, struck: 4, per: [8, 8, 8, 8], cd: 600 }, shotAt: 3.2,
    post: `const R = g.sv4rog; return (!R.inferno) || { still: true };`,
    more: [{ label: 'her blows x2, her steps are jumps', spots: [[0, 6], [Math.PI, 3]], wait: 1,
      post: `${MUL} const R = g.sv4rog, p = g.player, e = fs[0]; if (!R.inferno) return { no: 'inferno' }; const on = mul(e); const I = R.inferno; R.inferno = null; const off = mul(e); R.inferno = I;
        const x0 = p.pos.x, z0 = p.pos.z, aim = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z), j = R.leapToward(aim, I.tele), d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z), past = Math.hypot(p.pos.x - x0, p.pos.z - z0) > Math.hypot(e.pos.x - x0, e.pos.z - z0);
        const x1 = p.pos.x, none = R.leapToward(aim + Math.PI / 2, I.tele), stay = p.pos.x === x1; R.endAll();
        return (Math.abs(on / off - 2) < .01 && j && past && d < 2.5 && !none && stay) || { on, off, j, d, past, none, stay };` }] },
  // ------------------------------------------------------------------------------------------------ the passives
  'ROG-01-07': { post: `const H = g.hero, W = g.sv4wa, R = g.sv4rog, sp = () => { R.passives(); const b = (g.skillFx.buffs || []).find((x) => x.id === 'rog:passive'); return b?.bonus?.speed || 0; };
    W.st.at[id] = H.level - 10; const ten = sp(); W.st.at[id] = H.level; const none = sp(); W.st.at[id] = H.level - 1; const one = sp(); H.skills = H.skills.filter((x) => x !== id); const off = sp(); H.skills.push(id); sp();
    return (Math.abs(ten - .01) < 1e-9 && none === 0 && Math.abs(one - .001) < 1e-9 && off === 0) || { ten, none, one, off };` },
  'ROG-02-06': { post: `const H = g.hero, pick = (n, k, L) => { const c0 = H.count('drachma'); for (let i = 0; i < k; i++) g.onLoot('drachma', n, L); return H.count('drachma') - c0; };
    const on = pick(100, 4, {}), small = pick(5, 20, {}), thrown = pick(100, 4, { tossed: true });
    H.skills = H.skills.filter((x) => x !== id); const off = pick(100, 4, {}), small0 = pick(5, 20, {}), thrown0 = pick(100, 4, { tossed: true }); H.skills.push(id);
    return (Math.abs(on / off - 1.3) < .011 && small > small0 && small / small0 <= 1.31 && thrown === thrown0) || { on, off, small, small0, thrown, thrown0 };` },
  'ROG-03-03': { post: `const R = g.sv4rog, p = g.player, drops = []; const d0 = g.dropLoot; g.dropLoot = (...a) => { drops.push(a[0]); }; /* (the kill's own loot too: the steal is counted by R.stats.stolen) */
    const kill = () => { const e = g.spawnEnemy('skeleton', p.pos.x + 30, p.pos.z + 30, { level: g.hero.level }); e.hp = 0; e.dead = true; const n = R.stats.stolen; try { g.onEnemyKilled(e); } catch (err) { return 'err ' + err.message; } return R.stats.stolen - n; };
    R.rng = () => 0; const yes = kill(); R.rng = () => .5; const no = kill(); R.rng = () => .0099; const edge = kill(); R.rng = null; g.dropLoot = d0;
    return (yes === 1 && no === 0 && edge === 1) || { yes, no, edge, drops };` },
  'ROG-04-02': { post: `const H = g.hero; return (H.skills.includes(id) && !H.slots.includes(id)) || { owns: H.skills.includes(id) }; /* (its rule is the server's: tests/skills_rog_sql.mjs) */` },
  'ROG-05-01': { post: `${MUL} const R = g.sv4rog, p = g.player, H = g.hero, fx = g.skillFx;
    ${waitG(.6)} R.cheat.readyAt = 0; p.hp = 0; const rose = fx.cheatDeath(); const alive1 = !p.dead && p.hp > 0, buffOn = R.cheatBuff > fx.now(), mOn = mul(fs[0]), cb = R.cheatBuff; R.cheatBuff = 0; const m = mOn / mul(fs[0]); R.cheatBuff = cb;
    ${waitG(.8)} const again = R.cheat.readyAt > Date.now() + 3500e3; p.hp = 0; const twice = fx.cheatDeath();
    // another tab rose within the hour: the page rises at once (readyAt reset here), the server refuses, she falls after all
    R.cheat.readyAt = 0; p.dead = false; p.hp = 0; const rose2 = fx.cheatDeath(); ${waitG(.8)} const fell = p.dead === true && !(R.cheatBuff > fx.now());
    p.dead = false; p.hp = H.maxHp; if ('hp' in H) H.hp = H.maxHp; R.endAll();
    return (rose && alive1 && buffOn && Math.abs(m - 2) < .01 && again && !twice && rose2 && fell) || { rose, alive1, buffOn, m, again, twice, rose2, fell, ra: R.cheat.readyAt - Date.now() };` },
};
void line; void lead;
