// SKILLS V2, package G (the rogue): her mechanics that outlive one cast, and the looks of her statuses on the foes
// (Documentation/skills-v2/IDENTITY.md "Rogue"; each job's signature mechanic):
//   Venom      (Shadowrunner) a stack count on a foe, 1-5: Viper's Brand adds one, every blow under Coated Blades adds one,
//              Black-Ichor Rupture spends them all (+8% a stack). The brand over the foe shows a coil per stack
//   Stealth    Hades' Veil / Night of Nyx: the game's own veil (skillbook.js veilOn: monsters lose her, g.playerVeiled); her
//              first rogue blow out of it is an ambush (a sure critical) and flares the veil off
//   Shades     (Shade of Erebus) Erebus Strike and Wraith Dash leave a grey shade of her where she stood (6 s, 3 at most);
//              Soul Sever spends them (x1.4 with 3), Shade Swap trades places with the newest
//   Seal       (Nyx) Nyx's Seal drinks what everyone deals the foe for 4 s, then bursts for a quarter of it (cap 2x its hit)
//   Decoy      Mirror Double: foes near it turn on it (their target is the double while it stands); Legion of Erebus: four
//              shades copy every blow she lands at 30% on foes of their own for 10 s
//   Traps      Nightshade Snare waits 20 s for a foe to step on it
// Conditional damage: a skill sets c.rog.mul(foe) (x 0..1 of its record's budget, which already holds the best case: the
// catalog's bm) and c.rog.crit(foe); the core's strike is wrapped once, from outside (skillcore.js is not edited), so the
// budget and the job's knob still apply to every blow (RUNTIME_API.md 3: damage goes through strike).
import * as THREE from '../../../three.module.min.js';
import { veilOn } from '../../../skillbook.js';
import { dmgMulOf } from '../../../skillrules.js';
import { SKILLS } from '../../../weapons.js';
import { sfx } from '../../../skills.js';
import * as F from './fx.js';

const { COL } = F;
const alive = (e) => !!e && !e.dead && e.state !== 'spawn' && !e.hidden;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const VENOM_MAX = 5, SHADE_MAX = 3, SHADE_LIFE = 6;

export function createRogueState(g, api) {
  const now = () => g.skillFx?.now?.() ?? g.time ?? 0;
  const S = {
    venomOf: new Map(), shades: [], seals: new Map(), traps: [], decoys: [], legion: null, coat: null, nyx: null, looks: new Map(),
    stats: { strikes: 0, ambush: 0, venomAdded: 0, venomSpent: 0, shadesMade: 0, shadesSpent: 0, echoes: 0, decoyTurns: 0, sealBursts: 0, traps: 0, sounds: [] },
  };
  const sound = (name, o) => { S.stats.sounds.push(name); if (S.stats.sounds.length > 400) S.stats.sounds.splice(0, 200); return sfx(name, o); };
  S.sound = sound;
  const core = () => g.skillCore;
  // a cast-less owner for lingering looks (the kit's raw view)
  const kitC = (c) => c || { kit: { raw: core()?.kit, add: (...a) => core()?.kit.add(...a), afterimage: (...a) => core()?.kit.afterimage(...a) }, rec: null, _rogB: { take: (n) => n } };

  // ------------------------------------------------------------------ status looks over a foe (one per foe and kind)
  function look(c, f, kind, life, make) {
    let m = S.looks.get(f); if (!m) S.looks.set(f, (m = new Map()));
    const cur = m.get(kind);
    if (cur && !cur.dead) { cur.life = cur.t + life; return cur; }
    const ent = make(); if (ent) { m.set(kind, ent); } return ent;
  }
  S.look = look;
  const L = { linger: true };
  const LOOKS = {
    poison: (c, f, d) => look(c, f, 'poison', d, () => {
      const head = F.chestOf(f, .75);
      const ent = F.glyph(c, F.headOf(f, .5), 'fang', { ...L, size: .42, life: d, op: .9, fadeAt: .85 });
      F.motes(c, head, { ...L, n: 4, col: [COL.venom, '#b8f0a8'], r: .35, h: -.7, fall: true, life: d, size: .1, rate: .9 });
      return ent;
    }),
    bleed: (c, f, d) => look(c, f, 'bleed', d, () => F.motes(c, F.chestOf(f, .5), { ...L, n: 4, col: [COL.blood, '#ff7a7a'], r: .3, h: -.6, fall: true, life: d, size: .1, rate: 1.1 })),
    burn: (c, f, d) => look(c, f, 'burn', d, () => F.motes(c, F.chestOf(f, .3), { ...L, n: 5, col: ['#ff8a3a', '#ffd870'], r: .35, h: 1, life: d, size: .12, rate: 1.4 })),
    expose: (c, f, d) => look(c, f, 'expose', d, () => F.glyph(c, F.headOf(f, .55), 'expose', { ...L, arg: 3, size: .55, life: d })),
    blind: (c, f, d) => look(c, f, 'blind', d, () => F.glyph(c, F.headOf(f, .5), 'question', { ...L, size: .5, life: d, upd: (e, k, s) => { s.position.x += Math.sin(e.t * 3) * .12; } })),
    weaken: (c, f, d) => look(c, f, 'weaken', d, () => F.glyph(c, F.headOf(f, .5), 'weak', { ...L, size: .4, life: Math.min(d, 2.5), rise: -.2 })),
    root: (c, f, d) => look(c, f, 'root', d, () => F.ring(c, () => (alive(f) ? f.pos : null), { ...L, r0: .9, r1: .55, col: '#5a3a7a', life: d, hold: .1, follow: true, add: false, op: .85 })),
    vuln: (c, f, d) => look(c, f, 'vuln', d, () => F.glyph(c, F.headOf(f, .6), 'hourglass', { ...L, size: .5, life: d, spin: .25 })),
    silence: (c, f, d) => look(c, f, 'silence', d, () => F.motes(c, F.headOf(f, -.1), { ...L, n: 5, col: ['#c8e8ff', '#eef6ff'], r: .3, h: -1, fall: true, life: d, size: .1, rate: .6 })),
    taunt: (c, f, d) => look(c, f, 'taunt', d, () => F.glyph(c, F.headOf(f, .5), 'face', { ...L, size: .42, life: d, op: .85 })),
    reveal: (c, f, d) => F.glint(c, F.headOf(f, .2), { ...L, col: COL.star, size: .7, life: .5 }),
    petrify: (c, f, d) => look(c, f, 'petrify', d, () => {
      const ent = f.rig?.root ? F.ghost(c, f.rig, { ...L, col: '#8e8e98', op: .9, life: d, hold: true, blend: 'normal', fadeIn: 3, scale: 1.03, upd: () => (alive(f) ? undefined : false) }) : null;
      F.motes(c, () => (alive(f) ? f.pos : null), { ...L, n: 6, col: ['#b8b8c0', '#6a6a74'], r: .5, h: 1.6, life: Math.min(1.2, d), size: .12, rate: .8, add: false });
      return ent;
    }),
  };
  S.statusLook = (c, f, k, d) => { const fn = LOOKS[k]; if (fn && alive(f)) { try { fn(kitC(c), f, Math.max(.6, d || 2)); } catch (err) { console.warn('rogue look', k, err); } } };

  // ------------------------------------------------------------------ Venom stacks
  S.venom = (f) => { const v = S.venomOf.get(f); return v && v.until > now() && alive(f) ? v.n : 0; };
  S.addVenom = (c, f, n = 1, dur = 8) => {
    if (!alive(f)) return 0;
    const v = S.venomOf.get(f), cur = v && v.until > now() ? v.n : 0, nn = Math.min(VENOM_MAX, cur + n);
    const rec = { n: nn, until: now() + dur, ent: v?.ent && !v.ent.dead ? v.ent : null };
    S.venomOf.set(f, rec); S.stats.venomAdded += nn - cur;
    if (rec.ent) { rec.ent.life = rec.ent.t + dur; rec.ent.obj.material.map = F.glyphTex('brand', nn); rec.ent.obj.material.needsUpdate = true; }
    else rec.ent = F.glyph(kitC(c), F.headOf(f, .55), 'brand', { linger: true, arg: nn, size: .6, life: dur, upd: (e, k, s) => { if (!S.venom(f)) return false; s.material.opacity *= .85 + Math.sin(e.t * 6) * .15; } });
    if (nn > cur) sound('sv2rog_rog_venom_stack');
    return nn;
  };
  S.takeVenom = (f) => { const n = S.venom(f); const v = S.venomOf.get(f); if (v) { v.until = 0; if (v.ent) v.ent.life = v.ent.t + .05; } S.venomOf.delete(f); S.stats.venomSpent += n; return n; };

  // ------------------------------------------------------------------ stealth
  S.veiled = () => !!(g.player?.veiled && g.skillFx?.veil);
  S.veil = (dur) => { const p = g.player; if (!p || p.dead) return; veilOn(g, p, dur); };
  S.reveal = (c, f) => {
    const fx = g.skillFx; if (!fx?.veil) return;
    fx.veil.until = fx.now(); S.stats.ambush++;
    const p = g.player, kc = kitC(c);
    F.puff(kc, p.pos, { linger: true, n: 10, col: [COL.ash, COL.night, '#6a5a80'], r: .5, h: 1.6, rise: .9, life: .9, size: 1 });
    F.sparks(kc, F.at(p.pos, 1.2), { linger: true, n: 8, col: ['#8a7aa8', '#c8b8e8'], speed: 2.4, up: .8, life: .5, size: .1 });
    if (f) g.floatAt?.(f.pos, { he: 'מארב!', en: 'Ambush!', es: '¡Emboscada!' }, 'crit', (f.T?.height || 2) + .6);
    sound('sv2rog_rog2_veil_reveal');
  };

  // ------------------------------------------------------------------ shades (Erebus)
  S.liveShades = () => { const t = now(); S.shades = S.shades.filter((s) => s.until > t && !s.ent?.dead); return S.shades; };
  S.addShade = (c, pos, facing) => {
    const p = g.player; if (!p?.rig) return null;
    while (S.liveShades().length >= SHADE_MAX) { const o = S.shades.shift(); if (o.ent) o.ent.life = o.ent.t + .2; }
    const kc = kitC(c), ent = F.ghost(kc, p.rig, { linger: true, col: COL.erebus, op: .42, life: SHADE_LIFE, hold: true, fadeAt: .9, flicker: 3, at: pos ? { x: pos.x, y: pos.y, z: pos.z } : null, yaw: facing });
    const sh = { pos: { x: pos?.x ?? p.pos.x, y: pos?.y ?? p.pos.y, z: pos?.z ?? p.pos.z }, facing: facing ?? p.facing, until: now() + SHADE_LIFE, ent };
    if (ent?.obj?.material) ent.obj.material.color.set(COL.erebus);
    F.disc(kc, sh.pos, { linger: true, r: .55, col: COL.erebusDk, op: .5, life: SHADE_LIFE, grow: .05, fadeAt: .9 });
    S.shades.push(sh); S.stats.shadesMade++;
    return sh;
  };
  S.takeShades = () => { const l = S.liveShades().slice(); S.shades = []; S.stats.shadesSpent += l.length; return l; };

  // ------------------------------------------------------------------ the decoy (Mirror Double): foes nearby turn on it
  S.decoy = (c, pos, dur, r = 7) => {
    const d = { pos: new THREE.Vector3(pos.x, pos.y, pos.z), dead: false, radius: .45, until: now() + dur, foes: new Set(), hp: 1 };
    for (const e of g.enemies || []) if (alive(e) && flat(e.pos, d.pos) < r && !e.boss && !e.T?.boss) { // (a boss keeps its own mind)
      if (!Object.prototype.hasOwnProperty.call(e, 'target')) { e.target = () => (d.dead ? null : d); d.foes.add(e); S.stats.decoyTurns++; }
    }
    S.decoys.push(d); return d;
  };
  S.endDecoy = (d) => { if (d.dead) return; d.dead = true; for (const e of d.foes) if (Object.prototype.hasOwnProperty.call(e, 'target')) delete e.target; d.foes.clear(); };

  // ------------------------------------------------------------------ Nyx's Seal
  S.seal = (c, f, dur, base) => { if (!alive(f)) return null; const s = { c, f, until: now() + dur, hp: f.hp, store: 0, cap: Math.max(1, base * 2), ent: null }; S.seals.set(f, s); return s; };

  // ------------------------------------------------------------------ Legion of Erebus: shades that copy her blows
  S.startLegion = (c, shades, dur) => { S.legion = { c, shades, until: now() + dur, last: new Map() }; };

  // ------------------------------------------------------------------ the strike: conditional damage, ambush, venom on hit
  function wrapCore() {
    // every blow she lands (a basic one too: g.hitEnemy, main.js, wrapped from outside): Coated Blades' venom flick
    if (!g._rogHit && typeof g.hitEnemy === 'function') {
      const h0 = g.hitEnemy; g._rogHit = true;
      g.hitEnemy = function (e, ...a) { const r = h0.call(this, e, ...a); if (r === true && S.coat) { try { onBlow(e); } catch (err) { console.warn('rogue blow', err); } } return r; };
    }
    const cr = core(); if (!cr || cr._rogue) return; cr._rogue = true;
    const s0 = cr.strike;
    cr.strike = function (c, e, beu, o = {}) {
      const rog = c?.rec?.class === 'rogue';
      if (rog && c.rog?.mul && alive(e)) { const k = +c.rog.mul(e, o); if (Number.isFinite(k)) beu *= Math.max(0, Math.min(1, k)); }
      if (rog && alive(e) && !c.done) {
        let add = 0;
        if (S.veiled()) { add += 1; S.reveal(c, e); }
        if (c.rog?.crit?.(e)) add += 1;
        if (add) o = { ...o, critAdd: (o.critAdd || 0) + add };
      }
      const r = s0.call(this, c, e, beu, o);
      if (rog) S.stats.strikes++;
      return r;
    };
    cr.on((ev) => {
      try {
        if (ev.type === 'strike' && ev.cast && ev.e) onStrike(ev);
        else if (ev.type === 'status' && ev.cast?.rec?.class === 'rogue' && ev.st) S.statusLook(ev.cast, ev.e, ev.st.kind, (ev.st.left || 4) * (ev.st.every || 1) + .3);
        else if (ev.type === 'sv2status' && ev.cast?.rec?.class === 'rogue') S.statusLook(ev.cast, ev.e, ev.k, ev.dur);
      } catch (err) { console.warn('rogue core event', err); }
    });
  }
  function onBlow(f) {
    // Coated Blades: every blow of hers flicks a drop of venom onto the foe (a Venom stack), until the four drops are gone
    const C = S.coat, p = g.player; if (!C || !p || C.until <= now() || C.left <= 0 || !alive(f)) return;
    C.left--; const kc = kitC(C.c?.done ? null : C.c);
    S.addVenom(kc === C.c ? C.c : null, f, 1, 8);
    const hand = { x: p.pos.x + Math.sin(p.facing) * .4, y: p.pos.y + 1.1, z: p.pos.z + Math.cos(p.facing) * .4 }, to = F.chestOf(f, .6)();
    if (to) F.ribbon(kitC(null), hand, to, { linger: true, w: .06, col: COL.venom, life: .2, grow: .08 });
    F.drops(kitC(null), F.chestOf(f, .6), { linger: true, n: 3, life: .5 });
    C.orbs?.gone?.add(3 - C.left);
    if (C.left <= 0) { C.until = 0; if (C.orbs) C.orbs.life = C.orbs.t + .3; }
  }
  function onStrike(ev) {
    const c = ev.cast, p = g.player; if (!p || c.p !== p) return;
    // Legion: each shade copies the blow at 30% on a foe of its own
    const LG = S.legion;
    if (LG && LG.until > now() && !LG.c.done && c !== LG.c && ev.mul > 0) {
      const t = now(), lk = LG.c.k * dmgMulOf(LG.c.s || SKILLS[LG.c.id]);
      LG.shades.forEach((sh, i) => {
        if ((LG.last.get(i) || 0) > t - .15) return;
        const pos = sh.pos(), foes = core().targets({ kind: 'circle', x: pos.x, z: pos.z, r: 9, cap: 4, los: false });
        const f = foes.find((x) => x !== ev.e && !LG.taken?.has(x)) || foes[i % Math.max(1, foes.length)] || null; if (!alive(f)) return;
        LG.last.set(i, t);
        const beu = ev.mul * .3 / Math.max(1e-6, lk);
        core().strike(LG.c, f, beu, { phase: 'echo', from: pos, knock: .1 });
        S.stats.echoes++;
        const kc = kitC(LG.c), to = F.chestOf(f, .6)();
        if (to) { F.ribbon(kc, F.at(pos, 1.2), to, { linger: true, w: .1, col: COL.erebus, life: .22 }); F.arc(kc, { at: f.pos, yaw: Math.random() * 6.28, r: .9, w: .2, tilt: (Math.random() - .5) * 2, col: COL.erebus, hot: '#e8ecff', life: .2, linger: true }); }
        if (i === 0) sound('sv2rog_rog4_ult_echo');
      });
    }
  }

  // ------------------------------------------------------------------ every frame
  let acc = 0;
  g.updaters?.push({ rogue: true, fn: (dt) => {
    wrapCore();
    const t = now();
    // decoys
    for (const d of S.decoys) if (!d.dead && (d.until <= t)) S.endDecoy(d);
    S.decoys = S.decoys.filter((d) => !d.dead);
    // seals: what the foe lost while it was sealed; at the end, the burst
    for (const [f, s] of S.seals) {
      if (!f || f.dead) { S.seals.delete(f); continue; }
      if (f.hp < s.hp) s.store += s.hp - f.hp; s.hp = f.hp;
      if (s.until <= t) {
        S.seals.delete(f);
        const amt = Math.min(s.cap, s.store * .25);
        s.onBurst?.(amt);
        if (amt > 0 && alive(f)) { try { f.damage(amt, f.pos, { skill: true, knock: 0, el: 'shadow' }); } catch { /* */ } S.stats.sealBursts++; }
      }
    }
    // traps
    for (const tr of S.traps) if (!tr.done) { if (tr.until <= t) { tr.done = true; tr.onEnd?.(); } else tr.check?.(); }
    S.traps = S.traps.filter((x) => !x.done);
    if (S.legion && (S.legion.until <= t || S.legion.c.done)) { S.legion.onEnd?.(); S.legion = null; }
    if (S.nyx) { if (S.nyx.until <= t || !g.player) S.nyx = null; else S.nyx.tick?.(dt); }
    if ((acc -= dt) <= 0) { acc = 1; for (const f of [...S.looks.keys()]) if (!f || f.dead) S.looks.delete(f); for (const f of [...S.venomOf.keys()]) if (!alive(f)) S.venomOf.delete(f); }
  } });
  wrapCore();
  return S;
}
