// SKILLS V4 tests: shared bench pieces for the batch tests (adopt them in a test's in-page BENCH string; nothing here runs on its
// own). HOLD_FOE is page source that defines holdFoe(e, look):
//   look false   the numbers' hold: a frozen stagger (state 'stagger', t 1e9): it never acts, its pose does not draw
//   look true    the pictures' hold: a long stun, AND out of its 'spawn' state first. A freshly spawned foe stays in 'spawn' until
//                its own update moves it on, and a stunned foe never updates that far: held by the stun alone it stays unseen and
//                untargetable (alive() is false) in every picture (found in batch 2; the b01 / b02 benches use this now)
// Usage:  import { HOLD_FOE } from './skillsv4_bench.mjs';  const BENCH = `window.__B = (() => { ${HOLD_FOE} ... holdFoe(e, !!window.__look) ... })();`;
export const HOLD_FOE = `const holdFoe = (e, look = false) => { e.petT = 0; if (look) { e.state = 'idle'; e.stunT = 1e9; } else { e.state = 'stagger'; e.t = 1e9; } return e; };`;
