// perf158 (Roy 14.11: "The FPS only gets worse from moment to moment"): what a dropped subtree held on the graphics card.
// Things built anew each time they come near (a master village, a hall's people, a town's folk) were taken out of the
// scene without letting go of their geometries, so the card's memory grew at every visit. freeUnused(root, scene) disposes
// what root's subtree uses and nothing in the scene still does: its geometries (never one that shares a buffer with a
// geometry still drawn: three would keep binding the freed buffer there), and with mats also its materials and textures
// (only for a subtree whose materials no build in progress can share: three's compileAsync waits on them unattached).
// Safe even when the subtree comes back later: three uploads a disposed geometry or texture again on its next draw.
export function freeUnused(root, scene, mats = false) { // (root: one subtree or a list of them)
  const roots = [].concat(root || []).filter(Boolean); if (!roots.length) return;
  const used = new Set(), bufs = new Set(), texOf = (m, out) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) out.add(v); } };
  const useGeo = (geo) => { if (used.has(geo)) return; used.add(geo); if (geo.index) bufs.add(geo.index); for (const k in geo.attributes) bufs.add(geo.attributes[k]); };
  scene?.traverse((o) => {
    if (o.geometry) useGeo(o.geometry);
    if (mats) for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) { used.add(m); texOf(m, used); }
  });
  const geos = new Set(), ms = new Set(), texs = new Set();
  for (const r of roots) r.traverse((o) => {
    if (o.geometry && !o.userData.shared) geos.add(o.geometry);
    if (mats) for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) { ms.add(m); texOf(m, texs); }
  });
  for (const geo of geos) {
    if (used.has(geo) || (geo.index && bufs.has(geo.index))) continue;
    let shared = false; for (const k in geo.attributes) if (bufs.has(geo.attributes[k])) { shared = true; break; }
    if (!shared) geo.dispose();
  }
  for (const m of ms) if (!used.has(m)) m.dispose();
  for (const t of texs) if (!used.has(t) && !t.userData?.shared) t.dispose();
}
