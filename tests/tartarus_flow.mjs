// BETA ONLINE, SPECIAL EVENT "TARTARUS" in the game itself (Roy 19.11), an online dev start with the page's stand-in server
// (js/online/events/tartarus/server.js devTartarusServer: the migration's rules on Maps). One page, one run:
//   * every site of the catalog is fair ground in the game (dry, flat, no town, no place, no road under the arena)
//   * the notice: the name on the screen, the clock, the pin on the map, the burning ring; the hero in the ring attends
//   * the lock: GOOD LUCK, the land opens (the deck lifts her), she is chosen, three hands rise
//   * the fight: the land's blows are drawn and hurt her; her blows on a hand count their fixed worth (Roy 20.11: arena.js
//     worthOf, not the game's damage) and reach the server; the phases, the Chains of
//     Erebus, the Final Seal; TARTARUS SEALED; the reward goes into the satchel ONCE (a second claim pays nothing); a rare
//     find is taken from its golden seal by the server's word
//   * the draw calls of the arena view, and what the arena itself adds to a frame (Documentation/PERFORMANCE_RULES.md)
//   * the world afterwards: no model, no hands, the deck off, the pin gone, the HUD shut
//   * a second event where another is chosen: she is cast out past the chains and cannot walk back in
// Starts its own static server. PORT=<free port> node tests/tartarus_flow.mjs   (SHEET=<file.jpg>: the contact sheet)
// Headless Chromium on a busy machine is slow: the run takes several minutes.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = +(process.env.PORT || 9817), SHEET = process.env.SHEET || '';
const PW = process.env.PW_CORE || process.env.PW || '/opt/node-tools/node_modules/playwright/index.js'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}  ${i === '' ? '' : JSON.stringify(i).slice(0, 500)}`); };
const SITE = { id: 'thebai_se', x: -150, z: -850 };
const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
await sleep(1000);
const PWM = await import(PW), chromium = PWM.chromium || PWM.default?.chromium;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const shots = [];
try {
  const ctx = await browser.newContext({ viewport: { width: +(process.env.VW || 1280), height: +(process.env.VH || 720) } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 500)); });
  page.on('console', (m) => { if (/tartarus/i.test(m.text())) console.log('PAGE', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?mode=online&play=1&lang=en&nohow=1&nosave=1&lvl=200&story=ch2&place=elaia&hour=11&gfx=low&mouse=0`, { timeout: 300000 });
  const up = await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene && __g.tartarus, null, { timeout: 900000 }).then(() => true).catch(() => false);
  if (!up) throw new Error('the game did not start: ' + JSON.stringify(await page.evaluate(() => ({ g: !!window.__g, state: window.__g?.state, rig: !!window.__g?.player?.rig, cut: window.__g?.cutscene, tt: !!window.__g?.tartarus })).catch((e) => String(e))));
  await sleep(1500);
  await page.evaluate((s) => __g.teleport(s.x + 13, s.z + 13), SITE); await sleep(4000);
  const T = (fn, a) => page.evaluate(fn, a);
  const until = (fn, a, ms = 240000) => page.waitForFunction(fn, a, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
  const snap = async (label) => { try { shots.push({ label, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') }); } catch (e) { console.log('(no shot)', label, String(e).slice(0, 100)); } };
  // a quiet field: no wild monsters in the pictures or in the count
  await T(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies) { e.dead = true; if (e.rig?.root) e.rig.root.visible = false; e.bar && (e.bar.visible = false); } g.enemies.length = 0; });

  // ---------------------------------------------------------------- the catalog
  const sites = await T(async () => {
    const Tn = await import('/js/terrain.js'), C = await import('/js/online/events/tartarus/core.js'), g = __g, out = [];
    for (const s of C.SITES) {
      let lo = Infinity, hi = -Infinity, wet = 0, road = Infinity, deck = 0;
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = s.x + i * 8, z = s.z + j * 8; if (Math.hypot(i, j) * 8 > 47) continue; const h = Tn.heightAt(x, z); if (Math.hypot(i, j) * 8 <= 31) { lo = Math.min(lo, h); hi = Math.max(hi, h); } if (Tn.waterLevelAt(x, z) > .01) wet++; road = Math.min(road, Tn.roadAt(x, z)); if (Tn.deckAt(x, z, true) != null) deck++; }
      let place = Infinity; for (const p of Tn.placeList || []) place = Math.min(place, Math.hypot(p.x - s.x, p.z - s.z) - (p.r || 0));
      out.push({ id: s.id, flat: +(hi - lo).toFixed(2), wet, road: +road.toFixed(1), deck, place: Math.round(place), town: !!g.townAt?.(s.x, s.z, 60), inWorld: Tn.inWorld(s.x, s.z), named: !!(s.name.en && s.name.he && s.name.es) });
    }
    return out;
  });
  ok('ten sites, each named in three languages', sites.length === 10 && sites.every((s) => s.named));
  ok('every site: dry, inside the world, no deck, flat within 2 m over the arena', sites.every((s) => s.wet === 0 && s.inWorld && s.deck === 0 && s.flat <= 2), sites.map((s) => [s.id, s.flat]));
  ok('every site: no town within 60 m of it, 250 m+ from every place, no road under the arena', sites.every((s) => !s.town && s.place >= 250 && s.road > 4), sites.map((s) => [s.id, s.place, s.road]));

  // ---------------------------------------------------------------- the notice
  await T(async () => { const g = __g, { renderHooks } = await import('/js/render.js'); let n = 0; const h = (R) => { if (R === g.R) n = R.renderer.info.render.calls; }; renderHooks.post.push(h); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); renderHooks.post.splice(renderHooks.post.indexOf(h), 1); window.__base = n; });
  const hp0 = await T(() => ({ exp: __g.hero.exp, lvl: __g.hero.level, dr: __g.hero.count?.('drachma') ?? 0, ground: __g.world.ground(-150, -850), mode: __g.tartarus.server.mode }));
  ok('a dev start: the stand-in is the server (no account)', hp0.mode === 'local', hp0);
  const v0 = await T((s) => { __g.tartarus.server.local.C.attendFreshS = 900; /* (a headless page on a busy machine can stand still for a long while) */ window.__f = 0; window.__bigs = new Set(); window.__stages = new Set(); __g.updaters.push({ fn: () => { window.__f++; window.__stages.add(__g.tartarus.state.stage); const b = document.querySelector('#tthud [data-k=big]'); if (b && b.textContent) window.__bigs.add(b.textContent); } }); return __g.tartarus.dev({ notice: 40, site: s.id }); }, SITE);
  ok('started: announced at the asked site', v0.state === 'announced' && v0.site === SITE.id && v0.x === SITE.x, { state: v0.state, site: v0.site });
  await until(() => __g.tartarus.state.stage === 'announced' && document.querySelector('#tthud .tt-title')?.textContent);
  await sleep(1200);
  const a1 = await T(() => ({ title: document.querySelector('#tthud [data-k=title]').textContent, clock: document.querySelector('#tthud [data-k=clock]').textContent, ring: document.querySelector('#tthud [data-k=ring]').textContent, pin: __g.mapPins.get('tartarus'), big: document.querySelector('#tthud [data-k=big]').textContent,
    staging: !!__g.tartarus.arena?.staging, status: __g.tartarus.status() }));
  ok('"SPECIAL EVENT INCOMING — TARTARUS" on the screen, with the clock', a1.title === 'SPECIAL EVENT INCOMING — TARTARUS' && /^00:\d\d$/.test(a1.clock) && a1.big === a1.title, a1);
  ok('the site is pinned on the map; the burning ring stands on the land', a1.pin?.x === SITE.x && a1.pin?.z === SITE.z && a1.staging, a1.pin);
  ok('tartarusStatus() for the framework', a1.status.state === 'announced' && a1.status.stage === 'announced' && a1.status.site === SITE.id);
  await until(() => __g.tartarus.state.view?.me?.attending === true, null, 60000);
  ok('she stands in the ring: the server counts her', await T(() => __g.tartarus.state.view.me?.attending === true && __g.tartarus.state.view.attendees === 1 && /in the ring/.test(document.querySelector('#tthud [data-k=ring]').textContent)));
  await snap('1. The notice: the clock, the ring on the land');
  const again = await T(() => __g.tartarus.dev({ notice: 40 }));
  ok('a second start answers the same event', again.existing === true && again.id === v0.id);

  // ---------------------------------------------------------------- the lock and the eruption
  console.log('frames so far', await T(() => window.__f), 'stage', await T(() => __g.tartarus.state.stage));
  ok('the lock comes', await until(() => __g.tartarus.state.stage === 'erupt' || __g.tartarus.state.stage === 'fight', null, 180000));
  await until(() => window.__bigs.has('GOOD LUCK'), null, 20000);
  const e1 = await T(() => ({ big: window.__bigs.has('GOOD LUCK') ? 'GOOD LUCK' : [...window.__bigs].join('|'), chosen: __g.tartarus.state.chosen, n: __g.tartarus.state.view.n, pin: !!__g.mapPins.get('tartarus') }));
  ok('GOOD LUCK; she is one of the chosen', e1.big === 'GOOD LUCK' && e1.chosen === true && e1.n === 1, e1);
  await sleep(5000); await snap('2. GOOD LUCK: the land opens');
  ok('the fight begins', await until(() => __g.tartarus.state.stage === 'fight', null, 120000));
  await until(() => (__g.tartarus.state.view.active || []).length > 0 && __g.tartarus.arena.hk[0] > .9, null, 60000);
  const f1 = await T(async () => {
    const g = __g, A = g.tartarus.arena, M = await import('/js/online/events/tartarus/model.js'), p = g.player.pos;
    return { H: A.H, floor: g.world.ground(A.site.x, A.site.z), heroY: p.y, lift: M.LIFT, model: !!A.model?.root.visible, tris: A.model?.tris, bones: A.model?.nBones, parts: g.enemies.filter((e) => /^tartarus_/.test(e.type)).length,
      up: g.enemies.filter((e) => e.type === 'tartarus_hand' && e.up).length, active: g.tartarus.state.view.active, hp: g.tartarus.state.view.boss_hp, r: Math.hypot(p.x - A.site.x, p.z - A.site.z) };
  });
  ok('the arena stands: its floor is a deck over the land and she stands on it', f1.model && Math.abs(f1.floor - f1.H) < .01 && Math.abs(f1.heroY - f1.H) < .3 && f1.H - hp0.ground >= f1.lift - .01, f1);
  ok('six hands and two anchors to strike; the server says which are up', f1.parts === 8 && f1.up === f1.active.length && f1.up >= 1, f1);
  // the land's blows: drawn, and they hurt her
  await T(() => { const g = __g, A = g.tartarus.arena; g.player.pos.x = A.site.x - 10; g.player.pos.z = A.site.z - 10; g.player.snapGround(); }); // (nearer the maw, for the pictures)
  const hurtBy = await until(() => __g.hero.hp < __g.hero.maxHp, null, 180000); await T(() => { __g.godmode = true; });
  ok('the land strikes: a warning is drawn and a blow lands on her (she does not move)', hurtBy, await T(() => ({ hp: __g.hero.hp, mx: __g.hero.maxHp })));
  await until(() => __g.tartarus.arena.live.some((s) => !s.done), null, 30000); await sleep(600);
  await snap('3. The fight: the hands, the head, a red warning');
  // the draw calls of the arena view
  const draws = await T(async () => {
    const g = __g, { renderHooks } = await import('/js/render.js'), A = g.tartarus.arena; let n = 0, tri = 0;
    const h = (R) => { if (R === g.R) { n = R.renderer.info.render.calls; tri = R.renderer.info.render.triangles; } }; renderHooks.post.push(h);
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frame(); await frame(); const withArena = n, triWith = tri;
    const vis = [A.model.root.visible, A.overlay.mesh.visible], bars = g.enemies.filter((e) => /^tartarus_/.test(e.type) && e.bar.visible).length;
    A.model.root.visible = false; A.overlay.mesh.visible = false; const upd = A.update; A.update = () => {};
    await frame(); await frame(); const without = n, triWithout = tri;
    A.update = upd; A.model.root.visible = vis[0]; A.overlay.mesh.visible = vis[1]; renderHooks.post.splice(renderHooks.post.indexOf(h), 1);
    return { withArena, without, arena: withArena - without, tris: triWith - triWithout, bars, base: window.__base };
  });
  console.log('DRAWS', JSON.stringify(draws));
  ok('the arena adds 4 draw calls at most to the view (stone, its pass in the sun\'s shadow, the glow, the floor\'s warnings)', draws.arena <= 4 && draws.arena >= 2, draws);
  // her blows
  const hit = await T(async () => {
    const g = __g, e = g.enemies.find((x) => x.type === 'tartarus_hand' && x.up), down = g.enemies.find((x) => x.type === 'tartarus_hand' && !x.up), before = e.hp, srv0 = g.tartarus.state.view.hands[e.slot].hp;
    const { worthOf } = await import('/js/online/events/tartarus/arena.js'), { hitWorth } = await import('/js/online/events/tartarus/core.js'), { skillGate } = await import('/js/skills.js');
    const o = { style: g.hero.W.style }, want = worthOf(g, o);
    const r = e.damage(500000, g.player.pos, o), r2 = down ? down.damage(500000, g.player.pos, o) : false;
    return { r, r2, before, after: e.hp, mine: e.mine, want, byGate: hitWorth(skillGate(g.hero)), slot: e.slot, srv0, level: e.level, heroLevel: g.hero.level };
  });
  ok('a blow on a hand that is up counts its worth on the page (dps x strikeK x one basic blow, not the game\'s 500,000); one on a hand under the ground does not', hit.r === true && hit.after < hit.before && hit.mine === hit.want && hit.want === hit.byGate && hit.want >= 5 && hit.want <= 60 && hit.r2 === false && hit.level === hit.heroLevel, hit);
  ok('...and reaches the server with the next report', await until((h) => __g.tartarus.state.view.hands[h.slot].hp < h.srv0 && __g.tartarus.state.view.hp_left < __g.tartarus.state.view.boss_hp, hit, 30000), await T(() => ({ left: __g.tartarus.state.view.hp_left, of: __g.tartarus.state.view.boss_hp })));
  // she falls: no grave, she rises at the edge
  await T(() => { const g = __g; g.godmode = false; g.hero.hp = 1; g.player.inv = 0; g.player.hurtUntil = -1; g.player.damage(g.hero.maxHp * 5, g.player.pos, { pierce: true }); });
  const fell = await T(() => ({ dead: __g.player.dead, cut: !!__g.cutscene }));
  ok('a fall in the arena is the event\'s own (no death card)', fell.dead === true && fell.cut === false, fell);
  ok('...and she rises at the arena\'s near edge', await until(() => !__g.player.dead && __g.hero.hp > 1, null, 40000));

  // ---------------------------------------------------------------- the whole fight, quickly (the stand-in's allowance opened: the SQL test checks the cap)
  await T(async () => { const g = __g, L = g.tartarus.server.local, C = await import('/js/online/events/tartarus/core.js'); L.C.capMul = 1e7; window.__ttK = C.TT.strikeK; C.TT.strikeK = 150; /* (a blow counts ~900 for this run) */ g.godmode = true; if (g.player.dead) { g.player.dead = false; g.hero.hp = g.hero.maxHp; } window.__seen = { phases: new Set(), shield: false, seal: false, anchors: false, max: 0, shHands: -1, shNote: '', shFill: '' }; window.__anch = false;
    window.__iv = setInterval(() => { const v = g.tartarus.state.view, S = window.__seen; if (!v || v.state !== 'active') return; S.phases.add(v.phase); if (v.shield?.up) { S.shield = true; const nt = document.querySelector('#tthud [data-k=note]').textContent; if (/CHAINS/.test(nt)) { S.shNote = nt; S.shFill = document.querySelector('#tthud [data-k=fill]').className; S.shHands = g.enemies.filter((e) => e.type === 'tartarus_hand' && e.up).length; } } if (v.seal) S.seal = true;
      for (const e of g.enemies) if (/^tartarus_/.test(e.type) && e.up) { if (e.type === 'tartarus_anchor') { if (!window.__anch) continue; S.anchors = true; } e.damage(1, g.player.pos, { style: g.hero.W.style }); } }, 500); });
  ok('phase III: the Chains of Erebus go up', await until(() => window.__seen.shield, null, 240000), await T(() => ({ phase: __g.tartarus.state.view.phase })));
  await until(() => window.__seen.shHands >= 0, null, 15000); await snap('4. Phase III: the Chains of Erebus, the anchors');
  const sh = await T(() => { window.__anch = true; return { note: window.__seen.shNote, fill: window.__seen.shFill, handsUp: window.__seen.shHands }; });
  ok('under the shield the hands cannot be struck and the screen says what to break', sh.handsUp === 0 && /CHAINS OF EREBUS/.test(sh.note) && /sh/.test(sh.fill), sh);
  ok('the Final Seal comes', await until(() => window.__seen.seal, null, 300000));
  await snap('5. The Final Seal: every marked hand');
  ok('TARTARUS SEALED', await until(() => __g.tartarus.state.stage === 'reward', null, 300000), await T(() => ({ st: __g.tartarus.state.view?.state, left: __g.tartarus.state.view?.hp_left })));
  await T(async () => { clearInterval(window.__iv); (await import('/js/online/events/tartarus/core.js')).TT.strikeK = window.__ttK; });
  const seen = await T(() => ({ phases: [...window.__seen.phases], shield: window.__seen.shield, anchors: window.__seen.anchors, seal: window.__seen.seal, big: document.querySelector('#tthud [data-k=big]').textContent }));
  ok('all four phases were played, the anchors were struck, the words on the screen', seen.phases.length === 4 && seen.anchors && seen.big === 'TARTARUS SEALED', seen);
  // the reward
  await until(() => __g.flags?.ttApplied && Object.keys(__g.flags.ttApplied).length > 0, null, 30000); await sleep(1500);
  const rw = await T(async (h) => { const g = __g, L = g.tartarus.server.local, id = g.tartarus.state.view.id, row = L.rewards.get(id + '|' + g.tartarus.server.me());
    const before = { exp: g.hero.exp, lvl: g.hero.level }; const again = await g.tartarus.server.call('tartarus_claim', { p_event: id });
    return { applied: Object.keys(g.flags.ttApplied), reward: row?.reward, acked: row?.acked != null, again: { fresh: again.fresh, acked: again.acked, same: JSON.stringify(again.reward) === JSON.stringify(row?.reward) }, gained: g.hero.exp !== h.exp || g.hero.level !== h.lvl, before, after: { exp: g.hero.exp, lvl: g.hero.level } }; }, hp0);
  ok('the reward: rolled by the server, in the satchel once, acknowledged', rw.applied.length === 1 && rw.reward?.exp > 0 && rw.reward.drachma > 0 && rw.acked && rw.gained, { exp: rw.reward?.exp, dr: rw.reward?.drachma, items: rw.reward?.items, gear: rw.reward?.gear });
  ok('a second claim (a reconnect) answers the same roll and pays nothing', rw.again.fresh === false && rw.again.acked === true && rw.again.same && rw.before.exp === rw.after.exp);
  // a rare find on its golden seal
  const pr = await T(async () => { const g = __g, A = g.tartarus.arena, v = g.tartarus.state.view, d = v.premium?.[0]; if (!d) return null; const C = await import('/js/online/events/tartarus/core.js'), q = C.premiumSpot(v.seed, d.slot, v.premium.length);
    const had = g.hero.count?.(d.item) ?? 0; g.player.pos.x = A.site.x + q.x; g.player.pos.z = A.site.z + q.z; return { d, had, n: v.premium.length, drawn: A.drops.size }; });
  await snap('6. TARTARUS SEALED: the rare spoils on the golden seals');
  const got = pr && await until((p) => __g.tartarus.state.view.me?.premium === p.d.slot && (__g.hero.count?.(p.d.item) ?? 0) >= p.had + p.d.n, pr, 30000);
  ok('a rare find lies in the arena and the server gives it to the one who reaches it', !!pr && pr.n === 1 && got, pr);
  ok('...one each: a second one is refused', await T(async () => { const g = __g, L = g.tartarus.server.local, id = g.tartarus.state.view.id; L.premium.set(id + '|9', { e: id, slot: 9, item: 'relic', n: 1, by: null }); const r = await g.tartarus.server.call('tartarus_grab', { p_event: id, p_slot: 9 }); L.premium.delete(id + '|9'); return r.ok === false && r.code === 'ALREADY_HAVE'; }));

  // ---------------------------------------------------------------- the world afterwards (the stand-in's clock moved past the spoils' window)
  await T(() => { const L = __g.tartarus.server.local, E = L.events[L.events.length - 1]; E.doneAt -= 119; __g.tartarus.refresh(); });
  ok('the land closes', await until(() => window.__stages.has('restore'), null, 90000));
  ok('...and the event is over', await until(() => __g.tartarus.state.stage === 'over' && !__g.tartarus.arena, null, 120000));
  const w1 = await T(() => { const g = __g; let roots = 0; g.scene.traverse((o) => { if (o.userData?.tartarus) roots++; });
    return { roots, parts: g.enemies.filter((e) => /^tartarus_/.test(e.type)).length, ground: g.world.ground(-150, -850), pin: g.mapPins.has('tartarus'), hud: [...document.querySelectorAll('#tthud .on')].length, hook: !!g.deathHook, heroY: g.player.pos.y, heroGround: g.world.ground(g.player.pos.x, g.player.pos.z) }; });
  ok('the world is as it was: no model, no hands, the ground back, the pin gone, the screen clear', w1.roots === 0 && w1.parts === 0 && Math.abs(w1.ground - hp0.ground) < .001 && !w1.pin && w1.hud === 0 && !w1.hook && Math.abs(w1.heroY - w1.heroGround) < .3, w1);

  // ---------------------------------------------------------------- another is chosen: she is cast out
  await T(async (s) => { const g = __g, sv = g.tartarus.server, L = sv.local, call = sv.call; window.__call = call;
    sv.call = (name, a) => (name === 'tartarus_attend' && g.tartarus.state.stage !== 'fight' ? call('tartarus_state', {}) : call(name, a)); // (her own page does not attend this time)
    g.player.pos.x = s.x + 8; g.player.pos.z = s.z + 8; g.player.snapGround();
    const v = g.tartarus.dev({ notice: 12, site: s.id });
    g.onlineChar = { id: 'other-one', name: 'Agathe' }; try { L.call('tartarus_attend', { p_char: 'other-one', p_x: s.x - 5, p_z: s.z + 5, p_alive: true }); } finally { g.onlineChar = null; }
    window.__iv2 = setInterval(() => { g.onlineChar = { id: 'other-one', name: 'Agathe' }; try { L.call('tartarus_attend', { p_char: 'other-one', p_x: s.x - 5, p_z: s.z + 5, p_alive: true }); } catch { /* */ } finally { g.onlineChar = null; } }, 3000);
    return v.id; }, SITE);
  ok('the second event locks with another chosen', await until(() => __g.tartarus.state.stage === 'erupt' && __g.tartarus.state.view.n === 1 && !__g.tartarus.state.chosen, null, 120000), await T(() => __g.tartarus.status()));
  await until(() => __g.tartarus.arena?.cast === true, null, 30000); await sleep(800);
  const out = await T(() => { const g = __g, A = g.tartarus.arena, p = g.player.pos; return { r: Math.hypot(p.x - A.site.x, p.z - A.site.z), note: document.querySelector('#tthud [data-k=note]').textContent }; });
  ok('she is cast out past the chains and told so', out.r >= 33 && /not chosen|SPECTATOR/.test(out.note), out);
  await until(() => __g.tartarus.state.stage === 'fight', null, 60000);
  const back = await T(async () => { const g = __g, A = g.tartarus.arena, p = g.player.pos; p.x = A.site.x + 12; p.z = A.site.z + 12; await new Promise((r) => setTimeout(r, 1500)); return { r: Math.hypot(p.x - A.site.x, p.z - A.site.z), note: document.querySelector('#tthud [data-k=note]').textContent, hook: !!g.deathHook }; });
  ok('she cannot walk back in; the screen says SPECTATOR; her deaths are the world\'s own', back.r >= 33 && /SPECTATOR/.test(back.note) && !back.hook, back);
  await snap('7. Not chosen: outside the chains, a spectator');
  // cancel
  await T(() => { clearInterval(window.__iv2); __g.tartarus.devCancel(); __g.tartarus.devCancel(); });
  ok('a cancel (twice): the land closes and the world is restored', await until(() => __g.tartarus.state.stage === 'over' && !__g.tartarus.arena, null, 120000) && await T(() => { let n = 0; __g.scene.traverse((o) => { if (o.userData?.tartarus) n++; }); return n === 0 && !__g.enemies.some((e) => /^tartarus_/.test(e.type)) && Math.abs(__g.world.ground(-150, -850) - __g.world.chunks.ground(-150, -850)) < .001; }));
  console.log('DRAWS after the event, same place (the usual camera)', await T(async () => { const g = __g, { renderHooks } = await import('/js/render.js'); let n = 0; const h = (R) => { if (R === g.R) n = R.renderer.info.render.calls; }; renderHooks.post.push(h); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); renderHooks.post.splice(renderHooks.post.indexOf(h), 1); return n; }));
  ok('no error on the page', errors.length === 0, errors.slice(0, 3));

  if (SHEET && shots.length) {
    const p2 = await ctx.newPage(); await p2.setViewportSize({ width: 1920, height: Math.ceil(shots.length / 3) * 392 + 8 });
    await p2.setContent(`<body style="margin:0;background:#120a0c;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px;box-sizing:border-box;font:600 15px system-ui;color:#ffd9a0">${shots.map((s) => `<figure style="margin:0"><img src="data:image/jpeg;base64,${s.b64}" style="width:100%;display:block"><figcaption style="padding:4px 2px">${s.label}</figcaption></figure>`).join('')}</body>`);
    await sleep(1500); await writeFile(SHEET, await p2.screenshot({ type: 'jpeg', quality: 86, fullPage: true })); console.log('sheet:', SHEET);
  }
} catch (e) { fail++; console.log('FAIL  the run stopped', String(e.stack || e).slice(0, 600)); } finally { await browser.close().catch(() => {}); srv.kill(); }
console.log(`TARTARUS FLOW: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
