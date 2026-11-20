// Attack speed (small-fixes): every weapon's whole basic combo takes about as long as three of the bow's shots (the bow's own
// combo). The real engine in headless Chromium (online, so the job weapons exist): V holds each weapon, presses attack every
// other frame at 60 fps (combat93: the hit-stop is visual only, its time a fixed pad after the finisher: catalog.js comboPad), and the wall
// time between two starts of the combo's first move is the combo's duration.
//   PORT=9791 node tests/attack_speed.mjs          prints one line per weapon: duration in seconds and its ratio to the bow's
//   TREE=/path/to/another/checkout                 (env) serves that tree instead (to print the "before" of master: no checks then)
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9791), TREE = process.env.TREE, TOL = +(process.env.TOL || .07);
const srv = await serve(TREE || ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { lvl: 100, label: 'attack speed' });
  await quiet(page); await freshServer(page);
  const rows = await page.evaluate(async () => {
    const g = __g, C = await import('/js/catalog.js'), H = g.hero, p = g.player, out = [];
    const W = await import('/js/weapons.js');
    const all = Object.keys(W.WEAPONS), of = (c) => all.filter((id) => C.catOf(id) === c)[0];
    const ids = {
      sword1: of('sword1'), axe1: of('axe1'), sword2: of('sword2'), axe2: of('axe2'), spear2: of('spear2'), dualSword: of('dualSword'), dualAxe: of('dualAxe'),
      dagger: 'sa_rog_harbor_shiv@40', bow: 'sa_arc_shepherd_bow@40', wand: 'sa_mag_olive_wand@40', staff: 'sa_mag_crook_staff@40', greatbow: 'sa_arc_war_greatbow@40', village_spear: 'village_spear', village_blade: 'village_blade',
    };
    const measure = (secs = 30) => {
      p.cancelAttack(); p.atkCd = 0; p.inv = 0; p.hitT = 0; p.block = false; p.charge = -1; p.skillT = -1; p.facing = 0;
      const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, oph = g.playerHit, osm = p.startMove, god = g.godmode; g.godmode = true;
      let wall = 0, stop = 0, f = 0; const starts = [];
      // combat93: the hit-stop is a pose freeze now (no world slow to emulate); its time is a fixed part of the recovery after the
      // finisher in the engine itself (catalog.js comboPad), so a blow is only passed on (shots and orbs fly as before)
      g.playerHit = (pp, combo, h, ev) => { const x = (h && h[2]) || {}; if (x.shot || x.orb) return oph(pp, combo, h, ev); return true; };
      p.startMove = function (st, i, ...a) { starts.push([wall, i]); return osm.call(this, st, i, ...a); };
      try {
        while (wall < secs) {
          let gdt = 1 / 60; if (stop > 0) { stop -= 1 / 60; gdt *= .16; }
          wall += 1 / 60; g.time += gdt; p.pos.set(x0, y0, z0);
          p.update(gdt, { move: { x: 0, y: 0 }, attack: f % 2 === 0, attackHeld: false, block: false, sprint: false });
          for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(gdt) === false) g.updaters.splice(i, 1);
          f++;
        }
      } finally { g.playerHit = oph; p.startMove = osm; g.godmode = god; }
      const firsts = starts.filter((s) => s[1] === 0).map((s) => s[0]);
      return firsts.length > 2 ? (firsts[firsts.length - 1] - firsts[1]) / (firsts.length - 2) : null; // (the first combo starts cold: left out)
    };
    for (const [name, id] of Object.entries(ids)) {
      C.resolve(id); if (!H.weapons.includes(id)) H.weapons.push(id);
      H.gear.shield = null; H.stowedShield = null; p.equip(id);
      if (name === 'bow' || name === 'greatbow') { const ar = 'sa_arc_bronze_arrows@40'; C.resolve(ar); if (!H.gearOwned.includes(ar)) H.gearOwned.push(ar); H.wear(ar); } // (arrows in the off hand: a bow with none is a close blow)
      p.wearGear();
      out.push({ name, style: H.W.style, secs: measure() });
    }
    // a two-hander held in one hand with a shield (mastery, level 100) plays the sword's moves at the sword's pace
    const sh = Object.keys(W.GEAR).find((k) => C.catOf?.(k) === 'shield') || 'shield_crescent';
    for (const name of ['sword2', 'axe2']) {
      const id = ids[name]; if (!H.gearOwned.includes(sh)) H.gearOwned.push(sh);
      p.equip(id); H.wear(sh); p.wearGear();
      out.push({ name: name + '+shield', style: H.W.style, stance: H.equip?.stance, secs: measure() });
      H.gear.shield = null; p.wearGear();
    }
    return out;
  });
  const bow = rows.find((r) => r.name === 'bow').secs;
  for (const r of rows) console.log(`      ${r.name.padEnd(14)} ${String(r.style).padEnd(9)} ${r.secs?.toFixed(3)} s  x${(r.secs / bow).toFixed(2)} of the bow's combo (${(bow / 3).toFixed(3)} s a shot)`);
  if (!TREE) {
    for (const r of rows) {
      if (r.name === 'greatbow' || r.name.startsWith('village')) continue; // (the greatbow is the slow heavy bow on purpose; the old named weapons are checked below)
      ok(`${r.name}: combo ${r.secs?.toFixed(2)} s is within ${Math.round(TOL * 100)}% of three bow shots (${bow.toFixed(2)} s)`, r.secs != null && Math.abs(r.secs / bow - 1) <= TOL);
    }
    for (const r of rows.filter((x) => x.name.startsWith('village'))) ok(`${r.name} (an old named weapon): same cadence`, r.secs != null && Math.abs(r.secs / bow - 1) <= TOL);
    // since the published v1.121126 recovery (e00f904, 14.11; CHANGE_LEDGER 16.11 "Why (coordinator 16.11)": the game does what
    // v1.121126 does) the basic attack is a loop of catalog.js LOOP_BLOWS = 4 even blows, each a third of the old three-shot combo
    // (blowGap), so first move to first move is four blows: 2.98 s x 4 / 3 = 3.97 s; the pace of one blow (0.99 s) is unchanged
    ok('the bow itself: a loop of four even shots, about 3.97 s = 0.99 s a shot (three shots 2.98 s: 2.1 before Roy 07.11\'s 20% slower attacks, 2.58 before combat57\'s further 15%)', Math.abs(bow - 2.98 * 4 / 3) < .15, bow.toFixed(3));
    ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`ATTACK SPEED: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
