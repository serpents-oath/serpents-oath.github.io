// Page-side clip directors for tools/site/record.mjs. The recorder opens the game with a clip's URL, imports this module
// and calls CLIPS[name].setup(opts); setup readies the scene (with the virtual clock from vclock.js already running) and
// returns tick(i, n) which is called before every captured frame (i = 0..n-1). tick may return { mouse: {x, y, click, dbl} }
// for the recorder to perform with the real mouse (hover and clicks the UI sees as a player's).
// Everything is read from the running game (window.__g) and its modules, so it keeps working as the game changes;
// when something is missing a step is skipped, never the clip.
import { input } from '../../js/input.js';
import * as T from '../../js/terrain.js';

const g = () => window.__g;
const log = (...a) => console.log('[site]', ...a);
const V = () => window.__vclock;
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const opt = async (path) => { try { return await import(path); } catch (e) { return null; } };

// ---------------------------------------------------------------- shared
function hideCss(list, id = '__rec_hide') {
  let st = document.getElementById(id);
  if (!st) { st = document.createElement('style'); st.id = id; document.head.appendChild(st); }
  st.textContent = list.length ? `${list.join(', ')} { display: none !important; }` : '';
}
// no tips, help cards or saves; nothing that pauses the game on its own
function quiet() {
  const G = g();
  G.noSave = true;
  G.flags.mountHelp = 1; if (G.vehicles) G.vehicles.helpDue = false;
  if (G.ui) { G.ui.tip = () => {}; G.ui.tipSeen = () => true; }
  for (const o of document.querySelectorAll('.overlay')) { try { G.ui.closeOverlay(o.id); } catch (e) { o.remove(); } }
  G.paused = false;
}
async function steps(n, skipDraw = false) { V().skipDraw = skipDraw; for (let i = 0; i < n; i++) await V().step(); V().skipDraw = false; }
function clearFoes(stopSpawns = true) {
  const G = g();
  for (const e of G.enemies) { try { e.dispose(); } catch (err) { e.dead = true; e.rig?.root?.removeFromParent(); } }
  G.enemies = [];
  if (stopSpawns && G.spawner) { G.spawner.update = () => {}; G.spawner.reset?.(); }
  if (G.roamers) G.roamers.update = () => {};
  if (G.encounters) G.encounters.update = () => {};
}
// screen stick for a wish to move along world (dx, dz), for the camera's current yaw (main.js worldMove, inverted)
function stickTo(dx, dz, mag = 1) {
  const l = Math.hypot(dx, dz) || 1, y = g().cam.yawCur; dx /= l; dz /= l;
  input.stick.x = (Math.cos(y) * dx - Math.sin(y) * dz) * mag; input.stick.y = (Math.sin(y) * dx + Math.cos(y) * dz) * mag;
}
function stickOff() { input.stick.x = input.stick.y = 0; }
function closeTalk() { const G = g(); if (document.querySelector('#dialog:not(.hidden), #narr:not(.hidden)') && G.ui._adv) G.ui._adv(); }
// a road point list near the start of road k
const road = (k) => (T.roads?.[k] || T.roads?.[0])?.pts || [];
// equip a whole set (weapon + shield + armour), whatever the hero's level allows; returns what was worn
async function wearSet(setId, rarity = 'l', weaponCat = 'sword1') {
  const G = g(), H = G.hero, C = await opt('../../js/catalog.js'); if (!C?.makeId) return null;
  const suf = rarity === 'l' ? 2 : rarity === 'e' ? 1 : 0;
  const W = C.makeId(`set_${setId}_${weaponCat}`, null, suf);
  if (W && H.addWeapon(W) !== false) { try { G.player.equip(W); } catch (e) { log('equip', e.message); } }
  for (const cat of ['helmet', 'body', 'boots', 'wings', 'shield']) {
    const id = C.makeId(`set_${setId}_${cat}`, null, suf); if (!id) continue;
    H.addGear(id); H.wear(id);
  }
  G.player.wearGear?.();
  return { weapon: H.weapon, gear: { ...H.gear } };
}

// ---------------------------------------------------------------- banner: Athens from above, the camera drifting round the agora
async function banner(o = {}) {
  const G = g(); quiet(); clearFoes(true);
  hideCss(['#ui', '#nametags']);
  const S = (G.poiTowns || []).find((q) => q.id === (o.town || 'athenai')) || G.poiTowns?.[0];
  const pl = S?.spots?.plaza?.[0] || (S ? { x: S.cx, z: S.cz } : { x: G.player.pos.x, z: G.player.pos.z });
  const c = { x: pl.x + (o.dx || 0), z: pl.z + (o.dz || 0) };
  G.player.rig.root.visible = false; G.player.pos.set(c.x + 30, G.player.pos.y, c.z + 30); // out of the shot
  const cam = G.cam; cam.mode = 'manual'; cam.k = 1e3;
  const R = o.r ?? 58, H = o.h ?? 46, y0 = o.yaw0 ?? Math.PI * .25, sweep = o.sweep ?? .5, n0 = o.frames;
  const at = (k) => {
    const a = y0 + sweep * k, gy = G.world.ground(c.x, c.z);
    cam.tLook.set(c.x, gy + 2, c.z); cam.tPos.set(c.x + Math.sin(a) * R, gy + H, c.z + Math.cos(a) * R);
    cam.look.copy(cam.tLook); cam.pos.copy(cam.tPos);
  };
  at(0);
  await steps(o.warm ?? 90, true); await steps(12);
  return (i) => at(i / n0);
}

// ---------------------------------------------------------------- ride: Val galloping down a country road
async function ride(o = {}) {
  const G = g(); quiet(); clearFoes(true);
  hideCss(['#ui', '#nametags']);
  const P = road(o.road ?? 1); let k = Math.min(P.length - 3, o.at ?? 20);
  await G.teleport(P[k][0], P[k][1]);
  G.player.facing = Math.atan2(P[k + 2][0] - P[k][0], P[k + 2][1] - P[k][1]);
  const Vh = G.vehicles; Vh.giveMount(o.mount || 'mount_bronze_warhorse', { equip: true, quiet: true });
  if (o.mount) Vh.equipMount(o.mount);
  quiet();
  const ok = Vh.callMount(); log('mounted', ok);
  G.cam.zoom = o.zoom ?? .7;
  if (o.yaw != null) G.cam.yaw = o.yaw;
  const steer = () => {
    const p = G.player.pos;
    while (k < P.length - 2 && Math.hypot(P[k][0] - p.x, P[k][1] - p.z) < 14) k++;
    stickTo(P[k][0] - p.x, P[k][1] - p.z);
  };
  for (let i = 0; i < (o.warm ?? 150); i++) { quiet(); steer(); await V().step(); } // the mount comes, she swings up, it gathers speed
  log('speed', G.player.mounted?.spd, 'road i', k, '/', P.length);
  const y0 = G.cam.yaw, drift = o.drift ?? 0;
  return (i, n) => { quiet(); steer(); if (drift) G.cam.yaw = y0 + drift * Math.sin(i / n * TAU); };
}

// ---------------------------------------------------------------- fight: Val against a pack, with skills
async function fight(o = {}) {
  const G = g(); quiet(); clearFoes(true);
  hideCss(['.hud-start', '.hud-end', '#objarrow', '#banner', '#itemfeed', '#notes', '#toast', '#prompt']);
  if (o.x != null) await G.teleport(o.x, o.z);
  const H = G.hero;
  if (o.set) log('wear', JSON.stringify(await wearSet(o.set, o.rarity || 'l', o.weapon || 'sword1')));
  G.cam.zoom = o.zoom ?? .68;
  const p = G.player.pos, lvl = o.level ?? H.level;
  const foes = o.foes || ['satyr', 'wolf', 'wolf', 'centaur', 'satyr'];
  const SK = await opt('../../js/skills.js');
  // the skills she casts: picked at random (seeded) from those she knows that show well, and she may cast
  const showy = o.skills || ['whirl', 'thunder', 'bluearc', 'quake', 'flurry', 'cleave', 'earthsplit', 'crescent', 'meteor', 'hellfire', 'chain', 'spearrain', 'fireball', 'blizzard', 'wave', 'pierce', 'venomtrail'];
  const known = showy.filter((s) => H.skills.includes(s));
  const pick = []; const pool = known.slice();
  while (pick.length < (o.casts ?? 4) && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  log('skills', pick.join(','));
  // on her bar (Q E R, then X): the HUD shows each cast and its cooldown as a player would see it
  const slotOf = {}; [0, 1, 2, 4, 5].slice(0, pick.length).forEach((k, j) => { while (H.slots.length <= k) H.slots.push(null); H.slots[k] = pick[j]; slotOf[pick[j]] = k; });
  G.syncHud?.(true);
  const spawn = () => {
    foes.forEach((type, j) => {
      const a = (j / foes.length) * TAU + .4, d = rnd(5, 8);
      try {
        const e = G.spawnEnemy(type, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, { level: lvl, spawnFx: false });
        const k = o.tough ?? 5; e.maxHp *= k; e.hp = e.maxHp; e.aggroBonus = 40;
      } catch (err) { log('spawn', type, err.message); }
    });
  };
  spawn();
  for (let i = 0; i < (o.warm ?? 40); i++) await V().step();
  const castAt = new Set(pick.map((_, j) => Math.round(((j + .6) / (pick.length + .4)) * (o.frames || 240))));
  let c = 0;
  return (i) => {
    H.hp = H.maxHp; H.mp = H.maxMp; G.syncHud?.(true); // (god mode: and never short of mana)
    if (G.enemies.filter((e) => !e.dead).length < 2) spawn();
    const near = G.nearestEnemy?.(p, 40);
    if (near) {
      const d = Math.hypot(near.pos.x - p.x, near.pos.z - p.z);
      // aim with the mouse where the foe stands on screen
      const v = near.pos.clone(); v.y += 1; v.project(G.R.camera);
      input.mx = (v.x + 1) / 2 * innerWidth; input.my = (1 - v.y) / 2 * innerHeight; input.mouseMoved = true;
      if (d > (o.reach ?? 2.3)) { stickTo(near.pos.x - p.x, near.pos.z - p.z, .85); input.attackHeld = false; }
      else { stickOff(); input.attackHeld = true; if (i % 6 === 0) input.edges.add('attack'); }
    } else { stickOff(); input.attackHeld = false; }
    if (castAt.has(i) && SK?.castSkill) { const id = pick[c++]; if (id) { H.cds[id] = 0; try { if (G.castFromSlot && slotOf[id] != null) G.castFromSlot(slotOf[id]); else SK.castSkill(G, id); } catch (err) { log('cast', id, err.message); } } }
  };
}

// ---------------------------------------------------------------- story: Kampe, the warden of Tartarus (chapter 3)
async function story(o = {}) {
  const G = g(); quiet();
  hideCss(['.hud-start', '.hud-end', '#objarrow', '#banner', '#itemfeed', '#notes', '#toast', '#prompt', '#dialog .hint', '#dialog .more', '#dialog .next']);
  const ST = (await import('../../js/story.js')).storySites();
  // from the bank of the Acheron: Charon rows her over, the story walks her down through Tartarus to the arena's gate
  if (!G.world.realm) await G.teleport(ST.bank.x + 1, ST.bank.z + 1);
  V().skipDraw = true;
  const obj = () => document.querySelector('#objective')?.textContent || '';
  let f = 0;
  for (; f < 5000; f++) {
    await V().step(); quiet(); closeTalk();
    if (!G.cutscene && !G.world.realm) {
      const it = G.interactables.find((q) => q.kind === 'story' && (!q.cond || q.cond()));
      if (it) { await G.teleport(it.pos.x + .3, it.pos.z + .3); it.onUse(); }
    }
    if (G.world.realm && !G.cutscene && /arena|זירה/i.test(obj())) break;
    if (G.world.realm && !G.cutscene && G.markTarget && f % 60 === 59) await G.teleport(G.markTarget.x + .3, G.markTarget.z + .3);
  }
  V().skipDraw = false;
  log('at the arena after', f, 'frames');
  const R = G.portals.points('underworld');
  await G.teleport(R.arenaGate.x, R.arenaGate.z + 2); // just outside the gate
  for (let i = 0; i < 20; i++) { quiet(); await V().step(); }
  await G.teleport(R.arenaGate.x, R.arenaGate.z - 5.5); // in: the bars fall, the scene begins
  const fps = o.fps || 30, lines = (o.lines ?? [5, 6.8]).map((s) => Math.round(s * fps)); // seconds: advance the talk then
  return (i) => { if (lines.includes(i) && G.ui._adv && document.querySelector('#dialog:not(.hidden)')) G.ui._adv(); };
}

// ---------------------------------------------------------------- inventory: the satchel, browsing and equipping
async function inventory(o = {}) {
  const G = g(); quiet(); clearFoes(true);
  hideCss(['.hud-start', '#objarrow', '#banner', '#itemfeed', '#notes', '#toast', '#prompt', '#previewwin .hint']);
  if (o.x != null) await G.teleport(o.x, o.z);
  const H = G.hero;
  // a satchel of a few chosen pieces (so every tile is in view), a Normal sword in her hand and no armour, so equipping shows
  const C = await opt('../../js/catalog.js'), ok = (id) => !C?.itemInfo || !!C.itemInfo(id);
  if (o.weapons) { const w = o.weapons.filter(ok); if (w.length) { H.weapons = []; for (const id of w) H.addWeapon(id); } }
  if (o.gear) { const w = o.gear.filter(ok); if (w.length) { H.gearOwned = []; for (const id of w) H.addGear(id); } }
  if (o.start && H.weapons.includes(o.start)) { try { G.player.equip(o.start); } catch (e) { log('start', e.message); } }
  for (const k of Object.keys(H.gear)) H.gear[k] = null;
  G.player.wearGear?.();
  H.newWeapons?.clear?.(); H.newGear?.clear?.();
  // the fake cursor (headless screenshots have none): the game's own gold pointer
  const cs = getComputedStyle(document.documentElement), m = /url\(["']?([^"')]+)["']?\)\s*(\d+)?\s*(\d+)?/.exec(cs.getPropertyValue('--cur-arrow') || '');
  const cur = document.createElement('img'); cur.id = '__rec_cursor';
  Object.assign(cur.style, { position: 'fixed', zIndex: 2147483647, pointerEvents: 'none', left: '0', top: '0', imageRendering: 'pixelated', width: 'auto', height: 'auto' });
  if (m) cur.src = m[1]; else cur.style.display = 'none';
  const hot = m ? [+(m[2] || 0), +(m[3] || 0)] : [0, 0];
  document.body.appendChild(cur);
  const W = innerWidth, Hh = innerHeight;
  let pos = { x: W * .5, y: Hh * .62 };
  const place = () => { cur.style.transform = `translate(${Math.round(pos.x - hot[0])}px, ${Math.round(pos.y - hot[1])}px)`; };
  place();
  for (let i = 0; i < 20; i++) await V().step();
  input.edges.add('inventory'); // as the I key does
  // the plan: [frame, target fn -> element, action]; the cursor glides there over the frames before
  const inv = () => document.querySelector('#inventory');
  // (site 30.10: the round-33 satchel draws its cards as .bcell[data-k="weapon:<id>"]; a worn piece sits on the paper doll, not in the bag)
  const tiles = () => [...(inv()?.querySelectorAll('.invpane .bcell[data-k]') || [])].filter((e) => e.offsetParent).map((e) => Object.assign(e, { _id: e.dataset.k.replace(/^[a-z]+:/, '') }));
  const tab = (id) => () => inv()?.querySelector(`.tab[data-tab="${id}"]`);
  const best = (re) => () => { const t = tiles(); return t.find((e) => re.test(e._id) && !e.classList.contains('locked')) || t.find((e) => !e.classList.contains('locked')); };
  const fps = o.fps || 30;
  const slot = (id) => () => inv()?.querySelector(`.gslot[data-slot="${id}"]`);
  const equipBtn = () => inv()?.querySelector('.detail .act .go');
  const plan = [ // [seconds, element, action]: a legendary sword equipped by double-click, then the armour tab, where the
    // empty Head and Body cards pick that slot's first piece (the satchel lists the legendary ones first) and Equip puts it on
    [1.0, best(/\^l$/), 'hover'], [2.0, best(/\^l$/), 'dbl'],
    [2.9, best(/\^e$/), 'hover'],
    [3.7, tab('gear'), 'click'],
    [4.5, best(/helmet\^l$/), 'hover'], [5.3, best(/helmet\^l$/), 'dbl'],
    [6.1, best(/body\^l$/), 'hover'], [6.9, best(/body\^l$/), 'dbl'],
  ].map(([s, f, a]) => [Math.round(s * fps), f, a]);
  let from = { ...pos }, fromI = 0, step = 0;
  const target = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width * .5, y: r.top + r.height * .55 }; };
  return (i) => {
    let out = null;
    const cur2 = plan[step];
    if (cur2) {
      const [at, fn, act] = cur2, el = fn(), tg = target(el);
      if (tg) {
        const k = Math.max(0, Math.min(1, (i - fromI) / Math.max(1, at - fromI - 4))), e = k * k * (3 - 2 * k);
        pos = { x: from.x + (tg.x - from.x) * e, y: from.y + (tg.y - from.y) * e };
      }
      if (i >= at) { out = { mouse: { ...pos, click: act === 'click', dbl: act === 'dbl' } }; from = { ...pos }; fromI = i; step++; }
    }
    place();
    return out || { mouse: { ...pos } };
  };
}

export const CLIPS = { banner, ride, fight, story, inventory };
