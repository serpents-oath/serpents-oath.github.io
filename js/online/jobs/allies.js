// BETA ONLINE JOBS, phase 7 (Roy's jobs spec 4.4, 11 "Asclepius", 12): her allies, for what a mage (or any later skill) does to
// them: heal, shield, cleanse, bless, raise. ONLINE ONLY: js/online/jobs/mage.js installs it (main.js, online mode).
// Who an ally is, three kinds, all seen through one handle { kind, id, pos {x, z}, hp, maxHp, dead, ref }:
//   self   she herself (g.player / g.hero)
//   peer   a member of her party near her (realtime.js rt.players(): same party_id, its x / z / hp / maxHp)
//   npc    a friendly figure a quest puts beside her (the healers' caravan, the villagers, the lost soul, the gate's
//          defenders): any object added with A.npcAdd({ pos, hp, maxHp, name, ... }); monsters strike it (g.allies)
// What is done to an ally is an effect { k, ... }:
//   heal {pct, over}           pct of its max HP (the caster's HealMult and crit already in); over: the overflow becomes a shield
//                              of up to that share of its max HP for 5 s (11 "Hand of Asclepius")
//   hot {pct, time, every}     pct over time, in ticks       mana {pct, time}    pct of max mana over time
//   shield {pct, time, cap}    a barrier of pct of max HP (cap: stacking up to it)
//   cleanse {n}                n debuffs off (slows, burns, poisons; Infinity: all)
//   immune {time}              no damage at all              shelter {time}      no debuffs (Panacea)
//   buff {id, power, ward, guard, speed, atkSpeed, crit, time, label, color}   a blessing (Hero.temp through skillbook.js bless)
//   cdr {pct}                  her running cooldowns cut by pct (not the ultimate)    cdRate {pct, time}  they run pct faster
//   save {kind, pct, safe, time}  once: the blow that would fell her leaves her (kind 'guard') at 1 HP or (kind 'rise') raises her
//                              at pct with safe s untouchable; time: how long it waits (0: until used)
//   revive {pct}               a fallen one stands up with pct of her HP
// A peer's effect goes to its owner as a signed zone message ('jb', realtime.js sendZone), and the owner takes it only from a
// member of her own party within 40 m: there it is applied by the same code as on herself. Nothing goes to the server.
import * as THREE from '../../three.module.min.js';
import { L } from '../../text.js';
import { t } from '../../i18n.js';
import { SKILLS } from '../../weapons.js';
import { bless } from '../../skillbook.js';
import { audio } from '../../audio.js';
import { isOnline } from '../../mode.js';

// realtime.js only online, and only once she has allies: the campaign never loads the realtime layer (mage.js, which imports
// this file, is in every build; tests/online_h.mjs 7a)
let rt = null;
const rtReady = isOnline() ? import('../realtime.js').then((m) => { rt = m.rt; return rt; }).catch(() => null) : Promise.resolve(null);

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const play = (n, o) => { try { audio.sfxPlay(n, typeof o === 'number' ? { vol: o } : o); } catch { /* audio not started */ } };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const RECV_R = 40; // m: an effect from a party member further than this is not taken

export function installAllies(g) {
  if (g.mageAllies) return g.mageAllies;
  const now = () => g.time || 0;
  const npcs = new Set();
  // her own running effects (the receiver's side)
  const S = { shield: null, hots: [], saves: [], shelter: -1, cdRate: null, immune: -1, mana: [] };
  const net = () => { try { return rt.status === 'on'; } catch { return false; } };
  const myParty = () => { try { return rt.myState?.()?.party_id || null; } catch { return null; } };
  const peers = () => { try { const P = myParty(); if (!P) return []; return [...(rt.players?.() || new Map()).values()].filter((x) => x.party_id === P && x.character_id); } catch { return []; } };

  // ---------------------------------------------------------------- who
  const selfH = () => { const p = g.player, H = g.hero; return p && H ? { kind: 'self', id: 'self', pos: p.pos, hp: H.hp, maxHp: H.maxHp, dead: !!p.dead, ref: p } : null; };
  const npcH = (n) => ({ kind: 'npc', id: n.id || n.name?.en || 'npc', pos: n.pos, hp: n.hp, maxHp: n.maxHp, dead: !!n.dead, ref: n });
  const peerH = (x) => ({ kind: 'peer', id: x.character_id, pos: { x: x.x, y: g.world?.ground?.(x.x, x.z) ?? 0, z: x.z }, hp: x.hp ?? 1, maxHp: x.maxHp || 1, dead: (x.hp ?? 1) <= 0, ref: x, name: x.name });
  // every ally within r of at (default: her), the living ones (dead: true the fallen ones too, 'only' just them)
  function list({ r = 15, at = null, self = true, peer = true, npc = true, dead = false } = {}) {
    const c = at || g.player?.pos; if (!c) return [];
    const out = [];
    const ok = (h) => h && (dead === 'only' ? h.dead : dead || !h.dead) && flat(h.pos, c) <= r;
    if (self) { const h = selfH(); if (ok(h)) out.push(h); }
    if (npc) for (const n of npcs) { if (n.gone) { npcs.delete(n); continue; } const h = npcH(n); if (ok(h)) out.push(h); }
    if (peer) for (const x of peers()) { const h = peerH(x); if (ok(h)) out.push(h); }
    return out;
  }
  const ratio = (h) => (h.maxHp > 0 ? h.hp / h.maxHp : 1);
  const lowest = (o = {}) => list(o).sort((a, b) => ratio(a) - ratio(b) || (a.kind === 'self') - (b.kind === 'self'))[0] || null;
  // the nearest ally that is not her (a peer or a quest's figure); else herself
  const other = (o = {}) => { const me = g.player?.pos; const l = list({ ...o, self: false }).sort((a, b) => flat(a.pos, me) - flat(b.pos, me)); return l[0] || (o.selfOk === false ? null : selfH()); };
  const fallen = (o = {}) => { const me = g.player?.pos; return list({ ...o, self: false, dead: 'only' }).sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0] || null; };

  // ---------------------------------------------------------------- doing it
  function apply(h, fx, from = null) {
    if (!h || !fx) return false;
    if (h.kind === 'self') return applySelf(fx, from);
    if (h.kind === 'npc') return applyNpc(h.ref, fx);
    if (h.kind === 'peer') { // to its owner; what she sees here is the look
      if (net()) try { rt.sendZone('jb', { to: h.id, ...fx }); } catch { /* offline */ }
      look(h.pos, fx, true);
      return true;
    }
    return false;
  }
  const many = (hs, fx, from) => { for (const h of hs) apply(h, typeof fx === 'function' ? fx(h) : fx, from); return hs.length; };

  // the look of an effect on someone (a ring, motes in its colour, a number over her own head)
  const COLOR = { heal: '#8affa0', hot: '#8affa0', shield: '#ffe08a', cleanse: '#e8fff8', immune: '#fff2b0', shelter: '#fff2b0', buff: '#ffd24a', mana: '#6ab8ff', cdr: '#ffc8f0', cdRate: '#ffc8f0', save: '#ff8a2a', revive: '#ffffff' };
  function look(pos, fx, far) {
    const c = COLOR[fx.k] || '#ffffff', y = (pos.y ?? g.world?.ground?.(pos.x, pos.z) ?? 0);
    g.fx?.spawn?.(V3(pos.x, y + 1.1, pos.z), far ? 10 : 14, { colors: [c, '#ffffff'], speed: 2, life: .7, gravity: -2.5, size: .12, spread: .6 });
    if (far) g.skillFx?.ring?.(V3(pos.x, y, pos.z), { r0: .3, r1: 1.4, color: c, life: .45 });
  }

  // a figure of a quest (npc): its own hp, shield, guard, a save
  function applyNpc(n, fx) {
    if (!n || n.gone) return false;
    const t0 = now();
    switch (fx.k) {
      case 'heal': case 'hot': case 'revive': {
        if (n.dead && fx.k !== 'revive') return false;
        if (fx.k === 'revive') { if (!n.dead) return false; n.dead = false; n.hp = n.maxHp * (fx.pct || .4); n.onRevive?.(); }
        else if (fx.k === 'hot') { (n.hots ||= []).push({ per: (fx.pct || 0) / Math.max(1, Math.round((fx.time || 1) / (fx.every || 1))), left: Math.max(1, Math.round((fx.time || 1) / (fx.every || 1))), every: fx.every || 1, next: fx.every || 1 }); }
        else { const add = n.maxHp * (fx.pct || 0), room = n.maxHp - n.hp; n.hp = Math.min(n.maxHp, n.hp + add); if (fx.over && add > room) n.shield = { hp: Math.min(n.maxHp * fx.over, add - room), until: t0 + 5 }; g.floatAt?.(n.pos, Math.round(Math.min(add, room)), 'heal', 2.4); }
        n.onHeal?.(fx); break;
      }
      case 'shield': { const cur = n.shield && n.shield.until > t0 ? n.shield.hp : 0, cap = n.maxHp * (fx.cap || fx.pct); n.shield = { hp: Math.min(cap, cur + n.maxHp * fx.pct), until: t0 + (fx.time || 6) }; break; }
      case 'cleanse': n.slowT = 0; n.dots = []; break;
      case 'immune': n.inv = Math.max(n.inv || 0, fx.time || 1); break;
      case 'buff': if (fx.ward || fx.guard) n.guard = { k: Math.min(.9, (fx.ward || 0) + (fx.guard || 0)), until: t0 + (fx.time || 5) }; break;
      case 'save': n.save = { ...fx, until: fx.time ? t0 + fx.time : Infinity }; break;
      default: break;
    }
    look(n.pos, fx);
    return true;
  }
  // a blow on a quest figure: its immunity, guard, shield, save; true when it fell
  function hurtNpc(n, amount) {
    if (!n || n.dead) return false;
    const t0 = now();
    if ((n.inv || 0) > 0) return false;
    if (n.guard && n.guard.until > t0) amount *= 1 - n.guard.k;
    if (n.shield && n.shield.until > t0 && n.shield.hp > 0) { const a = Math.min(n.shield.hp, amount); n.shield.hp -= a; amount -= a; }
    n.hp -= amount; if (amount > 0) g.floatAt?.(n.pos, Math.max(1, Math.round(amount)), 'hurt', 2.3);
    if (n.hp <= 0) {
      const s = n.save; if (s && !s.used && s.until > t0) { s.used = true; n.hp = s.kind === 'rise' ? n.maxHp * (s.pct || .3) : 1; n.inv = s.safe || 0; look(n.pos, { k: 'save' }); g.floatAt?.(n.pos, L('קם שוב!', 'Rises again!'), 'exp', 2.6); return false; }
      n.hp = 0; n.dead = true; n.onDeath?.(); return true;
    }
    return false;
  }
  function tickNpcs(dt) {
    const t0 = now();
    for (const n of npcs) {
      if (n.gone) { npcs.delete(n); continue; }
      if ((n.inv || 0) > 0) n.inv -= dt;
      if (n.dead || !n.hots?.length) continue;
      for (let i = n.hots.length - 1; i >= 0; i--) { const h = n.hots[i]; h.next -= dt; if (h.next <= 0) { h.next += h.every; h.left--; const add = n.maxHp * h.per; n.hp = Math.min(n.maxHp, n.hp + add); g.floatAt?.(n.pos, Math.round(add), 'heal', 2.2); n.onHeal?.({ k: 'hot' }); } if (h.left <= 0) n.hots.splice(i, 1); }
      void t0;
    }
  }

  // ---------------------------------------------------------------- her side (an effect on herself, from her own cast or a peer)
  function applySelf(fx, from) {
    const p = g.player, H = g.hero; if (!p || !H) return false;
    const t0 = now();
    if (p.dead && fx.k !== 'revive') return false;
    switch (fx.k) {
      case 'heal': {
        const add = H.maxHp * (fx.pct || 0), room = Math.max(0, H.maxHp - H.hp);
        H.hp = Math.min(H.maxHp, H.hp + add); g.floatAt?.(p.pos, Math.max(1, Math.round(Math.min(add, room) || add)), 'heal', 2.2);
        if (fx.over && add > room) giveShield(Math.min(H.maxHp * fx.over, add - room), 5);
        play('heal_tick', .5); break;
      }
      case 'hot': { const n = Math.max(1, Math.round((fx.time || 1) / (fx.every || 1))); S.hots.push({ per: (fx.pct || 0) / n, left: n, every: fx.every || 1, next: fx.every || 1, over: fx.over || 0 }); break; }
      case 'mana': { const n = Math.max(1, Math.round((fx.time || 1) / .5)); S.mana.push({ per: (fx.pct || 0) / n, left: n, next: .5 }); break; }
      case 'shield': { const cur = S.shield && S.shield.until > t0 ? S.shield.hp : 0, cap = H.maxHp * (fx.cap || fx.pct); giveShield(Math.min(cap, cur + H.maxHp * fx.pct) - cur, fx.time || 6, cap); break; }
      case 'cleanse': cleanse(fx.n ?? 1); break;
      case 'immune': p.inv = Math.max(p.inv || 0, fx.time || 1); S.immune = Math.max(S.immune, t0 + (fx.time || 1)); break;
      case 'shelter': S.shelter = Math.max(S.shelter, t0 + (fx.time || 3)); cleanse(Infinity); break;
      case 'buff': {
        const base = H.stats.power - (H.temp?.power || 0), b = {};
        if (fx.power) b.power = fx.power * base;
        for (const k of ['ward', 'guard', 'speed', 'atkSpeed', 'crit']) if (fx[k]) b[k] = fx[k];
        if (g.skillFx) bless(g, 'jb_' + (fx.id || 'buff'), b, fx.time || 5, fx.color || '#ffd24a', fx.label ? t(fx.label) : null);
        break;
      }
      case 'cdr': for (const id of Object.keys(H.cds || {})) if (!SKILLS[id]?.ult && H.cds[id] > 0) H.cds[id] *= 1 - (fx.pct || 0); g.syncHud?.(true); break;
      case 'cdRate': S.cdRate = { k: fx.pct || 0, until: t0 + (fx.time || 5) }; break;
      case 'save': S.saves = S.saves.filter((s) => s.kind !== fx.kind); S.saves.push({ ...fx, until: fx.time ? t0 + fx.time : Infinity, used: false }); break;
      case 'revive': revive(fx.pct || .4); break;
      default: return false;
    }
    look(p.pos, fx);
    if (from) { const who = rt.players?.()?.get?.(from)?.name; if (who && (fx.k === 'revive' || fx.k === 'save')) g.ui?.toast?.(t(L(`${who} ${fx.k === 'revive' ? 'הקימה אותך' : 'הגנה עלייך'}`, `${who} ${fx.k === 'revive' ? 'raised you' : 'shielded you'}`)), 3000); }
    g.syncHud?.(); return true;
  }
  function giveShield(add, time, cap) {
    const H = g.hero, t0 = now(); if (!H || !(add > 0)) return;
    const cur = S.shield && S.shield.until > t0 ? S.shield.hp : 0;
    S.shield = { hp: Math.min(cap || Infinity, cur + add), max: Math.max(S.shield?.max || 0, cur + add), until: Math.max(S.shield?.until > t0 ? S.shield.until : 0, t0 + time) };
    g.floatAt?.(g.player.pos, `+${Math.round(add)}`, 'exp', 2.5);
  }
  function cleanse(n) {
    const p = g.player; let k = 0;
    if (k < n && p.snareT > 0) { p.snareT = 0; p.snare = 0; k++; }
    if (k < n && p.dots?.length) { const c = Math.min(p.dots.length, n - k); p.dots.splice(0, c); k += c; }
    if (k < n && (p.slowT || 0) > 0) { p.slowT = 0; k++; }
    return k;
  }
  // a fallen one stands up (the death card closes; she keeps what the fall already cost her)
  function revive(pct) {
    const p = g.player, H = g.hero; if (!p?.dead) return;
    const up = () => {
      try { g.ui?.closeOverlay?.('gameover'); } catch { /* not open yet */ }
      try { g.deathFx?.stop?.(); } catch { /* none */ }
      p.dead = false; H.hp = Math.max(1, H.maxHp * pct); p.inv = Math.max(p.inv || 0, 2); g.cutscene = false; g.musicAuto = true; g.syncHud?.(true);
      g.floatAt?.(p.pos, L('קמת!', 'Risen!'), 'exp', 2.8); play('heal_bloom', .8);
    };
    up();
    // (main.js onPlayerDeath shows its card a beat after the fall: if it comes after this, it goes too)
    let k = 0; g.updaters?.push({ fn: (dt) => { k += dt; if (typeof document !== 'undefined' && document.getElementById('gameover') && !p.dead) { try { g.ui?.closeOverlay?.('gameover'); } catch { /* */ } g.cutscene = false; } return k < 2.5; } });
  }
  // her damage: immunity, the shield after her guard (the items' hurt, as Mana Ward does), and a blinded foe's miss (Solar Flare)
  const D = Object.getOwnPropertyDescriptor(g, 'items');
  let items = D?.get ? null : g.items;
  const wrap = (v) => {
    if (!v || v._jbA) return; v._jbA = true;
    const hurt0 = v.hurt.bind(v);
    v.hurt = (amount, from) => {
      let a = hurt0(amount, from); const t0 = now();
      if (S.immune > t0) return 0;
      const sh = S.shield; if (sh && sh.until > t0 && sh.hp > 0 && a > 0) { const take = Math.min(sh.hp, a); sh.hp -= take; a -= take; S.hit = 1; }
      return a;
    };
  };
  wrap(D?.get ? D.get() : items);
  Object.defineProperty(g, 'items', { configurable: true, enumerable: true, get: () => (D?.get ? D.get() : items), set: (v) => { if (D?.set) D.set(v); else items = v; wrap(D?.get ? D.get() : v); } });
  // the blow that would fell her: a save (Chronos Guard on her: 1 HP; the Phoenix / the Staff: risen), before the campaign's own
  let hookedFx = null;
  const hookFx = () => {
    const fx = g.skillFx; if (!fx || hookedFx === fx) return; hookedFx = fx;
    const cd0 = fx.cheatDeath;
    fx.cheatDeath = function () {
      const t0 = now(), s = S.saves.find((x) => !x.used && x.until > t0), p = g.player, H = g.hero;
      if (s && p && H) {
        s.used = true; S.saves = S.saves.filter((x) => x !== s);
        p.dead = false; H.hp = s.kind === 'rise' ? Math.max(1, H.maxHp * (s.pct || .3)) : 1; if (s.safe) p.inv = Math.max(p.inv || 0, s.safe);
        look(p.pos, { k: 'save' }); g.skillFx?.ring?.(p.pos.clone(), { r0: .4, r1: 3, color: s.kind === 'rise' ? '#ff8a2a' : '#e8d8a0', life: .6 });
        g.floatAt?.(p.pos, s.kind === 'rise' ? L('קמה שוב!', 'Risen again!') : L('החזיקה מעמד!', 'Held on!'), 'exp', 2.9); play(s.kind === 'rise' ? 'rise_cry' : 'bell', .8);
        g.syncHud?.(true); return true;
      }
      return cd0 ? cd0.call(this) : false;
    };
  };
  // a blinded foe (Solar Flare) misses one blow in five (a boss one in ten: e._blindK): Player.damage is asked through the attacker near `from`
  const blindAt = (from) => { if (!from) return 0; for (const e of g.enemies || []) { if (e.dead || !(e._blind > now())) continue; if (Math.hypot(e.pos.x - from.x, e.pos.z - from.z) < (e.radius || .5) + 3.5) return e._blindK || .2; } return 0; };
  let hookedP = null;
  const hookP = () => {
    const p = g.player; if (!p || hookedP === p) return; hookedP = p;
    const dmg0 = p.damage;
    p.damage = function (amount, from, o = {}) { if (!o.tick && !o.pierce && Math.random() < blindAt(from)) { g.floatAt?.(this.pos, 'miss', 'miss', 2.2); return false; } return dmg0.call(this, amount, from, o); };
  };

  // every frame: her running effects
  g.updaters?.push({ fn: (dt) => {
    hookFx(); hookP(); tickNpcs(dt);
    const p = g.player, H = g.hero; if (!p || !H || p.dead) return;
    const t0 = now();
    for (let i = S.hots.length - 1; i >= 0; i--) {
      const h = S.hots[i]; h.next -= dt; if (h.next > 0) continue; h.next += h.every; h.left--;
      const add = H.maxHp * h.per, room = Math.max(0, H.maxHp - H.hp); H.hp = Math.min(H.maxHp, H.hp + add);
      if (h.over && add > room) giveShield(Math.min(H.maxHp * h.over, add - room), 5);
      g.floatAt?.(p.pos, Math.max(1, Math.round(Math.min(add, room) || add)), 'heal', 2.2); g.syncHud?.();
      if (h.left <= 0) S.hots.splice(i, 1);
    }
    for (let i = S.mana.length - 1; i >= 0; i--) { const m = S.mana[i]; m.next -= dt; if (m.next > 0) continue; m.next += .5; m.left--; H.mp = Math.min(H.maxMp, H.mp + H.maxMp * m.per); g.syncHud?.(); if (m.left <= 0) S.mana.splice(i, 1); }
    if (S.cdRate && S.cdRate.until > t0) for (const id of Object.keys(H.cds || {})) if (H.cds[id] > 0) H.cds[id] = Math.max(0, H.cds[id] - dt * S.cdRate.k);
    if (S.shelter > t0 && p.snareT > 0) { p.snareT = 0; p.snare = 0; }
    if (S.shield && (S.shield.until <= t0 || S.shield.hp <= 0)) S.shield = null;
    // the shield's look: a faint gold shell while it holds
    if (S.shield && Math.random() < dt * 6) g.fx?.spawn?.(V3(p.pos.x + (Math.random() - .5) * 1.2, p.pos.y + .4 + Math.random() * 1.6, p.pos.z + (Math.random() - .5) * 1.2), 1, { colors: ['#ffe08a', '#fff6d8'], speed: .3, life: .5, gravity: -.5, size: .08 });
  } });

  // ---------------------------------------------------------------- the network: a party member's effect on her
  rtReady.then((rt) => { if (rt) try {
    rt.onZone?.('jb', (msg, from) => {
      if (!msg || msg.to !== rt.meId?.() || typeof msg.k !== 'string') return;
      const P = myParty(), x = rt.players?.()?.get?.(from), p = g.player;
      if (!P || !x || x.party_id !== P || !p || flat({ x: x.x, z: x.z }, p.pos) > RECV_R) return; // (only her own party, near her)
      const fx = sane(msg); if (fx) applySelf(fx, from);
    });
  } catch { /* offline */ } });
  // what a message may ask (numbers clamped: a party member's page cannot make her a god)
  function sane(m) {
    const cl = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
    const K = { heal: 1, hot: 1, mana: 1, shield: 1, cleanse: 1, immune: 1, shelter: 1, buff: 1, cdr: 1, cdRate: 1, save: 1, revive: 1 };
    if (!K[m.k]) return null;
    const o = { k: m.k };
    if (m.pct != null) o.pct = cl(m.pct, 0, m.k === 'heal' ? 2.5 : 1);
    if (m.over != null) o.over = cl(m.over, 0, .2);
    if (m.cap != null) o.cap = cl(m.cap, 0, .5);
    if (m.time != null) o.time = cl(m.time, 0, 30);
    if (m.every != null) o.every = cl(m.every, .25, 5);
    if (m.n != null) o.n = m.n === 'all' ? Infinity : cl(m.n, 0, 9);
    if (m.safe != null) o.safe = cl(m.safe, 0, 3);
    if (m.k === 'save') o.kind = m.kind === 'rise' ? 'rise' : 'guard';
    if (m.k === 'buff') { for (const [k, hi] of [['power', .5], ['ward', .5], ['guard', .3], ['speed', .3], ['atkSpeed', .3], ['crit', .2]]) if (m[k] != null) o[k] = cl(m[k], 0, hi); o.id = String(m.id || 'buff').slice(0, 24); if (m.label && typeof m.label.he === 'string' && typeof m.label.en === 'string') o.label = { he: m.label.he.slice(0, 40), en: m.label.en.slice(0, 40) }; if (typeof m.color === 'string' && /^#[0-9a-f]{6}$/i.test(m.color)) o.color = m.color; }
    return o;
  }

  const A = {
    list, lowest, other, fallen, apply, many, look, hurtNpc, S,
    npcAdd: (n) => { n.allyOf = 'mage'; npcs.add(n); return n; },
    npcRemove: (n) => { npcs.delete(n); if (n) n.gone = true; },
    npcs: () => [...npcs],
    peers, myParty, shieldLeft: () => (S.shield && S.shield.until > now() ? S.shield.hp : 0),
    // (tests: the receiver's side, as a party member's message would reach it)
    _recv: (fx) => applySelf(sane(fx) || fx, null),
  };
  g.mageAllies = A;
  return A;
}
