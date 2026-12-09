// Roy 27.11 (item 11, CAMPAIGN ONLY): "Make sure every weapon she gets along the way is necessarily a bit stronger than the previous
// weapon. Players want to feel progress." The weapons the story and its quests hand her, in story order, each a step (about 6%)
// over the one before, by the catalog's own measure of damage a second (dmg x catalog.js styleRate at the style's pace). The forged
// story gifts are measured at the level she is expected to have there (Kampe's chapter 3: 9, the isle in chapter 4: 12).
//   1 the morning's sword (set_hunt_sword1, L1)            20.4  (as it was)
//   2 Bronze Kopis (q_smith, L3)                          21.6  (was 16.1)
//   3 Harbour Daggers (q_nets, L3)                        22.9  (was 11.3)
//   4 Philon's sword (village_blade, chapter 2)           24.3  (was 14.3)
//   5 Amazon Sagaris (q_amazons, L8)                      25.8  (was 15.7)
//   6 Scythe of the Keres (Hades, chapter 3, at L9)       27.8  (was 27.0)
//   7 Blades of Hermes (q_hermes2, L11)                   29.6  (was 15.6)
//   8 Tide Trident (Poseidon, chapter 4, at L12)          32.1  (as it was)
// main.js calls installCampWeapons() on the campaign's page only, before anything is forged or shown; online is untouched.
import { WEAPONS, CAMP_GIFT_K } from './weapons.js';
import { setRatingScale } from './weaponstats.js';

export const NAMED_K = { bronze_kopis: 1.341, harbor_daggers: 2.027, village_blade: 1.7, amazon_sagaris: 1.642, hermes_blades: 1.9 };
export const GIFT_K = { keres_scythe: 1.03 };
let done = false;
export function installCampWeapons() {
  if (done) return; done = true;
  setRatingScale(.1); // Roy 10.12: the cards' Speed / Crit ratings at a tenth in the campaign (weaponstats.js)
  for (const [id, k] of Object.entries(NAMED_K)) {
    const w = WEAPONS[id]; if (!w) continue;
    w.dmg = Math.round(w.dmg * k * 10) / 10; if (w.dps != null) w.dps = Math.round(w.dmg * w.speed * 10) / 10;
  }
  Object.assign(CAMP_GIFT_K, GIFT_K);
}
