// Roy 03.12 (CAMPAIGN ONLY, campgear item E): time-to-kill table. Blows and seconds for V to bring down a regular monster,
// read from the game's own maths in a campaign page (charsheet.js heroSheet: W.dmg x power x the style's cadence; the monster's
// max HP as spawned; rpg.js weaponEdge; the HERO tier's outgoing multiplier). One page, the hero's level set in turn.
//   PORT=9901 node tests/campgear_ttk.mjs            prints the table (JSON lines) and checks the targets when CAMGEAR=1
//   ROOTDIR=<other checkout>                         measures another tree (the master baseline)
// The story foe: a story fight's foe one level over her (chapters 5-20: campaign/chapter.js C.lv = max(chapter floor, her level) + 1).
// Blows = monster HP / (one basic hit: blow x the style's mean move weight); TTK = monster HP / damage a second (no crits).
import { serve, ROOT, ok, tally, noDraw, browserUp } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9901), DIR = process.env.ROOTDIR || ROOT, CHECK = process.env.CAMGEAR === '1';
const srv = await serve(DIR, PORT);
const browser = await browserUp();
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=10&god=1&story=ch5&place=elaia&hour=11&diff=hero`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
await noDraw(page);
const rows = await page.evaluate(async () => {
  const g = __g, H = g.hero, p = g.player;
  const { heroSheet } = await import('/js/charsheet.js'), C = await import('/js/catalog.js'), R = await import('/js/rpg.js'), Wm = await import('/js/weapons.js');
  const CG = g.campGear || null; // (this branch: the campaign's own weapons)
  const LV = [1, 3, 6, 10, 14, 16, 20, 28, 36], out = [];
  // the story's own weapons before campgear (campweapons.js ladder): the newest she holds at about this level
  const LADDER = { 1: 'set_hunt_sword1', 3: 'harbor_daggers', 6: 'village_blade', 10: 'keres_scythe', 14: 'tide_trident', 16: 'tide_trident', 20: 'tide_trident', 28: 'tide_trident', 36: 'tide_trident' };
  const seeded = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
  const meanW = (W) => { const pace = C.paceOf(W); return C.styleRate(W.style, pace) / C.hitsPerSec(W.style, pace); };
  const outK = g.camp?.mult?.out ?? 1;
  const foe = (type, lvl, story) => { const e = g.spawnEnemy(type, p.pos.x + 40, p.pos.z + 40, { level: lvl, night: false, story, spawnFx: false, frozen: true }); const hp = e.maxHp; try { e.dispose(); } catch { e.dead = true; } g.enemies = g.enemies.filter((x) => x !== e); return hp; };
  const measure = (wid, L, label) => {
    if (!Wm.forgedWeapon(wid)) return null;
    if (!H.weapons.includes(wid)) H.weapons.push(wid);
    H.weapon = wid; H._wK = null; p.equip?.(wid);
    const S = heroSheet(g), W = H.W, mw = meanW(W), B = (S.blowMin + S.blowMax) / 2, r = { L, w: label, id: wid, style: W.style, dmg: W.dmg, attack: Math.round(W.dmg), power: +H.stats.power.toFixed(2), blow: +(B * mw).toFixed(1), dps: +S.dps.toFixed(1) };
    for (const [type, story] of [['skeleton', false], ['boar', false], ['skeleton', true]]) {
      const lvl = story ? L + 1 : L, hp = foe(type, lvl, story), edge = R.weaponEdge(W, lvl), hit = B * mw * edge * outK, dps = S.dps * edge * outK;
      r[(story ? 'story_' : '') + type] = { lvl, hp: Math.round(hp), blows: +(hp / hit).toFixed(1), ttk: +(hp / dps).toFixed(1) };
    }
    return r;
  };
  for (const L of LV) {
    H.level = L; H.hp = H.maxHp;
    const list = [['village_spear', 'start spear'], [LADDER[L], 'story ladder']];
    // what the campaign hands her today at this level: the catalog's rack (a Normal of about her level), averaged over a few rolls
    const rnd = seeded(L * 977 + 13);
    for (let i = 0; i < 3; i++) { const id = Wm.rollWeapon(L, rnd); list.push([id, 'rack#' + i]); }
    if (CG) for (const [id, lab] of CG.probeList(L)) list.push([id, lab]);
    for (const [id, lab] of list) { const r = measure(id, L, lab); if (r) out.push(r); }
  }
  H.weapon = 'village_spear'; H._wK = null;
  return out;
});
for (const r of rows) console.log(JSON.stringify(r));
if (CHECK) {
  // the targets (Roy 04.12, campttk.js; campgear E asked 2-3): a regular monster of her level falls in about 5-7 blows on HERO to the
  // weapon of her chapter, and no campaign weapon is slower than the story's own weapon at that level (Roy 27.11)
  const cam = rows.filter((r) => /^CAM/.test(r.id) && r.w.startsWith('par'));
  ok('campaign weapons measured', cam.length > 0, cam.length);
  const bad = cam.filter((r) => !(r.skeleton.blows >= 4.5 && r.skeleton.blows <= 8));
  ok('a par weapon kills an on-level skeleton in 4.5-8 blows (HERO; the median of a chapter is 5-7: tests/camp_ttk2.mjs)', !bad.length, bad.map((r) => `${r.id}@L${r.L}: ${r.skeleton.blows}`).join(', '));
  const badS = cam.filter((r) => !(r.story_skeleton.blows >= 4.5 && r.story_skeleton.blows <= 9));
  ok('... and a story foe of the chapter (one level over her) in 4.5-9 blows', !badS.length, badS.map((r) => `${r.id}@L${r.L}: ${r.story_skeleton.blows}`).join(', '));
  const lad = Object.fromEntries(rows.filter((r) => r.w === 'story ladder').map((r) => [r.L, r.skeleton.blows]));
  const slow = cam.filter((r) => r.w.startsWith('par-reward') && r.skeleton.blows > lad[r.L] * 1.05);
  ok("a chapter's reward is never slower than the story's own weapon at that level", !slow.length, slow.map((r) => `${r.id}@L${r.L}: ${r.skeleton.blows} vs ${lad[r.L]}`).join(', '));
}
ok('no page errors', errors.length === 0, errors[0]?.slice(0, 300) || '');
await browser.close(); srv.close?.();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
