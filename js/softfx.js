// Soft particles (Roy 05.11, on the bow charge preview: "you see all the squares around the character? It must not be
// squares like that - in general in the game, take this out, make it into something much more subtle"). Every flying spark,
// chip, ember, mote and puff used to be a little shaded cube (entities.js Particles, the skill kits' debris, trails and motes).
// They are now small round soft dots: one radial-gradient texture painted once, tinted by the effect's own colour (never a
// flat grey or the old violet shade), fading out smoothly. The game's low-res render target (render.js) still lands them on
// its pixel grid, so they read as soft pixel light, not as blur.
//  - softTexture(): the one shared texture (white, alpha falling off from the centre)
//  - softSprite(color, opacity): a THREE.Sprite wearing it (for kits that move each piece themselves)
//  - softDot(color, opacity, k): a Group holding such a sprite K times wider, so code that sets the piece's scale to a
//    cube's size (and its .material.opacity / .material.color) keeps working and gets a dot that reads like that cube did
import * as THREE from './three.module.min.js';

let TEX = null;
export function softTexture() {
  if (TEX) return TEX;
  const N = 32, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.22, 'rgba(255,255,255,.9)'); g.addColorStop(.5, 'rgba(255,255,255,.38)');
  g.addColorStop(.78, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, N, N);
  TEX = new THREE.CanvasTexture(c); TEX.colorSpace = THREE.SRGBColorSpace; TEX.generateMipmaps = false; TEX.minFilter = THREE.LinearFilter; TEX.magFilter = THREE.LinearFilter;
  TEX.userData.shared = true;
  return TEX;
}
// a sprite material for one dot (its own colour and opacity; the texture is shared)
export function softMaterial(color = '#ffffff', opacity = 1, additive = false) {
  const m = new THREE.SpriteMaterial({ map: softTexture(), color, transparent: true, opacity, depthWrite: false, fog: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.userData.own = true; return m;
}
export function softSprite(color, opacity = 1, additive = false) {
  const s = new THREE.Sprite(softMaterial(color, opacity, additive)); s.userData.soft = true; return s;
}
// a dot where a cube of side 1 (times the group's scale) used to be: the sprite is k wide, so the soft core matches the
// old cube's size; the group carries .material, so callers that fade or tint it need no change
export function softDot(color, opacity = 1, k = 1.6, additive = false) {
  const grp = new THREE.Group(), s = softSprite(color, opacity, additive); s.scale.setScalar(k); grp.add(s);
  grp.material = s.material; grp.userData.soft = true; return grp;
}
