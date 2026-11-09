// BETA ONLINE bestiary (js/online/bestiary.js). Roy 28.10: "A monster is always the same monster... Every place should have
// completely different monsters. The region split we made is good; fill it with monsters of every kind and type. The stronger a
// monster, the bigger it can be; and the more humanoid it is, the stronger / faster it can be, and it can even use skills, again,
// only at high levels."
//   1. table    the table is valid (validate: levels inside their band, skills only on humanoids from SKILL_LV, one elite a band,
//               4-8 day species a band, bodies that exist and may be borrowed); every anchor has its band; every level 1-300 is
//               within 10 of a species' level; every row is a monster type of its own with its fixed level
//   2. spawn    round every anchor, the spawner's picks (day and night, seeded as the spots draw them) are only the species of the
//               band there, the elite is the band's; pack levels are the species' own; live: spots filled at four places hold
//               only their band's species at their levels (x1.5 HP); caves: pool, keeper and the sign's band from the region;
//               boss caves: their halls hold the region's species nearest the boss's level
//   3. size     the same body never shrinks as its level rises (built rigs); the regions' typical height rises with level
//   4. skills   only humanoids from level 60 carry skills (static); speed grows with level on humanoids only; live: a level-63
//               hoplite's shield bash, an 80 phalangite's charge (each with its telegraph), a 62 corybant's heal on a hurt ally;
//               a level-28 Spartos (humanoid, under 60) has no skill
//   5. shared   two pages on the stand-in Realtime server (as tests/online_authority.mjs): the same spot gives the same bestiary
//               monsters (name, kind, level) on both; a page that never woke the spot builds them from the runner's word
//   6. campaign the campaign has no bestiary (no types, no hooks) and its picks, levels and cave pools are the master's, draw for draw
//   PORT=9875 node tests/online_bestiary.mjs [section...]   (serves this folder on PORT and MASTER_REF, default 4689dcf, on PORT+1)
// Prints one line per check and "ONLINE BESTIARY: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9875);
const MASTER_REF = process.env.MASTER_REF || '4689dcf';
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_bestiary';
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info).slice(0, 900) : ''}`); };

const MASTER = path.join(OUT, 'master-' + MASTER_REF);
try { await readFile(path.join(MASTER, 'index.html')); } catch { await mkdir(MASTER, { recursive: true }); execSync(`git -C "${ROOT}" archive ${MASTER_REF} | tar -x -C "${MASTER}"`); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const serve = (root, port) => new Promise((r) => {
  const s = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  });
  s.listen(port, () => r(s));
});
const servers = [await serve(ROOT, PORT), await serve(MASTER, PORT + 1)];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const allErrors = [];
async function openPage(port, q, ctxInit) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  if (ctxInit) await ctxInit(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { allErrors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${port}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en${q}`, { timeout: 300000 });
  return { page, ctx };
}
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 200 }); return true; } catch { return false; } };

// ======================================================== 1-4: one online page
if (want('table') || want('spawn') || want('size') || want('skills')) {
  const { page, ctx } = await openPage(PORT, '&mode=online&lvl=300&story=ch2&place=elaia&hour=11');
  await ready(page);
  await page.evaluate(() => { __g.godmode = true; });
  if (want('table')) {
    const R = await page.evaluate(async () => {
      const g = __g, OB = await import('/js/online/bestiary.js'), E = (await import('/js/entities.js')).ETYPES, MD = await import('/js/monsterdb.js'), SL = await import('/js/species/list.js'), OL = await import('/js/online/levels.js'), T = await import('/js/terrain.js');
      const SPEC = Object.fromEntries(SL.SPECIES.map((s) => [s.id, s]));
      const bad = OB.validate({ ETYPES: E, META: MD.META, SPEC });
      const bands = OB.BANDS.map((B) => ({ id: B.id, day: B.rows.filter((r) => !r.elite && !r.night && r.hab !== 'cave').length, all: B.rows.length }));
      const noBand = [], anchorBands = {};
      for (const [id, lv] of Object.entries(OL.ANCHORS)) { const p = T.PLACES[id]; if (!p || p.x == null) continue; const b = OB.bandAt(p.x, p.z, lv).B; anchorBands[id] = b.id; if (!b.rows.length) noBand.push(id); }
      const gaps = []; for (let L = 1; L <= 300; L++) if (!OB.ROWS.some((r) => Math.abs(r.lv - L) <= 10)) gaps.push(L);
      const unreg = OB.ROWS.filter((r) => !E[r.id] || E[r.id].fixedLv !== r.lv || MD.META[r.id]?.fixedLv !== r.lv).map((r) => r.id);
      const seas = OB.SEA_BANDS.map((B) => ({ id: B.id, lv: B.lv, n: B.rows.length, aq: B.rows.every((r) => E[r.b]?.aquatic && E[r.id]?.aquatic), at: [1, 7, 30, 55, 150, 300].map((L) => OB.seaBandAt(0, 0, L).B.id) }));
      return { seas, bad, problems: g.obest?.problems || ['no g.obest'], rows: OB.ROWS.length, bodies: new Set(OB.ROWS.map((r) => r.b)).size, bands, noBand, anchorBands, gaps, unreg, withKit: OB.ROWS.filter((r) => r.o).length, withSkills: OB.ROWS.filter((r) => r.sk).length };
    });
    console.log(`      ${R.rows} species on ${R.bodies} bodies in ${R.bands.length} regions (${R.withKit} with new kit parts, ${R.withSkills} with skills)`);
    ok('1. the table is valid (validate, in the page with the real bodies)', R.bad.length === 0 && R.problems.length === 0, { bad: R.bad, problems: R.problems });
    ok('1. every region has 4-8 day species', R.bands.every((b) => b.day >= 4 && b.day <= 8), R.bands.filter((b) => b.day < 4 || b.day > 8));
    ok('1. every level anchor (and the jobs halls) has its region', R.noBand.length === 0 && Object.keys(R.anchorBands).length >= 46, { noBand: R.noBand, n: Object.keys(R.anchorBands).length });
    ok('1. every level 1-300 has a species within 10 levels', R.gaps.length === 0, R.gaps);
    ok('1. every species is a monster type of its own with its one level', R.unreg.length === 0, R.unreg);
    // Roy 29.10: the sea monsters have their own regions by level, like the land's
    const SE = R.seas;
    ok('1. (Roy 29.10) the seas: 8 sea regions covering levels 1-300 end to end, 3 sea species each, all on aquatic bodies', SE.length === 8 && SE[0].lv[0] === 1 && SE.at(-1).lv[1] === 300 && SE.every((b, i) => !i || b.lv[0] === SE[i - 1].lv[1] + 1) && SE.every((b) => b.n === 3 && b.aq), SE.map((b) => `${b.id} ${b.lv} ${b.n}${b.aq ? '' : ' NOT AQUATIC'}`));
    ok('1. (Roy 29.10) the sea at a spot follows the area level (1 -> Bay of Elaia, 30 -> Saronic, 55 -> Ionian, 150 -> Aegean, 300 -> Ocean)', SE[0].at.join() === 'sea_elaia,sea_elaia,sea_saronic,sea_ionian,sea_aegean,sea_ocean', SE[0].at);
  }
  if (want('spawn')) {
    const S = await page.evaluate(async () => {
      const g = __g, OB = g.obest, OL = await import('/js/online/levels.js'), T = await import('/js/terrain.js'), M = await import('/js/mlevels.js'), MD = g.mdb;
      const wrong = [], lvWrong = [], eliteWrong = [], nearSame = [0, 0], nightOk = { day: 0, dayNight: 0, night: 0 };
      for (const [id, lv] of Object.entries(OL.ANCHORS)) {
        const P = T.PLACES[id]; if (!P || P.x == null) continue;
        const r = M.rng('obtest:' + id);
        for (let k = 0; k < 30; k++) {
          const a = r() * 6.283, d = 40 + r() * 300, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
          if (!T.inWorld(x, z) || T.heightAt(x, z) < 1.2) continue;
          const b = T.biomeAt(x, z, T.heightAt(x, z), 0), band = OB.bandAt(x, z).B, ids = new Set(band.rows.map((q) => q.id));
          if (d < 150) { nearSame[1]++; if (band.at.includes(id) || (!band.at.length && false)) nearSame[0]++; else if (!OB.BANDS.find((B) => B.at.includes(id))) nearSame[0]++; }
          for (const night of [false, true]) for (let j = 0; j < 5; j++) {
            const e = g.spawner.pick(b, night, x, z, r); if (!e) continue;
            const R = OB.BY_ID[e[0]];
            if (!ids.has(e[0]) || !R || R.elite || R.hab === 'cave') wrong.push([id, e[0], band.id]);
            if (R?.night) { if (night) nightOk.night++; else nightOk.dayNight++; } else nightOk.day++;
            const PL = MD.packLevels(e[0], x, z, g.stage, 3, 'k' + k + j);
            if (!PL.levels.every((l) => l === R?.lv)) lvWrong.push([e[0], PL.levels]);
          }
          const el = g.spawner.eliteAt(x, z, b); if (el !== band.elite) eliteWrong.push([id, el, band.elite]);
        }
      }
      return { wrong: wrong.slice(0, 10), nWrong: wrong.length, lvWrong: lvWrong.slice(0, 5), eliteWrong: eliteWrong.slice(0, 5), nearSame, nightOk };
    });
    ok('2. round every anchor the picks are only that region\'s species (no elite, no cave dweller)', S.nWrong === 0, S.wrong);
    ok('2. ...and the elite is the region\'s own', S.eliteWrong.length === 0, S.eliteWrong);
    ok('2. a pack\'s levels are its species\' one level', S.lvWrong.length === 0, S.lvWrong);
    ok('2. within 150 m of an anchor the region is that anchor\'s (>= 90%)', S.nearSame[0] >= .9 * S.nearSame[1], S.nearSame);
    ok('2. night species only at night', S.nightOk.dayNight === 0 && S.nightOk.night > 0, S.nightOk);
    // live: the spots round four places, filled as the game fills them
    const LIVE = await page.evaluate(async () => {
      const g = __g, OB = g.obest, T = await import('/js/terrain.js'), RP = await import('/js/rpg.js'), MB = await import('/js/online/mobs.js'), SP = g.spawner.spots, out = {};
      for (const [place, dx, dz] of [['korinthos', 260, 120], ['larisa', 240, -200], ['samos', 160, 160], ['olympus', 120, 140]]) {
        const P = T.PLACES[place], x = P.x + dx, z = P.z + dz;
        for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); SP.state.clear();
        g.teleport(x, z);
        const gen = SP.gen(), rows = [];
        for (const S of SP.near(x, z, 160)) { if (!SP.clear(S)) continue; SP.fill(S, SP.st(S), 99, gen); for (const e of SP.st(S).live || []) rows.push({ id: e.type, lv: e.level, band: e.T.obBand, want: (OB.BY_ID[e.type]?.sea ? OB.seaBandAt(S.x, S.z) : OB.bandAt(S.x, S.z)).B.id, fixed: e.T.fixedLv, hp: e.maxHp, hpWant: Math.round(RP.scaleMonster(e.T, e.level, false, !!e.elite, g.hero.kills || 0).hp * MB.HP_MUL * (e.leader ? 2.2 : 1)), leader: !!e.leader, elite: !!e.elite, net: !!e.netId }); }
        out[place] = rows;
      }
      for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead);
      return out;
    });
    for (const [place, rows] of Object.entries(LIVE)) {
      const bad = rows.filter((r) => !r.band || r.band !== r.want || r.lv !== (r.leader ? Math.min(300, r.fixed + 4) : r.fixed) || !r.net) /* (a mini-boss leader: its species' level + 4, Roy 29.10) */, kinds = [...new Set(rows.map((r) => r.id))];
      ok(`2. live spots round ${place}: only its region's species, each at its level, named`, rows.length >= 4 && bad.length === 0, { n: rows.length, kinds, bands: [...new Set(rows.map((r) => r.band))], bad: bad.slice(0, 4) });
      const plain = rows.filter((r) => !r.leader && !r.elite), hpBad = plain.filter((r) => Math.abs(r.hp - r.hpWant) > 2);
      ok(`2. ...their HP is the level's, x1.5 online (${place})`, plain.length > 0 && hpBad.length === 0, hpBad.slice(0, 3));
    }
    { const L = Object.values(LIVE).flat().filter((r) => r.leader); ok('2. (Roy 29.10) a mini-boss leader stands 4 levels over its species (a wolf leader: the wolf + 4)', L.length > 0 && L.every((r) => r.lv === Math.min(300, r.fixed + 4)), L.slice(0, 4).map((r) => [r.id, r.fixed, r.lv])); }
    // Roy 29.10: sea packs in the water off the shore spots, of the sea there (by the area level), at their own level
    const SEAS = await page.evaluate(async () => {
      const g = __g, OB = g.obest, T = await import('/js/terrain.js'), SP = g.spawner.spots, out = {};
      for (const place of ['piraeus', 'korinthos', 'pylos', 'rhodos', 'naxos', 'elaia']) {
        const P = T.PLACES[place]; if (!P) continue; const rows = []; let land = 0, shore = 0;
        for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); SP.state.clear();
        await g.teleport(P.x, P.z); const gen = SP.gen();
        for (const S of SP.near(P.x, P.z, 400)) { if (!SP.clear(S)) continue; SP.fill(S, SP.st(S), 99, gen); for (const e of SP.st(S).live || []) { const R = OB.BY_ID[e.type]; if (R?.sea) rows.push({ id: e.type, lv: e.level, fixed: R.lv + (e.leader ? 4 : 0) /* (a mini-boss leader: +4) */, band: R.band, want: OB.seaBandAt(S.x, S.z).B.id, depth: +g.world.depthAt(e.pos.x, e.pos.z).toFixed(2), aq: !!e.T.aquatic }); else land++; } for (const e of SP.st(S).live || []) e.dispose(); }
        g.enemies = g.enemies.filter((e) => !e.dead);
        out[place] = { n: rows.length, land, kinds: [...new Set(rows.map((r) => r.id))], bands: [...new Set(rows.map((r) => r.band))], bad: rows.filter((r) => r.band !== r.want || r.lv !== r.fixed || r.depth < .3 || !r.aq).slice(0, 3) };
      }
      return out;
    });
    const seaAll = Object.values(SEAS);
    console.log('      sea packs:', Object.entries(SEAS).map(([k, v]) => `${k} ${v.n} sea / ${v.land} land [${v.bands.join(',')}]`).join('; '));
    ok('2. (Roy 29.10) the shore spots hold sea packs, in the water, of the sea there, each at its level', seaAll.filter((v) => v.n > 0).length >= 4 && seaAll.every((v) => !v.bad.length) && new Set(seaAll.flatMap((v) => v.bands)).size >= 3, SEAS);
    const CAVE = await page.evaluate(async () => {
      const g = __g, OB = g.obest, out = [];
      for (const c of (g.caves || []).slice(0, 40)) {
        const D = g.mdb.caveConfig(c, g.stage), B0 = OB.bandAt(c.x, c.z), B = (await import('./js/cityprofile.js')).lvl51On() ? OB.bandAt(c.x, c.z, Math.max(OB.CAVE.min, B0.L + OB.CAVE.bonus)).B : B0.B, ids = new Set(B.rows.map((r) => r.id)); // (lvl51 09.11: a cave's band is the land's level at its mouth + 2, never under 12)
        out.push({ id: c.id, band: B.id, ok: D.fixed && D.pool.length >= 3 && D.pool.every((t) => ids.has(t) && !OB.BY_ID[t].elite) && (D.keeper === B.elite || (!D.keeper && OB.BY_ID[B.elite].lv < OB.CAVE.min)) && D.min === Math.min(...D.pool.map((t) => OB.BY_ID[t].lv)), pool: D.pool, keeper: D.keeper, min: D.min, max: D.max });
      }
      const boss = (g.bossCaves?.list || []).map((c) => { const B = OB.bandAt(c.x, c.z, c.boss.lv).B; return { id: c.id, lv: c.boss.lv, band: B.id, pool: c.pool, ok: c.pool.length >= 3 && c.pool.every((t) => OB.BY_ID[t]?.band === B.id), lvs: c.pool.map((t) => OB.BY_ID[t]?.lv) }; });
      return { out, boss };
    });
    ok('2. caves: their pool is the region\'s species, the keeper its elite, the sign its levels', CAVE.out.length >= 5 && CAVE.out.every((c) => c.ok), CAVE.out.filter((c) => !c.ok).slice(0, 3));
    ok('2. boss caves: their halls hold the region\'s species nearest the boss\'s level', CAVE.boss.length >= 10 && CAVE.boss.every((c) => c.ok), CAVE.boss.filter((c) => !c.ok).concat(CAVE.boss.slice(0, 2)));
    console.log('      e.g. caves:', CAVE.out.slice(0, 3).map((c) => `${c.id} [${c.band}] ${c.min}-${c.max} keeper ${c.keeper}`).join('; '));
    console.log('      e.g. boss caves:', CAVE.boss.slice(0, 4).map((c) => `${c.id} L${c.lv} [${c.band}] ${c.lvs.join(',')}`).join('; '));
  }
  if (want('size')) {
    const Z = await page.evaluate(async () => {
      const OB = __g.obest, E = (await import('/js/entities.js')).ETYPES, byBase = {}, shrink = [];
      for (const R of OB.ROWS) (byBase[R.b] ||= []).push(R);
      let built = 0;
      for (const [b, rs] of Object.entries(byBase)) {
        if (rs.length < 2) continue; rs.sort((p, q) => p.lv - q.lv);
        const sc = rs.map((R) => { const r = E[R.id].make(); built++; return r.s.scale; });
        for (let i = 1; i < sc.length; i++) if (sc[i] < sc[i - 1] - 1e-6) shrink.push([rs[i - 1].id, sc[i - 1], rs[i].id, sc[i]]);
      }
      const med = (a) => { a = a.slice().sort((p, q) => p - q); return a[a.length >> 1]; };
      const H = (lo, hi) => med(OB.ROWS.filter((R) => R.lv >= lo && R.lv <= hi && !R.elite).map((R) => E[R.id].height));
      return { shrink, built, low: H(1, 30), mid: H(100, 160), high: H(250, 300), wolf: ['obIsthWolf', 'obThessWolf', 'obKastWolf', 'obIceWolf'].map((id) => +E[id].height.toFixed(2)) };
    });
    ok('3. the same body never shrinks as its level rises (built rigs)', Z.shrink.length === 0 && Z.built > 40, { shrink: Z.shrink, built: Z.built });
    ok('3. the typical height rises with level (median: 1-30 < 100-160 < 250-300)', Z.low < Z.mid && Z.mid < Z.high, Z);
    ok('3. e.g. the wolves of the Isthmus 18, Thessaly 53, Kastoria 128, the peaks 150 grow', Z.wolf.every((h, i) => !i || h > Z.wolf[i - 1]), Z.wolf);
  }
  if (want('skills')) {
    const K = await page.evaluate(async () => {
      const OB = __g.obest, E = (await import('/js/entities.js')).ETYPES, MD = __g.mdb, out = { early: [], beast: [], mism: [], fast: [], slowHum: [] };
      for (const R of OB.ROWS) {
        const T = E[R.id], B = E[R.b], hum = MD.META[R.b].humanoidness || 0, sk = (T.mab || []).filter((m) => m.startsWith('sk'));
        if ((sk.length || (R.sk || []).length) && R.lv < OB.SKILL_LV) out.early.push(R.id);
        if ((R.sk || []).length && hum < OB.HUM.min) out.beast.push(R.id);
        const want = (R.sk || []).filter((s) => OB.SKILLS[s].abil).map((s) => OB.SKILLS[s].id).sort().join(), feat = (R.sk || []).find((s) => OB.SKILLS[s].feat);
        if (want !== sk.sort().join() || (feat && T.feat?.kind !== OB.SKILLS[feat].feat)) out.mism.push(R.id);
        if (hum >= OB.HUM.min && R.lv >= 150 && !(T.speed > B.speed * 1.1)) out.fast.push(R.id);
        if ((hum < OB.HUM.min || R.lv <= OB.HUM.from) && Math.abs(T.speed - B.speed) > .011) out.slowHum.push(R.id);
      }
      return out;
    });
    ok('4. no species under level 60 has a skill, no beast has one', K.early.length === 0 && K.beast.length === 0, K);
    ok('4. every listed skill is on its monster (moves and feats)', K.mism.length === 0, K.mism);
    ok('4. humanoids are faster with level (+10% and more from 150), beasts and low levels keep their speed', K.fast.length === 0 && K.slowHum.length === 0, { fast: K.fast, slow: K.slowHum });
    // live: each skill fires with its telegraph on the ground
    const fire = (id, sk, dist, setup) => page.evaluate(async ({ id, sk, dist, setup }) => {
      const g = __g, p = g.player.pos;
      for (const e of g.enemies) if (!e.dead) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead);
      const yaw = g.player.facing, x = p.x + Math.sin(yaw) * dist, z = p.z + Math.cos(yaw) * dist;
      const e = g.spawnEnemy(id, x, z, { spawnFx: false });
      let ally = null;
      if (setup === 'hurtAlly') { ally = g.spawnEnemy('obTrikHoplite', x + 1.5, z, { spawnFx: false }); ally.hp = Math.round(ally.maxHp * .4); ally.pack = e.pack = 'testpack'; ally.sightK = 0; ally.aggro = 0; }
      for (const m of e.mabs) m.cd = m.def === e.mabs.find((q) => q.id === sk)?.def ? 0 : 99;
      e.featCd = 99; e.rcd = 99; e.lcd = 99; e.state = 'chase'; e.sightK = 1; e.aggro = 40;
      const has = e.mabs.some((m) => m.id === sk), hp0 = ally?.hp ?? 0;
      let seen = null; const t0 = performance.now();
      while (performance.now() - t0 < 90000) {
        await new Promise((r) => setTimeout(r, 100));
        if (e.mabS?.m.id === sk && !seen) seen = { tele: !!e.mabS.tele || e.mabS.A.kind === 'howl', kind: e.mabS.A.kind, wind: e.mabS.A.wind };
        if (seen && !e.mabS) break;
        if (e.dead) break;
        for (const m of e.mabs) if (m.id === sk && !seen) m.cd = 0;
      }
      const res = { has, seen, healed: ally ? ally.hp - hp0 : null, level: e.level };
      for (const q of g.enemies) if (!q.dead) q.dispose(); g.enemies = g.enemies.filter((q) => !q.dead);
      return res;
    }, { id, sk, dist, setup });
    const bash = await fire('obTrikHoplite', 'skBash', 2.2);
    ok('4. a level-63 Trikkan Hoplite bashes with its shield, a cone telegraph first', bash.has && bash.seen?.kind === 'gust' && bash.seen.tele && bash.seen.wind >= .6, bash);
    const charge = await fire('obPhalangite', 'skCharge', 7);
    ok('4. a level-80 Macedonian Phalangite charges down a lane it marks first', charge.has && charge.seen?.kind === 'trample' && charge.seen.tele && charge.seen.wind >= .9, charge);
    const heal = await fire('obCorybant', 'skHeal', 5, 'hurtAlly');
    ok('4. a level-62 Corybant heals a hurt ally', heal.has && heal.seen?.kind === 'howl' && heal.healed > 0, heal);
    const low = await page.evaluate(() => { const g = __g, p = g.player.pos, e = g.spawnEnemy('obSpartos', p.x + 4, p.z, { spawnFx: false }), r = { level: e.level, mabs: e.mabs.map((m) => m.id), hum: g.mdb.META.deserter.humanoidness }; e.dispose(); g.enemies = g.enemies.filter((q) => !q.dead); return r; });
    ok('4. a level-28 Spartos (a humanoid under 60) has no skill', low.level === 28 && !low.mabs.some((m) => m.startsWith('sk')) && low.hum >= .6, low);
  }
  await ctx.close();
}

// ======================================================== 5. two pages: the same monsters, one runner
if (want('shared')) {
  const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' }, NAME = { A: 'Alkmene', B: 'Bias' };
  const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {};
  const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
  const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
  const bus = (name, m) => {
    const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
    if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
    else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
    else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
    else if (m.t === 'bc') for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
  };
  const rpc = (name, fn, a) => {
    if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
    if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
    if (fn === 'rt_guilds') return [];
    return null;
  };
  const STUB = ({ me, name }) => {
    if (!/^https?:$/.test(location.protocol)) return;
    const bus = (m) => window.__bus(m);
    class FakeCh {
      constructor(sock, topic, opts) { this.sock = sock; this.topic = topic; this.opts = opts; this.hs = []; this.state = {}; this.st = 'closed'; }
      on(type, filter, cb) { this.hs.push([type, filter, cb]); return this; }
      subscribe(cb) { this.cb = cb; this.sock.chans.add(this); this.join(); return this; }
      join() { if (this.sock.down) return; bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (this.sock.down || !this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); }
      async send({ event, payload }) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
      async track(meta) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
      presenceState() { return this.state; }
      in(m) { if (this.st !== 'joined') return; if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload }); if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); } }
    }
    class FakeRC {
      constructor() { this.chans = new Set(); this.down = false; window.__sock = this; }
      async setAuth() {}
      channel(topic, opts) { return new FakeCh(this, topic, opts); }
      removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
      disconnect() { for (const c of [...this.chans]) this.removeChannel(c); }
      isConnected() { return !this.down; }
      connect() { this.down = false; }
    }
    window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
    (async () => {
      const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
      Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
      R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
      R.RT.rejoin = 3000; R.RT.heal = 1000;
    })();
  };
  const open2 = async (name, q) => {
    const P = await openPage(PORT, q, async (ctx) => { await ctx.exposeBinding('__bus', (src, m) => bus(name, m)); await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a)); await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] }); });
    pages[name] = P.page; return P;
  };
  const [A, B] = await Promise.all([open2('A', '&mode=online&lvl=40&story=ch2&place=elaia&hour=11&dx=45&dz=10'), open2('B', '&mode=online&lvl=40&story=ch2&place=elaia&hour=11&dx=49&dz=12')]);
  await Promise.all([ready(A.page), ready(B.page)]);
  await A.page.evaluate(() => { __g.godmode = true; }); await B.page.evaluate(() => { __g.godmode = true; });
  const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id) && __g.netAuth), other, 240);
  ok('5. both pages see each other, the authority layer is in', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));
  const SPOT = await A.page.evaluate(async () => { const T = await import('/js/terrain.js'), MS = await import('/js/online/mobspots.js'); const e = T.PLACES.korinthos; const all = MS.allSpots().filter((q) => !q.minor && Math.hypot(q.x - e.x, q.z - e.z) > 250 && Math.hypot(q.x - e.x, q.z - e.z) < 700); const q = all[Math.floor(all.length / 2)]; return { x: q.x, z: q.z }; });
  const SEC = Math.floor(Date.now() / 1000);
  const fill = (P, dx, wake = true) => P.page.evaluate(async ({ x, z, sec, dx, wake }) => {
    const g = __g, S = g.spawner, Z = await import('/js/online/zonecount.js'); Z.fakePlayers(2); S.spots.clock = () => sec;
    for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); S.spots.state.clear(); S.safe = null;
    g.teleport(x + dx, z); g.player.pos.set(x + dx, g.world.ground(x + dx, z), z);
    if (wake) { const net = S.spots.net, others = net?.others; if (net) net.others = () => []; for (let i = 0; i < 60; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); } if (net) net.others = others; }
    return true;
  }, { ...SPOT, sec: SEC, dx, wake });
  await fill(A, 0); await fill(B, 4);
  await sleep(6000);
  const list = (P) => P.page.evaluate(({ x, z }) => __g.enemies.filter((e) => e.netId && !e.dead && Math.hypot(e.pos.x - x, e.pos.z - z) < 90).map((e) => ({ id: e.netId, ty: e.type, lv: e.level, ob: !!e.T.obBand, copy: !!e._netSpawned })).sort((a, b) => (a.id < b.id ? -1 : 1)), SPOT);
  const [la, lb] = await Promise.all([list(A), list(B)]);
  const key = (r) => r.id + '|' + r.ty + '|' + r.lv, sa = new Set(la.map(key)), sb = new Set(lb.map(key));
  ok('5. the same spot: the same bestiary monsters (name, kind, level) on both pages', la.length >= 3 && la.every((r) => r.ob) && (() => { const B = new Map(lb.map((r) => [r.id, r])), both = la.filter((r) => B.has(r.id)); return both.length >= 3 && both.length >= la.length * .8 && both.every((r) => key(r) === key(B.get(r.id))); })(), { n: [la.length, lb.length], notOb: la.filter((r) => !r.ob).slice(0, 4), onlyA: la.filter((r) => !sb.has(key(r))).slice(0, 4), onlyB: lb.filter((r) => !sa.has(key(r))).slice(0, 4) });
  // (the pages stand 4 m apart, so a spot at the edge of one's wake range may be up on one page only: the same ids must be the same
  // monsters, and most must be on both)
  // a page that never woke the spot (B, moved off and back without its own fill) builds them from A's word
  await B.page.evaluate(({ x, z }) => { const g = __g; for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); g.spawner.spots.state.clear(); g.spawner.spots.tick = () => {}; g.teleport(x + 6, z); }, SPOT);
  const got = await until(B.page, (n) => __g.enemies.filter((e) => e._netSpawned && !e.dead).length >= n, Math.min(3, la.length), 120);
  const lb2 = await list(B), copies = lb2.filter((r) => r.copy);
  ok('5. a page that did not wake it builds the same species at the same levels from the runner\'s word', got && copies.length >= 3 && copies.every((r) => r.ob && sa.has(key(r))), { copies: copies.slice(0, 6), got });
  await A.ctx.close(); await B.ctx.close();
}

// ======================================================== 6. the campaign: as on master
if (want('campaign')) {
  const fp = async (port) => {
    const { page, ctx } = await openPage(port, '&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11');
    await ready(page);
    const F = await page.evaluate(async () => {
      const g = __g, T = await import('/js/terrain.js'), M = await import('/js/mlevels.js'), E = (await import('/js/entities.js')).ETYPES, RP = await import('/js/rpg.js');
      const r = M.rng('campaign-fp'), picks = [];
      for (let k = 0; k < 120; k++) { const x = (r() - .5) * T.HALF * 1.6, z = (r() - .5) * T.HALF * 1.6; if (!T.inWorld(x, z) || T.heightAt(x, z) < 1.2) continue; const b = T.biomeAt(x, z, T.heightAt(x, z), 0); const e = g.spawner.pick(b, k % 3 === 0, x, z, r); picks.push([e?.[0], e?.[2], e?.[3], g.spawner.eliteAt(x, z, b), RP.monsterLevel(x, z, g.stage), g.mdb.packLevels(e?.[0] || 'wolf', x, z, g.stage, 3, 'fp' + k).levels.join()]); }
      const caves = (g.caves || []).slice(0, 20).map((c) => { const D = g.mdb.caveConfig(c, g.stage); return [c.id, D.pool.join(), D.min, D.max]; });
      const types = Object.keys(E).sort();
      return { picks, caves, nTypes: types.length, ob: types.filter((t) => E[t].obBand || E[t].fixedLv).length, obest: !!g.obest, stats: ['wolf', 'deserter', 'boar', 'cyclops'].map((t) => [t, E[t].hp, E[t].dmg, E[t].speed, E[t].height]) };
    });
    await ctx.close();
    return F;
  };
  const [br, ms] = [await fp(PORT), await fp(PORT + 1)];
  ok('6. the campaign has no bestiary (no types, no hooks)', !br.obest && br.ob === 0 && br.nTypes === ms.nTypes, { obest: br.obest, ob: br.ob, types: [br.nTypes, ms.nTypes] });
  const diff = br.picks.map((p, i) => JSON.stringify(p) === JSON.stringify(ms.picks[i]) ? null : [i, p, ms.picks[i]]).filter(Boolean);
  ok('6. the campaign\'s picks, elites and levels are the master\'s, draw for draw', br.picks.length > 40 && diff.length === 0 && br.picks.length === ms.picks.length, { n: br.picks.length, diff: diff.slice(0, 3) });
  ok('6. the campaign\'s caves and monster stats are the master\'s', JSON.stringify(br.caves) === JSON.stringify(ms.caves) && JSON.stringify(br.stats) === JSON.stringify(ms.stats), { caves: br.caves.length });
}

ok('no page errors', allErrors.length === 0, allErrors.slice(0, 3));
console.log(`ONLINE BESTIARY: ${pass} passed, ${fail} failed`);
await browser.close(); for (const s of servers) s.close();
process.exit(fail ? 1 : 0);
