// BETA ONLINE: PARTY DUNGEONS, one run of a dungeon on this page: from the door to the way out.
// The lifecycle (rules.js LIFE, the server's state): Create (dungeon_open, the lobby) -> Enter (dungeon_enter: here) -> Start
// (the boss gate: dungeon_boss 'start') -> Complete (the server's tally reaches the boss's HP) | Fail (idle past
// DG.idleFailS, or alive past DG.maxLifeS: the server closes it, the page goes out) -> Cleanup (leave(): every monster,
// telegraph, prop, interaction, window and listener of the run is gone; tests/dungeons_flow.mjs counts them after runs).
// Who does what, with a party (every page of the instance is in the instance's own zone channel, net.js):
//   * every page builds the same realm, spawns each room's monsters under the same names when that room wakes, and lets the
//     online runner (online/authority.js) run each one on one page; a death is heard by all ('mk'), and remembered here
//     (dead) so a room never wakes twice
//   * the HOST (the lowest character id inside; alone: me) is the one voice for what has no runner: a room's goal met ('st'),
//     the sluice's falling rocks ('hz'), the room state for a page that comes back in ('rm')
//   * the boss's runner judges its fight; its blows land on every page by their shape ('h'); each page reports the damage its
//     own blows did (dungeon_hit, every DG.hitS); the server's tally is the boss's HP and its word fells it ('dn')
//   * the reward: dungeon_claim (the server rolls it, once per member) -> applied to her satchel -> dungeon_ack (written as
//     grants for the anticheat). A page that drops between the two finds it in dungeon_pending (index.js) and never twice
//     (g.flags.dgApplied).
import * as THREE from '../../three.module.min.js';
import { t } from '../../i18n.js';
import { underLevelMul } from '../../pacing.js';
import { dropItem } from '../../drops.js';
import { ONLINE_COIN_MUL, coinIncome } from '../../shops.js';
import { DG, seeded, lifecycle, refDpsOf } from './rules.js';
import { buildDungeonRealm, roomAt } from './realm.js';
import { ReadyCheck, makeMech } from './mechanics.js';
import { registerDungeonBosses, inShape } from './boss.js';
import { registerKabeiroi } from './kabeiroi.js';
import { registerAnemoi } from './anemoi.js';
import { dungeonNet } from './net.js';
import { dungeonHud } from './ui.js';
import { DX, MECH_TX, ENTRY_TEXT, fill } from './texts.js';
import { EXT } from './ext.js';
import { PartyQuest } from './pq.js';
import { registerPqBosses } from './dress.js';
import { RELIEF } from './relief.js';
import { buildRelief } from './reliefmesh.js';
import { dressRealm } from './pqlook.js';
import { registerPqSounds } from './pqsound.js';
import { agonyOn, agonyLeft, novaHits, AgonyFx } from './agony.js'; // (pq172: the grove boss's death throes)
import { ArenaHazards } from './pqhazards.js';
import { BOSSES } from './data.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BOSSES_AGONY = (d) => !!BOSSES[d.bossDef]?.agony; // (pq172: data.js / content.js: a dungeon whose boss has death throes)
const short = (id) => String(id || '').replace(/-/g, '').slice(0, 10);
export const LEAKS = { runs: 0, open: 0 }; // (tests: runs made, runs not yet cleaned up)

export class DungeonRun {
  // view: the server's answer of dungeon_open / enter (instance, state, stage, boss_hp, members...)
  constructor(g, { rt, server, d, view, lobby, onEnd }) {
    this.g = g; this.rt = rt; this.server = server; this.d = d; this.view = view; this.lobby = lobby; this.onEnd = onEnd;
    this.id = view.instance; this.tag = 'dg:' + short(this.id);
    this.life = lifecycle((a, b) => this.tele('life', { from: a, to: b }));
    this.done = new Array(d.route.length).fill(false); this.stage = 0; this.dead = new Set(); this.spawned = new Map(); this.woke = new Set();
    this.its = []; this.offs = []; this.events = []; this.hz = []; this.patches = []; this.rings = []; this.drags = []; this.burnT = 0;
    this.waves = {}; this.boss = null; this.mini = null; this.serverState = view.state; this.hpLeft = view.hp_left ?? d.hp;
    // the boss's HP of THIS instance (the server's row: dungeon hp x the party-size factor at open; an old server says the full hp)
    this.bossHp = view.boss_hp > 0 ? view.boss_hp : d.hp; this.hpScale = this.bossHp / (d.hp * (d.hpX || 1));
    this.beatT = 0; this.hitT = 0; this.evT = 0; this.rmT = 0; this.hzT = 3; this.wipeT = 0; this.gone = false; this.claimed = null; this.fightStart = null;
    this.local = server.mode === 'local';
    this.X = EXT[d.id] || null; // (dungeons 4 and 5: their own realm, mechanic, shapes and moments: deep.js)
    LEAKS.runs++; LEAKS.open++;
  }
  // ---------------------------------------------------------------- who is here
  me() { return this.server.me(); }
  zone() { return 'r.' + ('dg:' + this.id).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 46); }
  hero() { const p = this.g.player; return p && !p.remote ? p : this._hero || p; }
  // me and the other players in this instance's zone: [{id, x, z, dead, me}]
  people() {
    const out = [], H = this.hero();
    if (H) out.push({ id: this.me(), x: H.pos.x, z: H.pos.z, dead: !!H.dead, me: true });
    const z = this.zone();
    for (const [id, p] of this.net.players()) if (p.zone === z && Number.isFinite(p.x)) out.push({ id, x: p.x, z: p.z, dead: p.anim === 'dead' || (p.maxHp > 0 && p.hp <= 0), me: false });
    return out;
  }
  host() { return this.people().map((p) => p.id).sort()[0] === this.me(); }
  // a line of this dungeon's own (data.js dx), else the shared one (texts.js DX); the mechanic room's lines by its kind
  dx(k) { return this.d.dx?.[k] || DX[k]; }
  mtx(k) { const M = MECH_TX[this.d.route.find((r) => r.kind === 'mechanic')?.mech?.kind] || MECH_TX.twin; return DX[M[k]] || DX[MECH_TX.twin[k]]; }
  now() { return this.net.now(); }
  // ---------------------------------------------------------------- in
  async enter() {
    const g = this.g, d = this.d;
    registerDungeonBosses(g); registerKabeiroi(g); registerAnemoi(g); registerPqBosses(g); registerPqSounds(); this.X?.register?.(g);
    this.net = dungeonNet(this.rt, this.id);
    this.hud = dungeonHud(g);
    const R = this.R = (this.X?.buildRealm || buildDungeonRealm)(g, d, this.id, {
      gateOpen: (i) => this.done[i],
      arenaLock: () => !!(this.boss && this.boss.engaged && !this.boss.dead && this.boss.dyingT < 0),
      winches: () => this.winches, players: () => this.people().filter((p) => !p.dead).length, now: () => this.now(),
      cacheOpen: () => !!this.claimed,
      onGate: (G, opening) => { if (opening && !(this.d.quietEntry && this.d.route[G.from].kind === 'entry')) this.g.ui?.toast?.(t(this.d.route[G.from].kind === 'mechanic' ? this.mtx('open') : this.d.route[G.from].kind === 'gate' ? this.dx('sealOpen') : DX.roomClear), 2600); },
    });
    this.terrain = RELIEF[d.id] ? buildRelief(g, d, R) : null; // (the rooms' relief: relief.js)
    try { this.look = dressRealm(g, d, R); } catch (e) { console.warn('[dungeons] look', e); this.look = null; } // (pq159: the rooms' dressing, light and mood: pqlook.js)
    const mech = d.route.find((r) => r.kind === 'mechanic');
    this.winches = mech && R.props.winchSpots ? (this.X?.mechanic?.(mech.mech, R.props.winchSpots, this) || makeMech(mech.mech, R.props.winchSpots)) : null; // (the mechanic room's state: winches, levers, pylons)
    this.ready = new ReadyCheck({ waitS: 20 });
    this.ctx = this.bossCtx();
    this.pq = new PartyQuest(this); // (the party quest: pq.js)
    this.agonyFx = BOSSES_AGONY(d) ? new AgonyFx(this) : null; // (pq172: the death cry's safe shadows, every page)
    // the server: in (or back in)
    let v;
    try { v = await this.server.call('dungeon_enter', { p_inst: this.id }); } catch (e) { this.cleanup(); throw e; }
    this.apply(v);
    // the place
    g.cutscene = true;
    try {
      await g.fade?.(1, .6);
      for (const e of [...g.enemies]) e.dispose(); g.enemies = [];
      g.realmReturn = [this.lobby.x, this.lobby.z];
      g.world.enterRealm(R);
      const at = this.spotOf(this.stage);
      g.realmCheckpoint = at;
      await g.teleport(at.x, at.z);
      g.player.facing = Math.PI; g.song = null; g.musicAuto = true;
      this.life.move('run');
      this.addInteracts();
      this.listen();
      this.pq.build();
      this.net.send('hello', {});
      g.ui?.discover?.(d.name, v.wipes || v.stage ? DX.back : d.title);
      if (this.local) setTimeout(() => this.g.ui?.toast?.(t(DX.local), 5000), 2500);
    } finally { g.cutscene = false; g.fade?.(0, .9); }
    this.tele('enter', { stage: this.stage, n: (v.members || []).length, local: this.local });
    return true;
  }
  spotOf(stage) { const s = this.R.spots[Math.max(0, Math.min(this.R.spots.length - 1, stage))]; return { x: s.x, z: s.z }; }
  // the server's view of the instance
  apply(v) {
    if (!v || v.ok === false) return;
    this.view = { ...this.view, ...v }; this.serverState = v.state;
    if (Number.isFinite(v.hp_left)) this.hpLeft = v.hp_left;
    if (Number.isInteger(v.stage) && v.stage > this.stage) { this.stage = v.stage; for (let i = 0; i < v.stage; i++) this.done[i] = true; }
    if (v.state === 'done' && !this.won) { if (this.agonyDefer()) this.doneHeard ??= this.g.time || 0; else this.victory(); } // (pq172: a boss in its death throes falls when they end)
    if ((v.state === 'closed' || v.state === 'failed') && !this.won && !this.gone) { this.g.ui?.toast?.(t(DX.failed), 5000); this.leave({ quiet: true, why: v.state }); }
  }
  // (pq172) the server's word that the boss fell waits while it plays its death throes (agony.js): it falls when they end
  agonyDefer() { const B = this.boss; return !!(B?.B?.agony && !B.dead && !(B.dyingT >= 0) && !this.agonyDone(B)); }
  agonyDone(B) { return !!B && (B.p4T >= 0 ? B.p4T : B.anim?.p4 || 0) >= B.B.agony.dur - .05; }
  // ---------------------------------------------------------------- the words of the other pages
  listen() {
    const N = this.net, on = (k, fn) => this.offs.push(N.on(k, fn));
    on('st', (p) => { if (Number.isInteger(p.s)) this.goal(p.s - 1, true); });
    on('w', (p) => this.winchPull(+p.i, +p.t, false));
    on('rd', (p, from) => { if (from) this.ready.say(from, this.now()); });
    on('h', (p) => this.landed(p));
    on('hz', (p) => this.hazard(p));
    on('dn', () => this.checkServer());
    on('al', () => { if (agonyOn(this.boss) || this.doneHeard != null) this.agonyLost = true; }); // (pq172b: the host saw the whole party down in the throes)
    on('wp', () => { if (this.boss && !this.boss.dead) { this.pq?.onWipe(); this.fightStart = null; this.boss.reset(); this.R.onPhase?.(0); this.hud.bossGone(); this.g.ui?.toast?.(t(this.dx('wipe')), 5000); } });
    on('hello', () => { if (this.host()) this.sendRoomState(); });
    on('rm', (p) => {
      if (Array.isArray(p.dead)) for (const id of p.dead.slice(0, 200)) if (typeof id === 'string' && id.startsWith(this.tag)) this.dead.add(id);
      if (Number.isInteger(p.st)) for (let i = 0; i < p.st && i < this.done.length; i++) this.done[i] = true;
      if (p.wv) for (const [k, v] of Object.entries(p.wv)) this.waves[k] = Math.max(this.waves[k] || 0, v | 0);
      this.heard = true;
    });
  }
  sendRoomState() { this.net.send('rm', { st: this.done.indexOf(false) < 0 ? this.done.length : this.done.indexOf(false), dead: [...this.dead].slice(-200), wv: this.waves }); }
  // a room's goal met: its gate opens (the host tells everyone; the server's stage follows)
  goal(i, heard = false) {
    if (i < 0 || i >= this.done.length || this.done[i]) return;
    this.done[i] = true;
    if (!heard && this.host()) this.net.send('st', { s: i + 1 });
    this.tele('room', { room: this.d.route[i].id, i, s: this.runS() });
  }
  runS() { return Math.round((this.g.time || 0) - (this.t0 ??= this.g.time || 0)); }
  // ---------------------------------------------------------------- the interactions
  addInteracts() {
    const g = this.g, R = this.R, add = (o) => { const it = g.addInteract({ ...o, cond: () => g.world.realm === R && !this.gone && (o.cond ? o.cond() : true) }); this.its.push(it); return it; };
    add({ pos: { x: R.points.mouth.x, z: R.points.mouth.z }, r: 2.4, h: 2.4, kind: 'quiet', label: () => t(DX.leave), onUse: () => this.leave() });
    if (this.winches) R.props.winchSpots.forEach((w, i) => add({ pos: w, r: 2.2, h: 1.8, label: () => t(this.mtx('use')), cond: () => this.roomActive('mechanic') && !this.winches.open && !this.winches.pulled[i], onUse: () => this.winchPull(i, this.now(), true) }));
    if (R.props.antechamber) add({ pos: { x: R.props.antechamber.x, z: R.props.antechamber.z - 2 }, r: 3.2, h: 2.2, label: () => t(DX.ready), cond: () => this.roomActive('gate') && !this.ready.ready.has(this.me()), onUse: () => { this.ready.say(this.me(), this.now()); this.net.send('rd', {}); } });
    if (R.props.cache) {
      add({ pos: R.props.cache, r: 2.6, h: 1.8, label: () => t(this.dx('claim')), cond: () => this.won && !this.claimed, onUse: () => this.claim() });
      add({ pos: { x: R.props.cache.x, z: R.props.cache.z + 4 }, r: 2, h: 2.2, kind: 'quiet', label: () => t(DX.leave), cond: () => this.won, onUse: () => this.exit() });
    }
    // Roy 09.11: the exit portal of the hoard room (realm.js props.exitPortal): marked on the ground, the way out
    if (R.props.exitPortal) add({ pos: R.props.exitPortal, r: 2.6, h: 2.4, label: () => t(DX.leave), cond: () => this.won, onUse: () => this.exit() });
  }
  roomActive(kind) { const i = this.d.route.findIndex((r) => r.kind === kind); return i >= 0 && !this.done[i] && (i === 0 || this.done[i - 1]); }
  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g; if (this.gone || g.world.realm !== this.R) return;
    const H = this.hero(); this._hero = H;
    this.R.update(dt, g.time || 0);
    const room = roomAt(this.R.layout, H.pos.x, H.pos.z);
    // the route: the room she stands in is reached (the server's stage follows, one at a time)
    if (room && room.i > this.stage && (room.i === 0 || this.done[room.i - 1])) { this.stage = room.i; this.beat(true); if (this.d.route[room.i].kind !== 'arena') g.realmCheckpoint = this.spotOf(room.i); }
    for (const [id] of g.netAuth?.dead || []) if (typeof id === 'string' && id.startsWith(this.tag)) this.dead.add(id);
    this.rooms(dt);
    this.fight(dt);
    this.hazards(dt);
    this.lingering(dt);
    this.X?.update?.(this, dt);
    this.pq?.update(dt);
    this.agonyFx?.update(dt);
    this.terrain?.assist(dt, this);
    this.containFoes();
    this.look?.update(dt, H.pos);
    this.objective();
    if ((this.beatT -= dt) <= 0) this.beat(false);
    if (this.host() && (this.rmT -= dt) <= 0) { this.rmT = 3; if (this.people().length > 1) this.sendRoomState(); }
  }
  // Roy 14.11 (pq159, "the boss broke through the map's borders"): every monster of this run that its page runs ends the frame on
  // the floor: one a shove, a leap or a blink left in a wall, a pillar or outside the rooms goes back to where it last stood
  // clear (else the nearest open floor). The bosses hold themselves in (boss.js contain()); this is the net under the rest.
  containFoes() {
    const g = this.g, R = this.R, A = g.netAuth, on = !!A?.on?.(); if (!R?.blocked) return;
    for (const e of g.enemies) {
      if (e.dead || e.dgRun !== this.id || e.hidden || (on && !A.owns(e)) || !R.blocked(e.pos.x, e.pos.z)) continue;
      const s = e._safe, q = s && s.realm === R && !R.blocked(s.x, s.z) ? s : R.floorSpot(e.pos.x, e.pos.z, Math.min(e.radius || .5, 2));
      e.pos.x = q.x; e.pos.z = q.z; e.pos.y = e.flying ? e.groundY?.() ?? e.pos.y : g.world.ground(q.x, q.z); e.knock?.set?.(0, 0, 0);
    }
  }
  // the rooms' goals, as this page sees them
  rooms() {
    const d = this.d;
    d.route.forEach((r, i) => {
      if (this.done[i]) return;
      const open = i === 0 || this.done[i - 1]; if (!open) return;
      const reached = this.stage >= i;
      if (r.kind === 'entry') { if (this.stage >= 1 || reached) this.goal(i); return; }
      if (r.kind === 'reward') return;
      if (!reached) return;
      if (r.kind === 'combat') this.combat(r, i);
      else if (r.kind === 'mechanic') { if (this.winches?.open) this.goal(i); else { const back = this.winches?.tick(this.now(), this.people().filter((p) => !p.dead).length); if (back) { this.g.ui?.toast?.(t(this.mtx('back')), 2600); this.tele('mech_miss', { misses: this.winches.misses }); } this.adds(r, i); } }
      else if (r.kind === 'miniboss') this.miniboss(r, i);
      else if (r.kind === 'gate') { const ids = this.people().map((p) => p.id); if (this.ready.check(ids, this.now())) this.goal(i); }
      else if (r.kind === 'arena') { if (this.won) this.goal(i); }
      else if (r.kind === 'quest') this.pq?.room(r, i);
    });
    // the boss waits in the arena from the moment its seal opens
    const ai = d.route.findIndex((r) => r.kind === 'arena');
    if (ai > 0 && this.done[ai - 1] && !this.won && !this.boss) this.spawnBoss();
  }
  name(room, w, k) { return `${this.tag}:${room}:${w}:${k}`; }
  // one monster of the run: under its name, unless it already lives here (made from another page's word) or fell
  spawn(type, x, z, name, o = {}) {
    const g = this.g; if (this.dead.has(name)) return null;
    const have = g.enemies.find((e) => e.netId === name && !e.dead); if (have) { this.spawned.set(name, have); return have; }
    let q = this.R.floorSpot(x, z, 1);
    if (!o.ctx && !o.exact) { const s = this.settleSpot(q.x, q.z); if (s) q = s; } // (pqlook165)
    let e; try { e = g.spawnEnemy(type, q.x, q.z, { level: o.level ?? this.d.lv.min + 2, elite: !!o.elite, night: false, spawnFx: o.fx !== false, ...o }); } catch (err) { console.warn('[dungeons] spawn', type, err); return null; }
    e.netId = name; e.dgRun = this.id; e.wild = false; e.noTown = false; e.aggro = Math.max(e.aggro || 13, o.aggro || 26); e.home.set(q.x, 0, q.z);
    // (Roy 09.11, the hall that never cleared: a trapdoor spider is an AMBUSHER, it keeps still under its lid until she is within 4 m, and a wave
    // is over only when every one of it is down, so one she never walked past hid the goal for ever. In here every monster comes when she is near.)
    if (e.T?.ambush) { e.T = { ...e.T, ambush: false }; if (e.state === 'lurk') e.state = 'idle'; }
    this.pq?.roles?.attach(e, type);
    this.spawned.set(name, e);
    return e;
  }
  // (pqlook165, Roy 14.11: "fix the positions of the monsters"): where a monster of a room would stand is moved, the same way on
  // every page (it reads only the layout and the task props, never who is where): off the task props it would stand in or on
  // (2.5 m from their middle), out of the doorway the party comes in by and of the one it leaves by, and off the walls' foot
  // (the rubble there): 1.6 m in from a straight wall. Counts, kinds, levels and every rule are untouched.
  settleSpot(x, z) {
    const R = this.R, LY = R.layout, Rm = LY.rooms.find((r) => r.shape === 'c' ? Math.hypot(x - r.cx, z - r.cz) < r.r + .5 : x > r.x0 - .5 && x < r.x1 + .5 && z > r.z1 - .5 && z < r.z0 + .5);
    if (!Rm) return null;
    const props = (this.pq?.props || []).map((P) => P.home || P.grp.position); // (a carried thing: where it lies, not who carries it)
    const bad = (px, pz) => {
      if (Rm.shape === 'c') return Math.hypot(px - Rm.cx, pz - Rm.cz) > Rm.r - 1.8;
      if (px < Rm.x0 + 1.6 || px > Rm.x1 - 1.6 || pz < Rm.z1 + 1.6 || pz > Rm.z0 - 1.6) return true;
      return Math.abs(px - Rm.cx) < 3.6 && (pz > Rm.z0 - 3.4 || pz < Rm.z1 + 2.6); // (the way in, the way on)
    };
    const fine = (px, pz) => !bad(px, pz) && !props.some((p) => Math.hypot(px - p.x, pz - p.z) < 2.5) && !R.blocked?.(px, pz);
    if (fine(x, z)) return null;
    // the nearest spot that is fine: the clamped one first, then rings round it (floorSpot's own rule on top: on the floor, off colliders)
    let nx = x, nz = z;
    if (Rm.shape !== 'c') {
      nx = Math.max(Rm.x0 + 1.6, Math.min(Rm.x1 - 1.6, nx)); nz = Math.max(Rm.z1 + 1.6, Math.min(Rm.z0 - 1.6, nz));
      if (Math.abs(nx - Rm.cx) < 3.6 && nz > Rm.z0 - 3.4) nz = Rm.z0 - 3.4;
      if (Math.abs(nx - Rm.cx) < 3.6 && nz < Rm.z1 + 2.6) nz = Rm.z1 + 2.6;
    } else { const d = Math.hypot(nx - Rm.cx, nz - Rm.cz), mx = Rm.r - 1.8; if (d > mx) { nx = Rm.cx + (nx - Rm.cx) / d * mx; nz = Rm.cz + (nz - Rm.cz) / d * mx; } }
    for (let dd = 0; dd < 12; dd += .5) for (let i = 0, n = dd ? Math.round(dd * 6) : 1; i < n; i++) {
      const a = i / n * Math.PI * 2, q = R.floorSpot(nx + Math.sin(a) * dd, nz + Math.cos(a) * dd, 1);
      if (fine(q.x, q.z)) return Math.hypot(q.x - x, q.z - z) > .05 ? q : null;
    }
    return null;
  }
  alive(name) { const e = this.spawned.get(name); return !!e && !e.dead && this.g.enemies.includes(e) && !this.dead.has(name); }
  combat(r, i) {
    if (!this.heard && this.people().length > 1 && !this.host() && (this.g.time - (this.t0 ?? 0)) < 2) return; // (a page coming back in: the host's room state first)
    const R = this.R.layout.rooms[i]; let w = this.waves[r.id] || 0;
    const names = (wv) => r.waves[wv].foes.flatMap(([type, n, o], j) => Array.from({ length: n }, (_, k) => ({ type, o: o || {}, name: this.name(r.id, wv, j * 10 + k) })));
    // the wave on: spawned (once), and when every one of it is down, the next
    while (w < r.waves.length) {
      const list = names(w);
      if (!this.woke.has(r.id + ':' + w)) {
        this.woke.add(r.id + ':' + w);
        list.forEach((m, k) => { const a = (k / list.length) * Math.PI * 2, x = R.cx + Math.sin(a) * R.w * .3, z = R.cz - R.len * .1 + Math.cos(a) * R.len * .25; this.spawn(m.type, x, z, m.name, { elite: !!m.o.elite, level: this.d.lv.min + (m.o.elite ? 4 : 2) }); });
        if (w > 0) this.g.ui?.toast?.(fill(t(DX.wave), { n: w + 1, m: r.waves.length }), 1800);
      }
      if (list.some((m) => this.alive(m.name))) break;
      w++; this.waves[r.id] = w;
    }
    if (w >= r.waves.length) this.goal(i);
  }
  adds(r, i) {
    if (!this.winches || this.winches.turned < 1 || this.woke.has(r.id + ':adds')) return;
    this.woke.add(r.id + ':adds');
    const R = this.R.layout.rooms[i];
    (r.mech.adds || []).forEach(([type, n], j) => { for (let k = 0; k < n; k++) this.spawn(type, R.cx + (k ? 3 : -3), R.cz + 2, this.name(r.id, 'a', j * 10 + k)); });
  }
  miniboss(r, i) {
    const name = this.name(r.id, 'mini', 0);
    if (this.dead.has(name) || (this.mini && this.mini.dead && this.mini.hp <= 0)) { if (!this.done[i]) { this.goal(i); this.g.giveExp?.(Math.round(this.d.reward.exp * .12), this.mini?.pos); } return; }
    if (this.mini) return;
    const R = this.R.layout.rooms[i];
    this.mini = this.spawn('dg_' + (r.mini || 'overseer'), R.cx, R.cz - 2, name, { level: this.d.lv.min, hp: Math.max(1, Math.round(this.d.miniHp * this.hpScale)), ctx: this.ctx, emerge: false, fx: false });
    if (this.mini) { this.mini.maxHp = this.mini.hp = Math.max(1, Math.round(this.d.miniHp * this.hpScale)); this.mini.ctx = this.ctx; }
  }
  spawnBoss() {
    const A = this.R.props.arena; if (!A) return;
    const name = `${this.tag}:boss`, bz = A.z - A.r * (this.d.bossOff ?? .25);
    this.boss = this.spawn('dg_' + (this.d.bossDef || 'rootmaw'), A.x, bz, name, { level: this.d.lv.min, hp: this.bossHp, ctx: this.ctx, facing: 0, fx: false });
    if (this.boss) { this.boss.ctx = this.ctx; this.boss.inArena = true; this.boss.maxHp = this.bossHp; this.boss._hp = Math.max(1, this.hpLeft); this.boss.home.set(A.x, 0, bz); this.pq?.wrapBoss(this.boss); }
  }
  // ---------------------------------------------------------------- the boss's side of it
  bossCtx() {
    const self = this;
    return {
      people: () => self.people(),
      hit: (S) => { self.net.send('h', S); self.landed(S); },
      hold: (e) => e === self.boss && !self.won, // (the boss only: the server has not said it fell, so on every page its HP stays over 0)
      doneHeard: () => self.doneHeard != null, canFall: () => self.won || self.doneHeard != null, // (pq172: agony.js)
      wall: (x, z, a) => self.R.wall(x, z, a),
      get arena() { return self.R.props.arena; },
      adds: (kind, n, x, z, rr = 5) => { if (!self.g.netAuth?.owns?.(self.boss) && self.g.netAuth?.on?.()) return; self.addsN = (self.addsN || 0) + 1; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; self.spawn(kind, x + Math.sin(a) * rr, z + Math.cos(a) * rr, `${self.tag}:add:${self.addsN}:${k}`, { aggro: 60 }); } },
      onEngage: (e) => { if (e !== self.boss) return; self.server.call('dungeon_boss', { p_inst: self.id, p_what: 'start' }).then((v) => self.apply(v)).catch(() => {}); self.fightStart ??= self.g.time; self.g.realmCheckpoint = self.R.props.antechamber; if (self.life.state === 'run') self.life.move('boss'); self.g.ui?.toast?.(t(DX.gateShut), 3000); },
      onPhase: (e, ph) => { if (e !== self.boss) return; const P = e.B.phases[ph]; self.R.onPhase?.(ph, P); self.hud.banner(self.d.boss, P.say); self.tele('phase', { ph, s: Math.round((self.g.time || 0) - (self.fightStart ?? self.g.time)) }); },
      fx: (kind, e, x) => self.fx(kind, e, x),
    };
  }
  fx(kind, e, x) {
    const g = this.g, TH = this.d.theme;
    if (this.X?.fx?.(this, kind, e, x)) return;
    if (kind === 'stuck') { g.shake?.(.6); if (e === this.boss) g.ui?.toast?.(t(this.dx('exposed')), 2400); }
    if (kind === 'ascend' && e === this.boss) g.ui?.toast?.(t(DX.ascend), 3200);
    if (kind === 'rod' && e === this.boss) g.ui?.toast?.(fill(t(DX.rodGrounded), { n: e.anim.rodsN || 0, m: e.B.parts.ascend?.rods || 4 }), 1600);
    if (kind === 'emerge') { g.shake?.(.5); g.fx?.spawn?.(new THREE.Vector3(e.pos.x, .4, e.pos.z), 40, { colors: [TH.rock, TH.root, '#8a7b62'], speed: 7, life: 1, gravity: 7, spread: 2.5 }); }
    if (kind === 'die') { g.flash?.(.3, TH.rootGlow || '#ffb040'); }
  }
  // a blow's shape landed (mine or the runner's word): my hero judges herself; the dust on every page
  landed(S) {
    if (this.X?.landed?.(this, S)) return; // (its own shapes, and the blows that throw her: deep.js)
    const g = this.g, H = this.hero(); if (!S || !Number.isFinite(S.x)) return;
    // (dungeon23) a mark: the marked players are told; a shockwave: rings every page runs against its own hero (rings())
    if (Array.isArray(S.mk)) { if (S.mk.includes(this.me())) { g.ui?.toast?.(t(DX.marked), 2200); if (H) g.skillFx?.ring?.({ x: H.pos.x, y: 0, z: H.pos.z }, { r0: .4, r1: 3, color: this.d.theme.rootGlow || '#8ad0ff', life: .6 }); } return; }
    if (S.s === 'w') { if (this.rings.length < 6) this.rings.push({ ...S, t: 0, hit: 0, shown: 0 }); return; }
    const y = 0, at = new THREE.Vector3(S.x, y + .3, S.z);
    if (S.s === 'c') g.skillFx?.ring?.({ x: S.x, y, z: S.z }, { r0: .4, r1: S.r, color: this.d.theme.rootGlow || '#e0a040', life: .45 });
    g.fx?.spawn?.(at, S.s === 'l' ? 24 : 16, { colors: [this.d.theme.rock, '#8a7b62', this.d.theme.rootGlow || '#ffb040'], speed: 6, life: .6, gravity: 6, spread: S.s === 'c' ? Math.min(3, S.r * .5) : 1.5 });
    if (S.hv) g.shake?.(.35);
    if (S.ln && this.patches.length < 24) this.patches.push({ x: S.x, z: S.z, r: S.r, t: S.ln, dt: S.dt || 0, m: S.m, tick: 0, sh: S.s === 'l' ? { ...S } : null, vx: +S.vx || 0, vz: +S.vz || 0, kb: +S.lkb || 0, fx: S.fx || null, fxT: 0 });
    if (!H || H.dead) return;
    // (pq172) the death cry ('n'): the whole arena, except behind a pillar; a lane with cv: a pillar between shelters too
    const pil = this.R.props.arena?.pillars || [];
    if (S.s === 'n' ? !novaHits(S, pil, H.pos.x, H.pos.z, H.radius || .4) : !inShape(S, H.pos.x, H.pos.z, H.radius || .4)) { if (S.s === 'n' && Math.hypot(H.pos.x - (S.ax ?? S.x), H.pos.z - (S.az ?? S.z)) < (S.r || 22)) g.floatAt?.(H.pos, t({ he: 'מוגן', en: 'Sheltered', es: 'A cubierto' }), 'miss', 2.4); return; }
    if (S.cv && ArenaHazards.covered(pil, S.x, S.z, H.pos.x, H.pos.z, .3)) return;
    // (pq172) a blow of the throes takes a share of her max HP (pm), through her own guard as every blow: her guard is made up for, so it is ~pm
    const amt = S.pm > 0 ? S.pm * (g.hero?.maxHp || H.maxHp || 100) / Math.max(.1, 1 - (g.hero?.stats?.guard || 0)) : (+S.m || 0) * underLevelMul(this.d.lv.min, g.hero?.level || 1);
    const r = H.damage(Math.max(1, amt), new THREE.Vector3(S.x, 0, S.z), { heavy: !!S.hv, ground: true });
    if (S.rt > 0) H.slowBy?.(.75, S.rt);
    if (r !== false) this.shove(H, S);
  }
  // (dungeon23) a blow that moves her: kb metres away from its spot or along its lane (ka), or pl: dragged to pl metres from
  // (px, pz) (the chain). Her own page moves her, over a moment, through the realm's walls' rules (moveBy)
  shove(H, S) {
    if (S.kb > 0) { const a = Number.isFinite(S.ka) ? S.ka : Math.atan2(H.pos.x - S.x, H.pos.z - S.z), d = Math.min(14, S.kb); this.drags.push({ vx: Math.sin(a) * d / .35, vz: Math.cos(a) * d / .35, t: .35 }); }
    if (S.pl >= 0 && Number.isFinite(S.px)) { const dx = S.px - H.pos.x, dz = S.pz - H.pos.z, dd = Math.hypot(dx, dz), go = Math.min(30, dd - S.pl); if (go > .3) this.drags.push({ vx: dx / dd * go / .4, vz: dz / dd * go / .4, t: .4 }); }
  }
  // (dungeon23) the shockwaves' rings: ring i rolls out from the spot at sp m/s, gap s after the one before; it strikes her once
  // as it passes (a roll goes through it). Every page draws them and judges its own hero.
  ringStep(dt) {
    const g = this.g, H = this.hero(), lv = g.hero?.level || 1;
    this.rings = this.rings.filter((W) => {
      W.t += dt; const n = Math.max(1, W.n | 0), band = (+W.b || 2) / 2;
      for (let i = 0; i < n; i++) {
        const t0 = i * (+W.gap || .7), rr = (W.t - t0) * (+W.sp || 9); if (rr < 0) continue;
        if (!(W.shown & (1 << i))) { W.shown |= 1 << i; g.skillFx?.ring?.({ x: W.x, y: 0, z: W.z }, { r0: .5, r1: W.r, color: this.d.theme.rootGlow || '#ffb040', life: W.r / (+W.sp || 9) }); g.shake?.(.2); }
        if (rr > W.r + band || (W.hit & (1 << i)) || !H || H.dead) continue;
        const d = Math.hypot(H.pos.x - W.x, H.pos.z - W.z);
        if (Math.abs(d - rr) < band + (H.radius || .4)) { W.hit |= 1 << i; H.damage(Math.max(1, (+W.m || 0) * underLevelMul(this.d.lv.min, lv)), new THREE.Vector3(W.x, 0, W.z), { heavy: true, ground: true }); }
      }
      return W.t < (n - 1) * (+W.gap || .7) + W.r / (+W.sp || 9) + .2;
    });
    this.drags = this.drags.filter((D) => { const h = this.hero(); if (h && !h.dead) h.moveBy?.(D.vx * Math.min(dt, D.t), D.vz * Math.min(dt, D.t)); D.t -= dt; return D.t > 0; });
  }
  // the roots' ground: it hurts a little every half second while she stands in it
  lingering(dt) {
    const H = this.hero(), lv = this.g.hero?.level || 1;
    this.ringStep(dt);
    this.patches = this.patches.filter((P) => {
      P.t -= dt; P.tick -= dt; P.x += P.vx * dt; P.z += P.vz * dt; // (a moving one: the cyclone)
      if (P.fx && (P.fxT -= dt) <= 0) { P.fxT = .12; this.g.fx?.spawn?.(new THREE.Vector3(P.x, .4, P.z), 5, { colors: P.fx, speed: 4, life: .7, gravity: -2, spread: P.r * .7 }); }
      const inside = H && !H.dead && (P.sh ? inShape(P.sh, H.pos.x, H.pos.z, 0) : Math.hypot(H.pos.x - P.x, H.pos.z - P.z) < P.r);
      if (P.tick <= 0 && inside) { P.tick = .5; H.damage(Math.max(1, P.m * P.dt * .5 * underLevelMul(this.d.lv.min, lv)), new THREE.Vector3(P.x, 0, P.z), { tick: true, ground: true }); H.slowBy?.(.4, .6); if (P.kb) this.shove(H, { x: P.x, z: P.z, kb: P.kb }); }
      return P.t > 0;
    });
    // (dungeon23) the realm's own burning ground (the Kabeiroi's lava channels): a sting every half second while she stands in it
    const b = H && !H.dead ? this.R.burns?.(H.pos.x, H.pos.z) || 0 : 0;
    if (b > 0 && (this.burnT -= dt) <= 0) { this.burnT = .5; H.damage(Math.max(1, this.trashBlow() * .35 * b * underLevelMul(this.d.lv.min, lv)), new THREE.Vector3(H.pos.x, 0, H.pos.z), { tick: true, ground: true }); }
  }
  // the sluice's falling rocks (the host drops them near someone in the room; every page draws them and judges its hero)
  hazards(dt) {
    const r = this.d.route.find((x) => x.kind === 'mechanic'), on = !!r && this.roomActive('mechanic') && this.stage >= this.d.route.indexOf(r);
    if (!on && !this.pq?.on) { this.hz.forEach((h) => h.tele?.kill()); this.hz = []; return; }
    if (on && this.host() && (this.hzT -= dt) <= 0) {
      this.hzT = r.mech.hazardEvery || 4.2;
      const R = this.R.layout.rooms[this.d.route.indexOf(r)], ppl = this.people().filter((p) => !p.dead && roomAt(this.R.layout, p.x, p.z) === R);
      if (ppl.length) {
        const p = ppl[Math.floor(Math.random() * ppl.length)], a = Math.random() * 6.28, rr = Math.random() * 2.5;
        const S = this.R.hazard?.(r.mech, ppl, R) || { x: p.x + Math.sin(a) * rr, z: p.z + Math.cos(a) * rr, r: 2.2, w: 1.4 }; // (the realm's own: a fire jet, a gust)
        this.net.send('hz', S); this.hazard(S);
      }
    }
    this.hz = this.hz.filter((h) => {
      const wt = h.wt ?? h.w; h.t += dt; h.tele?.set(Math.min(1, h.t / wt));
      if (h.t >= wt) { h.tele?.kill(); this.landed({ ...h, s: h.s || 'c', m: this.trashBlow() * (h.mm || 1.1), hv: 1, tele: undefined }); return false; }
      return true;
    });
  }
  hazard(S) {
    if (!Number.isFinite(S?.x) || this.hz.length > 8) return;
    const lane = S.s === 'l' && Number.isFinite(S.a), w = Math.max(.9, +S.w || 1.4);
    if (lane) { const len = Math.min(40, +S.len || 10), wd = Math.min(8, +S.lw || 3); this.hz.push({ s: 'l', x: S.x, z: S.z, a: S.a, len, w: wd, kb: Math.min(10, +S.kb || 0), ka: Number.isFinite(S.ka) ? S.ka : undefined, mm: Math.min(2, +S.mm || 1.1), t: 0, wt: w, tele: this.g.proj?.lane(S.x, S.z, S.a, len, wd, { end: 'cap' }) }); return; }
    this.hz.push({ ...S, t: 0, w, tele: this.g.proj?.circle(S.x, S.z, Math.min(4, +S.r || 2.2)) });
  }
  trashBlow() { return 40 + 3 * this.d.lv.min; } // (a falling rock: about a kobalos's blow at the dungeon's floor)
  // ---------------------------------------------------------------- the fight: reports, the server's word, a wipe
  fight(dt) {
    const B = this.boss, g = this.g; if (!B) return;
    if (B.dead) { if (B._ui) { this.hud.bossGone(); B._ui = false; } if (!this.won && !g.enemies.includes(B)) this.boss = null; return; }
    if (!B.ctx) B.ctx = this.ctx;
    if (B.engaged && !B._ui && B.dyingT < 0) { this.hud.boss(B, this.d); B._ui = true; }
    const ag = B.B?.agony ? agonyLeft(B) : null;
    if (ag != null && !B._ag) { B._ag = true; this.hud.banner(this.d.boss, this.dx('agony')); this.g.shake?.(.8); this.g.flash?.(.25, '#c060ff'); this.tele('agony', { s: Math.round((this.g.time || 0) - (this.fightStart ?? this.g.time)) }); }
    if (B._ui) this.hud.bossHp(B, { wait: B.hp <= 1 && !this.won && ag == null, agony: ag, agonyDur: B.B?.agony?.dur, agonyText: ag != null ? fill(t(this.dx(ag > 0 ? 'agonyBar' : 'agonySpent')), { s: Math.ceil(ag) }) : '' });
    // (pq172) the server said it fell during its throes: it falls when they end (its runner fells it; every page then has its victory)
    if (this.doneHeard != null && !this.won && (!this.agonyDefer() || (g.time || 0) - this.doneHeard > B.B.agony.dur + 15)) { if (this.agonyDone(B) && (!g.netAuth?.on?.() || g.netAuth.owns(B))) B.fell(); this.victory(); }
    if (!B.engaged && B._ui) { this.hud.bossGone(); B._ui = false; }
    // my damage on it, to the server, every DG.hitS (and a last word while it is held at 1)
    if ((this.hitT -= dt) <= 0 && (B.engaged || this.serverState === 'boss') && !this.won) {
      this.hitT = DG.hitS;
      // (pq172) in its throes its HP is gone on every page: what the server has not taken yet (a refused report, the rest of the tally) is
      // sent again, never more a report than the server's own bucket holds (so its anti-cheat is never tripped), until it says it fell
      const ago = agonyOn(B), cap = ago ? Math.max(1, Math.floor(refDpsOf(this.d) * DG.capMul * DG.burstS * .9)) : DG.hitMax;
      const n = ago ? Math.min(cap, Math.max(Math.round(B.mine), Math.round(this.hpLeft || 0))) : Math.min(DG.hitMax, Math.round(B.mine)); if (!ago) B.mine -= n; // (one report carries at most hitMax: the rest goes in the next)
      if (this.serverState === 'boss' || n > 0) this.server.call('dungeon_hit', { p_inst: this.id, p_dmg: n }).then((v) => { if (ago) B.mine = Math.max(0, B.mine - (+v?.took || 0)); this.apply(v); if (v?.state === 'done') this.net.send('dn', {}); }).catch(() => { if (!ago) B.mine += n; });
    }
    // (pq172b, Roy 15.11) everyone down at once during its death throes: the run is lost for its prize (agonyLose). The host decides and
    // tells every page ('al'), so they all end alike; a moment's grace so a death and a rise in the same breath do not count
    if (agonyOn(B) && !this.agonyLost && this.host()) {
      const P = this.people(); this.alT = P.length && P.every((p) => p.dead) ? (this.alT || 0) + dt : 0;
      if (this.alT > 1) { this.agonyLost = true; this.net.send('al', {}); this.tele('agony_lost', {}); }
    }
    // everyone inside fell: the boss goes back to its lair, whole (its runner says so; unlimited tries)
    const own = !g.netAuth?.on?.() || g.netAuth.owns(B);
    if (own && B.engaged && (g.time || 0) - (this.fightStart ?? 1e9) > 3 && !this.won && !agonyOn(B) && this.doneHeard == null) { // (pq172: no wipe in its death throes: its fate is sealed) // (the run's clock: a boss whose page stops it while everyone is down still counts)
      const P = this.people();
      this.wipeT = P.length && P.every((p) => p.dead) ? this.wipeT + dt : 0;
      if (this.wipeT > 2.5) {
        const fs = Math.round((g.time || 0) - (this.fightStart ?? g.time)); this.pq?.onWipe(); this.wipeT = 0; this.fightStart = null; B.reset(); this.R.onPhase?.(0); this.hud.bossGone(); this.net.send('wp', {}); g.ui?.toast?.(t(this.dx('wipe')), 5000);
        this.server.call('dungeon_boss', { p_inst: this.id, p_what: 'wipe' }).then((v) => this.apply(v)).catch(() => {});
        if (this.life.state === 'boss') this.life.move('run');
        this.tele('wipe', { s: fs });
      }
    }
  }
  async checkServer() { try { this.apply(await this.server.call('dungeon_beat', { p_inst: this.id })); } catch { /* */ } }
  // the server said the boss fell: its runner fells it here; every page opens the way to the cache
  victory() {
    if (this.agonyLost) return this.agonyLose();
    this.won = true; const B = this.boss, g = this.g;
    if (B && !B.dead && (!g.netAuth?.on?.() || g.netAuth.owns(B))) B.fell();
    if (this.life.state === 'run') this.life.move('boss');
    if (this.life.state === 'boss') this.life.move('done');
    g.ui?.discover?.(DX.victory, this.d.boss);
    this.tele('victory', { s: Math.round((g.time || 0) - (this.fightStart ?? g.time)) });
    const ai = this.d.route.findIndex((r) => r.kind === 'arena'); if (ai >= 0) this.done[ai] = true;
    this.pq?.onVictory();
  }
  // (pq172b, Roy 15.11: "if everyone dies, they still get all the EXP earned so far from the monsters, and even the EXP of the boss
  // that died, but not the PQ's reward") the boss still falls when its throes end and each page gives its own hero the boss's kill EXP
  // (data.js agony.lostExp: a share of the quest's EXP, as the mini-boss's own); dungeon_claim is never called (the server rolls a
  // prize only on that call, so none exists), the cache never opens, and the run ends as a failed run ends: a word, then out.
  agonyLose() {
    if (this.lostDone) return; this.lostDone = true;
    const B = this.boss, g = this.g;
    if (B && !B.dead && (!g.netAuth?.on?.() || g.netAuth.owns(B))) B.fell();
    this.claimed = { none: true, lost: true }; // (exit / leave never claim it)
    const exp = Math.round((this.d.reward?.exp || 0) * (B?.B?.agony?.lostExp ?? 0)); if (exp > 0) g.giveExp?.(exp, B?.pos || g.player?.pos);
    this.lostExp = exp;
    g.ui?.discover?.(this.d.boss, this.dx('agonyLost')); g.ui?.toast?.(t(this.dx('agonyLost')), 7000);
    this.tele('agony_lost_end', { exp });
    setTimeout(() => { if (!this.gone) this.leave({ why: 'failed' }); }, 8000); // (as a failed run ends: out to the lobby, no prize)
  }
  // ---------------------------------------------------------------- the reward: once
  async claim({ quiet = false } = {}) {
    if (this.claiming || this.claimed) return; this.claiming = true;
    try {
      const r = await this.server.call('dungeon_claim', { p_inst: this.id });
      this.claimed = r;
      this.g.ffLoot?.dungeon?.(this.id); // (Roy 20.11: the Fate Threads' completion claim, rolled by the server: online/fateforge.js)
      const out = applyReward(this.g, this.server, this.id, r.reward, { fresh: r.fresh, acked: r.acked });
      const gearId = (await out).gear;
      if (!quiet) this.hud.reward({ ...r.reward, gearId }, { again: !r.fresh && r.acked, onLeave: () => this.leave() });
      this.tele('claim', { fresh: r.fresh });
    } catch (e) {
      if (e?.code === 'NOT_ELIGIBLE') { this.claimed = { none: true }; this.g.ui?.toast?.(t(DX.rewardNone), 5000); }
      else if (e?.code === 'REWARD_CAP') { this.claimed = { none: true }; this.g.ui?.toast?.(t(ENTRY_TEXT.REWARD_CAP), 6000); } // (the server's cap per dungeon: Roy 11.11)
      else this.g.ui?.toast?.(t(DX.local), 3000);
    } finally { this.claiming = false; }
  }
  // ---------------------------------------------------------------- the heartbeat and telemetry
  tele(e, o = {}) { if (this.events.length < 40) this.events.push({ e, ...o }); }
  beat() {
    this.beatT = DG.beatS;
    const ev = this.events.shift() || null;
    this.server.call('dungeon_beat', { p_inst: this.id, p_stage: this.stage, p_event: ev }).then((v) => this.apply(v)).catch((e) => { if (e?.code === 'INSTANCE_GONE' || e?.code === 'INSTANCE_OVER' || e?.code === 'NOT_MEMBER') this.leave({ quiet: true, why: e.code }); });
    if (this.events.length) this.beatT = Math.min(this.beatT, 2); // (more telemetry waiting: the next beat sooner)
  }
  objective() {
    const d = this.d, i = Math.max(0, this.done.indexOf(false)), r = d.route[this.done.indexOf(false) < 0 ? d.route.length - 1 : i];
    let extra = '';
    if (r.kind === 'combat') { const w = this.waves[r.id] || 0; extra = fill(t(DX.wave), { n: Math.min(r.waves.length, w + 1), m: r.waves.length }); }
    else if (r.kind === 'mechanic' && this.winches) { const n = this.winches.turned; extra = this.X?.objective?.(this, r) ?? (n ? fill(t(this.mtx('held')), { n: this.winches.n - n }) : `${n}/${this.winches.n}`); }
    else if (r.kind === 'gate') { const ids = this.people().map((p) => p.id), n = ids.filter((id) => this.ready.ready.has(id)).length, s = this.ready.countdown(this.now()); extra = s == null ? `${n}/${ids.length}` : fill(t(DX.readyWait), { n, m: ids.length, s }); }
    else if (r.kind === 'quest') extra = this.pq?.objective(r) || '';
    const goal = this.won ? 'reward' : r.goal;
    this.hud.objective(this.won ? (d.route.find((x) => x.kind === 'reward')?.id || 'reward') : r.id, this.d.obj?.[goal] || goal, extra); // (a goal of this dungeon's own words: data.js obj)
  }
  winchPull(i, tt, mine) {
    if (!this.winches || !Number.isFinite(tt)) return;
    const res = this.winches.pull(i, tt, mine ? this.me() : null, this.people().filter((p) => !p.dead).length);
    if (mine && (res === 'held' || res === 'open')) this.net.send('w', { i, t: tt });
    if (res === 'wrong' && mine) this.g.ui?.toast?.(t(this.mtx('wrong') || DX.winchBack), 1800);
    if (res === 'open') { const mi = this.d.route.findIndex((r) => r.kind === 'mechanic'); this.goal(mi); this.tele('mech', { misses: this.winches.misses, window: this.winches.window(1) }); }
    else if (res === 'held' && mine) this.g.ui?.toast?.(fill(t(this.mtx('held')), { n: this.winches.n - this.winches.turned }), 2000);
  }
  // ---------------------------------------------------------------- out
  // the end's way out: the hoard not yet taken is taken first (its results window has the Leave button), else out at once
  exit() { if (this.won && !this.claimed && !this.claiming) return this.claim(); return this.leave(); }
  async leave({ why = 'left' } = {}) {
    if (this.gone || this.leaving) return; this.leaving = true;
    const g = this.g;
    // (a boss felled and the hoard never opened: it is rolled and put in her satchel now, not left behind with the instance)
    if (this.won && !this.claimed && !this.claiming) { await this.claim({ quiet: true }); g.ui?.toast?.(t(DX.rewardKept), 4000); }
    this.tele('leave', { why, stage: this.stage });
    const ev = this.events.splice(0, 1)[0] || null;
    if (ev) this.server.call('dungeon_beat', { p_inst: this.id, p_event: ev }).catch(() => {});
    this.server.call('dungeon_leave', { p_inst: this.id }).catch(() => {});
    g.cutscene = true;
    try {
      await g.fade?.(1, .5);
      this.cleanup();
      if (g.player?.dead) { g.player.dead = false; if (g.hero) g.hero.hp = Math.max(1, g.hero.maxHp * .5); }
      await g.teleport(this.lobby.x, this.lobby.z);
      g.realmReturn = null; g.realmCheckpoint = null; g.song = null; g.musicAuto = true;
    } finally { g.cutscene = false; g.fade?.(0, .9); g.autosave?.(); this.onEnd?.(this, why); }
  }
  // everything of the run goes: monsters, telegraphs, props, interactions, windows, listeners, the realm
  cleanup() {
    if (this.gone) return; this.gone = true; LEAKS.open--;
    const g = this.g;
    for (const e of [...g.enemies]) if (e.dgRun === this.id || String(e.netId || '').startsWith(this.tag)) e.dispose();
    g.enemies = g.enemies.filter((e) => !e.dead);
    for (const h of this.hz) h.tele?.kill(); this.hz = []; this.patches = []; this.rings = []; this.drags = [];
    this.X?.cleanup?.(this);
    this.pq?.cleanup(); this.agonyFx?.dispose(); this.agonyFx = null; this.terrain?.dispose(); this.terrain = null; this.look?.dispose(); this.look = null;
    for (const it of this.its) g.removeInteract(it); this.its = [];
    for (const o of this.offs) o?.(); this.offs = [];
    this.net?.dispose(); this.hud?.dispose();
    for (const id of ['dg-reward']) document.getElementById(id)?.remove();
    if (this.R) { if (g.world.realm === this.R) g.world.leaveRealm(); this.R.dispose(); }
    this.boss = null; this.mini = null; this.spawned.clear();
    if (this.life.state !== 'closed') { if (!['done', 'failed'].includes(this.life.state)) this.life.move('failed'); this.life.move('closed'); }
  }
}

// the reward into her satchel (the server's roll; its gear made from its seed, so a second try makes the same piece), then
// acknowledged; g.flags.dgApplied keeps which runs this page already applied (a crash between the two never pays twice)
export async function applyReward(g, server, inst, R, { acked = false } = {}) {
  const F = (g.flags ||= {}); F.dgApplied ||= {};
  const H = g.hero, rnd = seeded(R.gear?.seed || 1);
  const gear = R.gear ? dropItem(R.gear.lv, R.gear.grade || 0, rnd, { heroLvl: Math.max(H?.level || 1, R.gear.lv), free: true }) : null;
  if (!acked && !F.dgApplied[inst]) {
    F.dgApplied[inst] = Date.now();
    if (R.exp) g.giveExp?.(R.exp, g.player?.pos);
    if (R.drachma > 0) { // (shops.js coinIncome multiplies what give() pays online by 1.5: pay the roll's own number, no more)
      const n = Math.floor(R.drachma / ONLINE_COIN_MUL), got = coinIncome(n);
      if (n > 0) g.onLoot?.('drachma', n);
      if (R.drachma - got > 0) H?.addItem?.('drachma', R.drachma - got);
    }
    for (const [id, n] of R.items || []) if (n > 0) g.onLoot?.(id, n);
    if (gear) g.onLoot?.(gear, 1);
    g.autosave?.();
  }
  if (!acked) {
    try { await server.call('dungeon_ack', { p_inst: inst, p_gear: gear || 'none' }); } catch (e) { console.warn('[dungeons] ack', e?.code || e); }
  }
  // (old marks go after a week)
  for (const [k, v] of Object.entries(F.dgApplied)) if (Date.now() - v > 7 * 86400e3) delete F.dgApplied[k];
  return { gear };
}
