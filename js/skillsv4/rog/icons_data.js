// The ICON MANIFEST of the rogue's rework (Roy 26.11): every one of the 32, by spec id, in the warrior's and the archer's way
// (../wa/icons_data.js). The audit (the document's asset policy): each old rogue cell of the game's own sheet (sheet.js, cell n =
// the old skill SKL-n, SKL-080..119) was looked at; a cell is reused only where it already shows this skill's idea.
//   from    the cell of the game's own icon sheet the icon is built on
//   action  'reuse'  that old icon as it is (same silhouette and action)
//           'adapt'  that old icon recoloured / reframed, with the marks that tell this skill apart drawn on it
//           'new'    no old icon matched: drawn (ops) over the softened light of an old cell, in the sheet's own glossy style
//   ops     the build steps (tools/skills_rog_atlas.mjs). The green "+" is drawn on a timed buff of hers (BUFF, and the two
//           ultimates that are buffs: Seven Shades, Black Dome); ['noplus'] paints an old badge out (a passive).
//   The result is ONE third sheet (sheet_rog.js, 8 x 4 cells of 64 px), cell = rework_rog.js ROG_ICON_CELL[id]. Every 'adapt' and
//   'new' icon is the tool's composition and waits for Roy's eye. Old icons are not deleted: the retired cells stay in sheet.js.
const W = '#f4f0ff', S = '#d8e0ec', V = '#b070ff', VD = '#6a3ab0', K = '#0c0810', GR = '#7fe04a', R = '#ff4a5a', B = '#5ab8ff', GO = '#ffd24a', BZ = '#e0a850', NB = '#5a7aff';
export const ICONS = {
  'ROG-01-01': { from: 89, action: 'adapt', ops: [['slash', 12, 48, 52, 14, W, 2], ['slash', 12, 16, 52, 50, S, 2]] }, // crossed daggers + two silver cuts
  'ROG-01-02': { from: 82, action: 'new', ops: [['soft', .55], ['puddle', 32, 50, 22, GR], ['vial', 30, 30, 11, GR]] },
  'ROG-01-03': { from: 81, action: 'adapt', ops: [['drop', 46, 18, 6, R], ['arcback', 46, 26, 24, 46, R]] },
  'ROG-01-04': { from: 88, action: 'new', ops: [['soft', .5], ['hue', 80], ['boot', 30, 38, 15, '#c8f0d0']] },
  'ROG-01-05': { from: 81, action: 'adapt', ops: [['eye', 44, 20, 10, VD, true]] },
  'ROG-01-06': { from: 87, action: 'new', ops: [['soft', .55], ['reticle', 32, 32, 18, R], ['notch', 32, 32, 18, S]] },
  'ROG-01-07': { from: 88, action: 'new', ops: [['noplus'], ['soft', .5], ['hue', 60], ['boot', 28, 38, 14, '#e8f0ff'], ['up', 50, 20, 8, W], ['up', 42, 12, 6, W]] },
  'ROG-01-08': { from: 82, action: 'adapt', ops: [['hue', -60], ['flame', 46, 30, 9, B], ['flame', 54, 24, 6, '#c8f0ff']] },
  'ROG-02-01': { from: 90, action: 'reuse', ops: [] }, // Assassin's old smoke cloud with its "+": the same idea
  'ROG-02-02': { from: 89, action: 'adapt', ops: [['slash', 10, 46, 54, 12, W, 2], ['slash', 10, 32, 54, 32, '#e0c0ff', 2], ['slash', 10, 14, 54, 48, W, 2], ['star', 46, 18, 8, '#fff4d0']] },
  'ROG-02-03': { from: 81, action: 'adapt', ops: [['hue', -150], ['drop', 20, 44, 5, GR], ['drop', 30, 52, 4, GR]] },
  'ROG-02-04': { from: 88, action: 'reuse', ops: [] }, // Shade Slip's own icon (the skill is Shade Slip: Roy's "existing skill")
  'ROG-02-05': { from: 85, action: 'adapt', ops: [['noplus'], ['ghost', .6], ['ring', 32, 40, 20, '#c8b0ff', 1.5, .35]] },
  'ROG-02-06': { from: 111, action: 'new', ops: [['soft', .55], ['coin', 22, 42, 10, BZ], ['coin', 40, 46, 9, BZ], ['mask', 32, 22, 15, K]] },
  'ROG-02-07': { from: 80, action: 'adapt', ops: [['speed', 8, 50, 4, W], ['uturn', 48, 46, 6, S]] },
  'ROG-02-08': { from: 117, action: 'new', ops: [['soft', .6], ['star8', 32, 32, 24, NB], ['star8', 32, 32, 12, W], ['sparks', 32, 32, 26, '#2a3aa0']] },
  'ROG-03-01': { from: 96, action: 'adapt', ops: [['marks', [[14, 14], [24, 50], [50, 14], [52, 40], [32, 30]], W]] },
  'ROG-03-02': { from: 106, action: 'new', ops: [['soft', .5], ['hue', -150], ['boot', 16, 44, 8, '#c8f0d0'], ['boot', 32, 30, 9, '#e8fff0'], ['boot', 46, 46, 8, '#c8f0d0']] },
  'ROG-03-03': { from: 98, action: 'new', ops: [['noplus'], ['soft', .55], ['hand', 30, 48, 14, '#8a7a9a'], ['gem', 32, 22, 9, '#5ae0ff'], ['up', 32, 36, 5, W]] },
  'ROG-03-04': { from: 87, action: 'new', ops: [['soft', .55], ['ring', 30, 44, 18, V, 2.5, .38], ['arrow', 54, 52, 38, 46, GO, 3], ['dagger', 22, 12, 30, 36, S]] },
  'ROG-03-05': { from: 100, action: 'adapt', ops: [['hue', -40], ['ghostshift', 6, 4, .45]] },
  'ROG-03-06': { from: 117, action: 'new', ops: [['noplus'], ['soft', .45], ['dark', .35], ['slash', 6, 54, 58, 10, '#fff0b8', 3.5], ['slash', 14, 50, 54, 16, W, 1.2]] },
  'ROG-03-07': { from: 117, action: 'adapt', ops: [['hue', 20], ['firering', 32, 34, 20, V, K]] },
  'ROG-03-08': { from: 103, action: 'adapt', ops: [['shades', 32, 40, 24, 7, K, V], ['dagger', 32, 6, 32, 34, W]] },
  'ROG-04-01': { from: 110, action: 'new', ops: [['soft', .5], ['clock', 30, 34, 17, GO], ['slash', 12, 52, 50, 14, W, 1.5]] },
  'ROG-04-02': { from: 81, action: 'new', ops: [['noplus'], ['soft', .55], ['wrap', 10, 54, 54, 10, GO], ['wrap', 10, 10, 54, 54, '#ffe8a0'], ['dagger', 32, 14, 32, 44, S]] },
  'ROG-04-03': { from: 109, action: 'adapt', ops: [['flip'], ['dark', .25], ['speed', 30, 22, 4, VD], ['dagger', 50, 18, 42, 44, W]] },
  'ROG-04-04': { from: 108, action: 'adapt', ops: [['fan', 32, 30, 24, 7, S, 1.0], ['speed', 6, 54, 3, W]] },
  'ROG-04-05': { from: 117, action: 'new', ops: [['noplus'], ['soft', .5], ['fan', 32, 32, 26, 10, S, Math.PI], ['ring', 32, 32, 8, W, 2]] },
  'ROG-04-06': { from: 117, action: 'adapt', ops: [['ring', 32, 32, 22, '#e8d8ff', 2.5], ['sparks', 32, 32, 18, '#ffffff']] },
  'ROG-05-01': { from: 98, action: 'adapt', ops: [['noplus'], ['crack', 32, 24, 16, K], ['flame', 22, 52, 6, V], ['flame', 32, 50, 8, '#d080ff'], ['flame', 42, 52, 6, V]] },
  'ROG-05-02': { from: 117, action: 'new', ops: [['soft', .5], ['obsidian', 32, 40, 24], ['firering', 32, 40, 24, V, K], ['blades', 32, 34, W]] },
};
