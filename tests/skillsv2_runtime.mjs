// SKILLS V2, package R: the runtime adapter in the real game (headless Chromium). js/skillsv2/runtime.js
//   off       switch off (no query): nothing of the runtime is there (no g.skillsV2, no POSES.SV2, g.onSkillCast a plain field,
//             no v2 id in SKILLS, the player's damage her prototype's): the game is master's
//   campaign  ?skillsv2=1, level 300: each of the 226 records learnt and cast through castSkill (paused, hand-stepped at 60
//   online    fps) against three still foes in front of her; per record:
//               mana      what castSkill took = s.mana = manaFor(resource_cost.cost_units, 300, tier) (an ultimate 250)
//               gate      the shared gate closed (H.gcd = skillGate: one basic blow of the weapon in hand)
//               cooldown  H.cds = cooldown.seconds (mobility, Roy 05.11: the move's own length, R.moveTime; its gate no
//                         longer than that), or the pose's wait (castGap) for a 0
//               damage    every blow and tick on one foe adds up to no more than beu_per_target; a damaging record reaches a
//                         foe; each blow's multiplier = beu x tierK(300, tier) x the job's knob x .8 (an ultimate x1)
//               timing    the first blow (a projectile's launch, a no-damage cast's statuses) lands on hit_frame_s, the
//                         frame the pose's impact key reaches (poses.js phaseTimes)
//               statuses  every foe status of the record is applied (online: sunder / mark / expose / shock / taunt / chill /
//                         blind also in synergy.js on the foe)
//               buffs     a record that gives her something (buff, self status, heal, shield, the support ultimate) shows
//                         in the Buff Bar as its own tile
//             online also: a v2 id is job-locked by its own job (jobs.js skillLock wrapped)
//   net       three pages over the stand-in Realtime of tests/remote_vfx.mjs (A casts with the switch on, B watches with it
//             on, C with it off): a v2 cast with a legacy id goes out once ([n,'k',legacy, ..., v2 id], no second pose act);
//             B draws the v2 id and plays the v2 pose on A's body; C draws the legacy id; a v2 record with no legacy id is
//             drawn on B and nothing on C; no page errors
//   mob       Roy 05.11: a mobility skill's cooldown is its own move (R.moveTime): cast again mid-move is refused, right after
//             the move it is allowed; the shared gate closes no longer than the move
//   PORT=12830 node tests/skillsv2_runtime.mjs        (serves this folder itself on PORT; SECT=off,campaign,online,mob,net)
import { ROOT, serve, browserUp, openGame, ok, tally, quiet, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12830);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40 });
  const r = await page.evaluate(async () => {
    const { SKILLS } = await import('/js/weapons.js'), { POSES } = await import('/js/models.js');
    return { v2: !!__g.skillsV2, poses: !!POSES.SV2, acc: !!Object.getOwnPropertyDescriptor(__g, 'onSkillCast')?.get, ids: Object.keys(SKILLS).filter((k) => /^(war|rog|arc|wiz)\d_/.test(k)).length, dmg: Object.prototype.hasOwnProperty.call(__g.player, 'damage') };
  });
  ok('off: no runtime, no poses registry, no accessor on g.onSkillCast, no v2 id in SKILLS, her damage untouched', !r.v2 && !r.poses && !r.acc && r.ids === 0 && !r.dmg, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ every record, cast
const CAST_ALL = async () => {
  const g = __g, A = g.skillsV2, R = A.runtime, C = A.catalog, { castSkill, skillGate } = await import('/js/skills.js');
  const { SKILLS } = await import('/js/weapons.js'), { tierK, manaFor } = await import('/js/skillsv2/catalog/common.js'), { castGap, manaCost } = await import('/js/skillrules.js'); // (Roy 08.11: every skill costs half: manaCost)
  const { phaseTimes } = await import('/js/skillsv2/poses.js');
  const p = g.player, H = g.hero, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, lvl = H.level, dt = 1 / 60;
  g.paused = true; g.townPeace = false; g.godmode = true;
  const foes = [0, 1, 2].map(() => { const f = g.spawnEnemy('boar', x0, z0 + 3, { level: Math.min(lvl, 100), spawnFx: false }); f.update = () => {}; f.state = 'idle'; return f; });
  const ev = []; g.skillCore.on((x) => { if (['strike', 'dotTick', 'sv2status', 'launch'].includes(x.type)) ev.push({ type: x.type, t: x.cast?.t ?? null, id: x.cast?.id ?? x.id, e: x.e || null, beu: x.beu ?? 0, mul: x.mul ?? 0, k: x.k || null, has: x.type === 'sv2status' && g.synergy && SYNK.includes(x.k) ? (() => { try { return !!g.synergy.has(x.e, x.k); } catch { return false; } })() : null }); });
  const out = [], SYNK = ['sunder', 'mark', 'expose', 'shock', 'taunt', 'chill', 'blind'];
  for (const rec of C.SKILLS) {
    const id = rec.skill_id, A2 = rec.range_and_area, dmg = (rec.damage_or_heal_scaling?.beu_per_target || 0) > 0;
    // her place and three foes ahead (the first where a single-target cast finds it, the others beside it)
    p.pos.set(x0, y0, z0); p.lift = 0; p.facing = 0; p.skillT = -1; p.skillId = null; p.atk = -1; p.roll = -1; p.inv = 0; p.dead = false;
    const d = Math.max(1.3, Math.min(5, (A2.range_m || 2.4) * .55));
    foes.forEach((f, i) => { f.dead = false; f.hp = f.maxHp = 1e9; f.pos.set(x0 + (i - 1) * .9 * (i ? 1 : 0) + (i === 2 ? .9 : 0) * 0, y0, z0 + d + (i ? .4 : 0)); if (i === 1) f.pos.x = x0 - .8; if (i === 2) f.pos.x = x0 + .8; f.knock?.set(0, 0, 0); f.vy = 0; f.stunT = 0; f.slowT = 0; f.slow = 0; f.marked = 0; f._sk = []; f._sv2st = {}; f._t1 = {}; f._skDR = null; f.state = 'idle'; });
    R.learn(id); const s = SKILLS[id];
    H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 2000); H.hp = H.maxHp;
    g.skillFx.buffs = []; A.store.clear();
    ev.length = 0;
    const mp0 = H.mp, casted = castSkill(g, id), spent = mp0 - H.mp, cd = H.cds[id], gcd = H.gcd, gate = skillGate(H), again = castSkill(g, id);
    // its time: until its casts are over (a zone's pulses, a projectile's flight)
    let steps = 0; const T = Math.max(1.2, s.dur + 1.2, (rec.duration || 0) + 1.5);
    // the Buff Bar is read a little after the hit frame (the buff lands there), before a short buff runs out
    const hf0 = rec.animation_spec.hit_frame_s; let tile = false, tiles = 0, store = false;
    const look = () => { A.refresh(g.skillCore.activeBuffs()); tile = !!document.querySelector(`#buffbar .bb[data-key="v2:${id}"]`); tiles = document.querySelectorAll('#buffbar .bb').length; store = A.store.list().some((x) => x.id === id); };
    while (steps * dt < 16 && (steps * dt < T || g.skillCore.live(id).length)) { g.time += dt; g.skillFx.update(dt, null); steps++; if (Math.abs(steps * dt - (hf0 + .25)) < dt / 2) look(); }
    const e = s.cat, mine = ev.filter((x) => x.id === id), strikes = mine.filter((x) => x.type === 'strike'), ticks = ev.filter((x) => x.type === 'dotTick' && x.id === id);
    const per = new Map(); for (const x of [...strikes, ...ticks]) per.set(x.e, (per.get(x.e) || 0) + x.beu);
    const most = Math.max(0, ...per.values());
    const kExp = tierK(lvl, rec.job_tier) * R.knobOf(rec, e.variant === 'support' ? 'support' : rec.path);
    const mulBad = strikes.filter((x) => Math.abs(x.mul / x.beu - kExp * (rec.slot === 'ult' ? 1 : .8)) > 1e-6 * kExp && x.beu > 0).length;
    const firstStrike = strikes[0]?.t ?? null, firstLaunch = mine.find((x) => x.type === 'launch')?.t ?? null, firstSt = mine.find((x) => x.type === 'sv2status')?.t ?? null;
    const foeSt = rec.status_effects.filter((x) => !['stealth', 'cleanse', 'decoy', 'revive', 'haste', 'regen', 'shield', 'guard', 'power', 'crit', 'maxhp', 'tenacity', 'lifesteal', 'evade', 'mana', 'reflect', 'immune', 'momentum', 'wrath'].includes(x.status)).map((x) => x.status);
    const gotSt = new Set(mine.filter((x) => x.type === 'sv2status').map((x) => x.k));
    const syn = g.synergy ? foeSt.filter((k) => ['sunder', 'mark', 'expose', 'shock', 'taunt', 'chill', 'blind'].includes(k)).filter((k) => !mine.some((x) => x.type === 'sv2status' && x.k === k && x.has)) : []; // (read as it lands: synergy's clock is g.time)
    const gives = !!rec.buff || rec.status_effects.some((x) => ['haste', 'regen', 'shield', 'guard', 'power', 'crit', 'stealth', 'evade', 'reflect', 'immune', 'tenacity', 'lifesteal', 'maxhp', 'momentum', 'wrath', 'mana'].includes(x.status)) || rec.category === 'Shield' || (rec.category === 'Heal' && !!(rec.damage_or_heal_scaling?.ticks || rec.damage_or_heal_scaling?.every || rec.damage_or_heal_scaling?.hot)) || e.variant === 'support'; // (an instant heal: a number, no tile)
    const times = phaseTimes(rec.animation_spec), hf = rec.animation_spec.hit_frame_s;
    const cdWant = rec.slot === 'mob' ? R.moveTime(id) : rec.cooldown.seconds;
    out.push({ id, cls: rec.class, shape: rec.vfx_spec.shape, tgt: e.tgt, casted, again, spent, mana: s.mana, manaWant: manaCost(rec.slot === 'ult' ? 250 : manaFor(rec.resource_cost.cost_units || 0, lvl, rec.job_tier), s),
      cd, cdWant: cdWant > 0 ? cdWant * (rec.slot === 'ult' || rec.slot === 'mob' ? 1 : R.CD_RULE_MUL) : castGap(s), gcd, gate: rec.slot === 'mob' ? Math.min(gate, cd) : gate, dmg, budget: rec.damage_or_heal_scaling?.beu_per_target || 0, most, nStrikes: strikes.length + ticks.length, mulBad,
      hf, firstStrike, firstLaunch, firstSt, poseHit: times.hit * rec.cast_time, foeSt, gotSt: [...gotSt], syn, gives, tile, tiles, store });
    p.skillT = -1; p.skillId = null; p.lift = 0; g.skillCore.cancelAll('test');
  }
  for (const f of foes) { f.dead = true; f.rig?.root && (f.rig.root.visible = false); }
  g.enemies = g.enemies.filter((f) => !foes.includes(f)); g.paused = false; p.pos.set(x0, y0, z0);
  return out;
};

function judge(mode, rows, errors) {
  const DT = 1 / 60 + 1e-6, bad = (f) => rows.filter((r) => !f(r)).map((r) => r.id);
  ok(`${mode}: all 226 records cast through castSkill`, rows.length === 226 && rows.every((r) => r.casted), bad((r) => r.casted).slice(0, 8));
  ok(`${mode}: mana = resource_cost (manaFor at her level and the skill's tier; ultimates 250; HALVED, Roy 08.11), and that is what the cast took`, rows.every((r) => r.mana === r.manaWant && Math.abs(r.spent - r.mana) < 1e-9), bad((r) => r.mana === r.manaWant && Math.abs(r.spent - r.mana) < 1e-9).slice(0, 8));
  ok(`${mode}: the shared cast gate closes on every cast (one basic blow) and a second press is refused`, rows.every((r) => Math.abs(r.gcd - r.gate) < 1e-9 && r.gate > 0 && r.again === false), bad((r) => Math.abs(r.gcd - r.gate) < 1e-9 && r.again === false).slice(0, 8));
  ok(`${mode}: cooldown = cooldown.seconds (mobility: the move's own length), an attack's 0 = the pose's wait`, rows.every((r) => Math.abs(r.cd - r.cdWant) < 1e-9), rows.filter((r) => Math.abs(r.cd - r.cdWant) >= 1e-9).slice(0, 6).map((r) => [r.id, r.cd, r.cdWant]));
  const dm = rows.filter((r) => r.dmg);
  ok(`${mode}: every damaging record (${dm.length}) reaches a foe`, dm.every((r) => r.nStrikes > 0), dm.filter((r) => !r.nStrikes).map((r) => r.id + ':' + r.tgt).slice(0, 12));
  ok(`${mode}: damage on one foe stays within the record's budget (beu_per_target)`, dm.every((r) => r.most <= r.budget * 1.02 + .011), dm.filter((r) => r.most > r.budget * 1.02 + .011).map((r) => [r.id, r.most, r.budget]).slice(0, 8));
  ok(`${mode}: each blow's multiplier = beu x tierK x the job's knob x .8 (ultimates x1)`, dm.every((r) => r.mulBad === 0), dm.filter((r) => r.mulBad).map((r) => r.id).slice(0, 8));
  const near = (t, hf) => t != null && t >= hf - 1e-6 && t <= hf + DT;
  const timed = (r) => (r.tgt === 'dash' ? r.firstStrike == null || r.firstStrike <= r.hf + .6 : r.tgt === 'proj' && r.dmg ? near(r.firstLaunch, r.hf) : r.dmg ? near(r.firstStrike, r.hf) : r.firstSt == null || near(r.firstSt, r.hf));
  ok(`${mode}: the hit lands on hit_frame_s (a projectile leaves then; a no-damage cast's statuses then)`, rows.every(timed), rows.filter((r) => !timed(r)).map((r) => [r.id, r.tgt, r.hf, r.firstStrike, r.firstLaunch, r.firstSt]).slice(0, 8));
  ok(`${mode}: the pose's impact key is on hit_frame_s for every record`, rows.every((r) => Math.abs(r.poseHit - r.hf) < 1e-6), bad((r) => Math.abs(r.poseHit - r.hf) < 1e-6).slice(0, 6));
  const st = rows.filter((r) => r.foeSt.length && (r.nStrikes > 0 || !r.dmg));
  ok(`${mode}: every foe status of a record that reached a foe is applied (${st.length} records)`, st.every((r) => r.foeSt.every((k) => r.gotSt.includes(k))), st.filter((r) => !r.foeSt.every((k) => r.gotSt.includes(k))).map((r) => [r.id, r.foeSt, r.gotSt]).slice(0, 8));
  if (mode === 'online') ok('online: the shared statuses are in synergy.js on the foe (sunder, mark, expose, shock, taunt, chill, blind)', st.every((r) => !r.syn.length), st.filter((r) => r.syn.length).map((r) => [r.id, r.syn]).slice(0, 8));
  const gv = rows.filter((r) => r.gives);
  ok(`${mode}: every record that gives her something shows in the Buff Bar as its own tile (${gv.length})`, gv.every((r) => r.tile && r.store && r.tiles === 1), gv.filter((r) => !(r.tile && r.store && r.tiles === 1)).map((r) => [r.id, r.tile, r.store, r.tiles]).slice(0, 8));
  ok(`${mode}: no page errors`, !errors.length, errors.slice(0, 2));
}

for (const mode of ['campaign', 'online']) await section(mode, async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 300, q: '&skillsv2=1' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime, null, { timeout: 120000 });
  const t0 = Date.now(), rows = await page.evaluate(CAST_ALL);
  console.log(`      ${mode}: 226 casts in ${Math.round((Date.now() - t0) / 1000)} s`);
  judge(mode, rows, errors);
  if (mode === 'online') {
    const lk = await page.evaluate(() => {
      const J = __g.jobs; if (!J) return { none: true };
      const R = __g.skillsV2.runtime; R.ensure('war1_thrust'); R.ensure(__g.skillsV2.catalog.jobSkills('warrior', 3)[0].skill_id);
      // her job and tier are jobs.js getters (over the stats it was given at install): stood in for here, put back after
      const dA = Object.getOwnPropertyDescriptor(J, 'active'), dT = Object.getOwnPropertyDescriptor(J, 'tier'); let a = null, b = null, c = null, job = 'archer';
      try {
        Object.defineProperty(J, 'active', { get: () => job, configurable: true }); Object.defineProperty(J, 'tier', { get: () => 1, configurable: true });
        a = J.skillLock('war1_thrust');
        job = 'warrior'; b = J.skillLock('war1_thrust'); c = J.skillLock(__g.skillsV2.catalog.jobSkills('warrior', 3)[0].skill_id);
      } finally { Object.defineProperty(J, 'active', dA); Object.defineProperty(J, 'tier', dT); }
      return { wrapped: !!J.skillLock._sv2, a, b, c };
    });
    ok('online: a v2 skill is locked to its own job and tier (jobs.js skillLock)', lk.none || (lk.wrapped && lk.a === 'job' && lk.b === null && lk.c === 'tier'), lk);
  }
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ mobility (Roy 05.11)
// a mobility skill's cooldown is its own move: cast again mid-move is refused, right after the move it is allowed
await section('mob', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 300, q: '&skillsv2=1' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.runtime, null, { timeout: 120000 });
  const rows = await page.evaluate(async () => {
    const g = __g, A = g.skillsV2, R = A.runtime, { castSkill } = await import('/js/skills.js'), { phaseTimes } = await import('/js/skillsv2/poses.js');
    const p = g.player, H = g.hero, dt = 1 / 60, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z;
    g.paused = true; g.godmode = true;
    const step = (sec) => { for (let i = 0; i < Math.round(sec / dt); i++) { g.time += dt; g.skillFx.update(dt, null); for (const k in H.cds) H.cds[k] = Math.max(0, H.cds[k] - dt); H.gcd = Math.max(0, (H.gcd || 0) - dt); } };
    const out = [];
    for (const rec of A.catalog.SKILLS.filter((r) => r.slot === 'mob')) {
      const id = rec.skill_id; R.learn(id);
      p.pos.set(x0, y0, z0); p.skillT = -1; p.skillId = null; p.atk = -1; p.roll = -1; H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 5000);
      const a = castSkill(g, id), cd = H.cds[id], gcd = H.gcd, mt = R.moveTime(id), tot = phaseTimes(rec.animation_spec).total;
      step(mt / 2); const mid = castSkill(g, id);
      step(Math.max(0, cd - Math.round(mt / 2 / dt) * dt) + dt); const done = H.cds[id], after = castSkill(g, id);
      out.push({ id, a, cd, mt, tot, ct: rec.cast_time, dur: rec.duration || 0, gcd, mid, done, after, catCd: rec.cooldown.seconds });
      g.skillCore.cancelAll('test'); p.skillT = -1; p.skillId = null;
    }
    g.paused = false; p.pos.set(x0, y0, z0);
    return out;
  });
  const bad = (f) => rows.filter((r) => !f(r)).map((r) => r.id);
  ok(`mob: all ${rows.length} mobility skills cast`, rows.length === 20 && rows.every((r) => r.a), bad((r) => r.a));
  ok('mob: the cooldown is the move: the pose\'s whole phase time, the cast time and a sustained move\'s duration, never less', rows.every((r) => Math.abs(r.cd - r.mt) < 1e-9 && r.cd >= r.tot - 1e-9 && r.cd >= r.ct - 1e-9 && r.cd >= r.dur - 1e-9), rows.map((r) => [r.id, r.cd, r.tot, r.ct, r.dur]).slice(0, 6));
  ok('mob: no longer the catalog\'s 6-12 s', rows.every((r) => r.cd < r.catCd), rows.map((r) => [r.id, r.cd, r.catCd]).slice(0, 4));
  ok('mob: the shared gate closes no longer than the move', rows.every((r) => r.gcd <= r.cd + 1e-9), rows.map((r) => [r.id, r.gcd, r.cd]).slice(0, 4));
  ok('mob: cast again mid-move is refused', rows.every((r) => r.mid === false), bad((r) => r.mid === false));
  ok('mob: cast again right after the move is allowed', rows.every((r) => r.done === 0 && r.after === true), rows.filter((r) => !(r.done === 0 && r.after === true)).map((r) => [r.id, r.done, r.after]));
  ok('mob: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// ------------------------------------------------------------------------------------------------ two clients over the wire
await section('net', async () => {
  const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b', C: '00000000-0000-4000-8000-00000000000c' };
  const NAME = { A: 'Alkmene', B: 'Bias', C: 'Kreon' };
  const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {}, acts = [];
  const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
  const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
  function bus(name, m) {
    const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
    if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
    else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
    else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
    else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
    else if (m.t === 'bc') {
      try { if (m.event === 'st') { const e = JSON.parse(m.payload.d).e; if (e) acts.push([name, Date.now(), e]); } } catch { /* */ }
      for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
    }
  }
  function rpc(name, fn, a) {
    if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
    if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
    if (fn === 'rt_guilds') return [];
    return null;
  }
  const STUB = ({ me, name }) => {
    if (!/^https?:$/.test(location.protocol)) return;
    const bus = (m) => window.__bus(m);
    class FakeCh {
      constructor(sock, topic, opts) { this.sock = sock; this.topic = topic; this.opts = opts; this.hs = []; this.state = {}; this.st = 'closed'; }
      on(type, filter, cb) { this.hs.push([type, filter, cb]); return this; }
      subscribe(cb) { this.cb = cb; this.sock.chans.add(this); this.join(); return this; }
      join() { bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (!this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); }
      async send({ event, payload }) { if (this.st !== 'joined') return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
      async track(meta) { if (this.st !== 'joined') return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
      presenceState() { return this.state; }
      in(m) { if (this.st !== 'joined') return; if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload }); if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); } }
    }
    class FakeRC {
      constructor() { this.chans = new Set(); window.__sock = this; }
      async setAuth() {} channel(topic, opts) { return new FakeCh(this, topic, opts); }
      removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
      disconnect() { for (const c of [...this.chans]) this.removeChannel(c); } isConnected() { return true; } connect() {}
    }
    window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
    (async () => {
      const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
      Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
      R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
    })();
  };
  const open = async (name, extra) => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
    await ctx.exposeBinding('__bus', (src, m) => bus(name, m)); await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a));
    await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
    const page = await ctx.newPage(); pages[name] = page; const errors = [];
    page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)); });
    await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11&mode=online${extra}`, { timeout: 300000 });
    await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
    return { name, page, ctx, errors };
  };
  const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
  const [A, B, C] = await Promise.all([open('A', '&dx=45&dz=10&skillsv2=1'), open('B', '&dx=49&dz=12&skillsv2=1'), open('C', '&dx=47&dz=13')]);
  for (const P of [A, B, C]) await P.page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.lull = 1e9; });
  await until(A.page, () => !!__g.skillsV2?.runtime, null, 60);
  const seen = await Promise.all([B, C].map((P) => until(P.page, (id) => { const a = window.__rt?.layer?.avatars?.get?.(id); return !!a && a.shown && !!__g.remoteFx; }, ID.A, 150)));
  ok('net: B and C see A in the world', seen.every(Boolean), seen);
  // (net.js wraps B's remotefx and receive hook from its own beat, after the runtime: watch them only once both are in place,
  // or under load the test's watcher sits under net's wrap and never sees the v2 call net.js replays; as in skillsv2_net.mjs)
  await until(B.page, () => !!__g.remoteFx?._sv2net && !!window.__rt?.hooks?.onState?._sv2net, null, 60);
  for (const P of [B, C]) await P.page.evaluate(async () => { const M = await import('/js/online/remotefx.js'); M.RFX.perSecond = 1e9; M.RFX.perPlayerGap = 0; const fx = __g.remoteFx; window.__calls = []; const f = fx.skill; fx.skill = (cid, a, id, dx, dz) => { const r = f(cid, a, id, dx, dz); window.__calls.push([id, r]); return r; }; });
  const noLegacy = await A.page.evaluate(() => __g.skillsV2.catalog.SKILLS.find((r) => !r.legacy_ids.length && r.cast_time >= .5 && r.slot === 'core' && r.class === 'warrior')?.skill_id);
  const results = [];
  for (const id of ['war1_thrust', noLegacy]) {
    const n0 = acts.length;
    const r = await A.page.evaluate((id) => { const g = __g, H = g.hero; g.skillsV2.runtime.learn(id); g.townPeace = false; H.mp = H.maxMp; H.cds = {}; H.gcd = 0; const p = g.player; p.skillT = -1; p.atk = -1; p.roll = -1; p.drinkT = -1; return g.castSkillId(id); }, id);
    const rec = await A.page.evaluate((id) => { const r = __g.skillsV2.catalog.skill(id); return { legacy: r.legacy_ids[0] || null, lang: r.animation_spec.pose, base: __g.skillsV2.runtime.poseFor(id).pose.base }; }, id);
    const gotB = await until(B.page, (id) => window.__calls.some((c) => c[0] === id && c[1] === true), id, 20);
    const posedB = await until(B.page, ([cid, lang]) => { const a = __rt.layer.avatars.get(cid); return a?.rig?._sv2At?.lang === lang; }, [ID.A, rec.lang], 20);
    const wantC = rec.legacy || id, gotC = await until(C.page, (id) => window.__calls.some((c) => c[0] === id), wantC, 20);
    const cOk = await C.page.evaluate((id) => window.__calls.find((c) => c[0] === id)?.[1], wantC);
    await sleep(1500);
    const mine = acts.slice(n0).filter((a) => a[0] === 'A'), kAct = mine.filter((a) => a[2][1] === 'k'), sAct = mine.filter((a) => a[2][1] === 's');
    results.push({ id, cast: r, rec, gotB, posedB, gotC, cOk, kActs: kAct.map((a) => a[2]), sActs: sAct.length });
  }
  console.log('      net:', JSON.stringify(results));
  const [w, n] = results;
  ok('net: A\'s v2 cast goes out once as [n, k, legacy id, dx, dz, base pose, dur, v2 id] and no second pose act', w.cast && w.kActs.length === 1 && w.kActs[0][2] === w.rec.legacy && w.kActs[0][7] === w.id && w.kActs[0][5] === w.rec.base && w.sActs === 0, w);
  ok('net: B (switch on) draws the v2 skill and plays its v2 pose on A\'s body', w.gotB && w.posedB, w);
  ok('net: C (switch off) draws the legacy skill (the old look, as on master)', w.gotC && w.cOk === true, w);
  ok('net: a v2 record with no legacy id goes out with its own id; B draws it and poses A, C draws nothing (as today)', !!n && n.cast && n.kActs[0]?.[2] === n.id && n.gotB && n.posedB && n.gotC && n.cOk === false, n);
  for (const P of [A, B, C]) ok('net: no page errors on ' + P.name, P.errors.length === 0, P.errors.slice(0, 2));
  for (const P of [A, B, C]) await P.ctx.close();
});

await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\nskillsv2_runtime: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
