// Story flow, and the quiet of a conversation.
// Roy: "if I happen not to kill exactly the relevant monsters, the whole story gets stuck", and "when there are
// interactions the monsters around should disappear, so you never get attacked during a dialog".
//   storyFight(g, S, spawns, opts)  the body of S.fight (main.js). A story fight always ends:
//     - any monster cut down near her counts toward it, not only the ones it raised; once as many have fallen as it
//       raised, the rest of its foes break off and melt away
//     - a foe of hers lost far away (stuck behind rocks, gone over a ridge) is brought back to her side, and one that
//       vanished without being killed is raised again next to her
//     - if she walks off, it waits: its foes melt away, the gold mark points back, and the ones still owed rise again
//       when she returns
//     - one that drags on (two minutes without anything falling, or opts.survive seconds in all) ends with its last
//       foes breaking off
//     - if she falls, it starts over from where it began (as before)
//   Calm (g.calm, ticked every frame by main.js): while V talks (a dialogue line, a choice, a cutscene) nobody fights her
//     (nopause, Roy 26.10: a shop or a quest offer no longer counts; windows leave the game running). The wild monsters around
//     (the spawner's, the road's ambushes, quest hunters) vanish in a puff of dust, the ones a scene needs (story foes,
//     chest guards, cave dwellers) stand still, shots in the air are gone, nothing new spawns, she can't be hurt, and
//     the clock slows back to its old pace so the light holds still behind the talk.
import * as THREE from './three.module.min.js';
import { audio, battleSong } from './audio.js';

const ATK = new Set(['windup', 'attack', 'aim', 'loose', 'leapWind', 'leap', 'rushWind', 'rush']);
const _v = new THREE.Vector3();
const puff = (g, e) => g.fx?.spawn(_v.set(e.pos.x, e.pos.y + .8, e.pos.z), 16, { colors: ['#4a4456', '#8a8496', '#d8d4e0'], speed: 2.2, life: .7, gravity: -1.5, spread: .9 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// an open, dry spot r0..r1 m from a point, clear of walls (realms too)
function spotNear(g, at, r0, r1) {
  const w = g.world;
  for (let k = 0; k < 16; k++) {
    const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0), x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
    if (!w.inBounds(x, z) || w.realm?.blocked?.(x, z) || w.depthAt(x, z) > .3) continue;
    if (!w.realm && Math.abs(w.ground(x + 1.2, z) - w.ground(x, z)) > 1.2) continue;
    _v.set(x, w.ground(x, z), z); w.resolve(_v, .6);
    if (Math.abs(_v.x - x) + Math.abs(_v.z - z) < .01) return { x, z };
  }
  return null;
}

// ---------------------------------------------------------------- a story fight that always ends
export async function storyFight(g, S, spawns, opts = {}) {
  const cp = g.player.pos.clone(), calm = g.calm;
  const at = (s) => ({ x: s.at.x + (s.dx || 0), z: s.at.z + (s.dz || 0) });
  const c = { x: 0, z: 0 }; for (const s of spawns) { const q = at(s); c.x += q.x / spawns.length; c.z += q.z / spawns.length; }
  let owed = spawns.length, first = true;
  for (;;) {
    const list = [], killed = new Set(), t0 = g.time;
    let extra = 0, raised = 0, lastKill = g.time;
    const onKill = (e) => { if (list.includes(e)) { killed.add(e); lastKill = g.time; } else if (!e.animal && dist(e.pos, g.player.pos) < 40) { extra++; lastKill = g.time; } };
    calm?.killers.add(onKill);
    g.storyFight = true;
    for (const s of spawns.slice(spawns.length - owed)) {
      const q = at(s);
      list.push(g.spawnEnemy(s.type, q.x, q.z, { story: true, level: s.level, elite: s.elite, aggroBonus: 30 }));
      if (s.delay && first) await S.wait(s.delay);
    }
    first = false;
    if (opts.music !== false) audio.play(opts.music || battleSong(list, g.player.pos, g.time)); // the theme of the strongest type in it
    let out = null, far = 0, last = g.time;
    const lost = new Map();
    await S.until(() => {
      const p = g.player, dt = Math.min(.25, Math.max(0, g.time - last)); last = g.time;
      if (p.dead) return (out = 'fell');
      // one that vanished without being cut down (swept up, dropped from the list) rises again beside her
      for (let i = 0; i < list.length; i++) {
        const e = list[i]; if (e.dead && e.hp <= 0) killed.add(e);
        if (killed.has(e) || (!e.dead && g.enemies.includes(e))) continue;
        if (!e.dead) e.dispose();
        const q = raised < 4 && spotNear(g, p.pos, 8, 12);
        if (q) { const n = g.spawnEnemy(e.type, q.x, q.z, { story: true, level: e.level, elite: e.elite, aggroBonus: 30 }); list[i] = n; raised++; puff(g, n); } else killed.add(e);
      }
      const alive = list.filter((e) => !e.dead);
      if (!alive.length || killed.size + extra >= list.length) return (out = 'won');
      if (g.time - t0 > (opts.survive || 1e9) || g.time - lastKill > 120) return (out = 'won');
      // she walked off: the fight waits for her
      far = dist(p.pos, c) > 70 ? far + dt : 0;
      if (far > 4) return (out = 'away');
      // a foe lost far from her (stuck, or wandered off) comes back to her side
      for (const e of alive) {
        const k = dist(e.pos, p.pos) > 30 && !g.cutscene ? (lost.get(e) || 0) + dt : 0; lost.set(e, k);
        if (k < 5) continue;
        const q = spotNear(g, p.pos, 8, 12); if (!q) continue;
        puff(g, e); e.pos.set(q.x, 0, q.z); e.snapGround(); if (e.flying) e.pos.y += e.hover || 0; e.state = 'chase'; e.clearTele?.(); puff(g, e); lost.set(e, 0);
      }
      return false;
    });
    calm?.killers.delete(onKill);
    g.storyFight = false;
    if (out === 'won') { for (const e of list) if (!e.dead) { puff(g, e); e.dispose(); } break; }
    if (out === 'away') {
      owed = Math.max(1, list.length - killed.size - extra);
      for (const e of list) if (!e.dead) e.dispose();
      g.enemies = g.enemies.filter((e) => !e.dead); g.musicAuto = true;
      await S.goTo(c, () => !g.player.dead && !g.cutscene && S.near(c, 30));
      continue;
    }
    // she fell: back to where it began, all of them again
    await S.until(() => g.respawned);
    for (const e of list) if (!e.dead) e.dispose();
    g.enemies = g.enemies.filter((e) => !e.dead);
    g.respawned = false; owed = spawns.length;
    g.player.pos.copy(cp); g.player.snapGround(); g.snapCam?.();
  }
  g.enemies = g.enemies.filter((e) => !e.dead);
  if (opts.after) audio.play(opts.after); else g.musicAuto = true;
}

// ---------------------------------------------------------------- no fighting while she talks
export class Calm {
  constructor(g) {
    this.g = g; this.on = false; this.killers = new Set(); this.gone = 0;
    // every kill also goes to whoever listens (a story fight counting what falls around it)
    const base = g.onEnemyKilled; g.onEnemyKilled = (e) => { base?.(e); for (const f of this.killers) f(e); };
  }
  talking() {
    const g = this.g, ui = g.ui;
    // nopause (Roy 26.10): a window (a shop, a quest scroll, the map, the satchel) is not a talk any more: the game runs on
    // under it, monsters and all. Only dialogue and scenes keep the calm
    return !!(g.cutscene || ui?.talking || ui?.speaker);
  }
  tick() {
    const g = this.g, p = g.player; if (!p || g.state !== 'play' || !p.pos) return;
    const on = this.talking(), sky = g.world?.sky;
    if (sky) sky.pace = on ? .1 : 1;
    if (!on) {
      if (this.on) { this.on = false; g.freeze = false; p.inv = Math.max(p.inv || 0, 1); } // a breath after the talk, too
      return;
    }
    this.on = true; g.freeze = true; // whoever stays stands still (Enemy chase)
    p.inv = Math.max(p.inv || 0, .3);
    if (g.spawner) g.spawner.lull = Math.max(g.spawner.lull, 3);
    g.proj?.clear?.();
    let gone = false;
    for (const e of g.enemies) {
      if (e.dead || e.boss || e.giant || e.mormo) continue; // bosses, giants and the Mormo keep their own rules for scenes
      const d = dist(e.pos, p.pos);
      if ((e.wild || e.questHunt) && !e.story && (d < 40 || (d < 75 && e.state !== 'idle' && e.state !== 'return'))) { puff(g, e); e.dispose(); gone = true; this.gone++; continue; }
      if (d < 75 && ATK.has(e.state)) { e.state = 'chase'; e.t = 0; e.cd = Math.max(e.cd || 0, .8); e.comboed = false; e.clearTele?.(); }
    }
    if (gone) g.enemies = g.enemies.filter((e) => !e.dead);
  }
}
