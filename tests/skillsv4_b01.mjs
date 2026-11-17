// SKILLS V4 batch 1 (Roy 15.11): the warrior's jobs 1-3 (js/skillsv4/skills/b01.js) in a real browser (headless Chromium, the
// online dev start with ?skillsv4=1, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   cast     a warrior of job 3 at 160 learns all 16 and casts each at the dev start: damage of each attack (beu x tierK x
//            JOB_MUL x .8 x her unit, within the blow's spread), its hits, its effect (interrupt, a wide arc's foes and cap, guard,
//            attack speed on the move, the front's cut, the party buff, a stun, the aegises' charges, the echo, the spears' root,
//            the banner's area, the leap and its launch, the forge's healing, the ultimate's armour, shell and burst), mana, cd
//   lock     the locks: her own at job 3 none; job 1 'tier' for jobs 2-3; a wizard 'job'
//   draws    the GPU draws of the kit pieces at each skill's busiest moment (<= 3 a normal skill, <= 6 an ultimate's peak)
//   sheet    one contact sheet, each skill mid-cast, labelled (SHEET=<path>.jpg; default the scratchpad)
//   node tests/skillsv4_b01.mjs [cast|lock|draws|sheet ...]   Env: PORT (default 9841), PW_CORE, CHROMIUM, SHEET
import { writeFile } from 'node:fs/promises';
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { HOLD_FOE } from './skillsv4_bench.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9841);
const SHEET = process.env.SHEET || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/skillsv4_b01.jpg';
const B01 = ['SKL-002', 'SKL-004', 'SKL-005', 'SKL-007', 'SKL-008', 'SKL-011', 'SKL-013', 'SKL-014', 'SKL-017', 'SKL-018', 'SKL-019', 'SKL-020', 'SKL-021', 'SKL-022', 'SKL-023', 'SKL-024'];
// game seconds until g.time passes t0 + secs (rAF-precise; `stop` pauses the game there, for a picture or a count)
const gwait = (page, secs, stop = false) => page.evaluate(([secs, stop]) => new Promise((res) => { const g = __g, t0 = g.time, T = setTimeout(() => res(false), 240000); const f = () => { if (g.time >= t0 + secs) { if (stop) g.paused = true; clearTimeout(T); res(true); } else requestAnimationFrame(f); }; requestAnimationFrame(f); }), [secs, stop]);
const BENCH = `window.__B = (() => {
  const g = __g;
  ${HOLD_FOE}
  const clear = () => { for (const e of g.enemies) { try { e.dispose(); } catch { e.dead = true; e.rig?.root?.removeFromParent(); } } g.enemies.length = 0; }; // (dispose: its HP plate goes too)
  // (look: held by a long stun out of its spawn state, not the frozen stagger the numbers use, whose pose does not draw: for the pictures)
  const foe = (type = 'skeleton', dist = 4, side = 0) => { const p = g.player, a = p.facing + side;
    const e = g.spawnEnemy(type, p.pos.x + Math.sin(a) * dist, p.pos.z + Math.cos(a) * dist, { level: g.hero.level }); e.maxHp = e.hp = 1e9; e.keepOut = () => {}; e.petT = 0;
    holdFoe(e, !!window.__look); // (look: out of its spawn state first: tests/skillsv4_bench.mjs)
    e.facing = a + Math.PI; if (e.rig?.root) e.rig.root.rotation.y = e.facing;
    const log = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); return od(amt, from, op); }; e.__log = log;
    return e; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); };
  const cc = []; g.skillCore.on((ev) => { if (ev.type === 'cc') cc.push({ k: ev.k, id: ev.cast?.id }); });
  // a fresh start for one cast: no foes, cooldowns, full mana and health, no blessings, the debt / front / orbit changes gone
  const reset = () => { const H = g.hero, p = g.player; clear(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    g.skillCore.cancelAll('test'); if (g.skillFx) { g.skillFx.buffs = []; H.temp = null; } if (g.mageAllies?.S) g.mageAllies.S.shield = null; if (g.sv4Hurt) g.sv4Hurt.list.length = 0; cc.length = 0; };
  // the GPU draws of the kit's pieces now: every other thing in the scene hidden, the main view drawn twice (with and without them)
  const draws = () => {
    const R = g.R, sc = g.scene, gl = R.renderer.getContext(), fns = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'], orig = {}; let n = 0;
    for (const f of fns) if (gl[f]) { orig[f] = gl[f]; gl[f] = function (...a) { n++; return orig[f].apply(this, a); }; }
    const hidden = []; for (const o of sc.children) if (o.visible && !o.userData?.skillKit && o.name !== 'fxrunEnd') { o.visible = false; hidden.push(o); }
    const kit = sc.children.filter((o) => o.userData?.skillKit && o.visible);
    const count = () => { n = 0; R.render(sc); return n; };
    const all = count(); for (const o of kit) o.visible = false; const base = count(); for (const o of kit) o.visible = true;
    for (const o of hidden) o.visible = true; for (const f of fns) if (orig[f]) gl[f] = orig[f];
    return { draws: all - base, pieces: kit.length };
  };
  return { clear, foe, wear, cc, reset, draws };
})();`;

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 160, w: 800, h: 450, label: 'b01', q: '&skillsv4=1&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  await freshServer(page, { level: 160, jobs: { warrior: { level: 160, exp: 0, tier: 3, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  await page.evaluate(async () => { await window.__B.wear('sa_grove_kopis@39', 'sa_shepherd_bulwark@39'); });
  await gwait(page, 1.5);
  const learn = await page.evaluate(async (ids) => {
    const g = __g, H = g.hero; H.addItem('drachma', 5e7); const out = {};
    for (const id of ids) { const r = await g.sv4.learn(id); out[id] = r.ok || r.code === 'SKILL_KNOWN'; }
    return { out, has: ids.filter((id) => H.skills.includes(id)), job: g.jobs.active, tier: g.jobs.tier };
  }, B01);
  ok('learn: a warrior of job 3 at 160 has all 16 of batch 1 (bought at the stand-in, or hers already converted)', learn.has.length === 16 && learn.job === 'warrior' && learn.tier === 3, learn);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, .6);

  // one cast: foes placed, the numbers before; returns what the page measured
  const castOne = (id, o = {}) => page.evaluate(async ([id, o]) => {
    const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
    B.reset();
    const s = SKILLS[id], c = s.cat, e = o.dist == null ? null : B.foe('skeleton', o.dist), extra = (o.extra || []).map(([d, a]) => B.foe('skeleton', d, a));
    if (e && o.windup) { e.state = 'windup'; e.t = 5; }
    if (o.settle && e) await new Promise((r) => { const t0 = g.time, f = () => (g.time >= t0 + o.settle ? r() : requestAnimationFrame(f)); f(); }); // (a new foe's body is drawn once its rig is merged: for the pictures)
    const unit = skillBase(H.W) * Math.max(.01, H.stats.power) * (g.statDamage ? g.statDamage({ skill: true }) : 1);
    const beu = (c.hits || []).reduce((a, h) => a + (h.beu || 0) * (h.n || 1), 0);
    const want = beu * c.k * unit * dmgMulOf(s);
    const t0 = { ...(H.temp || {}) }, pos0 = { x: p.pos.x, z: p.pos.z }, mp0 = H.mp;
    const cast = g.castSkillId(id), cd = +(H.cds[id] || 0).toFixed(2), posed = p.skillT >= 0;
    window.__pr = { e, extra, want, unit, pos0, mp0, t0 };
    return { cast: cast !== false, cd, posed, lock: g.jobs.skillLock(id), want: Math.round(want), mana: Math.round(s.mana), cdRule: s.cd, mpSpent: Math.round(mp0 - H.mp), k: c.k };
  }, [id, o]);
  const after = (fn, a) => page.evaluate(fn, a);
  const read = () => after(() => {
    const g = __g, H = g.hero, p = g.player, P = window.__pr, e = P.e, sum = (l) => l.reduce((x, y) => x + y, 0);
    const got = e ? sum(e.__log) : 0;
    return { got: Math.round(got), n: e ? e.__log.length : 0, ratio: e && P.want ? +(got / P.want).toFixed(2) : null, extra: P.extra.map((x) => x.__log.length), moved: +Math.hypot(p.pos.x - P.pos0.x, p.pos.z - P.pos0.z).toFixed(1),
      temp: Object.fromEntries(Object.entries(H.temp || {}).map(([k, v]) => [k, +(v - (P.t0[k] || 0)).toFixed(3)])), cc: window.__B.cc.map((x) => x.k), shield: Math.round(g.mageAllies?.shieldLeft?.() || 0), maxHp: H.maxHp, stun: e ? +(e.stunT || 0).toFixed(2) : 0 };
  });
  const dmgOk = (r) => !r.want || (r.ratio >= .85 && r.ratio <= 1.2);
  const line = (id, r) => `cast ${id}: ${r.cast ? 'casts' : 'REFUSED'}, ${r.want ? `${r.got} vs ${r.want} (x${r.ratio}), ` : ''}${r.mpSpent} mana (${r.mana}), cd ${r.cd}`;
  const basic = (r, attack) => r.cast && r.lock === null && dmgOk(r) && r.mpSpent > 0 && Math.abs(r.mpSpent - r.mana) <= 1 && (attack ? r.cd <= 1 : r.cd > 1);

  if (want('cast')) {
    const R = {};
    const run = async (id, o, secs, attack, check, label) => { const a = await castOne(id, o); await gwait(page, secs); const b = await read(); const r = { ...a, ...b }; R[id] = r; ok(`${line(id, r)}${label ? ' · ' + label : ''}`, basic(r, attack) && check(r), r); return r; };
    await run('SKL-002', { dist: 2.2, windup: true }, 1, true, (r) => r.n === 1 && r.cc.includes('interrupt') && r.cc.includes('stagger'), 'a foe winding up: interrupted and staggered');
    await run('SKL-004', { dist: 2.2, extra: [[2.6, .55], [2.6, -.55], [2.4, Math.PI]] }, .9, true, (r) => r.n === 1 && r.extra[0] === 1 && r.extra[1] === 1 && r.extra[2] === 0, 'the arc strikes the foes in front once each, not the one behind');
    await run('SKL-005', {}, .9, false, (r) => Math.abs((r.temp.guard || 0) - .2) < .001, 'guard +20%');
    await run('SKL-007', { dist: 2.2 }, 1.1, true, (r) => r.n === 2, 'two blows');
    const r8 = await run('SKL-008', {}, .9, false, (r) => Math.abs((r.temp.atkSpeed || 0) - .2) < .001, 'attack speed +20%');
    ok('cast SKL-008 Battle Rhythm: cast on the move, no pose', !r8.posed, r8);
    await run('SKL-011', { dist: 2.4 }, .9, false, (r) => Math.abs((r.temp.guard || 0) - .1) < .001 && r.cc.includes('push'), 'guard +10%, the foe in front shoved');
    const fr = await after(() => { const g = __g, p = g.player, f = p.facing, F = { x: p.pos.x + Math.sin(f) * 3, y: p.pos.y, z: p.pos.z + Math.cos(f) * 3 }, Bk = { x: p.pos.x - Math.sin(f) * 3, y: p.pos.y, z: p.pos.z - Math.cos(f) * 3 }; return { front: +g.items.hurt(100, F).toFixed(1), back: +g.items.hurt(100, Bk).toFixed(1) }; });
    ok('cast SKL-011 Hold the Line: a blow from the front loses 35% more, from behind nothing more', Math.abs(fr.back / 100 - 1) < .01 && Math.abs(fr.front / fr.back - .65) < .01, fr);
    await run('SKL-013', {}, 1.2, false, (r) => (r.temp.power || 0) > 0, 'her power up (the party buff on her)');
    const pw = await after(() => { const H = __g.hero, b = (__g.skillFx.buffs || []).find((x) => x.id === 'jb_sv4_wardrum'); return { has: !!b, left: b ? +(b.until - __g.skillFx.now()).toFixed(1) : 0, share: +((H.temp?.power || 0) / (H.stats.power - (H.temp?.power || 0))).toFixed(3) }; });
    ok('cast SKL-013 War Drum: 15% of her power for about 10 s, through the allies layer', pw.has && Math.abs(pw.share - .15) < .002 && pw.left > 8 && pw.left <= 10, pw);
    await run('SKL-014', { dist: 2.2, extra: [[2.5, .6], [2.5, -.6], [2.8, .3], [2.8, -.3], [2.3, .9]] }, 1.3, true, (r) => r.n === 3 && r.extra.reduce((a, b) => a + (b > 0 ? 1 : 0), 0) === 4, 'three cuts, at most 5 foes each');
    await run('SKL-017', { dist: 2.2 }, .6, true, (r) => r.n === 1 && r.stun > 0 && r.cc.includes('stun'), 'stunned');
    await run('SKL-018', {}, .9, false, (r) => Math.abs((r.temp.guard || 0) - .08) < .001, 'guard +8%');
    const orb = await after(() => { const g = __g, out = []; for (let i = 0; i < 4; i++) out.push(+g.items.hurt(100, null).toFixed(1)); return out; });
    ok('cast SKL-018 Aegis Orbit: three blows lose 60% each (an aegis breaks), the fourth nothing', orb[0] === 40 && orb[1] === 40 && orb[2] === 40 && orb[3] === 100, orb);
    // Hoplite Echo: then Bronze Cut on a foe; the ghost strikes it again at 70%
    {
      const a = await castOne('SKL-019', { dist: 2.2 }); await gwait(page, .8);
      const cut = await after(() => { const g = __g, H = g.hero, p = g.player; H.gcd = 0; p.skillT = -1; return g.castSkillId('SKL-001') !== false; });
      await gwait(page, 1); const b = await read(); const log = await after(() => window.__pr.e.__log.map((x) => Math.round(x)));
      R['SKL-019'] = { ...a, ...b, log };
      ok(`${line('SKL-019', { ...a, ...b, want: 0 })} · then Bronze Cut: the ghost strikes again at 70% (${log.length === 2 ? (log[1] / log[0]).toFixed(2) : '-'})`, a.cast && a.lock === null && a.mpSpent > 0 && a.cd > 1 && cut && log.length === 2 && log[1] / log[0] > .55 && log[1] / log[0] < .9, { ...a, log }); // (each blow rolls its own spread)
    }
    await run('SKL-020', { dist: 6 }, 1.3, true, (r) => r.n === 3 && r.cc.includes('root'), 'three spears, the foe pinned');
    {
      const r = await run('SKL-021', {}, 2.6, false, (r) => (r.temp.power || 0) > 0 && (r.temp.guard || 0) > .07, 'near the banner: power and guard up');
      await after(() => { const g = __g, p = g.player; p.moveBy(Math.sin(p.facing + Math.PI) * 9, Math.cos(p.facing + Math.PI) * 9); });
      await gwait(page, 3);
      const far = await read();
      ok('cast SKL-021 Banner of Ash: away from it (9 m) the blessing runs out', !(far.temp.power > 0) && r.cast, far.temp);
    }
    await run('SKL-022', { dist: 4.5 }, 1.4, true, (r) => r.n === 2 && r.moved > 2 && r.cc.includes('launch'), 'the leap, the ring and the dust');
    {
      const a = await castOne('SKL-023', {}); await after(() => { const g = __g, H = g.hero; g.godmode = false; H.hp = Math.round(H.maxHp * .5); window.__hp0 = H.hp; });
      await gwait(page, 5.3);
      const h = await after(() => { const g = __g, H = g.hero, out = +((H.hp - window.__hp0) / H.maxHp).toFixed(3); g.godmode = true; H.hp = H.maxHp; return out; });
      R['SKL-023'] = { ...a, healed: h };
      ok(`${line('SKL-023', a)} · standing still 5 s she heals more each second (1 + 1.5 + 2 + 2.5 + 2.5 = 9.5%)`, a.cast && a.lock === null && a.cd > 1 && h >= .085 && h <= .14, { ...a, healed: h });
    }
    {
      const a = await castOne('SKL-024', { dist: 3 }); await gwait(page, .8); const mid = await read();
      ok('cast SKL-024 Colossus Heart: titan armour (guard +35%) and a shell of 15% of her health', Math.abs((mid.temp.guard || 0) - .35) < .001 && Math.abs(mid.shield - mid.maxHp * .15) <= 2, mid);
      await gwait(page, 5.8); const b = await read(); const r = { ...a, ...b }; R['SKL-024'] = r;
      ok(`${line('SKL-024', r)} · the heartbeat, then the burst at 6 s: 2 blows, stunned`, r.cast && r.lock === null && dmgOk(r) && r.n === 2 && r.cc.includes('stun') && r.cd === 100, r);
    }
    // fx2d.js (Roy 17.11, v4look A1): her own v4 casts get the 2D layer too, in their own warm row (not the class gold); old skills and others' casts keep it
    const fx = await after(async () => {
      const g = __g, X = g.fx2d, { SKILLS } = await import('/js/weapons.js'), p = g.player, old = Object.keys(SKILLS).find((k) => !SKILLS[k].v4 && !SKILLS[k].basic && SKILLS[k].anim);
      if (!X?.on) return { on: false };
      const n0 = X.stats.casts, v4 = X.cast('SKL-017', p, null), row = X.cur, rowB = X.warmRow(X.last.R), remote = X.cast('SKL-017', { pos: p.pos.clone(), facing: 0 }, null, { remote: true }), o = X.cast(old, p, null);
      const { recipeOf } = await import('/js/fx2d.js'), wA = X.warmRow(recipeOf('SKL-017')), wB = X.warmRow(recipeOf('SKL-004')), gold = X.goldRow('warrior');
      return { on: true, v4, remote, old, oldCast: o, counted: X.stats.casts - n0, own: row !== rowB, apart: wA !== wB && wA !== gold && wB !== gold };
    });
    ok('fx2d: her own v4 cast draws the 2D layer (its own warm row, two v4 skills apart, not the class gold), an old skill and another player\'s v4 cast too', fx.on && fx.v4 === true && fx.remote === true && fx.oldCast === true && fx.counted === 3 && fx.own && fx.apart, fx);
    // v4look B (shared): a violet leaned toward the gold stays violet (never pink / magenta); a cast's own rune ring takes the place
    // of the 2D layer's flare ring, before or after it; the cuts' variety knobs and the light burn decal draw without error
    const vb = await after(async () => {
      const g = __g, X = g.fx2d, p = g.player, F = await import('/js/fx2d.js'), V = await import('/js/skillsv4/vfx.js'), hs = { h: 0, s: 0, l: 0 };
      if (!X?.on) return { on: false };
      const hue = (hex) => +F.warmLean(hex, .45).getHSL(hs).h.toFixed(3), vio = ['#8a4aff', '#b27ad8', '#6a3ac8'].map(hue), warm = hue('#ff6a3a');
      const flares = () => X.pool.filter((q) => q.on && q.flareOf === 'SKL-016').length;
      X.cast('SKL-016', p, null); const before = flares(); X.ringed('SKL-016'); const dropped = flares();
      X.ringed('SKL-016'); X.cast('SKL-016', p, null); const skipped = flares();
      const P = { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, n0 = X.live, c = { g, kit: g.skillCore.kit };
      for (const kind of ['cut', 'cleave', 'flick']) V.slash(c, P, 0, { kind, count: 3, motif: 'ember', thick: 1.3 });
      V.slash(c, P, 0, { kind: 'cleave', ground: p.pos.y + .1, mirror: true });
      for (const kind of ['streak', 'lance', 'bolt']) V.thrust(c, P, 0, { kind, count: 2, motif: 'spark' });
      const made = X.live - n0, b = V.burn(c, p.pos, { r: 1.5 });
      return { on: true, vio, warm, before, dropped, skipped, made, burn: !!b?.obj };
    });
    ok('fx2d (v4look B): a violet leaned to the gold stays violet; the cast\'s own rune ring replaces the flare ring; the cut knobs and the burn decal draw',
      vb.on && vb.vio.every((h) => h > .66 && h <= .8) && vb.warm < .15 && vb.before >= 1 && vb.dropped === 0 && vb.skipped === 0 && vb.made >= 20 && vb.burn, vb);
    console.log('      cast', JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, { ratio: v.ratio, n: v.n, mana: v.mpSpent, cd: v.cd }]))));
  }

  if (want('draws')) {
    // each skill at its busiest moment (secs after the cast), the game paused there
    const PEAK = { 'SKL-002': .3, 'SKL-004': .2, 'SKL-005': .34, 'SKL-007': .52, 'SKL-008': .5, 'SKL-011': .4, 'SKL-013': .7, 'SKL-014': .62, 'SKL-017': .52, 'SKL-018': .4, 'SKL-019': .4, 'SKL-020': .8, 'SKL-021': 2.1, 'SKL-022': .62, 'SKL-023': 1.2, 'SKL-024': 6.02 };
    const out = {};
    for (const id of B01) {
      await castOne(id, { dist: id === 'SKL-020' ? 6 : id === 'SKL-022' ? 4.5 : 2.2 });
      await gwait(page, PEAK[id], true);
      out[id] = await after(() => window.__B.draws());
      await after(() => { __g.paused = false; });
      await gwait(page, .3);
    }
    console.log('      draws', JSON.stringify(out));
    const ult = out['SKL-024'].draws, normal = B01.filter((id) => id !== 'SKL-024');
    ok('draws: every normal skill <= 3 draws at its busiest moment', normal.every((id) => out[id].draws <= 3), Object.fromEntries(normal.map((id) => [id, out[id].draws])));
    ok('draws: the ultimate <= 6 at its peak', ult <= 6, out['SKL-024']);
  }

  if (want('sheet')) {
    // each skill mid-cast, the game paused there; one labelled picture
    const MID = { 'SKL-002': .24, 'SKL-004': .22, 'SKL-005': .26, 'SKL-007': .53, 'SKL-008': .3, 'SKL-011': .45, 'SKL-013': .7, 'SKL-014': .62, 'SKL-017': .44, 'SKL-018': .9, 'SKL-019': .4, 'SKL-020': .7, 'SKL-021': 2.05, 'SKL-022': .62, 'SKL-023': 3.2, 'SKL-024': 5.6 };
    const shots = [];
    await after(() => { window.__look = true; });
    // a bigger view, the wheel's nearest zoom, the HUD hidden; each picture a crop round her (the view's projection of her)
    await page.setViewportSize({ width: 1280, height: 720 }); await gwait(page, .5);
    await after(() => { const g = __g; g.cam.zoom = .6 / 1.15; const st = document.createElement('style'); st.id = 'sheetcss'; st.textContent = 'body > *:not(#view) { visibility: hidden !important; }'; document.head.appendChild(st); });
    const clipNow = () => after(() => { const g = __g, p = g.player, F = window.__focus, v = p.pos.clone(); if (F) { v.x = (v.x + F.x) / 2; v.z = (v.z + F.z) / 2; } v.y += 1; v.project(g.R.camera); const W = innerWidth, H = innerHeight, cw = 640, ch = 360;
      const x = Math.max(0, Math.min(W - cw, (v.x * .5 + .5) * W - cw / 2)), y = Math.max(0, Math.min(H - ch, (-v.y * .5 + .5) * H - ch * .55)); return { x, y, width: cw, height: ch }; });
    for (const id of B01) {
      const a = await castOne(id, { dist: id === 'SKL-020' ? 4.5 : id === 'SKL-022' ? 4.5 : 2.2, extra: id === 'SKL-004' || id === 'SKL-014' ? [[2.6, .55], [2.6, -.55]] : [], settle: 1.2 });
      if (id === 'SKL-019') { await gwait(page, .6); await after(() => { const g = __g; g.player.skillT = -1; g.hero.gcd = 0; g.castSkillId('SKL-001'); }); }
      await after((id) => { const c = __g.skillCore.live(id)[0]; window.__focus = c?.point || null; }, id);
      await gwait(page, MID[id], true);
      shots.push({ id, b64: (await page.screenshot({ type: 'jpeg', quality: 85, clip: await clipNow() })).toString('base64') });
      await after(() => { __g.paused = false; }); await gwait(page, .2); void a;
    }
    const names = await after(async () => { const { BY_ID } = await import('/js/skillsv4/index.js'); return Object.fromEntries([...BY_ID.values()].map((r) => [r.id, r.name.en])); });
    const jpg = await page.evaluate(async ([shots, names]) => {
      const W = 400, H = 225, cols = 4, rows = Math.ceil(shots.length / cols), cv = document.createElement('canvas'); cv.width = W * cols; cv.height = H * rows; const x = cv.getContext('2d');
      for (let i = 0; i < shots.length; i++) {
        const im = new Image(); im.src = 'data:image/jpeg;base64,' + shots[i].b64; await im.decode();
        const X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(im, X, Y, W, H);
        x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(X, Y, W, 22); x.fillStyle = '#ffe9b0'; x.font = 'bold 14px sans-serif'; x.fillText(`${shots[i].id}  ${names[shots[i].id]}`, X + 6, Y + 16);
        x.strokeStyle = '#000'; x.strokeRect(X + .5, Y + .5, W - 1, H - 1);
      }
      return cv.toDataURL('image/jpeg', .72).split(',')[1];
    }, [shots, names]);
    const buf = Buffer.from(jpg, 'base64'); await writeFile(SHEET, buf);
    ok(`sheet: the contact sheet written (${Math.round(buf.length / 1024)} KB, under 400 KB): ${SHEET}`, buf.length < 400 * 1024);
  }

  if (want('lock')) {
    const own = await after((ids) => ids.map((id) => __g.jobs.skillLock(id)), B01);
    ok('lock: a warrior of job 3: none of the 16 locked', own.every((x) => x === null), own);
    await freshServer(page, { level: 160, jobs: { warrior: { level: 160, exp: 0, tier: 1, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
    await gwait(page, 1.5);
    const t1 = await after(async (ids) => { const { BY_ID } = await import('/js/skillsv4/index.js'); return ids.map((id) => [BY_ID.get(id).tier, __g.jobs.skillLock(id)]); }, B01);
    ok('lock: a warrior of job 1: job 1 skills free, jobs 2-3 \'tier\'', t1.every(([t, k]) => (t === 1 ? k === null : k === 'tier')), t1);
    await freshServer(page, { level: 160, jobs: { mage: { level: 160, exp: 0, tier: 3, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'mage' });
    await gwait(page, 1.5);
    const mg = await after((ids) => ids.map((id) => __g.jobs.skillLock(id)), B01);
    ok('lock: a wizard: all 16 \'job\'', mg.every((x) => x === 'job'), mg);
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
