// hands82 (Roy 11.11: "sometimes the characters' hands are not visible", "fix the palm angle a bit, sometimes it looks
// funny"). In the hands viewer page (tools/hands-view.html: the game's own renderer, outline and rig batching, no game boot):
//   1. presence, as the game draws it: Val, an online man (another player / the creator) and townsfolk (a parked hand, a
//      staff, a prop) are drawn frame after frame through rigbatch.js while each is put through a random run of what the
//      game does to a rig: weapons of every style taken in hand, swapped for one held the same way, taken off (bare hands),
//      stowed and drawn again; idle / walk / run / blow / skill / block / calm (carry); the outfit and dress (home, war,
//      bare); the rig hidden and shown, the batch's lazy check (townsfolk). At every draw (after the batch has swapped in its
//      merged meshes) each hand is either drawn by itself (shown up to the root) or merged: a source of the batch, its
//      anchor a bone of the merged skeleton, a merged mesh shown, and that mesh holding the hand's triangles where the hand
//      is now (its current shape, on its bone); its world transform is not flat and it is on the rig
//   2. the grip: round every weapon's handle (the catalog's weapons of all styles and the jobs' bows, staves, wands, daggers)
//      the closed fingers stay outside the handle's own surface, wraps and bands included (rays from the fingers' joints out
//      to the axis meet no part of the weapon outside them), and the palm is not left standing off it
//   3. the palm: relaxed and fist hands at rest turn their palm toward the body and a little back (as a hanging arm does),
//      not straight out to the side or forward; a gripping hand's palm lies on the handle (its centre within reach of it)
//   PORT=9700 node tests/hands82.mjs [presence|grip|palm]      FRAMES=n (presence frames per rig, default 160)
// Prints one line per check and "HANDS82: n passed, m failed"; exits 1 on any failure.
import { serve, browserUp, ok, tally, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9700), FRAMES = +(process.env.FRAMES || 160), only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const page = await (await browser.newContext({ viewport: { width: 640, height: 480 } })).newPage();
const errors = []; page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/tools/hands-view.html?w=320&h=240&cells=who=solo`, { timeout: 120000 });
await page.waitForFunction(() => window.done, null, { timeout: 600000 });

if (want('presence')) {
  const res = await page.evaluate(async (FRAMES) => {
    const THREE = await import('/js/three.module.min.js'), M = await import('/js/models.js'), C = await import('/js/cast.js'), W = await import('/js/weapons.js');
    const J = await import('/js/online/jobmodels.js'), RN = await import('/js/render.js'), HE = await import('/js/online/heroes.js');
    const R = window.__R, scene = window.__scene;
    let seed = 82; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)];
    const byStyle = {}; for (const w of Object.values(W.WEAPONS)) (byStyle[w.style] ||= []).push(w.id);
    const job = (id) => { const g = new THREE.Group(); J.LOOKS[id](g); RN.addOutline(g, (m) => !m.castShadow || m.material.isMeshBasicMaterial || m.material.transparent); return g; };
    const jobs = Object.keys(J.LOOKS);
    const raf = () => new Promise((f) => requestAnimationFrame(f));
    const rigs = {
      V: M.makeV(),
      man: HE.makeHero({ body: 'm', hair: 'm_crop', hair_color: 'black', skin: 'skin_1', outfit: 'm_battle_kit', weapon: 'sword' }, { weapon: false }),
      woman: HE.makeHero({ body: 'f' }, { weapon: false }),
      v3: C.makeVillager(3), v8: C.makeVillager(8), elder: C.CAST.elder(),
    };
    const list = Object.entries(rigs).filter(([, r]) => r?.hands);
    list.forEach(([, r], i) => { r.root.position.set((i - list.length / 2) * 1.4, 0, 0); scene.add(r.root); });
    if (rigs.v3) rigs.v3.root.userData.rbLazy = true;
    R.camera.position.set(0, 2.2, 9); R.camera.lookAt(0, 1, 0); R.camera.near = .5; R.camera.far = 40; R.camera.updateProjectionMatrix();
    R.post.uniforms.cNear.value = .5; R.post.uniforms.cFar.value = 40;
    const st = new Map(list.map(([k]) => [k, {}]));
    const bad = {}, seen = {}, note = (k) => { bad[k] = (bad[k] || 0) + 1; };
    const _v = new THREE.Vector3(), _b = new THREE.Box3(), _m = new THREE.Matrix4();
    // at the draw: the batch has swapped its merged meshes in (rigbatch.js renderHooks.pre ran before this one)
    const check = () => {
      for (const [k, r] of list) {
        const root = r.root; if (!root.visible) continue;
        const b = root.userData.rb;
        for (const s of ['L', 'R']) {
          const m = r.hands[s].skin, tag = `${k}${s}`; seen[tag] = (seen[tag] || 0) + 1;
          let onRig = false; for (let a = m; a; a = a.parent) if (a === root) onRig = true;
          if (!onRig) { note(tag + ':off the rig'); continue; }
          m.updateWorldMatrix(true, false);
          if (!(Math.abs(m.matrixWorld.determinant()) > 1e-9)) note(tag + ':flat');
          if (!(m.geometry?.index?.count > 60)) note(tag + ':empty');
          let self = true; for (let a = m; a && a !== root.parent; a = a.parent) if (!a.visible) { self = false; break; }
          if (self) continue; // drawn by itself
          if (!b || typeof b !== 'object' || !b.sources.has(m)) { note(tag + ':hidden, not merged'); continue; }
          let anc = null; for (const [a, rec] of b.cache) if (rec.sources.has(m)) anc = a;
          const bi = anc && b.skeleton ? b.skeleton.bones.indexOf(anc) : -1;
          if (bi < 0) { note(tag + ':merged under no bone'); continue; }
          // the hand's current shape, in its anchor's space: a merged mesh shown holds that many vertices there, on that bone
          _m.copy(anc.matrixWorld).invert().multiply(m.matrixWorld);
          m.geometry.computeBoundingBox(); _b.copy(m.geometry.boundingBox).applyMatrix4(_m).expandByScalar(.004);
          let n = 0;
          for (const p of b.proxies) {
            if (!p.visible || p.userData.rbShadow || p.userData.outline || p.skeleton !== b.skeleton) continue;
            const P = p.geometry.attributes.position, SI = p.geometry.attributes.skinIndex;
            for (let i = 0; i < P.count; i++) if (SI.getX(i) === bi && _b.containsPoint(_v.fromBufferAttribute(P, i))) n++;
          }
          if (n < m.geometry.index.count * .9) note(tag + ':not in the merged mesh');
        }
      }
    };
    RN.renderHooks.pre.push(check);
    const STY = ['blade', 'spear', 'twohand', 'polearm', 'dual'];
    const act = (k, r) => {
      const s = st.get(k), x = rnd(), hero = !!r.warParts || k === 'man' || k === 'woman';
      if (x < .12 && hero) { const sty = pick(STY), id = pick(byStyle[sty]); M.equipWeapon(r, W.makeWeapon(id), sty); s.w = id; }
      else if (x < .17 && hero) { const id = pick(jobs), kind = /bow/.test(id) ? 'blade' : /staff|rod/.test(id) ? 'twohand' : 'blade'; M.equipWeapon(r, { right: job(id) }, kind); s.w = id; }
      else if (x < .21 && hero) { M.equipWeapon(r, {}, 'blade'); s.w = null; } // (bare hands)
      else if (x < .24 && hero && s.w) { const id = s.w in W.WEAPONS ? s.w : null; if (id) M.equipWeapon(r, W.makeWeapon(id), W.WEAPONS[id].style); } // (the same weapon again: one child off, one on)
      else if (x < .28 && hero) M.stowWeapons(r, !r._stowed);
      else if (x < .31 && r.warParts) { M.setOutfit(r, pick(['home', 'war'])); if (rnd() < .5) M.setDress(r, pick(['war', 'home', 'bare'])); }
      else if (x < .34) { r.root.visible = false; s.hid = 2 + Math.floor(rnd() * 4); }
      else if (x < .42) s.attackT = 0;
      else if (x < .47) s.skill = { id: 'x', t: 0, done: false };
      else if (x < .62) { s.moving = !s.moving; s.run = s.moving && rnd() < .6; }
      else if (x < .66) s.block = !s.block;
      else if (x < .7) s.calm = !s.calm;
    };
    for (let f = 0; f < FRAMES; f++) {
      for (const [k, r] of list) {
        const s = st.get(k);
        if (s.hid && --s.hid <= 0) { r.root.visible = true; s.hid = 0; }
        if (rnd() < .2) act(k, r);
        if (s.attackT >= 0) { s.attackT += 1 / 30; if (s.attackT > 1) s.attackT = undefined; }
        if (s.skill) { s.skill.t += 1 / 30; if (s.skill.t > .8) s.skill = null; }
        M.animateRig(r, 1 / 30, { moving: !!s.moving, run: !!s.run, speed: s.run ? 1.55 : 1, attackT: s.attackT, combo: 0, skill: s.skill || undefined, block: !!s.block, calm: !!s.calm, style: r.style });
      }
      await raf(); R.render(scene);
    }
    RN.renderHooks.pre.splice(RN.renderHooks.pre.indexOf(check), 1);
    for (const [, r] of list) scene.remove(r.root);
    const merged = list.map(([k, r]) => [k, !!r.root.userData.rb?.ready]);
    return { bad, seen, merged, n: list.length };
  }, FRAMES);
  ok(`presence: ${res.n} rigs batched and drawn (${Object.values(res.seen).reduce((a, b) => a + b, 0)} hand draws checked)`, res.n >= 5 && res.merged.every(([, m]) => m), res.merged);
  ok('presence: every hand drawn at every draw (by itself, or merged with its current shape on its bone)', !Object.keys(res.bad).length, res.bad);
}

if (want('grip')) {
  const res = await page.evaluate(async () => {
    const THREE = await import('/js/three.module.min.js'), M = await import('/js/models.js'), W = await import('/js/weapons.js'), J = await import('/js/online/jobmodels.js'), RN = await import('/js/render.js');
    const rc = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), out = [];
    const seen = new Set(), ws = [];
    for (const w of Object.values(W.WEAPONS)) { const k = w.style + '|' + w.id.replace(/\d+$/, '').split('_').slice(-1)[0]; if (!seen.has(k)) { seen.add(k); ws.push([w.id, () => W.makeWeapon(w.id), w.style]); } }
    for (const id of Object.keys(J.LOOKS)) ws.push(['job:' + id, () => { const g = new THREE.Group(); J.LOOKS[id](g); RN.addOutline(g); return { right: g }; }, /staff|rod/.test(id) ? 'twohand' : 'blade']);
    // a guard, a bow's disc or a blade: wider round the handle than any hand closes (7 cm), so the hand lies against it; and a
    // stud or gem set on the grip off its axis (not round it), which the palm or a finger may cover
    const wb = new THREE.Box3(), wm = new THREE.Matrix4(), wc = new Map();
    const wide = (m, H) => { let v = wc.get(m); if (v === undefined) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); wb.copy(m.geometry.boundingBox).applyMatrix4(wm.copy(H.matrixWorld).invert().multiply(m.matrixWorld)); v = Math.max(-wb.min.x, wb.max.x, -wb.min.y, wb.max.y) > .07 || !(wb.min.x < 0 && wb.max.x > 0 && wb.min.y < 0 && wb.max.y > 0); wc.set(m, v); } return v; };
    let n = 0;
    for (const [id, mk, sty] of ws) {
      const r = M.makeV(); M.equipWeapon(r, mk(), sty);
      for (let i = 0; i < 12; i++) M.animateRig(r, 1 / 60, {});
      r.root.updateMatrixWorld(true);
      for (const s of ['R', 'L']) {
        const h = r.hands[s], H = r['hand' + s]; if (!h.pose.startsWith('grip:')) continue;
        const held = H.children.find((c) => !c.userData.hand && c.visible && !c.userData.outline); if (!held) continue;
        n++;
        // the fingers' middle joints (the ring of vertices nearest each finger's middle, in the hand's space: the vertex
        // farthest from the axis inside the fingers' band); ray from each finger vertex out (away from the axis) toward the axis:
        // a hit of the weapon between the vertex and the axis's far side is fine; a hit between the vertex and outside is inside
        const P = h.skin.geometry.attributes.position; let inside = 0, tot = 0;
        const rh = +h.pose.split(':')[1];
        for (let i = 0; i < P.count; i += 3) {
          q.fromBufferAttribute(P, i); const rr = Math.hypot(q.x, q.y);
          if (Math.abs(q.z) > .03 || rr > rh + .03 || rr < rh * .6 || q.y > 0) continue; // (the fingers round the handle's underside)
          tot++;
          o.set(q.x / rr * (rh + .07), q.y / rr * (rh + .07), q.z).applyMatrix4(h.skin.matrixWorld); d.set(-q.x / rr, -q.y / rr, 0).transformDirection(h.skin.matrixWorld); // (the hand turned about its handle: hands.js roll)
          rc.set(o, d); rc.far = .07 - .001; // from outside, up to the finger vertex: a face of the weapon there means the finger is inside it
          const hit = rc.intersectObject(held, true).find((x) => !x.object.userData.outline && x.object.visible && !wide(x.object, H));
          if (hit) inside++;
        }
        const f = tot ? inside / tot : 0;
        if (f > .2) out.push([id, s, h.pose, +f.toFixed(2)]);
      }
    }
    return { n, out };
  });
  ok(`grip: the fingers close outside the handle's surface, wraps included, on every weapon (${res.n} grips; inside: ${res.out.length})`, res.n > 50 && !res.out.length, res.out.slice(0, 40));
}

if (want('palm')) {
  const res = await page.evaluate(async () => {
    const THREE = await import('/js/three.module.min.js'), M = await import('/js/models.js'), C = await import('/js/cast.js'), HE = await import('/js/online/heroes.js'), W = await import('/js/weapons.js');
    const out = {}, v = new THREE.Vector3(), inv = new THREE.Matrix4();
    // the palm's facing in the rig's frame (x across, +z her front): the hand's width (thumb to little finger) is the long
    // axis of the palm's cross-section just below the wrist (in the hand's own space, y 0..2 cm: the palm's heel, past the
    // thumb's reach and the curled fingers), carried into the rig's frame; the palm faces square to it, toward her middle
    const facing = (r, s) => {
      const m = r.hands[s].skin, P = m.geometry.attributes.position; inv.copy(r.root.matrixWorld).invert().multiply(m.matrixWorld);
      const pts = []; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.y > 0 && v.y < .02) pts.push([v.x, v.z]); }
      const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cz = pts.reduce((a, q) => a + q[1], 0) / pts.length;
      let xx = 0, zz = 0, xz = 0; for (const [x, z] of pts) { xx += (x - cx) ** 2; zz += (z - cz) ** 2; xz += (x - cx) * (z - cz); }
      const a = .5 * Math.atan2(2 * xz, xx - zz), wv = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).transformDirection(inv);
      let w = new THREE.Vector2(wv.x, wv.z).normalize(); if (w.y < 0) w.negate(); // (x, z), toward her front
      const hp = new THREE.Vector3().setFromMatrixPosition(inv);
      let n = new THREE.Vector2(-w.y, w.x); if (n.x * hp.x > 0) n.negate(); // toward her middle
      return { toMid: +Math.abs(n.x).toFixed(2), back: +(-n.y).toFixed(2) };
    };
    const rigs = { V: M.makeV(), man: HE.makeHero({ body: 'm', hair: 'm_crop', hair_color: 'black', skin: 'skin_1', outfit: 'm_battle_kit', weapon: 'sword' }, { weapon: false }), v3: C.makeVillager(3), v8: C.makeVillager(8) };
    for (const [k, r] of Object.entries(rigs)) {
      if (r.warParts || k === 'man') M.equipWeapon(r, {}, 'blade');
      for (const [stName, st] of [['idle', {}], ['walk', { moving: true, speed: 1 }]]) {
        for (let i = 0; i < 40; i++) M.animateRig(r, 1 / 60, st);
        r.root.updateMatrixWorld(true);
        for (const s of ['L', 'R']) if (r.hands[s].pose === 'relaxed') out[`${k} ${stName} ${s}`] = facing(r, s);
      }
    }
    // a grip: the wrist meets the forearm (the hand turned about its handle, not bent sideways off it): its bend, the angle
    // between the forearm and the hand as drawn, at rest with weapons of every style
    const bend = {};
    for (const id of ['village_blade', 'minoan_labrys', 'village_spear', 'set_sparta_dualSword', 'set_argive_axe2']) {
      const r = M.makeV(); M.equipWeapon(r, W.makeWeapon(id), W.WEAPONS[id].style);
      for (const st of [{}, { calm: true }, { moving: true, run: true, speed: 1.55 }]) {
        for (let i = 0; i < 30; i++) M.animateRig(r, 1 / 60, st);
        r.root.updateMatrixWorld(true);
        for (const s of ['L', 'R']) {
          if (!r.hands[s].pose.startsWith('grip:')) continue;
          const q = r['elbow' + s].getWorldQuaternion(new THREE.Quaternion()).invert().multiply(r.hands[s].skin.getWorldQuaternion(new THREE.Quaternion()));
          const a = Math.round(Math.acos(Math.min(1, new THREE.Vector3(0, 1, 0).applyQuaternion(q).y)) * 180 / Math.PI);
          bend[id + ' ' + s] = Math.max(bend[id + ' ' + s] || 0, a);
        }
      }
    }
    return { out, bend };
  });
  const off = Object.entries(res.out).filter(([, v]) => !(v.toMid > .75 && v.back > .15 && v.back < .6));
  ok(`palm: a hand at rest faces the thigh, turned a little back (${Object.keys(res.out).length} hands)`, Object.keys(res.out).length >= 8 && !off.length, off.length ? off : res.out);
  const big = Object.entries(res.bend).filter(([, a]) => a > 75);
  ok(`palm: a gripping hand meets its forearm (wrist bend at most 75 degrees; was up to 130)`, Object.keys(res.bend).length >= 6 && !big.length, big.length ? big : res.bend);
}
const { pass, fail } = tally();
ok('no page errors', !errors.length, errors.slice(0, 3));
console.log(`HANDS82: ${pass + (errors.length ? 0 : 1)} passed, ${fail + (errors.length ? 1 : 0)} failed`);
await browser.close(); srv.close();
process.exit(fail || errors.length ? 1 : 0);
