// In-page part of tools/crowdprof.mjs: a crowd of other players round her on the REAL online layer (js/online/realtime.js
// rt._test: shown in this tab only, nothing is sent), each with its own look, worn gear and weapon, walking in loops and
// sending a position five times a second through the same path a verified network message takes (rt._test.state), plus
// the numbers one frame costs (renderer.info, the scene, the DOM, the heap).
//   const P = await import('/tools/crowd-probe.js'); await P.crowd(__g, 50); P.stats(__g)
const pick = (a, i) => a[i % a.length];
let crowdN = 0, feeder = null;
export async function crowd(g, n, { radius = 26, moving = true, gear = true, ring = 0 } = {}) {
  const { rt } = await import('/js/online/realtime.js');
  const A = await import('/js/online/appearance.js');
  const { GEAR } = await import('/js/weapons.js');
  const { GEAR_SLOTS } = await import('/js/online/heroes.js');
  const bySlot = {}; for (const G of Object.values(GEAR)) (bySlot[G.slot] ||= []).push(G.id);
  const P = g.player.pos;
  // (players beyond n are removed: crowd(g, 20) after crowd(g, 50) leaves 20)
  for (let i = n; i < crowdN; i++) rt._test.remove('crowd-' + i);
  for (let i = crowdN; i < n; i++) {
    const body = pick(A.BODIES, i), app = { body, hair: pick(A.HAIRS[body], i >> 1), hair_color: pick(A.HAIR_COLORS, i * 7), skin: pick(A.SKINS, i * 3), eyes: pick(A.EYES, i), eye_color: pick(A.EYE_COLORS, i * 5), outfit: pick(A.OUTFITS[body], i * 11), weapon: pick(A.WEAPONS, i) };
    const a = (i / Math.max(1, n)) * Math.PI * 2, r = ring || 4 + (i % 7) * (radius / 7);
    rt._test.add({ character_id: 'crowd-' + i, name: 'Crowd ' + i, level: 1 + (i * 13) % 90, appearance: app, x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r, hp: 80, maxHp: 100, zone: rt.zoneOf(g) });
    const p = rt.players().get('crowd-' + i);
    if (p && gear) p.gear = Object.fromEntries(GEAR_SLOTS.filter((s, k) => bySlot[s]?.length && (i + k) % 3).map((s) => [s, pick(bySlot[s], i * 5 + s.length)]));
  }
  crowdN = n;
  const C = { x: P.x, z: P.z }, t0 = performance.now(), q = new Map();
  if (!feeder) {
    feeder = { fn: () => {
      const now = performance.now(), T = rt.serverNow();
      for (let i = 0; i < crowdN; i++) {
        const id = 'crowd-' + i, last = q.get(id) || { q: 0, at: 0 };
        if (now - last.at < 200) continue; // 5 Hz, as RT.hz
        const a0 = (i / Math.max(1, crowdN)) * Math.PI * 2, r = ring || 4 + (i % 7) * (radius / 7), w = moving ? ((i % 2 ? 1 : -1) * 2.2) / r : 0, a = a0 + w * (now - t0) / 1000;
        const d = { c: id, q: last.q + 1, t: T, x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r, r: a + (w > 0 ? 0 : Math.PI), a: moving ? (i % 3 ? 'walk' : 'run') : 'idle', h: 80, m: 100, zn: rt.zoneOf(g) };
        rt._test.state(id, JSON.parse(JSON.stringify(d))); // (the message body as it arrives: parsed JSON)
        q.set(id, { q: d.q, at: now });
      }
      rt._test.flush(); // (the layer's frame does this only while connected)
    } };
    g.updaters.push(feeder);
  }
  return rt.players().size;
}
// one frame's draws, counted at the source (renderer.renderBufferDirect): the main view, the shadow pass, the other
// players' share of both, and the renders (portrait etc.) outside the main scene
export async function draws(g) {
  const ren = g.R.renderer, orig = ren.renderBufferDirect, r0 = ren.render, o = { main: 0, shadow: 0, avMain: 0, avShadow: 0, other: 0, tris: 0 };
  const isAv = (x) => { for (let a = x; a; a = a.parent) if (a.userData.onlinePlayer || a.userData.avLod) return true; return false; };
  let inMain = false;
  await new Promise((r) => requestAnimationFrame(r));
  ren.render = function (s) { inMain = s === g.scene; return r0.apply(this, arguments); };
  ren.renderBufferDirect = function (cam, scene, geo, mat, obj) {
    if (!inMain) o.other++; else { const sh = cam !== g.R.camera; o[sh ? 'shadow' : 'main']++; if (isAv(obj)) o[sh ? 'avShadow' : 'avMain']++; if (!sh) o.tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * (obj.isInstancedMesh ? obj.count : 1); }
    return orig.apply(this, arguments);
  };
  await new Promise((r) => requestAnimationFrame(r));
  ren.renderBufferDirect = orig; ren.render = r0;
  o.tris = Math.round(o.tris); o.total = o.main + o.shadow + o.other;
  return o;
}
export function stats(g) {
  const R = g.R, info = R.renderer.info;
  let meshes = 0, skinned = 0, visible = 0, objs = 0, lights = 0, shadowLights = 0, casters = 0;
  g.scene.traverse((o) => { objs++; if (o.isMesh) { meshes++; if (o.isSkinnedMesh) skinned++; } if (o.isLight) { lights++; if (o.castShadow) shadowLights++; } });
  g.scene.traverseVisible((o) => { if (o.isMesh) { visible++; if (o.castShadow) casters++; } });
  const sun = g.world?.sky?.sun;
  const mem = performance.memory ? { heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) } : {};
  return {
    calls: info.render.calls, tris: info.render.triangles, programs: info.programs?.length, geometries: info.memory.geometries, textures: info.memory.textures,
    objs, meshes, skinned, visible, casters, lights, shadowLights, shadowMap: sun?.shadow?.mapSize?.x, rt: [R.w, R.h], pr: R.renderer.getPixelRatio(),
    dom: document.getElementsByTagName('*').length, tags: document.querySelectorAll('#rt-over .rt-tag').length, ...mem,
    avatars: g.__crowdAv?.() ?? null,
  };
}
// exact JS time of a few parts per frame (performance.now() round each call; the sampling profile has too few frames on
// a software GL): the other players' update and name tags, the world update, rigbatch's hooks, the render call
const T = { on: false, n: 0, acc: {} };
export async function instrument(g) {
  if (T.inst) return; T.inst = true;
  const wrap = (obj, k, name) => { const f = obj?.[k]; if (typeof f !== 'function') return; obj[k] = function (...a) { if (!T.on) return f.apply(this, a); const t0 = performance.now(); try { return f.apply(this, a); } finally { T.acc[name] = (T.acc[name] || 0) + performance.now() - t0; } }; };
  const L = globalThis.__rt?.layer;
  if (L) { wrap(L.avatars, 'update', 'avatars.update'); wrap(L.overhead, 'update', 'overhead.update'); }
  wrap(g, 'rtFrame', 'rtFrame (all online)');
  wrap(g.world, 'update', 'world.update');
  wrap(g.poi, 'update', 'poi.update'); wrap(g.roamers, 'update', 'roamers.update'); wrap(g.fx, 'update', 'fx.update');
  wrap(g.map, 'drawMinimap', 'minimap');
  const { renderHooks } = await import('/js/render.js');
  const pre = renderHooks.pre.slice(), post = renderHooks.post.slice();
  renderHooks.pre.length = 0; renderHooks.post.length = 0;
  renderHooks.pre.push((R) => { const t0 = performance.now(); for (const f of pre) f(R); if (T.on && R === g.R) T.acc['rigbatch pre (sync + swap)'] = (T.acc['rigbatch pre (sync + swap)'] || 0) + performance.now() - t0; });
  renderHooks.post.push((R) => { for (const f of post) f(R); });
  const r0 = g.R.render; g.R.render = function (...a) { if (!T.on) return r0.apply(this, a); const t0 = performance.now(); try { return r0.apply(this, a); } finally { T.acc['R.render (all, GL waits included)'] = (T.acc['R.render (all, GL waits included)'] || 0) + performance.now() - t0; } };
  const raf = requestAnimationFrame; (function tick() { if (T.on) T.n++; raf(tick); })();
}
export const timingStart = () => { T.acc = {}; T.n = 0; T.on = true; };
export const timingStop = () => { T.on = false; const n = Math.max(1, T.n); return Object.fromEntries(Object.entries(T.acc).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / n).toFixed(2)])); };
