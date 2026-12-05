// Engine-level text for the open world (HUD hints, loading, travel, levels). Story and quest lines live with their scripts.
import { actionKey } from './keys.js';
import { t, UI, NAMES } from './i18n.js';
import { campSta, staPool } from './campsta.js';
import { reqWord } from './reqword.js';

export const L = (he, en, es) => (es == null ? { he, en } : { he, en, es }); // (es: BETA ONLINE's Spanish, where a line has one; without it t() falls back to English)
const pct = (v) => Math.round(v * 100);
const poolOf = (H) => Math.round(campSta() ? staPool(H.level) : H.maxMp); // Roy 03.12: the campaign's second pool is stamina (campsta.js), the label swaps via i18n t()

export const TX = {
  levelUpSub: (H) => L(`חיים ${Math.round(H.maxHp)} · מאנה ${poolOf(H)} · עוצמה ${pct(H.stats.power)}%`, `Health ${Math.round(H.maxHp)} · Mana ${poolOf(H)} · Power ${pct(H.stats.power)}%`),
  canWield: (names) => L(`עכשיו את יכולה להחזיק: <b>${names}</b>. החליפי בתיק (${actionKey('inventory')}).`, `You can now wield: <b>${names}</b>. Swap in your satchel (${actionKey('inventory')}).`),
  get equipHint() { const k = actionKey('inventory'); return L(`נשק חדש וחזק יותר! הצטיידי בו בתיק (${k}).`, `A stronger weapon! Equip it in your satchel (${k}).`); },
  get gearHint() { const k = actionKey('inventory'); return L(`ציוד חדש! לבשי אותו בתיק (${k}).`, `New gear! Put it on in your satchel (${k}).`); },
  spareCopy: (name, n) => L(`${name.he}: עותק נוסף (${n} בסך הכל). שלושה זהים מתאחדים אצל האלכימאי.`, `${name.en}: spare copy (${n} in all). Three of a kind fuse at the Alchemist.`),
  get weakWeapon() { const k = actionKey('inventory'); return L(`הנשק שלך חלש מדי כאן. הגיע הזמן לנשק חזק יותר (${k}).`, `Your weapon is too weak here. Time for a stronger one (${k}).`); },
  wildGrows: (pct) => L(`<b>המפלצות מתחזקות:</b> +${pct}% חיים`, `<b>The wild grows stronger:</b> +${pct}% HP`),
  rareDrop: L('<b>שלל נדיר!</b> משהו נוצץ בין השרידים', '<b>Rare drop!</b> Something gleamed among the remains'),
  skillLearned: (s, key) => L(
    `כישור חדש: <b>${s.name.he}</b>${key ? ` · מקש <b>${key}</b>` : ` · הקצי אותו למקש בחלון הכישורים (${actionKey('skills')}): BIND`}`,
    `New skill: <b>${s.name.en}</b>${key ? ` · key <b>${key}</b>` : ` · give it a key in the skills window (${actionKey('skills')}): BIND`}`),
  howDesk: UI.howDesk,
  howTouch: UI.howTouch,
  howObj: UI.howObj,
  fellSub: L('ההבטחה בתוקף. את קמה באבן הדרך האחרונה שהערת.', 'The promise stands. You rise at the last waystone you woke.'),
  fellFight: L('ההבטחה בתוקף. את קמה שוב וממשיכה להילחם.', 'The promise stands. You rise to fight on.'),
  rise: L('לקום', 'Get up'),
  kindName: (k) => ({
    home: L('בית', 'Home'), city: L('עיר', 'City'), town: L('עיירה', 'Town'), village: L('כפר', 'Village'),
    landmark: L('מקום אגדי', 'Landmark'), sea: L('בלב הים', 'At sea'),
  }[k] || L('מקום', 'Place')),
  toEnter: L('כדי להיכנס', 'to enter', 'para entrar'), enterDoor: L('להיכנס', 'Enter', 'Entrar'),
  noMapHere: L('המקום הזה לא מופיע באף מפה.', "This place isn't on any map."),
  noTravelFight: L('אי אפשר לצאת למסע באמצע קרב.', "Can't travel mid-fight."),
  noTravelBoat: L('קודם רדי לחוף.', 'Get to shore first.'),
  needLevel: (lvl) => reqWord(lvl) || L(`צריך רמה ${lvl} כדי להחזיק את זה.`, `You need level ${lvl} to wield this.`), // (Roy 05.12: the campaign names the chapter: reqword.js)
  helpDesktop: L(
    'WASD תנועה · קליק מכה · קליק ימני מגן · רווח גלגול\nQ E R F כישורים · 1/2 שיקויים · T לדבר / לרכוב / לעלות לסירה\nH לקרוא לסוס · M מפה · I תיק · גלגלת זום · Esc הפסקה',
    'WASD move · click strike · right-click shield · Space roll\nQ E R F skills · 1/2 potions · T talk / ride / board\nH call horse · M map · I satchel · wheel zoom · Esc pause'),
  helpTouch: L('ג׳ויסטיק משמאל לתנועה · כפתורים מימין: מכה, מגן, גלגול\nקשת הכישורים מעל המכה · בקבוקון: שיקוי · פרסה: סוס\nנגיעה במפה הקטנה פותחת את מפת העולם', 'Left stick moves · right buttons: strike, shield, roll\nSkills arc over the strike button · flask: potion · horseshoe: horse\nTap the minimap for the world map'),
  saveQuit: L('יציאה', 'Quit'), // Roy 29.10: just "Quit" (it still saves)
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
  waystoneWoke: (name) => L(`אבן הדרך של <b>${name.he}</b> התעוררה. אפשר לקפוץ אליה מהמפה (${actionKey('map')}).`, `The <b>${name.en}</b> waystone is awake. Jump to it from the map (${actionKey('map')}).`),
  checkpoint: L('נקודת התחייה עודכנה', 'Respawn point saved'),
  chestEmpty: L('התיבה ריקה.', 'The chest is empty.'),
  sealed: L('השער חתום בכוח גדול משלך.', 'The gate is sealed by a power greater than yours.'),
  enterPortal: L('לעבור בשער', 'Step through'),
  night: L('לילה: המפלצות חזקות יותר, ונותנות יותר EXP', 'Night: monsters hit harder, but give more EXP'),
  day: L('בוקר. השמש זורחת', "Morning. The sun's up"),
};
export { NAMES };
