// BETA ONLINE world life, the runtime (the table, the layout and the poses are online/worldlife.js; docs/worldlife.md the map).
//   * MobSpots (online/mobspots.js) asks near() for the scenes round her and hands fill() the one that wakes: a scene IS a spot with a fixed,
//     seeded pack, named 'wl:<scene>:<window>:<place>' like a spot's ('spot:...'), so waking, killing, resting until the next window, the other
//     players' kills, the authority page and WILD_CAP are the pipeline's own. Nothing here sends a message.
//   * its props (tents, fire, cart, shrine, stones...) are a world feature built when she is within WL.feat m and dropped when she is far
//     (overworld.js addFeature), the existing props.js models; a camp or a cart holds a small chest (the poi.js g.addChest, opened once), the
//     hermit is a villager rig with a line (the encounters.js 'wounded' way), the chased animal of a chase is a decor critter drawn from the same
//     clock as the chasers.
//   * drive() is the monsters' idle (entities.js, idle state, after the aggro test): the cosmetic fight, dance, orbit or patrol of worldlife.js
//     poseOf, which is a function of the world clock only. Inside WL.notice m of her it stops and looks at her; a blow, a touch or the level rule
//     (entities.js idle) ends it, and from then on the monster is an ordinary one.
//   * the road ambush is encounters.js trigger('ambush') (not a copy): an 'ambush' scene is only the place where it is sprung, once in a long while.
import * as THREE from '../three.module.min.js';
import * as PR from '../props.js';
import { leaderLevel } from '../mlevels.js';
import { lerpAng } from '../entities.js';
import { CRITTERS, animateCritter } from '../bestiary.js';
import { makeVillager } from '../cast.js';
import { forLevel as potionFor } from '../potions.js';
import { L } from '../text.js';
import { worldSeconds } from './shared.js';
import { WILD_CAP } from './mobs.js';
import * as W from './worldlife.js';

const { WL } = W;
const TAU = Math.PI * 2;
export const AMBUSH = { rest: 40, min: 14, max: 36 }; // windows (of GEN s) before the same place springs again, the metres she is from it when it does
const FEAT_ADD = WL.feat + 45, FEAT_DROP = WL.feat + 160; // a scene's feature is registered within / dropped past these
const _v = new THREE.Vector3();

// ------------------------------------------------------------------ two small props of our own (shared geometry and materials)
let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const mat = (c) => { const m = new THREE.MeshToonMaterial({ color: c }); m.userData.keep = true; return m; };
  SHARED = { rock: new THREE.IcosahedronGeometry(1, 0), egg: new THREE.SphereGeometry(1, 7, 6), twig: new THREE.TorusGeometry(1, .24, 4, 11), disc: new THREE.CircleGeometry(1, 10),
    stone: [mat('#77726a'), mat('#625e57'), mat('#8a857b')], dark: mat('#1c1713'), wood: mat('#7a5a36'), eggM: mat('#eae2cc'), bone: mat('#d8d0b8') };
  SHARED.dark.side = THREE.DoubleSide;
  return SHARED;
}
function denProp() { // a hollow in the ground ringed by boulders, with a few bones
  const S = shared(), root = new THREE.Group();
  const hole = new THREE.Mesh(S.disc, S.dark); hole.rotation.x = -Math.PI / 2; hole.scale.setScalar(1.7); hole.position.y = .05; root.add(hole);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU * .86 + .4, r = 2.1 + (i % 2) * .35, s = .7 + (i * 37 % 10) / 14, m = new THREE.Mesh(S.rock, S.stone[i % 3]);
    m.position.set(Math.cos(a) * r, s * .35, Math.sin(a) * r); m.scale.set(s, s * .72, s * .9); m.rotation.y = i * 1.3; root.add(m);
  }
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(S.egg, S.bone); const a = i * 1.7 + .5; m.position.set(Math.cos(a) * 3, .08, Math.sin(a) * 3); m.scale.set(.5, .06, .06); m.rotation.y = i * 2.2; root.add(m); }
  return { root, colliders: [] };
}
function nestProp() { // a ring of twigs with three eggs
  const S = shared(), root = new THREE.Group();
  const ring = new THREE.Mesh(S.twig, S.wood); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(.9); ring.position.y = .22; root.add(ring);
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(S.egg, S.eggM); const a = i * 2.1; m.position.set(Math.cos(a) * .3, .3, Math.sin(a) * .3); m.scale.set(.2, .27, .2); root.add(m); }
  return { root, colliders: [] };
}

// ------------------------------------------------------------------ the runtime
export class WorldLife {
  constructor(g, spots) {
    this.g = g; this.spots = spots;
    this.feat = new Map();      // scene id -> its world feature
    this.chests = new Set();    // scene ids that have their chest made
    this.seen = new Set();      // scene ids whose first-sight line was shown
    this.amb = new Map();       // scene id -> the window the ambush there was sprung in
    this.ok = new Map();        // scene id -> may it stand here (the world's own sites)
    this.liveC = new Map();     // scene id -> { t, n: [idle on side 0, idle on side 1] }
    this._ft = -1; this._t = 0;
    this.prof = false; // (tests/worldlife.mjs times the updaters with this on)
    this.stats = { drive: 0, driveMs: 0, builds: 0, buildMs: 0, ticks: 0, tickMs: 0, tickMax: 0, upd: 0, updMs: 0, layoutMs: 0 };
    g.wlife = this;
  }
  // the world clock now (cached for the frame)
  now() { const g = this.g; if (this._ft !== g.time) { this._ft = g.time; this._t = this.clock ? this.clock() : worldSeconds(g); } return this._t; }
  // may the scene stand where it does, given the places the world itself laid out at play time: hamlets, caves, vistas, the claims
  clear(sc) {
    let c = this.ok.get(sc.id);
    if (c === undefined) {
      const g = this.g, H = g.poiHamlets || [];
      c = !H.some((h) => Math.hypot(sc.x - h.cx, sc.z - h.cz) < 60 + (h.r || 24) * .0)
        && !(g.caves || []).some((q) => Math.hypot(sc.x - q.x, sc.z - q.z) < 50)
        && !(g.vistas || []).some((v) => Math.hypot(sc.x - v.x, sc.z - v.z) < 70)
        && !(g.claims || []).some((q) => Math.hypot(sc.x - q.x, sc.z - q.z) < q.r + 6);
      if (c && sc.mon) { // monsters keep off the starting hamlet and the starting island's spawn (mobspots.js clear)
        const st = g.onlineLevels?.startPoint?.(), si = g.startIsle?.on ? g.startIsle.spawn?.() : null;
        c = !(st && Math.hypot(sc.x - st.x, sc.z - st.z) < 180) && !(si && Math.hypot(sc.x - si.x, sc.z - si.z) < 180);
      }
      this.ok.set(sc.id, c);
    }
    return c;
  }
  // ---------------------------------------------------------------- MobSpots' side
  // the scenes within r of (x, z) (the layout is made once, at the first look; where the bestiary is not installed there are none)
  scenes(x, z, r) {
    if (this.bad) return [];
    try {
      if (!this.laid) { const t0 = performance.now(); W.layout(); this.laid = true; this.stats.layoutMs = performance.now() - t0; }
      return W.scenesNear(x, z, r);
    } catch (err) { this.bad = true; console.warn('worldlife: no layout', err); return []; }
  }
  // the scenes with monsters within r of (x, z), as spots
  near(x, z, r) {
    const out = [], list = this.scenes(x, z, r);
    for (const sc of list) {
      if (!sc.mon || !this.clear(sc)) continue;
      out.push(sc._S ||= { id: sc.id, i: 0, j: 0, x: sc.x, z: sc.z, seed: 0, biome: 0, wake: WL.wake, near: WL.near, wl: sc });
    }
    return out;
  }
  // its pack, the same on every page: the scene's members in order, each at its pose for the clock now (or round the centre), at the row's level
  fill(M, S, s, room, gen) {
    const g = this.g, sp = M.sp, sc = S.wl, mem = sc.members;
    if (sp.blocked(S.x, S.z) || g.townAt?.(S.x, S.z, 35)) { s.restGen = gen + 1; return 0; }
    for (const c of g.caves || []) if (Math.hypot(S.x - c.x, S.z - c.z) < 30) { s.restGen = 1e12; return 0; } // a cave mouth
    if (room < mem.length) return 0; // (a camp half made is no camp: it waits for the room)
    const t = this.now(), ca = Math.cos(sc.ry), sa = Math.sin(sc.ry);
    s.live = []; s.kills = 0; s.gen = gen; s.n++;
    for (let i = 0; i < mem.length; i++) {
      const m = mem[i], id = 'wl:' + sc.id + ':' + gen + ':' + i, pose = W.poseOf(sc, i, t, null);
      let px = pose ? pose.x : sc.x + m.ox * ca + m.oz * sa, pz = pose ? pose.z : sc.z - m.ox * sa + m.oz * ca, ok = sp.dryOk(px, pz, false);
      for (let k = 0; k < 6 && !ok; k++) { const a = (i * 1.7 + k * 1.1), r = 1.5 + k * .7, qx = sc.x + Math.cos(a) * r * 2, qz = sc.z + Math.sin(a) * r * 2; if (sp.dryOk(qx, qz, false)) { px = qx; pz = qz; ok = true; } }
      if (!ok || M.dead.has(id)) continue; // (one already killed in this window, here or by another player, stays dead)
      { const o = g.netAuth?.byNet?.get(id); if (o && !o.dead) { o.spot = S.id; s.live.push(o); continue; } } // (another page woke it first, online/authority.js)
      const lv = m.leader ? leaderLevel(m.lv) : m.lv;
      const e = sp.make(m.row, px, pz, { level: lv, leader: m.leader || undefined }, 'spot:' + S.id);
      if (e) { e.spot = S.id; e.netId = id; e.facing = pose ? pose.face : m.ph; e._netSp = [m.row, e.level | 0, (e.elite ? 1 : 0) | (e.leader ? 2 : 0) | 4, 0]; s.live.push(e); }
    }
    if (!s.live.length) { s.live = null; s.restGen = gen + 1; }
    return s.live ? s.live.length : 0;
  }
  // ---------------------------------------------------------------- the monsters' idle
  parse(e) {
    const id = e.netId; if (typeof id !== 'string' || id.charCodeAt(0) !== 119 || !id.startsWith('wl:')) return false;
    const p = id.split(':'), sc = W.sceneById(p[1]), i = +p[3];
    return sc && sc.members[i] ? { sc, i, m: sc.members[i] } : false;
  }
  // [idle on side 0, idle on side 1] of a scene, as this page has them (a few times a second)
  liveOf(sc) {
    const g = this.g;
    let c = this.liveC.get(sc.id);
    if (!c) this.liveC.set(sc.id, (c = { t: -9, n: [0, 0] }));
    if (g.time - c.t > .25) {
      c.t = g.time; c.n[0] = c.n[1] = 0;
      const pre = 'wl:' + sc.id + ':';
      for (const e of g.enemies) if (!e.dead && e.state === 'idle' && typeof e.netId === 'string' && e.netId.startsWith(pre)) { const m = sc.members[+e.netId.slice(e.netId.lastIndexOf(':') + 1)]; if (m) c.n[m.side ? 1 : 0]++; }
    }
    return c.n;
  }
  // called from entities.js idle (after the aggro test) for every monster with a name: true = it has taken the frame
  drive(e, dt, d, tgt) {
    if (this.prof) { const t0 = performance.now(), r = this.drive0(e, dt, d, tgt); this.stats.drive++; this.stats.driveMs += performance.now() - t0; return r; }
    return this.drive0(e, dt, d, tgt);
  }
  drive0(e, dt, d, tgt) {
    const W0 = e._wl === undefined ? (e._wl = this.parse(e)) : e._wl; if (!W0) return false;
    const { sc, i } = W0, g = this.g, T = e.T;
    if (!sc.choreo || sc.choreo === 'camp' || sc.choreo === 'den') return false;
    e.home.set(e.pos.x, 0, e.pos.z); // (what it chases from, and returns to: where it stood)
    const an = e.anim;
    if (sc.choreo === 'sleep') { // a guardian asleep: it does not move or look up; a faint breath of motes
      an.moving = false; an.speed = .3;
      if (d < 40 && (e._zz = (e._zz || 0) - dt) < 0) { e._zz = 2.2; g.fx?.spawn(_v.set(e.pos.x, e.pos.y + (T.height || 1.5) * .8, e.pos.z), 1, { colors: ['#cfd8ff', '#ffffff'], speed: .25, gravity: -.5, life: 1.8, size: .13 }); }
      return true;
    }
    if (tgt && d < WL.notice) { // she is near: it stops what it was doing and looks at her
      e.faceTo(tgt.pos, 1 - Math.pow(.001, dt)); an.moving = false; an.speed = .4;
      return true;
    }
    const t = this.now(), pose = W.poseOf(sc, i, t, sc.choreo === 'skirm' ? this.liveOf(sc) : null);
    if (!pose) return false; // (a skirmish with no foe left standing: it idles as it always did)
    const dx = pose.x - e.pos.x, dz = pose.z - e.pos.z, dist = Math.hypot(dx, dz), sp = T.speed || 4;
    if (dist > 28) { e.pos.x = pose.x; e.pos.z = pose.z; e.pos.y = g.world.ground(pose.x, pose.z); } // (taken over far from its place: it is there)
    else if (dist > .03) {
      const want = Math.min(dist / .3, sp * 1.15), step = Math.min(dist, want * dt);
      e.moveBy(dx / dist * step, dz / dist * step);
      an.moving = pose.moving || dist > .5; an.speed = Math.max(.35, Math.min(1, want / sp + .2));
    } else an.moving = false;
    e.facing = lerpAng(e.facing, pose.face, 1 - Math.exp(-dt * 9));
    if (pose.strike >= 0) {
      an.attackT = pose.strike;
      if (pose.strike < .08 && e._wk !== (e._wk = Math.floor(t / 1.5)) && d < 45) g.fx?.spawn(_v.set(e.pos.x + Math.sin(e.facing) * .9, e.pos.y + (T.height || 1.5) * .55, e.pos.z + Math.cos(e.facing) * .9), 3, { colors: ['#ffe9a8', '#ffffff'], speed: 2, gravity: 2, life: .22, size: .09 });
    }
    return true;
  }
  // ---------------------------------------------------------------- every spawner tick (~.5 s): the features, the first-sight lines, the ambush
  tick() {
    const g = this.g, P = g.player?.pos, t0 = performance.now(); if (!P) return;
    const gen = Math.floor(this.now() / WL.gen), W_ = this.spots;
    for (const sc of this.scenes(P.x, P.z, FEAT_ADD)) {
      if (!this.clear(sc)) continue;
      if (!this.feat.has(sc.id) && (sc.props.length || sc.loot || sc.npc || sc.prey)) this.feat.set(sc.id, g.world.addFeature({ id: 'wl_' + sc.id, x: sc.x, z: sc.z, r: WL.feat, build: () => this.build(sc) }));
      if (sc.loot && !this.chests.has(sc.id)) this.makeChest(sc);
    }
    for (const [id, f] of this.feat) if (Math.hypot(f.x - P.x, f.z - P.z) > FEAT_DROP) { g.world.removeFeature(f); this.feat.delete(id); }
    for (const sc of this.scenes(P.x, P.z, AMBUSH.max + 2)) {
      const d = Math.hypot(sc.x - P.x, sc.z - P.z);
      if (sc.msg && d < 26 && !this.seen.has(sc.id) && this.clear(sc)) { this.seen.add(sc.id); g.S?.toast?.(L(sc.msg[0], sc.msg[1]), 3200); }
      if (sc.ambush && d < AMBUSH.max && d > AMBUSH.min && this.clear(sc)) this.ambush(sc, gen);
    }
    const dt = performance.now() - t0; this.stats.ticks++; this.stats.tickMs += dt; if (dt > this.stats.tickMax) this.stats.tickMax = dt; void W_;
  }
  // the road ambush: encounters.js' own (it spawns the land's pack ahead of her and names it for the players near), sprung at this place
  // at most once an AMBUSH.rest windows, never in a fight or a story beat, and not when the wild is nearly full
  ambush(sc, gen) {
    const g = this.g, enc = g.encounters, last = this.amb.get(sc.id);
    if (!enc || (last != null && gen - last < AMBUSH.rest) || g.cutscene || g.storyFight || g.inTown || g.world.realm || !enc.open?.() || enc.busy?.() === 'scene' || enc.busy?.() === 'fight') return;
    if (g.enemies.filter((e) => e.wild && !e.dead).length > WILD_CAP - 24 || enc.speed < .8) return;
    this.amb.set(sc.id, gen);
    try { enc.trigger('ambush'); } catch (err) { console.warn('worldlife: ambush', err); }
  }
  // ---------------------------------------------------------------- a camp's or a cart's little chest (poi.js g.addChest: opened once, kept in the flags)
  makeChest(sc) {
    const g = this.g; if (!g.addChest) return;
    this.chests.add(sc.id);
    const lv = Math.max(1, sc.L | 0), hp = potionFor('hp', lv), n = sc.mon ? 1 : 0;
    g.addChest({ id: 'wl_' + sc.id, x: sc.loot.x, z: sc.loot.z, rarity: 'common', guards: [], quiet: true, name: L('תיבה קטנה', 'A small chest'),
      items: sc.mon ? [['drachma', 14 + lv * 4], [hp, 1]] : [['drachma', 8 + lv * 3], [hp, 1 + (n || (sc.k & 1))]] });
  }
  // ---------------------------------------------------------------- a scene's props (overworld.js feature)
  build(sc) {
    const g = this.g, t0 = performance.now(), root = new THREE.Group(), colliders = [], lamps = [], live = [], fires = [];
    root.name = 'wl_' + sc.id;
    for (const q of sc.props) {
      const p = q.maker === 'den' ? denProp() : q.maker === 'nest' ? nestProp() : PR[q.maker]?.(...q.args); if (!p) continue;
      const r = p.root; r.position.set(q.x, g.world.ground(q.x, q.z), q.z); r.rotation.y = q.ry; root.add(r); r.updateMatrixWorld(true);
      for (const c of PR.collidersToWorld(p, r) || []) colliders.push(c);
      if (p.light) { p.light.getWorldPosition(_v); lamps.push({ x: _v.x, y: _v.y, z: _v.z, color: p.lightColor || '#ffb35a', r: 15, i: 2.4, flicker: true }); fires.push({ x: _v.x, y: _v.y - .5, z: _v.z }); }
      if (p.update) live.push(p);
    }
    // the chased animal(s) of a chase: decor, drawn from the same clock as the chasers
    const deco = [];
    if (sc.prey && CRITTERS[sc.prey]) for (let k = 0; k < (sc.prey === 'chicken' ? 3 : 1); k++) { try { const rig = CRITTERS[sc.prey].make(); root.add(rig.root); deco.push({ rig, k }); } catch { /* optional decor */ } }
    // a hermit: a villager rig, one line (and where the next thing along the road lies)
    let npcName = null, it = null;
    if (sc.npc && g.S?.npc) {
      npcName = 'wl_hermit_' + sc.id;
      let rig = null; for (let k = 0; k < 14; k++) { rig = makeVillager(6100 + (parseInt(sc.id.replace(/\D/g, '') || '1', 10) * 7 + k) % 500); if (rig.info?.elder || (!rig.info?.female && !rig.info?.child)) break; }
      const npc = g.S.npc(npcName, rig, { x: sc.npc.x, z: sc.npc.z }, Math.atan2(sc.x - sc.npc.x, sc.z - sc.npc.z));
      it = g.addInteract({ pos: npc.pos, r: 2.6, h: 1.7, kind: 'quest', sign: '!', label: L('לדבר עם הנזיר', 'Talk to the hermit'), cond: () => !g.cutscene, onUse: async () => { await g.S.say(npcName, this.hermitLine(sc)); } });
    }
    let ember = 0, t_ = 0;
    this.stats.builds++; this.stats.buildMs += performance.now() - t0;
    return {
      root, colliders, lamps,
      update: (dt, t) => {
        const t0 = this.prof ? performance.now() : 0;
        for (const p of live) p.update(dt, t);
        const P = g.player?.pos; if (!P) return;
        if (fires.length && (ember -= dt) < 0 && Math.hypot(sc.x - P.x, sc.z - P.z) < 60) { ember = .32; const f = fires[(t_++) % fires.length]; g.fx?.spawn(_v.set(f.x + (Math.random() - .5) * .4, f.y + .5, f.z + (Math.random() - .5) * .4), 1, { colors: ['#ff9a3a', '#ffd05a', '#ff6a2a'], speed: .9, gravity: -1.8, life: 1.3, size: .07 }); }
        if (deco.length) {
          const any = this.anyLive(sc);
          for (const dcr of deco) {
            dcr.rig.root.visible = any;
            if (!any) continue;
            const c = W.prey(sc, this.now() - .45 + dcr.k * .5 * (sc.prey === 'chicken' ? 1 : 0)), y = g.world.ground(c.x, c.z);
            dcr.rig.root.position.set(c.x, y, c.z); dcr.rig.root.rotation.y = c.face;
            animateCritter(dcr.rig, dt, { moving: true, speed: 1 });
          }
        }
        if (t0) { this.stats.upd++; this.stats.updMs += performance.now() - t0; }
      },
      dispose: () => {
        if (npcName) g.S.removeNpc(npcName);
        if (it) g.removeInteract(it);
        for (const q of root.children.slice()) q.removeFromParent();
      },
    };
  }
  anyLive(sc) { const n = this.liveOf(sc); return n[0] + n[1] > 0 || this.g.enemies.some((e) => !e.dead && typeof e.netId === 'string' && e.netId.startsWith('wl:' + sc.id + ':')); }
  // the hermit's line: where the next scene along his road lies
  hermitLine(sc) {
    const nb = W.layout().scenes.filter((o) => o !== sc && o.ri === sc.ri && o.k !== sc.k && Math.abs(o.s - sc.s) < 700 && !o.ambush).sort((a, b) => Math.hypot(a.x - sc.x, a.z - sc.z) - Math.hypot(b.x - sc.x, b.z - sc.z))[0];
    if (!nb) return L('הדרך שקטה היום. תיזהרי בכל זאת.', 'The road is quiet today. Mind yourself anyway.');
    const n = Math.round(Math.hypot(nb.x - sc.x, nb.z - sc.z) / 10) * 10, line = nb.msg ? nb.msg : ['משהו קורה בהמשך הדרך.', 'Something is going on further along.'];
    const cut = (x) => x.replace(/[.]$/, '');
    return L(`שמעתי מעוברי אורח: ${cut(line[0])}. בערך ${n} צעדים מכאן.`, `Travellers tell me: ${cut(line[1])}. About ${n} paces from here.`);
  }
}
