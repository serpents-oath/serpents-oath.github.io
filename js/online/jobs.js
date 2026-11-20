// BETA ONLINE ONLY: JOBS, phases 1-2 (Roy's jobs spec, /mnt/project-files/serpents-oath/jobs/SerpentsOath_Jobs.md, 28.10;
// sections 3, 5, 7.3, 17.4). main.js installs it only when js/mode.js says online; the campaign never runs any of it, and the
// campaign's tables (SKILLS, weapons, shops) are never changed (spec 1.8: the online layer is jobskills.js, read here).
// What it does:
//   * the active job and the second one (spec 5): its level / EXP / stat page come from the server row (stats.js: the row's
//     level, exp and alloc are the active build's; `jobs` holds every job's); what is the game's alone (each job's learnt
//     skills, its bar and ultimate, the gear set it remembers) rides in the world save (hero.jobKit, hero.loadouts)
//   * a hit's correction by job (hitMul, g.statDamage): StatPower is the hero's power (balance.js statPower, rpg.js stat
//     layer); a mage's basic blow keeps the level's power (spec 3.4: INT does not touch it); a weapon of another job hits with
//     the level's power x .6 (decision 7) and casts no skills; a job weapon whose secondary-stat need is not met (spec 3.8)
//     works at 50% without its specials, red in the satchel
//   * LUK's evasion (spec 3.6): evade(from, o), asked by the player's damage() (entities.js) before her guard
//   * the job lock on skills (spec 7.3): a skill of another job, a higher tier or the other path cannot be cast (grey)
//   * the 30% (spec 5.4): every EXP the active job gets, the second job gets 30% of at once (the server does the same in
//     report_progress; the game's copy follows it)
//   * the Second Oath (spec 5.2): at level 30 of the first job, a critical window once
//   * Switch Main (spec 5.3) and the two gear sets (spec 5.5): jobsui.js draws the buttons; the rules are here
//   * Chiron (phase 3) calls chiron.firstOath / secondOath / advance; the hooks are here, his scenes are not yet
// The server: rpc/job_advance, rpc/switch_job, rpc/reset_stats, rpc/allocate_stats(p_job) (migration
// server/supabase/migrations/20261101120000_jobs_core.sql). A dev start with no character (?mode=online&play=1) runs the same
// rules on a stand-in in the page (jobsdev.js), so everything here can be tried and tested without a server.
import { t } from '../i18n.js';
import { audio } from '../audio.js';
import { SKILLS, WEAPONS, forgedWeapon, itemLevel, GEAR } from '../weapons.js';
import { catOf, CATS } from '../catalog.js';
import { expFor, MAX_LEVEL, Hero } from '../rpg.js';
import { TEMPLE_PRICE } from '../skillcat.js';
import { QUESTS } from '../quests.js';
import { JOB_STATS, JOB_IDS, TIER_LEVEL, ADVANCE_PRIMARY, SECOND_OATH_LEVEL, levelPower, weaponNeed, gearNeeds, evadeChance, pointsTotal } from './balance.js';
import { JOB_SKILLS } from './jobskills.js';
import { FIRST_SKILL } from '../skillrules.js'; // Roy 05.11 (A): Charge, the start kit, is the one shared skill online
import { questOnly } from './questskills.js'; // (Roy 30.10: a job quest's gift has no price: the mobility skills)
import { SWITCH_SKILL as SW, defineSwitchSkill } from './jobswitch.js'; // Roy 1.11: Switch Main as a skill on the bar (jobswitch.js)
import { installJobsBeta } from './jobsbeta.js'; // phase 9a (spec 17.4): the beta characters (the refund on the server, the skills that come back; no quest shortcut, Roy 29.10)

const L = (he, en, es) => ({ he, en, es: es ?? en });
export const SHARE = .3; // spec 5.4: the job not played gets 30% of the EXP
export const SWITCH_CD = 10, LOADOUT_CD = 3; // s between Switch Main presses (spec 5.3) and between set changes (5.5)
// the weapon styles of each job (spec 6.1): blade, spear, polearm and twohand are the warrior's; dual and dagger the rogue's
// (6.3: "all 11 existing pairs move to the rogue's line"); bow and greatbow the archer's; wand and staff the mage's (phase 4,
// jobarms.js). bowmelee: a bow held with no arrows on (6.2a), still the archer's own weapon
export const STYLE_JOB = { dual: 'rogue', dagger: 'rogue', bow: 'archer', greatbow: 'archer', bowmelee: 'archer', wand: 'mage', staff: 'mage' };
// the off hand of each job (spec 6.1): shield / arrows / charm / focus (catalog categories; jobarms.js adds the last three).
// Weapons 200's orb and book (weapons200/hands.js addHandCats) are the wizard's too (Roy 20.11, "Wizards only"): without them
// offJob fell to "a shield slot, so the warrior's", a warrior saw his own STR / DEX requirement on an orb and nobody the
// "Mage's off hand" note. With no Weapons 200 no piece has these categories, so the two keys change nothing
export const OFF_JOB = { shield: 'warrior', arrows: 'archer', charm: 'rogue', focus: 'mage', orb: 'mage', book: 'mage' };

// the job and tier names (spec 2), with the Hebrew feminine forms (the note under the table: by the character's body)
export const JOB_NAME = {
  warrior: { m: L('לוחם', 'Warrior', 'Guerrero'), f: L('לוחמת', 'Warrior', 'Guerrera') },
  archer: { m: L('קשת', 'Archer', 'Arquero'), f: L('קשתית', 'Archer', 'Arquera') },
  rogue: { m: L('נוכל', 'Rogue', 'Pícaro'), f: L('נוכלת', 'Rogue', 'Pícara') },
  mage: { m: L('אשף', 'Mage', 'Mago'), f: L('אשפית', 'Mage', 'Maga') },
};
const T2 = (m, f, en) => ({ m: L(m, en), f: L(f, en) });
export const TIER_NAME = {
  warrior: [null, T2('הופליט', 'הופליטית', 'Hoplite'), T2('מירמידון', 'מירמידונית', 'Myrmidon'), T2('פולמרך', 'פולמרכית', 'Polemarch'), T2('אלוף ארס', 'אלופת ארס', 'Champion of Ares'), T2('יורש הרקלס', 'יורשת הרקלס', 'Heir of Heracles')],
  archer: [null, T2('צייד', 'ציידת', 'Hunter'), T2('קשת סקיתי', 'קשתית סקיתית', 'Scythian Archer'), T2('ציד ארטמיס', 'ציידת ארטמיס', "Artemis' Huntsman"), T2('עין אפולו', 'עין אפולו', 'Eye of Apollo'), T2('צייד הכוכבים', 'ציידת הכוכבים', 'Starhunter')],
  rogue: [null, T2('גנב', 'גנבת', 'Thief'), T2('רץ צללים', 'רצת צללים', 'Shadowrunner'), T2('מתנקש ניקס', 'מתנקשת ניקס', 'Nyx Assassin'), T2('צל ארבוס', 'צל ארבוס', 'Shade of Erebus'), T2('יד הרמס', 'יד הרמס', 'Hand of Hermes')],
  mage: [null, T2('מתלמד הקטה', 'מתלמדת הקטה', 'Acolyte of Hecate')],
  hecate: [null, null, T2('מאגוס', 'מאגוסית', 'Magos'), T2('תאורג', 'תאורגית', 'Theurge'), T2('כרוז הקטה', 'כרוזת הקטה', 'Herald of Hecate'), T2('קול הכאוס', 'קול הכאוס', 'Voice of Chaos')],
  asclepius: [null, null, T2('מרפא', 'מרפאה', 'Healer'), T2('הירופנט', 'הירופנטית', 'Hierophant'), T2('יד אסקלפיוס', 'יד אסקלפיוס', 'Hand of Asclepius'), T2('כרוז האליסיון', 'כרוזת האליסיון', 'Herald of Elysium')],
};
export const JX = {
  evade: L('התחמקות', 'Evade', 'Esquiva'),
  lock: {
    job: L('הכישור הזה שייך למקצוע אחר.', 'This skill belongs to another job.', 'Esta habilidad es de otra clase.'),
    tier: L('הכישור הזה נפתח בעבודה {n} של המקצוע.', 'This skill opens at job {n} of the class.', 'Esta habilidad se abre en el trabajo {n}.'),
    path: L('הכישור הזה שייך לדרך האחרת של האשף.', "This skill belongs to the mage's other path.", 'Esta habilidad es de la otra senda del mago.'),
    weapon: L('הנשק שבידך שייך למקצוע אחר: בלי כישורים, ומכה רגילה חלשה.', 'The weapon in your hand belongs to another job: no skills, and a weak basic attack.', 'El arma en tu mano es de otra clase: sin habilidades y con un ataque básico débil.'),
    arrows: L('צריך חצים: שימי חצים ביד השנייה.', 'Needs arrows: put arrows in your off hand.', 'Necesitas flechas: ponlas en la otra mano.'),
    general: L('בעולם המקוון יש רק כישורי מקצוע: הכישור הזה לא זמין כאן.', 'Online there are only job skills: this skill is not available here.', 'En línea solo hay habilidades de clase: esta habilidad no está disponible aquí.'), // Roy 05.11 (A)
  },
  weak: L('הנשק דורש {stat} {n} (יש לך {have}): הוא עובד ב־50% ובלי האפקטים שלו.', 'This weapon needs {stat} {n} (you have {have}): it works at 50% and without its effects.', 'Esta arma requiere {stat} {n} (tienes {have}): funciona al 50% y sin sus efectos.'),
  weakShort: L('דורש {stat} {n}', 'Needs {stat} {n}', 'Requiere {stat} {n}'),
  // Roy r36 (MapleStory): a job's own piece asks for her stats; under them it cannot be put on
  reqLock: L('אי אפשר ללבוש: דורש {list}', "Can't equip: requires {list}", 'No se puede equipar: requiere {list}'),
  reqHead: L('דרישות', 'Requires', 'Requisitos'),
  // Roy 05.11: a shop's piece that is not for her (shops.js / jobshops.js decorate: a line on the offer before she buys, and a
  // message when she buys it; the purchase is still hers to make)
  unfit: {
    weapon: L('נשק של {job}: בידיים שלך בלי כישורים, ומכה רגילה חלשה.', "A {job}'s weapon: in your hands, no skills and a weak basic attack.", 'Arma de {job}: en tus manos, sin habilidades y con un ataque básico débil.'),
    off: L('פריט ליד השנייה של {job}: נכנס ליד רק לצד נשק של {job}.', "A {job}'s off hand: it goes on only beside a {job}'s weapon.", 'Mano secundaria de {job}: solo se equipa junto a un arma de {job}.'),
    stats: L('עוד אי אפשר ללבוש: דורש {list}. הוא יחכה בתיק.', "You can't equip it yet: requires {list}. It waits in your satchel.", 'Aún no puedes equiparlo: requiere {list}. Esperará en tu morral.'),
  },
  otherLevel: L('ה{job} שלך הגיע לרמה {n} (+{p} נקודות).', 'Your {job} reached level {n} (+{p} points).', 'Tu {job} llegó al nivel {n} (+{p} puntos).'),
  switched: L('עכשיו את {title}, רמה {n}.', 'You are now a {title}, level {n}.', 'Ahora eres {title}, nivel {n}.'),
  noSwitch: {
    none: L('עוד אין לך מקצוע שני.', 'You have no second job yet.', 'Aún no tienes una segunda clase.'),
    fight: L('אי אפשר להחליף מקצוע באמצע קרב.', "You can't switch jobs in the middle of a fight.", 'No puedes cambiar de clase en mitad de un combate.'),
    mount: L('קודם לרדת מהרכוב.', 'Get off your mount first.', 'Primero baja de tu montura.'),
    trial: L('אי אפשר להחליף מקצוע בתוך ניסיון.', "You can't switch jobs inside a trial.", 'No puedes cambiar de clase dentro de una prueba.'),
    cd: L('עוד רגע: אפשר להחליף מקצוע פעם ב־10 שניות.', 'A moment: jobs can be switched once every 10 seconds.', 'Un momento: se puede cambiar de clase cada 10 segundos.'),
    busy: L('ההחלפה כבר בדרך.', 'The switch is already on its way.', 'El cambio ya está en marcha.'),
  },
  set: L('סט {n}', 'Set {n}', 'Equipo {n}'),
  setTip: L('להחליף בין סט 1 לסט 2 (כל סט זוכר את מה שלבשת בו)', 'Switch between Set 1 and Set 2 (each set remembers what you wore in it)', 'Cambiar entre el equipo 1 y el 2 (cada uno recuerda lo que llevabas)'),
  setCd: L('עוד רגע: אפשר להחליף סט פעם ב־3 שניות.', 'A moment: sets can be changed once every 3 seconds.', 'Un momento: se puede cambiar de equipo cada 3 segundos.'),
  setSkill: L('אי אפשר להחליף סט באמצע כישור.', "You can't change sets in the middle of a skill.", 'No puedes cambiar de equipo en mitad de una habilidad.'),
  setNow: L('סט {n}', 'Set {n}', 'Equipo {n}'),
  link: { on: L('Switch Main מחליף גם את סט הציוד: פועל', 'Switch Main also changes the gear set: on', 'Switch Main también cambia el equipo: sí'), off: L('Switch Main מחליף גם את סט הציוד: כבוי', 'Switch Main also changes the gear set: off', 'Switch Main también cambia el equipo: no') },
  firstOath: L('נשבעת שבועה ראשונה: {title}. כל הנקודות שלך פנויות לחלוקה מחדש (O).', 'You swore your first oath: {title}. All your points are free to spend again (O).', 'Juraste tu primer juramento: {title}. Todos tus puntos están libres (O).'),
  secondOathGot: L('השבועה השנייה: {title}, רמה 30. Switch Main מחכה בחלון הכישורים.', 'The Second Oath: {title}, level 30. Switch Main waits in the skills window.', 'El segundo juramento: {title}, nivel 30. Switch Main te espera en la ventana de habilidades.'),
  advanced: L('עלית בדרגה: {title}.', 'You advanced: {title}.', 'Has ascendido: {title}.'),
  refund: L('{n} כישורים שלא שייכים ל{job} ננעלו. הכוהן החזיר לך {d} דרכמות.', '{n} skills that are not a {job}\'s were locked. The priest gave you back {d} drachmas.', '{n} habilidades que no son de {job} se bloquearon. El sacerdote te devolvió {d} dracmas.'),
  err: {
    NO_JOBS_SERVER: L('השרת עוד לא מכיר מקצועות.', "The server doesn't know jobs yet.", 'El servidor aún no conoce las clases.'),
    LEVEL_LOW: L('הרמה עוד נמוכה מדי.', 'Your level is still too low.', 'Tu nivel aún es bajo.'),
    STAT_LOW: L('הסטאט הראשי עוד נמוך מדי לקידום.', 'Your primary stat is still too low to advance.', 'Tu atributo principal aún es bajo.'),
    JOB_TAKEN: L('המקצוע הזה כבר שלך.', 'That job is already yours.', 'Esa clase ya es tuya.'),
    JOBS_FULL: L('יש לך כבר שני מקצועות.', 'You already hold two jobs.', 'Ya tienes dos clases.'),
    PATH_INVALID: L('צריך לבחור דרך: הקטה או אסקלפיוס.', 'Choose a path: Hecate or Asclepius.', 'Elige una senda: Hécate o Asclepio.'),
    TIER_MAX: L('זו כבר העבודה האחרונה.', 'This is already the last job tier.', 'Ya es el último trabajo.'),
    SWITCH_COOLDOWN: L('עוד רגע: אפשר להחליף מקצוע פעם ב־10 שניות.', 'A moment: jobs can be switched once every 10 seconds.', 'Un momento: se puede cambiar de clase cada 10 segundos.'),
    NO_SECOND_JOB: L('עוד אין לך מקצוע שני.', 'You have no second job yet.', 'Aún no tienes una segunda clase.'),
    NO_LETHE: L('אין לך מי לתה.', 'You have no Water of Lethe.', 'No tienes Agua del Lete.'),
    NOT_HELD: L('המקצוע הזה לא שלך.', "That job isn't yours.", 'Esa clase no es tuya.'),
    JOB_INVALID: L('אין מקצוע כזה.', 'There is no such job.', 'No existe esa clase.'),
    NO_JOB: L('קודם צריך מקצוע.', 'You need a job first.', 'Primero necesitas una clase.'),
    QUEST_CLAIMED: L('את מי הלתה של המשימה הזו כבר קיבלת.', "You already got this quest's Water of Lethe.", 'Ya recibiste el Agua del Lete de esta misión.'),
    QUEST_INVALID: L('המשימה הזו לא נותנת מי לתה.', "This quest gives no Water of Lethe.", 'Esta misión no da Agua del Lete.'),
    NO_DRACHMA: L('אין לך מספיק דרכמות.', "You don't have enough drachmas.", 'No tienes suficientes dracmas.'),
    // Roy 29.10: "the server must require the job quest before a job advance" (20261106120000_server_checks.sql)
    QUEST_NEEDED: L('קודם צריך לעבור את המשימה של המדריך.', "First pass the master's quest.", 'Primero supera la misión del maestro.'),
  },
  replaced: L('{old} נשמר בצד. עכשיו את {title}.', '{old} is set aside. You are now a {title}.', '{old} queda guardada. Ahora eres {title}.'),
  letheGot: L('קיבלת מי לתה.', 'You received a Water of Lethe.', 'Recibiste un Agua del Lete.'),
};
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const STAT_AB = { str: 'STR', dex: 'DEX', int: 'INT', luk: 'LUK' };

// Roy r36: the requirement gate on the Hero (online only: installJobs runs only online). canWield / canWear say no to a job
// piece she does not meet, so every way a PLAYER puts a piece on (the satchel's Equip, a drag onto her, a shop's "put it on")
// refuses it with the reason (lockText). A piece already on her (worn, or a shield put away by the hands rule) is never
// refused or taken off; the game's own changes (a job's starter weapon at the oath, a remembered gear set coming back on a
// Switch Main) are not player choices and still go through.
let CUR_JOBS = null, reqPatched = false;
function patchHeroReqs() {
  if (reqPatched) return; reqPatched = true;
  const P = Hero.prototype, cw0 = P.canWield, cr0 = P.canWear, lt0 = P.lockText;
  const worn = (h, id) => h.weapon === id || Object.values(h.gear || {}).includes(id) || h.stowedShield === id;
  const blocked = (h, id) => !!CUR_JOBS && !worn(h, id) && CUR_JOBS.equipBlocked(id, h);
  P.canWield = function (id) { return cw0.call(this, id) && !blocked(this, id); };
  P.canWear = function (id) { return cr0.call(this, id) && !blocked(this, id); };
  // why canWield / canWear said no when the level is not the reason (main.js's satchel toast, the item card's foot)
  P.lockText = function (id) {
    const it = forgedWeapon(id) || GEAR[id];
    if (CUR_JOBS && it && (this.noLocks || itemLevel(it) <= this.level) && blocked(this, id)) { const list = CUR_JOBS.reqText(id); return { he: fmt(JX.reqLock.he, { list }), en: fmt(JX.reqLock.en, { list }), es: fmt(JX.reqLock.es, { list }) }; }
    return lt0 ? lt0.call(this, id) : null;
  };
}

export function weaponJob(id) {
  const w = forgedWeapon(id); if (!w) return null;
  return w.job || STYLE_JOB[w.style] || STYLE_JOB[CATS[catOf(id)]?.style] || 'warrior';
}
// Phase 4 (jobarms.js) gave every job its own weapons, so the phase-2 stand-in ("until then every weapon counts as an archer's,
// a rogue's or a mage's own") is gone: a weapon of another job hits x.6 with the level's power and casts no skills (decision
// 19.7). jobHasWeapons stays for the callers that ask (true for a job with a weapon in the tables)
export const jobHasWeapons = (j) => j === 'warrior' || Object.values(CATS).some((c) => STYLE_JOB[c?.style] === j) || Object.values(WEAPONS).some((w) => STYLE_JOB[w.style] === j);
export const weaponFits = (id, j) => weaponJob(id) === j;
export const offJob = (id) => OFF_JOB[catOf(id)] || (GEAR[id]?.slot === 'shield' ? 'warrior' : null);

// what a learnt skill cost her at a temple (shops.js skillCost / skillcat.js catPrice), or 0: a quest's or a god's gift was free
export function paidPrice(id) { // (exported: jobsbeta.js and tests/jobs_beta.mjs, the server's price table)
  const s = SKILLS[id]; if (!s || s.mount || s.gift || questOnly(id) || QUESTS.some((q) => q.reward?.skill === id)) return 0; // (questOnly: a job quest's gift, questskills.js)
  return s.catalog ? Math.round(TEMPLE_PRICE(s.unlock) * (s.ult ? 1.5 : 1) / 50) * 50 : TEMPLE_PRICE(s.unlock);
}

export function installJobs(g, { ui, S = g.onlineStats } = {}) {
  defineSwitchSkill(); // Roy 1.11: the Switch Main skill joins the skill table (online only)
  let H = null, kit = {}, loadouts = null, activeLoadout = 0, link = true, other = null; // other: the second job's own copy {job, level, exp, frac}
  let lastSwitch = -1e9, lastSet = -1e9, switching = false, weakToastFor = null;
  const sfx = (n, o) => { try { audio.sfxPlay(n, o); } catch { /* audio not started */ } };
  const toast = (x, ms = 3200) => ui?.toast?.(typeof x === 'string' ? x : t(x), ms);
  const body = () => (g.onlineChar?.body === 'm' ? 'm' : 'f');
  const job = () => S?.job || null;
  const jobsNow = () => S?.jobs || {};
  const tierOf = (j = job()) => (j && jobsNow()[j]?.tier) || 1;
  const pathOf = (j = job()) => (j && jobsNow()[j]?.path) || null;
  const secondId = () => { const a = job(), J = jobsNow(); return a ? JOB_IDS.find((k) => k !== a && J[k] && !J[k].archived) || null : null; };
  const kitKey = () => job() || 'none';
  const J = {
    get active() { return job(); },
    get second() { return secondId(); },
    get tier() { return tierOf(); },
    get path() { return pathOf(); },
    get other() { return other ? { ...other } : null; },
    get kit() { return JSON.parse(JSON.stringify(kit)); },
    get loadouts() { return loadouts ? JSON.parse(JSON.stringify(loadouts)) : null; },
    get activeLoadout() { return activeLoadout; },
    get link() { return link; },
    jobName: (j = job(), b = body()) => (j ? t(JOB_NAME[j][b]) : ''),
    // the title over her head and in her window (spec 5.3): the tier's name ("Magos", "Polemarch")
    title(j = job(), b = body()) {
      if (!j) return '';
      const tr = tierOf(j), P = j === 'mage' && tr >= 2 ? TIER_NAME[pathOf(j) || 'hecate'] : TIER_NAME[j];
      const x = P?.[tr] || TIER_NAME[j][1]; return x ? t(x[b]) : t(JOB_NAME[j][b]);
    },
  };

  // ---------------------------------------------------------------- the hero
  // (main.js startGame, right after the Hero is made from the save: d is the save's hero record)
  J.attach = (hero, d = {}) => {
    H = hero; kit = d.jobKit && typeof d.jobKit === 'object' ? JSON.parse(JSON.stringify(d.jobKit)) : {};
    link = d.linkLoadout !== false; activeLoadout = d.activeLoadout === 1 ? 1 : 0;
    loadouts = Array.isArray(d.loadouts) && d.loadouts.length === 2 ? d.loadouts.map(cleanSet) : null;
    // the active job's kit: what it learnt (the world save keeps it; the server's character_skills only holds what it hands
    // out itself), its bar and ultimate
    const k = kit[kitKey()];
    if (k) putKit(k, d); else dropGeneral();
    if (loadouts) loadouts[activeLoadout] = snapSet();
    const S0 = jobsNow(), sj = secondId();
    other = sj ? { job: sj, level: S0[sj].level, exp: S0[sj].exp, frac: S0[sj].frac || 0 } : null;
    seatSwitch(); // (a character that already holds a second job gets the Switch Main skill; one that does not, none)
    // the save carries the kits and the sets (never a server field: save_character_world strips jobs / activeJob / lethe)
    const base = H.toJSON.bind(H);
    H.toJSON = () => { const o = base(); kit[kitKey()] = { ...kit[kitKey()], ...snapKit() }; o.jobKit = JSON.parse(JSON.stringify(kit)); if (loadouts) { loadouts[activeLoadout] = snapSet(); o.loadouts = JSON.parse(JSON.stringify(loadouts)); o.activeLoadout = activeLoadout; } o.linkLoadout = link; return o; };
    // the 30%, and the Second Oath at 30
    const gain = H.gainExp.bind(H);
    H.gainExp = (n) => { const up = gain(n); share(n); if (up) { S?.localLevel?.(H.level); oathCheck(); } return up; };
    J.showLethe();
    setTimeout(oathCheck, 2500); // (a character already past 30 with a job and no second one: once, after the world is up)
    return J;
  };
  function putKit(k, d = {}) {
    const has = (id) => !!SKILLS[id];
    H.skills = [...new Set([...(H.skills || []), ...(k.skills || []).filter(has)])];
    const slots = Array.isArray(k.slots) ? k.slots : d.slots;
    if (Array.isArray(slots)) { const seen = new Set(); H.slots = slots.map((s, i) => (i !== 3 && s && has(s) && H.skills.includes(s) && !SKILLS[s].ult && !seen.has(s) && seen.add(s) ? s : null)); while (H.slots.length < 6) H.slots.push(null); }
    const u = k.ult ?? d.ult; H.ult = u && SKILLS[u]?.ult && H.skills.includes(u) ? u : H.skills.find((s) => SKILLS[s]?.ult && !['job', 'tier', 'path', 'general'].includes(J.skillLock(s))) || null; // (phase 9a: never a returning skill's ultimate she cannot use yet)
    H.slots[3] = H.ult;
    dropGeneral();
  }
  // Roy 05.11 (A): a shared (non-job) skill an older character still owns stays in her list, locked ('general'), off the bar
  function dropGeneral() {
    if (!H) return;
    H.slots = H.slots.map((s, i) => (s && J.skillLock(s) === 'general' ? null : s));
    if (H.ult && J.skillLock(H.ult) === 'general') { H.ult = H.skills.find((s) => SKILLS[s]?.ult && !J.skillLock(s)) || null; H.slots[3] = H.ult; }
  }
  J.dropGeneral = dropGeneral;
  const snapKit = () => ({ skills: [...H.skills], slots: [...H.slots], ult: H.ult || null });
  const cleanSet = (s) => ({ weapon: s?.weapon || null, gear: { head: s?.gear?.head || null, body: s?.gear?.body || null, feet: s?.gear?.feet || null, back: s?.gear?.back || null, shield: s?.gear?.shield || null } });
  const snapSet = () => cleanSet({ weapon: H.weapon, gear: H.gear });
  // Roy 1.11: the Switch Main skill (jobswitch.js) exists while she holds a second job: in her skills (every job's kit) and, the first
  // time, on a keyed place of the bar (or a key of its own, main.js learnSkill: the default hotkey); `want` is the place it had on the
  // other job's bar, so it stays where her hand knows it. Without a second job it is gone (skills and bar).
  function seatSwitch(want = -1) {
    if (!H) return;
    if (!secondId()) { if (H.skills.includes(SW)) H.skills = H.skills.filter((s) => s !== SW); if (H.slots.includes(SW)) H.slots = H.slots.map((s) => (s === SW ? null : s)); return; }
    if (!H.skills.includes(SW)) H.skills.push(SW);
    if (H.slots.includes(SW)) return;
    if (want >= 0 && want !== 3 && want < H.slots.length && !H.slots[want]) { H.slots[want] = SW; return; }
    H.skills = H.skills.filter((s) => s !== SW); // (learn it anew: a keyed free place, or a free key)
    if (g.learnSkill) g.learnSkill(SW, true); else H.learn(SW);
    if (!H.skills.includes(SW)) H.skills.push(SW);
  }
  J.seatSwitch = seatSwitch;

  // ---------------------------------------------------------------- the 30% (spec 5.4)
  function share(n) {
    const sj = secondId(); if (!sj || !(n > 0)) return;
    if (!other || other.job !== sj) { const x = jobsNow()[sj]; other = { job: sj, level: x.level, exp: x.exp, frac: x.frac || 0 }; }
    const f = other.frac + SHARE * n, add = Math.floor(f + 1e-9); other.frac = f - add;
    const before = other.level; other.exp += add;
    while (other.level < MAX_LEVEL && other.exp >= expFor(other.level)) { other.exp -= expFor(other.level); other.level++; }
    if (other.level >= MAX_LEVEL) other.exp = 0;
    if (other.level > before) toast(fmt(t(JX.otherLevel), { job: J.jobName(sj), n: other.level, p: 8 * (other.level - before) }), 4200);
    S?.localJob?.(sj, { level: other.level, exp: other.exp, frac: other.frac }); // (the dev stand-in keeps its copy too)
  }
  // the server's own count (report_progress answers with jobs): the higher one stands (a report never runs ahead of the game)
  J.onServerJobs = (jobs) => {
    const sj = secondId(); if (!sj || !jobs?.[sj]) return; const x = jobs[sj];
    const tot = (o) => o.level * 1e12 + o.exp;
    if (!other || other.job !== sj || tot(x) > tot(other)) other = { job: sj, level: x.level, exp: x.exp, frac: x.frac || 0 };
  };
  J.onRow = () => { if (H) { refreshAll(); } };
  // Roy 28.10 asked for the beta's jobless characters to get their points placed once in the normal split (the migration
  // 20261102130000_jobs_places.sql did that pass on the live database). The game then kept asking the server for it every 2 s
  // (rpc auto_allocate_stats), so every new level's points, and every point a Water of Lethe gave back, went into STR, DEX and
  // VIT by themselves. Roy r36: "The STATS system doesn't work: it raises STR and DEX by itself, every time". The points are
  // the player's alone now: nothing spends them for her (the stats window's "Recommended" offers the normal split to a
  // jobless character, as a preview she confirms), and the server refuses the old call (20261120120000_stats_gear_skills.sql).
  J.autoAlloc = async () => null; // (kept for an older caller; it never spends anything)

  // ---------------------------------------------------------------- hits, weapons, evasion
  J.weaponJob = weaponJob; J.weaponFits = weaponFits; J.jobHasWeapons = jobHasWeapons;
  // the secondary-stat need of a job weapon (spec 3.8), or null when it does not apply (no job; another job's weapon)
  J.weaponNeed = (id = H?.weapon) => {
    const j = job(), w = forgedWeapon(id); if (!j || !w || !weaponFits(id, j)) return null;
    const k = JOB_STATS[j].secondary; return { stat: k, need: Math.ceil(weaponNeed(itemLevel(w), w.rarity === 'legendary') * (J.needMul?.(id) || 1)), have: (S.alloc[k] | 0) + (J.gearStat?.(k) || 0) }; // (needMul: the Bow of Odysseus asks twice; gearStat: a charm's LUK, jobarms.js)
  };
  J.weaponWeak = (id = H?.weapon) => { const n = J.weaponNeed(id); return (!!n && n.have < n.need) || (!!id && !!forgedWeapon(id) && !J.reqsMet(id)); };
  // the off hand of the job (spec 3.8: "every weapon and off hand of a job"; 6.1: shield / arrows / charm / focus): marked red in
  // the satchel when its secondary-stat need is not met
  const offNeed = (id) => { const j = job(), G = GEAR[id]; if (!j || G?.slot !== 'shield' || offJob(id) !== j) return null; const k = JOB_STATS[j].secondary; return { stat: k, need: weaponNeed(itemLevel(G), G.rarity === 'legendary'), have: (S.alloc[k] | 0) + (J.gearStat?.(k) || 0) }; };
  J.gearWeak = (id) => { const n = offNeed(id); return (!!n && n.have < n.need) || (!!GEAR[id] && !J.reqsMet(id)); };
  J.weakText = (id) => {
    const miss = (J.gearReqs(id) || []).filter((x) => !x.ok); // (every stat she is under, the primary first)
    if (miss.length) return miss.map((x) => fmt(t(JX.weakShort), { stat: x.ab, n: x.need })).join(' · ');
    const n = J.weaponNeed(id) || (J.gearWeak(id) ? offNeed(id) : null); return n ? fmt(t(JX.weakShort), { stat: STAT_AB[n.stat], n: n.need }) : '';
  };
  // Roy r36 (MapleStory Classic): a job's own weapon or off hand asks for the job's PRIMARY stat as well as its secondary
  // (balance.js gearNeeds: primary 5 a level above 10, secondary 1.2 a level). Under them it cannot be put on (the satchel
  // says what is missing); a piece she already wears when she falls under them (made before this rule, or after a Water of
  // Lethe) stays on, and works at 50% without its specials until she meets them (the old rule, spec 3.8). Another job's
  // piece is unchanged (x.6, no skills); a jobless character and staff have no requirements.
  // gearReqs(id): null (no requirements) or [{ stat, ab, need, have, ok, role }]
  const pieceJob = (id) => (forgedWeapon(id) ? weaponJob(id) : GEAR[id]?.slot === 'shield' ? offJob(id) : null);
  J.gearReqs = (id) => {
    const j = job(); if (!j || !id || pieceJob(id) !== j) return null;
    const it = forgedWeapon(id) || GEAR[id]; if (!it) return null;
    const list = gearNeeds(itemLevel(it), it.rarity === 'legendary', j, forgedWeapon(id) ? J.needMul?.(id) || 1 : 1);
    if (!list.length) return null;
    return list.map((x) => { const have = (S.alloc[x.stat] | 0) + (J.gearStat?.(x.stat) || 0); return { ...x, ab: STAT_AB[x.stat], have, ok: have >= x.need }; });
  };
  J.reqsMet = (id) => !(J.gearReqs(id) || []).some((x) => !x.ok);
  // Roy 05.11: why a piece is not for her, in he / en / es (null: it is, or she has no job yet, or staff / the MAX code):
  // another job's weapon or off hand, or her own job's piece over her stats
  J.pieceJob = pieceJob;
  J.fitNote = (id) => {
    const j = job(); if (!j || !H || H.noLocks || g.staffWardrobe?.()) return null;
    const pj = pieceJob(id); if (!pj) return null;
    const one = (k, o) => ({ he: fmt(JX.unfit[k].he, { job: JOB_NAME[pj]?.m.he, ...o }), en: fmt(JX.unfit[k].en, { job: JOB_NAME[pj]?.m.en, ...o }), es: fmt(JX.unfit[k].es, { job: JOB_NAME[pj]?.m.es, ...o }) });
    if (pj !== j) return one(forgedWeapon(id) ? 'weapon' : 'off', {});
    if (!J.reqsMet(id)) return one('stats', { list: J.reqText(id) });
    return null;
  };
  J.reqText = (id) => (J.gearReqs(id) || []).filter((x) => !x.ok).map((x) => `${x.ab} ${x.need}`).join(', ');
  // may she put this on now? (false only for a job piece whose requirements she does not meet; staff and the MAX code: always)
  J.equipBlocked = (id, hero = H) => !!hero && !hero.noLocks && !g.staffWardrobe?.() && !J.reqsMet(id);
  CUR_JOBS = J;
  patchHeroReqs();
  J.offJob = () => { const j = job(); return !!j && !!H && !H.bare && !weaponFits(H.weapon, j) && !g.staffWardrobe?.(); }; // (STAFF: every weapon is a GM's / an admin's own, online/staff.js)
  // the multiplier on a hit (main.js hitEnemy and skillcore.js's damage over time, through g.statDamage)
  J.hitMul = (x = {}) => {
    const j = job(); if (!H || !j) return 1; // (no job yet: StatPower from the highest stat, on everything)
    const b = H.bonus.power || 0, ratio = (levelPower(H.level) + b) / Math.max(.01, S.power() + b);
    let k = 1;
    if (!weaponFits(H.weapon, j) && !g.staffWardrobe?.()) k = ratio * .6;                       // another job's weapon: the level's power x .6 (decision 7)
    else if (j === 'mage' && !x.skill) k = ratio;                         // a mage's basic blow: INT does not touch it (3.4)
    if (J.weaponWeak()) {                                                 // a job weapon over her secondary stat: 50% (3.8)
      k *= .5;
      if (weakToastFor !== H.weapon) { weakToastFor = H.weapon; const n = (J.gearReqs(H.weapon) || []).find((x) => !x.ok) || J.weaponNeed(); if (n) toast(fmt(t(JX.weak), { stat: STAT_AB[n.stat], n: n.need, have: n.have }), 5000); }
    }
    return k;
  };
  // the weapon's specials are off while it is weak (main.js hitEnemy)
  J.specialsOff = () => J.weaponWeak();
  // LUK (spec 3.6): does this blow miss her? Answers the floating text, or null. o.src: the attacker when the caller knows
  // it; else the nearest monster to where the blow came from. (Never asked for o.pierce, o.tick, o.ground: entities.js)
  J.evade = (from, o = {}) => {
    if (!H) return null; const luk = (S.alloc.luk | 0) + (J.gearStat?.('luk') || 0); if (!luk) return null; // (+ a charm's LUK, jobarms.js)
    const e = o.src?.level ? o.src : nearestFoe(from); if (!e) return null;
    const ch = evadeChance(luk, H.level, e.level || 1, { elite: !!e.elite, boss: !!(e.boss || e.T?.boss), blind: e.blind || 0 });
    if (!(Math.random() < ch)) return null;
    sfx('dodge', { vol: .55 });
    const p = g.player; if (p && from && !p.mounted) { const a = Math.atan2(p.pos.x - from.x, p.pos.z - from.z) + (Math.random() < .5 ? 1.4 : -1.4); p.knock?.set?.(Math.sin(a) * 4, 0, Math.cos(a) * 4); } // a small step aside
    return t(JX.evade);
  };
  function nearestFoe(from) {
    if (!from) return null; let best = null, bd = 12;
    for (const e of g.enemies || []) { if (e.dead) continue; const d = Math.hypot(e.pos.x - from.x, e.pos.z - from.z); if (d < bd) { bd = d; best = e; } }
    return best;
  }

  // ---------------------------------------------------------------- the skill lock (spec 7.3)
  // null (free), or why: 'job' | 'tier' | 'path' | 'weapon'. Before a first job nothing is locked (spec 17.4: the lock comes
  // with the oath); the shared skills (spec 17.1, not in the job tables) stay everyone's.
  J.skillLock = (id) => {
    if (!SKILLS[id] || SKILLS[id].mount || SKILLS[id].switchMain) return null;
    if (!JOB_SKILLS[id] && id !== FIRST_SKILL && !g.staffWardrobe?.()) return 'general'; // Roy 05.11 (A): online has no shared path; Charge (the start kit) stays
    const j = job(); if (!j) return null;
    const ov = JOB_SKILLS[id];
    if (ov && !g.staffWardrobe?.()) { if (ov.job !== j) return 'job'; if (ov.tier > tierOf(j)) return 'tier'; if (ov.path && ov.path !== pathOf(j)) return 'path'; }
    if (J.offJob()) return 'weapon'; // (STAFF, online/staff.js: a GM / an admin uses every job's skills: /skill)
    if (ov?.needs === 'bow' && !J.arrowsOn?.()) return 'arrows'; // spec 6.2a: a bow skill needs the bow AND arrows on (jobarms.js)
    return null;
  };
  J.lockText = (id) => { const k = J.skillLock(id); return k ? fmt(t(JX.lock[k]), { n: JOB_SKILLS[id]?.tier }) : ''; };
  // Roy r37: "you can buy skills that aren't your profession's" (after the shop's question, jobshops.js / skillprof.js). Such a
  // skill is hers: in the active job's kit (the shop shows it owned, the skills window lists it under "Other professions"),
  // but locked there (skillLock 'job', as every other profession's skill), so it does not take a place on her bar; and it is
  // filed in its own profession's kit when she holds that one (her second job), where a Switch Main finds it unlocked. A
  // profession she takes later (the Second Oath) gets it back with the rest (jobsbeta.js returning). The server keeps it in
  // every kit (20261122120000_cross_job_skills.sql).
  J.fileSkill = (id) => {
    const ov = JOB_SKILLS[id], j = job(); if (!H || !ov || !j || ov.job === j || g.staffWardrobe?.() || !H.skills.includes(id)) return false;
    if (H.slots.includes(id)) H.slots = H.slots.map((s) => (s === id ? null : s));
    if (H.ult === id) { H.ult = null; H.slots[3] = null; }
    const k = kit[ov.job]; if (k && typeof k === 'object' && !k.archived) k.skills = [...new Set([...(Array.isArray(k.skills) ? k.skills : []), id])];
    refreshAll(); g.autosave?.();
    return true;
  };

  // ---------------------------------------------------------------- job_advance: the first oath, a tier, the second oath
  // (Chiron and the job masters, phase 3, call these; jobsui.js's dev buttons and the tests too)
  J.advance = async (jobId, path = null) => {
    if (!H) return { ok: false, code: 'NO_HERO' };
    const first = !job(), second = !first && jobId !== job();
    if (!first && !second) await g.onlineProgress?.flush?.(); // (the tier needs the level the server has)
    // the server reads the quest in front of the advance from the saved world (QUEST_NEEDED, 20261106120000_server_checks.sql):
    // save it now (S.call then sends the rev this save got back)
    { const rec = g.onlineRecord?.(); if (rec && g.online?.save && !g.online.stale) await g.online.save(rec, { now: true }); }
    const r = await S.call('job_advance', { p_job: jobId, p_path: path });
    if (!r.ok) { const e = JX.err[r.code]; if (e) toast(e); return r; }
    if (first) {
      // spec 17.4: the level becomes the job's; the skills of other jobs lock (grey), and the priest pays back what they cost
      // (each paid once: a skill that comes back with the second oath is not paid again)
      kit = {}; kit[jobId] = { ...snapKit(), loadout: 0 };
      const locked = H.skills.filter((s) => J.skillLock(s) === 'job' || J.skillLock(s) === 'path');
      // phase 9a: the server pays it (rpc/job_refund, jobsbeta.js), once a character; no longer added to the purse here
      S.setActive({ job: jobId, level: r.view.level, alloc: r.view.alloc });
      await g.jobsBeta?.refund?.(locked);
      toast(fmt(t(JX.firstOath), { title: J.title() }), 6000);
      setTimeout(oathCheck, 7000); // (a character past 30 when it swears the first oath: the Second Oath window follows, once)
    } else if (second) {
      // spec 5.2 / 5.5: the second job starts at 30 with its own page; Set 2 opens as a copy of Set 1. A skill learnt before the
      // first oath that belongs to the new job comes back to it (spec 17.4)
      const back = g.jobsBeta?.returning?.(jobId) ?? H.skills.filter((s) => JOB_SKILLS[s]?.job === jobId && (JOB_SKILLS[s].tier || 1) <= 1); // (phase 9a: every tier comes back, from every kit; the tier lock keeps the higher ones grey)
      kit[jobId] = { skills: back, slots: [null, null, null, null, null, null], ult: null, loadout: 1 };
      kit[job()] = { ...kit[job()], ...snapKit(), loadout: kit[job()]?.loadout ?? 0 };
      if (!loadouts) { const s = snapSet(); loadouts = [s, JSON.parse(JSON.stringify(s))]; activeLoadout = 0; }
      const x = r.view.jobs[jobId]; other = { job: jobId, level: x.level, exp: x.exp, frac: 0 };
      g.flags.secondOath = 2;
      seatSwitch(); // Roy 1.11: the Switch Main skill comes with the Second Oath
      toast(fmt(t(JX.secondOathGot), { title: J.title(jobId) }), 6000);
    } else toast(fmt(t(JX.advanced), { title: J.title() }), 5000);
    sfx('levelup'); refreshAll(); g.autosave?.();
    return r;
  };

  // ---------------------------------------------------------------- Switch Main (spec 5.3)
  J.canSwitch = () => {
    if (switching) return 'busy';
    if (!secondId()) return 'none';
    const p = g.player;
    if (g.inCombat?.() && g.hasAttacked) return 'fight';
    if (p?.mounted) return 'mount';
    if (g.trial) return 'trial';
    if ((g.time ?? 0) - lastSwitch < SWITCH_CD) return 'cd';
    return null;
  };
  // Roy 1.11: a leap, a spin and the other job (jobsui.js g.jobsFx.switch). The server's switch_job starts with the leap; the visible
  // swap (level, bar, gear set, weapon, outfit) is made at the top of the spin; a refusal ends the leap with no swap at all.
  // instant: no animation (the tests)
  J.switchMain = async ({ instant = false } = {}) => {
    const why = J.canSwitch(); if (why) { toast(JX.noSwitch[why]); sfx('ui'); return { ok: false, code: why }; }
    switching = true;
    const fx = !instant && g.jobsFx?.switchStart ? g.jobsFx.switchStart(job(), secondId()) : null; // {peak: Promise (true at the top, false if cut), land(ok)}
    try {
      const from = job(), to = secondId(), hpK = H.hp / Math.max(1, H.maxHp), mpK = H.mp / Math.max(1, H.maxMp), swAt = H.slots.indexOf(SW);
      const server = (async () => { await g.onlineProgress?.flush?.(); return S.call('switch_job', {}); })(); // the server has the outgoing job's last EXP before it is written back
      const r = await server;
      if (!r.ok) { const e = JX.err[r.code]; toast(e || r.code); fx?.abort(); return r; }
      if (fx && !(await fx.peak)) return { ok: false, code: 'CANCELLED' }; // (the leap was cut short, e.g. the page closed: nothing swapped here, the server's view rules)
      kit[from] = { ...kit[from], ...snapKit(), loadout: kit[from]?.loadout ?? (loadouts ? activeLoadout : 0) };
      // the other job's own: level, EXP, page (stats.js took the server's answer), skills, bar, ultimate, gear set
      const v = r.view;
      other = { job: from, level: v.jobs[from]?.level ?? H.level, exp: v.jobs[from]?.exp ?? H.exp, frac: v.jobs[from]?.frac || 0 };
      H.level = v.level; H.exp = v.exp ?? 0; H.cds = {};
      H.skills = []; H.slots = [null, null, null, null, null, null]; H.ult = null;
      putKit(kit[to] || {});
      seatSwitch(swAt);
      if (link && loadouts) J.setLoadout(kit[to]?.loadout ?? 1, { force: true, quiet: true });
      H.hp = Math.max(1, hpK * H.maxHp); H.mp = mpK * H.maxMp;
      lastSwitch = g.time ?? 0; if (SKILLS[SW]) SKILLS[SW].cd = SWITCH_CD; H.cds[SW] = SWITCH_CD; // (the skill's own cooldown ring on the bar; its cd is kept at the rule's 10 s)
      if (fx) fx.land(true); else g.jobsFx?.switchEnd?.(true);
      toast(fmt(t(JX.switched), { title: J.title(), n: H.level }), 4000);
      refreshAll(); g.autosave?.(); g.onlineProgress?.report?.({ now: true });
      // (the others see her new job, weapon and gear within a second: layer.js publishes them every second)
      return r;
    } finally { switching = false; }
  };

  // ---------------------------------------------------------------- the two gear sets (spec 5.5)
  J.canSetLoadout = () => {
    if (!loadouts) return 'none';
    if (g.player?.skillId) return 'skill';
    if ((g.time ?? 0) - lastSet < LOADOUT_CD) return 'cd';
    return null;
  };
  J.setLoadout = (i, { force = false, quiet = false } = {}) => {
    if (!loadouts || !H) return false;
    i = i === 1 ? 1 : 0;
    if (!force) { const why = J.canSetLoadout(); if (why) { if (why === 'cd') toast(JX.setCd); else if (why === 'skill') toast(JX.setSkill); sfx('ui'); return false; } }
    if (i === activeLoadout && !force) return true;
    loadouts[activeLoadout] = snapSet();
    const L0 = loadouts[i], owns = (id) => H.weapons.includes(id) || H.gearOwned.includes(id);
    // a piece sold or thrown away since leaves the set (spec 5.5); one the job cannot use stays in it, red, giving nothing
    const gear = {}; for (const k of Object.keys(H.gear)) { const id = L0.gear[k]; gear[k] = id && owns(id) && GEAR[id]?.slot === k ? id : null; }
    H.gear = gear; H.stowedShield = null;
    const w = L0.weapon && owns(L0.weapon) && forgedWeapon(L0.weapon) ? L0.weapon : H.weapon;
    if (g.player?.equip) g.player.equip(w); else H.setWeapon?.(w);
    g.player?.wearGear?.();
    activeLoadout = i; loadouts[i] = snapSet();
    if (job()) kit[job()] = { ...kit[job()], loadout: i }; // the active job remembers the set it was given (spec 5.5)
    lastSet = g.time ?? 0; H.clamp?.();
    if (!quiet) { sfx('equip'); toast(fmt(t(JX.setNow), { n: i + 1 }), 1600); }
    refreshAll(); if (!quiet) g.autosave?.();
    return true;
  };
  J.toggleLoadout = () => J.setLoadout(1 - activeLoadout);
  J.setLink = (on) => { link = !!on; g.autosave?.(); return link; };
  // an item that leaves her (sold, thrown away) leaves both sets (spec 5.5)
  J.forget = (id) => { if (!loadouts) return; for (const s of loadouts) { if (s.weapon === id) s.weapon = null; for (const k of Object.keys(s.gear)) if (s.gear[k] === id) s.gear[k] = null; } };
  J.inOtherSet = (id) => !!loadouts && (loadouts[1 - activeLoadout].weapon === id || Object.values(loadouts[1 - activeLoadout].gear).includes(id));

  // ---------------------------------------------------------------- the Second Oath (spec 5.2): once, at 30 of the first job
  function oathCheck() {
    if (!H || !job() || secondId() || (g.flags?.secondOath | 0) >= 1 || H.level < SECOND_OATH_LEVEL) return;
    if (g.state !== 'play') { setTimeout(oathCheck, 2000); return; }
    g.flags.secondOath = 1; g.autosave?.();
    g.jobsUi?.secondOath?.(J.jobName());
  }
  J.oathCheck = oathCheck;

  // ---------------------------------------------------------------- the Water of Lethe (spec 3.10)
  // the server counts them (characters.lethe); the satchel shows them as an item that can be used
  J.showLethe = () => { if (!H) return; const n = S?.lethe | 0; if (n > 0) H.items.lethe_water = n; else delete H.items.lethe_water; };
  J.onLethe = () => { J.showLethe(); refreshAll(); };
  J.useLethe = async () => {
    const r = await S.reset();
    if (!r.ok) { toast(JX.err[r.code] || r.code); return r; }
    J.showLethe(); sfx('levelup', { vol: .6 }); toast(g.jobsUi?.letheDone?.() || '', 4000); refreshAll(); g.autosave?.();
    return r;
  };

  // ---------------------------------------------------------------- Chiron (phase 3): the hooks his scenes will call
  J.chiron = {
    firstOath: (j) => J.advance(j),
    secondOath: (j) => J.advance(j),
    advance: (path) => J.advance(job(), path),
    // spec 5.7: "replace a job: Water of Lethe + drachmas; the old job is archived" (Roy 28.10). Both are the server's: replace_job
    // takes the water and 500 + 20 a level of the job that leaves (20261102140000_jobs_t1.sql); this price is only shown and checked first
    price: (o = job()) => 500 + 20 * ((o === job() ? H?.level : jobsNow()[o]?.level) | 0),
    replace: async (o, n) => {
      if (!H) return { ok: false, code: 'NO_HERO' };
      const d = J.chiron.price(o); if ((H.items.drachma | 0) < d) { toast(JX.err.NO_DRACHMA); return { ok: false, code: 'NO_DRACHMA' }; }
      const wasActive = o === job(); await g.onlineProgress?.flush?.(); // (always: the server's purse must hold what she has)
      const r = await S.call('replace_job', { p_old: o, p_new: n });
      if (!r.ok) { toast(JX.err[r.code] || r.code); return r; }
      // phase 6 (Roy's brief 28.10): the server takes the price itself now (20261102140000_jobs_t1.sql); the purse follows it
      // through a sync (social's guild_create way: never take it here as well); a dev start with no character takes it here
      const fee = Number.isFinite(+r.r?.fee) ? +r.r.fee : d;
      if (!S.local && g.onlineChar?.id && g.onlineProgress?.sync) await g.onlineProgress.sync(); else H.takeItem('drachma', Math.min(fee, H.count('drachma')));
      kit[o] = { ...kit[o], ...(wasActive ? snapKit() : {}), archived: true }; // (the archived job's kit stays: it comes back as it was)
      if (wasActive) {
        const v = r.view; H.level = v.level; H.exp = v.exp ?? 0; H.cds = {};
        H.skills = []; H.slots = [null, null, null, null, null, null]; H.ult = null;
        kit[n] ||= { skills: g.jobsBeta?.returning?.(n) ?? [], slots: [null, null, null, null, null, null], ult: null, loadout: kit[o]?.loadout ?? 0 }; // (returning: phase 9a, 17.4)
        delete kit[n].archived; putKit(kit[n]); S.setActive?.({ job: n, level: v.level, alloc: v.alloc }); H.clamp?.();
      } else { kit[n] ||= { skills: g.jobsBeta?.returning?.(n) ?? [], slots: [null, null, null, null, null, null], ult: null, loadout: 1 }; delete kit[n].archived; } // (returning: phase 9a, 17.4)
      const sj = secondId(), x = sj && r.view.jobs[sj]; other = x ? { job: sj, level: x.level, exp: x.exp, frac: x.frac || 0 } : null;
      g.jobArms?.giveStarters?.(n, { job: o, tier: 1, equip: wasActive }); // (a new job: its starter pieces; an archived one back: a weapon of its tier)
      sfx('levelup'); toast(fmt(t(JX.replaced), { old: J.jobName(o), title: J.title(n) }), 6000);
      refreshAll(); g.autosave?.(); g.onlineProgress?.report?.({ now: true });
      return r;
    },
  };
  // a quest's Water of Lethe (spec 15.1: q_four_paths gives one): the server keeps who claimed what (claim_quest_lethe)
  J.claimLethe = async (q) => {
    const r = await S.call('claim_quest_lethe', { p_quest: q });
    if (!r.ok) { if (r.code !== 'QUEST_CLAIMED') toast(JX.err[r.code] || r.code); return r; }
    J.showLethe(); toast(JX.letheGot, 4000); refreshAll(); g.autosave?.();
    return r;
  };
  // the next tier of the active job: {tier, level, primary, ready} (for the stats window and the job masters)
  J.nextTier = (j = job()) => {
    if (!j) return { tier: 1, level: TIER_LEVEL[1], primary: 0, ready: (H?.level || 1) >= TIER_LEVEL[1] };
    const tr = tierOf(j) + 1; if (tr > 5) return null;
    const p = JOB_STATS[j].primary; return { tier: tr, level: TIER_LEVEL[tr], primary: ADVANCE_PRIMARY[tr], stat: p, ready: H.level >= TIER_LEVEL[tr] && (S.alloc[p] | 0) >= ADVANCE_PRIMARY[tr] };
  };
  J.pointsOf = (level) => pointsTotal(level);

  function refreshAll() {
    dropGeneral(); // (Roy 05.11 A: a shared skill never sits on the bar online)
    J.showLethe();
    g.syncHud?.(true); g.statsWin?.render?.(); ui?.refreshSkills?.(); g.jobsUi?.refresh?.();
    if (ui?.invOpen && g.invData) ui.refreshInventory?.(g.invData());
  }
  J.refresh = refreshAll;
  g.jobs = J;
  installJobsBeta(g, { ui, J, S, paidPrice, JX }); // phase 9a (spec 17.4): g.jobsBeta
  return J;
}
