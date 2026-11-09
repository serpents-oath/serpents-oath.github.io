// Weapon looks, part 1 (Roy 09.11, SUPER CRITICAL: "the weapons all look the SAME ... look at MapleStory / MU Online: every weapon,
// even of the same type, looks completely different"): the DATA of the procedural weapon look system, with no imports so node can
// read it (tests/weapon_looks.mjs). js/weaponlooks.js turns a look into meshes.
//
// A look is picked from (type, item level, grade, a stable key, the set) and is a list of PARTS: a style (the blade / head / limb
// shape: 12-14 per major type, each with its own level band), a guard, a pommel, an ornament, a material (bronze ... celestial,
// by level band, or by the set's own materials) and a small size jitter. The SILHOUETTE signature is everything that changes the
// outline (type, style, guard, pommel, ornament, size band); the material only changes colours. The key is the item's id
// WITHOUT its grade suffix: an epic and a legendary of the same base and level are the same weapon in better finish (more glow,
// gems), and a given id looks the same in the icon, in the hand and on the ground.
export const hash32 = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; };
const rnd = (key, salt) => hash32(key + '#' + salt) / 4294967296;

// the weapon types the system draws (catalog category -> look type, and the size it is built at)
export const TYPE_OF = { sword1: 'sword', sword2: 'sword', dualSword: 'sword', axe1: 'axe', axe2: 'axe', dualAxe: 'axe', spear2: 'spear',
  dagger: 'dagger', rogPair: 'dagger', bow: 'bow', greatbow: 'bow', staff: 'staff', wand: 'wand' };
export const LOOK_TYPES = ['sword', 'axe', 'spear', 'dagger', 'bow', 'staff', 'wand'];

// ------------------------------------------------------------------------------------------------- materials (by level band)
// min / max: the levels it is found at; pal: edge (the bright bevel), core, fuller, guard, guardL, grip, wrap; acc: the glow / engraving
export const MATS = [
  { k: 'bronze', min: 1, max: 60, he: 'ארד', en: 'Bronze', es: 'Bronce', fl: { he: 'ארד מחושל, פשוט ואמין.', en: 'Hammered bronze, plain and honest.', es: 'Bronce forjado, sencillo y fiable.' },
    pal: { edge: '#f4cc7c', core: '#c08436', fuller: '#8a5a24', guard: '#8a5a24', guardL: '#f4cc7c', grip: '#4a2e1c', wrap: '#2e1c12', acc: '#ffe490' } },
  { k: 'bone', min: 8, max: 120, he: 'עצם', en: 'Bone', es: 'Hueso', fl: { he: 'עצם מלוטשת של חיות הציד.', en: 'Polished bone of the hunt.', es: 'Hueso pulido de la caza.' },
    pal: { edge: '#fff6e4', core: '#e6dfcc', fuller: '#b8a888', guard: '#b8a888', guardL: '#fff6e4', grip: '#6a3a20', wrap: '#3a2010', acc: '#d8c8a0' } },
  { k: 'iron', min: 18, max: 110, he: 'ברזל', en: 'Iron', es: 'Hierro', fl: { he: 'ברזל כהה וכבד, בלי קישוטים מיותרים.', en: 'Dark, heavy iron with no frills.', es: 'Hierro oscuro y pesado, sin adornos.' },
    pal: { edge: '#b4bac6', core: '#626672', fuller: '#3a3c44', guard: '#3a3c44', guardL: '#8a8e9a', grip: '#2a1a14', wrap: '#14100c', acc: '#c8d0e0' } },
  { k: 'steel', min: 35, max: 170, he: 'פלדה', en: 'Steel', es: 'Acero', fl: { he: 'פלדה מצוחצחת עם קצה חד כתער.', en: 'Polished steel with a razor edge.', es: 'Acero pulido de filo afilado.' },
    pal: { edge: '#eef2f6', core: '#aab3c0', fuller: '#76808e', guard: '#6a727e', guardL: '#cfd6e0', grip: '#2e2218', wrap: '#18110c', acc: '#9fd0ff' } },
  { k: 'gold', min: 60, max: 300, he: 'זהב', en: 'Gold', es: 'Oro', fl: { he: 'זהב אצילי, כבד ונוצץ.', en: 'Noble gold, heavy and gleaming.', es: 'Oro noble, pesado y reluciente.' },
    pal: { edge: '#ffe490', core: '#e8b840', fuller: '#a8781e', guard: '#a8781e', guardL: '#ffe490', grip: '#5a1a14', wrap: '#2a0c08', acc: '#fff2a8' } },
  { k: 'ice', min: 80, max: 260, he: 'קרח', en: 'Ice', es: 'Hielo', fl: { he: 'קרח שלא נמס, קר כמו הסטיקס.', en: 'Ice that never melts, cold as the Styx.', es: 'Hielo que nunca se derrite, frío como el Estigia.' },
    pal: { edge: '#e8fbff', core: '#8ad8f0', fuller: '#4aa8d0', guard: '#4a88aa', guardL: '#dff6ff', grip: '#2a3a4a', wrap: '#18242e', acc: '#9fe8ff' }, glow: true },
  { k: 'fire', min: 90, max: 300, he: 'אש', en: 'Fire', es: 'Fuego', fl: { he: 'מתכת מלובנת שעוד נושמת אש.', en: 'White-hot metal that still breathes fire.', es: 'Metal al rojo vivo que aún respira fuego.' },
    pal: { edge: '#ffc060', core: '#e0401a', fuller: '#8a1a0e', guard: '#3a1a14', guardL: '#ff8a2a', grip: '#2a120e', wrap: '#140806', acc: '#ff6a1a' }, glow: true },
  { k: 'obsidian', min: 110, max: 300, he: 'אובסידיאן', en: 'Obsidian', es: 'Obsidiana', fl: { he: 'זכוכית געשית שחורה, חדה מכל מתכת.', en: 'Black volcanic glass, sharper than any metal.', es: 'Vidrio volcánico negro, más afilado que cualquier metal.' },
    pal: { edge: '#6a5a8a', core: '#1e1628', fuller: '#0e0a14', guard: '#14101c', guardL: '#4a3a66', grip: '#14101c', wrap: '#08060c', acc: '#9a6aff' } },
  { k: 'shadow', min: 140, max: 300, he: 'צל', en: 'Shadow', es: 'Sombra', fl: { he: 'צל שהתקשה, שקט כמו לילה בלי ירח.', en: 'Hardened shadow, quiet as a moonless night.', es: 'Sombra endurecida, callada como una noche sin luna.' },
    pal: { edge: '#7a6aa0', core: '#2a2438', fuller: '#14101c', guard: '#1a1624', guardL: '#7a6aa0', grip: '#0e0a14', wrap: '#06040a', acc: '#7af0dc' }, glow: true },
  { k: 'crystal', min: 160, max: 300, he: 'גביש', en: 'Crystal', es: 'Cristal', fl: { he: 'גביש חי ששר כשהוא פוגע.', en: 'Living crystal that sings when it strikes.', es: 'Cristal vivo que canta al golpear.' },
    pal: { edge: '#d8fff4', core: '#5ae0c0', fuller: '#2a9a88', guard: '#3a8a9a', guardL: '#bffff0', grip: '#1a3a3a', wrap: '#0e2222', acc: '#7affe0' }, glow: true },
  { k: 'celestial', min: 200, max: 300, he: 'שמימי', en: 'Celestial', es: 'Celestial', fl: { he: 'מתכת של כוכבים, מעוטרת ובוהקת.', en: 'Star-metal, ornate and radiant.', es: 'Metal de estrellas, ornamentado y radiante.' },
    pal: { edge: '#ffffff', core: '#ffe8a0', fuller: '#f0c040', guard: '#f0c040', guardL: '#fff6c8', grip: '#e8e0f0', wrap: '#8a7ab0', acc: '#fff2a8' }, glow: true },
];
export const MAT_BY = Object.fromEntries(MATS.map((m) => [m.k, m]));
// the sets' own materials (a set's weapons stay in its colours; the level and the key pick among them)
export const SET_MAT = { hunt: ['bone', 'bronze'], cyclops: ['iron', 'bronze', 'bone'], argive: ['bronze', 'steel', 'iron'], sparta: ['iron', 'obsidian', 'steel'], dawn: ['gold', 'celestial', 'bronze'],
  delphi: ['crystal', 'bronze', 'steel'], olympian: ['steel', 'celestial', 'gold'], tide: ['ice', 'crystal', 'steel'], artemis: ['steel', 'bone', 'ice'], helios: ['gold', 'fire', 'celestial'],
  styx: ['shadow', 'obsidian', 'ice'], titans: ['iron', 'fire', 'obsidian'], athena: ['gold', 'steel', 'celestial'], zeus: ['steel', 'celestial', 'ice'], nemesis: ['obsidian', 'shadow', 'fire'],
  tartarus: ['obsidian', 'fire', 'shadow'], chaos: ['shadow', 'obsidian', 'crystal'], nightthief: ['shadow', 'obsidian', 'iron'] };

// ------------------------------------------------------------------------------------------------- styles
// [key, he, en, es, min level, max level, preferred guards, lenMul, wMul]. A style is the silhouette's heart: for a sword the blade,
// for an axe the head, for a spear the head, for a dagger the blade, for a bow the limbs, for a staff the head, for a wand the tip.
const S = (k, he, en, es, min, max, g = [], lm = 1, wm = 1) => ({ k, he, en, es, min, max, g, lm, wm });
export const STYLES = {
  sword: [
    S('xiphos', 'קסיפוס', 'Xiphos', 'Xifos', 1, 140, ['cross', 'disc', 'crescent'], 1, 1),
    S('gladius', 'גלדיוס', 'Gladius', 'Gladius', 1, 110, ['disc', 'cross', 'bar'], .8, 1.1),
    S('kopis', 'קופיס', 'Kopis', 'Kopis', 1, 220, ['cross', 'claw', 'horns'], .95, 1),
    S('falchion', "פלצ'יון", 'Falchion', 'Falchion', 1, 170, ['claw', 'cross', 'ring'], .92, 1),
    S('cleaver', 'להב קוצץ', 'Cleaver Blade', 'Hoja cortante', 1, 160, ['cross', 'bar', 'horns'], .85, 1.1),
    S('spatha', 'ספאתה', 'Spatha', 'Spatha', 1, 220, ['cross', 'wing', 'disc'], 1.2, .9),
    S('broad', 'חרב רחבה', 'Broadsword', 'Espada ancha', 3, 300, ['wing', 'cross', 'horns'], 1, 1),
    S('rapier', 'ריפייר', 'Rapier', 'Estoque', 3, 250, ['basket', 'ring', 'crescent'], 1.25, 1),
    S('scimitar', 'חרב מעוקלת', 'Scimitar', 'Cimitarra', 3, 300, ['claw', 'crescent', 'ring'], 1.05, 1),
    S('serrated', 'להב משונן', 'Serrated Blade', 'Hoja dentada', 28, 300, ['horns', 'claw', 'cross'], 1, 1),
    S('harpe', 'הארפה', 'Harpe', 'Harpe', 35, 300, ['claw', 'horns', 'crescent'], .95, 1),
    S('flame', 'להב להבה', 'Flame Blade', 'Hoja de llamas', 50, 300, ['horns', 'wing', 'claw'], 1.1, 1),
    S('runed', 'להב רונות', 'Runed Blade', 'Hoja rúnica', 55, 300, ['wing', 'cross', 'ring'], 1, 1),
    S('crystal', 'להב גביש', 'Crystal Blade', 'Hoja de cristal', 85, 300, ['crescent', 'wing', 'horns'], 1, 1),
  ],
  axe: [
    S('bearded', 'גרזן זקן', 'Bearded Axe', 'Hacha barbada', 1, 160, [], 1, 1),
    S('tomahawk', 'טומהוק', 'Hatchet', 'Hachuela', 1, 120, [], .85, .9),
    S('cleaver', 'קוצץ רחב', 'Broad Cleaver', 'Hacha ancha', 3, 200, [], 1, 1),
    S('labrys', 'לברים', 'Labrys', 'Labrys', 8, 260, [], 1, 1),
    S('crescent', 'גרזן סהר', 'Crescent Axe', 'Hacha creciente', 12, 300, [], 1, 1),
    S('fan', 'גרזן מניפה', 'Sagaris', 'Sagaris', 14, 300, [], 1, 1),
    S('pick', 'מקוש מלחמה', 'War Pick', 'Pico de guerra', 18, 300, [], 1, 1),
    S('spiked', 'גרזן קוצים', 'Spiked Axe', 'Hacha de púas', 25, 300, [], 1, 1),
    S('serrated', 'גרזן משונן', 'Serrated Axe', 'Hacha dentada', 35, 300, [], 1, 1),
    S('hook', 'גרזן וו', 'Hook Axe', 'Hacha de gancho', 40, 300, [], 1, 1),
    S('batwing', 'כנף עטלף', 'Batwing Axe', 'Hacha de murciélago', 60, 300, [], 1, 1),
    S('flame', 'גרזן להבה', 'Flame Axe', 'Hacha de llamas', 70, 300, [], 1, 1),
  ],
  spear: [
    S('leaf', 'דורי עלה', 'Leaf Dory', 'Dory de hoja', 1, 160, [], 1, 1),
    S('broad', 'חנית רחבה', 'Broad Spear', 'Lanza ancha', 1, 200, [], 1, 1),
    S('lozenge', 'חנית יהלום', 'Lozenge Spear', 'Lanza de rombo', 5, 220, [], 1, 1),
    S('harpoon', 'צלצל', 'Harpoon Spear', 'Lanza arpón', 8, 300, [], 1, 1),
    S('barbed', 'חנית דוקרנית', 'Barbed Spear', 'Lanza de púas', 12, 300, [], 1, 1),
    S('cruciform', 'חנית צלב', 'Winged Spear', 'Lanza alada', 16, 300, [], 1, 1),
    S('bident', 'ביידנט', 'Bident', 'Bidente', 20, 300, [], 1, 1),
    S('trident', 'שלוש שיניים', 'Trident', 'Tridente', 28, 300, [], 1, 1),
    S('glaive', 'גלייב', 'Glaive', 'Guja', 32, 300, [], 1, 1),
    S('crescent', 'חנית סהר', 'Moon Spear', 'Lanza lunar', 45, 300, [], 1, 1),
    S('halberd', 'הלברד', 'Halberd', 'Alabarda', 50, 300, [], 1, 1),
    S('flame', 'חנית להבה', 'Flame Spear', 'Lanza de llamas', 70, 300, [], 1, 1),
  ],
  dagger: [
    S('stiletto', 'סטילטו', 'Stiletto', 'Estilete', 1, 200, ['cross', 'bar'], 1, .8),
    S('dirk', 'סכין רחבה', 'Dirk', 'Daga ancha', 1, 150, ['cross', 'disc'], .9, 1.15),
    S('parazonium', 'פרזוניום', 'Parazonium', 'Parazonio', 1, 160, ['disc', 'cross', 'crescent'], 1.1, 1),
    S('tanto', 'טנטו', 'Tanto', 'Tanto', 5, 220, ['bar', 'disc'], 1, 1),
    S('awl', 'מקדח', 'Awl', 'Punzón', 8, 220, ['bar', 'cross'], 1, .7),
    S('karambit', 'קרמביט', 'Karambit', 'Karambit', 12, 300, ['claw', 'bar'], .9, 1),
    S('hook', 'סכין וו', 'Hook Knife', 'Cuchillo gancho', 18, 300, ['claw', 'cross'], 1, 1),
    S('serrated', 'פגיון משונן', 'Serrated Dagger', 'Daga dentada', 25, 300, ['horns', 'cross'], 1, 1),
    S('sai', 'סאי', 'Sai', 'Sai', 30, 300, ['horns', 'claw'], 1.05, .9),
    S('kris', 'קריס', 'Kris', 'Kris', 40, 300, ['claw', 'crescent'], 1.1, 1),
    S('fang', 'ניב', 'Fang', 'Colmillo', 60, 300, ['claw', 'horns'], 1, 1),
    S('shard', 'רסיס', 'Shard', 'Esquirla', 90, 300, ['crescent', 'bar'], 1, 1),
  ],
  bow: [
    S('short', 'קשת קצרה', 'Shortbow', 'Arco corto', 1, 160, [], .8, 1),
    S('long', 'קשת ארוכה', 'Longbow', 'Arco largo', 1, 220, [], 1.18, 1),
    S('recurve', 'קשת מקומרת', 'Recurve Bow', 'Arco recurvo', 5, 300, [], 1, 1),
    S('horn', 'קשת קרן', 'Horn Bow', 'Arco de cuerno', 8, 300, [], .95, 1),
    S('composite', 'קשת מרוכבת', 'Composite Bow', 'Arco compuesto', 15, 300, [], 1, 1),
    S('hunter', 'קשת צייד', 'Hunter Bow', 'Arco de cazador', 20, 300, [], 1.05, 1),
    S('vine', 'קשת גפן', 'Vine Bow', 'Arco de vid', 28, 300, [], 1, 1),
    S('gilded', 'קשת מוזהבת', 'Gilded Bow', 'Arco dorado', 45, 300, [], 1.05, 1),
    S('moon', 'קשת ירח', 'Moon Bow', 'Arco lunar', 60, 300, [], 1, 1),
    S('sun', 'קשת שמש', 'Sun Bow', 'Arco solar', 80, 300, [], 1.05, 1),
    S('star', 'קשת כוכבים', 'Star Bow', 'Arco estelar', 110, 300, [], 1.1, 1),
    S('titan', 'קשת טיטאנים', 'Titan Bow', 'Arco titánico', 150, 300, [], 1.2, 1.3),
  ],
  staff: [
    S('claw', 'מטה טופר', 'Claw Staff', 'Bastón de garra', 1, 200, [], 1, 1),
    S('crook', 'מטה רועה', 'Crook', 'Cayado', 1, 160, [], 1, 1),
    S('crescent', 'מטה סהר', 'Crescent Staff', 'Bastón creciente', 8, 300, [], 1, 1),
    S('antler', 'מטה קרניים', 'Antler Staff', 'Bastón de astas', 12, 300, [], 1, 1),
    S('torch', 'מטה לפיד', 'Torch Staff', 'Bastón antorcha', 18, 300, [], 1, 1),
    S('twin', 'מטה כפול', 'Twin-Orb Staff', 'Bastón doble', 25, 300, [], 1, 1),
    S('serpent', 'מטה נחש', 'Serpent Staff', 'Bastón de serpiente', 35, 300, [], 1, 1),
    S('trident', 'מטה טריזנט', 'Trident Staff', 'Bastón tridente', 45, 300, [], 1, 1),
    S('halo', 'מטה הילה', 'Halo Staff', 'Bastón de halo', 60, 300, [], 1, 1),
    S('cluster', 'מטה גבישים', 'Crystal Staff', 'Bastón de cristales', 80, 300, [], 1, 1),
    S('eye', 'מטה עין', 'Eye Staff', 'Bastón del ojo', 110, 300, [], 1, 1),
    S('hourglass', 'מטה שעון חול', 'Hourglass Staff', 'Bastón de reloj de arena', 150, 300, [], 1, 1),
  ],
  wand: [
    S('orb', 'שרביט כדור', 'Orb Wand', 'Varita de orbe', 1, 200, [], 1, 1),
    S('leaf', 'שרביט עלים', 'Leaf Wand', 'Varita de hojas', 1, 160, [], 1, 1),
    S('star', 'שרביט כוכב', 'Star Wand', 'Varita de estrella', 6, 300, [], 1, 1),
    S('crystal', 'שרביט גביש', 'Crystal Wand', 'Varita de cristal', 10, 300, [], 1, 1),
    S('feather', 'שרביט נוצה', 'Feather Wand', 'Varita de pluma', 14, 300, [], 1, 1),
    S('moon', 'שרביט סהר', 'Moon Wand', 'Varita lunar', 22, 300, [], 1, 1),
    S('spiral', 'שרביט ספירלה', 'Spiral Wand', 'Varita espiral', 32, 300, [], 1, 1),
    S('flame', 'שרביט להבה', 'Flame Wand', 'Varita de llamas', 45, 300, [], 1, 1),
    S('key', 'שרביט מפתח', 'Key Wand', 'Varita llave', 70, 300, [], 1, 1),
    S('claw', 'שרביט טופר', 'Claw Wand', 'Varita de garra', 100, 300, [], 1, 1),
  ],
};
export const GUARDS = ['cross', 'wing', 'disc', 'horns', 'ring', 'claw', 'crescent', 'basket', 'bar'];
export const POMMELS = ['ball', 'disc', 'ring', 'spike', 'claw', 'gem', 'tassel'];
export const ORNS = ['none', 'runes', 'fins', 'barbs', 'tassel', 'inlay', 'wrap'];
export const STYLE_COUNT = LOOK_TYPES.reduce((n, t) => n + STYLES[t].length, 0);

const pick = (arr, r) => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
// the look of an item. cat: the catalog category; lvl: the item level; grade 0-2; key: the stable key (the id without its grade
// suffix); setId: the set (its own materials), or null
export function lookOf(cat, lvl, grade, key, setId = null) {
  const type = TYPE_OF[cat]; if (!type) return null;
  lvl = Math.max(1, Math.min(300, lvl | 0 || 1));
  const elig = STYLES[type].filter((s) => s.min <= lvl && lvl <= s.max), style = pick(elig.length ? elig : STYLES[type], rnd(key, 's'));
  const sm = setId && SET_MAT[setId], mats = sm ? sm.map((k) => MAT_BY[k]) : MATS.filter((m) => m.min <= lvl && lvl <= m.max);
  const mat = pick(mats.length ? mats : MATS, rnd(key, 'm'));
  const guard = style.g.length && rnd(key, 'g0') < .8 ? pick(style.g, rnd(key, 'g1')) : pick(GUARDS, rnd(key, 'g2'));
  const pommel = pick(POMMELS, rnd(key, 'p'));
  const orn = lvl < 15 && rnd(key, 'o0') < .7 ? 'none' : pick(ORNS, rnd(key, 'o1'));
  const lenK = +(.9 + .2 * rnd(key, 'l')).toFixed(3), wK = +(.92 + .16 * rnd(key, 'w')).toFixed(3), haft = pick(['straight', 'wrapped', 'ringed', 'curved'], rnd(key, 'h'));
  const lenB = lenK < .96 ? 0 : lenK < 1.04 ? 1 : 2;
  const sil = [type, style.k, guard, pommel, orn, haft, lenB].join('|');
  return { type, cat, lvl, grade: grade | 0, key, style: style.k, mat: mat.k, guard, pommel, orn, haft, lenK, wK, lenB, sil,
    ornate: lvl >= 150, halo: lvl >= 200 || grade === 2, tier: lvl < 10 ? 0 : lvl < 30 ? 1 : lvl < 60 ? 2 : lvl < 100 ? 3 : lvl < 200 ? 4 : 5 };
}
// names (he / en / es). title: "Iron Falchion"; the flavour line is the material's
export const styleOf = (look) => STYLES[look.type].find((s) => s.k === look.style);
const MJ = { he: (s, m) => `${s} ${m}`, en: (s, m) => `${m} ${s}`, es: (s, m) => `${s} de ${m.toLowerCase()}` };
export function lookTitle(look, lang = 'en') { const s = styleOf(look), m = MAT_BY[look.mat], l = MJ[lang] ? lang : 'en'; return MJ[l](s[l] || s.en, m[l] || m.en); }
export function lookFlavor(look, lang = 'en') { const f = MAT_BY[look.mat].fl; return f[lang] || f.en; }
// the tier's name (level bands: plain, tempered, ..., ornate)
export const TIERS = [
  { he: 'פשוט', en: 'Plain', es: 'Sencillo' }, { he: 'מחושל', en: 'Forged', es: 'Forjado' }, { he: 'משובח', en: 'Fine', es: 'Fino' },
  { he: 'אצילי', en: 'Noble', es: 'Noble' }, { he: 'מעוטר', en: 'Ornate', es: 'Ornamentado' }, { he: 'אלוהי', en: 'Divine', es: 'Divino' },
];
