// Roy 05.12 (side quests, CAMPAIGN ONLY): the models of the side quests' capes (js/campgear/data.js X.C, made by
// tools/campgear_data.mjs). Each is cut the way the seven catalog capes are (gear_capes.js: models.js capeRig, a painted
// pixel-art cloth, a rolled collar, cords to clasps on her chest), in its own colours and with its own woven pattern:
//   net (Roye's mended net), stripe (a captain's border), wave (wind / sea), scale (gorgon scales), stones (Pyrrha's field),
//   rain, feathers (the Stymphalian birds), thread (Ariadne's thread turned back), lyre (Orpheus).
// Grade (gearkit.js R: a Heroes' Trial cape comes Normal / Epic / Legendary by the save's tier) adds a border and then gold
// and a few glowing motes, as the catalog capes do. Built once per item and batched like every worn piece (no per-frame work).
import { KIT } from '../weapons.js';
import { R, glowBall, motes } from '../gearkit.js';
import { capeRig } from '../models.js';
import { ramp, paFolds, paHem } from '../pxart.js';
import { clothMats, selvage, cords, collar, disc } from '../gear_capes.js';

const { pivot } = KIT;
function paint(d) {
  const [, , rim, acc] = d.pal;
  return (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let i = 0; i < c.W * c.H / 14; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, c.rnd() < .5 ? Q[2] : Q[4]); // the weave
    paFolds(c, Q, { n: 6, fan: .6, y0: 6 });
    const A = ramp(acc, 6), B = ramp(rim, 6), y0 = c.H - 12;
    switch (d.pattern) {
      case 'net': for (let y = 10; y < y0; y += 6) for (let x = (y % 12 ? 0 : 3); x < c.W; x += 6) { c.P(x, y, B[2]); c.P(x + 1, y + 1, B[2]); c.P(x - 1, y + 1, B[2]); c.P(x, y + 2, B[1]); } break;
      case 'stripe': for (const x0 of [3, c.W - 7]) c.R(x0, 4, 4, y0 - 4, B[3]); break;
      case 'wave': for (let k = 0; k < 3; k++) for (let x = 0; x < c.W; x++) { const y = 30 + k * 22 + Math.round(Math.sin((x + k * 3) / 7 * Math.PI) * 2.4); c.P(x, y, Q[5]); c.P(x, y + 1, A[2]); } break;
      case 'scale': for (let y = 8; y < y0; y += 5) for (let x = (y % 10 ? 0 : 3); x < c.W; x += 6) { for (let a = 0; a < 5; a++) c.P(x + a - 2, y + (a === 0 || a === 4 ? 0 : 1), Q[1]); c.P(x, y + 2, Q[5]); } break;
      case 'stones': for (let i = 0; i < 26; i++) { const x = c.rnd() * (c.W - 4) | 0, y = 12 + (c.rnd() * (y0 - 16) | 0); c.R(x, y, 3, 2, B[2]); c.P(x, y, B[4]); } break;
      case 'rain': for (let x = 2; x < c.W; x += 4) for (let y = (x * 7) % 9 + 6; y < y0; y += 9) { c.P(x, y, A[4]); c.P(x, y + 1, A[3]); c.P(x, y + 2, A[2]); } break;
      case 'feathers': for (let y = 10; y < y0; y += 12) for (let x = (y % 24 ? 4 : 10); x < c.W - 2; x += 12) for (let k = 0; k < 7; k++) { c.P(x + (k >> 1), y + k, A[3]); c.P(x - (k >> 1), y + k, A[2]); c.P(x, y + k, B[4]); } break;
      case 'thread': { let x = c.W >> 1; for (let y = 6; y < y0; y++) { x += Math.round(Math.sin(y / 5) * 1.2); x = Math.max(2, Math.min(c.W - 3, x)); c.P(x, y, A[4]); c.P(x + 1, y, A[2]); } break; }
      case 'lyre': { const cx = c.W >> 1, cy = 40; for (let a = 0; a < 14; a++) { const t = a / 13 * Math.PI; c.P(cx + Math.round(Math.cos(t) * 9), cy - Math.round(Math.sin(t) * 12), B[4]); } for (let s = -2; s <= 2; s++) for (let y = cy - 10; y < cy + 2; y++) c.P(cx + s * 3, y, A[3]); c.R(cx - 9, cy + 2, 19, 2, B[3]); break; }
    }
    c.R(0, y0, c.W, 8, B[2]); c.R(0, y0, c.W, 1, B[4]); c.R(0, y0 + 7, c.W, 1, B[0]); // the hem band
    if (g >= 1) { c.R(0, y0 - 3, c.W, 1, A[4]); for (let y = 6; y < y0 - 4; y++) { c.P(2, y, A[3]); c.P(c.W - 3, y, A[3]); } } // a border (finer)
    if (g >= 2) { const G = ramp('#e8b840', 6); for (let x = 2; x < c.W; x += 5) { c.P(x, y0 + 3, G[5]); c.P(x + 1, y0 + 4, G[4]); } } // gold (legendary)
    paHem(c, Q, c.H - 3); selvage(c, Q);
  };
}
export function capeBuilder(d) {
  const [cloth, lining, rim, acc] = d.pal;
  return (t) => {
    const g = R(), m = pivot(t, 0, .645, -.205);
    const mats = clothMats('side:' + d.id, cloth, lining, rim, paint(d));
    const C = capeRig(m, { len: .98, w0: .35, w1: .6, tilt: .15, wrap: .06, th: .022 }, mats);
    collar(m, C, lining, .03);
    cords(t, C, rim, (q) => disc(q, .036, rim, acc, g >= 1 ? acc : null));
    if (g >= 2) { glowBall(m, .014, acc, 0, -.24, -.04); motes(m, 6, .22, -.1, -.8, acc); }
  };
}
