// World visual upgrade (Roy 06.11, world_upgrade/SerpentsOath_Instructions.md section 1.9): the feature flag
// `worldVisualUpgrade` and the scale constants every asset builder in js/wvu/ reads.
// Flag: ?wvu=1 turns it on, ?wvu=0 off; without the parameter the pref (prefs.js `worldVisualUpgrade`, default true since Roy 07.11; ?wvu=0 is the rollback)
// decides. Off, nothing under js/wvu/ builds or changes anything: the game draws exactly as before.
import { pref } from '../prefs.js';

const q = (() => { try { return new URLSearchParams(location.search).get('wvu'); } catch { return null; } })();
export const WVU_ON = q === '1' ? true : q === '0' ? false : !!pref('worldVisualUpgrade');

// Scale conventions measured from the existing game (docs/world_upgrade/BASELINE_AUDIT.md section "Units"): 1 unit = 1 m.
export const UNITS = Object.freeze({
  PLAYER_HEIGHT_UNITS: 1.85,       // DESIGN.md: humanoids ~1.85 tall, root at the feet, facing +z
  DOOR_HEIGHT: 2.0,                // props.js gdoor: town house doors 2.0-2.1 m (the court house's street door 2.0 x .95)
  DOOR_WIDTH: .95,
  ROAD_WIDTH: 6.6,                 // chunks.js ground shader: packed road where roadAt() < 3.3 (half width)
  TREE_HEIGHT_RANGE: [1.7, 21.5],  // treekit.js: sapling 1.7 .. ancient cypress 21.5 (wild olives ~2.8, oaks ~4.5)
  TERRAIN_TEXEL_DENSITY: 16,       // texels per metre: props.js city textures (64 px over 4 m of plaster). The default camera
                                   // (main.js camDist: fov 30, 29 m away, pitch .98; look f: 2 css px per game px) shows 19-23
                                   // game px per metre of ground at 720p, so a texel covers 1.2-1.4 game pixels: crisp, no shimmer
});
