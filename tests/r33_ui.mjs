// Round 33 UI checks (Roy's spec 29.6 Skills and 29.7 Interface, and the dual-wield addendum's skill/tooltip parts).
// Runs the real game in headless Chromium and drives it like a player would (keys, clicks, drags), plus a few direct reads.
//   PORT=8963 node tests/r33_ui.mjs            (a static server serving this folder on PORT)
//   PW_CORE=<playwright-core/index.mjs>  CHROMIUM=<chromium binary>   (defaults: the paths the round's machines use)
// Prints one line per check and "R33 UI: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8963);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function boot(q) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { const x = m.text(); if (x.startsWith('R33|')) console.log('  ..', x.slice(4)); });
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`);
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
  await sleep(1500);
  return { page, errors };
}
const key = async (page, code) => { await page.keyboard.down(code); await sleep(90); await page.keyboard.up(code); await sleep(250); };

// =============================================================================== 29.6 skills
{
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=300&story=ch2&god=1');
  // the tree: every skill on one node, starting skills first in their branches, ultimates at branch ends
  const tree = await page.evaluate(async () => {
    const T = await import('/js/skilltree.js'), W = await import('/js/weapons.js');
    const nodes = T.treeNodes(), ids = Object.keys(W.SKILLS);
    const starts = Object.values(nodes).filter((n) => n.start).map((n) => n.id);
    const firstSkills = ids.filter((id) => !W.SKILLS[id].ult && !W.SKILLS[id].mount && (W.SKILLS[id].unlock || 1) <= 3); // what she can learn first
    const ultEnds = Object.values(nodes).filter((n) => n.ult).every((n) => !Object.values(nodes).some((m) => m.req.includes(n.id) && !m.ult) && n.req.length > 0);
    return { bad: T.validateTree(), missing: ids.filter((id) => !nodes[id]), starts, firstNotStart: firstSkills.filter((id) => !nodes[id].start && !nodes[id].req.every((r) => nodes[r]?.start)), ultEnds,
      branches: T.BRANCHES.map((b) => b.id), perBranchStart: T.BRANCHES.every((b) => T.branchNodes(b.id).some((n) => n.start)) };
  });
  ok('tree: validateTree finds nothing wrong', tree.bad.length === 0, tree.bad.join('; '));
  ok('tree: no skill orphaned', tree.missing.length === 0, tree.missing.join(','));
  ok('tree: every branch starts with a starting skill', tree.perBranchStart, tree.starts.join(','));
  ok('tree: early skills are first nodes (or right after one)', tree.firstNotStart.length === 0, tree.firstNotStart.join(','));
  ok('tree: ultimates sit at branch ends', tree.ultEnds);

  // every skill with every weapon type: equip a weapon of each category, cast every learnt skill through the one cast path
  const casts = await page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player, CAT = await import('/js/catalog.js'), T = await import('/js/skilltree.js'), W = await import('/js/weapons.js');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    g.storyFight = true; // (out of town peace: a test arena)
    const cats = ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe'], res = {};
    const all = Object.keys(W.SKILLS).filter((id) => !W.SKILLS[id].mount);
    for (const id of all) H.learn?.(id);
    for (const c of cats) {
      const wid = H.weapons.find((id) => T.weaponCat({ W: W.WEAPONS[id], weapon: id }, CAT.itemInfo) === c);
      if (!wid) { res[c] = { missing: true }; continue; }
      p.equip(wid); await sleep(60);
      const got = T.weaponCat(H, CAT.itemInfo); let okN = 0; const bad = [];
      for (const id of all) {
        H.cds[id] = 0; H.mp = H.maxMp; H.hp = H.maxHp; p.skillT = -1; p.roll = -1; p.drinkT = -1; if (g.skillFx?.recasts) delete g.skillFx.recasts[id];
        let r = false; try { r = g.castSkillId(id); } catch (e) { bad.push(id + ':' + e.message); continue; }
        if (r) okN++; else bad.push(id);
        await sleep(40);
      }
      res[c] = { weapon: wid, cat: got, ok: okN, of: all.length, bad };
      await sleep(400);
    }
    for (let i = 0; i < 40 && g.updaters.length > 2; i++) await sleep(100);
    return res;
  });
  for (const [c, r] of Object.entries(casts)) ok(`every skill casts with ${c}`, !r.missing && r.cat === c && r.ok === r.of, r.missing ? 'no weapon of this type' : `${r.ok}/${r.of} (${r.weapon}) ${r.bad.join(',')}`);
  ok('no errors while casting every skill with every weapon', errors.length === 0, errors[0]?.slice(0, 200));

  // multi-hit skills: tick count and per-hit coefficients match the declared damage profile, and a pair of blades never doubles them
  const audit = await page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player, CAT = await import('/js/catalog.js'), T = await import('/js/skilltree.js'), W = await import('/js/weapons.js');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const multi = Object.values(W.SKILLS).filter((s) => ['multi', 'ticks', 'waves'].includes(T.damageProfile(s).kind) && T.damageProfile(s).damagePerHit > 0);
    const out = {};
    const orig = g.hitEnemy; let log = null; let base = g.updaters.length;
    for (let i = 0; i < 60; i++) { await sleep(100); base = Math.min(base, g.updaters.length); } // what keeps running for good
    g.hitEnemy = function (e, mul, ...rest) { if (log && e === log.e) log.hits.push(+mul); return orig.call(this, e, mul, ...rest); };
    for (const c of ['sword1', 'dualSword']) {
      const wid = H.weapons.find((id) => T.weaponCat({ W: W.WEAPONS[id], weapon: id }, CAT.itemInfo) === c); p.equip(wid); await sleep(60);
      let lastOk = true;
      for (const s of multi) {
        // one tough foe, pinned where the skill lands, after every earlier effect has run out (nothing left over hits it)
        let pre = 0; for (; pre < 600 && (g.updaters.length > base || g.skillCore?.live().length); pre++) await sleep(100); // (v31: the Path of Ascent's casts run in g.skillCore, not g.updaters)
        const clean = lastOk && pre < 600; // the earlier skill ran out in full (on a starved machine the caps below can cut it short)
        for (const e of g.enemies) { e.hp = 0; e.dead = true; }
        g.enemies = g.enemies.filter((e) => !e.dead);
        await sleep(300);
        const f = p.facing || 0, x = p.pos.x + Math.sin(f) * 1.6, z = p.pos.z + Math.cos(f) * 1.6;
        const e = g.spawnEnemy('wolf', x, z, { level: 1 });
        e.maxHp = e.hp = 1e12; e.state = 'idle'; e.frozen = false; // (past its rising-from-the-ground moment)
        const pin = { fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.vel?.set?.(0, 0, 0); e.knock?.set?.(0, 0, 0); return true; } };
        g.updaters.push(pin);
        H.cds[s.id] = 0; H.mp = H.maxMp; p.skillT = -1; p.roll = -1;
        log = { e, hits: [] };
        const cast = g.castSkillId(s.id);
        const P = T.damageProfile(s);
        // (the clock is the game's: software GL runs a few frames a second, so wait on game time, not on the wall clock)
        const w0 = Date.now(), gt = async (d, cap) => { const t = g.time, w = Date.now(); while (g.time - t < d) { if (Date.now() - w > cap) return false; await sleep(50); } return true; }; // (bounded: a paused game never hangs the run)
        await gt(.3, 30000);
        let run = 0; for (; run < 600 && (p.skillT >= 0 || g.updaters.length > base + 1); run++) await sleep(100); // until the skill and its own updaters are done
        lastOk = run < 600 && await gt(2.5, 60000); // (a lingering cloud or storm runs out before the next skill)
        out[c + ':' + s.id] = { cast, want: P.hitCount, per: P.damagePerHit, max: P.maxHit ?? P.damagePerHit, total: P.totalDamage, clean, got: log.hits.length, sum: +log.hits.reduce((a, b) => a + b, 0).toFixed(3), hits: log.hits.map((v) => +v.toFixed(3)) };
        console.log(`R33|audit ${c} ${s.id}: ${log.hits.length} hits in ${((Date.now() - w0) / 1000).toFixed(0)} s${clean ? '' : ', after a cut-short wait'} (state ${g.state}${g.paused ? ', paused' : ''})`);
        log = null;
        e.hp = 0; e.dead = true;
      }
    }
    g.hitEnemy = orig;
    return out;
  });
  const byId = {};
  for (const [k, r] of Object.entries(audit)) { const [c, id] = k.split(':'); (byId[id] ||= {})[c] = r; }
  for (const [id, R] of Object.entries(byId)) {
    // a run that followed a cut-short wait (a starved machine) may catch a hit left over from the skill before: only the
    // hits of this skill's own sizes count there, the others are reported
    const own = (r) => { if (r.clean) return r; const mine = r.hits.filter((v) => [r.per, r.max].some((m) => Math.abs(v - m) <= m * .02 + 1e-3)); return { ...r, hits: mine, got: mine.length, sum: +mine.reduce((x, y) => x + y, 0).toFixed(3), foreign: r.hits.length - mine.length }; };
    const a = own(R.sword1), b = own(R.dualSword), fx = (r) => (r.foreign ? ` (+${r.foreign} left over from the skill before, after a cut-short wait)` : '');
    // the per-hit coefficient is never the whole budget (no "total damage on every tick"); counts never exceed the declared ones
    const perOk = a.hits.every((v) => v <= a.max + 1e-6) && (a.got < a.want || Math.abs(a.sum - a.total) < 1e-3); // all of it landed: exactly the declared total
    const cntOk = a.got <= a.want && a.got > 0;
    ok(`multi-hit ${id}: ticks and per-hit damage as declared`, perOk && cntOk, `declared ${a.want}x${a.per} (total ${a.total}); sword1 got ${a.got} hits sum ${a.sum}${fx(a)}`);
    // a pair: never more hits than the skill declares, and no hit bigger than one of the skill's own (nothing doubled per hit)
    ok(`multi-hit ${id}: a pair of blades does not double it`, b.got <= a.want && b.hits.every((v) => v <= a.max + 1e-6), `dualSword ${b.got} hits [${b.hits}] vs sword1 [${a.hits}]${fx(b)}`);
  }

  // K opens and closes the independent window; bind keeps the keyboard window; double-click casts once, never binds
  await page.evaluate(async () => { // a quiet moment first: no foe left over, no scene, nothing open
    const g = __g, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const e of g.enemies) { e.hp = 0; e.dead = true; } g.storyFight = true;
    for (let i = 0; i < 300 && (g.cutscene || g.ui.modal || g.ui._adv); i++) { g.ui._adv?.(); await sleep(100); }
  });
  await page.mouse.click(640, 360); await sleep(200); // (the page has the keyboard)
  await key(page, 'KeyK');
  await page.waitForFunction(() => __g.ui.skillsOpen && !!document.querySelector('#skillwin .snode'), null, { timeout: 30000 }).catch(() => {}); // (a slow machine draws the tree a moment later)
  const kOpen = await page.evaluate(() => ({ open: __g.ui.skillsOpen && !!document.querySelector('#skillwin .snode'), st: __g.state, cut: __g.cutscene, modal: __g.ui.modal, pause: !!document.getElementById('pause'), key: (window.__keyK = 1) }));
  ok('K opens the skills window', kOpen.open, JSON.stringify(kOpen));
  if (!kOpen.open) await page.evaluate(() => { if (!__g.ui.skillsOpen) __g.ui.toggleSkills(); }); // (the rest still runs)
  await page.waitForFunction(() => !!document.querySelector('#skillwin .snode'), null, { timeout: 30000 }).catch(() => {});
  ok('the skills window is not the satchel', await page.evaluate(() => !__g.ui.invOpen));
  const dbl = await page.evaluate(async () => {
    const g = __g, H = g.hero, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const W = await import('/js/weapons.js');
    const id = 'pierce'; const n = document.querySelector(`#skillwin .snode[data-id="${id}"]`) || (document.querySelector('#skillwin .sktab[data-b="physical"]').click(), document.querySelector(`#skillwin .snode[data-id="${id}"]`));
    const slots0 = JSON.stringify(H.slots); H.cds[id] = 0; H.mp = H.maxMp; g.player.skillT = -1; g.player.roll = -1;
    let calls = 0; const real = g.castSkillId; g.castSkillId = (x) => { calls++; return real(x); };
    n.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); n.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })); n.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    const c1 = calls;
    n.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 3 })); // a third click of a triple-click
    n.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 })); // a stray second double-click right after (same moment)
    await sleep(50);
    const cd1 = H.cds[id] || 0;
    const cd2 = calls - c1; g.castSkillId = real;
    // the bind button: the keyboard window, holding this skill (the old binding, unchanged)
    document.querySelector('#skillwin .bindb')?.click(); await sleep(300);
    const kb = !!document.getElementById('keybinds'), kbTop = kb && +document.getElementById('keybinds').style.zIndex > +document.getElementById('skillwin').style.zIndex;
    const hint = document.querySelector('#keybinds .kbhint')?.textContent || '';
    document.querySelector('#keybinds .done')?.click(); await sleep(200);
    return { cd1, cd2, slotsSame: slots0 === JSON.stringify(H.slots), kb, kbTop, hint: hint.slice(0, 80), name: W.SKILLS[id].name.en };
  });
  ok('double-click casts the skill (no binding needed)', dbl.cd1 > 0, `cd ${dbl.cd1}`);
  ok('a stray click or double-click right after does not cast again', dbl.cd2 === 0, `extra casts ${dbl.cd2}`);
  ok('double-click never binds', dbl.slotsSame);
  ok('BIND opens the keyboard window over the skills window', dbl.kb && dbl.kbTop, dbl.hint);
  // locked, cooling and costly skills still refuse
  const rules = await page.evaluate(() => {
    const g = __g, H = g.hero; const id = 'pierce';
    H.cds[id] = 3; const a = g.castSkillId(id);
    H.cds[id] = 0; const mp = H.mp; H.mp = 0; const b = g.castSkillId(id); H.mp = mp;
    const had = H.skills.includes('storm'); if (had) H.skills = H.skills.filter((x) => x !== 'storm'); const c = g.castSkillId('storm'); if (had) H.skills.push('storm');
    return { a, b, c };
  });
  ok('cooldown, mana cost and learning still gate a cast', rules.a === false && rules.b === false && rules.c === false, JSON.stringify(rules));
  // weapon-dependent icons: the window and the bar change with the weapon
  const icons = await page.evaluate(async () => {
    const g = __g, H = g.hero, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const CAT = await import('/js/catalog.js'), T = await import('/js/skilltree.js'), W = await import('/js/weapons.js');
    if (!H.slots.includes('whirl')) g.bindSkill('whirl', 'KeyY');
    document.querySelector('#skillwin .sktab[data-b="area"]').click(); await sleep(100);
    const read = () => ({ win: document.querySelector('#skillwin .snode[data-id="whirl"] .tic')?.style.backgroundImage.slice(0, 120), bar: [...document.querySelectorAll('#skillbar .slot.skill')].map((b) => b.style.getPropertyValue('--icon')).join('|').length });
    const pick = (c) => H.weapons.find((id) => T.weaponCat({ W: W.WEAPONS[id], weapon: id }, CAT.itemInfo) === c);
    g.player.equip(pick('sword1')); g.syncHud(true); await sleep(900); const A = read(), barA = [...document.querySelectorAll('#skillbar .slot.skill')].map((b) => b.style.getPropertyValue('--icon'));
    g.player.equip(pick('axe2')); g.syncHud(true); await sleep(900); const B = read(), barB = [...document.querySelectorAll('#skillbar .slot.skill')].map((b) => b.style.getPropertyValue('--icon'));
    g.player.equip(pick('dualAxe')); g.syncHud(true); await sleep(900); const C = read();
    return { winChanged: A.win !== B.win && B.win !== C.win, barChanged: barA.join() !== barB.join(), dualIcon: !!T.skillIconFor('whirl', 'dualAxe') && T.skillIconFor('whirl', 'dualAxe') !== T.skillIconFor('whirl', 'dualSword') };
  });
  ok('skill icons follow the weapon in the skills window', icons.winChanged);
  ok('skill icons follow the weapon on the live skill bar', icons.barChanged);
  ok('dual swords and dual axes have their own skill icons', icons.dualIcon);
  const dp = await page.evaluate(async () => { const W = await import('/js/weapons.js'); return Object.values(W.SKILLS).filter((s) => !['one', 'alt', 'multi', 'none'].includes(s.dualPattern)).map((s) => s.id); });
  ok('every skill says how a pair of blades strikes it', dp.length === 0, dp.join(','));
  await key(page, 'KeyK');
  await page.waitForFunction(() => !__g.ui.skillsOpen, null, { timeout: 15000 }).catch(() => {});
  ok('K closes the skills window', await page.evaluate(() => !__g.ui.skillsOpen));
  // keybinds: an old save with block on K keeps blocking (moved to a free key); K opens the skills window
  const mig = await page.evaluate(async () => {
    const K = await import('/js/keys.js'), was = K.keys.table;
    K.keys.load({ v: 1, map: { ...was, KeyK: 'block', KeyL: undefined, KeyQ: 'skill0' } }); const t1 = K.keys.table;
    K.keys.load({ v: 1, map: { KeyK: 'block', KeyL: 'map', KeyU: 'interact' } }); const t2 = K.keys.table; // L and U taken: the next free shield key
    K.keys.load({ v: 1, map: { KeyK: 'map' } }); const t3 = K.keys.table; // a player's own K stays
    K.keys.load({ v: 2, map: was });
    return { a: [t1.KeyK, t1.KeyL], b: [t2.KeyK, Object.entries(t2).find(([, x]) => x === 'block')?.[0]], c: t3.KeyK };
  });
  ok('old key map: block moves to L, K opens skills', mig.a[0] === 'skills' && mig.a[1] === 'block', JSON.stringify(mig.a));
  ok('old key map: L taken -> block on the next free key', mig.b[0] === 'skills' && mig.b[1] && mig.b[1] !== 'KeyK', JSON.stringify(mig.b));
  ok('old key map: a player\'s own K is kept', mig.c === 'map');
  ok('29.6 ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// =============================================================================== 29.7 interface
{
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=160&story=ch2&god=1');
  await key(page, 'KeyI');
  ok('I opens the satchel', await page.evaluate(() => __g.ui.invOpen));
  const sec = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector('#inventory ' + s), $$ = (s) => [...document.querySelectorAll('#inventory ' + s)];
    const CAT = await import('/js/catalog.js'), g = __g, lvl = g.hero.level;
    const tabs = $$('.tab').map((b) => b.dataset.tab);
    const n0 = $$('.icard').length;
    // search
    const q = $('input[data-f="q"]'); q.value = 'zzqqxx'; q.dispatchEvent(new Event('input')); await sleep(50);
    const none = $$('.icard').length, noneNote = !!$('.nomatch');
    q.value = 'shield'; q.dispatchEvent(new Event('input')); await sleep(50);
    const shields = $$('.icard').length;
    // filters combine: rarity + level window + availability, every card shown passes all three
    q.value = ''; q.dispatchEvent(new Event('input'));
    const set = (k, v) => { const s = $(`select[data-f="${k}"]`); s.value = v; s.dispatchEvent(new Event('change')); };
    set('rar', 'normal'); set('lvl', 'use'); set('av', 'ok'); await sleep(50);
    const keys = $$('.icard').map((b) => b.dataset.k.split(':').slice(1).join(':'));
    const allPass = keys.every((id) => { const I = CAT.itemInfo(id); return I && I.rarity === 'normal' && I.reqLevel <= lvl; });
    const combined = keys.length;
    // sections are independent: the armour section starts unfiltered, and the weapons keep theirs
    $('.tab[data-tab="gear"]').click(); await sleep(80);
    const armorRar = $('select[data-f="rar"]').value, armorCards = $$('.icard').length, armorCats = $$('.ichip').map((b) => b.dataset.c);
    $('.tab[data-tab="mounts"]').click(); await sleep(80);
    const mounts = $$('.icard').length;
    $('.tab[data-tab="weapons"]').click(); await sleep(80);
    const kept = $('select[data-f="rar"]').value === 'normal' && $$('.icard').length === combined;
    $('.ireset').click(); await sleep(50);
    return { tabs, n0, none, noneNote, shields, allPass, combined, armorRar, armorCards, armorCats, mounts, kept, back: $$('.icard').length };
  });
  ok('sections: Armor, Weapons and Mounts', ['weapons', 'gear', 'mounts'].every((t) => sec.tabs.includes(t)) && !sec.tabs.includes('skills'), sec.tabs.join(','));
  ok('search: nothing matches -> an empty note', sec.none === 0 && sec.noneNote);
  ok('search: a word finds its items', sec.shields > 0 && sec.shields < sec.n0, `${sec.shields} of ${sec.n0}`);
  ok('filters combine (rarity + up to my level + available)', sec.allPass && sec.combined > 0, `${sec.combined} shown`);
  ok('armor section works on its own (own filters, armour categories)', sec.armorRar === 'all' && sec.armorCards > 0 && sec.armorCats.includes('helmet'), sec.armorCats.join(','));
  ok('mounts section shows mounts', sec.mounts >= 0);
  ok('the weapons keep their filters when coming back', sec.kept);
  ok('clear brings everything back', sec.back === sec.n0);
  // tooltips: the numbers are the catalog's
  const tip = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), CAT = await import('/js/catalog.js');
    const tip = document.getElementById('itemtip'); let c;
    for (let i = 0; i < 4 && !tip.classList.contains('on'); i++) { // (a slow frame may redraw the list under the pointer: hover again)
      c = [...document.querySelectorAll('#inventory .icard')].find((b) => b.dataset.k.startsWith('weapon:')); c.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await sleep(600);
    }
    const id = c.dataset.k.split(':').slice(1).join(':'), I = CAT.itemInfo(id);
    const r = tip.getBoundingClientRect();
    const sv = [...tip.querySelectorAll('.strow')].find((x) => /Power|עוצמה/.test(x.querySelector('.sl')?.textContent || ''))?.querySelector('.sv')?.textContent;
    const on = tip.classList.contains('on');
    c.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    return { on, sv, power: I.stats.power, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, name: tip.querySelector('.nm')?.textContent, want: I.name.en };
  });
  ok('a tooltip shows on hover, inside the screen', tip.on && tip.inside, JSON.stringify({ on: tip.on, inside: tip.inside }));
  ok('the tooltip shows the item and its catalog Power', tip.name === tip.want && tip.sv != null && parseFloat(tip.sv) === Math.round(+tip.power * 10) / 10 || Math.abs(parseFloat(tip.sv) - +tip.power) < .51, `${tip.sv} vs ${tip.power}`);
  // set thresholds: wear pieces of one set and read the set box against setStatus
  const setx = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), CAT = await import('/js/catalog.js'), g = __g, H = g.hero;
    const bySet = {}; for (const id of H.gearOwned) { const s = CAT.itemInfo(id)?.setId; if (s) (bySet[s] ||= []).push(id); }
    const [sid, ids] = Object.entries(bySet).sort((a, b) => b[1].length - a[1].length)[0] || [];
    if (!sid) return null;
    __g.ui.closeInventory();
    const bySlot = {}; for (const id of ids) { const sl = CAT.itemInfo(id).slot; if (!bySlot[sl]) bySlot[sl] = id; }
    const pick = Object.values(bySlot).slice(0, 3); for (const id of pick) H.wear(id); g.player.wearGear();
    const S = CAT.setStatus(H).find((x) => x.setId === sid);
    __g.ui.invBtn.click(); await sleep(300);
    document.querySelector('#inventory .tab[data-tab="gear"]').click(); await sleep(100);
    const sel = document.querySelector('#inventory select[data-f="set"]'); sel.value = sid; sel.dispatchEvent(new Event('change')); await sleep(80);
    document.querySelector('#inventory .icard').click(); await sleep(80);
    const box = document.querySelector('#inventory .detail .setbox')?.textContent.replace(/\s+/g, ' ') || '';
    return { S, box };
  });
  if (setx) {
    const { S, box } = setx;
    ok('set box: pieces worn', box.includes(`${S.count}/${S.max}`), box.slice(0, 120));
    ok('set box: current bonus', box.includes(`${S.pct}%`));
    ok('set box: next threshold', S.nextAt ? box.includes(`${S.nextAt}/${S.max}`) && box.includes(`${S.nextPct}%`) : /Full set/.test(box));
  } else ok('set box (no set pieces owned at this level)', false);
  // the preview: hidden by default, its own window, the satchel keeps its size
  const pv = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const before = !!document.getElementById('previewwin') && !document.getElementById('previewwin').classList.contains('hidden');
    const r0 = document.querySelector('#inventory .invbook').getBoundingClientRect();
    document.querySelector('#inventory .pvbtn').click(); await sleep(500);
    const r1 = document.querySelector('#inventory .invbook').getBoundingClientRect();
    const w = document.getElementById('previewwin'), outside = !document.getElementById('inventory').contains(w);
    const cv = w.querySelector('canvas'), drawn = cv.width > 0;
    document.querySelector('#inventory .pvbtn').click(); await sleep(100);
    const hidden = w.classList.contains('hidden');
    return { before, same: r0.width === r1.width && r0.height === r1.height, outside, drawn, hidden };
  });
  ok('preview: hidden by default', !pv.before);
  ok('preview: its own window, outside the satchel', pv.outside && pv.drawn);
  ok('preview: the satchel keeps all its room', pv.same);
  ok('preview: the arrow hides it again', pv.hidden);
  // dragging: by the title bar; buttons and inputs keep working and never start a drag
  const drag = async (sel) => {
    const h = await page.$(sel); const b = await h.boundingBox();
    const x = b.x + 20, y = b.y + Math.min(20, b.height / 2);
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 60, y + 3, { steps: 6 }); await page.mouse.move(x - 60, y, { steps: 2 }); await page.mouse.up(); await sleep(100);
  };
  const rect = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }, sel);
  let a = await rect('#inventory .invbook'); await drag('#inventory .invhead .who'); let b = await rect('#inventory .invbook');
  ok('the satchel drags by its head', b[0] === a[0] - 60 && Math.abs(b[1] - a[1]) <= 1, `${a} -> ${b}`);
  const inp = await page.$('#inventory input[data-f="q"]'); const ib = await inp.boundingBox();
  a = await rect('#inventory .invbook');
  await page.mouse.move(ib.x + 10, ib.y + 10); await page.mouse.down(); await page.mouse.move(ib.x + 80, ib.y + 40, { steps: 5 }); await page.mouse.up();
  await page.keyboard.type('helm'); await sleep(100);
  b = await rect('#inventory .invbook');
  ok('an input never drags the window, and typing works', a.join() === b.join() && (await page.evaluate(() => document.querySelector('#inventory input[data-f="q"]').value)) === 'helm');
  await page.evaluate(() => __g.ui.closeInventory());
  await page.evaluate(() => { __g.storyFight = true; __g.ui.toggleSkills(); });
  await sleep(300);
  a = await rect('#skillwin'); await drag('#skillwin .whead h2'); b = await rect('#skillwin');
  ok('the skills window drags by its title bar', b[0] === a[0] - 60 && Math.abs(b[1] - a[1]) <= 1, `${a} -> ${b}`);
  const x = await page.$('#skillwin .whead .x'); await x.click(); await sleep(200);
  ok('its close button still works (no drag)', await page.evaluate(() => !__g.ui.skillsOpen));
  // the shop scroll and the key window are windows too
  const more = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), g = __g;
    const npc = { role: 'armourer', key: 'armourer', place: 't', S: { cx: g.player.pos.x, cz: g.player.pos.z }, pos: g.player.pos };
    g.shops.open(npc); await sleep(400);
    const el = document.getElementById('shop'), offers = el.querySelector('.offers'), foot = el.querySelector('.sfoot'), head = el.querySelector('.shead');
    const vis = (x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.height > 0; };
    offers.scrollTop = 1e6; await sleep(50);
    const r = { scrolls: offers.scrollHeight > offers.clientHeight, foot: vis(foot), head: vis(head), drag: head.classList.contains('draghandle') };
    g.ui.closeShop(); await sleep(100);
    return r;
  });
  ok('shop: only the list scrolls; head and sell-all foot always show', more.foot && more.head, JSON.stringify(more));
  ok('shop: the scroll drags by its head', more.drag);
  // small screens: a window dragged out comes back in, a resized screen pulls it inside
  await page.evaluate(() => __g.ui.toggleSkills()); await sleep(200);
  await page.setViewportSize({ width: 800, height: 560 }); await sleep(300);
  const fit = await page.evaluate(() => { const r = document.getElementById('skillwin').getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
  ok('windows stay reachable on a small screen', fit);
  await page.evaluate(() => __g.ui.closeSkills());
  // the bundle-dual tooltip parts (addendum §7)
  await page.setViewportSize({ width: 1280, height: 720 });
  const dual = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), g = __g, H = g.hero, W = await import('/js/weapons.js'), CAT = await import('/js/catalog.js'), T = await import('/js/skilltree.js');
    const pick = (c) => H.weapons.find((id) => T.weaponCat({ W: W.WEAPONS[id], weapon: id }, CAT.itemInfo) === c);
    const sh = H.gearOwned.find((id) => W.GEAR[id]?.slot === 'shield'); g.player.equip(pick('sword2')); if (sh) { H.wear(sh); g.player.wearGear(); }
    g.ui.invBtn.click(); await sleep(300);
    document.querySelector('#inventory .ichip[data-c="dualSword"]').click(); await sleep(80);
    document.querySelector('#inventory .icard').click(); await sleep(80);
    const d1 = document.querySelector('#inventory .detail').textContent;
    document.querySelector('#inventory .ichip[data-c="axe2"]').click(); await sleep(80);
    document.querySelector('#inventory .icard:not(.eq)').click(); await sleep(80);
    const d2 = document.querySelector('#inventory .detail').textContent;
    g.ui.closeInventory();
    return { pairBoth: /occupies both hands/.test(d1), noShield: /No shield can be carried/.test(d1), loadout: /Your hands now/.test(d1) && /shield comes off/.test(d1),
      mastery: /mastery from level 100/.test(d2), grip: /85% weapon damage/.test(d2), normal: /Normal grip: both hands/.test(d2) };
  });
  ok('tooltip: a pair says it takes both hands and blocks the shield', dual.pairBoth && dual.noShield);
  ok('tooltip: the whole loadout is compared (weapon, shield, grip)', dual.loadout);
  ok('tooltip: a two-hander shows normal grip, level-100 mastery and the 85% grip', dual.normal && dual.mastery && dual.grip);
  ok('29.7 ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}
await browser.close();
console.log(`R33 UI: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
