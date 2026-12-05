// Roy 05.12 (CAMPAIGN ONLY): no levels in the campaign (js/campttk.js POWER / syncPower, js/reqword.js).
//   Campaign page (story at chapter 7, no ?lvl=): her level is chapter 7's power, the HUD shows no level badge and no EXP bar, EXP
//   gives nothing, a requirement reads "Unlocks after chapter N", a chapter's campaign items open with the chapter, an older save's
//   higher level is kept as legacyLevel (what she could wield stays usable). Online page: levels as before.
// Roy 05.12 (skills by chapter): DIVINE PATHS (js/divine/) replaced the v4 gifts and lessons: a reward every chapter and a draft pick
//   before chapters 2-20; no skill she owns is level-locked; the temples sell no skill; the skills window never says "level".
//   PORT=9890 node tests/camp_nolevels.mjs        (serves this folder itself; one Chromium; run under flock /tmp/chrome.lock)
import { serve, ROOT, ok, tally, browserUp, openGame, noDraw } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9890);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&god=1&story=ch7&place=elaia&hour=11&diff=hero`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.campGear, null, { timeout: 600000 });
await noDraw(page);
await page.waitForFunction(() => __g.hero.level === 13, null, { timeout: 30000 }).catch(() => {});
const R = await page.evaluate(async () => {
  const g = __g, H = g.hero, TT = await import('/js/campttk.js'), T = await import('/js/text.js'), I = await import('/js/i18n.js');
  const vis = (sel) => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.offsetParent !== null; };
  const out = { ch: g.story.chN(), level: H.level, want: TT.powerFor(g.story.chN()), lvlShown: vis('#stats .lvl'), expShown: vis('#stats .bar.exp') };
  const e0 = H.exp, l0 = H.level; g.giveExp(5000, g.player.pos); out.exp = [e0, H.exp, l0, H.level];
  out.need = I.t(T.TX.needLevel(TT.powerFor(9))); out.reqStart = I.t(TT.reqText(1));
  const W = g.campGear.W, a = W.find((d) => d.ch === 7 && d.reward), b = W.find((d) => d.ch === 9 && d.reward);
  out.wield = [H.canWield(a.id), H.canWield(b.id)];
  // coordinator 05.12: past the last chapter's power -> "after chapter 20", open once chapter 20 is done; no EXP potions in the campaign
  { const Wm = await import('/js/weapons.js'), RP = await import('/js/rpg.js'), w40 = Wm.rollWeapon(40, Math.random); H.weapons.push(w40);
    const before = H.canWield(w40); g.story.done.add('c20_end'); g.syncPower(); const after = H.canWield(w40), gate = H.gateLevel; g.story.done.delete('c20_end'); g.syncPower();
    out.over = (await import('/js/quests.js')).QUESTS.filter((q) => (q.lvl || 0) > TT.powerFor(20)).map((q) => q.id + ':' + q.lvl); // (report: the town quests past chapter 20's power)
    out.past = { txt: I.t(TT.reqText(40)), before, after, gate, back: H.canWield(w40) };
    const d0 = H.items.drachma | 0; H.addItem('exp_potion', 2); g.give?.('exp_potion', 1, true);
    const old = new RP.Hero({ items: { exp_potion: 3, drachma: 10 } });
    out.expp = { has: H.count('exp_potion'), got: (H.items.drachma | 0) - d0, each: RP.EXPP_DRACHMA, old: [old.count('exp_potion'), old.items.drachma, old.expRefund] }; }
  // an older save: level 30 in chapter 7 -> chapter 7's power, and what level 30 could wield stays usable
  H.level = 30; g.syncPower(); out.old = [H.level, H.legacyLevel, H.canWield(b.id), JSON.parse(JSON.stringify(H)).legacyLevel];
  return out;
});
console.log(JSON.stringify(R));
ok('her level is her chapter\'s power (chapter 7: 13)', R.ch === 7 && R.level === R.want && R.want === 13, R);
ok('HUD: no level badge, no EXP bar', !R.lvlShown && !R.expShown, R);
ok('EXP gives nothing (no gain, no level-up)', R.exp[0] === R.exp[1] && R.exp[2] === R.exp[3], R.exp);
ok('a requirement names the chapter', R.need === 'Unlocks after chapter 8' && R.reqStart === 'Open from the start', [R.need, R.reqStart]);
ok("a chapter's campaign items open with the chapter (ch7 reward yes, ch9 reward not yet)", R.wield[0] && !R.wield[1], R.wield);
ok('an older save keeps its higher level as legacyLevel; its gear stays usable; saved', R.old[0] === 13 && R.old[1] === 30 && R.old[2] && R.old[3] === 30, R.old);
ok('a requirement past chapter 20\'s power reads "Unlocks after chapter 20" and opens once chapter 20 is done', R.past.txt === 'Unlocks after chapter 20' && !R.past.before && R.past.after && !R.past.back, R.past);
ok('no EXP potion in the campaign: given as drachmas, an old save\'s refunded once', R.expp.has === 0 && R.expp.got === 3 * R.expp.each && R.expp.old[0] === 0 && R.expp.old[1] === 10 + 3 * R.expp.each && R.expp.old[2] === 3 * R.expp.each, R.expp);
// ---- Roy 05.12: the skills follow the chapters. DIVINE PATHS (Roy 05.12, js/divine/): a chapter's reward and a draft pick at each
// gate replace the v4 gifts and lessons; nothing is sold, nothing level-locked, the skills window says no "level"
const S = await page.evaluate(async () => {
  const g = __g, H = g.hero, TT = await import('/js/campttk.js'), W = await import('/js/weapons.js'), SR = await import('/js/skillrules.js'), REG = await import('/js/divine/registry.js');
  const o = {};
  o.perCh = Array.from({ length: 20 }, (_, i) => (REG.REWARD_OF.get(i + 1) ? 1 : 0) + (REG.GATES.includes(i + 1) ? 1 : 0));
  o.lockedOwned = H.skills.filter((id) => SR.levelLocked(W.SKILLS[id], H.level) || SR.levelLocked(W.SKILLS[id], TT.powerFor(1)));
  const all = REG.SKILLS_CP.map((s) => s.id); o.lockedAny = all.filter((id) => SR.levelLocked(W.SKILLS[id], TT.powerFor(1)));
  // the temple: no skill on sale
  H.addItem('drachma', 1e6);
  const npc = { place: 'elaia', role: 'priest', key: 'priest', S: g.poiTowns.find((x) => x.id === 'elaia') };
  o.temple = g.shops.state(npc).offers.filter((r) => r.kind === 'skill').map((r) => r.id);
  // the skills window (the Divine Paths window): every owned card's detail, no "level" / "Lv"
  g.ui.onOpenSkills(); await new Promise((r) => setTimeout(r, 400));
  const texts = [document.querySelector('#dpwin')?.innerText || ''];
  for (const id of [...document.querySelectorAll('#dpwin [data-own]')].map((n) => n.dataset.own)) { document.querySelector(`#dpwin [data-own="${id}"]`)?.click(); await new Promise((r) => setTimeout(r, 60)); texts.push(document.querySelector('#dpwin')?.innerText || ''); }
  o.nodes = texts.length - 1; o.win = !!document.querySelector('#dpwin');
  o.levelWords = texts.filter((x) => /\blevel\b|\blv\b/i.test(x)).map((x) => (x.match(/.{0,40}\b(level|lv)\b.{0,30}/i)?.[0] || '').slice(0, 200));
  (await import('/js/divine/draft.js')).closePaths();
  return o;
});
console.log(JSON.stringify({ perCh: S.perCh.join(' '), temple: S.temple, nodes: S.nodes }));
ok('something new every chapter (a chapter reward each, a draft pick before chapters 2-20)', S.perCh.every((n) => n >= 1), S.perCh.join(' '));
ok('no campaign skill is level-locked (owned at chapter 7, every CP skill at chapter 1\'s power)', !S.lockedOwned.length && !S.lockedAny.length, [S.lockedOwned, S.lockedAny]);
ok('the temple sells no skill in the campaign (Divine Paths: every skill by a chapter or a pick)', !S.temple.length, S.temple);
ok('the skills window (Divine Paths): every owned card read, no "level" / "Lv" anywhere', S.win && S.nodes >= 10 && !S.levelWords.length, S.levelWords.slice(0, 6));
ok('no page errors', !errors.length, errors[0]?.slice(0, 300) || '');
await ctx.close();
// online: levels as before
{
  const { page: pg, ctx: c2, errors: er } = await openGame(browser, PORT, { mode: 'online', lvl: 40, label: 'online', draw: false });
  const O = await pg.evaluate(() => { const g = __g, vis = (sel) => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none'; };
    return { level: g.hero.level, noLevels: !!g.noLevels, ui: !!g.ui?.noLevels, lvlShown: vis('#stats .lvl'), sync: typeof g.syncPower }; });
  console.log(JSON.stringify(O));
  ok('online: no level hiding, her level stays', O.level === 40 && !O.noLevels && !O.ui && O.lvlShown && O.sync === 'undefined', O);
  ok('no page errors (online)', !er.length, er[0]?.slice(0, 300) || '');
  await c2.close();
}
await browser.close(); srv.close?.();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
