// The road is never quiet for long. Roy: "you never walk more than 30 seconds without something happening, a scene or
// at least a cave", and "it can also be just monsters: something has to happen every 30-40 seconds". The director counts
// the seconds V actually travels in the open world (moving, outside towns, realms, caves, cutscenes and dialogues) since
// the last thing that happened: a fight, a vista, a story beat, a town or a cave, a talk, a quest step, a discovery.
// When a 30-40 s window runs out it puts something on the path ahead of her (along her heading, so even at a gallop she
// rides straight into it): most often a pack of the land's monsters; less often a wandering merchant on his horse, a
// roadside shrine, a wounded traveller, an overturned cart, a herd crossing, or a cave pointed out on the map. Only the
// monsters may come twice running. Apart from that, every minute in the wild has a 5% chance of a merchant riding her way.
// No merchant at all until she has first reached Charon's boat on the Acheron (ferryMet), so the story keeps its order.
// A pack of monsters waits beside the road (offRoad), not on it.
// Nothing here is saved: scenes are built from cached pieces, put back when V leaves them behind, and only what she
// gains (items, drachmas, experience) goes into the save as usual.
// Debug: ?enc=1 (8 s instead of 30-40), ?enc=<kind> (also always that kind), ?trader=1 (a merchant roll every 10 s at 100%).
import * as THREE from './three.module.min.js';
import * as PR from './props.js';
import * as T from './terrain.js';
import { L } from './text.js';
import { t, NAMES } from './i18n.js';
import { regionLevel, monsterLevel, isManaPotion } from './rpg.js';
import { stagesFights } from './online/mobs.js'; // BETA ONLINE: no staged ambush where the land's monsters are under 30
import { WEAPONS, ITEMS, GEAR, iconFor, rollWeapon } from './weapons.js';
import { chestWeapon, drachmaPrice } from './drops.js';
import { humanoid, makeSteed, animateSteed, animateRig, box, ball, tcyl, pivot, finish } from './models.js';
import { bake, chiton, cape, petasos, beard, belt, pouch, boots, hairCap, strap, makeVillager, kx } from './cast.js';
import { Animal } from './spawner.js';
import { LeadRope, bitPoint, horseOffer, horsePrice } from './vehicles.js';
import { coinIncome, markLevelReq } from './shops.js'; // BETA ONLINE: coins earned x1.5 (Roy 27.10)
import { audio } from './audio.js';
import * as SAT from './satchel.js';
import { maxBuy } from './shopqty.js';
import { forLevel as potionFor, mulForLevel as potionMul, ids as potionIds, price as potionPrice } from './potions.js'; // Roy 1.11: ten tiers of draughts; a traveller carries the one of the land's level

const TAU = Math.PI * 2;
const QS = new URLSearchParams(location.search), DBG = QS.get('enc'), DBG_TR = !!QS.get('trader');
const QUIET = () => (DBG ? 8 : 30 + Math.random() * 10), TRADER_EVERY = DBG_TR ? 10 : 60, TRADER_CHANCE = DBG_TR ? 1 : .05;
const DROP_R = 170, TROT = 4.2, WALK = 2;
const SPARE_CHANCE = QS.get('spare') ? 1 : .3; // how often the wandering merchant leads a horse for sale (?spare=1: always)
// Roy: plain monsters are a fine event and the most common one; the rest is flavour on top
const KINDS = { ambush: 6, trader: 1, shrine: 1.2, wounded: 1.2, cart: 1.2, herd: .6, cave: .8 };
const rnd = (a, b) => a + Math.random() * (b - a);
const pickR = (R, a) => a[Math.floor(R() * a.length)];
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const spd01 = (m) => (m <= 2.2 ? m / 2.2 * .35 : Math.min(1, .35 + (m - 2.2) / 2.8 * .3)); // m/s -> animateSteed speed (walk/trot)
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _rp = new THREE.Vector3(), _rb = new THREE.Vector3();
const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch (e) { /* audio not ready */ } };

const TX = {
  ambush: [L('מארב! הם חיכו לך על הדרך.', 'Ambush! They were lying in wait on the road.'), L('משהו זז בין העצים... והוא בא אלייך.', 'Something moves ahead... and it is coming for you.'),
    L('הם הריחו אותך. לנשק!', 'They have caught your scent. To arms!'), L('צעקה, ורעש של צעדים. הם כבר כאן.', 'A cry, and the drum of feet. They are already here.')],
  trader: L('פרסות על הדרך: סוחר נודד מתקרב.', 'Hooves on the road: a wandering merchant is coming your way.'),
  hail: [L('שלום לך, נוסעת! הסוס שלי צריך מנוחה, ואני צריך קונה. רוצה לראות מה יש לי?', 'Well met, traveller! My horse needs a rest and I need a buyer. Care to see my wares?'),
    L('הו, את! כן, את עם הנשק. יש לי בדיוק מה שגיבורות צריכות. בואי תסתכלי.', 'Ho there! Yes, you with the blade. I have just the thing a heroine needs. Come and look.'),
    L('כל הבוקר חיכיתי לפנים מוכרות. טוב, גם פנים חדשות יתאימו. בואי, נעשה עסקים!', 'I have waited all morning for a friendly face. A new one will do. Come and trade!')],
  bye: L('<b>הסוחר הנודד:</b> שהדרכים יהיו טובות אלייך!', '<b>The wandering merchant:</b> May the roads be kind to you!'),
  shopTitle: L('אמתחות הסוחר הנודד', "The wanderer's saddlebags"),
  shopIntro: L('קצת מכל עיר: שיקויים מאפידאורוס, להבים מקורינתוס, ומפה או שתיים שקניתי ממלח שיכור. ואני קונה עורות וקרניים, כמובן.',
    'A little from every town: draughts from Epidauros, blades from Corinth, and a map or two I bought off a drunk sailor. And I buy hides and horns, of course.'),
  sell: (n) => L(`למכור את השלל (${n} דרכמות)`, `Sell the hunt (${n} drachmas)`),
  tradeLabel: L('לסחור עם הסוחר הנודד', 'Trade with the wandering merchant'),
  shrineSeen: (god) => L(`מקדשון של ${god.he} בצד הדרך. קערת מנחות מונחת לפניו.`, `A roadside shrine to ${god.en}. A bowl of offerings sits before it.`),
  shrineLabel: L('לגשת למקדשון', 'Approach the shrine'),
  shrineAsk: (god) => L(`המטבעות בקערה נוצצים, ופסל האבן של ${god.he} מביט בך.`, `The coins in the bowl glint. ${god.en} watches from the stone.`),
  offer: L('להשאיר מנחה (10 דרכמות)', 'Leave an offering (10 drachmas)'),
  take: L('לקחת את המטבעות מהקערה', 'Take the coins from the bowl'),
  walkOn: L('להמשיך בדרך', 'Walk on'),
  blessed: (god) => L(`ברכה מאת ${god.he} נחה על דרכך. כוחך חוזר אלייך במלואו.`, `${god.en} blesses your road. Your strength returns in full.`),
  poor: L('אין לך מה לתת. את מרכינה ראש בכל זאת, ומשהו חם עובר בך.', 'You have nothing to give. You bow your head anyway, and something warm passes through you.'),
  cursed: L('המקדשון מתקרר. משהו עונה על הגניבה.', 'The shrine goes cold. Something answers the theft.'),
  woundedSeen: L('מישהו שוכב בצד הדרך ונאנק.', 'Someone lies groaning by the roadside.'),
  woundedLabel: L('לדבר עם הנוסע הפצוע', 'Speak to the wounded traveller'),
  woundedCry: L('חיות פרא... הן לקחו את הפרד שלי וכמעט גם את הרגל. יש לך במקרה שיקוי ריפוי?', "Wild beasts... they took my mule and nearly my leg. You wouldn't have a healing draught, would you?"),
  give: L('(לתת לו שיקוי ריפוי)', '(Give him a healing draught)'),
  noSpare: L('אין לי מה לתת, מצטערת.', "I've none to spare, sorry."),
  noneAt: L('אין לי שיקוי. אני מצטערת.', "I have no draught. I'm sorry."),
  thanks: L('אסקלפיוס ישמור עלייך. קחי, זה כל מה שהצלחתי להציל מהשק.', 'Asclepius keep you. Here, this is all I saved from my pack.'),
  sad: L('אני מבין. אולי מישהו אחר יעבור כאן לפני השקיעה.', 'I understand. Maybe someone else will pass before sundown.'),
  stopped: L('לפחות עצרת. רוב האנשים לא עוצרים.', "At least you stopped. Most people don't."),
  cartSeen: L('עגלה הפוכה בצד הדרך. העגלון נעלם.', 'An overturned cart by the road. The driver is nowhere to be seen.'),
  cartLabel: L('לחפש בעגלה', 'Search the cart'),
  cartGuards: L('מי שהפך אותה עוד כאן!', 'Whatever overturned it is still here!'),
  herd: L('עדר צבאים חוצה את הדרך לפנייך.', 'A herd of deer crosses the way ahead.'),
  cave: (d) => L(`שביל עיזים מטפס אל פתח של מערה, כ-${d} מ' מכאן. המערה סומנה במפה.`, `A goat track climbs toward a cave mouth, about ${d} m from here. The cave is marked on your map.`),
  caveName: L('מערה', 'Cave'),
};
const GODS = { hermes: L('הרמס', 'Hermes'), hecate: L('הקטה', 'Hecate'), artemis: L('ארטמיס', 'Artemis'), demeter: L('דמטר', 'Demeter') };
NAMES.enc_trader = { n: L('הסוחר הנודד', 'The wandering merchant'), c: '#c89a50' };
NAMES.enc_wounded = { n: L('הנוסע הפצוע', 'The wounded traveller'), c: '#c07050' };

// ------------------------------------------------------------------ the merchant and his horses (built once, reused)
export function makeWanderer(seed) { // (exported for the art studio)
  const R = PR.rng(seed), skin = pickR(R, ['#d8a47c', '#cf9a74', '#bf8862', '#a97452', '#e3b48e']), hair = pickR(R, ['#3a2618', '#4a3020', '#6a5a4a', '#8a8a86']);
  const CLOAK = pickR(R, ['#5a4632', '#4a5640', '#6a3e30', '#3e4656']), TUN = pickR(R, ['#a8865a', '#8a7a5a', '#9a6a4a']), HAT = '#b89a62';
  const r = humanoid({ skin, top: TUN, bottom: TUN, legs: skin, boots: '#4a3020', sleeve: TUN, eyes: '#3a2a1e', brow: hair, browTilt: .12, lips: '#8a5a4a', scale: 1.02 });
  hairCap(r, hair); beard(r, hair, .26, 1.05);
  const hat = petasos(r, HAT, '#5a3a24', -.08); hat.scale.set(1.35, 1, 1.35); // the wide traveller's hat
  chiton(r, TUN, { y1: -.5, trim: '#6a4a2a' });
  cape(r, CLOAK, 1.05, .52, { flare: .3 }); // a long travelling cloak
  for (const sx of [-1, 1]) { const c = ball(r.torso, .13, CLOAK, sx * .2, .58, .06, 0, kx('ball', CLOAK)); c.scale.set(1, .5, 1.1); } // its folds over the shoulders
  belt(r, '#5a3a24', .12, '#c8a050', .06); pouch(r, '#7a4a28', 1); pouch(r, '#5a3a24', -1);
  strap(r.torso, [.18, .62, .15], [-.2, .05, .16], .04, .03, '#5a3a24', { noShadow: true }); // the purse strap across the chest
  boots(r, '#4a3020');
  const rg = finish(bake(r)); rg.noTurn = true; // the horse turns, not the rider
  return rg;
}
function saddlebags(h, R) { // packs, a bedroll and a pot on the riding horse
  const b = h.body, LEA = '#6a4428', LEA2 = '#4e3220';
  for (const sx of [-1, 1]) { box(b, .16, .34, .42, sx > 0 ? LEA : LEA2, sx * .37, .14, -.46); box(b, .17, .1, .43, LEA2, sx * .37, .32, -.46); ball(b, .03, '#c8a050', sx * .45, .24, -.46, 0, { noShadow: true }); }
  const roll = tcyl(b, .13, .13, .78, pickR(R, ['#8e2b25', '#2f5a8e', '#6a7a3a']), 0, .52, -.62, 8); roll.rotation.z = Math.PI / 2;
  for (const sx of [-1, 1]) tcyl(b, .135, .135, .04, '#3e2617', sx * .22, .52, -.62, 8).rotation.z = Math.PI / 2;
  const pot = ball(b, .11, '#c46a34', .44, -.08, -.18, 1); pot.scale.set(.9, 1.1, .9); tcyl(b, .04, .05, .08, '#c46a34', .44, .06, -.18, 6);
}
function packLoad(h, R) { // the pack horse: a frame of bundles, rugs and jars where the saddle was
  const b = h.body;
  box(b, .7, .3, .7, '#7a5434', 0, .55, -.02);
  for (const sx of [-1, 1]) { box(b, .2, .46, .6, sx > 0 ? '#8a6a44' : '#7a5a3a', sx * .42, .25, -.02); strap(b, [sx * .35, .7, -.02], [sx * .5, .05, -.02], .05, .02, '#3e2617', { noShadow: true }); }
  for (let i = 0; i < 3; i++) { const c = tcyl(b, .1, .1, .74, ['#b42a2a', '#3a6ab0', '#e0a030'][i], 0, .78 + (i === 1 ? .12 : 0), -.26 + i * .24, 7); c.rotation.z = Math.PI / 2; }
  for (const sx of [-1, 1]) { const a = ball(b, .12, sx > 0 ? '#c46a34' : '#2a6a8a', sx * .26, .82, .32, 1); a.scale.set(.9, 1.2, .9); }
  const sack = ball(b, .2, '#c8b48a', 0, .84, -.5, 1); sack.scale.set(1.2, .7, .9);
  void R;
}

// ------------------------------------------------------------------ the director
export class Encounters {
  constructor(g) {
    this.g = g; this.quiet = 0; this.acc = 0; this.last = null; this.cur = null; this.trader = null; this.trT = 0;
    this.lx = null; this.lz = 0; this.hx = 0; this.hz = 1; this.speed = 0; this.sig = ''; this.cache = {}; this.n = 0; this.limit = QUIET(); this.lastFoe = null;
    this.log = []; // for tests: [game time, kind, quiet seconds before it]
  }
  // ------------------------------------------------------------ where and when it may happen
  open() { // the wild, with the story letting go of her
    const g = this.g, p = g.player;
    return g.state === 'play' && !!p && !p.dead && !p.boat && !g.world.realm && !g.inTown && g.story?.ch !== 'prologue';
  }
  // Roy: no merchant on the road before she first reaches Charon's black boat on the Acheron (chapter 2's last beat)
  ferryMet() { const s = this.g.story; return !s || s.done.has('c2_charon') || s.done.has('c3_crossed') || s.done.has('c3_souls') || s.ch === 'ch3' || s.ch === 'ch4'; }
  busy() { // something is happening right now
    const g = this.g, p = g.player, ui = g.ui, P = p.pos, V = g.vistas_;
    if (g.cutscene || g.storyFight || (ui.speaker && ui.speaker !== 'none') || ui.talking || ui.modal || V?.busy || V?.stage) return 'scene';
    for (const e of g.enemies) if (!e.dead && e.state !== 'idle' && e.state !== 'return' && Math.abs(e.pos.x - P.x) + Math.abs(e.pos.z - P.z) < 34) return 'fight';
    for (const it of g.interactables) { // at a cave mouth, a chest, a waystone, a door, someone to talk to
      const dx = it.pos.x - P.x, dz = it.pos.z - P.z, r = (it.r || 2.4) + 4;
      if (dx * dx + dz * dz < r * r && !it.hidden && (!it.cond || it.cond())) return 'place';
    }
    for (const v of g.vistas || []) if (g.flags['vista_' + v.id] !== 'done' && Math.abs(v.x - P.x) + Math.abs(v.z - P.z) < 150) return 'vista'; // its smoke is in sight
    const tr = this.trader; if (tr && Math.abs(tr.pos.x - P.x) + Math.abs(tr.pos.z - P.z) < 30) return 'trader';
    const c = this.cur; if (c && !c.done && Math.abs(c.x - P.x) + Math.abs(c.z - P.z) < 28) return 'encounter';
    // a quest step, a discovery, experience gained: compare a cheap signature
    const Q = g.quests; let s = (g.discovered?.size || 0) + ':' + (g.hero?.exp || 0) + ':' + (g.hero?.level || 0) + ':' + (Q?.done?.size || 0);
    if (Q) for (const k in Q.act) s += ',' + Q.act[k].s + '.' + Q.act[k].n;
    if (s !== this.sig) { this.sig = s; return 'progress'; }
    return null;
  }
  // ------------------------------------------------------------ per frame
  update(dt) {
    const g = this.g, p = g.player;
    if (!p || g.state !== 'play') return;
    if (this.trader) this.ride(this.trader, dt);
    this.acc += dt; if (this.acc < .25) return;
    const st = this.acc; this.acc = 0;
    // how fast and which way she travels, from where she was a moment ago
    const P = p.pos;
    if (this.lx == null) { this.lx = P.x; this.lz = P.z; }
    const dx = P.x - this.lx, dz = P.z - this.lz, d = Math.hypot(dx, dz); this.lx = P.x; this.lz = P.z;
    this.speed = d > 30 ? 0 : d / st; // a jump (teleport, fast travel) is not travel
    if (d > .05 && d < 30) { const k = Math.min(1, st * 3); this.hx += (dx / d - this.hx) * k; this.hz += (dz / d - this.hz) * k; const n = Math.hypot(this.hx, this.hz) || 1; this.hx /= n; this.hz /= n; }
    if (d >= 30) this.quiet = 0;
    this.tidy();
    if (!this.open()) { this.quiet = 0; return; }
    if ((this.why = this.busy())) this.quiet = 0;
    else if (this.speed > .8 && !g.cutscene) this.quiet += st;
    // the merchant's roll: once a minute of open-world time (none at all before she has met Charon at the river)
    if (!g.cutscene && !g.storyFight && this.ferryMet()) {
      this.trT += st;
      if (this.trT >= TRADER_EVERY) { this.trT = 0; this.rolls = (this.rolls || 0) + 1; if (!this.trader && Math.random() < TRADER_CHANCE && this.spawnTrader()) { this.note('trader'); this.quiet = 0; } }
    }
    if (this.quiet >= this.limit) this.trigger();
  }
  note(kind) { this.last = kind; this.n++; this.log.push([Math.round(this.g.time * 10) / 10, kind, Math.round(this.quiet * 10) / 10]); this.limit = QUIET(); if (this.log.length > 20) this.log.shift(); }
  trigger(force) {
    const want = force || (DBG && KINDS[DBG] ? DBG : null);
    let pool = Object.keys(KINDS).filter((k) => (k !== this.last || k === 'ambush') && (k !== 'trader' || (!this.trader && this.ferryMet())) && (k !== 'cave' || this.caveNear()) && (k !== 'ambush' || this.ambushOk()));
    if (want) pool = [want];
    // weighted draw; a kind that can't be placed here gives way to the next, and a cave is the last word
    for (let tries = 0; tries < 4 && pool.length; tries++) {
      let r = Math.random() * pool.reduce((s, k) => s + KINDS[k], 0), k = pool[pool.length - 1];
      for (const q of pool) { r -= KINDS[q]; if (r <= 0) { k = q; break; } }
      if (this.make(k)) { this.note(k); this.quiet = 0; return k; }
      pool = pool.filter((q) => q !== k);
    }
    if (!want && this.last !== 'cave' && this.caveNear() && this.make('cave')) { this.note('cave'); this.quiet = 0; return 'cave'; }
    this.quiet = this.limit - 2; // nothing fits here: try again in a couple of seconds
    return null;
  }
  make(k) {
    if (k === 'trader') return this.spawnTrader();
    if (k === 'cave') return this.pointCave();
    if (k === 'ambush') return this.ambush();
    if (this.cur) this.clearScene();
    return this[k]?.() || false;
  }
  // ------------------------------------------------------------ placing things ahead of her
  // a dry, open spot about `dist` m along her heading (and `side` m to one side of the path)
  spot(dist, side = 0, spread = .45, clear = 2.5) {
    const g = this.g, P = g.player.pos, sp = g.spawner, w = g.world;
    const base = this.speed > .8 ? Math.atan2(this.hx, this.hz) : (g.player.mounted?.heading ?? g.player.facing ?? 0);
    for (let k = 0; k < 10; k++) {
      const a = base + (Math.random() - .5) * spread * (1 + k * .15), r = dist * rnd(.9, 1.1), sd = side * (k % 2 ? -1 : 1);
      const x = P.x + Math.sin(a) * r + Math.cos(a) * sd, z = P.z + Math.cos(a) * r - Math.sin(a) * sd;
      if (!w.inBounds(x, z) || sp.blocked(x, z) || sp.nearSettlement(x, z, 1.6) || !sp.dryOk(x, z)) continue;
      if (clear > 2 && (!sp.dryOk(x + clear, z) || !sp.dryOk(x - clear, z) || !sp.dryOk(x, z + clear) || !sp.dryOk(x, z - clear))) continue;
      if ((g.vistas || []).some((v) => Math.abs(v.x - x) + Math.abs(v.z - z) < 70)) continue;
      if (g.interactables.some((it) => Math.abs(it.pos.x - x) + Math.abs(it.pos.z - z) < 12)) continue;
      const goal = g.markTarget || g.story?.goal; if (goal && Math.abs(goal.x - x) + Math.abs(goal.z - z) < 60) continue; // leave the story's set pieces alone
      return { x, z, a };
    }
    return null;
  }
  lvl(x, z) { return Math.max(1, Math.round(regionLevel(x, z))); }
  // BETA ONLINE (online/mobs.js stagesFights): online, no ambush where the monsters she would meet are under level 30 (always in the campaign)
  ambushOk() { const p = this.g.player.pos; return stagesFights(monsterLevel(p.x, p.z, this.g.stage)); }
  approach(c, r, fn) { c.near = c.near || []; c.near.push({ r, fn, done: false }); }
  // a scene: a world feature (props, colliders, flicker) plus whatever lives in it
  scene(kind, x, z, parts) {
    const g = this.g, c = { kind, x, z, done: false, foes: [], its: [], npc: null, f: null, near: [] };
    if (parts?.length) {
      c.f = g.world.addFeature({ id: 'enc_' + kind + '_' + this.n, x, z, r: 400, keep: true,
        build: () => {
          const root = new THREE.Group(), colliders = [], live = [];
          for (const q of parts) {
            root.add(q.root); q.root.position.set(q.x, g.world.ground(q.x, q.z) + (q.dy || 0), q.z); q.root.rotation.set(q.rx || 0, q.ry || 0, q.rz || 0, 'YXZ');
            if (q.col) colliders.push({ type: 'circle', x: q.x, z: q.z, r: q.col });
            if (q.p?.update) live.push(q.p);
          }
          return { root, colliders, update: (dt, tt) => { for (const p of live) p.update(dt, tt); }, dispose: () => { for (const q of parts) q.root.removeFromParent(); } };
        } });
    }
    this.cur = c;
    return c;
  }
  clearScene() {
    const g = this.g, c = this.cur; if (!c) return;
    if (c.f) g.world.removeFeature(c.f);
    for (const it of c.its) g.removeInteract(it);
    for (const e of c.foes) if (!e.dead && !e.wild) e.dispose();
    if (c.npc) g.S.removeNpc(c.npc);
    for (const a of c.herd || []) if (!a.dead) a.dispose();
    if (c.herd) g.critters = g.critters.filter((a) => !a.dead);
    this.cur = null;
  }
  tidy() { // drop what she left behind, and fire the "you come near" moments
    const g = this.g, P = g.player.pos, c = this.cur;
    if (c) {
      const d = Math.hypot(c.x - P.x, c.z - P.z);
      if (d > DROP_R || g.world.realm) this.clearScene();
      else if (!g.cutscene) for (const n of c.near) if (!n.done && d < n.r) { n.done = true; n.fn(c); }
    }
    const tr = this.trader;
    if (tr && !tr.talking && (g.world.realm || Math.hypot(tr.pos.x - P.x, tr.pos.z - P.z) > DROP_R)) this.dropTrader();
  }
  // ------------------------------------------------------------ the kinds
  // a pack lies in wait beside the road, not on it (Roy: fewer monsters right by the main roads): pushed out sideways
  // past the road's edge and its fences, onto open ground with a clear run back to the road
  offRoad(at) {
    const g = this.g, sp = g.spawner, w = g.world;
    if (T.roadAt(at.x, at.z) > 10) return at;
    for (const d of [11, 13, 16, 19]) for (const sd of Math.random() < .5 ? [1, -1] : [-1, 1]) {
      const x = at.x + Math.cos(at.a) * d * sd, z = at.z - Math.sin(at.a) * d * sd;
      if (T.roadAt(x, z) < 9 || !w.inBounds(x, z) || sp.blocked(x, z) || sp.nearSettlement(x, z, 1.6) || !sp.dryOk(x, z)) continue;
      let clear = true; for (let k = 1; k < 6 && clear; k++) clear = !w.collide.blocked(x + (at.x - x) * k / 6, z + (at.z - z) * k / 6, .5);
      if (clear) return { x, z, a: at.a };
    }
    return at;
  }
  ambush() {
    const g = this.g, fast = this.speed > 6, at0 = this.spot(fast ? 42 : 26, 0, .6, 0); if (!at0) return false;
    const at = this.offRoad(at0);
    // the land's own monsters (the spawner's tables for this biome and hour), not the same kind as last time, and now
    // and then two kinds together
    const night = !!g.world.sky?.isNight, biome = g.world.biomeAt(at.x, at.z);
    let pick = null;
    for (let k = 0; k < 4; k++) { pick = g.spawner.pick(biome, night); if (!pick || pick[0] !== this.lastFoe) break; }
    if (!pick) return false;
    const [type, , a, b] = pick, n = Math.max(2, Math.min(4, Math.round(rnd(a, b + 1)) + 1)), id = 9e5 + this.n;
    const mix = Math.random() < .4 ? g.spawner.pick(biome, night) : null, type2 = mix && mix[0] !== type ? mix[0] : null;
    this.lastFoe = type;
    for (let i = 0; i < n + (type2 ? 1 : 0); i++) {
      const ang = i / n * TAU + Math.random(), r = i ? rnd(2, 4) : 0, x = at.x + Math.sin(ang) * r, z = at.z + Math.cos(ang) * r;
      const e = g.spawnEnemy(type2 && i >= n - 1 ? type2 : type, g.spawner.dryOk(x, z) ? x : at.x, g.spawner.dryOk(x, z) ? z : at.z, { aggroBonus: 22 });
      e.wild = true; e.pack = id; // the spawner sweeps them up if she rides away
      g.netAuth?.spawned(e); // BETA ONLINE (Roy 28.10): the players near see her ambush too, the same monsters (online/authority.js)
    }
    g.S.toast(TX.ambush[Math.floor(Math.random() * TX.ambush.length)], 3500); sfx('boss_hiss', { vol: .6 }); g.shake?.(.15);
    return true;
  }
  shrine() {
    const g = this.g, at = this.spot(this.speed > 6 ? 48 : 34, 5); if (!at) return false;
    const P = this.cache.shrine ||= PR.makeShrine(7);
    const bowl = this.cache.bowl ||= (() => { const r = new THREE.Group(); tcyl(r, .28, .18, .14, '#8a6a42', 0, .07, 0, 10); for (let i = 0; i < 6; i++) tcyl(r, .07, .07, .02, '#e8c050', Math.cos(i) * .12, .15 + (i % 2) * .02, Math.sin(i) * .12, 8); return { root: r }; })();
    const night = !!g.world.sky?.isNight, B = g.world.biomeAt(at.x, at.z), god = night ? GODS.hecate : (B === T.B.FOREST || B === T.B.PINE) ? GODS.artemis : (B === T.B.FARM || B === T.B.OLIVE || B === T.B.MEADOW) && Math.random() < .5 ? GODS.demeter : GODS.hermes;
    const ry = Math.atan2(g.player.pos.x - at.x, g.player.pos.z - at.z); // it faces the road she comes along
    const bx = at.x + Math.sin(ry) * 1.3, bz = at.z + Math.cos(ry) * 1.3;
    const c = this.scene('shrine', at.x, at.z, [{ root: P.root, p: P, x: at.x, z: at.z, ry, col: 1.1 }, { root: bowl.root, x: bx, z: bz, ry }]);
    this.approach(c, 26, () => g.S.toast(TX.shrineSeen(god), 4000));
    const it = g.addInteract({ pos: { x: bx, z: bz }, r: 2.6, h: 1.6, kind: 'quest', label: TX.shrineLabel, cond: () => !c.done && !g.cutscene,
      onUse: async () => {
        if (c.done) return; c.done = true; g.removeInteract(it);
        const H = g.hero, lv = this.lvl(at.x, at.z);
        const k = await g.S.choose('V', TX.shrineAsk(god), [TX.offer, TX.take, TX.walkOn]);
        if (k === 0) {
          const paid = H.takeItem('drachma', 10);
          if (paid) { H.hp = H.maxHp; H.mp = H.maxMp; g.S.toast(TX.blessed(god), 4000); g.S.exp(25 + lv * 8); } else { H.hp = Math.min(H.maxHp, H.hp + H.maxHp * .3); g.S.toast(TX.poor, 4000); }
          sfx('heal_bloom'); g.skillFx?.ring?.(g.player.pos, { r0: .3, r1: 2.4, color: '#ffe28a', life: .8 });
          g.fx.spawn(_v.set(g.player.pos.x, g.player.pos.y + 1, g.player.pos.z), 26, { colors: ['#ffe28a', '#ffffff'], speed: 2.4, gravity: -3, life: 1.1 });
        } else if (k === 1) {
          g.give('drachma', 15 + lv * 3); bowl.root.visible = false;
          g.S.toast(TX.cursed, 3500); sfx('boss_hiss', { vol: .5 });
          const type = night ? 'shade' : 'hound';
          for (let i = 0; i < 2; i++) { const a = ry + Math.PI + (i ? .8 : -.8), x = at.x + Math.sin(a) * 6, z = at.z + Math.cos(a) * 6; const e = g.spawnEnemy(type, x, z, { aggroBonus: 25, level: lv + 1 }); e.wild = true; g.netAuth?.spawned(e); c.foes.push(e); }
        } else { c.done = false; g.addInteract(it); }
        g.autosave?.();
      } });
    c.its.push(it); bowl.root.visible = true;
    return true;
  }
  wounded() {
    const g = this.g, S = g.S, at = this.spot(this.speed > 6 ? 48 : 32, 4.5); if (!at) return false;
    const rig = this.cache.wounded ||= (() => { for (let k = 0; ; k++) { const r = makeVillager(4000 + Math.floor(Math.random() * 500)); if ((!r.info?.female && !r.info?.child) || k > 12) return r; } })(); // a man: the lines say "him"
    const pack = this.cache.pack ||= (() => { const r = new THREE.Group(); const s = ball(r, .32, '#a88a5a', 0, .22, -.14, 1); s.scale.set(1.15, .75, 1); box(r, 1.5, .05, .05, '#7a5a3a', .7, .03, .5).rotation.y = .5; for (const sx of [-1, 1]) ball(r, .1, '#8a6a42', sx * .5, .08, -.5, 0).scale.set(1.2, .8, 1); return { root: r }; })();
    const ry = Math.atan2(g.player.pos.x - at.x, g.player.pos.z - at.z);
    const c = this.scene('wounded', at.x, at.z, [{ root: pack.root, x: at.x, z: at.z, ry }]); // he sits on his pack
    const npc = S.npc('enc_wounded', rig, { x: at.x, z: at.z }, ry); npc.anim = { moving: false, sit: true }; c.npc = 'enc_wounded';
    this.approach(c, 24, () => S.toast(TX.woundedSeen, 3500));
    const it = g.addInteract({ pos: npc.pos, r: 2.6, h: 1.7, kind: 'quest', sign: '!', label: TX.woundedLabel, /* (Roy 06.11: a person with something to offer: '!') */ cond: () => !c.done && !g.cutscene,
      onUse: async () => {
        if (c.done) return; c.done = true; g.removeInteract(it);
        const H = g.hero, lv = this.lvl(at.x, at.z), spare = potionIds('hp').find((id) => H.count(id) > 0), has = !!spare; // (the lowest tier she carries)
        const k = await S.choose('enc_wounded', TX.woundedCry, has ? [TX.give, TX.noSpare] : [TX.noneAt]);
        if (has && k === 0) {
          H.takeItem(spare, 1); npc.anim.sit = false; S.face(npc, g.player.pos);
          await S.say('enc_wounded', TX.thanks);
          g.give('drachma', 20 + lv * 5);
          const r = Math.random();
          g.give(r < .3 ? 'treasure_map' : r < .55 ? 'lore_scroll' : chestWeapon(lv, Math.random, H.level) || 'lore_scroll', 1); // (BETA ONLINE: the weapon is rare, drops.js DROPS.online)
          S.exp(35 + lv * 10);
        } else { await S.say('enc_wounded', has ? TX.sad : TX.stopped); if (!has) S.exp(10 + lv * 3); }
        g.autosave?.();
      } });
    c.its.push(it);
    return true;
  }
  cart() {
    const g = this.g, S = g.S, at = this.spot(this.speed > 6 ? 48 : 34, 5); if (!at) return false;
    const P = this.cache.cart ||= PR.makeCart(1); // amphorae
    const spill = this.cache.spill ||= (() => { const r = new THREE.Group(); for (let i = 0; i < 4; i++) { const a = ball(r, .22, i % 2 ? '#c46a34' : '#b8582a', (i - 1.5) * .6, .2, (i % 2) * .5, 1); a.scale.set(.8, 1.3, .8); a.rotation.z = 1.4; } const s = ball(r, .3, '#c8b48a', 1.4, .2, -.4, 1); s.scale.set(1.2, .6, .9); return { root: r }; })();
    const ry = Math.atan2(g.player.pos.x - at.x, g.player.pos.z - at.z) + 1.4;
    const lv = this.lvl(at.x, at.z), guards = Math.random() < .55;
    const c = this.scene('cart', at.x, at.z, [{ root: P.root, x: at.x, z: at.z, ry, rz: 1.15, dy: .55, col: 1.6 }, { root: spill.root, x: at.x + Math.sin(ry + 1.6) * 2, z: at.z + Math.cos(ry + 1.6) * 2, ry }]);
    this.approach(c, 30, () => {
      S.toast(guards ? TX.cartGuards : TX.cartSeen, 3500);
      if (!guards) return;
      const pick = g.spawner.pick(g.world.biomeAt(at.x, at.z), !!g.world.sky?.isNight); if (!pick) return;
      for (let i = 0; i < 3; i++) { const a = ry + i * 2.1, x = at.x + Math.sin(a) * 4, z = at.z + Math.cos(a) * 4; const e = g.spawnEnemy(pick[0], x, z, { aggroBonus: stagesFights(monsterLevel(at.x, at.z, g.stage)) ? 18 : 0 }); e.wild = true; g.netAuth?.spawned(e); c.foes.push(e); } // (BETA ONLINE under 30: guards that wait to be attacked; seen by the players near: online/authority.js)
    });
    const it = g.addInteract({ pos: { x: at.x + Math.sin(ry - 1.6) * 1.8, z: at.z + Math.cos(ry - 1.6) * 1.8 }, r: 2.8, h: 1.8, kind: 'quest', label: TX.cartLabel,
      cond: () => !c.done && !g.cutscene && !c.foes.some((e) => !e.dead),
      onUse: () => {
        if (c.done) return; c.done = true; g.removeInteract(it); sfx('chest');
        const x = it.pos.x, z = it.pos.z, r = Math.random();
        g.dropLoot('drachma', 12 + lv * 4, x, z);
        if (Math.random() < .6) g.dropLoot(potionFor('hp', lv), 1, x, z);
        const w = r < .4 ? chestWeapon(lv, Math.random, g.hero.level) : null; // (BETA ONLINE: the weapon is rare, drops.js DROPS.online)
        if (w) g.dropLoot(w, 1, x, z, true); else if (r >= .4 && r < .55) g.dropLoot('treasure_map', 1, x, z, true); else g.dropLoot('wool', 3, x, z);
        S.exp(15 + lv * 4);
      } });
    c.its.push(it);
    return true;
  }
  herd() {
    const g = this.g, at = this.spot(this.speed > 6 ? 50 : 30, 0, .5, 0); if (!at) return false;
    const c = this.scene('herd', at.x, at.z, null); c.herd = [];
    const bm = g.world.biomeAt(at.x, at.z), kind = bm === T.B.ROCK || bm === T.B.SCRUB ? 'goat' : 'deer'; // rocks: wild goats
    for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, r = rnd(0, 4), x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r; if (!g.spawner.dryOk(x, z)) continue; const an = new Animal(g, kind, x, z, { roam: 14 }); g.critters.push(an); c.herd.push(an); }
    if (!c.herd.length) { this.clearScene(); return false; }
    c.done = true; g.S.toast(TX.herd, 3000);
    return true;
  }
  caveNear() {
    const g = this.g, P = g.player.pos; let best = null, bd = 650;
    for (const c of g.caves || []) { if (g.flags['cave_' + c.id] || c.id === this.caveId || c.den) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  pointCave() {
    const g = this.g, c = this.caveNear(); if (!c) return false;
    const d = Math.round(Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) / 10) * 10;
    this.caveId = c.id;
    g.hiddenMarks = (g.hiddenMarks || []).filter((m) => m.id !== 'enc_cave');
    g.hiddenMarks.push({ id: 'enc_cave', kind: 'quest', x: c.x, z: c.z, name: t(TX.caveName), until: g.time + 900, known: true });
    g.S.toast(TX.cave(d), 5000); sfx('discover');
    return true;
  }
  // ------------------------------------------------------------ the wandering merchant
  spawnTrader() {
    const g = this.g; if (this.trader || !this.open() || !this.ferryMet()) return false;
    const at = this.spot(72, 4, .35, 0) || this.spot(55, 4, .5, 0); if (!at) return false;
    const P = g.player.pos, C = this.cache, R = PR.rng(1 + Math.floor(Math.random() * 1e6));
    if (!C.rider) { C.rider = makeWanderer(777 + Math.floor(Math.random() * 99)); C.steed = makeSteed(Math.random() < .5 ? 'bay' : 'grey'); saddlebags(C.steed, R); C.mule = makeSteed('chestnut'); C.mule.root.scale.setScalar(.88); packLoad(C.mule, R); }
    // now and then he leads a saddled spare for sale instead of the pack horse (Roy, round 20); the lead is tied to his saddle
    const spare = Math.random() < SPARE_CHANCE ? pickR(R, ['white', 'black', 'dapple', 'grey', 'bay']) : null;
    if (spare && !C['spare_' + spare]) C['spare_' + spare] = makeSteed(spare);
    C.rope ||= new LeadRope(3.7, '#8a6a44');
    // he rides toward her and on past her, a few metres to one side of her path
    const side = (at.x - P.x) * Math.cos(at.a) - (at.z - P.z) * Math.sin(at.a) >= 0 ? 1 : -1; // the side of her path he is on
    const ex = P.x - Math.sin(at.a) * 90 + Math.cos(at.a) * 4 * side, ez = P.z - Math.cos(at.a) * 90 - Math.sin(at.a) * 4 * side;
    const tr = this.trader = { rig: C.rider, h: C.steed, m: spare ? C['spare_' + spare] : C.mule, spare, pos: new THREE.Vector3(at.x, g.world.ground(at.x, at.z), at.z), mpos: new THREE.Vector3(), heading: Math.atan2(ex - at.x, ez - at.z),
      mHeading: 0, spd: TROT, ex, ez, mode: 'ride', hailed: false, haltT: 0, talking: false, anim: { moving: false, ride: true, rideBob: 0, talk: false }, pitch: 0, mPitch: 0,
      wade: .9, climb: 1.15, radius: .8, lvl: this.lvl(at.x, at.z), seed: Math.floor(R() * 1e6), sold: new Set(), stock: null };
    tr.mHeading = tr.heading; tr.mpos.set(at.x - Math.sin(tr.heading) * 3.4, 0, at.z - Math.cos(tr.heading) * 3.4); tr.mpos.y = g.world.ground(tr.mpos.x, tr.mpos.z);
    g.scene.add(tr.h.root, tr.m.root, tr.rig.root, C.rope.mesh); tr.h.root.rotation.order = tr.m.root.rotation.order = 'YXZ';
    g.speakers.enc_trader = tr.rig;
    tr.it = g.addInteract({ pos: tr.pos, r: 3.6, h: 3.4, kind: 'trader', label: TX.tradeLabel, cond: () => !tr.talking && !g.cutscene, onUse: () => this.trade() });
    g.ui.toast(t(TX.trader), 3500, 'centre'); // round 23: Roy likes this one in the middle (explicit: a bundle has no module names on its stack) sfx('neigh', { vol: .5 });
    this.ride(tr, 0);
    return true;
  }
  dropTrader() {
    const g = this.g, tr = this.trader; if (!tr) return;
    g.removeInteract(tr.it); tr.h.root.removeFromParent(); tr.m?.root.removeFromParent(); tr.rig.root.removeFromParent(); this.cache.rope?.mesh.removeFromParent();
    delete g.speakers.enc_trader; this.trader = null;
    g.mapPins?.delete('trader'); // (round 23: his pin leaves the map with him)
  }
  ride(tr, dt) {
    const g = this.g, w = g.world, P = g.player.pos, d = Math.hypot(tr.pos.x - P.x, tr.pos.z - P.z);
    // he hails her once when they meet, waits while she lingers, then goes on his way
    if (tr.mode === 'ride' && !tr.hailed && d < 9.5 && !g.cutscene && !g.player.dead) { tr.mode = 'halt'; tr.hailed = true; tr.haltT = 0; g.S.toast(`<b>${t(NAMES.enc_trader.n)}:</b> ${t(TX.hail[Math.floor(Math.random() * TX.hail.length)])}`, 5000); sfx('snort', { vol: .6 }); }
    let want = Math.atan2(tr.ex - tr.pos.x, tr.ez - tr.pos.z), target = d < 26 && tr.mode === 'ride' ? WALK : TROT;
    if (tr.mode === 'halt') {
      want = Math.atan2(P.x - tr.pos.x, P.z - tr.pos.z) + .9; target = 0; // side-on to her, so she sees the packs and him
      if (!tr.talking) tr.haltT += dt;
      if (!tr.talking && (d > 22 || tr.haltT > 40)) { tr.mode = 'ride'; if (d < 30) g.S.toast(TX.bye, 3000); }
    }
    if (tr.mode === 'ride' && Math.hypot(tr.ex - tr.pos.x, tr.ez - tr.pos.z) < 8) { tr.ex += Math.sin(tr.heading) * 200; tr.ez += Math.cos(tr.heading) * 200; }
    if (tr.mode === 'ride' && d < 3.5) target = 0; // never ride her down
    // steer round what blocks the way (rocks, trees, water)
    if (target > 0) {
      for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
        const a = want + o, x = tr.pos.x + Math.sin(a) * 2.5, z = tr.pos.z + Math.cos(a) * 2.5;
        if (w.walkable(tr, tr.pos.x, tr.pos.z, x, z)) { _v.set(x, 0, z); w.resolve(_v, tr.radius); if (Math.abs(_v.x - x) + Math.abs(_v.z - z) < .3) { want = a; break; } }
      }
    }
    const turn = wrapA(want - tr.heading), yaw = Math.max(-1.6 * dt, Math.min(1.6 * dt, turn));
    tr.heading = wrapA(tr.heading + yaw);
    tr.spd += (target - tr.spd) * Math.min(1, dt * 1.5);
    if (tr.spd > .05) {
      const nx = tr.pos.x + Math.sin(tr.heading) * tr.spd * dt, nz = tr.pos.z + Math.cos(tr.heading) * tr.spd * dt;
      if (w.walkable(tr, tr.pos.x, tr.pos.z, nx, nz)) { tr.pos.x = nx; tr.pos.z = nz; w.resolve(tr.pos, tr.radius); } else tr.spd *= .5;
    }
    tr.pos.y = w.ground(tr.pos.x, tr.pos.z);
    // round 23 (Roy: "when a wandering trader comes near you, mark him on the map", with the centre-screen note as it is):
    // his pin on the minimap and the big map (drawn by ui.js from g.mapPins) follows him from the moment he is announced
    // until he rides out of reach (dropTrader takes it away)
    tr.pin ||= { x: 0, z: 0, kind: 'trader' }; tr.pin.x = tr.pos.x; tr.pin.z = tr.pos.z; g.mapPins?.set('trader', tr.pin);
    // the pack horse keeps a lead-rope's length behind
    const mx = tr.pos.x - tr.mpos.x, mz = tr.pos.z - tr.mpos.z, md = Math.hypot(mx, mz) || 1, gap = md - 3.4;
    let ms = 0;
    if (gap > 0) { ms = Math.min(gap * 3, Math.max(tr.spd, gap)); const st = Math.min(gap, ms * dt); tr.mpos.x += mx / md * st; tr.mpos.z += mz / md * st; tr.mHeading = wrapA(tr.mHeading + wrapA(Math.atan2(mx, mz) - tr.mHeading) * Math.min(1, dt * 3)); }
    tr.mpos.y = w.ground(tr.mpos.x, tr.mpos.z);
    if (d > 120) return; // far off nobody sees the gait: keep the rigs as they are
    this.pose(tr.h, tr.pos, tr.heading, tr, 'pitch', dt, { speed: spd01(tr.spd), turn: Math.max(-1, Math.min(1, yaw / Math.max(dt, 1e-3) / 2.5)), mounted: true, mps: tr.spd });
    if (tr.m) this.pose(tr.m, tr.mpos, tr.mHeading, tr, 'mPitch', dt, { speed: spd01(ms), mps: ms, graze: false });
    // the rider in the saddle
    const h = tr.h; h.root.updateMatrixWorld(true); h.seat.getWorldPosition(_v); h.seat.getWorldQuaternion(_q);
    tr.rig.root.position.copy(_v); tr.rig.root.quaternion.copy(_q);
    // the lead rope from the back of his saddle to the halter of the horse behind
    const rope = this.cache.rope; rope.mesh.visible = !!tr.m;
    if (tr.m) rope.set(h.body.localToWorld(_rp.set(0, .38, -.62)), bitPoint(tr.m, _rb));
    const A = tr.anim; A.rideBob = h.cycle; A.talk = tr.talking && g.ui.speaker === 'enc_trader';
    animateRig(tr.rig, dt, A);
    if (h.strike && d < 35) { try { audio.hoof(w.surfaceAt(tr.pos.x, tr.pos.z), tr.spd > 3.2 ? 'trot' : 'walk', .5 * (1 - d / 35)); } catch (e) { /* audio not ready */ } }
  }
  pose(h, pos, heading, tr, pk, dt, st) {
    const w = this.g.world, fx = Math.sin(heading), fz = Math.cos(heading);
    const hF = w.ground(pos.x + fx * .9, pos.z + fz * .9), hB = w.ground(pos.x - fx * .9, pos.z - fz * .9);
    const pt = Math.max(-.45, Math.min(.45, -Math.atan2(hF - hB, 1.8))) * .85;
    tr[pk] += (pt - tr[pk]) * Math.min(1, dt * 8);
    h.root.position.set(pos.x, (hF + hB) / 2, pos.z); h.root.rotation.set(tr[pk], heading, 0, 'YXZ');
    animateSteed(h, dt, st);
  }
  // ------------------------------------------------------------ his wares: for drachmas, at the level of the land he rides
  stock(tr) {
    const H = this.g.hero, lv = tr.lvl, coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
    if (!tr.stock) {
      const R = PR.rng(tr.seed || 1), out = [];
      // round 28: Normal grade only, at the level of the land he rides; the price follows the item's level (drops.js)
      for (let i = 0; i < (this.g.campGear ? 0 : 2); i++) { // (Roy 03.12: the campaign sells only its own weapons, campgear.js)
        const id = rollWeapon(Math.max(1, lv + Math.round((R() - .3) * 3)), R), W = WEAPONS[id];
        out.push({ key: 'w:' + id, id, kind: 'weapon', name: W.name, desc: L(`נזק ${W.dmg}, מהירות ${W.speed}, טווח ${W.reach}. נשק ברמה ${W.ilvl}.`, `Damage ${W.dmg}, speed ${W.speed}, reach ${W.reach}. A level ${W.ilvl} weapon.`),
          icon: iconFor(id), rarity: W.rarity, style: W.style, cost: Math.round(drachmaPrice(W.ilvl) * 1.3 / 5) * 5, once: true, min: W.minLevel }); // (a traveller asks a third over the smith)
      }
      const gear = Object.values(GEAR).filter((x) => !x.gift && !x.set && x.slot !== 'shield' && (x.minLevel || 1) <= lv + 3 && (x.minLevel || 1) >= lv - 8); // never a story gift (her sun-and-moon shield, Poseidon's scallop) nor the dragon set
      if (gear.length) { const x = pickR(R, gear); out.push({ key: 'g:' + x.id, id: x.id, kind: 'gear', name: x.name, desc: x.desc, icon: iconFor(x.id), rarity: x.rarity, slot: x.slot, cost: Math.round(drachmaPrice(x.minLevel || 1, { gear: true }) * 1.3 / 5) * 5, once: true, min: x.minLevel || 1 }); }
      for (const [id, cost, once] of [[potionFor('hp', lv), potionPrice(potionFor('hp', lv))], [potionFor('mp', lv), potionPrice(potionFor('mp', lv))], ['treasure_map', (90 + lv * 10) * 3, true], ['lore_scroll', (40 + lv * 5) * 3, true]].filter(([id]) => !isManaPotion(id))) // (Roy 03.12: no mana draught in the campaign)
        out.push({ key: 'i:' + id, id, kind: 'item', name: ITEMS[id].name, desc: ITEMS[id].desc, icon: iconFor(id), rarity: ITEMS[id].rarity || 'common', cost, once: !!once });
      if (tr.spare) out.unshift({ ...horseOffer(tr.spare, null), cost: horsePrice(lv), once: true });
      tr.stock = out;
    }
    return markLevelReq(H, tr.stock.filter((o) => !(o.once && tr.sold.has(o.key))).map((o) => { // (shop174, Roy 14.11: a weapon or gear above her level is sold too, marked)
      const owned = o.kind === 'weapon' ? H.weapons.includes(o.id) : o.kind === 'gear' ? H.gearOwned.includes(o.id) : false;
      const can0 = H.noLocks || !(o.kind === 'weapon' || o.kind === 'gear') || (o.min || 1) <= H.level, qmax = o.kind === 'item' && !o.once && ITEMS[o.id]?.stack && can0 ? maxBuy({ coins: H.count('drachma'), unit: o.cost, fits: (n) => SAT.fits(H, o.id, n) }) : 0; // (Roy 08.11: a number of draughts)
      return { ...o, qmax: qmax > 1 ? qmax : undefined, price: [coin(o.cost)], owned, can: !owned && H.count('drachma') >= o.cost, note: o.min > H.level ? L(`החל מרמה ${o.min}`, `From level ${o.min}`) : null };
    }));
  }
  shopState(tr) {
    const H = this.g.hero, list = this.g.shops?.sellable?.() || [], n = list.reduce((a, [, k, v]) => a + k * v, 0);
    return { who: 'enc_trader', title: TX.shopTitle, intro: TX.shopIntro, wallet: [{ id: 'drachma', n: H.count('drachma'), name: ITEMS.drachma.name, icon: iconFor('drachma') }],
      offers: this.stock(tr), sell: { n, text: TX.sell(n) } };
  }
  // she buys the spare: it stays where it stands, hers, and he rides on without it
  sellSpare(tr) {
    const g = this.g, m = tr.m; if (!tr.spare || !m) return;
    delete this.cache['spare_' + tr.spare]; // that model is her horse now
    g.vehicles?.adoptModel(m, tr.spare, tr.mpos, tr.mHeading, 'wander_' + Math.floor(Math.random() * 1e6));
    tr.m = null; tr.spare = null; this.cache.rope.mesh.visible = false;
  }
  async trade() {
    const g = this.g, tr = this.trader; if (!tr || tr.talking || g.ui.modal) return;
    tr.talking = true; tr.mode = 'halt'; tr.hailed = true; tr.haltT = 0;
    try {
      for (;;) { // Roy 27.10 (#11): his "Sell" opens the sale window (shops.js sellWin), and "Back to the wares" returns here
      const r = await g.ui.openShop(this.shopState(tr), { onSellWin: true,
        data: () => g.invData?.(),
        refresh: () => this.shopState(tr),
        onBuy: (key, qty = 1) => {
          const o = this.stock(tr).find((x) => x.key === key); if (!o || !o.can) return false;
          const n = o.qmax > 1 ? Math.max(1, Math.min(o.qmax, Math.floor(+qty) || 1)) : 1;
          g.hero.takeItem('drachma', o.cost * n); if (o.kind === 'horse') this.sellSpare(tr); else { g.give(o.id, n); g.shops?.putOn?.(o); } if (o.once) tr.sold.add(o.key); g.shops?.saveNow?.(); // (shops.js: a piece for an empty place goes on; online, saved at once)
          return this.shopState(tr);
        },
        onSell: () => {
          const H = g.hero; let n = 0;
          for (const [id, k, v] of g.shops?.sellable?.() || []) { H.takeItem(id, k); n += k * v; }
          if (!n) return false;
          H.addItem('drachma', coinIncome(n)); g.autosave?.(); g.shops?.saveNow?.(); // (online x1.5, shops.js coinIncome)
          return this.shopState(tr);
        },
      });
      if (r !== 'sell' || !g.shops || (await g.shops.sellWin(null, { who: 'enc_trader', title: TX.shopTitle })) !== 'back') break;
      }
    } finally { tr.talking = false; tr.haltT = Math.min(tr.haltT, 30); g.autosave?.(); }
  }
}
