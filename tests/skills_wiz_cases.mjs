// WIZARD REWORK (Roy 27.11): one case a skill for tests/skills_wiz.mjs, in tests/skills_rog_cases.mjs's way. spots: where the
// pinned foes stand ([angle off her facing, metres]); wait: game seconds until it is judged; expect: strikes (blows landed),
// struck (foes), per (blows per foe), crit 'all' | 'none', cd (seconds on the skill after the cast), moved (her own metres);
// pre / post: page code (g, B, fs, P, out) -> true or what is wrong; more: further cases of the same skill. A passive has only
// post (g, B, fs, id). Every count is the spec's (js/skillsv4/wiz/wiz_data.js).
const line = (n, d0, step, a = 0) => Array.from({ length: n }, (_, i) => [a, +(d0 + i * step).toFixed(2)]);
const cluster = (n, d, r) => Array.from({ length: n }, (_, i) => { if (!i) return [0, d]; const a = i * 2 * Math.PI / (n - 1), q = r * (.45 + .5 * (i % 3) / 2), x = q * Math.sin(a), z = d + q * Math.cos(a); return [+Math.atan2(x, z).toFixed(3), +Math.hypot(x, z).toFixed(2)]; });
const far = [[0, 40]];
const waitG = (s) => `await new Promise((r) => { const t0 = g.time, iv = setInterval(() => { if (g.time >= t0 + ${s}) { clearInterval(iv); r(); } }, 40); });`;
const NOW = 'g.skillFx.now()';
// a timed state of g.sv4wiz that holds about `dur` s more
const until = (k, dur) => `const left = g.sv4wiz.${k} - ${NOW}; return Math.abs(left - ${dur}) < 2.5 || { ${k}: left };`;
// a companion of hers, called first (its cast run to the end, the bar cleared again)
const summon = (id) => `g.castSkillId('${id}'); ${waitG(1.6)} const H0 = g.hero; H0.cds = {}; H0.gcd = 0; H0.mp = H0.maxMp; g.player.skillT = -1;`;
// the levels since a passive was learnt, for the time of a check (she learnt them all at 250 just now)
const gainedAs = (n) => `const W = g.sv4wa, g0 = W.gained; W.gained = () => ${n}; g.sv4wiz.passives(); const b = (g.skillFx.buffs || []).find((x) => x.id === 'wiz:passive'); const bonus = { ...(b?.bonus || {}) }; W.gained = g0; g.sv4wiz.passives();`;
// a blow of a test cast on fs[0], its weight as the core saw it (the wrapper's multipliers in it)
const STRIKE = `const { Cast } = await import('/js/skillcore.js'), { ghost } = await import('/js/skillsv4/wa/prims.js');
  const beuOf = (id, el) => { const G = ghost(new Cast(g.skillCore, id, { pose: false })); G.hitsOn.clear(); B.ev.length = 0; g.skillCore.strike(G, fs[0], 1, { phase: 'hit', el }); const v = B.ev.find((v) => v.type === 'strike'); return v ? v.beu : null; };`;
// Spell Ascendant's charge spent on this cast: every blow x2 (the table's weight w), the charge gone
const empowered = (w) => ({ label: 'empowered (Spell Ascendant)', spots: cluster(12, 4, 2.5), wait: 2, pre: `g.sv4wiz.charge(30, true);`,
  post: `const ev = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.hit); return (g.sv4wiz.emp === 0 && ev.length > 0 && ev.every((v) => Math.abs(v.beu - ${w * 2}) < .001)) || { emp: g.sv4wiz.emp, beu: ev.map((v) => v.beu).slice(0, 4) };` });
const normal = (id) => ({ label: 'her normal attack', spots: [[0, 5]], wait: 1.2,
  post: `const R = g.sv4wiz, n0 = R.stats.basics, b = R.basicId(); const ok1 = g.playerHit(g.player, 0, null); return (b === '${id}' && ok1 === true && R.stats.basics === n0 + 1) || { b, ok1, n: R.stats.basics - n0 };` });

export const CASES = {
  // ------------------------------------------------------------------------------------------------ shared, job 1
  'WIZ-S-01-01': { spots: [[0, 5]], expect: { strikes: 1, struck: 1 }, shotAt: .3 },
  'WIZ-S-01-02': { spots: cluster(5, 5, 1.6), wait: 2, expect: { strikes: 3, struck: 3 }, shotAt: .5 },
  'WIZ-S-01-04': { spots: [[0, 3]], wait: 3, expect: { cd: 30 }, shotAt: 1,
    post: `const P2 = g.sv4wiz.pets.owl; return (P2 && !P2.st.dead && out.strikes >= 1) || { owl: !!P2, strikes: out.strikes };` },
  'WIZ-S-01-05': { spots: line(5, 3, 1.6), wait: 1.5, expect: { strikes: 3, struck: 3, per: [1, 1, 1, 0, 0] }, shotAt: .3 },
  'WIZ-S-01-06': { spots: [[0, 9]], wait: 1, expect: { strikes: 0, cd: 20 }, shotAt: .8,
    post: `const R = g.sv4wiz, z = R.slows[R.slows.length - 1], sl = B.ev.filter((v) => v.id === P.id && v.type === 'cc').length; return (z && Math.abs(z.until - ${NOW} - 5) < 1.5 && sl > 0) || { z, sl };` },
  'WIZ-S-01-07': { spots: far, wait: 1, expect: { strikes: 0, cd: 90 }, post: until('shield', 59) },
  'WIZ-S-01-08': { spots: far, wait: 1, expect: { strikes: 0, cd: 30 }, post: until('emp', 29) },
  // ------------------------------------------------------------------------------------------------ damage
  'WIZ-D-02-01': { spots: [[0, 6]], expect: { strikes: 1, struck: 1 }, shotAt: .3 },
  'WIZ-D-02-02': { spots: cluster(12, 4, 2.5), wait: 1.5, expect: { strikes: 8, struck: 4 }, shotAt: .4 },
  'WIZ-D-02-03': { spots: far, wait: 1, expect: { strikes: 0, cd: 45 }, post: until('emp', 29) },
  'WIZ-D-02-04': { spots: far, wait: 1, expect: { strikes: 0, moved: 6, cd: 4 } },
  'WIZ-D-02-05': { spots: cluster(12, 4, 2.5), wait: 2, expect: { strikes: 12, struck: 4 }, shotAt: .6, more: [empowered(.85)] },
  'WIZ-D-02-08': { spots: cluster(12, 4, 2.5), wait: 3.5, expect: { strikes: 80, struck: 10, cd: 30 }, shotAt: 1.2 },
  'WIZ-D-03-02': { spots: cluster(8, 4, 2), wait: 1, expect: { strikes: 0, cd: 25 }, shotAt: .6,
    post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc').length; return n === 6 || { n };` },
  'WIZ-D-03-03': { spots: cluster(10, 3, 2.2), wait: 2, expect: { strikes: 24, struck: 8 }, shotAt: .6 },
  'WIZ-D-03-04': { spots: [[0, 2.5], [.3, 4], [Math.PI, 3]], wait: 1, expect: { strikes: 0, cd: 15 }, shotAt: .4,
    post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc').length; return n === 2 || { n };` },
  'WIZ-D-03-05': { spots: [[0, 3], [1, 3]], wait: 3.5, expect: { cd: 45 }, shotAt: 1.4,
    post: `const P2 = g.sv4wiz.pets.fire; return (P2 && !P2.dragon && !P2.st.dead && out.strikes >= 2) || { fire: !!P2, strikes: out.strikes };` },
  'WIZ-D-03-06': { spots: far, wait: 1, pre: summon('SKL-289'), expect: { strikes: 0, cd: 60 }, post: until('sunfire', 29),
    more: [{ label: 'no phoenix: refused', spots: far, wait: .6, expect: { strikes: 0 }, post: `return (g.sv4wiz.sunfire === 0 && !(g.hero.cds[P.id] > 0)) || { sunfire: g.sv4wiz.sunfire, cd: g.hero.cds[P.id] };` }] },
  'WIZ-D-03-08': { spots: cluster(12, 3, 2.5), wait: 3.5, pre: summon('SKL-289'), expect: { strikes: 120, struck: 10, cd: .8 }, shotAt: 1.2,
    post: `const c = B.ev.filter((v) => v.id === P.id && v.type === 'strike' && v.hit).length, k = fs.reduce((n, e) => n + e.__log.filter((l) => l.crit).length, 0), R = g.sv4wiz; return (k >= 120 && R.apo && R.apo.n === 1) || { c, k, apo: R.apo };` },
  'WIZ-D-04-02': { spots: far, wait: 1, expect: { strikes: 0, cd: 60 }, shotAt: .8,
    post: `const R = g.sv4wiz, s = g.player.rig.root.scale.x, on = !!R.stone; R.sanctEnd(); const s2 = g.player.rig.root.scale.x; return (on && Math.abs(s - 1.3) < .01 && Math.abs(s2 - 1) < .01) || { on, s, s2 };` },
  'WIZ-D-04-03': { spots: cluster(10, 3, 2.2), wait: 2.5, expect: { strikes: 48, struck: 8 }, shotAt: 1 },
  'WIZ-D-04-04': { spots: cluster(6, 4, 1.2), wait: 1.2, expect: { strikes: 4, struck: 4 }, shotAt: .3, more: [normal('SKL-296')] },
  'WIZ-D-04-05': { spots: cluster(12, 8, 6), wait: 1.2, expect: { strikes: 0, cd: 60 }, shotAt: .7,
    post: `const n = B.ev.filter((v) => v.id === P.id && v.type === 'cc' && v.k === 'petrify').length; return n === 12 || { n };` },
  'WIZ-D-04-06': { spots: cluster(6, 6, 3), wait: 1.6, expect: { cd: 120 }, shotAt: 1.2,
    pre: `fs.forEach((e, i) => { e.__lv = e.level; e.level = i < 3 ? g.hero.level : g.hero.level + 10; e.__d0 = e.damage; e.__ex = 0; const d0 = e.damage; e.damage = (a, f, o = {}) => { if (a > e.hp) { e.__ex = a; return 0; } return d0(a, f, o); }; });`,
    post: `const ex = fs.map((e) => e.__ex > 0), st = out.per; fs.forEach((e) => { e.damage = e.__d0; e.level = e.__lv; });
      return (ex.slice(0, 3).every(Boolean) && !ex.slice(3).some(Boolean) && st.slice(3, 6).every((n) => n === 1)) || { ex, st };` },
  'WIZ-D-05-01': { spots: [[0, 4], [1, 4]], wait: 4, expect: { cd: 60 }, shotAt: 1.6,
    post: `const P2 = g.sv4wiz.pets.fire; return (P2 && P2.dragon && !P2.dark && ['green', 'yellow', 'red', 'blue'].includes(P2.colorKey) && out.strikes >= 1) || { fire: P2 && { d: P2.dragon, k: P2.colorKey }, strikes: out.strikes };` },
  'WIZ-D-05-02': { spots: [[0, 4], [1, 4]], wait: 4, expect: { cd: 60 }, shotAt: 1.6,
    post: `const P2 = g.sv4wiz.pets.fire; return (P2 && P2.dragon && P2.dark && P2.mul === 2.5 && out.strikes >= 1) || { fire: P2 && { d: P2.dragon, dark: P2.dark, mul: P2.mul }, strikes: out.strikes };` },
  // ------------------------------------------------------------------------------------------------ support
  'WIZ-H-02-01': { spots: far, wait: .8, expect: { strikes: 0, cd: 8 }, pre: `g.godmode = false; g.player.hp = g.hero.hp = g.hero.maxHp * .5; window.__hp0 = g.hero.hp;`,
    post: `const H = g.hero, d = H.hp - window.__hp0; g.godmode = true; H.hp = H.maxHp; return (d >= H.maxHp * .045 && d <= H.maxHp * .07) || { d: d / H.maxHp };` },
  'WIZ-H-02-02': { spots: line(6, 3, 1.6), wait: 1.6, expect: { strikes: 4, struck: 4, per: [1, 1, 1, 1, 0, 0] }, shotAt: .4 },
  'WIZ-H-02-03': { spots: [[0, 6]], wait: 1.2, expect: { strikes: 2, struck: 1 }, shotAt: .3 },
  'WIZ-H-02-04': { spots: far, wait: 1, expect: { strikes: 0, moved: 6, cd: 4 } },
  'WIZ-H-02-05': { spots: cluster(12, 4, 2.5), wait: 2, expect: { strikes: 15, struck: 5 }, shotAt: .7, more: [empowered(.8)] },
  'WIZ-H-02-06': { spots: far, wait: 1, expect: { strikes: 0, cd: 60 },
    post: `const b = (g.skillFx.buffs || []).find((x) => x.id === 'wiz:aegis'), left = b ? b.until - ${NOW} : 0; return (b && b.bonus.guard > 0 && Math.abs(left - 29) < 2.5) || { left, bonus: b?.bonus };` },
  'WIZ-H-02-07': { spots: far, wait: 1, expect: { strikes: 0, cd: 90 }, post: `const R = g.sv4wiz; if (R.econK !== .8) return { k: R.econK }; ${until('econ', 59)}` },
  'WIZ-H-02-08': { spots: far, wait: 1, expect: { strikes: 0, cd: 90 }, pre: `g.godmode = false; g.player.hp = g.hero.hp = g.hero.maxHp * .3;`,
    post: `const H = g.hero, k = H.hp / H.maxHp; g.godmode = true; H.hp = H.maxHp; return (k >= .89 && k <= .92) || { k };` },
  'WIZ-H-03-01': { spots: line(5, 3, 1.4), wait: 1.2, expect: { strikes: 3, struck: 3, per: [1, 1, 1, 0, 0] }, shotAt: .25, more: [normal('SKL-308')] },
  'WIZ-H-03-02': { spots: far, wait: 1, expect: { strikes: 0, cd: 300 }, shotAt: .8,
    post: `const R = g.sv4wiz, T = R.trees[R.trees.length - 1]; return (R.tree && T && Math.abs(T.until - ${NOW} - 299) < 2.5 && T.r === 6) || { tree: !!R.tree, T };` },
  'WIZ-H-03-03': { spots: far, wait: 1.2, expect: { strikes: 0, cd: 300 }, shotAt: 1,
    post: `const R = g.sv4wiz, G = R.gates[R.gates.length - 1]; return (G && Math.abs(G.until - ${NOW} - 119) < 2.5) || { gates: R.gates.length };` },
  'WIZ-H-03-04': { spots: far, wait: 1, expect: { strikes: 0, cd: 90 }, post: until('transpose', 29) },
  'WIZ-H-03-05': { spots: far, wait: 1, expect: { strikes: 0, cd: 60 }, post: until('burden', 29) },
  'WIZ-H-03-06': { spots: [[0, 3]], wait: 3.5, expect: { cd: 60 }, shotAt: 1.6,
    post: `const P2 = g.sv4wiz.pets.guardian; return (P2 && !P2.st.dead && out.strikes >= 1) || { g: !!P2, strikes: out.strikes };` },
  'WIZ-H-03-07': { spots: far, wait: 1, pre: summon('SKL-313'), expect: { strikes: 0, cd: 40 }, post: until('swift', 19),
    more: [{ label: 'no guardian: refused', spots: far, wait: .6, expect: { strikes: 0 }, post: `return (g.sv4wiz.swift === 0) || { swift: g.sv4wiz.swift };` }] },
  'WIZ-H-03-08': { spots: far, wait: 3, expect: { strikes: 0, cd: 120 }, shotAt: 1.6, pre: `g.godmode = false; g.player.hp = g.hero.hp = g.hero.maxHp * .4; window.__hp0 = g.hero.hp;`,
    post: `const H = g.hero, d = (H.hp - window.__hp0) / H.maxHp; g.godmode = true; H.hp = H.maxHp; return (d >= .15 && d <= .3) || { d };` },
  'WIZ-H-04-01': { spots: far, wait: 3, expect: { strikes: 0, cd: 60 }, shotAt: 1,
    pre: `const H = g.hero, s = (await import('/js/weapons.js')).SKILLS['SKL-316']; H.mp = (s.mana || 0) + H.maxMp * .2;`,
    post: `const H = g.hero, k = H.mp / H.maxMp; return (k >= .33) || { k };` },
  'WIZ-H-04-02': { spots: far, wait: 1, expect: { strikes: 0 },
    post: `const b = (g.skillFx.buffs || []).find((x) => x.id === 'wa:exp'), left = b ? b.until - ${NOW} : 0, R = g.sv4wiz; return (b && b.bonus.exp === 1 && Math.abs(left - 899) < 3 && R.longLeft('muses') > 3590 && g.hero.cds[P.id] > 3590) || { left, bonus: b?.bonus, wait: R.longLeft('muses'), cd: g.hero.cds[P.id] };`,
    more: [{ label: 'again within the hour: refused (the server\'s hour)', spots: far, wait: .6, expect: { strikes: 0 }, post: `const R = g.sv4wiz; return (R.longLeft('muses') > 3500 && g.hero.cds[P.id] > 3500) || { wait: R.longLeft('muses'), cd: g.hero.cds[P.id] };` }] },
  'WIZ-H-04-03': { spots: cluster(12, 3, 2.5), wait: 3.5, expect: { strikes: 80, struck: 10 }, shotAt: 1.2 },
  'WIZ-H-04-05': { spots: far, wait: .8, expect: { strikes: 0, cd: 30 }, pre: `g.player.slowT = 8; g.player.slow = .5;`, post: `return !(g.player.slowT > 0) || { slowT: g.player.slowT };` },
  'WIZ-H-04-06': { spots: cluster(12, 3, 2.5), wait: 7, expect: { strikes: 96, struck: 12, cd: 120 }, shotAt: 1.4,
    pre: `g.godmode = false; g.player.hp = g.hero.hp = g.hero.maxHp * .4; window.__hp0 = g.hero.hp;`,
    post: `const H = g.hero, d = (H.hp - window.__hp0) / H.maxHp; g.godmode = true; H.hp = H.maxHp; return (d >= .35) || { d };` },
  // (the 420 s wait is the server's, on its clock: a slow page with the draw on spends half a minute of it in the case, so > 300)
  'WIZ-H-05-02': { spots: cluster(6, 6, 3), wait: 4, expect: {}, shotAt: 1.6,
    pre: `fs.forEach((e) => { e.__d0 = e.damage; e.__ex = 0; const d0 = e.damage; e.damage = (a, f, o = {}) => { if (a > e.hp) { e.__ex = a; return 0; } return d0(a, f, o); }; });`,
    post: `const R = g.sv4wiz, ex = fs.filter((e) => e.__ex > 0).length; fs.forEach((e) => { e.damage = e.__d0; }); if (R.inc) { R.inc.st.life = 0; } return (ex === 6 && R.longLeft('eclipse') > 300) || { ex, inc: !!R.inc, wait: R.longLeft('eclipse') };`,
    more: [{ label: 'again within its 420 s: refused (the server\'s wait)', spots: far, wait: .6, expect: { strikes: 0 }, post: `const R = g.sv4wiz; return (!R.inc && R.longLeft('eclipse') > 300 && g.hero.cds[P.id] > 300) || { inc: !!R.inc, wait: R.longLeft('eclipse'), cd: g.hero.cds[P.id] };` }] },
  // ------------------------------------------------------------------------------------------------ the passives
  'WIZ-S-01-03': { post: `const { statLayerOf } = await import('/js/rpg.js'); ${gainedAs(10)} const v = (bonus.mp || 0) * (1 + (statLayerOf(g.hero).mp || 0)); return Math.abs(v - 500) < .5 || { v, bonus };` },
  'WIZ-D-02-06': { post: `${STRIKE} const W = g.sv4wa, g0 = W.gained; W.gained = () => 10; const a = beuOf('SKL-278', 'light'), b = beuOf('SKL-278', 'fire'); W.gained = g0; return (Math.abs(a - 1.1) < .001 && Math.abs(b - 1) < .001) || { light: a, fire: b };` },
  'WIZ-D-02-07': { post: `const H = g.hero, R = g.sv4wiz; H.cds['SKL-281'] = 5; H.cds['SKL-284'] = 30; R.cur = { id: 'SKL-281' }; g.items.post(fs[0], 10, { crit: true }); R.cur = { id: 'SKL-284' }; g.items.post(fs[0], 10, { crit: true }); R.cur = null;
      return (H.cds['SKL-281'] === 0 && H.cds['SKL-284'] === 30) || { a: H.cds['SKL-281'], ult: H.cds['SKL-284'] };` },
  'WIZ-D-03-01': { post: `${gainedAs(10)} return Math.abs((bonus.crit || 0) - .01) < 1e-6 || { bonus };` },
  'WIZ-D-03-07': { post: `${summon('SKL-289')} ${STRIKE} const n0 = g.sv4wiz.stats.burns; beuOf('SKL-278'); const n = g.sv4wiz.stats.burns - n0; return n === 1 || { n, fire: g.sv4wiz.fireAlive() };` },
  'WIZ-D-04-01': { post: `B.ready(); const fs2 = B.foes([[0, 3], [1.2, 3]]); ${summon('SKL-289')} B.ev.length = 0; ${waitG(3.5)} const pets = B.ev.filter((v) => v.type === 'strike' && v.phase === 'pet' && v.hit), two = new Set(pets.map((v) => v.e)).size; return two === 2 || { two, n: pets.length };` },
  'WIZ-H-04-04': { post: `g.sv4wiz.passives(); const b = (g.skillFx.buffs || []).find((x) => x.id === 'wiz:passive'); return (b && b.bonus.mpRegen > 0) || { bonus: b?.bonus };` },
  'WIZ-H-05-01': { post: `B.ready(); ${waitG(1)} const R = g.sv4wiz, T = R.pets.twins, W = R.pets.twinW; if (!T || !W) return { twins: !!T, white: !!W };
      g.godmode = false; const H = g.hero; g.player.hp = H.hp = H.maxHp * .5; const h0 = H.hp; B.foes([[0, 3]]); B.ev.length = 0; ${waitG(4.5)} const d = (H.hp - h0) / H.maxHp; g.godmode = true; H.hp = H.maxHp;
      const hits = B.ev.filter((v) => v.type === 'strike' && v.phase === 'pet' && v.hit).length; return (d >= .025 && hits >= 1) || { d, hits };` },
};
