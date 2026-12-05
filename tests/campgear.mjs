// Roy 03.12 (CAMPAIGN ONLY, campgear: the campaign's own weapons and sets, js/campgear.js). One campaign page and one online page:
//   PORT=9903 node tests/campgear.mjs
// Campaign: the 60 weapons and 180 set pieces registered (hidden from every list of the catalog), each with its icon and model;
// the chapter rewards paid once per save, the side errands', the monsters', the chests' and the Mimic's cave's; no catalog weapon
// from a drop, a chest, a quest's forge or a shop; the weaponsmith sells the chapters' shop weapons, the armourer the shop sets;
// the set bonuses and the weapons' own passives work; a CAM weapon in hand. Online: the online data hash is the same on master
// (MASTER=<dir> or a git archive of master in the scratchpad) and on this branch, and nothing of campgear is there.
import { serve, ROOT, ok, tally, noDraw, browserUp, openGame, masterTree } from './jobs_testkit.mjs';
import path from 'node:path';
import os from 'node:os';

const PORT = +(process.env.PORT || 9903);
const MASTER = process.env.MASTER || await masterTree('master', path.join(process.env.TMPDIR || os.tmpdir(), 'campgear-master'));
const browser = await browserUp();

// ---------------------------------------------------------------------------------------------- the campaign
{
  const srv = await serve(ROOT, PORT);
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=14&god=1&story=ch5&place=elaia&hour=11&diff=hero`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
  await noDraw(page);
  const R = await page.evaluate(async () => {
    const g = __g, H = g.hero, CG = g.campGear, out = {};
    const Wm = await import('/js/weapons.js'), D = await import('/js/drops.js'), C = await import('/js/catalog.js');
    out.installed = !!CG;
    if (!CG) return out;
    const wid = CG.W.map((d) => d.id), pid = CG.S.flatMap((s) => ['HELMET', 'ARMOR', 'BOOTS'].map((k) => `${s.id}_${k}`));
    out.nW = wid.filter((id) => Wm.WEAPONS[id]).length; out.nP = pid.filter((id) => Wm.GEAR[id]).length;
    out.hidden = !Object.keys(Wm.WEAPONS).some((k) => /^CAM_/.test(k)) && !Object.keys(Wm.GEAR).some((k) => /^CAM_/.test(k));
    out.icons = 0; for (const id of wid) if (/^data:image/.test(String(await Wm.iconFor(id)))) out.icons++;
    out.setIcons = CG.S.filter((s) => Wm.EXTRA_ICONS[s.id]).length;
    // models: every weapon and piece builds; the meshes of the biggest (one rig part each, batched like every weapon)
    // (the rig batch draws a held weapon as one merged mesh per material: rigbatch.js; so its materials are its draw calls)
    let wMax = 0, wBad = [], pMax = 0, pBad = [], wMat = 0;
    const count = (o) => { let n = 0; o?.traverse?.((m) => { if (m.isMesh) n++; }); return n; };
    const mats = (o, s) => { o?.traverse?.((m) => { if (m.isMesh && !m.userData?.outline) s.add(m.material); }); return s; };
    for (const id of wid) { try { const m = Wm.makeWeapon(id); const n = Math.max(count(m.right), count(m.left)); if (!n) wBad.push(id); wMax = Math.max(wMax, n); wMat = Math.max(wMat, mats(m.left, mats(m.right, new Set())).size); } catch (e) { wBad.push(id + ':' + e.message); } }
    for (const id of pid) { try { const n = count(Wm.makeGearModel(id)); if (!n) pBad.push(id); pMax = Math.max(pMax, n); } catch (e) { pBad.push(id + ':' + e.message); } }
    let cMax = 0, cMat = 0; for (const id of Object.keys(Wm.WEAPONS)) { try { const m = Wm.makeWeapon(id); cMax = Math.max(cMax, count(m.right), count(m.left)); cMat = Math.max(cMat, mats(m.left, mats(m.right, new Set())).size); } catch { /* */ } }
    Object.assign(out, { wMax, wBad, pMax, pBad, cMax, wMat, cMat });
    // levels: no chapter reward is out of a story-only player's reach (5-20: 14 or 15)
    out.maxLvl = Math.max(...CG.W.map((d) => d.lvl), ...CG.S.map((d) => d.lvl));
    out.rewards = CG.W.filter((d) => d.reward).length;
    out.perCh = [...Array(20)].map((_, i) => CG.W.filter((d) => d.ch === i + 1).length).join('');
    out.setsPerCh = [...Array(20)].map((_, i) => CG.S.filter((d) => d.ch === i + 1).length).join('');
    // strength: a later chapter's weapon is never weaker at her level; the tooltip's numbers follow her level
    const dmgAt = (id) => Wm.WEAPONS[id].dmg;
    const rew = CG.W.filter((d) => d.reward).sort((a, b) => a.ch - b.ch).map((d) => CG.tierK(d));
    out.ladder = rew.every((k, i) => !i || k >= rew[i - 1]);
    const d14 = dmgAt('CAM_W001'); H.level = 20; const d20 = dmgAt('CAM_W001'); H.level = 14; out.attuned = d20 > d14;
    // ---- the sources. Chapter rewards: the story at chapter 8 (stubbed): chapters 1-7 paid, once
    const st = g.story, chN0 = st.chN.bind(st); st.chN = () => 8;
    CG.poll(); const got1 = CG.log.filter((x) => x.startsWith('reward:')).length; CG.poll(); CG.poll();
    const got2 = CG.log.filter((x) => x.startsWith('reward:')).length;
    out.rew = [got1, got2, CG.W.filter((d) => d.reward && d.ch <= 7).every((d) => H.weapons.includes(d.id))];
    // a chapter's side errand (chapter 6: c6_q1 its quest weapon), once
    st.done.add('c6_q1'); CG.poll(); CG.poll();
    const q6 = CG.W.find((d) => d.ch === 6 && d.src === 'quest');
    out.quest = [!!q6 && CG.log.filter((x) => x === 'quest:' + q6.id).length, CG.state().got[q6?.id]];
    // monster drops: the pity at 30 at the latest
    const e0 = { pos: { x: g.player.pos.x + 3, z: g.player.pos.z }, maxHp: 10, hp: 0 };
    const md0 = CG.log.filter((x) => x.startsWith('monster:')).length; for (let i = 0; i < 31; i++) CG.onKill(e0);
    out.mdrop = CG.log.filter((x) => x.startsWith('monster:')).length - md0;
    // a chapter's boss (5-20: campaign/chapter.js C.boss calls bossDone)
    CG.bossDone(6, e0.pos); CG.bossDone(6, e0.pos);
    out.boss = CG.log.filter((x) => x.startsWith('boss:') && /CAM_(W033|S\d+)/.test(x)).length;
    // chests: a plain one sometimes, the Mimic's cave always (while a monster-drop weapon is left)
    out.chestMimic = D.chestWeapon(8, () => .99, 14, false, { mimicDen: true });
    out.chestPlain = D.chestWeapon(8, () => .99, 14, false, {});
    out.mimicCave = (() => { const c = CG.mimicCave(); return c ? { den: !!c.mimicDen, name: c.name?.en, id: c.id } : null; })();
    // no catalog weapon: drops, kills, bosses, a quest's forge, the shelves
    let wDrops = 0; for (let i = 0; i < 400; i++) { const id = D.dropItem(5 + (i % 30), i % 3, Math.random, { heroLvl: 30 }); if (Wm.WEAPONS[id] || (Wm.forgedWeapon(id) && Wm.forgedWeapon(id).style)) wDrops++; }
    let wKill = 0; for (let i = 0; i < 400; i++) wKill += D.killRoll(10, Math.random, i % 2 === 0).filter((x) => x.kind === 'weapon').length;
    let wBoss = 0; for (let i = 0; i < 100; i++) for (const [id] of D.bossDrops('boss', 20, Math.random, 20)) if (Wm.forgedWeapon(id)?.style) wBoss++;
    out.noCatalog = { wDrops, wKill, wBoss };
    // the shops of every town: the weaponsmith only CAM weapons (and shields), the armourer the shop sets first, the trader no weapon
    let smith = 0, smithBad = [], arm = 0, armSets = new Set(), tradeW = 0, towns = 0;
    for (const S of g.poiTowns || []) {
      towns++;
      for (const o of g.shops.stock({ role: 'weaponsmith', place: S.id, S, key: 'weaponsmith' })) if (o.kind === 'weapon') { if (/^CAM_W/.test(o.id)) smith++; else smithBad.push(o.id); }
      for (const o of g.shops.stock({ role: 'armourer', place: S.id, S, key: 'armourer' })) if (/^CAM_S/.test(o.id)) { arm++; armSets.add(o.id.replace(/_(HELMET|ARMOR|BOOTS)$/, '')); }
      for (const o of g.shops.stock({ role: 'trader', place: S.id, S, key: 'trader' })) if (o.kind === 'weapon') tradeW++;
    }
    out.shops = { towns, smith, smithBad: smithBad.slice(0, 5), arm, armSets: [...armSets], tradeW, shopW: CG.shopWeapons().map((d) => d.id) };
    // a whole set on her: its 2- and 3-piece bonuses (CAM_S003: +4% damage, +5% heavy blows)
    const pw0 = H.stats.power; const ids = ['HELMET', 'ARMOR', 'BOOTS'].map((k) => 'CAM_S003_' + k);
    for (const id of ids) if (!H.gearOwned.includes(id)) H.gearOwned.push(id);
    const gear0 = { ...H.gear }; H.gear.head = ids[0]; H.gear.body = ids[1]; H.gear.feet = ids[2];
    const ws = CG.wornSets(H); out.set = { worn: ws, pkg: H.equip.pkg.power, power: [pw0, H.stats.power] };
    Object.assign(H.gear, gear0);
    // a CAM weapon in her hands: its passive procs (W002: every third landed blow slows)
    if (!H.weapons.includes('CAM_W002')) H.weapons.push('CAM_W002');
    H.weapon = 'CAM_W002'; H._wK = null; g.player.equip?.('CAM_W002');
    const e = g.spawnEnemy('skeleton', g.player.pos.x + 2, g.player.pos.z, { level: 14, night: false, spawnFx: false, frozen: true });
    for (let i = 0; i < 9; i++) { g.items.post(e, 20, {}); g.time += 9; }
    out.proc = g.items.stats['cam:slow'] || 0;
    out.W = { dmg: H.W.dmg, style: H.W.style, can: H.canWield ? H.canWield('CAM_W002') : null };
    try { e.dispose(); } catch { e.dead = true; }
    // an optional find is sold and dropped like any find; a chapter's reward is a keepsake (as the story's gifts)
    H.weapon = 'village_spear'; H._wK = null; g.player.equip?.('village_spear');
    if (!H.weapons.includes('CAM_W027')) g.give('CAM_W027', 1, true);
    out.toss = { find: g.toss.tossBlock('CAM_W027'), findDear: g.toss.valuable('CAM_W031'), reward: g.toss.tossBlock('CAM_W021'), piece: g.toss.tossBlock('CAM_S003_HELMET') };
    st.chN = chN0;
    return out;
  });
  ok('campgear installed in the campaign', R.installed);
  ok('60 weapons and 180 set pieces registered', R.nW === 60 && R.nP === 180, `${R.nW} / ${R.nP}`);
  ok('... hidden from every list of the catalog (not enumerable)', R.hidden);
  ok('every weapon has its icon, every set its emblem', R.icons === 60 && R.setIcons === 60, `${R.icons} / ${R.setIcons}`);
  ok('every weapon model builds', !R.wBad.length, R.wBad.slice(0, 5).join(', '));
  ok('every set piece model builds', !R.pBad.length, R.pBad.slice(0, 5).join(', '));
  ok("a weapon model is no heavier than the catalog's own (parts a hand, materials)", R.wMax <= R.cMax && R.wMat <= R.cMat, `CAM max ${R.wMax} parts a hand, ${R.wMat} materials; catalog ${R.cMax}, ${R.cMat}`);
  ok('3 weapons and 3 sets per chapter, one reward per chapter', /^3{20}$/.test(R.perCh) && /^3{20}$/.test(R.setsPerCh) && R.rewards === 20, `${R.perCh} ${R.setsPerCh} ${R.rewards}`);
  ok('no item needs more than the last chapter\'s power, 26 (Roy 05.12: an item opens with its chapter, campttk.js POWER)', R.maxLvl <= 26, R.maxLvl);
  ok("each chapter's reward at least as strong as the one before", R.ladder);
  ok('a weapon grows with her level', R.attuned);
  ok('chapter rewards 1-7 paid once at chapter 8', R.rew[0] === 7 && R.rew[1] === 7 && R.rew[2], R.rew);
  ok("a chapter's side errand pays its weapon once", R.quest[0] === 1 && R.quest[1] === 1, R.quest);
  ok('a monster drop by the 30th kill at the latest', R.mdrop >= 1, R.mdrop);
  ok("the chapter's boss pays its weapon and its set once", R.boss === 2, R.boss);
  ok("the Mimic's cave: a cave of the world, its chest always a campaign weapon", R.mimicCave?.den && R.mimicCave.name === "The Mimic's Cave" && /^CAM_W/.test(R.chestMimic || ''), JSON.stringify(R.mimicCave) + ' ' + R.chestMimic);
  ok('a plain chest that misses its roll pays no weapon', R.chestPlain === null, R.chestPlain);
  ok('no catalog weapon from drops, kills or bosses', !R.noCatalog.wDrops && !R.noCatalog.wKill && !R.noCatalog.wBoss, R.noCatalog);
  ok('weaponsmiths sell only campaign weapons', R.shops.smith > 0 && !R.shops.smithBad.length, R.shops);
  ok('armourers sell the shop sets of the reached chapters', R.shops.arm >= 9 * R.shops.towns && R.shops.armSets.length === 3, R.shops.armSets);
  ok('traders sell no weapon in the campaign', R.shops.tradeW === 0, R.shops.tradeW);
  ok('a whole set: its bonuses count', R.set.worn.atk > 0 && R.set.worn.stagger > 0 && R.set.power[1] > R.set.power[0], R.set);
  ok("a campaign weapon's passive procs", R.proc >= 2, R.proc);
  ok('a campaign weapon in her hands', R.W.dmg > 0 && R.W.style, R.W);
  ok('an optional find can be thrown away and an epic one asks first; a chapter reward is kept', R.toss.find === null && R.toss.findDear === true && R.toss.reward && R.toss.piece === null, R.toss);
  ok('no page errors (campaign)', errors.length === 0, errors[0]?.slice(0, 300) || '');
  await ctx.close(); srv.close?.();
}

// ---------------------------------------------------------------------------------------------- online: as on master
const onlineHash = async (dir, port, label) => {
  const srv = await serve(dir, port);
  const { page, ctx, errors } = await openGame(browser, port, { mode: 'online', lvl: 40, label, draw: false });
  const h = await page.evaluate(async () => {
    const g = __g, Wm = await import('/js/weapons.js'), D = await import('/js/drops.js');
    let s = 0; const mix = (str) => { for (let i = 0; i < str.length; i++) s = (Math.imul(s, 31) + str.charCodeAt(i)) | 0; };
    const W = Object.keys(Wm.WEAPONS).sort(); for (const k of W) { const w = Wm.WEAPONS[k]; mix(k + w.dmg + w.speed + w.minLevel + w.style); }
    const G = Object.keys(Wm.GEAR).sort(); for (const k of G) mix(k + JSON.stringify(Wm.GEAR[k].bonus || {}) + Wm.GEAR[k].minLevel);
    const cam = Object.getOwnPropertyNames(Wm.WEAPONS).concat(Object.getOwnPropertyNames(Wm.GEAR)).filter((k) => /^CAM_/.test(k)).length;
    let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
    const drops = []; for (let i = 0; i < 200; i++) drops.push(D.dropItem(5 + (i % 60), i % 3, rnd, { heroLvl: 60 })); mix(drops.join());
    seed = 9; const ch = []; for (let i = 0; i < 50; i++) ch.push(String(D.chestWeapon(20, rnd, 40))); mix(ch.join());
    const shops = []; for (const S of (g.poiTowns || []).slice(0, 4)) for (const role of ['weaponsmith', 'armourer']) shops.push(g.shops.stock({ role, place: S.id, S, key: role }).map((o) => o.id + ':' + (o.price?.[0]?.n ?? '')).join());
    mix(shops.join('|'));
    return { hash: s, nW: W.length, nG: G.length, cam, campGear: !!g.campGear };
  });
  await ctx.close(); srv.close?.();
  return { ...h, errors };
};
const A = await onlineHash(ROOT, PORT + 1, 'branch'), B = await onlineHash(MASTER, PORT + 2, 'master');
ok('online: nothing of campgear there', A.cam === 0 && !A.campGear, A);
ok('online: weapons, gear, drops, chests and shops hash as on master', A.hash === B.hash && A.nW === B.nW && A.nG === B.nG, `branch ${A.hash} (${A.nW}/${A.nG}) master ${B.hash} (${B.nW}/${B.nG})`);
ok('no page errors (online)', !A.errors.length, A.errors[0]?.slice(0, 300) || '');
await browser.close();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
