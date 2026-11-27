// SKILLS V4, batch 0: the wiring into the online job system. ONLY with the switch on (flags.js; main.js imports this file only
// then, online only), so with it off nothing here exists and the game is the same as before. installSkillsV4(g, { ui }):
//   registry   the authored v4 skills in SKILLS, the cast table, the sounds; every v4 icon from the one sheet (registry.js)
//   kit        Roy 15.11: v4 is a new system. Her kit is v4 only: her learnt old skills convert to their successors (same place
//              on the bar, no cost: kit.js convertKit), Salmon Toss is everyone's in Charge's place, the old ones she had stay in
//              her saved world untouched (hero.jobKit / skills / slots / ult are written back exactly as they were loaded), the
//              v4 kit rides beside them (hero.jobKitV4). An owned v4 skill that is not authored yet waits off the bar ("soon").
//   server     skills_v4_sync (migration 20261218100000_skills_v4.sql): her server-learnt v4 skills, and once per character the
//              refund of her old skills that have no successor (kit.js refundable); learn_v4_skill buys one at the trainer.
//              Until Roy applies the SQL both answer "unknown function": the page then keeps what it converted and sells nothing.
//   locks      jobs.js skillLock / lockText know the SKL ids: job, job tier, the wizard's calling, the weapon in hand
//   window     the skills window's job tree (ui.skillView): the v4 tree, a tab per category, a row per job tier, the skills
//              not authored yet locked as "soon"
//   trainer    the hall's trainer sells the authored v4 skills of its job (kit.js priceV4), and no old one; a priest no job skill
//   prims      the debt (damage redirect) messages and hook (prims.js); shields and party heals ride allies.js
//   net        a v4 cast goes out as any skill does (realtime.js queueSkill), its id as the cell number n; a page with v4 replays
//              the skill's own look on a visual-only cast (net.js, within its draw budget; far or over it: remotefx.js's generic
//              look), a page without it draws nothing for it and shows the pose only
import { t } from '../i18n.js';
import { SKILLS, ITEMS, iconFor } from '../weapons.js';
import { Shops } from '../shops.js';
import { JOB_SKILLS } from '../online/jobskills.js';
import { JOB_NAME, TIER_NAME, JX } from '../online/jobs.js';
import { TX, PATH_NAME, PROF_TX } from '../online/jobtree.js';
import { isStaff, isAdmin } from '../online/staffrole.js';
import { DEV_RPC } from '../online/jobsdev.js';
import { FIRST_SKILL } from '../skillrules.js';
import { JOB1_PRICE, feePrice } from '../online/skillecon.js';
import { SKILLS_V4, BY_ID, CATS, OLD_PATH, RETIRED_V4, RETIRED_ROG, RETIRED_WIZ } from './index.js';
import { installWA } from './wa/runtime.js'; // (Roy 25.11: the warrior's and the archer's rework, its passives and its server state)
import { installRog } from './rog/runtime.js'; // (Roy 26.11: the rogue's rework, its passives, its blows' rules and Cheat Death's hour)
import { installWiz } from './wiz/runtime.js'; // (Roy 27.11: the wizard's rework, her normal attack's spell, passives, companions and the long waits)
import { convertKit, mergeKits, priceV4, learnProblemV4, standingV4, refundable, ORPHANS, SALMON, successor, ULT_SLOT, cleanKit } from './kit.js';
import { AUTHORED, isAuthoredV4 } from './skills/index.js';
import { installRegistry } from './registry.js';
import { installDebt } from './prims.js';
import { installNetV4 } from './net.js';
import { installWarm } from './warm.js';
import { SMOOTH } from '../skillkit.js';
import './vfx.js'; // (Phase C: its smooth geometry and hit glow hooked into skillkit.js SMOOTH)
import { loadSheet, installIconCss } from './icons.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
export const isV4 = (id) => typeof id === 'string' && /^SKL-\d{3}$/.test(id) && BY_ID.has(id);
// the category tabs: colour and the UI's pixel icon
export const CAT_LOOK = { STRIKE: ['#e8a050', 'sword'], AOE: ['#ff8a3a', 'bolt'], BUFF: ['#ffd24a', 'sun'], DEBUFF: ['#b08aff', 'poison'], CONTROL: ['#7fd0ff', 'target'],
  GUARD: ['#d8c8a0', 'helm'], MOBILITY: ['#8ee08a', 'chevrons'], HEAL: ['#8affa0', 'drop'], SUMMON: ['#9ad8c0', 'helm'], PASSIVE: ['#c8c8d8', 'shield'], ULTIMATE: ['#ffcf5a', 'star'] };
export const CAT_NAME = {
  STRIKE: L('מכה', 'Strike', 'Golpe'), AOE: L('אזור', 'Area', 'Área'), BUFF: L('חיזוק', 'Buff', 'Mejora'), DEBUFF: L('החלשה', 'Debuff', 'Debilitar'),
  CONTROL: L('שליטה', 'Control', 'Control'), GUARD: L('הגנה', 'Guard', 'Guardia'), MOBILITY: L('תנועה', 'Mobility', 'Movilidad'), HEAL: L('ריפוי', 'Heal', 'Curación'),
  ULTIMATE: L('אולטימייט', 'Ultimate', 'Definitiva'), SUMMON: L('זימון', 'Summon', 'Invocación'), PASSIVE: L('פסיבי', 'Passive', 'Pasiva'),
};
export const SX = {
  blurb: L('מערכת הכישורים החדשה (בדיקה). כישור נעול עם "בקרוב" עוד לא נבנה.', 'The new skill system (testing). A skill locked as "soon" is not built yet.', 'El nuevo sistema de habilidades (prueba). Una habilidad bloqueada como «pronto» aún no está hecha.'),
  ownedSoon: L('בבעלותך · יגיע בקרוב', 'Yours · coming soon', 'Tuya · próximamente'),
  trainer: L('נלמד אצל מאמן המקצוע', "Taught by the job's trainer", 'Lo enseña el instructor de la clase'),
  starter: L('ניתן לכל דמות בהתחלה', 'Given to every character at the start', 'Se da a todo personaje al inicio'),
  passive: L('פסיבי: פועל תמיד, לא משובץ בסרגל הכישורים.', 'Passive: always on, never placed on the skill bar.', 'Pasiva: siempre activa, nunca va en la barra de habilidades.'),
  passiveGot: L('נלמד: {name} (פסיבי, פועל תמיד)', 'Learnt: {name} (passive, always on)', 'Aprendida: {name} (pasiva, siempre activa)'),
  refund: L('המערכת החדשה: {n} מטבעות הוחזרו על כישורים ישנים שאין להם מקום בה.', 'The new system: {n} drachmas returned for old skills that have no place in it.', 'El nuevo sistema: se devolvieron {n} dracmas por habilidades antiguas que no tienen lugar en él.'),
  notYet: L('הלימוד במערכת החדשה עוד לא פתוח בשרת.', 'Learning in the new system is not open on the server yet.', 'El aprendizaje del nuevo sistema aún no está abierto en el servidor.'),
  lock: { soon: L('הכישור הזה עוד לא נבנה.', 'This skill is not built yet.', 'Esta habilidad aún no está hecha.') },
  err: { NO_DRACHMA: L('אין מספיק מטבעות.', 'Not enough drachmas.', 'No tienes dracmas suficientes.'), LEVEL_LOW: L('הרמה נמוכה מדי.', 'Your level is too low.', 'Tu nivel es demasiado bajo.'),
    TIER_LOW: L('צריך דרגת מקצוע גבוהה יותר.', 'Needs a higher job.', 'Necesitas un trabajo superior.'), SKILL_KNOWN: L('כבר נלמד.', 'Already learnt.', 'Ya aprendida.'),
    NO_JOB: L('קודם צריך מקצוע.', 'Choose a job first.', 'Primero elige una clase.') },
};

export async function installSkillsV4(g, { ui } = {}) {
  if (g.sv4) return g.sv4;
  // Phase C (Roy 18.11: option 2, the soft glowing look, for every v4 skill; skillsv4/glow.js, docs/skills-rework.md §9): the kit's
  // smooth twins on. ?v4glow=0 keeps the look before it for one page (a comparison); the campaign never comes here
  SMOOTH.on = !/[?&]v4glow=(0|off)\b/.test(typeof location !== 'undefined' ? location.search : '');
  await loadSheet(); // (the icons are cut from the decoded sheet: before anything asks for one)
  installIconCss();
  const R = installRegistry(g);
  let rt = null; try { rt = (await import('../online/realtime.js')).rt; } catch { rt = null; }
  installDebt(g, { rtOf: () => rt });
  installNetV4(g); // (other players' v4 casts in their own look: net.js)
  installWarm(g); // (her job's shader programs linked before her first cast: warm.js, coordinator 17.11)
  // attack speed on v4 casts (coordinator 16.11, Mana Overclock SKL-145 relies on it): the gate after a cast (one basic blow,
  // skills.js closeGate) already shortens with her attack speed (rpg.js: Hero.temp.atkSpeed is in the weapon's pace); the wait
  // of an attack's own pose (skillrules.js castGap, its "cooldown" of 0) is shortened the same way here, for v4 skills only
  const haste = (ev) => {
    if (ev.type !== 'windup') return;
    const c = ev.cast, H = g.hero, s = SKILLS[c?.id], as = H?.temp?.atkSpeed || 0;
    if (as > 0 && s?.v4 && !c.remote && !(s.cd > 0) && H.cds[c.id] > 0) H.cds[c.id] /= 1 + as;
  };
  g.updaters?.push({ fn: () => { if (!g.skillCore?.on) return; g.skillCore.on(haste); return false; } }); // (once the core is up)
  const J = g.jobs;
  const S = () => g.onlineStats;
  const toast = (x, ms = 3600) => ui?.toast?.(typeof x === 'string' ? x : t(x), ms);
  const sys = (id) => !!(SKILLS[id]?.mount || SKILLS[id]?.switchMain);
  const kitKey = () => J?.active || 'none';

  // ---------------------------------------------------------------- the kit
  // kits[job] = the v4 kit (kit.js); old[job] = her old kit as loaded (written back into the save as it was)
  const V = { kits: {}, old: {}, server: null, refund: 0, applied: null, synced: false };
  const authoredOn = (id) => isV4(id) && !!SKILLS[id] && isAuthoredV4(id);
  // her v4 kit on the hero: the authored ones on the bar and in her skills; the rest of what she owns waits in the kit
  function put(k) {
    const H = g.hero; if (!H) return;
    const keepSys = (H.skills || []).filter(sys);
    H.skills = [...new Set([...k.skills.filter(authoredOn), ...keepSys])];
    const bar = Array.from({ length: Math.max(6, H.slots?.length || 6) }, (_, i) => { const id = k.slots[i]; return id && !SKILLS[id]?.passive && (authoredOn(id) || (sys(id) && H.skills.includes(id))) ? id : null; }); // (Roy 25.11: a passive is hers but never on the bar)
    for (const id of keepSys) if (!bar.includes(id)) { const prev = (H.slots || []).indexOf(id); if (prev >= 0 && prev !== ULT_SLOT && !bar[prev]) bar[prev] = id; }
    H.ult = k.ult && authoredOn(k.ult) ? k.ult : null; bar[ULT_SLOT] = H.ult;
    H.slots = bar; guardBar(H);
    for (const id of Object.keys(H.cds || {})) if (!H.skills.includes(id)) delete H.cds[id];
  }
  // what she holds on the hero now, back into the kit (a slot whose skill is not authored yet keeps its place)
  function take() {
    const H = g.hero, k = V.kits[V.applied]; if (!H || !k) return;
    k.skills = [...new Set([...k.skills, ...H.skills.filter(isV4)])];
    k.slots = Array.from({ length: 6 }, (_, i) => { const h = H.slots[i] || null, was = k.slots[i]; return !h && was && isV4(was) && !authoredOn(was) ? was : h; });
    k.ult = H.ult && isV4(H.ult) ? H.ult : (k.ult && !authoredOn(k.ult) ? k.ult : null);
  }
  // Roy 25.11: a passive can never be given a place on the bar or a key (Hero.assign is what the skills window, a drag and a key
  // binding all end in); once a hero, online only
  let guarded = null;
  function guardBar(H) {
    if (guarded === H) return; guarded = H;
    const assign0 = H.assign.bind(H); H.assign = (slot, id) => (id && SKILLS[id]?.passive ? undefined : assign0(slot, id));
    const learn0 = H.learn.bind(H); H.learn = (id) => { if (!SKILLS[id]?.passive) return learn0(id); if (H.skills.includes(id)) return false; H.skills.push(id); return true; };
  }
  const snapOld = () => { const H = g.hero; return { skills: [...(H.skills || [])], slots: [...(H.slots || [])], ult: H.ult || null }; };
  // her hero holds the old kit (jobs.js just loaded it): keep it, convert it, put the v4 kit on
  function apply(d = null) {
    const H = g.hero; if (!H) return;
    if (V.applied != null) unapply(); // (applied already: her old kit back on first, so it is what is snapped)
    const key = kitKey(), old = snapOld();
    V.old[key] = old;
    const saved = d?.jobKitV4?.[key] || V.kits[key] || null;
    let k = cleanKit(mergeKits(saved, convertKit(old, sys))).kit; // (Roy 25.11: a retired warrior / archer skill leaves her kit; the server pays it back, sync below)
    if (V.server) k = mergeKits(k, { skills: V.server });
    if (!k.skills.includes(SALMON)) k.skills.unshift(SALMON);
    V.kits[key] = k; V.applied = key;
    put(k); R.refresh(true); g.syncHud?.(true);
  }
  // put her old kit back on the hero (before jobs.js snapshots it: a Switch Main, an advance, the Second Oath)
  function unapply() { const H = g.hero, o = V.old[V.applied]; if (H && o) { take(); H.skills = [...o.skills]; H.slots = [...o.slots]; H.ult = o.ult; } V.applied = null; }
  const around = (fn) => async (...a) => { unapply(); try { return await fn(...a); } finally { apply(); } };
  if (J) {
    const attach0 = J.attach.bind(J);
    J.attach = (hero, d = {}) => { const r = attach0(hero, d); V.kits = d.jobKitV4 && typeof d.jobKitV4 === 'object' ? JSON.parse(JSON.stringify(d.jobKitV4)) : {}; apply(d); wrapSave(); sync(); return r; };
    for (const n of ['switchMain', 'advance']) if (typeof J[n] === 'function') J[n] = around(J[n].bind(J));
    if (J.chiron) for (const n of Object.keys(J.chiron)) if (typeof J.chiron[n] === 'function') J.chiron[n] = around(J.chiron[n].bind(J.chiron));
    // the locks (spec 7.3), for the SKL ids; the old ids keep jobs.js's own
    const lock0 = J.skillLock.bind(J), text0 = J.lockText.bind(J);
    J.skillLock = (id) => {
      if (!isV4(id)) return lock0(id);
      const r = BY_ID.get(id); if (!r.job) return null; // (Salmon Toss: everyone's)
      if (!isAuthoredV4(id)) return 'soon';
      const j = J.active; if (!j || g.staffWardrobe?.()) return j ? null : 'job';
      if (r.job !== j) return 'job';
      if (r.tier > (J.tier || 1)) return 'tier';
      if (r.path && OLD_PATH[r.path] !== (J.path || null)) return 'path';
      if (J.offJob?.()) return 'weapon';
      if ((AUTHORED[id].e.tags || []).includes('arrow') && !J.arrowsOn?.()) return 'arrows';
      return null;
    };
    J.lockText = (id) => {
      if (!isV4(id)) return text0(id);
      const k = J.skillLock(id); if (!k) return '';
      if (k === 'soon') return t(SX.lock.soon);
      return JX.lock[k] ? fmt(t(JX.lock[k]), { n: BY_ID.get(id).tier }) : ''; // (jobs.js's own texts)
    };
  }
  // the save: the old kit exactly as it was loaded, the v4 kit beside it
  let saveWrapped = null;
  function wrapSave() {
    const H = g.hero; if (!H || saveWrapped === H) return; saveWrapped = H;
    const base = H.toJSON.bind(H);
    H.toJSON = () => { // (her old kit on the hero while jobs.js and the hero write it, so neither ever holds a v4 id; then back)
      take();
      const old = V.old[V.applied], cur = { skills: H.skills, slots: H.slots, ult: H.ult };
      if (old) { H.skills = [...old.skills]; H.slots = [...old.slots]; H.ult = old.ult; }
      let o; try { o = base(); } finally { H.skills = cur.skills; H.slots = cur.slots; H.ult = cur.ult; }
      o.jobKitV4 = JSON.parse(JSON.stringify(V.kits));
      return o;
    };
  }
  // an old skill given to her while v4 is on (the oath's gift, a quest's, an advancement's: they still push old ids): it joins
  // her old kit as it would have, and its successor joins her v4 kit (once a second: a cheap look at her skills)
  let acc = 0;
  g.updaters?.push({ fn: (dt) => {
    if ((acc += dt) < 1) return; acc = 0;
    if (V.applied != null && g.hero && kitKey() !== V.applied) { apply(); return; } // (her job changed under the page: the server's view)
    const H = g.hero, k = V.kits[V.applied], o = V.old[V.applied]; if (!H || !k || !o) return;
    let moved = false;
    for (const id of H.skills) {
      if (isV4(id) || sys(id) || !(JOB_SKILLS[id] || id === FIRST_SKILL)) continue;
      if (!o.skills.includes(id)) o.skills.push(id);
      const n = successor(id); if (n && !k.skills.includes(n)) k.skills.push(n);
      moved = true;
    }
    if (moved) { take(); put(k); g.syncHud?.(true); }
    R.refresh();
  } });

  // ---------------------------------------------------------------- the server
  async function sync() {
    const s = S(); if (!s?.call || V.synced) return; V.synced = true;
    const r = await s.call('skills_v4_sync', {});
    if (!r?.ok) return; // (no SQL yet, or offline: the page keeps its conversion; one try a session)
    const ids = Array.isArray(r.r?.skills) ? r.r.skills.filter(isV4) : [];
    V.server = ids; V.refund = +r.r?.refund || 0;
    if (V.refund > 0) { toast(fmt(t(SX.refund), { n: V.refund }), 7000); if (s.local) g.hero?.addItem?.('drachma', V.refund); else await g.onlineProgress?.sync?.(); }
    take(); const k = V.kits[V.applied]; if (k) { V.kits[V.applied] = mergeKits(k, { skills: ids }); put(V.kits[V.applied]); g.syncHud?.(true); }
  }
  // her standing in a profession (jobshops.js standing: Roy r37, another profession's skills by her standing in it)
  const standing = (j) => standingV4(j, { jobs: g.onlineStats?.jobs || {}, active: J?.active || null, activeTier: J?.tier || 1, activePath: J?.path || null });
  const staffNow = () => { try { return !!isStaff(); } catch { return false; } };
  const why = (id) => { const H = g.hero, st = standing(BY_ID.get(id)?.job); return learnProblemV4(id, { job: J?.active || null, tier: st.tier, path: st.path, staff: staffNow(), level: H?.level || 1, known: !!V.kits[V.applied]?.skills.includes(id), drachma: H?.count?.('drachma') ?? 0 }); };
  let busy = false;
  async function learn(id) {
    const H = g.hero, s = S(), bad = why(id);
    if (bad) { toast(SX.err[bad] || bad); return { ok: false, code: bad }; }
    if (busy || !s?.call) return { ok: false, code: 'BUSY' }; busy = true;
    try {
      { const rec = g.onlineRecord?.(); if (rec && g.online?.save && !g.online.stale) await g.online.save(rec, { now: true }); }
      await g.onlineProgress?.flush?.();
      const r = await s.call('learn_v4_skill', { p_skill: id });
      if (!r.ok) { toast(/function|UNEXPECTED|not find/i.test(String(r.code)) ? SX.notYet : SX.err[r.code] || r.code); return r; }
      const fee = Number.isFinite(+r.r?.fee) ? +r.r.fee : priceV4(id);
      if (!s.local && g.onlineChar?.id && g.onlineProgress?.sync) await g.onlineProgress.sync(); else H.takeItem('drachma', Math.min(fee, H.count('drachma')));
      const k = V.kits[V.applied]; if (k && !k.skills.includes(id)) k.skills.push(id);
      if (SKILLS[id]?.passive) { toast(fmt(t(SX.passiveGot), { name: t(SKILLS[id].name) }), 5200); g.sv4wa?.learnt?.(id, r.r); }
      else if (SKILLS[id]?.ult) H.setUlt?.(id); else g.learnSkill?.(id);
      if (!H.skills.includes(id)) H.skills.push(id);
      take(); g.syncHud?.(true); g.autosave?.();
      return { ok: true, fee };
    } finally { busy = false; }
  }

  // ---------------------------------------------------------------- the trainer (after jobshops.js has wrapped the shops)
  const coin = (n) => ({ id: 'drachma', n, name: ITEMS.drachma.name, icon: iconFor('drachma') });
  // the hall's trainer, as jobshops.js trainer() sells the old skills: every authored skill of the hall's job (Roy r37: to any
  // profession, judged by her standing in this one; another profession's asks first, below), not before her first oath, not
  // above her standing's tier, never above her level (Roy 15.11), her calling's (a wizard on job 1 sees both)
  const lv = (n) => L(`החל מרמה ${n}`, `From level ${n}`, `Desde el nivel ${n}`);
  function offers(npc) {
    const H = g.hero, j = npc.job, out = [], k = V.kits[V.applied], staff = staffNow(), mine = !!J?.active || staff, st = standing(j), tier = staff ? 5 : mine ? st.tier : 0, path = staff ? null : mine ? st.path : null;
    for (const r of SKILLS_V4) {
      if (r.job !== j || !isAuthoredV4(r.id) || !SKILLS[r.id]) continue;
      if (r.path && path && OLD_PATH[r.path] !== path) continue;
      const own = !!k?.skills.includes(r.id), s = SKILLS[r.id];
      let note = null, can = !own && H.count('drachma') >= priceV4(r.id);
      if (!mine) { note = L('קודם להישבע שבועה ראשונה', 'Swear your first oath first', 'Primero haz tu primer juramento'); can = false; }
      else if (r.tier > tier) { note = L(`דורש עבודה ${r.tier}`, `Needs job ${r.tier}`, `Requiere el trabajo ${r.tier}`); can = false; }
      else if (r.lvl > H.level) { note = lv(r.lvl); if (!H.noLocks && !staff) can = false; }
      const o = { key: 's:' + r.id, id: r.id, kind: 'skill', name: s.name, desc: s.desc, icon: iconFor(r.id), rarity: r.cat === 'ULTIMATE' ? 'legendary' : 'epic', mana: s.mana, cd: s.cd,
        price: [coin(priceV4(r.id))], owned: own, min: r.lvl, note, can, tier: r.tier, src: 'v4' };
      // (jobshops.js decorate: its profession's tag; another profession's: red, a note, and the question before it buys)
      o.prof = profTag(r.id);
      const b = profBlock(r.id);
      if (b?.code === 'otherProf') { o.profOther = b.code; if (!o.note) o.note = b.text; if (!o.owned) o.confirm = profAsk(r.id); }
      out.push(o);
    }
    return out.filter((o) => !o.owned).sort((a, b) => a.tier - b.tier || a.min - b.min);
  }
  // skillprof.js for the SKL ids (its tag, its block, its question), the old ids as before (the tag shows in the skills window and
  // the bar's tooltip too: ui.skillProfTag)
  const LANGS = ['he', 'en', 'es'], pick = (x, lang) => (x ? x[lang] ?? x.en ?? '' : ''), bodyOf = () => (g.onlineChar?.body === 'm' ? 'm' : 'f');
  function profTag(id) {
    const r = BY_ID.get(id); if (!r?.job) return { ...PROF_TX.general };
    const b = bodyOf(), out = {}, tierSet = r.job === 'mage' && r.tier >= 2 ? (r.path ? TIER_NAME[OLD_PATH[r.path]] : null) : TIER_NAME[r.job];
    for (const lang of LANGS) out[lang] = [pick(JOB_NAME[r.job]?.[b], lang), fmt(pick(PROF_TX.tier, lang), { n: ROMAN[r.tier] || r.tier }), pick(tierSet?.[r.tier]?.[b], lang)].filter(Boolean).join(' · ');
    return out;
  }
  function profBlock(id) {
    const r = BY_ID.get(id); if (!r?.job || staffNow()) return null;
    const code = !J?.active ? 'noJob' : r.job === J.active ? null : 'otherProf'; if (!code) return null;
    const b = bodyOf(), text = {}; for (const lang of LANGS) text[lang] = fmt(pick(PROF_TX[code], lang), { p: pick(JOB_NAME[r.job]?.[b], lang) });
    return { code, job: r.job, text };
  }
  function profAsk(id) {
    const B = profBlock(id); if (!B || B.code !== 'otherProf') return null;
    const b = bodyOf(), nm = SKILLS[id]?.name || BY_ID.get(id)?.name, text = {};
    for (const lang of LANGS) text[lang] = fmt(pick(PROF_TX.ask, lang), { skill: pick(nm, lang) || id, p: pick(JOB_NAME[B.job]?.[b], lang), mine: pick(JOB_NAME[J.active]?.[b], lang) });
    return { title: { ...PROF_TX.askTitle }, text, yes: { ...PROF_TX.askYes }, no: { ...PROF_TX.askNo } };
  }
  if (g.skillProf) {
    const P0 = g.skillProf;
    g.skillProf = { ...P0, tag: (id) => (isV4(id) ? profTag(id) : P0.tag(id)), block: (id) => (isV4(id) ? profBlock(id) : P0.block(id)), ask: (id) => (isV4(id) ? profAsk(id) : P0.ask(id)) };
    if (ui) { const tag0 = ui.skillProfTag; ui.skillProfTag = (id) => (id && isV4(id) ? t(profTag(id)) : tag0 ? tag0(id) : ''); }
  }
  const P = Shops.prototype;
  const wrapShops = () => {
    if (!P._jobs || P._sv4) return; P._sv4 = true;
    const stock0 = P.stock, buy0 = P.buy;
    P.stock = function (npc) {
      const out = stock0.call(this, npc);
      if (npc?.role === 'job_trainer') return [...out.filter((o) => o.kind !== 'skill'), ...offers(npc)];
      if (npc?.role === 'priest') return out.filter((o) => !(o.kind === 'skill' && JOB_SKILLS[o.id]));
      return out;
    };
    P.buy = function (npc, key, qty) {
      const id = String(key).startsWith('s:') ? String(key).slice(2) : null;
      if (id && isV4(id)) { const o = this.stock(npc).find((x) => x.key === key); if (!o?.can) return false; return learn(id).then((r) => (r?.ok ? this.state(npc) : false)); }
      return buy0.call(this, npc, key, qty);
    };
  };
  wrapShops(); g.updaters?.push({ fn: () => { if (!P._sv4) wrapShops(); return !P._sv4; } });

  // ---------------------------------------------------------------- the skills window
  if (ui) {
    const sig0 = ui.skillViewSig, view0 = ui.skillView;
    const body = () => (g.onlineChar?.body === 'm' ? 'm' : 'f');
    const tierTitle = (job, tier, path) => { const P0 = job === 'mage' && tier >= 2 ? TIER_NAME[OLD_PATH[path] || path || 'hecate'] : TIER_NAME[job]; const x = P0?.[tier]; return x ? t(x[body()]) : ''; };
    const icons = {};
    ui.skillViewSig = () => ['v4', sig0?.() || '', (V.kits[V.applied]?.skills || []).length].join(':');
    ui.skillView = (d) => {
      const H = g.hero; if (!H) return view0?.(d) || null;
      const adm = (() => { try { return !!isAdmin(); } catch { return false; } })(); // (gmcmds, Roy 19.11: ADMIN is a job of its own, every skill of every job)
      const job = J?.active || null, tier = adm ? 5 : J?.tier || 1, path = J?.path || null, k = V.kits[V.applied] || { skills: [] };
      const own = (id) => k.skills.includes(id), has = (id) => H.skills.includes(id);
      // her line: everything of her job up to her tier (the wizard: the shared job 1, then her calling's), Salmon Toss first
      const mine = SKILLS_V4.filter((r) => r.tier === 0 || (job && r.job === job && r.tier <= tier && (!r.path || !path || OLD_PATH[r.path] === path)) && (has(r.id) || own(r.id)) || (adm && (has(r.id) || own(r.id)))); // (an admin: every one she owns, of any job) (hotfix, Roy 19.11: a skill not yet learned is not shown here; the trainer's shop still lists it)
      const byCat = new Map(); for (const r of mine) { const c = r.tier === 0 ? 'STRIKE' : r.cat; (byCat.get(c) || byCat.set(c, []).get(c)).push(r); }
      const branches = CATS.filter((c) => byCat.has(c)).map((c) => {
        const rs = byCat.get(c), rows = new Map();
        for (const r of rs.sort((a, b) => a.tier - b.tier || a.slot - b.slot)) { const row = Math.max(0, r.tier - 1); (rows.get(row) || rows.set(row, []).get(row)).push(r); }
        const nodes = [...rows.entries()].flatMap(([row, list]) => list.map((r, i) => ({ id: r.id, branch: c, col: i, row, req: [], tier: r.tier, lvl: r.lvl, ult: r.cat === 'ULTIMATE', start: r.tier === 0 })));
        return { id: c, name: CAT_NAME[c], color: CAT_LOOK[c][0], icon: CAT_LOOK[c][1], blurb: SX.blurb, group: null, nodes, cols: Math.max(1, ...[...rows.values()].map((l) => l.length)) };
      });
      const all = branches.flatMap((b) => b.nodes), node = (id) => all.find((n) => n.id === id) || null;
      const extra = all.filter((n) => !SKILLS[n.id]).map((n) => { const r = BY_ID.get(n.id); icons[n.id] ||= iconFor(n.id); return { id: n.id, name: r.name, desc: r.design || null, icon: icons[n.id], learned: false, unlocked: false, soon: true, note: null, slot: -1, color: CAT_LOOK[r.cat][0], ult: r.cat === 'ULTIMATE' }; });
      const state = (id) => {
        const r = BY_ID.get(id); if (!r) return 'soon';
        if (!isAuthoredV4(id)) return 'soon';
        if (has(id)) { const lk = J?.skillLock?.(id); return lk === 'tier' ? 'tier' : 'learned'; }
        if (r.tier > tier) return 'tier';
        if (!adm && r.lvl > H.level) return 'level';
        return 'ready';
      };
      const stateText = (id) => {
        const s = state(id), r = BY_ID.get(id);
        if (s === 'soon') return own(id) ? t(SX.ownedSoon) : t(TX.state.soon);
        if (s === 'learned') { const lk = J?.skillLock?.(id); return lk === 'weapon' || lk === 'arrows' ? `${t(TX.state.learned)} · ${J.lockText(id)}` : t(TX.state.learned); }
        if (s === 'level') return fmt(t(TX.state.level), { n: r.lvl });
        if (s === 'tier') return fmt(t(TX.state.tier), { n: r.tier, title: tierTitle(job, r.tier, r.path || path) });
        return t(TX.state.ready);
      };
      const reqHtml = (id) => {
        const r = BY_ID.get(id); if (!r || !r.tier) return '';
        const chip = (ok, txt) => `<span class="rq${ok ? ' ok' : ''}"><span dir="auto">${esc(txt)}</span></span>`;
        return `<div class="sreq jreq"><span>${esc(t(TX.needs))}:</span>${chip(tier >= r.tier, fmt(t(TX.rqTier), { n: r.tier, title: tierTitle(job || r.job, r.tier, r.path || path) || (job ? t(JOB_NAME[job][body()]) : '') }))}${chip(H.level >= r.lvl, fmt(t(TX.rqLevel), { n: r.lvl }))}${r.path ? chip(OLD_PATH[r.path] === path, fmt(t(TX.rqPath), { p: t(PATH_NAME[OLD_PATH[r.path]]) })) : ''}</div>`;
      };
      const whereHtml = (id) => {
        const r = BY_ID.get(id); if (r?.passive && has(id)) return `<p class="note">${esc(t(SX.passive))}</p>`;
        if (!r || has(id) || state(id) === 'soon') return '';
        if (!r.tier) return `<p class="note">${esc(t(SX.starter))}</p>`;
        return `<p class="note">${esc(t(TX.where))}: ${esc(t(SX.trainer))} · <span dir="ltr">${esc(priceV4(id))}</span> ₯</p>`;
      };
      return {
        mode: 'tree', branches, node, extra, curRow: tier - 1, state, cls: (s) => (s === 'tier' ? 'level tier' : s), stateText, reqHtml, whereHtml,
        level: (id) => BY_ID.get(id)?.lvl || 1,
        lvText: (id) => { const r = BY_ID.get(id); return r ? `${t(TX.tierShort).replace('{n}', Math.max(1, r.tier))} · ${t(TX.lv)} ${r.lvl}` : ''; },
        groupName: () => '',
        rowLabel: (r) => { const tr = r + 1, ttl = job ? tierTitle(job, tr, path) : ''; return `${fmt(t(TX.tierRow), { n: ROMAN[tr] || tr })}${ttl ? ' · ' + ttl : ''}`; },
      };
    };
  }

  const V4 = { V, apply, unapply, put, take, learn, why, offers, sync, registry: R, isV4, refreshShops: wrapShops };
  g.sv4 = V4;
  installWA(g, { V, ui, S, toast, rt: () => rt });
  installRog(g, { S, toast });
  installWiz(g, { S, toast });
  // the hero may have been attached before this file arrived (a fast start): apply now (her saved v4 kit is then rebuilt from
  // her old one: the bar may differ for this session, what she owns does not)
  if (g.hero && J && V.applied == null && (g.hero.skills || []).length) { apply(null); wrapSave(); sync(); }
  return V4;
}

// what a retired record cost (kit.js priceV4's rule, on its old record)
const priceV4old = (r) => (r.tier === 1 ? JOB1_PRICE(r.lvl) : feePrice(r.cat === 'ULTIMATE' ? 'ult' : 'lesson', r.lvl));
// ---------------------------------------------------------------- the dev start's stand-in (jobsdev.js): the same two RPCs
// on the page's row (row.learnt: what it bought; row.sv4: the refund done once)
DEV_RPC.push((name, a, { row, view, err, g }) => {
  if (name === 'skills_v4_sync') {
    const learnt = (row.learnt || []).map((id) => ({ skill_id: id, fee: 0, source: 'learn' }));
    let refund = 0;
    if (!row.sv4) { const kits = Object.values(g.jobs?.kit || {}).flatMap((k) => k?.skills || []); for (const v of refundable(learnt, kits).values()) refund += v; row.sv4 = { refund, at: Date.now() }; }
    // Roy 25.11 (20270101100000_skills_war_arc.sql): a retired warrior / archer skill she bought is paid back at its price, once, and is no longer hers
    { const paid = (row.sv4.wa ||= {}); for (const r of RETIRED_V4) if ((row.learnt || []).includes(r.id) && paid[r.id] == null) { paid[r.id] = row.fees?.[r.id] ?? priceV4old(r); refund += paid[r.id]; } row.learnt = (row.learnt || []).filter((id) => !RETIRED_V4.some((r) => r.id === id)); }
    // Roy 26.11 (20270102100000_skills_rogue.sql): the rogue's retired ones the same way
    { const paid = (row.sv4.rog ||= {}); for (const r of RETIRED_ROG) if ((row.learnt || []).includes(r.id) && paid[r.id] == null) { paid[r.id] = row.fees?.[r.id] ?? priceV4old(r); refund += paid[r.id]; } row.learnt = (row.learnt || []).filter((id) => !RETIRED_ROG.some((r) => r.id === id)); }
    // Roy 27.11 (20270103100000_skills_wizard.sql): the wizard's retired ones the same way
    { const paid = (row.sv4.wiz ||= {}); for (const r of RETIRED_WIZ) if ((row.learnt || []).includes(r.id) && paid[r.id] == null) { paid[r.id] = row.fees?.[r.id] ?? priceV4old(r); refund += paid[r.id]; } row.learnt = (row.learnt || []).filter((id) => !RETIRED_WIZ.some((r) => r.id === id)); }
    const skills = [...new Set([...(row.learnt || []).filter((id) => BY_ID.has(id)), ...(row.learnt || []).map((id) => successor(id)).filter(Boolean)])];
    return { ...view(), refund, skills, orphans: ORPHANS.length };
  }
  if (name === 'learn_v4_skill') {
    const id = a.p_skill, r = BY_ID.get(id), H = g.hero, st = standingV4(r?.job, { jobs: row.jobs });
    const bad = learnProblemV4(id, { job: row.active_job, tier: st.tier, path: st.path, level: row.level, known: (row.learnt || []).includes(id), drachma: H?.count?.('drachma') ?? 0 });
    if (bad) throw err(bad);
    (row.learnt ||= []).push(id); (row.fees ||= {})[id] = priceV4(id); (row.learntAt ||= {})[id] = row.level;
    return { ...view(), fee: priceV4(id), skill: id, learnt_level: row.level };
  }
  return undefined;
});
