// v31b home screen and save slots (Roy 24.10, item 6; his pick: option 1, "The Quiet Stele").
// Runs the real game in headless Chromium from the home screen (no ?play=1) and drives it with keys and clicks:
//   1. a fresh player: no saves -> no Continue, New Game is the focus and starts a game in slot 1 (summary, play time, picture)
//   2. one save: Continue opens a picker of one; New Game goes to a free slot without asking anything
//   3. three saves: settings changed on the home screen (music, graphics, volume) are the in-game settings; Continue lists the
//      three newest first and the chosen card loads that very slot
//   4. three saves full: New Game asks which to delete, then asks again ("cannot be undone"); Keep / Esc go back, Delete
//      forever empties that slot and the new game takes it
//   5. migration: an old single save ('serpents-oath-save') becomes slot 1 with its progress; the old key stays; the keys and
//      cards read move to the player record; the language is kept where the launcher reads it
//   6. the cloud copy (a stand-in for claude.ai's db): the newer of local and cloud wins, for slots and for the migration
//   PORT=8992 node tests/v31b_home.mjs    (a static server serving this folder on PORT)
// Prints one line per check and "V31B HOME: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8992);
const URL = `http://localhost:${PORT}/index.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

// a save as the game writes it (v 2, a hero), small: chapter, level, where, when
const DAY = 864e5;
const rec = (lv, ch, place, ago, pt) => ({ v: 2, wh: 5018, hero: { level: lv }, story: { ch, done: [] }, stage: 1, flags: {}, discovered: [], pt, t: Date.now() - ago, sum: { ch, lv, area: place } });
const AREA = { elaia: { he: 'אליאה', en: 'Elaia' }, thebai: { he: 'תבאי', en: 'Thebes' }, knossos: { he: 'קנוסוס', en: 'Knossos' } };
async function home(store, lang = 'en') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(URL);
  await page.evaluate(([s, l]) => { localStorage.clear(); if (l) localStorage.setItem('serpents-oath-lang', l); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, [store, lang]);
  await page.reload();
  await page.waitForSelector('#title.home .plq', { timeout: 60000 });
  await sleep(600);
  return { page, errors };
}
const view = (page) => page.evaluate(() => ({
  screen: document.querySelector('#title.home .hstage')?.dataset.screen,
  cont: !!document.querySelector('#title [data-a=continue]'), neu: document.querySelector('#title [data-a=new]')?.className || '',
  focus: document.activeElement?.dataset?.a || document.activeElement?.dataset?.slot || document.activeElement?.className || '',
  cards: [...document.querySelectorAll('#title .card')].map((c) => +c.dataset.slot),
  text: document.querySelector('#title .scene')?.innerText || '',
}));
const ls = (page, k) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return localStorage.getItem(k); } }, k);
const waitPlay = (page) => page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 });

// ================================================================== 1. a fresh player
{
  const { page, errors } = await home({});
  const v = await view(page);
  ok('fresh: no Continue without a save', !v.cont);
  ok('fresh: New Game takes the gold plaque and the focus', /main/.test(v.neu) && v.focus === 'new', `${v.neu} / focus ${v.focus}`);
  ok('fresh: no save letters anywhere', !/\b[ABC]\b|[ΑΒΓ]/.test(v.text));
  ok('language kept for the launcher: own key and the old save\'s lang', (await ls(page, 'serpents-oath-lang')) === 'en' && (await ls(page, 'serpents-oath-save'))?.lang === 'en');
  await page.keyboard.press('Enter');
  await waitPlay(page);
  ok('fresh: New Game starts the game in slot 1', (await ls(page, 'serpents-oath-active')) === 1);
  await sleep(4000);
  await page.evaluate(() => { __g.thumbT = 0; __g.autosave(); });
  await sleep(1500);
  const s1 = await ls(page, 'serpents-oath-save-1');
  ok('fresh: slot 1 holds the journey with its summary', s1?.v === 2 && !!s1.hero && s1.sum?.ch === 'prologue' && s1.sum?.lv >= 1 && !!s1.sum?.area?.en, JSON.stringify(s1?.sum));
  ok('fresh: play time runs', s1?.pt >= 2, `pt ${s1?.pt}`);
  const th = await page.evaluate(() => localStorage.getItem('serpents-oath-thumb-1') || '');
  ok('fresh: a small JPEG picture of the game view, kept apart from the save', th.startsWith('data:image/jpeg') && th.length < 40000 && !JSON.stringify(s1).includes('data:image'), `${th.length} chars`);
  ok('fresh: no player settings inside the slot (keys, music)', !('keys' in s1) && !('music' in s1));
  ok('fresh ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// ================================================================== 2. one save
{
  const { page, errors } = await home({ 'serpents-oath-slots': '1', 'serpents-oath-save-2': rec(7, 'ch1', AREA.elaia, DAY, 4000) });
  let v = await view(page);
  ok('one save: Continue shows it (chapter, area, level) and has the focus', v.cont && v.focus === 'continue' && /Chapter 1/.test(v.text) && /Elaia/.test(v.text) && /Lv\s*7/.test(v.text), v.text.slice(0, 120).replace(/\n/g, ' | '));
  ok('one save: New Game is the separate outlined plaque', /\bnew\b/.test(v.neu) && !/main/.test(v.neu));
  await page.keyboard.press('Enter'); await sleep(300); v = await view(page);
  ok('one save: Continue opens the save picker with the one save', v.screen === 'continue' && v.cards.join() === '2');
  await page.keyboard.press('Escape'); await sleep(200); v = await view(page);
  ok('one save: Esc goes back home, focus on Continue', v.screen === 'home' && v.focus === 'continue');
  await page.keyboard.press('ArrowDown'); await sleep(100);
  ok('one save: arrow down reaches New Game', (await view(page)).focus === 'new');
  await page.keyboard.press('Enter'); await sleep(300);
  ok('one save: New Game goes straight to a free slot (1), nothing deleted', (await ls(page, 'serpents-oath-active')) === 1 && (await ls(page, 'serpents-oath-save-2'))?.hero?.level === 7 && !(await page.$('#title')));
  ok('one save ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

const THREE = { 'serpents-oath-slots': '1', 'serpents-oath-save-1': rec(5, 'ch1', AREA.elaia, 12 * DAY, 6700), 'serpents-oath-save-2': rec(31, 'ch4', AREA.knossos, 3600e3, 68900), 'serpents-oath-save-3': rec(14, 'ch2', AREA.thebai, 3 * DAY, 26700) };
// ================================================================== 3. three saves: settings, then continue the chosen one
{
  const { page, errors } = await home(THREE);
  // settings on the home screen: the game's own window, every topic but Language
  await page.click('[data-a=settings]'); await sleep(400);
  const hs = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#pause .ptab')].map((b) => b.dataset.tab), acts: [...document.querySelectorAll('#pause [data-a]')].map((b) => b.dataset.a), title: document.querySelector('#pause h2')?.textContent, vol: document.querySelectorAll('#pause .volbox input').length }));
  ok('home settings: the game\'s settings window with Game / Sound / Display / Controls (no Language)', hs.tabs.join() === 'game,sound,display,controls' && hs.title === 'Settings', hs.tabs.join());
  ok('home settings: music, effects, volumes, graphics, keys, how to play are there', ['music', 'sfx', 'gfx', 'keys', 'how'].every((a) => hs.acts.includes(a)) && hs.vol >= 3, hs.acts.join());
  await page.click('#pause .ptab[data-tab=sound]');
  await page.click('#pause [data-a=music]');
  await page.evaluate(() => { const i = document.querySelector('#pause .volbox input[data-k=sfx]'); i.value = 35; i.dispatchEvent(new Event('input')); });
  await page.click('#pause .ptab[data-tab=display]');
  let gfx = ''; for (let i = 0; i < 4 && !/Low/.test(gfx); i++) { await page.click('#pause [data-a=gfx]'); gfx = await page.$eval('#pause [data-a=gfx]', (b) => b.textContent); }
  await page.keyboard.press('Escape'); await sleep(300);
  ok('home settings: Esc closes it and the focus comes back to Settings', !(await page.$('#pause')) && (await view(page)).focus === 'settings');
  ok('home settings: music off is kept for the player', (await ls(page, 'serpents-oath-player'))?.music === false);
  // the picker: newest first, no letters
  await page.click('[data-a=continue]'); await sleep(300);
  let v = await view(page);
  ok('three saves: the picker lists them newest first', v.cards.join() === '2,3,1', v.cards.join());
  ok('three saves: no letters on the saves', !/(^|\s)[ABCΑΒΓ](\s|$)/m.test(v.text));
  ok('three saves: the newest is marked Latest', (await page.$eval('#title .card[data-slot="2"]', (c) => !!c.querySelector('.latest'))) && (await page.$$('#title .latest')).length === 1);
  await page.keyboard.press('ArrowRight'); await sleep(150);
  ok('three saves: arrows move between the cards', (await view(page)).focus === '3');
  await page.keyboard.press('Enter');
  await waitPlay(page);
  const g = await page.evaluate(() => ({ lv: __g.hero.level, ch: __g.story.ch, pt: Math.round(__g.playTime) }));
  ok('three saves: the chosen card loads that slot (level 14, chapter 2, its play time)', g.lv === 14 && g.ch === 'ch2' && g.pt >= 26700, JSON.stringify(g));
  ok('three saves: it is now the active slot', (await ls(page, 'serpents-oath-active')) === 3);
  await sleep(1500);
  // the same values in the game's pause window
  await page.evaluate(() => __g.ui.pauseBtn.click()); await sleep(400);
  const ig = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#pause .ptab')].map((b) => b.dataset.tab), acts: [...document.querySelectorAll('#pause [data-a]')].map((b) => b.dataset.a), music: document.querySelector('#pause [data-a=music]')?.textContent, gfx: document.querySelector('#pause [data-a=gfx]')?.textContent, sfxVol: document.querySelector('#pause .volbox input[data-k=sfx]')?.value }));
  ok('in game: the same settings window (home\'s topics are the game\'s, Language aside)', hs.tabs.every((x) => ig.tabs.includes(x)) && ig.tabs.filter((x) => !hs.tabs.includes(x)).every((x) => x === 'lang'), ig.tabs.join());
  ok('in game: every control of the home settings is there', hs.acts.filter((a) => a !== 'resume').every((a) => ig.acts.includes(a)));
  ok('in game: music off, effects at 35%, graphics Low, as set on the home screen', /off/i.test(ig.music) && ig.sfxVol === '35' && /Low/.test(ig.gfx), `${ig.music} / ${ig.sfxVol} / ${ig.gfx}`);
  ok('three saves ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// ================================================================== 4. three saves full: New Game asks twice
{
  const { page, errors } = await home(THREE, 'he');
  await page.click('[data-a=new]'); await sleep(300);
  let v = await view(page);
  ok('full: New Game asks which save to delete', v.screen === 'new' && v.cards.length === 3 && /כל שלוש השמירות תפוסות/.test(v.text));
  ok('full: Hebrew is right-to-left', await page.evaluate(() => document.documentElement.dir === 'rtl'));
  await page.keyboard.press('ArrowLeft'); await sleep(150); // (Hebrew: the next card is to the left)
  const target = +(await view(page)).focus;
  ok('full: the arrow moves to the next card in reading order', target === 3, String(target));
  await page.keyboard.press('Enter'); await sleep(300);
  v = await view(page);
  ok('full: a second question says it cannot be undone', v.screen === 'confirm' && /אי אפשר לבטל/.test(v.text) && /לתמיד/.test(v.text));
  ok('full: the safe answer has the focus', /keep/.test(v.focus));
  await page.keyboard.press('Enter'); await sleep(300); v = await view(page);
  ok('full: "No, keep it" goes back to the choice, the save untouched', v.screen === 'new' && (await ls(page, 'serpents-oath-save-3'))?.hero?.level === 14);
  await page.keyboard.press('Enter'); await sleep(300);
  await page.keyboard.press('Escape'); await sleep(300); v = await view(page);
  ok('full: Esc on the question goes back too', v.screen === 'new');
  await page.keyboard.press('Escape'); await sleep(300);
  ok('full: Esc again goes home', (await view(page)).screen === 'home');
  await page.click('[data-a=new]'); await sleep(300);
  await page.click('#title .card[data-slot="3"]'); await sleep(300);
  await page.click('#title .btn.kill'); await sleep(800);
  const s3 = await ls(page, 'serpents-oath-save-3');
  ok('full: Delete forever empties that slot (the others stay)', !s3?.hero && s3?.del === 1 && (await ls(page, 'serpents-oath-save-1'))?.hero?.level === 5 && (await ls(page, 'serpents-oath-save-2'))?.hero?.level === 31);
  ok('full: the new game takes the freed slot', (await ls(page, 'serpents-oath-active')) === 3 && !(await page.$('#title')));
  await waitPlay(page);
  await page.evaluate(() => __g.autosave()); await sleep(1200);
  const n3 = await ls(page, 'serpents-oath-save-3');
  ok('full: slot 3 now holds a new journey (prologue)', n3?.hero && n3.story?.ch === 'prologue' && !n3.del, JSON.stringify(n3?.sum));
  ok('full ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// ================================================================== 5. migration from the old single save
{
  const old = { v: 2, wh: 5018, lang: 'he', hero: { level: 9 }, story: { ch: 'ch2', done: ['c1_card'] }, stage: 3, flags: { met: 1 }, discovered: ['elaia'], pos: [1150, -170], t: Date.now() - 2 * DAY, howSeen: true, skillHowSeen: true, keys: { KeyQ: 'skill0' }, music: true, sfx: true, tips: { off: false, seen: ['howto'] } };
  const { page, errors } = await home({ 'serpents-oath-save': old }, null);
  const v = await view(page);
  ok('migration: the language comes from the old save (Hebrew)', await page.evaluate(() => document.documentElement.lang === 'he'));
  ok('migration: Continue shows the old journey (chapter 2, level 9)', v.cont && /פרק 2/.test(v.text) && /9/.test(v.text), v.text.slice(0, 100).replace(/\n/g, ' | '));
  const s1 = await ls(page, 'serpents-oath-save-1'), p = await ls(page, 'serpents-oath-player'), o = await ls(page, 'serpents-oath-save');
  ok('migration: slot 1 has the progress (hero, story, flags, places, position)', s1?.hero?.level === 9 && s1.story?.ch === 'ch2' && s1.flags?.met === 1 && s1.discovered?.[0] === 'elaia' && s1.pos?.[0] === 1150);
  ok('migration: the keys and the cards read moved to the player record', p?.keys?.KeyQ === 'skill0' && p.howSeen === true && p.tips?.seen?.[0] === 'howto' && !('keys' in s1));
  ok('migration: the old key is kept as a backup (with its lang for the launcher)', o?.hero?.level === 9 && o.lang === 'he');
  ok('migration: slot 1 is the active slot', (await ls(page, 'serpents-oath-active')) === 1);
  await page.reload(); await page.waitForSelector('#title.home .plq'); await sleep(500);
  ok('migration: runs once (a reload shows one save, not two)', (await page.evaluate(() => [1, 2, 3].filter((n) => JSON.parse(localStorage.getItem('serpents-oath-save-' + n) || 'null')?.hero).length)) === 1);
  ok('migration ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// ================================================================== 6. the cloud copy (claude.ai): newer wins, migration takes the newer old save
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  // a stand-in for window.claude's db and user (save.js uses doc(path).get / set only)
  await page.addInitScript(() => {
    const C = window.__cloud = JSON.parse(localStorage.getItem('__cloudSeed') || '{}');
    const db = { doc: (path) => ({ get: async () => ({ exists: path in C, data: () => JSON.parse(JSON.stringify(C[path])) }), set: async (v) => { C[path] = JSON.parse(JSON.stringify(v)); } }) };
    window.claude = { use: async (n) => (n === 'db' ? db : n === 'user' ? { id: async () => 'u1' } : null) };
  });
  await page.goto(URL);
  const U = 'data/users/u1/';
  const oldLocal = { v: 2, hero: { level: 3 }, story: { ch: 'ch1' }, t: Date.now() - 5 * DAY, lang: 'en' };
  const oldCloud = { v: 2, hero: { level: 12 }, story: { ch: 'ch2' }, t: Date.now() - DAY, keys: { KeyE: 'skill1' } };
  await page.evaluate(([a, b, U]) => { localStorage.clear(); localStorage.setItem('serpents-oath-save', JSON.stringify(a)); localStorage.setItem('__cloudSeed', JSON.stringify({ [U + 'save']: b })); }, [oldLocal, oldCloud, U]);
  await page.reload(); await page.waitForSelector('#title.home .plq', { timeout: 60000 }); await sleep(600);
  let s1 = await ls(page, 'serpents-oath-save-1'), c1 = await page.evaluate((U) => window.__cloud[U + 'save-1'], U);
  ok('cloud: migration takes the newer of the local and cloud old saves (cloud, level 12)', s1?.hero?.level === 12 && c1?.hero?.level === 12);
  ok('cloud: the account copy says so on the home screen', /Claude account/.test((await view(page)).text));
  // another device saved slot 2 later: it shows here and is copied down
  await page.evaluate(([U, r]) => { const seed = JSON.parse(localStorage.getItem('__cloudSeed')); Object.assign(seed, window.__cloud, { [U + 'save-2']: r }); localStorage.setItem('__cloudSeed', JSON.stringify(seed)); }, [U, rec(20, 'ch3', AREA.thebai, 600e3, 9000)]);
  await page.reload(); await page.waitForSelector('#title.home .plq'); await sleep(600);
  await page.click('[data-a=continue]'); await sleep(300);
  ok('cloud: a save made on another device appears (and newest first)', (await view(page)).cards.join() === '2,1' && (await ls(page, 'serpents-oath-save-2'))?.hero?.level === 20);
  ok('cloud: the slot picture is never in the cloud record', !JSON.stringify(await page.evaluate(() => window.__cloud)).includes('data:image'));
  ok('cloud ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

await browser.close();
console.log(`V31B HOME: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
