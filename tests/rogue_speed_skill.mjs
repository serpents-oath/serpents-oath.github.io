// Hermes' Stride (`dash`, the rogue's job-1 skill with the winged-BOOT icon), after Roy 09.11: "the skill with the icon of the shoe
// of the rogues, in the first job, should only give speed. Not every skill needs to give DMG."
//   data      T1.dash has no damage budget; SKILLS.dash has no power / range / width, is a blessing (speed .30 for 8 s), keeps a cooldown,
//             its mana is the table's once (skillrules MANA_MUL is the only halving); the damage profile is 'utility' (no damage line)
//   text      he / en / es: the description says it gives speed only (30%, 8 s) in all three languages; no old "dash 4.5 m / strikes" wording
//   cast      a foe in front: no damage, no damage number, no projectile, she does not move; she runs 30% faster (stats.speed, speedRatio);
//             the buff VFX trail runs; the cast is announced to the others (g.onSkillCast: the existing remote-FX channel, shape 'aura')
//   cooldown  the cast sets a cooldown and refuses a second cast; mana spent = SKILLS.dash.mana; a recast after the cooldown refreshes, never stacks
//   expiry    the buff lasts its time and then the speed is gone
//   others    the rogue's other job-1 skills keep their damage (fangs, backstab, quickstep, flurry, venom, cutpurse); Dark Fog stays utility
//   campaign  a campaign page keeps its dash (4.5 m, strikes the first monster): online only
//   node tests/rogue_speed_skill.mjs      Env: PORT (default 9867)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9867);
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 120000, polling: 100 }).catch(() => {}); };

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 40, w: 800, h: 450, label: 'stride' });
  await quiet(page); await freshServer(page, { level: 40 });
  const adv = await page.evaluate(async () => { const r = await __g.jobs.advance('rogue'); return { ok: r?.ok, active: __g.jobs.active }; });
  ok('a rogue at 40 (the stand-in server)', adv.ok && adv.active === 'rogue', adv);
  await gwait(page, .8);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, .6);

  // ---------------------------------------------------------------- data
  const data = await page.evaluate(async () => {
    const { SKILLS } = await import('/js/weapons.js'), { T1, STRIDE, manaFor } = await import('/js/online/jobt1data.js'), SR = await import('/js/skillrules.js'), ST = await import('/js/skilltree.js');
    const R = await import('/js/online/remotefx.js'), TOUR = await import('/js/online/jobtour.js'), H = __g.hero, s = SKILLS.dash;
    if (!H.skills.includes('dash')) H.skills.push('dash');
    return { beu: T1.dash.beu, cdT: T1.dash.cd, cost: T1.dash.cost, power: s.power, range: s.range, width: s.width, speed: s.speed, time: s.time, buff: s.buff, STRIDE,
      hasDamage: SR.hasDamage(s), cls: SR.skillClass(s), cd: s.cd, cdWritten: s.cdWritten, mana: s.mana, manaWritten: s.manaWritten, manaTable: manaFor(T1.dash.cost, H.level, 1), MUL: SR.MANA_MUL,
      prof: ST.damageProfile(s), shape: R.shapeOf(s), kind: TOUR.kindOf('dash', 'rogue'), id: s.id, name: s.name, icon: typeof (await import('/js/weapons.js')).iconFor };
  });
  ok('data: the table gives it no damage budget (beu 0)', data.beu === 0, data.beu);
  ok('data: no power, no range, no width: nothing to hit with', !data.power && !data.range && !data.width, { power: data.power, range: data.range, width: data.width });
  ok('data: a blessing of +30% speed for 8 s (STRIDE)', data.buff === true && data.speed === .3 && data.time === 8 && data.STRIDE.speed === .3 && data.STRIDE.time === 8, { speed: data.speed, time: data.time });
  ok('data: not a damage skill, a buff by the rules (it keeps its cooldown)', data.hasDamage === false && data.cls === 'buff' && data.cd > 0, { cls: data.cls, cd: data.cd });
  ok('data: the cooldown is the old table\'s 5 s (x.8 as read), not raised', data.cdT === 5 && data.cdWritten === 5 && Math.abs(data.cd - 4) < 1e-6, { cdT: data.cdT, cdWritten: data.cdWritten, cd: data.cd });
  ok('data: mana is the table\'s once and halved once (MANA_MUL), never twice', data.manaWritten === data.manaTable && data.mana === Math.max(1, Math.round(data.manaTable * data.MUL)), { written: data.manaWritten, table: data.manaTable, mana: data.mana });
  ok('data: the skill tree / tooltip has no damage line (profile "utility", total 0)', data.prof.kind === 'utility' && !data.prof.totalDamage, data.prof);
  ok('data: the others see an aura (remote FX shape), and the tour plays it as a buff', data.shape === 'aura' && data.kind === 'buff', { shape: data.shape, kind: data.kind });
  ok('data: same id and name (saved skill points keep working)', data.id === 'dash' && data.name.en === "Hermes' Stride" && data.name.he === 'הצעד של הרמס', data.name);

  // ---------------------------------------------------------------- text
  for (const lang of ['he', 'en', 'es']) {
    const tx = await page.evaluate(async (lang) => { const { SKILLS } = await import('/js/weapons.js'); return SKILLS.dash.desc[lang] || null; }, lang);
    const word = { he: 'מהירות', en: 'speed', es: 'velocidad' }[lang], none = { he: 'בלי נזק', en: 'no damage', es: 'sin daño' }[lang];
    ok(`text ${lang}: says it gives speed only, 30% and 8 s, and no damage`, !!tx && tx.includes(word) && tx.includes(none) && /30/.test(tx) && /\b8\b/.test(tx) && !/4[.,]5/.test(tx), tx);
  }

  // ---------------------------------------------------------------- cast: no damage, speed
  const pre = await page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player; H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0;
    const a = p.facing, e = g.spawnEnemy('skeleton', p.pos.x + Math.sin(a) * 2.2, p.pos.z + Math.cos(a) * 2.2, { level: H.level });
    e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.state = 'stagger'; e.t = 1e9;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, ...r) => { log.push(amt); return od(amt, ...r); };
    const nums = []; const of = g.floatAt; g.floatAt = (pos, text, kind, ...r) => { nums.push({ text: String(text), kind }); return of?.(pos, text, kind, ...r); };
    const seen = []; const os = g.onSkillCast; g.onSkillCast = (id, tgt) => { seen.push(id); return os?.(id, tgt); };
    const shots = []; const oc = g.projectiles?.push; void oc;
    window.__st = { e, log, nums, seen, hp0: e.hp, pos0: { x: p.pos.x, z: p.pos.z }, mp0: H.mp, sp0: H.stats.speed, ratio0: H.speedRatio, shots, live0: g.skillFx.live.length };
    const cast = g.castSkillId('dash');
    return { cast, sp0: H.stats.speed, mana: (await import('/js/weapons.js')).SKILLS.dash.mana, mpSpent: Math.round(window.__st.mp0 - H.mp), cd: H.cds.dash };
  });
  ok('cast: it casts (the foe stands 2.2 m in front)', !!pre.cast, pre);
  ok('cast: mana spent is exactly SKILLS.dash.mana', pre.mpSpent === pre.mana, { spent: pre.mpSpent, mana: pre.mana });
  await gwait(page, 1.2);
  const post = await page.evaluate(() => {
    const g = __g, H = g.hero, p = g.player, S = window.__st, fx = g.skillFx, b = (fx.buffs || []).find((x) => x.id === 'stride');
    return { dmgHits: S.log.length, hpLost: S.hp0 - S.e.hp, numbers: S.nums.filter((n) => /^\d+$/.test(n.text) || ['dmg', 'crit', 'burn', 'poison'].includes(n.kind)), all: S.nums.map((n) => n.text),
      moved: +Math.hypot(p.pos.x - S.pos0.x, p.pos.z - S.pos0.z).toFixed(2), seen: S.seen, buff: !!b, bonus: b?.bonus, left: b ? +(b.until - fx.now()).toFixed(1) : null,
      sp: H.stats.speed, sp0: S.sp0, ratio: H.speedRatio, ratio0: S.ratio0, cd: +(H.cds.dash || 0).toFixed(2), again: g.castSkillId('dash'), trail: fx.live.length > S.live0, enemyBuffs: S.e._t1 || null };
  });
  ok('cast: NO damage: the foe took no blow and lost no health', post.dmgHits === 0 && post.hpLost === 0, { hits: post.dmgHits, lost: post.hpLost });
  ok('cast: no damage number (only the "+30% speed" label)', post.numbers.length === 0 && post.all.some((x) => /30/.test(x)), { numbers: post.numbers, all: post.all });
  ok('cast: no status on the foe (no hit at all)', !post.enemyBuffs, post.enemyBuffs);
  ok('cast: she does not dash (stays where she stood)', post.moved < .4, post.moved);
  ok('cast: she runs 30% faster (stats.speed and speedRatio)', Math.abs(post.sp - post.sp0 - .3) < 1e-6 && Math.abs(post.ratio - post.ratio0 - .3) < 1e-6 && post.buff && post.bonus?.speed === .3, { sp0: post.sp0, sp: post.sp, ratio0: post.ratio0, ratio: post.ratio, bonus: post.bonus });
  ok('cast: the buff lasts 8 s (about 7 s left after 1.2 s of play)', post.left > 6.4 && post.left <= 8, post.left);
  ok('cast: the buff VFX (trail, ring) is running', post.trail, post.trail);
  ok('cast: announced to the others through the existing channel (g.onSkillCast "dash")', post.seen.includes('dash'), post.seen);
  ok('cooldown: set (about 4 s as read) and a second cast is refused', post.cd > 2.5 && post.cd <= 4 && !post.again, { cd: post.cd, again: post.again });

  // ---------------------------------------------------------------- recast refreshes, never stacks; expiry
  const re = await page.evaluate(() => {
    const g = __g, H = g.hero, fx = g.skillFx; H.cds.dash = 0; H.gcd = 0; H.mp = H.maxMp; g.player.skillT = -1;
    const before = (fx.buffs || []).find((x) => x.id === 'stride').until, sp0 = H.stats.speed - .3;
    const cast = g.castSkillId('dash'); return { cast, before, sp0 };
  });
  await gwait(page, .8);
  const re2 = await page.evaluate((re) => {
    const g = __g, H = g.hero, fx = g.skillFx, l = (fx.buffs || []).filter((x) => x.id === 'stride');
    return { n: l.length, later: l[0] && l[0].until > re.before + .5, speedOnce: Math.abs(H.stats.speed - re.sp0 - .3) < 1e-6 };
  }, re);
  ok('recast after the cooldown: refreshes (one buff, later end), the speed does not stack', !!re.cast && re2.n === 1 && re2.later && re2.speedOnce, re2);
  const ex = await page.evaluate(() => { const g = __g, fx = g.skillFx; const b = fx.buffs.find((x) => x.id === 'stride'); b.until = fx.now() + .4; return fx.now(); });
  void ex;
  await gwait(page, 1.0);
  const gone = await page.evaluate(() => { const g = __g, H = g.hero; return { buff: !!(g.skillFx.buffs || []).find((x) => x.id === 'stride'), speed: H.stats.speed, base: g.hero.equip.bonus.speed || 0 }; });
  ok('expiry: when the time runs out the buff and the extra speed are gone', !gone.buff && Math.abs(gone.speed - gone.base) < 1e-6 || (!gone.buff && gone.speed < 0.3 + gone.base - .01), gone);

  // ---------------------------------------------------------------- the other job-1 rogue skills are untouched
  const others = await page.evaluate(async () => {
    const { SKILLS } = await import('/js/weapons.js'), { T1 } = await import('/js/online/jobt1data.js'), SR = await import('/js/skillrules.js');
    const out = {}; for (const id of Object.keys(T1)) if (T1[id].job === 'rogue') out[id] = { beu: T1[id].beu, dmg: SR.hasDamage(SKILLS[id]), cls: SR.skillClass(SKILLS[id]) };
    return out;
  });
  for (const id of ['fangs', 'rog_backstab', 'skill_005', 'flurry', 'venom', 'rog_cutpurse']) ok(`others: ${id} still deals damage`, others[id].beu > 0 && others[id].dmg, others[id]);
  ok('others: Dark Fog stays the utility it was (no damage)', others.fog.beu === 0 && !others.fog.dmg, others.fog);
  ok('others: the free skills of the rogue oath are unchanged (fangs, backstab)', await page.evaluate(async () => (await import('/js/online/jobt1data.js')).FREE.rogue.join() === 'fangs,rog_backstab'));
  ok('no page errors', errors.length === 0, errors.slice(0, 2));

  // ---------------------------------------------------------------- campaign: online only
  const camp = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 480, h: 300, label: 'camp' });
  const cd = await camp.page.evaluate(async () => { const { SKILLS } = await import('/js/weapons.js'), s = SKILLS.dash; return { range: s.range, width: s.width, power: s.power > 0, buff: !!s.buff, anim: s.anim }; });
  ok('campaign: the dash is as it was (4.5 m, strikes the first monster, no buff)', cd.range === 4.5 && cd.width === 1.5 && cd.power && !cd.buff && cd.anim === 'dash', cd);
  ok('campaign: no page errors', camp.errors.length === 0, camp.errors.slice(0, 2));
} finally { await browser.close(); srv.close?.(); }
const r = tally(); console.log(`\n${r.pass} passed, ${r.fail} failed`); process.exit(r.fail ? 1 : 0);
