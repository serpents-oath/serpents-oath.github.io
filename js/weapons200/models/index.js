// WEAPONS 200: every batch's models (one file each, registry.js batches()). Generated once with the batch list; a batch agent edits
// ONLY its own models/<batch>.js and icons/<batch>.js, never this file.
import * as m0 from './w1a.js';
import * as m1 from './w1b.js';
import * as m2 from './w2.js';
import * as m3 from './w3a.js';
import * as m4 from './w3b.js';
import * as m5 from './w4a.js';
import * as m6 from './w4b.js';
import * as m7 from './a1.js';
import * as m8 from './a2.js';
import * as m9 from './a3.js';
import * as m10 from './r1a.js';
import * as m11 from './r1b.js';
import * as m12 from './r2.js';
import * as m13 from './z1.js';
import * as m14 from './z2.js';
import * as m15 from './z3.js';
import * as m16 from './z4.js';
export const BATCH_FILES = [m0, m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16];
export const RECIPES = Object.assign({}, ...BATCH_FILES.map((m) => m.RECIPES));
export const SPECS = Object.assign({}, ...BATCH_FILES.map((m) => m.SPECS));
export const NAMES = Object.assign({}, ...BATCH_FILES.map((m) => m.NAMES));
