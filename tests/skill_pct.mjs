// Roy 21.11, the skill damage cap ("a level-30 character with a level-30 set should take about 95% of the HP of a level-30
// monster with a regular skill; an especially strong one at most 110%; every job"; js/skillsv4/curve.js pctK, js/skillcap.js,
// tools/skill_pct.mjs states the reference character and foe).
// Part 1 (node, ~a minute):
//   data      js/skillsv4/capdata.js and js/skillcap.js are the tool's output (tools/skill_pct.mjs --check)
//   v4        at every level 10-300, every job (the wizard in both callings): one cast of every damaging skill of her kit on one
//             on-level foe <= 95% of its HP (a signature / ultimate one <= 110%); her regular skill (the median of her own tier's
//             regular skills; the damage calling's for the wizard) 95% +-1; the kit's order kept (a skill weaker than another
//             before stays not stronger)
//   campaign  at every level 10-300 (the factor read at the hero's level, js/skillcap.js capAt): every campaign skill <= its cap;
//             one over it before lands on it (+-0.5); the skills under it untouched (never raised)
// Part 2 (headless Chromium, the online dev start; NODE_ONLY=1 skips it): the game against the tool, per job at 30 / 100 / 200:
//   unit      the reference character in the page (her job, tier, recommended stats, the weapon and the armour set at L): one
//             unit of skill damage (g.hitEnemy mul 1, no crit, the roll's middle) on a foe of her level = the tool's, +-2%
//   foe       a real monster of the reference body (a 26 hp medium species) made at L: its max HP = the tool's, +-2%
//   campaign  (campaign start) at 30 / 100 / 300 every capped skill's factor in the game = skillcap.js capAt at her level
//   k         every authored skill of her kit: the game's k (SKILLS[id].cat.k) = the tool's capped k, +-0.5%, and the game's attack
//             rule on it (skillrules.js dmgMulOf) = the tool's
//   PW_CORE=<.../playwright-core/index.mjs> PORT=<free port> node tests/skill_pct.mjs
import { execFileSync } from 'node:child_process';
import { serve, browserUp, openGame, ROOT, ok, tally, quiet, freshServer } from './jobs_testkit.mjs';
const T = await import('../tools/skill_pct.mjs');
const CV = await import('../js/skillsv4/curve.js');

let fresh = true; try { execFileSync('node', [ROOT + '/tools/skill_pct.mjs', '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
ok('data: capdata.js and skillcap.js are the tool\'s output', fresh);

const over = [], off = [], order = [], tops = {};
for (let L = 10; L <= 300; L++) for (const [j, c] of [['warrior'], ['archer'], ['rogue'], ['mage', 'hecate'], ['mage', 'asclepius']]) {
  const u = T.unitHp(j, L), k = T.kitPct(j, L, c, { u }), k0 = T.kitPct(j, L, c, { u, cap: false });
  for (const x of k) if (x.pct > CV.pctCapOf(j, x.sig) + 1e-4) over.push({ L, j, id: x.id, pct: +x.pct.toFixed(3) });
  for (let a = 0; a < k.length; a++) for (let b = 0; b < k.length; b++) if (k0[a].pct < k0[b].pct - 1e-9 && k[a].pct > k[b].pct + 1e-6 && !(k[a].sig && !k[b].sig)) order.push({ L, j, weaker: k[a].id, stronger: k[b].id });
  if (c !== 'asclepius') { const s = T.summary(L, j, c); if (s.regMed > CV.pctCapOf(j, false) + .01) off.push({ L, j, med: +s.regMed.toFixed(3) }); tops[L] = Math.max(tops[L] || 0, j === 'archer' || j === 'rogue' ? s.regMed : 0); }
}
// Roy 22.11 ("keep roles"): the cap is the ceiling; the top against bosses (archer / rogue) sits on it, the others under it by the role rule
for (let L = 10; L <= 300; L++) if (tops[L] < .90) off.push({ L, top: +tops[L].toFixed(3) });
ok('v4: at every level 10-300, every job: no cast over 95% (a signature / ultimate over 110%)', !over.length, over.slice(0, 8));
ok('v4: at every level 10-300, every job: her regular skill (median of her own tier\'s) never over her role cap, and the archer\'s or the rogue\'s at 90-96%', !off.length, off.slice(0, 8));
ok('v4: the kit\'s order kept under the cap (a weaker regular skill never passes a stronger one)', !order.length, order.slice(0, 8));
const cOver = [], cTouched = [], cOff = [], SK = await import('../js/skillcap.js'), caps = SK.CAMPAIGN_CAP;
for (let L = 10; L <= 300; L++) {
  const raw = Object.fromEntries(T.campaignPct(L, { cap: false }).map((x) => [x.id, x]));
  for (const x of T.campaignPct(L)) {
    const c = x.sig ? CV.PCT_CAP.signature : CV.PCT_CAP.regular, r = raw[x.id];
    if (x.pct > c + 1e-4) cOver.push({ L, id: x.id, pct: +x.pct.toFixed(3) });
    if (r.pct > c + 1e-4 && Math.abs(x.pct - c) > .005) cOff.push({ L, id: x.id, pct: +x.pct.toFixed(3) });       // over before: on its cap
    if (r.pct <= c && Math.abs(x.pct - r.pct) > 1e-9) cOff.push({ L, id: x.id, raised: +x.pct.toFixed(3), was: +r.pct.toFixed(3) }); // under: as it was
    if (!caps[x.id] && r.pct > c + 1e-4) cTouched.push({ L, id: x.id });
  }
}
ok('campaign: at every level 10-300 no skill over its cap (95%, an ultimate 110%)', !cOver.length, cOver.slice(0, 8));
ok('campaign: by the hero\'s level, a skill over its cap before lands on it (+-0.5), one under it stays as it was', !cOff.length, cOff.slice(0, 8));
ok('campaign: every skill over its cap before has its factor (factors in (0, 1] at every level)', !cTouched.length && Object.values(caps).every((v) => { for (let L = 1; L <= 320; L++) { const f = SK.capAt(v, L); if (!(f > 0 && f <= 1)) return false; } return true; }), cTouched.slice(0, 8));
if (!process.env.NODE_ONLY) {
  const PORT = +(process.env.PORT || 9000 + Math.floor(Math.random() * 900));
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 30, label: 'skill-pct' });
    await quiet(page);
    for (const L of [30, 100, 200]) for (const job of ['warrior', 'archer', 'rogue', 'mage']) {
      const H0 = T.heroAt(job, L), tier = T.tierAt(L), want = T.kitPct(job, L, job === 'mage' ? 'hecate' : null);
      await page.evaluate((L) => { __g.hero.level = L; }, L);
      await freshServer(page, { level: L, active: job, alloc: H0.alloc, jobs: { [job]: { level: L, exp: 0, tier, path: job === 'mage' && tier >= 2 ? 'hecate' : null, alloc: H0.alloc, frac: 0 } } });
      const G = await page.evaluate(async ({ w, gear, L, ids }) => {
        const g = __g, H = g.hero, C = await import('/js/catalog.js'), E = await import('/js/entities.js'), SR = await import('/js/skillrules.js'), W = await import('/js/weapons.js');
        for (const id of [w, ...Object.values(gear)]) C.resolve(id);
        H.noLocks = true; if (!H.weapons.includes(w)) H.weapons.push(w); g.player.equip(w);
        for (const [slot, id] of Object.entries(gear)) { if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.gear[slot] = id; }
        for (const slot of ['head', 'body', 'feet', 'back']) if (!gear[slot]) H.gear[slot] = null;
        g.jobs?.refresh?.(); g.sv4?.registry?.refresh?.(true);
        const foe = () => ({ level: L, hp: 1e15, maxHp: 1e15, pos: g.player.pos.clone(), dead: false, T: {}, got: [], damage(a) { this.got.push(a); return false; } });
        const rnd = Math.random; let n = 0; Math.random = () => (n++ % 2 ? .5 : .999); // (crit roll .999: none; the roll .5: x1)
        let unit = 0; try { const e = foe(); g.hitEnemy(e, 1, false, g.player.pos, { lines: 1 }); unit = e.got.reduce((a, b) => a + b, 0); } finally { Math.random = rnd; }
        // a real monster of the reference body (26 hp, the medium skirmisher's), made at her level
        const type = Object.keys(E.ETYPES).find((t) => E.ETYPES[t].hp === 26 && !E.ETYPES[t].boss && E.ETYPES[t].sizeClass === 'medium');
        let hp = 0; if (type) { const m = new E.Enemy(g, type, g.player.pos.x + 30, g.player.pos.z + 30, { level: L, spawnFx: false }); hp = m.maxHp; m.dispose?.(); const i = g.enemies.indexOf(m); if (i >= 0) g.enemies.splice(i, 1); }
        const k = {}; for (const id of ids) { const s = W.SKILLS[id]; k[id] = s?.cat ? { k: s.cat.k, mul: SR.dmgMulOf(s) } : null; }
        return { unit, hp, type, kills: H.kills | 0, held: H.weapon, k, level: H.level, power: H.stats.power, job: g.jobs?.active };
      }, { w: H0.w, gear: H0.gear, L, ids: want.map((x) => x.id) });
      const hpWant = T.monsterHp(L) * (1 + Math.min(500, G.kills) * .0008); // (her kills toughen the next monster: pacing.js killGrowth)
      ok(`game ${job} ${L}: one unit of skill damage = the tool's (+-2%)`, Math.abs(G.unit / H0.unit - 1) < .02, { game: Math.round(G.unit), tool: Math.round(H0.unit), held: G.held, power: +G.power.toFixed(3), toolPower: +H0.power.toFixed(3), job: G.job });
      ok(`game ${job} ${L}: a real ${G.type} of level ${L}: max HP = the tool's (+-2%)`, G.hp > 0 && Math.abs(G.hp / hpWant - 1) < .02, { game: G.hp, tool: Math.round(hpWant), kills: G.kills });
      const bad = want.filter((x) => !G.k[x.id] || Math.abs(G.k[x.id].k / x.k - 1) > .005 || Math.abs(G.k[x.id].mul - x.mul) > 1e-9).map((x) => ({ id: x.id, game: G.k[x.id], tool: { k: +x.k.toFixed(4), mul: x.mul } }));
      ok(`game ${job} ${L}: every skill of her kit (${want.length}): the game's k and attack rule = the tool's`, !bad.length, bad.slice(0, 5));
      if (job === 'warrior' && L === 30) console.log('      e.g. warrior 30:', want.map((x) => `${x.name} ${Math.round(x.budget * x.mul * (G.k[x.id]?.k || 0) * G.unit / G.hp * 100)}%`).join(', '));
    }
    // the campaign: the factor follows the hero's level (skillcap.js capAt on SKILLS[id].dmgCap, read by skillrules.js dmgMulOf)
    const cg = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, label: 'skill-pct-campaign' }), ids = Object.keys(caps);
    for (const L of [30, 100, 300]) {
      const got = await cg.page.evaluate(async ({ L, ids }) => { __g.hero.level = L; const W = await import('/js/weapons.js'), SR = await import('/js/skillrules.js');
        return Object.fromEntries(ids.filter((id) => W.SKILLS[id]).map((id) => [id, SR.capOf(W.SKILLS[id])])); }, { L, ids });
      const bad = ids.filter((id) => got[id] != null && Math.abs(got[id] - SK.capAt(caps[id], L)) > 1e-9).map((id) => ({ id, game: got[id], tool: SK.capAt(caps[id], L) }));
      ok(`game campaign ${L}: every capped skill (${Object.keys(got).length}) carries the factor of her level`, Object.keys(got).length > 0 && !bad.length, bad.slice(0, 5));
    }
    await cg.ctx.close();
    ok('game: no page error', !errors.length && !cg.errors.length, [...errors, ...cg.errors].slice(0, 3));
  } finally { await browser.close(); srv.close?.(); }
}
const t = tally(); console.log(`SKILL PCT: ${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
