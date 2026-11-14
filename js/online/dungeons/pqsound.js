// BETA ONLINE: PARTY DUNGEONS, the party quests' sounds: the new bosses' voices and tells, the arena and role cues (recovered from v1.121126).
import { audio, addSfx } from '../../audio.js';
import { BOSSES } from './data.js';

export function pqSfx(t, e = 1, a) {
  SFX_LOG.push(t), SFX_LOG.length > 80 && SFX_LOG.shift();
  try {
    audio?.sfxPlay?.(t, a ? { vol: e, pos: a } : { vol: e });
  } catch {
  }
}

export function registerPqSounds() {
  if (!registered) {
    registered = true;
    for (let [t, e] of Object.entries(VOICES)) addSfx(`pq_${t}_roar`, { rv: 0.7, duck: [0.55, 1.4], f(a, o) {
      let s = a.tone(o, { w: e.w, fc: [[0, e.f * 0.8], [0.35, e.f * 1.45], [1.5, e.f * 0.7]], a: 0.08, h: 0.7, d: 0.8, v: 0.42, filt: ["lowpass", e.lp, 1], am: [e.am, 0.6] });
      a.tone(o, { fc: [[0, e.f * 0.5], [1.5, e.f * 0.34]], a: 0.15, h: 0.8, d: 0.6, v: 0.34 }), growl(a, o, e, 1.5, 0.5), bell(a, o + 0.05, e, 0.22);
    } }), addSfx(`pq_${t}_hurt`, { rv: 0.25, gap: 0.2, f(a, o) {
      a.tone(o, { w: e.w, fc: [[0, e.f * 2.2], [0.22, e.f * 1.3]], a: 0.01, h: 0.06, d: 0.2, v: 0.3, filt: ["lowpass", e.lp * 1.6, 1], am: [e.am * 1.5, 0.5] }), growl(a, o, e, 0.22, 0.28, 1.6), bell(a, o, e, 0.1, 1.5);
    } }), addSfx(`pq_${t}_phase`, { rv: 0.6, duck: [0.6, 1], f(a, o) {
      for (let s = 0; s < 2; s++) a.tone(o + s * 0.42, { w: e.w, fc: [[0, e.f * (1 + s * 0.5)], [0.4, e.f * (1.5 + s * 0.6)]], a: 0.04, h: 0.25, d: 0.25, v: 0.36, filt: ["lowpass", e.lp * 1.3, 1], am: [e.am, 0.5] });
      a.tone(o, { fc: [[0, e.f * 0.5], [0.9, e.f * 0.5]], a: 0.1, h: 0.6, d: 0.4, v: 0.3 }), growl(a, o + 0.42, e, 0.7, 0.4, 1.3), bell(a, o + 0.84, e, 0.3, 2);
    } }), addSfx(`pq_${t}_death`, { rv: 0.8, duck: [0.5, 2.2], f(a, o) {
      a.tone(o, { w: e.w, fc: [[0, e.f * 1.5], [0.5, e.f * 1.1], [2.4, e.f * 0.36]], a: 0.05, h: 1.4, d: 1.1, v: 0.42, filt: ["lowpass", e.lp, 1], am: [e.am * 0.6, 0.7] }), a.tone(o + 0.2, { fc: [[0, e.f * 0.6], [2.2, e.f * 0.25]], a: 0.2, h: 1.2, d: 1, v: 0.34 }), growl(a, o, e, 2.4, 0.45, 0.7), bell(a, o, e, 0.2), bell(a, o + 1.2, e, 0.16, 0.5);
    } }), TELLS.forEach((a, o) => addSfx(`pq_${t}_t${o}`, { rv: 0.35, gap: 0.25, f(s, n) {
      let r = a.rep || 1, i = e.f * (a.thin ? 1.4 : 1);
      for (let l = 0; l < r; l++) {
        let c = n + l * (a.gap || 0);
        s.tone(c, { w: a.thin ? "sine" : e.w, fc: a.fc.map(([h, f]) => [h, i * f]), a: a.rep ? 5e-3 : 0.06, h: a.d * 0.5, d: a.d * 0.5, v: a.thin ? 0.2 : 0.32, filt: ["lowpass", e.lp * (a.thin ? 4 : 1.5), 1], am: a.trem ? [a.trem, 0.9] : [e.am, 0.35] }), a.sub && s.tone(c, { fc: [[0, e.f * 0.3], [a.d, e.f * 0.42]], a: 0.2, h: a.d * 0.5, d: 0.3, v: 0.4 });
      }
      growl(s, n, e, a.d * 0.8, 0.16, 1 + o * 0.25), o % 3 === 2 && bell(s, n, e, 0.14, 1 + o * 0.2);
    } }));
    addSfx("pq_ar_fall", { rv: 0.4, gap: 0.3, f(t, e) {
      t.tone(e, { fc: [[0, 1400], [0.9, 300]], a: 0.05, h: 0.5, d: 0.4, v: 0.16 }), t.nz(e, { type: "bandpass", fc: [[0, 2600], [0.9, 500]], q: 2, a: 0.1, h: 0.5, d: 0.3, v: 0.2 });
    } }), addSfx("pq_ar_crack", { rv: 0.5, gap: 0.3, f(t, e) {
      for (let a = 0; a < 4; a++) t.nz(e + a * 0.22 + Math.random() * 0.05, { type: "highpass", f: 1800, a: 2e-3, d: 0.09, v: 0.5 });
      t.tone(e, { fc: [[0, 90], [1, 50]], a: 0.1, h: 0.7, d: 0.3, v: 0.4 });
    } }), addSfx("pq_ar_drop", { rv: 0.6, duck: [0.6, 0.8], f(t, e) {
      t.nz(e, { buf: "brown", type: "lowpass", fc: [[0, 900], [0.8, 120]], a: 0.01, h: 0.3, d: 0.7, v: 0.9 }), t.tone(e, { fc: [[0, 80], [0.7, 30]], a: 0.01, h: 0.2, d: 0.6, v: 0.6 });
    } }), addSfx("pq_ar_rise", { rv: 0.5, gap: 1, f(t, e) {
      for (let a = 0; a < 3; a++) t.tone(e + a * 0.5, { w: "triangle", fc: [[0, 196], [0.4, 262]], a: 0.05, h: 0.2, d: 0.2, v: 0.3 });
      t.nz(e, { buf: "pink", type: "lowpass", fc: [[0, 300], [1.6, 1400]], a: 0.4, h: 1, d: 0.5, v: 0.35 });
    } }), addSfx("pq_ar_sweep", { rv: 0.6, gap: 1, duck: [0.6, 1.6], f(t, e) {
      t.tone(e, { w: "sawtooth", fc: [[0, 70], [2.6, 240]], a: 0.4, h: 1.8, d: 0.5, v: 0.3, filt: ["lowpass", 900, 1], am: [9, 0.8] }), t.nz(e, { buf: "pink", type: "bandpass", fc: [[0, 300], [2.6, 2e3]], q: 1.2, a: 0.6, h: 1.6, d: 0.5, v: 0.3 });
    } }), addSfx("pq_ar_blast", { rv: 0.7, duck: [0.5, 1], f(t, e) {
      t.nz(e, { buf: "brown", type: "lowpass", fc: [[0, 2400], [0.7, 200]], a: 5e-3, h: 0.2, d: 0.8, v: 1 }), t.tone(e, { fc: [[0, 120], [0.6, 36]], a: 5e-3, h: 0.15, d: 0.6, v: 0.6 });
    } }), addSfx("pq_ar_safe", { rv: 0.3, gap: 0.5, f(t, e) {
      t.tone(e, { fc: [[0, 520], [0.25, 780]], a: 0.01, h: 0.1, d: 0.3, v: 0.18 });
    } }), addSfx("pq_heal", { rv: 0.4, gap: 0.3, f(t, e) {
      for (let a = 0; a < 4; a++) t.tone(e + a * 0.45, { fc: [[0, 392 * (1 + a * 0.12)], [0.3, 440 * (1 + a * 0.12)]], a: 0.05, h: 0.15, d: 0.25, v: 0.16, vib: [6, 18] });
    } }), addSfx("pq_heal1", { rv: 0.4, gap: 0.2, f(t, e) {
      t.tone(e, { fc: [[0, 523], [0.3, 784]], a: 0.01, h: 0.1, d: 0.4, v: 0.22 }), t.tone(e + 0.08, { fc: [[0, 659], [0.3, 988]], a: 0.01, h: 0.1, d: 0.4, v: 0.16 });
    } }), addSfx("pq_fuse", { rv: 0.2, gap: 0.3, f(t, e) {
      for (let a = 0; a < 7; a++) t.tone(e + a * (0.2 - a * 0.02), { w: "square", f: 880 + a * 90, a: 2e-3, d: 0.06, v: 0.16 });
      t.nz(e, { type: "highpass", f: 4e3, a: 0.3, h: 0.6, d: 0.2, v: 0.12 });
    } }), addSfx("pq_block", { rv: 0.3, gap: 0.12, f(t, e) {
      t.tone(e, { w: "triangle", fc: [[0, 1250], [0.25, 1180]], a: 1e-3, d: 0.3, v: 0.22 }), t.tone(e, { w: "sine", f: 2090, a: 1e-3, d: 0.2, v: 0.1 }), t.nz(e, { type: "bandpass", f: 3e3, q: 3, a: 1e-3, d: 0.05, v: 0.3 });
    } }), addSfx("pq_plate", { rv: 0.3, gap: 0.15, f(t, e) {
      t.tone(e, { fc: [[0, 330], [0.2, 495]], a: 5e-3, h: 0.05, d: 0.3, v: 0.2 });
    } });
  }
}

export function bossVoice(t, e, a) {
  if (!e || !VOICES[a]) return;
  t.b !== e && (t.b = e, t.en = false, t.ph = e.ph || 0, t.part = null, t.st = e.state, t.f = e.frac?.() ?? 1, t.hurtT = 0, t.dead = false);
  let o = performance.now() / 1e3, s = { x: e.pos.x, z: e.pos.z };
  e.engaged && !t.en && pqSfx(`pq_${a}_roar`, 1, s), t.en = !!e.engaged, (e.ph || 0) > t.ph && pqSfx(`pq_${a}_phase`, 1, s), (e.ph || 0) < t.ph && (t.f = 1), t.ph = e.ph || 0;
  let n = e.part;
  if (n && n !== t.part && n.ph === "wind") {
    let i = tellOfPart(a, n.key);
    i && pqSfx(i, 0.9, s);
  } else if (!n && e.state === "wind" && t.st !== "wind") {
    let i = tellOfKind(a, typeof e.anim?.act == "string" ? e.anim.act : "") || `pq_${a}_t0`;
    pqSfx(i, 0.9, s);
  }
  t.part = n || null, t.st = e.state;
  let r = e.frac?.() ?? 1;
  r < t.f - 5e-4 && o > t.hurtT && e.engaged && (t.hurtT = o + 0.9, pqSfx(`pq_${a}_hurt`, 0.7, s)), t.f = r, (e.dyingT >= 0 || e.dead) && !t.dead && (t.dead = true, pqSfx(`pq_${a}_death`, 1, s));
}

const VOICES = { melanthos: { f: 92, w: "sawtooth", am: 27, lp: 900, nz: "bandpass", nf: 520, bell: 0 }, brontes: { f: 58, w: "square", am: 14, lp: 520, nz: "lowpass", nf: 300, bell: 220 }, thalasson: { f: 74, w: "triangle", am: 6, lp: 700, nz: "lowpass", nf: 900, bell: 0 }, asterion: { f: 66, w: "sawtooth", am: 19, lp: 640, nz: "bandpass", nf: 380, bell: 0 }, ananke: { f: 110, w: "sine", am: 3, lp: 2400, nz: "highpass", nf: 3200, bell: 660 } };

const TELLS = [{ fc: [[0, 1], [0.7, 2.1]], d: 0.75 }, { fc: [[0, 2.4], [0.7, 0.8]], d: 0.75 }, { fc: [[0, 1.5], [0.5, 1.5]], d: 0.22, rep: 2, gap: 0.3 }, { fc: [[0, 1.2], [0.9, 1.2]], d: 0.9, trem: 13 }, { fc: [[0, 0.5], [0.9, 0.75]], d: 1, sub: true }, { fc: [[0, 3], [0.8, 4.2]], d: 0.8, thin: true }, { fc: [[0, 1.8], [0.12, 1.3]], d: 0.13, rep: 3, gap: 0.2 }, { fc: [[0, 1], [0.4, 2.2], [0.8, 1]], d: 0.85 }];

const growl = (t, e, a, o, s, n = 1) => t.nz(e, { buf: a.nz === "lowpass" ? "brown" : "white", type: a.nz, f: a.nf * n, q: 1.4, a: 0.04, h: o * 0.5, d: o * 0.6, v: s });

const bell = (t, e, a, o, s = 1) => {
  a.bell && t.tone(e, { w: "sine", f: a.bell * s, a: 3e-3, d: 0.9, v: o });
};

const SFX_LOG = [];

let registered = false;

const partKeys = (t) => Object.keys(BOSSES[t]?.parts || {}).filter((e) => e !== "roar");

const tellOfPart = (t, e) => {
  let a = partKeys(t).indexOf(e);
  return a < 0 ? null : `pq_${t}_t${a % TELLS.length}`;
};

const tellOfKind = (t, e) => {
  let a = partKeys(t).find((o) => BOSSES[t].parts[o].kind === e);
  return a ? tellOfPart(t, a) : null;
};
