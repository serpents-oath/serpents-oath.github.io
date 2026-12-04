// Roy 29.10: "Need to add an option to throw things on the floor by dragging out of the inventory."
// A card dragged out of the satchel and let go over the world (ui.js dndUp) lands here: the item (or a part of a stack) leaves
// her satchel, and only then lies on the ground at her feet as an ordinary Loot (main.js dropLoot), picked up again the usual
// way. It lies TOSS.life s (the campaign; it is not in the save: a reload loses what is still on the ground); online it is a
// shared drop (online/netloot.js wraps g.tossLoot): everyone in the zone sees it, hers and her party's at once (Roy 29.10), anyone's after LOOT.own s,
// gone after LOOT.life s. Online the save goes out first (now, not the usual 15 s later): no copy kept on a reload.
// What may never be thrown: what the old discard refused and more (tossBlock): quest things and keys (theirs alone),
// heirlooms and gifts, mounts, what she wears. coins171 (Roy 14.11): coins too now, from the purse's coin (ui.js coinAsk): a
// thrown drachma is picked up as it was thrown, never x1.5 (Loot.tossed, main.js onLoot; netloot.js says it to the zone), and
// online the purse reaches the server (progress.js sync) before the pile exists: no answer, no pile, the coins stay hers.
import { WEAPONS, GEAR, ITEMS } from './weapons.js';
import { HEIRLOOMS } from './catalog.js';
import { MOUNTS } from './mounts.js';
import { L } from './text.js';
import { disposeInfo, WHY } from './dispose.js';

export const TOSS = {
  life: 300,  // s: a thrown item lies this long in the campaign (a monster's drop: 120 s); online netloot's LOOT.life (150 s)
  away: 5.4,  // m: she must first step this far from it (the pick-up pull reaches 5 m, entities.js Loot), or it would fly back to her at once
  ahead: 1.1, // m: it lands this far in front of her
  // an item worth a word before it goes: Epic or better (an Epic / Legendary / Heroic weapon or piece, a set piece, an Epic item)
  valuable: new Set(['epic', 'legendary', 'mythic', 'heroic']),
};

export const TOSS_TEXT = {
  quest: L('חפצי משימה נשארים איתך.', 'Quest items stay with you.'),
  coin: L('מטבעות לא זורקים.', 'Coins cannot be thrown away.'),
  heir: L('זה שלך לתמיד. אי אפשר לזרוק אותו.', 'That one is yours for good. It cannot be thrown away.'),
  worn: L('הסירי אותו קודם.', 'Take it off first.'),
  mount: L('בהמת רכיבה לא זורקים.', 'A mount cannot be thrown away.'),
  none: L('אין לך את זה.', "You don't have that."),
  busy: L('לא עכשיו.', 'Not now.'),
  failed: L('לא נשמר: הפריט נשאר אצלך.', 'Not saved: the item stays with you.'),
};

export const heirloomOld = (id) => { const raw = String(id).replace(/\^[el]$/, ''); if (WEAPONS[id]?.camFind || GEAR[id]?.camFind) return false; return !!(HEIRLOOMS[raw] || /^f~(keres_scythe|tide_trident)~/.test(id) || WEAPONS[id]?.gift || GEAR[id]?.gift); };
const rarityOf = (id) => { const x = WEAPONS[id] || GEAR[id] || ITEMS[id]; if (!x) return null; return x.grade === 2 ? 'legendary' : x.grade === 1 ? 'epic' : x.rarity || null; };

export function installToss(g, { autosave, refresh, toast, t }) {
  // why this can't be thrown (a TOSS_TEXT key), or null; how many she has to throw
  const have = (id) => { const H = g.hero; if (!H) return 0; if (ITEMS[id]) return H.count(id); return H.copies(id); };
  function tossBlock(id) {
    const H = g.hero; if (!H) return 'busy';
    if (!ITEMS[id] && !WEAPONS[id] && !GEAR[id] && !MOUNTS[id]) return 'none';
    const d = disposeInfo(H, id).drop; if (d) return d.key; // (dispose.js: the one list of what is kept, with its reason)
    return have(id) > 0 ? null : 'none';
  }
  // the line that says why (he / en / es); a plain TOSS_TEXT line for busy / none / failed
  const whyText = (key, id) => { const d = disposeInfo(g.hero, id).drop; return d && d.key === key ? d.text : TOSS_TEXT[key] || WHY[key]; };
  let busy = false;
  // throw n of id: false (refused, with a toast) or true. The satchel and the save give it up BEFORE the drop is made.
  async function toss(id, n = 1) {
    const why = busy ? 'busy' : tossBlock(id) || (g.state !== 'play' || g.cutscene || !g.player ? 'busy' : null);
    if (why) { toast(t(whyText(why, id)), why === 'busy' ? 2600 : 4200); return false; }
    const H = g.hero, k = Math.max(1, Math.min(have(id), n | 0)), item = !!ITEMS[id];
    busy = true;
    try {
      if (item) { if (!H.takeItem(id, k)) return false; } else H.loseCopies(id, k);
      const back = () => { if (item) H.addItem(id, k); else for (let i = 0; i < k; i++) (WEAPONS[id] ? H.addWeapon(id) : H.addGear(id)); };
      // online: the save goes now, and the drop waits for the server's yes (its rev moves); no yes: it goes back into the satchel
      if (g.online && !g.noSave && id === 'drachma') { // (the world save does not carry the purse: report_progress does)
        const P = g.onlineProgress, s0 = P?.sent ?? 0;
        if (P?.sync) try { await P.sync(); } catch { /* */ }
        if (!P?.sync || P.sent === s0) { back(); refresh(); toast(t(TOSS_TEXT.failed), 3200); return false; }
      } else if (g.online && !g.noSave) {
        const r0 = g.online.rev, rec = g.onlineRecord?.();
        if (rec) try { await g.online.save(rec, { now: true }); } catch { /* */ }
        if (!rec || g.online.rev === r0) { back(); refresh(); toast(t(TOSS_TEXT.failed), 3200); return false; }
      } else autosave();
      const P = g.player, yaw = P.facing || 0, x = P.pos.x + Math.sin(yaw) * TOSS.ahead, z = P.pos.z + Math.cos(yaw) * TOSS.ahead;
      const Lt = g.tossLoot(id, k, x, z);
      refresh();
      return !!Lt;
    } finally { busy = false; }
  }
  // the drop itself (netloot.js wraps this one online): a Loot that waits for her to step away before it comes back to her
  g.tossLoot = (id, n, x, z) => {
    const k0 = g.pickups.length; g.dropLoot(id, n, x, z, true);
    const Lt = g.pickups.length > k0 ? g.pickups[g.pickups.length - 1] : null;
    if (Lt) { Lt.away = TOSS.away; Lt.life = TOSS.life; Lt.tossed = true; }
    return Lt;
  };
  const valuable = (id) => TOSS.valuable.has(rarityOf(id));
  g.toss = { toss, tossBlock, have, valuable, TOSS, whyText };
  return g.toss;
}
