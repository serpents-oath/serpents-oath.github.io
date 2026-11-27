// Roy 27.11 ("Potions: whatever looks like it is eaten and not drunk needs an eating animation instead of drinking"): which
// draughts are FOOD by their picture (potionlook.js: the package candidate each one wears), and what she holds while she eats
// it. Keyed by the candidate, not the item id, so the call follows the picture: a draught that wears a flask, a jar, a vessel,
// flowers, a crystal or a relic is not here and keeps the drinking gesture and its flask exactly as before.
//   FOOD   candidate -> { k: the held shape (models.js makeFood: fruit, berries, dates, meat, slab, cake, slice, mushroom),
//          c / c2 / c3: its colours }
//   eatOf(id) -> { id, k, c, c2, c3 } (one frozen record per draught, made once) or null for a drink. main.js puts it on
//          the player's anim state (anim.eat) beside drinkColor; realtime.js sends the item id with the drink act so the
//          others see the same food (avatars.js); models.js plays the eating pose while anim.drink runs and anim.eat is set.
// Same timing as the drink (entities.js DRINK_TIME, the effect at 380 ms): only the pose, the held model, a crumb puff and
// the sound differ.
import { LOOK } from './potionlook.js';

const F = (k, c, c2 = c, c3 = c2) => ({ k, c, c2, c3 });
export const FOOD = {
  'USE-HP-004': F('fruit', '#b8202e', '#e8c070'),            // potion_hp      Cracked Pomegranate
  'USE-HP-006': F('berries', '#6a2a8a', '#c02838', '#3a3a9a'), // potion_hp1   Berry Basket
  'USE-HP-013': F('dates', '#7a3e1c', '#a0562a'),             // potion_hp2     Dried Dates
  'USE-HP-018': F('meat', '#b8642a', '#f0e2c0'),              // potion_hp3     Roasted Drumstick
  'USE-HP-022': F('berries', '#6a7a2a', '#3a2a1a', '#8a8a3a'), // potion_hp4    Spiced Olive Bowl
  'USE-HP-028': F('berries', '#c02030', '#e04050', '#901828'), // potion_hp5    Crimson Berries Sack
  'USE-HP-030': F('berries', '#c83a2a', '#e0602a', '#a02a20'), // potion_hp6    Rosehip Mortar (crushed rosehips)
  'USE-HP-043': F('berries', '#c01828', '#e83848', '#a01020'), // potion_hp10   Pomegranate Tribute (seeds)
  'USE-MP-009': F('slice', '#a8d878', '#3a7a2a'),             // potion_mp2     Crisp Cucumber
  'USE-MP-024': F('berries', '#3a4ab8', '#5a6ad8', '#2a3a8a'), // potion_mp5    Oracular Berry Medley (blueberries)
  'USE-HP-055': F('cake', '#f4ecd8', '#fff8ec', '#c01828'),   // potion_hpp25   Ruby Berry Parfait (cream, a red berry)
  'USE-HP-056': F('berries', '#c02030', '#e0b030', '#6a2a8a'), // potion_hpp30  Ambrosia Fruit Chalice (fruit)
  'USE-MP-001': F('berries', '#4a2a7a', '#6a3a9a', '#3a1a5a'), // potion_both1  Moon Grapes
  'USE-HP-003': F('fruit', '#5a2a5a', '#5a7a2a'),             // potion_both2   Purple Fig
  'USE-MP-003': F('berries', '#2a2438', '#4a4060', '#1a1828'), // potion_both3  Midnight Berries
  'USE-MP-013': F('fruit', '#4a3a7a', '#5a7a2a'),             // potion_both4   Moonlit Figs
  'USE-MP-026': F('mushroom', '#5a5ad8', '#c8d0f0'),          // potion_both6   Duskcap Mushrooms
  'USE-HP-051': F('fruit', '#6a2a4a', '#5a7a2a'),             // potion_both7   Fig Custard (figs)
  'USE-MP-045': F('cake', '#e8c890', '#6a3ab8', '#f0d060'),   // potion_both8   Starfruit Pastry
  'USE-HP-045': F('cake', '#e8c890', '#fff4f0', '#c01828'),   // potion_hp11    Hero Berry Cake (ladder, behind its flag)
  'USE-HP-050': F('slab', '#e8784a', '#6a4a2a'),              // potion_hp12    Aegean Salmon Feast (ladder)
  'USE-MP-044': F('cake', '#5a8ad8', '#f0e8d8', '#e0c050'),   // potion_mp11    Azure Moon Cake (ladder)
};

const byId = new Map();
export function eatOf(id) {
  if (typeof id !== 'string') return null;
  if (byId.has(id)) return byId.get(id);
  const f = FOOD[LOOK[id]?.c]; const r = f ? Object.freeze({ id, ...f }) : null;
  byId.set(id, r); return r;
}
