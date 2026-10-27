// in-page probe for tools/perf.mjs (PROBE=1): splits a frame's draw calls between the shadow pass and the view, and
// sorts the shadow casters inside the sun's shadow box by size and by owner
export async function probe(g) {
  const THREE = await import('/js/three.module.min.js');
  const R = g.R, ren = R.renderer, info = ren.info, sun = g.world.sky.sun;
  const frame = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  info.autoReset = false;
  const count = async () => { await frame(); info.reset(); await new Promise((res) => requestAnimationFrame(res)); return info.render.calls; };
  const all = await count(); sun.castShadow = false; const view = await count(); sun.castShadow = true;
  const pr = g.player?.rig?.root; let noVal = all; if (pr) { pr.visible = false; noVal = await count(); pr.visible = true; }
  info.autoReset = true;
  const sc = sun.shadow.camera; sc.updateMatrixWorld(); const F = new THREE.Frustum(), M = new THREE.Matrix4();
  M.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse); F.setFromProjectionMatrix(M);
  const S = new THREE.Sphere(); const bins = { tiny: 0, small: 0, mid: 0, big: 0 }, owners = new Map(); let inBox = 0;
  g.scene.traverseVisible((o) => {
    if (!o.isMesh || !o.castShadow || !o.geometry) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    S.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    if (o.frustumCulled !== false && !o.isInstancedMesh && !F.intersectsSphere(S)) return;
    inBox++;
    const r = S.radius, b = o.isInstancedMesh ? 'big' : r < .12 ? 'tiny' : r < .3 ? 'small' : r < 1 ? 'mid' : 'big'; bins[b]++;
    let a = o, rig = false; while (a.parent && a.parent !== g.scene) { if (a.scale.x === -1) rig = true; a = a.parent; }
    const k = rig ? 'character' : (a.name || a.type);
    owners.set(k, (owners.get(k) || 0) + 1);
  });
  return { all, view, shadow: all - view, val: all - noVal, inBox, bins, box: [sc.right - sc.left, sc.top - sc.bottom], owners: [...owners].sort((x, y) => y[1] - x[1]).slice(0, 10) };
}
// meshes under the player's rig (and their outline hulls), and how many renders a frame makes
export async function rigs(g) {
  const n = (root) => { let m = 0, o = 0; root?.traverse((x) => { if (x.isMesh) { if (x.userData.outline) o++; else m++; } }); return [m, o]; };
  let renders = 0; const ren = g.R.renderer, r0 = ren.render.bind(ren); ren.render = (s, c) => { renders++; return r0(s, c); };
  await new Promise((res) => requestAnimationFrame(() => { renders = 0; requestAnimationFrame(res); }));
  ren.render = r0;
  const lights = []; g.scene.traverse((x) => { if (x.isLight) lights.push(`${x.type}${x.castShadow ? '*' : ''}${x.visible ? '' : '(off)'}`); });
  return { player: n(g.player?.rig?.root), mount: n(g.player?.mount?.rig?.root || g.player?.horse?.root), renders, lights: lights.join(' ') };
}
// how far merging would bring the player's rig: meshes sharing a parent and a material (and drawn the same way) as one
export async function mergeable(g) {
  const root = g.player.rig.root, groups = new Map(); let total = 0, vis = 0;
  root.traverse((x) => {
    if (!x.isMesh || x.userData.outline) return; total++;
    let v = true; for (let a = x; a; a = a.parent) if (!a.visible) v = false; if (!v) return; vis++;
    const m = Array.isArray(x.material) ? x.material.map((q) => q.uuid).join() : x.material?.uuid;
    const k = x.parent.uuid + '|' + m + '|' + x.castShadow + '|' + x.renderOrder;
    groups.set(k, (groups.get(k) || 0) + 1);
  });
  const byMat = new Map(); root.traverse((x) => { if (x.isMesh && !x.userData.outline) { const m = Array.isArray(x.material) ? 'multi' : x.material?.type + ':' + (x.material?.map ? 'map' : 'col'); byMat.set(m, (byMat.get(m) || 0) + 1); } });
  const parents = new Map(); root.traverse((x) => { if (x.isMesh && !x.userData.outline) parents.set(x.parent.uuid, (parents.get(x.parent.uuid) || 0) + 1); });
  return { total, visible: vis, mergedGroups: groups.size, parents: parents.size, materials: [...byMat] };
}
export async function rbStats() { const m = await import('/js/rigbatch.js'); return m.rigBatchStats(); }
export async function why(g) { const m = await import('/js/rigbatch.js'); return m.rigBatchWhy(g.player.rig.root); }
// every draw of one frame under the player's rig, by kind
export async function valDraws(g) {
  const ren = g.R.renderer, root = g.player.rig.root, orig = ren.renderBufferDirect, seen = new Map();
  const under = (o) => { for (let a = o; a; a = a.parent) if (a === root) return true; return false; };
  await new Promise((res) => requestAnimationFrame(res));
  ren.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) {
    if (under(obj)) { const k = (obj.userData.rbProxy ? (obj.userData.outline ? 'proxyHull' : 'proxy') : obj.userData.outline ? 'hull' : 'part') + (cam.isOrthographicCamera ? '@shadow' : '') ; seen.set(k, (seen.get(k) || 0) + 1); }
    return orig.apply(this, arguments);
  };
  await new Promise((res) => requestAnimationFrame(res));
  ren.renderBufferDirect = orig;
  return Object.fromEntries(seen);
}
// the same frame drawn with and without the batching (data URLs of the canvas)
export async function abFrame(g) {
  const m = await import('/js/rigbatch.js'), c = g.R.renderer.domElement;
  g.paused = true; await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  g.R.render(g.scene); const a = c.toDataURL('image/png');
  m.setRigBatch(false); g.R.render(g.scene); const b = c.toDataURL('image/png'); m.setRigBatch(true);
  g.paused = false;
  return [a, b];
}
// the batching's own cost per frame (ms in the render hooks) over 2 s
export async function hookCost(g) {
  const { renderHooks } = await import('/js/render.js'); let t = 0, n = 0;
  const pre = renderHooks.pre.slice(), post = renderHooks.post.slice();
  renderHooks.pre.length = 0; renderHooks.post.length = 0;
  renderHooks.pre.push((R) => { const s = performance.now(); for (const f of pre) f(R); t += performance.now() - s; n++; });
  renderHooks.post.push((R) => { const s = performance.now(); for (const f of post) f(R); t += performance.now() - s; });
  await new Promise((res) => setTimeout(res, 2000));
  renderHooks.pre.length = 0; renderHooks.post.length = 0; renderHooks.pre.push(...pre); renderHooks.post.push(...post);
  return { msPerRender: +(t / Math.max(1, n)).toFixed(2), renders: n };
}
export async function rbST() { const m = await import('/js/rigbatch.js'); const s = JSON.parse(JSON.stringify(m.ST)); for (const k of Object.keys(m.ST.why)) m.ST.why[k] = 0; m.ST.builds = m.ST.full = m.ST.buildMs = m.ST.syncMs = 0; return s; }
// one frame's real draw calls, by owner (the scene's top-level object under which the drawn mesh sits) and pass
export async function drawOwners(g) {
  const ren = g.R.renderer, sun = g.world.sky.sun, orig = ren.renderBufferDirect, by = new Map();
  const top = (o) => { let a = o, rig = null, nm = ''; while (a.parent && a.parent !== g.scene) { if (!rig && a.userData?.rb) rig = a; if (!nm && a.name && a !== o) nm = a.name; a = a.parent; } if (a.userData?.rb) rig = a; return (rig ? 'rig:' : '') + (a.name || a.type) + (rig ? '' : '/' + (nm || o.name || o.geometry?.type || '')); };
  ren.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) {
    const pass = ren.getRenderTarget() === sun.shadow.map ? 'S' : 'V', k = top(obj);
    const e = by.get(k) || by.set(k, { V: 0, S: 0 }).get(k); e[pass]++;
    return orig.apply(this, arguments);
  };
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  by.clear(); await new Promise((res) => requestAnimationFrame(res));
  ren.renderBufferDirect = orig;
  const rows = [...by].map(([k, e]) => [k, e.V, e.S]).sort((a, b) => b[1] + b[2] - a[1] - a[2]);
  // fold rig rows together
  const rig = rows.filter((r) => r[0].startsWith('rig:')).reduce((a, r) => [a[0] + 1, a[1] + r[1], a[2] + r[2]], [0, 0, 0]);
  return { total: rows.reduce((a, r) => [a[0] + r[1], a[1] + r[2]], [0, 0]), rigs: rig, top: rows.filter((r) => !r[0].startsWith('rig:')).slice(0, 25) };
}
// draws per character (view / shadow) with and without the batching, one frame each: the heaviest rigs
export async function rigDraws(g) {
  const m = await import('/js/rigbatch.js'), ren = g.R.renderer, orig = ren.renderBufferDirect;
  const one = async () => {
    const by = new Map();
    ren.renderBufferDirect = function (cam, scene, geo, mat, obj) {
      let r = null; for (let a = obj; a; a = a.parent) if (a.userData?.rb) { r = a; break; }
      if (r) { const e = by.get(r) || by.set(r, { V: 0, S: 0, name: r.name || r.userData.name || '' }).get(r); e[cam.isOrthographicCamera ? 'S' : 'V']++; }
      return orig.apply(this, arguments);
    };
    await new Promise((res) => requestAnimationFrame(res)); by.clear(); await new Promise((res) => requestAnimationFrame(res));
    ren.renderBufferDirect = orig; return by;
  };
  const a = await one(); m.setRigBatch(false); const b = await one(); m.setRigBatch(true);
  const rows = []; for (const [r, e] of new Map([...a, ...b])) { const x = a.get(r) || { V: 0, S: 0 }, y = b.get(r) || { V: 0, S: 0 }; rows.push([r === g.player.rig.root ? 'VAL' : (x.name || y.name || r.uuid.slice(0, 4)), x.V, x.S, y.V, y.S, r.userData.rb?.proxies?.length ?? r.userData.rb]); }
  rows.sort((p, q) => q[1] + q[2] - p[1] - p[2]);
  const sum = rows.reduce((s, r) => [s[0] + r[1], s[1] + r[2], s[2] + r[3], s[3] + r[4]], [0, 0, 0, 0]);
  return { 'batch V,S / nobatch V,S': sum, rigs: rows.length, top: rows.slice(0, 12) };
}
// what Val's merged meshes are split by: per proxy its material's kind (tint group, texture, own shader hook...)
export async function valMats(g) {
  const b = g.player.rig.root.userData.rb, out = {};
  for (const m of b.proxies) {
    const t = m.material, k = m.userData.outline ? 'hull' : t.vertexColors && t.color?.getHex() === 0xffffff ? 'tint:' + t.type : `${t.type}${t.map ? ' map' : ''}${t.onBeforeCompile !== Object.getPrototypeOf(t).onBeforeCompile ? ' obc' : ''}${t.vertexColors ? ' vc' : ''}${t.emissiveMap ? ' emap' : ''} ${t.name || ''}`;
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}
export async function valMaps(g) {
  const b = g.player.rig.root.userData.rb, rows = [], sig = {};
  for (const m of b.proxies) {
    const t = m.material; if (!t.map) continue; const im = t.map.image, uv = m.geometry.attributes.uv;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; if (uv) for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    rows.push([im?.width, im?.height, im?.constructor?.name, t.map.wrapS, t.map.magFilter, t.map.repeat.x, t.map.offset.x, t.map.matrixAutoUpdate, t.color.getHexString(), t.emissive?.getHexString(), +u0.toFixed(2), +u1.toFixed(2), +v0.toFixed(2), +v1.toFixed(2), t.map.id, t.map.flipY, t.transparent, t.alphaTest, t.side]);
    const k = Object.keys(t).filter((x) => !x.startsWith('_') && typeof t[x] !== 'object' && !['uuid', 'id', 'name', 'version'].includes(x)).map((x) => x + '=' + t[x]).join(',');
    sig[k] = (sig[k] || 0) + 1;
  }
  const maps = new Set(rows.map((r) => r[14]));
  return { n: rows.length, uniqueMaps: maps.size, sigs: Object.keys(sig).length, rows: rows.slice(0, 60) };
}
// which draws build a new shader program (a stall the first time): for `ms` ms, every renderBufferDirect after which the
// renderer holds one more program, with the object, its material and the pass
export async function newPrograms(g, ms = 15000) {
  const ren = g.R.renderer, orig = ren.renderBufferDirect, out = [];
  const owner = (o) => { const n = []; for (let a = o; a && a !== g.scene && n.length < 4; a = a.parent) if (a.name) n.push(a.name); return n.join('<'); };
  ren.renderBufferDirect = function (cam, scene, geo, mat, obj) {
    const n0 = ren.info.programs.length, t0 = performance.now(), r = orig.apply(this, arguments);
    if (ren.info.programs.length > n0) out.push(`${(performance.now() - t0).toFixed(0)}ms ${cam.isOrthographicCamera ? 'SHADOW' : 'view'} ${mat.type}${mat.map ? '+map' : ''}${mat.alphaTest ? '+atest' : ''}${obj.isSkinnedMesh ? '+skin' : ''}${obj.isInstancedMesh ? '+inst' : ''} ${obj.name || obj.type} <${owner(obj)}> t=${(g.time | 0)}`);
    return r;
  };
  await new Promise((res) => setTimeout(res, ms));
  ren.renderBufferDirect = orig;
  return out;
}
