// Roy 05.12 (CAMPAIGN ONLY): DIVINE PATHS, the campaign's own skill system (spec: /mnt/project-files/serpents-oath/divine-paths-0512/,
// memory: Documentation/CAMPAIGN_SKILLS.md). "A completely new system: everything comes by choice (the draft cards) and by chapter
// rewards." 60 skills, ids CP-001..CP-060 in the campaign namespace: 1 starter (Charge), 20 chapter rewards (CP-002..021, one per
// completed chapter), 39 draft cards (19 gates, one pick of three before chapters 2-20). The online skill system never imports this.
// Pure data and helpers: no DOM, no three.js (tests/divine_paths.mjs imports it in node).
// Roy 05.12 (second note): "the skills you get after a chapter are the skills that chapter's boss uses" (REWARDS below: the boss and
// its signature move that now shows the reward skill; chapters 1-2 have no boss: their key encounter).
import { SKILLS_CP, SPEC_SHA } from './cpdata.js';
export { SKILLS_CP, SPEC_SHA };
const L = (he, en) => ({ he, en });

export const NS = 'campaign';
export const BY = new Map(SKILLS_CP.map((s) => [s.id, s]));
export const isCP = (id) => typeof id === 'string' && BY.has(id);
export const STARTER = 'CP-001'; // Charge (the mobility dash)
// Roy 06.12 ("the skill we get at the start, this DASH, should come a bit later"): Charge is not hers at the start (the plain roll is what the
// opening's roll puzzles need: the mirroring Faceless Hoplites of chapter 2, story.js c2). It is granted with the reward of CHARGE_CH, the
// last chapter whose story mechanics expect the roll, state.js grantReward
export const CHARGE_CH = 2;
export const BASE = ['fire', 'water', 'earth', 'wind', 'lightning'];
export const OVERLAY = ['light', 'dark'];
export const OVERLAY_CH = 15;
// Roy 06.12 (the first skill at the start, no temple): gate 1 is the start pick (a new game, at the end of the prologue's morning, before
// chapter 1: three base AOE cards of three elements, no mobility); gates 2..20 a pick before chapters 2..20 (offered when the chapter
// before it is done). 20 picks in all
export const START_GATE = 1;
export const GATES = Array.from({ length: 20 }, (_, i) => i + 1);
export const LAST_CH = 20;
export const DRAFT = SKILLS_CP.filter((s) => s.src === 'draft');
export const REWARD_OF = new Map(SKILLS_CP.filter((s) => s.src === 'reward').map((s) => [s.ch, s.id])); // chapter -> CP id
export const MAX_EXPOSE = 3, SOFT_EXPOSE = 2;
// a story reward's light/dark is an unaligned echo: it never locks the affinity and applies no overlay mark (spec 2.2)
export const isOverlayDraft = (s) => s.src === 'draft' && OVERLAY.includes(s.el);
export const isBaseDraft = (s) => s.src === 'draft' && BASE.includes(s.el);

export const EL_NAME = {
  neutral: L('נייטרלי', 'Neutral'), fire: L('אש', 'Fire'), water: L('מים', 'Water'), earth: L('אדמה', 'Earth'), wind: L('רוח', 'Wind'),
  lightning: L('ברק', 'Lightning'), light: L('אור', 'Light'), dark: L('חושך', 'Dark'),
};
// colour plus a symbol, so an element never reads by colour alone (spec 3: colour-blind players)
export const EL_LOOK = {
  neutral: { c: '#c8a46a', g: '◆' }, fire: { c: '#ff7a2a', g: '▲' }, water: { c: '#3ac8c8', g: '≈' }, earth: { c: '#a8925a', g: '■' },
  wind: { c: '#a8e8d8', g: '❯' }, lightning: { c: '#8a8aff', g: 'ϟ' }, light: { c: '#ffe9a0', g: '☀' }, dark: { c: '#9a5ad8', g: '☾' },
};
export const ROLE_NAME = {
  MOBILITY: L('תנועה', 'Mobility'), AOE: L('שטח', 'Area'), BOSS: L('מיקוד בוס', 'Boss focus'), BUFF: L('חיזוק', 'Buff'),
  UTILITY: L('שדה', 'Utility'), ULTIMATE: L('אולטימטיבי', 'Ultimate'),
};
export const MARK_OF = { fire: 'Scorch', water: 'Wet', earth: 'Fracture', wind: 'Exposed', lightning: 'Charged', light: 'Radiant', dark: 'Umbral' };
export const MARK_NAME = {
  Scorch: L('חריכה', 'Scorch'), Wet: L('רטיבות', 'Wet'), Fracture: L('סדק', 'Fracture'), Exposed: L('חשיפה', 'Exposed'),
  Charged: L('טעינה', 'Charged'), Radiant: L('זוהר', 'Radiant'), Umbral: L('צל', 'Umbral'),
};
// each chapter's reward and where it comes from in the game (story.js, campaign/chNN.js): the boss and the signature move that shows
// the reward skill in the fight (main.js g.onBossMove -> runtime.js bossEcho); chapters 1-2 have no boss: the key encounter
export const REWARDS = {
  1: { id: 'CP-002', foe: null, move: null, from: L('המתנה של כוהנת אתנה', "Athena's priestess's gift") },
  2: { id: 'CP-003', foe: null, move: null, from: L('השיעור של פילון בעמק הגיבורים', "Philon's lesson in the Valley of Heroes") },
  3: { id: 'CP-004', foe: 'kampe', move: 'sting', from: L('קאמפה, הסוהרת של טרטרוס', 'Kampe, Warden of Tartarus') },
  4: { id: 'CP-005', foe: 'isleEcho', move: 'echo', from: L('אכו, הקול שבמערה', 'Echo, the Voice in the Cave') },
  5: { id: 'CP-006', foe: 'c5_hound', move: 'recall', from: L('כלב הארד', 'The Bronze Hound') },
  6: { id: 'CP-007', foe: 'c6_warden', move: 'wall', from: L('שומר הגאות', 'The Tide Warden') },
  7: { id: 'CP-008', foe: 'c7_oracle', move: 'seal', from: L('אורקל המראה', 'The Mirror Oracle') },
  8: { id: 'CP-009', foe: 'c8_asterion', move: 'cut', from: L('אסטריון', 'Asterion') },
  9: { id: 'CP-010', foe: 'c9_charon', move: 'current', from: L('כארון', 'Charon') },
  10: { id: 'CP-011', foe: 'c10_cerberus', move: 'breath', from: L('קרברוס', 'Cerberus') },
  11: { id: 'CP-012', foe: 'c11_erinyes', move: 'verdict', from: L('האריניות', 'The Erinyes') },
  12: { id: 'CP-013', foe: 'c12_hades', move: 'rings', from: L('האדס', 'Hades') },
  13: { id: 'CP-014', foe: 'c13_deucalion', move: 'pressure', from: L('דאוקליון', 'Deucalion') },
  14: { id: 'CP-015', foe: 'c14_sentinel', move: 'counter', from: L('זקיף הארד של אתנה', "Athena's Bronze Sentinel") },
  15: { id: 'CP-016', foe: 'c15_hermes', move: 'relay', from: L('הרמס', 'Hermes') },
  16: { id: 'CP-017', foe: 'c16_colossus', move: 'channels', from: L('ענק הסדן', 'The Anvil Colossus') },
  17: { id: 'CP-018', foe: 'c17_hera', move: 'tether', from: L('הרה', 'Hera') },
  18: { id: 'CP-019', foe: 'c18_ares', move: 'banner', from: L('ארס', 'Ares') },
  19: { id: 'CP-020', foe: 'c19_eagle', move: 'talon', from: L('נשר השרשרת', 'The Chain Eagle') },
  20: { id: 'CP-021', foe: 'c20_zeus', move: 'heaven', from: L('זאוס', 'Zeus') },
};
export const BOSS_MOVE = new Map(Object.entries(REWARDS).filter(([, r]) => r.foe).map(([ch, r]) => [r.foe + ':' + r.move, { ch: +ch, id: r.id }]));
