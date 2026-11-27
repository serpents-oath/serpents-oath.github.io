// The ICON MANIFEST of the wizard's rework (Roy 27.11: "keep the design language of the skills ... if the icons of existing
// skills can be used, use them; what can't, fix it or replace it with a new icon in the same style"). Every one of the 56, by
// spec id, in the rogue's way (../rog/icons_data.js). The audit: each old wizard cell of the game's own sheet (sheet.js, cell n =
// the old skill SKL-n, SKL-120..191) was looked at; a cell is reused only where it already shows this skill's idea.
//   from    the cell of the game's own icon sheet the icon is built on
//   action  'reuse'  that old icon as it is (same silhouette and action)
//           'adapt'  that old icon recoloured / reframed, with the marks that tell this skill apart drawn on it
//           'new'    no old icon matched: drawn (ops) over the softened light of an old cell, in the sheet's own glossy style
//   ops     the build steps (tools/skills_wiz_atlas.mjs). The green "+" is drawn on a timed buff of hers (a BUFF, or a row typed
//           buff that is not passive) whose base cell has none; ['noplus'] paints an old badge out (a strike, a summon, an ultimate).
//   The result is ONE fourth sheet (sheet_wiz.js, 8 x 7 cells of 64 px), cell = rework_wiz.js WIZ_ICON_CELL[id]. Every 'adapt' and
//   'new' icon is the tool's composition and waits for Roy's eye. Old icons are not deleted: the retired cells stay in sheet.js.
const W = '#f4f0ff', K = '#0c0810', GO = '#ffd24a', GL = '#fff0a0', OR = '#ff8a2a', FI = '#ff5a1a', B = '#5ab8ff', CY = '#7af0ff',
  V = '#b070ff', VD = '#6a3ab0', GR = '#7fe04a', BR = '#8a5a30', S = '#d8e0ec', R = '#ff4a5a';
export const ICONS = {
  // ---- shared, job 1
  'WIZ-S-01-01': { from: 120, action: 'reuse', ops: [] }, // Emberbolt's own fireball (the skill is kept)
  'WIZ-S-01-02': { from: 182, action: 'new', ops: [['noplus'], ['soft', .55], ['orb', 32, 16, 7, GL], ['orb', 18, 42, 7, GL], ['orb', 46, 42, 7, GL], ['ring', 32, 34, 16, GO, 1.2]] },
  'WIZ-S-01-03': { from: 144, action: 'adapt', ops: [['up', 48, 46, 11, CY], ['ring', 32, 54, 16, CY, 1.5, .25]] },
  'WIZ-S-01-04': { from: 54, action: 'new', ops: [['soft', .5], ['owl', 30, 36, 17, '#a07850']] },
  'WIZ-S-01-05': { from: 173, action: 'reuse', ops: [] }, // the old blue arc wave: the same hop of light
  'WIZ-S-01-06': { from: 150, action: 'reuse', ops: [] }, // the old hourglass
  'WIZ-S-01-07': { from: 121, action: 'reuse', ops: [] }, // the old mana shield (with its "+")
  'WIZ-S-01-08': { from: 145, action: 'reuse', ops: [] }, // the old rising crystal (with its "+")
  // ---- damage (Hecate)
  'WIZ-D-02-01': { from: 135, action: 'new', ops: [['soft', .5], ['lance', 8, 56, 56, 8, FI, GL]] },
  'WIZ-D-02-02': { from: 143, action: 'reuse', ops: [] }, // the old forked lightning on a crowd
  'WIZ-D-02-03': { from: 163, action: 'reuse', ops: [] }, // the old empowered party (with its "+")
  'WIZ-D-02-04': { from: 128, action: 'reuse', ops: [] }, // Arcane Transit's own icon (the skill is kept)
  'WIZ-D-02-05': { from: 156, action: 'adapt', ops: [['noplus'], ['rain', [[20, 30], [36, 40], [50, 26], [28, 54], [46, 52]], '#c8d8ff', 12], ['star', 14, 12, 5, W]] },
  'WIZ-D-02-06': { from: 157, action: 'reuse', ops: [] }, // the old elements atom
  'WIZ-D-02-07': { from: 136, action: 'adapt', ops: [['uturn', 44, 40, 8, GO], ['star', 16, 14, 7, GL]] },
  'WIZ-D-02-08': { from: 135, action: 'new', ops: [['soft', .5], ['dark', .2], ['rain', [[14, 44], [26, 56], [38, 46], [50, 56], [56, 40]], OR, 18], ['orb', 32, 12, 6, GL]] },
  'WIZ-D-03-01': { from: 122, action: 'reuse', ops: [] }, // the old arcane target (precision)
  'WIZ-D-03-02': { from: 130, action: 'reuse', ops: [] }, // the old burning chains
  'WIZ-D-03-03': { from: 149, action: 'adapt', ops: [['hue', -70], ['ring', 32, 46, 24, CY, 2, .3], ['ring', 32, 46, 14, B, 2, .3]] },
  'WIZ-D-03-04': { from: 167, action: 'adapt', ops: [['arrow', 28, 40, 6, 40, GL, 3], ['arrow', 36, 40, 58, 40, GL, 3]] },
  'WIZ-D-03-05': { from: 186, action: 'adapt', ops: [['noplus'], ['hue', -25], ['flame', 22, 50, 6, OR], ['flame', 42, 50, 6, OR]] },
  'WIZ-D-03-06': { from: 129, action: 'adapt', ops: [['flame', 18, 48, 6, GL], ['flame', 32, 52, 7, GL], ['flame', 46, 48, 6, GL]] },
  'WIZ-D-03-07': { from: 159, action: 'reuse', ops: [] }, // the old living ember
  'WIZ-D-03-08': { from: 186, action: 'adapt', ops: [['noplus'], ['hue', -20], ['ring', 32, 52, 22, V, 2.5, .35], ['flame', 18, 52, 7, V], ['flame', 32, 56, 9, '#e8a0ff'], ['flame', 46, 52, 7, V]] },
  'WIZ-D-04-01': { from: 186, action: 'adapt', ops: [['noplus'], ['hue', -25], ['dark', .2], ['reticle', 14, 48, 8, R], ['reticle', 50, 48, 8, R]] },
  'WIZ-D-04-02': { from: 183, action: 'adapt', ops: [['gray', 1], ['crack', 28, 14, 16, '#3a3440']] },
  'WIZ-D-04-03': { from: 66, action: 'new', ops: [['soft', .5], ['ink', 32, 32, 22, K], ['sparks', 32, 32, 24, V]] },
  'WIZ-D-04-04': { from: 4, action: 'adapt', ops: [['hue', -90], ['brush', 8, 20, 54, 12, K], ['brush', 8, 36, 56, 30, K], ['brush', 10, 52, 54, 48, K]] },
  'WIZ-D-04-05': { from: 91, action: 'adapt', ops: [['hue', 160], ['wrap', 4, 60, 60, 4, GR], ['wrap', 4, 4, 60, 60, '#b8f070']] },
  'WIZ-D-04-06': { from: 117, action: 'new', ops: [['soft', .55], ['canvas', 32, 34, 22, 15, '#1a0a2a'], ['sparks', 32, 34, 12, V]] },
  'WIZ-D-05-01': { from: 75, action: 'new', ops: [['soft', .5], ['drake', 0, -2, .92, '#d8402a', '#8a1a10', GO], ['orb', 10, 58, 3.4, B], ['orb', 22, 60, 3.4, GR], ['orb', 42, 60, 3.4, GO], ['orb', 54, 58, 3.4, R]] },
  'WIZ-D-05-02': { from: 70, action: 'new', ops: [['soft', .65], ['ring', 32, 32, 27, V, 2.5], ['drake', 0, 0, .9, '#2a1c44', '#140c22', V]] },
  // ---- support (Asclepius)
  'WIZ-H-02-01': { from: 164, action: 'adapt', ops: [['noplus'], ['flame', 48, 46, 8, OR]] },
  'WIZ-H-02-02': { from: 178, action: 'adapt', ops: [['noplus'], ['hue', -160], ['ray', 12, 12, 58, 56, GL, [.4, .6, .8, .97]]] },
  'WIZ-H-02-03': { from: 184, action: 'new', ops: [['soft', .55], ['orb', 34, 30, 11, GL], ['star', 34, 30, 16, W]] },
  'WIZ-H-02-04': { from: 160, action: 'reuse', ops: [] }, // Luminous Transit's own icon (the skill is kept)
  'WIZ-H-02-05': { from: 162, action: 'new', ops: [['noplus'], ['soft', .5], ['roots2', 32, 54, '#8a5a2a', '#6ad04a']] },
  'WIZ-H-02-06': { from: 174, action: 'reuse', ops: [] }, // the old fellowship shield (with its "+")
  'WIZ-H-02-07': { from: 125, action: 'adapt', ops: [['up', 50, 46, -10, CY], ['gem', 14, 48, 6, B]] },
  'WIZ-H-02-08': { from: 181, action: 'adapt', ops: [['noplus'], ['ring', 32, 52, 26, GO, 2.5, .3], ['ring', 32, 52, 18, GL, 1.5, .3]] },
  'WIZ-H-03-01': { from: 182, action: 'new', ops: [['noplus'], ['soft', .5], ['hue', -170], ['bow', 26, 32, 22, GO, GL]] },
  'WIZ-H-03-02': { from: 190, action: 'reuse', ops: [] }, // the old glowing tree (with its "+")
  'WIZ-H-03-03': { from: 147, action: 'adapt', ops: [['ring', 32, 32, 22, GO, 3, 1.25], ['ring', 32, 32, 16, GL, 1.5, 1.25]] },
  'WIZ-H-03-04': { from: 165, action: 'adapt', ops: [['noplus'], ['hue', 60], ['arrow', 8, 54, 24, 40, CY, 2.2], ['arrow', 24, 46, 8, 60, V, 2.2]] },
  'WIZ-H-03-05': { from: 176, action: 'adapt', ops: [['noplus'], ['hue', -60], ['orb', 26, 14, 9, '#8ab0e8'], ['ring', 26, 14, 9, GO, 1.2]] },
  'WIZ-H-03-06': { from: 60, action: 'new', ops: [['soft', .5], ['treant', 32, 34, 22, '#6a4a2a']] },
  'WIZ-H-03-07': { from: 162, action: 'adapt', ops: [['speed', 4, 54, 4, W], ['arrow', 30, 56, 56, 56, GL, 2]] },
  'WIZ-H-03-08': { from: 190, action: 'adapt', ops: [['noplus'], ['hue', 30], ['ghost', .75], ['sparks', 32, 30, 26, GL]] },
  'WIZ-H-04-01': { from: 142, action: 'adapt', ops: [['tornado', 26, 38, 34, W]] },
  'WIZ-H-04-02': { from: 189, action: 'reuse', ops: [] }, // the old laurel (with its "+")
  'WIZ-H-04-03': { from: 177, action: 'adapt', ops: [['noplus'], ['rain', [[14, 30], [26, 40], [40, 36], [52, 28]], GL, 22]] },
  'WIZ-H-04-04': { from: 148, action: 'adapt', ops: [['uturn', 18, 40, 8, CY], ['uturn', 46, 40, 8, CY]] },
  'WIZ-H-04-05': { from: 191, action: 'reuse', ops: [] }, // the old chalice (with its "+")
  'WIZ-H-04-06': { from: 184, action: 'new', ops: [['soft', .5], ['halo', 32, 12, 10, GO], ['wings2', 32, 46, 30, GO, '#a8d4ff'], ['orb', 32, 44, 6, W]] },
  'WIZ-H-05-01': { from: 70, action: 'new', ops: [['noplus'], ['soft', .6], ['demon', 20, 34, 12, '#14101c', R], ['demon', 44, 34, 12, '#f4f0ff', '#5ab8ff']] },
  'WIZ-H-05-02': { from: 117, action: 'new', ops: [['soft', .55], ['beams', 32, 30, 5, 34, GL], ['demon', 32, 28, 20, '#5a5070', GO]] },
};
