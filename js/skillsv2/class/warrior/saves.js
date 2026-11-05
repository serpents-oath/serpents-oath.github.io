// SKILLS V2, package W: the warrior's saves (Documentation/skills-v2/MIGRATION.md 3). When the warrior goes live alone
// (?skillsv2=1&sv2cls=warrior), her old warrior skills carry on as their v2 successors (each record's legacy_ids):
//   * each learnt old id is joined by its successor (learnt through the runtime, so it is castable); the old id stays next to
//     it, so switching the class off gives the old kit back
//   * each bar slot (and the ultimate's) holding an old id gets the successor, in the same slot
//   * a Removed skill (inventory.csv verdict Remove: Banner of Ares) leaves its slot empty, with a toast. The points or the
//     drachmas it cost are the tree's to give back (package T: tree.js carryOver / respec), never this file's
// Writing: the save keeps master's shape. A bar slot or ultimate holding a v2 id with a legacy id is written as that legacy id
// (master's game, or this one with the class off, reads it as it always did), and the mapping above is made again on load.
// A learnt v2 id rides in `skills` (dropped by master's loader as unknown, MIGRATION.md 3 rule 2).
// PURE functions (mapSave, legacySave, successor) are what the tests check; applyHero does it live on her Hero.
export const REMOVED = ['war_ares_banner']; // (inventory.csv: the warrior's one Remove)
const isStr = (x) => typeof x === 'string';

// the v2 successor of an old warrior id (or null): cat = catalog.js (fromLegacy)
export function successor(id, cat) { if (!isStr(id)) return null; const r = cat.fromLegacy(id); return r && r.class === 'warrior' ? r.skill_id : null; }
// the legacy id a v2 warrior id is written as (its first legacy id), or itself
export function legacyOf(id, cat) { const r = isStr(id) ? cat.skill(id) : null; return r && r.class === 'warrior' && r.legacy_ids?.[0] ? r.legacy_ids[0] : id; }

const mapSlot = (s, cat) => (REMOVED.includes(s) ? null : successor(s, cat) || s);
const mapSkills = (list, cat) => [...new Set([...(list || []), ...(list || []).map((s) => successor(s, cat)).filter(Boolean)])];
// a hero save record (rpg.js toJSON, with jobs.js jobKit / loadouts) -> a copy on the v2 ids. `removed` lists what was dropped
export function mapSave(d, cat) {
  const o = JSON.parse(JSON.stringify(d || {})), removed = new Set();
  const note = (arr) => { for (const s of arr || []) if (REMOVED.includes(s)) removed.add(s); };
  note(o.slots); note([o.ult]);
  if (Array.isArray(o.skills)) o.skills = mapSkills(o.skills, cat);
  if (Array.isArray(o.slots)) o.slots = o.slots.map((s) => mapSlot(s, cat));
  if (isStr(o.ult)) o.ult = successor(o.ult, cat) || o.ult;
  const kit = o.jobKit?.warrior;
  if (kit) { note(kit.slots); if (Array.isArray(kit.skills)) kit.skills = mapSkills(kit.skills, cat); if (Array.isArray(kit.slots)) kit.slots = kit.slots.map((s) => mapSlot(s, cat)); if (isStr(kit.ult)) kit.ult = successor(kit.ult, cat) || kit.ult; }
  if (Array.isArray(o.loadouts)) o.loadouts = o.loadouts.map((L) => deepMap(L, (s) => mapSlot(s, cat)));
  return { save: o, removed: [...removed] };
}
// the reverse, for writing: slots and ultimates on v2 ids go back to their legacy ids (skills keep the v2 ids too)
export function legacySave(o, cat) {
  if (!o || typeof o !== 'object') return o;
  if (Array.isArray(o.slots)) o.slots = o.slots.map((s) => (isStr(s) ? legacyOf(s, cat) : s));
  if (isStr(o.ult)) o.ult = legacyOf(o.ult, cat);
  const kit = o.jobKit?.warrior; if (kit) { if (Array.isArray(kit.slots)) kit.slots = kit.slots.map((s) => (isStr(s) ? legacyOf(s, cat) : s)); if (isStr(kit.ult)) kit.ult = legacyOf(kit.ult, cat); }
  if (Array.isArray(o.loadouts)) o.loadouts = o.loadouts.map((L) => deepMap(L, (s) => legacyOf(s, cat)));
  return o;
}
function deepMap(x, fn) { if (isStr(x)) return fn(x); if (Array.isArray(x)) return x.map((y) => deepMap(y, fn)); if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) o[k] = k === 'job' ? v : deepMap(v, fn); return o; } return x; }

// live, on her Hero (once per Hero object): learn the successors, move the bar, wrap the save's writer
export function applyHero(g, R, cat, { toast } = {}) {
  const H = g.hero; if (!H || !R || !cat || H._sv2war) return null;
  H._sv2war = true;
  const got = [], removed = [];
  for (const id of [...(H.skills || [])]) { const v = successor(id, cat); if (v && !H.skills.includes(v) && R.learn(v)) got.push(v); }
  const learnt = g.flags?.sv2t?.learnt; // (the tree's own learnt nodes, package T: castable once the class is live)
  if (learnt) for (const id of Object.keys(learnt)) if (cat.skill(id)?.class === 'warrior' && !H.skills.includes(id) && R.learn(id)) got.push(id);
  if (Array.isArray(H.slots)) H.slots = H.slots.map((s, i) => { if (REMOVED.includes(s)) { removed.push(s); return null; } const v = successor(s, cat); return v && H.skills.includes(v) && (i !== 3) ? v : s; });
  const u = successor(H.ult, cat); if (u && H.skills.includes(u)) { if (H.setUlt) H.setUlt(u); else { H.ult = u; if (H.slots) H.slots[3] = u; } }
  const base = H.toJSON?.bind(H);
  if (base) H.toJSON = () => legacySave(base(), cat);
  if (removed.length) toast?.({ he: 'מיומנות שהוסרה פינתה את מקומה בסרגל', en: 'A removed skill left its place on the bar', es: 'Una habilidad retirada dejó libre su lugar en la barra' });
  return { got, removed };
}
