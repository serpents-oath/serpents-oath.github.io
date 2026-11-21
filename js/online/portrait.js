// BETA ONLINE: the character's picture for the website's Hall of Fame (Roy 26.10: the site has no 3D renderer, so the
// game paints each character and stores the picture with set_character_portrait). Roy 26.10 18:08: the WHOLE character,
// head to feet, with what it wears and holds today, not a bust; painted again whenever the player leaves the world, so it
// is never more than a day old.
// The picture: the character's own rig, standing still and facing straight forward (Roy 21.11), in the game's pixel look (render.js), drawn at 80 x 160
// and doubled with hard pixels to 160 x 320 (1:2, upright), on a transparent ground, in a fixed warm light (the same
// picture whatever the hour it is made). The frame holds 2.8 m from the feet up: the head, and a spear carried upright.
// The server takes a PNG of at most 256 x 512 and 30 KB (migrations/*_phase_cd.sql); these are 10 to 16 KB.
import * as THREE from '../three.module.min.js';
import { createRenderer } from '../render.js';
import { heroOf, settle, dropHero } from './heroes.js';

export const PORTRAIT = { w: 160, h: 320, scale: 2, maxBytes: 30720, frame: 2.8 };

// look: { appearance, gear, weapon } (a character row with its last save's gear), or an appearance alone.
// Returns a data: URL of the PNG ('' when it cannot be drawn: no WebGL)
export function portraitDataURL(look, { w = PORTRAIT.w, h = PORTRAIT.h, scale = PORTRAIT.scale } = {}) {
  let R = null, r = null;
  const row = look?.appearance ? look : { appearance: look };
  try {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff4e0', '#4a3a5a', 1.15));
    const key = new THREE.DirectionalLight('#ffe7c4', 1.55); key.position.set(-3, 5, 6); scene.add(key);
    const rim = new THREE.DirectionalLight('#9fd8ff', .7); rim.position.set(4, 3, -5); scene.add(rim);
    r = heroOf(row); r.root.rotation.y = 0; scene.add(r.root); settle(r, 50); // (Roy 21.11, the site's Hall of Fame: every figure faces straight forward, standing still)
    const pw = Math.round(w / scale), ph = Math.round(h / scale), fov = 12;
    const c = document.createElement('canvas');
    R = createRenderer(c, { fixed: [pw, ph], alpha: true, shadows: false, fov, outlinePx: 1 });
    // the whole figure: PORTRAIT.frame metres tall from 4 cm under the feet, seen level from the front
    const d = (PORTRAIT.frame / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2)), cy = PORTRAIT.frame / 2 - .04;
    R.camera.position.set(0, cy, d); R.camera.lookAt(0, cy, 0); R.camera.near = 1; R.camera.far = d + 10; R.camera.updateProjectionMatrix();
    R.render(scene);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const x = out.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(R.renderer.domElement, 0, 0, w, h);
    return out.toDataURL('image/png');
  } catch (e) { console.warn('portrait', e); return ''; }
  finally { dropHero(r); try { R?.renderer.dispose(); R?.renderer.forceContextLoss?.(); } catch { /* */ } }
}
// the bytes a base64 data: URL holds
export const dataURLBytes = (u) => { const b = String(u).split(',')[1] || ''; return Math.floor(b.length * 3 / 4) - (b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0); };
// a picture that fits the server's limit (at 160 x 320 it always does; a smaller one if somehow not)
export function makePortrait(look) {
  for (const [w, h] of [[PORTRAIT.w, PORTRAIT.h], [128, 256], [96, 192]]) {
    const u = portraitDataURL(look, { w, h });
    if (!u) return '';
    if (dataURLBytes(u) <= PORTRAIT.maxBytes) return u;
  }
  return '';
}
// paint and store; returns the data URL stored, or throws the server's error
export async function uploadPortrait(client, id, look) {
  const u = makePortrait(look);
  if (!u) throw Object.assign(new Error('PORTRAIT_INVALID'), { code: 'PORTRAIT_INVALID' });
  await client.rpc('set_character_portrait', { p_id: id, p_png_base64: u });
  return u;
}
