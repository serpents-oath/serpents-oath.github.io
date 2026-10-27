// Round 33 (NPC, Roy's "NPC Design System Addendum"): the people of the world as data.
//
// REGIONS     which land each town belongs to: its crowd pool and its folk's regional kit (cast.js RLOOK, folk.js pools),
//             its climate and look in a line. Story places and towns not listed are Attica's (the mainland kit).
// ARCHETYPES  one entry per townsfolk role (the stable id poi.js plans with): its model (a cast.js maker, given the
//             citizen's seed, the town's colour and land), the name title and map colour, its dialogue pool (poi.js LINES
//             keys; the lines themselves stay with the dialogue, apart from the model), its interaction, collision and
//             scale, its shop if it keeps one, its behaviour (home spot, work loop, how it notices V, whether it is out at
//             night), its voice for the chatter, and how much a look may vary. Named and story people are not here: they
//             keep their own makers and ids (cast.js CAST, story.js); a role's model never touches a quest id, a shop
//             or a name, which poi.js and quests.js keep on the citizen's id.
// Behaviour   attend(): when to glance at V (not always: a look as she comes near, then back to what they were doing,
//             again if she stays close), pose(): the work loops and idle stances layered over the shared animation
//             (models.js animateRig): hammering, sweeping, reaping, trading, mending nets, reading, standing watch,
//             leaning on a staff, praying; and the talk gestures (each citizen has their own way of talking with the
//             hands). Arms holding something (r.holds) are left to the hold.
import { makeVillager, makeBlacksmith, makeFisherman, makeShepherd, makeElder, makeTemplePriest, makeWeaponsmith, makeArmourer, makeTrader, makeAlchemist, makeCrafter, makeGuard, makeScholar, makeFarmer } from './cast.js';

const L = (he, en) => ({ he, en });

// ---------------------------------------------------------------- lands
export const REGIONS = {
  attica: { pool: 'attica', name: L('אטיקה והיבשה', 'Attica and the mainland'), climate: 'warm', look: 'the kit as it was: chitons, peploi, himatia, olive and ochre, sandals' },
  isles: { pool: 'isles', name: L('האיים', 'The isles'), climate: 'sea', look: 'sun-bleached linen and sea blues, sailors in exomis and felt caps, veiled women, bare feet',
    towns: ['naxos', 'mykonos', 'samos', 'chios', 'mytilene', 'kos', 'thera', 'rhodos', 'hephaistia', 'ithaca', 'kerkyra'] },
  crete: { pool: 'crete', name: L('כרתים', 'Crete'), climate: 'warm', look: 'Minoan: kilts and rolled belts, flounced skirts, long black locks, bright red, saffron and blue',
    towns: ['knossos', 'chania', 'zakros'] },
  north: { pool: 'north', name: L('הצפון', 'The north'), climate: 'cold', look: 'wool in browns and greens, long sleeves, boots, cloaks, the kausia, herders in fleece',
    towns: ['larisa', 'trikka', 'iolkos', 'pella', 'kastoria', 'dion', 'dodona'] },
  sparta: { pool: 'sparta', name: L('לקוניה', 'Laconia'), climate: 'dry', look: 'short tunics and the crimson cloak, long-haired bearded men, the short peplos, bronze',
    towns: ['sparta', 'gytheion'] },
};
const TOWN_REGION = {};
for (const [id, R] of Object.entries(REGIONS)) for (const t of R.towns || []) TOWN_REGION[t] = id;
// the land of a town (or of a farm crowd 'farm_<town>', or a hamlet named after its town)
export function regionOf(id) { const k = String(id || '').replace(/^farm_/, ''); return TOWN_REGION[k] || 'attica'; }

// ---------------------------------------------------------------- roles
// behavior: home   where the citizen keeps to (poi.js homeSpot keys)
//           work   the loop played at that spot (pose below), share how much of the time
//           glance how near V must come before they look up (busy hands look up later); turn: face her if she lingers
//           night  out after dark (the rest go home)
const B = (o) => ({ glance: 6, turn: true, night: false, ...o });
export const ARCHETYPES = {
  villager: { faction: 'townsfolk', model: (f, S, tint, reg) => makeVillager(f.seed, reg === 'attica' ? undefined : reg), title: null, color: '#cdbb98', lines: 'general', voice: 'folk', variation: 'region',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'doors', wander: true, chat: true }) },
  elder: { faction: 'townsfolk', model: () => makeElder(), title: [' הזקן', ' the Elder', ' הזקנה', ' the Elder'], color: '#d8a84e', lines: 'elder', voice: 'old', variation: 'fixed',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'doors', wander: true, chat: true, work: 'lean', share: .5 }) },
  smith: { faction: 'townsfolk', model: () => makeBlacksmith(), title: [' הנפח', ' the Smith', ' הנפחית', ' the Smith'], color: '#e07a3a', lines: 'smith', voice: 'folk', variation: 'fixed',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .36, h: 2 }, behavior: B({ home: 'forge', work: 'hammer', share: .72, glance: 3.5 }) },
  fisher: { faction: 'townsfolk', model: () => makeFisherman(), title: [' הדייג', ' the Fisherman', ' הדייגת', ' the Fisherwoman'], color: '#5aa0dc', lines: 'fisher', voice: 'folk', variation: 'fixed',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'shore', work: 'mend', share: .6, glance: 4.5, night: true }) },
  shepherd: { faction: 'townsfolk', model: () => makeShepherd(), title: [' הרועה', ' the Shepherd', ' הרועה', ' the Shepherdess'], color: '#a2c050', lines: 'shepherd', voice: 'folk', variation: 'fixed',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'out', work: 'lean', share: .7, chat: true }) },
  merchant: { faction: 'market', model: (f, S, tint, reg) => makeVillager(f.seed, reg === 'attica' ? undefined : reg), title: [' הסוחר', ' the Merchant', ' הסוחרת', ' the Merchant'], color: '#e0b048', lines: 'merchant', voice: 'folk', variation: 'region',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'stall', work: 'trade', share: .8, glance: 8 }) },
  priest: { faction: 'temple', shop: 'priest', model: (f, S, tint) => makeTemplePriest(f.seed, tint), title: [' הכוהן', ' the Priest', ' הכוהנת', ' the Priestess'], color: '#8ad0ff', lines: 'priest', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'trade', work: 'pray', share: .25, night: true }) },
  weaponsmith: { faction: 'market', shop: 'weaponsmith', model: (f, S, tint) => makeWeaponsmith(f.seed, tint), title: [' מוכר הנשק', ' the Weaponsmith', ' מוכרת הנשק', ' the Weaponsmith'], color: '#ff6a3a', lines: 'smith', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'trade', work: 'trade', share: .5, glance: 8, night: true }) },
  armourer: { faction: 'market', shop: 'armourer', model: (f, S, tint) => makeArmourer(f.seed, tint), title: [' השריונאי', ' the Armourer', ' השריונאית', ' the Armourer'], color: '#9ae06a', lines: 'merchant', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .34, h: 1.9 }, behavior: B({ home: 'trade', work: 'guard', share: .4, glance: 8, night: true }) },
  trader: { faction: 'market', shop: 'trader', model: (f, S, tint) => makeTrader(f.seed, tint), title: [' הסוחר הנודד', ' the Trader', ' הסוחרת הנודדת', ' the Trader'], color: '#d08aff', lines: 'merchant', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .34, h: 1.9 }, behavior: B({ home: 'trade', work: 'trade', share: .5, glance: 8, night: true }) },
  alchemist: { faction: 'market', shop: 'alchemist', model: (f, S, tint) => makeAlchemist(f.seed, tint), title: [' האלכימאי', ' the Alchemist', ' האלכימאית', ' the Alchemist'], color: '#4adcb4', lines: 'general', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'trade', work: 'read', share: .3, glance: 8, night: true }) },
  // BETA ONLINE (Roy 27.10): the artificer who crafts high-level gear from the materials of high-level monsters; poi.js plans her
  // in every town and village ONLINE ONLY (js/online/craft/), so the campaign's folk are exactly as they were
  crafter: { faction: 'market', shop: 'crafter', online: true, model: (f, S, tint) => makeCrafter(f.seed, tint), title: [' האומן', ' the Artificer', ' האומנית', ' the Artificer'], color: '#ff9a4a', lines: 'smith', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'trade', work: 'hammer', share: .45, glance: 8, night: true }) },
  acolyte: { faction: 'temple', model: (f, S, tint) => makeTemplePriest(f.seed, tint, { broom: true }), title: [' שומר המקדש', ' the Temple Keeper', ' שומרת המקדש', ' the Temple Keeper'], color: '#f0d890', lines: 'acolyte', voice: 'folk', variation: 'uniform',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'temple', work: 'sweep', share: .6, glance: 5, night: true }) },
  // round 33 (NPC): the watch, the stoa's scholar and the village field hand
  guard: { faction: 'watch', model: (f, S, tint, reg) => makeGuard(f.seed, tint, reg), title: [' השומר', ' of the Watch', ' השומרת', ' of the Watch'], color: '#c8c0b0', lines: 'guard', voice: 'folk', variation: 'region',
    interact: { r: 2.3, h: 2.6 }, collide: { r: .36, h: 2 }, behavior: B({ home: 'gate', work: 'guard', share: .7, patrol: true, glance: 5, turn: false, night: true }) },
  scholar: { faction: 'stoa', model: (f, S, tint, reg) => makeScholar(f.seed, reg), title: [' הפילוסוף', ' the Philosopher', ' הפילוסופית', ' the Philosopher'], color: '#b8c8e8', lines: 'scholar', voice: 'old', variation: 'seed',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'seat', work: 'read', share: .6, chat: true, glance: 4 }) },
  farmer: { faction: 'townsfolk', model: (f, S, tint, reg) => makeFarmer(f.seed, reg), title: [' האיכר', ' the Farmer', ' האיכרה', ' the Farmer'], color: '#c8b060', lines: 'farmer', voice: 'folk', variation: 'seed',
    interact: { r: 2.3, h: 2.5 }, collide: { r: .32, h: 1.85 }, behavior: B({ home: 'out', work: 'reap', share: .7, glance: 4 }) },
};
for (const [id, A] of Object.entries(ARCHETYPES)) A.id = id;
export const archetype = (role) => ARCHETYPES[role] || ARCHETYPES.villager;
// the roles a town plans (poi.js planFolk), appended after the older roles so every older citizen keeps their seed and id:
// two of the watch in a walled town, a scholar in the cities of learning, a farmer in an inland village
const SCHOLAR_TOWNS = new Set(['athenai', 'thebai', 'delphoi', 'kos', 'epidauros', 'pella', 'olympia']);
export function extraRoles(S) {
  const out = [];
  if (S.big >= 2) out.push('guard', 'guard');
  if (SCHOLAR_TOWNS.has(S.id)) out.push('scholar');
  if (S.big === 1 && !S.p?.coast) out.push('farmer');
  return out;
}

// ---------------------------------------------------------------- checks (dev): every role complete, every reference real
export function validateArchetypes(lines) {
  const bad = [];
  for (const [id, A] of Object.entries(ARCHETYPES)) {
    if (typeof A.model !== 'function') bad.push(id + ': no model');
    if (A.title && (A.title.length !== 4 || A.title.some((t) => typeof t !== 'string'))) bad.push(id + ': title needs he/en, m/f');
    if (lines && !lines[A.lines]) bad.push(id + ': no lines "' + A.lines + '"');
    if (A.behavior.work && !POSES[A.behavior.work]) bad.push(id + ': no work pose "' + A.behavior.work + '"');
  }
  for (const [id, R] of Object.entries(REGIONS)) if (!R.pool) bad.push('region ' + id + ': no pool');
  if (bad.length) console.warn('npcs.js archetypes:', bad.join('; '));
  return bad;
}

// ---------------------------------------------------------------- noticing V
// npc.att: { on: looking now, t: time left, cd: before the next look }. A look when she comes within glance range, for
// a few seconds; then back to their business until a cool-down passes; while she stands close by (her talk range) they
// keep looking, and an idle one with the turn flag turns to face her after a moment.
export function attend(npc, dt, P, dP, playerStill) {
  const A = archetype(npc.role).behavior, at = npc.att ||= { on: false, t: 0, cd: Math.random() * 2, near: 0 };
  at.cd -= dt;
  const busy = npc.mode === 'work', R = busy ? A.glance * .6 : A.glance;
  if (!P || dP > R) { at.on = false; at.near = 0; return null; }
  if (dP < 2.4) at.near += playerStill ? dt : dt * .3; else at.near = 0;
  if (at.near > 1.2) { at.on = true; at.t = 1; } // she is standing with them
  else if (at.on) { if ((at.t -= dt) <= 0) { at.on = false; at.cd = 5 + Math.random() * 6; } }
  else if (at.cd <= 0) { at.on = true; at.t = 2.2 + Math.random() * 1.8; }
  npc.turnTo = A.turn && at.near > 2 && !busy && npc.mode !== 'sit' ? P : null;
  return at.on ? P : null;
}

// ---------------------------------------------------------------- poses layered over the shared animation
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const holds = (r) => { const s = { L: !!(r.shield || r.tongs || r.fish), R: !!(r.staff || r.spear || r.broom || r.hammer || r.blade || r.rod || r.crook) }; for (const h of r.holds || []) s[h.side] = true; return s; }; // hands that are busy holding something
// each pose: (r, t, k, H) sets joint rotations toward its own targets by weight k (0..1) at time t; H: which hands hold
const mix = (o, p, v, k) => { o[p] += (v - o[p]) * k; }; // a joint the shared animation poses every frame: blended over it
const setR = (o, p, v, k) => { o[p] = v * k; }; // one it leaves alone (elbows, splay, head tilt): set from rest (0), so it comes back as the pose fades
export const POSES = {
  hammer: null, // the smith's own loop (poi.js: the strike pose of animateRig)
  sweep(r, t, k, H) { // both hands on the broom, swept side to side in front, the body turning with it
    const s = Math.sin(t * 2.6);
    mix(r.torso.rotation, 'y', s * .28, k); mix(r.torso.rotation, 'x', .22, k);
    { mix(r.armR.rotation, 'x', -.55 + s * .12, k); mix(r.armR.rotation, 'z', -.1 + s * .3, k); setR(r.elbowR.rotation, 'x', -.5, k); }
    if (!H.L) { mix(r.armL.rotation, 'x', -.8 + s * .1, k); mix(r.armL.rotation, 'z', .35 + s * .2, k); setR(r.elbowL.rotation, 'x', -.9, k); }
    mix(r.head.rotation, 'x', .3, k);
  },
  reap(r, t, k, H) { // bent to the crop, the sickle hand sweeping low, the other gathering
    const s = Math.sin(t * 2.2), c = Math.max(0, Math.cos(t * 2.2));
    mix(r.torso.rotation, 'x', .45, k); mix(r.torso.rotation, 'y', s * .2, k); mix(r.head.rotation, 'x', .25, k);
    mix(r.hip.position, 'y', .86, k);
    if (!(r.holds || []).some((h) => h.side === 'R')) { mix(r.armR.rotation, 'x', -.9 - c * .3, k); mix(r.armR.rotation, 'z', s * .55, k); setR(r.elbowR.rotation, 'x', -.35, k); }
    if (!H.L) { mix(r.armL.rotation, 'x', -1.0, k); setR(r.elbowL.rotation, 'x', -.6 - c * .3, k); }
  },
  trade(r, t, k, H) { // a hand held out with the goods, now and then a wave to the street, the head turning to call out
    const ph = (t % 7) / 7, call = ph > .7 ? Math.sin((ph - .7) / .3 * Math.PI) : 0;
    if (!H.L) { mix(r.armL.rotation, 'x', -.55, k); setR(r.elbowL.rotation, 'x', -1.05 + Math.sin(t * 1.3) * .08, k); }
    if (!H.R) { mix(r.armR.rotation, 'x', -.3 - call * 1.9, k); mix(r.armR.rotation, 'z', .15 + call * .35, k); setR(r.elbowR.rotation, 'x', -.3 - call * .6, k); }
    mix(r.head.rotation, 'y', Math.sin(t * .45) * .45, k * .6);
  },
  mend(r, t, k, H) { // stooped over the net in the hands, fingers working
    mix(r.torso.rotation, 'x', .3, k); mix(r.head.rotation, 'x', .35, k);
    if (!H.L) { mix(r.armL.rotation, 'x', -.55 + Math.sin(t * 5) * .05, k); mix(r.armL.rotation, 'z', .25, k); setR(r.elbowL.rotation, 'x', -1.1, k); }
    if (!H.R) { mix(r.armR.rotation, 'x', -.55 + Math.sin(t * 5 + 1.6) * .05, k); mix(r.armR.rotation, 'z', -.25, k); setR(r.elbowR.rotation, 'x', -1.1, k); }
  },
  read(r, t, k, H) { // head bowed to the page, a slow nod as the eye runs down it, a weight shift
    mix(r.head.rotation, 'x', .38 + Math.sin(t * .7) * .06, k); mix(r.head.rotation, 'y', Math.sin(t * .35) * .12, k);
    mix(r.torso.rotation, 'x', .08, k);
    if (!H.L) { mix(r.armL.rotation, 'x', -.65, k); setR(r.elbowL.rotation, 'x', -1.2, k); mix(r.armL.rotation, 'z', .2, k); }
    if (!H.R) { mix(r.armR.rotation, 'x', -.65, k); setR(r.elbowR.rotation, 'x', -1.2, k); mix(r.armR.rotation, 'z', -.2, k); }
  },
  guard(r, t, k, H) { // at attention: chest out, feet set apart, the spear upright at the side; the eyes sweep the street
    mix(r.torso.rotation, 'x', -.05, k);
    setR(r.legL.rotation, 'z', -.07, k); setR(r.legR.rotation, 'z', .07, k);
    if (!(r.holds || []).some((h) => h.side === 'R')) { mix(r.armR.rotation, 'x', -.18, k); mix(r.armR.rotation, 'z', .1, k); setR(r.elbowR.rotation, 'x', -.75, k); }
    if (!H.L) { mix(r.armL.rotation, 'x', -.35, k); setR(r.elbowL.rotation, 'x', -1.0, k); }
    mix(r.head.rotation, 'y', Math.sin(t * .3) * .55 * (Math.sin(t * .11) > 0 ? 1 : .2), k * .7);
  },
  lean(r, t, k, H) { // the weight on a staff or crook: shoulders forward, the staff hand up at the chest, a slow sway
    mix(r.torso.rotation, 'x', .12, k); mix(r.hip.rotation, 'z', Math.sin(t * .4) * .04, k);
    if (!H.R) { mix(r.armR.rotation, 'x', -.5, k); setR(r.elbowR.rotation, 'x', -.55, k); }
    if (!H.L) { mix(r.armL.rotation, 'x', -.2, k); setR(r.elbowL.rotation, 'x', -.3, k); }
  },
  pray(r, t, k, H) { // now and then the palms lifted to the sky, the face raised, then lowered again
    const ph = (t % 16) / 16, up = ph < .3 ? Math.sin(ph / .3 * Math.PI) : 0;
    if (!H.L) { mix(r.armL.rotation, 'x', -.15 - up * 2.1, k); mix(r.armL.rotation, 'z', -up * .35, k); setR(r.elbowL.rotation, 'x', -.2 - up * .3, k); }
    if (!H.R) { mix(r.armR.rotation, 'x', -.15 - up * 2.1, k); mix(r.armR.rotation, 'z', up * .35, k); setR(r.elbowR.rotation, 'x', -.2 - up * .3, k); }
    mix(r.head.rotation, 'x', -up * .35 + (1 - up) * .12, k);
  },
};
// idle stances for free hands, one per citizen (by id): not everyone stands the same way
const STANCES = {
  hang(r, t, k) { setR(r.elbowL.rotation, 'x', -.18, k); setR(r.elbowR.rotation, 'x', -.18, k); },
  cross(r, t, k) { mix(r.armL.rotation, 'x', -.5, k); mix(r.armR.rotation, 'x', -.5, k); mix(r.armL.rotation, 'z', .38, k); mix(r.armR.rotation, 'z', -.38, k); setR(r.elbowL.rotation, 'x', -1.75, k); setR(r.elbowR.rotation, 'x', -1.6, k); },
  hips(r, t, k) { mix(r.armL.rotation, 'z', -.55, k); mix(r.armR.rotation, 'z', .55, k); mix(r.armL.rotation, 'x', .12, k); mix(r.armR.rotation, 'x', .12, k); setR(r.elbowL.rotation, 'x', -1.5, k); setR(r.elbowR.rotation, 'x', -1.5, k); },
  behind(r, t, k) { mix(r.armL.rotation, 'x', .38, k); mix(r.armR.rotation, 'x', .38, k); mix(r.armL.rotation, 'z', .12, k); mix(r.armR.rotation, 'z', -.12, k); setR(r.elbowL.rotation, 'x', -.55, k); setR(r.elbowR.rotation, 'x', -.55, k); mix(r.torso.rotation, 'x', -.03, k); },
};
const STANCE_OF = ['hang', 'hang', 'cross', 'hips', 'behind', 'hang', 'cross'];
// talk: each citizen's own way of speaking with the hands (by id), over the shared nod and mouth
const GESTURES = [
  null, // the shared one (animateRig: the right hand beats time)
  (r, t, k, H) => { const s = Math.sin(t * 2.1); if (!H.L) { mix(r.armL.rotation, 'x', -.5 - s * .15, k); setR(r.elbowL.rotation, 'x', -.9, k); mix(r.armL.rotation, 'z', -.25, k); } if (!H.R) { mix(r.armR.rotation, 'x', -.5 + s * .15, k); setR(r.elbowR.rotation, 'x', -.9, k); mix(r.armR.rotation, 'z', .25, k); } }, // both palms open
  (r, t, k, H) => { if (!H.L) { mix(r.armL.rotation, 'x', -.55, k); mix(r.armL.rotation, 'z', .45, k); setR(r.elbowL.rotation, 'x', -1.7, k); } if (!H.R) { mix(r.armR.rotation, 'x', -.35 + Math.sin(t * 2.6) * .25, k); setR(r.elbowR.rotation, 'x', -.7, k); } }, // a hand on the heart, the other speaking
  (r, t, k, H) => { const p = (t % 3.2) / 3.2, pt = p > .55 && p < .9 ? 1 : 0; if (!H.R) { mix(r.armR.rotation, 'x', -.3 - pt * 1.1, k); setR(r.elbowR.rotation, 'x', -.4 + pt * .3, k); mix(r.armR.rotation, 'z', .1 + pt * .3, k); } mix(r.torso.rotation, 'y', pt * .12, k); }, // pointing off down the road
  (r, t, k, H) => { if (H.L || H.R) return; const s = (t % 2.6) < .5 ? Math.sin((t % 2.6) / .5 * Math.PI) : 0; mix(r.armL.rotation, 'z', -s * .5, k); mix(r.armR.rotation, 'z', s * .5, k); setR(r.elbowL.rotation, 'x', -.6 - s * .6, k); setR(r.elbowR.rotation, 'x', -.6 - s * .6, k); setR(r.head.rotation, 'z', s * .12, k); }, // a shrug
];
const hashId = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
// after animateRig each frame: the work loop at the citizen's spot, the talk gesture, or the idle stance, eased in and out
export function pose(npc, dt) {
  const r = npc.rig, a = npc.anim, P = npc.pz ||= { w: 0, kind: null, t: Math.random() * 10, s: hashId(npc.id) };
  if (!r.armL || !r.elbowL) return;
  const work = archetype(npc.role).behavior.work;
  let kind = null;
  if (a.moving || a.sit || (a.attackT >= 0)) kind = null;
  else if (a.talk) kind = 'talk';
  else if (npc.mode === 'work' && work && POSES[work]) kind = work;
  else if (npc.mode === 'idle' || npc.mode === 'chat' || npc.mode === 'inside') kind = 'stance';
  P.t += dt;
  if (kind !== P.kind) { P.w = Math.max(0, P.w - dt * 4); if (P.w <= 0) P.kind = kind; } else P.w = Math.min(1, P.w + dt * 2.2);
  if (!P.kind || P.w <= 0) return;
  const k = clamp01(P.w), H = holds(r);
  if (P.kind === 'talk') { const G = GESTURES[P.s % GESTURES.length]; if (G) G(r, P.t, k, H); }
  else if (P.kind === 'stance') { if (!H.L && !H.R && !r.staff && !r.spear && !r.prop) STANCES[STANCE_OF[P.s % STANCE_OF.length]](r, P.t, k); }
  else POSES[P.kind](r, P.t, k, H);
}
