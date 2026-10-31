// Adds to the wiki's data.json (data.online) where each job skill is learned, from the game's own skill economy
// (js/online/skillecon.js SOURCE, the table the server enforces), and the lessons' quest-only items (lessons_all.js).
//   node tools/site/wiki-skill-sources.mjs <game repo> <site>/wiki/data.json   (run after tools/site/wiki-gen.mjs)
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const [GAME, DATA] = process.argv.slice(2);
const imp = (p) => import(pathToFileURL(path.join(GAME, p)).href);
const { SOURCE } = await imp('js/online/skillecon.js');
const { LESSON_QUESTS, LESSON_ITEMS } = await imp('js/online/jobs/lessons_all.js');
const D = JSON.parse(fs.readFileSync(DATA, 'utf8')), O = D.online;
if (!O?.skills) throw new Error('no data.online.skills');

let n = 0;
for (const s of O.skills) {
  const S = SOURCE[s.id]; if (!S) continue;
  s.source = { src: S.src, quest: S.quest || null, price: S.price || 0, city: S.city || null, sold: !!S.sold, open: !!S.open }; n++;
}
const LQ = Object.fromEntries(LESSON_QUESTS.map((q) => [q.id, q]));
for (const q of O.quests || []) {
  if (q.id === 'q_herald_road') { q.kind = 'herald'; q.job = null; }
  else if (LQ[q.id] || /^q_lesson_/.test(q.id)) q.kind = 'lesson';
  // the skills this quest opens (a lesson's pair, the Herald's Road's four moves, an ultimate trial's ultimate, Teucer's arrows)
  const teaches = Object.values(SOURCE).filter((x) => x.quest === q.id && x.src !== 'oath' && x.src !== 'gift').map((x) => x.id);
  if (teaches.length) q.teaches = teaches;
  const L = LQ[q.id];
  if (L) {
    const items = L.steps.filter((x) => x.k === 'collect' && x.questItem && x.item).map((x) => ({ id: x.item, n: x.n, name: LESSON_ITEMS[x.item]?.name || null, desc: LESSON_ITEMS[x.item]?.desc || null }));
    if (items.length) q.questItems = items;
  }
}
O.questItems = Object.values(LESSON_ITEMS).map((i) => ({ id: i.id, quest: i.quest, n: i.n, name: i.name, desc: i.desc }));
fs.writeFileSync(DATA, JSON.stringify(D));
const kinds = {}; for (const q of O.quests || []) kinds[q.kind] = (kinds[q.kind] || 0) + 1;
console.log(`sources on ${n}/${O.skills.length} skills; quests by kind ${JSON.stringify(kinds)}; ${O.questItems.length} quest items; missing skills ${Object.keys(SOURCE).filter((id) => !O.skills.some((s) => s.id === id)).length}`);
