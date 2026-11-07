// quest_prereqs (Roy 07.11: "all quests must be far clearer ... you cannot do a quest almost to the middle and then discover you
// must talk to CHIRON to see something there"). STATIC: no browser, no server. Reads every quest table the game builds (the
// side quests, the jobs' quests, the lessons, the island's, the Herald's Road) and asserts, for every quest and step:
//   1. the quest has a he and en title and offer; every step has a non-empty he and en text (a `return` step is made by the quest)
//   2. every place a quest or step names (giver, at, who.place) exists in the world, or is one a module adds at run time (the four halls, the giants, the island)
//   3. the one place that is hidden until Chiron tells of it (the Den of Autolycus) is named only by quests of its own master,
//      and no quest of another giver sends the player there (a step at a place she cannot see is a dead end)
//   4. a step with `from: 'prev'` has an earlier step with a place to ring; a hunt/collect/find/use/chest/visit step has a place
//      (at / uv / from), but for the few listed below on purpose
//   5. `after` names a quest that exists; a quest id is never used twice
//   6. the step texts Roy's report made clearer (where + what) keep saying where
//   node tests/quest_prereqs.mjs
const store = {};
globalThis.location = { search: '?mode=online&icons=old', href: 'http://x/' };
globalThis.window = globalThis;
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem() {} };
const el = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : k === 'classList' ? { add() {}, remove() {} } : el()), apply: () => el(), set: () => true });
globalThis.document = { documentElement: { dataset: {}, style: {}, classList: { add() {} } }, createElement: () => el(), body: el(), addEventListener() {}, getElementById: () => null, querySelector: () => null };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'en', userAgent: 'node' }, configurable: true });
globalThis.addEventListener = () => {};

const root = new URL('../js/', import.meta.url).href;
const imp = (f) => import(root + f);
const core = await imp('quests.js'), T = await imp('terrain.js');
const jq = await imp('online/jobquests.js'), wq = await imp('online/jobs/warrior_quests.js'), aq = await imp('online/jobs/archer_quests.js');
const mq = await imp('online/jobs/mage_quests.js'), rq = await imp('online/jobs/rogue_quests.js'), mob = await imp('online/jobs/mobility_quest.js');
const les = await imp('online/jobs/lessons_all.js'), si = await imp('online/startisle/content.js');
rq.addRogueQuests?.();

let pass = 0, fail = 0, pend = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; if (!cond) console.log(`FAIL  ${name}${info ? '  ' + info : ''}`); };
const PEND = (name) => { pend++; console.log(`PEND  ${name}`); };

const all = new Map(); let dup = [];
const add = (src, list) => { for (const q of list || []) { if (all.has(q.id)) dup.push(q.id); else all.set(q.id, { q, src }); } };
add('core', core.QUESTS); add('jobs', jq.JQ); add('warrior', wq.WQ); add('archer', aq.AQ); add('mage', mq.MQ); add('rogue', rq.QUESTS);
add('herald', [mob.HQ]); add('lessons', les.LESSON_QUESTS); add('isle', si.islandQuests());
const jqIds = new Set(jq.JQ.map((q) => q.id)); // (rogue_quests pushes its own into JQ: not a duplicate)
dup = dup.filter((id) => !jqIds.has(id));
ok('quest tables loaded (200+ quests)', all.size >= 200, 'n=' + all.size);
ok('no quest id is used twice', !dup.length, dup.join(','));

const HALLS = new Set(Object.values(jq.HALL_OF)); // marathon grove den hecate: added by jobplaces.js when online
const HIDDEN = { den: 'Chiron (jobplaces.js showDen)' }; // places that are not on the map until something is told
const RUNTIME = new Set(['giants' /* giants.js */, 'prote' /* the start island: startisle/index.js place() */]); // (added when the world is made, not in terrain.js)
const has = (p) => !!T.PLACES[p] || HALLS.has(p) || RUNTIME.has(p);
const hasText = (x) => !!x && typeof x.he === 'string' && x.he.trim() && typeof x.en === 'string' && x.en.trim();
// where a quest lets a hunt / collect / use / chest / find / visit step have no place of its own, on purpose
const NO_PLACE_OK = new Set(['q_amazons2#0' /* "monsters at night, anywhere" */, 'q_arrows_hydra#0' /* venom sacs drop from any creature of level 130+; the text names the lands */]);
// quests of the Den's own master may name the den; q_job_rog_1's sneak is being fixed in branch fix41 (start marker + the den known when the quest begins)
const DEN_PENDING = new Set(['q_job_rog_1#3']);

for (const { q, src } of all.values()) {
  const id = q.id;
  ok(`${id}: he/en title`, hasText(q.title));
  ok(`${id}: he/en offer`, hasText(q.offer));
  ok(`${id}: giver place exists`, has(q.giver?.place), String(q.giver?.place));
  ok(`${id}: level is a number >= 1`, Number.isFinite(q.lvl) && q.lvl >= 1, String(q.lvl));
  for (const a of q.after || []) ok(`${id}: after ${a} exists`, all.has(a));
  q.steps.forEach((s, i) => {
    const tag = `${id}#${i}`;
    if (s.k !== 'return') ok(`${tag} (${s.k}): he/en text`, hasText(s.text));
    for (const p of [s.at, s.who?.place]) {
      if (!p) continue;
      ok(`${tag}: place ${p} exists`, has(p));
      if (HIDDEN[p]) {
        const own = q.giver?.place === p;
        if (!own) ok(`${tag}: ${p} is hidden until ${HIDDEN[p]}, so only its own master's quests may send her there`, false);
        else if (DEN_PENDING.has(tag)) PEND(`${tag}: step at the hidden ${p} (fix41 makes it known when the quest begins)`);
        // (a quest of the den's master that only names the den as its giver or in text is fine: she met him there)
      }
    }
    if (s.from === 'prev') ok(`${tag}: from 'prev' has an earlier step with a place`, q.steps.slice(0, i).some((x) => x.at || x.uv || x.who));
    if (['kill', 'collect', 'find', 'use', 'chest', 'visit'].includes(s.k) && !(s.at || s.uv || s.from || s.who)) ok(`${tag} (${s.k}): has a place (at / uv / from)`, NO_PLACE_OK.has(tag));
    if (s.k === 'talk') ok(`${tag}: talk has who.place`, !!s.who?.place);
  });
}

// ---- the texts Roy's report made clearer keep saying WHERE and WHAT
const txt = (id, i) => all.get(id).q.steps[i].text.en;
const need = (id, i, ...words) => { const t = txt(id, i); for (const w of words) ok(`${id}#${i} says "${w}"`, t.includes(w), t); };
need('q_four_paths', 1, 'level 10', 'Marathon', 'Grove', 'Den', 'Hecate', 'ask its master', 'swear a first oath');
need('q_second_oath', 0, 'Elaia');
need('q_second_oath', 1, 'hall', 'Second Oath trial');
need('q_job_war_1', 2, 'Marathon');
need('q_job_arc_1', 2, "Artemis' Grove");
need('q_job_mag_1', 2, 'second brazier', 'Elaia');
need('q_job_mag_1', 3, 'third brazier', 'Elaia');
need('q_oath_mage', 3, 'second brazier', 'Thebes');
need('q_oath_rogue', 0, 'Thebes');
need('q_arrows_scythian', 1, 'Stymphalos');
need('q_arrows_hydra', 0, 'level 130', 'Kastoria');
need('q_job_arc_5', 2, 'Thera');
need('q_job_rog_3', 3, 'Labyrinth');
need('q_job_rog_4', 2, 'Acheron');
need('q_job_rog_5', 2, 'Hephaistia');
need('q_hermes', 0, 'crossroads', 'Athens');

console.log(`${pass} passed, ${fail} failed, ${pend} pending (${all.size} quests)`);
process.exit(fail ? 1 : 0);
