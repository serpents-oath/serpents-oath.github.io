// Round 33 (Roy's spec, section 14 / 25.4): the mount collection. Exactly three species (horse, chicken, dragon), three
// variants each, nine mounts in all, every one its own creature (its own build, gear, gait and effects, not a recolour):
//   horse:   Bronze Warhorse, Shadow of Styx, Helios' Courser
//   chicken: Spartan Battleclucker, Apollo's Golden Rooster, Cyclopean Giant Fowl
//   dragon:  Young Aegean Drake, Storm of Olympus, Primordial Chaos Dragon
// MOUNT_DEFS is the data (id, name, description, species, requiredLevel, movementConfig, modelConfig, animationConfig,
// visualEffects); MOUNTS the same by id with the satchel's fields (slot 'mount', minLevel, desc, bonusText). Mounts have no
// rarity. makeMount(id) builds a mount's model (h.seat: the rider's root at its world transform, st.ride), animateMount
// its gait, idle and effects; mountIcon / mountPreview for the satchel. vehicles.js rides them (the Call mount skill only).
// Old saves' mounts (round 30: a horse per coat, the giant rooster, four dragons) map to the nearest new one (LEGACY).
import * as THREE from './three.module.min.js';
import { makeSteed, animateSteed, mat, box, ball, cone, tcyl, pivot } from './models.js';
import { toonRamp, addOutline, pxRig } from './render.js';
import * as PXK from './pxart.js';
import { SKILLS, EXTRA_ICONS, addSkillDraw, renderIcon } from './weapons.js';
import { addSfx } from './audio.js';

const L = (he, en) => ({ he, en });
const PI = Math.PI, PI2 = PI * 2, HP = PI / 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ====================================================================== the catalogue
export const MOUNT_SKILL = 'call_mount';
export const SPECIES = {
  horse: { name: L('סוס', 'Horse'), plural: L('סוסים', 'Horses') },
  chicken: { name: L('תרנגול', 'Chicken'), plural: L('תרנגולים', 'Chickens') },
  dragon: { name: L('דרקון', 'Dragon'), plural: L('דרקונים', 'Dragons') },
};
// movementConfig: speeds (m/s) walk / trot / canter / gallop / sprint (Shift); accel (m/s²); turn (x the base turn rate);
// camK (camera step back); radius / halfLen (collision: a capsule along the heading); wade (deepest water it walks
// into); waterWalk (treads on water up to that depth); flying + hover (dragons: over land and sea, claws this high);
// stomp (heavy footfalls shake the ground under the rider)
const DEFS = [
  { id: 'mount_bronze_warhorse', species: 'horse', requiredLevel: 1,
    name: L('סוס המלחמה מארד', 'Bronze Warhorse'),
    description: L('סוס מלחמה יווני כבד: שריון ארד על המצח והחזה, שריון קשקשים על הצלעות, ציצת שער אדומה כמו על קסדת הופליט, ורגליים עבות שנושאות כל משא. מגיע כשמאלפים סוס פרא מהעדר או קונים סוס אצל סוחר.',
      'A heavy Greek warhorse: bronze on its brow and breast, scale barding on its flanks, a red horsehair crest like a hoplite\'s helm and thick, feathered legs that carry any load. Yours when you tame a wild horse from a herd or buy one from a trader.'),
    source: L('לאלף סוס פרא או לקנות אצל סוחר', 'Tame a wild horse or buy one from a trader'),
    movementConfig: { walk: 2.2, trot: 5, canter: 8.5, gallop: 14, sprint: 16.5, accel: 4.5, turn: 1, camK: 1.15, radius: .85, halfLen: .85, wade: 1.1 },
    modelConfig: { builder: 'horse', variant: 'bronze', coat: 'bay', scale: 1.1, girth: 1.12 },
    animationConfig: { idle: 'graze', gait: 'steed', turn: 'lean', mount: 'rear', dismount: 'trot-off', voice: 'neigh' },
    visualEffects: { footfall: 'dust', summon: ['#ffffff', '#ffe8a0', '#c8913a', '#a8241c'] },
    legacy: ['mount_horse_bay', 'mount_horse_grey', 'mount_horse_chestnut', 'mount_horse_black', 'mount_horse_white', 'mount_horse_dapple'] },
  { id: 'mount_shadow_styx', species: 'horse', requiredLevel: 30,
    name: L('צל הסטיקס', 'Shadow of Styx'),
    description: L('סוס רפאים מגדות הסטיקס: רעמה וזנב של אש קרה, צלעות של עצם, ופרסות שלא נוגעות באדמה. הוא מרחף טפח מעל הקרקע ודוהר גם על פני המים, עד עומק של שני מטרים וחצי.',
      'A ghost horse from the banks of the Styx: a mane and tail of cold fire, ribs of bone, hooves that never touch the ground. It floats a hand above the earth and gallops on water too, as deep as two and a half metres.'),
    source: L('שלל נדיר מבוסים', 'Rare spoils of a boss'),
    movementConfig: { walk: 2.4, trot: 5.5, canter: 9.5, gallop: 15.5, sprint: 19, accel: 6, turn: 1.15, camK: 1.15, radius: .8, halfLen: .8, wade: 1.1, waterWalk: 2.5, hover: .16 },
    modelConfig: { builder: 'horse', variant: 'styx', coat: 'black', scale: 1.06, girth: .9 },
    animationConfig: { idle: 'stamp', gait: 'steed', turn: 'lean', mount: 'mist-rise', dismount: 'fade', voice: 'ghost-neigh' },
    visualEffects: { footfall: 'mist', trail: ['#5ef0d8', '#8a5aff'], summon: ['#5ef0d8', '#8a5aff', '#1a1424'] } },
  { id: 'mount_helios_courser', species: 'horse', requiredLevel: 100,
    name: L('הדוהר של הליוס', "Helios' Courser"),
    description: L('אחד מסוסי מרכבת השמש: לבן כחלב, רתמת זהב, רעמה של קרני אור וכנפיים קטנות מעל הפרסות. הסוס המהיר ביותר על היבשה; ב-Shift הוא משאיר אחריו שובל של אור שמש.',
      "One of the horses of the sun's chariot: milk white, harnessed in gold, a mane of rays of light and little wings above the hooves. The fastest horse on land; with Shift it leaves a trail of sunlight behind it."),
    source: L('שלל נדיר מבוסים', 'Rare spoils of a boss'),
    movementConfig: { walk: 2.5, trot: 6, canter: 10.5, gallop: 17, sprint: 21, accel: 5.5, turn: .95, camK: 1.2, radius: .85, halfLen: .85, wade: 1.1 },
    modelConfig: { builder: 'horse', variant: 'helios', coat: 'white', scale: 1.08, girth: .96 },
    animationConfig: { idle: 'proud', gait: 'steed', turn: 'lean', mount: 'rear-flash', dismount: 'sunburst', voice: 'neigh' },
    visualEffects: { footfall: 'sparks', trail: ['#fff4c0', '#ffd84a', '#ff9a2a'], summon: ['#ffffff', '#fff4c0', '#ffd84a'] } },
  { id: 'mount_spartan_clucker', species: 'chicken', requiredLevel: 10,
    name: L('מקרקר הקרב הספרטני', 'Spartan Battleclucker'),
    description: L('תרנגולת קרב קטנה ועקשנית בקסדה קורינתית עם ציצה רוחבית אדומה, מגן עגול עם למבדה ושוקיים מארד. היא צועדת כמו פלנקס, מסתובבת על דרכמה, וב-Shift מסתערת בנפנופי כנפיים.',
      'A small, stubborn battle hen in a Corinthian helm with a red transverse crest, a round shield with a lambda and bronze greaves. She marches like a phalanx, turns on a drachma, and with Shift charges in a flurry of wings.'),
    source: L('שלל נדיר מבוסים', 'Rare spoils of a boss'),
    movementConfig: { walk: 2.4, trot: 5.5, canter: 9, gallop: 13, sprint: 17, accel: 7, turn: 1.4, camK: 1.08, radius: .7, halfLen: .55, wade: .9 },
    modelConfig: { builder: 'chicken', variant: 'spartan' },
    animationConfig: { idle: 'peck-and-guard', gait: 'march', turn: 'pivot', mount: 'salute', dismount: 'charge-off', voice: 'battle-cluck' },
    visualEffects: { footfall: 'dust', sprint: 'feathers', summon: ['#ffffff', '#c8913a', '#a81c18'] } },
  { id: 'mount_apollo_rooster', species: 'chicken', requiredLevel: 50,
    name: L('תרנגול הזהב של אפולו', "Apollo's Golden Rooster"),
    description: L('התרנגול שקורא לשמש לעלות: נוצות זהב, כרבולת כמו כתר, הילת קרניים מאחורי הראש וזנב ארוך של מגלי זהב שקצותיהם זוהרים. הוא קורא קריאת שחר, מתנפח בגאווה ופורש את זנבו.',
      'The rooster that calls the sun up: golden plumage, a comb like a crown, a halo of rays behind its head and a long tail of golden sickles with glowing tips. It crows the dawn, puffs up with pride and fans its tail.'),
    source: L('שלל נדיר מבוסים', 'Rare spoils of a boss'),
    movementConfig: { walk: 2.6, trot: 6, canter: 10, gallop: 16, sprint: 20, accel: 6, turn: 1.25, camK: 1.2, radius: .8, halfLen: .7, wade: 1 },
    modelConfig: { builder: 'chicken', variant: 'apollo' },
    animationConfig: { idle: 'crow-and-fan', gait: 'strut', turn: 'lean', mount: 'crow', dismount: 'flap-off', voice: 'crow' },
    visualEffects: { footfall: 'sparks', sprint: 'sunfeathers', summon: ['#ffffff', '#fff0a0', '#ff9a20'] } },
  { id: 'mount_cyclopean_fowl', species: 'chicken', requiredLevel: 130,
    name: L('העוף הענק הקיקלופי', 'Cyclopean Giant Fowl'),
    description: L('יצור מהנפחות של הקיקלופים: עוף עצום, עגול ושעיר, בעין אחת גדולה באמצע המצח, ברגליים כמו גזעי עצים עם אזיקי ברזל, ועם פטיש הנפחים שלהם תלוי על צדו. הוא איטי להתחיל, אבל כשהוא רץ האדמה רועדת, והוא חוצה מים עד עומק מטר ושמונים.',
      "A creature of the Cyclopes' forges: a huge, round, shaggy fowl with one great eye in the middle of its brow, legs like tree trunks in iron shackles, and their smith's hammer hanging at its side. Slow to start, but the ground shakes when it runs, and it wades water up to 1.8 m deep."),
    source: L('שלל נדיר מבוסים', 'Rare spoils of a boss'),
    movementConfig: { walk: 2, trot: 4.6, canter: 8, gallop: 13.5, sprint: 18, accel: 3.2, turn: .72, camK: 1.42, radius: 1.15, halfLen: .9, wade: 1.8, climb: 1.6, stomp: true },
    modelConfig: { builder: 'chicken', variant: 'cyclops' },
    animationConfig: { idle: 'blink-and-sway', gait: 'stomp', turn: 'heavy', mount: 'kneel', dismount: 'stomp-off', voice: 'honk' },
    visualEffects: { footfall: 'quake', summon: ['#ffffff', '#c8b48a', '#ff8a2a'] } },
  { id: 'mount_aegean_drake', species: 'dragon', requiredLevel: 70,
    name: L('הדרקון האגאי הצעיר', 'Young Aegean Drake'),
    description: L('דרקון צעיר וזריז משני ראשים, ירוק כמו מפרצי הים האגאי, בסנפירים כחולים, בטבעות ארד על הצוואר ובאוכף עם עיטור מאנדר. קטן מאחיו ומהיר בפניות. מרחף נמוך מעל היבשה והים; Shift: צלילה, ונגיחה שפוגעת באויבים.',
      'A young, nimble two-headed dragon, green as the Aegean bays, with sea-blue fins, bronze rings on its necks and a saddle trimmed with a meander. Smaller than its kin and quick in the turns. Hovers low over land and sea; Shift: a dive, and a ram that hurts foes.'),
    source: L('שלל נדיר מאוד מבוסים', 'Very rare spoils of a boss'),
    movementConfig: { walk: 3.5, trot: 8, canter: 13, gallop: 17, sprint: 30, accel: 5, turn: 1.35, camK: 1.23, radius: .65, halfLen: .91, flying: true, hover: .24 },
    modelConfig: { builder: 'dragon', variant: 'aegean' },
    animationConfig: { idle: 'hover-two-heads', gait: 'wingbeat', turn: 'bank', mount: 'swoop-in', dismount: 'take-off', voice: 'growl' },
    visualEffects: { downwash: true, dive: 'wind', summon: ['#ffffff', '#c8f0e0', '#38b4d0'] },
    legacy: ['mount_dragon_green'] },
  { id: 'mount_olympus_storm', species: 'dragon', requiredLevel: 170,
    name: L('סערת האולימפוס', 'Storm of Olympus'),
    description: L('דרקון הסערה של זאוס: כנפיים רחבות כמו ענני רעם, כתר קרניים, ברקים כחולים שמתפצחים בין הקרניים ולאורך הכנפיים. Shift: מכת כנף עם רעם וצלילה מהירה, ונגיחה חשמלית.',
      "Zeus' storm dragon: wings as broad as thunderheads, a crown of horns, blue lightning crackling between the horns and along the wings. Shift: a thundering wingbeat and a fast dive, and a ram charged with lightning."),
    source: L('שלל נדיר מאוד מבוסים', 'Very rare spoils of a boss'),
    movementConfig: { walk: 3.5, trot: 8.5, canter: 14, gallop: 19, sprint: 36, accel: 5, turn: 1, camK: 1.33, radius: .75, halfLen: 1.1, flying: true, hover: .29 },
    modelConfig: { builder: 'dragon', variant: 'storm' },
    animationConfig: { idle: 'hover-crackle', gait: 'wingbeat', turn: 'bank', mount: 'thunder-landing', dismount: 'take-off', voice: 'roar' },
    visualEffects: { downwash: true, dive: 'lightning', arcs: '#7ae8ff', summon: ['#ffffff', '#bff4ff', '#4ad8ff'] },
    legacy: ['mount_dragon_yellow', 'mount_dragon_red'] },
  { id: 'mount_chaos_dragon', species: 'dragon', requiredLevel: 250,
    name: L('דרקון הכאוס הקדמון', 'Primordial Chaos Dragon'),
    description: L('יצור מהתהום שלפני העולם: גוף של לילה עם סדקים של אור סגול, ארבע עיניים, קרניים שבורות, זנב מפוצל לשני להבים ורסיסי אבן שחורה שמרחפים סביבו. Shift: צלילה מהירה מכולם, שמשאירה אחריה שובל של אין.',
      'A thing of the abyss before the world: a body of night cracked with violet light, four eyes, broken horns, a tail split into two blades and shards of black stone floating round it. Shift: the fastest dive of all, leaving a wake of nothing behind it.'),
    source: L('שלל נדיר מאוד מבוסים', 'Very rare spoils of a boss'),
    movementConfig: { walk: 3.8, trot: 9, canter: 15, gallop: 21, sprint: 40, accel: 5.5, turn: 1.05, camK: 1.39, radius: .81, halfLen: 1.24, flying: true, hover: .33 },
    modelConfig: { builder: 'dragon', variant: 'chaos' },
    animationConfig: { idle: 'hover-shards', gait: 'wingbeat', turn: 'bank', mount: 'rift-open', dismount: 'rift-close', voice: 'void-roar' },
    visualEffects: { downwash: true, dive: 'void', shards: true, summon: ['#0b0510', '#c040ff', '#ff4ae8'] },
    legacy: ['mount_dragon_black'] },
];
export const MOUNT_DEFS = DEFS;
export const MOUNT_IDS = DEFS.map((d) => d.id);
export const MOUNTS = {};
// old saves (round 30): their mounts, by id, to the nearest new one
export const LEGACY_MOUNTS = { mount_rooster: 'mount_apollo_rooster' };
for (const D of DEFS) {
  const mv = D.movementConfig, fly = !!mv.flying;
  const bonusText = D.species === 'dragon'
    ? [L('מעופף מעל יבשה ומים', 'Flies over land and water'), L(`Shift: צלילה ${mv.sprint} מ׳/ש׳, נגיחה פוגעת באויבים`, `Shift: dive at ${mv.sprint} m/s, ramming hurts foes`)]
    : [L(`ריצה: ${mv.gallop} מ׳/ש׳, עם Shift ${mv.sprint}`, `Runs ${mv.gallop} m/s, Shift ${mv.sprint}`)];
  if (mv.waterWalk) bonusText.push(L(`דוהר על המים עד עומק ${mv.waterWalk} מ׳`, `Gallops on water up to ${mv.waterWalk} m deep`));
  if (mv.stomp) bonusText.push(L(`חוצה מים עד עומק ${mv.wade} מ׳`, `Wades water up to ${mv.wade} m deep`));
  if (mv.turn >= 1.3) bonusText.push(L('זריז במיוחד בפניות', 'Very quick in the turns'));
  MOUNTS[D.id] = { ...D, slot: 'mount', kind: D.species, minLevel: D.requiredLevel, desc: D.description, bonusText, flying: fly };
  for (const old of D.legacy || []) LEGACY_MOUNTS[old] = D.id;
}
export const migrateMountId = (id) => (MOUNTS[id] ? id : LEGACY_MOUNTS[id] || null);
export const mountInfo = (id) => MOUNTS[migrateMountId(id)] || null;
export const STARTER_HORSE = 'mount_bronze_warhorse';
// the rare boss spoils: every mount but the tamed / bought warhorse
export const RARE_MOUNTS = MOUNT_IDS.filter((id) => id !== STARTER_HORSE);

// the skill (vehicles.js callMount does the work; skills.js castSkill and main.js route it there)
SKILLS[MOUNT_SKILL] = {
  id: MOUNT_SKILL, color: '#f0c070', bg: '#3a2614', mana: 0, cd: 1, needs: null, anim: 'cast', dur: .3, unlock: 1, tier: 1, grade: 0,
  gift: true, mount: true,
  name: L('לקרוא לרכוב', 'Call Mount'),
  desc: L('מזמנת את הרכוב שבחריץ הרכוב בתיק ועולה עליו מיד. לחיצה נוספת שולחת אותו. באמצע קרב אי אפשר לזמן אחרי שתקפת, אבל מי שכבר רוכבת נשארת לברוח.',
    "Summons the mount in your satchel's Mount slot and you ride at once. Press again to send it away. In a fight you can't call it once you've struck a blow, but if you're already riding you stay on to flee."),
  source: L('מגיע עם הרכוב הראשון שלך', 'Comes with your first mount'),
};
addSkillDraw(MOUNT_SKILL, (d) => { // round 31 (Roy): a saddle, seen from the side (pommel and horn ahead, cantle behind, the flap and a stirrup)
  d.poly([[2, 8], [4.5, 7], [8, 11.5], [16, 11.5], [19, 6.5], [21.5, 5.5], [21.5, 9], [19.5, 14], [4.5, 14], [2, 11.5]], '#7a3e18');
  d.poly([[4.5, 9], [8, 12.3], [16, 12.3], [19, 8.4], [19.6, 10], [17.2, 13], [6, 13], [4.2, 11]], '#b4682a');
  d.line(8, 11.6, 16, 11.6, '#e0a058'); d.line(3, 8, 5, 7.5, '#d88a48'); d.rect(20, 3, 2.2, 3, '#5a2a10'); d.p(20, 3, '#c87a3a');
  d.poly([[6, 14], [18, 14], [17, 19.5], [7, 19.5]], '#5e2e10'); d.line(7, 15, 17, 15, '#8a4a20'); for (const x of [8, 10.5, 13, 15.5]) d.p(x, 18, '#d8a860');
  d.line(12, 14, 12, 20, '#2e1608'); d.rect(9.5, 20.5, 5.5, 1.6, '#c8c8d0'); d.p(9.5, 19.5, '#c8c8d0'); d.p(14.5, 19.5, '#c8c8d0'); d.p(10.5, 20.5, '#ffffff');
});
// the satchel's tiles: each mount drawn from its own model (old ids too, for any list that still holds one)
for (const id of [...MOUNT_IDS, ...Object.keys(LEGACY_MOUNTS)]) EXTRA_ICONS[id] = () => mountIcon(migrateMountId(id));
export function mountIcon(id) {
  const D = MOUNTS[id] || MOUNTS[STARTER_HORSE], h = makeMount(D.id), g = new THREE.Group();
  if (D.species === 'dragon') { animateDragon(h, 0, { pose: 'icon' }); h.root.rotation.set(.85, -.55, 0, 'XYZ'); }
  else h.root.rotation.set(.12, -1.1, 0);
  for (const o of h.noIcon || []) o.visible = false;
  g.add(h.root);
  return renderIcon(g, -Infinity, 1.05);
}
// a live preview for the satchel (UI): its model idling in place; update(dt) each frame, dispose() when done
export function mountPreview(id) {
  const h = makeMount(migrateMountId(id) || STARTER_HORSE);
  return { root: h.root, h, update: (dt) => animateMount(h, dt, { mps: 0, mounted: false, preview: true }), dispose: () => h.root.removeFromParent() };
}

// ====================================================================== sounds
addSfx('rooster_crow', { rv: .45, f(A, t, o) {
  const k = o.pitch || 1, syl = [[0, .13, 620, 820], [.17, .1, 760, 900], [.31, .16, 880, 1060], [.52, .62, 1180, 820]];
  for (const [w, d, f0, f1] of syl) {
    A.tone(t + w, { w: 'sawtooth', fc: [[0, f0 * k], [d * .35, f1 * k * 1.05], [d, f1 * k]], a: .02, h: d * .5, d: d * .5, v: .34, filt: ['bandpass', 1500 * k, 2.2], am: [42, .35] });
    A.tone(t + w, { w: 'square', fc: [[0, f0 * k * 2], [d, f1 * k * 2]], a: .02, h: d * .4, d: d * .5, v: .05, filt: ['bandpass', 2600 * k, 3] });
  }
} });
addSfx('rooster_cluck', { rv: .25, gap: .2, f(A, t, o) { const k = o.pitch || 1; for (const w of [0, .14, .26]) A.tone(t + w, { w: 'sawtooth', fc: [[0, 420 * k], [.05, 520 * k], [.09, 380 * k]], a: .005, d: .09, v: .22, filt: ['bandpass', 1100 * k, 3], am: [60, .5] }); } });
// the Spartan's war cry: a fast, clipped run of clucks rising to a squawk
addSfx('battle_cluck', { rv: .3, gap: .3, f(A, t) {
  for (let i = 0; i < 5; i++) A.tone(t + i * .075, { w: 'sawtooth', fc: [[0, 480 + i * 40], [.04, 600 + i * 50], [.07, 440]], a: .004, d: .07, v: .2, filt: ['bandpass', 1300, 3], am: [70, .5] });
  A.tone(t + .4, { w: 'sawtooth', fc: [[0, 700], [.1, 1150], [.3, 900]], a: .01, h: .1, d: .2, v: .26, filt: ['bandpass', 1700, 2], am: [38, .4] });
} });
// the Cyclopean fowl's honk: deep, two-toned, with a rumble under it
addSfx('cyclops_honk', { rv: .6, gap: .6, f(A, t) {
  for (const [w, f] of [[0, 150], [.32, 118]]) A.tone(t + w, { w: 'sawtooth', fc: [[0, f], [.08, f * 1.25], [.3, f * .9]], a: .03, h: .12, d: .2, v: .32, filt: ['bandpass', 520, 1.6], am: [24, .45] });
  A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 180], [.6, 70]], a: .05, h: .2, d: .4, v: .5 });
} });
addSfx('heavy_step', { rv: .2, gap: .12, f(A, t, o) {
  A.tone(t, { fc: [[0, 70], [.2, 34]], a: .005, d: .25, v: .55 * (o.k || 1) });
  A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 420], [.25, 90]], a: .005, h: .03, d: .25, v: .7 * (o.k || 1) });
} });
// the ghost horse: a neigh through water, hollow and wavering, a whisper under it
addSfx('ghost_neigh', { rv: 1, gap: .8, f(A, t) {
  const z = A.tone(t, { w: 'sawtooth', fc: [[0, 520], [.15, 760], [.6, 640], [1.1, 380]], a: .06, h: .5, d: .6, v: .16, filt: ['bandpass', 900, 4], am: [17, .55] }); A.lfo?.(t, 1.2, 7, 22, z.osc.frequency);
  A.nz(t, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 2400], [1.2, 900]], a: .2, h: .4, d: .7, v: .22 });
} });
addSfx('sun_chime', { rv: .8, gap: .4, f(A, t) { for (const [w, f] of [[0, 784], [.06, 988], [.12, 1175], [.18, 1568]]) A.tone(t + w, { w: 'triangle', fc: [[0, f], [.6, f]], a: .005, h: .05, d: .7, v: .09 }); } });
addSfx('dragon_flap', { rv: .35, gap: .2, f(A, t, o) {
  const fl = A._tex('flap' + (Math.random() * 3 | 0)); if (fl) { A.bufp(t, fl, .8 * (o.big ? 1.3 : 1), o.big ? .38 : .5); A.bufp(t + .03, fl, .45, .32); }
  A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 260], [.3, 90]], a: .03, h: .08, d: .35, v: o.big ? .9 : .5 });
  A.tone(t, { fc: [[0, 70], [.25, 38]], a: .02, d: .3, v: o.big ? .45 : .22 });
} });
addSfx('dragon_growl', { rv: .7, gap: 1, f(A, t, o) {
  const k = o.pitch || 1;
  const r = A.nz(t, { buf: 'brown', type: 'bandpass', q: 1.4, fc: [[0, 140 * k], [.5, 260 * k], [1.3, 90 * k]], a: .15, h: .5, d: .7, v: 1 }); A.wobble?.(r.g2, t, 1.3, .1, .3);
  const z = A.tone(t, { w: 'sawtooth', fc: [[0, 55 * k], [.4, 72 * k], [1.3, 40 * k]], a: .12, h: .5, d: .7, v: .26, filt: ['lowpass', 500, 1] }); A.lfo?.(t, 1.3, 19, 6, z.osc.frequency);
} });
addSfx('storm_crack', { rv: .5, gap: .15, f(A, t, o) {
  A.nz(t, { buf: 'white', type: 'highpass', fc: [[0, 3000], [.12, 1200]], a: .002, h: .02, d: .12, v: .5 * (o.k || 1) });
  A.nz(t + .01, { buf: 'pink', type: 'bandpass', q: 2, fc: [[0, 5200], [.1, 2600]], a: .002, d: .1, v: .3 * (o.k || 1) });
} });
addSfx('void_hum', { rv: .9, gap: .8, f(A, t) {
  const z = A.tone(t, { w: 'sawtooth', fc: [[0, 46], [.6, 61], [1.4, 38]], a: .2, h: .6, d: .6, v: .3, filt: ['lowpass', 380, 2] }); A.lfo?.(t, 1.4, 5, 9, z.osc.frequency);
  A.tone(t + .1, { w: 'sine', fc: [[0, 1320], [1.3, 990]], a: .3, h: .4, d: .6, v: .05 });
} });
addSfx('mount_summon', { rv: .6, f(A, t) {
  for (const [w, f] of [[0, 523], [.07, 659], [.14, 784], [.21, 1047]]) A.tone(t + w, { w: 'triangle', fc: [[0, f], [.4, f * 1.01]], a: .01, h: .1, d: .45, v: .12 });
  A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, fc: [[0, 400], [.35, 2400]], a: .1, h: .1, d: .3, v: .35 });
} });
addSfx('mount_dismiss', { rv: .6, f(A, t) {
  for (const [w, f] of [[0, 1047], [.07, 784], [.14, 659]]) A.tone(t + w, { w: 'triangle', fc: [[0, f], [.3, f * .98]], a: .01, h: .06, d: .35, v: .1 });
  A.nz(t, { buf: 'pink', type: 'bandpass', q: .9, fc: [[0, 2200], [.4, 500]], a: .02, h: .1, d: .35, v: .3 });
} });

// ====================================================================== shared bits
const TILE = {
  scale: (hex) => PXK.paTile('mScale' + hex, 24, 16, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 8, h: 8, rim: 2, glint: .25 })),
  feather: (hex) => PXK.paTile('mFeath' + hex, 24, 24, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 8, h: 11, quill: true, glint: .1 })),
  plume: (hex) => PXK.paTile('mPlume' + hex, 24, 24, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 6, h: 14, quill: true, glint: .2 })),
  fur: (hex) => PXK.paTile('mFur' + hex, 24, 24, (c) => PXK.paFur(c, PXK.ramp(hex, 6), { cw: 5, ch: 6, long: 5, glint: .15 })),
  grit: (hex) => PXK.paTile('mGrit' + hex, 24, 24, (c) => PXK.paGrit(c, PXK.ramp(hex, 6), { fleck: 6, crack: 1 })),
  stone: (hex) => PXK.paTile('mStone' + hex, 24, 24, (c) => PXK.paGrit(c, PXK.ramp(hex, 6), { fleck: 5, pit: 3, bump: 3, crack: 2 })),
  lea: (hex) => PXK.paTile('mLea' + hex, 24, 12, (c) => PXK.paLeather(c, PXK.ramp(hex, 6))),
  metal: (hex) => PXK.paTile('mMetal' + hex, 24, 8, (c) => PXK.paMetal(c, PXK.ramp(hex, 6), { glint: 9, rivets: 8 })),
  // a hammered sheet for broad plates (a peytral, a chamfron, a helm): no bands, a soft speckle, a few glints
  sheet: (hex) => PXK.paTile('mSheet' + hex, 24, 24, (c) => {
    const Q = PXK.ramp(hex, 6); c.R(0, 0, c.W, c.H, Q[3]);
    for (let k = 0; k < 40; k++) { const x = c.rnd() * c.W | 0, y = c.rnd() * c.H | 0; c.P(x, y, k % 3 ? Q[2] : Q[4]); }
    for (let k = 0; k < 4; k++) { const x = c.rnd() * (c.W - 3) | 0, y = c.rnd() * c.H | 0; c.P(x, y, Q[5]); c.P(x + 1, y, Q[4]); }
  }),
  plate: (hex) => PXK.paTile('mPlate' + hex, 16, 16, (c) => PXK.paScallops(c, PXK.ramp(hex, 6), { w: 8, h: 8, rim: 1, glint: .5 })),
  strands: (hex) => PXK.paTile('mStr' + hex, 18, 24, (c) => PXK.paStrands(c, PXK.ramp(hex, 6), { gap: 3, wave: 1 })),
  cloth: (hex, trim) => PXK.paTile('mCloth' + hex + (trim || ''), 24, 24, (c) => { // woven cloth, a meander band in the trim colour along its hem
    const Q = PXK.ramp(hex, 6); c.R(0, 0, c.W, c.H, Q[3]); for (let y = 0; y < c.H; y += 2) for (let x = (y >> 1) & 1; x < c.W; x += 2) c.P(x, y, Q[2]);
    if (trim) { const T = PXK.ramp(trim, 6); const band = { ...c, H: 7, R: (i, j, w, h, col) => c.R(i, j + c.H - 8, w, h, col), P: (i, j, col) => c.P(i, j + c.H - 8, col) }; PXK.paBand(band, T, 'key'); }
  }),
};
// a part kit (a group of new parts on a bone) wears its pixel tiles, gets its ink outline and the characters' shading
function dress(g, map = {}) {
  if (PXK.PXART) PXK.skin(g, map);
  addOutline(g, (m) => !m.castShadow || m.material.isMeshBasicMaterial || m.material.transparent || m.userData.noOutline);
  pxRig(g);
  return g;
}
const glow = (color, opacity) => (opacity ? { basic: true, opacity, noShadow: true } : { basic: true, noShadow: true });
const _dv = new THREE.Vector3(), _Yv = new THREE.Vector3(0, 1, 0), _Zv = new THREE.Vector3(0, 0, 1), _Xv = new THREE.Vector3(1, 0, 0);
// a horn or spike: a cone with its base at `at`, pointing along dir
function spike(parent, r, len, color, at, dir, seg = 5, opts) {
  _dv.set(dir[0], dir[1], dir[2]).normalize();
  const c = cone(parent, r, len, color, at[0] + _dv.x * len / 2, at[1] + _dv.y * len / 2, at[2] + _dv.z * len / 2, seg, opts);
  c.quaternion.setFromUnitVectors(_Yv, _dv); return c;
}
// a curved horn: spikes end to end, each turned to the next direction, thinning (dirs: one per piece)
function horn(parent, r, len, color, at, dirs, opts) {
  let p = at.slice(), rr = r; const n = dirs.length;
  dirs.forEach((d, i) => {
    const l = len / n * (1 - i * .12); spike(parent, rr, l * 1.08, color, p, d, 5, opts);
    _dv.set(d[0], d[1], d[2]).normalize(); p = [p[0] + _dv.x * l, p[1] + _dv.y * l, p[2] + _dv.z * l]; rr *= .62;
  });
  return p;
}
// a rod (box) from a to b, w thick
function rod(parent, a, b, w, color, opts) {
  _dv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _dv.length();
  const m = box(parent, w, w, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, opts);
  m.quaternion.setFromUnitVectors(_Zv, _dv.normalize()); return m;
}
// a ring (torus) of radius r round the parent's y axis
function ring(parent, r, tube, color, x, y, z, opts, arc = PI2) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 5, 18, arc), mat(color, opts || {})); m.rotation.x = HP; m.position.set(x, y, z); m.castShadow = !(opts && opts.noShadow); parent.add(m); return m;
}
// a curved plate: the part of a sphere (r) facing +z, phi wide and from theta0 to theta1 down from the top (a peytral, a
// barding, a helm's brow), drawn at (x, y, z) and stretched by sc
function shell(parent, r, color, x, y, z, phi, th0, th1, sc = [1, 1, 1], opts) {
  const geo = new THREE.SphereGeometry(r, 16, 8, HP - phi / 2, phi, th0, th1 - th0);
  const m = new THREE.Mesh(geo, mat(color, opts || {})); m.position.set(x, y, z); m.scale.set(sc[0], sc[1], sc[2]);
  m.castShadow = !(opts && opts.noShadow); parent.add(m); return m;
}
// a hoplite's horsehair crest: a brush of rounded tufts along an arc front to back (len long, ht high), its tail hanging
// down behind; under it a dark holder. Returns the tufts (to sway)
function crestArc(parent, n, len, ht, color, y0, w = .06, trail = .14) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) * 2 - 1, z = u * len / 2, y = y0 + ht * Math.sqrt(Math.max(0, 1 - u * u * .78)) * .5;
    const t = ball(parent, w, color, 0, y, z, 1); t.scale.set(.55, ht / w * .5 + .4, len / n / w * .9 + .25); t.rotation.x = u * .45; out.push(t);
  }
  if (trail) for (let i = 0; i < 3; i++) { const t = ball(parent, w * (1 - i * .18), color, 0, y0 - i * trail * .45, -len / 2 - w * .5 - i * .02, 1); t.scale.set(.5, 1.5, .8); out.push(t); }
  box(parent, w * .55, w * .5, len * .95, '#2a1410', 0, y0 - w * .1, 0, { noShadow: true });
  return out;
}
// a planar two-bone leg: the angles (about x) that put the foot at (dz, dy) from the hip; bend +1: the knee forward of
// the hip-foot line (a dragon's hind leg), -1 back (a bird's hock); returns [hip, knee] rotation.x values
function legIK(dz, dy, L1, L2, bend = 1) {
  const dist = clamp(Math.hypot(dz, dy), .05, (L1 + L2) * .999), phi = Math.atan2(dz, -dy);
  const a = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
  const p1 = phi + a * bend, kz = L1 * Math.sin(p1), ky = -L1 * Math.cos(p1);
  const p2 = Math.atan2(dz - kz, -(dy - ky));
  return [-p1, -(p2 - p1)];
}
const hexMix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// ====================================================================== building and animating, by species
export function makeMount(id) {
  const D = MOUNTS[migrateMountId(id)] || MOUNTS[STARTER_HORSE];
  const b = D.modelConfig.builder;
  const h = b === 'horse' ? makeHorseMount(D) : b === 'chicken' ? BIRDS[D.modelConfig.variant](D) : makeDragon(D.modelConfig.variant);
  h.mountId = D.id; h.species = D.species; h.kind = D.species; h.def = D;
  h.hover = D.movementConfig.flying ? 0 : D.movementConfig.hover || 0;
  return h;
}
// st: {mps, speed (horses: the gait knob .35 walk .65 trot 1 gallop), turn -1..1, sprint, mounted, rear, graze, crow,
// fold/big/boost/roar (dragons), entry (0..1 the summoning's own move, < 0 none), leave (0..1 its sending off)}
export function animateMount(h, dt, st = {}) {
  if (h.species === 'horse') animateSteed(h, dt, st);
  else if (h.species === 'chicken') animateBird(h, dt, st);
  else animateDragon(h, dt, st);
  h.tick?.(dt, st);
}

// ====================================================================== the horses (models.js makeSteed, dressed)
const BRZ = '#c8913a', BRZ_D = '#8a5a22', GOLD = '#e8b84a', RED = '#a8241c', BONE = '#d8d0b8';
function makeHorseMount(D) {
  const M = D.modelConfig, h = makeSteed(M.coat);
  h.root.scale.setScalar(M.scale || 1);
  if (M.girth) h.body.scale.x = M.girth;
  h.scale = M.scale || 1;
  HORSE_DRESS[M.variant]?.(h);
  return h;
}
// the roached crest / ray crest / flame mane positions down the back of the neck (where makeSteed hangs its mane)
const maneAt = (i, n = 8) => { const y = .02 + i * (.72 / n), rr = .21 - (.08 * (y + .06)) / .8; return [y, rr]; };
// a bronze face plate over the nose and brow, the eye guards, the crest holder on the poll
function chamfron(h, metal, trim) {
  const g = pivot(h.head, 0, 0, 0);
  ball(g, .13, metal, 0, .08, .27, 1).scale.set(.74, .34, 1.7);
  ball(g, .125, metal, 0, .12, .07, 1).scale.set(1.02, .5, 1.05);
  for (const sx of [-1, 1]) {
    const gd = box(g, .035, .09, .12, metal, sx * .118, .07, .135); gd.rotation.set(0, sx * .12, sx * -.25); // the flared eye guard
    box(g, .02, .02, .13, trim, sx * .135, .118, .135, { noShadow: true }).rotation.z = sx * -.25;
  }
  box(g, .025, .02, .42, trim, 0, .128, .25, { noShadow: true }).rotation.x = .12; // the ridge down the nose
  for (let i = 0; i < 4; i++) ball(g, .014, trim, 0, .135 - i * .012, .14 + i * .085, 0, { noShadow: true });
  return g;
}
// the peytral: a curved plate over the breast, its rim rolled in the trim colour and studded with rivets
function peytral(bd, metal, trim) {
  shell(bd, .385, metal, 0, .0, .44, 2.3, 1.05, 2.3, [.86, .98, 1]);
  // the rolled top edge (a row of beads) and a row of rivets under it
  for (const [th, n, rr, R] of [[1.06, 15, .02, .39], [1.24, 9, .016, .392]]) for (let i = 0; i < n; i++) {
    const a = HP - 1.08 + i / (n - 1) * 2.16;
    ball(bd, rr, trim, -R * Math.cos(a) * Math.sin(th) * .86, R * Math.cos(th) * .98, .44 + R * Math.sin(a) * Math.sin(th), 0, { noShadow: true });
  }
}
const HORSE_DRESS = {
  // ---------------------------------------------------------------- Bronze Warhorse
  bronze(h) {
    for (const mp of h.mane) mp.visible = false;
    // the roached red crest standing up along the neck, a bronze ridge under it
    const nk = pivot(h.neck, 0, 0, 0);
    for (let i = 0; i < 9; i++) { const [y, rr] = maneAt(i, 9), t = ball(nk, .06, RED, 0, y, -rr - .045, 1); t.scale.set(.6, 1.15, 1.25); t.rotation.x = -.5; }
    box(nk, .04, .7, .045, BRZ, 0, .38, -.18).rotation.x = .1;
    dress(nk, { [RED]: TILE.strands(RED), [BRZ]: TILE.metal(BRZ) });
    // the chamfron, with a hoplite's crest on the poll
    const hd = chamfron(h, BRZ, GOLD);
    const cp = pivot(hd, 0, .19, .02); cp.rotation.x = -.12;
    tcyl(cp, .02, .03, .07, BRZ, 0, 0, 0, 6);
    crestArc(cp, 7, .34, .2, RED, .06, .055, .1);
    dress(hd, { [BRZ]: TILE.sheet(BRZ), [RED]: TILE.strands(RED) });
    // the peytral over the breast, a gorgoneion on it; scale barding on the flanks; a long red caparison with a meander hem
    const bd = pivot(h.body, 0, 0, 0);
    peytral(bd, BRZ, GOLD);
    const gor = pivot(bd, 0, -.04, .81); tcyl(gor, .075, .075, .02, GOLD, 0, 0, 0, 14).rotation.x = HP; ball(gor, .045, '#e8c890', 0, 0, .012, 1).scale.set(1, 1, .5);
    for (const sx of [-1, 1]) box(gor, .016, .012, .01, '#3a1e10', sx * .018, .01, .035, { noShadow: true });
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI2; ball(gor, .014, '#3a1e10', Math.sin(a) * .06, Math.cos(a) * .06, .02, 0, { noShadow: true }); } // the snakes of her hair
    const sc = [], rx = .4 * .68, ry = .32, rz = .52;
    for (const sx of [-1, 1]) for (const a of [1.32, 1.62, 1.92, 2.2]) for (let z = -.34; z <= .36; z += .1) {
      const k = Math.sqrt(Math.max(.05, 1 - (z / rz) ** 2)), x = sx * Math.sin(a) * rx * k, y = Math.cos(a) * ry * k;
      sc.push([x * 1.04, y * 1.03, z + (Math.round(a * 10) % 2 ? .05 : 0)]);
    }
    for (const [x, y, z] of sc) { const p = ball(bd, .055, BRZ_D, x, y, z, 0, { noShadow: true }); p.scale.set(.45, 1, 1.1); p.rotation.z = Math.atan2(y, x) - HP; }
    for (const sx of [-1, 1]) {
      const cp = box(bd, .03, .3, .74, RED, sx * .31, .12, -.02); cp.rotation.z = sx * .28;
      box(bd, .034, .045, .76, GOLD, sx * .35, -.02, -.02, { noShadow: true }).rotation.z = sx * .28;
    }
    dress(bd, { [BRZ]: TILE.sheet(BRZ), [RED]: TILE.cloth(RED, GOLD), [BRZ_D]: TILE.plate(BRZ_D) });
    // feathered fetlocks, the heavy horse's; a bronze ring and a red ribbon bound round the tail
    for (const J of h.joints) { const f = pivot(J.fet, 0, 0, 0); for (const a of [-.9, 0, .9, PI]) { const c = cone(f, .045, .2, '#2a1c16', Math.sin(a) * .045, -.07, Math.cos(a) * .045 - .02, 5); c.rotation.set(PI + Math.cos(a) * .35, 0, -Math.sin(a) * .35); } dress(f, { '#2a1c16': TILE.strands('#2a1c16') }); }
    const tg = pivot(h.tail[1], 0, 0, 0); tcyl(tg, .075, .075, .07, BRZ, 0, -.04, 0, 8); tcyl(tg, .07, .07, .05, RED, 0, -.11, 0, 8); dress(tg, { [BRZ]: TILE.metal(BRZ) });
    h.tick = (dt, st) => { if (st.entry >= 0) h.rear = Math.max(h.rear, Math.sin(clamp(st.entry, 0, 1) * PI)); };
  },
  // ---------------------------------------------------------------- Shadow of Styx
  styx(h) {
    const T1 = '#5ef0d8', T2 = '#8a5aff', T3 = '#d8fff8';
    for (const mp of h.mane) mp.visible = false;
    for (const s of h.tail) for (const c of s.children) if (c.isMesh) c.visible = false;
    // a mane of cold fire streaming back off the neck
    const nk = pivot(h.neck, 0, 0, 0), wisps = [];
    for (let i = 0; i < 9; i++) {
      const [y, rr] = maneAt(i, 9), w = pivot(nk, 0, y, -rr - .02); w.rotation.x = -1.15;
      const c1 = cone(w, .075, .38 - i * .012, i % 2 ? T2 : T1, 0, .17, 0, 6, glow(0, .72)), c2 = cone(w, .035, .22, T3, 0, .1, .01, 5, glow(0, .85));
      wisps.push({ w, c1, c2, ph: i * .7 });
    }
    // the tail: a long plume of the same fire down the tail bones
    const tails = h.tail.map((s, i) => { const p = pivot(s, 0, -.06, 0), c = cone(p, .09 + i * .012, .34 + i * .05, i % 2 ? T2 : T1, 0, -.12, 0, 6, glow(0, .62)); c.rotation.x = PI; return { p, c, ph: i }; });
    // a mask of bone with swept horns, burning eyes; ribs of bone over the dark barrel
    const hd = pivot(h.head, 0, 0, 0);
    ball(hd, .125, BONE, 0, .085, .26, 1).scale.set(.74, .32, 1.72);
    for (const sx of [-1, 1]) {
      box(hd, .04, .05, .06, '#140e10', sx * .095, .09, .14, { noShadow: true });
      ball(hd, .03, T1, sx * .112, .05, .14, 0, glow());
      horn(hd, .035, .34, BONE, [sx * .07, .15, .02], [[sx * .35, .7, -.6], [sx * .3, .3, -1], [sx * .1, -.2, -1]]);
    }
    const bd = pivot(h.body, 0, 0, 0), rx = .4 * .68, ry = .32;
    for (const z of [-.24, -.1, .04, .18]) for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(.3, .02, 4, 12, PI * .62), mat(BONE)); r.castShadow = true;
      r.rotation.z = sx > 0 ? -PI * .31 - .12 : PI - PI * .31 + .12; const k = Math.sqrt(1 - (z / .52) ** 2);
      r.scale.set(rx / .3 * 1.06 * k, ry / .3 * 1.04 * k, 1); r.position.set(0, -.02, z); bd.add(r);
    }
    box(bd, .04, .05, .9, BONE, 0, .3, -.12).rotation.x = .04; // the spine ridge behind the saddle
    // ghost fire round each hoof
    const hoofs = h.joints.map((J, i) => { const p = pivot(J.hoof, 0, -.02, 0); const c = cone(p, .1, .22, i % 2 ? T2 : T1, 0, .06, 0, 6, glow(0, .55)); return { p, c, ph: i * 1.3 }; });
    dress(hd, { [BONE]: TILE.grit(BONE) }); dress(bd, { [BONE]: TILE.grit(BONE) });
    h.noIcon = [];
    h.tick = (dt, st) => {
      const t = h.t, sp = Math.min(1, (st.mps || 0) / 14);
      for (const W of wisps) { const f = 1 + Math.sin(t * 9 + W.ph) * .12 + sp * .35; W.c1.scale.set(1, f, 1); W.c2.scale.set(1, f * .9, 1); W.w.rotation.x = -1.15 - sp * .5 + Math.sin(t * 5 + W.ph) * .1; W.w.rotation.z = Math.sin(t * 3.3 + W.ph) * .15; }
      for (const T of tails) { T.c.scale.set(1, 1 + Math.sin(t * 7 + T.ph) * .15 + sp * .3, 1); }
      for (const F of hoofs) F.c.scale.set(1, .8 + Math.sin(t * 11 + F.ph) * .25, 1);
    };
  },
  // ---------------------------------------------------------------- Helios' Courser
  helios(h) {
    const G1 = '#ffd84a', G2 = '#ff9a2a', G3 = '#fff4c0', GM = '#e8c050', WH = '#f4f0e6';
    for (const mp of h.mane) mp.visible = false;
    for (const s of h.tail) for (const c of s.children) if (c.isMesh && s !== h.tail[0]) c.visible = false;
    // a crest of sun rays standing up off the neck, longest at the withers
    const nk = pivot(h.neck, 0, 0, 0), rays = [];
    for (let i = 0; i < 9; i++) {
      const [y, rr] = maneAt(i, 9), r = pivot(nk, 0, y, -rr); r.rotation.x = -1.35 + i * .04;
      const len = .42 - Math.abs(i - 2) * .025;
      cone(r, .06, len, i % 2 ? G2 : G1, 0, len / 2, 0, 5, glow()); cone(r, .03, len * .6, G3, 0, len * .3, .02, 4, glow());
      rays.push({ r, ph: i * .8, x0: r.rotation.x });
    }
    // a gilded chamfron with the sun's disc on the brow, rays round it; a tall radiant crest on the poll
    const hd = chamfron(h, GM, G3);
    const disc = pivot(hd, 0, .145, .16); disc.rotation.x = -1.3;
    tcyl(disc, .06, .06, .02, G1, 0, 0, 0, 14).rotation.x = HP; ball(disc, .032, G3, 0, 0, .014, 1, glow());
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI2; spike(disc, .013, .045, G2, [Math.sin(a) * .062, Math.cos(a) * .062, 0], [Math.sin(a), Math.cos(a), 0], 4, glow()); }
    const crest = pivot(hd, 0, .2, -.02), crestR = [];
    for (let i = 0; i < 5; i++) { const a = (i - 2) * .32; crestR.push(spike(crest, .035, .3 - Math.abs(i - 2) * .04, i % 2 ? G2 : G1, [Math.sin(a) * .03, 0, 0], [Math.sin(a), 1, -.35], 5, glow())); }
    // a gold peytral with the sun on it, a white-and-gold caparison
    const bd = pivot(h.body, 0, 0, 0);
    peytral(bd, GM, G3);
    const sun = pivot(bd, 0, -.04, .82); ball(sun, .06, G3, 0, 0, 0, 1, glow()); for (let i = 0; i < 8; i++) { const a = i / 8 * PI2; spike(sun, .016, .07, G1, [Math.sin(a) * .06, Math.cos(a) * .06, 0], [Math.sin(a), Math.cos(a), .3], 4, glow()); }
    for (const sx of [-1, 1]) { const cp = box(bd, .03, .28, .7, WH, sx * .31, .13, -.02); cp.rotation.z = sx * .28; box(bd, .034, .04, .72, GM, sx * .35, .0, -.02, { noShadow: true }).rotation.z = sx * .28; }
    // little wings above the hooves (the outer side of each leg), gold-tipped
    const wings = h.joints.map((J, i) => {
      const sx = i % 2 ? 1 : -1, w = pivot(J.fet, sx * .05, .03, -.01); w.rotation.y = sx * .5;
      for (let k = 0; k < 3; k++) { const f = box(w, .012, .045, .16 - k * .03, k ? WH : G1, sx * (.01 + k * .005), .03 - k * .035, -.07); f.rotation.x = -.5 + k * .28; }
      return { w, sx };
    });
    // the tail: a stream of golden rays
    const tails = h.tail.slice(1).map((s, i) => { const p = pivot(s, 0, -.06, 0), c = cone(p, .08 + i * .01, .3 + i * .05, i % 2 ? G2 : G1, 0, -.12, 0, 5, glow(0, .85)); c.rotation.x = PI; return { c, ph: i }; });
    // gold-shod hooves
    for (const J of h.joints) tcyl(J.hoof, .079, .082, .03, GM, 0, -.05, .005, 8);
    dress(hd, { [GM]: TILE.sheet(GM), [G1]: TILE.sheet(G1) }); dress(bd, { [GM]: TILE.sheet(GM), [WH]: TILE.cloth(WH, GM) });
    for (const W of wings) dress(W.w, { [WH]: TILE.feather(WH), [G1]: TILE.feather(G1) });
    h.tick = (dt, st) => {
      const t = h.t, sp = Math.min(1, (st.mps || 0) / 17);
      for (const R of rays) { R.r.scale.setScalar(1 + Math.sin(t * 6 + R.ph) * .08 + sp * .15); R.r.rotation.x = R.x0 - sp * .45 + Math.sin(t * 4 + R.ph) * .05; }
      crest.scale.setScalar(1 + Math.sin(t * 3) * .05);
      disc.rotation.z = t * .6;
      for (const W of wings) W.w.rotation.z = W.sx * (.2 + Math.sin(t * (6 + sp * 14) + W.sx) * (.15 + sp * .35));
      for (const T of tails) T.c.scale.set(1, 1 + Math.sin(t * 8 + T.ph) * .12 + sp * .4, 1);
      if (st.entry >= 0) h.rear = Math.max(h.rear, Math.sin(clamp(st.entry, 0, 1) * PI));
    };
  },
};

// ====================================================================== the chickens
// Each a creature of its own (body, neck, head, legs, gear), on one bird gait (animateBird) whose numbers each sets in h.G:
// y0 body height, L1/L2 thigh and shank, hipY (hip under the body), f0/fk/fmax stride rate, d0 duty, lift/liftK foot lift,
// bob, roll (waddle), lean (forward at speed), neck/head (rest angles), thrust (the head's bob), vmax (speed for full stride)
function birdLeg(body, sx, P, C, opts = {}) {
  const hip = pivot(body, sx * P.hipX, P.hipY, P.hipZ || 0);
  const th = ball(hip, P.thighR, C.thigh, 0, -P.L1 * .36, 0, 1); th.scale.set(1, 1.45, 1.15);
  const knee = pivot(hip, 0, -P.L1, 0);
  tcyl(knee, P.legR * .8, P.legR, P.L2, C.leg, 0, -P.L2 / 2, 0, 7);
  const spur = cone(knee, P.legR * .5, P.legR * 2, C.spur || '#d8c8a0', 0, -P.L2 * .7, -P.legR, 5); spur.rotation.x = -2.2;
  const foot = pivot(knee, 0, -P.L2, 0), toes = [], tl = P.toe;
  for (const a of [-.45, 0, .45]) { const t = pivot(foot, 0, -.02, 0); t.rotation.y = a; tcyl(t, P.legR * .5, P.legR * .62, tl, C.leg, 0, 0, tl / 2, 5).rotation.x = HP; cone(t, P.legR * .42, tl * .28, C.claw || '#2a2018', 0, 0, tl * 1.08, 5).rotation.x = HP; toes.push(t); }
  const back = pivot(foot, 0, -.02, 0); tcyl(back, P.legR * .4, P.legR * .55, tl * .6, C.leg, 0, 0, -tl * .3, 5).rotation.x = HP;
  if (opts.greave) { tcyl(knee, P.legR * 1.35, P.legR * 1.5, P.L2 * .55, opts.greave, 0, -P.L2 * .32, 0, 9); }
  return { hip, knee, foot, toes, sx, lastPh: 0 };
}
export function animateBird(h, dt, st = {}) {
  h.t += dt;
  const G = h.G, mps = Math.max(0, st.mps || 0), moving = mps > .15, k = 1 - Math.exp(-dt * 8);
  h.spd += (Math.min(1, mps / G.vmax) - h.spd) * (1 - Math.exp(-dt * 4));
  const f = moving ? clamp(G.f0 + mps * G.fk, G.f0, G.fmax) : 0, duty = clamp(G.d0 - mps * .018, .34, G.d0);
  if (moving) h.cycle = (h.cycle + dt * f) % 1;
  const amp = clamp(mps / 2, 0, 1), crouch = Math.min(G.crouch, mps * .008);
  h.crouch += (crouch - h.crouch) * k;
  const cyc = h.cycle, bob = moving ? Math.cos(cyc * PI2 * 2) * (G.bob + .02 * h.spd) * amp : Math.sin(h.t * 1.3) * .006;
  // the entry (summoned) and the kneel to take her up: the body dips, a bird crouches low
  const kneel = st.entry >= 0 ? Math.sin(clamp(st.entry, 0, 1) * PI) * (G.kneel || .1) : 0;
  h.body.position.y = G.y0 - h.crouch + bob - kneel;
  h.body.rotation.z = Math.sin(cyc * PI2) * G.roll * amp - (st.turn || 0) * .12 * h.spd;
  h.body.rotation.x = G.lean * h.spd + (moving ? Math.sin(cyc * PI2 * 2) * .02 : 0) - (h.puff || 0) * .12;
  h.saddle.rotation.x = -h.body.rotation.x * .6; h.saddle.rotation.z = -h.body.rotation.z * .5;
  // legs: each foot walks a line on the ground (stance) and swings forward (lifted) through IK, half a stride apart
  const stance = moving ? mps * duty / Math.max(f, .01) : 0, S = Math.min(G.L1 + G.L2, stance);
  h.strike = 0;
  for (const lg of h.legs) {
    const ph = (cyc + (lg.sx > 0 ? .5 : 0)) % 1;
    let z, y;
    if (!moving) { z = .04; y = 0; }
    else if (ph < duty) { z = S / 2 - S * (ph / duty) + .04; y = 0; }
    else { const u = (ph - duty) / (1 - duty); z = -S / 2 + S * smooth(u) + .04; y = Math.sin(u * PI) * (G.lift + G.liftK * h.spd) * (G.march ? 1 + (1 - h.spd) * .8 : 1); }
    if (moving && ph < lg.lastPh) h.strike++; lg.lastPh = ph;
    const hipY = h.body.position.y + G.hipY, dy = (y + G.footH) - hipY, dz = z + .02 - (G.hipZ || 0);
    const [a, b] = legIK(dz, dy, G.L1, G.L2, -1);
    lg.hip.rotation.x += (a - h.body.rotation.x - lg.hip.rotation.x) * Math.min(1, k * 2.5);
    lg.knee.rotation.x += (b - lg.knee.rotation.x) * Math.min(1, k * 2.5);
    lg.foot.rotation.x = -(lg.hip.rotation.x + lg.knee.rotation.x + h.body.rotation.x);
    const curl = moving && ph >= duty ? Math.sin((ph - duty) / (1 - duty) * PI) * .9 : 0;
    for (const t of lg.toes) t.rotation.x = curl;
  }
  // the head: held still and thrust (the hen's bob) on the move; looks about and pecks at rest
  h.lookT -= dt; if (h.lookT < 0) { h.lookT = 1 + Math.random() * 3; h.lookTo = (Math.random() - .5) * 1.4; }
  h.look += ((moving ? (st.turn || 0) * .4 : h.lookTo) - h.look) * k * .6;
  if (!moving && !st.mounted && !st.preview) { h.peckT -= dt; if (h.peckT < 0) { h.peck = .01; h.peckT = 5 + Math.random() * 7; } }
  if (h.peck > 0) { h.peck += dt / .7; if (h.peck >= 1) h.peck = 0; }
  const pk = h.peck > 0 ? Math.sin(h.peck * PI) : 0, thrust = moving ? (((cyc * 2) % 1) * 2 - 1) * G.thrust : 0;
  h.crowK = st.crow > 0 ? Math.sin(Math.min(1, st.crow) * PI) : 0;
  h.neck.rotation.x = G.neck + pk * 1.1 + h.spd * G.lean * 2.2 + thrust - h.crowK * .5;
  h.neck.rotation.y = h.look * .5;
  h.head.rotation.x = G.head - h.spd * G.lean * 2.2 - pk * .3 - thrust - h.crowK * .45;
  h.head.rotation.y = h.look * .5;
  if (h.beak) h.beak.rotation.x = PI / 2 + .2 + h.crowK * .55;
  // wings: folded, or flapping half open on a sprint (and on a crow, a flourish)
  h.flap += ((st.sprint && moving ? 1 : h.crowK * .7) - h.flap) * (1 - Math.exp(-dt * 6));
  const beat = Math.sin(h.t * (G.flapHz || 15)) * .5 + .5;
  for (const w of h.wings) {
    w.w.rotation.z = w.sx * (h.flap * (.35 + beat * .9));
    w.w.rotation.y = w.sx * h.flap * -.25;
    if (w.tip) w.tip.rotation.y = w.sx * h.flap * beat * .3;
  }
  // the tail sways with the stride and lifts at speed
  if (h.tailP) { h.tailP.rotation.y = Math.sin(cyc * PI2) * .08 * amp + Math.sin(h.t * .9) * .03; h.tailP.rotation.x = (h.tail0 || 0) - h.spd * .25 - (h.fan || 0) * .3; }
  if (h.tail) for (const t of h.tail) t.tip.rotation.x = .9 + Math.sin(h.t * 2.4 + t.u * 3) * .05 + h.spd * .2;
}
function birdRig(root, body, extra) {
  return { root, body, kind: 'chicken', species: 'chicken', t: Math.random() * 10, cycle: 0, spd: 0, strike: 0, look: 0, lookT: 2, lookTo: 0, peck: 0, peckT: 4 + Math.random() * 4, flap: 0, crouch: 0, crowK: 0, ...extra };
}

const BIRDS = {
  // ---------------------------------------------------------------- Spartan Battleclucker: a stout little hen in a hoplite's kit
  spartan() {
    const C = { body: '#c47c3a', breast: '#8e4a22', wing: '#9a5a2a', wingBar: '#e2b47a', tail: '#3a2418', comb: '#d8241c', beak: '#e8b830', leg: '#e0a830', thigh: '#b06a30', red: '#a81c18', lea: '#5a3720' };
    const G = { y0: 1.02, L1: .34, L2: .5, hipY: -.28, footH: .05, f0: 1.6, fk: .34, fmax: 6, d0: .58, lift: .2, liftK: .2, march: true, bob: .03, roll: .07, lean: .05, crouch: .08, neck: .18, head: -.18, thrust: .07, vmax: 13, kneel: .16, flapHz: 18 };
    const root = new THREE.Group(), body = pivot(root, 0, G.y0, 0);
    ball(body, .5, C.body, 0, 0, 0, 2).scale.set(1, .9, 1.08);
    ball(body, .4, C.breast, 0, -.05, .25, 2).scale.set(.94, .95, .85);
    ball(body, .28, C.body, 0, .2, .3, 1).scale.set(1.05, .8, .9);
    // a short thick neck, the head forward under the helm
    const neck = pivot(body, 0, .24, .36); neck.rotation.x = G.neck;
    tcyl(neck, .15, .24, .4, C.body, 0, .2, 0, 9);
    const head = pivot(neck, 0, .42, 0); head.rotation.x = G.head;
    ball(head, .18, C.body, 0, .01, .03, 1).scale.set(.92, 1, 1.08);
    const beak = cone(head, .065, .2, C.beak, 0, -.04, .25, 6); beak.rotation.x = HP;
    const beakLo = cone(head, .045, .12, '#c89a20', 0, -.08, .22, 5); beakLo.rotation.x = HP + .2;
    for (const sx of [-1, 1]) { const w = ball(head, .055, C.comb, sx * .035, -.16, .14, 0); w.scale.set(.6, 1.35, .8); }
    // the Corinthian helm: a bronze dome with flaring cheek guards, a nose guard, eye slots and a red transverse crest
    const hel = pivot(head, 0, 0, 0);
    ball(hel, .21, BRZ, 0, .05, -.01, 1).scale.set(1, .92, 1.12);
    for (const sx of [-1, 1]) {
      const ch = box(hel, .04, .2, .2, BRZ, sx * .16, -.06, .09); ch.rotation.set(-.15, sx * .3, sx * .12);
      box(hel, .06, .03, .07, '#140c0a', sx * .085, .05, .19, { noShadow: true }).rotation.y = sx * .35; // the eye slot
      ball(hel, .022, '#f0a020', sx * .085, .045, .2, 0, { noShadow: true });
    }
    box(hel, .045, .12, .045, BRZ, 0, -.0, .225);
    box(hel, .36, .025, .05, GOLD, 0, .12, .15, { noShadow: true }).rotation.x = -.35; // the gilt brow
    box(hel, .05, .06, .34, BRZ, 0, .25, -.01); // the crest holder
    const crest = pivot(hel, 0, .27, -.02), crestP = crestArc(crest, 9, .5, .3, C.red, .04, .07, .16);
    // folded wings, a hen's short upright tail with a bronze band
    const wings = [];
    for (const sx of [-1, 1]) {
      const w = pivot(body, sx * .42, .1, .12); w.rotation.order = 'ZYX';
      ball(w, .42, C.wing, sx * .02, -.06, -.26, 1).scale.set(.18, .52, .9);
      ball(w, .32, C.wingBar, sx * .04, -.16, -.4, 1).scale.set(.13, .3, .82);
      wings.push({ w, sx });
    }
    const tailP = pivot(body, 0, .2, -.46), tail = [];
    for (let i = 0; i < 5; i++) { const u = i / 4 - .5, f = pivot(tailP, u * .22, 0, 0); f.rotation.set(-1.25 + Math.abs(u) * .2, u * .9, 0, 'YXZ'); ball(f, .3, C.tail, 0, 0, -.22, 1).scale.set(.08, .14, 1); const tip = pivot(f, 0, 0, -.45); tip.rotation.x = .9; tail.push({ f, tip, u }); }
    tcyl(tailP, .1, .12, .06, BRZ, 0, .02, -.05, 8).rotation.x = -1.1;
    // the saddle: a red cloth, a leather seat with a bronze pommel, and two streamers flying off the cantle
    const sd = pivot(body, 0, 0, 0);
    ball(sd, .44, C.red, 0, .32, -.06, 1).scale.set(.95, .28, .78);
    box(sd, .32, .1, .4, C.lea, 0, .44, -.12); box(sd, .28, .14, .06, C.lea, 0, .52, .06).rotation.x = -.35; ball(sd, .04, BRZ, 0, .6, .09, 0, { noShadow: true });
    const streamers = [];
    for (const sx of [-1, 1]) { const s0 = pivot(sd, sx * .12, .46, -.32); const s1 = pivot(s0, 0, 0, -.28); box(s0, .08, .015, .3, C.red, 0, 0, -.14); box(s1, .07, .015, .3, C.red, 0, 0, -.14); streamers.push({ s0, s1, sx }); }
    // the aspis on her left flank (a bronze-rimmed red face, a bronze lambda), the dory slung on her right
    const as = pivot(body, -.47, -.03, -.04); as.rotation.y = -HP;
    tcyl(as, .34, .34, .05, C.red, 0, 0, 0, 18).rotation.x = HP;
    ring(as, .34, .035, BRZ, 0, 0, 0).rotation.x = 0;
    for (const s of [-1, 1]) { const b = box(as, .04, .34, .02, BRZ, s * .07, -.02, .035); b.rotation.z = s * .38; }
    ball(as, .035, BRZ, 0, .14, .035, 0);
    const sp = pivot(body, .46, 0, 0);
    rod(sp, [.04, -.3, .55], [-.06, .75, -.95], .035, '#6a4a2c');
    spike(sp, .04, .2, BRZ, [-.06, .75, -.95], [-.06, 1.05, -1.5], 5); spike(sp, .03, .12, BRZ, [.04, -.3, .55], [.04, -1.05, 1.5], 4);
    box(sp, .03, .14, .03, C.lea, .02, .1, -.05);
    const saddle = pivot(body, 0, .5, -.12), seat = pivot(saddle, 0, -.9, 0);
    const legs = [-1, 1].map((sx) => birdLeg(body, sx, { hipX: .22, hipY: G.hipY, L1: G.L1, L2: G.L2, thighR: .17, legR: .065, toe: .22 }, { thigh: C.thigh, leg: C.leg }, { greave: BRZ }));
    const h = birdRig(root, body, { neck, head, beak: beakLo, wings, tail, tailP, legs, saddle, seat, G, tail0: 0 });
    dress(root, { [C.body]: TILE.feather(C.body), [C.breast]: TILE.feather(C.breast), [C.wing]: TILE.feather(C.wing), [C.wingBar]: TILE.feather(C.wingBar), [C.tail]: TILE.feather(C.tail),
      [C.thigh]: TILE.feather(C.thigh), [C.leg]: TILE.scale(C.leg), [BRZ]: TILE.sheet(BRZ), [C.red]: TILE.cloth(C.red, GOLD), [C.lea]: TILE.lea(C.lea) });
    h.tick = (dt, st) => {
      const t = h.t, sp2 = h.spd;
      for (const S of streamers) { S.s0.rotation.x = .2 + sp2 * .5 + Math.sin(t * 9 + S.sx) * (.1 + sp2 * .2); S.s1.rotation.x = Math.sin(t * 11 + S.sx + 1) * (.2 + sp2 * .3); S.s0.rotation.y = S.sx * .15; }
      crest.rotation.z = Math.sin(t * 7) * .03 * (1 + sp2 * 3);
      if (st.entry >= 0) { h.crowK = Math.max(h.crowK, Math.sin(clamp(st.entry, 0, 1) * PI) * .6); } // a salute: chest out, beak up
    };
    animateBird(h, 0, {});
    return h;
  },
  // ---------------------------------------------------------------- Apollo's Golden Rooster: tall, regal, golden
  apollo() {
    const C = { body: '#e0a42a', hackle: '#fff0a0', breast: '#c8701a', wing: '#d89a28', bar: '#f8e8c0', tail: '#f0c040', tail2: '#ff8a20', comb: '#ff3a1a', beak: '#ffe070', leg: '#f0c040', thigh: '#e0a42a', cloth: '#f4f0e6', lea: '#7a4a24', laurel: '#7aa83a' };
    const G = { y0: 1.42, L1: .45, L2: .72, hipY: -.32, footH: .06, f0: .9, fk: .26, fmax: 5.2, d0: .62, lift: .12, liftK: .25, bob: .025, roll: .05, lean: .04, crouch: .13, neck: .2, head: -.2, thrust: .05, vmax: 16, kneel: .12 };
    const root = new THREE.Group(), body = pivot(root, 0, G.y0, 0);
    ball(body, .55, C.body, 0, 0, 0, 2).scale.set(.85, .88, 1.22);
    ball(body, .46, C.breast, 0, -.1, .3, 2).scale.set(.86, .95, .9);
    ball(body, .3, C.hackle, 0, .2, .42, 1).scale.set(1.1, .9, .9);
    // the saddle: a white cloth with a gold meander, a lyre on it, a gilt pommel
    const sd = pivot(body, 0, 0, 0);
    ball(sd, .5, C.cloth, 0, .36, -.04, 1).scale.set(.86, .3, .78);
    box(sd, .34, .1, .46, C.lea, 0, .5, -.16); box(sd, .3, .14, .06, C.lea, 0, .58, .06).rotation.x = -.35; ball(sd, .045, GOLD, 0, .66, .09, 0, { noShadow: true });
    for (const sx of [-1, 1]) { const ly = pivot(sd, sx * .43, .22, -.04); ly.rotation.set(0, sx * HP, sx * -.3); for (const s of [-1, 1]) box(ly, .025, .17, .02, GOLD, s * .045, 0, 0, { noShadow: true }).rotation.z = s * -.25; box(ly, .14, .02, .02, GOLD, 0, .08, 0, { noShadow: true }); box(ly, .1, .02, .02, GOLD, 0, -.08, 0, { noShadow: true }); }
    const saddle = pivot(body, 0, .55, -.16), seat = pivot(saddle, 0, -.9, 0);
    // neck, a laurel wreath round its base; the head with its crown of a comb and a halo of rays behind it
    const neck = pivot(body, 0, .22, .52); neck.rotation.x = G.neck;
    tcyl(neck, .16, .3, .95, C.hackle, 0, .46, 0, 9);
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI2, f = cone(neck, .1, .52, i % 2 ? C.hackle : '#ffc840', Math.sin(a) * .25, .3, Math.cos(a) * .23 - .02, 5); f.rotation.set(PI + Math.cos(a) * .5, 0, -Math.sin(a) * .5); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI2, l = cone(neck, .04, .13, i % 2 ? C.laurel : '#a8c84a', Math.sin(a) * .3, .12, Math.cos(a) * .28, 4); l.rotation.set(Math.cos(a) * .9, 0, -Math.sin(a) * .9); }
    const head = pivot(neck, 0, .96, 0); head.rotation.x = G.head;
    ball(head, .2, C.hackle, 0, .02, .02, 1).scale.set(.85, 1, 1.1);
    ball(head, .11, '#e65a3a', 0, -.02, .12, 0).scale.set(1.3, 1, 1);
    const beak = cone(head, .07, .22, C.beak, 0, -.01, .28, 6); beak.rotation.x = HP;
    const beakLo = cone(head, .05, .14, '#e8c040', 0, -.05, .24, 5); beakLo.rotation.x = HP + .2;
    const comb = [];
    for (let i = 0; i < 7; i++) { const b = ball(head, .075 + (i > 0 && i < 4 ? .025 : 0), C.comb, 0, .2 + Math.sin(i / 6 * PI) * .09, .16 - i * .06, 0); b.scale.set(.42, 1.25, .75); comb.push(b); }
    for (const sx of [-1, 1]) { const w = ball(head, .065, C.comb, sx * .04, -.14, .15, 0); w.scale.set(.6, 1.4, .8); }
    for (const sx of [-1, 1]) { ball(head, .045, '#ffb020', sx * .13, .05, .1, 0, { noShadow: true }); ball(head, .022, '#140d0a', sx * .158, .055, .11, 0, { noShadow: true }); }
    const halo = pivot(head, 0, .14, -.22), haloR = [];
    ring(halo, .3, .022, GOLD, 0, 0, 0, glow()).rotation.x = 0;
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI2; haloR.push(spike(halo, .03, i % 2 ? .14 : .22, i % 2 ? '#ff9a2a' : '#ffd84a', [Math.sin(a) * .32, Math.cos(a) * .32, 0], [Math.sin(a), Math.cos(a), 0], 4, glow())); }
    // wings folded on the flanks
    const wings = [];
    for (const sx of [-1, 1]) {
      const w = pivot(body, sx * .42, .12, .18); w.rotation.order = 'ZYX';
      ball(w, .5, C.wing, sx * .02, -.08, -.32, 1).scale.set(.18, .55, .95);
      ball(w, .4, C.bar, sx * .04, -.18, -.5, 1).scale.set(.14, .35, .9);
      const tip = pivot(w, 0, -.05, -.7); ball(tip, .35, C.tail2, sx * .01, -.05, -.18, 1).scale.set(.12, .45, .9);
      wings.push({ w, tip, sx });
    }
    // the tail: a long fan of golden sickles arching up and back, their tips aglow
    const tailP = pivot(body, 0, .22, -.62), tail = [], tips = [];
    for (let i = 0; i < 9; i++) {
      const u = i / 8 - .5, f = pivot(tailP, u * .34, 0, 0); f.rotation.set(-.95 - Math.abs(u) * .2 + (i % 2) * .12, u * 1.25, 0, 'YXZ');
      const c = i % 2 ? C.tail : C.tail2;
      ball(f, .62, c, 0, 0, -.52, 1).scale.set(.07, .12, 1);
      const tip = pivot(f, 0, 0, -1.08); tip.rotation.x = .9;
      ball(tip, .55, c, 0, 0, -.38, 1).scale.set(.06, .1, .8);
      tips.push(ball(tip, .05, '#fff4c0', 0, 0, -.82, 0, glow()));
      tail.push({ f, tip, u });
    }
    const legs = [-1, 1].map((sx) => birdLeg(body, sx, { hipX: .26, hipY: G.hipY, L1: G.L1, L2: G.L2, thighR: .2, legR: .075, toe: .3 }, { thigh: C.thigh, leg: C.leg }));
    const h = birdRig(root, body, { neck, head, comb, beak: beakLo, wings, tail, tailP, legs, saddle, seat, G, halo, fan: 0, puff: 0 });
    dress(root, { [C.body]: TILE.feather(C.body), [C.hackle]: TILE.plume(C.hackle), [C.breast]: TILE.feather(C.breast), [C.wing]: TILE.feather(C.wing),
      [C.bar]: TILE.feather(C.bar), [C.tail]: TILE.plume(C.tail), [C.tail2]: TILE.plume(C.tail2), [C.leg]: TILE.scale(C.leg), [C.lea]: TILE.lea(C.lea), '#ffc840': TILE.plume('#ffc840'), [C.cloth]: TILE.cloth(C.cloth, GOLD) });
    // the display: now and then at rest it puffs its chest and fans its tail; a crow flashes the halo
    h.dispT = 4 + Math.random() * 6; h.disp = 0;
    h.tick = (dt, st) => {
      const t = h.t, moving = (st.mps || 0) > .2;
      if (!moving && !st.mounted) { h.dispT -= dt; if (h.dispT < 0) { h.disp = .001; h.dispT = 8 + Math.random() * 8; } }
      if (h.disp > 0) { h.disp += dt / 2.4; if (h.disp >= 1) h.disp = 0; }
      const D = h.disp > 0 ? Math.sin(h.disp * PI) : 0, E = st.entry >= 0 ? Math.sin(clamp(st.entry, 0, 1) * PI) : 0;
      h.puff = Math.max(D, h.crowK, E); h.fan = Math.max(D, E * .8);
      tailP.scale.set(1 + h.fan * .25, 1, 1);
      halo.rotation.z = t * .5; const hs = 1 + h.crowK * .35 + Math.sin(t * 3) * .04; halo.scale.setScalar(hs);
      for (const tp of tips) tp.scale.setScalar(1 + Math.sin(t * 5 + tp.position.z) * .25);
      for (const [i, c] of comb.entries()) c.rotation.z = Math.sin(t * 9 + i) * .04 * (h.spd + .2);
    };
    animateBird(h, 0, {});
    return h;
  },
  // ---------------------------------------------------------------- Cyclopean Giant Fowl: huge, round, shaggy, one-eyed
  cyclops() {
    const C = { body: '#6a5c4c', belly: '#a89478', dark: '#3e342c', head: '#7a6a58', leg: '#5a4c3e', thigh: '#5e5040', beak: '#3a3430', iron: '#4a4a52', lea: '#4e321e', wood: '#6a4a2c' };
    const G = { y0: 1.92, L1: .62, L2: .92, hipY: -.5, footH: .08, f0: .55, fk: .17, fmax: 3.2, d0: .64, lift: .2, liftK: .25, bob: .07, roll: .1, lean: .03, crouch: .18, neck: .55, head: -.45, thrust: .03, vmax: 13.5, kneel: .55, flapHz: 10 };
    const root = new THREE.Group(), body = pivot(root, 0, G.y0, 0);
    ball(body, .9, C.body, 0, 0, 0, 2).scale.set(1, .9, 1.12);
    ball(body, .7, C.belly, 0, -.24, .28, 2).scale.set(.95, .85, .95);
    ball(body, .55, C.dark, 0, .42, -.2, 1).scale.set(.95, .5, 1.2);
    // a thick neck leaning forward, an iron collar on it with a broken chain
    const neck = pivot(body, 0, .3, .68); neck.rotation.x = G.neck;
    tcyl(neck, .3, .44, .6, C.body, 0, .26, 0, 10);
    tcyl(neck, .4, .4, .12, C.iron, 0, .14, 0, 12);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI2; ball(neck, .035, '#8a8a92', Math.sin(a) * .4, .14, Math.cos(a) * .4, 0, { noShadow: true }); }
    for (let i = 0; i < 3; i++) { const lk = new THREE.Mesh(new THREE.TorusGeometry(.06, .02, 4, 8), mat(C.iron)); lk.position.set(0, .02 - i * .1, .42 + i * .015); lk.rotation.y = i % 2 ? HP : 0; lk.castShadow = true; neck.add(lk); }
    const head = pivot(neck, 0, .62, 0); head.rotation.x = G.head;
    ball(head, .42, C.head, 0, .05, .05, 2).scale.set(1, .92, 1.05);
    // the one eye: a white ball in the middle of the face, an amber iris, a heavy brow and a lid that blinks
    const eye = pivot(head, 0, .14, .36);
    ball(eye, .17, '#f4ecd8', 0, 0, 0, 1);
    const iris = pivot(eye, 0, 0, 0); ball(iris, .095, '#ffb020', 0, 0, .1, 1, { emissive: '#3a1a00' }).scale.z = .6; ball(iris, .045, '#140a06', 0, 0, .15, 0, { noShadow: true }).scale.set(.6, 1.2, .5); ball(iris, .02, '#ffffff', -.03, .04, .16, 0, { noShadow: true });
    const lid = pivot(eye, 0, 0, 0); const lidM = ball(lid, .182, C.head, 0, 0, 0, 1); lidM.scale.set(1.02, 1.02, 1.02);
    box(head, .5, .1, .18, C.dark, 0, .32, .3).rotation.x = -.35; // the brow
    for (const sx of [-1, 1]) { ball(head, .07, C.dark, sx * .22, .34, .18, 0); }
    // a great hooked beak, a single wattle, a crest of grey bony knobs
    const beak = cone(head, .16, .42, C.beak, 0, -.14, .48, 7); beak.rotation.x = HP + .45;
    const beakLo = cone(head, .1, .24, '#2a2420', 0, -.24, .4, 6); beakLo.rotation.x = HP + .7;
    ball(head, .12, '#a83a2a', 0, -.38, .28, 1).scale.set(.7, 1.4, .8);
    for (let i = 0; i < 5; i++) ball(head, .09 - i * .008, '#8a8478', 0, .42 - i * .03, .08 - i * .14, 0).scale.set(.8, 1.1, 1);
    // stubby wings, a short bristling tail
    const wings = [];
    for (const sx of [-1, 1]) { const w = pivot(body, sx * .82, .1, .2); w.rotation.order = 'ZYX'; ball(w, .4, C.dark, sx * .03, -.1, -.2, 1).scale.set(.2, .55, .9); wings.push({ w, sx }); }
    const tailP = pivot(body, 0, .3, -.95), tail = [];
    for (let i = 0; i < 6; i++) { const u = i / 5 - .5, f = pivot(tailP, u * .5, 0, 0); f.rotation.set(-.6 + Math.abs(u) * .3, u * 1.1, 0, 'YXZ'); ball(f, .35, C.dark, 0, 0, -.26, 1).scale.set(.12, .16, 1); const tip = pivot(f, 0, 0, -.5); tail.push({ f, tip, u }); }
    // the howdah: a wooden frame on a thick blanket, low rails, the forge hammer hung at its left side, a sack at its right
    const sd = pivot(body, 0, 0, 0);
    ball(sd, .74, '#7a3a24', 0, .58, -.05, 1).scale.set(.95, .22, .85);
    box(sd, .62, .1, .8, C.wood, 0, .76, -.1);
    for (const sx of [-1, 1]) { box(sd, .06, .2, .8, C.wood, sx * .3, .86, -.1); for (const z of [-.45, .25]) box(sd, .07, .3, .07, C.wood, sx * .3, .85, z); }
    box(sd, .62, .2, .06, C.wood, 0, .86, -.5); box(sd, .4, .22, .08, C.lea, 0, .88, .3).rotation.x = -.3;
    for (const sx of [-1, 1]) { rod(sd, [sx * .34, .74, .1], [sx * .86, -.2, .1], .06, C.lea); rod(sd, [sx * .34, .74, -.35], [sx * .84, -.2, -.4], .06, C.lea); }
    rod(sd, [-.3, .7, .55], [0, .25, .95], .07, C.lea); rod(sd, [.3, .7, .55], [0, .25, .95], .07, C.lea);
    const ham = pivot(sd, -.92, .1, -.15); ham.rotation.set(.2, 0, .25);
    rod(ham, [0, .45, 0], [0, -.45, 0], .07, C.wood); box(ham, .28, .2, .38, C.iron, 0, -.5, 0); box(ham, .3, .04, .4, '#8a8a92', 0, -.39, 0, { noShadow: true });
    const sack = ball(sd, .26, '#9a8460', .9, .05, -.25, 1); sack.scale.set(.7, 1, .9); tcyl(sd, .08, .1, .1, '#6a5a40', .95, .3, -.25, 6);
    const saddle = pivot(body, 0, .84, -.08), seat = pivot(saddle, 0, -.9, 0);
    const legs = [-1, 1].map((sx) => {
      const lg = birdLeg(body, sx, { hipX: .46, hipY: G.hipY, L1: G.L1, L2: G.L2, thighR: .34, legR: .15, toe: .42 }, { thigh: C.thigh, leg: C.leg, claw: '#1a1410', spur: '#8a8478' });
      tcyl(lg.knee, .2, .2, .12, C.iron, 0, -G.L2 * .78, 0, 10); for (let i = 0; i < 2; i++) { const lk = new THREE.Mesh(new THREE.TorusGeometry(.055, .018, 4, 8), mat(C.iron)); lk.position.set(sx * .2, -G.L2 * .82 - i * .09, 0); lk.rotation.y = i % 2 ? HP : 0; lg.knee.add(lk); }
      return lg;
    });
    const h = birdRig(root, body, { neck, head, beak: beakLo, wings, tail, tailP, legs, saddle, seat, G, eye: iris, lid, tail0: 0 });
    dress(root, { [C.body]: TILE.fur(C.body), [C.belly]: TILE.fur(C.belly), [C.dark]: TILE.fur(C.dark), [C.head]: TILE.fur(C.head), [C.thigh]: TILE.fur(C.thigh), [C.leg]: TILE.scale(C.leg),
      [C.beak]: TILE.grit(C.beak), [C.iron]: TILE.metal(C.iron), [C.lea]: TILE.lea(C.lea), [C.wood]: TILE.grit(C.wood), '#7a3a24': TILE.cloth('#7a3a24', '#c8913a'), '#8a8478': TILE.stone('#8a8478'), '#9a8460': TILE.grit('#9a8460') });
    // the eye looks about (and at what's ahead when moving), and blinks
    h.blinkT = 2; h.blink = 0; h.eyeX = 0; h.eyeY = 0;
    h.tick = (dt, st) => {
      h.blinkT -= dt; if (h.blinkT < 0) { h.blink = .001; h.blinkT = 2 + Math.random() * 4; }
      if (h.blink > 0) { h.blink += dt / .25; if (h.blink >= 1) h.blink = 0; }
      const b = h.blink > 0 ? Math.sin(h.blink * PI) : 0; lid.visible = b > .05; lid.scale.set(1, b, 1);
      const mv = (st.mps || 0) > .2, tx = mv ? (st.turn || 0) * .35 : Math.sin(h.t * .7) * .3, ty = mv ? -.05 : Math.sin(h.t * .43) * .15;
      h.eyeX += (tx - h.eyeX) * Math.min(1, dt * 4); h.eyeY += (ty - h.eyeY) * Math.min(1, dt * 4);
      iris.rotation.set(-h.eyeY, h.eyeX, 0);
      ham.rotation.z = .25 + Math.sin(h.cycle * PI2) * .08 * h.spd;
    };
    animateBird(h, 0, {});
    return h;
  },
};

// ====================================================================== the dragons
// Faces +z, root at the hanging hind claws. Built at a horse's scale inside h.model, drawn h.scale times as big; h.seat sits
// on the shoulders, just ahead of the wings. The wings are bones (shoulder, elbow, wrist with its clawed thumb, four
// two-jointed fingers) with membrane panels re-laid each frame between the bones, the flank and the base of the tail, so
// they can beat open and fold back flat along the body. Round 31 (Roy) built four colours; round 33 makes them three
// creatures of their own: the Young Aegean Drake (compact, two heads), the Storm of Olympus (broad wings, a crown of horns,
// lightning), the Primordial Chaos Dragon (the split-tailed void beast: four eyes, broken horns, floating shards).
const ARM = [.5, .6]; // upper arm, forearm
const FINGERS = [1.3, 1.2, 1.04, .84], F_OPEN = [.02, .44, .84, 1.24], F_FOLD = [.02, .1, .18, .26];
export const DRAGON_FORMS = {
  aegean: { scale: 1.42, girth: .9, heads: 2, neckK: .82, horns: 'swept', tail: 'spade', wingK: .92, greek: true,
    C: { body: '#2f7a3a', dark: '#1d4e26', belly: '#d8c880', wing: '#3f9a58', wing2: '#1f5a3a', horn: '#efe6cc', eye: '#ffd84a', fin: '#38b4d0', claw: '#2a2418', trim: BRZ, cloth: '#2a5a9a' } },
  storm: { scale: 1.75, girth: 1.04, heads: 1, neckK: 1.05, horns: 'crown', tail: 'fin', wingK: 1.38, storm: true,
    C: { body: '#3c4a6e', dark: '#1c2440', belly: '#b4c4dc', wing: '#46587e', wing2: '#1e2846', horn: '#e8eef8', eye: '#bff4ff', fin: '#4ad8ff', claw: '#e8eef8', glow: '#7ae8ff', trim: '#c8d0e0', cloth: '#1e2846' } },
  chaos: { scale: 1.95, girth: 1, heads: 1, neckK: 1, horns: 'chaos', tail: 'fork', wingK: 1.22, chaos: true,
    C: { body: '#2a2038', dark: '#120c1c', belly: '#4a3a62', wing: '#2a1c40', wing2: '#0a0612', horn: '#3a2e4e', eye: '#ff4ae8', fin: '#c040ff', claw: '#e8d8ff', glow: '#ff4ae8', glow2: '#5ae8ff', trim: '#8a4ac8', cloth: '#1a1024' } },
};
// round 33 (Roy: "make the dragons 35% smaller"): every dragon is drawn DRAGON_SIZE times its form's scale (h.scale is the
// product); their movementConfig (radius, halfLen, hover; camK toward 1) was shrunk with it, and vehicles.js scales the
// downwash and the ram's reach by h.scale. The seat (-.9 / SC) and the wingbeat's height already follow h.scale
export const DRAGON_SIZE = .65;
export const DRAGON_SCALE = 1.75 * DRAGON_SIZE; // (the Storm's: kept for old callers; each dragon's own is h.scale)
const _a = new THREE.Vector3(), _bm = new THREE.Matrix4();
const _m4 = new THREE.Matrix4(), _p4 = new THREE.Vector3(), _s4 = new THREE.Vector3(), _q4 = new THREE.Quaternion(), _q5 = new THREE.Quaternion(), _e4 = new THREE.Euler();
// many small parts as one mesh (one draw call): {k: 'box' | 'scute' (a low four-sided pyramid, a raised scale), p, s,
// n: the part's up (a surface normal), tilt: then leaned about its own x (negative: its tip back along -z)}
const PARTG = {};
const partGeo = (k) => (PARTG[k] ||= k === 'scute' ? new THREE.ConeGeometry(1, 1, 4) : k === 'shard' ? new THREE.OctahedronGeometry(1, 0) : new THREE.BoxGeometry(1, 1, 1));
function merged(parent, color, parts, opts) {
  if (!parts.length) return null;
  const pos = [], nor = [], uv = [], idx = []; let base = 0;
  for (const q of parts) {
    const g = partGeo(q.k || 'box').clone();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (q.n) { _q4.setFromUnitVectors(_Yv, _dv.set(q.n[0], q.n[1], q.n[2]).normalize()); if (q.tilt) _q4.multiply(_q5.setFromAxisAngle(_Xv, q.tilt)); }
    else _q4.setFromEuler(_e4.set(...(q.r || [0, 0, 0])));
    if (q.k === 'scute') g.translate(0, .5, 0); // (its base on the surface)
    g.applyMatrix4(_m4.compose(_p4.set(q.p[0], q.p[1], q.p[2]), _q4, _s4.set(q.s[0], q.s[1], q.s[2])));
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); }
    for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    base += P.count; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat(color, opts || {})); m.castShadow = !(opts && opts.basic); parent.add(m); return m;
}
// a flat web (a frill, a fin, a tail blade): a fan from `c` round the points, its colour from cc at the root to ce at the rim
let FANM = null;
function fan(parent, c, pts, cc, ce, closed = false) {
  FANM ||= new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, gradientMap: toonRamp() });
  const pos = [...c], col = [], C0 = new THREE.Color(cc), C1 = new THREE.Color(ce), idx = [];
  col.push(C0.r, C0.g, C0.b);
  for (const p of pts) { pos.push(...p); col.push(C1.r, C1.g, C1.b); }
  for (let i = 1; i < pts.length; i++) idx.push(0, i, i + 1);
  if (closed) idx.push(0, pts.length, 1);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, FANM); m.castShadow = true; m.userData.noOutline = true; m.userData.fx = true; parent.add(m); return m;
}
// a point on the trunk's ellipsoid (radii rx, ry, rz about (0, y0, 0)) at angle a round from the top and z along, and its normal
function onTrunk(rx, ry, rz, y0, a, z, lift = 0) {
  const k = Math.sqrt(Math.max(.02, 1 - (z / rz) ** 2)), x = Math.sin(a) * rx * k, y = Math.cos(a) * ry * k;
  const n = [x / (rx * rx), y / (ry * ry), z / (rz * rz)], l = Math.hypot(...n);
  return { p: [x + n[0] / l * lift, y0 + y + n[1] / l * lift, z + n[2] / l * lift], n: [n[0] / l, n[1] / l, n[2] / l] };
}
// a lightning arc: n thin glowing rods between two points of the parent's frame, re-jagged each strike
function makeArc(parent, n, color) {
  const segs = []; for (let i = 0; i < n; i++) { const s = box(parent, .025, .025, 1, color, 0, 0, 0, { basic: true, noShadow: true }); s.visible = false; segs.push(s); }
  const pts = Array.from({ length: n + 1 }, () => new THREE.Vector3()), A = new THREE.Vector3(), B = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3();
  return {
    segs, show(on) { for (const s of segs) s.visible = on; },
    set(a, b, jit, w = .025) {
      A.fromArray(a); B.fromArray(b);
      for (let i = 0; i <= n; i++) { pts[i].lerpVectors(A, B, i / n); if (i && i < n) pts[i].add(q.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(jit)); }
      for (let i = 0; i < n; i++) { d.subVectors(pts[i + 1], pts[i]); const l = d.length() || 1e-3; const s = segs[i]; s.position.lerpVectors(pts[i], pts[i + 1], .5); s.quaternion.setFromUnitVectors(_Zv, d.multiplyScalar(1 / l)); s.scale.set(w, w, l); }
    },
  };
}

// ---------------------------------------------------------------- the head
function makeHead(parent, C, Fm, side) {
  const head = pivot(parent, 0, .04, 0), dk = hexMix(C.dark, '#000000', .2);
  const skull = ball(head, .17, C.body, 0, .02, 0, 1); skull.scale.set(.92, .82, 1.1);
  ball(head, .13, C.dark, 0, .085, -.04, 1).scale.set(.75, .5, 1.05); // the darker crown of the skull
  const snout = box(head, .19, .11, .3, C.body, 0, 0, .25); snout.rotation.x = .07;
  box(head, .1, .035, .27, C.dark, 0, .055, .24).rotation.x = .1; // the ridge of the nose
  box(head, .15, .03, .27, C.belly, 0, -.062, .24); // the upper lip's underside
  const eyes = [];
  for (const sx of [-1, 1]) {
    ball(head, .026, dk, sx * .055, .045, .385, 0, { noShadow: true }).scale.set(1, .7, 1); // nostril
    const br = box(head, .075, .045, .17, C.dark, sx * .085, .093, .07); br.rotation.set(-.12, sx * .3, sx * -.35); // brow ridge
    eyes.push(ball(head, .036, C.eye, sx * .1, .062, .12, 0, Fm.chaos || Fm.storm ? glow() : { emissive: C.eye, noShadow: true }));
    box(head, .008, .05, .022, '#140c0a', sx * .134, .063, .128, { noShadow: true }).rotation.y = sx * .5; // the slit pupil
    if (Fm.chaos) eyes.push(ball(head, .026, C.glow2, sx * .118, .02, .06, 0, glow())); // its second pair
    for (let i = 0; i < 4; i++) cone(head, .013, .05 - i * .004, '#f4ecd8', sx * .075, -.085, .36 - i * .065, 4, { noShadow: true }).rotation.x = PI;
    spike(head, .028, .13, C.horn, [sx * .12, -.03, -.03], [sx * .8, -.15, -.7], 4); // cheek spike
    box(head, .02, .06, .14, C.dark, sx * .1, -.02, .26).rotation.y = sx * .08; // the lip line
  }
  const jaw = pivot(head, 0, -.06, .02);
  box(jaw, .16, .05, .31, C.dark, 0, -.02, .19);
  box(jaw, .12, .025, .26, C.belly, 0, -.048, .18);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) cone(jaw, .012, .045, '#f4ecd8', sx * .06, .02, .3 - i * .07, 4, { noShadow: true });
  let frill = null; const tips = [];
  if (Fm.horns === 'swept') { // the drake: two swept horns and a pair of webbed ear fins, a bronze nose plate
    for (const sx of [-1, 1]) {
      horn(head, .042, .3, C.horn, [sx * .075, .1, -.06], [[sx * .3, .5, -1], [sx * .2, .75, -1]]);
      spike(head, .022, .13, C.horn, [sx * .11, .06, -.05], [sx * .7, .4, -.8], 4);
      fan(head, [sx * .12, .02, -.02], [[sx * .16, .1, -.06], [sx * .3, .07, -.18], [sx * .22, .02, -.14], [sx * .27, -.03, -.22], [sx * .14, -.04, -.1]], C.dark, C.fin);
    }
    if (Fm.greek) { box(head, .2, .03, .2, C.trim, 0, .08, .25).rotation.x = .08; for (const sx of [-1, 1]) box(head, .02, .07, .16, C.trim, sx * .1, .035, .25, { noShadow: true }); ball(head, .025, GOLD, 0, .1, .17, 0, { noShadow: true }); }
  } else if (Fm.horns === 'crown') { // the storm: a crown of seven horns webbed into a frill that flares, the tips aglow
    frill = pivot(head, 0, .05, -.1);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const f = -1.4 + i * 2.8 / (n - 1), d = [Math.sin(f), Math.cos(f) * .95 + .1, -.6], len = .32 - Math.abs(f) * .05;
      const at = [Math.sin(f) * .1, Math.cos(f) * .07, 0]; spike(frill, .03, len, C.horn, at, d, 5);
      _dv.set(...d).normalize(); const tp = [at[0] + _dv.x * len, at[1] + _dv.y * len, at[2] + _dv.z * len]; tips.push(tp);
      ball(frill, .022, C.glow, tp[0], tp[1], tp[2], 0, glow());
    }
    const rim = [];
    tips.forEach((t, i) => { rim.push(t); if (i < n - 1) { const u = tips[i + 1]; rim.push([(t[0] + u[0]) * .36, (t[1] + u[1]) * .36, (t[2] + u[2]) * .4 - .02]); } });
    fan(frill, [0, -.01, -.02], rim, C.dark, C.fin);
  } else if (Fm.horns === 'chaos') { // the void beast: long broken horns swept back, crooked lesser horns, spines down the jaw
    for (const sx of [-1, 1]) {
      spike(head, .05, .52, C.horn, [sx * .07, .1, -.07], [sx * .22, .38, -1], 6);
      horn(head, .035, .32, C.horn, [sx * .11, .03, -.05], [[sx * .7, .2, -.6], [sx * .4, -.5, -.8]]);
      spike(head, .022, .16, C.horn, [sx * .05, .14, .05], [sx * .5 * (sx > 0 ? 1.4 : .6), 1, -.2], 4);
      for (let i = 0; i < 3; i++) spike(jaw, .014, .07, C.horn, [sx * .08, -.03, .12 - i * .07], [sx * .7, -.4, -.6], 4);
      box(head, .012, .012, .2, C.glow, sx * .06, .095, .03, glow()).rotation.y = sx * .2; // a crack of light over the brow
    }
    // a broken halo of shards floating over the skull
    frill = pivot(head, 0, .26, -.18);
    merged(frill, C.horn, Array.from({ length: 9 }, (_, i) => { const a = i / 9 * PI2; return { k: 'shard', p: [Math.sin(a) * .24, Math.cos(a) * .24, 0], s: [.035, .07 + (i % 3) * .02, .035], r: [0, 0, -a] }; }));
    merged(frill, C.glow, Array.from({ length: 9 }, (_, i) => { const a = (i + .5) / 9 * PI2; return { k: 'shard', p: [Math.sin(a) * .24, Math.cos(a) * .24, 0], s: [.015, .03, .015], r: [0, 0, -a] }; }), glow());
  }
  return { head, jaw, frill, side, tips, eyes };
}

// ---------------------------------------------------------------- the dragon
export function makeDragon(variant = 'aegean') {
  const Fm = DRAGON_FORMS[variant] || DRAGON_FORMS.aegean, C = Fm.C, gth = Fm.girth, SC = Fm.scale * DRAGON_SIZE, root = new THREE.Group();
  const model = pivot(root, 0, 0, 0); model.scale.setScalar(SC);
  const body = pivot(model, 0, .8, 0), plateC = C.dark, scuteC = hexMix(C.belly, C.dark, .3);
  const RX = .3 * gth, RY = .3 * (1 + (gth - 1) * .6), RZ = .65; // the trunk's ellipsoid
  // the trunk: chest, shoulders and haunches; the pale belly underneath, the darker back on top
  ball(body, .5, C.body, 0, 0, 0, 2).scale.set(RX * 2, RY * 2, 1.3);
  ball(body, .34, C.body, 0, .04, .42, 1).scale.set(.85 * gth, .85, .9);
  ball(body, .3, C.body, 0, 0, -.45, 1).scale.set(.92 * gth, .9, 1);
  ball(body, .45, C.belly, 0, -.11, .02, 1).scale.set(.56 * gth, .45, 1.32);
  ball(body, .44, C.dark, 0, .2 * RY / .3, -.04, 1).scale.set(.36 * gth, .26, 1.22);
  // the belly's scutes, crosswise plates from the chest to the vent
  const scutes = [];
  for (let z = .46; z > -.56; z -= .1) { const k = Math.sqrt(Math.max(.05, 1 - (z / .6) ** 2)); scutes.push({ p: [0, -.11 - .2 * k - .004, z], s: [.44 * gth * k, .026, .085], r: [z * .5, 0, 0] }); }
  merged(body, scuteC, scutes);
  // the lateral line of small dark scales; the storm's raised plates along the back
  const plates = [];
  for (const a of [-1.6, 1.6]) for (let z = .4; z > -.5; z -= .11) { const T = onTrunk(RX, RY, RZ, 0, a, z, -.005); plates.push({ k: 'scute', p: T.p, n: T.n, tilt: -1.2, s: [.04, .04, .06] }); }
  if (Fm.storm) for (const a of [-.75, .75]) for (let z = -.02; z > -.58; z -= .12) { const T = onTrunk(RX, RY, RZ, 0, a, z, -.01); plates.push({ k: 'scute', p: T.p, n: T.n, tilt: -1.1, s: [.07, .07, .1] }); }
  merged(body, plateC, plates);
  // the spines down the back, two-toned (behind the saddle; the neck and tail carry their own); the storm's tipped with light
  const spineGlow = [];
  for (let i = 0; i < 7; i++) {
    const z = .05 - i * .1, k = Math.sqrt(Math.max(.05, 1 - (z / RZ) ** 2)), y = RY * k + .01, ht = (.13 - Math.abs(i - 3) * .012) * (Fm.chaos ? 1.3 : 1);
    spike(body, .05, ht * .45, C.dark, [0, y - .02, z], [0, .55, -1], 4);
    spike(body, .032, ht, Fm.chaos && i % 2 ? C.glow : C.horn, [0, y + .01, z - .02], [0, .55, -1], 4, Fm.chaos && i % 2 ? glow() : undefined);
    if (Fm.storm) { _dv.set(0, .55, -1).normalize(); spineGlow.push(ball(body, .018, C.glow, 0, y + .01 + _dv.y * ht, z - .02 + _dv.z * ht, 0, glow())); }
  }
  // the chaos dragon's body is cracked with light
  if (Fm.chaos) for (const [a, z, l, r] of [[1.1, .2, .26, .5], [-1.2, .05, .3, -.4], [1.5, -.2, .22, .8], [-1.6, -.32, .24, -.6], [.6, -.4, .2, .3], [-.5, .32, .18, -.3]]) {
    const T = onTrunk(RX, RY, RZ, 0, a, z, .006); const cr = box(body, .016, .016, l, C.glow, T.p[0], T.p[1], T.p[2], glow()); cr.quaternion.setFromUnitVectors(_Yv, _dv.set(...T.n)); cr.rotateX(HP); cr.rotateZ(r);
  }
  // the saddle on the shoulders, with a horn to hold; the drake's cloth carries a meander
  const sd = ball(body, .26, '#5a3720', 0, .26 + (RY - .3), .3, 1); sd.scale.set(1.02 * gth, .3, 1.1);
  box(body, .05, .14, .05, C.trim || '#c8913a', 0, .36 + (RY - .3), .46).rotation.x = -.3;
  for (const sx of [-1, 1]) {
    box(body, .02, .34, .05, '#3e2617', sx * .26 * gth, .14, .32).rotation.z = sx * .22;
    const cl = box(body, .02, .2, .3, C.cloth, sx * .27 * gth, .2 + (RY - .3), .3); cl.rotation.z = sx * .35;
  }
  const saddle = pivot(body, 0, .34 + (RY - .3), .3), seat = pivot(saddle, 0, -.9 / SC, 0);
  // necks and heads (the drake has two)
  const heads = [];
  const nh = Fm.heads, nk = Fm.neckK;
  for (let hI = 0; hI < nh; hI++) {
    const side = nh > 1 ? (hI ? 1 : -1) : 0, segs = [], yaw = side * .42;
    ball(body, .22 * nk, C.body, side * .12, .1, .56, 1).scale.set(1, .95, 1.1); // the neck's root
    let np = pivot(body, side * .15, .12, .6); np.rotation.order = 'YXZ';
    for (let i = 0; i < 5; i++) {
      const r0 = (.185 - i * .016) * nk, r1 = r0 - .016 * nk;
      tcyl(np, r1, r0, .235, C.body, 0, .115, 0, 8);
      ball(np, r0 * .82, C.belly, 0, .115, r0 * .38, 0).scale.set(.8, 1.35, .5); // the throat's plates
      box(np, r0 * .7, .2, .03, C.dark, 0, .115, -r0 * .9); // the dark nape
      spike(np, .03 * nk, .1 - i * .008, Fm.chaos && i % 2 ? C.glow : C.horn, [0, .1, -r0 * .85], [0, .4, -1], 4, Fm.chaos && i % 2 ? glow() : undefined);
      if (Fm.greek && (i === 1 || i === 3)) { tcyl(np, r0 * 1.08, r0 * 1.1, .05, C.trim, 0, .06, 0, 10); for (let k = 0; k < 6; k++) { const a = k / 6 * PI2; ball(np, .012, GOLD, Math.sin(a) * r0 * 1.1, .06, Math.cos(a) * r0 * 1.1, 0, { noShadow: true }); } } // bronze rings
      if (Fm.horns === 'crown' && i > 1) fan(np, [0, .02, -r0 * .8], [[0, .03, -r0 - .12], [0, .14, -r0 - .1], [0, .2, -r0 * .8]], C.dark, C.fin); // a webbed crest down the neck
      segs.push(np); const n2 = pivot(np, 0, .225, 0); n2.rotation.x = -.12; np = n2;
    }
    const H = makeHead(np, C, Fm, side);
    heads.push({ ...H, segs, yaw, look: 0, lookT: 1 + hI * 1.7, lookTo: 0, ph: hI * 2.3, snap: 0, snapT: 4 + Math.random() * 6 });
    segs[0].rotation.y = yaw;
  }
  // the tail (the chaos dragon's splits in two at the end)
  const tail = [], forks = [];
  const tr = (i) => .2 * gth * (1 - i / 9.5) + .022;
  const tailSeg = (tp, r0, r1, i) => {
    tcyl(tp, r1, r0, .25, C.body, 0, 0, -.12, 7).rotation.x = -PI / 2;
    box(tp, r0 * 1.05, .02, .22, C.belly, 0, -r0 * .9, -.12);
    box(tp, r0 * .7, .02, .22, C.dark, 0, r0 * .93, -.12);
    const gl = Fm.chaos && i % 2;
    spike(tp, .028, .1 - i * .006, gl ? C.glow : C.horn, [0, r0 * .88, -.07], [0, .5, -1], 4, gl ? glow() : undefined);
  };
  let tp = pivot(body, 0, .02, -.62);
  const nMain = Fm.tail === 'fork' ? 6 : 9;
  for (let i = 0; i < nMain; i++) { tailSeg(tp, tr(i), tr(i + 1), i); tail.push(tp); tp = pivot(tp, 0, 0, -.24); }
  if (Fm.tail === 'spade') {
    fan(tp, [0, 0, -.12], [[0, 0, 0], [.1, 0, -.04], [.16, 0, -.14], [.05, 0, -.24], [0, 0, -.36], [-.05, 0, -.24], [-.16, 0, -.14], [-.1, 0, -.04]], C.dark, C.fin, true);
    spike(tp, .03, .1, C.horn, [0, .02, -.08], [0, .4, -1], 4);
    if (Fm.greek) tcyl(tail[6], tr(6) * 1.15, tr(6) * 1.15, .05, C.trim, 0, 0, -.1, 8).rotation.x = HP;
  } else if (Fm.tail === 'fin') {
    fan(tp, [0, 0, -.06], [[0, .02, .05], [0, .2, -.02], [0, .26, -.2], [0, .08, -.2], [0, .02, -.38], [0, -.06, -.2], [0, -.18, -.16], [0, -.12, -.02], [0, -.02, .05]], C.dark, C.fin);
    for (let i = 5; i < 9; i++) { const s = tail[i], r = tr(i); fan(s, [0, r * .8, -.12], [[0, r * .8, 0], [0, r + .1 + (i - 5) * .015, -.08], [0, r * .8, -.24]], C.dark, C.fin); }
  } else if (Fm.tail === 'fork') {
    for (const s of [-1, 1]) {
      const chain = []; let fp = pivot(tp, s * .025, 0, .02); fp.rotation.y = s * .32;
      for (let i = 0; i < 4; i++) { const r0 = tr(6 + i) * .78, r1 = tr(7 + i) * .78; tailSeg(fp, r0, r1, 6 + i); chain.push(fp); fp = pivot(fp, 0, 0, -.24); }
      fan(fp, [0, 0, -.1], [[0, 0, .02], [s * .1, 0, -.06], [s * .07, 0, -.16], [s * .02, 0, -.32], [-s * .04, 0, -.16], [-s * .05, 0, -.02]], C.dark, C.fin, true);
      spike(fp, .022, .14, C.glow, [s * .07, 0, -.06], [s * 1, 0, .2], 4, glow()); // the barb, aglow
      forks.push({ chain, s, base: chain[0] });
    }
  }
  // legs: the front pair small and tucked, the hind pair hanging with their claws
  const legs = [];
  for (const [sx, front] of [[-1, 1], [1, 1], [-1, 0], [1, 0]]) {
    const hip = pivot(body, sx * (front ? .2 : .22) * gth, front ? -.12 : -.1, front ? .42 : -.42);
    if (!front) { ball(hip, .17 * gth, C.body, 0, -.08, 0, 1).scale.set(.85, 1.35, 1.15); merged(hip, plateC, [-.02, -.12].map((y) => ({ k: 'scute', p: [sx * .14 * gth, y, -.02], n: [sx, .2, -.3], tilt: -1.1, s: [.05, .05, .07] }))); }
    else ball(hip, .09 * gth, C.body, 0, -.03, 0, 1);
    const L1 = front ? .22 : .3, L2 = front ? .2 : .3;
    tcyl(hip, front ? .045 : .07, front ? .06 : .09, L1, C.body, 0, -L1 / 2, 0, 6);
    const knee = pivot(hip, 0, -L1, 0);
    ball(knee, front ? .045 : .065, C.dark, 0, 0, 0, 0);
    tcyl(knee, front ? .035 : .05, front ? .045 : .065, L2, C.body, 0, -L2 / 2, 0, 6);
    box(knee, front ? .05 : .07, L2 * .7, .02, C.belly, 0, -L2 / 2, front ? .038 : .055); // the scaled front of the shin
    const foot = pivot(knee, 0, -L2, 0);
    box(foot, front ? .08 : .11, .04, front ? .08 : .12, C.dark, 0, -.01, .03);
    for (const a of [-.4, 0, .4]) { const c = cone(foot, front ? .018 : .024, front ? .09 : .13, C.claw || C.horn, Math.sin(a) * .045, -.02, .09, 4); c.rotation.set(PI / 2 + .55, a, 0, 'YXZ'); }
    if (!front) spike(foot, .016, .07, C.claw || C.horn, [0, 0, -.03], [0, -.5, -1], 4); // the dew claw
    legs.push({ hip, knee, foot, sx, front });
  }
  // the wings (the storm's broad, the drake's small)
  const wings = [], WK = Fm.wingK || 1, arm = ARM.map((x) => x * WK), fingers = FINGERS.map((x) => x * WK);
  for (const sx of [-1, 1]) {
    const sh = pivot(body, sx * .24 * gth, .24 + (RY - .3), .36); sh.rotation.order = 'YXZ';
    const bone = (p, len, r0, r1, col = C.dark) => { const b = tcyl(p, r1, r0, len, col, sx * len / 2, 0, 0, 6); b.rotation.z = sx * -PI / 2; return b; };
    bone(sh, arm[0], .085, .055); ball(sh, .1, C.body, 0, 0, 0, 1);
    box(sh, arm[0] * .72, .03, .05, C.body, sx * arm[0] * .45, .04, .02); // the muscle along the upper arm
    const el = pivot(sh, sx * arm[0], 0, 0); el.rotation.order = 'YXZ'; ball(el, .065, C.dark, 0, 0, 0, 0);
    spike(el, .03, .13, C.horn, [0, .02, -.03], [sx * .2, .3, -1], 4); // the elbow spur
    bone(el, arm[1], .055, .038);
    const wr = pivot(el, sx * arm[1], 0, 0); ball(wr, .055, C.dark, 0, 0, 0, 0);
    // the thumb: a short digit forward off the wrist ending in a hooked claw
    horn(wr, .028, .1, C.dark, [0, .01, .02], [[sx * .3, .4, 1]]);
    horn(wr, .025, .16, C.claw || C.horn, [sx * .03, .05, .1], [[sx * .2, .3, 1], [sx * .1, -.6, 1], [0, -1, .2]]);
    const fing = fingers.map((len) => {
      const f = pivot(wr, 0, 0, 0); f.rotation.order = 'YXZ';
      bone(f, len * .55, .035, .022);
      const k = pivot(f, sx * len * .55, 0, 0); k.rotation.order = 'YXZ'; ball(k, .026, C.dark, 0, 0, 0, 0);
      bone(k, len * .45, .022, .01);
      const tip = pivot(k, sx * len * .45, 0, 0);
      return { f, k, tip, len };
    });
    wings.push(makeMembrane(body, C, sx, gth, { sh, el, wr, fing }));
  }
  const h = { root, model, body, heads, neck: heads[0].segs, head: heads[0].head, jaw: heads[0].jaw, tail, forks, legs, wings, saddle, seat, kind: 'dragon', species: 'dragon', variant, scale: SC, form: Fm,
    t: Math.random() * 10, tw: 0, cycle: 0, spd: 0, strike: 0, boostK: 0, wt: Math.random() * PI2, fold: 0, big: -1, flap: 0, roar: 0, bank: 0, pitch: 0, bob: 0 };
  // the storm's lightning: arcs between the crown's horns, along each wing's leading edge, and down the back
  if (Fm.storm) {
    h.arcs = { crown: makeArc(heads[0].frill, 5, C.glow), wings: wings.map(() => makeArc(body, 7, C.glow)), back: makeArc(body, 6, '#e8fbff'), spine: spineGlow };
    h.arcT = .5; h.arcOn = 0;
  }
  // the chaos dragon's shards: black stone floating round it, a glowing seam in each
  if (Fm.chaos) {
    h.shards = [];
    for (let i = 0; i < 7; i++) {
      const s = pivot(body, 0, 0, 0), m = new THREE.Mesh(partGeo('shard'), mat(C.horn)); m.scale.set(.06, .12 + (i % 3) * .04, .06); m.castShadow = true; s.add(m);
      const g = new THREE.Mesh(partGeo('shard'), mat(C.glow, glow())); g.scale.set(.025, .07 + (i % 3) * .02, .025); g.position.z = .03; s.add(g);
      h.shards.push({ s, m, a: i / 7 * PI2, r: .62 + (i % 2) * .12, y: .1 + (i % 3) * .14, sp: .5 + (i % 3) * .15 });
    }
  }
  const map = { [C.body]: TILE.scale(C.body), [C.belly]: TILE.grit(C.belly), [C.dark]: TILE.scale(C.dark), [C.horn]: TILE.grit(C.horn), [scuteC]: TILE.grit(scuteC),
    '#5a3720': TILE.lea('#5a3720'), '#3e2617': TILE.lea('#3e2617'), [C.cloth]: TILE.cloth(C.cloth, C.trim || GOLD), ...(C.trim ? { [C.trim]: TILE.metal(C.trim) } : {}) };
  if (PXK.PXART) PXK.skin(root, map);
  addOutline(root, (m) => !m.castShadow || m.material.isMeshBasicMaterial || m.userData.noOutline);
  pxRig(root);
  // which face of each wing's membrane is its top: laid out flat and open once, the paler material goes on that face
  for (const w of h.wings) { w.sh.rotation.set(0, 0, 0); w.el.rotation.set(0, 0, 0); w.fing.forEach((F, j) => F.f.rotation.set(0, w.sx * F_OPEN[j], 0)); layMembrane(h, w); w.orient(); }
  h.tick = DRAGON_TICK[variant];
  animateDragon(h, 0, {});
  return h;
}
// each dragon's own effects, after its pose
const DRAGON_TICK = {
  aegean: null,
  // lightning: a burst every second or two (quicker in the dive and on a roar), re-jagged a few times while it lasts
  storm(dt, st) {
    const h = this, A = h.arcs; if (!A) return;
    h.arcT -= dt * (st.boost || h.roar > 0 ? 3 : 1);
    if (h.arcT < 0) { h.arcOn = .18 + Math.random() * .2; h.arcT = .8 + Math.random() * 1.6; h.arcK = 0; h.zap = true; }
    const on = h.arcOn > 0; if (on) h.arcOn -= dt;
    if (on && (h.arcK -= dt) <= 0) {
      h.arcK = .05;
      const tips = h.heads[0].tips; if (tips.length > 3) A.crown.set(tips[Math.random() * 3 | 0], tips[4 + (Math.random() * 3 | 0)], .06, .018);
      h.wings.forEach((w, i) => { const Q = w.pts; if (h.fold < .6) A.wings[i].set([Q[6], Q[7], Q[8]], [Q[(4) * 3], Q[(4) * 3 + 1], Q[(4) * 3 + 2]], .12, .022); });
      A.back.set([0, .32, .2], [0, .25, -.6], .08, .02);
    }
    A.crown.show(on); A.back.show(on && Math.random() < .7); A.wings.forEach((a) => a.show(on && h.fold < .6));
    for (const s of A.spine) s.scale.setScalar(on ? 1.8 : 1 + Math.sin(h.t * 6 + s.position.z * 9) * .2);
  },
  // the shards orbit, bob and turn; the halo over the head turns the other way
  chaos(dt) {
    const h = this;
    for (const S of h.shards || []) { S.a += dt * S.sp * (1 + h.boostK); const r = S.r * (1 - h.fold * .3); S.s.position.set(Math.sin(S.a) * r, S.y + Math.sin(h.t * 1.3 + S.a * 2) * .05, Math.cos(S.a) * r * 1.3 - .05); S.m.rotation.set(h.t * .7 + S.a, h.t * 1.1, 0); }
    const fr = h.heads[0].frill; if (fr) { fr.rotation.z = -h.t * .4; fr.scale.setScalar(1 + Math.sin(h.t * 2) * .05 + Math.sin(clamp(h.roar, 0, 1) * PI) * .3); }
  },
};

// ---------------------------------------------------------------- the wing membranes
// anchors: 0 shoulder, 1 elbow, 2 wrist, then each finger's knuckle and tip, then the flank and the base of the tail (fixed
// on the body). Each panel is a polygon of anchors and scallops (a point on the trailing edge between two anchors, drawn in
// toward the wrist), laid as a fan from its middle; its own vertices, so each panel has its own shade.
function makeMembrane(body, C, sx, gth, W) {
  const nf = W.fing.length, K = (j) => 3 + j * 2, T = (j) => 4 + j * 2, FL = 3 + nf * 2, TB = FL + 1, nA = TB + 1;
  const sc = (a, b, n, depth) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / (n + 1); return [a, b, t, depth * (1 + (i % 2 ? -.18 : .12))]; });
  const panels = [[0, 2, 1]];
  for (let j = 0; j < nf - 1; j++) panels.push([2, K(j), T(j), ...sc(T(j), T(j + 1), 5, .26), T(j + 1), K(j + 1)]);
  panels.push([2, K(nf - 1), T(nf - 1), ...sc(T(nf - 1), TB, 7, .22), TB, FL, 1]);
  panels.push([0, 1, FL]);
  // vertices and colours (root dark, bones the panel's shade, the trailing edge paler and thinner-looking)
  const edgeTo = C.fin && /^#[0-4]/.test(C.wing) ? C.fin : '#fff4d8';
  let nv = 0; const idx = [], col = [], offs = [];
  panels.forEach((P, pi) => {
    offs.push(nv);
    const pc = pi % 2 ? hexMix(C.wing, C.wing2, .22) : C.wing, cc = new THREE.Color(hexMix(pc, C.wing2, .45)), cb = new THREE.Color(pc), ce = new THREE.Color(hexMix(pc, edgeTo, .2));
    col.push(cc.r, cc.g, cc.b);
    for (const q of P) { const c = Array.isArray(q) ? ce : q <= 1 || q >= FL ? cc : cb; col.push(c.r, c.g, c.b); }
    for (let i = 0; i < P.length; i++) idx.push(nv, nv + 1 + i, nv + 1 + (i + 1) % P.length);
    nv += P.length + 1;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const mk = (c, side) => new THREE.MeshToonMaterial({ color: c, vertexColors: true, side, gradientMap: toonRamp() });
  const front = new THREE.Mesh(geo, mk('#ffffff', THREE.FrontSide)), back = new THREE.Mesh(geo, mk('#8c8696', THREE.BackSide));
  for (const m of [front, back]) { m.frustumCulled = false; m.userData.noOutline = true; m.userData.fx = true; body.add(m); }
  front.castShadow = true;
  const w = { ...W, sx, memb: front, back, panels, offs, nA, FL, TB, pts: new Float32Array(nA * 3), fl: [sx * .2 * gth, .14, -.3], tb: [sx * .1, .06, -.95] };
  w.orient = () => { // the normal of the first finger panel's first triangle: if it faces down, swap the two faces' shades
    const A = geo.attributes.position.array, o = offs[1] * 3, v = (i) => new THREE.Vector3(A[o + i * 3], A[o + i * 3 + 1], A[o + i * 3 + 2]);
    const c = v(0), n = v(1).sub(c).cross(v(2).sub(c));
    if (n.y < 0) { front.material = mk('#8c8696', THREE.FrontSide); back.material = mk('#ffffff', THREE.BackSide); }
  };
  return w;
}
function layMembrane(h, w) {
  const B = h.body, P = w.memb.geometry.attributes.position, A = P.array, Q = w.pts;
  B.updateMatrixWorld(true); _bm.copy(B.matrixWorld).invert();
  const put = (i, o) => { _a.setFromMatrixPosition(o.matrixWorld).applyMatrix4(_bm); Q[i * 3] = _a.x; Q[i * 3 + 1] = _a.y; Q[i * 3 + 2] = _a.z; };
  put(0, w.sh); put(1, w.el); put(2, w.wr);
  w.fing.forEach((F, j) => { put(3 + j * 2, F.k); put(4 + j * 2, F.tip); });
  Q.set(w.fl, w.FL * 3); Q.set(w.tb, w.TB * 3);
  const wx = Q[6], wy = Q[7], wz = Q[8];
  w.panels.forEach((Pn, pi) => {
    let o = w.offs[pi] * 3 + 3, cx = 0, cy = 0, cz = 0;
    for (const q of Pn) {
      let x, y, z;
      if (Array.isArray(q)) {
        const [a, b, t, d] = q, s = Math.sin(t * PI) * d;
        x = lerp(Q[a * 3], Q[b * 3], t); y = lerp(Q[a * 3 + 1], Q[b * 3 + 1], t); z = lerp(Q[a * 3 + 2], Q[b * 3 + 2], t);
        x += (wx - x) * s; y += (wy - y) * s; z += (wz - z) * s;
      } else { x = Q[q * 3]; y = Q[q * 3 + 1]; z = Q[q * 3 + 2]; }
      A[o] = x; A[o + 1] = y; A[o + 2] = z; o += 3; cx += x; cy += y; cz += z;
    }
    const c = w.offs[pi] * 3, n = Pn.length; A[c] = cx / n; A[c + 1] = cy / n; A[c + 2] = cz / n;
  });
  P.needsUpdate = true; w.memb.geometry.computeVertexNormals(); w.memb.geometry.computeBoundingSphere();
}

// st: {mps, turn, fold (0 open .. 1 folded back), big (0..1 a great wingbeat under way, else <0), boost (the Shift dive:
// the tail lashes), mounted, roar (0..1), pose:'icon', entry (0..1 the summoning: it comes down out of the sky with a great beat)}
export function animateDragon(h, dt, st = {}) {
  h.t += dt;
  const mps = Math.max(0, st.mps || 0), k = 1 - Math.exp(-dt * 6), turn = st.turn || 0, Fm = h.form;
  h.spd += (clamp(mps / 18, 0, 1.6) - h.spd) * (1 - Math.exp(-dt * 3));
  h.fold += ((st.fold || 0) - h.fold) * (dt ? 1 - Math.exp(-dt * 9) : 1);
  h.boostK += ((st.boost ? 1 : 0) - h.boostK) * (dt ? 1 - Math.exp(-dt * 3) : 1);
  const F = h.fold, sp = Math.min(1, h.spd), icon = st.pose === 'icon', BK = h.boostK;
  // the wingbeat: slow and full at a hover, quicker in flight; the downstroke faster than the upstroke. The drake beats
  // quicker, the storm's broad wings slower and deeper
  const freq = (1.05 + sp * .55) * (Fm.wingK < 1 ? 1.25 : Fm.wingK > 1.3 ? .85 : 1);
  h.wt = (h.wt + dt * freq * PI2) % PI2;
  const ph = h.wt, down = Math.sin(ph) < 0;
  let lift = .22 + .72 * Math.sin(ph + .35 * Math.sin(ph)), sweep = .28 + sp * .1, elbow = -.48 + (down ? 0 : .36 * Math.sin(ph)), spread = down ? 1 : .78 + .22 * (1 - Math.sin(ph));
  let bend = -Math.cos(ph + .35 * Math.sin(ph)) * .2; // the fingers lag the arm: tips bent up on the downstroke, down on the upstroke
  const big = st.big != null && st.big >= 0;
  if (big) { // one great beat: the wings rise high and come down hard
    const u = st.big;
    lift = u < .35 ? lerp(lift, 1.3, smooth(u / .35)) : lerp(1.3, -.75, smooth((u - .35) / .65)); spread = 1; elbow = u < .35 ? -.2 : -.5; sweep = .12;
    bend = u < .35 ? -.25 : .32 * Math.sin(clamp((u - .35) / .65, 0, 1) * PI);
  }
  if (icon) { lift = .55; sweep = .3; elbow = -.45; spread = 1; bend = .05; }
  // folded: swept back flat along the flanks, the tips by the tail
  lift = lerp(lift, -.12, F); sweep = lerp(sweep, 1.22, F); elbow = lerp(elbow, .42, F); spread = lerp(spread, 0, F); bend *= 1 - F;
  const prevFlap = h.flap; h.flap = Math.sin(ph); h.strike = prevFlap >= .3 && h.flap < .3 && F < .5 && !big ? 1 : 0; // the downstroke's whump
  for (const w of h.wings) {
    w.sh.rotation.set(0, w.sx * sweep, w.sx * lift);
    w.el.rotation.set(0, w.sx * elbow, w.sx * lerp(-.18, 0, F) * (down ? .4 : 1));
    w.fing.forEach((Fg, j) => {
      Fg.f.rotation.set(0, w.sx * lerp(F_FOLD[j], F_OPEN[j], spread), w.sx * (lift > .5 ? -.08 : .05) * j * .3);
      Fg.k.rotation.set(0, w.sx * lerp(.06 + j * .02, .3, F), w.sx * bend * (.6 + j * .25));
    });
    layMembrane(h, w);
  }
  // the body rides the beats (up on the downstroke), leans into its speed and banks into turns
  h.bob = icon ? 0 : -Math.sin(ph - .6) * .045 * (1 - F) * (1 - sp * .4);
  h.model.position.y = h.bob * h.scale;
  h.bank += ((-turn) * (.25 + sp * .2) * (Fm.wingK < 1 ? 1.35 : 1) - h.bank) * k;
  h.pitch += ((sp * .1 + F * .14) - h.pitch) * k;
  h.body.rotation.set(h.pitch, Math.sin(h.tw * .5) * .04 * BK, h.bank);
  h.saddle.rotation.set(-h.pitch * .6, -h.body.rotation.y, -h.bank * .5);
  // the necks: an easy S at a hover, stretched out ahead in the dive; each head looks about on its own and keeps level
  h.roar = st.roar > 0 ? st.roar : Math.max(0, h.roar - dt * 2);
  const ext = Math.max(F, sp * .45);
  for (const N of h.heads) {
    N.lookT -= dt;
    if (N.lookT < 0) { N.lookT = 1.5 + Math.random() * 3.5; N.lookTo = (Math.random() - .5) * (st.mounted ? .5 : 1.2) + N.side * .35; }
    N.look += ((turn * .35 + (mps > 2 ? N.side * .1 : N.lookTo)) - N.look) * k * .5;
    const sway = Math.sin(h.t * 1.3 + N.ph) * .04, bob2 = N.side ? Math.sin(h.t * .9 + N.ph) * .07 : 0;
    N.segs.forEach((n, i) => {
      const rx = i === 0 ? lerp(.95, 1.38, ext) + bob2 : lerp(-.115, -.03, ext);
      n.rotation.set(rx + (i ? Math.sin(ph + i + N.ph) * .015 : 0), (i === 0 ? N.yaw * (1 - ext * .5) : 0) + N.look * .18 + sway * (i ? 1 : 0), 0);
    });
    let sum = 0; for (const n of N.segs) sum += n.rotation.x;
    N.head.rotation.set(-sum - h.pitch * .5 + Math.sin(h.t * .8 + N.ph) * .05, N.look * .3 - N.yaw * .75 * (1 - ext * .5), Math.sin(h.t * .6 + N.ph) * .04 * N.side);
    if (N.side && !st.mounted && !icon) { N.snapT -= dt; if (N.snapT < 0) { N.snap = .01; N.snapT = 3 + Math.random() * 6; } } // the drake's heads snap at the air now and then
    if (N.snap > 0) { N.snap += dt / .5; if (N.snap >= 1) N.snap = 0; }
    N.jaw.rotation.x = .05 + Math.sin(clamp(h.roar, 0, 1) * PI) * .55 + Math.max(0, Math.sin(h.t * .37 + N.ph * 2)) ** 8 * .12 + (N.snap > 0 ? Math.sin(N.snap * PI) * .35 : 0);
    if (N.frill && Fm.horns === 'crown') { const fl = 1 + Math.sin(clamp(h.roar, 0, 1) * PI) * .3 + Math.sin(h.t * 1.7) * .02; N.frill.scale.set(fl, fl, 1); N.frill.rotation.x = -.1 + (fl - 1) * .5; }
  }
  // the tail: a slow travelling wave; in the Shift dive it lashes from side to side in a big sinuous S
  h.tw += dt * lerp(1.1, 3.1, BK);
  const ta = lerp((.16 + .04 * Math.sin(h.t * .3)) * (1 - F * .8), .36, BK);
  const tailRot = (s, i) => s.rotation.set(-.06 + Math.sin(h.t * 1.6 - i * .55) * .05 * (1 - F) + (i ? .02 : -.1 * F) * (1 - BK), Math.sin(h.tw - i * .6) * ta * (.45 + i * (.1 - BK * .04)) - turn * .05, 0);
  h.tail.forEach(tailRot);
  for (const f of h.forks) {
    f.chain.forEach((s, j) => tailRot(s, h.tail.length + j));
    f.base.rotation.y += f.s * (.32 + Math.sin(h.t * 1.9) * .07 + BK * .1); // the two blades scissor a little
  }
  // legs: the hind ones hang and swing a little, both pairs tuck back in the dive and at speed (and reach down to land)
  const tuck = Math.max(F, sp * .7) * (st.entry >= 0 ? 1 - Math.sin(clamp(st.entry, 0, 1) * PI) : 1);
  for (const lg of h.legs) {
    const s = Math.sin(h.t * 1.2 + lg.sx) * .06;
    if (lg.front) { lg.hip.rotation.x = lerp(.5, 1.25, tuck) + s; lg.knee.rotation.x = lerp(-1.3, -1.9, tuck); lg.foot.rotation.x = .3; }
    else { lg.hip.rotation.x = lerp(.15, 1.15, tuck) + s; lg.knee.rotation.x = lerp(.5, .9, tuck); lg.foot.rotation.x = lerp(-.4, .6, tuck); }
  }
}
// (round 30 names kept for old callers)
export const makeRooster = () => BIRDS.apollo(MOUNTS.mount_apollo_rooster);
export const animateRooster = animateBird;
