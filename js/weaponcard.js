// Weapon looks, part 3 (Roy 09.11: "the presentation of the weapon EXPLANATIONS is not good enough"; "I did not quite understand the extra
// weapon you have to buy together with the DAGGER"): the words of the item card (ui.js itemTipHtml, the one card the satchel, the shops and
// the sale list share): the type line with the job, the look's own title and flavour, the stat groups, and the off-hand rule of a dagger,
// a charm, a pair, a bow and a wand in plain words. Strings he / en / es. Pure data: node reads it (tests/weapon_looks.mjs).
import { lookForId } from './weaponlooks.js';
import { lookTitle, lookFlavor, TIERS } from './weaponlooks_data.js';

export const JOB_NAME = { warrior: { he: 'לוחם', en: 'Warrior', es: 'Guerrero' }, archer: { he: 'קשת', en: 'Archer', es: 'Arquero' }, rogue: { he: 'נוכל', en: 'Rogue', es: 'Pícaro' }, mage: { he: 'קוסם', en: 'Mage', es: 'Mago' } };
export const CAT_JOB = { sword1: 'warrior', axe1: 'warrior', sword2: 'warrior', axe2: 'warrior', spear2: 'warrior', dualSword: 'warrior', dualAxe: 'warrior', shield: 'warrior',
  bow: 'archer', greatbow: 'archer', arrows: 'archer', dagger: 'rogue', rogPair: 'rogue', charm: 'rogue', wand: 'mage', staff: 'mage', focus: 'mage' };
export const GROUP = { off: { he: 'התקפה', en: 'Offense', es: 'Ataque' }, def: { he: 'הגנה', en: 'Defense', es: 'Defensa' }, util: { he: 'שימושי', en: 'Utility', es: 'Utilidad' } };
export const REACH = { he: 'טווח', en: 'Range', es: 'Alcance' };
export const OFFLINE = {
  dagger: { he: 'יד שנייה: קמע (לא חובה). קמע אינו נשק: הוא רק מוסיף בונוס, למשל מזל. הפגיון עובד גם בלי קמע. רוצה שני להבים? זוג להבים תופס את שתי הידיים.',
    en: 'Off-hand: a charm (optional). A charm is not a weapon: it only adds a bonus such as LUK. The dagger works fine without one. Want two blades? Paired Blades take both hands.',
    es: 'Mano libre: un amuleto (opcional). Un amuleto no es un arma: solo da una bonificación, como SUERTE. La daga funciona bien sin él. ¿Dos hojas? Las Hojas Pareadas ocupan ambas manos.' },
  charm: { he: 'יד שנייה של הפגיון. לא חובה, ולא נשק: בונוס בלבד. בלי פגיון בכלל לא תוכלי להשתמש בו.', en: 'The dagger\'s off hand. Optional, and not a weapon: a bonus only. It works only beside a dagger.',
    es: 'Mano libre de la daga. Opcional y no es un arma: solo una bonificación. Solo funciona junto a una daga.' },
  rogPair: { he: 'זוג להבים: פריט אחד שממלא את שתי הידיים. אין מה לקנות בנוסף, ואין יד שנייה.', en: 'Paired blades: one item that fills both hands. Nothing else to buy, and no off-hand.',
    es: 'Hojas pareadas: un solo objeto que ocupa ambas manos. No hay que comprar nada más ni hay mano libre.' },
  bow: { he: 'יד שנייה: חצים (בלי חצים: מכה מקרוב, בלי כישורי קשת).', en: 'Off-hand: arrows (without arrows: a close blow and no bow skills).', es: 'Mano libre: flechas (sin flechas: golpe cercano y sin habilidades de arco).' },
  greatbow: { he: 'יד שנייה: חצים (בלי חצים: מכה מקרוב).', en: 'Off-hand: arrows (without arrows: a close blow).', es: 'Mano libre: flechas (sin flechas: golpe cercano).' },
  arrows: { he: 'יד שנייה של הקשת. לא נגמרים.', en: 'The bow\'s off hand. They never run out.', es: 'Mano libre del arco. Nunca se acaban.' },
  wand: { he: 'יד שנייה: מוקד (לא חובה).', en: 'Off-hand: a focus (optional).', es: 'Mano libre: un foco (opcional).' },
  focus: { he: 'יד שנייה של השרביט. לא חובה.', en: 'The wand\'s off hand. Optional.', es: 'Mano libre de la varita. Opcional.' },
  staff: { he: 'מטה: שתי ידיים, בלי יד שנייה.', en: 'Staff: both hands, no off-hand.', es: 'Bastón: ambas manos, sin mano libre.' },
};
export const OFFHAND_TYPE = { he: 'יד שנייה (לא חובה)', en: 'Off-hand (optional)', es: 'Mano libre (opcional)' };
const OFF_CATS = new Set(['charm', 'arrows', 'focus']);
const both = (a, b) => ({ he: `${a.he} · ${b.he}`, en: `${a.en} · ${b.en}`, es: `${a.es || a.en} · ${b.es || b.en}` });
// everything the card adds for an item: its type line, the look's title and flavour, the off-hand rule. cat: the catalog category
// (null: not a weapon). jobs: true online (the warrior's pieces carry the job too)
export function weaponCard(id, cat, catName, jobs = false) {
  if (!cat) return null;
  const look = lookForId(id), job = CAT_JOB[cat];
  const j = job && (jobs || job !== 'warrior') ? JOB_NAME[job] : null;
  const base = OFF_CATS.has(cat) ? both(OFFHAND_TYPE, catName) : catName;
  const l3 = (f) => ({ he: f('he'), en: f('en'), es: f('es') });
  return { look, typeLine: j ? both(base, j) : base, job: j,
    styleTitle: look ? l3((l) => lookTitle(look, l)) : null, flavor: look ? l3((l) => lookFlavor(look, l)) : null, tier: look ? TIERS[look.tier] : null,
    off: OFFLINE[cat] || null };
}
