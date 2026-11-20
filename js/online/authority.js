// BETA ONLINE: one runner for every shared monster. Roy 28.10: "There must be no situation where one player sees something and
// another doesn't, for everything shared: bosses, mini bosses, monsters, atmosphere, weather, each other's HP, animations:
// everything core."
// Every monster with a name (e.netId) is the same monster on every page that has it. Exactly one page RUNS it (its owner): that
// page's game plays its mind as it always did (entities.js Enemy.update and the kind's own update), and sends what it does a
// few times a second on the zone channel (rt.sendZone 'ms'). Every other page shows a COPY: the same body, moved between the
// owner's states (drawn a moment behind, as the other players are, avatars.js) and posed from the same animation state (e.anim,
// sent whole), with the owner's hit points, its red warnings on the ground and its shots. A copy has no mind of its own.
//   * who runs it: the lowest character id among the pages that have it and are playing (in view, in the world). Nothing is
//     elected: a page that has a monster runs it until it hears a lower id sending it, and then follows that one. When its
//     runner goes (leaves, hides its tab: 'ma', drops the monster: 'mr', or just falls silent for AUTH.quiet) the next lowest
//     takes it over from the last state it heard (seed), so the fight goes on where it was.
//   * whom it fights: its runner's game turns it to the player it is after (focus): the one that struck it last, else the
//     nearest player within AUTH.focus. For another player, the runner's game sees a stand-in (proxy) in g.player's place for
//     the length of that monster's update: the same sight, chase, blows and special moves as always, read off that player's
//     figure. A blow, a breath or a slam that lands on the stand-in is sent to that player ('ms' h); their own game applies it
//     to their own hero (block, roll, guard and armour all theirs). Shots are sent as they are fired ('ms' ev) and fly on every
//     page; each page's shot can hit only its own hero, as each page judges hits on itself.
//   * blows on a copy: the striker's game shows the hit at once (its own numbers, flinch, flash) and sends what the blow took
//     ('ms' d: after the level rule on its side); the runner applies it as a blow from that player, and its next state carries
//     the hit points everyone shows. A killing blow is the striker's kill (its reward); a death the runner settles goes out
//     with the striker's name ('mk' by), so that player gets the kill. A boss's EXP goes to everyone who hurt it, its loot
//     once (Roy 28.10, MapleStory-style: "ONE loot set drops, made only by one page, the killer's, owned by the killer / the
//     killer's party for the owner window, then free for all"): the killer's page drops it (online/netloot.js shares it), every
//     other page that hurt it settles the death without its loot (e._lootless). A blow on a boss's copy never fells it on the
//     striker's page: its runner settles the death and names the killer, so two pages never both drop it.
//   * names: the wild spots (online/mobspots.js: spot, window, place), the roaming giants (gi:), the knights (kn:), the camp
//     guards (pc:), the caves' monsters and their keepers (cv: cave, window of the world clock, order). Monsters made on one page
//     only (a road ambush, a vista's guards, the night stalker, a brood or a split) get a name from that page and carry what
//     they are (sp: kind, level, elite, leader), so every page near makes the same one; the stalker stays with the player it
//     stalks (pinned: never taken over, gone with them).
// Bandwidth (Supabase Realtime: free tier 100 messages/s for the project, 256 KB a message; numbers in the report): a page sends
// at most one 'ms' every AUTH.gap s with every monster that is due in it (AUTH.batch at most), and only monsters within
// AUTH.near of another player: a busy one near another player 6 times a second, a busy one farther off 3, a still one once a
// second. A monster is ~130 bytes of JSON (positions to 5 cm, angles to .01, animation numbers to .01). Hits, shots and blows
// ride in the same message, out within AUTH.gapNow. With no other player near, nothing is sent at all.
// Measured (tests/online_authority.mjs, two pages at ~2 frames a second, ~60 monsters near both, one fighting): ~3 'ms' a
// second from the runner, ~70 monsters a second in them, ~9-10 KB/s of JSON (the stand-in server's wire, signed: ~14 KB/s).
// A page names what each monster is (sp) in one send of five, so a page that has not woken that spot makes it too (the union).
// The campaign never loads this file; online play installs it from online/layer.js. Offline (no connection) every monster is run
// by its own page exactly as before.
import * as THREE from '../three.module.min.js';
import { underLevelMul } from '../pacing.js';
import { ETYPES } from '../entities.js';
import { capReach } from '../projectiles.js';
import { worldSeconds } from './shared.js';
import { DENSITY } from './mobs.js';
import { vetHit, newBuckets } from './hitguard.js';
import { applyDot } from '../dotticks.js'; // dmg155: a runner's copy of a burn / poison from the net, in 4 ticks

export const AUTH = {
  near: 150,      // m: another player within this of a monster I run may have it too: it is sent
  close: 50,      // m: ...within this (and the monster busy): the fast rate
  hot: 1 / 6,     // s between states of a busy monster near another player
  warm: 1 / 3,    // s: a busy one farther off
  idle: 1,        // s: a still one (a beat: who runs it, where it stands)
  gap: .14,       // s: one state message at most this often
  gapNow: .05,    // s: hits, shots and blows go out this soon
  batch: 64 * DENSITY, // monsters in one message at most (a slow page, a few frames a second, still keeps up with a crowd; Roy r36: x the spots' DENSITY, online/mobs.js, ~17 KB a message at 2)
  quiet: 2.6,     // s without a word from its runner: the next page takes it over (or 3x the gap its states have been coming at, up to quietMax)
  quietMax: 8,    // s
  delay: [140, 1100], // ms: a copy is drawn this far behind its runner (1.3 x the gap between its states, within these)
  focus: 70,      // m: whom a monster may turn to (the nearest player within this)...
  keep: 95,       // m: ...and keep after while they stay within this
  spawnR: 130,    // m: a monster another page made is made here too within this of me
  dropR: 175,     // m: ...and taken away past this
  deadTtl: 600,   // s: a death is remembered this long (one that comes back under that name falls again at once); a cave's: its cycle
  cave: 900,      // s: a cave's monsters are drawn anew each cycle of the world clock this long (caverest.js CYCLE_S; Roy 28.10: 15 minutes)
  snap: 10,       // m: a copy this far off its runner's place jumps there instead of gliding
};
const SAFE = new Set(['idle', 'lurk', 'return', 'chase', 'patrol', 'spawn']); // states a monster taken over may stay in
const QUIET = new Set(['idle', 'lurk', 'patrol', 'spawn']);
const NEG = new Set(['windup', 'attackT', 'roll', 'drink', 'cheer']); // animation numbers whose "none" is -1
const RATE = ['attackT', 'featK', 'k', 'sink', 'land']; // animation numbers that run forward between two states
const DOWN = ['windup', 'stagger'];                     // ...and that run down (seconds left)
const q = (v, k = 20) => Math.round(v * k) / k;
const r2 = (v) => Math.round(v * 100) / 100;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const bossy = (e) => !!(e.boss || e.giant || e.T?.boss || e.T?.bossScale);
const ttlOf = (id) => (String(id).startsWith('cv:') ? Math.max(AUTH.deadTtl, AUTH.cave + 60) : AUTH.deadTtl) * 1000; // (a cave's dead stay down for its whole cycle)

// Roy r36 #5 ("still can't see the monsters other people are fighting"): a monster a page makes for its own player alone (the
// tutorial's boars, a quest's hunt, a job quest's foes; at the start village that is most of what new players fight) had no name,
// so no other page ever made it: they saw her strike at nothing. Every such one in the overworld is named now on the frame it
// appears (frame below), PINNED to her page (it runs there, gone with her) and PRIVATE (_netSp flag 8): the others see it and
// its fight, it never turns on them, their blows pass through it (hurt), and it is never counted as quarry of theirs (quests.js
// hunt). Not these: a manager's (giants, knights, the oaks: mgr), the kraken's arms, a story foe, a sea thing of the ferry, the
// animals; caves and other realms name their own (interiors.js).
const solo = (e) => !!e.T && typeof e.update === 'function' && !e.animal && !e.story && !e.mgr && !e.K && !e.tree && !e.giant && !e.boss && !e.T.boss;

export function installAuthority(g, rt, { avatars = null } = {}) {
  if (g.netAuth) return g.netAuth;
  const byNet = new Map();   // netId -> its monster on this page
  const dead = new Map();    // netId -> when it fell (performance.now ms)
  const proxies = new Map(); // character_id -> the stand-in another player is in a monster's update
  const out = { ev: [], d: [], h: [], k: new Map(), rel: [], rk: new Map() };
  const nonce = Math.random().toString(36).slice(2, 6);
  let ctr = 0, cur = null, firing = 0, lastSend = 0, lastKill = 0, away = false, frameN = 0, rem = null, remN = -1;
  const awayIds = new Set();
  const stats = { sent: 0, bytes: 0, entries: 0, recv: 0, hits: 0, dmg: 0, takeovers: 0, spawned: 0, drop: { peer: 0, rate: 0, range: 0, shape: 0 } };
  const hitBuckets = newBuckets();
  const me = () => rt.meId() || '';
  const on = () => rt.status === 'on' && !!rt.meId();
  const now = () => performance.now();
  const quietOf = (N) => Math.min(AUTH.quietMax * 1000, Math.max(AUTH.quiet * 1000, 3 * N.iv)); // (a runner whose states come slowly, a crowd on a slow page, is not given up on too soon; one that goes says so: 'mr', 'ma', its leave)
  const short = (id) => (id ? String(id).slice(0, 8) : '');
  const myLvl = () => g.hero?.level || 1;

  // ---------------------------------------------------------------- the other players near (once a frame)
  function remotes() {
    if (remN === frameN && rem) return rem;
    remN = frameN; rem = [];
    const zones = new Set(rt.zonesNear(g));
    for (const [id, p] of rt.players()) {
      if (!p.zone || !zones.has(p.zone) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      const a = avatars?.get?.(id), shown = a?.shown;
      rem.push({ id, p, x: shown ? a.x : p.x, z: shown ? a.z : p.z, y: shown ? a.y : (p.y ?? null), ry: shown ? a.ry : p.ry || 0, dead: p.anim === 'dead' || (Number.isFinite(p.hp) && p.maxHp > 0 && p.hp <= 0) });
    }
    return rem;
  }
  const remoteOf = (id) => remotes().find((r) => r.id === id) || null;
  const resolve = (s) => { if (!s) return null; if (short(me()) === s) return me(); for (const r of remotes()) if (short(r.id) === s) return r.id; return null; };

  // ---------------------------------------------------------------- the stand-in for another player
  function proxyOf(id) {
    const R = remoteOf(id); if (!R) return null;
    let P = proxies.get(id);
    if (!P) {
      P = { id, remote: true, pos: V3(0, 0, 0), facing: 0, radius: .4, inv: 0, block: false, atk: -1, roll: -1, skillT: -1, anim: {}, dead: false, hp: 1, maxHp: 1, last: null, lastT: 0 };
      P.knock = { set: (x, y, z) => { if (P.last && now() - P.lastT < 60) { P.last[6] = q(x, 10); P.last[7] = q(z, 10); } }, multiplyScalar() { return this; }, lengthSq: () => 0 };
      P.damage = (amount, from, o = {}) => hitRemote(P, amount, from, o);
      P.slowBy = (k, dur) => { if (P.last && now() - P.lastT < 60) { P.last[8] = r2(k); P.last[9] = r2(dur); } };
      P.snapGround = () => {}; P.moveBy = () => false; P.cancelAttack = () => {};
      proxies.set(id, P);
    }
    P.pos.set(R.x, R.y ?? g.world.ground(R.x, R.z), R.z); P.facing = R.ry; P.dead = R.dead;
    P.hp = R.p.hp ?? 1; P.maxHp = R.p.maxHp ?? 1; P.mounted = R.p.anim === 'ride' ? true : undefined;
    return P;
  }
  // a blow of the monster I am running lands on another player: it goes to them (their game applies it to their hero)
  function hitRemote(P, amount, from, o = {}) {
    const e = cur; if (P.dead || !e?._n || !(amount > 0)) return false;
    const base = amount / underLevelMul(e.level || 1, myLvl());
    const fl = (o.heavy ? 1 : 0) | (o.pierce ? 2 : 0) | (o.boss ? 4 : 0) | (o.ranged ? 8 : 0) | (o.tick ? 16 : 0);
    const h = [P.id, e._n.id, r2(base), q(from?.x ?? e.pos.x, 10), q(from?.z ?? e.pos.z, 10), fl, 0, 0, 0, 0, e.level || 1];
    out.h.push(h); P.last = h; P.lastT = now(); stats.hits++;
    return true;
  }
  // blows from the monsters other pages run, on my hero
  function takeHits(list, from) {
    const P = g.player, H = g.hero, mine = me();
    for (const h of list) {
      if (!Array.isArray(h) || h[0] !== mine || typeof h[1] !== 'string' || !(+h[2] > 0)) continue;
      const e = byNet.get(h[1]); if (e?._n?.own && on()) continue; // (mine to run: a blow sent before it came to me)
      if (!P || P.dead || !H) continue;
      // (F-03-01: only a peer I know in my zones, near, within the rate and the size a blow can have; else dropped, counted)
      const R = typeof from === 'string' ? remoteOf(from) : null;
      const v = vetHit({ h, id: from, now: now(), buckets: hitBuckets, sender: R ? { x: R.p.x, z: R.p.z, level: R.p.level } : null,
        me: { x: P.pos.x, z: P.pos.z, level: H.level || 1 }, mon: e ? { x: e.pos.x, z: e.pos.z, level: e.level || 1 } : null });
      if (!v.ok) { stats.drop[v.why]++; continue; }
      const lv = v.lv, fl = h[5] | 0, o = { heavy: !!(fl & 1), pierce: !!(fl & 2), boss: !!(fl & 4), ranged: !!(fl & 8), tick: !!(fl & 16), net: from };
      let amt = v.base * underLevelMul(lv, H.level || 1);
      if (o.pierce && o.boss) amt = Math.max(amt, (H.maxHp + 40) / Math.max(.05, 1 - (H.stats?.guard || 0))); // (the knights' red: meant to kill, knights.js lethal)
      const at = V3(+h[3] || P.pos.x, P.pos.y, +h[4] || P.pos.z);
      let r;
      if (o.pierce && o.boss) { const bl = P.block; P.block = false; try { r = P.damage(amt, at, o); } finally { P.block = bl; } }
      else r = P.damage(amt, at, o);
      if (r === true && (h[6] || h[7])) P.knock?.set(v.knockX, 0, v.knockZ);
      if (r === true && +h[8] > 0) P.slowBy?.(v.slowK, v.slowT);
    }
  }

  // ---------------------------------------------------------------- a named monster joins
  function register(e) {
    const id = e.netId; if (!id || e._n) return;
    const old = byNet.get(id); if (old && old !== e && !old.dead) { /* the same name twice on this page: the newer one */ }
    const N = e._n = { id, own: true, owner: null, recv: 0, buf: [], next: 0, tl: new Map(), ptl: new Map(), tid: 0, focus: null, pred: 0, hurtByMe: 0, sp: e._netSp || null, pin: e.netPin || null, priv: !!e.netPriv, iv: 300, at: now() };
    byNet.set(id, e);
    const U = e.update, D = e.damage, AD = e.addDot, SB = e.slowBy, PT = e.petrify, DIE = e.die, DSP = e.dispose;
    N.orig = { U, D, AD, SB, PT, DIE, DSP };
    e.update = (dt) => step(e, dt);
    e.damage = (amount, from, o) => hurt(e, amount, from, o);
    e.addDot = (kind, dps, dur, stacks = 1) => { if (!copy(e)) return AD.call(e, kind, dps, dur, stacks); if (N.priv) return; const G = g.mdb?.levelGate?.(e); if (G && (G.miss || G.mul <= 0)) return AD.call(e, kind, dps, dur, stacks); N.hurtByMe = now(); out.d.push([id, 0, 64, kind, r2(dps * (G?.mul ?? 1)), r2(dur), stacks | 0]); };
    e.slowBy = (k, dur, ...rest) => { if (copy(e) && N.priv) return; SB.call(e, k, dur, ...rest); if (copy(e)) out.d.push([id, 0, 128, r2(k), r2(dur)]); };
    e.petrify = (dur) => { if (copy(e) && N.priv) return; PT.call(e, dur); if (copy(e)) out.d.push([id, 0, 256, r2(dur)]); };
    e.die = () => died(e);
    e.dispose = () => disposed(e);
    const dt = dead.get(id);
    if (dt != null && now() - dt < ttlOf(id)) quietKill(e); // (a name that fell here a moment ago: it stays down)
  }
  const copy = (e) => on() && e._n && !e._n.own;
  // its name, when a page made it alone (an ambush, a vista's guards, the stalker, a brood): every page near makes the same one
  function spawned(e, o = {}) {
    if (!e || e.netId) return e;
    e.netId = 'n:' + short(me() || 'x') + nonce + ':' + (++ctr);
    if (o.priv) { e.netPriv = true; o.pin = true; }
    e._netSp = [e.type, e.level | 0, (e.elite ? 1 : 0) | (e.leader ? 2 : 0) | (e.wild ? 4 : 0) | (e.netPriv ? 8 : 0), Math.round(e.aggro - (e.T?.aggro || 13)) || 0];
    if (o.pin) e.netPin = me() || 'me';
    register(e);
    return e;
  }

  // ---------------------------------------------------------------- one frame of a named monster
  function decide(e) {
    const N = e._n, t = now();
    if (!on()) return true;
    if (N.pin) return N.pin === me() || N.pin === 'me';
    const heard = N.owner && t - N.recv < quietOf(N) && !awayIds.has(N.owner);
    if (away) return !heard; // (my tab is hidden: whoever sends it runs it)
    return !(heard && N.owner < me());
  }
  function step(e, dt) {
    const N = e._n; if (e.dead) return;
    const own = decide(e);
    if (own !== N.own) { if (own) seed(e); else yieldIt(e); N.own = own; }
    if (!own) return puppet(e, dt);
    if (!on()) return N.orig.U.call(e, dt);
    const F = focusOf(e), P = F && F !== me() ? proxyOf(F) : null;
    const n0 = g.enemies.length, S = P ? { player: g.player, hid: g.playerHidden, veil: g.playerVeiled, town: g.inTown, shake: g.shake, hitstop: g.hitstop, flash: g.flash } : null;
    cur = e;
    if (S) {
      const mp = S.player?.pos, near = mp ? Math.max(0, 1 - Math.hypot(mp.x - e.pos.x, mp.z - e.pos.z) / 35) : 0;
      g.player = P; g.playerHidden = null; g.playerVeiled = false; g.inTown = g.townAt?.(P.pos.x, P.pos.z, 0) || null;
      g.shake = (s) => S.shake(s * near); g.hitstop = () => {}; g.flash = near > .5 ? S.flash : () => {};
    }
    try { N.orig.U.call(e, dt); } finally {
      cur = null;
      if (S) { g.player = S.player; g.playerHidden = S.hid; g.playerVeiled = S.veil; g.inTown = S.town; g.shake = S.shake; g.hitstop = S.hitstop; g.flash = S.flash; }
    }
    for (let i = n0; i < g.enemies.length; i++) { const x = g.enemies[i]; if (x && !x.netId && !x.dead) spawned(x); } // (its brood, a split: named, and made on every page near)
  }
  // whom it is after: the one it was after while they stay near, else the nearest player within AUTH.focus (null: my own hero)
  function focusOf(e) {
    const N = e._n, P = g.player, mine = me();
    if (N.priv) return null; // (one of her own, the others only watching it: it fights her alone)
    const dm = P && !P.dead ? Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) : Infinity;
    const R = remotes();
    if (N.focus === mine && dm < AUTH.keep) return null;
    if (N.focus && N.focus !== mine) { const r = R.find((x) => x.id === N.focus); if (r && !r.dead && Math.hypot(r.x - e.pos.x, r.z - e.pos.z) < AUTH.keep) return r.id; }
    let best = dm < AUTH.focus ? mine : null, bd = dm;
    for (const r of R) { if (r.dead) continue; const d = Math.hypot(r.x - e.pos.x, r.z - e.pos.z); if (d < AUTH.focus && d < bd) { bd = d; best = r.id; } }
    N.focus = best;
    return best === mine ? null : best;
  }
  // I take it over: from where its last runner left it
  function seed(e) {
    const N = e._n, L = N.buf[N.buf.length - 1]; stats.takeovers++;
    for (const T of N.ptl.values()) T.kill(); N.ptl.clear(); e.cancelAct?.(); // (a copy's own drawn warnings: its mind lays its own now)
    e.rig.root.visible = !e.hidden;
    if (!L || now() - L.at > 15000) return;
    e.pos.x = L.x; e.pos.z = L.z; e.pos.y = Number.isFinite(L.y) ? L.y : e.flying ? e.groundY() : g.world.ground(L.x, L.z);
    e.facing = L.f; if (L.mh > 0) e.maxHp = L.mh; if (Number.isFinite(L.h)) e.hp = Math.min(e.maxHp, Math.max(1, L.h));
    if (!SAFE.has(L.s)) { e.state = 'chase'; e.cd = Math.max(e.cd || 0, .4); } else if (L.s !== 'spawn') e.state = L.s;
    e.hop = 0; e.vy = 0; if (e.hidden && !L.hd) { e.hidden = false; e.rig.root.visible = true; }
    if (L.s !== 'spawn') e.rig.root.scale.setScalar(e.baseScale);
    N.focus = resolve(L.tg); e.markSafe?.();
    if (now() - N.hurtByMe < 5000 && (QUIET.has(e.state) || e.state === 'return')) { e.state = 'chase'; N.focus = me(); } // (I struck it a moment ago, and its runner went before my blow reached it: it comes for me)
    if (typeof e.engage === 'function') { if (L.en && !e.engaged) e.engage(); else if (!L.en && e.engaged) { if (e.disengage) e.disengage(); else e.calm?.(); } }
  }
  // another page runs it now: what my game had under way of its moves goes
  function yieldIt(e) {
    const N = e._n;
    if (e.feat) e.endFeat?.(); if (e.mabS) g.mdb?.abilityEnd?.(e, true);
    e.cancelAct?.(); e.clearTele?.(); e.qTele?.kill?.(); e.qTele = null;
    for (const r of e.rain || []) r.tele?.kill(); if (e.rain) e.rain = null;
    for (const R of N.tl.values()) R.T.kill?.(); N.tl.clear();
  }

  // ---------------------------------------------------------------- the copy
  function sample(N, T) {
    const b = N.buf; if (!b.length) return null;
    if (T <= b[0].t) return { s: b[0], k: 0, n: b[0], p: null };
    for (let i = b.length - 1; i > 0; i--) { const s0 = b[i - 1], s1 = b[i]; if (T >= s0.t && T <= s1.t) return { s: s0, n: s1, k: s1.t > s0.t ? (T - s0.t) / (s1.t - s0.t) : 1, p: i > 1 ? b[i - 2] : null }; }
    const L = b[b.length - 1]; return { s: L, n: L, k: 0, p: b.length > 1 ? b[b.length - 2] : null, over: T - L.t };
  }
  function puppet(e, dt) {
    const N = e._n, T = rt.serverNow() - Math.max(AUTH.delay[0], Math.min(AUTH.delay[1], N.iv * 1.3));
    const S = sample(N, T); if (!S) { e.finish(dt); return; }
    const s = S.s, n = S.n, k = S.k;
    let x = s.x + (n.x - s.x) * k, z = s.z + (n.z - s.z) * k;
    if (S.over > 0 && S.p && s.t > S.p.t && s.a?.moving) { const u = Math.min(1.2, Math.min(300, S.over) / (s.t - S.p.t)); x += (s.x - S.p.x) * u; z += (s.z - S.p.z) * u; } // (a moment on the way it was going)
    if (Math.hypot(x - e.pos.x, z - e.pos.z) > AUTH.snap || !N.shown) { e.pos.x = x; e.pos.z = z; N.shown = true; }
    else { const f = 1 - Math.exp(-dt * 16); e.pos.x += (x - e.pos.x) * f; e.pos.z += (z - e.pos.z) * f; }
    const y = Number.isFinite(s.y) && Number.isFinite(n.y) ? s.y + (n.y - s.y) * k : e.flying ? e.groundY() : g.world.ground(e.pos.x, e.pos.z);
    e.pos.y += (y - e.pos.y) * Math.min(1, dt * 14);
    e.facing = s.f + wrap(n.f - s.f) * k;
    e.state = s.s; e.hop = s.jp || 0;
    // its animation as its runner's game had it, the moves that run (a swing, a wind-up) carried on between two states
    const A = e.anim, el = (T - s.t) / 1000;
    for (const key of N.ak || []) if (!(key in (s.a || {}))) { const v = A[key]; A[key] = typeof v === 'number' ? (NEG.has(key) ? -1 : 0) : typeof v === 'string' ? null : false; }
    N.ak = Object.keys(s.a || {});
    for (const key of N.ak) { const v = s.a[key]; A[key] = v === 1 && typeof A[key] === 'boolean' ? true : v; }
    if (el > 0) {
      for (const key of DOWN) if (typeof A[key] === 'number' && A[key] > 0) A[key] = Math.max(0, A[key] - el);
      const P = S.n !== s ? null : S.p;
      for (const key of RATE) { const v1 = s.a?.[key], v0 = P?.a?.[key]; if (typeof v1 === 'number' && v1 >= 0 && typeof v0 === 'number' && v0 >= 0 && v1 > v0 && P.s === s.s) A[key] = Math.min(1, v1 + (v1 - v0) / Math.max(1, s.t - P.t) * 1000 * el); }
    }
    A.mode = s.s; A.flinch = Math.max(A.flinch || 0, e.flinch || 0);
    if (s.hd) { e.hidden = true; e.rig.root.visible = false; } else if (e.hidden || !e.rig.root.visible) { e.hidden = false; e.rig.root.visible = true; }
    e.rig.root.scale.setScalar((e.baseScale || 1) * (s.sc || 1));
    // its hit points: the runner's (a blow of mine shows at once, and is not undone by a state sent before it arrived)
    if (n.mh > 0) e.maxHp = n.mh;
    if (Number.isFinite(n.h)) e.hp = now() < N.pred ? Math.min(e.hp, n.h) : n.h;
    e.onNetHp?.();
    // a boss's own bar, and its fight: shown while its runner's is (and I am near enough for it to matter)
    if (typeof e.engage === 'function') {
      const mp = g.player?.pos, d = mp ? Math.hypot(mp.x - e.pos.x, mp.z - e.pos.z) : 999;
      if (s.en && !e.engaged && (d < Math.max(70, e.aggro || 0) || String(g.world?.realm?.id || '').startsWith('interior:'))) e.engage?.(); // (in a cave: everyone in it sees the fight)
      else if (!s.en && e.engaged) { if (e.disengage) e.disengage(); else e.calm?.(); }
    }
    teles(e, s.tl);
    if (e.flashT > 0) { e.flashT -= dt; if (e.flashT <= 0) e.restoreMats(); }
    if (e.petT > 0) { e.petT -= dt; if (e.petT <= 0) e.restoreMats(); }
    e.flinch = Math.max(0, (e.flinch || 0) - dt * 1.4); e.hitT = Math.max(0, (e.hitT || 0) - dt);
    e.netPuppet?.(dt);
    e.finish(dt);
  }
  // its red warnings on the ground, as its runner's game laid them
  function teles(e, list) {
    const N = e._n, seen = new Set(), P = g.proj; if (!P) return;
    for (const r of Array.isArray(list) ? list : []) {
      const [id, kind, x, z, a, p1, p2, kk, ex] = r; seen.add(id);
      let T = N.ptl.get(id);
      if (!T) {
        const look = typeof ex?.[2] === 'string' ? { look: ex[2] } : undefined; // (telegraph, Roy 20.11: the look its runner gave it)
        if (kind === 'c') T = P.circle(x, z, p1, look);
        else if (kind === 'o') T = P.cone(x, z, a, p1, p2, look);
        else if (kind === 'l') T = P.lane(x, z, a, p1, p2, { end: ex?.[0] ? 'cap' : 'fade', fan: Array.isArray(ex?.[1]) ? ex[1].slice(0, 8) : null, look: look?.look });
        else if (kind === 'g' && P.deco && Array.isArray(ex)) T = P.deco(unpackDeco(x, z, a, ex)); // telegraph: one of the new shapes (an older page skips it)
        if (!T) continue; N.ptl.set(id, T);
      }
      if (kind !== 'c') T.move?.(x, z, a);
      if (kind === 'g') T.sync?.(ex); // (a dial's hand, a sight's lock: its shape numbers as they are now)
      T.set(kk);
    }
    for (const [id, T] of N.ptl) if (!seen.has(id)) { T.kill(); N.ptl.delete(id); }
  }

  // ---------------------------------------------------------------- blows on it
  function hurt(e, amount, from, o = {}) {
    const N = e._n; if (typeof o === 'boolean') o = { heavy: o };
    if (N.priv && copy(e)) return false; // (another player's own: a quest's quarry, a tutorial boar: shown here, not hers to strike)
    N.hurtByMe = now(); if (!N.focus || N.focus !== me()) N.focus = me();
    if (!copy(e)) return N.orig.D.call(e, amount, from, o);
    if (e.dead) return false;
    let raw = amount;
    if (!o.noLevel && g.mdb?.levelGate) { const G = g.mdb.levelGate(e); if (!G.miss) raw = amount * G.mul; }
    if (bossy(e)) N.hold = true; // (a boss's copy: its runner settles the death, and names me if mine was the blow)
    let r; try { r = N.orig.D.call(e, amount, from, o); } finally { N.hold = false; } // (here at once: my numbers, its flinch; its runner settles it)
    if (r !== 'miss' && raw > 0) {
      const fl = (o.heavy ? 1 : 0) | (o.crit ? 2 : 0) | (o.magic ? 4 : 0) | (o.shade ? 16 : 0) | (o.skill ? 32 : 0) | (o.dot ? 8 : 0);
      const D = [N.id, Math.round(raw * 10) / 10, fl, q(from?.x ?? g.player?.pos.x ?? e.pos.x, 10), q(from?.z ?? g.player?.pos.z ?? e.pos.z, 10), r2(o.knock ?? 1), r2(o.stun || 0), r2(o.stagger || 0)];
      if (o.hitEv != null) { const hs = 'h' + o.hitEv + ':' + (o.fam || ''); if (o.col) D.push(o.col.k | 0, o.col.i | 0, o.col.n | 0, hs); else D.push(hs); } // combat93 (spec 12: "unique hit-event ids: no double damage on retries"): the blow's event id (an older page ignores it)
      else if (o.col) D.push(o.col.k | 0, o.col.i | 0, o.col.n | 0); // Roy 07.11: a skill's line (main.js hitLines): its blow, its place, its count, so the runner stacks them too (an older page reads the first 8)
      out.d.push(D);
      N.pred = now() + 900; stats.dmg++;
    }
    return r;
  }
  // another player's blow on a monster I run: as a blow from them (its guard, its shell, its stagger: all of it here)
  const seenHit = new Map(); // combat93: (attacker | monster | hit event) -> when, the last 10 s
  function takeDamage(list, from) {
    for (const d of list) {
      if (!Array.isArray(d) || typeof d[0] !== 'string') continue;
      const e = byNet.get(d[0]); if (!e || e.dead || !e._n?.own || e._n.priv) continue;
      const N = e._n, fl = d[2] | 0;
      if (fl & 64) { addDotNet(e, String(d[3]), Math.min(+d[4] || 0, e.maxHp), Math.min(+d[5] || 0, 30), Math.max(1, Math.min(9, d[6] | 0))); N.focus ||= from; continue; }
      if (fl & 128) { N.orig.SB.call(e, Math.min(.9, +d[3] || 0), Math.min(20, +d[4] || 0)); continue; }
      if (fl & 256) { N.orig.PT.call(e, Math.min(20, +d[3] || 0)); continue; }
      const amt = Math.min(+d[1] || 0, e.maxHp * 1.5); if (!(amt > 0)) continue;
      { const hid = typeof d[8] === 'string' ? d[8] : typeof d[11] === 'string' ? d[11] : null; // combat93: one event of theirs lands once here, whatever repeats it
        if (hid) { const k = from + '|' + d[0] + '|' + hid, t = now(); if (seenHit.has(k)) { stats.dupHits = (stats.dupHits || 0) + 1; continue; } seenHit.set(k, t); if (seenHit.size > 512) for (const [k2, t2] of seenHit) { if (t - t2 > 10000) seenHit.delete(k2); else break; } } }
      if (!N.focus || QUIET.has(e.state) || e.state === 'return' || Math.random() < .35) N.focus = from; // (it turns on whoever struck it, now and then on a new one)
      if (e.remoteHit && !e.T?.mimic) { e._netBy = from; try { e.remoteHit(amt, -1); } finally { e._netBy = null; } continue; } // (a boss cave's keeper: its shared bar, online/bosscaves.js)
      e._netBy = from;
      const ln = d.length > 10 && Number.isFinite(+d[8]) ? { k: from + ':' + (d[8] | 0), i: Math.max(0, Math.min(30, d[9] | 0)), n: Math.max(1, Math.min(30, d[10] | 0)) } : null; // (Roy 07.11: a line of their skill's blow: one column here too; a later line never shoves or staggers again)
      const hs = typeof d[8] === 'string' ? d[8] : typeof d[11] === 'string' ? d[11] : '', fam = hs.slice(hs.indexOf(':') + 1) || null; // combat93: their blow's weapon family (js/impact.js)
      try { N.orig.D.call(e, amt, V3(+d[3] || e.pos.x, e.pos.y, +d[4] || e.pos.z), { fam: hs && /^[a-z0-9]{1,12}$/.test(fam || '') ? fam : null, noLevel: true, heavy: !!(fl & 1), crit: !!(fl & 2), magic: !!(fl & 4), shade: !!(fl & 16), skill: !!(fl & 32), knock: +d[5], stun: +d[6] || 0, stagger: +d[7] || 0, net: from, ...(ln ? { col: ln, mline: ln.i > 0, tick2: ln.i > 0 } : null) }); }
      finally { e._netBy = null; }
    }
  }
  function addDotNet(e, kind, dps, dur, stacks) {
    if (!(dps > 0) || !(dur > 0) || (kind !== 'burn' && kind !== 'poison')) return;
    if (e.touchR && (e.state === 'idle' || e.state === 'return' || e.state === 'lurk')) { e.state = 'chase'; if (e.ai) g.mdb?.ai?.alerted?.(e); }
    applyDot(e, kind, dps, dur, stacks); // dmg155 (Roy 13.11): as Enemy.addDot, in 4 ticks (dotticks.js)
  }

  // ---------------------------------------------------------------- deaths
  function died(e) {
    const N = e._n; if (e.dead) return;
    if (N.hold) { e.hp = Math.max(1, e.hp); return; } // (my blow on a boss's copy: not here, its runner's word fells it)
    const by = e._netBy; // (a blow from another player, settled here)
    if (by && on()) { const mineToo = bossy(e) && now() - N.hurtByMe < 120000; e._remoteKill = true; if (!mineToo) e._rewarded = true; else e._lootless = true; e._netQuiet = true; queueKill(N.id, by); } // (mine too: its EXP, not its loot: the killer drops it)
    const n0 = g.enemies.length;
    N.orig.DIE.call(e);
    dead.set(N.id, now()); g.spawner?.spots?.dead?.set?.(N.id, g.spawner.spots.gen());
    for (const T of N.ptl.values()) T.kill(); N.ptl.clear();
    if (on() && !e._remoteKill && !e._netQuiet) queueKill(N.id, me());
    for (let i = n0; i < g.enemies.length; i++) { const x = g.enemies[i]; if (x && !x.netId && !x.dead) spawned(x); } // (what splits off it, here: named)
  }
  function queueKill(id, by) { let s = out.k.get(by); if (!s) out.k.set(by, (s = new Set())); s.add(id); }
  function quietKill(e) { if (e.dead) return; e._remoteKill = true; e._rewarded = true; e.boomed = true; e._netQuiet = true; e.hp = Math.min(e.hp, 0); try { e.die(); } catch { e.dispose?.(); } } // (hp 0: a kill, not a monster cleared away: interiors.js counts the cave's kills by it)
  // a death from another page ('mk' {k: names, by}); the legacy message (no `by`) is a quiet death for everyone
  function onKill(p, from) {
    const ids = Array.isArray(p?.k) ? p.k.filter((x) => typeof x === 'string' && x.length < 80).slice(0, 48) : [];
    if (!ids.length) return;
    const by = typeof p.by === 'string' ? p.by : null, quiet = [];
    for (const id of ids) {
      dead.set(id, now());
      const e = byNet.get(id) || g.enemies.find((x) => x.netId === id);
      if (!e || e.dead) { quiet.push(id); continue; }
      const mineToo = e._n && bossy(e) && now() - e._n.hurtByMe < 120000;
      if ((by && by === me()) || mineToo) { e._netQuiet = true; e.boomed = by !== me(); if (by !== me()) e._lootless = true; e.hp = Math.min(e.hp, 0); try { e.die(); } catch { e.dispose?.(); } } // (mine: the kill, its reward; a boss I hurt that another felled: its EXP, the killer drops its loot)
      else quiet.push(id);
    }
    if (quiet.length) { const S = g.spawner?.spots; if (S?.remoteKill) S.remoteKill(quiet); else for (const id of quiet) { const e = byNet.get(id); if (e) quietKill(e); } }
    for (const id of quiet) { const e = byNet.get(id); if (e && !e.dead) quietKill(e); }
    void from;
  }
  function disposed(e) {
    const N = e._n;
    if (!e.dead && N.own && on() && !N.pin) out.rel.push(N.id); // (dropped here, not killed: another page takes it on at once)
    if (!e.dead && N.own && on() && N.pin) queueKill(N.id, ''); // (a pinned one gone: gone for everyone)
    for (const T of N.ptl.values()) T.kill(); N.ptl.clear();
    N.orig.DSP.call(e);
  }

  // ---------------------------------------------------------------- from the other pages
  function onMs(p, from) {
    if (!p || typeof from !== 'string' || from === me()) return;
    stats.recv++;
    const t = Number.isFinite(p.t) ? p.t : rt.serverNow();
    if (Array.isArray(p.m)) for (const o of p.m.slice(0, Math.max(80, AUTH.batch + 16))) recvEntry(o, from, t);
    if (Array.isArray(p.ev)) for (const v of p.ev.slice(0, 40)) recvEvent(v, from);
    if (Array.isArray(p.d)) takeDamage(p.d.slice(0, 80), from);
    if (Array.isArray(p.h)) takeHits(p.h.slice(0, 40), from);
  }
  function recvEntry(o, from, t) {
    if (!o || typeof o.i !== 'string' || o.i.length > 80 || !Number.isFinite(o.x) || !Number.isFinite(o.z)) return;
    if (dead.has(o.i) && now() - dead.get(o.i) < ttlOf(o.i)) { const w = out.rk.get(o.i) || 0; if (now() - w > 4000) { out.rk.set(o.i, now()); queueKill(o.i, ''); } return; } // (they still run one that fell here: it falls there too)
    let e = byNet.get(o.i); if (e && e.dead) { byNet.delete(o.i); e = null; }
    if (!e) { e = spawnFrom(o, from); if (!e) return; }
    if (o.ty && e.type !== o.ty) return; // (two different monsters under one name: each page keeps its own)
    const N = e._n, tn = now(), stale = !N.owner || tn - N.recv > quietOf(N) || awayIds.has(N.owner);
    if (N.pin) { if (N.pin !== from) return; }
    else if (N.own && on() && !away && from > me()) { N.next = 0; return; } // (I run it, and come first: they will follow mine)
    else if (!stale && from !== N.owner && from > N.owner) return;
    N.owner = from; N.recv = tn;
    const L = N.buf[N.buf.length - 1];
    if (L && t <= L.t) return;
    if (L) N.iv = N.iv * .7 + Math.min(2000, t - L.t) * .3;
    N.buf.push({ ...o, t, at: tn });
    if (N.buf.length > 10) N.buf.shift();
  }
  // a monster another page made alone (it says what it is): made here too, near me
  function spawnFrom(o, from) {
    if (!Array.isArray(o.sp) || !g.player || away) return null;
    const [ty, lv, fl, ab] = o.sp; if (typeof ty !== 'string' || !ETYPES[ty]) return null;
    if (Math.hypot(o.x - g.player.pos.x, o.z - g.player.pos.z) > AUTH.spawnR) return null;
    let e = null;
    try { e = g.spawnEnemy(ty, o.x, o.z, { level: Math.max(1, Math.min(999, lv | 0)), elite: !!(fl & 1), leader: !!(fl & 2), aggroBonus: Math.max(0, Math.min(99, ab | 0)), spawnFx: false }); } catch (err) { console.warn('[online] monster', ty, err); return null; }
    if (!e) return null;
    e.netId = o.i; e._netSpawned = true; e._netSp = o.sp; if (fl & 4) e.wild = true; if (o.pn) e.netPin = from;
    if (fl & 8) { e.netPriv = true; e.noAim = true; } // (another player's own: shown, never aimed at, never struck: hurt)
    if (Number.isFinite(o.f)) e.facing = o.f;
    register(e); e._n.owner = from; e._n.recv = now(); e._n.own = false; stats.spawned++;
    return e;
  }
  // a shot one of their monsters fired: it flies here too (and can hit only my hero, as theirs can only hit theirs)
  function recvEvent(v, from) {
    if (!Array.isArray(v) || v[0] !== 'f' || !g.proj || !g.player) return;
    const [, id, kind, fx, fy, fz, tx, tz, base, spread, fm, heavy, lv, rch] = v;
    if (typeof kind !== 'string' || ![fx, fy, fz, tx, tz, base].every(Number.isFinite)) return;
    if (Math.hypot(fx - g.player.pos.x, fz - g.player.pos.z) > 90) return;
    const e = byNet.get(id); if (e?._n?.own && on()) return;
    const from3 = V3(fx, fy, fz);
    // round 43: how far it flies (projectiles.js capReach): as the shooter's page said; from an older page, its kind's own range
    const Rg = e?.T?.ranged, reach = +rch > 0 ? Math.min(+rch, 200) : Rg?.kind === kind ? capReach(Rg.max, kind) : 0;
    try { g.proj.fire(kind, from3, { x: tx, z: tz }, Math.min(base, 1e7) * underLevelMul(+lv || e?.level || 1, myLvl()), { spread: +spread || 0, flightMul: +fm || 1, heavy: !!heavy, src: V3(fx, 0, fz), reach }); } catch { /* an unknown shot */ }
    void from;
  }
  // the shots and red warnings of the monster I am running (g.proj, wrapped once)
  function wrapProj() {
    const P = g.proj; if (!P || P._net) return; P._net = true;
    const C = P.circle.bind(P), O = P.cone.bind(P), La = P.lane.bind(P), F = P.fire.bind(P);
    P.circle = (...a) => track(C(...a), 'c', a);
    P.cone = (...a) => track(O(...a), 'o', a);
    P.lane = (...a) => track(La(...a), 'l', a);
    if (P.deco) { const D = P.deco.bind(P); P.deco = (o) => track(D(o), 'g', [o.x, o.z, o.a || 0, 0, 0, o]); } // telegraph (Roy 20.11): the new shapes
    P.fire = (kind, from, to, dmg, o = {}) => {
      firing++;
      try {
        const r = F(kind, from, to, dmg, o), e = cur;
        if (e?._n && on() && from && to) out.ev.push(['f', e._n.id, kind, q(from.x), q(from.y), q(from.z), q(to.x), q(to.z), r2(dmg / underLevelMul(e.level || 1, myLvl())), r2(o.spread || 0), r2(o.flightMul || 1), o.heavy ? 1 : 0, e.level || 1, o.reach > 0 && Number.isFinite(o.reach) ? r2(o.reach) : 0]);
        return r;
      } finally { firing--; }
    };
  }
  function track(T, kind, a) {
    const e = cur; if (!e?._n || firing || !T || !on()) return T;
    const N = e._n, id = ++N.tid;
    const look = kind === 'c' ? a[3]?.look : kind === 'o' ? a[5]?.look : kind === 'l' ? a[5]?.look : null; // (telegraph: a look rides as ex[2])
    const R = { id, kind, x: a[0], z: a[1], a: kind === 'c' ? 0 : a[2], p1: kind === 'c' ? a[2] : a[3], p2: kind === 'c' ? 0 : a[4], ex: kind === 'l' ? [a[5]?.end === 'cap' ? 1 : 0, a[5]?.fan || null] : null, k: 0, T };
    if (look) R.ex = kind === 'l' ? [R.ex[0], R.ex[1], look] : [0, null, look];
    if (kind === 'g') R.ex = packDeco(a[5], T);
    N.tl.set(id, R);
    return { get alive() { return T.alive !== false; }, get x() { return T.x; }, get z() { return T.z; }, get a() { return T.a; }, get s() { return T.s; }, get P() { return T.P; }, get Q() { return T.Q; }, // (telegraph: a pattern's hit test reads the decal's own shape and place, species/patterns.js inT)
      set: (k) => { R.k = k; T.set(k); }, move: (x, z, an) => { R.x = x; R.z = z; R.a = an; T.move?.(x, z, an); }, kill: () => { N.tl.delete(id); T.kill(); },
      param: (i, v) => { T.param?.(i, v); if (R.ex && kind === 'g') R.ex[4 + i] = r2(v); }, strike: () => { R.k = 2; T.strike?.(); }, sync: () => {} };
  }

  // telegraph (Roy 20.11): a decal of the new shapes on the wire: [shape, pattern, fill, appear, P0..P3, Q0..Q3, alpha]
  function packDeco(o, T) {
    const P = T?.P || o?.P || [], Q = T?.Q || o?.Q || [], N = (v) => (typeof v === 'number' ? v : v ?? 0);
    return [N(T?.s ?? o?.shape), o?.pat ?? 0, o?.fill ?? 0, o?.appear ?? 1, ...[0, 1, 2, 3].map((i) => r2(+P[i] || 0)), ...[0, 1, 2, 3].map((i) => r2(+Q[i] || 0)), r2(o?.alpha ?? 1)];
  }
  function unpackDeco(x, z, a, ex) {
    const n = (v) => (Number.isFinite(+v) ? +v : 0), w = (v) => (typeof v === 'string' && v.length < 16 ? v : n(v));
    return { shape: n(ex[0]), pat: w(ex[1]), fill: w(ex[2]), appear: w(ex[3]), x, z, a, P: [n(ex[4]), n(ex[5]), n(ex[6]), n(ex[7])], Q: [n(ex[8]), n(ex[9]), n(ex[10]), n(ex[11])], alpha: Math.max(0, Math.min(1, n(ex[12] ?? 1))) };
  }
  // ---------------------------------------------------------------- what I send
  function packAnim(A) {
    const o = {};
    for (const key in A) {
      if (key === 'mode') continue;
      const v = A[key];
      if (typeof v === 'number') { if (Number.isFinite(v) && v !== (NEG.has(key) ? -1 : 0)) o[key] = r2(v); } // (its "none" left out)
      else if (v === true) o[key] = 1;
      else if (typeof v === 'string' && v.length < 24) o[key] = v;
    }
    return o;
  }
  function entry(e) {
    const N = e._n, o = { i: N.id, x: q(e.pos.x), z: q(e.pos.z), f: r2(e.facing || 0), h: Math.max(0, Math.round(e.hp)), mh: Math.round(e.maxHp), s: e.state, a: packAnim(e.anim), ty: e.type };
    const gy = g.world.ground(e.pos.x, e.pos.z); if (e.flying || Math.abs(e.pos.y - gy) > .4) o.y = q(e.pos.y);
    if (e.hop) o.jp = r2(e.hop);
    if (e.hidden || !e.rig.root.visible) o.hd = 1;
    const sc = e.rig.root.scale.x / (e.baseScale || 1); if (Math.abs(sc - 1) > .02) o.sc = r2(sc);
    if (e.engaged) o.en = 1;
    const fc = N.focus || (g.player && !g.player.dead && Math.hypot(g.player.pos.x - e.pos.x, g.player.pos.z - e.pos.z) < AUTH.focus ? me() : null); if (fc) o.tg = short(fc);
    const tl = [];
    for (const R of N.tl.values()) { if (g.proj && !g.proj.teles.has(R.T)) { N.tl.delete(R.id); continue; } tl.push([R.id, R.kind, q(R.x), q(R.z), r2(R.a), r2(R.p1), r2(R.p2), r2(R.k), R.ex]); }
    if (tl.length) o.tl = tl;
    if (N.sp && (N.spN = (N.spN || 0) + 1) % 5 === 1) o.sp = N.sp; // (what it is: in one send of five, for a page that has not made it yet)
    if (N.pin) o.pn = 1;
    return o;
  }
  const busy = (e) => !QUIET.has(e.state) || !!e.anim?.moving || e._n.tl.size > 0 || !!e.engaged;
  function flush() {
    const t = now();
    if (!on()) { out.ev.length = out.d.length = out.h.length = out.rel.length = 0; out.k.clear(); return; }
    // deaths (on 'mk', as online/shared.js always sent them) and the ones I let go ('mr')
    if (out.k.size && t - lastKill > 100) {
      lastKill = t;
      for (const [by, s] of out.k) { const k = [...s]; for (let i = 0; i < k.length; i += 24) rt.sendZone('mk', by ? { k: k.slice(i, i + 24), by } : { k: k.slice(i, i + 24) }); }
      out.k.clear();
    }
    if (out.rel.length) { rt.sendZone('mr', { k: out.rel.splice(0, 48) }); }
    const R = remotes();
    if (!R.length) { out.ev.length = out.d.length = out.h.length = 0; return; } // (no one to show it to)
    const due = [];
    for (const e of byNet.values()) {
      const N = e._n; if (e.dead || !N.own) continue;
      let dm = Infinity; for (const r of R) dm = Math.min(dm, Math.hypot(r.x - e.pos.x, r.z - e.pos.z));
      if (dm > AUTH.near) continue;
      N.dm = dm; if (t >= N.next) due.push(e);
    }
    const pend = out.ev.length || out.d.length || out.h.length;
    if (!due.length && !pend) return;
    if (t - lastSend < (pend ? AUTH.gapNow : AUTH.gap) * 1000) return;
    lastSend = t;
    due.sort((a, b) => a._n.next - b._n.next);
    const m = [];
    for (const e of due.slice(0, AUTH.batch)) { const N = e._n; N.next = t + (busy(e) ? (N.dm < AUTH.close ? AUTH.hot : AUTH.warm) : AUTH.idle) * 1000; m.push(entry(e)); }
    const msg = { t: Math.round(rt.serverNow()) };
    if (m.length) msg.m = m;
    if (out.ev.length) msg.ev = out.ev.splice(0, 40);
    if (out.d.length) msg.d = out.d.splice(0, 80);
    if (out.h.length) msg.h = out.h.splice(0, 40);
    stats.sent++; stats.entries += m.length; stats.bytes += JSON.stringify(msg).length;
    rt.sendZone('ms', msg);
  }

  // ---------------------------------------------------------------- every frame (online/layer.js)
  function frame() {
    frameN++;
    wrapProj();
    for (const e of g.enemies) if (e.netId && !e._n && !e.dead) register(e);
    if (on() && !g.world?.realm) for (const e of g.enemies) if (!e.netId && !e.dead && solo(e)) spawned(e, { priv: true });
    const t = now(), P = g.player?.pos;
    for (const [id, e] of byNet) {
      if (e.dead && !g.enemies.includes(e)) { byNet.delete(id); continue; }
      const N = e._n; if (e.dead || !on()) continue;
      // a pinned one (the stalker) whose player is gone, or one made from another page's word that is far behind me now
      if (N.pin && N.pin !== me() && N.pin !== 'me' && (t - N.recv > AUTH.quiet * 2000 || awayIds.has(N.pin))) { N.orig.DSP.call(e); continue; }
      if (e._netSpawned && P && Math.hypot(e.pos.x - P.x, e.pos.z - P.z) > AUTH.dropR) { e.dispose(); continue; }
    }
    if (frameN % 120 === 0) for (const [id, w] of dead) if (t - w > ttlOf(id)) dead.delete(id);
    flush();
  }
  function onVis() {
    const h = typeof document !== 'undefined' && document.hidden;
    if (h === away) return; away = h;
    if (on()) rt.sendZone('ma', { a: away ? 1 : 0 });
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
  rt.onZone('ms', onMs);
  rt.onZone('mr', (p, from) => { for (const id of Array.isArray(p?.k) ? p.k.slice(0, 48) : []) { const e = byNet.get(id); if (e?._n && e._n.owner === from) { e._n.owner = null; e._n.recv = 0; } } });
  rt.onZone('ma', (p, from) => { if (p?.a) { awayIds.add(from); for (const e of byNet.values()) if (e._n.owner === from) e._n.recv = 0; } else awayIds.delete(from); });
  rt.onPlayers((list, ev) => { if (ev?.type !== 'leave') return; for (const id of ev.ids || []) { awayIds.delete(id); proxies.delete(id); for (const e of byNet.values()) if (e._n.owner === id) e._n.recv = 0; } });

  const api = g.netAuth = {
    AUTH, frame, onKill, spawned, register, stats, byNet, dead,
    on, sec: () => worldSeconds(g),
    // the world clock's window for a cave's monsters (interiors.js): everyone in a cave in one window meets the same ones
    caveEpoch: () => Math.floor(worldSeconds(g) / AUTH.cave),
    // a cave's monster already down this cycle (interiors.js, from what she or the server knows): gone here without a sound,
    // and its name stays down (a page that still runs it hears so, as for any death)
    bury(e) {
      const id = e?.netId; if (id) dead.set(id, now());
      e.hp = Math.min(e.hp, 0); e._rewarded = true; e._netQuiet = true;
      if (e._n) { for (const T of e._n.ptl.values()) T.kill(); e._n.ptl.clear(); e._n.orig.DSP.call(e); } else e.dispose();
    },
    owns: (e) => !!e?._n && (!on() || e._n.own),
    ownerOf: (e) => (e?._n ? (e._n.own || !on() ? me() : e._n.owner) : null),
    _test: { remotes, proxyOf, focusOf, setAway: (v) => { away = !!v; }, recvEvent },
  };
  return api;
}
