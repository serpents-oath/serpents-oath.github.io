// BETA ONLINE ONLY: the skills window (K) built around the jobs (Roy 31.10: "before choosing a job there should be no skill
// tree, only the skill you start with; after choosing a job you see all the skills of every tier of that job, by categories;
// the Path of Ascent does not belong here; after a Switch Main the tree is the job you switched to").
//   * no job yet      no tree: the skills she truly holds (Dash, the tutorial's 'charge') and a line: choose a job first
//   * a job           every skill of the job's line (JOB_SKILLS: tiers 1-5, the mage's two paths), in the job's own
//                     categories (its schools); a category is a grid with one row per tier (the tier's title on the row),
//                     each node with its tier, level and state: learnt / ready (she may learn it now) / level / tier / path
//                     (the mage's other path) / soon (its lesson is a later phase's); the learn / bind / double-click flow
//                     is the window's own (ui.js), unchanged
//   * Switch Main     the tree follows the ACTIVE job (g.jobs.active): switch to the second job and its tree shows; switch
//                     back and the main's is back (each job's learnt skills ride its own kit, jobs.js putKit)
//   * shared skills   a skill that is no job's (Dash, a mount's call) and that she knows: a small "Common" tab, so it can
//                     still be bound
// The data here is pure (node imports it for the tests and for the staff tools); installJobTree hooks the window (ui.js
// ui.skillView, read only when it is set: the campaign never sets it, so its four trees and the Path of Ascent are untouched).
import { JOB_SKILLS } from './jobskills.js';
import { SOURCE } from './skillecon.js';

const L = (he, en, es) => ({ he, en, es: es ?? en });
export const TIER_TOP = 5;
export const JOB_IDS_TREE = ['warrior', 'archer', 'rogue', 'mage'];

// ------------------------------------------------------------------------------------------- each job's categories
// group: a label over a run of tabs (the mage's two paths). Every skill of JOB_SKILLS sits in exactly one category of its own
// job (validateJobTree); a skill added later and not listed lands in the job's `fallback` category, never lost.
const C = (id, name, color, icon, blurb, ids, o = {}) => ({ id, name, color, icon, blurb, ids, ...o });
export const JOB_CATS = {
  warrior: [
    C('war_blade', L('חנית ולהב', 'Spear & Blade', 'Lanza y hoja'), '#e8a050', 'sword', L('מכות ישירות: דקירות, חיתוכים ומכות גמר.', 'Direct blows: thrusts, cuts and finishers.', 'Golpes directos: estocadas, cortes y remates.'),
      ['pierce', 'crescent', 'impale', 'skill_007', 'titanedge', 'athena', 'skill_015', 'skill_088', 'skill_038', 'skill_061', 'skill_067', 'skill_055', 'skill_049', 'war_heracles_club']),
    C('war_heavy', L('מרעידי אדמה', 'Earthshakers', 'Sacudetierras'), '#ff7a4a', 'bolt', L('נשק דו־ידני: מכות רחבות שמפילות קבוצות.', 'Two-handed weapons: wide blows that fell whole groups.', 'Armas a dos manos: golpes amplios que derriban grupos.'),
      ['bluearc', 'quake', 'cleave', 'earthsplit', 'skill_085', 'harvest', 'colossus', 'skill_043', 'skill_091', 'war_hydra_cleave']),
    C('war_charge', L('הסתערות', 'Charge & Leap', 'Carga y salto'), '#7fd8ff', 'chevrons', L('קפיצות והסתערויות: להגיע ראשון לקרב.', 'Leaps and charges: be first into the fight.', 'Saltos y cargas: llega el primero al combate.'),
      ['leap', 'war_ajax_rush', 'myrmidons', 'skill_032', 'skill_014', 'skill_066']),
    C('war_guard', L('מגן ופיקוד', 'Shield & Command', 'Escudo y mando'), '#8ee08a', 'shield', L('מגן, התגרות וקריאות קרב שמחזקות את הפארטי.', 'Shield, taunts and war cries that strengthen the party.', 'Escudo, provocaciones y gritos que fortalecen al grupo.'),
      ['war_shield_bash', 'stoneskin', 'war_challenge', 'riposte', 'phalanx', 'warcry', 'skill_028', 'war_marathon_spirits', 'skill_081', 'skill_036', 'skill_053', 'war_ares_banner', 'war_twelve_labours', 'war_nemean_hide', 'war_heroes_rally'], { fallback: true }),
  ],
  // Roy 31.10: every archer skill is an arrow, even the magical ones (archer.js gives each its arrows)
  archer: [
    C('arc_marks', L('צליפה', 'Marksman', 'Tirador'), '#e8c070', 'target', L('חץ אחד מדויק: חודר, נטען, מכה כבדה ביעד אחד.', 'One true arrow: piercing, charged, a heavy blow on one foe.', 'Una flecha certera: perforante, cargada, un golpe fuerte a un enemigo.'),
      ['arc_double_shot', 'arc_piercing_arrow', 'arc_power_shot', 'skill_020', 'skill_035', 'skill_013', 'skill_044', 'arc_orions_hunt', 'skill_084', 'arc_sirius_strike', 'skill_083', 'skill_072']),
    C('arc_volley', L('מטחים', 'Volleys', 'Andanadas'), '#ff9a4a', 'bolt', L('הרבה חצים: גשם חצים, חצים מתפצלים, מטחים של אש, ברק וכוכבים.', 'Many arrows: arrow rain, splitting arrows, volleys of fire, lightning and stars.', 'Muchas flechas: lluvia de flechas, flechas divididas, andanadas de fuego, rayo y estrellas.'),
      ['arc_scatter_shot', 'arc_ember_arrows', 'spearrain', 'chain', 'arc_pinning_volley', 'arc_moonvolley', 'skill_018', 'skill_054', 'storm', 'skill_089', 'arc_sun_volley', 'arc_plague_arrows', 'arc_pleiades', 'skill_068', 'arc_twins_hunt']),
    C('arc_hunt', L('אומנות הציד', "Hunter's Craft", 'Arte del cazador'), '#8ee08a', 'eye', L('חצי סימון, מלכודות ורשתות, וברכות של ציידת.', "Marking arrows, traps and nets, and a huntress's blessings.", 'Flechas de marca, trampas y redes, y bendiciones de cazadora.'),
      ['arc_hunters_mark', 'arc_snare_arrow', 'arc_caltrops', 'skill_006', 'arc_eagle_eye', 'arc_golden_net', 'skill_080', 'arc_artemis_hound', 'arc_laurel_wreath', 'arc_star_mark'], { fallback: true }),
    C('arc_wind', L('רוח ומעוף', 'Wind & Flight', 'Viento y vuelo'), '#7fd8ff', 'chevrons', L('קפיצות ודילוגים, תמיד עם חצים באוויר.', 'Leaps and vaults, always with arrows in the air.', 'Saltos y piruetas, siempre con flechas en el aire.'),
      ['zephyr', 'arc_backstep_shot', 'arc_hind_tether', 'skill_011', 'skill_023', 'skill_039', 'skill_062', 'skill_056']),
  ],
  rogue: [
    C('rog_blades', L('פגיונות', 'Blades', 'Dagas'), '#e8a050', 'sword', L('דקירות מהירות, מכות בגב ומכות גמר.', 'Quick stabs, blows in the back and finishers.', 'Puñaladas rápidas, golpes por la espalda y remates.'),
      ['fangs', 'rog_backstab', 'flurry', 'rog_hamstring', 'thousand', 'skill_042', 'rog_erebus_strike', 'rog_caduceus_cut', 'rog_storm_of_blades', 'rog_coup_de_grace']),
    C('rog_poison', L('רעלים', 'Poisons', 'Venenos'), '#8fe05a', 'drop', L('ארס, מחטים וגנים ארסיים: נזק שממשיך לבעור.', 'Venom, needles and poison gardens: damage that keeps burning.', 'Veneno, agujas y jardines venenosos: daño que sigue ardiendo.'),
      ['venom', 'skill_004', 'skill_024', 'hydra', 'skill_047', 'skill_092', 'skill_064', 'skill_078', 'skill_082', 'rog_lethe_poison']),
    C('rog_shadow', L('צללים', 'Shadows', 'Sombras'), '#b08aff', 'chevrons', L('צעדי צל, כפילים והיעלמויות.', 'Shadow steps, doubles and vanishing.', 'Pasos de sombra, dobles y desapariciones.'),
      ['dash', 'skill_005', 'blink', 'rog_echidna_slide', 'shuttle', 'veil', 'skill_010', 'skill_079', 'rog_night_of_nyx', 'skill_022', 'rog_night_cloak', 'skill_046', 'skill_057', 'rog_talaria_dash', 'rog_shadows_of_hermes']),
    C('rog_tricks', L('תחבולות', 'Tricks', 'Trucos'), '#ffd24a', 'star', L('ערפל, גניבה, חותמות ותחבולות של הרמס.', "Fog, theft, seals and Hermes' tricks.", 'Niebla, robo, sellos y trucos de Hermes.'),
      ['fog', 'rog_cutpurse', 'rog_hermes_heist', 'skill_034', 'skill_027', 'skill_058', 'rog_smoke_screen', 'skill_095', 'skill_045', 'rog_theft_from_gods'], { fallback: true }),
  ],
  // the mage: shared foundations, then Hecate's attack schools and Asclepius' support tree (a whole tree of its own: heals,
  // blessings and wards, and the light that strikes). A tier-1 spell of both paths opens its school's tree.
  mage: [
    C('mag_core', L('יסודות', 'Foundations', 'Fundamentos'), '#9fd8ff', 'star', L('לשני השבילים: הגנה, מאנה, תנועה וזמן.', 'For both paths: wards, mana, movement and time.', 'Para ambas sendas: protecciones, maná, movimiento y tiempo.'),
      ['mag_blink', 'mag_mana_ward', 'mag_dispel', 'mag_iris_bridge', 'mag_mana_font', 'kronos', 'skill_051', 'skill_048', 'skill_071', 'skill_069'], { fallback: true }),
    C('mag_fire', L('אש', 'Fire', 'Fuego'), '#ff6a2a', 'flame', L('כדורי אש, מטאורים ועמודי להבה.', 'Fireballs, meteors and pillars of flame.', 'Bolas de fuego, meteoros y columnas de llamas.'),
      ['skill_002', 'fireball', 'skill_073', 'meteor', 'chimaera', 'skill_086', 'skill_019', 'skill_041', 'skill_052', 'mag_hecate_torches', 'mag_primordial_flame'], { group: 'hecate' }),
    C('mag_ice', L('קרח', 'Ice', 'Hielo'), '#7fd0ff', 'snow', L('סופות שלג, כלא קרח וקיפאון מוחלט.', 'Blizzards, prisons of ice and absolute cold.', 'Ventiscas, prisiones de hielo y frío absoluto.'),
      ['skill_008', 'blizzard', 'iceprison', 'skill_029', 'skill_087', 'skill_074', 'skill_040', 'mag_absolute_zero'], { group: 'hecate' }),
    C('mag_storm', L('ברק', 'Lightning', 'Rayo'), '#ffe24a', 'bolt', L('ברקים, כלובי סערה ומשפט זאוס.', "Lightning, storm cages and Zeus' judgment.", 'Rayos, jaulas de tormenta y el juicio de Zeus.'),
      ['mag_static_bolt', 'thunder', 'skill_031', 'mag_zeus_judgment', 'skill_093'], { group: 'hecate' }),
    C('mag_arcane', L('קסם וכאוס', 'Arcane & Chaos', 'Arcano y caos'), '#c08aff', 'eye', L('הכישורים הבסיסיים, כוח הכבידה, הריק והכאוס.', 'The basic spells, gravity, the void and chaos.', 'Los hechizos básicos, la gravedad, el vacío y el caos.'),
      ['mag_hecate_spark', 'mag_twin_bolt', 'skill_026', 'mag_triad_bolt', 'skill_033', 'skill_060', 'mag_elemental_overload', 'mag_moonfire_bolt', 'mag_three_faces', 'skill_076', 'skill_070', 'mag_chaos_shard', 'mag_chaos_rift', 'mag_elemental_convergence', 'mag_spell_echo'], { group: 'hecate' }),
    C('heal_mend', L('ריפוי', 'Healing', 'Curación'), '#8affa0', 'heart', L('ריפוי לאחד, לכולם ולאורך זמן, ניקוי והקמה מהמתים.', 'Heals for one, for all and over time, cleansing and raising the fallen.', 'Curas para uno, para todos y en el tiempo, limpieza y resurrección.'),
      ['heal', 'heal_asclepius_touch', 'phoenix', 'heal_staff_of_asclepius', 'skill_016', 'skill_017', 'heal_healing_spring', 'heal_paean', 'heal_breath_of_asclepius', 'heal_panacea', 'heal_elysian_fields'], { group: 'asclepius' }),
    C('heal_bless', L('ברכות והגנות', 'Blessings & Wards', 'Bendiciones y guardas'), '#ffd24a', 'shield', L('חיזוקים לפארטי: נזק, הגנה, מהירות וזמני טעינה; מגינים שבולעים נזק.', 'Party blessings: damage, defence, speed and cooldowns; shields that swallow damage.', 'Bendiciones de grupo: daño, defensa, velocidad y recargas; escudos que absorben daño.'),
      ['heal_aegis', 'prophecy', 'hera', 'sunshield', 'heal_winged_sandals', 'skill_077', 'heal_apollos_sunrise', 'skill_065', 'heal_song_of_muse', 'heal_gift_of_hebe', 'heal_eternal_aegis'], { group: 'asclepius' }),
    C('heal_light', L('אור', 'Radiance', 'Resplandor'), '#fff2a0', 'sun', L('האור שמכה: כל פגיעה מרפאה את בעלי הברית.', 'The light that strikes: every hit heals your allies.', 'La luz que golpea: cada impacto cura a tus aliados.'),
      ['heal_serpent_dart', 'heal_sun_dart', 'heal_holy_lance', 'heal_dawn_ray', 'heal_laurel_dart', 'heal_helios_chariot', 'skill_063', 'heal_elysian_dart', 'heal_light_of_judgment', 'heal_solar_flare', 'skill_094'], { group: 'asclepius' }),
  ],
};
export const GROUP_NAME = {
  hecate: L('שביל הקטה · התקפה', "Hecate's path · attack", 'Senda de Hécate · ataque'),
  asclepius: L('שביל אסקלפיוס · תמיכה', "Asclepius' path · support", 'Senda de Asclepio · apoyo'),
};
export const PATH_NAME = { hecate: L('הקטה', 'Hecate', 'Hécate'), asclepius: L('אסקלפיוס', 'Asclepius', 'Asclepio') };
// the skills the window shows a character with no job (Roy: "only the skill you get at the start"): the tutorial's Dash
export const STARTER = ['charge'];

// ------------------------------------------------------------------------------------------- pure lookups
// every skill of one job's line (all tiers, both mage paths), and of all jobs: the staff's /skill command lists these
export const jobLineSkills = (job) => Object.keys(JOB_SKILLS).filter((id) => JOB_SKILLS[id].job === job);
export function allJobSkills() { return JOB_IDS_TREE.flatMap((j) => jobLineSkills(j)); }
// the category of a job skill (falling back as the module header says)
export function categoryOf(id) {
  const ov = JOB_SKILLS[id]; if (!ov) return null;
  const cats = JOB_CATS[ov.job] || []; return cats.find((c) => c.ids.includes(id)) || cats.find((c) => c.fallback) || null;
}
// the job tree's layout: per category, nodes { id, col, row (= tier - 1), req [the node above it], tier, lvl, path, ult }
const LAYOUT = {};
export function jobTree(job) {
  if (LAYOUT[job]) return LAYOUT[job];
  const cats = (JOB_CATS[job] || []).map((c) => ({ ...c, ids: [...c.ids] }));
  for (const id of jobLineSkills(job)) { const c = categoryOf(id); const mine = c && cats.find((x) => x.id === c.id); if (mine && !mine.ids.includes(id)) mine.ids.push(id); }
  const branches = cats.map((c) => {
    const byTier = {};
    for (const id of c.ids) { const ov = JOB_SKILLS[id]; if (!ov || ov.job !== job) continue; (byTier[ov.tier] ||= []).push(id); }
    const nodes = [];
    for (let t = 1; t <= TIER_TOP; t++) {
      const row = (byTier[t] || []).sort((a, b) => JOB_SKILLS[a].lvl - JOB_SKILLS[b].lvl || c.ids.indexOf(a) - c.ids.indexOf(b));
      row.forEach((id, i) => { const ov = JOB_SKILLS[id]; nodes.push({ id, branch: c.id, col: i, row: t - 1, tier: t, lvl: ov.lvl, path: ov.path || null, ult: !!ov.ult, basic: !!ov.basic, req: [] }); });
    }
    // the drawn path (a look, not a gate: what she may learn is her tier, level and path, skillecon.js learnProblem): each
    // node hangs from the nearest node of the tier row above it
    const cols = Math.max(1, ...nodes.map((n) => n.col + 1));
    const cx = (n) => (n.col + .5) * cols / Math.max(1, nodes.filter((m) => m.row === n.row).length);
    for (const n of nodes) {
      const up = nodes.filter((m) => m.row < n.row); if (!up.length) { n.start = true; continue; }
      const r = Math.max(...up.map((m) => m.row)), cand = up.filter((m) => m.row === r);
      const best = cand.sort((a, b) => Math.abs(cx(a) - cx(n)) - Math.abs(cx(b) - cx(n)))[0]; n.req = [best.id];
    }
    return { id: c.id, name: c.name, color: c.color, icon: c.icon, blurb: c.blurb, group: c.group || null, nodes, cols };
  });
  return (LAYOUT[job] = branches);
}
// STAFF (Roy 2.11: "the way a GM sees skills: by professions and then jobs, so I know exactly which skill belongs to whom"):
// every skill of every job, one section per profession (the four main jobs, JOB_IDS_TREE order), inside it one run per job
// (the tier: Job I Hoplite, Job II Myrmidon...). The mage from job 2 splits by path: Hecate's jobs, then Asclepius', then the
// spells of both paths (jobs 2-5, each node says its own tier). Each run's skills in the order of the job's categories, then
// level. Pure: jobtreeui.js draws it (staff only); the skills of no job are the window's own last group.
//   [{ job, runs: [{ key, tier, path ('hecate' | 'asclepius' | 'both' | null), ids }] }]
let STAFF_SECTIONS = null;
export function staffSections() {
  if (STAFF_SECTIONS) return STAFF_SECTIONS;
  const order = (job) => { const o = {}; jobTree(job).forEach((b, bi) => b.nodes.forEach((n, ni) => { o[n.id] = bi * 1000 + ni; })); return o; };
  STAFF_SECTIONS = JOB_IDS_TREE.map((job) => {
    const ids = jobLineSkills(job), o = order(job);
    const sort = (a) => a.sort((x, y) => JOB_SKILLS[x].tier - JOB_SKILLS[y].tier || JOB_SKILLS[x].lvl - JOB_SKILLS[y].lvl || (o[x] ?? 9e9) - (o[y] ?? 9e9));
    const runs = [];
    const run = (key, tier, path, pick) => { const r = sort(ids.filter(pick)); if (r.length) runs.push({ key, tier, path, ids: r }); };
    if (job !== 'mage') for (let t = 1; t <= TIER_TOP; t++) run(`${job}_${t}`, t, null, (id) => JOB_SKILLS[id].tier === t);
    else {
      run('mage_1', 1, null, (id) => JOB_SKILLS[id].tier === 1);
      for (const p of ['hecate', 'asclepius']) for (let t = 2; t <= TIER_TOP; t++) run(`mage_${p}_${t}`, t, p, (id) => JOB_SKILLS[id].tier === t && JOB_SKILLS[id].path === p);
      run('mage_both', null, 'both', (id) => JOB_SKILLS[id].tier >= 2 && !JOB_SKILLS[id].path);
    }
    return { job, runs };
  });
  return STAFF_SECTIONS;
}
// every job skill in exactly one category of its own job; returns the problems (empty: all good)
export function validateJobTree() {
  const bad = [], seen = {};
  for (const [job, cats] of Object.entries(JOB_CATS)) for (const c of cats) for (const id of c.ids) {
    const ov = JOB_SKILLS[id];
    if (!ov) bad.push(`${c.id}: ${id} is no job skill`); else if (ov.job !== job) bad.push(`${c.id}: ${id} is a ${ov.job}'s`);
    if (seen[id]) bad.push(`${id} in ${seen[id]} and ${c.id}`); seen[id] = c.id;
  }
  for (const id of Object.keys(JOB_SKILLS)) if (!seen[id]) bad.push(`${id} (${JOB_SKILLS[id].job}) in no category`);
  return bad;
}

// a node's state for a hero: { job, tier, path, level, has(id), lock(id) }
//   learned  she knows it and may use it      ready  she may learn it now (tier, path, level all hers)
//   path     the mage's other path            tier   a later advancement      level  her level is still low
//   soon     not in the game yet (its skill is a later phase's)
export function jobNodeState(id, o) {
  const ov = JOB_SKILLS[id]; if (!ov) return o.has(id) ? 'learned' : 'soon';
  if (!o.exists(id)) return 'soon';
  if (o.has(id) && ov.job === o.job && !(ov.tier > (o.tier || 1)) && !(ov.path && ov.path !== o.path)) return 'learned';
  if (ov.job !== o.job) return 'tier';
  if (ov.path && o.path && ov.path !== o.path) return 'path';
  if (ov.tier > (o.tier || 1) || (ov.path && !o.path)) return 'tier';
  if ((o.level || 1) < ov.lvl) return 'level';
  return 'ready';
}
// Roy r36: "write on every skill which profession it belongs to". A skill's profession is its JOB_SKILLS job (warrior, archer,
// rogue, mage), its job tier and the mage's path; a skill in no job's table is GENERAL (everyone's: Dash, a mount's call,
// Switch Main). skillProf(id): { job, tier, path } or null (general).
// Roy r37: "you can buy skills that aren't your profession's, but it shows a note that it's not your skill and asks if you
// still want to buy" (r36 had made them unbuyable). profBlockCode(id, o) says how she stands to it, or null:
//   null         a general skill; a skill of her profession (the tier, the path, the level are the shop's own notes); staff
//   'noJob'      a profession's skill and she has no profession yet: still refused (a profession first: Chiron, level 8; and
//                the first oath pays back the skills of the other professions, jobsbeta.js, which must not be a shop)
//   'otherProf'  another profession's skill: SOLD, after the shop's question (askOther); learnt, it is hers in every kit and
//                locked (grey, jobs.js skillLock 'job') until that profession is her active job (her second job, after a
//                Switch Main), where it is filed too (jobs.js fileSkill)
export const skillProf = (id) => { const ov = JOB_SKILLS[id]; return ov ? { job: ov.job, tier: ov.tier | 0 || 1, path: ov.path || null } : null; };
export function profBlockCode(id, { job = null, staff = false } = {}) {
  const ov = JOB_SKILLS[id]; if (!ov || staff) return null;
  if (!job) return 'noJob';
  return ov.job === job ? null : 'otherProf';
}
// may she buy it at all? (only 'noJob' refuses: another profession's skill asks first)
export const profRefuses = (code) => code === 'noJob';
export const PROF_TX = {
  general: L('כללי', 'General', 'General'),
  tier: L('דרגה {n}', 'Job {n}', 'Trabajo {n}'),
  otherProf: L('כישור של {p}: לא מהמקצוע שלך (אפשר לקנות בכל זאת)', "{p} skill: not of your profession (you can still buy it)", 'Habilidad de {p}: no es de tu profesión (puedes comprarla igualmente)'),
  noJob: L('כישור של {p}: קודם בוחרים מקצוע (כירון, רמה 8)', '{p} skill: choose your profession first (Chiron, level 8)', 'Habilidad de {p}: primero elige tu profesión (Quirón, nivel 8)'),
  // the shop's question before another profession's skill is bought (ui.js openShop: an in-game dialog)
  askTitle: L('כישור של מקצוע אחר', "Another profession's skill", 'Habilidad de otra profesión'),
  ask: L('{skill} הוא כישור של {p}, לא של המקצוע שלך ({mine}). אפשר להשתמש בו רק כש{p} הוא המקצוע הפעיל שלך (כמקצוע שני, אחרי החלפת מקצוע). לקנות בכל זאת?',
    '{skill} is a skill of the {p} profession, not of yours ({mine}). You can use it only while {p} is your active job (as your second job, after a Switch Main). Buy it anyway?',
    '{skill} es una habilidad de {p}, no de tu profesión ({mine}). Solo puedes usarla mientras {p} sea tu clase activa (como segunda clase, tras un Cambio de principal). ¿Comprarla de todos modos?'),
  askYes: L('לקנות בכל זאת', 'Buy anyway', 'Comprar igualmente'),
  askNo: L('ביטול', 'Cancel', 'Cancelar'),
};

// where a job skill is learnt (skillecon.js SOURCE): a short line for the window
export const SRC_TEXT = {
  oath: L('מתנת השבועה הראשונה של המקצוע', "The job's first oath gives it", 'Lo da el primer juramento de la clase'),
  hall: L('המאמן בהיכל המקצוע מוכר אותו', "The trainer in the job's hall sells it", 'Lo vende el entrenador de la sala de la clase'),
  gift: L('ניתן ביום הקידום לדרגה', 'Given on the day of the advancement', 'Se recibe el día del ascenso'),
  mobility: L('דרך הכרוז (משימה)', "The Herald's Road (a quest)", 'El Camino del Heraldo (misión)'),
  priest: L('כוהן בעיר {city} מלמד אותו', 'A priest in {city} teaches it', 'Lo enseña un sacerdote en {city}'),
  ult: L('אחרי ניסיון הכוח העליון, אצל המאסטר', "After the ultimate's trial, from the master", 'Tras la prueba del supremo, con el maestro'),
  arrow: L('משימת החצים של טאוקרוס', "Teucer's arrow quest", 'La misión de flechas de Teucro'),
  lesson: L('שיעור אצל המאסטר של המקצוע, ואז המאמן', "A lesson from the job's master, then the trainer", 'Una lección del maestro de la clase y luego el entrenador'),
};
export const TX = {
  noJob: L('בחרי מקצוע כדי לפתוח את עץ הכישורים שלו.', 'Choose a job to unlock its skill tree.', 'Elige una clase para desbloquear su árbol de habilidades.'),
  noJobWhere: L('כירון מחכה ברמה 8: אצלו בוחרים מקצוע (לוחם, קשת, נוכל או אשף).', 'Chiron waits at level 8: with him you choose a job (Warrior, Archer, Rogue or Mage).', 'Quirón te espera en el nivel 8: con él eliges clase (Guerrero, Arquero, Pícaro o Mago).'),
  starter: L('הכישורים שלך', 'Your skills', 'Tus habilidades'),
  starterNote: L('נלמד במדריך הפתיחה', 'Taught in the opening tutorial', 'Se aprende en el tutorial inicial'),
  common: L('משותף', 'Common', 'Común'),
  otherProf: L('מקצועות אחרים', 'Other professions', 'Otras profesiones'),
  otherProfBlurb: L('כישורים של מקצועות אחרים שקנית: נעולים עד שהמקצוע שלהם הוא המקצוע הפעיל שלך.', "Skills of other professions you bought: locked until their profession is your active job.", 'Habilidades de otras profesiones que compraste: bloqueadas hasta que su profesión sea tu clase activa.'),
  otherProfState: L('נלמד · כישור של {p}: עובד רק כש{p} הוא המקצוע הפעיל שלך', 'Learnt · a {p} skill: works only while {p} is your active job', 'Aprendida · habilidad de {p}: solo funciona mientras {p} sea tu clase activa'),
  commonBlurb: L('כישורים של כל מקצוע, שכבר למדת.', "Skills of no single job that you already know.", 'Habilidades de ninguna clase concreta que ya conoces.'),
  tierRow: L('דרגה {n}', 'Job {n}', 'Trabajo {n}'),
  tierShort: L('ד{n}', 'T{n}', 'T{n}'),
  lv: L('רמה', 'Lv', 'Nv'),
  state: {
    learned: L('נלמד', 'Learnt', 'Aprendida'), ready: L('אפשר ללמוד עכשיו', 'Ready to learn now', 'Lista para aprender'),
    level: L('נעול: נפתח ברמה {n}', 'Locked: opens at level {n}', 'Bloqueada: se abre en el nivel {n}'),
    tier: L('נעול: נפתח בדרגה {n} ({title})', 'Locked: opens at job {n} ({title})', 'Bloqueada: se abre en el trabajo {n} ({title})'),
    path: L('שייך לשביל של {p}: את בשביל האחר', "Belongs to {p}'s path: you walk the other", 'Pertenece a la senda de {p}: tú sigues la otra'),
    pathPick: L('נפתח בדרגה 2, בשביל של {p}', "Opens at job 2, on {p}'s path", 'Se abre en el trabajo 2, en la senda de {p}'),
    soon: L('בקרוב', 'Coming soon', 'Próximamente'),
  },
  staffNote: L('תצוגת צוות (GM/אדמין): כל הכישורים, לפי מקצוע ואז לפי דרגה.', 'Staff view (GM/admin): every skill, by profession and then by job.', 'Vista de staff (GM/admin): todas las habilidades, por profesión y luego por trabajo.'),
  general: L('כללי וצוות · בלי מקצוע', 'General & staff · no profession', 'General y staff · sin profesión'),
  generalBlurb: L('כישורים שאינם שייכים לאף מקצוע ולאף דרגה.', 'Skills that belong to no profession and no job.', 'Habilidades que no pertenecen a ninguna profesión ni trabajo.'),
  bothRun: L('דרגות 2–5 · {p}', 'Jobs 2–5 · {p}', 'Trabajos 2–5 · {p}'),
  needs: L('דרישות', 'Requires', 'Requisitos'),
  rqLevel: L('רמה {n}', 'Level {n}', 'Nivel {n}'),
  rqTier: L('דרגה {n}: {title}', 'Job {n}: {title}', 'Trabajo {n}: {title}'),
  rqPath: L('שביל {p}', "{p}'s path", 'Senda de {p}'),
  bothPaths: L('לשני השבילים', 'Both paths', 'Ambas sendas'),
  where: L('איפה לומדים', 'Where to learn it', 'Dónde se aprende'),
  after: L('בעץ: אחרי {x}', 'On the tree: after {x}', 'En el árbol: tras {x}'),
};
