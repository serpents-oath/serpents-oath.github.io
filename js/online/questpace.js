// BETA ONLINE JOBS: how long a quest takes to play, estimated from the game's own numbers (pure arithmetic: node reads it for
// the tests, the browser the same file). The Herald's Road's estimate (jobs/mobility_quest.js PACE_MIN) made general, for the
// skill economy's quests (Roy 30.10: a lesson ~3.5 h, an ultimate's trial ~2 h; skillecon.js, lessons_t2.js, ult_long.js).
//   run      entities.js BASE_SPEED 5.4 m/s x 1.65 running = 8.9 m/s; roads wind, so a straight line x 1.3 (no fast travel)
//   a kill   tests/pacing_sim.mjs: ~5 blows a level-matched foe; online foes x1.5 health (online/mobs.js HP_MUL); the area's
//            level (online/levels.js ANCHORS) sets the seconds a kill, the walk to the next included: 10 s in the 20s, 14 s in
//            the 30s, 18 s at 41-44, 21 s at 45-60, 22 s above (the Herald's Road's own: Boeotia 10, Parnassus 14, Elis 21)
//   a talk   1 min (the lines, finding the person in town)
//   a mark   a shrine, a chest's spot, a landmark: the walk out from the place's centre, 1.5 min of packs met on the way, the use
//   a chest  its guards: 40 s an elite, 15 s a common one
//   collect  n items at 45% a hunted foe (quests.js collect): n / .45 kills at the area's seconds
//   a boss   ~4 min of a fight, and one failed try allowed (+4 min)
//   back     the road home to the master in the hall, and the talk
// tests/skill_economy.mjs "pace" checks PLACE (u, v, level) against terrain.js PLACES, jobplaces.js HALLS and levels.js ANCHORS.
export const RUN = 8.9, WIND = 1.3, HALF = 5018, COLLECT_P = .45;
// the places these quests use: u, v where the built world puts them (terrain.js PLACES, as chunkworker.js nudges a few onto their
// land: Iolkos, Knossos, Zakros, Rhodes, Samos), the area level (online/levels.js ANCHORS); the four halls (jobplaces.js HALLS x / z)
export const PLACE = {
  elaia: [.228, -.035, 4], athenai: [.07, -.035, 8], korinthos: [-.135, .055, 18], thebai: [-.12, -.235, 27], delphoi: [-.245, -.17, 37],
  omphalos: [-.272, -.152, 39], naupaktos: [-.45, -.05, 44], olympia: [-.43, .2, 45], sparta: [-.29, .36, 47], gytheion: [-.215, .47, 50],
  pylos: [-.49, .34, 52], iolkos: [.137, -.524, 52], larisa: [-.12, -.53, 57], trikka: [-.33, -.55, 62], chania: [-.2, .685, 66],
  knossos: [.115, .651, 68], labyrinth: [.145, .725, 74], dion: [-.115, -.745, 76], zakros: [.385, .740, 78], rhodos: [.748, .478, 92],
  samos: [.712, .061, 150], acheron: [.186, -.288, 16], olympus: [-.22, -.80, 275], ithaca: [-.79, -.21, 160], hephaistia: [.49, -.68, 215], thera: [.555, .395, 235],
  // the lessons of jobs 3-5 (jobs/lessons_kit.js): the far mainland, the islands and the hardest places
  pella: [0, -.865, 80], dodona: [-.55, -.6, 105], naxos: [.469, .07, 110], kos: [.75, .24, 115], mykonos: [.5, -.04, 120], kastoria: [-.645, -.705, 130],
  chios: [.628, -.323, 170], kerkyra: [-.789, -.6, 175], mytilene: [.615, -.481, 190], gorgon: [.205, .505, 255], hesperides: [-.914, -.4, 290],
  noreturn: [.283, .311, 130], // (the Island of No Return: the rogue's and the mage's job-3 lessons, jobs/lessons_kit_rm.js)
  marathon: [1000 / HALF, 150 / HALF, 5], grove: [1080 / HALF, -640 / HALF, 5], den: [760 / HALF, -60 / HALF, 5], hecate: [680 / HALF, -400 / HALF, 5],
};
export const HALL_OF_MASTER = { kallimachos: 'marathon', atalanta: 'grove', teucer: 'grove', autolycus: 'den', circe: 'hecate', iaso: 'hecate' };
export const killSecs = (L) => (L <= 30 ? 10 : L <= 40 ? 14 : L <= 44 ? 18 : L <= 60 ? 21 : 22);
export const far = (a, b) => { const A = PLACE[a], B = PLACE[b]; return Math.hypot(A[0] - B[0], A[1] - B[1]) * HALF * WIND / RUN / 60; };
const ring = (r) => r * WIND / RUN / 60 + 1.5 + .3;
const placeOf = (s) => s.at || s.who?.place || null;
// one step's minutes (the walk to its place not included)
export function stepMin(s) {
  if (s.k === 'talk') return 1;
  if (s.k === 'use') return ring(((s.r0 ?? 0) + (s.r1 ?? 40)) / 2);
  if (s.k === 'kill') return s.n * killSecs(PLACE[s.at][2]) / 60 + 1;
  if (s.k === 'collect') return s.n / COLLECT_P * killSecs(PLACE[s.at][2]) / 60 + 1; // (js/questitems.js: a hunted foe drops it at `drop`, the lessons' COLLECT_P)
  if (s.k === 'visit') return ring(170) - 1;
  if (s.k === 'chest') return ring(((s.r0 ?? 0) + (s.r1 ?? 40)) / 2) + 1 + (s.guards || []).reduce((n, x) => n + x.n * (x.elite ? 40 : 15) / 60, 0);
  if (s.k === 'ext' && (s.boss || s.foe || s.fight || s.id === 'elite' || s.id === 'champion')) return ring(((s.r0 ?? 60) + (s.r1 ?? 150)) / 2) - 1.5 + 8;
  if (s.k === 'ext' && s.id === 'back') return 1;
  return 1;
}
// the whole quest, from the giver's hall and back to it: { total, stages: [minutes a stage (the walk into it included)], walk }
export function questMin(steps, from) {
  let at = from, total = 0, walk = 0; const stages = {};
  for (const s of steps) {
    const p = s.k === 'ext' && s.id === 'back' ? from : placeOf(s);
    const w = p && p !== at && PLACE[p] && PLACE[at] ? far(at, p) : 0; if (p && PLACE[p]) at = p;
    const m = w + stepMin(s); total += m; walk += w;
    const st = s.stage || 0; stages[st] = (stages[st] || 0) + m;
  }
  return { total: Math.round(total), walk: Math.round(walk), stages: Object.keys(stages).sort().map((k) => Math.round(stages[k])) };
}
