// BETA ONLINE, Phase H: the other players in the world. Each one is the game's own character rig, built from its
// appearance by js/online/heroes.js makeHero (the same body, hair, skin and outfit the sanctuary shows; g.avatarRig, when
// set, overrides it), wearing
// the outfit of its appearance and the weapon it holds, moved smoothly between the positions it sends a few times a
// second (drawn a quarter second behind, so there is always a next point to move toward) and animated by the same
// animateRig the heroine uses: the gait follows the real speed over the ground, so walking and running look as hers do.
// Only players in or next to my zone and within sight get a figure; one that stops sending fades out of the world.
// Roy 27.10: "even when I see my friend, I don't see any of his animation: no attack, no running, nothing". Their blows,
// rolls, skills, drinks and cheers come with their positions (realtime.js watchActs: [n, kind, ...]) and play here on the
// same animateRig state the heroine's own Player fills (entities.js: attackT/combo/move, roll, skill {id, t}, drink, cheer),
// over the time the move takes on their side; the block is held while their messages say so.
import * as THREE from '../three.module.min.js';
import { makeV, animateRig, equipWeapon, stowWeapons, setDress } from '../models.js';
import { climbPose } from '../climb.js'; // ladder176: a player on a ladder
import { releaseRig } from '../rigbatch.js';
import { ANIMVIS, visNeed, visHeld } from '../animvis.js';
import { makeWeapon, forgedWeapon, WEAPONS, FISTS } from '../weapons.js';
import { OFF_WEAPON, catOf } from '../catalog.js';
import { makeHero, wearGear, gearPiece, GEAR_SLOTS } from './heroes.js';
import { WEAPON_ITEM as STARTER, OUTFIT_DRESS, safeAppearance } from './appearance.js';
import { ACTS } from './realtime.js';
import { eatOf } from '../eatfood.js'; // Roy 27.11: a food draught they eat
import { createAvLod, avBudget } from './avlod.js';
import { createRemoteFx } from './remotefx.js';
import { fastRun as fastRunAt, BASE_SPEED, AUTO_RUN } from '../runblend.js';
const JUMP_V = 6.534 * 1.65 * 3; // m/s: faster than this between two samples is a jump of the track, not a run (as before move154's slower walk)

// Perf (Roy 31.10): `near` is still the furthest a figure is put in the world, but one past the fog's far edge (fully
// fogged, not seen) is not; `builds` new figures are made per frame at most (a crowd coming into view: no long freeze),
// nearest first; a full figure further than `step2` / `step3` m is animated every 2nd / 3rd frame, one off screen not at all
export const AV = { delay: 260, extrapolate: 300, near: 140, keepHidden: 15000, builds: 2, step2: 18, step3: 40, lod: true, full: null, keepFull: 8000 }; // (full: a fixed number of full figures, tests)
// ANTICHEAT (server/supabase/migrations/20261110140000_anticheat.sql ac_witness): the server never sees a position, so the
// pages that do tell it when another player keeps moving faster than anything in the game can (a gallop is <= 21 m/s, a
// dragon's dash a few times that): over `speed` m/s across the ground for `run` signed positions in a row, spanning `span` ms
// or more (a teleport, a fall back to the village, a new zone is one jump, never four). Once per `gap` ms for a player.
// The server only flags it (low; medium when two accounts saw it), never acts on it.
// anim168: full rigs made (upgrade) and let go (downgrade) so far, for the crowd benchmark (tools/perf158.mjs crowd)
export const AVST = { up: 0, down: 0, upMs: 0, reused: 0 };
// anim168 (Roy 14.11, a crowd: "single-digit FPS when many players stand in one place"): a full rig let go (downgrade) is
// parked, out of the scene with its merged copies, for `ttl` ms, at most avBudget().full of them (the oldest let go first);
// when the same player is made full again (upgrade: as before, in the same frame and within AV.builds a frame) and still looks
// the same, that rig is put back instead of a new one built and merged (makeHero + wearGear + rigbatch's watch and merge,
// again and again as walkers cross the edge of the view). ?opt168=0: every upgrade builds anew, as before
export const PARK168 = { on: !(typeof location !== 'undefined' && /[?&]opt168=0\b/.test(location.search)), ttl: 20000 };
export const WITNESS = { speed: 120, run: 4, span: 1000, gap: 300000, minDt: 100 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// STAFF (online/staff.js): a staff-only piece shows on a figure only when the server says its character is staff
export const GEAR_GATE = { ok: null };
const gateOk = (p, id) => !GEAR_GATE.ok || GEAR_GATE.ok(p, id);
const weaponId = (p) => {
  if (p.weapon === FISTS) return FISTS; // (body76: they took their weapon off: an empty hand)
  const id = p.weapon && forgedWeapon(p.weapon) && gateOk(p, p.weapon) ? p.weapon : STARTER[p.appearance?.weapon] || STARTER[p.weapon];
  return id && forgedWeapon(id) ? id : 'village_spear';
};

// what a player says they wear, checked: only real pieces of each slot (heroes.js gearPiece)
// combat93: the weapon another player holds in the off hand (gear.shield: a one-hander beside a one-hander, a dagger beside a dagger;
// the level / job rule is the sender's own and the server's: only what it looks like here)
function offWeaponOf(p, w) {
  const id = p?.gear?.shield; if (typeof id !== 'string' || !w || w === FISTS) return null;
  return OFF_WEAPON[catOf(w)]?.includes(catOf(id)) && forgedWeapon(id) ? id : null;
}
export function gearOf(p) {
  const G = p?.gear, out = {};
  if (!G || typeof G !== 'object' || Array.isArray(G)) return out;
  for (const slot of GEAR_SLOTS) if (gearPiece(G[slot], slot) && gateOk(p, G[slot])) out[slot] = G[slot];
  return out;
}
const gearKey = (p) => { const G = gearOf(p); return GEAR_SLOTS.map((k) => G[k] || '').join('|'); };
const phaseOf = (id) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return (h >>> 0) % 628 / 100; };
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere(), _fw = new THREE.Vector3();

export function createAvatars(g, rt) {
  const av = new Map(); // character_id -> avatar
  const bufs = new Map(); // character_id -> recent positions [{t, x, y, z, ry, anim, stow, block}]
  const acts = new Map(); // character_id -> { e: [n, kind, ...], at } (the last action they sent)
  const fastRun = new Map(); // character_id -> { n, t0, top, said } (ANTICHEAT: positions in a row over WITNESS.speed)
  function witness(cid, a, s) {
    const dt = s.t - a.t; if (!(dt >= WITNESS.minDt)) return;
    const v = Math.hypot(s.x - a.x, s.z - a.z) / (dt / 1000);
    let w = fastRun.get(cid); if (!w) fastRun.set(cid, (w = { n: 0, t0: 0, top: 0, said: -Infinity }));
    if (!(v > WITNESS.speed)) { w.n = 0; w.top = 0; return; }
    if (!w.n) w.t0 = a.t;
    w.n++; w.top = Math.max(w.top, v);
    if (w.n >= WITNESS.run && s.t - w.t0 >= WITNESS.span && performance.now() - w.said > WITNESS.gap) {
      w.said = performance.now();
      try { rt?.rpc?.('ac_witness', { p_target: cid, p_kind: 'speed', p_detail: { v: Math.round(w.top), n: w.n } })?.catch?.(() => {}); } catch { /* no server: nothing to tell */ }
    }
  }

  const lod = createAvLod(g);
  const rfx = createRemoteFx(g, rt, null); // (their skills' and ranged blows' light: remotefx.js)
  g.remoteFx = rfx;
  const newRig = (p) => {
    let rig;
    try { rig = g.avatarRig?.(p.appearance || {}) || makeHero(p.appearance || {}, { weapon: false }); } catch (e) { console.warn('avatar rig', e); rig = null; }
    return rig || makeV();
  };
  // what a player looks like now, as one key (the baked figure is per key), and a fresh rig dressed so (for the bake)
  const lookKey = (a, p, stow) => `${JSON.stringify(safeAppearance(p.appearance))}|${a.gearK}|${a.dress}|${a.weapon}|${stow ? 1 : 0}`;
  const lookMaker = (p, stow) => () => { const t = { rig: newRig(p), anim: {} }; dress(t, p); try { stowWeapons(t.rig, !!stow); } catch { /* */ } return t.rig; };
  // a player in sight: at first only a stand-in (an empty node where they are, for the name over them and the menu); the
  // full rig is made (upgrade) when they are among the nearest few, and let go again (downgrade) after AV.keepFull ms as a
  // baked figure, so memory follows the few drawn in full, not the crowd (a full rig with its merged copies: ~3-9 MB)
  const stubRig = (id) => { const root = new THREE.Object3D(); root.userData.onlinePlayer = id; root.name = 'avatar-stub'; return { root, stub: true }; };
  function build(p) {
    const rig = stubRig(p.character_id);
    const a = { id: p.character_id, rig, anim: { moving: false, speed: 1, run: false, calm: true, roll: -1, attackT: -1, stagger: 0, flinch: 0, legFree: true }, weapon: null, dress: null, shown: false, hiddenAt: 0, x: 0, y: 0, z: 0, ry: 0, tilt: 0, swimT: 0 };
    a.anim.ground = (x, z) => (g.world?.ground ? g.world.ground(x, z) : -1e9);
    a.anim.feet = { x: 0, z: 0, fa: 0, left: 0, hit: 1, rem: 0 };
    rig.root.visible = false;
    g.scene.add(rig.root);
    av.set(p.character_id, a);
    dress(a, p);
    return a;
  }
  function upgrade(a, p) {
    AVST.up++; const t0 = performance.now(), old = a.rig.root, k = parked.get(a.id);
    if (k) { parked.delete(a.id); k.rig.root.userData.rbParked = false; }
    const same = !!k && k.app === JSON.stringify(safeAppearance(p.appearance));
    if (k && !same) releaseRig(k.rig.root);
    const rig = same ? k.rig : newRig(p);
    rig.root.userData.onlinePlayer = a.id;
    rig.root.position.copy(old.position); rig.root.rotation.y = old.rotation.y; rig.root.visible = false;
    old.removeFromParent(); g.scene.add(rig.root); if (!same) g.scene.userData.warm?.(rig.root);
    a.rig = rig; a.rigOn = undefined; a.gearK = null; a.gearRef = undefined; a.worn = {}; a.dress = null; a.weapon = null; a.animAcc = 0; a.fresh = true;
    if (same) { AVST.reused++; a.gearK = k.gearK; a.worn = k.worn; a.dress = k.dress; a.weapon = k.weapon; a.anim.style = rig.style; } // (what it wears is as it was: dress() below changes only what changed since)
    dress(a, p); AVST.upMs += performance.now() - t0;
  }
  function downgrade(a) {
    AVST.down++; const old = a.rig.root, rig = stubRig(a.id);
    rig.root.position.copy(old.position); rig.root.rotation.y = old.rotation.y; rig.root.visible = false;
    old.removeFromParent(); g.scene.add(rig.root);
    if (PARK168.on && av.get(a.id) === a) park(a, old); else releaseRig(old);
    a.rig = rig; a.rigOn = undefined; a.worn = {};
  }
  // (anim168: a full rig let go, kept a while for the same player: PARK168; rigbatch.js keeps its merged copies meanwhile)
  const parked = new Map(); // character_id -> { rig, app, gearK, worn, dress, weapon, at }
  function park(a, root) {
    const p = rt.players().get(a.id);
    parked.get(a.id) && unpark(a.id);
    root.userData.rbParked = true;
    parked.set(a.id, { rig: a.rig, app: JSON.stringify(safeAppearance(p?.appearance)), gearK: a.gearK, worn: a.worn, dress: a.dress, weapon: a.weapon, at: performance.now() });
    const max = Math.max(0, avBudget().full); while (parked.size > max) unpark(parked.keys().next().value);
  }
  function unpark(id) { const k = parked.get(id); if (!k) return; parked.delete(id); k.rig.root.userData.rbParked = false; releaseRig(k.rig.root); }
  // (anim168: the outfit of their look, worked out again only when the look itself is a new one: it was checked and copied
  // for every player every frame)
  const outfitOf = (a, p) => { if (a.ofRef !== p.appearance || a.ofRef === undefined) { a.ofRef = p.appearance; a.of = safeAppearance(p.appearance).outfit; } return a.of; };
  function dress(a, p) {
    // Roy 27.10: "you also can't see other people's items: clothes etc.": what they wear (body, head, feet, back, shield)
    // comes in their presence (layer.js mine: p.gear, ids) and is put on with the heroine's own gear code (heroes.js
    // wearGear); an id that is not a real piece of that slot is left off (gearOf)
    const gk = a.gearRef === p.gear && a.gearK != null ? a.gearK : gearKey(p); a.gearRef = p.gear; // (a new object only when something changed: layer.js mine)
    if (a.rig.stub) { a.gearK = gk; a.dress = typeof p.dress === 'string' ? p.dress : OUTFIT_DRESS[outfitOf(a, p)] || 'war'; a.weapon = weaponId(p); return; } // (a stand-in: only what it wears, for the baked figure's look)
    if (a.gearK !== gk) {
      const was = a.worn || {}; a.gearK = gk;
      try { a.worn = wearGear(a.rig, gearOf(p), was); } catch (e) { console.warn('avatar gear', e); }
      if ((a.worn?.body ?? null) !== (was.body ?? null)) a.dress = null; // (the dress they say they wear is put on again over it)
      if ((a.worn?.shield ?? null) !== (was.shield ?? null)) a.weapon = null; // (a shield can change how a weapon is held: held anew)
    }
    const d = OUTFIT_DRESS[outfitOf(a, p)] || 'war', want = typeof p.dress === 'string' ? p.dress : d; // (Roy 29.10: 'leather' / 'dark' too; an older look's battle dress: the dark cloth, as makeHero builds it)
    if (a.dress !== want) { a.dress = want; try { setDress(a.rig, want); } catch { /* a rig without the two outfits */ } }
    const w = weaponId(p), off = offWeaponOf(p, w), wk = off ? w + '|' + off : w;
    if (a.weapon !== wk) {
      a.weapon = wk; const W = WEAPONS[w] || forgedWeapon(w), st = off ? 'dual' : W?.style || 'blade'; // combat93: a second weapon in the off hand: the pair's moves (the dual daggers' too)
      try { stowWeapons(a.rig, false); equipWeapon(a.rig, w === FISTS ? {} : makeWeapon(w, off), st); a.rig.style = st; a.anim.style = a.rig.style; } catch (e) { console.warn('avatar weapon', e); }
    }
  }
  function remove(id) {
    const a = av.get(id); if (!a) return;
    av.delete(id); unpark(id);
    a.rig.root.removeFromParent(); // (models.js shares its geometries and materials between rigs; the merged copies rigbatch.js made are its own:)
    releaseRig(a.rig.root); // (let go now, not ten seconds of frames later: a crowd coming and going kept them all)
  }
  // a figure drawn by its full rig or not (then the baked figure stands in, or nothing when out of sight): a hidden rig
  // is left out of the scene's matrix pass too (only its root's own matrix is kept, for the name over it and the menu)
  function showRig(a, on) {
    const r = a.rig.root; if (a.rigOn === on) return; a.rigOn = on;
    r.visible = on; r.matrixWorldAutoUpdate = on;
    if (on) a.rig._gait && (a.rig._gait.x = NaN);
  }

  // a position from the network (realtime.js onState)
  function push(cid, s) {
    let b = bufs.get(cid); if (!b) bufs.set(cid, (b = []));
    if (b.length && s.t <= b[b.length - 1].t) return;
    if (s.act) acts.set(cid, { e: s.act, at: performance.now() });
    if (b.length && Number.isFinite(s.t)) witness(cid, b[b.length - 1], s);
    b.push({ t: s.t, x: s.x, y: s.y, z: s.z, ry: s.ry, anim: s.anim, stow: s.stow, block: !!s.block, unseen: !!s.unseen }); // (unseen: Roy 26.11, the rogue's Unseen Step: not drawn on the others' pages)
    if (b.length > 12) b.shift();
  }
  // where a buffer says a player is at server time T, written into o (anim168: one object a player, kept: none made a frame)
  const put = (o, x, z, y, ry, anim, stow, block) => { o.x = x; o.z = z; o.y = y; o.ry = ry; o.anim = anim; o.stow = stow; o.block = block; return o; };
  function sample(b, T, o) {
    if (!b?.length) return null;
    if (T <= b[0].t) { const f = b[0]; return put(o, f.x, f.z, f.y, f.ry, f.anim, f.stow, f.block); }
    for (let i = b.length - 1; i > 0; i--) {
      const s0 = b[i - 1], s1 = b[i];
      if (T >= s0.t && T <= s1.t) {
        const k = s1.t > s0.t ? (T - s0.t) / (s1.t - s0.t) : 1;
        return put(o, s0.x + (s1.x - s0.x) * k, s0.z + (s1.z - s0.z) * k, s0.y != null && s1.y != null ? s0.y + (s1.y - s0.y) * k : null, s0.ry + wrap(s1.ry - s0.ry) * k, k < .5 ? s0.anim : s1.anim, s1.stow, k < .5 ? s0.block : s1.block);
      }
    }
    const L = b[b.length - 1], P = b.length > 1 ? b[b.length - 2] : null, over = Math.min(AV.extrapolate, T - L.t);
    if (P && L.t > P.t && L.anim !== 'idle' && over > 0) { // keep going a moment the way it was going
      const k = over / (L.t - P.t);
      return put(o, L.x + (L.x - P.x) * Math.min(k, 1.5), L.z + (L.z - P.z) * Math.min(k, 1.5), L.y, L.ry, L.anim, L.stow, L.block);
    }
    return put(o, L.x, L.z, L.y, L.ry, L.anim, L.stow, L.block);
  }

  // an action they sent: started now, over the time it takes on their side (the kinds and their limits: realtime.js ACTS)
  function startAct(a, e, now) {
    const [n, k] = e, num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
    a.actN = n;
    if (k === 'a') { a.act = { k, t0: now, dur: num(e[3], .15, ACTS.a, .5), combo: num(e[2], 0, 9, 0) | 0, move: typeof e[4] === 'string' && e[4] ? e[4] : null }; try { rfx.basic(a.id, a, a.act.combo, a.act.dur); } catch (err) { console.warn('remote fx', err); } }
    else if (k === 'k') { // a skill: [n, 'k', id, dx, dz, pose, dur] (realtime.js queueSkill): its pose as a skill act, its light from remotefx.js
      a.act = typeof e[5] === 'string' && e[5] ? { k: 's', t0: now, dur: num(e[6], .2, ACTS.s, .5), id: e[5] } : null;
      try { rfx.skill(a.id, a, e[2], num(e[3], -99, 99, 0), num(e[4], -99, 99, 0)); } catch (err) { console.warn('remote fx', err); }
    }
    else if (k === 'r') a.act = { k, t0: now, dur: num(e[2], .2, ACTS.r, .38) };
    else if (k === 's') a.act = typeof e[2] === 'string' ? { k, t0: now, dur: num(e[3], .2, ACTS.s, .5), id: e[2] } : null;
    else if (k === 'd' || k === 'c') a.act = { k, t0: now, dur: num(e[2], .3, ACTS[k], 1.1), eat: k === 'd' ? eatOf(e[3]) : null }; // (Roy 27.11: a food draught is eaten: eatfood.js)
    if (a.act) a.fightAt = now;
  }
  function playAct(a, A, now, moving) {
    A.attackT = -1; A.roll = -1; A.drink = -1; A.cheer = -1; A.move = null; if (A.skill?.id !== 'swim') A.skill = null;
    const X = a.act; if (!X) return;
    const u = (now - X.t0) / 1000 / X.dur;
    if (u >= 1) { a.act = null; return; }
    if (X.k === 'a') { A.attackT = u; A.combo = X.combo; A.move = X.move; A.atkDur = X.dur; } // (atkDur: charge65, the Kneeling Shot's rise at the end of its shot, models.js kneelWeight) // (Roy 06.11: a blow on the move keeps their legs walking, models.js)
    else if (X.k === 'r') { A.roll = u; A.moving = false; }
    else if (X.k === 's') { const [id, v] = String(X.id).split('~'); A.skill = { id, t: id === 'chargeHold' ? Math.min(1, u * X.dur / 1.1) : u, walk: moving, v: +v || 0 }; } // (a held charge: built up over 1.1 s as on their side, held until they let go: realtime.js) // ('cast~3': js/posevar.js)
    else if (X.k === 'd') { A.drink = u; A.eat = X.eat; }
    else if (X.k === 'c') A.cheer = u;
  }

  // Perf (Roy 31.10): per frame, in three passes. 1. who is in my world and in sight (inside AV.near and before the fog's
  // far edge), where they are now. 2. which of them get their full rig: the nearest in view (a fight counts as nearer),
  // up to avBudget().full; the rest stand as their baked figure (avlod.js) once it is ready, their full rig until then.
  // 3. each one placed and, a full rig, animated (less often further off, not at all off screen).
  const cand = [], pool = []; let poolN = 0; // (anim168: the candidates' records kept from frame to frame: none made a frame)
  const byK = (x, y) => x.k - y.k;
  function update(dt) {
    const me = g.player, list = rt.players(), T = rt.serverNow() - AV.delay, now = performance.now();
    const myZones = rt.zonesNear(g); // (a few at most)
    const cam = g.R?.camera, fog = g.scene?.fog, budget = avBudget();
    if (cam) { cam.updateMatrixWorld(); _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); cam.getWorldDirection(_fw); }
    const fogFar = fog?.far > 0 && fog.far < 1e4 ? fog.far + 3 : Infinity;
    cand.length = 0; poolN = 0;
    let builds = 0;
    for (const [id, p] of list) {
      const b = bufs.get(id), fresh = p.seenAt && now - p.seenAt < rt.RT.stale && b?.length;
      const zoneOk = !!p.zone && myZones.includes(p.zone); // (in a realm or a cell I do not listen to: not in my world)
      let a = av.get(id);
      const c = pool[poolN] ||= { a: null, p: null, s: {}, d: 0, id: null, view: false, k: 0 };
      const s = fresh && zoneOk ? sample(b, T, c.s) : null;
      const d = s && me ? Math.hypot(s.x - me.pos.x, s.z - me.pos.z) : Infinity;
      // (past the fog's far edge along the view: fully fogged, nothing of them to see)
      const fogged = s && cam && fogFar < Infinity && (s.x - cam.position.x) * _fw.x + ((s.y ?? me.pos.y) - cam.position.y) * _fw.y + (s.z - cam.position.z) * _fw.z > fogFar;
      const unseen = !!(s && b[b.length - 1].unseen);
      if (!(d < AV.near) || fogged || unseen) { if (a && a.shown) { a.shown = false; showRig(a, false); a.hiddenAt = now; } continue; }
      if (!a) a = build(p); // (a stand-in: cheap; the full rig comes in pass 3, AV.builds a frame, nearest first)
      poolN++; c.a = a; c.p = p; c.d = d; c.id = id; cand.push(c);
    }
    // nearest first (the builds above then go to the nearest next frame too), a fight near me counts as nearer
    for (const c of cand) {
      _sph.center.set(c.s.x, (c.s.y ?? me.pos.y) + 1, c.s.z); _sph.radius = 1.8;
      c.view = !cam || _fr.intersectsSphere(_sph);
      c.k = c.d - (now - (c.a.fightAt || -1e9) < 4000 ? 20 : 0) - (c.a.lod === 0 ? 2 : 0) + (c.view ? 0 : 1000);
    }
    cand.sort(byK);
    lod.begin();
    for (let i = 0; i < cand.length; i++) {
      const { a, p, s, d, id, view } = cand[i];
      dress(a, p);
      const y = s.y != null ? s.y : g.world.ground(s.x, s.z);
      const first = !a.shown;
      if (first) { a.shown = true; a.x = s.x; a.y = y; a.z = s.z; a.ry = s.ry; a.rig._gait && (a.rig._gait.x = NaN); }
      // a gentle follow on top of the interpolation hides the last bit of network jitter
      const k = 1 - Math.exp(-dt * 18);
      a.x += (s.x - a.x) * k; a.z += (s.z - a.z) * k; a.y += (y - a.y) * k; a.ry += wrap(s.ry - a.ry) * Math.min(1, k * 1.2);
      a.rig.root.position.set(a.x, a.y, a.z); a.rig.root.rotation.y = a.ry;
      const A = a.anim, an = s.anim;
      A.moving = an === 'walk' || an === 'run' || (an === 'ride'); A.run = an === 'ride' || an === 'run'; A.speed = A.run ? 1.55 : 1; A.sit = an === 'sit'; // (combat57, Roy 09.11: no run on foot online: an older client's 'run' still reads as a walk)
      // (the track's own samples, not the followed position: the same at any frame rate) the fast run, by the same line as hers (runblend.js): their speed over the base, read from how far the figure really moved
      // (read against runblend.js AUTO_RUN.trailRef x base, as hers is; a walk or a swing in progress reads 0), a little smoothed (~0.25 s)
      { const dx = s.x - (a.px ?? s.x), dz = s.z - (a.pz ?? s.z); a.px = s.x; a.pz = s.z; const v = first || dt <= 0 ? 0 : Math.hypot(dx, dz) / dt;
        a.vUp = first || a.vUp === undefined || v > JUMP_V ? 0 : a.vUp + (v / (BASE_SPEED * AUTO_RUN.trailRef) - a.vUp) * (1 - Math.exp(-dt * 4)); // (a jump of the track, a teleport or a zone change: not a run)
        A.trail = !!A.run && A.moving && !s.block && fastRunAt(a.vUp, A.trail); }
      A.feet.x = a.x; A.feet.z = a.z; A.feet.fa = a.ry;
      const swim = an === 'swim', stow = !!s.stow || swim;
      if (swim) { a.swimT += dt; A.skill = { id: 'swim', t: (a.swimT * .9) % 1, moving: true }; } else if (A.skill?.id === 'swim') A.skill = null;
      try { stowWeapons(a.rig, stow); } catch { /* */ }
      const ac = acts.get(id);
      if (ac && ac.e[0] !== a.actN) { if (now - ac.at < 1500) startAct(a, ac.e, now); else a.actN = ac.e[0]; } // (one from long before it came into view: not played)
      if (!swim) playAct(a, A, now, A.moving);
      A.block = !!s.block && !swim; if (A.block) { A.speed = .5; a.fightAt = now; }
      A.calm = now - (a.fightAt || -1e9) > 4000; // (in a fight: the weapon held ready, as hers is)
      // full rig or baked figure: beyond the budget, standing or walking (a blow, roll, skill, swim or ride is the full rig's)
      let lv = 0;
      if (AV.lod && i >= (AV.full ?? budget.full) && !a.act && !swim && an !== 'ride' && an !== 'climb' && an !== 'sit' && !A.block && a.tilt < .01) {
        if (a.lsG !== a.gearK || a.lsD !== a.dress || a.lsW !== a.weapon || a.lsS !== stow || a.appRef !== p.appearance) { a.lsG = a.gearK; a.lsD = a.dress; a.lsW = a.weapon; a.lsS = stow; a.appRef = p.appearance; a.lookK = lookKey(a, p, stow); a.maker = lookMaker(p, stow); } // (anim168: compared field by field, no key string made a frame)
        const want = d < budget.mid ? 2 : 1;
        if (lod.figure(a.lookK, a.maker, want)) lv = want;
        else if (want === 1 && lod.figure(a.lookK, a.maker, 2, false)) lv = 2; // (the full bake, when there is one, does far off too)
      }
      // the full rig wanted but not made yet: made now if this frame still has room for one (nearest first), else the
      // baked figure if there is one, else not drawn this frame
      if (!lv && a.rig.stub) {
        if (builds < AV.builds) { builds++; upgrade(a, p); }
        else {
          if (a.lookK && lod.figure(a.lookK, a.maker, 2, false)) lv = 2; else if (a.lookK && lod.figure(a.lookK, a.maker, 1, false)) lv = 1;
          if (!lv) { showRig(a, false); const r = a.rig.root; r.updateMatrix(); r.matrixWorld.copy(r.matrix); continue; }
        }
      }
      if (lv) {
        if (!a.rig.stub && now - (a.lodAt ??= now) > AV.keepFull) downgrade(a); // (a baked figure a while now: its full rig let go)
        showRig(a, false);
        const r = a.rig.root; r.updateMatrix(); r.matrixWorld.copy(r.matrix); // (its name tag and menu read where it is)
        lod.put(a.lookK, lv, a.x, a.y, a.z, a.ry, A.moving, A.speed, a.ph ??= phaseOf(id));
        a.lod = lv; a.animAcc = 0;
        continue;
      }
      a.lod = 0; a.lodAt = null; showRig(a, true);
      // animated every frame near; further off every 2nd or 3rd frame (the time in between given to the next one);
      // off screen and not near enough to cast a shadow into view: not at all, until it comes back
      a.animAcc = (a.animAcc || 0) + dt;
      // (anim168: nearer than that too, when neither the figure nor the shadow it throws can reach the view: animvis.js; found
      // in view after all at the draw, it is posed then)
      const cr = a.rig.root.userData.rbCull || 2.25, held = !(first || a.act || a.fresh) && !view && ANIMVIS.on && !visNeed(a.x, a.y + cr * .5, a.z, cr);
      const step = first || a.act || a.fresh ? 1 : held || !view && d > 24 ? 0 : d > AV.step3 ? 3 : d > AV.step2 ? 2 : 1;
      if (step && ((a.animN = (a.animN || 0) + 1) % step === 0 || a.animAcc > .2)) { animateRig(a.rig, Math.min(.2, a.animAcc), A); a.animAcc = 0; a.fresh = false; }
      else if (!step) { a.animAcc = Math.min(a.animAcc, .2); if (held) visHeld(a.rig, a.late ||= (rig) => { animateRig(rig, Math.min(.2, a.animAcc), a.anim); a.animAcc = 0; }, null); }
      if (an === 'climb') climbPose(a.rig, a.y / .32, 1); // ladder176 (climb.js): hands and feet on the rungs, with the height
      a.tilt += ((swim ? 1.3 : 0) - a.tilt) * Math.min(1, dt * 7);
      if (a.tilt > .01) { const bd = a.rig.body; bd.rotation.x = a.tilt; bd.position.z = -Math.sin(a.tilt) * .9; bd.position.y = .9 - Math.cos(a.tilt) * .9 - .25 * a.tilt; }
    }
    lod.end(dt);
    if (parked.size) for (const [id, k] of parked) if (now - k.at > PARK168.ttl) unpark(id); // (a Map's own walk may delete as it goes)
    rfx.update(dt);
    // gone from the list, or hidden a long time: taken out of the scene
    for (const [id, a] of av) {
      if (!list.has(id)) { remove(id); bufs.delete(id); acts.delete(id); continue; }
      if (!a.shown && now - a.hiddenAt > AV.keepHidden) remove(id);
    }
    for (const id of bufs.keys()) if (!list.has(id)) bufs.delete(id); // (a Map's own walk may delete as it goes)
  }

  rt.hooks.onState = push;
  rt.hooks.entity = (id) => { const a = av.get(id); return a?.shown ? a.rig.root : null; };
  return {
    update, avatars: av,
    // the figure (and its rig) of a player, when it stands in my world now
    get: (id) => av.get(id) || null,
    shown: () => [...av.values()].filter((a) => a.shown),
    clear() { for (const id of [...av.keys()]) remove(id); bufs.clear(); lod.clear(); rfx.clear(); },
    lod, // (tools/crowdprof.mjs, the F3 overlay: how many are drawn as baked figures)
  };
}
