// The ICON MANIFEST of the warrior's and the archer's rework (Roy 25.11, section 5): every one of the 64, by spec id.
//   from    the cell of the game's own icon sheet (sheet.js: Roy's style board, cell n = the old skill SKL-n) the icon is built on
//   action  'reuse'  that old icon as it is (same silhouette, weapon and action)
//           'adapt'  that old icon recoloured / reframed, with the marks that tell this skill apart drawn on it
//           'new'    no old icon matched: drawn (ops) over the softened light of an old cell, in the sheet's own glossy style
//   ops     the build steps (tools/skills_wa_atlas.mjs). The green "+" of a BUFF is the sheet's own badge (drawn where the art has
//           none; painted out where an old cell had one and the new skill is not a BUFF).
//   The result is ONE second sheet (sheet_wa.js, 8 x 8 cells of 64 px), cell = rework.js ICON_CELL[id]: no file a skill, no
//   texture a cast. status: 'built' = in the sheet and shown in the bar, the skills window, the shop and the tooltip
//   (tests/skills_wa_ui.mjs); every 'adapt' and 'new' icon is the tool's composition and waits for Roy's eye ('review').
// Old icons are not deleted: the retired skills' cells stay in sheet.js.
const G = '#ffd24a', W = '#fff6e0', R = '#ff5a3a', B = '#7fd0ff', V = '#b08aff', K = '#0c0810', GR = '#7fe08a', BZ = '#e0a850';
export const ICONS = {
  // ---- warrior
  'WAR-01-01': { from: 1, action: 'adapt', ops: [['marks', [[46, 14], [52, 22], [40, 9]], W]] },
  'WAR-01-02': { from: 24, action: 'adapt', ops: [['hue', 25], ['star', 42, 22, 13, W]] },
  'WAR-01-03': { from: 22, action: 'new', ops: [['soft', .55], ['heart', 32, 34, 19, BZ], ['up', 32, 36, 12, W]] },
  'WAR-01-04': { from: 4, action: 'reuse', ops: [] },
  'WAR-01-05': { from: 3, action: 'new', ops: [['noplus'], ['soft', .6], ['hue', -110], ['heart', 26, 32, 15, R], ['waves', 44, 32, 3, W]] },
  'WAR-01-06': { from: 5, action: 'reuse', ops: [] },
  'WAR-01-07': { from: 21, action: 'adapt', ops: [['noplus'], ['crack', 32, 50, 26, '#ffb060']] },
  'WAR-01-08': { from: 6, action: 'adapt', ops: [['arrow', 40, 50, 12, 54, W, 4]] },
  'WAR-02-01': { from: 26, action: 'adapt', ops: [['marks', [[44, 12], [50, 20], [38, 8], [54, 30], [30, 6], [56, 40]], W]] },
  'WAR-02-02': { from: 7, action: 'reuse', ops: [] },
  'WAR-02-03': { from: 8, action: 'reuse', ops: [] },
  'WAR-02-04': { from: 9, action: 'adapt', ops: [['hue', 190], ['arcline', 10, 44, 54, 44, 22, W]] },
  'WAR-02-05': { from: 12, action: 'reuse', ops: [] },
  'WAR-02-06': { from: 10, action: 'adapt', ops: [['horns', 32, 14, 22, K]] },
  'WAR-02-07': { from: 16, action: 'new', ops: [['soft', .6], ['coin', 32, 32, 13], ['inward', 32, 32, 27, W]] },
  'WAR-02-08': { from: 27, action: 'adapt', ops: [['crack', 32, 34, 30, K], ['ring', 32, 34, 24, '#ffb060', 2]] },
  'WAR-03-01': { from: 15, action: 'adapt', ops: [['slash', 12, 50, 52, 14, W, 3]] },
  'WAR-03-02': { from: 12, action: 'adapt', ops: [['hue', 150], ['ring', 32, 32, 27, W, 1.5], ['ring', 32, 32, 20, B, 1.5]] },
  'WAR-03-03': { from: 13, action: 'adapt', ops: [['blades', 32, 30, G]] },
  'WAR-03-04': { from: 32, action: 'adapt', ops: [['zoom', 1.35], ['crack', 32, 54, 28, '#ffb060']] },
  'WAR-03-05': { from: 25, action: 'adapt', ops: [['soft', .35], ['dome', 32, 44, 24, B], ['sword', 32, 44, 26, W]] },
  'WAR-03-06': { from: 18, action: 'adapt', ops: [['noplus'], ['soft', .7], ['shields', 32, 34, 19, 6, BZ]] },
  'WAR-03-07': { from: 24, action: 'new', ops: [['soft', .8], ['hue', 250], ['rift', 6, 34, 58, 30, K, V]] },
  'WAR-03-08': { from: 19, action: 'adapt', ops: [['noplus'], ['hue', -160], ['sword', 32, 56, 30, W]] },
  'WAR-04-01': { from: 14, action: 'adapt', ops: [['ring', 32, 36, 27, G, 3], ['ring', 32, 36, 22, W, 1]] },
  'WAR-04-02': { from: 20, action: 'adapt', ops: [['fan', 32, 34, 26, 6, W]] },
  'WAR-04-03': { from: 36, action: 'adapt', ops: [['belt', 32, 36, 24, '#ffb040']] },
  'WAR-04-04': { from: 30, action: 'adapt', ops: [['drop', 46, 42, 10, '#e01828']] },
  'WAR-04-05': { from: 66, action: 'adapt', ops: [['hue', 140], ['sword', 32, 8, -34, W], ['ring', 32, 52, 22, G, 2, .4]] },
  'WAR-04-06': { from: 37, action: 'adapt', ops: [['soft', .45], ['sit', 32, 44, 15, K], ['fan', 32, 40, 28, 7, W]] },
  'WAR-05-01': { from: 79, action: 'new', ops: [['soft', .75], ['dragon', 32, 34, 24, ['#5ad86a', '#ff5a3a', '#5aa8ff', '#ffd84a', '#b070ff']]] },
  'WAR-05-02': { from: 70, action: 'new', ops: [['soft', .75], ['dragon', 32, 34, 25, ['#101018', '#f4f0e4'], true]] },
  // ---- archer
  'ARC-01-01': { from: 71, action: 'adapt', ops: [['hue', 150], ['arrow', 8, 56, 33, 31, W, 3]] },
  'ARC-01-02': { from: 59, action: 'adapt', ops: [['marks', [[22, 42], [34, 30], [46, 18]], W]] },
  'ARC-01-03': { from: 50, action: 'reuse', ops: [] },
  'ARC-01-04': { from: 52, action: 'adapt', ops: [['zig', [[8, 50], [24, 22], [40, 46], [56, 16]], W]] },
  'ARC-01-05': { from: 69, action: 'adapt', ops: [['ticks', 10, 54, 54, 54, 5, W]] },
  'ARC-01-06': { from: 55, action: 'new', ops: [['soft', .7], ['hue', 160], ['bow', 26, 32, 22, BZ], ['star', 46, 30, 11, W]] },
  'ARC-01-07': { from: 57, action: 'adapt', ops: [['tri', 14, 52, 50, 16, W]] },
  'ARC-01-08': { from: 75, action: 'new', ops: [['soft', .65], ['coin', 28, 36, 14], ['up', 48, 30, 11, W]] },
  'ARC-02-01': { from: 40, action: 'new', ops: [['soft', .6], ['arrow', 32, 56, 32, 8, W, 3], ['arrow', 32, 56, 8, 22, W, 3], ['arrow', 32, 56, 56, 22, W, 3]] },
  'ARC-02-02': { from: 52, action: 'adapt', ops: [['hue', 70], ['zig', [[6, 52], [18, 26], [30, 46], [40, 18], [50, 40], [58, 12]], G]] },
  'ARC-02-03': { from: 48, action: 'reuse', ops: [] },
  'ARC-02-04': { from: 49, action: 'adapt', ops: [['uturn', 40, 22, 11, W]] },
  'ARC-02-05': { from: 51, action: 'adapt', ops: [['ice', 32, 54, 26, B]] },
  'ARC-02-06': { from: 53, action: 'adapt', ops: [['rain', 8, G]] },
  'ARC-02-07': { from: 65, action: 'adapt', ops: [['hue', -75], ['flame', 34, 22, 12, '#ffb040']] },
  'ARC-02-08': { from: 47, action: 'adapt', ops: [['arrow', 50, 8, 44, 56, W, 3], ['ring', 44, 56, 9, B, 1.5, .4]] },
  'ARC-03-01': { from: 60, action: 'new', ops: [['soft', .75], ['dwarf', 22, 50, 15, BZ], ['dwarf', 44, 52, 13, '#c8a070']] },
  'ARC-03-02': { from: 61, action: 'reuse', ops: [] },
  'ARC-03-03': { from: 58, action: 'adapt', ops: [['star5', 22, 42, 10, W]] },
  'ARC-03-04': { from: 44, action: 'adapt', ops: [['eye', 34, 26, 15, V, true]] },
  'ARC-03-05': { from: 47, action: 'adapt', ops: [['hue', 170], ['bow', 14, 34, 20, W]] },
  'ARC-03-06': { from: 47, action: 'adapt', ops: [['flip'], ['coin', 46, 50, 9]] },
  'ARC-03-07': { from: 75, action: 'adapt', ops: [['hue', 150], ['radial', 32, 32, 29, 20, W]] },
  'ARC-03-08': { from: 63, action: 'new', ops: [['noplus'], ['soft', .8], ['arrow', 12, 56, 20, 12, '#ff7a2a', 4], ['arrow', 30, 58, 34, 8, '#7fd0ff', 4], ['arrow', 50, 56, 48, 12, '#c8a8ff', 4]] },
  'ARC-04-01': { from: 60, action: 'adapt', ops: [['soft', .5], ['tree', 14, 52, 22], ['tree', 32, 46, 28], ['tree', 50, 52, 22]] },
  'ARC-04-02': { from: 72, action: 'adapt', ops: [['fan', 32, 60, 50, 12, W, .9]] },
  'ARC-04-03': { from: 77, action: 'adapt', ops: [['star5', 24, 44, 12, W]] },
  'ARC-04-04': { from: 48, action: 'new', ops: [['soft', .8], ['hue', -40], ['funnel', 14, 54, 30, W], ['funnel', 32, 50, 36, B], ['funnel', 50, 54, 30, W]] },
  'ARC-04-05': { from: 64, action: 'adapt', ops: [['arrow', 8, 56, 52, 12, W, 3], ['wrap', 8, 56, 52, 12, '#d8f4ff']] },
  'ARC-04-06': { from: 55, action: 'adapt', ops: [['hue', 150], ['rain', 14, G]] },
  'ARC-05-01': { from: 70, action: 'adapt', ops: [['bow', 12, 32, 26, V], ['ring', 38, 32, 18, V, 2]] },
  'ARC-05-02': { from: 69, action: 'new', ops: [['soft', .85], ['dark', .45], ['cloud', 32, 16, 24], ['bolt', 20, 24, 16, 54, '#bfe4ff'], ['bolt', 34, 24, 36, 56, W], ['bolt', 48, 24, 50, 52, '#bfe4ff'], ['crack', 32, 58, 26, '#bfe4ff']] },
};
