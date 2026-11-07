// The launcher's trailer music (Roy 07.11: "put music in the trailer: pixel-art music, but combined with something really
// EPIC that gets people into the vibe of the game"). An original hybrid track, composed here as code and rendered offline
// through WebAudio (OfflineAudioContext, 48 kHz stereo) in the pre-installed Chromium, mastered (compressor + lookahead
// limiter, peaks at -1 dBFS) and encoded with ffmpeg to Vorbis:
//   node tools/trailer-music.mjs [--out launcher/app/ui/assets/trailer.ogg] [--taster <file.ogg>] [--wav <file.wav>]
//     [--q 4]   (Vorbis quality; 4 is ~128 kbps)
// The chip motif is the game's own title theme (js/audio.js THEME: melA, the oath's first strain, and melB, its answer),
// so the trailer is recognisably Serpent's Oath. Structure (84 bpm, a bar = 2.857 s, 58 bars + a 3 s tail folded back onto
// the start so the file loops without a seam):
//   bars  0- 8  intro    (0:00) the title motif on a quiet 25% pulse chip lead, triangle bass, a low drone and wind
//   bars  8-16  build    (0:23) the motif's answer; taiko pulse, choir and strings rise, a riser, a breath, then the hit
//   bars 16-32  epic     (0:46) taiko, brass-like saw stacks on a Greek modal theme (D Aeolian with Phrygian Eb in the
//                               bass ostinato, Dorian touches), choir pads, string swells, lyre plucks
//   bars 32-48  climax   (1:31) the chip lead rides on top with the full title theme (A then B) over the orchestra
//   bars 48-52  breath   (2:17) drone, choir and lyre; the chip echoes the motif's end
//   bars 52-58  return   (2:29) the quiet chip motif again over the drone, fading to where the intro begins
// Needs playwright-core (PW_CORE) and Chromium (CHROMIUM), as tests/jobs_testkit.mjs; ffmpeg with libvorbis.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const CHROMIUM = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = path.resolve(opt('--out', path.join(ROOT, 'launcher', 'app', 'ui', 'assets', 'trailer.ogg')));
const TASTER = opt('--taster', null);
const WAV = opt('--wav', null);
const Q = opt('--q', '4');
const SR = +opt('--sr', '48000');
const FROM = +opt('--from', '0'), TO = +opt('--to', '0'); // a bar window for a quick preview (--from 30 --to 36); 0-0 = the whole piece

// ---------------------------------------------------------------------------------------------------------------------
// The whole piece: runs inside the page (self-contained, no closures over this module). Returns the loop's length in
// samples and leaves the rendered channels on window.__trailer (Float32Array L, R) for the Node side to fetch in slices.
async function trailerRender(SR, FROM = 0, TO = 0) {
  const BPM = 84, S16 = 60 / BPM / 4, BAR = 16 * S16, BARS = 58, TAIL = 3;
  const LEN = ((TO || BARS) - FROM) * BAR, OFF = FROM * BAR;
  const ctx = new OfflineAudioContext(2, Math.ceil((LEN + TAIL) * SR), SR);
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (s) => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(s); if (!m) throw new Error('note ' + s); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const bt = (bar, step = 0) => bar * BAR + step * S16 - OFF; // the time of a bar's 16th step (from the preview window's start)

  // ---- buses: dry -> compressor -> out; a synthetic hall (convolver) as the send ----
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 2.5; comp.attack.value = .012; comp.release.value = .28;
  comp.connect(ctx.destination);
  const dry = ctx.createGain(); dry.connect(comp);
  const noiseBuf = (() => { const b = ctx.createBuffer(1, SR * 2, SR), d = b.getChannelData(0); let s = 1234567; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 2147483648 - 1); } return b; })();
  const irBuf = (secs, decay) => { const n = Math.floor(secs * SR), b = ctx.createBuffer(2, n, SR); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let s = 99 + c * 7; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; const w = s / 2147483648 - 1; d[i] = w * Math.pow(1 - i / n, decay) * (i < 400 ? i / 400 : 1); } } return b; };
  const hall = ctx.createConvolver(); hall.buffer = irBuf(2.6, 3.2);
  const hallLo = ctx.createBiquadFilter(); hallLo.type = 'lowpass'; hallLo.frequency.value = 4200;
  const hallG = ctx.createGain(); hallG.gain.value = .42;
  hall.connect(hallLo).connect(hallG).connect(comp);
  // a bus: [optional shaping nodes] -> pan -> dry, with a hall send
  function bus({ pan = 0, send = .2, gain = 1, lp = null, hp = null, drive = 0, echo = null } = {}) {
    const inp = ctx.createGain(); inp.gain.value = gain; let n = inp;
    if (hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; n.connect(f); n = f; }
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .7; n.connect(f); n = f; }
    if (drive) { const ws = ctx.createWaveShaper(); const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * drive; c[i] = Math.tanh(x) / Math.tanh(drive); } ws.curve = c; ws.oversample = '2x'; n.connect(ws); n = ws; }
    if (echo) { const d = ctx.createDelay(2); d.delayTime.value = echo[0]; const fb = ctx.createGain(); fb.gain.value = echo[1]; const mix = ctx.createGain(); mix.gain.value = echo[2]; const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 2600; n.connect(d); d.connect(lpf); lpf.connect(fb); fb.connect(d); lpf.connect(mix); const sum = ctx.createGain(); n.connect(sum); mix.connect(sum); n = sum; }
    const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); p.connect(dry);
    if (send) { const g = ctx.createGain(); g.gain.value = send; p.connect(g); g.connect(hall); }
    return inp;
  }
  const pulseWave = (duty) => { const N = 64, re = new Float32Array(N), im = new Float32Array(N); for (let k = 1; k < N; k++) { re[k] = 0; im[k] = (2 / (k * Math.PI)) * Math.sin(Math.PI * k * duty); } return ctx.createPeriodicWave(re, im, { disableNormalization: false }); };
  const P25 = pulseWave(.25), P12 = pulseWave(.125), P50 = pulseWave(.5);
  const osc = (type, f, t0, t1, detune = 0, wave = null) => { const o = ctx.createOscillator(); if (wave) o.setPeriodicWave(wave); else o.type = type; o.frequency.value = f; o.detune.value = detune; o.start(t0); o.stop(t1); return o; };
  const env = (g, t, a, v, d = 0, s = 1, rel = .05, end = null) => { // attack a to v, decay d to v*s, hold, release rel at end
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); if (d > 0) g.gain.linearRampToValueAtTime(v * s, t + a + d);
    if (end != null) { g.gain.setValueAtTime(d > 0 ? v * s : v, Math.max(end, t + a + d)); g.gain.linearRampToValueAtTime(0, Math.max(end, t + a + d) + rel); }
    return g;
  };

  // ---- instruments: (t, dur, midi, vel) ----
  const BUS = {
    chip: bus({ pan: .06, send: .22, lp: 3400, echo: [3 * S16, .28, .22] }),   // the pixel lead
    chipArp: bus({ pan: -.2, send: .18, lp: 2600, echo: [2 * S16, .2, .25] }),
    chipBass: bus({ pan: 0, send: .04, lp: 1400 }),
    drone: bus({ pan: 0, send: .08, lp: 220 }),
    wind: bus({ pan: 0, send: .5, hp: 300, lp: 1800 }),
    brass: bus({ pan: -.08, send: .26, drive: 1.6, lp: 5200 }),
    brassHi: bus({ pan: .14, send: .3, drive: 1.3, lp: 6000 }),
    choir: bus({ pan: 0, send: .5, lp: 3000 }),
    strings: bus({ pan: .18, send: .38, lp: 4200 }),
    lyre: bus({ pan: -.3, send: .34, hp: 240, echo: [3 * S16, .2, .18] }),
    taiko: bus({ pan: 0, send: .3, lp: 2600 }),
    rim: bus({ pan: .22, send: .28, hp: 500 }),
    crash: bus({ pan: -.1, send: .45, hp: 2500 }),
    riser: bus({ pan: 0, send: .4 }),
    sub: bus({ pan: 0, send: 0, lp: 110 }),
  };
  const LFO = {}; // shared vibrato per family: { rate, cents } -> one sine LFO through one depth gain
  const vib = (o, rate, cents) => { const k = rate + '/' + cents; if (!LFO[k]) { const l = osc('sine', rate, 0, LEN + TAIL); const g = ctx.createGain(); g.gain.value = cents; l.connect(g); LFO[k] = g; } LFO[k].connect(o.detune); };
  // the choir's formants sit on its bus ("ah": two band-passes and a low-pass), not on every note
  const choirIn = (() => { const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 640; f1.Q.value = 3; const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 4; const f3 = ctx.createBiquadFilter(); f3.type = 'lowpass'; f3.frequency.value = 1500; const f2g = ctx.createGain(); f2g.gain.value = .5; const f3g = ctx.createGain(); f3g.gain.value = .6; const inp = ctx.createGain(); inp.connect(f1); inp.connect(f2); inp.connect(f3); f1.connect(BUS.choir); f2.connect(f2g); f2g.connect(BUS.choir); f3.connect(f3g); f3g.connect(BUS.choir); return inp; })();
  const I = {
    chip(t, d, m, v) { const o = osc(null, hz(m), t, t + d + .05, 0, P25); vib(o, 5.6, 7); const g = env(ctx.createGain(), t, .004, v, .06, .82, .03, t + d); o.connect(g); g.connect(BUS.chip); },
    chipOct(t, d, m, v) { I.chip(t, d, m, v); const o = osc(null, hz(m + 12), t, t + d + .05, 4, P12); const g = env(ctx.createGain(), t, .004, v * .45, .06, .8, .03, t + d); o.connect(g); g.connect(BUS.chip); },
    chipArp(t, d, m, v) { const o = osc(null, hz(m), t, t + d + .02, 0, P12); const g = env(ctx.createGain(), t, .003, v, d * .6, .5, .02, t + d * .9); o.connect(g); g.connect(BUS.chipArp); },
    chipBass(t, d, m, v) { const o = osc('triangle', hz(m), t, t + d + .03); const g = env(ctx.createGain(), t, .006, v, .04, .9, .03, t + d); o.connect(g); g.connect(BUS.chipBass); },
    drone(t, d, m, v) { if (t < 0) { d += t; t = 0; } if (d <= 0) return; const o = osc('sine', hz(m), t, t + d + 1); const s = osc('sawtooth', hz(m), t, t + d + 1, -5); const s2 = osc('sawtooth', hz(m), t, t + d + 1, 6); const g = env(ctx.createGain(), t, .8, v, 0, 1, 1, t + d); const sg = ctx.createGain(); sg.gain.value = .22; o.connect(g); s.connect(sg); s2.connect(sg); sg.connect(g); g.connect(BUS.drone); },
    wind(t, d, v) { if (t < 0) { d += t; t = 0; } if (d <= 0) return; const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(t); n.stop(t + d + 2); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(500, t); const l = osc('sine', .07, t, t + d + 2); const lg = ctx.createGain(); lg.gain.value = 260; l.connect(lg); lg.connect(f.frequency); const g = env(ctx.createGain(), t, 2, v, 0, 1, 2, t + d); n.connect(f); f.connect(g); g.connect(BUS.wind); },
    brass(t, d, m, v, hi = false) {
      const end = t + d, g = env(ctx.createGain(), t, .045, v, .12, .85, .14, end);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(380, t); f.frequency.exponentialRampToValueAtTime(3200, t + .09); f.frequency.exponentialRampToValueAtTime(1900, t + .5);
      for (const dt of [-9, 0, 8]) { const o = osc('sawtooth', hz(m), t, end + .2, dt); vib(o, 4.8, 5); o.connect(f); }
      const lo = osc('sawtooth', hz(m - 12), t, end + .2, 3); const lg = ctx.createGain(); lg.gain.value = .55; lo.connect(lg); lg.connect(f);
      f.connect(g); g.connect(hi ? BUS.brassHi : BUS.brass);
    },
    brassLow(t, d, m, v) { // the ostinato's doubling: two saws, one cheap filter
      const end = t + d, g = env(ctx.createGain(), t, .02, v, .08, .8, .08, end);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1600, t + .05); f.frequency.exponentialRampToValueAtTime(900, t + .3);
      for (const dt of [-6, 7]) { const o = osc('sawtooth', hz(m), t, end + .1, dt); o.connect(f); }
      f.connect(g); g.connect(BUS.brass);
    },
    choir(t, d, m, v) {
      const end = t + d, g = env(ctx.createGain(), t, .7, v, 0, 1, .9, end);
      for (const dt of [-11, 0, 9]) { const o = osc('sawtooth', hz(m), t, end + 1, dt); vib(o, 4.2, 6); o.connect(g); }
      g.connect(choirIn);
    },
    strings(t, d, m, v, swell = false) {
      const end = t + d, g = ctx.createGain();
      if (swell) { g.gain.setValueAtTime(v * .08, t); g.gain.linearRampToValueAtTime(v, t + d * .72); g.gain.linearRampToValueAtTime(v * .4, end); g.gain.linearRampToValueAtTime(0, end + .25); }
      else env(g, t, .3, v, 0, 1, .32, end);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .6; f.frequency.setValueAtTime(1400, t); f.frequency.linearRampToValueAtTime(swell ? 3600 : 2600, t + Math.min(d * .7, 1.2));
      for (const dt of [-10, 0, 9]) { const o = osc('sawtooth', hz(m), t, end + .4, dt); vib(o, 5.1, 7); o.connect(f); }
      f.connect(g); g.connect(BUS.strings);
    },
    lyre(t, d, m, v) { const o = osc('triangle', hz(m), t, t + .9); const o2 = osc('sine', hz(m) * 2, t, t + .9); const g2 = ctx.createGain(); g2.gain.value = .35; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * .12, t + .35); g.gain.exponentialRampToValueAtTime(.0005, t + .85); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(BUS.lyre); },
    taiko(t, big, v) {
      const o = osc('sine', 1, t, t + 1.2); o.frequency.setValueAtTime(big ? 150 : 210, t); o.frequency.exponentialRampToValueAtTime(big ? 46 : 72, t + (big ? .14 : .09));
      const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * .3, t + (big ? .25 : .12)); g.gain.exponentialRampToValueAtTime(.0005, t + (big ? 1.1 : .5)); o.connect(g); g.connect(BUS.taiko);
      const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.start(t); n.stop(t + .12); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = big ? 900 : 1600; const ng = ctx.createGain(); ng.gain.setValueAtTime(v * .55, t); ng.gain.exponentialRampToValueAtTime(.0005, t + (big ? .09 : .06)); n.connect(f); f.connect(ng); ng.connect(BUS.taiko);
    },
    rim(t, v) { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.start(t); n.stop(t + .15); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.1; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + .11); const o = osc('sine', 190, t, t + .05); const og = ctx.createGain(); og.gain.setValueAtTime(v * .6, t); og.gain.exponentialRampToValueAtTime(.0005, t + .045); n.connect(f); f.connect(g); o.connect(og); og.connect(g); g.connect(BUS.rim); },
    crash(t, v, d = 2.2) { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(t); n.stop(t + d + .1); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4000; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * .25, t + .4); g.gain.exponentialRampToValueAtTime(.0005, t + d); n.connect(f); f.connect(g); g.connect(BUS.crash); },
    riser(t, d, v) {
      if (t < 0) return;
      const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(t); n.stop(t + d); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(7000, t + d);
      const g = ctx.createGain(); g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(v, t + d); g.gain.setValueAtTime(0, t + d); n.connect(f); f.connect(g); g.connect(BUS.riser);
      if (t < 0) return;
      const o = osc('sawtooth', hz(38), t, t + d); o.frequency.exponentialRampToValueAtTime(hz(62), t + d); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(3000, t + d);
      const og = ctx.createGain(); og.gain.setValueAtTime(.001, t); og.gain.exponentialRampToValueAtTime(v * .5, t + d); og.gain.setValueAtTime(0, t + d); o.connect(lp); lp.connect(og); og.connect(BUS.riser);
    },
    sub(t, d, m, v) { if (t < 0) return; const o = osc('sine', hz(m), t, t + d + .6); const g = env(ctx.createGain(), t, .01, v, .2, .6, .5, t + d); o.connect(g); g.connect(BUS.sub); },
    hit(t, v) { I.taiko(t, true, v * 1.3); I.taiko(t + .004, true, v); I.crash(t, v * .5, 3); const o = osc('sine', 1, t, t + 1.6); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(36, t + .35); const g = ctx.createGain(); g.gain.setValueAtTime(v * .9, t); g.gain.exponentialRampToValueAtTime(.0005, t + 1.5); o.connect(g); g.connect(BUS.sub); },
  };

  // ---- notation (as js/audio.js): 'A4:6 r:4 D4+F4:8', lengths in 16ths; a bar is 16 ----
  function play(fn, str, bar, vel, { gate = .95, tr = 0, legato = .02 } = {}) {
    let t = bt(bar);
    for (const tok of str.trim().split(/\s+/)) {
      const [ns, ln] = tok.split(':'), d = +ln * S16;
      if (ns !== 'r' && t >= 0 && t < LEN + .5) for (const n of ns.split('+')) fn(t, Math.max(.03, d * gate + legato), midi(n) + tr, vel);
      t += d;
    }
    return t;
  }
  // drums: one char per 16th. K big taiko, k small taiko, d soft small, s rim, c crash, h the hit, . rest; vel(bar, i)
  function drums(str, bar, vel) {
    for (let i = 0; i < str.length; i++) {
      const ch = str[i]; if (ch === '.') continue; const t = bt(bar) + i * S16, v = typeof vel === 'function' ? vel(bar + i / 16) : vel; if (t < 0 || t > LEN + .5) continue;
      if (ch === 'K') I.taiko(t, true, v); else if (ch === 'k') I.taiko(t, false, v * .8); else if (ch === 'd') I.taiko(t, false, v * .45);
      else if (ch === 's') I.rim(t, v * .55); else if (ch === 'c') I.crash(t, v * .5); else if (ch === 'h') I.hit(t, v);
    }
  }
  const rep = (s, n) => Array(n).fill(s).join(' ');

  // ---- material ----
  // the title theme of the game (js/audio.js THEME): its voicings, chords and two strains; the trailer quotes them as they are
  const VO = { Dm: 'D3 A3 D4 F4', Bb: 'Bb2 F3 Bb3 D4', C: 'C3 G3 C4 E4', Gm: 'G2 D3 G3 Bb3', A: 'A2 E3 A3 C#4', F: 'F2 C3 F3 A3' };
  const CHO = { Dm: 'D4+F4+A4', Bb: 'Bb3+D4+F4', C: 'C4+E4+G4', Gm: 'Bb3+D4+G4', A: 'A3+C#4+E4', F: 'A3+C4+F4' };
  const ROOT = { Dm: 'D', Bb: 'Bb', C: 'C', Gm: 'G', A: 'A', F: 'F' };
  const INTRO = ['Dm', 'Bb', 'Gm', 'A'], PA = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Bb', 'Gm', 'A'], PB = ['F', 'C', 'Dm', 'Bb', 'Gm', 'Dm', 'Bb', 'A'];
  const melA = 'A4:6 D5:2 F5:4 E5:4 D5:4 C5:2 D5:2 A4:8 Bb4:6 C5:2 D5:4 F5:4 E5:8 D5:4 C5:4 A4:6 D5:2 F5:4 A5:4 G5:6 F5:2 E5:4 D5:4 Bb4:4 D5:4 G5:4 F5:4 E5:12 r:4';
  const melB = 'C5:4 F5:4 A5:6 G5:2 G5:4 E5:4 C5:8 D5:4 F5:4 A5:4 D6:4 C6:6 Bb5:2 A5:4 F5:4 G5:6 A5:2 Bb5:4 G5:4 F5:6 E5:2 D5:4 A4:4 Bb4:4 D5:4 F5:4 E5:2 D5:2 C#5:8 E5:4 r:4';
  const melAtail = 'Bb4:4 D5:4 G5:4 F5:4 E5:12 r:4'; // the strain's last two bars
  // the trailer's own brass theme, 16 bars over PA then PB: D Aeolian, Dorian B-naturals in the rises, long heroic notes
  const brassTheme = [
    'D4:12 E4:2 F4:2', 'A4:8 G4:4 F4:4', 'G4:6 F4:2 D4:8', 'E4:4 G4:4 C5:8',
    'A4:12 G4:2 F4:2', 'F4:4 D5:8 C5:4', 'Bb4:8 A4:4 G4:4', 'A4:12 r:4',
    'C5:8 A4:4 F4:4', 'G4:6 E4:2 C5:8', 'D5:12 C5:2 A4:2', 'Bb4:8 A4:4 F4:4',
    'G4:4 Bb4:4 D5:8', 'F5:8 E5:4 D5:4', 'C5:6 Bb4:2 A4:8', 'A4:16',
  ].join(' ');
  // the bass ostinato under the orchestra: eighths on the root, the Phrygian Eb leaning on D in the Dm bars
  const OST = { Dm: 'D2:2 D2:2 D3:2 D2:2 D2:2 Eb2:2 D2:2 C2:2', Bb: 'Bb1:2 Bb1:2 Bb2:2 Bb1:2 Bb1:2 F2:2 Bb1:2 A1:2', C: 'C2:2 C2:2 C3:2 C2:2 C2:2 G2:2 C2:2 Bb1:2', Gm: 'G1:2 G1:2 G2:2 G1:2 G1:2 D2:2 G1:2 F1:2', A: 'A1:2 A1:2 A2:2 A1:2 A1:2 E2:2 A1:2 G1:2', F: 'F1:2 F1:2 F2:2 F1:2 F1:2 C2:2 F1:2 E1:2' };
  const arpOf = (c, pat, len = 2, oct = 0) => { const v = VO[c].split(' '); return pat.map((i) => `${v[i].replace(/\d/, (d) => +d + oct)}:${len}`).join(' '); };
  const stabs = (c) => { const v = VO[c].split(' '); const ch = v.join('+'); return `${ch}:6 r:2 ${ch}:4 ${ch}:2 ${ch}:2`; };

  // ====================================================== the piece =========================================================
  // bars 0-8  intro: wind, a low drone, the motif on the chip lead over a triangle bass, a whisper of a chip arp from bar 4
  I.wind(bt(0), LEN, .05);
  I.drone(bt(0), bt(8) - bt(0), midi('D1'), .16);
  for (let b = 0; b < 8; b++) play(I.chipBass, `${ROOT[PA[b]]}2:14 r:2`, b, .07);
  play(I.chip, melA, 0, .085);
  for (let b = 4; b < 8; b++) play(I.chipArp, arpOf(PA[b], [0, 1, 2, 3, 2, 1, 2, 3], 2, 1), b, .022);
  drums('K...............', 6, .25); drums('K.......K.......', 7, .3);

  // bars 8-16  build: the answer on the chip, the taiko pulse, choir and strings rising, a riser; a breath, then the hit
  play(I.chip, melB, 8, .095);
  for (let b = 8; b < 16; b++) { play(I.chipBass, `${ROOT[PB[b - 8]]}2:14 r:2`, b, .08); play(I.chipArp, arpOf(PB[b - 8], [0, 1, 2, 3, 2, 1, 2, 3], 2, 1), b, .03); }
  I.drone(bt(8), bt(16) - bt(8), midi('D1'), .2);
  for (let b = 8; b < 16; b++) { const v = .32 + (b - 8) * .05; drums(b < 10 ? 'K.......K.......' : b < 12 ? 'K...K...K...K...' : b < 14 ? 'K.k.K.k.K.k.K.k.' : b === 14 ? 'K.k.K.k.KkkkKkkk' : 'KkkkKkkkKkkk....', b, v); }
  for (let b = 10; b < 16; b += 2) { play(I.choir, `${CHO[PB[b - 8]]}:16 ${CHO[PB[b - 7]]}:16`, b, .05 + (b - 10) * .012); }
  for (let b = 8; b < 16; b += 2) { const c = PB[b - 8]; play((t, d, m, v) => I.strings(t, d, m, v, true), `${CHO[c].replace(/\d/g, (d) => +d + 1)}:32`, b, .06 + (b - 8) * .012, { gate: .9 }); }
  I.riser(bt(12), bt(16) - bt(12) - S16 * .5, .5);
  I.sub(bt(14), 2 * S16 * 6, midi('D1'), .3);

  // bars 16-32  epic: taiko, the ostinato, brass theme, choir, strings, lyre
  const EP = [...PA, ...PB];
  drums('h.k.k.K.k...k...', 16, .9);
  for (let b = 17; b < 32; b++) drums(b % 8 === 7 ? 'K.k.k.K.k.kkK.ss' : b % 2 ? 'K...k.K.k..kK.k.' : 'K...k.K.k...k...', b, .8);
  drums('c...............', 24, .7);
  for (let b = 16; b < 32; b++) { play(I.sub, OST[EP[b - 16]], b, .5, { gate: .8 }); play(I.brassLow, OST[EP[b - 16]].replace(/(\d):/g, (_, d) => `${+d + 1}:`), b, .09, { gate: .5 }); }
  play(I.brass, brassTheme, 16, .2, { gate: .98 });
  play((t, d, m, v) => I.brass(t, d, m, v, true), brassTheme, 16, .11, { gate: .98, tr: 12 });
  for (let b = 16; b < 32; b++) play(I.choir, `${CHO[EP[b - 16]]}:16`, b, .075, { gate: 1, legato: .3 });
  for (let b = 16; b < 32; b += 2) play((t, d, m, v) => I.strings(t, d, m, v, true), `${CHO[EP[b - 16]].replace(/\d/g, (d) => +d + 1)}:16 ${CHO[EP[b - 15]].replace(/\d/g, (d) => +d + 1)}:16`, b, .09, { gate: .95 });
  for (let b = 16; b < 32; b++) play(I.lyre, arpOf(EP[b - 16], [0, 1, 2, 3, 2, 1, 2, 3], 2, 1), b, .11);

  // bars 32-48  climax: the chip lead rides on top with the whole title theme; brass stabs, strings an octave up, big taiko
  drums('h.k.s.K.k.k.s.k.', 32, 1);
  for (let b = 33; b < 48; b++) drums(b % 8 === 7 ? 'K.k.s.K.kkk.ssss' : b % 4 === 1 ? 'K.k.s.K.k.k.s.k.' : 'K.k.s.K.k.K.s.k.', b, .9);
  drums('c...............', 40, .75);
  for (let b = 32; b < 48; b++) { play(I.sub, OST[EP[b - 32]], b, .55, { gate: .8 }); play(I.brass, stabs(EP[b - 32]), b, .13, { gate: .9 }); play((t, d, m, v) => I.brass(t, d, m, v, true), `${CHO[EP[b - 32]]}:16`, b, .06, { gate: 1 }); }
  play(I.chipOct, melA, 32, .13);
  play(I.chipOct, melB, 40, .135);
  play(I.strings, melA, 32, .05, { tr: 12, gate: .9 });
  play(I.strings, melB, 40, .05, { tr: 12, gate: .9 });
  for (let b = 32; b < 48; b++) play(I.choir, `${CHO[EP[b - 32]]}:16`, b, .085, { gate: 1, legato: .3 });
  for (let b = 32; b < 48; b++) play(I.lyre, arpOf(EP[b - 32], [0, 2, 1, 3, 0, 2, 1, 3], 2, 1), b, .1);
  for (let b = 32; b < 48; b += 2) play((t, d, m, v) => I.strings(t, d, m, v, true), `${CHO[EP[b - 32]]}:16 ${CHO[EP[b - 31]]}:16`, b, .07, { gate: .95 });
  play(I.chipArp, rep('D5:1 A5:1 F5:1 A5:1', 4), 46, .04); play(I.chipArp, rep('A4:1 E5:1 C#5:1 E5:1', 4), 47, .045);

  // bars 48-52  breath: the hit lands into the hall; drone, choir and lyre; the chip echoes the motif's end
  drums('h...............', 48, .85);
  I.drone(bt(48), bt(52) - bt(48), midi('D1'), .2);
  for (let b = 48; b < 52; b++) { play(I.choir, `${CHO[INTRO[b - 48]]}:16`, b, .07, { gate: 1, legato: .3 }); play(I.lyre, arpOf(INTRO[b - 48], [0, 2, 1, 3], 4, 1), b, .09); }
  play(I.chip, melAtail, 50, .08);
  play((t, d, m, v) => I.strings(t, d, m, v, true), 'D4+F4+A4:32 r:16 A3+C#4+E4:16', 48, .07, { gate: .95 });

  // bars 52-58  return: the quiet motif again, the last six bars of its strain, fading to where the intro starts
  I.drone(bt(52), bt(58) - bt(52) + TAIL, midi('D1'), .16);
  play(I.chip, 'r:32 ' + melA.split(' ').slice(8).join(' '), 50, .08); // the strain from its third bar: bars 52-58
  for (let b = 52; b < 58; b++) play(I.chipBass, `${ROOT[PA[b - 50]]}2:14 r:2`, b, .07);
  for (let b = 52; b < 56; b++) play(I.chipArp, arpOf(PA[b - 50], [0, 1, 2, 3, 2, 1, 2, 3], 2, 1), b, .022);
  drums('K...............', 54, .22);

  const buf = await ctx.startRendering();
  window.__trailer = { L: buf.getChannelData(0), R: buf.getChannelData(1), loop: Math.round(LEN * SR), sr: SR };
  return { loop: Math.round(LEN * SR), total: buf.length, bars: BARS, bar: BAR };
}

// ---------------------------------------------------------------------------------------------------------------------
// Node side: render in Chromium, fold the tail onto the start (a seamless loop), master, encode.
function fold(ch, loop) { const out = new Float32Array(loop); out.set(ch.subarray(0, loop)); for (let i = loop; i < ch.length; i++) out[i - loop] += ch[i]; return out; }
// a lookahead brickwall limiter (ceiling in linear, 4 ms lookahead, 60 ms release), the same gain on both channels
function limit(L, R, ceil, sr) {
  const la = Math.round(.004 * sr), rel = Math.exp(-1 / (.06 * sr)), n = L.length, g = new Float32Array(n);
  let env = 1;
  for (let i = 0; i < n; i++) {
    let peak = 0; for (let j = i; j < Math.min(n, i + la); j++) { const p = Math.max(Math.abs(L[j]), Math.abs(R[j])); if (p > peak) peak = p; }
    const want = peak > ceil ? ceil / peak : 1;
    env = want < env ? want : env + (want - env) * (1 - rel);
    g[i] = env;
  }
  for (let i = 0; i < n; i++) { L[i] *= g[i]; R[i] *= g[i]; }
}
function wav(file, L, R, sr) {
  const n = L.length, data = Buffer.alloc(n * 8), h = Buffer.alloc(44);
  for (let i = 0; i < n; i++) { data.writeFloatLE(L[i], i * 8); data.writeFloatLE(R[i], i * 8 + 4); }
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error', e.message));
  await page.goto('about:blank');
  console.log('rendering...');
  const t0 = Date.now();
  const info = await page.evaluate(`(${trailerRender.toString()})(${SR}, ${FROM}, ${TO})`);
  console.log(`rendered ${info.total} samples (${(info.total / SR).toFixed(1)} s, loop ${(info.loop / SR).toFixed(2)} s) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // fetch in 15 s slices as base64 float32
  const fetch = async (ch) => {
    const out = new Float32Array(info.total); const step = SR * 15;
    for (let at = 0; at < info.total; at += step) {
      const b64 = await page.evaluate(([c, a, s]) => { const v = window.__trailer[c].subarray(a, Math.min(a + s, window.__trailer[c].length)); const u = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let str = ''; for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(str); }, [ch, at, step]);
      const buf = Buffer.from(b64, 'base64'); out.set(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), at);
    }
    return out;
  };
  const whole = !FROM && !TO; // a preview window keeps its tail instead of folding it onto the start
  const L = whole ? fold(await fetch('L'), info.loop) : await fetch('L'), R = whole ? fold(await fetch('R'), info.loop) : await fetch('R');
  // mastering: normalise so the loudest moment sits near 0 dBFS, then the limiter holds every peak at -1 dBFS
  let peak = 0, sq = 0; for (let i = 0; i < L.length; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sq += (L[i] * L[i] + R[i] * R[i]) / 2; }
  const pre = Math.min(1.25 / peak, 8);
  for (let i = 0; i < L.length; i++) { L[i] *= pre; R[i] *= pre; }
  limit(L, R, Math.pow(10, -1 / 20), SR);
  let p2 = 0, sq2 = 0; for (let i = 0; i < L.length; i++) { p2 = Math.max(p2, Math.abs(L[i]), Math.abs(R[i])); sq2 += (L[i] * L[i] + R[i] * R[i]) / 2; }
  const db = (x) => (20 * Math.log10(Math.max(1e-9, x))).toFixed(1);
  console.log(`raw peak ${db(peak)} dBFS rms ${db(Math.sqrt(sq / L.length))}; mastered peak ${db(p2)} dBFS rms ${db(Math.sqrt(sq2 / L.length))} (pre-gain x${pre.toFixed(2)})`);
  const tmp = WAV ? path.resolve(WAV) : path.join(process.env.TMPDIR || '/tmp', 'trailer-music.wav');
  wav(tmp, L, R, SR);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', Q, OUT]);
  console.log(`wrote ${OUT} (${(fs.statSync(OUT).size / 1048576).toFixed(2)} MB)`);
  if (TASTER && whole) { // 30 s of the climax (from the fill before it), a short fade either side
    const start = info.bar * 31;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', start.toFixed(3), '-t', '30', '-i', tmp, '-af', 'afade=t=in:d=0.4,afade=t=out:st=28.8:d=1.2', '-c:a', 'libvorbis', '-q:a', Q, path.resolve(TASTER)]);
    console.log(`wrote ${TASTER} (${(fs.statSync(TASTER).size / 1048576).toFixed(2)} MB)`);
  }
  if (!WAV) fs.rmSync(tmp, { force: true });
} finally { await browser.close(); }
