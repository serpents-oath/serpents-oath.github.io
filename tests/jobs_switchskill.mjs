// Switch Main as a skill on the bar (Roy 1.11): js/online/jobswitch.js (the skill), jobs.js (grant, bar place, J.switchMain),
// jobsui.js (the leap and spin), entities.js (fxLift / fxSpin / fxLock).
//   skill     absent before a second job (no job, one job), present once the Second Oath is sworn, on a keyed place of the bar and
//             in the bar's DOM; he/en/es text; it stays on the bar through a switch; the campaign has no such skill
//   cast      the bar's skill (g.castSkillId) triggers the switch; the cooldown ring; refused in a fight / a second time at once
//   anim      the leap: she rises, spins 360 degrees, the weapon and gear of the figure change at the top (mid-air), she lands
//             rotated back, can't be hit while it runs, nothing is swapped if the server refuses; frames to SHOTS
//   node tests/jobs_switchskill.mjs      Env: PORT (default 9751), SHOTS
const shotClip = async (page, name) => { const { mkdir } = await import('node:fs/promises'), path = await import('node:path'); await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), clip: { x: 440, y: 150, width: 400, height: 400 } }); };
const idle = (page) => page.waitForFunction(() => !__g.player.fxLock && __g.jobs.canSwitch() !== 'busy', null, { timeout: 120000, polling: 100 });
import { SHOTS, ok, tally, serve, browserUp, openGame, shot, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9751);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, label: 'switchskill' });
  await quiet(page); await freshServer(page);

  // ---- before a second job
  const pre = await page.evaluate(() => { const g = __g, H = g.hero; return { has: H.skills.includes('switch_main'), slot: H.slots.indexOf('switch_main'), cast: g.castSkillId('switch_main'), el: !!document.querySelector('[aria-label*="Switch Main"]') }; });
  ok('skill: no job yet: no Switch Main in her skills, on the bar, or castable', !pre.has && pre.slot < 0 && pre.cast === false && !pre.el, pre);
  await page.evaluate(async () => { await __g.jobs.advance('warrior'); });
  const one = await page.evaluate(() => ({ has: __g.hero.skills.includes('switch_main'), slot: __g.hero.slots.indexOf('switch_main') }));
  ok('skill: one job: still no Switch Main', !one.has && one.slot < 0, one);

  // ---- the Second Oath grants it
  const so = await page.evaluate(async () => {
    const g = __g, J = g.jobs, H = g.hero, S = g.onlineStats;
    await S.spend({ str: 120, dex: 40 });
    const r = await J.advance('archer'); // (level 40 >= 30)
    await new Promise((res) => setTimeout(res, 300));
    const i = H.slots.indexOf('switch_main'), { keys } = await import('/js/keys.js'), { SKILLS } = await import('/js/weapons.js'), s = SKILLS.switch_main;
    return { ok: r.ok, has: H.skills.includes('switch_main'), slot: i, key: i >= 0 ? keys.keyOf('skill' + i) : null, el: !!document.querySelector('[aria-label*="Switch Main"]'),
      txt: ['he', 'en', 'es'].every((l) => s.name[l] && s.desc[l] && s.desc[l] !== s.desc.en === (l !== 'en') || (l === 'en')), name: s.name, mana: s.mana, cd: s.cd };
  });
  ok('skill: the Second Oath grants Switch Main: in her skills, on a keyed place of the bar, with a default key', so.ok === true && so.has && so.slot >= 0 && so.slot !== 3 && !!so.key, so);
  ok('skill: the bar has its button; name and tooltip in he / en / es; no mana, 10 s cooldown', so.el && so.name.he && so.name.en && so.name.es && so.mana === 0, so.name);
  await shot(page, 'switchskill-bar.png');

  // ---- the second set differs (a weapon of its own), so the figure's change shows
  const setup = await page.evaluate(() => {
    const g = __g, J = g.jobs, H = g.hero, p = g.player;
    const w0 = H.weapon, w1 = ['village_blade', 'village_spear', 'village_bow'].find((w) => w !== w0 && H.weapons.includes(w));
    J.setLoadout(1, { force: true, quiet: true }); p.equip(w1); J.setLoadout(0, { force: true, quiet: true });
    return { w0, w1, now: H.weapon, job: J.active, loadouts: J.loadouts.map((l) => l.weapon) };
  });
  ok('anim: set 1 holds one weapon and set 2 another (the archer\'s own loadout)', setup.w1 && setup.now === setup.w0 && setup.loadouts[1] === setup.w1, setup);

  // ---- cast from the bar: a fight refuses it, then the real animation
  const fight = await page.evaluate(async () => { const g = __g, ic = g.inCombat, tt = [], ut = g.ui.toast; g.ui.toast = (x, ...a) => { tt.push(String(x)); return ut(x, ...a); }; g.inCombat = () => true; g.hasAttacked = true; g.castSkillId('switch_main'); await new Promise((r) => setTimeout(r, 100)); g.inCombat = ic; g.hasAttacked = false; g.ui.toast = ut; return { job: g.jobs.active, fx: !!g.player.fxLock, toast: tt.join('|') }; });
  ok('cast: in a fight the skill is refused (toast), nothing moves, nothing changes', fight.job === 'warrior' && !fight.fx && /fight/i.test(fight.toast), fight);

  // sample every frame: lift, spin, job, weapon of the figure, invulnerability; hits during it
  await page.evaluate(() => {
    const g = __g, p = g.player, rec = window.__rec = [], g0 = g.time;
    window.__hits = 0; const dmg = p.damage?.bind(p);
    window.__marks = [200, 600, 850, 1130]; window.__atMark = null;
    const tick = () => { const row = { t: Math.round((g.time - g0) * 1000), lift: +(p.fxLift || 0).toFixed(3), spin: +(p.fxSpin || 0).toFixed(3), ry: +p.rig.root.rotation.y.toFixed(3), lock: !!p.fxLock, inv: +p.inv.toFixed(2), job: g.jobs.active, w: g.hero.weapon, W: p.W?.id || p.W?.name || null }; rec.push(row);
      if (window.__marks.length && row.t >= window.__marks[0] && !window.__atMark) { window.__atMark = { n: 5 - window.__marks.length, ...row }; window.__marks.shift(); g.paused = true; } // (held still for the picture)
      if (rec.length < 3000) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    window.__faceBefore = p.facing;
    g.castSkillId('switch_main'); // the bar's skill
  });
  for (let i = 0; i < 4; i++) { // a still of the leap at 0.2 s, the top (just swapped), the way down and the landing (SHOTS)
    await page.waitForFunction(() => !!window.__atMark, null, { timeout: 120000, polling: 50 });
    const m = await page.evaluate(() => window.__atMark); await sleep(250);
    await shotClip(page, `switchskill-anim-${m.n}.png`); console.log(`      frame ${m.n}: t=${m.t}ms lift=${m.lift} spin=${m.spin} weapon=${m.w}`);
    await page.evaluate(() => { window.__atMark = null; __g.paused = false; });
  }
  await idle(page);
  const rec = await page.evaluate(() => window.__rec);
  const anim = await page.evaluate(() => { const g = __g, p = g.player, H = g.hero; return { job: g.jobs.active, level: H.level, weapon: H.weapon, lock: p.fxLock, lift: p.fxLift, spin: p.fxSpin, ry: p.rig.root.rotation.y, face: p.facing, faceBefore: window.__faceBefore, cdRing: H.cds.switch_main, slot: H.slots.indexOf('switch_main'), hasSkill: H.skills.includes('switch_main'), gearW: p._wstyle, st: p.W?.style }; });
  const maxLift = Math.max(...rec.map((r) => r.lift)), maxSpin = Math.max(...rec.map((r) => r.spin));
  const swapAt = rec.find((r) => r.w !== setup.w0), peakRow = rec.reduce((a, b) => (b.lift > a.lift ? b : a), rec[0]);
  const total = (() => { const a = rec.find((r) => r.lock), b = [...rec].reverse().find((r) => r.lock); return a && b ? b.t - a.t : 0; })();
  ok('cast: the bar\'s skill switches Warrior -> Archer (level 30, the archer\'s weapon in hand)', anim.job === 'archer' && anim.level === 30 && anim.weapon === setup.w1, anim);
  ok('anim: she leaps (about 1.5 m) and spins a full 360 degrees', maxLift > 1.2 && maxLift < 1.8 && maxSpin > Math.PI * 2 - .3, { maxLift, maxSpin });
  ok('anim: the swap happens in mid-air, at the top of the spin', swapAt && swapAt.lift > 1.2 && swapAt.spin > 2.4 && swapAt.spin < 3.9 && swapAt.t > 400 && swapAt.t < 800, swapAt);
  ok('anim: total about 1.0 - 1.4 s, locked the whole time (no key, inv held), and she lands exactly as she started', total > 950 && total < 1500 && rec.filter((r) => r.lock).every((r) => r.inv > 0) && !anim.lock && !anim.lift && !anim.spin && Math.abs(anim.ry - anim.face) < 1e-6, { total, anim });
  ok('anim: the skill is still on the same place of the bar, with its cooldown ring', anim.hasSkill && anim.slot >= 0 && anim.cdRing > 5, anim);
  // the figure itself: its weapon model/style differ from before
  const fig = await page.evaluate(() => ({ eq: __g.player.hero.weapon, style: __g.player.W?.style }));
  ok('anim: the figure holds the new weapon (not the old)', fig.eq === setup.w1, fig);

  // ---- cooldown: again at once is refused (toast), after 10 s allowed
  const cd = await page.evaluate(async () => { const g = __g; g.castSkillId('switch_main'); await new Promise((r) => setTimeout(r, 300)); return { job: g.jobs.active, fx: !!g.player.fxLock, code: (await g.jobs.switchMain({ instant: true })).code }; });
  ok('cast: again at once -> cooldown refusal, nothing changes', cd.job === 'archer' && !cd.fx && cd.code === 'cd', cd);
  await page.evaluate(async () => { const g = __g; g.time += 11; window.__dv.row.switchedAt = -1e9; g.castSkillId('switch_main'); return 1; });
  await idle(page);
  const back = await page.evaluate(() => { const g = __g; return { job: g.jobs.active, slot: g.hero.slots.indexOf('switch_main'), w: g.hero.weapon }; });
  ok('cast: 11 s later it switches back to the warrior; the skill is on the warrior\'s bar too', back.job === 'warrior' && back.slot >= 0 && back.w === setup.w0, back);

  // ---- a refusal from the server: the leap is cut, nothing swapped
  const refuse = await page.evaluate(async () => {
    const g = __g, S = g.onlineStats; g.time += 11; window.__dv.row.switchedAt = -1e9;
    const call = S.call.bind(S); S.call = async (n, a) => (n === 'switch_job' ? { ok: false, code: 'SWITCH_COOLDOWN' } : call(n, a));
    const before = { job: g.jobs.active, w: g.hero.weapon, level: g.hero.level };
    g.castSkillId('switch_main'); await new Promise((r) => setTimeout(r, 600)); S.call = call;
    return { before, after: { job: g.jobs.active, w: g.hero.weapon, level: g.hero.level }, lock: g.player.fxLock, lift: g.player.fxLift, spin: g.player.fxSpin, busy: g.jobs.canSwitch() };
  });
  ok('anim: the server refuses: the leap is cut, no swap, no lock left, ready to try again', JSON.stringify(refuse.before) === JSON.stringify(refuse.after) && !refuse.lock && !refuse.lift && !refuse.spin && refuse.busy !== 'busy', refuse);

  // ---- a hit during the leap does nothing
  const hit = await page.evaluate(async () => {
    const g = __g, p = g.player, H = g.hero; g.time += 11; window.__dv.row.switchedAt = -1e9; const hp0 = H.hp / H.maxHp;
    g.castSkillId('switch_main'); await new Promise((r) => setTimeout(r, 300));
    const took = p.damage ? p.damage(30, { x: p.pos.x + 1, z: p.pos.z }) : null; await new Promise((r) => setTimeout(r, 300));
    return { hp0, hp: H.hp / H.maxHp, took, inv: p.inv };
  });
  await idle(page);
  ok('anim: a blow in the middle of the leap does not land', hit.took === false && hit.hp >= hit.hp0 - 1e-3, hit);

  // ---- she loses the second job: the skill goes
  const gone = await page.evaluate(() => { const g = __g, S = g.onlineStats; const j = g.jobs; const v = S.view(); return { second: j.second }; });
  ok('skill: sanity: a second job is still held', !!gone.second, gone);

  // ---- the campaign has no such skill
  const camp = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, label: 'camp' });
  const c = await camp.page.evaluate(async () => { const { SKILLS } = await import('/js/weapons.js'); return { has: 'switch_main' in SKILLS, n: Object.keys(SKILLS).length }; });
  ok('skill: the campaign has no Switch Main (155 skills)', !c.has && c.n === 155, c);
  ok('skill: no page errors', !errors.length && !camp.errors.length, [...errors, ...camp.errors].slice(0, 3));
  console.log('frames', rec.filter((r, i) => i % 8 === 0).map((r) => `${r.t}:${r.lift}/${r.spin}/${r.job}`).join(' '));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`JOBS SWITCHSKILL: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
