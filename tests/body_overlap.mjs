// Roy 11.12 (CAMPAIGN ONLY): "the three-headed dog sits in the stone; make sure the NPCs, the main character, nothing passes through another".
//   A. the Underworld (portals.js): the resting Cerberus (the story's c3_hound done) lies on open ground, his whole body clear of the cave wall
//      and of every collider, the road to the gate left clear, and she cannot walk into him
//   B. chapter 10 after the fight (ch10.js c10_end): the dog is set by campaign/bodyfit.js on ground free for his whole body (no pylon, rock,
//      brazier or wall under him, nobody inside his box) and is solid: she stops at his body from every side
//   C. the chapter bosses' body against the circle the game collides them with (printed: the longest bodies, the check is the dog's)
//   PORT=9972 node tests/body_overlap.mjs
import { ok, tally, serve, browserUp, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9972), srv = await serve(ROOT, PORT), browser = await browserUp();
const open = async (q) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => { errors.push(String(e.stack || e).slice(0, 300)); console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&diff=hero&god=1${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
  return { page, errors };
};
// shared in-page helpers: the body's footprint on open ground, and "she walks at it"
const KIT = () => {
  window.__bo = {
    free: (x, z) => { const g = __g, W = g.world; return !(W.collide?.blocked?.(x, z, .3) || (W.depthAt?.(x, z) || 0) > 0 || (W.walkable && !W.walkable(g.player, x, z, x, z))); },
    async bbox(root) { const THREE = await import('/js/three.module.min.js'); root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(root); },
    // she is put 9 m from (x, z) on the bearing a and walks straight at it for 6 s of game time; the nearest she gets to the body's box
    // the nearest she gets to the body's spine (the segment down his length, `half` each way from his middle along his heading)
    walk(root, half, x, z, a) {
      const g = __g, p = g.player, f = root.rotation.y, fx = Math.sin(f), fz = Math.cos(f); p.pos.set(x + Math.sin(a) * 9, p.pos.y, z + Math.cos(a) * 9); p.snapGround?.();
      let min = 99;
      for (let i = 0; i < 6 * 30; i++) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz) || 1; p.moveBy(dx / d * 6 / 30, dz / d * 6 / 30);
        const t = Math.max(-half, Math.min(half, (p.pos.x - x) * fx + (p.pos.z - z) * fz)); min = Math.min(min, Math.hypot(p.pos.x - (x + fx * t), p.pos.z - (z + fz * t))); }
      return +min.toFixed(2);
    },
  };
};
// ---- A. the Underworld
{
  const { page, errors } = await open('&story=ch5&done=c3_hound,c3_gate&place=elaia&hour=11');
  await page.evaluate(KIT);
  await page.evaluate(async () => { await __g.portals.enter('underworld', { arrive: 'shore', quiet: true }); }); await page.waitForTimeout(2500);
  const A = await page.evaluate(async () => {
    const g = __g, R = g.world.realm, d = R.dog, B = __bo, out = { mode: d.mode, pos: [d.root.position.x, d.root.position.z] };
    const bb = await B.bbox(d.root); out.bb = [bb.min.x, bb.max.x, bb.min.z, bb.max.z].map((v) => +v.toFixed(1));
    // the wall: every sample of his box on ground that is walkable and not under cliff, with his own circles taken out for the look
    const mine = R.colliders.filter((c) => c.type === 'circle' && c.r === 2.1), W = g.world; for (const c of mine) W.collide.remove(c);
    let bad = 0, n = 0; for (let x = bb.min.x; x <= bb.max.x; x += .6) for (let z = bb.min.z; z <= bb.max.z; z += .6) { n++; if (!B.free(x, z)) bad++; }
    for (const c of mine) W.collide.add(c);
    out.bad = bad; out.n = n;
    out.lane = [-1, 0, 1].every((x) => [-2, 2, 6, 10, 14].every((z) => B.free(x, z))); // the road to the gate on both sides of the middle
    out.near = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => B.walk(d.root, 2.6, d.root.position.x, d.root.position.z, k * Math.PI / 4));
    return out;
  });
  console.log('A', JSON.stringify(A));
  ok('Underworld: the resting Cerberus has his whole body on open ground (no sample inside the cave wall or a collider)', A.mode === 'rest' && A.bad === 0, `${A.bad} of ${A.n} samples blocked, box ${A.bb}`);
  ok('Underworld: the road to the gate is clear on both sides of the middle', A.lane);
  ok('Underworld: she cannot walk into him from any of eight sides (stops 1.3 m or more from his spine)', A.near.every((v) => v >= 1.3), A.near.join(' '));
  ok('Underworld: no page error', !errors.length, errors[0]);
}
// ---- B. chapter 10 after the fight
{
  const { page, errors } = await open('&story=ch10&done=c10_dione,c10_gatehouse,c10_conduits,c10_boss');
  await page.evaluate(KIT);
  await page.waitForFunction(() => __g.npcs?.c10_cerberus, null, { timeout: 120000 });
  const Bx = await page.evaluate(async () => {
    const g = __g, d = g.npcs.c10_cerberus, R = g.world.realm, B = __bo, out = { pos: [+d.pos.x.toFixed(1), +d.pos.z.toFixed(1)] };
    const bb = await B.bbox(d.rig.root); out.bb = [bb.min.x, bb.max.x, bb.min.z, bb.max.z].map((v) => +v.toFixed(1));
    const mine = R.colliders.filter((c) => c.type === 'circle' && c.r === 2 && Math.abs(c.x - d.pos.x) < 4 && Math.abs(c.z - d.pos.z) < 4), W = g.world; for (const c of mine) W.collide.remove(c);
    let bad = 0, n = 0; for (let x = bb.min.x; x <= bb.max.x; x += .6) for (let z = bb.min.z; z <= bb.max.z; z += .6) { n++; if (!B.free(x, z)) bad++; }
    for (const c of mine) W.collide.add(c); out.mine = mine.length;
    out.bad = bad; out.n = n;
    const p = g.player, q = p.pos; out.playerInside = q.x > bb.min.x && q.x < bb.max.x && q.z > bb.min.z && q.z < bb.max.z;
    out.near = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => B.walk(d.rig.root, 2.4, d.pos.x, d.pos.z, k * Math.PI / 4));
    return out;
  });
  console.log('B', JSON.stringify(Bx));
  ok('ch10: after the fight the dog has his whole body on free ground (no pylon, rock, brazier or wall under him)', Bx.bad === 0, `${Bx.bad} of ${Bx.n} samples blocked, box ${Bx.bb}`);
  ok('ch10: she does not stand inside his box', !Bx.playerInside);
  ok('ch10: she cannot walk into him from any of eight sides', Bx.near.every((v) => v >= 1.2), Bx.near.join(' '));
  ok('ch10: no page error', !errors.length, errors[0]);
}
// ---- C. every chapter boss: the circle the game collides it with covers its body (the radius is at least 90% of the distance within which 85%
// of its vertices lie, from its middle: wings, tails and weapons that reach further are not asked)
{
  const { page, errors } = await open('&story=ch5&lvl=20');
  const rows = await page.evaluate(async () => {
    const g = __g, p = g.player, out = [], CB = await import('/js/campaign/cboss.js'), THREE = await import('/js/three.module.min.js'); CB.installCBoss(g);
    for (let n = 5; n <= 20; n++) {
      const m = await import(`/js/campaign/ch${String(n).padStart(2, '0')}.js`); if (!Object.keys(CB.DEFS).some((k) => k.startsWith('c' + n + '_'))) m.default.setup(g); CB.installCBoss(g);
      const id = Object.keys(CB.DEFS).find((k) => k.startsWith('c' + n + '_')); if (!id) continue;
      const e = g.spawnEnemy(id, p.pos.x + 30, p.pos.z, { story: true, level: 20, frozen: true }); e.rig.root.updateMatrixWorld(true);
      const pts = [], v = new THREE.Vector3(), cx = e.pos.x, cz = e.pos.z;
      e.rig.root.traverse((o) => { const gm = o.geometry; if (!(o.isMesh || o.isInstancedMesh) || !gm?.attributes?.position) return; const pa = gm.attributes.position, st = Math.max(1, Math.floor(pa.count / 300)); o.updateWorldMatrix(true, false); for (let k = 0; k < pa.count; k += st) { v.fromBufferAttribute(pa, k).applyMatrix4(o.matrixWorld); if (v.y - e.pos.y > .3) pts.push(Math.hypot(v.x - cx, v.z - cz)); } });
      pts.sort((a, b) => a - b); const p85 = pts[Math.floor(pts.length * .85)];
      out.push({ id, radius: e.radius, p85: +p85.toFixed(2), off: pts[Math.floor(pts.length / 2)] > 50 }); e.dead = true; e.dispose?.();
    }
    return out;
  });
  for (const r of rows) { console.log('C', JSON.stringify(r)); if (!r.off) ok(`${r.id}: collision radius ${r.radius} covers its body (p85 ${r.p85})`, r.radius >= r.p85 * .9, `${r.radius} vs ${r.p85}`); }
  ok('bosses: no page error', !errors.length, errors[0]);
}
srv.close?.(); await browser.close(); const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
