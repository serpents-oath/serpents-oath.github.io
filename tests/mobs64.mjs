// Round 43 (Roy, v42 feedback): monster telegraphs, projectile reach and the player's hit immunity.
//   1. static  TELE_ALPHA = .8 is the one factor (projectiles.js; TELE_K = .8 x TELE_ALPHA) and every telegraph drawn outside
//              TELE_K uses it (deep.js rings, deeprealm.js cracks, kabeiroi.js channel warning, bestiary.js windup glint);
//              HIT_IFRAMES = 1.5 (entities.js) with seg10's mirror; every monster shooter passes its reach; the online shot event
//              carries it
//   2. live, campaign then BETA ONLINE dev start (?mode=online):
//      a. telegraph opacity: a circle, a cone and a lane are drawn at their round-42 opacity x .8 (fill, rim, grow, and the fill
//         after set(1)); a windup glint at .8
//      b. projectile reach: for EVERY ranged monster kind (straight shots), a shot fired with capReach(range, kind) flies no further
//         than range x 1.15 + 1 m (nor its kind's own reach), shrinks over its last metres (fades, no sudden vanish) and is gone;
//         a real Stymphalian bird looses with that reach; online: a shot heard from another page flies the reach it was sent
//         with, and an older page's (no reach) falls back to its monster's range
//      c. hit immunity: 10 arrows reaching her at once = 1 hit (the other 9 poof, the faint shimmer shows); a blow 1.2 s later
//         does nothing, one 1.55 s after the hit lands; swallowed blows never extend it; a guarded blow that chips her starts
//         it; a sting (tick) neither waits for it nor starts it; a pierce goes through
//      d. no page errors
//   PORT=9660 node tests/mobs64.mjs [static|campaign|online]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { serve, browserUp, openGame, quiet, ok, tally, ROOT, sleep } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const PORT = +(process.env.PORT || 9660);
const src = (f) => readFileSync(path.join(ROOT, f), 'utf8');

// ------------------------------------------------------------------------------------------------ 1. static
if (want('static')) {
  const P = src('js/projectiles.js'), E = src('js/entities.js');
  ok('static: TELE_ALPHA = .8, TELE_K = .8 x TELE_ALPHA (round 23 x round 43)', /export const TELE_ALPHA = \.8;/.test(P) && /export const TELE_K = \.8 \* TELE_ALPHA;/.test(P));
  for (const [f, re] of [['js/online/dungeons/deep.js', /opacity: o \* TELE_ALPHA/], ['js/online/dungeons/deeprealm.js', /\* TELE_ALPHA : 0/], ['js/online/dungeons/kabeiroi.js', /\) \* TELE_ALPHA;/], ['js/bestiary.js', /opacity: TELE_ALPHA/]])
    ok(`static: ${f} draws its warning at TELE_ALPHA`, re.test(src(f)));
  ok('static: deep.js rings: all three per-frame opacities x TELE_ALPHA', (src('js/online/dungeons/deep.js').match(/\) \* TELE_ALPHA;/g) || []).length >= 3);
  // telegraph (Roy 20.11): the warnings are one decal layer now (js/telegraph.js), drawn at TELE_K too; the live checks below
  // measure the old meshes, which ?teleold=1 still draws
  ok('static: the telegraph layer is made with TELE_K and multiplies every decal by it', /new TeleLayer\(g, TELE_K\)/.test(P) && /al \*= uK \* alphaK/.test(src('js/telegraph.js')));
  ok('static: HIT_IFRAMES = 1.5, HURT_GRACE = HIT_IFRAMES', /export const HIT_IFRAMES = 1\.5;/.test(E) && /export const HURT_GRACE = HIT_IFRAMES;/.test(E));
  ok('static: seg10 mirrors it (1.5)', /const GRACE = 1\.5;/.test(src('js/skillpacks/seg10.js')));
  ok('static: Enemy aim and the species volley pass reach: capReach(...)', /reach: capReach\(Rg\.max, Rg\.kind\)/.test(E) && /reach: capReach\(A\.max, kind\)/.test(src('js/species/abilities.js')));
  const A = src('js/online/authority.js');
  ok('static: the online shot event carries the reach (sent and heard)', /e\.level \|\| 1, o\.reach > 0/.test(A) && /lv, rch\] = v/.test(A));
}

// ------------------------------------------------------------------------------------------------ 2. live
async function live(mode) {
  const srv = await serve(ROOT, PORT), b = await browserUp();
  const { page, errors } = await openGame(b, PORT, { mode, label: mode, q: '&teleold=1' }); // (the old telegraph meshes: see static)
  await quiet(page);
  await page.evaluate(() => { window.THREE_V = __g.player.pos.constructor; }); // (the game's own THREE.Vector3)
  const L = `${mode}:`;
  // a. telegraphs
  const tel = await page.evaluate(async () => {
    const g = __g, P = await import('./js/projectiles.js'), p = g.player, before = new Set(g.scene.children);
    const grab = () => { const ops = []; for (const o of g.scene.children) if (!before.has(o)) { o.traverse((m) => { if (m.material) ops.push(+m.material.opacity.toFixed(5)); }); before.add(o); } return ops; };
    const x = p.pos.x + 6, z = p.pos.z;
    const c = P.Projectiles.prototype.circle.call(g.proj, x, z, 2); const circle = grab(); c.set(1);
    const fillAfter = (() => { let v = null; g.scene.traverse((m) => { if (m.material && Math.abs(m.material.opacity - .14 * P.TELE_K) < 1e-6) v = m.material.opacity; }); return v; })();
    c.kill();
    const co = P.Projectiles.prototype.cone.call(g.proj, x, z, 0, 5, .5); const cone = grab(); co.kill();
    const la = P.Projectiles.prototype.lane.call(g.proj, x, z, 0, 8, .8, { end: 'cap' }); const lane = grab(); la.kill();
    // a windup glint (bestiary.js): any monster rig that has one
    let glint = null;
    for (const k of ['cyclops', 'skeleton', 'satyr', 'centaur', 'harpy', 'boneArcher', 'gorgonite', 'jackalRaider']) {
      const e = g.spawnEnemy?.(k, p.pos.x + 30, p.pos.z + 30, { spawnFx: false }); if (!e) continue;
      const gl = e.rig?.glints?.[0]; e.dead = true; e.rig.root.visible = false; g.enemies.splice(g.enemies.indexOf(e), 1);
      if (gl) { glint = { k, op: gl.material.opacity }; break; }
    }
    return { TA: P.TELE_ALPHA, TK: P.TELE_K, circle, cone, lane, fillAfter, glint };
  });
  const has = (arr, v) => arr.some((x) => Math.abs(x - v) < 1e-4);
  const K = .8 * .8; // round 23 (.8) x round 43 (.8)
  ok(`${L} TELE_ALPHA .8, TELE_K .64`, tel.TA === .8 && Math.abs(tel.TK - .64) < 1e-9, tel);
  ok(`${L} circle: rim .5, fill .08, grow .22, each x .64 (80% of round 42's x .8)`, [.5, .08, .22].every((v) => has(tel.circle, v * K)), tel.circle);
  ok(`${L} circle filled (set(1)): fill .14 x .64`, tel.fillAfter != null && Math.abs(tel.fillAfter - .14 * K) < 1e-6, tel.fillAfter);
  ok(`${L} cone: rim .5, sides .45, fill .08, grow .22 x .64`, [.5, .45, .08, .22].every((v) => has(tel.cone, v * K)), tel.cone);
  ok(`${L} lane: fill .08, grow .26, edges .38, cap .45 x .64`, [.08, .26, .38, .45].every((v) => has(tel.lane, v * K)), tel.lane);
  ok(`${L} a windup glint at .8 (was 1)`, tel.glint && Math.abs(tel.glint.op - .8) < 1e-6, tel.glint);

  // b. projectile reach, every ranged kind
  const reach = await page.evaluate(async () => {
    const g = __g, P = await import('./js/projectiles.js'), E = await import('./js/entities.js'), p = g.player;
    const godm = g.godmode; g.godmode = true;
    const rows = [], seen = new Map();
    for (const [k, T] of Object.entries(E.ETYPES)) {
      const R = T.ranged; if (!R || !P.SHOTS[R.kind] || P.SHOTS[R.kind].lob) continue;
      const key = R.kind + ':' + R.max; if (seen.has(key)) { rows.push({ k, ...seen.get(key) }); continue; }
      const cap = P.capReach(R.max, R.kind), from = new THREE_V(p.pos.x + 200, g.world.ground(p.pos.x + 200, p.pos.z) + 1.2, p.pos.z);
      // fired away from her, stepped by hand (the realm's own walls aside: a clear line out to sea or plain is not needed: flown distance is what counts)
      const Pr = g.proj.list;
      const shot = P.Projectiles.prototype.fire.call(g.proj, R.kind, from, { x: from.x + 50, z: from.z }, 1, { reach: cap });
      const i = Pr.indexOf(shot); Pr.splice(i, 1); // stepped alone below (not by the game loop)
      const solo = Object.create(g.proj); solo.list = [shot]; solo.kill = function (j) { this.list.splice(j, 1); shot.gone = true; shot.root.removeFromParent(); };
      let maxD = 0, minScale = 1, sAtEnd = 1, t = 0;
      const blocked0 = g.world.collide?.blocked; if (g.world.collide) g.world.collide.blocked = () => false; // (no wall cuts the flight short)
      try {
        while (!shot.gone && t < 6) { P.Projectiles.prototype.update.call(solo, 1 / 60); t += 1 / 60; if (shot.gone) break; const d = Math.hypot(shot.root.position.x - from.x, shot.root.position.z - from.z); maxD = Math.max(maxD, d); minScale = Math.min(minScale, shot.root.scale.x); sAtEnd = shot.root.scale.x; }
      } finally { if (g.world.collide) g.world.collide.blocked = blocked0; }
      const r = { kind: R.kind, homing: !!P.SHOTS[R.kind].homing, max: R.max, before: P.shotReach(R.kind), cap, flew: +maxD.toFixed(2), minScale: +minScale.toFixed(3), sAtEnd: +sAtEnd.toFixed(3), gone: !!shot.gone };
      seen.set(key, r); rows.push({ k, ...r });
    }
    g.godmode = godm;
    return rows;
  }).catch((e) => ({ err: String(e) }));
  if (reach.err) ok(`${L} projectile reach ran`, false, reach.err);
  else {
    ok(`${L} every ranged kind checked (${reach.length} monster kinds)`, reach.length > (mode === 'online' ? 90 : 25), reach.length);
    const bad = reach.filter((r) => !(r.gone && r.flew <= r.max * 1.15 + 1 + .05 && r.flew <= r.before + .05 && (r.homing || r.flew >= Math.min(r.cap, r.before) - 1.2)));
    ok(`${L} every shot flies no further than its range x 1.15 + 1 m (nor its kind's reach), and about that far`, !bad.length, bad.slice(0, 5));
    const nofade = reach.filter((r) => !(r.minScale < .5));
    ok(`${L} every shot shrinks away at the end of its reach (no sudden vanish)`, !nofade.length, nofade.slice(0, 5));
    const birds = reach.filter((r) => /stym|StymBird|StrayBird|Bronze/.test(r.k));
    ok(`${L} the bronze birds: 26.8 m before, 18.25 m now`, birds.length && birds.every((r) => Math.abs(r.cap - 18.25) < .01 && r.before > 26), birds.slice(0, 2));
    if (mode === 'campaign') console.log('      reach table:', JSON.stringify([...new Map(reach.map((r) => [r.kind + ':' + r.max, r])).values()].map((r) => `${r.kind}/${r.max}: ${r.before.toFixed(1)} -> ${r.flew}`)));
  }
  // a real bird looses with that reach
  const bird = await page.evaluate(async () => {
    const g = __g, P = await import('./js/projectiles.js'), p = g.player; g.godmode = false; g.hero.maxHp = Math.max(g.hero.maxHp, 1e6); p.hp = g.hero.hp = g.hero.maxHp;
    const got = []; const F = g.proj.fire; g.proj.fire = function (kind, from, to, dmg, o = {}) { got.push({ kind, reach: o.reach }); return F.call(this, kind, from, to, dmg, o); };
    let e = null; const want = P.capReach((await import('./js/entities.js')).ETYPES.stymphalian.ranged.max, 'bronze');
    for (let k = 0; k < 2 && !got.length; k++) { // (a few tries from round her)
      const a = k * 1.7; e = g.spawnEnemy('stymphalian', p.pos.x + Math.sin(a) * 11, p.pos.z + Math.cos(a) * 11, { spawnFx: false });
      e.state = 'aim'; e.t = e.T.ranged.windup; e.aimA = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z); // (its own aim state, as when it decides to shoot: the AI's choice is not what is tested)
      const t0 = performance.now(); while (!got.length && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 100));
      e.dead = true; e.hp = 0; if (e.rig?.root) e.rig.root.visible = false;
    }
    g.proj.fire = F; g.godmode = true; g.proj.clear();
    return { got: got.slice(0, 3), want, st: e?.state };
  });
  ok(`${L} a live Stymphalian bird looses its bronze with reach ${bird.want}`, bird.got.length && bird.got.every((x) => x.kind === 'bronze' && Math.abs(x.reach - bird.want) < 1e-9), bird);
  await quiet(page);
  if (mode === 'online') {
    const net = await page.evaluate(async () => {
      const g = __g, P = await import('./js/projectiles.js'), p = g.player, A = g.netAuth?._test;
      if (!A?.recvEvent) return { none: true, auth: !!g.netAuth };
      const n0 = g.proj.list.length, x = p.pos.x + 40, z = p.pos.z + 40;
      A.recvEvent(['f', 'zz1', 'arrow', x, 2, z, x + 30, z, 10, 0, 1, 0, 1, 12.5], 'peer');
      const a = g.proj.list[g.proj.list.length - 1], withR = g.proj.list.length > n0 ? a.maxD : null;
      A.recvEvent(['f', 'zz2', 'arrow', x, 2, z + 3, x + 30, z + 3, 10, 0, 1, 0, 1], 'peer');
      const b = g.proj.list[g.proj.list.length - 1], noR = b && b !== a ? b.maxD : null;
      return { withR, noR, full: P.shotReach('arrow') };
    });
    if (net.none) ok('online: the authority test hook is there (g.netAuth._test.recvEvent)', false, net);
    else {
      ok('online: a shot heard from another page flies the reach it came with (12.5 m)', net.withR === 12.5, net);
      ok('online: an older page\'s shot (no reach, no monster known here) keeps its kind\'s reach', Math.abs(net.noR - net.full) < 1e-9, net);
    }
  }

  // c. hit immunity
  const imm = await page.evaluate(async () => {
    const g = __g, E = await import('./js/entities.js'), P = await import('./js/projectiles.js'), p = g.player, H = g.hero;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const reset = () => { p.inv = 0; p.hurtUntil = -1; p.block = false; p.riposte = null; p.dead = false; H.maxHp = Math.max(H.maxHp, 5000); p.hp = H.hp = H.maxHp; };
    g.godmode = false; g.proj.clear(); reset();
    for (let i = 0; i < 30 && !(g.time > 0); i++) await frame();
    const out = { HIT_IFRAMES: E.HIT_IFRAMES };
    // ten arrows at once, from a ring round her, all on her at the same moment
    const hp0 = p.hp, fx0 = g.immuneFx || 0, y = p.pos.y + 1;
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, d = 3, from = { x: p.pos.x + Math.sin(a) * d, z: p.pos.z + Math.cos(a) * d };
      const v = new THREE_V(from.x, y, from.z); g.proj.fire('arrow', v, { x: p.pos.x, z: p.pos.z }, 50, { src: v.clone(), reach: 12 });
    }
    let hits = 0; const d0 = p.damage; p.damage = function (...a) { const r = d0.apply(this, a); if (r === true) hits++; return r; }; const t0 = performance.now();
    try { while (g.proj.list.length && performance.now() - t0 < 3000) await frame(); } finally { p.damage = d0; }
    out.tenHits = hits; out.tenLost = hp0 - p.hp; out.left = g.proj.list.length; out.shimmer = (g.immuneFx || 0) - fx0;
    // timing: a blow 1.2 s after the hit does nothing (and does not extend it); one 1.55 s after lands
    reset(); const tHit = g.time; const r0 = p.damage(40, { x: p.pos.x + 1, y: 0, z: p.pos.z }); const until0 = p.hurtUntil;
    while (g.time - tHit < 1.2) await frame();
    const h1 = p.hp, r1 = p.damage(40, { x: p.pos.x + 1, y: 0, z: p.pos.z }); out.at12 = { r: r1, lost: h1 - p.hp, extended: p.hurtUntil !== until0 };
    while (g.time - tHit < 1.55) await frame();
    const h2 = p.hp, r2 = p.damage(40, { x: p.pos.x + 1, y: 0, z: p.pos.z }); out.at155 = { r: r2, lost: h2 - p.hp, dt: +(g.time - tHit).toFixed(3) }; out.r0 = r0;
    // a sting inside it lands and does not start it; a pierce lands through it
    reset(); p.damage(40, { x: p.pos.x + 1, y: 0, z: p.pos.z }); const u = p.hurtUntil, h3 = p.hp;
    const rt = p.damage(5, { x: p.pos.x, y: 0, z: p.pos.z }, { tick: true }); out.tick = { r: rt, lost: h3 - p.hp, same: p.hurtUntil === u };
    const h4 = p.hp, rp = p.damage(5, { x: p.pos.x + 1, y: 0, z: p.pos.z }, { pierce: true }); out.pierce = { r: rp, lost: h4 - p.hp };
    reset(); const ts = p.damage(5, { x: p.pos.x, y: 0, z: p.pos.z }, { tick: true }); out.tickStarts = { r: ts, until: p.hurtUntil };
    // a guarded blow that still chips her starts it
    reset(); p.block = true; const f = { x: p.pos.x + Math.sin(p.facing) * 1.5, y: 0, z: p.pos.z + Math.cos(p.facing) * 1.5 };
    const rb = p.damage(H.maxHp * .5, f); out.block = { r: rb, until: p.hurtUntil > g.time, next: p.damage(H.maxHp * .5, f) };
    reset(); g.godmode = true;
    return out;
  });
  ok(`${L} HIT_IFRAMES is 1.5`, imm.HIT_IFRAMES === 1.5);
  ok(`${L} 10 arrows reaching her at once: ONE hit (the 9 others poof, none left flying)`, imm.tenHits === 1 && imm.left === 0, imm);
  ok(`${L} ...and the faint shimmer shows the swallowed ones`, imm.shimmer >= 1, imm.shimmer);
  ok(`${L} the first blow lands`, imm.r0 === true);
  ok(`${L} a blow 1.2 s later does nothing and does not extend the immunity`, imm.at12.r === false && imm.at12.lost === 0 && !imm.at12.extended, imm.at12);
  ok(`${L} a blow 1.55 s after the hit lands again`, imm.at155.r === true && imm.at155.lost > 0, imm.at155);
  ok(`${L} a sting (tick) inside it still lands and does not restart it`, imm.tick.r === true && imm.tick.lost > 0 && imm.tick.same, imm.tick);
  ok(`${L} a sting never starts it`, imm.tickStarts.r === true && imm.tickStarts.until === -1, imm.tickStarts);
  ok(`${L} a pierce goes through it`, imm.pierce.r === true && imm.pierce.lost > 0, imm.pierce);
  ok(`${L} a guarded blow that chips her starts it (the next is swallowed)`, imm.block.r === 'blocked' && imm.block.until && imm.block.next === false, imm.block);
  ok(`${L} no page errors`, !errors.length, errors.slice(0, 3));
  await b.close(); srv.close();
}
for (const m of ['campaign', 'online']) if (want(m)) await live(m);
await sleep(10);
const { pass, fail } = tally();
console.log(`MOBS64: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
