// SKILLS V4 batch 2 (Roy 15.11): the warrior's jobs 4-5 (js/skillsv4/skills/b02.js) in a real browser (headless Chromium, the
// online dev start with ?skillsv4=1, the page's stand-in server js/online/jobsdev.js). Serves the worktree itself on PORT.
//   cast     a warrior of job 5 at 250 learns all 15 and casts each at the dev start: damage of each attack (beu x tierK x
//            JOB_MUL x .8 x her unit, within the blow's spread), its hits, its effect (the crater's pull and slow, the party
//            shell, the spear's line, the oath's guard and its low-health hold, the brand's mark and burn, the crown's launch and
//            fence, the march's three ranks, the rift's run and burn, the sentence's 60% on an elite, the lance's four blows, the
//            bastion's front and burst, the godblood's guard and power, the victory's heal on a kill, the constellation, the
//            unchained god's rain, spear, stun and might), mana, cd
//   lock     the locks: her own at job 5 none; job 4 at 199 'tier' for job 5's; job 3 'tier' for all; a wizard 'job'
//   draws    the GPU draws of the kit pieces and the shared glow draw (glow.js GLOWP) at each skill's busiest moment (<= 3 a
//            normal skill, <= 6 an ultimate's peak); Phase C (Roy 18.11, option 2): every skill in the soft glow, no voxel model
//   sheet    one contact sheet, each skill mid-cast, labelled (SHEET=<path>.jpg; default the scratchpad)
//   node tests/skillsv4_b02.mjs [cast|lock|draws|sheet ...]   Env: PORT (default 9842), PW_CORE, CHROMIUM, SHEET
import { writeFile } from 'node:fs/promises';
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { HOLD_FOE } from './skillsv4_bench.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9842);
const SHEET = process.env.SHEET || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/skillsv4_b02.jpg';
const B02 = ['SKL-030', 'SKL-025', 'SKL-026', 'SKL-029', 'SKL-028', 'SKL-027', 'SKL-031', 'SKL-032', 'SKL-034', 'SKL-035', 'SKL-038', 'SKL-033', 'SKL-036', 'SKL-037', 'SKL-039'];
const ULTS = ['SKL-031', 'SKL-039'];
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
    const log = [], tl = []; const od = e.damage.bind(e); e.damage = (amt, from, op = {}) => { log.push(op.crit ? amt / 1.75 : amt); tl.push(g.time); return od(amt, from, op); }; e.__log = log; e.__tl = tl;
    return e; };
  const wear = async (weapon, off) => { const C = await import('/js/catalog.js'), H = g.hero, p = g.player; for (const id of [weapon, off].filter(Boolean)) C.resolve(id);
    if (!H.weapons.includes(weapon)) H.weapons.push(weapon); H.gear.shield = null; H.stowedShield = null; p.equip(weapon);
    if (off) { if (!H.gearOwned.includes(off)) H.gearOwned.push(off); H.wear(off); } p.wearGear(); };
  const cc = []; g.skillCore.on((ev) => { if (ev.type === 'cc') cc.push({ k: ev.k, id: ev.cast?.id }); });
  // a fresh start for one cast: no foes, cooldowns, full mana and health, no blessings, the debt / front / orbit changes gone
  const reset = () => { const H = g.hero, p = g.player; clear(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp; p.skillT = -1; p.cancelAttack?.(); g.critBonus = -5; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    g.skillCore.cancelAll('test'); if (g.skillFx) { g.skillFx.buffs = []; H.temp = null; } if (g.mageAllies?.S) g.mageAllies.S.shield = null; if (g.sv4Hurt) g.sv4Hurt.list.length = 0; if (g.sv4Kill) g.sv4Kill.list.length = 0; cc.length = 0; };
  // the GPU draws of the kit's pieces now: every other thing in the scene hidden, the main view drawn twice (with and without them)
  const draws = () => {
    const R = g.R, sc = g.scene, gl = R.renderer.getContext(), fns = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'], orig = {}; let n = 0;
    for (const f of fns) if (gl[f]) { orig[f] = gl[f]; gl[f] = function (...a) { n++; return orig[f].apply(this, a); }; }
    const hidden = []; for (const o of sc.children) if (o.visible && !o.userData?.skillKit && o.name !== 'fxrunEnd' && o.name !== 'glowp') { o.visible = false; hidden.push(o); }
    const kit = sc.children.filter((o) => (o.userData?.skillKit || o.name === 'glowp') && o.visible); // (Phase C: the shared glow particle draw counts, Roy 18.11)
    const count = () => { n = 0; R.render(sc); return n; };
    const all = count(); for (const o of kit) o.visible = false; const base = count(); for (const o of kit) o.visible = true;
    for (const o of hidden) o.visible = true; for (const f of fns) if (orig[f]) gl[f] = orig[f];
    // (Phase C, "no squares": a voxel / lightProp model wears pxify's light; the soft-glow pieces and the shared glow draw do not)
    let squares = 0; for (const o of kit) o.traverse?.((q) => { if (q.material?.userData?.pxU) squares++; });
    return { draws: all - base, pieces: kit.length, squares, glow: kit.some((o) => o.name === 'glowp' || o.material?.userData?.glow) };
  };
  return { clear, foe, wear, cc, reset, draws };
})();`;

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, ctx, errors } = await openGame(browser, PORT, { lvl: 250, w: 800, h: 450, label: 'b02', q: '&skillsv4=1&skillswa=0&god=1' });
  await page.waitForFunction(() => !!__g.sv4, null, { timeout: 60000 });
  await quiet(page); await page.addScriptTag({ content: BENCH });
  await freshServer(page, { level: 250, jobs: { warrior: { level: 250, exp: 0, tier: 5, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
  await page.evaluate(async () => { await window.__B.wear('sa_grove_kopis@39', 'sa_shepherd_bulwark@39'); });
  await gwait(page, 1.5);
  const learn = await page.evaluate(async (ids) => {
    const g = __g, H = g.hero; H.addItem('drachma', 5e7); const out = {};
    for (const id of ids) { const r = await g.sv4.learn(id); out[id] = r.ok || r.code === 'SKILL_KNOWN'; }
    return { out, has: ids.filter((id) => H.skills.includes(id)), job: g.jobs.active, tier: g.jobs.tier };
  }, B02);
  ok('learn: a warrior of job 5 at 250 has all 15 of batch 2 (bought at the stand-in, or hers already converted)', learn.has.length === 15 && learn.job === 'warrior' && learn.tier === 5, learn);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, .6);

  // one cast: foes placed, the numbers before; returns what the page measured
  const castOne = (id, o = {}) => page.evaluate(async ([id, o]) => {
    const g = __g, H = g.hero, p = g.player, B = window.__B, { SKILLS } = await import('/js/weapons.js'), { skillBase } = await import('/js/rpg.js'), { dmgMulOf } = await import('/js/skillrules.js');
    B.reset();
    const s = SKILLS[id], c = s.cat, e = o.dist == null ? null : B.foe('skeleton', o.dist), extra = (o.extra || []).map(([d, a]) => B.foe('skeleton', d, a));
    if (e && o.windup) { e.state = 'windup'; e.t = 5; }
    if (e && o.elite) e.elite = true;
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
      temp: Object.fromEntries(Object.entries(H.temp || {}).map(([k, v]) => [k, +(v - (P.t0[k] || 0)).toFixed(3)])), cc: window.__B.cc.map((x) => x.k), shield: Math.round(g.mageAllies?.shieldLeft?.() || 0), maxHp: H.maxHp, stun: e ? +(e.stunT || 0).toFixed(2) : 0,
      first: e && P.want && e.__log.length ? +(e.__log[0] / P.want).toFixed(2) : null, slow: e ? +(e.slowT || 0).toFixed(2) : 0, marked: !!e && e.marked > g.time, burn: e ? g.skillCore.statusOn(e, 'burn').length : 0,
      tl: e ? e.__tl.map((x) => +x.toFixed(2)) : [], xtl: P.extra.map((x) => (x.__tl[0] ? +x.__tl[0].toFixed(2) : null)) };
  });
  const dmgOk = (r) => !r.want || (r.ratio >= .85 && r.ratio <= 1.2);
  const line = (id, r) => `cast ${id}: ${r.cast ? 'casts' : 'REFUSED'}, ${r.want ? `${r.got} vs ${r.want} (x${r.ratio}), ` : ''}${r.mpSpent} mana (${r.mana}), cd ${r.cd}`;
  const basic = (r, attack) => r.cast && r.lock === null && dmgOk(r) && r.mpSpent > 0 && Math.abs(r.mpSpent - r.mana) <= 1 && (attack ? r.cdRule === 0 && r.cd <= 1.5 : r.cd > 1); // (an attack: no cooldown of its own, only its gate, its length)

  // where the foe stands for the draws and the pictures (m ahead), and a few more for the area skills
  const DIST = { 'SKL-028': 5, 'SKL-031': 4, 'SKL-032': 3, 'SKL-037': 3, 'SKL-039': 3 };
  const EXTRA = { 'SKL-026': [[6, 0], [9, 0]], 'SKL-027': [[3.6, 2.2]], 'SKL-031': [[8, .2], [10, -.2]], 'SKL-032': [[6, 0], [9, 0]], 'SKL-035': [[5.5, 0]], 'SKL-037': [[5, 1.3], [4.5, -1.5]], 'SKL-039': [[4.5, 2], [5, -2.2]] };

  if (want('cast')) {
    const R = {};
    const run = async (id, o, secs, attack, check, label) => { const a = await castOne(id, o); await gwait(page, secs); const b = await read(); const r = { ...a, ...b }; R[id] = r; ok(`${line(id, r)}${label ? ' · ' + label : ''}`, basic(r, attack) && check(r), r); return r; };
    const firstOk = (r) => r.first >= .85 && r.first <= 1.2;
    // (CPART=1 or 2 env: the first or second half of the casts, so a run fits one foreground chunk)
    if (process.env.CPART !== '2') {
    {
      const r = await run('SKL-030', { dist: 2.2, extra: [[3.4, 1.1]] }, .7, true, (r) => r.n === 1 && r.cc.includes('pull'), 'the crater: struck, the foes round it dragged in');
      await gwait(page, 1); const b = await read();
      ok('cast SKL-030 Crater Maker: the rim holds the foe inside slowed', b.slow > 0, { slow: b.slow, n: r.n });
    }
    {
      const r = await run('SKL-025', {}, .8, false, (r) => Math.abs(r.shield - r.maxHp * .12) <= 2, 'a shell of 12% of her health');
      void r;
    }
    await run('SKL-026', { dist: 2.2, extra: [[5, 0], [8, 0], [11, 0], [4, 1.2]] }, .9, true, (r) => r.n === 1 && r.extra.join() === '1,1,1,0' && r.cc.includes('push'), 'the spear through the line (6 at most), the foe off it untouched, each thrown aside');
    {
      await run('SKL-029', {}, .9, false, (r) => Math.abs((r.temp.guard || 0) - .1) < .002, 'guard +10% (the party\'s blessing on her)');
      const hold = await after(() => { const g = __g, H = g.hero; g.godmode = false; H.hp = H.maxHp; const full = +g.items.hurt(100, null).toFixed(1); H.hp = H.maxHp * .25; const low = +g.items.hurt(100, null).toFixed(1); H.hp = H.maxHp; g.godmode = true; return { full, low }; });
      ok('cast SKL-029 Unbroken Oath: at full health nothing more, at a quarter 15% more held', hold.full === 100 && Math.abs(hold.low - 85) < .6, hold);
    }
    await run('SKL-028', { dist: 5 }, .65, true, (r) => r.n >= 1 && firstOk(r) && r.marked && r.burn > 0 && r.cc.includes('mark'), 'the brand: marked 8 s and burning');
    {
      const r = await run('SKL-027', { dist: 2.5, extra: [[3.8, 2]] }, .8, true, (r) => r.n === 1 && r.extra[0] === 1 && r.cc.includes('launch'), 'the crown: the foes inside thrown up');
      await gwait(page, .8); const b = await read();
      ok('cast SKL-027 Earth Crown: the crown stands and slows the foe still inside', b.slow > 0, { slow: b.slow, n: r.n });
    }
    }
    if (process.env.CPART !== '1') {
    await run('SKL-031', { dist: 3, extra: [[7, 0], [11, 0], [6, 1.2]] }, 2.5, false, (r) => r.n === 3 && r.extra.join() === '3,3,0' && r.cc.includes('push') && r.cc.includes('stun') && r.cd >= 89, 'three ranks along the road, pushed, the third stuns');
    await run('SKL-032', { dist: 2.2, extra: [[5, 0], [8, 0], [10.5, 0]] }, 1.05, true, (r) => r.n >= 1 && firstOk(r) && r.extra.join() === '1,1,1' && r.burn > 0 && r.xtl[2] - r.tl[0] > .12, 'the rift runs out (the far foe struck later) and burns whoever is in it');
    await run('SKL-034', { dist: 2.4 }, 1, true, (r) => r.n === 1, 'a normal foe');
    {
      const a = await castOne('SKL-034', { dist: 2.4, elite: true }); await gwait(page, 1); const b = await read(); const r = { ...a, ...b };
      ok(`cast SKL-034 Titan's Sentence on an elite: 60% more (x${r.ratio})`, r.n === 1 && r.ratio >= 1.6 * .85 && r.ratio <= 1.6 * 1.2, r);
    }
    await run('SKL-035', { dist: 2.4, extra: [[6, 0], [8.5, 0]] }, 1.05, true, (r) => r.n === 4 && r.extra.join() === '4,4' && r.cc.includes('push'), 'four blows along the lance, the last drives them back');
    {
      const a = await castOne('SKL-038', { dist: 3 }); await gwait(page, .5);
      const fr = await after(() => { const g = __g, p = g.player, f = p.facing, F = { x: p.pos.x + Math.sin(f) * 3, y: p.pos.y, z: p.pos.z + Math.cos(f) * 3 }, Bk = { x: p.pos.x - Math.sin(f) * 3, y: p.pos.y, z: p.pos.z - Math.cos(f) * 3 }; return { front: +g.items.hurt(100, F).toFixed(1), back: +g.items.hurt(100, Bk).toFixed(1) }; });
      await gwait(page, 1.1); const b = await read(); const r = { ...a, ...b }; R['SKL-038'] = r;
      ok(`${line('SKL-038', r)} · the wall holds the front (half), then bursts forward: struck and driven back`, basic(r, true) && r.n === 1 && r.cc.includes('push') && fr.front === 50 && fr.back === 100, { ...r, fr });
    }
    await run('SKL-033', {}, .9, false, (r) => Math.abs((r.temp.guard || 0) - .2) < .002 && (r.temp.power || 0) > 0, 'guard +20%, power +10%');
    {
      const a = await castOne('SKL-036', {}); await gwait(page, .6);
      const k = await after(() => { const g = __g, H = g.hero; g.godmode = false; H.hp = Math.round(H.maxHp * .5); window.__hp0 = H.hp; const e = window.__B.foe('skeleton', 4); e.damage(e.hp * 3, g.player.pos, {}); return { dead: !!e.dead }; });
      await gwait(page, 1.4);
      const h = await after(() => { const g = __g, H = g.hero, out = +((H.hp - window.__hp0) / H.maxHp).toFixed(3); g.godmode = true; H.hp = H.maxHp; return out; });
      R['SKL-036'] = { ...a, healed: h };
      ok(`${line('SKL-036', a)} · a foe falls near her: she heals 8% (4% now and her share of the party's 4%)`, a.cast && a.lock === null && a.cd > 1 && k.dead && h >= .07 && h <= .1, { ...a, healed: h, k });
    }
    await run('SKL-037', { dist: 3, extra: [[5, 1.4], [5, -1.4]] }, 1.5, true, (r) => r.n === 2 && r.extra.join() === '2,2', 'each star bursts on its foe, then the whole figure flares');
    {
      const a = await castOne('SKL-039', { dist: 3, extra: [[5.5, 2]] }); await gwait(page, 3.3); const b = await read(); const r = { ...a, ...b }; R['SKL-039'] = r;
      ok(`${line('SKL-039', r)} · the rain (8 volleys) and the spear: 9 blows, stunned and thrown up, Ares' might (power) after`, r.cast && r.lock === null && dmgOk(r) && r.n === 9 && r.extra[0] === 9 && r.cc.includes('stun') && r.cc.includes('launch') && (r.temp.power || 0) > 0 && r.cd >= 119, r);
    }
    // Phase C (Roy 18.11, option 2): her own v4 cast of this batch draws nothing in the 2D layer (fx2d.js: its look is all glow.js)
    const fx = await after(async () => { const X = __g.fx2d, K = await import('/js/skillkit.js'); return { smooth: K.SMOOTH.on, v4: X?.on ? X.cast('SKL-032', __g.player, null) : false }; });
    ok('glow: the soft glow is on online (SMOOTH) and her cast of a batch 2 skill draws nothing in the 2D layer', fx.smooth === true && fx.v4 === false, fx);
    }
    console.log('      cast', JSON.stringify(Object.fromEntries(Object.entries(R).map(([k, v]) => [k, { ratio: v.ratio, first: v.first, n: v.n, mana: v.mpSpent, cd: v.cd }]))));
  }

  if (want('draws')) {
    // (IDS=SKL-002,SKL-004 env: a part of the batch, so a run fits one foreground chunk)
    const DIDS = process.env.IDS ? B02.filter((id) => process.env.IDS.split(',').includes(id)) : B02;
    // each skill at its busiest moment (secs after the cast), the game paused there
    const PEAK = { 'SKL-030': .5, 'SKL-025': .4, 'SKL-026': .36, 'SKL-029': .45, 'SKL-028': .45, 'SKL-027': .6, 'SKL-031': 1.6, 'SKL-032': .7, 'SKL-034': .74, 'SKL-035': .74, 'SKL-038': 1.2, 'SKL-033': .55, 'SKL-036': .45, 'SKL-037': .78, 'SKL-039': 3.05 };
    const out = {}; const gcur = () => after(async () => (await import('/js/skillsv4/glow.js')).GLOWP.get()?.cur ?? -1);
    for (const id of DIDS) {
      const g0 = await gcur();
      await castOne(id, { dist: DIST[id] ?? 2.4, extra: EXTRA[id] || [] });
      await gwait(page, PEAK[id], true);
      out[id] = await after(() => window.__B.draws()); out[id].emitted = (await gcur()) !== g0;
      await after(() => { __g.paused = false; });
      await gwait(page, .3);
    }
    console.log('      draws', JSON.stringify(out));
    ok('glow (Phase C, Roy 18.11 option 2): every skill draws in the soft glow (its own glow pieces or the shared glow draw), no voxel or lightProp model among its pieces', DIDS.every((id) => out[id].squares === 0 && (out[id].glow || out[id].emitted)), Object.fromEntries(DIDS.map((id) => [id, { squares: out[id].squares, glow: out[id].glow, emitted: out[id].emitted }])));
    const normal = DIDS.filter((id) => !ULTS.includes(id));
    ok('draws: every normal skill <= 3 draws at its busiest moment', normal.every((id) => out[id].draws <= 3), Object.fromEntries(normal.map((id) => [id, out[id].draws])));
    ok('draws: each ultimate <= 6 at its peak', ULTS.filter((id) => out[id]).every((id) => out[id].draws <= 6), Object.fromEntries(ULTS.filter((id) => out[id]).map((id) => [id, out[id]])));
  }

  if (want('sheet')) {
    // each skill mid-cast, the game paused there; one labelled picture
    const MID = { 'SKL-030': .5, 'SKL-025': .45, 'SKL-026': .25, 'SKL-029': .45, 'SKL-028': .7, 'SKL-027': .62, 'SKL-031': 1.3, 'SKL-032': .7, 'SKL-034': .6, 'SKL-035': .6, 'SKL-038': .7, 'SKL-033': .56, 'SKL-036': .5, 'SKL-037': .62, 'SKL-039': 1.7 };
    const shots = [];
    await after(() => { window.__look = true; });
    // a bigger view, the wheel's nearest zoom, the HUD hidden; each picture a crop round her (the view's projection of her)
    await page.setViewportSize({ width: 1280, height: 720 }); await gwait(page, .5);
    await after(() => { const g = __g; g.cam.zoom = .6 / 1.15; const st = document.createElement('style'); st.id = 'sheetcss'; st.textContent = 'body > *:not(#view) { visibility: hidden !important; }'; document.head.appendChild(st); });
    const clipNow = () => after(() => { const g = __g, p = g.player, F = window.__focus, v = p.pos.clone(); if (F) { v.x = (v.x + F.x) / 2; v.z = (v.z + F.z) / 2; } v.y += 1; v.project(g.R.camera); const W = innerWidth, H = innerHeight, cw = 640, ch = 360;
      const x = Math.max(0, Math.min(W - cw, (v.x * .5 + .5) * W - cw / 2)), y = Math.max(0, Math.min(H - ch, (-v.y * .5 + .5) * H - ch * .55)); return { x, y, width: cw, height: ch }; });
    for (const id of B02) {
      const a = await castOne(id, { dist: DIST[id] ?? 2.4, extra: EXTRA[id] || [], settle: 1.2 });
      await after((id) => { const c = __g.skillCore.live(id)[0]; window.__focus = c?.point || window.__pr?.e?.pos || null; /* (the ground point, else the foe: the look is between them) */ }, id);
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
    const own = await after((ids) => ids.map((id) => __g.jobs.skillLock(id)), B02);
    ok('lock: a warrior of job 5: none of the 15 locked', own.every((x) => x === null), own);
    const tiers = async (tier, level) => { await freshServer(page, { level, jobs: { warrior: { level, exp: 0, tier, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' }); await gwait(page, 1.5);
      return after(async (ids) => { const { BY_ID } = await import('/js/skillsv4/index.js'); return ids.map((id) => [BY_ID.get(id).tier, __g.jobs.skillLock(id)]); }, B02); };
    const t4 = await tiers(4, 199);
    ok('lock: a warrior of job 4: job 4 skills free, job 5\'s \'tier\'', t4.every(([t, k]) => (t === 4 ? k === null : k === 'tier')), t4);
    const t3 = await tiers(3, 160);
    ok('lock: a warrior of job 3: all 15 \'tier\'', t3.every(([, k]) => k === 'tier'), t3);
    await freshServer(page, { level: 250, jobs: { mage: { level: 250, exp: 0, tier: 5, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'mage' });
    await gwait(page, 1.5);
    const mg = await after((ids) => ids.map((id) => __g.jobs.skillLock(id)), B02);
    ok('lock: a wizard: all 15 \'job\'', mg.every((x) => x === 'job'), mg);
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally {
  await browser.close(); srv.close();
  const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
}
