// Round 33 (Roy's monster-ecology spec, section 7): a small sign beside every dungeon (cave) entrance: a weathered post with a
// painted board that reads the recommended level and the monster range, from the same numbers the cave spawns with
// (monsterdb.js caveConfig: the band of the cave's place and the story's floor). It stands beside the mouth, never in the way in,
// faces whoever comes up the path, and redraws itself when the band changes (a new chapter lifts the floor) or the language does.
// Built only near the player and hidden past a short distance (phones).
import * as THREE from '../three.module.min.js';
import { tcyl, box, ball, cone, band, rivets, dress, shade, PI, NS } from './kit.js';
import { t, LANG } from '../i18n.js';
import { L } from '../text.js';

const NEAR = 140, SHOW = 95;
const TXT = { rec: L('רמה מומלצת', 'Recommended Level'), range: L('טווח מפלצות', 'Monster Range'), den: L('מאורה', 'Den') };
function paint(cv, D, den) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, he = LANG === 'he';
  x.fillStyle = '#d8c09a'; x.fillRect(0, 0, W, H);
  // planks with grain, a dark burnt frame, nail heads: the V style's warm light and violet shade
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#cdb48c' : '#d8c09a'; x.fillRect(0, i * H / 4, W, H / 4); x.fillStyle = '#a88a64'; x.fillRect(0, (i + 1) * H / 4 - 2, W, 2); }
  for (let k = 0; k < 40; k++) { x.fillStyle = k % 3 ? '#c2a67e' : '#e6d2ae'; x.fillRect((k * 53) % W, (k * 29) % H, 10 + (k % 4) * 4, 1); }
  x.strokeStyle = '#4a3448'; x.lineWidth = 8; x.strokeRect(4, 4, W - 8, H - 8);
  x.fillStyle = '#3a2a3a'; for (const [a, b] of [[14, 14], [W - 14, 14], [14, H - 14], [W - 14, H - 14]]) { x.beginPath(); x.arc(a, b, 4, 0, PI * 2); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = he ? 'rtl' : 'ltr'; x.fillStyle = '#2a1a2a';
  const font = (px, w = 600) => (he ? `${w} ${px}px Rubik, sans-serif` : `${w} ${px}px "Pixelify Sans", monospace`);
  const fit = (s, px, w, y) => { let p = px; x.font = font(p, w); while (p > 10 && x.measureText(s).width > W - 34) { p -= 1; x.font = font(p, w); } x.fillText(s, W / 2, y); }; // (inside the frame, either language)
  fit(t(TXT.rec), 24, 600, H * .27);
  x.fillStyle = '#7a1a22'; fit(String(D.recommendedLevel), 54, 700, H * .55);
  x.fillStyle = '#2a1a2a'; fit(t(TXT.range) + '  \u2066' + D.min + '–' + D.max + '\u2069', 22, 600, H * .83); // (the range reads low to high in Hebrew too)
}
function build(c) {
  const g = new THREE.Group(), S = Math.min(1.4, c.S || 1);
  const wood = '#6a4a32', dark = '#4a3424', stone = '#7a746a';
  ball(g, .32, stone, 0, .05, 0, 0).scale.set(1, .45, 1); // a stone at its foot
  tcyl(g, .07, .09, 1.5, wood, 0, .75, 0, 6); band(g, .085, .018, dark, 0, .3, 0, PI / 2);
  cone(g, .09, .12, dark, 0, 1.56, 0, 6);
  const brd = new THREE.Group(); brd.position.set(0, 1.18, .1); g.add(brd);
  box(brd, 1.16, .62, .07, wood, 0, 0, 0); box(brd, 1.24, .07, .09, dark, 0, .33, 0); box(brd, 1.24, .07, .09, dark, 0, -.33, 0);
  rivets(brd, 2, .5, .25, .05, '#b4822e', .03, PI, -PI / 2, 'z');
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 136;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .56), new THREE.MeshBasicMaterial({ map: tex, fog: true }));
  face.position.set(0, 0, .04); face.userData.fx = true; brd.add(face);
  const r = { root: g }; try { dress(r, [[wood, 'wood'], [dark, 'wood'], [stone, 'stone'], ['#b4822e', 'metal']]); } catch (err) { /* plain colours are fine */ }
  g.scale.setScalar(S);
  return { g, cv, tex, key: '' };
}
export class CaveSigns {
  constructor(g, cfg) { this.g = g; this.cfg = cfg; this.t = 0; this.list = new Map(); }
  // the spot beside the mouth: clear of the arch to its side, a little out on the doorstep, facing out along the path
  spot(c) { const S = c.S || 1, f = c.face || 0, sx = Math.cos(f), sz = -Math.sin(f), fx = Math.sin(f), fz = Math.cos(f), side = 3.4 * S + .8, out = 1.6; return { x: c.x + sx * side + fx * out, z: c.z + sz * side + fz * out }; }
  update(dt) {
    const g = this.g, p = g.player; this.t -= dt; if (this.t > 0 || !p || !g.caves || !g.scene) return; this.t = .5;
    const out = !!g.world.realm;
    for (const c of g.caves) {
      const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); let s = this.list.get(c.id);
      if (!s && (out || d > NEAR)) continue;
      if (!s) { s = build(c); const at = this.spot(c); s.g.position.set(at.x, g.world.ground(at.x, at.z), at.z); s.g.rotation.y = c.face || 0; g.scene.add(s.g); this.list.set(c.id, s); s.c = c; }
      s.g.visible = !out && d < SHOW;
      if (!s.g.visible) continue;
      const D = this.cfg(c), key = D.recommendedLevel + ':' + D.min + ':' + D.max + ':' + LANG;
      if (key !== s.key) { s.key = key; paint(s.cv, D, c.den); s.tex.needsUpdate = true; s.D = D; }
    }
  }
  // the numbers on a sign right now (the tests read these against the cave's spawns)
  read(id) { return this.list.get(id)?.D || null; }
  dispose() { for (const s of this.list.values()) { s.g.removeFromParent(); s.tex.dispose(); } this.list.clear(); }
}
