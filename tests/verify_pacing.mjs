import { open, sleep } from '/home/claude/r23/tests/story/lib.mjs';
import { monsterStats } from '../js/pacing.js';
// round 30: PORT=<port your worktree is served on> node tests/verify_pacing.mjs (levels to 300, monsters +10%)
const { browser, page, errors } = await open('play=1&nohow=1&nosave=1&lvl=20&god=1&stage=0', { port: +(process.env.PORT || 8802) });
const out = await page.evaluate(async () => {
  const g = __g, p = g.player, r = [];
  const sp = (type, lvl, o = {}) => { const e = g.spawnEnemy(type, p.pos.x + 30, p.pos.z + 30, { level: lvl, night: false, spawnFx: false, ...o }); return e; };
  const kills0 = g.hero.kills; g.hero.kills = 0;
  for (const [type, lvl, o] of [['skeleton', 1], ['skeleton', 10], ['skeleton', 20], ['skeleton', 50], ['cyclops', 10, { elite: true }], ['skeleton', 30, { night: true }], ['kampe', 8, { story: true, boss: true }], ['hadesLord', 9, { story: true }], ['giant_knight', 70, {}], ['skeleton', 150], ['skeleton', 300], ['skeleton', 400], ['cyclops', 200, { elite: true }]]) {
    try { const e = sp(type, lvl, o); r.push({ type, lvl, o: JSON.stringify(o), hp: e.maxHp, dmg: Math.round(e._dmg), dmgNow: Math.round(e.dmg), exp: e.exp, heroL: g.hero.level }); e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); } catch (er) { r.push({ type, err: String(er).slice(0, 120) }); }
  }
  g.hero.level = 10; const e = sp('skeleton', 20); r.push({ note: 'hero L10 vs mon L20', dmgNow: Math.round(e.dmg), base: Math.round(e._dmg), x: (e.dmg / e._dmg).toFixed(2) });
  r.push({ max: (await import('/js/rpg.js')).MAX_LEVEL, ml: (await import('/js/rpg.js')).monsterLevel(0, 0, 5), ml100: (await import('/js/rpg.js')).monsterLevel(0, 0, 6, true), expFor: await (async () => { const P = await import('/js/pacing.js'); return [1, 10, 50, 100, 101, 150, 299, 300].map((l) => P.expFor(l)); })(), heroLvl: g.hero.level, expNext: g.hero.expNext });
  return r;
});
for (const x of out) console.log(JSON.stringify(x));
const T = { skeleton: { hp: 40, dmg: 11 } };
for (const l of [1, 10, 20, 50, 150, 300]) { const m = monsterStats(T.skeleton, l); console.log('sim skeleton', l, Math.round(m.hp), Math.round(m.dmg)); }
console.log('errors', errors.length);
await browser.close();
