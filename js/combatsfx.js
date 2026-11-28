// Roy 11.11 (SerpentsOath_Complete_Combat_SFX.zip + its INTEGRATION_GUIDE, "check on a few monsters whether everything written
// here works"): the combat sound PACK, behind a flag. Off (the default) nothing here is installed and every sound is exactly
// as before. On (?sfx=pack, and always in the SFX lab ?sfxlab=1, js/sfxlab.js) her basic blows play the pack's recorded layers
// instead of the synthesised ones, the guide's event model on top of the game's own events:
//   swing      the weapon family's swing_01 when a basic move starts (Player.startMove), and for each further blade of a move
//              (the dagger's and the pairs' second / third blades); also on a MISS (the old 'wc_miss' tail is not added)
//   bow        the swing (the string's release) when the arrow is loosed (jobarms.js fire: 'bow_twang'), the impact only when the
//              arrow lands (jobarms.js land -> g.basicHit); the draw creak (bow_draw) stays the game's
//   hit        a basic blow that lands (Enemy.damage took hp): impact_by_material[monster.material] + the monster's body_contact
//              + its hurt (+28 ms); the game's hit_<kind> / mon_hurt / dv_hit / dv_knock for that blow are held back
//   kill       the killing blow: impact + body_contact + death (+35 ms), no hurt; death plays ONCE per monster (Enemy.die)
//   blocked    a blow that took no hp (a guard, an aspis, MISS by level, immune): nothing from the pack; the game's sounds play
//   DoT        a burn / poison tick (o.dot, o.tick) never plays the pack's hurt
// Skills, monsters' own attacks, allies and anything not mapped keep the game's sounds (the guide: "never silently substitute
// an unrelated monster"). Mixing: the guide's gains, +-3.5 % pitch and +-1.5 dB jitter, at most 3 overlapping hurt voices per
// monster, the engine's sfx bus (volume slider, mutes, "reduce intense"), its distance law (audio.js _spatial: quieter, duller,
// to one side, silent past 40 m) and its voice ceiling. Only the files the lab needs are shipped (audio/combat/, PACK_SHIPPED
// below); a mapped monster or family whose files are not shipped falls back to the game's sounds and is counted as missing.
import { audio } from './audio.js';
import { Enemy, Player, ETYPES } from './entities.js';
import { catOf } from './catalog.js';
import { BESTIARY } from './bestiary.js';
import { FISTS } from './weapons.js';
import { isOnline } from './mode.js';

export const PACK_BASE = "audio/combat/";
const Q = typeof location < "u" ? location.search : "";
export const packOn = (t = Q) => !/[?&]sfx=old(&|$)/.test(t) || /[?&]sfxlab=1(&|$)/.test(t);
export const PACK_SHIPPED = { weapons: ["sword1", "axe2", "spear2", "dagger", "bow", "staff"], materials: ["fur", "bone", "metal", "flesh"], monsters: ["boar_44c3e45", "wolf_279ede0", "skeleton_6ab48f7", "bronze_automaton_0f1aee3", "cyclops_1a1ea04"] };
export const PACK_MIX = { swing: 0.55, impact: 0.4, body: 0.23, hurt: 0.4, death: 0.55, zbang: 0.3, hurtDelay: 0.028, deathDelay: 0.035, pitch: 0.035, db: 1.5, hurtMax: 3, reach: 40, master: 1 };
const FAMILY_GAIN = { sword1: 0.65 };
// Roy 25.11 ("the sound of the thief's weapon should have less bass, more like a light weapon"): the pack's dagger files are as
// low as a sword's (a fifth of the swing and half of a blow on flesh or fur lies under 400 Hz) and every blow adds the pack's
// thump (makeZbang: a sine falling from 150 to 48 Hz), which for a dagger was 28% of the blow's energy under 200 Hz. The dagger
// family alone (the rogue's daggers, one or two; online only: the campaign has no dagger) is played lighter: its swing and its
// blow a little faster and higher (rate), with the lows cut (hp: a high-pass, Hz), and the thump shorter, higher and quieter
// (zbRate / zbGain / zbHp); swing / impact: the levels that keep it about as loud as before. The monster's own sounds (body,
// hurt, death) and every other weapon family are untouched.
export const FAMILY_TONE = { dagger: { rate: 1.18, hp: 420, swing: 1.05, impact: 1.1, zbRate: 1.6, zbGain: 0.6, zbHp: 160 } };
// Roy 27.11 ("the attack sounds need handling so they sound less like a gunshot"; the campaign): a blow was a boom with a hard
// edge: the pack's impact file (half its energy under 400 Hz, its peak 17 dB over its level within 8 ms) on the pack's thump
// (makeZbang: a sine falling to 48 Hz with a click, a noise burst and a 1.9 kHz ping, on its first millisecond). In the
// campaign every weapon family's blow is played softer: the impact faded in over att seconds, through eq (the lows shelved
// down, a dip where a metal or bone blow cracks, 2-5 kHz), the highs over lp rolled off, the lows under hp cut, and a
// little louder (impact) to keep its level; the thump made without its click and with a slower rise (makeZbang soft),
// quieter (zbGain) and above zbHp; the swing (the swish before the blow) a little fuller (swing). Each family keeps its own
// files, rates and levels against the others; the monsters' own sounds (body, hurt, death) are untouched. Online (and
// FAMILY_TONE's dagger) as before; ?softhit=0: the campaign as before.
export const CAMPAIGN_TONE = { att: 0.008, eq: [["lowshelf", 280, 0.707, -7], ["peaking", 3200, 0.9, -6]], comp: [-34, 4, 0.002, 0.09, 0.6], lp: 6000, hp: 90, impact: 1.9, swing: 1.25, zbGain: 0.3, zbHp: 110, zbSoft: true };
const softOn = (t = Q) => !isOnline() && !/[?&]softhit=0(&|$)/.test(t);
const toneOf = (f) => FAMILY_TONE[f] || (softOn() ? CAMPAIGN_TONE : null);
const HEFT = { fists: 0.5, dagger: 0.55, rogPair: 0.6, wand: 0.4, staff: 0.6, bow: 0.5, greatbow: 0.65, sword1: 0.7, dualSword: 0.75, spear2: 0.8, axe1: 0.85, dualAxe: 0.9, sword2: 1, axe2: 1.1 };
const BUF_MAX = 160;
export const PACK_ALIAS = { giant_erymanthos: "The Erymanthian Boar", giant_polyphemos: "Polyphemus", giant_lykaon: "Lykaon", giant_talos: "Talos", giant_colossus: "The Wandering Colossus", giant_knight: "The Knight Who Found Peace", heifer: "Damalis' Heifer", krakenArm: "Kraken's arm (x8)" };
const MATERIAL_GUESS = [[/skelet|bone|lich|skull/i, "bone"], [/automat|bronze|iron|talos|armou?r|knight/i, "metal"], [/golem|stone|rock|statue|colossus|crystal/i, "stone"], [/crab|beetle|scorp|shell|isopod|tortoise|turtle|wasp|hornet|ant\b|spider/i, "shell"], [/ghost|shade|spirit|wraith|phantom|eidolon|spectre|specter|keres/i, "spirit"], [/ooze|slime|jelly|bog|mound/i, "slime"], [/wolf|boar|bear|lion|fox|hound|dog|goat|stag|hind|deer|badger|lynx/i, "fur"]];
const materialOf = (t1) => (MATERIAL_GUESS.find(([e]) => e.test(String(t1))) || [0, "flesh"])[1];
const STYLE_FAMILY = { blade: "sword1", twohand: "sword2", polearm: "spear2", spear: "spear2", dual: "dualSword", dagger: "dagger", bow: "bow", greatbow: "greatbow", wand: "wand", staff: "staff", bowmelee: "bow" };
const HIT_NAMES = /^(hit_(?!crit$)[a-z0-9_]+|hit|crit|mon_hurt|dv_hit_[a-z_]+|dv_knock_[a-z_]+|dv_die_[a-z_]+)$/;
const IMPACT_NAMES = /^(hit_(?!crit$)[a-z0-9_]+|hit|crit)$/;
const DIE_NAMES = /^dv_die_[a-z_]+$/;
const norm = (t2) => String(t2 || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const viaScripts = () => typeof location < "u" && (location.protocol === "file:" || typeof window < "u" && window.SO_SFX_SCRIPTS === true);
const scriptOf = () => "pack.js";
const scriptLoads = /* @__PURE__ */ new Map();
function loadScript(t3) {
  let e1 = scriptLoads.get(t3);
  return e1 || (e1 = new Promise((a, o) => {
    let s = document.createElement("script");
    s.src = PACK_BASE + t3, s.async = true, s.onload = () => {
      s.remove(), a();
    }, s.onerror = () => {
      s.remove(), o(new Error("sfx script " + t3));
    }, document.head.appendChild(s);
  }).finally(() => scriptLoads.delete(t3)), scriptLoads.set(t3, e1), e1);
}
async function fetchBytes(t4) {
  if (!viaScripts()) {
    let n = await fetch(PACK_BASE + t4);
    if (!n.ok) throw new Error(String(n.status));
    return n.arrayBuffer();
  }
  let e2 = window.SO_SFX || (window.SO_SFX = {});
  e2[t4] == null && await loadScript(scriptOf(t4));
  let a1 = e2[t4];
  if (a1 == null) throw new Error("not in " + scriptOf(t4));
  let o1 = atob(a1), s1 = new Uint8Array(o1.length);
  for (let n1 = 0; n1 < o1.length; n1++) s1[n1] = o1.charCodeAt(n1);
  return s1.buffer;
}
async function fetchManifest() {
  return viaScripts() ? (window.SO_SFX_MANIFEST || await loadScript(scriptOf()), window.SO_SFX_MANIFEST) : (await fetch(PACK_BASE + "manifest.json")).json();
}
function makeZbang(t5, soft = false) {
  let e3 = t5.sampleRate, a2 = Math.round(e3 * 0.11), o2 = new Float32Array(a2), s2 = 0, n2 = 0, r = 0;
  for (let l = 0; l < a2; l++) {
    let c = l / e3, h = 48 + 102 * Math.exp(-c / 0.022);
    s2 += 2 * Math.PI * h / e3;
    let f = Math.sin(s2) * Math.min(1, c / (soft ? 6e-3 : 12e-4)) * Math.exp(-c / 0.034), d = Math.random() * 2 - 1, u = d - n2;
    n2 = d;
    let p = soft ? 0 : u * Math.exp(-c / 9e-4) * 0.5 + Math.sin(2 * Math.PI * 1900 * c) * Math.exp(-c / 16e-4) * 0.3; // (soft: no click)
    o2[l] = f * 0.9 + p, r = Math.max(r, Math.abs(o2[l]));
  }
  for (let l1 = 0; l1 < a2; l1++) o2[l1] *= 0.9 / (r || 1);
  for (let l2 = a2 - Math.round(e3 * 0.01); l2 < a2; l2++) o2[l2] *= (a2 - l2) / (e3 * 0.01);
  let i = t5.createBuffer(1, a2, e3);
  return i.getChannelData(0).set(o2), i;
}
class Pack {
  constructor(e4) {
    this.g = e4, this.man = null, this.byName = /* @__PURE__ */ new Map(), this.bufs = /* @__PURE__ */ new Map(), this.typeMap = /* @__PURE__ */ new Map(), this.log = [], this.missing = /* @__PURE__ */ new Set(), this.ctx = { basic: 0, start: 0, upd: null, dmg: null, shot: 0 }, this.hurtEnd = /* @__PURE__ */ new WeakMap(), this.hits = 0, this.mix = PACK_MIX, this.ready = this.load();
  }
  async load() {
    try {
      this.man = await fetchManifest();
      for (let e5 of this.man.monsters) this.byName.has(norm(e5.name)) || this.byName.set(norm(e5.name), e5);
      return this.typeMap.clear(), true;
    } catch (e6) {
      return console.warn("[sfx pack] manifest", e6), false;
    }
  }
  nameOf(e7) {
    let a3 = ETYPES[e7] || {};
    return BESTIARY[e7]?.name?.en || a3.name && (a3.name.en || (typeof a3.name == "string" ? a3.name : "")) || "";
  }
  keysOf(e8) {
    return [PACK_ALIAS[e8], this.nameOf(e8), String(e8).replace(/([a-z])([A-Z])/g, "$1 $2")].filter(Boolean);
  }
  monster(e9) {
    if (!this.man) return null;
    if (this.typeMap.has(e9)) return this.typeMap.get(e9);
    let a4 = null;
    for (let o3 of this.keysOf(e9)) if (a4 = this.byName.get(norm(o3))) break;
    return this.typeMap.set(e9, a4 || null), a4 || null;
  }
  family(e10 = this.g.hero) {
    if (!e10 || e10.weapon === FISTS || !e10.weapon) return "fists";
    let a5 = catOf(e10.weapon);
    if (a5 && this.man?.weapons?.[a5]) return a5;
    let o4 = e10.W?.baseStyle || e10.W?.style, s3 = STYLE_FAMILY[o4] || "sword1";
    return !this.man || this.man.weapons?.[s3] ? s3 : "fists";
  }
  fgain(e11) {
    return FAMILY_GAIN[e11] ?? 1;
  }
  hitSet(e12) {
    let a6 = this.family(), o5 = this.man?.weapons?.[a6];
    if (!o5) return this.miss("weapon:" + a6), null;
    let s4 = this.monster(e12.type);
    if (!s4) {
      this.miss("monster:" + e12.type);
      let n3 = materialOf(e12.type);
      return { f: a6, m: null, mat: n3, impact: o5.impact_by_material[n3] || o5.impact_by_material.flesh };
    }
    return { f: a6, m: s4, mat: s4.material, impact: o5.impact_by_material[s4.material] };
  }
  miss(e13) {
    this.missing.has(e13) || (this.missing.add(e13), this.missing.size < 40 && console.info("[sfx pack] not in the pack (game sound kept):", e13));
  }
  buf(e14) {
    let a7 = this.bufs.get(e14);
    if (a7) return this.bufs.delete(e14), this.bufs.set(e14, a7), a7;
    let o6 = audio.ctx;
    if (!o6 || !e14) return null;
    if (a7 = { buf: null, p: null, done: false }, this.bufs.set(e14, a7), a7.p = fetchBytes(e14).then((s5) => new Promise((n4) => {
      try {
        let r1 = o6.decodeAudioData(s5, n4, () => n4(null));
        r1 && r1.catch && r1.catch(() => n4(null));
      } catch {
        n4(null);
      }
    })).then((s6) => (a7.buf = s6, a7.done = true, s6 || this.miss("decode:" + e14), s6), () => (a7.done = true, this.miss("file:" + e14), null)), this.bufs.size > BUF_MAX) for (let [s7, n5] of this.bufs) {
      if (this.bufs.size <= BUF_MAX) break;
      n5.done && s7 !== e14 && this.bufs.delete(s7);
    }
    return a7;
  }
  preload(e15 = PACK_SHIPPED) {
    if (!this.man || !audio.ctx) return false;
    for (let a8 of e15.weapons) {
      let o7 = this.man.weapons[a8];
      if (o7) {
        this.buf(o7.swing);
        for (let s8 of e15.materials) this.buf(o7.impact_by_material[s8]);
      }
    }
    for (let a9 of this.man.monsters) e15.monsters.includes(a9.id) && (this.buf(a9.hurt), this.buf(a9.death), this.buf(a9.body_contact));
    return true;
  }
  prefetch(e16 = 45, a10 = 24) {
    let o8 = this.g, s9 = o8.player;
    if (!this.man || !audio.ctx || !s9) return 0;
    let n6 = this.family(), r2 = this.man.weapons[n6];
    r2 && this.buf(r2.swing);
    let i1 = 0, l3 = /* @__PURE__ */ new Set();
    for (let c1 of o8.enemies || []) {
      if (i1 >= a10) break;
      if (!c1 || c1.dead || l3.has(c1.type) || Math.hypot(c1.pos.x - s9.pos.x, c1.pos.z - s9.pos.z) > e16) continue;
      l3.add(c1.type), i1++;
      let h1 = this.monster(c1.type), f1 = h1 ? h1.material : materialOf(c1.type);
      r2 && this.buf(r2.impact_by_material[f1]), h1 && (this.buf(h1.body_contact), this.buf(h1.hurt), this.buf(h1.death));
    }
    return i1;
  }
  busOf(e17) {
    if (this.bus && this.busCtx === e17.ctx) return this.bus;
    let a11 = e17.ctx.createDynamicsCompressor();
    a11.threshold.value = -14, a11.knee.value = 6, a11.ratio.value = 8, a11.attack.value = 2e-3, a11.release.value = 0.12;
    let o9 = e17.G(1);
    return o9.connect(a11), a11.connect(e17.sfx), this.bus = o9, this.comp = a11, this.busCtx = e17.ctx, o9;
  }
  zbang(soft = false) {
    let e18 = audio.ctx;
    if (soft) return e18 ? ((!this.zbS || this.zbSCtx !== e18) && (this.zbS = makeZbang(e18, true), this.zbSCtx = e18), this.zbS) : null;
    return e18 ? ((!this.zb || this.zbCtx !== e18) && (this.zb = makeZbang(e18), this.zbCtx = e18), this.zb) : null;
  }
  play(e19, a12, o10, s10 = {}) {
    let n7 = this.g, r3 = { t: +(n7.time || 0).toFixed(3), ev: e19, path: a12, fam: s10.fam || null, mon: s10.mon || null, mat: s10.mat || null, id: s10.id ?? null, ok: false, gain: +o10.toFixed(4) };
    this.log.push(r3), this.log.length > 200 && this.log.shift(), this.onEvent?.(r3);
    let i2 = audio, l4 = i2.ctx;
    if (!l4 || !i2.sfx || !a12 && !s10.buffer) return r3;
    let c2 = o10 * this.mix.master * Math.pow(10, (Math.random() * 2 - 1) * this.mix.db / 20), h2 = 0, f2 = 0;
    if (s10.pos) {
      let g = i2._spatial(s10.pos, this.mix.reach);
      if (!g) return r3.far = true, r3;
      c2 *= g.g, h2 = g.pan, f2 = g.lp;
    }
    i2.opt?.reduce && (e19 === "death" || e19 === "impact" || e19 === "zbang") && (c2 *= 0.75);
    let d1 = l4.currentTime;
    if (i2._prune?.(d1), i2.active && i2.active.length >= 28) return r3.capped = true, r3;
    let u1 = s10.buffer ? { buf: s10.buffer } : this.buf(a12);
    if (!u1) return r3;
    let p1 = (s10.rate || 1) * (1 + (Math.random() * 2 - 1) * this.mix.pitch), m = (g1) => {
      if (!g1) return;
      let y = i2.S(g1, false, p1), b = i2.G(c2), w = b;
      if (y.connect(b), s10.hp) {
        let v0 = i2.F("highpass", s10.hp, 0.707);
        w.connect(v0), w = v0;
      }
      if (s10.eq) for (let [ty, fq, qq, gd] of s10.eq) { // (CAMPAIGN_TONE: the thump's lows and the crack's band lowered)
        let v3 = i2.F(ty, fq, qq);
        v3.gain.value = gd, w.connect(v3), w = v3;
      }
      if (s10.comp) { // (CAMPAIGN_TONE: the blow's peak held down against its body: a lower crest, a rounder hit)
        let v5 = l4.createDynamicsCompressor();
        v5.threshold.value = s10.comp[0], v5.ratio.value = s10.comp[1], v5.attack.value = s10.comp[2], v5.release.value = s10.comp[3], v5.knee.value = 6, w.connect(v5), w = v5;
        let v6 = i2.G(s10.comp[4] ?? 1); w.connect(v6), w = v6; // (its output level)
      }
      if (s10.lp && !(f2 && f2 <= s10.lp)) {
        let v4 = i2.F("lowpass", s10.lp, 0.6);
        w.connect(v4), w = v4;
      }
      if (f2) {
        let v = i2.F("lowpass", f2, 0.6);
        w.connect(v), w = v;
      }
      if (h2) {
        let v1 = i2.P(h2);
        w.connect(v1), w = v1;
      }
      w.connect(this.busOf(i2));
      let x = l4.currentTime + 4e-3 + (s10.delay || 0);
      s10.att && (b.gain.setValueAtTime(0, x), b.gain.linearRampToValueAtTime(c2, x + s10.att)); // (CAMPAIGN_TONE: a slower rise)
      y.start(x);
      let k = x + g1.duration / p1;
      i2.active?.push(k), r3.ok = true, r3.dur = +(g1.duration / p1).toFixed(3), s10.hurtOf && this.hurtEnd.set(s10.hurtOf, [...(this.hurtEnd.get(s10.hurtOf) || []).filter((v2) => v2 > l4.currentTime), k]), y.onended = () => {
        try {
          w.disconnect(), b.disconnect();
        } catch {
        }
      };
    };
    return u1.buf ? m(u1.buf) : u1.p.then((g2) => {
      l4.currentTime - d1 < 0.15 && m(g2);
    }), r3;
  }
  swing(e20 = "swing") {
    let a13 = this.family(), o11 = this.man?.weapons?.[a13];
    let T = toneOf(a13);
    return o11 ? (this.play(e20, o11.swing, this.mix.swing * this.fgain(a13) * (T?.swing ?? 1), { fam: a13, rate: T?.rate, hp: T === CAMPAIGN_TONE ? void 0 : T?.hp }), true) : (this.miss("weapon:" + a13), false);
  }
  hit(e21, a14, o12) {
    this.hits = (this.hits || 0) + 1;
    let s11 = this.fgain(a14.f), n8 = HEFT[a14.f] ?? 0.7, r4 = { fam: a14.f, mon: a14.m ? a14.m.name : String(e21.type), mat: a14.mat, pos: e21.pos, id: e21._pkId || (e21._pkId = ++Pack.n) };
    let T = toneOf(a14.f);
    if (this.play("impact", a14.impact, this.mix.impact * s11 * (T?.impact ?? 1), { ...r4, rate: T?.rate, hp: T?.hp, att: T?.att, eq: T?.eq, comp: T?.comp, lp: T?.lp }), this.play("zbang", null, this.mix.zbang * n8 * s11 * (o12 ? 1.15 : 1) * (T?.zbGain ?? 1), { ...r4, buffer: this.zbang(!!T?.zbSoft), rate: (T?.zbRate ?? 1) / (0.75 + 0.35 * n8), hp: T?.zbHp }), !a14.m) return;
    if (this.play("body", a14.m.body_contact, this.mix.body, r4), o12) {
      e21._pkDeath || (e21._pkDeath = true, this.play("death", a14.m.death, this.mix.death, { ...r4, delay: this.mix.deathDelay }));
      return;
    }
    let i3 = audio.ctx;
    if ((i3 ? (this.hurtEnd.get(e21) || []).filter((c3) => c3 > i3.currentTime) : []).length >= this.mix.hurtMax) {
      this.log.push({ t: +(this.g.time || 0).toFixed(3), ev: "hurt-capped", mon: a14.m.name, id: r4.id });
      return;
    }
    this.play("hurt", a14.m.hurt, this.mix.hurt, { ...r4, delay: this.mix.hurtDelay, hurtOf: e21 });
  }
  death(e22) {
    if (e22._pkDeath) return true;
    let a15 = this.monster(e22.type);
    return a15 ? (e22._pkDeath = true, this.play("death", a15.death, this.mix.death, { mon: a15.name, mat: a15.material, pos: e22.pos, id: e22._pkId || (e22._pkId = ++Pack.n) }), true) : false;
  }
  note(e23, a16 = {}) {
    let o13 = { t: +(this.g.time || 0).toFixed(3), ev: e23, ...a16 };
    this.log.push(o13), this.log.length > 200 && this.log.shift(), this.onEvent?.(o13);
  }
}
Pack.n = 0;
// installs the pack's hooks (main.js, only when packOn())
export function installCombatSfx(t6) {
  if (t6.sfxPack) return t6.sfxPack;
  let e24 = new Pack(t6);
  t6.sfxPack = e24;
  let a17 = e24.ctx, o14 = (c4) => {
    try {
      return c4();
    } catch (h3) {
      o14.w || (o14.w = 1, console.warn("combatsfx", h3));
      return;
    }
  };
  e24.orig = audio.sfxPlay, audio.sfxPlay = function(c5, h4) {
    let f3 = t6.player, d2 = a17.dmg;
    if (d2) {
      if (d2.set && (d2.set.m ? HIT_NAMES : IMPACT_NAMES).test(c5)) {
        d2.held.push([c5, h4]);
        return;
      }
      if (d2.dieOnly && DIE_NAMES.test(c5)) {
        d2.held.push([c5, h4]);
        return;
      }
    }
    if (!(a17.basic && (c5 === "bow_twang" || c5 === "wand_cast") && o14(() => e24.swing("release"))) && !((c5 === "arrow_hit" || c5 === "orb_hit") && performance.now() - (e24.shotAt ?? -1e9) < 8) && !(a17.basic && c5 === "wc_miss" && a17.whiff && (e24.note("miss", { fam: e24.family() }), e24.man?.weapons?.[e24.family()])) && !(a17.start && f3 && !f3.style?.ranged && o14(() => e24.swing("swing")))) {
      if (a17.upd && !a17.start && !a17.basic && !d2 && f3 && a17.upd === f3 && f3.atk >= 0 && !f3.style?.ranged) {
        let u2 = f3.W?.style, p2 = f3.move;
        if ((c5 === "wh_" + u2 || p2 && c5 === p2.sfx || c5 === "wh_charge" && f3.charged) && o14(() => e24.swing("swing"))) return;
      }
      return e24.orig.call(this, c5, h4);
    }
  };
  let s12 = Player.prototype;
  if (!s12._packHooked) {
    s12._packHooked = true;
    let c6 = s12.startMove, h5 = s12.update;
    s12.startMove = function(...f4) {
      if (this !== t6.player) return c6.apply(this, f4);
      a17.start++;
      try {
        return c6.apply(this, f4);
      } finally {
        a17.start--;
      }
    }, s12.update = function(...f5) {
      if (this !== t6.player) return h5.apply(this, f5);
      let d3 = a17.upd;
      a17.upd = this;
      try {
        return h5.apply(this, f5);
      } finally {
        a17.upd = d3;
      }
    };
  }
  let n9 = t6.playerHit;
  n9 && (t6.playerHit = (c7, h6, f6, d4) => {
    if (c7 !== t6.player) return n9(c7, h6, f6, d4);
    let u3 = a17.whiff;
    a17.basic++, a17.whiff = !!(d4 && d4.close && !d4.list?.length) || !d4;
    try {
      return n9(c7, h6, f6, d4);
    } finally {
      a17.basic--, a17.whiff = u3;
    }
  });
  let r5 = t6.basicHit;
  r5 && (t6.basicHit = (...c8) => {
    a17.basic++;
    let h7 = e24.hits;
    try {
      return r5(...c8);
    } finally {
      a17.basic--, e24.hits > h7 && (e24.shotAt = performance.now());
    }
  });
  let i4 = Enemy.prototype;
  if (!i4._packHooked) {
    i4._packHooked = true;
    let c9 = i4.damage, h8 = i4.die;
    i4.damage = function(f7, d5, u4 = {}) {
      let p3 = typeof u4 == "boolean" ? { heavy: u4 } : u4 || {};
      if (!a17.basic || a17.dmg || this.dead || p3.dot || p3.tick || this.g !== t6) return c9.call(this, f7, d5, u4);
      let m1 = o14(() => e24.hitSet(this)) || null, g3 = a17.dmg = { set: m1, dieOnly: false, held: [] }, y1 = this.hp, b1;
      try {
        b1 = c9.call(this, f7, d5, u4);
      } finally {
        a17.dmg = null;
      }
      let w1 = this.hp < y1 || this.dead;
      if (m1 && w1) {
        if (o14(() => {
          e24.hit(this, m1, !!this.dead);
        }), !m1.m) for (let [x1, k1] of g3.held) IMPACT_NAMES.test(x1) || o14(() => e24.orig.call(audio, x1, k1));
      } else for (let [x2, k2] of g3.held) o14(() => e24.orig.call(audio, x2, k2));
      return m1 && !w1 && e24.note("blocked", { mon: m1.m ? m1.m.name : String(this.type), fam: m1.f }), b1;
    }, i4.die = function(...f8) {
      if (this.dead || this.g !== t6) return h8.apply(this, f8);
      if (a17.dmg && a17.dmg.set?.m) return h8.apply(this, f8);
      if (!e24.monster(this.type)) return h8.apply(this, f8);
      let u5 = a17.dmg, p4 = a17.dmg = { set: null, dieOnly: true, held: [] }, m2;
      try {
        m2 = h8.apply(this, f8);
      } finally {
        a17.dmg = u5;
      }
      return o14(() => e24.death(this)), m2;
    };
  }
  let l5 = () => {
    e24.man && audio.ctx && (o14(() => e24.prefetch()), t6.sfxLab && e24.preload());
  };
  return e24.ready.then(() => {
    l5(), e24.timer = setInterval(() => {
      (typeof document > "u" || !document.hidden) && l5();
    }, 1e3);
  }), e24;
}
