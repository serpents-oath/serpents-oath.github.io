// SKILLS V2: the skill tree in the K window (brief 9; Documentation/skills-v2/TREE.md; package T). install.js calls installTree(g)
// behind the switch (?skillsv2=1): with it off, nothing here loads and the window is master's (jobtreeui.js). Online only,
// and only for a hero with a job (jobless and staff windows stay jobtreeui.js's). It feeds the SAME window (ui.js reads
// ui.skillView): no new window, the learn / bind / double-click flow and the layout are ui.js's own.
//   tabs      the five job tiers (I Hoplite ... V Heir of Heracles), each with its learnt / all count. The wizard SPLITS at job 2
//             (Roy 05.11): her job 1 is one shared tab (both halves); before the job-2 oath both callings show as a preview (the
//             War-Magus's jobs 2a-5a and the Oracle-Hierophant's 2b-5b, labelled groups); once sworn only her calling's tabs
//   a tab     the tier's core nodes in rows by their prerequisite depth (Roots, Step 2...), the prerequisites drawn as the
//             window's connectors (lit once both ends are learnt, dashed gold where the next one is ready), and a last row of
//             SHARED nodes: the job's mobility move (the Herald's Road, a quest) and its ultimate (its trial; the wizard's
//             variant is her calling), shown in both of the wizard's groups
//   category  every node's frame and stripe in its category's colour: attack, buff (heals and shields too), utility,
//             mobility, ultimate; the legend in the bar over the tree
//   a node    its unlock level and point cost; locked ones say why (job tier, level, prerequisite, points, the quest, the
//             trial) and what opens them; the detail has a moving preview (the job tour's reel, jobtour.js drawAct) and the
//             LEARN button (points per tree.js; the price switch PRICE_MODE is tree.js's one line)
//   the bar   the tier's points (left / given, the veteran points, the next point's level), the category legend, the reset
//             (free once per advancement, else the fee; two clicks), the wizard's calling (sworn at job 2 for good, or the
//             choice still ahead of her), and whether the tree is on the server yet
//   server    learns go to learn_v2_skill / respec_v2_skills (migration 20261125120000_skills_v2_points.sql). Until Roy applies
//             it the calls fail and the tree works on this device: the state rides the world save (g.flags.sv2t) and the
//             queued learns are sent once the server has the calls (tree.js adopt: the server's word wins)
// Layout is left to right in every language (Roy 31.10); only text runs RTL.
import * as T from './tree.js';
import { MANA_MUL } from '../skillrules.js'; // Roy 08.11: every skill costs half the mana it was written with
import { skill, WIZ_CALLINGS, wizTitle } from './catalog.js';
// the game's modules come in with installTree (browser only), so node can read this file's layout and texts (the tests)
let t = (o) => (o == null ? '' : typeof o === 'string' ? o : o.en), JOB_NAME = {}, TIER_NAME = {}, iconFor = () => null, isStaff = () => false;

const L = (he, en, es) => ({ he, en, es });
const LANGS = ['he', 'en', 'es'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const fmtL = (x, o) => Object.fromEntries(LANGS.map((l) => [l, fmt(x[l] ?? x.en, typeof o === 'function' ? o(l) : o)]));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const ALIAS = '~s'; // a shared node's second appearance (the wizard's Support tab): its own id in the window, the same node
export const realId = (id) => String(id).replace(/~s$/, '');

export const KIND_LOOK = { attack: '#e8643a', buff: '#f0c64a', utility: '#4cc8b4', mobility: '#7fb8ff', ultimate: '#c58aff' };
const TIER_COLOR = ['', '#d8a860', '#e88a4a', '#7fd0ff', '#ff6a5a', '#f6d67a'];
const CLS_ICON = { warrior: 'sword', rogue: 'chevrons', archer: 'target' };
export const TX = {
  kind: { attack: L('התקפה', 'Attack', 'Ataque'), buff: L('חיזוק', 'Buff', 'Mejora'), utility: L('עזר', 'Utility', 'Utilidad'), mobility: L('תנועה', 'Mobility', 'Movilidad'), ultimate: L('כוח עליון', 'Ultimate', 'Definitiva') },
  cat: { Attack: L('התקפה', 'Attack', 'Ataque'), Buff: L('חיזוק', 'Buff', 'Mejora'), Heal: L('ריפוי', 'Heal', 'Curación'), Shield: L('מגן', 'Shield', 'Escudo'), Utility: L('עזר', 'Utility', 'Utilidad'), Mobility: L('תנועה', 'Mobility', 'Movilidad'), Ultimate: L('כוח עליון', 'Ultimate', 'Definitiva'), Passive: L('פסיבי', 'Passive', 'Pasiva') },
  target: { 'Single Target': L('יעד יחיד', 'Single target', 'Objetivo único'), 'Multi Target': L('כמה יעדים', 'Several targets', 'Varios objetivos'), AoE: L('אזור', 'Area', 'Área'), Self: L('עצמי', 'Self', 'Propio'), Party: L('הפארטי', 'Party', 'Grupo'), 'Ground Target': L('נקודה בקרקע', 'Ground target', 'Punto en el suelo') },
  role: {
    Burst: L('פרץ נזק', 'Burst', 'Ráfaga'), 'Sustained DPS': L('נזק מתמשך', 'Sustained damage', 'Daño sostenido'), 'Crowd Control': L('שליטה בהמון', 'Crowd control', 'Control de masas'), Tank: L('טנק', 'Tank', 'Tanque'),
    Sustain: L('הישרדות', 'Sustain', 'Aguante'), Support: L('תמיכה', 'Support', 'Apoyo'), Engage: L('פתיחת קרב', 'Engage', 'Iniciar combate'), Execute: L('חיסול', 'Execute', 'Ejecución'), Debuff: L('החלשה', 'Debuff', 'Debilitación'),
    Mobility: L('תנועה', 'Mobility', 'Movilidad'), 'Zone Control': L('שליטה בשטח', 'Zone control', 'Control de zona'), Counter: L('מכת נגד', 'Counter', 'Contraataque'), Summon: L('זימון', 'Summon', 'Invocación'),
  },
  status: {
    sunder: L('ביקוע שריון', 'Sunder', 'Quiebra'), mark: L('סימון', 'Mark', 'Marca'), expose: L('חשיפה', 'Expose', 'Exponer'), chill: L('צינה', 'Chill', 'Escarcha'), freeze: L('הקפאה', 'Freeze', 'Congelación'), shock: L('הלם חשמלי', 'Shock', 'Descarga'),
    taunt: L('התגרות', 'Taunt', 'Provocación'), blind: L('עיוורון', 'Blind', 'Ceguera'), burn: L('בעירה', 'Burn', 'Quemadura'), poison: L('רעל', 'Poison', 'Veneno'), bleed: L('דימום', 'Bleed', 'Sangrado'), stun: L('הימום', 'Stun', 'Aturdimiento'),
    root: L('שורש', 'Root', 'Enraizar'), slow: L('האטה', 'Slow', 'Ralentizar'), push: L('הדיפה', 'Push', 'Empuje'), pull: L('משיכה', 'Pull', 'Atracción'), launch: L('הטלה לאוויר', 'Launch', 'Lanzamiento'), break: L('שבירה', 'Break', 'Rotura'),
    interrupt: L('קטיעה', 'Interrupt', 'Interrupción'), weaken: L('החלשה', 'Weaken', 'Debilitar'), stagger: L('מעידה', 'Stagger', 'Tambaleo'), stealth: L('הסתתרות', 'Stealth', 'Sigilo'), cleanse: L('טיהור', 'Cleanse', 'Purificar'), reveal: L('חשיפת נסתרים', 'Reveal', 'Revelar'),
    venom: L('ארס', 'Venom', 'Ponzoña'), momentum: L('תנופה', 'Momentum', 'Impulso'), wrath: L('זעם', 'Wrath', 'Ira'), petrify: L('התאבנות', 'Petrify', 'Petrificar'), silence: L('השתקה', 'Silence', 'Silencio'), vuln: L('פגיעות', 'Vulnerable', 'Vulnerable'),
    star: L('כוכב', 'Star', 'Estrella'), brand: L('אות קלון', 'Brand', 'Marca ardiente'), decoy: L('פיתיון', 'Decoy', 'Señuelo'), revive: L('תקומה', 'Revive', 'Revivir'), haste: L('מהירות', 'Haste', 'Prisa'), regen: L('התחדשות', 'Regen', 'Regeneración'),
    shield: L('מגן', 'Shield', 'Escudo'), guard: L('הגנה', 'Guard', 'Guardia'), power: L('עוצמה', 'Power', 'Poder'), crit: L('קריטי', 'Critical', 'Crítico'), maxhp: L('חיים מרביים', 'Max HP', 'Vida máx.'), tenacity: L('עמידות', 'Tenacity', 'Tenacidad'),
    lifesteal: L('גניבת חיים', 'Lifesteal', 'Robo de vida'), evade: L('התחמקות', 'Evade', 'Evasión'), mana: L('מאנה', 'Mana', 'Maná'), reflect: L('החזרה', 'Reflect', 'Reflejo'), immune: L('חסינות', 'Immune', 'Inmune'),
  },
  tabName: L('{r} · {title}', '{r} · {title}', '{r} · {title}'),
  group: { first: L('דרגה I · משותפת לשתי הקריאות', 'Job I · shared by both callings', 'Trabajo I · común a ambas vocaciones'), damage: WIZ_CALLINGS.damage.name, support: WIZ_CALLINGS.support.name },
  groupPreview: L('{x} · תצוגה מקדימה', '{x} · preview', '{x} · vista previa'),
  pathName: { damage: WIZ_CALLINGS.damage.short, support: WIZ_CALLINGS.support.short },
  roots: L('שורשים', 'Roots', 'Raíces'), step: L('שלב {n}', 'Step {n}', 'Paso {n}'), shared: L('משותף · דרך ועליון', 'Shared · road & ultimate', 'Común · camino y definitiva'),
  blurb: L('דרגה {r}: {left} נקודות פנויות מתוך {avail}{vet}{next}', 'Job {r}: {left} of {avail} points free{vet}{next}', 'Trabajo {r}: {left} de {avail} puntos libres{vet}{next}'),
  blurbVet: L(' (כולל {n} נקודות ותיק)', ' (incl. {n} veteran points)', ' (incl. {n} puntos de veterano)'),
  blurbNext: L(' · נקודה הבאה ברמה {n}', ' · next point at level {n}', ' · siguiente punto en el nivel {n}'),
  blurbLocked: L('דרגה {r} ({title}) עוד לא נפתחה: הנקודות שלה מגיעות עם הקידום.', 'Job {r} ({title}) is not yours yet: its points come with the advancement.', 'El trabajo {r} ({title}) aún no es tuyo: sus puntos llegan con el ascenso.'),
  lv: L('רמה {n}', 'Lv {n}', 'Nv {n}'), pts: L('{n} נק׳', '{n} pt', '{n} pt'),
  state: {
    learned: L('נלמד', 'Learnt', 'Aprendida'), learnedLocal: L('נלמד במכשיר הזה · יישלח לשרת כשיעודכן', 'Learnt on this device · it reaches the server once the server is updated', 'Aprendida en este dispositivo · llegará al servidor cuando se actualice'),
    ready: L('אפשר ללמוד עכשיו · {n} נקודות', 'Ready to learn · {n} points', 'Lista para aprender · {n} puntos'),
    tier: L('נעול: נפתח בדרגה {n} ({title})', 'Locked: opens at job {n} ({title})', 'Bloqueada: se abre en el trabajo {n} ({title})'),
    level: L('נעול: נפתח ברמה {n}', 'Locked: opens at level {n}', 'Bloqueada: se abre en el nivel {n}'),
    prereq: L('נעול: קודם לומדים את {x}', 'Locked: learn {x} first', 'Bloqueada: primero aprende {x}'),
    points: L('צריך {n} נקודות: נשארו {left} בדרגה {r} · עוד נקודות מגיעות עם הרמות', 'Needs {n} points: {left} left in job {r} · more come with levels', 'Necesita {n} puntos: quedan {left} en el trabajo {r} · llegan más con los niveles'),
    drachma: L('צריך {n} דרכמות', 'Needs {n} drachmas', 'Necesita {n} dracmas'),
    quest: L('מגיע מדרך הכרוז (משימה) של דרגה {n}', "Comes from job {n}'s Herald's Road (a quest)", 'Viene del Camino del Heraldo del trabajo {n} (misión)'),
    trial: L('מגיע מניסיון הכוח העליון של דרגה {n}', "Comes from job {n}'s ultimate trial", 'Viene de la prueba de la definitiva del trabajo {n}'),
    given: L('הושג', 'Earned', 'Obtenida'),
    path: L('של הקריאה האחרת: לא ייפתח לך', 'The other calling\'s art: never yours', 'Arte de la otra vocación: nunca será tuya'),
    pathAhead: L('נפתח לקריאה {p}, שתבחרי בדרגה 2', 'Opens to the {p} calling, chosen at job 2', 'Se abre a la vocación {p}, elegida en el trabajo 2'),
  },
  needs: L('דרישות', 'Requires', 'Requisitos'), rqTier: L('דרגה {n}: {title}', 'Job {n}: {title}', 'Trabajo {n}: {title}'), rqLevel: L('רמה {n}', 'Level {n}', 'Nivel {n}'), rqPts: L('{n} נקודות', '{n} points', '{n} puntos'),
  rqPath: L('הקריאה: {p}', 'Calling: {p}', 'Vocación: {p}'), rqShared: L('לשתי הקריאות', 'Both callings', 'Ambas vocaciones'),
  opens: L('פותח את', 'Opens', 'Abre'),
  learn: L('ללמוד · {n} נקודות', 'Learn · {n} points', 'Aprender · {n} puntos'), learnBoth: L('ללמוד · {n} נקודות + {d} ₯', 'Learn · {n} points + {d} ₯', 'Aprender · {n} puntos + {d} ₯'),
  learnt: L('נלמד: {x}', 'Learnt: {x}', 'Aprendida: {x}'),
  preview: L('תצוגה מקדימה', 'Preview', 'Vista previa'),
  variant: L('הגרסה של הקריאה: {p}', "Your calling's form: {p}", 'La forma de tu vocación: {p}'),
  bar: {
    legend: L('קטגוריות', 'Categories', 'Categorías'), reset: L('איפוס נקודות המקצוע', "Reset this job's points", 'Reiniciar los puntos de la clase'),
    resetFree: L('איפוס חינם (אחד לכל קידום)', 'Free reset (one per advancement)', 'Reinicio gratis (uno por ascenso)'), resetFee: L('איפוס · {n} ₯', 'Reset · {n} ₯', 'Reiniciar · {n} ₯'),
    resetSure: L('ללחוץ שוב לאישור: כל הנקודות של המקצוע חוזרות', 'Click again to confirm: every point of this job comes back', 'Pulsa otra vez para confirmar: vuelven todos los puntos de la clase'),
    major: L('הקריאה שלך', 'Your calling', 'Tu vocación'), majorSworn: L('נשבעה בדרגה 2 · לעד', 'Sworn at job 2 · for good', 'Jurada en el trabajo 2 · para siempre'),
    majorPick: L('בדרגה 2 תבחרי לעד: {a} או {b}. שתיהן מוצגות כאן', 'At job 2 you choose for good: {a} or {b}. Both are shown here', 'En el trabajo 2 eliges para siempre: {a} o {b}. Ambas se muestran aquí'),
    local: L('העץ נשמר במכשיר הזה עד שהשרת יעודכן', 'The tree is kept on this device until the server is updated', 'El árbol se guarda en este dispositivo hasta que se actualice el servidor'),
    synced: L('העץ שמור בשרת', 'The tree is saved on the server', 'El árbol está guardado en el servidor'),
  },
  toast: {
    learnt: L('נלמד: {x} ({n} נקודות)', 'Learnt: {x} ({n} points)', 'Aprendida: {x} ({n} puntos)'),
    reset: L('הנקודות של המקצוע חזרו ({n})', "This job's points are back ({n})", 'Los puntos de la clase han vuelto ({n})'),
    oath: L('הקריאה שלך השתנתה: כישורי הקריאה האחרת הוסרו והנקודות חזרו', "Your calling changed: the other calling's skills are gone and their points are back", 'Tu vocación cambió: las habilidades de la otra se fueron y sus puntos volvieron'),
    carried: L('הכישורים שלך עברו לעץ החדש: {n}', 'Your skills moved into the new tree: {n}', 'Tus habilidades pasaron al árbol nuevo: {n}'),
    refused: L('השרת לא אישר את {x}: {why}', 'The server did not accept {x}: {why}', 'El servidor no aceptó {x}: {why}'),
    needServer: L('איפוס בתשלום יעבוד כשהשרת יעודכן', 'A paid reset works once the server is updated', 'Un reinicio de pago funcionará cuando se actualice el servidor'),
  },
  code: {
    NO_POINTS: L('אין מספיק נקודות', 'not enough points', 'no hay puntos suficientes'), LEVEL_LOW: L('הרמה נמוכה מדי', 'level too low', 'nivel demasiado bajo'), TIER_LOW: L('הדרגה נמוכה מדי', 'job tier too low', 'trabajo demasiado bajo'),
    PREREQ_MISSING: L('חסרה דרישת קדם', 'a prerequisite is missing', 'falta un requisito'), NO_DRACHMA: L('אין מספיק דרכמות', 'not enough drachmas', 'no hay dracmas suficientes'), SKILL_KNOWN: L('כבר נלמד', 'already learnt', 'ya aprendida'),
    PATH_LOCKED: L('של הקריאה האחרת', "the other calling's art", 'de la otra vocación'), JOB_NOT_ACTIVE: L('לא המקצוע הפעיל', 'not your active job', 'no es tu clase activa'), NOTHING_TO_RESET: L('אין מה לאפס', 'nothing to reset', 'nada que reiniciar'), PATH_SWORN: L('המסלול נקבע בשבועה', 'the path is sworn', 'la senda está jurada'),
  },
  desc: {
    range: L('טווח {n} מ׳', 'Range {n} m', 'Alcance {n} m'), radius: L('רדיוס {n} מ׳', 'Radius {n} m', 'Radio {n} m'), foes: L('עד {n} אויבים', 'up to {n} foes', 'hasta {n} enemigos'),
    applies: L('מטיל: {x}', 'Applies: {x}', 'Aplica: {x}'), heal: L('מרפא {n}% מהחיים המרביים', 'Heals {n}% of max HP', 'Cura un {n}% de la vida máx.'), shield: L('מגן של {n}% מהחיים המרביים', 'A shield of {n}% of max HP', 'Un escudo del {n}% de la vida máx.'),
    buff: L('חיזוק ל־{n} שנ׳', 'Buff for {n} s', 'Mejora durante {n} s'), party: L('לכל הפארטי', 'for the whole party', 'para todo el grupo'), cast: L('הטלה {n} שנ׳', 'Cast {n} s', 'Lanzamiento {n} s'),
  },
  prof: L('{job} · דרגה {n}', '{job} · Job {n}', '{job} · Trabajo {n}'),
};

// ------------------------------------------------------------------------------------------- the layout (pure)
// tabs: [{ id, tier, group (wizard: 'damage' | 'support'), nodes [{ id, real, col, row, req, tier, lvl, path, ult, start,
// shared }], cols, rows, depthRows }]. Core nodes by prerequisite depth, ordered by branch then under their parent; the
// shared row (move, ultimate) last
const LAYOUTS = new Map();
export function treeLayout(cls) {
  if (LAYOUTS.has(cls)) return LAYOUTS.get(cls);
  const tabs = [];
  const plan = cls === 'wizard' ? [['first', 1], ...T.MAJORS.flatMap((m) => [2, 3, 4, 5].map((t) => [m, t]))] : [1, 2, 3, 4, 5].map((t) => [null, t]);
  for (const [grp, tier] of plan) {
    const N = T.jobNodes(cls, tier), core = N.filter((n) => n.buy && (!grp || grp === 'first' || n.path === grp));
    const roots = core.filter((n) => !n.pre.length).sort((a, b) => a.lvl - b.lvl || a.id.localeCompare(b.id));
    const brs = [...new Set([...roots.map((n) => n.branch), ...core.map((n) => n.branch)])], bi = (n) => brs.indexOf(n.branch);
    const D = Math.max(0, ...core.map((n) => n.depth)), nodes = [], colOf = {};
    for (let d = 0; d <= D; d++) {
      const row = core.filter((n) => n.depth === d).sort((a, b) => bi(a) - bi(b) || (colOf[a.pre[0]] ?? 0) - (colOf[b.pre[0]] ?? 0) || a.lvl - b.lvl || a.id.localeCompare(b.id));
      row.forEach((n, i) => { colOf[n.id] = i; nodes.push({ id: n.id, real: n.id, col: i, row: d, req: [...n.pre], tier, lvl: n.lvl, path: n.path, ult: false, start: !n.pre.length, shared: false }); });
    }
    const sh = N.filter((n) => !n.buy).sort((a) => (a.slot === 'mob' ? -1 : 1));
    sh.forEach((n, i) => nodes.push({ id: grp === 'support' ? n.id + ALIAS : n.id, real: n.id, col: i, row: D + 1, req: [], tier, lvl: n.lvl, path: null, ult: n.slot === 'ult', start: false, shared: true }));
    const cols = Math.max(3, ...Array.from({ length: D + 2 }, (_, r) => nodes.filter((n) => n.row === r).length));
    tabs.push({ id: grp === 'first' ? 'w1' : grp ? `${grp}${tier}` : `t${tier}`, tier, group: grp, nodes, cols, rows: D + 2, depthRows: D + 1 });
  }
  LAYOUTS.set(cls, tabs); return tabs;
}

// a node's localized description (built from the catalog's numbers: the catalog's own notes are design notes, English only)
export function nodeDesc(r) {
  const parts = (l) => {
    const p = [], a = r.range_and_area, pick = (x) => x?.[l] ?? x?.en ?? '';
    p.push([pick(TX.role[r.role]), pick(TX.target[r.target_type])].filter(Boolean).join(' · '));
    const geo = [];
    if (a.range_m > 0) geo.push(fmt(pick(TX.desc.range), { n: a.range_m }));
    if (a.radius_m > 0) geo.push(fmt(pick(TX.desc.radius), { n: a.radius_m }));
    if (a.max_targets > 1) geo.push(fmt(pick(TX.desc.foes), { n: a.max_targets }));
    if (r.cast_time) geo.push(fmt(pick(TX.desc.cast), { n: r.cast_time }));
    if (geo.length) p.push(geo.join(' · '));
    const sc = r.damage_or_heal_scaling;
    if (r.category === 'Heal' && sc?.pct) p.push(fmt(pick(TX.desc.heal), { n: Math.round(sc.pct * 100) }));
    if (r.category === 'Shield' && sc?.pct) p.push(fmt(pick(TX.desc.shield), { n: Math.round(sc.pct * 100) }));
    if (r.buff?.duration_s) p.push(fmt(pick(TX.desc.buff), { n: r.buff.duration_s }) + (r.buff.party ? ' · ' + pick(TX.desc.party) : ''));
    const st = r.status_effects.map((s) => pick(TX.status[s.status]) + (s.duration_s ? ` ${s.duration_s}s` : '')).filter(Boolean);
    if (st.length) p.push(fmt(pick(TX.desc.applies), { x: st.join(', ') }));
    return p.join('. ') + '.';
  };
  return Object.fromEntries(LANGS.map((l) => [l, parts(l)]));
}

// the act the preview plays (jobtour.js drawAct's kinds), from the record's shape, category and class
export function previewKind(r) {
  const sh = r.vfx_spec?.shape || r.range_and_area?.shape, c = r.class;
  if (r.category === 'Heal') return 'heal';
  if (r.category === 'Mobility' || r.slot === 'mob') return sh === 'blink' ? 'blink' : sh === 'leap' ? 'leap' : 'dash';
  if (r.category === 'Buff' || r.category === 'Shield' || r.category === 'Passive') return 'buff';
  if (r.category === 'Utility') return sh === 'zone' || sh === 'ground' ? (c === 'rogue' ? 'cloud' : 'mark') : 'mark';
  if (c === 'archer') return sh === 'line' || sh === 'beam' ? 'pierceArrow' : sh === 'cone' ? 'volley' : ['circle', 'ground', 'zone', 'ring'].includes(sh) ? 'rain' : sh === 'chain' ? 'ricochet' : 'arrow';
  if (c === 'wizard') return sh === 'cone' ? 'fan' : sh === 'chain' ? 'chain' : ['circle', 'ground', 'zone', 'ring', 'wall'].includes(sh) ? 'quake' : 'orb';
  if (c === 'rogue' && ['circle', 'zone', 'aura'].includes(sh)) return 'cloud';
  return sh === 'line' ? 'thrust' : sh === 'cone' ? 'sweep' : ['circle', 'ring', 'ground'].includes(sh) ? 'quake' : sh === 'leap' ? 'leap' : sh === 'dash' ? 'dash' : 'slash';
}

// a 24 px pixel glyph per category for nodes whose old skill has no icon (the window's tiles are 24 px pixel art)
const GLYPH = {
  attack: ['............', '..........##', '.........#X#', '........#X#.', '.......#X#..', '..#...#X#...', '...#.#X#....', '....#X#.....', '...#X##.....', '..#X#..#....', '.##.....#...', '............'],
  buff: ['............', '..########..', '..#XXXXXX#..', '..#XXXXXX#..', '..#XX##XX#..', '..#X####X#..', '..#XX##XX#..', '...#XXXX#...', '...#XXXX#...', '....#XX#....', '.....##.....', '............'],
  utility: ['............', '............', '....####....', '..##XXXX##..', '.#XX####XX#.', '#XX##..##XX#', '#XX##..##XX#', '.#XX####XX#.', '..##XXXX##..', '....####....', '............', '............'],
  mobility: ['............', '.##....##...', '..##....##..', '...##....##.', '....##....##', '...##....##.', '..##....##..', '.##....##...', '............', '............', '............', '............'],
  ultimate: ['.....##.....', '.....##.....', '....#XX#....', '##..#XX#..##', '.##XXXXXX##.', '..#XXXXXX#..', '...#XXXX#...', '..#XX##XX#..', '.#X#....#X#.', '.##......##.', '............', '............'],
};
const glyphCache = {};
function glyphIcon(kind) {
  if (glyphCache[kind] !== undefined || typeof document === 'undefined') return glyphCache[kind] ?? null;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'), G = GLYPH[kind], col = KIND_LOOK[kind];
    G.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.') return; x.fillStyle = ch === '#' ? '#1a0f17' : col; x.fillRect(i * 2, j * 2, 2, 2); }));
    glyphCache[kind] = c.toDataURL();
  } catch { glyphCache[kind] = null; }
  return glyphCache[kind];
}

// ------------------------------------------------------------------------------------------- the window
export async function installTree(g, { ui = g.ui } = {}) {
  if (!ui || g.skillsV2?.tree) return g.skillsV2?.tree || null;
  const [I, Jm, W, R] = await Promise.all([import('../i18n.js'), import('../online/jobs.js'), import('../weapons.js'), import('../online/staffrole.js')]);
  ({ t } = I); ({ JOB_NAME, TIER_NAME } = Jm); ({ iconFor } = W); ({ isStaff } = R);
  if (g.skillsV2?.tree) return g.skillsV2.tree;
  let base = ui.skillView || null, baseSig = ui.skillViewSig || null;
  const api = { st: T.normState(g.flags?.sv2t), ver: 0, server: 'unknown', busy: false, view: null, seen: new WeakSet() };
  if (g.skillsV2) g.skillsV2.tree = api;
  const H = () => g.hero, J = () => g.jobs;
  const body = () => (g.onlineChar?.body === 'm' ? 'm' : 'f');
  const toast = (x, ms = 3200) => ui.toast?.(esc(typeof x === 'string' ? x : t(x)), ms);
  const sfx = (n) => { try { g.audio?.sfxPlay?.(n); } catch { /* audio not started */ } };
  const save = () => { if (g.flags) g.flags.sv2t = JSON.parse(JSON.stringify(api.st)); api.ver++; g.autosave?.(); };
  const priceOf = (legacy) => g.skillEcon?.price?.(legacy) || 0;
  const ctx = () => {
    const j = J()?.active, cls = T.CLS_OF[j] || null, h = H();
    return { job: j, cls, tier: J()?.tier || 1, level: h?.level || 1, major: T.majorOf(api.st, J()?.path), hasOld: (id) => !!h?.skills?.includes(id), drachma: h?.count?.('drachma') ?? 0 };
  };
  const tierTitle = (cls, tier, major) => {
    if (cls === 'wizard' && tier >= 2) return wizTitle(tier, major || 'damage', body()); // (her calling's title, catalog/wizard.js)
    return TIER_NAME[T.JOB_OF[cls]]?.[tier]?.[body()] || null;
  };
  // a node's name: the ultimate in the calling it is shown under (its alias in the Oracle-Hierophant's tabs), else her own
  const nameOf = (id, major) => { const r = skill(realId(id)); if (!r) return L(id, id, id); const m = String(id).endsWith(ALIAS) ? 'support' : major || 'damage'; const v = r.slot === 'ult' && r.variants ? r.variants[m] : null; return v?.name || r.name; };
  api.ctx = ctx;

  // ---- the state's changes
  api.learn = async (id) => {
    const c = ctx(), r = T.learn(api.st, id, c, { priceOf }); if (r.code) { toast(TX.code[r.code] || r.code); return { ok: false, code: r.code }; }
    api.st = r.st; save(); sfx('quest_done');
    toast(Object.fromEntries(LANGS.map((l) => [l, fmt(TX.toast.learnt[l], { x: nameOf(id)[l] || nameOf(id).en, n: r.cost })])));
    refresh(); await api.sync();
    return { ok: true, cost: r.cost };
  };
  api.respec = async () => {
    const c = ctx(), I = T.respecInfo(api.st, c);
    if (!I.free && api.server !== 'yes') { toast(TX.toast.needServer); return { ok: false, code: 'NEEDS_SERVER' }; }
    if (!I.free) { // (the fee is the server's to take: the call first, then the page)
      const S = g.onlineStats, res = await S.call('respec_v2_skills', {});
      if (!res.ok) { toast(TX.code[res.code] || res.code); return res; }
      api.st = T.adopt(T.respec(api.st, { ...c, drachma: Infinity }, { local: false }).st || api.st, res.r?.v2); await drachmaSync(res.r); save(); afterReset(I); return { ok: true, fee: res.r?.fee };
    }
    const r = T.respec(api.st, c); if (r.code) { toast(TX.code[r.code] || r.code); return { ok: false, code: r.code }; }
    api.st = r.st; save(); afterReset(I); await api.sync();
    return { ok: true, fee: 0 };
  };
  const afterReset = (I) => {
    const h = H(); if (h?.slots) h.slots = h.slots.map((s) => (I.ids.includes(s) ? null : s)); // (bound places that lose their skill are cleared)
    sfx('ui'); toast(Object.fromEntries(LANGS.map((l) => [l, fmt(TX.toast.reset[l], { n: I.refund })]))); refresh();
  };
  const drachmaSync = async (r) => {
    const S = g.onlineStats, h = H();
    if (!S?.local && g.onlineChar?.id && g.onlineProgress?.sync) await g.onlineProgress.sync().catch(() => {});
    else if (r?.fee > 0 && h?.takeItem) h.takeItem('drachma', Math.min(r.fee, h.count('drachma')));
  };
  api.pickMajor = () => false; // (no pick: the wizard swears her calling at the job-2 advancement, jobs/mage_quests.js)

  // ---- the server: learns queued on this device go out once learn_v2_skill exists; its word wins
  const MISSING = new Set(['UNEXPECTED', 'NO_JOBS_SERVER', 'NO_CHARACTER', 'NETWORK', 'RATE_LIMITED', 'SESSION_EXPIRED', 'NOT_SIGNED_IN', 'BUSY']);
  let lastTry = -1e9;
  api.sync = async ({ force = false } = {}) => {
    const S = g.onlineStats, now = performance.now();
    if (api.busy || !S?.call || !S.bound) return api.server;
    if (!force && api.server === 'no' && now - lastTry < 300000) return api.server; // (a missing call: once in five minutes)
    api.busy = true; lastTry = now;
    try {
      const st0 = await S.call('v2_tree_state', {});
      if (!st0.ok) { api.server = MISSING.has(st0.code) ? 'no' : api.server; return api.server; }
      api.server = 'yes'; api.st = T.adopt(api.st, st0.r?.v2);
      while (api.st.pend.length) {
        const [op, x] = api.st.pend[0];
        const res = await S.call(op === 'learn' ? 'learn_v2_skill' : 'respec_v2_skills', op === 'learn' ? { p_skill: x } : {});
        if (res.ok || res.code === 'SKILL_KNOWN' || res.code === 'NOTHING_TO_RESET') { api.st.pend.shift(); if (res.r?.v2) api.st = T.adopt(api.st, res.r.v2); continue; }
        if (MISSING.has(res.code)) break;
        api.st.pend.shift(); // (refused by the rules: the server's word wins, the node is not hers)
        if (op === 'learn') { delete api.st.learnt[x]; toast(Object.fromEntries(LANGS.map((l) => [l, fmt(TX.toast.refused[l], { x: nameOf(x)[l] || nameOf(x).en, why: (TX.code[res.code] || {})[l] || res.code })]))); }
      }
      save(); refresh();
      return api.server;
    } finally { api.busy = false; }
  };

  // ---- the view ui.js reads (ui.skillView); the jobless and staff windows stay jobtreeui.js's
  const KSTATE = { learned: 'learned', ready: 'ready', tier: 'tier' }; // (every other lock reads 'level' to ui.js: a padlock)
  function view(d) {
    const c = ctx(), h = H(); if (!c.cls || !h) return null;
    // the wizard's oath: a changed one gives her points back; carry her old kit over once
    if (c.cls === 'wizard') { const o = T.seeOath(api.st, J()?.path); if (o.st !== api.st) { api.st = o.st; save(); if (o.reset.length) toast(TX.toast.oath, 4200); } c.major = T.majorOf(api.st, J()?.path); }
    if (!api.st.bf[c.cls]) { const r = T.carryOver(api.st, c, h.skills || []); api.st = r.st; save(); if (r.got.length) toast(Object.fromEntries(LANGS.map((l) => [l, fmt(TX.toast.carried[l], { n: r.got.length })])), 4200); }
    const st = api.st, major = c.major;
    const raw = (id) => T.nodeState(st, realId(id), c, priceOf);
    const sworn = c.cls === 'wizard' && !!major;
    const tabs = treeLayout(c.cls).filter((tb) => !sworn || !tb.group || tb.group === 'first' || tb.group === major).map((tb) => { // (sworn: only her calling)
      const ttl = tb.group === 'first' ? TIER_NAME.mage?.[1]?.[body()] : tierTitle(c.cls, tb.tier, tb.group || major);
      const av = T.avail(c, tb.tier), lf = T.left(st, c, tb.tier), vet = c.tier > tb.tier ? T.poolOf(c.cls).veteran : 0, nx = c.tier >= tb.tier ? T.nextPointLevel(c.cls, tb.tier, c.level) : null;
      const blurb = c.tier < tb.tier ? fmtL(TX.blurbLocked, (l) => ({ r: ROMAN[tb.tier], title: ttl?.[l] ?? ttl?.en ?? '' }))
        : fmtL(TX.blurb, (l) => ({ r: ROMAN[tb.tier], left: lf, avail: av, vet: vet ? fmt(TX.blurbVet[l], { n: vet }) : '', next: nx ? fmt(TX.blurbNext[l], { n: nx }) : '' }));
      return { id: tb.id, tier: tb.tier, name: fmtL(TX.tabName, (l) => ({ r: ROMAN[tb.tier], title: ttl?.[l] ?? ttl?.en ?? '' })), color: TIER_COLOR[tb.tier], icon: tb.group === 'support' ? 'heart' : tb.group === 'damage' ? 'flame' : CLS_ICON[c.cls] || 'star',
        blurb, group: tb.group, cols: tb.cols, depthRows: tb.depthRows, nodes: tb.nodes.map((n) => ({ ...n, branch: tb.id, req: [...n.req] })) };
    });
    const all = tabs.flatMap((b) => b.nodes.map((n) => ({ ...n, group: b.group }))), node = (id) => all.find((n) => n.id === id) || null;
    const castable = (id) => !!h.skills?.includes(id) && d.skills.some((s) => s.id === id && s.learned);
    const extra = all.map((n) => {
      const r = skill(n.real), k = T.kindOf(r), leg = r.legacy_ids[0];
      return { id: n.id, name: nameOf(n.id, n.group === 'support' ? 'support' : n.group === 'damage' ? 'damage' : major), icon: leg ? legacyIcon(leg) : glyphIcon(k), learned: castable(n.real), unlocked: false, soon: false, note: null, slot: -1, color: KIND_LOOK[k],
        sv2: true, ult: r.slot === 'ult', ultTier: r.slot === 'ult' ? r.job_tier : 0, mana: r.resource_cost?.mana_at_unlock ? Math.max(1, Math.round(r.resource_cost.mana_at_unlock * MANA_MUL)) : null, cd: r.cooldown?.seconds || 0, desc: nodeDesc(r) };
    });
    const stateOf = (id) => KSTATE[raw(id)] || 'level';
    const stateText = (id) => {
      const s = raw(id), r = skill(realId(id)), n = T.nodeOf(r.skill_id);
      if (s === 'learned') return t(r.slot === 'core' ? (st.learnt[r.skill_id] === 'l' && api.server !== 'yes' ? TX.state.learnedLocal : TX.state.learned) : TX.state.given);
      if (s === 'ready') return fmt(t(TX.state.ready), { n: n.cost });
      if (s === 'tier') return fmt(t(TX.state.tier), { n: r.job_tier, title: t(tierTitle(c.cls, r.job_tier, r.path || major)) });
      if (s === 'level') return fmt(t(TX.state.level), { n: r.unlock_level });
      if (s === 'prereq') return fmt(t(TX.state.prereq), { x: n.pre.filter((p) => !st.learnt[p]).map((p) => t(nameOf(p))).join(', ') });
      if (s === 'points') return fmt(t(TX.state.points), { n: n.cost, left: T.left(st, c, r.job_tier), r: ROMAN[r.job_tier] });
      if (s === 'drachma') return fmt(t(TX.state.drachma), { n: T.nodePrice(r.skill_id, priceOf) });
      if (s === 'quest') return fmt(t(TX.state.quest), { n: r.job_tier });
      if (s === 'trial') return fmt(t(TX.state.trial), { n: r.job_tier });
      if (s === 'path') return major ? t(TX.state.path) : fmt(t(TX.state.pathAhead), { p: t(TX.pathName[r.path || (String(id).endsWith(ALIAS) ? 'support' : 'damage')]) });
      return '';
    };
    const chip = (ok, txt) => `<span class="rq${ok ? ' ok' : ''}"><span dir="auto">${esc(txt)}</span></span>`;
    const reqHtml = (id) => {
      const r = skill(realId(id)), n = T.nodeOf(r.skill_id); if (!r) return '';
      const ch = [chip(c.tier >= r.job_tier, fmt(t(TX.rqTier), { n: r.job_tier, title: t(tierTitle(c.cls, r.job_tier, r.path || major)) })), chip(c.level >= r.unlock_level, fmt(t(TX.rqLevel), { n: r.unlock_level }))];
      for (const p of n.pre) ch.push(chip(!!st.learnt[p], t(nameOf(p))));
      if (n.buy) ch.push(chip(st.learnt[r.skill_id] || T.left(st, c, r.job_tier) >= n.cost, fmt(t(TX.rqPts), { n: n.cost })));
      if (c.cls === 'wizard') ch.push(chip(true, r.path ? fmt(t(TX.rqPath), { p: t(TX.pathName[r.path]) }) : t(TX.rqShared)));
      const kids = T.opens(r.skill_id);
      return `<div class="sreq jreq sv2req"><span>${esc(t(TX.needs))}:</span>${ch.join('')}</div><p class="sv2kind" style="--kc:${KIND_LOOK[T.kindOf(r)]}"><i></i><span>${esc(t(TX.cat[r.category] || TX.kind[T.kindOf(r)]))}</span></p>${kids.length ? `<p class="jafter">${esc(t(TX.opens))}: ${esc(kids.map((x) => t(nameOf(x))).join(', '))}</p>` : ''}`;
    };
    const whereHtml = (id) => {
      const real = realId(id), r = skill(real), n = T.nodeOf(real), s = raw(id); queueMicrotask(previewStart);
      let act = '';
      if (n.buy && s !== 'learned') {
        const price = T.nodePrice(real, priceOf), lab = price ? fmt(t(TX.learnBoth), { n: n.cost, d: price }) : fmt(t(TX.learn), { n: n.cost });
        act = `<button type="button" class="sv2learn" data-sv2a="learn" data-id="${esc(real)}"${s === 'ready' ? '' : ' disabled aria-disabled="true"'}>${esc(lab)}</button>`;
      }
      const vm = String(id).endsWith(ALIAS) ? 'support' : major || 'damage', vari = r.slot === 'ult' && r.variants ? `<p class="note">${esc(fmt(t(TX.variant), { p: t(TX.pathName[vm]) }))}</p>` : '';
      return `${vari}<div class="sv2pv"><canvas width="480" height="240" data-sv2pv="${esc(real)}" aria-hidden="true"></canvas><span>${esc(t(TX.preview))}</span></div>${act}`;
    };
    for (const x of extra) { const i = d.skills.findIndex((s) => s.id === x.id); if (i >= 0 && d.skills[i].sv2) d.skills[i] = x; } // (a record of the last render: this one's)
    api.view = { tabs, c }; api.extra = extra;
    if (api.server === 'unknown' && !api.busy) setTimeout(() => api.sync(), 0); // (the first look: what the server holds)
    queueMicrotask(decorate);
    return {
      mode: 'tree', branches: tabs, node, extra, curRow: -1, sv2: true,
      state: stateOf, cls: (s) => (s === 'tier' ? 'level tier' : s), stateText, reqHtml, whereHtml,
      level: (id) => skill(realId(id))?.unlock_level || 1,
      lvText: (id) => fmt(t(TX.lv), { n: skill(realId(id))?.unlock_level || 1 }),
      groupName: (gid) => (c.cls === 'wizard' && !major && (gid === 'damage' || gid === 'support') ? fmt(t(TX.groupPreview), { x: t(TX.group[gid]) }) : t(TX.group[gid] || '')),
      rowLabel: (r, b) => (r >= b.depthRows ? t(TX.shared) : r === 0 ? t(TX.roots) : fmt(t(TX.step), { n: r + 1 })),
    };
  }
  const legacyIcon = (id) => { try { return iconFor(id); } catch { return null; } }; // (the old skill's painted tile: the node carries it on)

  // ---- after ui.js drew the window (a microtask queued by the view: ui.js's render is synchronous)
  function decorate() {
    const win = document.getElementById('skillwin'), V = api.view; if (!win || !V) return;
    if (!api.live) { win.classList.remove('sv2t'); win.querySelector('.sv2bar')?.remove(); return; }
    win.classList.add('sv2t');
    const st = api.st, c = V.c, sel = win.querySelector('.sktab[aria-selected="true"]')?.dataset.b, tab = V.tabs.find((x) => x.id === sel) || V.tabs[0];
    // first time this window shows the tree: her own tier's tab (her major path's group for the wizard)
    if (!api.seen.has(win)) {
      api.seen.add(win);
      const want = c.cls === 'wizard' ? (c.tier >= 2 && c.major ? `${c.major}${c.tier}` : 'w1') : `t${c.tier}`;
      if (sel !== want) { const b = win.querySelector(`.sktab[data-b="${want}"]`); if (b) { b.click(); return; } }
    }
    // the tabs' counts: learnt / all (core nodes she learnt, the move and ultimate she earned)
    for (const b of win.querySelectorAll('.sktab')) {
      const tb = V.tabs.find((x) => x.id === b.dataset.b), sm = b.querySelector('small'); if (!tb || !sm) continue;
      const ns = tb.nodes, n = ns.filter((x) => T.nodeState(st, x.real, c, priceOf) === 'learned').length; sm.textContent = `${n}/${ns.length}`;
    }
    // the nodes: category, cost, the exact lock
    const grid = win.querySelector('.tgrid');
    for (const el of grid?.querySelectorAll('.snode') || []) {
      const id = realId(el.dataset.id), r = skill(id); if (!r) continue;
      const n = T.nodeOf(id), s = T.nodeState(st, id, c, priceOf), k = T.kindOf(r);
      el.classList.add('sv2n', 'k-' + k, 'sv2-' + s); el.style.setProperty('--kc', KIND_LOOK[k]);
      if (n.buy && !el.querySelector('.sv2c')) el.insertAdjacentHTML('beforeend', `<span class="sv2c" dir="ltr" title="${esc(fmt(t(TX.rqPts), { n: n.cost }))}">${n.cost}</span>`);
      if (st.learnt[id] === 'l' && api.server !== 'yes') el.classList.add('sv2-local');
    }
    // the connectors (ui.js draws one path per drawn prerequisite, in node order): lit when both ends are hers, gold where
    // the next node is ready
    const paths = grid?.querySelectorAll('svg.tlines path') || [];
    if (tab) { let i = 0; for (const n of tab.nodes) for (const p of n.req) { if (!tab.nodes.some((x) => x.id === p)) continue; const el = paths[i++]; if (!el) continue; const on = !!st.learnt[p] && T.nodeState(st, n.real, c, priceOf) === 'learned'; el.classList.toggle('on', on); el.classList.toggle('sv2open', !on && !!st.learnt[p] && T.nodeState(st, n.real, c, priceOf) === 'ready'); } }
    bar(win, tab, c);
  }
  function bar(win, tab, c) {
    const tree = win.querySelector('.sktree'), grid = win.querySelector('.tgrid'); if (!tree || !grid) return;
    let el = tree.querySelector('.sv2bar'); if (!el) { el = document.createElement('div'); el.className = 'sv2bar'; tree.insertBefore(el, grid); }
    const I = T.respecInfo(api.st, c), sworn = !!T.MAJOR_OF_PATH[J()?.path];
    const legend = T.KINDS.map((k) => `<span class="sv2lg" style="--kc:${KIND_LOOK[k]}"><i></i>${esc(t(TX.kind[k]))}</span>`).join('');
    const pts = [1, 2, 3, 4, 5].filter((x) => x <= c.tier).map((x) => `<span class="sv2pt${tab?.tier === x ? ' on' : ''}" dir="ltr">${ROMAN[x]} <b>${T.left(api.st, c, x)}</b>/${T.avail(c, x)}</span>`).join('');
    const resetLab = !I.ids.length ? t(TX.bar.reset) : I.free ? t(TX.bar.resetFree) : fmt(t(TX.bar.resetFee), { n: I.fee });
    const major = c.cls !== 'wizard' ? '' : `<span class="sv2maj" role="group" aria-label="${esc(t(TX.bar.major))}"><b>${esc(t(TX.bar.major))}:</b>${sworn && c.major ? `<span class="sv2call" data-m="${c.major}">${esc(t(WIZ_CALLINGS[c.major].name))}</span><small>${esc(t(TX.bar.majorSworn))}</small>` : `<small>${esc(fmt(t(TX.bar.majorPick), { a: t(WIZ_CALLINGS.damage.short), b: t(WIZ_CALLINGS.support.short) }))}</small>`}</span>`;
    el.innerHTML = `<div class="sv2row"><span class="sv2pts">${pts}</span><button type="button" class="sv2reset" data-sv2a="respec"${I.ids.length ? '' : ' disabled'}>${esc(resetLab)}</button></div>
      ${major ? `<div class="sv2row">${major}</div>` : ''}<div class="sv2row sv2legend"><span class="sv2lgh">${esc(t(TX.bar.legend))}:</span>${legend}<small class="sv2sync">${esc(t(api.server === 'yes' ? TX.bar.synced : TX.bar.local))}</small></div>`;
  }
  // the preview: the job tour's reel act (jobtour.js drawAct), looping in the detail while it is shown
  let drawAct = null, pvRaf = 0, pvT0 = 0;
  function previewStart() {
    const cv = document.querySelector('#skillwin canvas[data-sv2pv]'); if (!cv) return;
    const r = skill(cv.dataset.sv2pv); if (!r) return;
    const go = () => {
      cancelAnimationFrame(pvRaf); pvT0 = performance.now();
      const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), cx = cv.getContext('2d'), kind = previewKind(r), col = KIND_LOOK[T.kindOf(r)];
      const frame = (now) => { if (!cv.isConnected) return; const u = reduce ? 0.62 : ((now - pvT0) / 2600) % 1; try { drawAct(cx, 480, 240, kind, u, col, r.game_job, r.legacy_ids[0] || r.skill_id); } catch { return; } if (!reduce) pvRaf = requestAnimationFrame(frame); };
      pvRaf = requestAnimationFrame(frame);
    };
    if (drawAct) go(); else import('../online/jobtour.js').then((m) => { drawAct = m.drawAct; go(); }).catch(() => {});
  }
  // the buttons (one delegated listener: ui.js rewrites the window's insides on every render)
  let sure = 0;
  const onClick = (e) => {
    const b = e.target.closest?.('#skillwin [data-sv2a]'); if (!b || b.disabled) return;
    e.preventDefault(); e.stopPropagation();
    const a = b.dataset.sv2a;
    if (a === 'learn') api.learn(b.dataset.id);
    else if (a === 'respec') {
      if (performance.now() - sure > 4000) { sure = performance.now(); b.textContent = t(TX.bar.resetSure); b.classList.add('sure'); sfx('ui'); return; }
      sure = 0; api.respec();
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('click', onClick, true);

  // ---- hooking ui.skillView (jobtreeui.js sets it when the jobs come up: before or after this runs)
  const wrap = (d) => {
    const c = ctx(), staff = isStaff();
    const v = c.cls && H() && !staff ? view(d) : null;
    api.live = !!v; if (!v) queueMicrotask(decorate);
    return v || (base ? base(d) : null);
  };
  const sigWrap = () => `${baseSig ? baseSig() : ''}|sv2:${api.ver}:${api.server}:${T.majorOf(api.st, J()?.path) || '-'}`;
  try {
    Object.defineProperty(ui, 'skillView', { configurable: true, get: () => (base ? wrap : null), set: (f) => { base = f; } });
    Object.defineProperty(ui, 'skillViewSig', { configurable: true, get: () => sigWrap, set: (f) => { baseSig = f; } });
  } catch { ui.skillView = wrap; ui.skillViewSig = sigWrap; }
  // the skill's profession tag in the window's detail: a v2 node is its job's ("Warrior · Job 2")
  const baseTag = ui.skillProfTag;
  try {
    let tagFn = baseTag;
    Object.defineProperty(ui, 'skillProfTag', { configurable: true, get: () => (id) => { const r = id && skill(realId(id)); return r ? fmt(t(TX.prof), { job: t(JOB_NAME[r.game_job]?.[body()]), n: r.job_tier }) : tagFn ? tagFn(id) : ''; }, set: (f) => { tagFn = f; } });
  } catch { /* (no tag: the detail just leaves it out) */ }
  // ui.js keeps the window's data fresh between renders (its poll) without the view's extra records, so a click between two
  // renders would find no record for a v2 node: the data the window reads carries them too
  const withExtras = (d) => { if (d?.skills && api.live && api.extra) for (const x of api.extra) if (!d.skills.some((s) => s.id === x.id)) d.skills.push(x); return d; };
  const open0 = ui.openSkills;
  if (typeof open0 === 'function') ui.openSkills = (opts = {}) => open0(typeof opts.data === 'function' ? { ...opts, data: () => withExtras(opts.data()) } : opts);
  function refresh() { api.ver++; if (ui.skillsOpen) ui.refreshSkills?.(); }
  api.refresh = refresh;
  api.uninstall = () => { document.removeEventListener('click', onClick, true); delete ui.skillView; delete ui.skillViewSig; ui.skillView = base; ui.skillViewSig = baseSig; };
  // the queue goes out when the window opens and every so often (a server updated while she plays)
  let acc = 0;
  g.updaters?.push({ fn: (dt) => { acc += dt; if (acc < 30) return; acc = 0; if (api.st.pend.length || api.server === 'unknown') api.sync(); } });
  addStyle();
  return api;
}

let styled = false;
function addStyle() {
  if (styled || typeof document === 'undefined') return; styled = true;
  const s = document.createElement('style'); s.id = 'sv2tree-css';
  s.textContent = `
#skillwin.sv2t .sv2bar { position: sticky; top: 0; z-index: 3; display: flex; flex-direction: column; gap: 4px; padding: 6px 10px 6px; background: color-mix(in srgb, var(--leather, #2e1d22) 92%, transparent); border-bottom: 3px solid var(--night, #1a0f17); direction: ltr; }
#skillwin.sv2t .sv2row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
#skillwin.sv2t .sv2pts { display: flex; flex-wrap: wrap; gap: 4px; }
#skillwin.sv2t .sv2pt { padding: 2px 6px; font: 700 12px/1.3 var(--font-num); color: #e2d4b8; background: rgba(20, 10, 16, .55); border: 2px solid var(--night, #1a0f17); }
#skillwin.sv2t .sv2pt b { color: #f6d67a; }
#skillwin.sv2t .sv2pt.on { border-color: #c9a24a; background: rgba(242, 207, 114, .2); }
#skillwin.sv2t .sv2bar button { min-height: 30px; padding: 2px 10px; font: 700 13px/1.2 var(--font-body); color: #f6e6c0; background: #4a2e22; border: 2px solid var(--night, #1a0f17); box-shadow: inset 0 0 0 1px rgba(226, 173, 72, .45); cursor: pointer; unicode-bidi: plaintext; }
#skillwin.sv2t .sv2bar button:hover:not(:disabled) { background: #5c3a28; }
#skillwin.sv2t .sv2bar button:disabled { opacity: .5; cursor: default; }
#skillwin.sv2t .sv2bar button:focus-visible { outline: 2px solid var(--teal, #4cc8b4); outline-offset: 2px; }
#skillwin.sv2t .sv2reset { margin-left: auto; }
#skillwin.sv2t .sv2reset.sure { background: #8a2a1a; }
#skillwin.sv2t .sv2maj { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font: 700 13px/1.2 var(--font-body); color: #f6d67a; }
#skillwin.sv2t .sv2maj b { unicode-bidi: plaintext; }
#skillwin.sv2t .sv2maj button[aria-pressed="true"] { background: #7a5a1c; box-shadow: inset 0 0 0 2px #f6d67a; }
#skillwin.sv2t .sv2maj small, #skillwin.sv2t .sv2sync { font: 500 12px/1.25 var(--font-body); color: #cdbb98; unicode-bidi: plaintext; }
#skillwin.sv2t .sv2sync { margin-left: auto; }
#skillwin.sv2t .sv2legend { font: 600 12px/1.2 var(--font-body); color: #e2d4b8; }
#skillwin.sv2t .sv2lgh { unicode-bidi: plaintext; }
#skillwin.sv2t .sv2lg { display: inline-flex; align-items: center; gap: 4px; unicode-bidi: plaintext; }
#skillwin.sv2t .sv2lg i, #skillwin .sv2kind i { width: 10px; height: 10px; background: var(--kc); border: 2px solid var(--night, #1a0f17); }
#skillwin.sv2t .snode.sv2n .sic::after { content: ""; position: absolute; left: 3px; right: 3px; bottom: 3px; height: 4px; background: var(--kc); box-shadow: 0 -1px 0 #110a12; pointer-events: none; }
#skillwin.sv2t .snode.sv2n .sv2c { position: absolute; top: -8px; right: 6px; min-width: 18px; padding: 1px 3px; text-align: center; font: 700 11px/1.2 var(--font-num); color: #1a0f17; background: var(--kc); border: 2px solid var(--night, #1a0f17); }
#skillwin.sv2t .snode.sv2n.sv2-learned .sv2c { background: #8ee08a; }
#skillwin.sv2t .snode.sv2-prereq .snm, #skillwin.sv2t .snode.sv2-points .snm, #skillwin.sv2t .snode.sv2-quest .snm, #skillwin.sv2t .snode.sv2-trial .snm { color: var(--ink-3); }
#skillwin.sv2t .snode.sv2-points .sic .tic { filter: grayscale(.6) brightness(.7); }
#skillwin.sv2t .snode.sv2-local .sic { outline: 2px dashed rgba(246, 214, 122, .7); outline-offset: 2px; }
#skillwin.sv2t .tlines path.sv2open { stroke: #f6d67a; stroke-dasharray: 6 5; opacity: .9; }
#skillwin.sv2t .snode.sv2-path { filter: saturate(.35); opacity: .62; }
#skillwin.sv2t .sv2call { font-weight: 600; color: #f6d67a; margin-inline: .4em; }
#skillwin.sv2t .jtrow span { unicode-bidi: plaintext; }
#skillwin .sv2kind { display: flex; align-items: center; gap: 6px; margin: 4px 0 0; font: 700 13px/1.2 var(--font-body); color: var(--kc); }
#skillwin .sv2kind span { unicode-bidi: plaintext; }
#skillwin .sv2pv { position: relative; margin: 8px 0 6px; }
#skillwin .sv2pv canvas { display: block; width: 100%; height: auto; aspect-ratio: 2 / 1; image-rendering: pixelated; border: 3px solid var(--night, #1a0f17); box-shadow: inset 0 0 0 2px rgba(226, 173, 72, .45); background: #1a1226; }
#skillwin .sv2pv span { position: absolute; top: 6px; left: 8px; padding: 1px 6px; font: 700 11px/1.3 var(--font-body); color: #f6e6c0; background: rgba(20, 10, 16, .7); unicode-bidi: plaintext; }
#skillwin .sv2learn { display: block; width: 100%; min-height: 40px; margin: 6px 0 4px; font: 700 16px/1.2 var(--font-body); color: #1a0f17; background: #f2cf72; border: 3px solid var(--night, #1a0f17); box-shadow: inset 0 -3px 0 #b8892c, inset 0 2px 0 #fff2c4; cursor: pointer; unicode-bidi: plaintext; }
#skillwin .sv2learn:hover:not(:disabled) { background: #f6dc8a; }
#skillwin .sv2learn:disabled { color: #6a5a48; background: #8a7a62; box-shadow: none; cursor: default; }
#skillwin .sv2learn:focus-visible { outline: 3px solid var(--teal, #4cc8b4); outline-offset: 2px; }
`;
  document.head.appendChild(s);
}
