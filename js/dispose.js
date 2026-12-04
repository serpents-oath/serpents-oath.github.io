// Roy 10.11 (bug A): "I have a SHIELD in my INVENTORY that I can neither throw away nor sell.. I don't know what it is."
// ONE place that says, for any weapon, piece of gear, mount or item, whether it can be thrown away and whether it can be sold,
// and if not, WHY (a he / en / es line). toss.js (the drag out of the satchel), shops.js (the sale window: it lists what it
// keeps, with the reason), the item cards (ui.js: a line on the card) and tests/item_dispose.mjs all read this.
//   disposeInfo(H, id, { name }) -> { drop: null | { key, text }, sell: null | { key, text } }   (null: it can be done)
// RULE: an ordinary item (a shield too) can always be thrown and sold. Only these are kept, each with its reason:
//   quest things (named quest) and keys, coins (sold never; thrown only from the purse, coins171), relics, maps / scrolls, the EXP draught, mounts, the story's keepsakes (her two
//   gift shields, the village weapons (body76: those are thrown once out of her hand, never sold), her dresses) and what she wears (take it off first). A shield put away by the hands rule
//   (two-hander in hand: rpg.js stowedShield) is NOT worn: it is sold and thrown like any spare.
import { WEAPONS, GEAR, ITEMS, STARTER_WEAPONS } from './weapons.js';
import { HEIRLOOMS } from './catalog.js';
import { MOUNTS } from './mounts.js';
import { QUESTS } from './quests.js';
import { L } from './text.js';
import { isOnline } from './mode.js';

const fmt = (o, k, v) => ({ he: o.he.replace(k, v.he), en: o.en.replace(k, v.en), es: (o.es || o.en).replace(k, v.es || v.en) });
export const WHY = {
  quest: L('חפץ משימה: נחוץ למשימה "{q}". אי אפשר למכור או לזרוק אותו.', 'Quest item: needed for "{q}". It cannot be sold or thrown away.', 'Objeto de misión: hace falta para "{q}". No se puede vender ni tirar.'),
  questAny: L('חפץ משימה: נשאר איתך עד שהמשימה תבקש אותו. אי אפשר למכור או לזרוק אותו.', 'Quest item: it stays with you until a quest asks for it. It cannot be sold or thrown away.', 'Objeto de misión: se queda contigo hasta que una misión lo pida. No se puede vender ni tirar.'),
  key: L('מפתח: פותח דרך ונשאר איתך. אי אפשר למכור או לזרוק אותו.', 'Key: it opens a way and stays with you. It cannot be sold or thrown away.', 'Llave: abre un camino y se queda contigo. No se puede vender ni tirar.'),
  heir: L('שמור: מתנה מהסיפור שלך, שלך לתמיד. אי אפשר למכור או לזרוק אותו.', 'Bound: a gift from your story, yours for good. It cannot be sold or thrown away.', 'Ligado: un regalo de tu historia, tuyo para siempre. No se puede vender ni tirar.'),
  worn: L('בשימוש: הסירי אותו קודם.', 'In use: take it off first.', 'En uso: quítatelo primero.'),
  mount: L('בהמת רכיבה: אוסף, לא נמכר ולא נזרק.', 'A mount: part of your collection, it is neither sold nor thrown away.', 'Una montura: parte de tu colección, no se vende ni se tira.'),
  coin: L('מטבעות: הכסף שלך. לא נמכר.', 'Coins: your purse. They are not sold.', 'Monedas: tu bolsa. No se venden.'), // (coins171, Roy 14.11: they can be thrown out now, from the purse)
  relic: L('שריד: מטבע של הסוחר הרוכב. אפשר לזרוק, אבל לא למכור.', 'Relic: the riding trader\'s coin. It can be thrown away, but not sold.', 'Reliquia: la moneda del mercader a caballo. Se puede tirar, pero no vender.'),
  map: L('מפה: משתמשים בה, לא מוכרים אותה.', 'A map: you use it, you do not sell it.', 'Un mapa: se usa, no se vende.'),
  scroll: L('מגילה: קוראים אותה, לא מוכרים אותה.', 'A scroll: you read it, you do not sell it.', 'Un pergamino: se lee, no se vende.'),
  craft: L('חומר יצירה: משמש אצל האומן, לא נמכר. אפשר לזרוק.', 'Crafting material: it is spent at the artificer, not sold. It can be thrown away.', 'Material de forja: se gasta con el artesano, no se vende. Se puede tirar.'),
  exp: L('שיקוי ניסיון: שותים אותו, לא מוכרים אותו.', 'Experience draught: you drink it, you do not sell it.', 'Poción de experiencia: se bebe, no se vende.'),
};
export const WHY_KEYS = Object.keys(WHY);

const raw = (id) => String(id).replace(/\^[el]$/, '');
// dress181 (Roy 15.11: "a black dress in my INVENTORY that I can do nothing with except wear it"): in BETA ONLINE the creation
// outfits (the white, the leather and the dark one, either body) are ordinary clothes: sold, thrown, traded and banked like any
// piece (the worn rule still holds: take it off first). Nothing in the body slot is the bare body and linen loincloth (body76),
// so she is never left with nothing on. The campaign's two dresses stay her story's keepsakes (main.js ownDresses gives them back)
export const STARTER_OUTFITS = new Set(['val_dress', 'leather_chiton', 'dark_chiton']);
export const plainOutfit = (id) => STARTER_OUTFITS.has(raw(id)) && isOnline();
export const isHeirloom = (id) => !plainOutfit(id) && !(WEAPONS[id]?.camFind || GEAR[id]?.camFind) && !!(HEIRLOOMS[raw(id)] || /^f~(keres_scythe|tide_trident)~/.test(id) || WEAPONS[id]?.gift || GEAR[id]?.gift || GEAR[id]?.outfit);
// the open (or any) quest that needs this thing: its title, or null
export function questFor(id) {
  for (const q of QUESTS) for (const s of q.steps || []) if (s.item === id && (s.k === 'collect' || s.k === 'bring' || s.k === 'give')) return q.title || null;
  for (const q of QUESTS) for (const s of q.steps || []) if (s.item === id) return q.title || null;
  return null;
}
const mk = (key, text) => ({ key, text });
const questWhy = (id) => { const q = questFor(id); return q ? mk('quest', fmt(WHY.quest, '{q}', { he: q.he, en: q.en, es: q.es || q.en })) : mk('quest', WHY.questAny); };

export const questText = (id) => questWhy(id).text;
export function disposeInfo(H, id) {
  const none = { drop: null, sell: null };
  if (!id) return none;
  if (MOUNTS[id] || GEAR[id]?.slot === 'mount') return { drop: mk('mount', WHY.mount), sell: mk('mount', WHY.mount) };
  const it = ITEMS[id];
  if (it) {
    if (it.kind === 'coin' || id === 'drachma') return { drop: null, sell: mk('coin', WHY.coin) }; // (coins171: thrown from the purse's coin, ui.js coinAsk)
    if (it.kind === 'quest') { const w = questWhy(id); return { drop: w, sell: w }; }
    if (it.kind === 'key') return { drop: mk('key', WHY.key), sell: mk('key', WHY.key) };
    if (it.kind === 'relic') return { drop: null, sell: mk('relic', WHY.relic) };
    if (it.kind === 'craft') return { drop: null, sell: mk('craft', WHY.craft) };
    if (it.kind === 'map') return { drop: null, sell: mk('map', WHY.map) };
    if (it.kind === 'scroll') return { drop: null, sell: mk('scroll', WHY.scroll) };
    if (it.noSell) return { drop: null, sell: mk('exp', WHY.exp) };
    return none;
  }
  if (!WEAPONS[id] && !GEAR[id]) return none;
  // body76 (Roy 10.11: "it must be possible to drop the starting weapon"): a starter weapon (the village spear, sword or axe) is
  // thrown away like any spare once it is out of her hand; it still is not sold (as before)
  if (isHeirloom(id) && !STARTER_WEAPONS.has(id)) return { drop: mk('heir', WHY.heir), sell: mk('heir', WHY.heir) };
  if (isHeirloom(id)) return { drop: H?.isWorn?.(id) ? mk('worn', WHY.worn) : null, sell: mk('heir', WHY.heir) }; // (in her hand: the worn rule below)
  // worn: the one copy in use stays (spare copies of it are free); the shield stowed by the hands rule is not worn
  if (H?.isWorn?.(id)) return { drop: mk('worn', WHY.worn), sell: (H.copies?.(id) || 0) <= 1 ? mk('worn', WHY.worn) : null };
  return none;
}
