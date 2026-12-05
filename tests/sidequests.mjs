// Roy 05.12 (CAMPAIGN ONLY): the side quests between the chapters and after chapter 20 (js/sidequests.js, js/sidequests_data.js;
// design /mnt/project-files/serpents-oath/sidequests-0512/SIDEQUESTS.md).
//   data    every qs_ quest: its gate is a real story beat and the power of that chapter (campttk.js POWER), every after-game arc
//           is gated on c20_end, its flags and varied words name real choice flags / beats, its steps use a kind quests.js runs,
//           its items exist, its rewards exist (drachmas, relics, the side pieces of campgear X, keepsakes, titles, mounts) and carry
//           no EXP; the side pieces sit at their chapter's strength, below that chapter's story reward
//   page    campaign: every quest installed, every giver and talk person has a home in its town, a side quest offers 0 EXP, the
//           after-game arcs open only once c20_end is done, the campfire promise picks one of three by cf_campfire_memory, the
//           Heroes' Trial cape is graded by the save's tier, a finished quest gives its keepsake / title / piece (a full satchel
//           keeps the piece owed), titles and keepsakes survive a save and a load (the flags and the quests as startGame reads
//           them), the quest log lists them, the race title, the world props (hound, shelf) and their draw count
//   online  nothing of it: no qs_ quest, item, title or side piece; the quest table hashes as on master
//   PORT=9893 node tests/sidequests.mjs        (serves this folder itself and master's tree; one Chromium; run under flock /tmp/chrome.lock)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve, ROOT, ok, tally, browserUp, noDraw, openGame, masterTree } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9893), MREF = process.env.MREF || 'a0ec30f3';
// ---------------------------------------------------------------------------------------------- data (node)
const D = await import(path.join(ROOT, 'js/sidequests_data.js'));
const src = ['js/story.js', 'js/isle.js', ...fs.readdirSync(path.join(ROOT, 'js/campaign')).map((f) => 'js/campaign/' + f)].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
const KINDS = new Set(['kill', 'collect', 'chest', 'use', 'find', 'visit', 'talk', 'return']);
const POWER = [1, 3, 5, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
const chOf = (beat) => (beat ? +/^c(\d+)_/.exec(beat)?.[1] : 0); // (no beat: open from the start, chapter 0)
const between = D.QS.filter((q) => q.story !== 'c20_end'), post = D.QS.filter((q) => q.story === 'c20_end');
console.log(`quests: ${D.QS.length} (between ${between.length}, after chapter 20 ${post.length}), keepsakes ${Object.keys(D.KEEP).length}, titles ${Object.keys(D.TITLES).length}`);
ok('every quest id is qs_ and unique', D.QS.every((q) => q.id.startsWith('qs_')) && new Set(D.QS.map((q) => q.id)).size === D.QS.length);
ok('every gate is a story beat the campaign really sets', D.QS.every((q) => !q.story || src.includes(`'${q.story}'`)), D.QS.filter((q) => q.story && !src.includes(`'${q.story}'`)).map((q) => q.id));
ok("every gate's level is the power after its chapter (POWER[ch + 1])", D.QS.every((q) => q.lvl === POWER[Math.min(20, chOf(q.story) + 1)]), D.QS.filter((q) => q.lvl !== POWER[Math.min(20, chOf(q.story) + 1)]).map((q) => [q.id, q.lvl]));
ok('the after-game arcs are gated on c20_end (and only they)', post.length >= 6 && between.every((q) => chOf(q.story) < 20) && post.every((q) => q.lvl === POWER[20]), post.length);
ok('"after" names quests that exist', D.QS.every((q) => (q.after || []).every((a) => D.QS.some((x) => x.id === a))));
const flagOk = (k) => k === 'sq_keep20' || (k.startsWith('cf_') && src.includes(k));
ok('flags and varied words name real choice flags / beats', D.QS.every((q) => (!q.flag || flagOk([].concat(q.flag)[0])) && (!q.vary || (q.vary.flag ? flagOk(q.vary.flag) : src.includes(`'${q.vary.beat}'`)))));
ok('every step uses a kind quests.js runs', D.QS.every((q) => q.steps.every((s) => KINDS.has(s.k))), D.QS.flatMap((q) => q.steps.filter((s) => !KINDS.has(s.k)).map((s) => q.id + ':' + s.k)));
ok('no EXP in any reward', D.QS.every((q) => !q.reward.exp && !('exp' in q.reward)));
ok('no skill or ultimate in any reward (coordinator 05.12: the skills are being replaced)', D.QS.every((q) => !q.reward.skill && !q.reward.ult));
ok('every keepsake / title a reward names exists', D.QS.every((q) => (q.reward.keep || []).every((k) => D.KEEP[k]) && (!q.reward.title || D.TITLES[q.reward.title])));
ok('Hebrew and English on every quest, keepsake and title', [...D.QS.flatMap((q) => [q.title, q.offer, ...(q.noReturn ? [] : [q.done]), ...q.steps.map((s) => s.text).filter(Boolean)]), ...Object.values(D.KEEP).flatMap((k) => [k.name, k.text]), ...Object.values(D.TITLES).map((x) => x.name)].every((o) => o && o.he && o.en && o.he !== o.en));

// ---------------------------------------------------------------------------------------------- campaign page
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
page.on('console', (m) => { if (m.type() === 'warning' && /sidequests/.test(m.text())) errors.push(m.text()); });
const OPEN = (q) => page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&god=1&place=elaia&hour=11&${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  .then(() => page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.campGear && __g.side, null, { timeout: 600000 })).then(() => noDraw(page));
await OPEN('story=ch2&diff=titan'); // (chapter 2: she is in the open world; chapter 7 opens in its stage, where the yard's features are not built)
const R = await page.evaluate(async () => {
  const g = __g, Q = await import('/js/quests.js'), W = await import('/js/weapons.js'), I = await import('/js/i18n.js'), D = await import('/js/sidequests_data.js'), H = g.hero, Qs = g.quests;
  const o = {};
  o.installed = D.QS.every((q) => Q.QUESTS.includes(q));
  o.noExp = D.QS.map((q) => Qs.rewardView(q)?.exp | 0).every((x) => x === 0) && D.QS.every((q) => (q.reward.exp | 0) === 0);
  // givers and talk people: a town that has a home for that trade (quests.js roleIn: else the elder)
  const homeOf = (who) => { const S = g.poiTowns?.find((t) => t.id === who.place); return !!S && !!g.npcHome?.(who.place, Qs.roleIn({ S }, who)); };
  o.giverBad = D.QS.filter((q) => !homeOf(q.giver)).map((q) => q.id + ':' + q.giver.place + '/' + q.giver.role);
  o.talkBad = D.QS.flatMap((q) => q.steps.filter((s) => s.k === 'talk' && !homeOf(s.who)).map((s) => q.id + ':' + s.who.place + '/' + s.who.role));
  o.faceBad = D.QS.filter((q) => q.face && !I.NAMES[q.face]?.n).map((q) => q.id);
  o.itemBad = D.QS.flatMap((q) => [...q.steps.filter((s) => s.item).map((s) => s.item), ...(q.reward.items || []).map((x) => x[0]), ...(q.take || []).map((x) => x[0])].filter((id) => !W.ITEMS[id] && !W.WEAPONS[id] && !W.GEAR[id]).map((id) => q.id + ':' + id));
  o.killBad = []; const BE = (await import('/js/bestiary.js')).BESTIARY; for (const q of D.QS) for (const s of q.steps) if (s.k === 'kill' && s.type && !BE[s.type]) o.killBad.push(q.id + ':' + s.type);
  const TP = await import('/js/terrain.js'); o.atBad = D.QS.flatMap((q) => q.steps.filter((s) => s.at && !TP.PLACES[s.at]).map((s) => q.id + ':' + s.at));
  // reward pieces: each exists (graded trial capes: three), each at most its chapter's story reward's strength
  const MO = await import('/js/mounts.js');
  const CG = g.campGear, X = CG.X, all = [...X.W, ...X.C, ...X.P];
  const gearIds = D.QS.flatMap((q) => [...(q.reward.gear && !q.reward.tierCape ? q.reward.gear : [])]);
  o.gearBad = gearIds.filter((id) => !W.WEAPONS[id] && !W.GEAR[id]);
  o.trialBad = D.QS.filter((q) => q.reward.tierCape).flatMap((q) => [0, 1, 2].map((gr) => CG.sideId(q.reward.tierCape, gr)).filter((id) => !W.GEAR[id]));
  o.mountBad = D.QS.filter((q) => q.reward.mount && !MO.MOUNTS[q.reward.mount]).map((q) => q.id + ':' + q.reward.mount);
  const bonusSum = (b) => Object.values(b || {}).reduce((a, v) => a + (typeof v === 'number' ? v : 0), 0);
  o.strength = X.W.map((d) => { const st = CG.W.find((x) => x.ch === d.ch && x.reward); return { id: d.id, ch: d.ch, made: !!W.WEAPONS[d.id], k: +CG.tierK(d).toFixed(4), story: st ? +CG.tierK(st).toFixed(4) : null, rar: [d.rarity, st?.rarity] }; }); // (tierK: the ladder; the kind's own swing is evened by CAT_DPS)
  o.notInPools = all.every((d) => d.src === 'side') && !CG.W.some((d) => d.src === 'side');
  // the after-game arcs: shut before c20_end, open after (the ones with no other gate)
  const free = D.QS.filter((q) => q.story === 'c20_end' && !(q.after || []).length && !q.flag).map((q) => q.id);
  o.postBefore = D.QS.filter((q) => q.story === 'c20_end').some((q) => Qs.available(q));
  g.story.done.add('c20_end'); g.syncPower?.(); o.postAfter = free.filter((id) => Qs.available(Q.QUESTS.find((q) => q.id === id))); o.postFree = free;
  // the between-chapters quests: open after their beat at their power (chapter 2 here)
  g.story.done.delete('c20_end'); g.syncPower?.();
  o.ch = g.story.chN?.(); o.gate = H.gateLevel ?? H.level;
  // N2: the campfire promise, one of three by cf_campfire_memory
  const pr = D.QS.filter((q) => q.id.startsWith('qs_promise')), done0 = new Set(g.story.done);
  for (const b of D.QS.map((q) => q.story)) g.story.done.add(b);
  o.promise = [1, 2, 3].map((v) => { g.flags.cf_campfire_memory = v; return pr.filter((q) => Qs.flagOk(q)).map((q) => q.id); });
  g.story.done = done0;
  // N5: the Heroes' Trial cape by the save's tier (titan here: Legendary)
  const tq = D.QS.find((q) => q.reward.tierCape); o.tier = g.camp?.id; o.trialGear = tq ? tq.reward.gear[0] : null; o.trialBase = tq?.reward.tierCape;
  return o;
});
console.log(JSON.stringify(R));
ok('every side quest is in the quest table (campaign)', R.installed);
ok('a side quest gives 0 EXP (offer and reward)', R.noExp);
ok('every giver has a home in its town', !R.giverBad.length, R.giverBad);
ok('every talk step\'s person has a home in its town', !R.talkBad.length, R.talkBad);
ok('every story face (N1) has a name', !R.faceBad.length, R.faceBad);
ok('every item a quest names exists', !R.itemBad.length, R.itemBad);
ok('every monster a kill step names exists', !R.killBad.length, R.killBad);
ok('every place a step names exists', !R.atBad.length, R.atBad);
ok('every reward piece exists (campgear X / the campaign gear)', !R.gearBad.length, R.gearBad);
ok("every Heroes' Trial cape exists in its three grades", !R.trialBad.length, R.trialBad);
ok('every reward mount exists (mounts.js)', !R.mountBad.length, R.mountBad);
ok('side weapons are below their chapter\'s story reward (tierK)', R.strength.every((x) => x.made && x.story > 0 && x.k < x.story), R.strength);
ok('side pieces are never in a shop, drop or chest pool (src side, outside campGear.W)', R.notInPools);
ok('after-game arcs are shut before c20_end', !R.postBefore);
ok('after-game arcs open once c20_end is done', R.postFree.length > 0 && R.postAfter.length === R.postFree.length, R.postAfter);
ok('N2: the campfire promise is one of three by the memory chosen', R.promise.every((l) => l.length === 1) && new Set(R.promise.map((l) => l[0])).size === 3, R.promise);
ok("N5: a TITAN save's trial cape is Legendary", R.tier === 'titan' && R.trialGear === R.trialBase + '_L', [R.tier, R.trialGear]);

// a finished quest: keepsake, title, piece; a full satchel keeps the piece owed; the race title; the world props
const F = await page.evaluate(async () => {
  const g = __g, Q = await import('/js/quests.js'), D = await import('/js/sidequests_data.js'), I = await import('/js/i18n.js'), H = g.hero, Qs = g.quests, S = g.side;
  const BY = (id) => Q.QUESTS.find((q) => q.id === id), o = {};
  const finish = (id) => { const q = BY(id); Qs.accept(q, null); Qs.complete(q); };
  const withPiece = D.QS.find((q) => q.reward.gear?.length && !q.reward.tierCape && q.reward.keep?.length);
  const d0 = H.count('drachma'); const fits = g.satchelFits; g.satchelFits = () => false; // (a full satchel)
  finish(withPiece.id); o.owed = S.owed(); o.has0 = H.count(withPiece.reward.gear[0]) + (H.gearOwned?.includes?.(withPiece.reward.gear[0]) ? 1 : 0) + (H.weapons?.some?.((w) => (w.id || w) === withPiece.reward.gear[0]) ? 1 : 0);
  g.satchelFits = fits; S.poll?.(); o.owedAfter = S.owed(); o.piece = withPiece.reward.gear[0];
  o.inBag = JSON.stringify(H.toJSON()).includes(withPiece.reward.gear[0]);
  o.gold = H.count('drachma') - d0; o.exp = Qs.done.has(withPiece.id);
  o.keeps = S.keeps(); o.keep0 = withPiece.reward.keep[0];
  const tq = D.QS.find((q) => q.reward.title && !q.reward.tierCape && !q.race); finish(tq.id); o.titles = S.titles(); o.title0 = tq.reward.title;
  o.wear = S.wear(o.titles.list[0].key);
  // the race (N7): under par -> "Faster Than the Message"
  const rq = D.QS.find((q) => q.race); Qs.accept(BY(rq.id), null); S.state().race[rq.id] = 5; Qs.complete(BY(rq.id)); o.fast = S.titles().list.some((x) => x.key === 'faster');
  // the world (N8): the hound and the shelf as features
  for (const id of D.QS.filter((q) => q.reward.world).map((q) => q.id)) finish(id);
  o.world = { ...S.state().world }; const P = S.props(); o.feat = { hound: !!P.hound, shelf: !!P.shelf };
  // the quest log: Keepsakes and Titles
  g.questLog.open('keep'); await new Promise((r) => setTimeout(r, 200));
  const el = document.getElementById('questlog'), hs = [...el.querySelectorAll('.qlh')].map((h) => h.textContent);
  o.log = { heads: hs, det: el.querySelector('.qldet .qltitle')?.textContent || '', dir: getComputedStyle(el).direction };
  g.questLog.close();
  // a save and a load: the flags and the quests as main.js saveRecord writes them and startGame reads them
  o.rec = JSON.parse(JSON.stringify({ flags: g.flags, quests: Qs.state() }));
  o.state = JSON.parse(JSON.stringify(S.state()));
  void I;
  return o;
});
console.log(JSON.stringify({ ...F, rec: undefined }));
ok('a full satchel: the piece waits (owed), none lost', F.owed.includes(F.piece) && F.has0 === 0, F.owed);
ok('room again: the owed piece goes into the satchel', !F.owedAfter.length && F.inBag, F.owedAfter);
ok('a finished quest gives its keepsake (n / N counted)', F.keeps.have.some((k) => k.id === F.keep0) && F.keeps.n >= 1 && F.keeps.of >= 20, F.keeps);
ok('a finished quest gives its title, worn first', F.titles.list.some((x) => x.key === F.title0) && F.titles.worn && F.wear, F.titles);
ok('N7: under par adds "Faster Than the Message"', F.fast);
ok('N8: the hound and the shelf are world features once earned', F.world.hound && F.world.shelf && F.feat.hound && F.feat.shelf, [F.world, F.feat]);
ok('the quest log lists Keepsakes (n / N) and Titles; open(keep) shows a keepsake', F.log.heads.some((h) => /^Keepsakes\d+ \/ \d+$/.test(h)) && F.log.heads.some((h) => /^Titles/.test(h)) && F.log.det.length > 0, F.log);
// the props: walk to the yard, count their draws
const P = await page.evaluate(async () => {
  const g = __g, S = await import('/js/story.js'), at = S.storySites().yd(-2, 2);
  g.teleport?.(at.x, at.z); g.world.updateFeatures(at.x, at.z, true); g.world.updateFeatures(at.x, at.z, true);
  await new Promise((r) => setTimeout(r, 400));
  const P = g.side.props(), cnt = (f) => { let n = 0; f?.built?.root?.traverse((o) => { if (o.isMesh && o.visible) n++; }); return n; };
  return { hound: cnt(P.hound), shelf: cnt(P.shelf), it: !!P.shelfIt };
});
console.log(JSON.stringify(P));
ok('the props are built and baked to a few draws (hound <= 8, shelf <= 10)', P.hound > 0 && P.hound <= 8 && P.shelf > 0 && P.shelf <= 10, P);
ok('the shelf can be used (opens the keepsakes)', P.it);
// a load: a fresh page, the record's flags and quests as startGame reads them (g.flags = sv.flags; new Quests(g, sv.quests))
await OPEN('story=ch7&diff=mortal');
const L2 = await page.evaluate(async (rec) => {
  const g = __g, Q = await import('/js/quests.js'); g.flags = rec.flags; g.quests = new Q.Quests(g, rec.quests);
  const S = g.side; return { keeps: S.keeps().have.map((k) => k.id), titles: S.titles().list.map((x) => x.key), worn: S.state().title, done: [...g.quests.done].filter((id) => id.startsWith('qs_')).length };
}, F.rec);
console.log(JSON.stringify(L2));
ok('keepsakes and titles survive a save and a load', JSON.stringify(L2.keeps) === JSON.stringify(F.state.keep) && JSON.stringify(L2.titles) === JSON.stringify(F.state.titles) && L2.worn === F.state.title && L2.done > 0, L2);
const T2 = await page.evaluate(async () => { const D = await import('/js/sidequests_data.js'), q = D.QS.find((x) => x.reward.tierCape); return q.reward.gear[0] === q.reward.tierCape; });
ok("N5: a MORTAL save's trial cape is Normal", T2);
ok('no page errors (campaign)', errors.length === 0, errors[0]?.slice(0, 300) || '');
await ctx.close(); srv.close?.();

// ---------------------------------------------------------------------------------------------- online: as on master
const MASTER = process.env.MASTER || await masterTree(MREF, path.join(process.env.TMPDIR || os.tmpdir(), 'sideq-master-' + MREF));
const online = async (dir, port, label) => {
  const s2 = await serve(dir, port);
  const { page: pg, ctx: c2, errors: er } = await openGame(browser, port, { mode: 'online', lvl: 40, label, draw: false });
  const h = await pg.evaluate(async () => {
    const g = __g, Q = await import('/js/quests.js'), W = await import('/js/weapons.js'), I = await import('/js/i18n.js');
    let s = 0; const mix = (str) => { for (let i = 0; i < str.length; i++) s = (Math.imul(s, 31) + str.charCodeAt(i)) | 0; };
    for (const q of Q.QUESTS) mix(JSON.stringify(q, (k, v) => (typeof v === 'function' ? 'fn' : v)));
    for (const id of Object.keys(W.ITEMS).sort()) mix(id + JSON.stringify(W.ITEMS[id], (k, v) => (typeof v === 'function' ? 'fn' : v)));
    mix(Object.keys(W.GEAR).sort().join()); mix(Object.keys(W.WEAPONS).sort().join()); // (NAMES: the online modules add theirs as they load, so only its sq_ keys are checked)
    return { hash: s, side: !!g.side, qs: Q.QUESTS.filter((q) => q.id.startsWith('qs_')).length, items: Object.keys(W.ITEMS).filter((id) => W.ITEMS[id].sideQuest).length, cam: !!(W.WEAPONS.CAM_W061 || W.GEAR.CAM_C001), names: Object.keys(I.NAMES).filter((k) => k.startsWith('sq_')).length, reward: typeof g.questReward };
  });
  await c2.close(); s2.close?.();
  return { ...h, errors: er };
};
const A = await online(ROOT, PORT + 1, 'branch'), B = await online(MASTER, PORT + 2, 'master');
console.log(JSON.stringify({ A: { ...A, errors: A.errors.length }, B: { ...B, errors: B.errors.length } }));
ok('online: no side quests, items, pieces, names or reward hook', !A.side && !A.qs && !A.items && !A.cam && !A.names && A.reward === 'undefined', A);
ok('online: the quest table, items, gear and weapons hash as on master', A.hash === B.hash, `branch ${A.hash} master ${B.hash}`);
ok('no page errors (online)', !A.errors.length, A.errors[0]?.slice(0, 300) || '');
await browser.close();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
