// Roy 11.11 ("make us a version I can quickly play here: Val with a few weapons, in the middle of the map, 5 monsters with the
// new sound"): the SFX lab, index.html?sfxlab=1. Only with that parameter; nothing here runs otherwise.
//   * labQuery() (main.js, before it reads the query): ?sfxlab=1 alone is a full dev start: the campaign, Val at level 30, god
//     mode, no save, no opening, the pack on (?sfx=pack), at an open spot in the middle of the map (LAB_SPOT; ?x=&z= moves it)
//   * installSfxLab(g): the world's own spawns stopped round her, five monsters of five sounds (LAB_FOES: boar and wolf fur,
//     skeleton bone, bronze automaton metal, the cyclops the boss, flesh) in a ring, each back LAB_RESPAWN s after it died;
//     a bar of weapon families (keys 1-6: sword, great axe, spear, dagger, bow with arrows, staff); a debug overlay (F9) with
//     the family, the last monster struck, its material, the files played and the events (swing / miss / impact / body /
//     hurt / death / blocked) as js/combatsfx.js logs them, and a pack volume slider
// The bow, dagger and staff are BETA ONLINE's weapons (online/jobarms.js); main.js installs that module in the lab only.
import { catOf } from './catalog.js';
import { WEAPONS } from './weapons.js';
import { NAMED, namedId } from './online/jobarms.js';
import { PACK_MIX } from './combatsfx.js';

export const LAB_ON = typeof location !== 'undefined' && /[?&]sfxlab=1(&|$)/.test(location.search);
// an open meadow near the middle of the map (checked in tests/sfxlab.mjs: dry, flat, no buildings round it)
export const LAB_SPOT = { x: 220, z: 60 };
export const LAB_FOES = [
  { type: 'boar', label: 'Boar' }, { type: 'wolf', label: 'Wolf' }, { type: 'skeleton', label: 'Skeleton' },
  { type: 'bronzeAutomaton', label: 'Bronze Automaton' }, { type: 'cyclops', label: 'Cyclops (boss)', boss: true },
];
export const LAB_WEAPONS = [
  { fam: 'sword1', label: 'Sword' }, { fam: 'axe2', label: 'Great axe' }, { fam: 'spear2', label: 'Spear' },
  { fam: 'dagger', label: 'Dagger' }, { fam: 'bow', label: 'Bow' }, { fam: 'staff', label: 'Staff' },
];
export const LAB_RESPAWN = 3;
const LAB_LVL = 30, RING = 9;

// ?sfxlab=1 -> the dev start's parameters (kept where the URL already gives them)
export function labQuery() {
  if (!LAB_ON) return false;
  const q = new URLSearchParams(location.search);
  const def = { play: '1', nohow: '1', nosave: '1', god: '1', lvl: String(LAB_LVL), story: 'ch2', hour: '11', sfx: 'pack', x: String(LAB_SPOT.x), z: String(LAB_SPOT.z) };
  let ch = false; for (const [k, v] of Object.entries(def)) if (!q.has(k)) { q.set(k, v); ch = true; }
  if (ch) history.replaceState(null, '', location.pathname + '?' + q.toString() + location.hash);
  return true;
}

// the weapon of a family she will hold (an item of her level from the catalog)
function weaponOf(H, fam) {
  const own = (H.weapons || []).find((id) => catOf(id) === fam); if (own) return own;
  const old = Object.keys(WEAPONS).find((id) => catOf(id) === fam); if (old) return old;
  const n = NAMED.filter((x) => x.cat === fam && x.lvl <= Math.max(10, H.level)).sort((a, b) => b.lvl - a.lvl)[0] || NAMED.find((x) => x.cat === fam);
  return n ? namedId(n.id) : null;
}

export function installSfxLab(g, { ui } = {}) {
  if (!LAB_ON || g.sfxLab) return g.sfxLab;
  const L = g.sfxLab = { foes: [], weapons: {}, fam: null, shown: true, ready: false, errors: [] };
  const wait = () => { if (g.state === 'play' && g.player?.rig && g.hero && g.sfxPack?.man && !g.cutscene) start(); else setTimeout(wait, 300); };
  wait();
  function start() {
    if (L.ready) return; L.ready = true;
    const p = g.player, H = g.hero;
    g.godmode = true;
    // the world's own monsters: none round her, no new spawns, no encounters
    if (g.spawner) g.spawner.update = () => {};
    if (g.encounters) g.encounters.update = () => {};
    for (const e of g.enemies || []) if (!e.dead && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 60) { try { e.dispose?.(); } catch (err) { /* */ } }
    g.enemies = (g.enemies || []).filter((e) => !e.dead);
    // the weapons
    for (const W of LAB_WEAPONS) { const id = weaponOf(H, W.fam); if (!id) continue; if (!H.weapons.includes(id)) H.addWeapon(id); L.weapons[W.fam] = id; }
    const arrows = namedId('arc_bronze_arrows'); L.arrows = arrows;
    if (arrows) { H.gearOwned = H.gearOwned || []; if (Array.isArray(H.gearOwned) && !H.gearOwned.includes(arrows)) H.gearOwned.push(arrows); H.addGear?.(arrows); }
    // the monsters, in a ring in front of her
    LAB_FOES.forEach((F, i) => spawn(i));
    pick('sword1');
    overlay();
    g.updaters.push({ fn: tick });
    window.addEventListener('keydown', onKey, true);
  }
  function spawn(i) {
    const F = LAB_FOES[i], p = g.player, a = (i / LAB_FOES.length) * Math.PI * 2 + .3, r = F.boss ? RING + 3 : RING;
    let x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
    try {
      const e = g.spawnEnemy(F.type, x, z, { level: LAB_LVL, spawnFx: false, story: true });
      e.hidden = false; e.asleep = false; e._labSlot = i; e._rewarded = true; e.drop = null; // (no EXP, no loot: main.js onEnemyKilled skips a rewarded one)
      L.foes[i] = { e, at: 0 };
    } catch (err) { L.errors.push(F.type + ': ' + (err.message || err)); console.warn('[sfxlab]', F.type, err); }
  }
  function tick(dt) {
    const p = g.player; if (!p) return;
    p.hp = Math.max(p.hp || 0, 1); if (g.hero && g.hero.hp != null && g.hero.maxHp) g.hero.hp = g.hero.maxHp;
    L.foes.forEach((S, i) => { if (!S) return; if (S.e.dead) { S.at += dt; if (S.at >= LAB_RESPAWN) spawn(i); } });
    draw();
  }
  // weapon families
  function pick(fam) {
    const id = L.weapons[fam]; if (!id) return false;
    const p = g.player, H = g.hero;
    p.equip(id);
    if (fam === 'bow' && L.arrows) { try { H.wear(L.arrows, 'shield'); p.wearGear?.(); } catch (e) { /* */ } }
    L.fam = fam; draw(true);
    return true;
  }
  L.pick = pick; L.spawn = spawn;
  function onKey(e) {
    if (e.code === 'F9') { L.shown = !L.shown; if (L.el) L.el.style.display = L.shown ? '' : 'none'; e.preventDefault(); e.stopPropagation(); return; }
    const m = /^Digit([1-6])$/.exec(e.code); if (!m || e.ctrlKey || e.altKey || e.metaKey) return;
    const W = LAB_WEAPONS[+m[1] - 1]; if (!W) return;
    e.preventDefault(); e.stopPropagation(); pick(W.fam);
  }
  // ---- the overlay
  function overlay() {
    const el = L.el = document.createElement('div'); el.id = 'sfxlab';
    el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;width:360px;max-width:calc(100vw - 16px);background:rgba(12,14,28,.86);color:#e8e4d8;'
      + 'font:12px/1.35 ui-monospace,Consolas,monospace;border:1px solid #c8a24a;border-radius:6px;padding:8px;direction:ltr;text-align:left;pointer-events:auto';
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;color:#ffd77a">SFX LAB · combat pack<span style="font-weight:400;color:#aaa">F9 hide</span></div>
      <div class="lbw" style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0"></div>
      <div class="lbi"></div>
      <label style="display:flex;gap:6px;align-items:center;margin:6px 0">pack volume <input class="lbv" type="range" min="0" max="200" step="5" value="100" style="flex:1"><output class="lbo">100%</output></label>
      <div class="lbl" style="max-height:220px;overflow:auto;border-top:1px solid #444;padding-top:4px"></div>`;
    const bar = el.querySelector('.lbw');
    LAB_WEAPONS.forEach((W, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.fam = W.fam; b.textContent = `${i + 1} ${W.label}`;
      b.style.cssText = 'font:12px ui-monospace,Consolas,monospace;padding:3px 6px;border-radius:4px;border:1px solid #777;background:#222638;color:#eee;cursor:pointer';
      if (!L.weapons[W.fam]) { b.disabled = true; b.title = 'no such weapon in this build'; }
      b.onclick = (e) => { e.stopPropagation(); pick(W.fam); b.blur(); };
      bar.appendChild(b);
    });
    const v = el.querySelector('.lbv'), o = el.querySelector('.lbo');
    v.addEventListener('input', () => { PACK_MIX.master = +v.value / 100; o.textContent = v.value + '%'; });
    v.addEventListener('keydown', (e) => e.stopPropagation());
    for (const t of ['pointerdown', 'mousedown', 'click', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation());
    document.body.appendChild(el);
    draw(true);
  }
  let drawT = 0, lastN = -1;
  function draw(force) {
    const el = L.el; if (!el || !L.shown) return;
    const now = performance.now(); if (!force && now - drawT < 150) return; drawT = now;
    el.querySelectorAll('.lbw button').forEach((b) => { const on = b.dataset.fam === L.fam; b.style.background = on ? '#c8a24a' : '#222638'; b.style.color = on ? '#111' : '#eee'; });
    const K = g.sfxPack, log = K?.log || [], last = [...log].reverse().find((r) => r.mon) || {};
    const fam = K?.family?.() || '-', W = K?.man?.weapons?.[fam];
    el.querySelector('.lbi').innerHTML = `weaponFamily: <b>${fam}</b><br>monsterName: <b>${esc(last.mon || '-')}</b> · material: <b>${esc(last.mat || '-')}</b><br>`
      + `swing: ${esc(W?.swing || '(not in pack)')}<br>last SFX: ${esc([...log].reverse().find((r) => r.path)?.path || '-')}`
      + (K?.missing?.size ? `<br><span style="color:#f99">game sound kept for: ${esc([...K.missing].slice(-3).join(', '))}</span>` : '')
      + (L.errors.length ? `<br><span style="color:#f66">${esc(L.errors.join('; '))}</span>` : '');
    if (log.length === lastN && !force) return; lastN = log.length;
    const C = { swing: '#9fd0ff', release: '#9fd0ff', miss: '#aaa', impact: '#ffd77a', body: '#e0b070', hurt: '#ff9a7a', death: '#ff5a5a', blocked: '#888', 'hurt-capped': '#888' };
    el.querySelector('.lbl').innerHTML = log.slice(-14).reverse().map((r) => `<div><span style="color:#777">${r.t.toFixed(2)}</span> <span style="color:${C[r.ev] || '#ccc'}">${r.ev.toUpperCase()}</span> ${esc(r.mon || r.fam || '')}${r.path ? ' <span style="color:#8a8">' + esc(r.path.split('/').slice(-2).join('/')) + '</span>' : ''}</div>`).join('');
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return L;
}
