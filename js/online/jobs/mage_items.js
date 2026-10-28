// BETA ONLINE JOBS, phase 7 (Roy's jobs spec, SerpentsOath_Jobs.md 6.6, 16.3, 18.2): the mage's two sets and the pieces of her
// later tiers, ONLINE ONLY (mage_quests.js installs it; nothing in the campaign registers or reads any of it).
//   set_hecate_robes         "Robes of Hecate" (Hecate's path, level 45, 6.6): every different element she laid on a foe in the
//                            last 5 s, +2% to her spells (mage.js items.pre reads the pieces: 2 pieces a quarter of it ... 5 all)
//   set_asclepius_vestments  "Vestments of Asclepius" (Asclepius' path, 45): healing on allies +4/8/12/16% at 2/3/4/5 pieces
//                            (mage.js healK / party)
// Their pieces: helmet, body, boots, wand, staff, focus (a wand with its focus holds both hands: two, like a staff; catalog.js
// setCounts). Sold by Telchis at the temple of Hecate (16.3: her level -10 / +5) and dropped by monsters of their levels
// (catalog.js rollItem: the sets' bases). The looks: the Styx's shadows in Hecate's violet, the Delphic serpents in white and
// gold for Asclepius; the wands, staves and foci are the hall's named ones in the sets' colours.
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SETS, SET_BY, SET_PASSIVES, BASES, BASE_IDS, CATS, makeId, resolve, setCounts, setStage } from '../../catalog.js';
import { KIT } from '../../weapons.js';
import { OFF_MOUNTS } from '../../models.js';
import { SET_HECATE, SET_ASCLEPIUS } from './magedata.js';

export const MAGE_SET_LVL = 45, MAGE_SET_MAX = 300;
const DEF = {
  hecate_robes: {
    path: 'hecate', name: L('הגלימות של הקטה', 'Robes of Hecate'), from: 'styx',
    desc: L('בד סגול־שחור של לילות פרשת הדרכים, רקום בשלושה לפידים זעירים, שאחד מהם תמיד דולק.', 'Violet-black cloth of the crossroads nights, stitched with three tiny torches, one of them always lit.'),
    mat: L('בד לילה וכסף ירח', 'night cloth and moon silver'),
    pal: { m: '#2a1838', mL: '#5a3a7a', mD: '#120a1c', a: '#b48aff', aL: '#e6d8ff', c: '#3a2450', l: '#1a1024', g: '#c89aff' }, trail: ['#e6d8ff', '#5a3a7a'],
    pieces: { helmet: L('ברדס הקטה', "Hecate's Hood"), body: L('הגלימה של הקטה', "Hecate's Robe"), boots: L('סנדלי פרשת הדרכים', 'Sandals of the Crossroads'),
      wand: L('שרביט הלפיד', 'Torchlight Wand'), staff: L('מטה שלושת הפנים', 'Staff of the Three Faces'), focus: L('המראה הקטנה של הקטה', "Hecate's Little Mirror") },
    looks: { wand: 'sa_mag_circe_wand', staff: 'sa_mag_key_of_hecate', focus: 'sa_mag_hecate_mirror' },
  },
  asclepius_vestments: {
    path: 'asclepius', name: L('הבגדים של אסקלפיוס', 'Vestments of Asclepius'), from: 'delphi',
    desc: L('פשתן לבן כמו בהיכל באפידאורוס, עם חוטי זהב בצורת נחש שמתפתל סביב מטה.', 'Linen as white as in the hall at Epidaurus, with gold thread in the shape of a serpent coiled round a staff.'),
    mat: L('פשתן לבן וזהב', 'white linen and gold'),
    pal: { m: '#e8e4d8', mL: '#fffaf0', mD: '#a8a090', a: '#d9b84a', aL: '#fff1b0', c: '#c8c0a8', l: '#6a6450', g: '#8dff9a' }, trail: ['#fff1b0', '#8dff9a'],
    pieces: { helmet: L('זר הדפנה של אסקלפיוס', "Asclepius' Laurel"), body: L('הכיטון של אסקלפיוס', "Asclepius' Chiton"), boots: L('סנדלי עולי הרגל', "Pilgrim's Sandals"),
      wand: L('שרביט הנחש הלבן', 'White Serpent Wand'), staff: L('מטה המרפא', "Healer's Staff"), focus: L('ספר הלחשים של אפידאורוס', 'Epidaurus Book of Charms') },
    looks: { wand: 'sa_mag_dodona_wand', staff: 'sa_mag_rod_of_asclepius', focus: 'sa_mag_sibylline_book' },
  },
};
export const MAGE_SETS = Object.keys(DEF);
const pc = (v) => `${+(v * 100).toFixed(1)}%`;
// the set's stage now (0: under two pieces; 1-4: two to five)
export const mageSetPieces = (hero, id) => { try { return setCounts(hero).counts[id] | 0; } catch { return 0; } };

let done = false;
function register() {
  if (done) return; done = true;
  const { GEAR_BUILD, BUILD, SHIELD_BUILD, PXACC } = KIT;
  for (const [sid, D] of Object.entries(DEF)) {
    if (SET_BY[sid]) continue;
    const S = { id: sid, lvl: MAGE_SET_LVL, name: D.name, family: null, motif: 'mist', job: 'mage', path: D.path, theme: D.desc, mat: D.mat, pal: D.pal, trail: D.trail,
      prof: { power: 1.15, atkSpeed: .9, crit: 1.1, defense: .6 }, tilt: { power: 1.04 } };
    SETS.push(S); S.index = SETS.length - 1; SET_BY[sid] = S;
    SET_PASSIVES[sid] = sid === 'hecate_robes'
      ? { name: L('שלוש הדרכים', 'The Three Roads'), kind: sid, v: { per: [.005, .01, .015, .02] }, icd: 0,
        text: (s, v) => L(`כל יסוד שונה שהטלת על אויב ב־${SET_HECATE.window} השניות האחרונות: +${pc(v.per[s])} לכישופים (עד ארבעה: אש, קרח, ברק, כאוס).`, `Every different element you laid on a foe in the last ${SET_HECATE.window} s: +${pc(v.per[s])} to your spells (up to four: fire, ice, lightning, chaos).`) }
      : { name: L('ידי המרפא', "The Healer's Hands"), kind: sid, v: { heal: SET_ASCLEPIUS.slice(2) }, icd: 0,
        text: (s, v) => L(`ריפוי על בעלי ברית +${pc(v.heal[s])}.`, `Healing on allies +${pc(v.heal[s])}.`) };
    for (const [cat, name] of Object.entries(D.pieces)) {
      const id = 'set_' + sid + '_' + cat; if (BASES[id] || !CATS[cat]) continue;
      BASES[id] = { id, kind: 'set', setId: sid, cat, lvl: MAGE_SET_LVL, max: MAGE_SET_MAX, family: null, name, desc: D.desc, quality: 1, tilt: S.tilt, job: 'mage', path: D.path };
      BASE_IDS.push(id); resolve(id);
    }
    // the looks: the armour of a set of the same feel in these colours (its builders read SET_BY[from].pal as they build)
    const F = SET_BY[D.from];
    for (const cat of ['helmet', 'body', 'boots']) {
      const src = GEAR_BUILD['set_' + D.from + '_' + cat]; if (!src || !F) continue;
      GEAR_BUILD['set_' + sid + '_' + cat] = (...a) => { const p0 = F.pal; F.pal = D.pal; try { return src(...a); } finally { F.pal = p0; } };
      PXACC['set_' + sid + '_' + cat] = D.pal.a;
    }
    if (BUILD[D.looks.wand]) BUILD['set_' + sid + '_wand'] = BUILD[D.looks.wand];
    if (BUILD[D.looks.staff]) BUILD['set_' + sid + '_staff'] = BUILD[D.looks.staff];
    if (SHIELD_BUILD[D.looks.focus]) { SHIELD_BUILD['set_' + sid + '_focus'] = SHIELD_BUILD[D.looks.focus]; if (OFF_MOUNTS[D.looks.focus]) OFF_MOUNTS['set_' + sid + '_focus'] = OFF_MOUNTS[D.looks.focus]; }
  }
}

export function installMageItems(g) {
  register();
  const give = (id) => { if (id && resolve(id)) { g.give?.(id, 1); return id; } return null; };
  const at = (lv) => Math.max(MAGE_SET_LVL, Math.min(MAGE_SET_MAX, lv | 0));
  return (g.mageItems = {
    DEF, MAGE_SETS,
    pieces: (sid) => Object.keys(DEF[sid]?.pieces || {}).map((cat) => 'set_' + sid + '_' + cat),
    stage: (sid) => { const n = mageSetPieces(g.hero, sid); return n >= 2 ? setStage(SET_BY[sid], n) : 0; },
    // the outfitter (Telchis, 16.3): both sets' pieces at her level inside their window (her path's first; a mage on job 1 sees both)
    stock: (lv, path) => (lv < MAGE_SET_LVL - 10 ? [] : MAGE_SETS.filter((sid) => !path || DEF[sid].path === path).flatMap((sid) => Object.keys(DEF[sid].pieces).map((cat) => makeId('set_' + sid + '_' + cat, at(lv), 0)))),
    // 18.2 "a starter piece at every advancement" (beside mage.js TIER_GIFTS, the free spells): job 2 the path's set focus, job 3
    // its hood, job 4 its staff, job 5 its robe, each at the tier's level
    tierStarter(tier, path) {
      const sid = path === 'asclepius' ? 'asclepius_vestments' : 'hecate_robes', cat = { 2: 'focus', 3: 'helmet', 4: 'staff', 5: 'body' }[tier], lv = { 2: 45, 3: 80, 4: 150, 5: 200 }[tier];
      if (!cat) return null;
      const got = give(makeId('set_' + sid + '_' + cat, at(lv), 0));
      if (got) g.ui?.toast?.(t(L(`מתנת הדרגה: ${resolve(got)?.name?.he || got}`, `The advancement's piece: ${resolve(got)?.name?.en || got}`)), 5000);
      return got;
    },
  });
}
