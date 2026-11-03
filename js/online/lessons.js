// BETA ONLINE JOBS, the skill economy phase 1 (Roy 30.10; skillecon.js is the table, this the game's side of it). ONLINE ONLY:
// main.js installs it after the job modules and questskills.js, only online.
//   the lessons     every built lesson (jobs/lessons_all.js: job 2's 16, and jobs 3-5 of all four jobs) joins the
//                   quests' table (quests.js addQuests); the master of her active job
//                   (jobplaces.js talkMaster -> g.lessons.options) gives each once she holds the tier, is on its path, has its
//                   level and the lesson before it; its two `ext` steps run here: the champion (an elite of the area's kind,
//                   2 levels over her, x8 health, two at its side: the Herald's Road's Podarge made general) and the way back
//   what they teach questskills.js questTeach: each lesson's skills (x1.5), each ultimate's trial's (x2), Teucer's gryphon and
//                   hydra arrows' (x1.5): done, the quest lets the trainer sell them (jobshops.js)
//   g.skillEcon     why(id) the reason she may not learn it now (skillecon.js learnProblem) or null; learn(id) pays for it on the
//                   server (learn_job_skill: the quest in her saved world, her level, tier and path, the fee from the purse,
//                   under the row's lock), then learns it here. The halls' trainers, the priests and the masters' ultimates
//                   come through it (jobshops.js P.buy, warrior_quests.js, mage_quests.js)
// A dev start with no character (jobsdev.js): the same rules on the stand-in row (DEV_RPC below), the page takes the fee.
import * as THREE from '../three.module.min.js';
import { t } from '../i18n.js';
import { SKILLS, ITEMS, ITEM_MODELS, ITEM_BUILD } from '../weapons.js';
import { addQuests } from '../quests.js';
import { audio } from '../audio.js';
import { DEV_RPC } from './jobsdev.js';
import { LESSON_QUESTS, LESSON_Q_BY, MASTER, LESSON_ITEMS } from './jobs/lessons_all.js';
import { SOURCE, LESSONS, LESSON_BY, learnProblem } from './skillecon.js';
import { questTeach } from './questskills.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });
const sfx = (n, o) => { try { audio.sfxPlay?.(n, o); } catch { /* audio not started */ } };

// what each quest teaches (questskills.js): at load, so the trainers know before the first frame
for (const l of LESSONS) if (l.built) questTeach(l.id, l.skills, { kind: 'lesson', fee: 1.5 });
for (const s of Object.values(SOURCE)) {
  if (s.src === 'ult') questTeach(s.quest, [s.id], { kind: 'ult', fee: 2 });
  if (s.src === 'arrow') questTeach(s.quest, [s.id], { kind: 'arrow', fee: 1.5 });
}

// the lessons' quest-only items (lessons_all.js LESSON_ITEMS: some lessons ask for some): ITEMS entries of kind 'quest', ids qi_...;
// js/questitems.js does the rest (drops only for her, capped at the count, never sold, traded or stashed; the server refuses qi_ in trades)
for (const it of Object.values(LESSON_ITEMS)) ITEMS[it.id] ||= { id: it.id, kind: 'quest', stack: true, color: it.color, name: it.name, desc: it.desc, lessonItem: it.quest };
// its look (the satchel's icon, the drop on the ground): an existing item's model, by `icon` (lessons_kit.js), looked up when drawn
for (const it of Object.values(LESSON_ITEMS)) if (it.icon) ITEM_MODELS[it.id] ||= (g0) => (ITEM_MODELS[it.icon] || ITEM_BUILD[it.icon])(g0);

// the server's reasons (learn_job_skill), and the page's own (skillecon.js learnProblem: the same codes)
export const ERR = {
  SKILL_NOT_SOLD: L('את הכישור הזה לא מוכרים', 'This skill is not for sale', 'Esta habilidad no se vende'),
  LESSON_NOT_READY: L('השיעור שלו יגיע בעדכון הבא', 'Its lesson comes in a later update', 'Su lección llegará en una próxima actualización'),
  JOB_NOT_ACTIVE: L('רק למקצוע הפעיל שלך', 'Only for your active job', 'Solo para tu oficio activo'),
  NO_JOB: L('קודם בוחרים מקצוע (כירון, רמה 8)', 'Choose your profession first (Chiron, level 8)', 'Primero elige tu profesión (Quirón, nivel 8)'),
  TIER_LOW: L('צריך עבודה גבוהה יותר', 'You need a higher job tier', 'Necesitas un rango de oficio más alto'),
  PATH_INVALID: L('זה לא הנתיב שלך', 'That is not your path', 'Ese no es tu camino'),
  LEVEL_LOW: L('הרמה שלך עוד נמוכה מדי', 'Your level is still too low', 'Tu nivel aún es demasiado bajo'),
  QUEST_NEEDED: L('קודם המשימה שמלמדת אותו', 'First the quest that teaches it', 'Primero la misión que la enseña'),
  SKILL_KNOWN: L('את כבר יודעת אותו', 'You already know it', 'Ya la conoces'),
  NO_DRACHMA: L('אין לך מספיק דרכמות', 'You do not have enough drachmas', 'No tienes suficientes dracmas'),
  NOT_PRIEST: L('רק הכוהן של העיר שלו מלמד אותו', "Only its own town's priest teaches it", 'Solo el sacerdote de su ciudad la enseña'),
};

export function installLessons(g, { ui } = {}) {
  if (g.lessons) return g.lessons;
  addQuests(LESSON_QUESTS);
  const Q = () => g.quests, act = (id) => !!Q()?.act?.[id], done = (id) => !!Q()?.done?.has(id), stepOf = (id) => Q()?.extStep(id);
  const toast = (x, ms = 4000) => (ui || g.ui)?.toast?.(t(x), ms);
  let hooked = null, acc = 0, fight = null, busy = false;

  // ---- where the ext steps are; the master's own word as the lesson ends
  function hook(Qs) {
    if (hooked === Qs) return; hooked = Qs;
    for (const q of LESSON_QUESTS) Qs.ext[q.id] = (s) => (s.id === 'back' ? g.jobPlaces?.ctx?.npcPos?.(s.master) || null : Qs.spotFor(q, s));
  }

  // ---- the champion: it rises when she comes near its mark; it falls, the step ends; she leaves or falls, the fight is off
  function spawnBoss(q, s, at) {
    const B = s.boss, lv = Math.max(1, (g.hero?.level || q.lvl) + (B.dl || 2));
    const e = g.spawnEnemy?.(B.type, at.x + 8, at.z + 6, { level: lv, elite: true, spawnFx: true }); if (!e) return [];
    e.maxHp = e.hp = Math.round(e.maxHp * (B.hp || 8)); e.baseMaxHp = e.maxHp; e.name = B.name; e.lairGuard = true; e.state = 'chase'; e.miniBoss = true; e.lessonBoss = q.id;
    const sc = (e.rig?.root?.scale?.x || 1) * 1.3; e.rig?.root?.scale?.setScalar?.(sc);
    if (B.tint && e.rig?.root) e.rig.root.traverse((o) => { if (o.isMesh && o.material?.color && !Array.isArray(o.material)) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(B.tint), .45); } });
    const out = [e];
    for (let i = 0; i < (B.escorts || 0); i++) { const a = i * Math.PI + .7, x = at.x + 8 + Math.sin(a) * 5, z = at.z + 6 + Math.cos(a) * 5; const h = g.spawnEnemy?.(B.type, x, z, { level: g.hero?.level || q.lvl, spawnFx: true }); if (h) { h.lairGuard = true; h.state = 'chase'; out.push(h); } }
    return out;
  }
  function tickFight(q, s, p) {
    const at = Q().spotFor(q, s); if (!at) return;
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (!fight || fight.q !== q) {
      if (fight) endFight();
      if (d > 30 || g.cutscene || g.player.dead) return;
      fight = { q, s, at, foes: spawnBoss(q, s, at) }; if (!fight.foes.length) { fight = null; return; }
      toast(s.start, 4500); sfx('boss_roar', { vol: .7 }); g.shake?.(.4);
      return;
    }
    if (fight.foes[0].dead) {
      endFight(); const M = MASTER[q.giver.role];
      toast(L(`${s.boss.name.he} נפל. חזרי ל${M.n.he}.`, `${s.boss.name.en} has fallen. Go back to ${M.n.en}.`, `${s.boss.name.es} ha caído. Vuelve con ${M.n.es}.`), 4500);
      sfx('quest_done'); Q().advanceExt(q.id, 'boss'); return;
    }
    if (d > 70 || g.player.dead) { endFight(); toast(g.player.dead ? L('נפלת. חזרי לסימן כדי לנסות שוב.', 'You fell. Go back to the mark to try again.', 'Caíste. Vuelve a la marca para intentarlo de nuevo.') : L('התרחקת, והאלוף נעלם. חזרי לסימן כדי לנסות שוב.', 'You went too far and the champion is gone. Go back to the mark to try again.', 'Te alejaste demasiado y el campeón se fue. Vuelve a la marca para intentarlo de nuevo.'), 4500); }
  }
  function endFight() {
    if (!fight) return;
    for (const e of fight.foes) if (!e.dead) { e.dead = true; e.dispose?.(); g.enemies = g.enemies.filter((x) => x !== e); }
    fight = null;
  }
  g.updaters?.push({ fn: (dt) => {
    const Qs = Q(); if (!Qs || !g.hero || g.state !== 'play') return;
    hook(Qs);
    acc += dt; if (acc < .25) return; acc = 0;
    const p = g.player?.pos; if (!p || g.world?.realm) { if (fight) endFight(); return; }
    let on = null;
    for (const q of LESSON_QUESTS) if (act(q.id) && Qs.extStep(q.id) === 'boss') { on = q; break; }
    if (on) tickFight(on, Qs.step(on), p); else if (fight) endFight();
  } });

  // ---- the masters' options (jobplaces.js talkMaster): her active job's lessons that this master gives
  const fits = (l) => { const J = g.jobs; return !!J?.active && J.active === l.job && (J.tier || 1) >= l.tier && (!l.path || J.path === l.path); };
  const open = (l) => fits(l) && (g.hero?.level || 0) >= l.lvl && (!l.after || done(l.after));
  function options(p) {
    const key = p?.key, name = p?.def?.n || null, S0 = g.S, out = [];
    for (const q of LESSON_QUESTS) {
      const l = LESSON_BY[q.id]; if (!l || l.master !== key || !fits(l)) continue;
      if (act(q.id) && stepOf(q.id) === 'back') out.push({ label: L('חזרתי מהשיעור', 'I am back from the lesson', 'He vuelto de la lección'), run: async () => {
        Q().advanceExt(q.id, 'back'); sfx('quest_done'); await S0.say(key, q.won); g.autosave?.();
      } });
      else if (act(q.id)) out.push({ label: L(`על ${q.title.he}`, `About ${q.title.en}`, `Sobre ${q.title.es}`), run: async () => { await S0.say(key, q.hint); if (Q().track(q.id)) Q().refreshMarks?.(); } });
      else if (!done(q.id) && open(l)) out.push({ label: q.title, run: async () => {
        await S0.talk(q.said.map((x) => [key, x]));
        const ok = await Q().offer(q.id, key, name);
        if (ok) { Q().track(q.id); Q().refreshMarks?.(); g.autosave?.(); }
      } });
    }
    return out;
  }

  // ---- g.skillEcon: paying for a skill above job 1 (and a priest's) on the server
  const why = (id) => { const J = g.jobs, H = g.hero; return learnProblem(id, { job: J?.active || null, tier: J?.tier || 1, path: J?.path || null, jobs: g.onlineStats?.jobs || {}, level: H?.level || 1, done, known: !!H?.skills?.includes(id), drachma: H?.count?.('drachma') ?? 0 }); };
  async function learn(id) {
    const H = g.hero, S = g.onlineStats, src = SOURCE[id];
    const bad = why(id); if (bad) { toast(ERR[bad] || bad); return { ok: false, code: bad }; }
    if (busy) return { ok: false, code: 'BUSY' }; busy = true;
    try {
      // her saved world must hold the quest done, and the server's purse what she has (replace_job's way)
      { const rec = g.onlineRecord?.(); if (rec && g.online?.save && !g.online.stale) await g.online.save(rec, { now: true }); }
      await g.onlineProgress?.flush?.();
      const r = S?.call ? await S.call('learn_job_skill', { p_skill: id }) : { ok: false, code: 'NO_CHARACTER' };
      if (!r.ok) { toast(ERR[r.code] || r.code); return r; }
      const fee = Number.isFinite(+r.r?.fee) ? +r.r.fee : src.price;
      if (!S.local && g.onlineChar?.id && g.onlineProgress?.sync) await g.onlineProgress.sync(); else H.takeItem('drachma', Math.min(fee, H.count('drachma')));
      if (SKILLS[id]?.ult) { H.learn?.(id); if (!H.skills.includes(id)) H.skills.push(id); H.setUlt?.(id); H.cds[id] = 0; }
      else g.learnSkill?.(id);
      if (!H.skills.includes(id)) H.skills.push(id);
      g.syncHud?.(true); g.autosave?.();
      return { ok: true, fee };
    } finally { busy = false; }
  }
  g.skillEcon = { why, learn, price: (id) => SOURCE[id]?.price || 0, source: (id) => SOURCE[id] || null };

  return (g.lessons = { QUESTS: LESSON_QUESTS, BY: LESSON_Q_BY, options, open: (id) => !!LESSON_BY[id] && open(LESSON_BY[id]),
    fightState: () => fight && { id: fight.q.id, foes: fight.foes.filter((e) => !e.dead).length, boss: !fight.foes[0].dead, hp: fight.foes[0].hp, maxHp: fight.foes[0].maxHp, level: fight.foes[0].level, elite: !!fight.foes[0].elite },
    fightFoes: () => fight?.foes || [] });
}

// the dev start's stand-in (jobsdev.js): learn_job_skill on the row, by skillecon.js's rules (the page takes the fee: S.local)
DEV_RPC.push((name, a, { row, view, err, g }) => {
  if (name !== 'learn_job_skill') return undefined;
  const id = a.p_skill, j = row.active_job, jr = j && row.jobs[j], H = g.hero;
  const bad = learnProblem(id, { job: j, tier: jr?.tier || 1, path: jr?.path || null, jobs: row.jobs || {}, level: row.level, done: (q) => !!g.quests?.done?.has(q), known: !!H?.skills?.includes(id), drachma: H?.count?.('drachma') ?? 0 });
  if (bad) throw err(bad);
  (row.learnt ||= []).push(id);
  return { ...view(), fee: SOURCE[id].price, skill: id };
});
