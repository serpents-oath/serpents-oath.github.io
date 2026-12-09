// The launcher window's smallest size (lib/winshape.js MIN_HEIGHT, 16:9; 3:2 until launcher 1.7.9) is the smallest at which the real launcher page still fits whole:
// every screen and state (sign-in, register, forgot / reset, finish, confirm, main page with its side panel, tiles and clip, install panel,
// install / update / repair / launch progress, status errors, banners, menus, dialogs, footer), in Hebrew, English and Spanish, with nothing
// clipped, cut off, overlapping, outside the window or dropped by a media query (test/ui-sweep.mjs says what is checked).
// Loads app/ui/index.html in headless Chromium with a stubbed window.soLauncher; skipped where playwright / Chromium are not installed.
//   node --test launcher/test/minsize.test.mjs      (PLAYWRIGHT=path to playwright's index.mjs, CHROMIUM=path to chrome, when not found)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { require, LIB } from './helpers.mjs';
import { Sweep, SCREENS, LANGS, sweepSize, loadPlaywright } from './ui-sweep.mjs';

const S = require(path.join(LIB, 'winshape.js'));
const BIG = { x: 0, y: 0, width: 3840, height: 2000 };
const MIN = S.minSize(BIG);
const skip = (await loadPlaywright()) ? false : 'playwright is not installed';
const show = (bad) => Object.entries(bad).map(([k, v]) => `${k}\n    ${v.slice(0, 6).join('\n    ')}`).join('\n  ');

test('the smallest size is 16:9 and the screens list covers the launcher', () => {
  assert.ok(S.isAspect(MIN, 16 / 9, 1), JSON.stringify(MIN));
  assert.ok(SCREENS.length >= 40 && LANGS.length === 3);
});

test(`every screen fits at the smallest size, ${MIN.width}x${MIN.height}, in he / en / es`, { skip, timeout: 600000 }, async () => {
  const sw = await new Sweep().open();
  try {
    const bad = await sweepSize(sw, MIN.width, MIN.height);
    assert.deepEqual(Object.keys(bad), [], `something does not fit at ${MIN.width}x${MIN.height}:\n  ${show(bad)}`);
  } finally { await sw.close(); }
});

test('the check has teeth: at the old 570x380 and a little under the smallest size the UI does not fit', { skip, timeout: 600000 }, async () => {
  const sw = await new Sweep().open();
  try {
    const old = await sweepSize(sw, 570, 380, { screens: SCREENS.slice(0, 3), langs: ['en'] });
    assert.ok(Object.keys(old).length >= 2, 'the main page does not fit 570x380 (the side panel, the clip and the tiles are cramped or dropped)');
    // (16:9, Roy 09.12) the height sets the smallest size now: the Spanish "HERCULES explained" dialog is the first screen that
    // no longer fits a little under it (at 3:2 it was the width: the busiest Spanish footer)
    const busy = SCREENS.filter((s) => s.name === 'dialog: HERCULES explained');
    const uh = MIN.height - 16, uw = Math.round(uh * S.ASPECT);
    const under = await sweepSize(sw, uw, uh, { screens: busy, langs: ['es'] });
    assert.ok(Object.keys(under).length === 1, `the Spanish HERCULES dialog should not fit ${uw}x${uh}`);
  } finally { await sw.close(); }
});
