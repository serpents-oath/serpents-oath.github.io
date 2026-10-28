// BETA ONLINE JOBS, phase 3 (Roy's jobs spec, SerpentsOath_Jobs.md 14.1, 15.1, 15.6, 15.8): Chiron, the quests of the jobs and
// the three new step kinds (15: "trial, sneak, job"). ONLINE ONLY: jobplaces.js installs it, only online (main.js).
//   q_four_paths   (15.1, level 8, Chiron in Elaia) talk to Chiron · visit a hall · swear a first oath (job) -> Water of Lethe
//                  (the server: claim_quest_lethe, once a character), 2 healing draughts, 2 nectars (the mana draught), drachmas
//   q_second_oath  (15.1, level 30, Chiron in the first job's hall) talk to Chiron · pass another hall's trial -> the second job
//   q_oath_<job>   (15.6) the trials: warrior a `trial` (three Spartoi rise by Thebes, in time), archer kill 15 Stymphalian
//                  birds, rogue a `sneak` to the sphinx's lair and a chest (the riddle scroll), mage Tiresias by Thebes, 5
//                  herbs by Kirrha, 2 braziers; each ends back with the hall's master, who gives the oath (J.chiron.secondOath)
//   q_arrows_scythian (15.8, full) 15 great feathers round Delphi, 10 Stymphalian birds downed from over 10 m -> Scythian
//                  arrows, and Teucer makes them from then on (jobshops.js). The later arrow quests are stubs (STUB_QUESTS).
// The step kinds: `trial`, `sneak` and `job` are run here like `ext` (quests.js EXTK): where they are (quests.ext[id]) and when
// they end (advanceExt).
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { L } from '../text.js';
import { t } from '../i18n.js';
import { ITEMS } from '../weapons.js';
import { addQuests } from '../quests.js';
import { namedId } from './jobarms.js';
import { resolve } from '../catalog.js';
import { audio } from '../audio.js';

export const HALL_OF = { warrior: 'marathon', archer: 'grove', rogue: 'den', mage: 'hecate' };
export const MASTER_OF = { warrior: 'kallimachos', archer: 'atalanta', rogue: 'autolycus', mage: 'circe' };
const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
const back = (job) => ({ k: 'ext', id: 'back', job, text: L(`חזרי ל${{ warrior: 'קלימכוס בשדה מרתון', archer: 'אטלנטה בחורשת ארטמיס', rogue: 'אוטוליקוס במאורה', mage: 'קירקה במקדש הקטה' }[job]}`, `Go back to ${{ warrior: 'Kallimachos on the Plain of Marathon', archer: "Atalanta in Artemis' Grove", rogue: 'Autolycus in his den', mage: 'Circe at the Temple of Hecate' }[job]}`) });

export const JQ = [
  { id: 'q_four_paths', ext: true, giver: { place: 'elaia', role: 'chiron' }, lvl: 8, noReturn: true, expMul: .6, jobs: true,
    title: L('ארבעת השבילים', 'The Four Paths'),
    offer: L('כירון מחכה בכיכר של אליאה. יש ארבע דרכים, ולכל אחת היכל לא רחוק.', "Chiron waits on Elaia's square. There are four paths, each with a hall not far off."),
    steps: [
      { k: 'ext', id: 'chiron', text: L('דברי עם כירון בכיכר של אליאה', "Talk to Chiron on Elaia's square") },
      { k: 'ext', id: 'hall', text: L('בקרי באחד מארבעת ההיכלים (מסומנים במפה)', 'Visit one of the four halls (marked on the map)') },
      { k: 'job', text: L('ברמה 10: הישבעי שבועה ראשונה אצל אחד המדריכים', 'At level 10: swear a first oath with one of the masters') },
    ],
    reward: { items: [['potion_hp', 2], ['potion_mp', 2], ['drachma', 300]] } },
  { id: 'q_second_oath', ext: true, giver: { place: 'elaia', role: 'chiron' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('השבועה השנייה', 'The Second Oath'),
    offer: L('ברמה 30 האלים מאפשרים שבועה שנייה, לדרך נוספת.', 'At level 30 the gods allow a second oath, for another path.'),
    steps: [
      { k: 'ext', id: 'chiron', text: L('דברי עם כירון', 'Talk to Chiron') },
      { k: 'ext', id: 'oath', text: L('עברי את ניסיון השבועה השנייה בהיכל של מקצוע אחר', 'Pass the Second Oath trial at the hall of another job') },
    ],
    reward: { items: [['potion_hp', 3]] } },
  { id: 'q_oath_warrior', ext: true, giver: { place: 'marathon', role: 'kallimachos' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: הספרטוי', 'The Oath Trial: the Spartoi'),
    offer: L('שיני הדרקון של קדמוס עוד זרועות באדמה של תבאי. שלושה לוחמים יצמחו מהן. הביסי אותם.', "The dragon's teeth Cadmus sowed still lie in the earth of Thebes. Three warriors will rise from them. Beat them."),
    steps: [
      { k: 'trial', id: 'spartoi', n: 3, at: 'thebai', r0: 130, r1: 230, secs: 150, text: L('בשדה ליד תבאי: הביסי את שלושת הספרטוי בזמן', 'In the field by Thebes: beat the three Spartoi in time') },
      back('warrior'),
    ],
    reward: { items: [['potion_hp', 2]] } },
  { id: 'q_oath_archer', ext: true, giver: { place: 'grove', role: 'atalanta' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: ציפורי סטימפלוס', 'The Oath Trial: the Stymphalian Birds'),
    offer: L('ציפורי הנחושת של סטימפלוס. חמש־עשרה מהן, והעין שלך תהיה של קשתת.', "The bronze birds of Stymphalos. Fifteen of them, and your eye will be an archer's."),
    steps: [
      { k: 'kill', type: ['stymphalian'], n: 15, at: 'stymphalos', r: 700, text: L('הביסי 15 ציפורי סטימפלוס', 'Down 15 Stymphalian birds') },
      back('archer'),
    ],
    reward: { items: [['potion_hp', 2]] } },
  { id: 'q_oath_rogue', ext: true, giver: { place: 'den', role: 'autolycus' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: מגילת החידות', 'The Oath Trial: the Scroll of Riddles'),
    offer: L('הספינקס ישנה על מגילת החידות שלה, ליד תבאי. תביאי לי אותה. ואם היא פוקחת עין, חוזרים להתחלה.', 'The sphinx sleeps on her scroll of riddles, near Thebes. Bring it to me. And if she opens an eye, you start again.'),
    steps: [
      { k: 'sneak', id: 'sphinx', at: 'thebai', r0: 160, r1: 260, text: L('התגנבי אל המאורה של הספינקס בלי שאף מפלצת תבחין בך', "Sneak to the sphinx's lair without any monster noticing you") },
      { k: 'chest', from: 'prev', r0: 1, r1: 3, items: [['riddle_scroll', 1]], text: L('גנבי את מגילת החידות מהתיבה', 'Steal the scroll of riddles from the chest') },
      back('rogue'),
    ],
    reward: { items: [['potion_hp', 2]] } },
  { id: 'q_oath_mage', ext: true, giver: { place: 'hecate', role: 'circe' }, lvl: 30, noReturn: true, expMul: .5, jobs: true,
    title: L('ניסיון השבועה: עיני העיוור', "The Oath Trial: the Blind Man's Eyes"),
    offer: L('טירסיאס רואה את מה שאחרים לא. לכי אליו לתבאי, ועשי מה שהוא אומר.', 'Tiresias sees what others cannot. Go to him by Thebes, and do as he says.'),
    steps: [
      { k: 'ext', id: 'tiresias', at: 'thebai', r0: 70, r1: 130, text: L('דברי עם טירסיאס, הנביא העיוור, ליד תבאי', 'Talk to Tiresias, the blind seer, by Thebes') },
      { k: 'collect', item: 'kirrha_herb', n: 5, at: 'kirrha', r: 320, text: L('אספי 5 עשבים ליד קירה', 'Gather 5 herbs near Kirrha') },
      { k: 'use', at: 'thebai', r0: 50, r1: 110, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('העשבים בוערים באש סגולה.', 'The herbs burn with a violet flame.'), take: [['kirrha_herb', 2]], text: L('הדליקי את המבער הראשון ליד תבאי', 'Light the first brazier by Thebes') },
      { k: 'use', at: 'thebai', r0: 50, r1: 110, shrine: true, label: L('להדליק את המבער', 'Light the brazier'), msg: L('העשן מתפתל למעלה כמו נחש.', 'The smoke coils upward like a serpent.'), take: [['kirrha_herb', 3]], text: L('הדליקי את המבער השני', 'Light the second brazier') },
      back('mage'),
    ],
    reward: { items: [['potion_mp', 3]] } },
  { id: 'q_arrows_scythian', ext: true, giver: { place: 'grove', role: 'atalanta' }, lvl: 30, noReturn: true, expMul: .6, jobs: true,
    title: L('חצים סקיתיים', 'Scythian Arrows'),
    offer: L('"חיצי ארד טובים לצבאים. לא למה שמחכה לך."', '"Bronze arrows are fine for deer. Not for what waits for you."'),
    steps: [
      { k: 'collect', item: 'great_feather', n: 15, hunt: ['harpy'], at: 'delphoi', r: 800, text: L('אספי 15 נוצות גדולות מעופות סביב דלפי', 'Collect 15 great feathers from birds round Delphi') },
      { k: 'ext', id: 'ranged', n: 10, at: 'stymphalos', text: L('הפילי 10 ציפורי סטימפלוס מטווח של יותר מ־10 מ׳', 'Down 10 Stymphalian birds from more than 10 m') },
      back('archer'),
    ],
    reward: { items: [['arrows:arc_scythian_arrows', 1]] } },
];
// 15.8: the later arrow quests, written down, not yet playable (they need monsters and places phases 6-7 bring); the shop says so
export const STUB_QUESTS = [
  { id: 'q_arrows_gryphon', lvl: 80, giver: 'teucer', title: L('נוצות הגריפון', 'Gryphon Feathers') },
  { id: 'q_arrows_hydra', lvl: 140, giver: 'teucer', title: L('הדם של ההידרה', "The Hydra's Blood") },
  { id: 'q_arrows_apollo', lvl: 200, giver: 'atalanta', title: L('אש השמש', 'Fire of the Sun') },
];
export const JQ_BY = Object.fromEntries(JQ.map((q) => [q.id, q]));

// the quests' own items (the herbs, the scroll, the feathers): quest items, never sold
function addItems() {
  const reg = (id, o) => { ITEMS[id] ||= { id, kind: 'quest', stack: true, ...o }; };
  reg('kirrha_herb', { color: '#7ab84a', name: L('עשב מקירה', 'Herb of Kirrha'), desc: L('עשב מר שגדל בין הסלעים ליד קירה. טירסיאס ביקש חמישה.', 'A bitter herb that grows among the rocks by Kirrha. Tiresias asked for five.') });
  reg('riddle_scroll', { color: '#e8d8a8', name: L('מגילת החידות', 'Scroll of Riddles'), desc: L('החידות של הספינקס. אוטוליקוס רוצה אותה.', "The sphinx's riddles. Autolycus wants it.") });
  reg('great_feather', { color: '#f2eee4', name: L('נוצה גדולה', 'Great Feather'), desc: L('נוצת כנף ארוכה וחזקה, טובה לחיצים.', 'A long, strong flight feather, good for arrows.') });
}

// ------------------------------------------------------------------------------------------- install
// ctx (jobplaces.js): { hall(job) -> {x, z, place, name}, npcPos(key) -> {x, z} | null, placeTiresias(on, at), anyHallNear(p) }
export function installJobQuests(g, ctx) {
  addItems();
  for (const q of JQ) for (const s of q.reward.items || []) if (typeof s[0] === 'string' && s[0].startsWith('arrows:')) { const id = namedId(s[0].slice(7)); s[0] = id && resolve(id) ? id : 'potion_hp'; }
  addQuests(JQ);
  const F = () => (g.flags.jq ||= { herbs: [] }); // this module's own state in the save (g.flags)
  const Q = () => g.quests, act = (id) => !!Q()?.act?.[id], stepOf = (id) => Q()?.extStep(id), done = (id) => !!Q()?.done?.has(id);
  const toast = (x, ms = 4000) => g.ui?.toast?.(t(x), ms);
  const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };
  let trial = null, sneak = null, herbs = [], sphinx = null, acc = 0, hooked = null;

  // where each step of ours is (the tracker's arrow, the map's goal)
  const where = (q, s) => {
    const J = g.jobs, Qs = Q();
    if (s.id === 'chiron') return ctx.npcPos('chiron') || ctx.elaia();
    if (s.id === 'hall') { const p = g.player?.pos; let best = null, bd = Infinity; for (const j of JOBS) { const h = ctx.hall(j); if (!h?.known()) continue; const d = p ? Math.hypot(h.x - p.x, h.z - p.z) : 0; if (d < bd) { bd = d; best = h; } } return best && { x: best.x, z: best.z }; }
    if (s.k === 'job') { const p = g.player?.pos; let best = null, bd = Infinity; for (const j of JOBS) { const h = ctx.hall(j); if (!h?.known()) continue; const d = p ? Math.hypot(h.x - p.x, h.z - p.z) : 0; if (d < bd) { bd = d; best = h; } } return best && ctx.npcPos(MASTER_OF[best.job]); }
    if (s.id === 'oath') { for (const j of JOBS) if (act('q_oath_' + j)) return Qs.targetOf(JQ_BY['q_oath_' + j]); const p = g.player?.pos; let best = null, bd = Infinity; for (const j of JOBS) { if (j === J?.active || !ctx.hall(j)?.known()) continue; const h = ctx.hall(j), d = p ? Math.hypot(h.x - p.x, h.z - p.z) : 0; if (d < bd) { bd = d; best = h; } } return best && { x: best.x, z: best.z }; }
    if (s.id === 'back') return ctx.npcPos(MASTER_OF[s.job]) || ctx.hall(s.job);
    if (s.k === 'trial' || s.id === 'tiresias') return Qs.spotFor(q, s);
    if (s.k === 'sneak') { const B = Qs.spotFor(q, s); if (!B) return null; return sneak?.go ? B : startOf(B); }
    if (s.id === 'ranged') { const p = T.PLACES[s.at]; return p && { x: p.x, z: p.z }; }
    return null;
  };
  // the sneak's start: 70 m from the lair, toward Thebes
  const startOf = (B) => { const c = T.PLACES.thebai, dx = c.x - B.x, dz = c.z - B.z, d = Math.hypot(dx, dz) || 1; return { x: B.x + dx / d * 70, z: B.z + dz / d * 70 }; };

  // g.quests is made after this (main.js startGame): hook it once it is there
  function hook(Qs) {
    if (hooked === Qs) return; hooked = Qs;
    for (const q of JQ) Qs.ext[q.id] = (s) => where(q, s);
    const complete0 = Qs.complete.bind(Qs);
    Qs.complete = (q) => { const r = complete0(q); if (q.id === 'q_four_paths') g.jobs?.claimLethe?.('q_four_paths'); if (q.id === 'q_arrows_scythian') toast(L('טאוקרוס יודע עכשיו להכין לך חיצים סקיתיים.', 'Teucer now knows how to make you Scythian arrows.'), 5000); return r; };
    const kill0 = Qs.onKill.bind(Qs);
    Qs.onKill = (e) => {
      kill0(e);
      const p = g.player?.pos;
      if (trial && e.trialFoe === trial.key) { const st = Qs.act[trial.q.id]; if (st) { st.n++; if (st.n >= trial.s.n) { endTrial(true); } else g.autosave?.(); } }
      if (stepOf('q_arrows_scythian') === 'ranged' && e.type === 'stymphalian' && p && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 10) {
        const st = Qs.act.q_arrows_scythian; st.n++; if (st.n >= 10) Qs.advanceExt('q_arrows_scythian', 'ranged'); else { g.autosave?.(); Qs.refreshMarks(); }
      } else if (stepOf('q_arrows_scythian') === 'ranged' && e.type === 'stymphalian') toast(L('קרוב מדי: רק מטווח של יותר מ־10 מ׳ זה נחשב.', 'Too close: it only counts from more than 10 m.'), 2500);
    };
  }

  // ---- trial (15: "waves of monsters in a limited time at a marked place; fail -> the step starts over")
  function startTrial(q, s, at) {
    const key = q.id + ':' + (g.time | 0), lv = 30;
    trial = { q, s, at, key, t: s.secs || 150, foes: [] };
    g.trial = true; Q().act[q.id].n = 0;
    toast(L('האדמה רועדת. שיני הדרקון נובטות!', "The ground shakes. The dragon's teeth sprout!"), 4500); sfx('discover'); g.shake?.(.5);
    for (let i = 0; i < s.n; i++) {
      const a = i / s.n * Math.PI * 2 + .4, x = at.x + Math.sin(a) * 9, z = at.z + Math.cos(a) * 9;
      const e = g.spawnEnemy?.('stoneSoldier', x, z, { level: lv, spawnFx: true }); if (!e) continue;
      e.trialFoe = key; e.spartos = true; e.name = L('ספרטוס', 'Spartos'); trial.foes.push(e);
      g.fx?.spawn?.(new THREE.Vector3(x, g.world.ground(x, z) + .3, z), 24, { colors: ['#6a4a2a', '#a8884a', '#e8d9a0'], speed: 4, life: 1, gravity: 6, size: .2, spread: 1 });
    }
  }
  function endTrial(won, why) {
    if (!trial) return; const { q, foes } = trial; trial = null; g.trial = false;
    for (const e of foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    if (won) { toast(L('הספרטוי חוזרים לאדמה. עברת את הניסיון.', 'The Spartoi sink back into the earth. You passed the trial.'), 5000); sfx('quest_done'); Q().advanceExt(q.id, 'spartoi'); }
    else { Q().act[q.id] && (Q().act[q.id].n = 0); toast(why || L('הניסיון נכשל. חזרי לסימן כדי לנסות שוב.', 'The trial failed. Go back to the mark to try again.'), 5000); Q().refreshMarks(); }
  }
  // ---- sneak (15: "from point to point with no monster noticing; noticed -> back to the start")
  function tickSneak(q, s, p) {
    const B = Q().spotFor(q, s); if (!B) return;
    sneak ||= { go: false };
    const A = startOf(B);
    if (!sneak.go) { if (Math.hypot(p.x - A.x, p.z - A.z) < 6) { sneak.go = true; toast(L('מכאן בשקט. אם מפלצת תבחין בך, חוזרים לכאן.', 'Quietly from here. If a monster notices you, you come back here.'), 5000); sfx('magic'); Q().refreshMarks(); } return; }
    // the sphinx sleeps by her lair (the elite of Boeotia), 16 m off the chest
    if (!sphinx || sphinx.dead) { const d = Math.hypot(p.x - B.x, p.z - B.z); if (d < 140) { sphinx = g.spawnEnemy?.('sphinx', B.x + 12, B.z + 10, { level: 33, elite: true }); if (sphinx) { sphinx.aggro = 10; sphinx.lairGuard = true; } } }
    for (const e of g.enemies || []) {
      if (e.dead || e.animal || e.state !== 'chase') continue;
      if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 35) continue;
      sneak.go = false; toast(L('ראו אותך! חזרי לנקודת ההתחלה.', 'You were seen! Back to the starting point.'), 4500); sfx('bell'); Q().refreshMarks(); return;
    }
    if (Math.hypot(p.x - B.x, p.z - B.z) < 5) { sneak = null; toast(L('הגעת למאורה בלי שאיש ראה.', 'You reached the lair unseen.'), 4000); Q().advanceExt(q.id, 'sphinx'); }
  }
  // ---- the herbs of Kirrha (q_oath_mage): five glinting on the rocks while she is near
  function herbSpots() {
    const c = T.PLACES.kirrha, out = []; if (!c) return out;
    for (let i = 0, k = 0; out.length < 7 && k < 80; k++) { const a = k * 2.399 + .7, r = 70 + (k * 37 % 160); const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = T.heightAt(x, z); if (h > 1.5 && T.waterAt(x, z, h, T.coastDist(x, z)) == null && T.roadAt(x, z) > 4) { out.push({ x, z, i: i++ }); } }
    return out;
  }
  function tickHerbs(p, dt) {
    const H = g.hero, need = 5 - H.count('kirrha_herb'); const c = T.PLACES.kirrha;
    if (!c || need <= 0 || Math.hypot(p.x - c.x, p.z - c.z) > 380) { herbs = herbs.filter((h) => g.pickups?.includes(h.loot)); return; }
    if (!herbs.length || herbs.every((h) => !g.pickups?.includes(h.loot))) {
      herbs = herbSpots().slice(0, need).map((s) => { g.dropLoot?.('kirrha_herb', 1, s.x, s.z, true); return { ...s, loot: g.pickups?.[g.pickups.length - 1], fx: 0 }; });
    }
    for (const h of herbs) if (g.pickups?.includes(h.loot) && (h.fx -= dt) <= 0) { h.fx = .8; const lp = h.loot.pos || h; g.fx?.spawn?.(new THREE.Vector3(lp.x, g.world.ground(lp.x, lp.z) + .6, lp.z), 6, { colors: ['#b8ff8a', '#ffffff', '#7ab84a'], speed: 1.4, life: .9, gravity: -1, size: .12, spread: .5 }); }
  }

  // ---- every quarter of a second
  g.updaters.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    acc += dt; if (acc < .25) return; const step = acc; acc = 0;
    const p = g.player?.pos; if (!p || g.world?.realm) return;
    // job: an oath sworn (also when she already had a job when she met Chiron)
    if (Qs.extStep('q_four_paths') === 'job' && g.jobs?.active) Qs.advanceExt('q_four_paths', 'job');
    if (Qs.extStep('q_four_paths') === 'hall' && ctx.anyHallNear(p)) { toast(L('היכל של אחת הדרכים. המדריך מחכה לך ברמה 10.', 'A hall of one of the paths. Its master waits for you at level 10.'), 5000); Qs.advanceExt('q_four_paths', 'hall'); }
    // the trial
    const ts = Qs.extStep('q_oath_warrior') === 'spartoi' ? JQ_BY.q_oath_warrior : null;
    if (ts) {
      const s = ts.steps[0], at = Qs.spotFor(ts, s);
      if (at && !trial && Math.hypot(p.x - at.x, p.z - at.z) < 14 && !g.cutscene) startTrial(ts, s, at);
      if (trial) {
        trial.t -= step;
        if (g.player.dead) endTrial(false, L('נפלת. הניסיון מתחיל מחדש.', 'You fell. The trial starts over.'));
        else if (Math.hypot(p.x - trial.at.x, p.z - trial.at.z) > 45) endTrial(false, L('יצאת מהזירה. הניסיון נכשל.', 'You left the field. The trial failed.'));
        else if (trial.t <= 0) endTrial(false, L('הזמן עבר. הניסיון נכשל.', 'Time is up. The trial failed.'));
        else if (Math.ceil(trial.t) % 30 === 0 && Math.ceil(trial.t) !== trial.said) { trial.said = Math.ceil(trial.t); toast(L(`נשארו ${trial.said} שניות`, `${trial.said} seconds left`), 1800); }
      }
    } else if (trial) endTrial(false);
    if (Qs.extStep('q_oath_rogue') === 'sphinx') tickSneak(JQ_BY.q_oath_rogue, JQ_BY.q_oath_rogue.steps[0], p); else sneak = null;
    if (sphinx && (sphinx.dead || (!act('q_oath_rogue') && Math.hypot(p.x - sphinx.pos.x, p.z - sphinx.pos.z) > 150))) { if (!sphinx.dead) { sphinx.dispose?.(); g.enemies = g.enemies.filter((x) => x !== sphinx); } sphinx = null; }
    if (act('q_oath_mage')) { const s = Qs.step(JQ_BY.q_oath_mage); if (s?.k === 'collect') tickHerbs(p, step); if (s?.id === 'tiresias') ctx.placeTiresias(true, Qs.spotFor(JQ_BY.q_oath_mage, s)); else ctx.placeTiresias(false); } else ctx.placeTiresias(false);
  } });

  // ------------------------------------------------------------------ the API the halls' people call (jobplaces.js)
  const api = {
    act, done, stepOf,
    begin: (id, who) => Q()?.begin(id, who ? t(who) : null),
    advance: (id, stepId) => Q()?.advanceExt(id, stepId),
    track: (id) => { if (Q()?.track(id)) Q().refreshMarks(); },
    // q_second_oath: the trial a hall gives (the one of a job she does not hold)
    trialOpen: (job) => stepOf('q_second_oath') === 'oath' && g.jobs?.active && g.jobs.active !== job && !g.jobs.second && !JOBS.some((j) => act('q_oath_' + j)),
    trialBack: (job) => stepOf('q_oath_' + job) === 'back',
    // the trial passed and the master has sworn her: the sub-quest and the second oath end
    trialDone: (job) => { if (stepOf('q_oath_' + job) === 'back') Q().advanceExt('q_oath_' + job, 'back'); if (stepOf('q_second_oath') === 'oath') Q().advanceExt('q_second_oath', 'oath'); },
    flags: F, JQ, JQ_BY, STUB_QUESTS,
  };
  g.jobQuests = api;
  return api;
}
