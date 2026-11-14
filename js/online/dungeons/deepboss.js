// BETA ONLINE: PARTY DUNGEONS 4 and 5, their bosses' fights (Roy 05.11, party-dungeons-brief.md 5-6, 8: "a massive warden with
// several breakable parts, arena-changing attacks, enrage" / "an endgame boss in several phases, weak points revealed by progress,
// a final enrage that combines what came before with readable telegraphs, short cinematic moments between phases").
// DeepBoss extends the framework's DungeonBoss (boss.js): the same runner, server-held HP, phases from the shared HP, spawn,
// stagger, transitions and death. What is new here is played by the same contract:
//   * new part kinds (data.js BOSSES, see its comment): thrust, sweep, quake, gaze, flood, wave, pull (Keteios, the Strategos);
//     hand, meteor, beam, well, shatter (Ouranos, Asteria's Shade); roots and ring as in dungeon 1. Every one is telegraphed for
//     at least MIN_WIND with a red shape (g.proj: the online runner copies them to every page) or, for the shapes g.proj has
//     not got (the shockwave ring, the flood, the gaze, the beam's sweep, the falling plates), a word that every page draws
//     itself the same moment (ctx.hit with a capital-letter shape: deep.js draws it and judges its own hero).
//   * breakable weak points (data.js weak): blows from the part's side of it (or near a resting hand, or from anywhere for the
//     crown) wear the part down; broken: a stagger (the break meter's own stun state), a window of extra damage, armour lost for
//     good, parts it cannot use for a while. The runner keeps the tally; every page sees the state in the animation fields
//     (anim.wk broken, anim.wo open, anim.vu / anim.ar the damage it takes), so a copy's numbers match the runner's.
//   * arena state in the animation fields too, read by every page (deep.js): the flood (anim.fl*), the starfall plates
//     (anim.pc cracking, anim.pk how far, anim.pd fallen, anim.po the ring's turn), the hands (anim.h0* / h1*).
//   * the enraged last phase chains parts (data.js chain: the chance the next part follows at once).
import { DungeonBoss } from './boss.js';
import { isMove, moveBegin, moveStep } from './pqmoves.js';
import { pickPart, gapOf, windOf } from './bosscore.js';
import { MIN_WIND } from './data.js';
import { dAng, angTo, waveLanes, plateAt, plateMid, PLATES } from './deepcore.js';

const TAU = Math.PI * 2;
const ang = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wind2Of = (B, A, ph) => Math.max(MIN_WIND, (A.wind2 || 0) * ((B.phases[ph] || {}).enrage ? .85 : 1));
// the animation act each part kind plays (keteios.js / ouranos.js pose them; a copied boss shows the same)
const ACT = { thrust: 'thrust', sweep: 'sweep', quake: 'quake', gaze: 'gaze', flood: 'roar', wave: 'wave', pull: 'pull', roots: 'grasp', ring: 'quake',
  hand: 'hand', meteor: 'meteor', beam: 'beam', well: 'well', shatter: 'shatter' };

export class DeepBoss extends DungeonBoss {
  constructor(g, type, x, z, opts = {}) {
    super(g, type, x, z, opts);
    this.wkS = {}; for (const id of Object.keys(this.B.weak || {})) this.wkS[id] = { dealt: 0, broken: false, back: 0 };
    this.vulnT = 0; this.vulnMul = 1; this.armor = 0; this.offT = {}; this.heartT = 0;
    this.hands = [0, 1].map((i) => ({ i, x: x, z: z, st: 0, t: 0, rest: 0, gone: 0 })); // (world x, z; at home they ride its shoulders)
    this.flood = null; this.fallen = new Array(PLATES.n).fill(0); this.crack = 0; this.crackK = 0; this.po = 0;
    Object.assign(this.anim, { wk: 0, wo: 0, vu: 0, ar: 0 });
  }
  runner() { const na = this.g.netAuth; return !na?.on?.() || na.owns(this); }
  // ---------------------------------------------------------------- the damage it takes: weak points, armour, a window
  takenMul() {
    if (this.runner()) return (1 + this.armor) * (this.vulnT > 0 ? this.vulnMul : 1);
    return (1 + (this.anim.ar || 0)) * (this.anim.vu > 0 ? this.anim.vu : 1); // (a copy: the runner's state, from its animation)
  }
  damage(amount, from, o = {}) {
    if (this.dead || this.dyingT >= 0 || this.state === 'spawn' || this.transT > 0) return super.damage(amount, from, o);
    const k = this.takenMul();
    if (this.runner() && from && Number.isFinite(from.x)) this.weakHit(amount * k, from);
    return super.damage(amount * k, from, o);
  }
  weakOpen(id) {
    const W = this.B.weak?.[id], S = this.wkS[id]; if (!W || !S || S.broken) return false;
    if (this.ph < (W.from || 0)) return false;
    if (W.open === 'beam') return this.heartT > 0;
    if (W.open === 'rest') return this.hands[W.near]?.st === 3 && !this.hands[W.near].gone;
    return true;
  }
  // boss-local (x right, z forward) <-> world
  toWorld(lx, lz) { const c = Math.cos(this.facing), s = Math.sin(this.facing); return { x: this.pos.x + lx * c + lz * s, z: this.pos.z - lx * s + lz * c }; }
  toLocal(wx, wz) { const c = Math.cos(this.facing), s = Math.sin(this.facing), dx = wx - this.pos.x, dz = wz - this.pos.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  homeOf(h) { return this.toWorld((h.i ? 1 : -1) * 5.5, 2); }
  weakHit(amount, from) {
    const dx = from.x - this.pos.x, dz = from.z - this.pos.z; if (Math.hypot(dx, dz) < .3) return; // (a damage-over-time tick: no side)
    const rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - this.facing), Math.cos(Math.atan2(dx, dz) - this.facing));
    for (const [id, W] of Object.entries(this.B.weak || {})) {
      if (!this.weakOpen(id)) continue;
      let on = !!W.all;
      if (W.near != null) { const p = this.hands[W.near]; on = Math.hypot(from.x - p.x, from.z - p.z) < (W.r || 6); }
      else if (W.at != null) on = dAng(rel, W.at) < (W.half || .8);
      if (!on) continue;
      const S = this.wkS[id]; S.dealt += amount;
      if (S.dealt >= (W.share || .04) * this.maxHp) this.breakWeak(id);
    }
  }
  breakWeak(id) {
    const W = this.B.weak[id], S = this.wkS[id]; S.broken = true; S.dealt = 0; S.back = W.offS || 0;
    this.cancelPart(); this.stunT = Math.max(this.stunT || 0, W.stun || 3);
    if (W.vuln) { this.vulnT = W.vuln; this.vulnMul = W.mul || 1.5; }
    if (W.armor) this.armor += W.armor;
    for (const k of W.off || []) this.offT[k] = Math.max(this.offT[k] || 0, W.offS || 30);
    if (W.near != null) this.hands[W.near].gone = W.offS || 25;
    this.g.shake?.(.7); this.ctx?.fx?.('break', this, id);
  }
  offSet() {
    const off = new Set(Object.entries(this.offT).filter(([, v]) => v > 0).map(([k]) => k));
    // a hand part needs a hand: none free (both gone, or resting / flying) -> not now; twin needs both
    const free = this.hands.filter((h) => !h.gone && h.st === 0).length;
    for (const [k, A] of Object.entries(this.B.parts)) if (A.kind === 'hand' && (free < (A.both ? 2 : 1))) off.add(k);
    if (this.flood) off.add('flood'); // (one flood at a time)
    if (this.fallen.filter((x) => x > 0).length + 3 > PLATES.n) off.add('shatter');
    return off;
  }
  // ---------------------------------------------------------------- one frame
  update(dt) {
    if (this.dead) return;
    const f0 = this.facing;
    if (this.dyingT < 0 && this.engaged) this.tickState(dt);
    super.update(dt);
    if (this.B.turn && this.dyingT < 0 && !this.part) { const d = Math.atan2(Math.sin(this.facing - f0), Math.cos(this.facing - f0)), m = this.B.turn * dt; if (Math.abs(d) > m) this.facing = f0 + Math.sign(d) * m; }
    this.packAnim();
  }
  tickState(dt) {
    this.vulnT = Math.max(0, this.vulnT - dt); this.heartT = Math.max(0, this.heartT - dt);
    for (const k of Object.keys(this.offT)) this.offT[k] = Math.max(0, this.offT[k] - dt);
    for (const [id, S] of Object.entries(this.wkS)) if (S.broken && S.back > 0) { S.back -= dt; if (S.back <= 0) { S.broken = false; S.dealt = 0; } } // (it regrows: a lantern relit, a hand re-formed)
    for (const h of this.hands) {
      const home = this.homeOf(h);
      if (h.gone > 0) { h.gone = Math.max(0, h.gone - dt); h.x = home.x; h.z = home.z; if (!h.gone) h.st = 0; continue; }
      if (h.st === 0) { h.x = home.x; h.z = home.z; }
      if (h.st === 3) { h.rest -= dt; if (h.rest <= 0) h.st = 4; }
      if (h.st === 4) { h.x += (home.x - h.x) * Math.min(1, dt * 3); h.z += (home.z - h.z) * Math.min(1, dt * 3); if (Math.hypot(home.x - h.x, home.z - h.z) < .4) h.st = 0; }
    }
    if (this.flood) { this.flood.t += dt; if (this.flood.t > this.flood.wind + this.flood.dur) this.flood = null; }
    for (let i = 0; i < this.fallen.length; i++) if (this.fallen[i] > 0) this.fallen[i] = Math.max(0, this.fallen[i] - dt);
  }
  packAnim() {
    const A = this.anim; let wk = 0, wo = 0, i = 0;
    for (const id of Object.keys(this.wkS)) { if (this.wkS[id].broken) wk |= 1 << i; if (this.weakOpen(id)) wo |= 1 << i; i++; }
    A.wk = wk; A.wo = wo; A.vu = this.vulnT > 0 ? this.vulnMul : 0; A.ar = this.armor;
    this.hands.forEach((h, j) => { const L = this.toLocal(h.x, h.z); A['h' + j + 'x'] = L.x; A['h' + j + 'z'] = L.z; A['h' + j + 's'] = h.gone > 0 ? 5 : h.st; }); // (the rig places them in its own frame)
    if (this.flood) { A.fl = 1; A.fa = this.flood.a; A.fk = Math.min(1, this.flood.t / this.flood.wind); } else { A.fl = 0; A.fk = 0; }
    let pd = 0; this.fallen.forEach((v, j) => { if (v > 0) pd |= 1 << j; }); A.pd = pd; A.pc = this.crack; A.pk = this.crack ? this.crackK : 0; A.po = this.po;
  }
  // a phase change: the sovereign's plates turn (the arena shifts); the cinematic moment is deep.js's on every page
  onPhaseLocal(ph) { if (this.B.body === 'ouranos' && ph >= 1) this.po = (this.po + Math.PI / PLATES.n) % TAU; this.ctx?.fx?.('phase', this, ph); }
  // ---------------------------------------------------------------- a part begins: its telegraph
  beginPart(T) {
    const off = this.offSet(), key = pickPart(this.B, this.ph, this.next, this.fightT, { crowd: this.crowd(), off });
    if (!key) { this.gap = .5; return; }
    const A = this.B.parts[key], g = this.g, wind = windOf(this.B, A, this.ph);
    this.next[key] = this.fightT + A.cd;
    const P = this.part = { key, A, ph: 'wind', t: 0, wind, tele: [], spots: [], a: ang(this.pos, T), T };
    if (isMove(A)) { moveBegin(this, P, T); this.ctx?.fx?.('wind', this, key); return; } // (pq159: the added moves, pqmoves.js)
    this.anim.act = ACT[A.kind] || A.kind; this.anim.k = 0; this.state = 'wind';
    const people = (this.ctx?.people?.() || []).filter((p) => !p.dead), Ar = this.ctx?.arena;
    const C = Ar ? { x: Ar.x, z: Ar.z } : { x: this.pos.x, z: this.pos.z }, R = Ar ? Ar.r : 14;
    switch (A.kind) {
      case 'thrust': P.tele.push(g.proj.lane(this.pos.x, this.pos.z, P.a, A.len + this.radius, A.width, { end: 'cap' })); break;
      case 'sweep': P.tele.push(g.proj.cone(this.pos.x, this.pos.z, P.a, A.r + this.radius, A.half)); break;
      case 'ring': case 'quake': P.tele.push(g.proj.circle(this.pos.x, this.pos.z, A.r)); break;
      case 'roots': {
        const n = A.n[0] + Math.floor(Math.random() * (A.n[1] - A.n[0] + 1));
        for (let i = 0; i < n; i++) { const p = people[i % Math.max(1, people.length)] || T, a = Math.random() * TAU, r = i < people.length ? 0 : 2 + Math.random() * 5; const s = this.clampArena(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); P.spots.push(s); P.tele.push(g.proj.circle(s.x, s.z, A.r)); }
        break;
      }
      case 'gaze': this.ctx?.hit?.({ s: 'G', x: this.pos.x, z: this.pos.z, w: wind }); break; // (every page: the lantern's warning)
      case 'flood': {
        P.fa = Math.random() * TAU; this.flood = { a: P.fa, t: 0, wind, dur: A.dur };
        this.ctx?.hit?.({ s: 'F', x: C.x, z: C.z, r: R, a: P.fa, w: wind, d: A.dur, m: this.raw() * (A.dot || .15), sl: A.slow || .3 });
        break;
      }
      case 'wave': {
        P.wa = Math.random() * TAU; P.wu = (Math.random() - .5) * R; P.lanes = waveLanes(C.x, C.z, R, P.wa, P.wu, A.gap || 6);
        for (const L of P.lanes) P.tele.push(g.proj.lane(L.x, L.z, L.a, L.len, L.w, { end: 'cap' }));
        break;
      }
      case 'pull': P.tele.push(g.proj.circle(this.pos.x, this.pos.z, A.r)); this.ctx?.hit?.({ s: 'W', x: this.pos.x, z: this.pos.z, r: A.pullR, w: wind }); break;
      case 'well': { const s = this.clampArena(T.x, T.z); P.spot = s; P.tele.push(g.proj.circle(s.x, s.z, A.r)); this.ctx?.hit?.({ s: 'W', x: s.x, z: s.z, r: A.pullR, w: wind }); break; }
      case 'hand': {
        const free = this.hands.filter((h) => !h.gone && h.st === 0), n = A.both ? 2 : 1; P.hands = [];
        for (let i = 0; i < n && i < free.length; i++) {
          const q = i === 0 ? T : (people.filter((p) => p.id !== T.id).sort((a, b) => Math.hypot(b.x - this.pos.x, b.z - this.pos.z) - Math.hypot(a.x - this.pos.x, a.z - this.pos.z))[0] || { x: T.x + 7, z: T.z });
          const s = this.clampArena(q.x, q.z), h = free[i]; h.st = 1; h.t = 0; const hm = this.homeOf(h); h.from = { x: hm.x, z: hm.z };
          P.hands.push({ h, s, q, tele: g.proj.circle(s.x, s.z, A.r) }); P.tele.push(P.hands[P.hands.length - 1].tele);
        }
        break;
      }
      case 'meteor': { P.waves = []; P.wv = 0; this.meteorWave(P, people, T); break; }
      case 'beam': {
        P.sw = (Math.random() < .5 ? -1 : 1) * A.sweep; const mid = P.a + P.sw / 2;
        P.tele.push(g.proj.cone(this.pos.x, this.pos.z, mid, A.len, Math.abs(P.sw) / 2 + .12)); // (the whole fan it will sweep: stand outside it)
        P.tele.push(g.proj.lane(this.pos.x, this.pos.z, P.a, A.len, A.width, { end: 'fade' }));
        break;
      }
      case 'shatter': {
        const free = [...Array(PLATES.n).keys()].filter((i) => !(this.fallen[i] > 0)), n = Math.min(free.length - 2, A.n[0] + Math.floor(Math.random() * (A.n[1] - A.n[0] + 1)));
        // (one plate under a player first, if any stands on the ring)
        const under = people.map((p) => plateAt(Ar || C, p.x, p.z, this.po)).filter((i) => i >= 0 && free.includes(i));
        const pick = [...new Set([...under.slice(0, 1), ...free.sort(() => Math.random() - .5)])].slice(0, Math.max(1, n));
        this.crack = pick.reduce((m, i) => m | (1 << i), 0); this.crackK = 0;
        break;
      }
      default: break;
    }
    this.ctx?.fx?.('wind', this, key);
  }
  meteorWave(P, people, T) {
    const A = P.A, g = this.g, n = A.n[0] + Math.floor(Math.random() * (A.n[1] - A.n[0] + 1)), pts = [], tele = [];
    for (let i = 0; i < n; i++) { const p = people[i % Math.max(1, people.length)] || T, a = Math.random() * TAU, r = i < people.length ? Math.random() * 1.5 : 2 + Math.random() * 9; const s = this.clampArena(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); pts.push([Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10]); tele.push(g.proj.circle(s.x, s.z, A.r)); }
    P.waves.push({ t0: P.t, pts, tele, done: false }); P.tele.push(...tele); P.wv++;
  }
  // ---------------------------------------------------------------- a part's frames
  partStep(dt, T) {
    if (isMove(this.part?.A)) return moveStep(this, this.part, dt, T);
    const P = this.part, A = P.A, g = this.g; P.t += dt;
    const people = () => (this.ctx?.people?.() || []).filter((p) => !p.dead);
    if (A.kind === 'meteor') { // (its waves come one after another, each with its own full warning)
      this.anim.k = Math.min(1, P.t / P.wind);
      if (P.wv < (A.waves || 1) && P.t >= P.wv * (A.every || .7)) this.meteorWave(P, people(), T || P.T);
      for (const W of P.waves) {
        if (W.done) continue; const k = (P.t - W.t0) / P.wind; for (const tl of W.tele) tl.set(Math.min(1, k));
        if (k >= 1) { W.done = true; for (const tl of W.tele) tl.kill(); this.ctx?.hit?.({ s: 'M', pts: W.pts, r: A.r, m: this.raw() * (A.mul || 1), hv: 1 }); this.ctx?.fx?.('meteor', this); }
      }
      if (P.wv >= (A.waves || 1) && P.waves.every((W) => W.done)) { P.t2 = (P.t2 || 0) + dt; if (P.t2 > .5) this.endPart(); }
      return;
    }
    if (P.ph === 'wind') {
      const k = Math.min(1, P.t / P.wind); this.anim.k = k; this.anim.windup = Math.max(0, P.wind - P.t);
      if ((A.kind === 'thrust' || A.kind === 'sweep') && k < (A.aim ?? .5) && T) { P.a = ang(this.pos, T); P.tele[0]?.move?.(this.pos.x, this.pos.z, P.a); }
      if (A.kind === 'thrust' || A.kind === 'sweep' || A.kind === 'beam') this.facing = P.a;
      if (A.kind === 'hand') for (const H of P.hands) {
        if (k < .5 && H.q && T) { const q = people().find((p) => p.id === H.q.id) || H.q, s = this.clampArena(q.x, q.z); if (Math.hypot(s.x - H.s.x, s.z - H.s.z) > .3) { H.s = s; H.tele.kill(); const i = P.tele.indexOf(H.tele); H.tele = g.proj.circle(s.x, s.z, A.r); P.tele[i] = H.tele; } }
        H.h.x = H.h.from.x + (H.s.x - H.h.from.x) * Math.min(1, k * 1.3); H.h.z = H.h.from.z + (H.s.z - H.h.from.z) * Math.min(1, k * 1.3); H.h.st = 1; H.h.k = k; // (the hand flies over its mark and rises: then it falls)
      }
      if (A.kind === 'shatter') this.crackK = k;
      for (const tl of P.tele) tl?.set?.(k);
      if (P.t >= P.wind) this.land();
      return;
    }
    // after the strike
    P.t2 = (P.t2 || 0) + dt; this.anim.k = 1; this.anim.hit = Math.min(1, P.t2 / .45);
    if (A.kind === 'quake' && !P.q2 && P.t2 > .05) { P.q2 = true; P.w2 = wind2Of(this.B, A, this.ph); this.ctx?.hit?.({ s: 'A', x: this.pos.x, z: this.pos.z, r1: A.r, r2: A.r2, w: P.w2 }); }
    if (A.kind === 'quake' && P.q2 && !P.q3 && P.t2 >= P.w2 + .05) { P.q3 = true; this.ctx?.hit?.({ s: 'a', x: this.pos.x, z: this.pos.z, r1: A.r, r2: A.r2, m: this.raw() * (A.mul2 || .8), kb: A.kb || 0, hv: 1 }); this.ctx?.fx?.('shock', this); }
    if ((A.kind === 'pull' || A.kind === 'well') && P.t2 >= A.dur && !P.crushed) {
      P.crushed = true; const s = A.kind === 'well' ? P.spot : { x: this.pos.x, z: this.pos.z };
      for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0;
      this.ctx?.hit?.({ s: 'c', x: s.x, z: s.z, r: A.r, m: this.raw() * (A.mul || 1), hv: 1 }); this.ctx?.fx?.(A.kind === 'well' ? 'implode' : 'crush', this, s);
    }
    const after = { thrust: .7, sweep: .8, ring: .7, roots: .7, quake: (P.w2 || .9) + .6, gaze: .6, flood: .4, wave: .8, pull: A.dur + .6, well: A.dur + .5, hand: .9, beam: (A.dur || 3) + .5, shatter: .6 }[A.kind] ?? .7;
    if (P.t2 >= after) this.endPart();
  }
  endPart() {
    const P = this.part; if (!P) return;
    for (const tl of P.tele) tl?.kill?.();
    if (P.A.kind === 'beam' && this.B.weak?.heart && this.ph >= (this.B.weak.heart.from || 0)) this.heartT = this.B.weak.heart.vuln || 5; // (its chest stays open after a beam)
    this.part = null; this.anim.hit = 0; this.anim.k = 0; this.state = 'chase';
    const ch = this.B.phases[this.ph]?.chain || 0;
    this.gap = ch && Math.random() < ch ? .35 : gapOf(this.B, this.ph); // (enraged: the next part often follows at once)
  }
  // ---------------------------------------------------------------- the strike: the shape to every page
  land() {
    const P = this.part, A = P.A, g = this.g, m = this.raw() * (A.mul || 1);
    P.ph = 'strike'; this.state = 'act';
    const kill = () => { for (const tl of P.tele) tl?.kill?.(); P.tele.length = 0; };
    const hit = (S) => this.ctx?.hit?.(S);
    switch (A.kind) {
      case 'thrust': kill(); hit({ s: 'l', x: this.pos.x, z: this.pos.z, a: P.a, len: A.len + this.radius, w: A.width, m, hv: 1 }); break;
      case 'sweep': kill(); hit({ s: 'o', x: this.pos.x, z: this.pos.z, a: P.a, len: A.r + this.radius, half: A.half, m, hv: 1, kb: A.kb || 0 }); break;
      case 'ring': case 'quake': kill(); hit({ s: 'c', x: this.pos.x, z: this.pos.z, r: A.r, m, hv: 1, kb: A.kb ? A.kb * .6 : 0 }); break;
      case 'roots': {
        kill(); hit({ s: 'M', pts: P.spots.map((s) => [Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10]), r: A.r, m, ln: A.linger, dt: A.dot, rt: A.root });
        for (const s of P.spots) { const tl = g.proj.circle(s.x, s.z, A.r * .9); tl.set(.35); this.links.push({ t: A.linger, tele: tl }); }
        break;
      }
      case 'gaze': hit({ s: 'g', x: this.pos.x, z: this.pos.z, m, sl: A.slow || .6, ss: A.slowS || 4 }); break;
      case 'flood': break; // (the water is in: deep.js drowns whoever stands in it until the flood ebbs)
      case 'wave': kill(); for (const L of P.lanes) hit({ ...L, m, hv: 1, kb: A.kb || 10, ka: P.wa }); break;
      case 'pull': case 'well': { const s = A.kind === 'well' ? P.spot : { x: this.pos.x, z: this.pos.z }; hit({ s: 'U', x: s.x, z: s.z, r: A.pullR, v: A.pull, d: A.dur }); break; }
      case 'hand': for (const H of P.hands) { H.tele.kill(); hit({ s: 'c', x: H.s.x, z: H.s.z, r: A.r, m, hv: 1 }); H.h.st = 3; H.h.rest = A.rest || 2.5; } P.tele.length = 0; g.shake?.(.5); break;
      case 'beam': kill(); hit({ s: 'B', x: this.pos.x, z: this.pos.z, a: P.a, sw: P.sw, d: A.dur, len: A.len, w: A.width, m, tk: A.tick || .4 }); break;
      case 'shatter': {
        const mask = this.crack; this.crack = 0; this.crackK = 0;
        for (let i = 0; i < PLATES.n; i++) if (mask & (1 << i)) this.fallen[i] = A.down || 9;
        hit({ s: 'P', mask, po: this.po, m, x: this.ctx?.arena?.x, z: this.ctx?.arena?.z, r: this.ctx?.arena?.r });
        break;
      }
      default: kill(); break;
    }
    this.ctx?.fx?.(A.kind, this);
  }
  cancelPart() {
    const P = this.part;
    if (P?.hands) for (const H of P.hands) if (H.h.st === 1) H.h.st = 4;
    if (P?.A?.kind === 'shatter') { this.crack = 0; this.crackK = 0; }
    super.cancelPart();
  }
  // the phase's own moment on the runner (the plates turn; deep.js plays the cinematic on every page)
  set ph(v) { const was = this._ph; this._ph = v; if (was != null && v > was && this.wkS) this.onPhaseLocal(v); }
  get ph() { return this._ph; }
  reset() {
    super.reset();
    for (const S of Object.values(this.wkS)) { S.dealt = 0; S.broken = false; S.back = 0; }
    this.vulnT = 0; this.armor = 0; this.offT = {}; this.heartT = 0; this.flood = null; this.fallen.fill(0); this.crack = 0; this.po = 0;
    for (const h of this.hands) { h.st = 0; h.gone = 0; const hm = this.homeOf(h); h.x = hm.x; h.z = hm.z; }
    this.packAnim();
  }
}
export const _test = { ACT };
