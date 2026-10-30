// BETA ONLINE JOBS (Roy 30.10: "צריך שלכל עבודה יהיה את הMOBILITY סקיל שלה ... MOBILITY סקיל צריך להיות סקיל של עבודה 2 בכל
// מקצוע"): each job's own move at its tier 2 (js/online/jobs/mobility.js, mobility_data.js).
//   table     each job has exactly one, at tier 2, in the job lock's table (jobskills.js) at its tier's first level; no damage
//   play      online, one page, the four jobs in turn (the stand-in server, js/online/jobsdev.js): locked before job 2 and for
//             another job; never sold at the hall (Roy 30.10: the Herald's Road is the only way); on open ground it carries her its distance (the archer's and the mage's
//             to where they were shown they would land) with its mana and its cooldown (20% off: not an ultimate); against a
//             wall she stops short of it and never goes through; at the water's edge she stays on the shore; mid-fight (a
//             swing cut, foes on her) it goes; the warrior ploughs a foe aside, the rogue trips one; the pose is the other
//             players' too (avatars.js plays the skill's anim on the same animateRig); no page errors
//   pad       the controller (gamepad.js): the left stick faces her, Y casts skill 1: she goes the way the stick points
//   media     (only when asked: node tests/jobs_mobility.mjs media) a frame strip and a GIF of each to MEDIA (default the scratchpad)
//   quest     (Roy 30.10: "a 4-stage quest combining 4 different cities ... a mini-boss ... all jobs do the same quest") the Herald's
//             Road (js/online/jobs/mobility_quest.js): the table (4 stages, 4 cities, every place and foe real, the mini-boss, EXP inside
//             the level-40 road's), its pace (~90 min by the online pacing numbers); then for each job: Chiron offers it at job 2 /
//             level 40 (not before), all 4 stages walked through the quests' own hooks (the towns' people talked to, the herms and
//             the tripod used, kills sent to onKill, the Navel visited, the bag's chest opened, Podarge fought and felled), the
//             record saved mid-way comes back on a new Quests, and at the end she holds her own job's move and no other's
//   node tests/jobs_mobility.mjs [table|play|pad|quest|media]   Env: PORT (9761), JOBS (warrior,archer,rogue,mage), MEDIA
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const only = process.argv.slice(2), want = (s) => (!only.length && s !== 'media') || only.includes(s);
const PORT = +(process.env.PORT || 9761), JOBS = (process.env.JOBS || 'warrior,archer,rogue,mage').split(',');
const MEDIA = process.env.MEDIA || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/mobility-media';
const { MOB, MOB_OF } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobs/mobility_data.js')).href);
const SKILLS_ANIM = { war_ajax_rush: 'mob_towerrush', arc_hind_tether: 'mob_tether', rog_echidna_slide: 'mob_slide', mag_iris_bridge: 'mob_rainbow' };
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };

// ------------------------------------------------------------------------------------------------ table
if (want('table')) {
  const { JOB_SKILLS } = await import(pathToFileURL(path.join(ROOT, 'js/online/jobskills.js')).href);
  for (const job of ['warrior', 'archer', 'rogue', 'mage']) {
    const ids = Object.keys(MOB).filter((id) => MOB[id].job === job), id = ids[0], J = JOB_SKILLS[id];
    ok(`table: the ${job} has one move (${id}), at tier 2 in the job lock's table, from level 40, no path`, ids.length === 1 && MOB_OF[job] === id && J?.job === job && J.tier === 2 && J.lvl === 40 && !J.path && !J.ult, J);
    ok(`table: ${id}: a move, not a blow (beu 0), not an ultimate, a cooldown and a mana cost`, MOB[id].beu === 0 && MOB[id].cd > 0 && MOB[id].cost > 0 && MOB[id].dist >= 8 && MOB[id].name.he && MOB[id].name.en);
  }
}

// ------------------------------------------------------------------------------------------------ the page's helpers
const KIT = `window.__M = (() => {
  const g = __g;
  if (!window.__pad) { const pad = window.__pad = { id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad, null, null, null]; }
  const clear = () => { for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0; };
  // a spot on open ground with a clear run of 'need' m in direction a (no wall, no deep water), searched round (x, z)
  const open = async (x0, z0, need) => {
    const { reach } = g.jobMobility, w = g.world;
    for (let r = 0; r < 120; r += 6) for (let i = 0; i < 12; i++) { const x = x0 + Math.sin(i * 2.4) * r, z = z0 + Math.cos(i * 2.4) * r;
      if (w.depthAt(x, z) > .1 || w.collide?.blocked?.(x, z, .5) || g.townAt?.(x, z)) continue;
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (reach(g, { x, z }, Math.sin(a), Math.cos(a), need + 2) >= need + 2) {
        let ok = true; for (let s = 0; s <= need + 1; s += .5) { const gy = w.ground(x + Math.sin(a) * s, z + Math.cos(a) * s), gy0 = w.ground(x, z); if (Math.abs(gy - gy0) > 1.2) { ok = false; break; } }
        if (ok) return { x, z, a }; } } }
    return null;
  };
  // a spot 'd' m in front of a wall (a collider or a realm's rock) and the direction to it
  const wall = async (x0, z0, d) => {
    const { blockedAt } = await import('/js/skillcore.js'), w = g.world;
    for (let r = 0; r < 400; r += 4) for (let i = 0; i < 24; i++) { const x = x0 + Math.sin(i * 2.4) * r, z = z0 + Math.cos(i * 2.4) * r;
      if (w.depthAt(x, z) > .1 || blockedAt(g, x, z) || w.collide?.blocked?.(x, z, .6) || g.townAt?.(x, z)) continue;
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); let hit = -1;
        for (let s = .5; s <= d + 1.5; s += .25) if (blockedAt(g, x + dx * s, z + dz * s)) { hit = s; break; }
        if (hit >= d - .5 && hit <= d + 1) { let free = true; for (let s = 0; s < hit - .3; s += .25) { const xx = x + dx * s, zz = z + dz * s; if (w.depthAt(xx, zz) > .3 || Math.abs(w.ground(xx, zz) - w.ground(x, z)) > 1) { free = false; break; } } if (free) return { x, z, a, wall: hit }; } } }
    return null;
  };
  // a spot on dry land 'd' m from deep water, facing it
  const shore = async (x0, z0, d) => {
    const w = g.world;
    for (let r = 0; r < 600; r += 5) for (let i = 0; i < 24; i++) { const x = x0 + Math.sin(i * 2.4) * r, z = z0 + Math.cos(i * 2.4) * r;
      if (w.depthAt(x, z) > 0 || w.collide?.blocked?.(x, z, .6) || g.townAt?.(x, z)) continue;
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); let hit = -1;
        for (let s = .5; s <= d + 1.5; s += .25) if (w.depthAt(x + dx * s, z + dz * s) > 1.2) { hit = s; break; }
        if (hit >= d - .5 && hit <= d + 1) return { x, z, a, water: hit }; } }
    return null;
  };
  const cast = async (id, at, o = {}) => {
    const H = g.hero, p = g.player;
    const tw = (secs) => new Promise((res) => { const t0 = g.time; const f = () => (g.time >= t0 + secs ? res() : setTimeout(f, 30)); f(); });
    if (at && !at.stay) { await g.teleport(at.x, at.z); await tw(.5); }
    if (at) p.facing = at.a;
    if (o.swing) { const pad = window.__pad; pad.buttons[0] = { pressed: true, value: 1 }; await tw(.05); pad.buttons[0] = { pressed: false, value: 0 }; await tw(.08); p.facing = at.a; }
    const swung = p.atk >= 0;
    H.cds = {}; H.mp = H.maxMp; p.skillT = -1; p.inv = 0; g.godmode = true; H.hp = H.maxHp;
    const from = { x: p.pos.x, z: p.pos.z, f: p.facing }, mp0 = H.mp, before = (await import('/js/skillcore.js'));
    let cast = null; const off = g.skillCore.on((ev) => { if (ev.type === 'windup' && ev.cast.id === id) cast = ev.cast; });
    const okCast = g.castSkillId(id);
    window.__last = { id, from, okCast, mp: Math.round(mp0 - H.mp), cd: H.cds[id] || 0, get cast() { return cast; }, off, anim: p.skillAnim, swingCut: o.swing ? p.atk < 0 : null };
    window.__last.swung = swung;
    return { okCast, mp: Math.round(mp0 - H.mp), cd: +(H.cds[id] || 0).toFixed(2), anim: p.skillAnim, swung, swingCut: o.swing ? p.atk < 0 : null, why: okCast ? null : { peace: !!g.townPeace, lock: g.jobs.skillLock(id), mp: H.mp, need: (window.__S || {})[id], skillT: p.skillT, unarmed: !!p.rig.unarmed, swimming: !!p.swimming, mounted: !!p.mounted, state: g.state } };
  };
  const after = () => { const g = __g, p = g.player, L = window.__last; L.off?.(); const c = L.cast, w = g.world;
    const d = Math.hypot(p.pos.x - L.from.x, p.pos.z - L.from.z), along = (p.pos.x - L.from.x) * Math.sin(L.from.f) + (p.pos.z - L.from.z) * Math.cos(L.from.f);
    return { d: +d.toFixed(2), along: +along.toFixed(2), flags: c ? { ...c.flags } : null, depth: +w.depthAt(p.pos.x, p.pos.z).toFixed(2), lift: p.lift || 0, swimming: !!p.swimming, skillMove: p.skillMove }; };
  return { clear, open, wall, shore, cast, after };
})();`;

const asJob = (page, job) => freshServer(page, { level: 60, jobs: { [job]: { level: 60, exp: 0, tier: 2, path: job === 'mage' ? 'hecate' : null, alloc: {}, frac: 0 } }, active: job });
const arm = (page, job) => page.evaluate(async (job) => {
  const g = __g, H = g.hero, p = g.player, C = await import('/js/catalog.js'), A = g.jobArms, L = 60;
  const cat = { warrior: 'sword', archer: 'bow', rogue: 'dagger', mage: 'staff' }[job];
  let wpn = null; try { wpn = C.makeId(A.baseAtLevel(cat, L), L, 0); C.resolve(wpn); } catch { /* the job's starter then */ }
  if (wpn) { if (!H.weapons.includes(wpn)) H.weapons.push(wpn); p.equip(wpn); }
  if (job === 'archer') { const ar = A.namedId('arc_bronze_arrows'); C.resolve(ar); if (!H.gearOwned.includes(ar)) H.gearOwned.push(ar); H.wear(ar); p.wearGear(); }
  g.jobs.refresh(); g.jobT1.refresh(true);
  return { style: H.W?.style, weapon: H.weapon, arrows: g.jobs.arrowsOn?.() };
}, job);

async function frameStrip(page, id, at) {
  const dir = path.join(MEDIA, id); await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
  await page.evaluate(async ([id, at]) => { const g = __g; await g.teleport(at.x, at.z); g.player.facing = at.a; if (g.cam) g.cam.zoom = .6;
    document.querySelectorAll('body *').forEach((el) => { if (el.tagName === 'CANVAS' || el.querySelector('canvas') || el.closest('[data-mob-hid]')) return; const ps = getComputedStyle(el).position; if (ps === 'fixed' || ps === 'absolute') { el.dataset.mobHid = el.style.visibility; el.style.visibility = 'hidden'; } }); }, [id, at]);
  await gwait(page, 1);
  await page.evaluate(async ([id, at]) => { const M = window.__M, g = __g; if (id === 'war_ajax_rush' || id === 'rog_echidna_slide') { for (let i = 0; i < 2; i++) { const p = g.player, e = g.spawnEnemy('skeleton', p.pos.x + Math.sin(at.a) * (3 + i * 2.5) + Math.cos(at.a) * (i ? .6 : -.4), p.pos.z + Math.cos(at.a) * (3 + i * 2.5), { level: 60, spawnFx: false }); e.maxHp = e.hp = 1e7; e.update = () => {}; } }
    Object.defineProperty(g, 'timeK', { get: () => .25, set() {}, configurable: true }); // (slow motion for the pictures: each screenshot takes real time)
    await M.cast(id, { ...at, stay: true }); }, [id, at]);
  const n = 14, clip = { x: 180, y: 130, width: 600, height: 400 };
  for (let i = 0; i < n; i++) { const b = await page.screenshot({ clip }); await writeFile(path.join(dir, `f${String(i).padStart(2, '0')}.png`), b); await gwait(page, .065); }
  await page.evaluate(() => { const g = __g; delete g.timeK; g.timeK = 1; document.querySelectorAll('[data-mob-hid]').forEach((el) => { el.style.visibility = el.dataset.mobHid; delete el.dataset.mobHid; }); });
  // a strip (6 frames, every other) and a GIF of all fourteen
  execFileSync('convert', [...[0, 2, 4, 6, 8, 10].map((i) => path.join(dir, `f${String(i).padStart(2, '0')}.png`)), '-resize', '400x', '+append', path.join(MEDIA, `${id}-strip.png`)]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '7', '-i', path.join(dir, 'f%02d.png'), '-vf', 'scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', path.join(MEDIA, `${id}.gif`)]);
  await page.evaluate(() => window.__M.clear());
}

if (want('play') || want('pad') || want('media')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { lvl: 60, w: 960, h: 540, label: 'mobility' });
    await quiet(page); await page.addScriptTag({ content: KIT });
    const home = await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; return { x: q[0], z: q[1] }; });
    const results = {};
    for (const job of JOBS) {
      const id = MOB_OF[job], M = MOB[id];
      if (want('play')) {
        // ---- locks: before job 2 (job 1 of the same job) the tier, for another job the job
        await freshServer(page, { level: 39, jobs: { [job]: { level: 39, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: job });
        const lock1 = await page.evaluate((id) => { const H = __g.hero; if (!H.skills.includes(id)) H.skills.push(id); return __g.jobs.skillLock(id); }, id);
        await asJob(page, job); const wear = await arm(page, job);
        const st = await page.evaluate(([id, job]) => { const g = __g, J = g.jobs, others = Object.entries(g.jobMobility.MOB).filter(([, m]) => m.job !== job).map(([k]) => k), H = g.hero;
          for (const k of [id, ...others]) if (!H.skills.includes(k)) H.skills.push(k);
          const P = g.jobPlaces?.people, tr = { warrior: 'enyo', archer: 'iphigenia', rogue: 'agamede', mage: 'sibyl' }[job], npc = P?.list?.find((p) => p.key === tr)?.shop, offer = npc ? g.shops.stock(npc).find((o) => o.id === id) : null;
          return { tier: J.tier, active: J.active, lock: J.skillLock(id), other: others.map((k) => J.skillLock(k)), trainerN: npc ? g.shops.stock(npc).length : 0, offer: offer && { tier: offer.tier, min: offer.min, can: offer.can !== false, note: offer.note?.en || null, name: offer.name?.en } }; }, [id, job]);
        ok(`${job}: ${id} is locked for a job-1 ${job} ('tier'), free at job 2, locked for the other three jobs ('job')`, lock1 === 'tier' && st.tier === 2 && st.active === job && st.lock === null && st.other.every((x) => x === 'job'), { lock1, ...st, wear });
        ok(`${job}: ${id} is not sold at the hall (the Herald's Road is the only way to it)`, !st.offer && st.trainerN > 0, st);
        // ---- open ground: the whole distance, its mana and cooldown
        const at = await page.evaluate(([x, z, d]) => window.__M.open(x, z, d), [home.x, home.z, M.dist]);
        const c1 = await page.evaluate(([id, at]) => window.__M.cast(id, at), [id, at]);
        await gwait(page, 1.6); const r1 = await page.evaluate(() => window.__M.after());
        const want1 = r1.flags?.planned ?? M.dist;
        const mana = await page.evaluate(async (id) => { const { SKILLS } = await import('/js/weapons.js'), { manaFor } = await import('/js/online/jobt1data.js'), m = __g.jobMobility.MOB[id]; return { mana: SKILLS[id].mana, want: manaFor(m.cost, __g.hero.level, 2), cd: SKILLS[id].cd }; }, id);
        ok(`${job}: ${id} on open ground carries her ${r1.d} m (wanted ${want1}), back on the ground`, c1.okCast && r1.d >= want1 * .85 && r1.d <= want1 + 1.2 && r1.along > want1 * .8 && !r1.lift, { at, c1, r1 });
        ok(`${job}: ${id} costs its mana (${c1.mp} = ${mana.want}, job level 60) and its cooldown is the table's x .8 (${c1.cd} = ${M.cd} x .8)`, c1.mp === mana.want && mana.mana === mana.want && Math.abs(c1.cd - M.cd * .8) < .05 && Math.abs(mana.cd - M.cd * .8) < .01, { c1, mana });
        ok(`${job}: ${id}'s pose (${c1.anim}) is its own, sent to the others as the skill's anim`, c1.anim === SKILLS_ANIM[id]);
        // ---- a cast again before the cooldown: refused
        const again = await page.evaluate((id) => { const H = __g.hero; H.cds[id] = 3; H.mp = H.maxMp; return __g.castSkillId(id); }, id);
        ok(`${job}: ${id} again inside its cooldown: refused`, again === false);
        // ---- a wall 4 m ahead: she stops short of it, on her side
        const wl = await page.evaluate(([x, z]) => window.__M.wall(x, z, 4), [home.x, home.z]);
        if (!wl) ok(`${job}: (no wall found near the road for the wall check)`, false);
        else {
          await page.evaluate(([id, at]) => window.__M.cast(id, at), [id, wl]); await gwait(page, 1.6);
          const r2 = await page.evaluate(() => window.__M.after());
          const inside = await page.evaluate(async () => { const { blockedAt } = await import('/js/skillcore.js'); const p = __g.player; return blockedAt(__g, p.pos.x, p.pos.z); });
          ok(`${job}: ${id} into a wall ${wl.wall} m ahead: she stops short of it (${r2.along} m) and is never inside it or past it`, r2.along < wl.wall && r2.along > wl.wall - 3.2 && !inside, { wl, r2 });
          results[job + '_wall'] = r2;
        }
        // ---- the water's edge: she stays on the shore
        const sh = await page.evaluate(([x, z]) => window.__M.shore(x, z, 4), [home.x, home.z]);
        if (!sh) ok(`${job}: (no shore found for the water check)`, true);
        else {
          const c3 = await page.evaluate(([id, at]) => window.__M.cast(id, at), [id, sh]); await gwait(page, 1.6);
          const r3 = await page.evaluate(() => window.__M.after());
          ok(`${job}: ${id} toward deep water ${sh.water} m ahead: she goes to the shore (${r3.along} m) and stays on it (depth ${r3.depth}, not swimming)`, c3.okCast && r3.along > .3 && r3.depth <= .75 && !r3.swimming && r3.along < sh.water + .3, { sh, c3, r3 });
        }
        // ---- mid-fight: a swing cut, foes round her; the warrior ploughs one aside, the rogue trips one
        const at2 = await page.evaluate(([x, z, d]) => window.__M.open(x, z, d), [home.x, home.z, M.dist]);
        await page.evaluate(async (at) => { await __g.teleport(at.x, at.z); }, at2); await gwait(page, .5);
        // a foe pinned in her way (the warrior's shield meets it, the rogue slides past it) and one behind her, both on her
        const foe = await page.evaluate(([id, at]) => { const g = __g, p = g.player; window.__M.clear(); p.facing = at.a; const side = id === 'rog_echidna_slide' ? .5 : 0;
          const fx = p.pos.x + Math.sin(at.a) * 2.6 + Math.cos(at.a) * side, fz = p.pos.z + Math.cos(at.a) * 2.6 - Math.sin(at.a) * side; const e = g.spawnEnemy('skeleton', fx, fz, { level: 60, spawnFx: false }); e.maxHp = e.hp = 1e7; e.state = 'chase';
          const e2 = g.spawnEnemy('skeleton', p.pos.x - Math.sin(at.a) * 1.2 + Math.cos(at.a) * 2.8, p.pos.z - Math.cos(at.a) * 1.2 - Math.sin(at.a) * 2.8, { level: 60, spawnFx: false }); e2.maxHp = e2.hp = 1e7; e2.state = 'chase'; window.__foe = e; return { x: fx, z: fz }; }, [id, at2]);
        const c4 = await page.evaluate(async ([id, at]) => { const gp = await import('/js/gamepad.js'); gp.setPad(true); const r = await window.__M.cast(id, { a: at.a, stay: true }, { swing: true }); gp.setPad(false); return r; }, [id, at2]);
        await gwait(page, 1.8); const r4 = await page.evaluate(() => ({ ...window.__M.after(), foe: { x: window.__foe.pos.x, z: window.__foe.pos.z } }));
        const foeMoved = Math.hypot(r4.foe.x - foe.x, r4.foe.z - foe.z);
        ok(`${job}: ${id} mid-fight (a swing cut, two foes on her): it goes (${r4.d} m)`, c4.okCast && c4.swung && c4.swingCut && r4.d > 3 && r4.along > 3, { c4, r4 });
        if (job === 'warrior') ok(`warrior: the Tower Rush carried the foe in its way and threw it aside (${r4.flags?.carried} carried, it moved ${foeMoved.toFixed(1)} m)`, r4.flags?.carried >= 1 && foeMoved > 2, { flags: r4.flags, foeMoved });
        if (job === 'rogue') ok(`rogue: Echidna's Slide tripped the foes she slid past (${r4.flags?.tripped})`, r4.flags?.tripped >= 1, r4.flags);
        if (job === 'archer') ok('archer: the Hind\'s swiftness after the landing (+25% speed)', await page.evaluate(() => (__g.skillFx.buffs || []).some((b) => /hind/.test(b.id) && b.until > __g.skillFx.now())), await page.evaluate(() => (__g.skillFx.buffs || []).map((b) => b.id)));
        // ---- the pose as the others see it: avatars.js plays the act's anim on animateRig; one frame of each pose on her rig moves her torso
        const pose = await page.evaluate(async (anim) => { const { animateRig } = await import('/js/models.js'), r = __g.player.rig, T = r.torso; const st = { moving: false, attackT: -1, roll: -1, drink: -1, cheer: -1, skill: { id: anim, t: .5 }, feet: { x: 0, z: 0, fa: 0 } }; let x0 = T.rotation.x, y0 = r.hip.position.y; try { for (let i = 0; i < 20; i++) animateRig(r, .05, st); } catch (e) { return { err: String(e) }; } return { dx: +(T.rotation.x - x0).toFixed(2), hip: +(r.hip.position.y - y0).toFixed(2) }; }, c1.anim);
        ok(`${job}: the ${c1.anim} pose plays on a rig (what the other players' figures do)`, !pose.err && (Math.abs(pose.dx) > .05 || Math.abs(pose.hip) > .05), pose);
        await page.evaluate(() => window.__M.clear());
      }
      if (want('media')) { if (!want('play')) { await asJob(page, job); await arm(page, job); } const at3 = await page.evaluate(([x, z, d]) => window.__M.open(x, z, d), [home.x, home.z, M.dist + 2]); await frameStrip(page, id, at3); console.log('      media', path.join(MEDIA, id + '.gif')); }
      if (want('pad')) {
        if (!want('play')) { await asJob(page, job); await arm(page, job); }
        const at = await page.evaluate(([x, z, d]) => window.__M.open(x, z, d), [home.x, home.z, M.dist]);
        const r = await page.evaluate(async ([id, at]) => {
          const g = __g, p = g.player, H = g.hero, gp = await import('/js/gamepad.js');
          const pad = window.__pad = { id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
          navigator.getGamepads = () => [pad, null, null, null]; gp.setPad(true);
          await g.teleport(at.x, at.z); H.cds = {}; H.mp = H.maxMp; if (!H.skills.includes(id)) H.skills.push(id); H.slots[0] = id; g.syncHud?.(true);
          return { x: p.pos.x, z: p.pos.z };
        }, [id, at]);
        // the stick toward the clear run (screen up/right: the camera's frame), a few frames to turn her, then Y
        const frames = (n) => page.evaluate((n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
        await page.evaluate(([a]) => { const g = __g, yaw = g.cam?.yaw ?? 0; /* the stick in the camera's frame: a world heading a is (sin a, cos a) */ const cx = Math.sin(a), cz = Math.cos(a), sx = Math.cos(yaw), sz = -Math.sin(yaw); const fx = -Math.sin(yaw), fz = -Math.cos(yaw); __pad.axes[0] = cx * sx + cz * sz; __pad.axes[1] = -(cx * fx + cz * fz); }, [at.a]);
        await frames(8); const f0 = await page.evaluate(() => ({ f: __g.player.facing, x: __g.player.pos.x, z: __g.player.pos.z }));
        await page.evaluate(() => { __pad.axes[0] = 0; __pad.axes[1] = 0; __pad.buttons[3] = { pressed: true, value: 1 }; }); await frames(3);
        await page.evaluate(() => { __pad.buttons[3] = { pressed: false, value: 0 }; }); await gwait(page, 1.6);
        const r2 = await page.evaluate(([id, f0]) => { const g = __g, p = g.player; const gp = window.__pad; return { cd: g.hero.cds[id] || 0, d: Math.hypot(p.pos.x - f0.x, p.pos.z - f0.z), along: (p.pos.x - f0.x) * Math.sin(f0.f) + (p.pos.z - f0.z) * Math.cos(f0.f) }; }, [id, f0]);
        await page.evaluate(async () => (await import('/js/gamepad.js')).setPad(false));
        ok(`pad: ${job}: the stick turns her, Y casts ${id}: she goes ${r2.along.toFixed(1)} m the way she faced`, r2.cd > 0 && r2.along > M.dist * .6, { r, f0, r2 });
      }
    }
    ok('no page errors', errors.length === 0, errors.slice(0, 3));
    await page.context().close();
  } finally { await browser.close(); srv.close(); }
}
// ------------------------------------------------------------------------------------------------ quest (the Herald's Road)
if (want('quest')) {
  const srv = await serve(ROOT, PORT + 1), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT + 1, { lvl: 40, w: 960, h: 540, label: 'herald' });
    await quiet(page);
    // ---- the table: 4 stages in 4 different cities, every place and foe real, a mini-boss, the reward follows the job
    const tbl = await page.evaluate(async () => {
      const g = __g, { ETYPES } = await import('/js/entities.js'), T = await import('/js/terrain.js'), { expFor } = await import('/js/pacing.js');
      const HR = g.heraldRoad, q = HR.HQ, bad = [];
      for (const s of q.steps) {
        const pl = s.at || s.who?.place; if (pl && !T.PLACES[pl]) bad.push('place ' + pl);
        for (const t of [...(s.type || []), ...(s.hunt || []), ...(s.guards || []).map((x) => x.type)]) if (!ETYPES[t]) bad.push('type ' + t);
        for (const k of ['he', 'en', 'es']) if (!s.text?.[k]) bad.push('text ' + k);
      }
      const stages = [1, 2, 3, 4].map((n) => { const ss = q.steps.filter((s) => s.stage === n); const c = new Set(ss.map((s) => s.at === 'omphalos' ? 'delphoi' : s.at || s.who?.place)); return { n, steps: ss.length, city: [...c], kinds: ss.map((s) => s.k), kind: T.PLACES[[...c][0]]?.kind }; });
      const war2 = g.quests && (await import('/js/quests.js')).QUESTS.find((x) => x.id === 'q_job_war_2');
      return { bad, stages, every: q.steps.every((s) => s.stage >= 1 && s.stage <= 4), boss: q.steps.filter((s) => s.boss).map((s) => s.id), lvl: q.lvl, tier: q.tier, exp: q.reward.exp, war2: war2?.reward?.exp, ext: !!q.ext, title: q.title, offer: ['he', 'en', 'es'].every((k) => q.offer[k] && q.title[k]), inTable: !!(await import('/js/quests.js')).QUESTS.find((x) => x.id === HR.QID) };
    });
    ok('quest: the Herald\'s Road is in the quests\' table (ext, from level 40 and job 2), its title and offer in he/en/es', tbl.inTable && tbl.ext && tbl.lvl === 40 && tbl.tier === 2 && tbl.offer, tbl.title);
    ok('quest: 4 stages, each in its own city (Thebes, Delphi, Naupaktos, Olympia), every step in a stage', tbl.every && tbl.stages.length === 4 && tbl.stages.every((x) => x.city.length === 1) && new Set(tbl.stages.map((x) => x.city[0])).size === 4 && tbl.stages.map((x) => x.city[0]).join() === 'thebai,delphoi,naupaktos,olympia', tbl.stages);
    ok('quest: each stage opens with a talk to a townsperson there and does something besides', tbl.stages.every((x) => x.kinds[0] === 'talk' && x.steps >= 3), tbl.stages.map((x) => x.kinds.join('/')));
    ok('quest: one mini-boss (Podarge, stage 4); every place, foe and text is real', tbl.boss.join() === 'podarge' && !tbl.bad.length, tbl.bad);
    ok(`quest: its EXP (${tbl.exp}) is the level-40 road's (q_job_war_2: ${tbl.war2}), already inside the server's EXP bucket`, tbl.exp > 0 && tbl.exp === tbl.war2);
    // ---- the pace: ~90 min (20-25 a stage) by the online pacing numbers (README of the estimate: the report / mobility_quest.js)
    {
      const P = await page.evaluate(async () => (await import('/js/online/jobs/mobility_quest.js')).PACE_MIN()); ok(`quest: the pace estimate is ${P?.total} min (stages ${P?.stages?.join(' / ')}): 80-100 in all, 17-27 a stage`, P && P.total >= 80 && P.total <= 100 && P.stages.every((m) => m >= 17 && m <= 27), P);
    }
    const KIT2 = `window.__H = (() => {
      const g = __g, Q = () => g.quests, HR = g.heraldRoad, q = HR.HQ;
      const tw = (secs) => new Promise((res) => { const t0 = g.time; const f = () => (g.time >= t0 + secs ? res() : setTimeout(f, 40)); f(); });
      const until = async (fn, secs = 60) => { const t0 = performance.now(); while (performance.now() - t0 < secs * 1000) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return null; };
      const quietUi = () => { const keep = { say: g.S.say, talk: g.S.talk, offer: g.ui.questOffer }; g.S.say = async () => {}; g.S.talk = async () => {}; g.ui.questOffer = async () => true; return () => { g.S.say = keep.say; g.S.talk = keep.talk; g.ui.questOffer = keep.offer; }; };
      const cur = () => { const s = Q().step(q); return s ? { i: Q().act[q.id].s, k: s.k, id: s.id || null, stage: s.stage, at: s.at || s.who?.place } : null; };
      // one step, played through the quests' own hooks
      async function play() {
        const s = Q().step(q), i = Q().act[q.id].s, out = { i, k: s.k, stage: s.stage };
        const moved = () => !Q().act[q.id] || Q().act[q.id].s !== i;
        if (s.k === 'talk') {
          const T = await import('/js/terrain.js'), pl = T.PLACES[s.who.place]; await g.teleport(pl.x + 6, pl.z + 6); await tw(.5);
          const npc = await until(() => Q().npcFor(s.who), 90); out.npc = !!npc;
          if (npc) { await g.teleport(npc.pos.x + 1.5, npc.pos.z + 1.5); await tw(.3); const back = quietUi(); try { Q().busy = false; npc.talking = false; await Q().talk(npc); } finally { back(); } }
        } else if (s.k === 'use') {
          const sp = Q().spotFor(q, s); await g.teleport(sp.x + 1, sp.z + 1); await tw(.5);
          const rec = Q().placed.get(q.id + ':' + i); out.shrine = !!rec?.feature; rec?.interact?.onUse?.();
        } else if (s.k === 'kill') {
          const c = await import('/js/terrain.js').then((T) => T.PLACES[s.at]); const type = (s.type || s.hunt)[0];
          await g.teleport(c.x + 40, c.z + 40); await tw(.4); out.n = s.n; out.type = type;
          for (let k = 0; k < s.n; k++) Q().onKill({ type, pos: { x: c.x + 30, z: c.z + 30 }, animal: false, dead: true });
        } else if (s.k === 'visit') {
          const T = await import('/js/terrain.js'), pl = T.PLACES[s.at]; await g.teleport(pl.x + 2, pl.z + 2); await tw(1);
        } else if (s.k === 'chest') {
          const sp = Q().spotFor(q, s); await g.teleport(sp.x + 2, sp.z + 2); await tw(.5);
          const c = Q().placed.get(q.id + ':' + i)?.chest; out.chest = !!c;
          await until(() => c && (c.foes.length || c.guardsDone), 30); out.guards = c?.foes?.length || 0;
          for (let k = 0; k < 8 && !moved(); k++) { // (the guards can be called again by the chest's own tick: fell them, then try the lid)
            for (const e of c?.foes || []) if (!e.dead) { e.hp = 1; e.damage?.(1e9, g.player.pos, {}); if (!e.dead) e.die?.(); }
            await tw(.6); c?.interact?.onUse?.(); await until(moved, 3);
          }
          out.lid = c && { opened: !!c.opened, opening: !!c.opening, guardsDone: !!c.guardsDone, prop: !!c.prop, left: c.foes.filter((e) => !e.dead).length };
        } else if (s.k === 'ext' && s.id === 'podarge') {
          const sp = Q().spotFor(q, s); await g.teleport(sp.x + 2, sp.z + 2); await tw(.3);
          out.fight = await until(() => HR.fightState(), 60); out.hero = g.hero.level;
          for (const e of HR.fightFoes()) if (!e.dead) { e.hp = 1; e.damage?.(1e9, g.player.pos, {}); if (!e.dead) e.die?.(); }
        }
        out.moved = !!(await until(moved, 30));
        return out;
      }
      return { cur, play, quietUi, until, tw };
    })();`;
    await page.addScriptTag({ content: KIT2 });
    for (const job of JOBS) {
      const id = MOB_OF[job];
      // ---- job 1 at 40: no offer; job 2 at 40: Chiron offers it
      await freshServer(page, { level: 40, jobs: { [job]: { level: 40, exp: 0, tier: 1, path: null, alloc: {}, frac: 0 } }, active: job });
      const pre = await page.evaluate(() => { const g = __g, H = g.hero, Q = g.quests, ids = Object.keys(g.jobMobility.MOB); H.skills = H.skills.filter((s) => !ids.includes(s)); Q.done.delete('q_herald_road'); delete Q.act.q_herald_road; for (const k of [...Q.placed.keys()]) if (k.startsWith('q_herald_road')) Q.placed.delete(k); for (const k of Object.keys(g.flags)) if (/^chestG?_q_q_herald_road/.test(k)) delete g.flags[k]; Q.spots = {}; return { opt: g.heraldRoad.option({ key: 'chiron', def: { n: { en: 'Chiron', he: 'כירון' } } })?.label?.en || null }; });
      await freshServer(page, { level: 40, jobs: { [job]: { level: 40, exp: 0, tier: 2, path: job === 'mage' ? 'hecate' : null, alloc: {}, frac: 0 } }, active: job });
      await arm(page, job); // (her job's weapon: the archer's move needs a bow)
      const st0 = await page.evaluate(async () => { const g = __g, H = window.__H, opt = g.heraldRoad.option({ key: 'chiron', def: { n: { en: 'Chiron', he: 'כירון' } } }); const back = H.quietUi(); try { await opt?.run(); } finally { back(); } return { label: opt?.label?.en, act: !!g.quests.act.q_herald_road, cur: H.cur(), skill: g.heraldRoad.HQ.reward.skill }; });
      ok(`quest (${job}): no offer at job 1; at job 2, level 40, Chiron gives "The Herald's Road"; its reward shows her own move (${id})`, pre.opt === null && st0.label === "The Herald's Road" && st0.act && st0.cur?.stage === 1 && st0.skill === id, { pre, st0 });
      // ---- the four stages
      const log = [], seen = {}; let saved = null, restored = null;
      for (let k = 0; k < 30; k++) {
        const c = await page.evaluate(() => window.__H.cur()); if (!c) break;
        if (c.stage === 2 && c.k === 'talk' && !saved) { // mid-way: the record the game saves (main.js: quests.state() in the world) comes back on a new Quests
          saved = await page.evaluate(() => JSON.parse(JSON.stringify(__g.quests.state())));
          restored = await page.evaluate(async (rec) => { const g = __g, Q = new g.quests.constructor({ villagers: new Map(), hero: g.hero, flags: {} }, rec); return { s: Q.act.q_herald_road?.s, ext: Q.extStep('q_herald_road'), step: Q.step(g.heraldRoad.HQ)?.stage }; }, saved);
        }
        const r = await page.evaluate(() => window.__H.play()); log.push(r); (seen[r.stage] ||= []).push(r);
        if (!r.moved) break;
      }
      const end = await page.evaluate((job) => { const g = __g, H = g.hero, M = g.jobMobility.MOB; return { done: g.quests.done.has('q_herald_road'), act: !!g.quests.act.q_herald_road, mine: H.skills.filter((s) => M[s]), lock: g.jobs.skillLock(Object.keys(M).find((k) => M[k].job === job)) }; }, job);
      const fails = log.filter((r) => !r.moved || r.npc === false || r.shrine === false);
      ok(`quest (${job}): all 4 stages walked (${log.length} steps: ${[1, 2, 3, 4].map((n) => (seen[n] || []).length).join(' + ')}), every townsperson found and talked to, every step moved on`, end.done && !end.act && !fails.length && [1, 2, 3, 4].every((n) => seen[n]?.length >= 3), { fails, n: log.length });
      const pod = log.find((r) => r.k === 'ext')?.fight;
      if (job === JOBS[0]) ok(`quest: the mini-boss: Podarge rises at her mark (an elite, level ${pod?.level} = hers + 2, x10 health, ${(pod?.foes || 1) - 1} harpies with her) and her fall ends the step`, pod && pod.boss && pod.elite && /Podarge/.test(pod.name) && pod.foes === 3 && pod.level === 42, pod);
      const ch = log.find((r) => r.k === 'chest');
      if (job === JOBS[0]) ok(`quest: Aeolus' bag: its chest on Naupaktos' shore is guarded by harpies (${ch?.guards}) and opens the step`, ch?.chest && ch.guards >= 3 && ch.moved, ch);
      if (job === JOBS[0]) ok(`quest: progress persists: the saved record (step ${saved?.act?.q_herald_road?.s}) comes back on a new Quests at the same step (stage ${restored?.step})`, !!saved && restored?.s === saved.act.q_herald_road.s && restored.step === 2, { restored, act: saved?.act?.q_herald_road });
      ok(`quest (${job}): at the end she holds her own job's move (${id}) and no other job's, free to cast (lock ${end.lock})`, end.mine.length === 1 && end.mine[0] === id && end.lock === null, end);
      // a job she takes up later gets its own move at its job 2, the quest being done (questskills.js)
      if (job === JOBS[JOBS.length - 1]) {
        const other = JOBS.find((j) => j !== job) || 'warrior';
        await freshServer(page, { level: 45, jobs: { [job]: { level: 45, exp: 0, tier: 2, path: job === 'mage' ? 'hecate' : null, alloc: {}, frac: 0 }, [other]: { level: 45, exp: 0, tier: 2, path: other === 'mage' ? 'hecate' : null, alloc: {}, frac: 0 } }, active: other });
        const later = await page.evaluate(async (other) => { const g = __g, M = g.jobMobility.MOB; g.questSkills.reconcile(true); return { act: g.jobs.active, has: g.hero.skills.filter((s) => M[s]) }; }, other);
        ok(`quest: done once, it also gives the move of a job she holds at job 2 later (${other}: ${MOB_OF[other]})`, later.act === other && later.has.includes(MOB_OF[other]), later);
      }
    }
    // the hall never sells any of the four (questskills.js), and they have no price to refund (jobs.js paidPrice)
    const shop = await page.evaluate(async () => { const g = __g, P = g.jobPlaces?.people, M = g.jobMobility.MOB, { paidPrice } = await import('/js/online/jobs.js'); const out = {}; for (const k of ['enyo', 'iphigenia', 'agamede', 'sibyl']) { const n = P?.list?.find((p) => p.key === k)?.shop; out[k] = n ? g.shops.stock(n).filter((o) => M[o.id]).length : -1; } return { out, price: Object.keys(M).map((id) => paidPrice(id)) }; });
    ok('quest: no hall trainer lists any of the four moves; none has a temple price', Object.values(shop.out).every((n) => n === 0) && shop.price.every((x) => x === 0), shop);
    ok('quest: no page errors', errors.length === 0, errors.slice(0, 3));
    await page.context().close();
  } finally { await browser.close(); srv.close(); }
}
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
