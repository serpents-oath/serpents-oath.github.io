// BETA ONLINE: the hidden forges (Roy 27.10: "crafting very high-level items is only in secret places"; data.js FORGES).
// Each stands in the world from the start, far from any road, in land whose monsters are about its recipes' level, but it is
// on no map until she walks up to it (index.js findForge); then its mark (the artificer's flame) stays on both maps and the
// forge itself is where its recipes are made (interact: the craft window, window.js, in the forge's own mode).
//   anvil   Hephaestus' fallen anvil: a cracked stone ring, a huge black anvil, a hammer left on it, a coal bed glowing
//   hearth  the Cyclopes' hearth: a round stone hearth with a fire that never dies, three great tongs, a ring of basalt
//   altar   the altar of the first fire: white marble steps, a low altar, a violet flame, broken columns round it
// Cheap: a few dozen meshes each, baked (props.js bake) apart from the flames, which flicker only while she is near.
import * as THREE from '../../three.module.min.js';
import { box, cyl, tcyl, ball, cone } from '../../models.js';
import { bake } from '../../props.js';
import * as T from '../../terrain.js';
import { t } from '../../i18n.js';
import { FORGES, FIND_R } from './data.js';
import { findForge } from './index.js';

const GLOW = { basic: true, noShadow: true };
function ring(parent, r, n, color, h, w, y = 0) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = box(parent, w, h * (.7 + ((i * 37) % 10) / 30), w * .8, color, Math.sin(a) * r, y + h / 2, Math.cos(a) * r); b.rotation.y = a + ((i * 13) % 7) * .05; } }
function column(parent, x, z, h, color, broken) {
  const c = new THREE.Group(); c.position.set(x, 0, z); parent.add(c);
  box(c, .9, .25, .9, color, 0, .12, 0); tcyl(c, .32, .36, h, color, 0, .25 + h / 2, 0, 10);
  if (!broken) box(c, .95, .25, .95, color, 0, .37 + h, 0); else { const d = tcyl(c, .32, .32, .7, color, .9, .3, .4, 10); d.rotation.z = Math.PI / 2; d.rotation.y = .6; }
  return c;
}
// the forge's model (local: ground at y 0, facing +z) and its flames (kept out of the bake so they can flicker)
export function buildForge(F) {
  const root = new THREE.Group(), flames = [], S = F.stone, C = F.color;
  const flame = (x, y, z, s = 1, col = C) => { const f = new THREE.Group(); f.position.set(x, y, z); root.add(f); f.userData.dynamic = true;
    cone(f, .32 * s, 1.1 * s, col, 0, .5 * s, 0, 6, GLOW); cone(f, .2 * s, .8 * s, '#fff0b0', 0, .4 * s, .02, 5, GLOW); flames.push(f); return f; };
  if (F.kind === 'anvil') {
    tcyl(root, 4.2, 4.6, .35, S, 0, .17, 0, 14); ring(root, 4.4, 14, shade(S), 1.2, .9, .2);
    box(root, 2.2, .5, 1.4, '#2a2a30', 0, .6, 0); box(root, 1.2, .9, .9, '#2a2a30', 0, 1.25, 0); // the anvil's foot and waist
    box(root, 3.0, .5, 1.1, '#34343c', 0, 1.9, 0); const horn = cone(root, .5, 1.3, '#34343c', 2.1, 1.9, 0, 8); horn.rotation.z = -Math.PI / 2;
    box(root, .12, .02, 1.12, '#ff8a3a', -.6, 1.6, 0, GLOW); box(root, .08, .5, .02, '#ff8a3a', -.6, 1.35, .56, GLOW); // a crack that glows
    const hm = new THREE.Group(); hm.position.set(-.5, 2.2, .1); hm.rotation.y = .5; root.add(hm); tcyl(hm, .07, .08, 1.6, '#6a4a2a', 0, 0, 0, 6).rotation.z = Math.PI / 2; box(hm, .5, .5, .7, '#3a3a40', -.85, 0, 0);
    tcyl(root, 1.1, 1.2, .3, '#2a2220', -2.6, .25, -1.6, 10); ball(root, .9, '#ff5a1a', -2.6, .3, -1.6, 1, GLOW).scale.y = .3; flame(-2.6, .4, -1.6, .8);
  } else if (F.kind === 'hearth') {
    tcyl(root, 4, 4.4, .3, S, 0, .15, 0, 12); ring(root, 4.6, 10, '#2a2426', 2.2, 1.2, .1);
    tcyl(root, 1.6, 1.9, 1, '#5a4a44', 0, .8, 0, 12); tcyl(root, 1.25, 1.25, .2, '#2a1a14', 0, 1.25, 0, 12);
    ball(root, 1.1, '#ff4a1a', 0, 1.3, 0, 1, GLOW).scale.y = .35; flame(0, 1.3, 0, 1.6); flame(.5, 1.3, .3, 1); flame(-.45, 1.3, -.35, 1.1);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .4, tg = new THREE.Group(); tg.position.set(Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6); tg.rotation.y = a; root.add(tg);
      for (const sx of [-1, 1]) { const b = box(tg, .14, 3.2, .14, '#3a3a40', sx * .15, 1.6, 0); b.rotation.z = sx * .06; } }
    box(root, 2.4, 1.2, 1.4, '#3a3a40', 2.8, .6, -2.2).rotation.y = .7; // the great anvil of the thunderbolts
    box(root, .14, .9, .14, '#ffe27a', 2.8, 1.5, -2.2, GLOW).rotation.z = .5; // a half-forged bolt
  } else {
    for (let i = 0; i < 3; i++) tcyl(root, 4.4 - i * 1.1, 4.6 - i * 1.1, .3, i % 2 ? shade(S) : S, 0, .15 + i * .3, 0, 16);
    box(root, 1.8, .9, 1.2, '#e8e4dc', 0, 1.35, 0); box(root, 2.1, .14, 1.5, '#d8d0c0', 0, 1.85, 0);
    for (const sx of [-1, 1]) box(root, .1, .5, 1.2, '#b0a0d8', sx * .7, 1.3, .61, GLOW);
    ball(root, .55, '#b48aff', 0, 1.95, 0, 1, GLOW).scale.y = .4; flame(0, 1.95, 0, 1.4, '#c8a0ff'); flame(.3, 1.95, .2, .8, '#e8d0ff');
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + .3; column(root, Math.sin(a) * 5.4, Math.cos(a) * 5.4, i % 2 ? 3.6 : 1.6 + (i % 3) * .5, '#e4dfd4', i % 2 === 0); }
  }
  return { root, flames, colliders: [{ r: F.kind === 'altar' ? 1.5 : 1.8 }] };
}
function shade(c) { const n = parseInt(c.slice(1), 16), k = .8, r = ((n >> 16) & 255) * k, g = ((n >> 8) & 255) * k, b = (n & 255) * k; return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).replace(/\..*/, ''); }

// each forge in the world: its model, a solid core, its interaction (the forge's own craft window, once found) and the watch
// that finds it when she comes near. Returns [{ F, root, it }]
export function placeForges(g) {
  if (!g.scene || !g.world) return [];
  const out = [];
  for (const F of FORGES) {
    const h = T.heightAt(F.x, F.z);
    try { T.addFlat(F.x, F.z, 6, 6, h); g.world.chunks?.reserve?.(F.x, F.z, 9); } catch { /* the land already streamed: it sits as it is */ }
    const M = buildForge(F), root = M.root;
    root.position.set(F.x, g.world.ground(F.x, F.z), F.z); root.rotation.y = Math.atan2(-F.x, -F.z) % (Math.PI * 2); // (facing roughly inland)
    try { bake(root); } catch { /* unbaked is fine */ }
    g.scene.add(root);
    const col = g.world.collide?.add?.({ type: 'circle', x: F.x, z: F.z, r: M.colliders[0].r, kind: 'forge' });
    const pos = root.position;
    const it = g.addInteract?.({ pos, r: 4.2, h: 3, kind: 'social', label: () => t(F.name), cond: () => !g.cutscene && !!g.flags?.craft?.found?.[F.id], onUse: () => g.craft?.openForge(F) });
    let acc = 0, tt = 0, tg = 0;
    g.updaters?.push({ fn: (dt) => {
      const P = g.player?.pos; if (!P) return;
      const d = Math.hypot(P.x - F.x, P.z - F.z); if (d > 160) return;
      tt += dt;
      for (let i = 0; i < M.flames.length; i++) { const f = M.flames[i]; f.scale.set(1 + Math.sin(tt * 9 + i) * .08, 1 + Math.sin(tt * 13 + i * 2) * .18, 1 + Math.cos(tt * 8 + i) * .08); }
      if ((tg -= dt) <= 0) { tg = 1; pos.y = g.world.ground(F.x, F.z); }
      if ((acc += dt) > .4) {
        acc = 0;
        if (d < FIND_R && !g.cutscene && g.state === 'play') findForge(g, F);
        if (d < 40 && g.fx && Math.random() < .5) g.fx.spawn(new THREE.Vector3(F.x, pos.y + 1.6, F.z), 4, { colors: [F.color, '#fff0b0'], speed: 1.6, gravity: -1.5, life: 1.2, spread: .6, size: .08 });
      }
    } });
    out.push({ F, root, it, col });
  }
  return out;
}
