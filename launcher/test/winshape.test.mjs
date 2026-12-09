// The launcher window keeps its 16:9 shape (lib/winshape.js, Roy 2.11; 16:9 since Roy 09.12, 3:2 before): first size, smallest
// size, "maximize" (zoom) and restore, and a size that left 16:9 put back, on the work areas of common screens (taskbar / dock / menu bar left out).
//   node --test launcher/test/winshape.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { require, LIB } from './helpers.mjs';

const S = require(path.join(LIB, 'winshape.js'));
const ratio = (b) => b.width / b.height;
const A = 16 / 9;
const inside = (b, wa) => b.x >= wa.x && b.y >= wa.y && b.x + b.width <= wa.x + wa.width && b.y + b.height <= wa.y + wa.height;
// Windows 1280x720 / 1600x900 / 1920x1080 (a 48 px taskbar), macOS 1440x900 (25 px menu bar + dock), a second screen at
// an offset, and a 4K screen at 150 %
const SCREENS = {
  'win 1280x720': { x: 0, y: 0, width: 1280, height: 672 },
  'win 1600x900': { x: 0, y: 0, width: 1600, height: 852 },
  'win 1920x1080': { x: 0, y: 0, width: 1920, height: 1032 },
  'mac 1440x900': { x: 0, y: 25, width: 1440, height: 795 },
  'second screen': { x: 1920, y: -200, width: 2560, height: 1400 },
  '4K at 150%': { x: 0, y: 0, width: 2560, height: 1392 },
};

test('the shape is 16:9 (Roy 09.12: wider rather than squarish; it was 3:2)', () => {
  assert.equal(S.ASPECT, 16 / 9);
});

for (const [name, wa] of Object.entries(SCREENS)) {
  test(`${name}: first size about a quarter of the screen, 16:9, centred; smallest size 16:9; zoom fills one side; restore`, () => {
    const b = S.initialBounds(wa);
    assert.ok(S.isAspect(b, A, 1), JSON.stringify(b));
    assert.ok(inside(b, wa));
    const frac = (b.width * b.height) / (wa.width * wa.height), m = S.minSize(wa);
    if ((Math.sqrt((wa.width * wa.height * 0.25) / A) >= m.height)) assert.ok(frac > 0.24 && frac <= 0.255, `${(frac * 100).toFixed(1)}%`);
    else assert.deepEqual([b.width, b.height], [m.width, m.height], 'a quarter of the screen would be below the smallest size: the smallest size');
    assert.ok(Math.abs(b.x + b.width / 2 - (wa.x + wa.width / 2)) <= 1 && Math.abs(b.y + b.height / 2 - (wa.y + wa.height / 2)) <= 1, 'centred');
    assert.deepEqual([b.minWidth, b.minHeight], [m.width, m.height]);
    assert.ok(S.isAspect(m, A, 1) && m.height <= 680, `smallest size ${JSON.stringify(m)}`);
    assert.ok(b.width >= b.minWidth && b.height >= b.minHeight);

    const z = S.zoomBounds(wa);
    assert.ok(S.isAspect(z, A, 1) && inside(z, wa), JSON.stringify(z));
    assert.ok(z.width === wa.width || z.height === wa.height, 'as large as fits');
    assert.ok(S.sameBounds(S.restoreBounds(b, wa), b), 'restore puts the earlier size back');
  });
}

test('the smallest size: 1209 x 680 on any screen that has room, 16:9 (lib/winshape.js MIN_HEIGHT, test/minsize.test.mjs)', () => {
  assert.equal(S.MIN_HEIGHT, 680);
  assert.deepEqual(S.minSize({ x: 0, y: 0, width: 1920, height: 1032 }), { width: 1209, height: 680 });
  assert.deepEqual(S.minSize({ x: 0, y: 0, width: 1280, height: 672 }), { width: 1195, height: 672 }, 'a work area shorter than that: as tall as it is');
});

test('a small screen: the smallest size, the first size and zoom still 16:9 and inside it', () => {
  const wa = { x: 0, y: 0, width: 800, height: 352 };
  const m = S.minSize(wa); assert.deepEqual(m, { width: 626, height: 352 });
  const b = S.initialBounds(wa); assert.ok(S.isAspect(b, A, 1) && inside(b, wa) && b.width >= m.width, JSON.stringify(b));
  const narrow = { x: 0, y: 0, width: 500, height: 700 };
  assert.deepEqual(S.minSize(narrow), { width: 500, height: 281 });
  const z = S.zoomBounds(narrow); assert.deepEqual([z.width, z.height], [500, 281]); assert.ok(inside(z, narrow));
});

test('conform: a size that left 16:9 (a snap to half the screen, a window manager) is put back, near where it was', () => {
  const wa = SCREENS['win 1920x1080'];
  assert.equal(S.conform({ x: 100, y: 100, width: 1280, height: 720 }, wa), null, 'already 16:9: left alone');
  assert.equal(S.conform({ x: 100, y: 100, width: 1281, height: 720 }, wa), null, 'a pixel of rounding is fine');
  const half = S.conform({ x: 0, y: 0, width: 960, height: 1032 }, wa); // Windows snap to the left half
  assert.ok(S.isAspect(half, A, 1) && inside(half, wa), JSON.stringify(half));
  const full = S.conform({ x: 0, y: 0, width: 1920, height: 1032 }, wa); // filled by a window manager
  assert.ok(S.sameBounds(full, S.zoomBounds(wa), 1), JSON.stringify(full));
  const tiny = S.conform({ x: 1800, y: 1000, width: 300, height: 100 }, wa); // below the smallest size, off the edge
  assert.ok(S.isAspect(tiny, A, 1) && inside(tiny, wa) && tiny.height >= S.minSize(wa).height, JSON.stringify(tiny));
  const tall = S.conform({ x: 500, y: 100, width: 600, height: 800 }, wa);
  assert.ok(S.isAspect(tall, A, 1) && inside(tall, wa), JSON.stringify(tall));
  assert.ok(Math.abs(ratio(tall) - A) < 0.01);
});

test('restore after the screen changed (zoomed on a big screen, restored on a small one): inside and 16:9', () => {
  const prev = { x: 1960, y: 0, width: 1600, height: 900 };
  const wa = SCREENS['win 1280x720'];
  const r = S.restoreBounds(prev, wa);
  assert.ok(S.isAspect(r, A, 1) && inside(r, wa), JSON.stringify(r));
  assert.ok(S.isAspect(S.restoreBounds(null, wa), A, 1), 'nothing to restore: the first size');
});
