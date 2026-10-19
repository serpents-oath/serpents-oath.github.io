// Engine-level text for the open world (HUD hints, loading, travel, levels). Story and quest lines live with their scripts.
import { t, UI, NAMES } from './i18n.js';

export const L = (he, en) => ({ he, en });
const pct = (v) => Math.round(v * 100);

export const TX = {
  levelUpSub: (H) => L(`חיים ${Math.round(H.maxHp)} · מאנה ${Math.round(H.maxMp)} · עוצמה ${pct(H.stats.power)}%`, `Health ${Math.round(H.maxHp)} · Mana ${Math.round(H.maxMp)} · Power ${pct(H.stats.power)}%`),
  canWield: (names) => L(`עכשיו את יכולה להחזיק: <b>${names}</b>. פתחי את התיק (I) כדי להחליף.`, `You can now wield: <b>${names}</b>. Pop into your satchel (I) to swap.`),
  equipHint: L('נשק חדש וחזק יותר! פתחי את התיק (I) כדי להצטייד בו.', 'New weapon, and it hits harder! Pop into your satchel (I) to equip it.'),
  gearHint: L('ציוד חדש! פתחי את התיק (I) כדי ללבוש אותו.', 'New gear! Pop into your satchel (I) and put it on.'),
  weakWeapon: L('הנשק שלך חלש מדי מול המפלצות כאן, והמכות בקושי פוגעות. הגיע הזמן לנשק חזק יותר (I).', 'Your weapon is blunt against the monsters here, so your blows land soft. Time for a stronger one (I).'),
  wildGrows: (pct) => L(`<b>המפלצות מתחזקות.</b> כל מפלצת שנופלת מחשלת את הבאה: +${pct}% חיים`, `<b>The wild grows stronger.</b> Every monster you fell hardens the next: +${pct}% HP`),
  rareDrop: L('<b>שלל נדיר!</b> משהו נוצץ בין השרידים', '<b>Rare drop!</b> Something gleamed among the remains'),
  skillLearned: (s, key) => L(
    `כישור חדש: <b>${s.name.he}</b>${key ? ` · מקש <b>${key}</b>` : ' · הקצי אותו למקש בתיק (I)'}`,
    `New skill: <b>${s.name.en}</b>${key ? ` · key <b>${key}</b>` : ' · assign it to a key in your satchel (I)'}`),
  howDesk: UI.howDesk,
  howTouch: UI.howTouch,
  howObj: UI.howObj,
  fellSub: L('ההבטחה עדיין בתוקף. את קמה באבן הדרך האחרונה שהערת.', "The promise still stands. You'll be back on your feet at the last waystone you woke."),
  fellFight: L('ההבטחה עדיין בתוקף. את קמה שוב, כאן, וממשיכה להילחם.', 'The promise still stands. You rise again, right here, to fight on.'),
  rise: L('לקום', 'Get up'),
  kindName: (k) => ({
    home: L('בית', 'Home'), city: L('עיר', 'City'), town: L('עיירה', 'Town'), village: L('כפר', 'Village'),
    landmark: L('מקום אגדי', 'Landmark'), sea: L('בלב הים', 'At sea'),
  }[k] || L('מקום', 'Place')),
  noMapHere: L('המפה ריקה פה. המקום הזה לא מופיע באף מפה.', "The map's blank here. This place isn't on any map."),
  noTravelFight: L('אי אפשר לצאת למסע באמצע קרב.', "Can't travel mid-fight."),
  noTravelBoat: L('קודם רדי לחוף.', 'Get to shore first.'),
  needLevel: (lvl) => L(`צריך רמה ${lvl} כדי להחזיק את זה.`, `You need level ${lvl} to wield this.`),
  helpDesktop: L(
    'WASD תנועה · קליק מכה · קליק ימני מגן · רווח גלגול\nQ E R F כישורים · 1/2 שיקויים · T לדבר / לרכוב / לעלות לסירה\nH לקרוא לסוס · M מפה · I תיק · גלגלת זום · Esc הפסקה',
    'WASD move · click strike · right-click shield · Space roll\nQ E R F skills · 1/2 potions · T talk / ride / board\nH call horse · M map · I satchel · wheel zoom · Esc pause'),
  helpTouch: L(
    'ג׳ויסטיק משמאל לתנועה · כפתורים מימין: מכה, מגן, גלגול\nקשת הכישורים מעל המכה · הבקבוקון לשיקוי · הפרסה לסוס\nנגיעה במפה הקטנה פותחת את מפת העולם',
    'Left stick to move · right buttons: strike, shield, roll\nSkill arc above the strike button · flask for a potion · horseshoe for your horse\nTap the minimap for the world map'),
  saveQuit: L('לשמור ולצאת', 'Save and quit'),
  touchLabels: () => ({
    attack: t(L('מכה', 'ATK')), dodge: t(L('גלגול', 'ROLL')), block: t(L('מגן', 'SHIELD')), interact: t(L('פעולה', 'USE')),
  }),
  loadingProgress: L('טוענים את ההתקדמות שלך…', 'Loading your progress…'),
  loadingWorld: L('מעירים את העולם', 'Waking up the world'),
  ldLand: L('מסדרים חופים והרים…', 'Putting coasts and mountains in place…'),
  ldPlaces: L('מקימים ערים ומקדשים…', 'Building towns and temples…'),
  ldWorld: L('צובעים את האדמה מסביב…', 'Painting the land around you…'),
  ldReady: L('כמעט שם…', 'Almost there…'),
  mount: L('לעלות על הסוס', 'Ride'),
  dismount: L('לרדת מהסוס', 'Dismount'),
  board: L('לעלות לסירה', 'Board the boat'),
  disembark: L('לרדת לחוף', 'Go ashore'),
  whistleFar: L('הסוס לא שומע אותך מכאן.', "Your horse can't hear you from here."),
  noHorse: L('עוד אין לך סוס.', 'No horse yet.'),
  pickup: (name) => L(`להרים: ${name.he}`, `Pick up: ${name.en}`),
  open: L('לפתוח', 'Open'),
  read: L('לקרוא', 'Read'),
  talk: (who) => L(`לדבר עם ${who.he}`, `Talk to ${who.en}`),
  touchStone: L('לגעת באבן הדרך', 'Touch the waystone'),
  waystoneWoke: (name) => L(`אבן הדרך של <b>${name.he}</b> התעוררה. אפשר לקפוץ אליה מהמפה (M).`, `The <b>${name.en}</b> waystone is awake. You can jump back to it from the map (M).`),
  checkpoint: L('נקודת התחייה עודכנה', 'Respawn point saved'),
  chestEmpty: L('התיבה ריקה. באסה.', 'The chest is empty. Bummer.'),
  sealed: L('השער חתום. משהו הרבה יותר חזק ממך מחזיק אותו סגור.', "The gate's sealed. Something way stronger than you is holding it shut."),
  enterPortal: L('לעבור בשער', 'Step through'),
  night: L('לילה: המפלצות חזקות יותר, אבל נותנות יותר EXP', 'Night: monsters hit harder, but give more EXP'),
  day: L('בוקר. השמש זורחת', "Morning. The sun's up"),
};
export { NAMES };
