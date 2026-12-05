// Roy 05.12 (CAMPAIGN ONLY): no levels in the campaign (js/campttk.js POWER / syncPower, js/reqword.js).
//   Campaign page (story at chapter 7, no ?lvl=): her level is chapter 7's power, the HUD shows no level badge and no EXP bar, EXP
//   gives nothing, a requirement reads "Unlocks after chapter N", a chapter's campaign items open with the chapter, an older save's
//   higher level is kept as legacyLevel (what she could wield stays usable). Online page: levels as before.
// Roy 05.12 (skills by chapter, campv4data.js GIFTS / LESSONS ch): every campaign skill's chapter (the table below); a gift's chapter
//   is the one it is given in (a quest: the chapter its level opens); no skill she owns is level-locked (all of them, an old save's
//   too); the temples sell a lesson from its chapter; the skills window, the temple's rows and its tooltip never say "level".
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
  out.skillGate = Object.values((await import('/js/weapons.js')).SKILLS).filter((s) => s.campV4).every((s) => s.unlock === TT.chGate(s.campCh) && !s.lockLvl);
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
ok('every campaign skill opens with its chapter (unlock = chGate(ch)) and carries no level lock', R.skillGate);
ok('an older save keeps its higher level as legacyLevel; its gear stays usable; saved', R.old[0] === 13 && R.old[1] === 30 && R.old[2] && R.old[3] === 30, R.old);
ok('a requirement past chapter 20\'s power reads "Unlocks after chapter 20" and opens once chapter 20 is done', R.past.txt === 'Unlocks after chapter 20' && !R.past.before && R.past.after && !R.past.back, R.past);
ok('no EXP potion in the campaign: given as drachmas, an old save\'s refunded once', R.expp.has === 0 && R.expp.got === 3 * R.expp.each && R.expp.old[0] === 0 && R.expp.old[1] === 10 + 3 * R.expp.each && R.expp.old[2] === 3 * R.expp.each, R.expp);
// ---- Roy 05.12: the skills follow the chapters
const WANT = { // v4 id -> chapter (21: a quest after the story)
  'SKL-005': 1, 'SKL-009': 1, 'SKL-012': 2, 'SKL-193': 2, 'SKL-120': 3, 'SKL-028': 3, 'SKL-200': 3, 'SKL-287': 4, 'SKL-204': 5, 'SKL-203': 8,
  'SKL-281': 10, 'SKL-021': 10, 'SKL-022': 11, 'SKL-279': 15, 'SKL-284': 19, 'SKL-211': 21, 'SKL-208': 21, 'SKL-298': 21,
  // the temples' lessons
  'SKL-001': 4, 'SKL-004': 5, 'SKL-197': 6, 'SKL-202': 7, 'SKL-196': 9, 'SKL-198': 11, 'SKL-278': 12, 'SKL-199': 13, 'SKL-205': 14, 'SKL-207': 16,
  'SKL-209': 18, 'SKL-214': 20,
};
const S = await page.evaluate(async (WANT) => {
  const g = __g, H = g.hero, TT = await import('/js/campttk.js'), W = await import('/js/weapons.js'), V4 = await import('/js/campv4data.js');
  const SR = await import('/js/skillrules.js'), Q = await import('/js/quests.js'), RP = await import('/js/rpg.js'), I = await import('/js/i18n.js');
  const o = { table: V4.ROSTER.map((r) => ({ id: r.id, name: I.t(W.SKILLS[r.id]?.name || r.id), from: r.from, ch: r.ch, campCh: W.SKILLS[r.id]?.campCh, unlock: W.SKILLS[r.id]?.unlock, lock: W.SKILLS[r.id]?.lockLvl || 0 })) };
  // a quest's gift: the chapter its level opens (chapterFor; 21 past the story)
  o.questCh = V4.GIFTS.filter(([, , , from]) => /quest (q_\w+)/.test(from)).map(([id, , ch, from]) => { const q = Q.QUESTS.find((x) => x.id === from.match(/quest (q_\w+)/)[1]); return [id, q?.id, q?.lvl, ch, q ? TT.chapterFor(q.lvl) : null]; });
  // q_oath and q_zeus keep their place: the ultimates in chapters 8 and 19; the three last ones after the story
  // every skill she can own in the campaign, owned at chapter 7's power: none level-locked
  const all = Object.values(W.SKILLS).filter((s) => g.campOld(s.id) === s.id).map((s) => s.id);
  const keep = [...H.skills]; for (const id of all) H.learn(id);
  o.lockedOwned = H.skills.filter((id) => SR.levelLocked(W.SKILLS[id], H.level)).concat(H.skills.filter((id) => SR.levelLocked(W.SKILLS[id], TT.powerFor(1))).map((id) => id + '@ch1'));
  // an old save in chapter 1 (old skill ids, the temple book's too): its successors, none locked
  const old = new RP.Hero({ level: 3, skills: ['charge', 'stoneskin', 'leap', 'thousand', 'zeus', 'void', 'rise', 'meteor'], slots: ['charge', 'stoneskin', 'leap', 'thousand'], ult: 'zeus', ultsEarned: true });
  o.old = { skills: old.skills, locked: old.skills.filter((id) => !W.SKILLS[id] || SR.levelLocked(W.SKILLS[id], 3)) };
  // the temple: a lesson is offered with its chapter's words and sold only from its chapter (her chapter 7: power 13)
  H.skills = keep.filter((id) => !V4.LESSONS.some(([l]) => l === id)); const lg = H.legacyLevel; H.legacyLevel = 0; H.addItem('drachma', 1e6); // (her chapter's gate alone: the older-save check above left a legacy level 30)
  const npc = { place: 'elaia', role: 'priest', key: 'priest', S: g.poiTowns.find((x) => x.id === 'elaia') }, items = g.shops.state(npc).offers.filter((r) => r.kind === 'skill');
  o.temple = items.map((r) => ({ id: r.id, can: !!r.can, min: r.min, note: r.note ? I.t(r.note) : null, ch: W.SKILLS[r.id]?.campCh }));
  // its tooltip (ui.js shopTipShow) on a later lesson: the chapter, not "From level N"
  { const f = items.find((r) => (W.SKILLS[r.id]?.campCh || 0) > 7), el = document.createElement('div'); document.body.appendChild(el);
    if (f) { g.ui.shopTip.show(el, f); o.tip = document.querySelector('.itip, #itip, .tt-head')?.closest('div[aria-hidden]')?.innerText || [...document.querySelectorAll('.on')].map((x) => x.innerText).find((x) => x.includes(I.t(f.name))) || ''; g.ui.shopTip.hide(); }
    el.remove(); }
  // the skills window: every branch, every node; its chips, its states and each skill's detail
  H.skills = [...keep, 'SKL-005', 'SKL-284', 'rise'];
  g.ui.onOpenSkills(); await new Promise((r) => setTimeout(r, 400));
  const texts = [], tabs = [...document.querySelectorAll('#skillwin .sktab')].map((b) => b.dataset.b);
  for (const b of tabs) {
    document.querySelector(`#skillwin .sktab[data-b="${b}"]`)?.click(); await new Promise((r) => setTimeout(r, 120));
    for (const id of [...document.querySelectorAll('#skillwin .snode')].map((n) => n.dataset.id)) {
      const n = document.querySelector(`#skillwin .snode[data-id="${id}"]`); n?.click(); await new Promise((r) => setTimeout(r, 60));
      const det = document.querySelector('#skillwin .sdet, #skillwin .det, #skillwin')?.innerText || '';
      texts.push({ id, chip: n?.querySelector('.slv')?.textContent || '', aria: n?.getAttribute('aria-label') || '', det });
    }
  }
  o.nodes = texts.length; o.chips = [...new Set(texts.map((x) => x.chip))];
  o.levelWords = texts.filter((x) => /\blevel\b|\blv\b/i.test(x.chip + ' ' + x.aria + ' ' + x.det)).map((x) => x.id + ': ' + (x.chip + ' | ' + x.aria + ' | ' + (x.det.match(/.{0,40}\b(level|lv)\b.{0,30}/i)?.[0] || '')).slice(0, 200));
  o.ownedLocked = texts.filter((x) => H.skills.includes(x.id) && /locked/i.test(x.aria)).map((x) => x.id);
  o.ultCh = ['SKL-203', 'SKL-284'].map((id) => texts.find((x) => x.id === id)?.chip);
  g.ui.closeAll?.(); document.querySelector('#skillwin .x, #skillwin .close')?.click();
  H.skills = keep; H.legacyLevel = lg;
  return o;
}, WANT);
console.log('SKILLS BY CHAPTER'); for (const r of [...S.table].sort((a, b) => a.ch - b.ch)) console.log(`  ch${r.ch > 20 ? ' 20+' : String(r.ch).padStart(3)}  ${r.id}  ${r.name.padEnd(26)} ${r.from}`);
console.log(JSON.stringify({ tip: S.tip, questCh: S.questCh, old: S.old, temple: S.temple, nodes: S.nodes, chips: S.chips, ultCh: S.ultCh }));
ok('every campaign skill has its chapter (the table: 18 gifts, 12 lessons)', S.table.length === 30 && S.table.every((r) => WANT[r.id] === r.ch && r.campCh === r.ch), S.table.filter((r) => WANT[r.id] !== r.ch || r.campCh !== r.ch));
ok('each temple lesson\'s chapter (4, 5, 6, 7, 9, 11, 12, 13, 14, 16, 18, 20)', S.table.filter((r) => r.from === 'temple').map((r) => r.ch).join() === '4,5,6,7,9,11,12,13,14,16,18,20', S.table.filter((r) => r.from === 'temple').map((r) => r.ch).join());
{ const per = Array.from({ length: 21 }, (_, c) => S.table.filter((r) => r.ch === c).length), run = per.reduce((a, n, c) => (a.push((a[c - 1] || 0) + n), a), []);
  ok('something new every chapter or two (no two chapters in a row without a new skill, chapters 1-20)', per.slice(1).every((n, i) => n > 0 || per[i + 2] > 0), per.join(' '));
  ok('no clump at the start: at most 3 new skills in any chapter', per.every((n) => n <= 3), per.join(' '));
  console.log('  skills she can hold by chapter (from 1):', run.slice(1).join(' ')); }
ok("a quest's gift is the chapter its quest opens (chapterFor its level; past the story: 21)", S.questCh.length === 12 && S.questCh.every(([, q, , ch, want]) => q && ch === want), S.questCh);
ok('the ultimates: q_oath in chapter 8, q_zeus in 19, q_inferno / q_gaia / q_void after the story', ['SKL-203:8', 'SKL-284:19', 'SKL-211:21', 'SKL-208:21', 'SKL-298:21'].every((x) => { const [id, c] = x.split(':'); return S.table.find((r) => r.id === id)?.ch === +c; }));
ok('no campaign skill she owns is level-locked (chapter 7, and the same skills at chapter 1)', !S.lockedOwned.length, S.lockedOwned);
ok("an old save keeps its skills (as their successors) and none is locked", S.old.skills.length === 8 && !S.old.locked.length, S.old);
ok('the temple: lessons of chapters 1-7 sold, later ones shown with "Unlocks after chapter N"', S.temple.length > 0 && S.temple.every((r) => (r.ch <= 7) === r.can && (r.ch <= 7 ? !r.note : r.note === `Unlocks after chapter ${r.ch - 1}`)), S.temple);
ok('the skills window: every node read, no "level" / "Lv" anywhere (chips, states, details)', S.nodes >= 25 && !S.levelWords.length, S.levelWords.slice(0, 6));
ok('the skills window: chips name the chapter (q_oath "Ch. 8", q_zeus "Ch. 19")', S.ultCh[0] === 'Ch. 8' && S.ultCh[1] === 'Ch. 19' && S.chips.every((c) => /^(Ch\. \d+|Start|After ch\. 20)$/.test(c)), S.chips);
ok('the skills window: no skill she owns reads as locked', !S.ownedLocked.length, S.ownedLocked);
ok('the temple\'s tooltip on a later lesson names its chapter, not "From level"', /Unlocks after chapter \d+/.test(S.tip || '') && !/level/i.test(S.tip || ''), S.tip);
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
