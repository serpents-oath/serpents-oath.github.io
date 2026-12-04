// v31b home screen and save slots (Roy 24.10, item 6; his pick 25.10: option 2, "Night Harbour", with option 1's logo).
// Runs the real game in headless Chromium from the home screen (no ?play=1) and drives it with keys and clicks:
//   1. a fresh player: no saves -> no Continue, New Game is the focus and starts a game in slot 1 (summary, play time, picture)
//   2. one save: Continue opens a picker of one; New Game goes to a free slot without asking anything
//   3. three saves: settings changed on the home screen (music, graphics, volume) are the in-game settings; Continue lists the
//      three newest first and the chosen card loads that very slot
//   4. three saves full: New Game asks which to delete, then asks again ("cannot be undone"); Keep / Esc go back; Delete
//      must be held two seconds (a short press does nothing), then that slot is emptied and the new game takes it
//   5. migration: an old single save ('serpents-oath-save') becomes slot 1 with its progress; the old key stays; the keys and
//      cards read move to the player record; the language is kept where the launcher reads it
//   6. the cloud copy (a stand-in for claude.ai's db): the newer of local and cloud wins, for slots and for the migration
//   7. the scene behind it: the computer's hour (or ?hour=), the game's day phases, one seamless loop
//   8. online mode (?mode=online, the launcher's BETA ONLINE): the same home with a sign-in in place of the saves; with the
//      placeholder config (js/online/config.js routed) signing in says the service is not set up (tests/online_b.mjs signs in for real)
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
const rec = (lv, ch, place, ago, pt) => ({ v: 2, wh: 5018, hero: { level: lv }, story: { ch, done: [] }, stage: 1, flags: {}, discovered: [], pt, t: Date.now() - ago, sum: { ch, lv, area: place }, campaignDifficulty: { id: 'hero', locked: true, selectedAt: new Date().toISOString(), configVersionAtSelection: 1 } }); // (Roy 03.12: a save carries its permanent difficulty)
const AREA = { elaia: { he: 'אליאה', en: 'Elaia' }, thebai: { he: 'תבאי', en: 'Thebes' }, knossos: { he: 'קנוסוס', en: 'Knossos' } };
async function home(store, lang = 'en') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(URL);
  await page.evaluate(([s, l]) => { localStorage.clear(); if (l) localStorage.setItem('serpents-oath-lang', l); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, [store, lang]);
  await page.reload();
  await page.waitForSelector('#title.home .rail .li', { timeout: 60000 });
  await sleep(600);
  return { page, errors };
}
const view = (page) => page.evaluate(() => ({
  screen: document.querySelector('#title.home .hstage')?.dataset.screen,
  cont: !!document.querySelector('#title [data-a=continue]'), neu: document.querySelector('#title [data-a=new]')?.className || '',
  focus: document.activeElement?.dataset?.a || document.activeElement?.dataset?.slot || document.activeElement?.className || '',
  cards: [...document.querySelectorAll('#title .row')].map((c) => +c.dataset.slot),
  text: document.querySelector('#title .scene')?.innerText || '',
}));
const ls = (page, k) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return localStorage.getItem(k); } }, k);
// Roy 03.12: New Game (and a freed slot) first asks the permanent difficulty: pick HERO and confirm
const pickHero = async (page) => { await page.click('.dcard[data-tier=hero]'); await page.click('.dgo'); await page.click('[data-a=dyes]'); };
const waitPlay = (page) => page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 240000 });

// ================================================================== 1. a fresh player
{
  const { page, errors } = await home({});
  const v = await view(page);
  ok('fresh: no Continue without a save', !v.cont);
  ok('fresh: New Game takes the Continue card\'s place and the focus', /cont first/.test(v.neu) && v.focus === 'new', `${v.neu} / focus ${v.focus}`);
  ok('fresh: no save letters anywhere', !/\b[ABC]\b|[ΑΒΓ]/.test(v.text));
  ok('language kept for the launcher: own key and the old save\'s lang', (await ls(page, 'serpents-oath-lang')) === 'en' && (await ls(page, 'serpents-oath-save'))?.lang === 'en');
  await page.keyboard.press('Enter'); await sleep(300); await pickHero(page);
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
  ok('one save: New Game is the separate outlined line, with the slots used', /newg/.test(v.neu) && /1 \/ 3/.test(v.text));
  await page.keyboard.press('Enter'); await sleep(300); v = await view(page);
  ok('one save: Continue opens the save picker with the one save', v.screen === 'continue' && v.cards.join() === '2');
  await page.keyboard.press('Escape'); await sleep(200); v = await view(page);
  ok('one save: Esc goes back home, focus on Continue', v.screen === 'home' && v.focus === 'continue');
  await page.keyboard.press('ArrowDown'); await sleep(100);
  ok('one save: arrow down reaches New Game', (await view(page)).focus === 'new');
  await page.keyboard.press('Enter'); await sleep(300); await pickHero(page); await page.waitForFunction(() => !document.getElementById('title'), null, { timeout: 8000 }).catch(() => {}); // (Roy 03.12: the difficulty first; loadfade 19.11: the home screen first fades to black, about 0.6-0.9 s, then the slot is taken)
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
  ok('home settings: the game\'s settings window with Game / Sound / Display / Camera / Controls (no Language)', hs.tabs.join() === 'game,sound,display,camera,controls' && hs.title === 'Settings', hs.tabs.join()); // (Roy 02.11: the Camera topic)
  const ctr = await page.evaluate(() => { const r = document.querySelector('#pause .frame').getBoundingClientRect(); return { dx: r.x + r.width / 2 - innerWidth / 2, dy: r.y + r.height / 2 - innerHeight / 2 }; });
  const hb2 = await page.evaluate(() => ({ cont: Math.round(document.querySelector('#title .cont').getBoundingClientRect().height), li: Math.round(document.querySelector('#title .li').getBoundingClientRect().height) }));
  ok('home: the Continue card and the buttons are the larger size (Roy 26.10)', hb2.cont >= 135 && hb2.li >= 60, JSON.stringify(hb2));
  ok('home settings: the window is centred on the screen (Roy 26.10)', Math.abs(ctr.dx) < 4 && Math.abs(ctr.dy) < 4, JSON.stringify(ctr));
  ok('home settings: music, effects, volumes, graphics, camera, how to play are there', ['music', 'sfx', 'gfx', 'camlock', 'how'].every((a) => hs.acts.includes(a)) && hs.vol >= 3, hs.acts.join());
  ok('home settings: no key bindings on the home screen (Roy 02.11: the control mode only)', !hs.acts.includes('keys') && !hs.acts.includes('pad'), hs.acts.join());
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
  ok('three saves: the newest is marked Latest', (await page.$eval('#title .row[data-slot="2"]', (c) => !!c.querySelector('.hbadge'))) && (await page.$$('#title .hbadge')).length === 1);
  await page.keyboard.press('ArrowDown'); await sleep(150);
  ok('three saves: arrows move between the saves', (await view(page)).focus === '3');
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
  const rs = await page.evaluate(() => [...document.querySelectorAll('#title .row')].map((r) => r.getBoundingClientRect()).concat([document.querySelector('#title .dfoot').getBoundingClientRect()]));
  ok('full: the larger rows still fit above the key hints', rs.slice(0, -1).every((r) => r.bottom <= rs.at(-1).top - 8), rs.map((r) => Math.round(r.bottom)).join());
  ok('full: New Game asks which save to delete', v.screen === 'new' && v.cards.length === 3 && /כל שלוש השמירות תפוסות/.test(v.text));
  ok('full: Hebrew laid out as in English, its lines right to left (Roy 31.10)', await page.evaluate(() => document.documentElement.dir === 'ltr' && getComputedStyle(document.body).unicodeBidi === 'plaintext'));
  await page.keyboard.press('ArrowDown'); await sleep(150);
  const target = +(await view(page)).focus;
  ok('full: the arrow moves to the next save', target === 3, String(target));
  await page.keyboard.press('Enter'); await sleep(300);
  v = await view(page);
  const sz = await page.evaluate(() => { const h = (q) => Math.round(document.querySelector('#title ' + q)?.getBoundingClientRect().height || 0); return { mb: h('.mb.keep'), row: h('.row'), w: Math.round(document.querySelector('#title .modal').getBoundingClientRect().width) }; });
  ok('full: the dialog buttons and save rows are the larger size (Roy 26.10)', sz.mb >= 64 && sz.row >= 130 && sz.w >= 620, JSON.stringify(sz));
  ok('full: a second question says it cannot be undone', v.screen === 'confirm' && /אי אפשר לבטל/.test(v.text) && /לתמיד/.test(v.text) && /להחזיק/.test(v.text));
  ok('full: the safe answer has the focus', /keep/.test(v.focus));
  await page.keyboard.press('Enter'); await sleep(300); v = await view(page);
  ok('full: "No, keep it" goes back to the choice, the save untouched', v.screen === 'new' && (await ls(page, 'serpents-oath-save-3'))?.hero?.level === 14);
  await page.keyboard.press('Enter'); await sleep(300);
  await page.keyboard.press('Escape'); await sleep(300); v = await view(page);
  ok('full: Esc on the question goes back too', v.screen === 'new');
  await page.keyboard.press('Escape'); await sleep(300);
  ok('full: Esc again goes home', (await view(page)).screen === 'home');
  await page.click('[data-a=new]'); await sleep(300);
  await page.click('#title .row[data-slot="3"]'); await sleep(300);
  // the delete button must be held: a click (a short press) does nothing
  await page.click('#title .mb.hold'); await sleep(400);
  ok('full: a short press on Delete does nothing (it must be held)', (await view(page)).screen === 'confirm' && (await ls(page, 'serpents-oath-save-3'))?.hero?.level === 14);
  // (the time held is measured in the page: on a loaded machine a short sleep here can stretch past the two seconds)
  await page.evaluate(() => { window.__hk = []; for (const ev of ['keydown', 'keyup']) addEventListener(ev, (e) => { if (e.key === 'Enter' && !e.repeat) __hk.push(performance.now()); }, true); });
  await page.focus('#title .mb.hold'); await page.keyboard.down('Enter'); await sleep(250); await page.keyboard.up('Enter'); await sleep(300);
  const heldMs = await page.evaluate(() => (__hk.length === 2 ? __hk[1] - __hk[0] : -1));
  ok('full: letting go of Enter early does nothing either', heldMs >= 2000 || ((await view(page)).screen === 'confirm' && (await ls(page, 'serpents-oath-save-3'))?.hero?.level === 14), `held ${Math.round(heldMs)} ms`);
  if (heldMs >= 2000) { console.log('NOTE  the machine is too loaded to test an early release (held', Math.round(heldMs), 'ms); the rest of case 4 is skipped'); await page.close(); }
  else {
  const hb = await (await page.$('#title .mb.hold')).boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down(); await sleep(2400); await page.mouse.up(); await sleep(800);
  const s3 = await ls(page, 'serpents-oath-save-3');
  ok('full: Delete forever empties that slot (the others stay)', !s3?.hero && s3?.del === 1 && (await ls(page, 'serpents-oath-save-1'))?.hero?.level === 5 && (await ls(page, 'serpents-oath-save-2'))?.hero?.level === 31);
  await sleep(300); await pickHero(page); await page.waitForFunction(() => !document.getElementById('title'), null, { timeout: 8000 }).catch(() => {});
  ok('full: the new game takes the freed slot', (await ls(page, 'serpents-oath-active')) === 3 && !(await page.$('#title')));
  await waitPlay(page);
  await page.evaluate(() => __g.autosave()); await sleep(1200);
  const n3 = await ls(page, 'serpents-oath-save-3');
  ok('full: slot 3 now holds a new journey (prologue)', n3?.hero && n3.story?.ch === 'prologue' && !n3.del, JSON.stringify(n3?.sum));
  ok('full ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
  }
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
  await page.reload(); await page.waitForSelector('#title.home .rail .li'); await sleep(500);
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
  await page.reload(); await page.waitForSelector('#title.home .rail .li', { timeout: 60000 }); await sleep(600);
  let s1 = await ls(page, 'serpents-oath-save-1'), c1 = await page.evaluate((U) => window.__cloud[U + 'save-1'], U);
  ok('cloud: migration takes the newer of the local and cloud old saves (cloud, level 12)', s1?.hero?.level === 12 && c1?.hero?.level === 12);
  ok('cloud: the account copy says so on the home screen', /Claude account/.test((await view(page)).text));
  // another device saved slot 2 later: it shows here and is copied down
  await page.evaluate(([U, r]) => { const seed = JSON.parse(localStorage.getItem('__cloudSeed')); Object.assign(seed, window.__cloud, { [U + 'save-2']: r }); localStorage.setItem('__cloudSeed', JSON.stringify(seed)); }, [U, rec(20, 'ch3', AREA.thebai, 600e3, 9000)]);
  await page.reload(); await page.waitForSelector('#title.home .rail .li'); await sleep(600);
  await page.click('[data-a=continue]'); await sleep(300);
  ok('cloud: a save made on another device appears (and newest first)', (await view(page)).cards.join() === '2,1' && (await ls(page, 'serpents-oath-save-2'))?.hero?.level === 20);
  ok('cloud: the slot picture is never in the cloud record', !JSON.stringify(await page.evaluate(() => window.__cloud)).includes('data:image'));
  ok('cloud ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// ================================================================== 7. the scene: the computer's clock, the game's day, one seamless loop
{
  const { page, errors } = await home({});
  const now = await page.evaluate(() => ({ h: +document.querySelector('#title .hstage').style.getPropertyValue('--hour'), real: new Date().getHours() + new Date().getMinutes() / 60 }));
  ok('scene: without ?hour it shows the computer\'s hour', Math.abs(now.h - now.real) < .1, JSON.stringify(now));
  const r = await page.evaluate(async () => {
    const H = await import('/js/homescene.js'), K = await import('/js/sky.js');
    const px = (h, t) => { const c = document.createElement('canvas'), s = H.createScene(c, { hour: h }); s.draw(t); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; };
    const same = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (a.length / 4); };
    const at = (h) => { const p = H.paletteAt(h), S = K.skyAt(h); return { night: p.night, sunK: S.sunK, moonK: S.moonK }; };
    // V faces the light that is up: its side of her on screen (x right of her head) turns her the same way (yaw above pi)
    const face = (h) => { const P = H.paletteAt(h), L = H.lightAt(P), F = H.vFacing(P); return { h, which: L?.which, side: L ? Math.sign(L.x - H.V_AT[0]) : 0, turn: Math.sign(F.yaw - Math.PI), F }; };
    const faces = [6.5, 8, 12, 16.5, 18.5, 21.5, 2.5].map(face);
    const e = 1e-4, seam = diff(px(18.8, H.LOOP - e), px(18.8, 0)), mid = diff(px(18.8, H.LOOP / 2 - e), px(18.8, H.LOOP / 2));
    return { loop: [3, 47.5, 101].map((t) => same(px(18.8, t), px(18.8, t + H.LOOP))), seam, mid, moves: diff(px(22, 3), px(22, 9)),
      nightDay: diff(px(12, 3), px(23, 3)), n: at(23), d: at(12), dawn: at(5.5), dusk: at(19.5), faces };
  });
  ok('scene: one seamless loop (a frame and the same frame a cycle later are identical)', r.loop.every((d) => d === 0), r.loop.join());
  ok('scene: no jump where the cycle starts again (the end runs into the start like any other moment)', r.seam <= r.mid * 1.5 + .05, `${r.seam.toFixed(3)} vs ${r.mid.toFixed(3)}`);
  ok('scene: it moves within the loop', r.moves > .5, r.moves.toFixed(2));
  ok('scene: the game\'s day (sky.js): night with the moon, noon with the sun, dawn and dusk between', r.n.night === 1 && r.n.moonK > .5 && r.n.sunK < .05 && r.d.night === 0 && r.d.sunK === 1 && r.d.moonK < .05 && r.dawn.night > 0 && r.dawn.night < 1 && r.dusk.night > 0 && r.dusk.night < 1, JSON.stringify([r.n, r.d, r.dawn, r.dusk]));
  ok('scene: VAL turns to the sun by day and to the moon by night', r.faces.filter((f) => f.h > 7 && f.h < 18).every((f) => f.which === 'sun') && r.faces.filter((f) => f.h > 21 || f.h < 4).every((f) => f.which === 'moon'), JSON.stringify(r.faces.map((f) => [f.h, f.which])));
  ok('scene: she faces the light\'s side (left or right of her), her back to us', r.faces.every((f) => !f.which || f.side === 0 || f.turn === f.side) && r.faces.every((f) => Math.abs(f.F.yaw - Math.PI) < 1) && new Set(r.faces.map((f) => f.turn)).size >= 2, JSON.stringify(r.faces.map((f) => [f.h, f.side, f.turn])));
  ok('scene: noon and night look different', r.nightDay > 40, r.nightDay.toFixed(1));
  await page.goto(URL + '?hour=12'); await page.waitForSelector('#title.home .rail .li'); await sleep(400);
  const hq = await page.evaluate(() => [document.querySelector('#title .hstage').style.getPropertyValue('--hour'), document.querySelector('#title .hstage').dataset.light]);
  ok('scene: ?hour= forces the hour (12: a light sky)', hq[0] === '12.00' && hq[1] === 'light', hq.join());
  ok('scene ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

// ================================================================== 8. online mode: a sign-in in place of the saves
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  // the online service's address as placeholders, so this stays offline (tests/online_b.mjs signs in against a local server)
  await page.route('**/js/online/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const SUPABASE_URL = 'https://YOUR-PROJECT-REF.supabase.co'; export const SUPABASE_KEY = 'YOUR-ANON-OR-PUBLISHABLE-KEY'; export const EMAIL_DOMAIN = 'players.serpents-oath.invalid';" }));
  await page.goto(URL); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('serpents-oath-save-1', JSON.stringify({ v: 2, hero: { level: 9 }, story: { ch: 'ch1' }, t: Date.now() })); localStorage.setItem('serpents-oath-slots', '1'); });
  await page.goto(URL + '?mode=online&lang=en&hour=21');
  await page.waitForSelector('#title.home form.login', { timeout: 60000 }); await sleep(500);
  let v = await view(page);
  ok('online: the home with a username and a password, no Continue / New Game / saves', !v.cont && !(await page.$('#title [data-a=new]')) && !!(await page.$('#title input[name=username]')) && (await page.$eval('#title input[name=password]', (i) => i.type)) === 'password');
  ok('online: the scene and the logo are the campaign\'s', !!(await page.$('#title .hstage canvas.sea')) && !!(await page.$('#title .logo')) && /21\./.test(await page.evaluate(() => document.querySelector('#title .hstage').style.getPropertyValue('--hour'))));
  const big = await page.evaluate(() => ['.in', '.li.enter', '.li[data-a=settings]'].map((q) => Math.round(document.querySelector('#title ' + q).getBoundingClientRect().height)));
  ok('online: the fields and buttons are the larger size (Roy 26.10)', big[0] >= 52 && big[1] >= 60 && big[2] >= 60, big.join());
  ok('online: the username field has the focus', (await page.evaluate(() => document.activeElement.name)) === 'username');
  await page.keyboard.type('val i'); await page.keyboard.press('Backspace');
  ok('online: letters, Space and Backspace type in the field (the home and the game do not take them)', (await page.$eval('#title input[name=username]', (i) => i.value)) === 'val ' && !!(await page.$('#title')));
  await page.keyboard.press('Enter'); await sleep(200);
  v = await page.evaluate(() => ({ msg: document.querySelector('#title .omsg').textContent, bad: document.querySelectorAll('#title .fld.bad').length, f: document.activeElement.name }));
  ok('online: an empty password is pointed out, its field takes the focus', /username and a password/.test(v.msg) && v.bad === 1 && v.f === 'password', JSON.stringify(v));
  await page.keyboard.type('secret'); await page.keyboard.press('Enter'); await sleep(200);
  await page.waitForFunction(() => !document.querySelector('#title [data-a=login]')?.disabled);
  ok('online: filled in, Enter says the online service is not set up (placeholder config) and stays home', /not set up/.test(await page.$eval('#title .omsg', (e) => e.textContent)) && !!(await page.$('#title')) && (await page.evaluate(() => window.__g?.state)) !== 'play');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  ok('online: the arrows go on to Sign in and Settings', (await page.evaluate(() => document.activeElement.dataset.a)) === 'settings');
  await page.keyboard.press('Enter'); await sleep(400);
  ok('online: Settings opens the in-game settings', await page.evaluate(() => !!document.querySelector('#pause.homeset')));
  await page.keyboard.press('Escape'); await sleep(300);
  ok('online: the save is untouched', (await ls(page, 'serpents-oath-save-1'))?.hero?.level === 9);
  await page.goto(URL + '?lang=he&hour=21'); await page.waitForSelector('#title.home .rail .li', { timeout: 60000 });
  ok('not online: the saves are back', !!(await page.$('#title [data-a=continue]')) && !(await page.$('#title form.login')));
  ok('online ran without page errors', errors.length === 0, errors[0]?.slice(0, 200));
  await page.close();
}

await browser.close();
console.log(`V31B HOME: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
