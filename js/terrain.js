// The world: a mythic Aegean about 19 km across (roughly an hour's walk from edge to edge).
// Everything here is deterministic: the same seed always yields the same coasts, mountains, rivers and roads.
import { defineScenery, sceneryHeight, sceneryWater, sceneryIn, SCENERY } from './sceneryland.js'; // Roy 08.11: waterfalls and places to look at in the early areas
export { SCENERY };

// was 9600, 8200, 6970, 5576: the owner asked for a smaller world four times (-15%, -15%, -20%, and round 31 -10%, mostly
// for the mainland: the islands keep their size, see ISLE below); saves migrate by sv.wh (main.js)
export const HALF = 5018, SIZE = HALF * 2;
const N = 768, CELL = SIZE / N; // coarse signed-distance grid for coasts (25 units per cell)

// ------------------------------------------------------------------ noise
export function mulberry(seed) {
  let s = seed | 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const P = new Uint8Array(512);
{ const r = mulberry(1337); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const GX = [1, -1, 1, -1, 1.4, -1.4, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.4, -1.4];
function gr(h, x, y) { h &= 7; return GX[h] * x + GY[h] * y; }
export function perlin(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const aa = P[P[X] + Y], ab = P[P[X] + Y + 1], ba = P[P[X + 1] + Y], bb = P[P[X + 1] + Y + 1];
  const g1 = gr(aa, xf, yf), g2 = gr(ba, xf - 1, yf), g3 = gr(ab, xf, yf - 1), g4 = gr(bb, xf - 1, yf - 1);
  const x1 = g1 + u * (g2 - g1), x2 = g3 + u * (g4 - g3);
  return (x1 + v * (x2 - x1)) * .72;
}
export function fbm(x, y, oct = 4) { let a = .5, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += perlin(x * f + i * 17.3, y * f - i * 9.1) * a; n += a; a *= .5; f *= 2.03; } return s / n; }
function ridged(x, y) { let a = .55, f = 1, s = 0; for (let i = 0; i < 4; i++) { const r = 1 - Math.abs(perlin(x * f + 31.7 * i, y * f + 7.3 * i)); s += r * r * a; a *= .5; f *= 2.1; } return s / .97; }
export const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ geography (normalised -1..1 map units)
const W = (u) => u * HALF;
const MAINLAND = [
  [-.62, -.90], [-.52, -.93], [-.40, -.95], [-.25, -.955], [-.10, -.93], [.04, -.90], [.13, -.86], [.19, -.79], [.23, -.71], [.17, -.64],
  [.21, -.57], [.15, -.49], [.20, -.41], [.23, -.33], [.19, -.25], [.245, -.17], [.22, -.09], [.265, -.01], [.225, .055], [.16, .10],
  [.09, .065], [.03, .085], [-.05, .045], [-.115, .085], [-.095, .145], [-.035, .2], [-.06, .3], [-.11, .36], [-.09, .47], [-.17, .43],
  [-.22, .51], [-.285, .445], [-.34, .53], [-.405, .45], [-.465, .405], [-.525, .31], [-.505, .2], [-.565, .12], [-.49, .065],
  [-.37, .035], [-.25, .025], [-.155, .025], [-.215, -.03], [-.33, -.045], [-.45, -.025], [-.565, .0], [-.625, -.08], [-.6, -.18],
  [-.685, -.265], [-.655, -.36], [-.725, -.46], [-.68, -.56], [-.745, -.66], [-.705, -.765], [-.665, -.845],
];
const CRETE = [[-.31, .705], [-.19, .66], [-.05, .685], [.09, .64], [.23, .67], [.37, .64], [.47, .675], [.43, .745], [.31, .765], [.17, .80], [.02, .78], [-.12, .805], [-.26, .785], [-.335, .75]];
// blob islands: [u, v, radius, elongation, angle, seed]
const BLOBS = {
  naxos: [.48, .10, .065, 1.2, .5, 3], paros: [.39, .13, .04, 1.1, 1, 4], mykonos: [.50, -.05, .035, 1.3, .2, 5], delos: [.435, -.02, .018, 1.4, 1.2, 6],
  andros: [.40, -.22, .055, 1.8, -.7, 7], thera: [.55, .36, .06, 1, 0, 8], milos: [.28, .33, .045, 1.3, .4, 9], lesbos: [.62, -.55, .08, 1.3, .3, 10],
  chios: [.66, -.30, .06, 1.5, 1.4, 11], lemnos: [.50, -.70, .06, 1.2, .1, 12], rhodes: [.82, .48, .07, 1.7, .9, 13], kos: [.75, .24, .04, 1.6, .2, 14],
  samos: [.72, .02, .05, 1.5, .1, 15], kythira: [-.12, .57, .035, 1.4, 1.4, 16], corfu: [-.80, -.62, .06, 1.9, -1, 17], kefalonia: [-.745, -.10, .06, 1.4, .8, 18],
  ithaca: [-.795, -.215, .03, 1.6, 1.2, 19], zakynthos: [-.685, .225, .042, 1.2, .4, 20], hesperides: [-.92, -.40, .05, 1.1, .3, 21], gorgon: [.205, .50, .052, 1.25, .7, 22],
  ogygia: [-.58, .86, .03, 1.2, 0, 23], skyros: [.40, -.45, .04, 1.6, .5, 24], aegina: [.0, .13, .022, 1.2, 0, 25], ios: [.47, .26, .025, 1.4, .3, 26],
  karpathos: [.66, .60, .035, 2, 1.1, 27], thasos: [.30, -.86, .04, 1.1, 0, 28], skiathos: [.27, -.52, .022, 1.3, .4, 29],
  // BETA ONLINE starting island (Roy 05.11, starting-island-brief.md): Prote, the hidden green island new characters start on
  // (js/startisle.js has its numbers; the world map paints it as open sea). Far out in the north-east, ~900 m of sea all round
  prote: [.80, -.825, .0496, 1.35, .35, 31],
};
function blobPoly([u, v, r, e, a, seed]) {
  const R = mulberry(seed * 977), out = [], n = 22, ph = R() * 10;
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2, rr = r * (1 + .28 * Math.sin(t * 3 + ph) * R() + .12 * (R() - .5));
    let x = Math.cos(t) * rr * e, y = Math.sin(t) * rr;
    if (seed === 8 && Math.cos(t - 2.4) > .55) { x *= .55; y *= .55; } // Thera: a broken caldera ring
    out.push([u + x * Math.cos(a) - y * Math.sin(a), v + x * Math.sin(a) + y * Math.cos(a)]);
  }
  return out;
}

// mountains: centre line, half-width (map units), height (world units)
const RANGES = [
  { id: 'olympus', pts: [[-.22, -.80]], w: .11, h: 150 },
  { id: 'pindus', pts: [[-.50, -.86], [-.47, -.74], [-.43, -.62], [-.45, -.5], [-.40, -.38], [-.41, -.27], [-.37, -.16]], w: .075, h: 62 },
  { id: 'parnassus', pts: [[-.29, -.12]], w: .05, h: 66 },
  { id: 'taygetus', pts: [[-.31, .27], [-.285, .35], [-.29, .44]], w: .045, h: 50 },
  { id: 'arcadia', pts: [[-.34, .16]], w: .08, h: 30 },
  { id: 'ida', pts: [[.08, .72]], w: .05, h: 62 },
  { id: 'lefka', pts: [[-.20, .73]], w: .045, h: 48 },
  { id: 'thera', pts: [[.55, .36]], w: .03, h: 34, crater: true },
  { id: 'mosychlos', pts: [[.50, -.70]], w: .032, h: 40, crater: true },
  { id: 'othrys', pts: [[-.06, -.42], [.05, -.46]], w: .05, h: 42 },
  { id: 'lesbos', pts: [[.62, -.55]], w: .04, h: 34 },
  { id: 'gorgon', pts: [[.20, .495]], w: .03, h: 26 },
  { id: 'rhodes', pts: [[.82, .48]], w: .035, h: 30 },
];
const PLAINS = [[-.12, -.55, .15], [-.05, -.20, .07], [.02, -.06, .05], [-.42, .22, .05]];
const LAKES = [
  { id: 'pamvotis', u: -.58, v: -.55, r: .035 }, { id: 'copais', u: -.08, v: -.17, r: .042 }, { id: 'stymphalia', u: -.24, v: .16, r: .022 },
  { id: 'prespa', u: -.60, v: -.80, r: .04 }, { id: 'tarn', u: -.31, v: -.70, r: .013 }, { id: 'lerna', u: -.165, v: .24, r: .014 },
  { id: 'trichonida', u: -.50, v: -.10, r: .025 }, { id: 'vegoritis', u: -.32, v: -.88, r: .02 },
];
const RIVERS = [
  { id: 'acheron', w: 11, pts: [[-.06, -.42], [.02, -.37], [.09, -.335], [.14, -.312], [.18, -.30], [.205, -.303], [.25, -.31]] },
  { id: 'cocytus', w: 7, pts: [[.07, -.255], [.11, -.272], [.15, -.29], [.18, -.30]] },
  { id: 'peneus', w: 12, pts: [[-.25, -.58], [-.12, -.62], [-.02, -.665], [.09, -.675], [.24, -.665]] },
  { id: 'alpheus', w: 9, pts: [[-.28, .20], [-.36, .245], [-.44, .26], [-.56, .275]] },
  { id: 'achelous', w: 12, pts: [[-.42, -.44], [-.47, -.31], [-.53, -.21], [-.65, -.12]] },
  { id: 'eurotas', w: 7, pts: [[-.30, .26], [-.27, .36], [-.245, .49]] },
];
// special landscapes: they repaint the ground and change what grows there
export const ZONES = [
  { id: 'heroes', u: .17, v: -.225, r: .045, biome: 'heroes' },
  { id: 'gorgon', u: .205, v: .50, r: .07, biome: 'dark' },
  { id: 'hesperides', u: -.92, v: -.40, r: .065, biome: 'garden' },
  { id: 'thera', u: .55, v: .36, r: .075, biome: 'volcanic' },
  { id: 'lemnos', u: .50, v: -.70, r: .07, biome: 'volcanic' },
  { id: 'prote', u: .80, v: -.825, r: .1, biome: 'isle' }, // the starting island: lush garden green with beaches (biomeAt)
];

// named places. coast: true pulls the place onto the shore and gives it a dock.
export const PLACES = {
  elaia: { u: .228, v: -.035, kind: 'home', coast: true, r: 100, name: { he: 'אליאה', en: 'Elaia' }, sub: { he: 'עיר הנמל של Val ו-Roye', en: 'Harbour town of Val and Roye' } },
  temple: { u: .17, v: -.075, kind: 'landmark', r: 50, name: { he: 'מקדש אתנה', en: 'Temple of Athena' }, sub: { he: 'המקדש חסר הפנים', en: 'The faceless temple' } },
  heroes: { u: .175, v: -.2, kind: 'landmark', r: 70, name: { he: 'דרך הגיבורים המתים', en: 'Road of Dead Heroes' } },
  acheron: { u: .186, v: -.288, kind: 'landmark', r: 30, name: { he: 'מפגש הנהרות', en: 'Confluence of the Acheron' } },
  athenai: { u: .07, v: -.035, kind: 'city', r: 110, coast: false, name: { he: 'אתונה', en: 'Athens' } },
  piraeus: { u: .1, v: .05, kind: 'village', coast: true, r: 55, name: { he: 'פיראוס', en: 'Piraeus' } },
  korinthos: { u: -.135, v: .055, kind: 'town', r: 80, name: { he: 'קורינתוס', en: 'Corinth' } },
  thebai: { u: -.12, v: -.235, kind: 'town', r: 85, name: { he: 'תבאי', en: 'Thebes' } },
  library: { u: -.262, v: -.19, kind: 'landmark', r: 40, name: { he: 'הספרייה הנשכחת', en: 'The Forgotten Library' }, sub: { he: 'מתחת למקדש אפולו', en: 'Beneath the temple of Apollo' } },
  kirrha: { u: -.25, v: -.07, kind: 'village', coast: true, r: 45, name: { he: 'קירה', en: 'Kirrha' }, sub: { he: 'הנמל של דלפי', en: 'The port of Delphi' } },
  delphoi: { u: -.245, v: -.17, kind: 'town', r: 60, name: { he: 'דלפי', en: 'Delphi' } },
  omphalos: { u: -.272, v: -.152, kind: 'landmark', r: 30, name: { he: 'טבור העולם', en: 'The Navel of the World' } },
  larisa: { u: -.12, v: -.53, kind: 'town', r: 80, name: { he: 'לריסה', en: 'Larisa' }, sub: { he: 'עיר הסוסים', en: 'City of horses' } },
  dion: { u: -.115, v: -.745, kind: 'village', r: 55, name: { he: 'דיון', en: 'Dion' } },
  olympus: { u: -.22, v: -.80, kind: 'landmark', r: 45, name: { he: 'הר האולימפוס', en: 'Mount Olympus' } },
  dodona: { u: -.55, v: -.6, kind: 'village', r: 55, name: { he: 'דודונה', en: 'Dodona' } },
  sparta: { u: -.29, v: .36, kind: 'town', r: 85, name: { he: 'ספרטה', en: 'Sparta' } },
  olympia: { u: -.43, v: .2, kind: 'village', r: 60, name: { he: 'אולימפיה', en: 'Olympia' } },
  pylos: { u: -.49, v: .34, kind: 'village', coast: true, r: 55, name: { he: 'פילוס', en: 'Pylos' } },
  argos: { u: -.16, v: .2, kind: 'village', r: 55, name: { he: 'ארגוס', en: 'Argos' } },
  knossos: { u: .1, v: .695, kind: 'town', coast: true, r: 80, name: { he: 'קנוסוס', en: 'Knossos' } },
  labyrinth: { u: .145, v: .725, kind: 'landmark', r: 45, name: { he: 'המבוך', en: 'The Labyrinth' } },
  chania: { u: -.2, v: .685, kind: 'village', coast: true, r: 55, name: { he: 'חאניה', en: 'Chania' } },
  naxos: { u: .47, v: .07, kind: 'village', coast: true, r: 55, name: { he: 'נקסוס', en: 'Naxos' } },
  mykonos: { u: .5, v: -.04, kind: 'village', coast: true, r: 45, name: { he: 'מיקונוס', en: 'Mykonos' } },
  hephaistia: { u: .49, v: -.68, kind: 'village', coast: true, r: 55, name: { he: 'הפייסטיה', en: 'Hephaistia' }, sub: { he: 'האי של הנפח', en: 'The smith\'s island' } },
  rhodos: { u: .8, v: .46, kind: 'town', coast: true, r: 70, name: { he: 'רודוס', en: 'Rhodes' } },
  mytilene: { u: .62, v: -.53, kind: 'village', coast: true, r: 55, name: { he: 'מיטילנה', en: 'Mytilene' } },
  ithaca: { u: -.79, v: -.21, kind: 'village', coast: true, r: 45, name: { he: 'איתקה', en: 'Ithaca' } },
  thera: { u: .555, v: .395, kind: 'village', coast: true, r: 45, name: { he: 'תרה', en: 'Thera' } },
  samos: { u: .72, v: .03, kind: 'village', coast: true, r: 45, name: { he: 'סאמוס', en: 'Samos' } },
  noreturn: { u: .275, v: .33, kind: 'landmark', coast: true, r: 55, name: { he: 'האי שאין ממנו חזרה', en: 'The Island of No Return' } },
  gorgon: { u: .205, v: .505, kind: 'landmark', coast: true, r: 60, name: { he: 'האי האחרון', en: 'The Last Island' }, sub: { he: 'גן הפסלים', en: 'The Garden of Statues' } },
  hesperides: { u: -.915, v: -.4, kind: 'landmark', coast: true, r: 55, name: { he: 'גני ההספרידות', en: 'Garden of the Hesperides' } },
  // side-quest settlements that fill the quiet corners of the map
  iolkos: { u: .17, v: -.50, kind: 'village', coast: true, r: 55, name: { he: 'יולקוס', en: 'Iolkos' }, sub: { he: 'הנמל של הארגונאוטים', en: 'Port of the Argonauts' } },
  pella: { u: .0, v: -.865, kind: 'town', coast: true, r: 70, name: { he: 'פלה', en: 'Pella' }, sub: { he: 'עיר החוף הצפונית', en: 'The northern harbour town' } },
  kastoria: { u: -.645, v: -.705, kind: 'village', r: 50, name: { he: 'קסטוריה', en: 'Kastoria' }, sub: { he: 'כפר האגם', en: 'The lake village' } },
  kerkyra: { u: -.79, v: -.60, kind: 'village', coast: true, r: 50, name: { he: 'קרקירה', en: 'Kerkyra' }, sub: { he: 'האי של הפאיאקים', en: 'Isle of the Phaeacians' } },
  trikka: { u: -.33, v: -.55, kind: 'village', r: 45, name: { he: 'טריקה', en: 'Trikka' }, sub: { he: 'עיר הולדתו של אסקלפיוס', en: 'Birthplace of Asclepius' } },
  naupaktos: { u: -.45, v: -.05, kind: 'village', coast: true, r: 50, name: { he: 'נאופקטוס', en: 'Naupaktos' }, sub: { he: 'מספנות המפרץ', en: 'The gulf shipyards' } },
  stymphalos: { u: -.225, v: .12, kind: 'village', r: 40, name: { he: 'סטימפלוס', en: 'Stymphalos' }, sub: { he: 'כפר קטן ליד הביצה', en: 'A hamlet by the marsh' } },
  epidauros: { u: -.065, v: .165, kind: 'village', coast: true, r: 50, name: { he: 'אפידאורוס', en: 'Epidauros' }, sub: { he: 'מקדש המרפא של אסקלפיוס', en: 'Sanctuary of Asclepius' } },
  gytheion: { u: -.215, v: .47, kind: 'village', coast: true, r: 45, name: { he: 'גיתיאון', en: 'Gytheion' }, sub: { he: 'הנמל של ספרטה', en: 'The port of Sparta' } },
  chios: { u: .66, v: -.30, kind: 'village', coast: true, r: 50, name: { he: 'כיוס', en: 'Chios' }, sub: { he: 'אי המסטיק', en: 'The mastic island' } },
  kos: { u: .75, v: .24, kind: 'village', coast: true, r: 45, name: { he: 'קוס', en: 'Kos' } },
  zakros: { u: .36, v: .705, kind: 'village', coast: true, r: 50, name: { he: 'זקרוס', en: 'Zakros' }, sub: { he: 'הנמל המזרחי של כרתים', en: "Crete's eastern harbour" } },
  whirlpool: { u: -.335, v: -.008, kind: 'sea', r: 30, name: { he: 'מערבולת פוסידון', en: 'Poseidon\'s Maelstrom' }, sub: { he: 'מעל הליקה, העיר הטבועה', en: 'Above drowned Helike' } },
};
const ROADS = [
  ['elaia', 'temple', [.16, -.13], 'heroes', 'acheron'],
  ['elaia', 'athenai'], ['athenai', 'piraeus'], ['athenai', [-.04, .02], 'korinthos'], ['athenai', [-.02, -.12], 'thebai'],
  ['thebai', [-.2, -.2], 'delphoi', 'omphalos'], ['delphoi', 'library'], ['delphoi', 'kirrha'], ['thebai', [-.1, -.38], 'larisa'], ['larisa', [-.09, -.66], 'dion'],
  ['dion', [-.16, -.79], 'olympus'], ['delphoi', [-.4, -.3], [-.5, -.48], 'dodona'], ['korinthos', 'argos', 'sparta'], ['sparta', [-.42, .38], 'pylos'],
  ['pylos', 'olympia', [-.3, .1], 'korinthos'], ['chania', [-.05, .72], 'knossos', 'labyrinth'],
  ['larisa', [.02, -.555], 'iolkos'], ['dion', [-.06, -.83], 'pella'], ['dodona', [-.61, -.66], 'kastoria'], ['larisa', [-.23, -.56], 'trikka'],
  ['kirrha', [-.35, -.075], 'naupaktos'], ['argos', 'stymphalos', [-.21, .08]], ['argos', [-.11, .185], 'epidauros'], ['sparta', [-.25, .42], 'gytheion'],
  ['knossos', [.25, .70], 'zakros'],
];
export const ROAD_PLAN = ROADS; // round 33 (monsterdb.js: the region graph's land links)

// ------------------------------------------------------------------ coarse coast field
const sdf = new Float32Array(N * N);
function buildCoast() {
  const land = new Uint8Array(N * N);
  for (const poly of [MAINLAND, CRETE, ...Object.values(BLOBS).map(blobPoly)]) { // (after the islands grew: ISLE)
    const pts = poly.map(([u, v]) => [(u + 1) / 2 * N, (v + 1) / 2 * N]);
    let y0 = N, y1 = 0; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(N - 1, Math.ceil(y1)); y++) {
      const cy = y + .5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= cy && b[1] > cy) || (b[1] <= cy && a[1] > cy)) xs.push(a[0] + (cy - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - .5)); x <= Math.min(N - 1, Math.floor(xs[k + 1] - .5)); x++) land[y * N + x] = 1;
    }
  }
  const din = edt(land, 0), dout = edt(land, 1);
  for (let i = 0; i < N * N; i++) sdf[i] = (land[i] ? Math.sqrt(din[i]) - .5 : -(Math.sqrt(dout[i]) - .5)) * CELL;
}
// squared Euclidean distance to the nearest cell whose mask equals `target` (Felzenszwalb & Huttenlocher)
function edt(mask, target) {
  const INF = 1e12, f = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) f[i] = mask[i] === target ? 0 : INF;
  const d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1), row = new Float64Array(N);
  const pass = (get, set) => {
    for (let line = 0; line < N; line++) {
      for (let i = 0; i < N; i++) row[i] = get(line, i);
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < N; q++) {
        let s = ((row[q] + q * q) - (row[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = ((row[q] + q * q) - (row[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + row[v[k]]; }
      for (let i = 0; i < N; i++) set(line, i, d[i]);
    }
  };
  pass((y, x) => f[y * N + x], (y, x, val) => { f[y * N + x] = val; });
  pass((x, y) => f[y * N + x], (x, y, val) => { f[y * N + x] = val; });
  return f;
}
function coastRaw(x, z) {
  const gx = (x + HALF) / CELL - .5, gz = (z + HALF) / CELL - .5;
  if (gx < 0 || gz < 0 || gx >= N - 1 || gz >= N - 1) return -2000;
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, i = iz * N + ix;
  return lerp(lerp(sdf[i], sdf[i + 1], fx), lerp(sdf[i + N], sdf[i + N + 1], fx), fz);
}
// signed distance to the shore in world units (+ inland), with a warped, natural coastline
export function coastDist(x, z) {
  const wx = fbm(x / 1500, z / 1500, 3) * 260, wz = fbm(x / 1500 + 40, z / 1500 - 20, 3) * 260;
  return coastRaw(x + wx, z + wz) + perlin(x / 140, z / 140) * 22 + perlin(x / 45, z / 45) * 6;
}

// ------------------------------------------------------------------ feature index
const GRID = 600, GN = Math.ceil(SIZE / GRID);
function makeIndex() { return Array.from({ length: GN * GN }, () => []); }
function addToIndex(idx, item, x0, z0, x1, z1) {
  const a = Math.max(0, Math.floor((x0 + HALF) / GRID)), b = Math.min(GN - 1, Math.floor((x1 + HALF) / GRID));
  const c = Math.max(0, Math.floor((z0 + HALF) / GRID)), d = Math.min(GN - 1, Math.floor((z1 + HALF) / GRID));
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) idx[j * GN + i].push(item);
}
const cellOf = (idx, x, z) => { const i = Math.floor((x + HALF) / GRID), j = Math.floor((z + HALF) / GRID); return i < 0 || j < 0 || i >= GN || j >= GN ? [] : idx[j * GN + i]; };
const idxRanges = makeIndex(), idxLakes = makeIndex(), idxRivers = makeIndex(), idxRoads = makeIndex(), idxFlat = makeIndex(), idxZones = makeIndex(), idxPlains = makeIndex();
const idxPave = makeIndex(), idxDeck = makeIndex();

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t));
  const qx = ax + dx * t - px, qz = az + dz * t - pz;
  return [Math.sqrt(qx * qx + qz * qz), t];
}
// perf164: the same sum for the per-frame height queries, without a new array each call (SEG_T: the t of the last one)
let SEG_T = 0;
function segD(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  let t = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t));
  const qx = ax + dx * t - px, qz = az + dz * t - pz; SEG_T = t;
  return Math.sqrt(qx * qx + qz * qz);
}
function densify(pts, step) {
  // Catmull-Rom through the waypoints, then resample every `step` units
  const P2 = pts.map(([x, z]) => [x, z]), out = [];
  for (let i = 0; i < P2.length - 1; i++) {
    const p0 = P2[Math.max(0, i - 1)], p1 = P2[i], p2 = P2[i + 1], p3 = P2[Math.min(P2.length - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(P2[P2.length - 1]);
  return out;
}

// ------------------------------------------------------------------ roads in the eight directions
// Round 23 (Roy): "all the paths on the map should line up with how she moves: W, A, S, D or a mix of two, like WD for
// sideways right; now they're at the wrong angle, so you have to keep tapping the keys". The camera's yaw is fixed at
// π/4, so the keys and their diagonals walk along world angles that are multiples of 45°. Every road is now laid as
// straight runs in those eight directions, fitted to the old smooth course (the Catmull-Rom curve through the same
// waypoints) so towns, landmarks, river crossings and everything placed beside a road stay where they were:
// - each leg between two waypoints is tried as two runs (straight then diagonal, or diagonal then straight) and as three
//   (half, other, half); the first that keeps within TOL of the curve and adds no water is taken, else the leg is split
//   at the curve's farthest point from its chord and each half is fitted again;
// - runs in the same direction merge; a turn sharper than 45° gets short chamfers, so every corner is a 45° step;
// - no meander any more (it bent every run).
const DIR8 = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const ROAD_TOL = 30;
// Catmull-Rom points of the leg from P[i] to P[i + 1] (both included), every ~step units
function crLeg(P, i, step) {
  const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
  const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step)), out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    out.push(k === 0 ? [p1[0], p1[1]] : k === n ? [p2[0], p2[1]] : [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}
const roadWet = (x, z) => coastDist(x, z) < 8 || waterLevelAt(x, z) > .01;
// metres of a polyline (a, then the vertices) over water, sampled every 6 m
function wetLen(a, V) {
  let w = 0, p = a;
  for (const q of V) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 6)); for (let k = 0; k < n; k++) if (roadWet(p[0] + (q[0] - p[0]) * (k + .5) / n, p[1] + (q[1] - p[1]) * (k + .5) / n)) w += L / n; p = q; }
  return w;
}
// the ways from A to B in two or three runs of the eight directions (vertices after A, B last)
function octiWays(A, B) {
  const dx = B[0] - A[0], dz = B[1] - A[1], ax = Math.abs(dx), az = Math.abs(dz), sx = Math.sign(dx), sz = Math.sign(dz), m = Math.min(ax, az);
  const D = [sx * m, sz * m], S = ax > az ? [sx * (ax - az), 0] : [0, sz * (az - ax)];
  const walk = (parts) => { const V = []; let x = A[0], z = A[1]; for (const [u, v] of parts) { if (Math.hypot(u, v) < .5) continue; x += u; z += v; V.push([x, z]); } V[V.length - 1] = [B[0], B[1]]; return V; };
  const h = (q) => [q[0] / 2, q[1] / 2];
  return [walk([S, D]), walk([D, S]), walk([h(S), D, h(S)]), walk([h(D), S, h(D)])].filter((V) => V.length);
}
// fit runs to the curve C between indices a and b (vertices after C[a], C[b] last)
function octiFit(C, a, b, depth = 0) {
  const A = C[a], B = C[b];
  let curveWet = null, best = null, bestE = Infinity;
  for (const V of octiWays(A, B)) {
    let e = 0; for (let k = a + 1; k < b; k++) { let d = Infinity, p = A; for (const q of V) { d = Math.min(d, segDist(C[k][0], C[k][1], p[0], p[1], q[0], q[1])[0]); p = q; } e = Math.max(e, d); }
    if (e > ROAD_TOL && b - a > 2 && depth < 24) continue;
    curveWet ??= wetLen(A, C.slice(a + 1, b + 1));
    if (wetLen(A, V) > curveWet + 8 && b - a > 2 && depth < 24) continue;
    if (e < bestE - 4 * (V.length - (best?.length ?? V.length))) { best = V; bestE = e; } // a run more must save 4 m
  }
  if (best) return best;
  // nothing fits: split where the curve strays furthest from the chord
  let k = (a + b) >> 1, far = -1;
  for (let i = a + 1; i < b; i++) { const d = segDist(C[i][0], C[i][1], A[0], A[1], B[0], B[1])[0]; if (d > far) { far = d; k = i; } }
  return [...octiFit(C, a, k, depth + 1), ...octiFit(C, k, b, depth + 1)];
}
const ROAD_MINRUN = 24;
function octiRoad(way, hard) {
  const dirOf = (p, q) => Math.round(Math.atan2(q[1] - p[1], q[0] - p[0]) / (Math.PI / 4));
  // the runs as vectors, in stretches between the hard waypoints (the places it serves, which it must pass through)
  const stretches = []; let runs = [];
  for (let i = 0; i < way.length - 1; i++) {
    const C = crLeg(way, i, 10); let p = C[0];
    for (const q of octiFit(C, 0, C.length - 1)) { runs.push([q[0] - p[0], q[1] - p[1]]); p = q; }
    if (hard[i + 1]) { runs.end = way[i + 1]; stretches.push(runs); runs = []; }
  }
  const M = [[way[0][0], way[0][1]]];
  for (const R0 of stretches) {
    let R = R0;
    // a short run between longer ones is a fussy little jog: it moves into a run of the same direction in the same
    // stretch (the runs' order changes, their sum, so the stretch's end, does not; the way shifts by under 24 m)
    const dir = (v) => (Math.round(Math.atan2(v[1], v[0]) / (Math.PI / 4)) + 8) % 8, len = (v) => Math.hypot(v[0], v[1]);
    const merge = (R) => { const o = []; for (const v of R) { if (len(v) < .5) continue; const l = o[o.length - 1]; if (l && dir(l) === dir(v)) o[o.length - 1] = [l[0] + v[0], l[1] + v[1]]; else o.push(v); } return o; };
    R = merge(R);
    for (let guard = 0; guard < 200; guard++) {
      let pick = -1, into = -1;
      R.forEach((v, i) => { if (len(v) >= ROAD_MINRUN || (pick >= 0 && len(v) >= len(R[pick]))) return; let best = -1; R.forEach((w, j) => { if (j !== i && dir(w) === dir(v) && (best < 0 || Math.abs(j - i) < Math.abs(best - i))) best = j; }); if (best >= 0) { pick = i; into = best; } });
      if (pick < 0) break;
      R[into] = [R[into][0] + R[pick][0], R[into][1] + R[pick][1]]; R.splice(pick, 1); R = merge(R);
    }
    for (const v of R) { const p = M[M.length - 1]; M.push([p[0] + v[0], p[1] + v[1]]); }
    M[M.length - 1] = [R0.end[0], R0.end[1]]; // exactly on the place (the sums only drift by float error)
  }
  // runs that now meet in the same direction across a hard waypoint join up
  for (let i = M.length - 2; i > 0; i--) if (((dirOf(M[i - 1], M[i]) - dirOf(M[i], M[i + 1])) % 8 + 8) % 8 === 0) M.splice(i, 1);
  // chamfer every turn sharper than 45°: k-1 short runs turning 45° each, cut back a along the run in and b along the run out
  const out = [M[0]];
  for (let i = 1; i < M.length - 1; i++) {
    const P0 = M[i - 1], P = M[i], P1 = M[i + 1], i1 = (dirOf(P0, P) + 8) % 8, i2 = (dirOf(P, P1) + 8) % 8;
    let t = ((i2 - i1) % 8 + 8) % 8; if (t > 4) t -= 8;
    const k = Math.abs(t); if (k <= 1 || k >= 4) { out.push(P); continue; }
    const d1 = DIR8[i1], d2 = DIR8[i2], es = []; for (let j = 1; j < k; j++) es.push(DIR8[(i1 + Math.sign(t) * j + 8) % 8]);
    const sx = es.reduce((s, e) => s + e[0], 0), sz = es.reduce((s, e) => s + e[1], 0), det = d1[0] * d2[1] - d1[1] * d2[0];
    // a d1 + b d2 = c (sum of es), per unit c
    const a1 = (sx * d2[1] - sz * d2[0]) / det, b1 = (d1[0] * sz - d1[1] * sx) / det;
    const L1 = Math.hypot(P[0] - P0[0], P[1] - P0[1]), L2 = Math.hypot(P1[0] - P[0], P1[1] - P[1]);
    const c = Math.min(k === 2 ? 16 : 12, .45 * L1 / a1, .45 * L2 / b1);
    let q = [P[0] - d1[0] * a1 * c, P[1] - d1[1] * a1 * c]; out.push(q);
    for (const e of es.slice(0, -1)) { q = [q[0] + e[0] * c, q[1] + e[1] * c]; out.push(q); }
    out.push([P[0] + d2[0] * b1 * c, P[1] + d2[1] * b1 * c]);
  }
  out.push(M[M.length - 1]);
  return out;
}
// even samples at most `step` apart along a polyline, keeping every vertex (so each sample segment lies on one run)
function resample(V, step) {
  const out = [V[0]];
  for (let i = 0; i < V.length - 1; i++) {
    const a = V[i], b = V[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}

// ------------------------------------------------------------------ height, in stages
export let lastCoast = 0;
function baseHeight(x, z) {
  const sd = coastDist(x, z); lastCoast = sd;
  if (sd < 0) {
    const deep = -2 - Math.min(38, -sd * .035), shelf = Math.min(2.8, -sd * .05);
    return lerp(-.15 - shelf, deep, smooth(50, 420, -sd)) + perlin(x / 90, z / 90) * .5 * smooth(0, 30, -sd);
  }
  let plain = 0;
  for (const p of cellOf(idxPlains, x, z)) { const d = Math.hypot(x - p.x, z - p.z) / p.r; if (d < 1) plain = Math.max(plain, smooth(1, .55, d)); }
  const inland = smooth(18, 340, sd);
  let h = .35 + smooth(0, 40, sd) * 1.1 + smooth(40, 900, sd) * 7;
  const hills = (fbm(x / 520, z / 520, 4) * .5 + .5);
  h += Math.max(0, hills - .38) * 30 * inland * (1 - plain * .85);
  let m = 0, crater = 0;
  for (const r of cellOf(idxRanges, x, z)) {
    let d = Infinity;
    if (r.seg.length === 1) d = Math.hypot(x - r.seg[0][0], z - r.seg[0][1]);
    else for (let i = 0; i < r.seg.length - 1; i++) d = Math.min(d, segD(x, z, r.seg[i][0], r.seg[i][1], r.seg[i + 1][0], r.seg[i + 1][1]));
    if (d > r.w * 1.6) continue;
    d += (perlin(x / 520 + r.h, z / 520) * .42 + perlin(x / 170, z / 170 + r.h) * .14) * r.w; // ragged, organic massifs
    const k = smooth(r.w, r.w * .15, d);
    if (k <= 0) continue;
    const rid = ridged(x / 650, z / 650);
    let mh = r.h * k * (.42 + .58 * rid);
    if (r.crater) { const c = smooth(r.w * .28, r.w * .12, d); crater = Math.max(crater, c); mh -= c * r.h * .55; }
    m += mh;
  }
  h += m * inland;
  // terraced cliffs on the mountains, broken up so there are always ramps between them
  const tmix = smooth(18, 40, m) * smooth(-.05, .25, perlin(x / 700 + 5, z / 700 - 3));
  if (tmix > 0) {
    const step = 7, t = h / step, f = t - Math.floor(t);
    const th = (Math.floor(t) + smooth(.38, .62, f)) * step;
    h = lerp(h, th, tmix * .85);
  }
  h += perlin(x / 13, z / 13) * .35 * inland;
  return h;
}
function lakeHeight(x, z) {
  let h = baseHeight(x, z);
  for (const L of cellOf(idxLakes, x, z)) {
    const dx = x - L.x, dz = z - L.z, ang = Math.atan2(dz, dx);
    const R = L.r * (1 + .18 * Math.sin(ang * 3 + L.ph) + .1 * Math.sin(ang * 5 - L.ph * 2));
    const d = Math.hypot(dx, dz) / R;
    if (d > 1.9) continue;
    if (d < 1) h = Math.min(h, L.level - .6 - (1 - d) * Math.min(7, R * .06));
    else { const k = smooth(1, 1.9, d); h = lerp(L.level + .25 + (d - 1) * 1.2, Math.max(h, L.level + .25), k); }
  }
  return h;
}
// v31 (Roy: "Charon's whole area: grass in the middle of the river; the river must be only water"): where two rivers meet
// (the Cocytus runs into the Acheron by Charon's landing) one river's bank used to be raised over the other's bed. Now the
// banks are shaped first and any river's bed is cut last, so a point inside a channel is always under its water
function riverHeight(x, z) {
  let h = lakeHeight(x, z), bed = Infinity;
  for (const r of cellOf(idxRivers, x, z)) {
    let best = Infinity, lvl = 0;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      if (Math.abs(x - a[0]) > r.w * 3 + 40 && Math.abs(x - b[0]) > r.w * 3 + 40) continue;
      const d = segD(x, z, a[0], a[1], b[0], b[1]), t = SEG_T;
      if (d < best) { best = d; lvl = lerp(r.level[i], r.level[i + 1], t); }
    }
    const hw = r.w * .5;
    if (best > hw + 22) continue;
    if (best < hw) bed = Math.min(bed, lvl - .9 - (1 - best / hw) * 1.1);
    else { const k = smooth(hw, hw + 22, best); h = lerp(Math.max(lvl + .2, Math.min(h, lvl + .35 + (best - hw) * .25)), h, k); }
  }
  return Math.min(h, bed);
}
const RI = { d: 0, h: 0, road: null }; // (perf164: one answer object, filled anew each call; its callers read it at once)
function roadInfo(x, z) {
  let best = Infinity, rh = 0, road = null;
  for (const s of cellOf(idxRoads, x, z)) {
    if (Math.abs(x - s.ax) > 30 && Math.abs(x - s.bx) > 30 && (x - s.ax) * (x - s.bx) > 0) continue;
    const d = segD(x, z, s.ax, s.az, s.bx, s.bz), t = SEG_T;
    if (d < best) { best = d; rh = lerp(s.ha, s.hb, t); road = s; }
  }
  RI.d = best; RI.h = rh; RI.road = road; return RI;
}
// ------------------------------------------------------------------ rugged country: rocky hills, crags and cliff bands
// The fog lets her see ~90 m, so mountains far off the roads never show while she travels. Rocky ridges rise in broad
// patches of the land instead, and come right up to the roads (which then run through valleys and gorges), but never onto
// a road, a settlement, a river or a lake: CLEAR is the distance to the nearest of those (coast grid; built after the roads).
const CLEAR = new Float32Array(N * N);
let massifsSet = false;
function buildClear() {
  if (!massifsSet) for (const r of MASSIFS) { r.seg = r.pts.map(([u, v]) => [W(u), W(v)]); r.w = W(r.w); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of r.seg) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } addToIndex(idxMassif, r, x0 - r.w * 1.6, z0 - r.w * 1.6, x1 + r.w * 1.6, z1 + r.w * 1.6); }
  const m = new Uint8Array(N * N);
  const disc = (x, z, r) => {
    const ci = Math.floor((x + HALF) / CELL), cj = Math.floor((z + HALF) / CELL), rr = Math.ceil(r / CELL);
    for (let j = Math.max(0, cj - rr); j <= Math.min(N - 1, cj + rr); j++) for (let i = Math.max(0, ci - rr); i <= Math.min(N - 1, ci + rr); i++) if (Math.hypot(i - ci, j - cj) * CELL <= r + 1) m[j * N + i] = 1;
  };
  const line = (pts, r) => { for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * .5))); for (let s = 0; s <= n; s++) disc(ax + (bx - ax) * s / n, az + (bz - az) * s / n, r); } };
  roads.forEach((r, i) => line(r.pts, i === 0 ? 6 : 2)); // the story road keeps its roadside sites (story.js layout) on level ground
  for (const r of rivers) line(r.pts, r.w * .5 + 12);
  for (const L of lakes) disc(L.x, L.z, L.r * 1.5);
  for (const p of placeList) if (p.kind !== 'sea') disc(p.x, p.z, p.r + (p.kind === 'landmark' ? 40 : 70));
  for (const f of SCENERY) for (const q of f.foot) disc(q.x, q.z, q.r); // the early-area scenery (sceneryland.js): no crag on a waterfall or a gorge
  const d = edt(m, 1);
  for (let i = 0; i < N * N; i++) CLEAR[i] = Math.sqrt(d[i]) * CELL;
  massifsSet = true; // (phase 6: addRoad runs this again; the massifs are set up once)
}
function clearAt(x, z) {
  const gx = (x + HALF) / CELL - .5, gz = (z + HALF) / CELL - .5;
  if (gx < 0 || gz < 0 || gx >= N - 1 || gz >= N - 1) return 0;
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, i = iz * N + ix;
  return lerp(lerp(CLEAR[i], CLEAR[i + 1], fx), lerp(CLEAR[i + N], CLEAR[i + N + 1], fx), fz);
}
// how much rugged country there is at a point (0..1): the patches, faded off near anything kept clear and the shore
export function ruggedAt(x, z, sd = coastDist(x, z), c = clearAt(x, z)) {
  if (c < 8) return 0;
  const k = smooth(8, 20, c) * smooth(30, 130, sd); if (k <= 0) return 0;
  return k * smooth(-.07, .13, fbm(x / 1100 + 3.7, z / 1100 - 8.1, 2));
}
// more mountain ranges in the open middle of the mainland and the Peloponnese ([u, v] map units, half-width w, height h).
// They live up here with the crags, so they too fall away before any road, town, river or lake (gentler, from further off).
const MASSIFS = [
  { pts: [[-.19, -.125], [-.155, -.09]], w: .042, h: 52 }, // Helicon
  { pts: [[.03, -.175], [.085, -.215]], w: .036, h: 44 }, // Parnes
  { pts: [[.055, -.625], [.125, -.585]], w: .038, h: 50 }, // Ossa
  { pts: [[.05, -.80], [.12, -.755]], w: .034, h: 44 }, // Vermion
  { pts: [[-.29, -.465], [-.245, -.385], [-.235, -.30]], w: .042, h: 58 }, // Agrafa
  { pts: [[-.625, -.42], [-.585, -.32]], w: .038, h: 48 }, // Akarnanian ridge
  { pts: [[-.175, .265], [-.155, .37]], w: .036, h: 54 }, // Parnon
  { pts: [[-.385, .06], [-.34, .03]], w: .035, h: 46 }, // Erymanthos
  { pts: [[.255, .745]], w: .03, h: 40 }, // Dikte
];
// Round 31 (Roy): "shrink the map a little, mainly the mainland, by about 10%". HALF went down 10%, which draws all of the
// map units below 10% smaller; the islands keep their size in metres: each island (Crete included) is drawn ISLE times
// larger in map units about its own centre, together with what lies on it (places, peaks, zones, road bends). The seas
// between them narrow a little; the mainland and everything on it (lakes, rivers, plains) simply shrink.
const ISLE = 5576 / HALF, CRETE_C = [.07, .725];
const isleOf = (u, v) => {
  if (v > .6 && u > -.37 && u < .5) return CRETE_C;
  for (const b of Object.values(BLOBS)) if (Math.hypot(u - b[0], v - b[1]) < b[2] * b[3] * 1.3) return b;
  return null;
};
const grow = (pt, c = isleOf(pt[0], pt[1])) => { if (c) { pt[0] = c[0] + (pt[0] - c[0]) * ISLE; pt[1] = c[1] + (pt[1] - c[1]) * ISLE; } return !!c; };
{
  for (const pt of CRETE) grow(pt, CRETE_C);
  for (const p of Object.values(PLACES)) { if (p.kind === 'sea') continue; const q = [p.u, p.v]; if (grow(q)) [p.u, p.v] = q; }
  for (const r of [...RANGES, ...MASSIFS]) { let on = false; for (const pt of r.pts) on = grow(pt) || on; if (on) r.w *= ISLE; }
  for (const zn of ZONES) { const q = [zn.u, zn.v]; if (grow(q)) { [zn.u, zn.v] = q; zn.r *= ISLE; } }
  for (const R0 of ROADS) for (const w of R0) if (Array.isArray(w)) grow(w);
  for (const b of Object.values(BLOBS)) b[2] *= ISLE; // last: the tests above use the old sizes
}
const idxMassif = makeIndex();
export let lastCrag = 0;
function cragAt(x, z, sd) {
  const c = clearAt(x, z); if (c < 8 || sd < 30) return (lastCrag = 0);
  let h = 0;
  // ridges and knolls of the rugged patches, stepped into limestone cliff bands with ramps between them
  const k = ruggedAt(x, z, sd, c);
  if (k > 0) { const rid = ridged(x / 240 + 11, z / 240 - 4), knoll = perlin(x / 75 + 2, z / 75 - 9); h += (Math.pow(Math.max(0, rid - .3) / .7, 1.5) * 30 + Math.max(0, knoll) * 10) * k; }
  const km = smooth(16, 170, c) * smooth(30, 220, sd);
  if (km > 0) for (const r of cellOf(idxMassif, x, z)) {
    let d = Infinity;
    if (r.seg.length === 1) d = Math.hypot(x - r.seg[0][0], z - r.seg[0][1]);
    else for (let i = 0; i < r.seg.length - 1; i++) d = Math.min(d, segD(x, z, r.seg[i][0], r.seg[i][1], r.seg[i + 1][0], r.seg[i + 1][1]));
    if (d > r.w * 1.6) continue;
    d += (perlin(x / 420 + r.h, z / 420) * .42 + perlin(x / 140, z / 140 + r.h) * .16) * r.w;
    const kk = smooth(r.w, r.w * .15, d); if (kk > 0) h += r.h * kk * (.4 + .6 * ridged(x / 520 + r.h, z / 520)) * km;
  }
  if (h <= 0) return (lastCrag = 0);
  const step = 5.5, t = h / step, f = t - Math.floor(t);
  h = lerp(h, (Math.floor(t) + smooth(.3, .7, f)) * step, .85 * smooth(3, 9, h) * smooth(-.25, .05, perlin(x / 160 - 7, z / 160 + 3)));
  h += perlin(x / 8, z / 8) * .6 * smooth(2, 8, h);
  return (lastCrag = h);
}
// ------------------------------------------------------------------ cave hills
// Roy (round 19): "caves pop up in the middle of nowhere ... they should make sense in the map's geography, be part of a
// small hill, part of a mountain". Each cave (poi.js planCaves) gets a rough hill rising behind it and round its sides:
// a dome set back from the doorway (u across, w out of the mouth, as the cave model's +z), cut away in front so the
// approach stays level, notched where the passage opens, and held under the top of the cave's rock mound (props.js
// makeCave: 4.4 m high, about 8.6 x 7.8 m round z -1.2) so the rocks stand out of the slope where its colliders are.
// Added to the land before the roads (their beds cut through) and the pads; planCaves keeps hills off rivers and lots.
const idxHill = makeIndex();
export function addCaveHill(x, z, ry, H, R) {
  jot(['cave', [x, z, ry, H, R]]);
  const q = { x, z, c: Math.cos(ry), s: Math.sin(ry), H, R, back: R * .5, ph: hash2(x, z) * 40 };
  const E = R * 1.3 + q.back + 3; q.E = E; addToIndex(idxHill, q, x - E, z - E, x + E, z + E); return q;
}
export function caveHillAt(x, z) {
  let add = 0;
  for (const q of cellOf(idxHill, x, z)) {
    const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) > q.E || Math.abs(dz) > q.E) continue;
    const u = dx * q.c - dz * q.s, w = dx * q.s + dz * q.c, au = Math.abs(u);
    const nq = Math.hypot(u / (q.R * 1.3), (w + q.back) / q.R) * (1 + .16 * perlin(x / 19 + q.ph, z / 19 - q.ph)); if (nq >= 1) continue;
    const wf = 2.4 + .45 * Math.max(0, au - 4.3), F = smooth(wf, wf - 5, w), N = Math.max(smooth(1.5, 3.4, au), smooth(-.4, -2.6, w));
    const dm = (Math.hypot(u / 4.3, (w + 1.2) / 3.9) - 1) * 4, cap = 2.9 + .6 * Math.max(0, dm);
    add = Math.max(add, Math.min(q.H * (1 - smooth(0, 1, nq)) * F * N, cap));
  }
  return add;
}
function roadHeight(x, z) {
  let h = riverHeight(x, z);
  h += cragAt(x, z, lastCoast);
  h += caveHillAt(x, z);
  const r = roadInfo(x, z);
  // a bridged span leaves the river bed alone: the bridge deck carries the road (see deckAt)
  if (r.d < 14 && !r.road?.br) h = lerp(r.h, h, smooth(3.2, 14, r.d));
  return h;
}
export function heightAt(x, z) {
  let h = sceneryHeight(x, z, roadHeight(x, z)); // (sceneryland.js: a no-op away from its features)
  const fl = cellOf(idxFlat, x, z);
  for (const f of fl) {
    if (f.cut) continue;
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r + f.fall) h = lerp(f.h, h, smooth(f.r, f.r + f.fall, d));
  }
  for (const f of fl) {
    if (!f.cut) continue;
    const dx = x - f.x, dz = z - f.z, lx = dx * f.c + dz * f.s, lz = -dx * f.s + dz * f.c;
    const e = Math.max(Math.abs(lx) - f.hw, Math.abs(lz) - f.hd);
    if (e < 1.2) { const v = lerp(f.bottom, h, smooth(-.4, 1.2, e)); h = f.low ? Math.min(h, v) : v; }
  }
  return h;
}

// ------------------------------------------------------------------ queries
export const B = { SEA: 0, BEACH: 1, MEADOW: 2, OLIVE: 3, FOREST: 4, PINE: 5, SCRUB: 6, ROCK: 7, SNOW: 8, MARSH: 9, DARK: 10, GARDEN: 11, VOLCANIC: 12, HEROES: 13, FARM: 14, ROAD: 15 };
export function zoneAt(x, z) {
  for (const zn of cellOf(idxZones, x, z)) { const d = Math.hypot(x - zn.x, z - zn.z) / zn.r + perlin(x / 300, z / 300) * .15; if (d < 1) return zn; }
  return null;
}
export function moistureAt(x, z) { return fbm(x / 1600 + 11, z / 1600 - 7, 3) * .5 + .5 - z / HALF * .08; }
let BIOME_HOOK = null;
export const setBiomeHook = (f, spec) => { BIOME_HOOK = f; if (spec?.mod) jot(['hook', spec]); else journal.bad = true; }; // (spec: {mod, spec} the worker rebuilds it from, chunkworker.js)
// biome of a ground point (h = height there, slope = rise per unit)
export function biomeAt(x, z, h, slope = 0, sd = null) {
  if (h < -.05) return B.SEA;
  if (sd === null) sd = coastDist(x, z);
  const zn = zoneAt(x, z);
  if (zn) return zn.biome === 'dark' ? (sd < 30 && h < 2 ? B.BEACH : B.DARK) : zn.biome === 'garden' ? B.GARDEN : zn.biome === 'isle' ? (sd < 14 + perlin(x / 60, z / 60) * 8 && h < 2.2 ? B.BEACH : B.GARDEN) : zn.biome === 'volcanic' ? (h > 6 || sd > 60 ? B.VOLCANIC : B.BEACH) : B.HEROES;
  if (sd < 16 + perlin(x / 70, z / 70) * 12 && h < 2.4) return B.BEACH;
  if (h > 112) return B.SNOW;
  if (slope > 1.1 || h > 70) return B.ROCK;
  if (BIOME_HOOK) { const b = BIOME_HOOK(x, z, h); if (b != null) return b; } // BETA ONLINE JOBS: Artemis' Grove, a new forest (js/online/jobplaces.js); never set in the campaign
  const m = moistureAt(x, z) + perlin(x / 260, z / 260) * .08;
  for (const L of cellOf(idxLakes, x, z)) { const d = Math.hypot(x - L.x, z - L.z) / L.r; if (d < 1.5 && h < L.level + 2.5) return B.MARSH; }
  const farm = farmAt(x, z);
  if (farm > .5 && h < 30) return m > .55 ? B.FARM : B.OLIVE;
  if (h > 44) return m > .5 ? B.PINE : B.ROCK;
  if (m > .58) return h > 28 ? B.PINE : B.FOREST;
  if (m < .36) return B.SCRUB;
  return B.MEADOW;
}
function farmAt(x, z) {
  let f = 0;
  for (const p of placeList) { if (p.kind === 'landmark' || p.kind === 'sea') continue; const d = Math.hypot(x - p.x, z - p.z); const R = p.r * 6; if (d < R) f = Math.max(f, smooth(R, R * .4, d)); }
  return f + perlin(x / 200, z / 200) * .25;
}
export function roadAt(x, z) { const r = roadInfo(x, z); return r.d; }
export function waterLevelAt(x, z) {
  // the surface height of whatever water covers this point (sea 0, lakes and rivers their own), or null
  if (sceneryIn(x, z)) { const sw = sceneryWater(x, z, heightAt(x, z)); if (sw !== null) return sw; }
  for (const L of cellOf(idxLakes, x, z)) { const d = Math.hypot(x - L.x, z - L.z); if (d < L.r * 1.35) { const h = heightAt(x, z); if (h < L.level) return L.level; } }
  for (const r of cellOf(idxRivers, x, z)) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1]; const d = segD(x, z, a[0], a[1], b[0], b[1]), t = SEG_T;
      if (d < r.w * .5 + 2) return lerp(r.level[i], r.level[i + 1], t);
    }
  }
  return 0;
}

// ------------------------------------------------------------------ setup
export const placeList = [];
export const lakes = [], rivers = [], roads = [];
export function placePos(id) { const p = PLACES[id]; return p ? { x: p.x, z: p.z } : null; }

function settlePlace(id, p) {
  p.id = id; p.x = W(p.u); p.z = W(p.v);
  if (p.kind === 'sea') return;
  // gradient of the coast field: points inland
  const grad = (x, z) => { const e = 30; return [coastDist(x + e, z) - coastDist(x - e, z), coastDist(x, z + e) - coastDist(x, z - e)]; };
  let sd = coastDist(p.x, p.z);
  const want = p.coast ? 60 + p.r * .4 : Math.max(140, p.r + 80);
  for (let it = 0; it < 60 && (p.coast ? Math.abs(sd - want) > 12 : sd < want); it++) {
    const [gx, gz] = grad(p.x, p.z), L = Math.hypot(gx, gz) || 1, stepLen = Math.max(8, Math.min(120, Math.abs(sd - want) * .7));
    const dir = sd < want ? 1 : -1; p.x += gx / L * stepLen * dir; p.z += gz / L * stepLen * dir; sd = coastDist(p.x, p.z);
  }
  if (p.coast) {
    // walk seaward to find the dock spot
    const [gx, gz] = grad(p.x, p.z), L = Math.hypot(gx, gz) || 1; p.seaDir = Math.atan2(-gx / L, -gz / L);
    let dx = p.x, dz = p.z;
    for (let i = 0; i < 80 && coastDist(dx, dz) > -12; i++) { dx -= gx / L * 8; dz -= gz / L * 8; }
    p.dock = { x: dx, z: dz, ang: p.seaDir };
  }
}

// one road: its way (world points) and which of them it must pass through (hard); the bridges, the levels, the index
function layRoad(way, hard, extra) {
  const fine = resample(octiRoad(way, hard), 14); // round 23: straight runs in the 8 directions V walks (octiRoad, below)
  const raw = fine.map(([x, z]) => riverHeight(x, z));
  const hs = raw.map((_, i) => { let s = 0, c = 0; for (let k = -6; k <= 6; k++) { const j = Math.min(raw.length - 1, Math.max(0, i + k)); s += raw[j]; c++; } return Math.max(1.1, s / c); });
  // over rivers the road rises onto a bridge deck
  const bridges = [];
  for (let i = 0; i < fine.length; i++) {
    const [x, z] = fine[i]; const wl = waterLevelAt(x, z);
    if (wl > .01 || (coastDist(x, z) < 6)) { hs[i] = Math.max(hs[i], (wl || 0) + 1.4); bridges.push(i); }
  }
  const road = { pts: fine, h: hs, bridges, spans: [], ...extra };
  roads.push(road);
  // short river crossings become real bridges: the segments from the last dry sample to the next one keep the
  // river bed under them, and poi.js builds a stone bridge whose deck carries the road (a long lake crossing stays
  // a causeway)
  const brSeg = new Set();
  for (let k = 0; k < bridges.length;) {
    let e = k; while (e + 1 < bridges.length && bridges[e + 1] === bridges[e] + 1) e++;
    const a = bridges[k], b = bridges[e], mid = fine[(a + b) >> 1];
    if (b - a < 6 && a > 0 && b < fine.length - 1 && waterLevelAt(mid[0], mid[1]) > .01) {
      for (let i = a - 1; i <= b; i++) brSeg.add(i);
      road.spans.push({ a: a - 1, b: b + 1, level: Math.max(...bridges.slice(k, e + 1).map((i) => waterLevelAt(fine[i][0], fine[i][1]))) });
    }
    k = e + 1;
  }
  // Roy (round 19): a bridged stretch keeps the raw river bank while the bed beside it is smoothed over 170 m, so where
  // the two met the road broke off in a cliff (4 m by a perched river); the bed now eases into the bank over 4 samples
  for (const sp of road.spans) for (const [j, dir] of [[sp.a, -1], [sp.b, 1]]) for (let k = 0; k <= 4; k++) {
    const i = j + dir * k; if (i < 0 || i >= hs.length || (k && road.spans.some((o) => o !== sp && i >= o.a && i <= o.b))) break;
    hs[i] = Math.max(1.1, lerp(raw[j], hs[i], smooth(0, 4, k)));
  }
  for (let i = 0; i < fine.length - 1; i++) {
    const s = { ax: fine[i][0], az: fine[i][1], bx: fine[i + 1][0], bz: fine[i + 1][1], ha: hs[i], hb: hs[i + 1], road, br: brSeg.has(i) };
    addToIndex(idxRoads, s, Math.min(s.ax, s.bx) - 20, Math.min(s.az, s.bz) - 20, Math.max(s.ax, s.bx) + 20, Math.max(s.az, s.bz) + 20);
  }
  return road;
}
let ready = false;
export const terrainReady = () => ready;
// cores (Roy 29.10: "the game is too heavy for players' PCs, can we split the work across the CPU cores?"): every change
// made to the land, in order, as plain data (initTerrain and each add* below), so the chunk worker (chunkworker.js) holds
// the very same land and builds the chunks off the main thread, bit for bit what they are here. A change that can't be put
// as data (a function: a town ground's edge without its wall numbers, a biome hook without its spec) marks the journal bad
// and the chunks are built here, as before. (Bridge decks are not in it: no chunk's build reads them.)
export const journal = { list: [], bad: false, off: false };
let jDepth = 0; // (a change made inside another, addCanal's cuts, is replayed by that one)
function jot(e) { if (jDepth || journal.off) return; if (journal.bad) return; try { journal.list.push(structuredClone(e)); } catch (err) { journal.bad = true; journal.list.length = 0; } }
// the worker's side: one journal entry, done again (hooks: the biome hooks it knows by name, chunkworker.js)
export function replay(e, hooks = {}) {
  const [op, a] = e;
  if (op === 'init') initTerrain(); else if (op === 'flat') addFlat(...a); else if (op === 'road') addRoad(...a); else if (op === 'cut') addCut(...a);
  else if (op === 'pave') addPave(a); else if (op === 'canal') addCanal(...a); else if (op === 'field') addField(a); else if (op === 'cave') addCaveHill(...a);
  else if (op === 'town') { if (a.wall) a.r = (ang) => wallRadius(a.wall, ang) - a.wall.inset; addTownGround(a); }
  else if (op === 'hook') { const f = hooks[a.mod]; if (!f) throw new Error('no biome hook ' + a.mod); setBiomeHook(f(a.spec), a); }
  else throw new Error('journal: ' + op);
}
// a walled town's radius towards angle a (poi.js wallShape: an oval with a slow wobble), here so the worker draws the same edge
export const wallRadius = (K, a) => K.base * (1 + K.e * Math.cos(2 * (a - K.ph)) + K.j * Math.sin(3 * a + K.ph * 2));
export function initTerrain(onProgress = () => {}) {
  if (ready) return;
  jot(['init']);
  buildCoast(); onProgress(.3);
  for (const r of RANGES) {
    r.seg = r.pts.map(([u, v]) => [W(u), W(v)]); r.w = W(r.w);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of r.seg) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    addToIndex(idxRanges, r, x0 - r.w, z0 - r.w, x1 + r.w, z1 + r.w);
  }
  for (const [u, v, r] of PLAINS) { const p = { x: W(u), z: W(v), r: W(r) }; addToIndex(idxPlains, p, p.x - p.r, p.z - p.r, p.x + p.r, p.z + p.r); }
  for (const zn of ZONES) { zn.x = W(zn.u); zn.z = W(zn.v); zn.r = W(zn.r); addToIndex(idxZones, zn, zn.x - zn.r * 1.2, zn.z - zn.r * 1.2, zn.x + zn.r * 1.2, zn.z + zn.r * 1.2); }
  for (const [id, p] of Object.entries(PLACES)) { settlePlace(id, p); placeList.push(p); }
  onProgress(.45);
  for (const L of LAKES) {
    L.x = W(L.u); L.z = W(L.v); L.r = W(L.r); L.ph = hash2(L.x, L.z) * 6;
    let lo = Infinity; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; lo = Math.min(lo, baseHeight(L.x + Math.cos(a) * L.r * 1.1, L.z + Math.sin(a) * L.r * 1.1)); }
    L.level = Math.max(1.2, Math.min(lo, baseHeight(L.x, L.z) + 3) - .4);
    lakes.push(L); addToIndex(idxLakes, L, L.x - L.r * 2, L.z - L.r * 2, L.x + L.r * 2, L.z + L.r * 2);
  }
  onProgress(.55);
  for (const R0 of RIVERS) {
    const pts = densify(R0.pts.map(([u, v]) => [W(u), W(v)]), 40);
    // meander a little
    for (let i = 1; i < pts.length - 1; i++) { const n = perlin(i * .09 + R0.w, R0.w) * 28; const a = pts[i - 1], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; pts[i][0] += -dz / L * n; pts[i][1] += dx / L * n; }
    const level = pts.map(([x, z]) => lakeHeight(x, z) - 1.1);
    let run = Infinity; for (let i = 0; i < level.length; i++) { run = Math.min(run, level[i]); level[i] = Math.max(run, .05); }
    // the mouth meets the sea
    const n = level.length; for (let i = 0; i < n; i++) if (coastDist(pts[i][0], pts[i][1]) < 0) level[i] = 0;
    const r = { id: R0.id, w: R0.w, pts, level };
    // a joining river must end at the level of the one it joins
    rivers.push(r);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    addToIndex(idxRivers, r, x0 - 60, z0 - 60, x1 + 60, z1 + 60);
  }
  const ach = rivers.find((r) => r.id === 'acheron'), coc = rivers.find((r) => r.id === 'cocytus');
  if (ach && coc) { const end = coc.pts[coc.pts.length - 1]; let best = 0, bd = Infinity; ach.pts.forEach((p, i) => { const d = Math.hypot(p[0] - end[0], p[1] - end[1]); if (d < bd) { bd = d; best = i; } }); const L = ach.level[best]; for (let i = 0; i < coc.level.length; i++) coc.level[i] = Math.max(coc.level[i], L); coc.level[coc.level.length - 1] = L; }
  onProgress(.65);
  for (const R0 of ROADS) layRoad(R0.map((w) => (typeof w === 'string' ? [PLACES[w].x, PLACES[w].z] : [W(w[0]), W(w[1])])), R0.map((w, i) => typeof w === 'string' || i === R0.length - 1));
  defineScenery({ nat: roadHeight, perlin, hash2 }); // the early-area scenery: after the roads (it keeps off them), before the rugged country (buildClear keeps crags off it)
  buildClear(); // rugged country starts only now: nothing above (road levels, lakes, rivers) ever sees a crag
  onProgress(.8);
  ready = true;
}
// flat building pads: towns, landmarks, camps. h defaults to the ground height there (never below the shore).
export function addFlat(x, z, r, fall = 14, h = null) {
  jot(['flat', [x, z, r, fall, h]]);
  const f = { x, z, r, fall, h: h ?? Math.max(1.4, roadHeight(x, z)) };
  addToIndex(idxFlat, f, x - r - fall, z - r - fall, x + r + fall, z + r + fall);
  return f;
}
// BETA ONLINE JOBS, phase 6 (Roy's brief 28.10: "roads from the main roads to the four halls, online only"): a road laid after
// initTerrain and before the land streams (js/online/jobplaces.js; never called in the campaign). way: world points, the first
// on a main road; the rugged country keeps off it as off every road (buildClear again). Its `spur` keeps the online spawn
// (online/play.js) off it.
export function addRoad(way, extra = {}) {
  jot(['road', [way, extra]]);
  const road = layRoad(way, way.map((_, i) => i === way.length - 1), { spur: true, ...extra });
  buildClear(); return road;
}
export function rawGround(x, z) { return roadHeight(x, z); }
export function inWorld(x, z) { return Math.abs(x) < HALF - 120 && Math.abs(z) < HALF - 120; }
export const LAKES_LIST = lakes, RIVERS_LIST = rivers;
// water covering a ground point (h = ground height, sd = coast distance): its surface level, or null for dry land
export function waterAt(x, z, h, sd) {
  { const sw = sceneryWater(x, z, h); if (sw !== null) return sw; } // (sceneryland.js: the streams, plunge pools and brooks of the early scenery)
  for (const L of cellOf(idxLakes, x, z)) { const d = Math.hypot(x - L.x, z - L.z); if (d < L.r * 1.45 && h < L.level) return L.level; }
  for (const r of cellOf(idxRivers, x, z)) {
    let best = Infinity, lvl = 0;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      if (Math.abs(x - a[0]) > r.w + 50 && Math.abs(x - b[0]) > r.w + 50) continue;
      const d = segD(x, z, a[0], a[1], b[0], b[1]), t = SEG_T; if (d < best) { best = d; lvl = lerp(r.level[i], r.level[i + 1], t); }
    }
    if (best < r.w * .5 + 4 && h < lvl) return lvl;
  }
  if (h < 0 && sd < 40) return 0;
  return null;
}
// cut a rectangular chasm into the ground (local box rotated by rot), `depth` below the surrounding pad
export function addCut(x, z, hw, hd, rot, bottom) {
  jot(['cut', [x, z, hw, hd, rot, bottom]]);
  const c = { x, z, hw, hd, c: Math.cos(rot), s: Math.sin(rot), bottom, cut: true };
  const R = Math.hypot(hw, hd) + 4;
  addToIndex(idxFlat, c, x - R, z - R, x + R, z + R);
  return c;
}

// ------------------------------------------------------------------ city paving, bridge decks and canals
// Paved ground (squares, streets): discs {x, z, r}, strips {ax, az, bx, bz, w} and rectangles {x, z, hw, hd, rot} (a
// square agora; local x = dx cos + dz sin). paveAt is how far inside the nearest paving a point lies (negative outside),
// which the ground shader turns into cobbles.
export function addPave(p) {
  jot(['pave', p]);
  if (p.r != null) addToIndex(idxPave, p, p.x - p.r, p.z - p.r, p.x + p.r, p.z + p.r);
  else if (p.hw != null) { p.c = Math.cos(p.rot || 0); p.s = Math.sin(p.rot || 0); const R = Math.hypot(p.hw, p.hd) + 1; addToIndex(idxPave, p, p.x - R, p.z - R, p.x + R, p.z + R); }
  else addToIndex(idxPave, p, Math.min(p.ax, p.bx) - p.w, Math.min(p.az, p.bz) - p.w, Math.max(p.ax, p.bx) + p.w, Math.max(p.az, p.bz) + p.w);
  return p;
}
export function paveAt(x, z) {
  let best = -99;
  for (const p of cellOf(idxPave, x, z)) {
    let e;
    if (p.r != null) e = p.r - Math.hypot(x - p.x, z - p.z);
    else if (p.hw != null) { const dx = x - p.x, dz = z - p.z; e = Math.min(p.hw - Math.abs(dx * p.c + dz * p.s), p.hd - Math.abs(-dx * p.s + dz * p.c)); }
    else e = p.w * .5 - segD(x, z, p.ax, p.az, p.bx, p.bz);
    if (e > best) best = e;
  }
  return best;
}
// Walkable decks above the ground (bridges): a box (half sizes hw across, hd along local z, turned by rot like addCut)
// whose top height is y(lz). deckAt returns that height, or null off every deck.
// Road stairs (chunks.js roadFlights) are decks too, one per tread, marked step and kept in a fine grid of their own (the
// 600 m index would hold hundreds of them per cell): deckAt.step says whether the last hit was one, and noSteps looks
// past them (for laying out the stairs themselves, so no road's stairs depend on another's)
const STEPS = new Map(), SG = 8;
export function addDeck(d) {
  d.c = Math.cos(d.rot); d.s = Math.sin(d.rot);
  const R = Math.hypot(d.hw, d.hd) + 1;
  if (d.step) {
    for (let i = Math.floor((d.x - R) / SG); i <= Math.floor((d.x + R) / SG); i++) for (let j = Math.floor((d.z - R) / SG); j <= Math.floor((d.z + R) / SG); j++) {
      const k = i * 65536 + j; let a = STEPS.get(k); if (!a) STEPS.set(k, (a = [])); a.push(d);
    }
  } else addToIndex(idxDeck, d, d.x - R, d.z - R, d.x + R, d.z + R);
  return d;
}
const inDeck = (d, x, z) => { const dx = x - d.x, dz = z - d.z, lx = dx * d.c + dz * d.s, lz = -dx * d.s + dz * d.c; return Math.abs(lx) <= d.hw && Math.abs(lz) <= d.hd ? d.y(lz, lx) : null; };
export function deckAt(x, z, noSteps) {
  deckAt.step = false;
  for (const d of cellOf(idxDeck, x, z)) { const y = inDeck(d, x, z); if (y != null) return y; }
  if (noSteps) return null;
  const a = STEPS.get(Math.floor(x / SG) * 65536 + Math.floor(z / SG));
  if (a) for (const d of a) { const y = inDeck(d, x, z); if (y != null) { deckAt.step = true; return y; } }
  return null;
}
// A canal: water along a polyline at the given levels (one per point), cut into whatever pad the town flattened, so the
// water stays even inside a square. It joins the river list, so the water mesh and its flow pick it up.
export function addCanal(id, pts, w, level) {
  jot(['canal', [id, pts, w, level]]); jDepth++; try { return addCanal0(id, pts, w, level); } finally { jDepth--; }
}
function addCanal0(id, pts, w, level) {
  const r = { id, w, pts, level, canal: true };
  rivers.push(r);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  addToIndex(idxRivers, r, x0 - 60, z0 - 60, x1 + 60, z1 + 60);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    addCut((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, w / 2, L / 2 + w / 2, Math.atan2(-dx / L, dz / L), Math.min(level[i], level[i + 1]) - 1.7).low = true;
  }
  return r;
}

// ------------------------------------------------------------------ farmland (paint only)
// Fields round the towns: rotated rectangles {x, z, hw, hd, rot, kind} that only change the ground's colour (chunks.js)
// and keep wild trees out of them. Heights, roads and walking stay as they were. A 64 m grid keeps the lookup cheap.
const FIELDS = new Map(), FG = 64;
export const fieldList = [];
export function addField(f) {
  jot(['field', f]);
  f.c = Math.cos(f.rot); f.s = Math.sin(f.rot); fieldList.push(f);
  const R = Math.hypot(f.hw, f.hd);
  for (let i = Math.floor((f.x - R) / FG); i <= Math.floor((f.x + R) / FG); i++) for (let j = Math.floor((f.z - R) / FG); j <= Math.floor((f.z + R) / FG); j++) {
    const k = i * 8192 + j; let a = FIELDS.get(k); if (!a) FIELDS.set(k, (a = [])); a.push(f);
  }
  return f;
}
// the field under a point and the point in its local frame (lx across, lz along its rows), or null
export function fieldAt(x, z) {
  const a = FIELDS.get(Math.floor(x / FG) * 8192 + Math.floor(z / FG)); if (!a) return null;
  for (const f of a) {
    const dx = x - f.x, dz = z - f.z, lx = dx * f.c + dz * f.s, lz = -dx * f.s + dz * f.c;
    if (Math.abs(lx) <= f.hw && Math.abs(lz) <= f.hd) { fieldAt.lx = lx; fieldAt.lz = lz; return f; }
  }
  return null;
}

// ------------------------------------------------------------------ town ground (paint only)
// Inside a town the ground between the houses is trodden earth and courtyard stone, not lawn: {x, z, R, r(a), soft}
// regions (r: the edge's distance at angle a, at most R; soft: how wide the edge blends into the grass outside).
const TGROUND = [];
export function addTownGround(q) { if (q.r && !q.wall) journal.bad = true; else jot(['town', q.r ? { ...q, r: null } : q]); q.soft ??= 4; TGROUND.push(q); return q; }
export function townGroundAt(x, z) {
  for (const q of TGROUND) {
    const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > q.R * q.R) continue;
    const e = (q.r ? q.r(Math.atan2(dz, dx)) : q.R) - Math.hypot(dx, dz); if (e > 0) return Math.min(1, e / q.soft);
  }
  return 0;
}
