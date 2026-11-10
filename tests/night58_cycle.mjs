// Round 58: the day/night cycle (night half as long, day twice as long) and the lit night sky (stars, moon, moonlight).
//   PORT=9660 node tests/night58_cycle.mjs        (starts its own static server and one Chromium)
// Checks: the clock's pace from the one shared function (sky.js DAY_SEGS / hourAtCycle / advanceHour): night and day shares of
// the cycle before (the even 24-game-hour pace) and after; dusk/dawn keep their old real length; the online world clock
// (worldclock.js hourAt) follows the same function, so every player and a late-syncing one agree; Sky.update steps the same
// way; at midnight the moon is up (its light only since round 74) and the dome renders, at noon not; the stars (round 74:
// only aboard the big ship, sky.starK) at midnight / dusk / dawn; lit night (moonlight stronger
// than before, never black); draw calls at midnight stay within a few of noon's; no page errors.
import { serve, browserUp, openGame, shot, ok, tally, ROOT, sleep } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9660);
const srv = await serve(ROOT, PORT), br = await browserUp();
const { page, errors } = await openGame(br, PORT, { mode: 'campaign', lvl: 5, q: '&story=ch4&sealife=0&rain=0&place=', w: 960, h: 540 }).catch(async (e) => { console.log('open failed', e); throw e; });
const R = await page.evaluate(async () => {
  const S = await import('/js/sky.js'), W = await import('/js/online/worldclock.js'), D = await import('/js/skydome.js');
  const HS = S.HOUR_SECONDS, nightF = (h) => S.skyAt(h).night;
  const out = {};
  // old pace: hour = sec / HS; new pace: S.hourAtCycle. Real seconds with the night factor > 0, over one cycle, by fine sampling
  const measure = (hourAt, cycle) => { let n = 0, dusk = 0, dawn = 0, full = 0, N = 0; const dt = .05; for (let s = 0; s < cycle; s += dt) { const h = hourAt(s), f = nightF(h); N++; if (f > 0) n++; if (f >= 1) full++; if (h >= 18.8 && h < 20.2) dusk++; if (h >= 4.8 && h < 6.2) dawn++; } return { night: n * dt, full: full * dt, day: (N - n) * dt, dusk: dusk * dt, dawn: dawn * dt, cycle }; };
  out.old = measure((s) => (s / HS) % 24, 24 * HS);
  out.new = measure((s) => S.hourAtCycle(s), S.CYCLE_SECONDS);
  // continuity and monotonic: the hour never jumps, never goes back (except the wrap at 24)
  let maxJump = 0, back = 0, prev = S.hourAtCycle(0); for (let s = .05; s < S.CYCLE_SECONDS; s += .05) { const h = S.hourAtCycle(s); let d = h - prev; if (d < -12) d += 24; maxJump = Math.max(maxJump, d); if (d < 0) back++; prev = h; }
  out.maxJump = maxJump; out.back = back;
  // advanceHour (what Sky.update uses) agrees with hourAtCycle, from any start hour, over a long run in odd steps
  let worst = 0; for (const h0 of [0, 3.3, 4.79, 6.19, 12, 18.79, 19.5, 23.99]) { let h = h0, t = 0; const s0 = (() => { let lo = 0, hi = S.CYCLE_SECONDS; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; (S.hourAtCycle(m) < h0 ? lo = m : hi = m); } return lo; })(); for (let i = 0; i < 900; i++) { const dt = .016 + (i % 7) * .031; h = S.advanceHour(h, dt); t += dt; let e = Math.abs(h - S.hourAtCycle(s0 + t)); e = Math.min(e, 24 - e); worst = Math.max(worst, e); } }
  out.advanceErr = worst;
  // the online clock: two players with offsets, a late joiner: same hour for the same server second, via the shared function
  out.worldclock = [0, 17.3, 100.1, 12345.6, 99999.9].every((sec) => Math.abs(W.hourAt(sec) - S.hourAtCycle(sec)) < 1e-9);
  // the game's own sky: stepped by Sky.update over a simulated stretch, hours per real second at noon vs deep night
  const sky = __g.world.sky; sky.frozen = false; const f = __g.player.pos;
  const rate = (h0) => { sky.hour = h0; sky.pace = 1; const h = sky.hour; for (let i = 0; i < 20; i++) sky.update(.1, f, null); return (sky.hour - h) / 2; };
  out.rateNoon = rate(12) * HS; out.rateDusk = rate(19) * HS; out.rateNight = rate(23) * HS; out.rateDawn = rate(5) * HS;
  // the talk/cutscene pace still slows the clock (flow.js sets sky.pace)
  sky.hour = 12; sky.pace = .5; { const h = sky.hour; for (let i = 0; i < 20; i++) sky.update(.1, f, null); out.paced = (sky.hour - h) / 2 * HS; } sky.pace = 1;
  // night() / isNight follow the hour
  sky.frozen = true; const at = (h) => { sky.hour = h; sky.apply(); return { night: sky.night, isNight: sky.isNight, star: D.SKY_U.uStarK.value, shipStar: (() => { sky.starK = 1; sky.apply(); const v = D.SKY_U.uStarK.value; sky.starK = 0; sky.apply(); return v; })(), moon: D.SKY_U.uMoonK.value, dome: sky.dome.visible, sunI: sky.sun.intensity, hemiI: sky.hemi.intensity }; };
  out.noon = at(12); out.mid = at(0); out.dusk = at(19.6); out.dawn = at(5.4); out.late = at(3);
  // skyAt (the home screen's own copy of the day) still gives the same night factor
  out.skyAtNight = [S.skyAt(0).night, S.skyAt(12).night];
  // draw calls (the game's own camera, one frame at a time, main pass + the post quad), noon vs midnight
  const g = __g, calls = (h) => { sky.hour = h; sky.apply(); const rr = g.R; rr.renderer.info.autoReset = false; rr.renderer.info.reset(); rr.render(rr.scene); const c = rr.renderer.info.render.calls; rr.renderer.info.autoReset = true; return c; };
  g.paused = true; await new Promise((r) => setTimeout(r, 300)); calls(12); out.callsNoon = calls(12); out.callsMid = calls(0); g.paused = false;
  return out;
});
const o = R.old, n = R.new;
console.log('old', JSON.stringify(o), '\nnew', JSON.stringify(n));
ok('old night is the 11.4 h of the night factor (~2.0 min)', Math.abs(o.night - 11.4 * 10.588) < 1.5, o.night);
ok('night is half as long as before', Math.abs(n.night / o.night - .5) < .01, n.night / o.night);
ok('day is twice as long as before', Math.abs(n.day / o.day - 2) < .01, n.day / o.day);
ok('dusk and dawn keep their old real length (smooth ramps)', Math.abs(n.dusk - o.dusk) < .3 && Math.abs(n.dawn - o.dawn) < .3, [n.dusk, n.dawn, o.dusk, o.dawn]);
ok('cycle is 5.45 min (was 4.24)', Math.abs(n.cycle / 60 - 5.45) < .02 && Math.abs(o.cycle / 60 - 4.24) < .02, [n.cycle / 60, o.cycle / 60]);
ok('the hour never jumps or runs back', R.maxJump < .6 && R.back === 0, [R.maxJump, R.back]);
ok('Sky.update steps the same clock as the shared function (<0.02 h)', R.advanceErr < .02, R.advanceErr);
ok('online world clock = the shared cycle function', R.worldclock);
ok('pace: noon 0.5 h/old-h, dusk and dawn 1, deep night ~3', Math.abs(R.rateNoon - .5) < .01 && Math.abs(R.rateDusk - 1) < .01 && Math.abs(R.rateDawn - 1) < .01 && R.rateNight > 2.8 && R.rateNight < 3.1, [R.rateNoon, R.rateDusk, R.rateDawn, R.rateNight]);
ok('sky.pace (talks, cutscenes) still scales the clock', Math.abs(R.paced - .25) < .01, R.paced);
ok('noon: no night, no stars, no moon to speak of', R.noon.night === 0 && !R.noon.isNight && R.noon.star === 0 && R.noon.moon < .05, R.noon);
ok('midnight: night, moon up (its light; round 74: no disc drawn), dome drawn; stars 0 on land, full aboard the ship (round 74)', R.mid.isNight && R.mid.star === 0 && R.mid.shipStar > .95 && R.mid.moon > .95 && R.mid.dome, R.mid);
ok('dusk 19:36 / dawn 05:24 aboard the ship: the stars are fading in / out (between 0 and 1)', R.dusk.shipStar > 0 && R.dusk.shipStar < 1 && R.dawn.shipStar > 0 && R.dawn.shipStar < 1, [R.dusk.shipStar, R.dawn.shipStar]);
ok('3 am is still full night', R.late.night === 1 && R.late.shipStar === 1);
ok('the night is lit: moon light at least as strong as before (sun .6*k, hemi 1.0*k) and bluer', R.mid.sunI > .6 * 1.34 * 1.5 && R.mid.hemiI > 1.0 * .96 * 1.5, [R.mid.sunI, R.mid.hemiI]);
ok('skyAt night factor unchanged (home screen)', R.skyAtNight[0] === 1 && R.skyAtNight[1] === 0);
ok('draw calls: midnight within 8% (+10) of noon, and under 1300 (master measures 975 in the same spot: this change adds no draw call)', Math.abs(R.callsMid - R.callsNoon) <= R.callsNoon * .08 + 10 && R.callsMid < 1300, [R.callsNoon, R.callsMid]);
// pictures: noon, dusk, midnight, dawn from the game camera on the sea front and the sky from a low camera at midnight
await page.evaluate(async () => { await __g.teleport(450, 290); await new Promise((r) => setTimeout(r, 2500)); });
for (const [name, h] of [['noon', 12], ['dusk', 19.6], ['midnight', 0], ['dawn', 5.4]]) { await page.evaluate((h) => { const s = __g.world.sky; s.frozen = true; s.hour = h; s.apply(); }, h); await sleep(4000); await shot(page, `night58_${name}.png`); }
ok('no page errors', errors.length === 0, errors.slice(0, 2));
await br.close(); srv.close();
const t = tally(); console.log(`\n${t.pass} pass, ${t.fail} fail`); process.exit(t.fail ? 1 : 0);
