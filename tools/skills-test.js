// Skills sandbox: the real Player / Enemy / Hero / Particles / CombatFx / SkillFx on a flat stub world.
// Live:  tools/skills-test.html?weapon=hades_axe&mobs=wolf,skeleton,satyr   keys 1-9,0,-,= cast; R respawns; C clears cooldowns
// Sheet: tools/skills-test.html?sheet=1   one cell per skill (cast, then stepped to SHOT_T) + three shield cells
// Hooks: window.cast(id), window.step(sec), window.equip(id), window.__g
import * as THREE from '../js/three.module.min.js';
import { createRenderer } from '../js/render.js';
import { Player, Enemy, Particles, angTo, registerMonsters } from '../js/entities.js';
import { CombatFx } from '../js/fx.js';
import { Hero, swingDamage } from '../js/rpg.js';
import { mat } from '../js/models.js';
import { WEAPONS, WEAPON_ORDER, SKILLS, SKILL_ORDER, iconFor, meetsNeeds, NEEDS } from '../js/weapons.js';
import { castSkill, SkillFx } from '../js/skills.js';
import { setLang, t } from '../js/i18n.js';

const qs = new URLSearchParams(location.search);
setLang(qs.get('lang') || 'en');
try { const B = await import('../js/bestiary.js'); registerMonsters(B.MONSTERS || {}); } catch (e) { console.warn('bestiary', e); }

const SHEET = !!qs.get('sheet');
const FREE = qs.get('free') !== '0';
const MOBS = (qs.get('mobs') || 'skeleton,wolf,satyr,boar,harpy').split(',');
const YAW = +(qs.get('yaw') ?? Math.PI / 4), PITCH = +(qs.get('pitch') ?? .98), DIST = +(qs.get('dist') ?? (SHEET ? 12.5 : 15));
// a weapon that meets each need, for the sheet and for auto-equip in live mode
const FOR_NEED = { shield: qs.get('shieldw') || 'athena_xiphos', twohand: 'hades_axe', dual: 'medusa_fangs' };
const SHOT_T = { aegis: .3, dash: .22, whirl: .45, fate: .55, heal: .6, quake: .55, thunder: .55, gaze: .45, fireball: .75, flurry: .5, fog: 1.2, wave: .45, prophecy: .95 };
const WORLD = {
  ground: () => 0, depthAt: () => 0, walkable: () => true, resolve() {}, surfaceAt: () => 'grass',
  inBounds: () => true, waterLevel: () => null, biomeAt: () => 2, sky: { isNight: false, hour: 12 },
};
const CTL = { move: { x: 0, y: 0 }, attack: false, dodge: false, block: false, aim: null };
// screen-right on the ground for this camera yaw: mobs stand there, the heroine on the left
const RIGHT = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW)), FWD = new THREE.Vector3(-Math.sin(YAW), 0, -Math.cos(YAW));

const R = SHEET ? createRenderer(document.createElement('canvas'), { fixed: [400, 225] }) : createRenderer(document.getElementById('view'));
const ui = { toast: (txt, ms = 2000) => { const el = document.getElementById('toast'); el.textContent = txt; el.style.display = 'block'; clearTimeout(ui._t); ui._t = setTimeout(() => (el.style.display = 'none'), ms); lastToast = txt; } };
let lastToast = '';
const projV = new THREE.Vector3();

function makeG(weapon) {
  const g = {
    world: WORLD, time: 0, enemies: [], allies: [], critters: [], pickups: [], cam: { shake: 0 }, flashV: 0,
    godmode: true, critBonus: 0, playerHidden: null, cutscene: false, ui, revealed: 0,
  };
  const S = (g.scene = new THREE.Scene()); S.background = new THREE.Color('#9fc4d6');
  S.add(new THREE.HemisphereLight('#fff1d6', '#5a6a48', 1.05));
  const sun = new THREE.DirectionalLight('#fff0d0', 1.3); sun.position.set(-8, 16, 6); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 }); sun.shadow.mapSize.set(1024, 1024); S.add(sun);
  const grd = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat('#7aa65a')); grd.rotation.x = -Math.PI / 2; grd.receiveShadow = true; S.add(grd);
  for (let i = 0; i < 40; i++) { // tufts so motion reads
    const m = new THREE.Mesh(new THREE.BoxGeometry(.25, .12, .25), mat(i % 3 ? '#6a964c' : '#8ab865'));
    m.position.set(Math.sin(i * 2.4) * (4 + i * .45), .06, Math.cos(i * 1.7) * (4 + i * .4)); S.add(m);
  }
  g.fx = new Particles(S); g.cfx = new CombatFx(S); g.skillFx = new SkillFx(g);
  g.hero = new Hero({ level: +(qs.get('lvl') || 22), weapon, weapons: WEAPON_ORDER, skills: SKILL_ORDER, slots: SKILL_ORDER.slice(0, 4) });
  // helpers, as in main.js (hitEnemy also feeds g.critBonus to swingDamage, which main.js should do too)
  g.floatAt = (pos, text, kind, h = 2) => {
    if (SHEET) return; projV.set(pos.x, pos.y + h, pos.z).project(R.camera); if (projV.z > 1) return;
    const el = document.createElement('div'); el.className = 'ft ' + (kind || ''); el.textContent = text;
    el.style.left = (projV.x * .5 + .5) * innerWidth + 'px'; el.style.top = (-projV.y * .5 + .5) * innerHeight + 'px'; document.body.appendChild(el);
    requestAnimationFrame(() => { el.style.transform = 'translateY(-40px)'; el.style.opacity = '0'; }); setTimeout(() => el.remove(), 900);
  };
  g.shake = (s) => (g.cam.shake = Math.max(g.cam.shake, s));
  g.flash = (v, color = '#ffffff') => { g.flashV = v; R.post.uniforms.flashColor.value.set(color); };
  g.hitstop = (s) => (g.stopT = Math.max(g.stopT || 0, s));
  g.nearestEnemy = (p, r) => { let best = null, bd = r; for (const e of g.enemies) { if (e.dead || e.state === 'spawn') continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < bd) { bd = d; best = e; } } return best; };
  g.footstep = () => {}; g.onLoot = () => {}; g.onPlayerHurt = () => {}; g.onPlayerDeath = () => {}; g.onPlayerDodge = () => {}; g.onMimicBlock = () => {};
  g.revealHidden = (r) => (g.revealed = r);
  g.syncHud = () => {};
  g.slashFx = (p, combo) => g.cfx.slash(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z), p.facing, Math.min(2, combo === p.style.combos - 1 ? 2 : combo % 2));
  g.impactFx = (pos, colors, heavy) => { g.cfx.impact(pos, colors || ['#ffffff'], heavy); g.fx.spawn(pos, heavy ? 16 : 11, { colors: colors || ['#ffffff'], speed: heavy ? 6.5 : 5, life: .38, gravity: 9, size: .12, spread: .2 }); };
  g.hitEnemy = (e, mul, heavy, from, extra = {}) => {
    const H = g.hero, W = H.W, { dmg, crit } = swingDamage(H, mul, Math.random, g.critBonus || 0);
    let amount = dmg;
    for (const s of W.specials || []) if (s.type === 'execute' && e.hp / e.maxHp < s.below) amount *= s.mult;
    const r = e.damage(amount, from, { heavy, crit, ...extra });
    if (r !== true) return r;
    for (const s of W.specials || []) {
      const roll = Math.random();
      if (s.type === 'burn' && roll < s.chance) e.addDot('burn', s.dps, s.dur);
      else if (s.type === 'poison' && roll < s.chance) e.addDot('poison', s.dps, s.dur, s.stacks);
      else if (s.type === 'chill' && roll < s.chance) e.slowBy(s.slow, s.dur);
      else if (s.type === 'chain' && roll < s.chance) g.skillFx.chain(e, s.jumps, s.range, amount * s.mult);
    }
    return r;
  };
  g.playerHit = (p, combo) => {
    const st = p.style, range = (g.hero.W.reach || 2.3) + (combo === st.combos - 1 ? .3 : 0), arc = st.arc[combo];
    let any = false;
    for (const e of g.enemies) {
      if (e.dead) continue; const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      let da = Math.abs(angTo(p.pos, e.pos) - p.facing) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
      if (d < range + e.radius && (da < arc || d < 1)) { g.hitEnemy(e, st.mul[combo], st.heavy[combo], p.pos); any = true; }
    }
    return any;
  };
  g.onEnemyKilled = () => {};
  g.player = new Player(g, 0, 0, g.hero);
  spawnMobs(g);
  g.player.facing = angTo(g.player.pos, mobCenter());
  return g;
}
const mobCenter = () => RIGHT.clone().multiplyScalar(5.2);
function spawnMobs(g) {
  for (const e of g.enemies) e.rig?.root && g.scene.remove(e.rig.root);
  g.enemies = MOBS.map((type, i) => {
    const off = (i - (MOBS.length - 1) / 2) * 1.9, c = mobCenter().addScaledVector(FWD, off).addScaledVector(RIGHT, Math.abs(off) * .35);
    const e = new Enemy(g, type, c.x, c.z, { level: 12, spawnFx: false });
    e.hp = e.maxHp = e.maxHp * 30; e.target = () => null;
    return e;
  });
}

let g = makeG(qs.get('weapon') || 'athena_xiphos');
window.__g = g;

function update(dt) {
  const H = g.hero, p = g.player;
  g.time += dt;
  for (const k in H.cds) H.cds[k] = Math.max(0, H.cds[k] - dt);
  p.update(dt, CTL);
  for (const e of g.enemies) e.update(dt);
  if (g.enemies.some((e) => e.dead)) g.enemies = g.enemies.filter((e) => !e.dead);
  if (!SHEET && g.enemies.length === 0) spawnMobs(g);
  g.fx.update(dt); g.cfx.update(dt, R.camera); g.skillFx.update(dt, R.camera);
  g.flashV = Math.max(0, g.flashV - dt * 3); g.cam.shake = Math.max(0, g.cam.shake - dt * 2);
}
function render() {
  const p = g.player, look = new THREE.Vector3(p.pos.x, 1, p.pos.z).lerp(new THREE.Vector3(mobCenter().x, 1, mobCenter().z), SHEET ? .45 : .3);
  R.camera.position.copy(look).add(new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(DIST));
  if (g.cam.shake > 0) R.camera.position.add(new THREE.Vector3((Math.random() - .5) * g.cam.shake, (Math.random() - .5) * g.cam.shake, 0));
  R.camera.lookAt(look);
  R.post.uniforms.flash.value = g.flashV;
  R.render(g.scene);
}
function step(sec, fps = 30) { const n = Math.round(sec * fps); for (let i = 0; i < n; i++) update(1 / fps); render(); }
function cast(id) {
  const H = g.hero, s = SKILLS[id];
  if (s?.needs && !meetsNeeds(s, H.W.style) && qs.get('autoequip') !== '0') equip(FOR_NEED[s.needs]);
  if (FREE) { H.cds[id] = 0; H.mp = H.maxMp; }
  if (g.player.skillT >= 0) g.player.skillT = 1; // finish the previous move in the sandbox
  return castSkill(g, id);
}
function equip(id) { g.player.equip(id); sel && (sel.value = id); }
Object.assign(window, { cast, step, equip, render, respawn: () => spawnMobs(g) });

// ---------------- sheet: one cell per skill ----------------
let sel = null;
if (SHEET) {
  document.body.classList.add('sheet');
  const CW = 400, CH = 225, cols = 4, cells = [...SKILL_ORDER.map((id) => ({ skill: id })), { weapon: 'hoplite_dory' }, { weapon: 'poseidon_trident' }, { weapon: 'village_blade' }];
  const sh = document.getElementById('sheet'); sh.width = CW * cols; sh.height = CH * Math.ceil(cells.length / cols);
  const ctx = sh.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const icons = await Promise.all(cells.map((c) => Promise.resolve(iconFor(c.skill || c.weapon)).catch(() => null)));
  const imgs = await Promise.all(icons.map((u) => (u ? new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = u.src || u; }) : null)));
  const log = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], s = SKILLS[c.skill];
    const w = c.weapon || qs.get('weapon') || (s.needs ? FOR_NEED[s.needs] : 'athena_xiphos');
    g = makeG(w); window.__g = g;
    step(.3);
    let label;
    if (c.skill) {
      const ok = cast(c.skill), T = +(qs.get('at') || SHOT_T[c.skill] || .5);
      step(T);
      label = `${t(s.name)}  [${c.skill}] ${w}  t=${T}${ok ? '' : '  FAILED'}`;
      log.push(`${c.skill}:${ok ? 'ok' : 'fail'} hp=${g.enemies.map((e) => Math.round(e.maxHp - e.hp)).join('/')} crit=${(g.critBonus || 0).toFixed(2)} hidden=${!!g.playerHidden} marked=${g.enemies.filter((e) => e.marked > g.time).length}`);
    } else {
      g.player.facing = Math.PI / 4 + .35; step(.5);
      label = `${t(WEAPONS[w].name)}  shield=${WEAPONS[w].shield}`;
    }
    const x = (i % cols) * CW, y = Math.floor(i / cols) * CH;
    ctx.drawImage(R.renderer.domElement, x, y, CW, CH);
    ctx.fillStyle = '#000a'; ctx.fillRect(x, y, CW, 18); ctx.fillStyle = '#fff'; ctx.font = '12px system-ui'; ctx.fillText(label, x + 30, y + 13);
    if (imgs[i]) ctx.drawImage(imgs[i], x + 2, y + 1, 24, 24);
    ctx.strokeStyle = '#000'; ctx.strokeRect(x + .5, y + .5, CW - 1, CH - 1);
  }
  window.__log = log; console.log(log.join('\n'));
} else {
  // ---------------- live ----------------
  const bar = document.getElementById('bar'), keys = '1234567890-=['.split('');
  sel = document.createElement('select');
  for (const id of WEAPON_ORDER) { const o = document.createElement('option'); o.value = id; o.textContent = `${t(WEAPONS[id].name)} (${WEAPONS[id].style})`; sel.appendChild(o); }
  sel.value = g.hero.weapon; sel.onchange = () => equip(sel.value); bar.appendChild(sel);
  const btns = {};
  SKILL_ORDER.forEach((id, i) => {
    const b = document.createElement('button'); b.title = t(SKILLS[id].desc); b.onclick = () => cast(id);
    b.innerHTML = `<img alt=""><span>${keys[i]} ${t(SKILLS[id].name)}</span>`; bar.appendChild(b); btns[id] = b;
    Promise.resolve(iconFor(id)).then((u) => { if (u) b.querySelector('img').src = u.src || u; }).catch(() => {});
  });
  addEventListener('keydown', (ev) => {
    const i = keys.indexOf(ev.key); if (i >= 0 && SKILL_ORDER[i]) cast(SKILL_ORDER[i]);
    if (ev.key === 'r') spawnMobs(g); if (ev.key === 'c') g.hero.cds = {};
  });
  const clock = new THREE.Clock(), stat = document.getElementById('stat');
  const loop = () => {
    requestAnimationFrame(loop);
    let dt = Math.min(clock.getDelta(), 1 / 20); if (g.stopT > 0) { g.stopT -= dt; dt *= .05; }
    update(dt); render();
    const H = g.hero;
    for (const id of SKILL_ORDER) btns[id].classList.toggle('off', !meetsNeeds(id, H.W.style) && qs.get('autoequip') === '0');
    stat.textContent = `${H.weapon} (${H.W.style})  MP ${Math.round(H.mp)}/${H.maxMp}  skill ${g.player.skillId || '-'} ${g.player.skillT >= 0 ? g.player.skillT.toFixed(2) : ''}\n` +
      `critBonus ${(g.critBonus || 0).toFixed(2)}  hidden ${g.playerHidden ? 'yes' : 'no'}  marked ${g.enemies.filter((e) => e.marked > g.time).length}  needs ${JSON.stringify(NEEDS)}`;
  };
  loop();
  if (qs.get('skill')) setTimeout(() => cast(qs.get('skill')), 300);
}
