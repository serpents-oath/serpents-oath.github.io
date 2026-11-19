// potions v1 (Roy 19.11, the "HP/MP useables 160 v1" package): the draughts' pictures. ONE atlas (js/potionart_data.js, built by
// tools/potionicons_build.py from the package's 128 px icons: only the ones the game uses, a 48 px and a 36 px cell each, crisp
// under image-rendering: pixelated) is decoded once; each draught's picture is cut from it once, on first ask, and kept.
//   * every item square (satchel, shops, tooltips, loot float, trade, bank, quick slots, the inspect window) asks weapons.js
//     iconFor(id): an EXTRA_ICONS entry per draught gives it the 48 px cut instead of a rendered 3D flask (cheaper, too: no
//     WebGL draw, no queue wait). The entry answers a data URL, or a Promise of one while the atlas is still decoding.
//   * the HUD's potion keys and the sprite stand-ins (ui.js: var(--pi-<potions.js iconName>)) get the 36 px cut: installArt calls
//     applyPotionVars once its own sprites are set, so these replace the old flask sprites of the same names.
// Only draughts that are items take part (potions.js defOf: the ladder's eight only while its flag is on). Nothing runs per frame.
import { COLS, BIG, SMALL, SMALL_Y, CELL, URL } from './potionart_data.js';
import { EXTRA_ICONS } from './weapons.js';
import { defOf, iconName } from './potions.js';

let img = null, loading = null;
const load = () => loading || (loading = new Promise((res) => {
  if (typeof Image === 'undefined') { res(null); return; }
  const im = new Image(); im.onload = () => res((img = im)); im.onerror = () => res(null); im.src = URL;
}));
const cut = (n, small) => {
  const s = small ? SMALL : BIG, c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(img, (n % COLS) * s, (small ? SMALL_Y : 0) + Math.floor(n / COLS) * s, s, s, 0, 0, s, s);
  return c.toDataURL('image/png');
};
const urls = new Map();
// the 48 px (or 36 px) picture of a draught: a data URL, a Promise of one while the atlas loads, or null (not in the atlas)
export function potionArt(id, small = false) {
  const e = CELL[id]; if (!e) return null;
  const k = id + (small ? '@s' : '');
  if (urls.has(k)) return urls.get(k);
  if (!img) return load().then((ok) => (ok ? potionArt(id, small) : null));
  const u = cut(e[0], small); urls.set(k, u); return u;
}
export const hasPotionArt = (id) => !!CELL[id] && !!defOf(id);
export const candidateOf = (id) => CELL[id]?.[1] || null;

for (const id of Object.keys(CELL)) if (defOf(id)) EXTRA_ICONS[id] = () => potionArt(id);

// set(name, url): ui.js installArt's CSS variable setter ('--' + name)
export function applyPotionVars(set) {
  load().then((ok) => { if (!ok) return; for (const id of Object.keys(CELL)) if (defOf(id)) set('pi-' + iconName(id), potionArt(id, true)); });
}
