// WARRIOR & ARCHER REWORK (Roy 25.11): the sounds the 64 skills share (synthesised by the game's own audio kit, registry.js
// addSfx: no file). A skill plays one or two of them at its own pitch of moment; the old skills' own sounds stay with the old entries.
export const WA_SFX = {
  wa_swing: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.1, fc: [[0, 600], [.14, 2000], [.22, 900]], a: .02, d: .18, v: .32 }); } },
  wa_thrust: { rv: .1, f(A, t) { A.nz(t, { type: 'bandpass', q: 1.4, fc: [[0, 500], [.16, 1400]], a: .01, d: .14, v: .32 }); } },
  wa_heavy: { rv: .25, f(A, t) { A.nz(t, { type: 'bandpass', q: .9, fc: [[0, 300], [.2, 1100]], a: .03, d: .24, v: .4 }); A.tone(t + .12, { fc: [[0, 140], [.14, 60]], d: .16, v: .45 }); } },
  wa_hit: { rv: .2, f(A, t) { A.metal(t, 900, [1, 2.2, 3.9], [.4, .2, .1], [.3, .2, .12], .09); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1300, d: .09, v: .5 }); } },
  wa_crit: { rv: .35, f(A, t) { A.metal(t, 1320, [1, 2.4, 4.1], [.5, .3, .15], [.5, .3, .2], .12); A.nz(t, { buf: 'brown', type: 'lowpass', f: 1600, d: .1, v: .6 }); A.tone(t, { fc: [[0, 180], [.1, 70]], d: .12, v: .4 }); } },
  wa_quake: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 90], [.4, 38]], d: .5, v: .7 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 420, d: .5, v: .7 }); } },
  wa_rise: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 330], [.35, 660]], d: .4, v: .22 }); A.metal(t + .2, 880, [1, 2, 3], [.3, .2, .1], [.9, .6, .4], .08); } },
  wa_bow: { rv: .1, f(A, t) { A.tone(t, { fc: [[0, 220], [.05, 150]], d: .09, v: .3 }); A.nz(t + .02, { type: 'bandpass', q: 2, fc: [[0, 1800], [.14, 3600]], a: .005, d: .14, v: .22 }); } },
  wa_thud: { rv: .15, f(A, t) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 1000, d: .07, v: .5 }); A.tone(t, { fc: [[0, 200], [.06, 110]], d: .07, v: .3 }); } },
  wa_wind: { rv: .4, f(A, t) { A.nz(t, { type: 'bandpass', q: .8, fc: [[0, 400], [.3, 1500], [.7, 500]], a: .1, d: .7, v: .3 }); } },
  wa_fire: { rv: .3, f(A, t) { A.nz(t, { buf: 'brown', type: 'bandpass', q: .7, fc: [[0, 500], [.3, 1600]], a: .04, d: .45, v: .5 }); } },
  wa_ice: { rv: .5, f(A, t) { A.metal(t, 2100, [1, 1.5, 2.3, 3.1], [.3, .25, .2, .1], [.5, .4, .3, .2], .08); A.nz(t, { type: 'highpass', f: 3000, d: .12, v: .2 }); } },
  wa_thunder: { rv: .7, f(A, t) { A.nz(t, { type: 'highpass', f: 2200, d: .05, v: .5 }); A.nz(t + .03, { buf: 'brown', type: 'lowpass', fc: [[0, 1400], [.5, 200]], d: .6, v: .8 }); A.tone(t + .03, { fc: [[0, 110], [.4, 45]], d: .45, v: .5 }); } },
  wa_void: { rv: .7, f(A, t) { A.tone(t, { fc: [[0, 160], [.6, 48]], d: .7, v: .5 }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 2400], [.6, 300]], a: .05, d: .65, v: .22 }); } },
  wa_coin: { rv: .4, f(A, t) { A.metal(t, 2640, [1, 1.52, 2.4], [.4, .3, .15], [.7, .5, .3], .09); } },
  wa_summon: { rv: .6, f(A, t) { A.metal(t, 523, [1, 1.5, 2, 3], [.3, .25, .2, .1], [1.2, .9, .7, .5], .1); A.tone(t, { fc: [[0, 196], [.4, 392]], d: .45, v: .2 }); } },
  wa_eagle: { rv: .5, f(A, t) { A.tone(t, { fc: [[0, 2600], [.12, 3300], [.3, 2200]], d: .32, v: .16 }); A.tone(t + .04, { fc: [[0, 2700], [.2, 2100]], d: .25, v: .1 }); } },
  wa_dragon: { rv: .9, f(A, t) { A.tone(t, { fc: [[0, 70], [.5, 130], [1.1, 55]], d: 1.2, v: .7 }); A.nz(t, { buf: 'brown', type: 'bandpass', q: .8, fc: [[0, 300], [.6, 1400], [1.1, 400]], a: .15, d: 1.1, v: .7 }); } },
};
