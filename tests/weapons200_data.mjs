// WEAPONS 200 phase 1 (Roy 16.11): the data foundation's validator, node only (a few seconds, no browser, no server).
//   node tests/weapons200_data.mjs
// Checks: data.js = Roy's manifest + rules.js (when the manifest is reachable); the 200 identities (ids / icon ids / model ids unique and
// in sequence, Roy's totals per class: warrior 81 with 17 shields, archer 40, wizard 47, rogue 32; the package's own structure: 32
// 1H + 32 2H, both 280 items swords, 120 bow / 130 crossbow, 8 arrow grades, 22 daggers + 10 charms, the wizard's 3 shared + 4 x 11);
// windows (contiguous per kind, to 300, every level 10-300 has an item of each kind once it starts); the corrected stats (= the game's
// own catalog.js itemStats at the item's level, rise with level, never the package's numbers); the loadout rules (dual 1H 70, 2H in one
// hand 180, dual daggers 110, wizard off hand 40 and path, no off hand before 40); arrows (8 grades, the factor's floor); set links (200+
// only, the level matches); the registry (atlas cells 1:1, batches cover every id once, <= 16 each).
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const stub = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage ||= stub(); globalThis.location ||= { search: '', hash: '', href: 'http://localhost/' }; globalThis.window ||= globalThis;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(join(ROOT, p)).href);
let pass = 0, fail = 0;
const ok = (n, c, info = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

const MAN = '/mnt/project-files/serpents-oath/specs/weapons-v1/manifests/SerpentsOath_Weapons_v1.json';
if (existsSync(MAN)) {
  let fresh = true; try { execFileSync('node', [join(ROOT, 'tools/weapons200_gen.mjs'), '--check', MAN], { stdio: 'pipe' }); } catch { fresh = false; }
  ok('data.js is exactly what the manifest + rules.js give (tools/weapons200_gen.mjs --check)', fresh);
} else console.log('SKIP  manifest not reachable here: data.js not compared');

const { ROWS, BY_ID } = await imp('js/weapons200/data.js');
const R = await imp('js/weapons200/rules.js'), G = await imp('js/weapons200/registry.js'), F = await imp('js/weapons200/flags.js');
const C = await imp('js/catalog.js'), J = await imp('js/online/jobarms.js');
J.addJobCatalog();
for (const [k, v] of Object.entries(R.NEW_CATS)) if (!C.CATS[k]) C.CATS[k] = { ...v, tempo: v.tempoOf ? C.TEMPO_FIT[v.tempoOf] : undefined };

// ---- identities
const seq = (pre, k) => ROWS.every((r, i) => r[k] === pre + String(i + 1).padStart(4, '0'));
ok('200 items; WPN / ICI / MOD ids unique and in sequence', ROWS.length === 200 && seq('WPN-', 'id') && seq('ICI-', 'icon') && seq('MOD-', 'model') && new Set(ROWS.map((r) => r.base)).size === 200);
ok('names unique, none empty', new Set(ROWS.map((r) => r.name.en.toLowerCase())).size === 200 && ROWS.every((r) => r.name.en.trim()));
const cnt = (f) => ROWS.filter(f).length, cls = (c) => (r) => r.cls === c;
ok("Roy's totals: warrior 81 (17 shields), archer 40, wizard 47 (orbs + books), rogue 32", cnt(cls('warrior')) === 81 && cnt((r) => r.pcat === 'shield') === 17 && cnt(cls('archer')) === 40 && cnt(cls('wizard')) === 47 && cnt(cls('rogue')) === 32,
  { w: cnt(cls('warrior')), a: cnt(cls('archer')), z: cnt(cls('wizard')), r: cnt(cls('rogue')) });
ok('warrior 32 one-handed + 32 two-handed; both level-280 items are swords', cnt((r) => r.cls === 'warrior' && r.hands === 1) === 32 && cnt((r) => r.cls === 'warrior' && r.hands === 2) === 32
  && ROWS.filter((r) => r.cls === 'warrior' && r.lvl === 280 && r.hands !== 'off').every((r) => /sword/.test(r.pcat)));
ok('archer: level 120 a bow, 130 a crossbow; 16 + 16; 8 arrow grades at the package levels', ROWS.some((r) => r.lvl === 120 && r.pcat === 'bow') && ROWS.some((r) => r.lvl === 130 && r.pcat === 'crossbow')
  && cnt((r) => r.pcat === 'bow') === 16 && cnt((r) => r.pcat === 'crossbow') === 16 && JSON.stringify(ROWS.filter((r) => r.pcat === 'arrow_stack').map((r) => r.lvl)) === JSON.stringify(R.ARROW.grades));
ok('rogue 22 daggers + 10 charms; wizard 3 shared (10/20/30) + 11 wand / orb / staff / book from 40', cnt((r) => r.pcat === 'dagger') === 22 && cnt((r) => r.pcat === 'charm') === 10
  && JSON.stringify(ROWS.filter((r) => r.path === 'shared').map((r) => r.lvl)) === '[10,20,30]'
  && ['wand', 'energy_orb', 'staff', 'levitating_book'].every((k) => cnt((r) => r.pcat === k && r.path !== 'shared') === 11 && ROWS.filter((r) => r.pcat === k && r.path !== 'shared').every((r) => r.lvl >= 40)));
ok('every package category maps to a game category; off hands are hands "off"', ROWS.every((r) => r.cat === R.CAT_OF[r.pcat] && (R.OFF_CATS.has(r.cat) === (r.hands === 'off'))));

// ---- windows
const kinds = new Map(); for (const r of ROWS) { const k = r.cls + '|' + r.cat; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(r); }
let contiguous = true, bad = null;
for (const [k, list] of kinds) { const s = [...list].sort((a, b) => a.lvl - b.lvl); s.forEach((r, i) => { const want = i + 1 < s.length ? s[i + 1].lvl - 1 : 300; if (r.max !== want || r.max < r.lvl) { contiguous = false; bad ??= [k, r.id]; } }); }
ok('windows: each item runs to the next of its kind - 1, the last to 300 (no level 10-300 without an item once the kind starts)', contiguous, bad || '');
ok('no item above the level cap (300); every 260 / 280 item is reachable', ROWS.every((r) => r.lvl <= R.MAX_LEVEL && r.max <= R.MAX_LEVEL));

// ---- corrected stats
const near = (a, b) => Math.abs(a - b) <= Math.max(1e-3, Math.abs(b) * 2e-3);
let same = true, sb = null;
for (const r of ROWS) { const s = C.itemStats({ cat: r.cat, quality: R.weaponMul(r.cat) }, r.lvl, 'normal'); /* (wsys item 4: x the weapon type's multiplier, rules.js WEAPON_MUL) */ const pw = s.power ?? null; if (pw != null && r.st.power != null && !near(r.st.power, pw)) { same = false; sb ??= [r.id, r.st.power, pw]; } if (s.defense && !near(r.st.guard, s.defense)) { same = false; sb ??= [r.id, 'guard']; } }
ok("stats = the game's own pipeline (catalog.js itemStats) at the item's level, x WEAPON_MUL", same, sb || '');
let rises = true; for (const list of kinds.values()) { const s = [...list].sort((a, b) => a.lvl - b.lvl); for (let i = 1; i < s.length; i++) if (!(s[i].st.power > s[i - 1].st.power || s[i].st.guard > s[i - 1].st.guard)) rises = false; }
ok('within a kind, a higher item is stronger', rises);
ok("no package number is used as a stat (the 1H sword at 100: today's ladder, not 118.2)", BY_ID.get('WPN-0014').st.power > 50 * BY_ID.get('WPN-0014').pkg.attack_power);
ok('rarity applied once (legendary power x1.9, attack speed x1.45) and the needs are the job stat rule', near(C.itemStats({ cat: 'dagger' }, 100, 'legendary').power, 1.9 * C.itemStats({ cat: 'dagger' }, 100, 'normal').power)
  && JSON.stringify(BY_ID.get('WPN-0014').needs) === '[["str",450],["dex",120]]' && JSON.stringify(BY_ID.get('WPN-0001').needs) === '[]');
ok('off hands: stat bonus 1.5% of the level\'s points (charm LUK, orb / book INT), shield block .01 + .0008 L', BY_ID.get('WPN-0153').st.luk === R.statBonus(260) && BY_ID.get('WPN-0178').st.int === R.statBonus(260)
  && near(BY_ID.get('WPN-0081').st.block, .01 + .0008 * 280));
ok('shield passive block chance: the package curve (2.7% at 10, 8.1% at 280), capped 12%, x rarity', near(R.SHIELD.blockChance(10), .027) && near(R.SHIELD.blockChance(280), .081) && R.SHIELD.blockChance(280, 'legendary') === .12);

// ---- loadouts
const H = R.canHold;
ok('warrior: two one-handers from 70 (refused at 69)', H('warrior', 70, 'sword1', 'axe1').ok && H('warrior', 69, 'sword1', 'sword1').why === 'level');
ok('warrior: a two-hander + shield and two two-handers from 180 (refused at 179); a two-hander alone any level', H('warrior', 180, 'sword2', 'shield').ok && H('warrior', 179, 'axe2', 'shield').why === 'level'
  && H('warrior', 180, 'sword2', 'axe2').ok && H('warrior', 179, 'sword2', 'sword2').why === 'level' && H('warrior', 10, 'sword2').ok);
ok('rogue: dagger + charm from 10, two daggers from 110 (refused at 109)', H('rogue', 10, 'dagger', 'charm').ok && H('rogue', 110, 'dagger', 'dagger').ok && H('rogue', 109, 'dagger', 'dagger').why === 'level');
ok('wizard: no off hand before 40; wand + orb (damage) and staff + book (support) from 40, by path', H('wizard', 39, 'wand', 'orb').why === 'level' && H('wizard', 39, 'staff', 'book').why === 'level'
  && H('wizard', 40, 'wand', 'orb', 'damage').ok && H('wizard', 40, 'staff', 'book', 'support').ok && H('wizard', 40, 'wand', 'orb', 'support').why === 'path' && H('wizard', 25, 'staff').ok && H('wizard', 25, 'wand').ok);
ok('archer: bow and crossbow take the same arrows; a class cannot hold another class\'s kind', H('archer', 10, 'bow', 'arrows').ok && H('archer', 10, 'crossbow', 'arrows').ok && H('rogue', 50, 'sword1').why === 'kind' && H('warrior', 50, 'dagger').why === 'kind');
ok('arrows: best grade 1, each grade under -3%, floor .85, none = 0 (the bow alone)', R.arrowFactor(260, 280) === 1 && near(R.arrowFactor(200, 280), .97) && R.arrowFactor(10, 280) === .85 && R.arrowFactor(0, 50) === 0);
ok('loadout edges: rogue dual daggers the strongest (1.15), warrior dual 2H +5%, heavy grip .95', R.LOADOUTS.rogue.dual_dagger.edge === 1.15 && R.LOADOUTS.warrior.dual_2h.edge === 1.05 && R.LOADOUTS.warrior.heavy_shield.edge === .95);

// ---- set links, registry, switch
ok('set links only from 200 and at the item\'s own level', ROWS.every((r) => R.setLinkOk(r)), ROWS.filter((r) => !R.setLinkOk(r)).map((r) => r.id).slice(0, 5));
ok('atlas: one cell per item (WPN-n -> cell n-1), all inside the sheet', ROWS.every((r) => G.cellOf(r.id) === r.n - 1) && G.ATLAS.cols * G.ATLAS.rows >= 200 && G.ATLAS.w === G.ATLAS.cols * G.ATLAS.cell && G.ATLAS.h === G.ATLAS.rows * G.ATLAS.cell && G.cellOf('WPN-0201') === -1);
const B = G.batches(ROWS), all = Object.values(B).flat();
ok('model batches cover every id exactly once, 16 or fewer each, one class each', all.length === 200 && new Set(all).size === 200 && Object.values(B).every((l) => l.length <= 16 && new Set(l.map((id) => BY_ID.get(id).cls)).size === 1), Object.fromEntries(Object.entries(B).map(([k, v]) => [k, v.length])));
ok('placeholders: every item has an existing look of the kind it plays as', ROWS.every((r) => !!G.placeholderBase(r, C.BASES, C.BASE_IDS)), ROWS.filter((r) => !G.placeholderBase(r, C.BASES, C.BASE_IDS)).map((r) => r.id).slice(0, 5));
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const st = mem();
st.setItem(F.KEY, '0'); // (a choice an older build remembered)
ok('the switch (Roy 16.11: shipped): on by default, ?weapons200=0 off for that page only, a remembered choice dropped', F.weapons200On({ search: '' }, st) && st.getItem(F.KEY) === null && !F.weapons200On({ search: '?weapons200=0' }, st) && F.weapons200On({ search: '' }, st) && F.weapons200On({ search: '?weapons200=1' }, st) && st.getItem(F.KEY) === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
