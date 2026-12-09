'use strict';
// The launcher window's shape (Roy 2.11: "when the launcher is resized it must keep its proportions"; Roy 09.12: "wider
// rather than squarish"). The window is 16:9 (it was 3:2 from 1.6.2 to 1.7.9), the common wide shape that fits every
// normal screen (16:9 laptops and monitors, 16:10, and an ultrawide, where it sits in the middle), and it stays 16:9:
//   * a live resize is held to 16:9 by BrowserWindow.setAspectRatio (Windows, macOS);
//   * the smallest size is 16:9 too (1209 x 680, less on a small screen);
//   * "maximize" (the title-bar button, a double-click on the bar) does not fill the screen, which is not always 16:9: it
//     makes the largest 16:9 window that fits the work area, centred ("zoomed"), and the same button puts the earlier size back;
//   * anything that still lands off 16:9 (a Windows snap to half the screen, a window manager that ignores the hint)
//     is put back to 16:9 when the resize ends (conform).
// Plain geometry, no Electron here: test/winshape.test.mjs checks it.

const ASPECT = 16 / 9;
// The smallest size (Roy 4.11): the smallest size at which every screen of the launcher (sign-in / register, the main page
// with its side panel, tiles and clip, install / update progress, the install panel, the dialogs, the footer) still fits whole, in
// Hebrew, English and Spanish, with nothing clipped, overlapping or dropped by a media query. At 3:2 that was 1020 x 680 (below
// 1020 px the Spanish footer no longer fits its row); at 16:9 the window is wider for the same height, so the height is what
// limits it: 680 px tall (1209 px wide), the same height as before, so no screen gets shorter than it was.
// test/minsize.test.mjs checks it in the real page.
const MIN_HEIGHT = 680;

const round = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });

// the largest rectangle of this aspect inside the area, centred in it
function fitAspect(area, aspect = ASPECT) {
  let w = area.width, h = w / aspect;
  if (h > area.height) { h = area.height; w = h * aspect; }
  w = Math.floor(w); h = Math.floor(h);
  return { x: Math.round(area.x + (area.width - w) / 2), y: Math.round(area.y + (area.height - h) / 2), width: w, height: h };
}

// the smallest size: MIN_HEIGHT tall at the aspect, or less when the work area is smaller than that
function minSize(wa, aspect = ASPECT) {
  let h = Math.min(MIN_HEIGHT, wa.height), w = Math.round(h * aspect);
  if (w > wa.width) { w = wa.width; h = Math.round(w / aspect); }
  return { width: w, height: h };
}

// the first size: about a quarter of the work area (taskbar / dock left out), at the aspect, centred
function initialBounds(wa, aspect = ASPECT) {
  const min = minSize(wa, aspect);
  let h = Math.round(Math.sqrt((wa.width * wa.height * 0.25) / aspect)), w = Math.round(h * aspect);
  if (h < min.height) { h = min.height; w = min.width; }
  if (w > wa.width || h > wa.height) ({ width: w, height: h } = fitAspect({ x: 0, y: 0, width: wa.width, height: wa.height }, aspect));
  return { x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h, minWidth: min.width, minHeight: min.height };
}

const isAspect = (b, aspect = ASPECT, tol = 2) => Math.abs(b.width - b.height * aspect) <= tol;

// a size that left the aspect, put back: the area it had is kept (so a snap to half the screen stays about as big),
// at least the minimum, at most what fits the work area, about the same centre, and inside the work area
function conform(b, wa, aspect = ASPECT) {
  if (isAspect(b, aspect)) return null;
  const min = minSize(wa, aspect), max = fitAspect(wa, aspect);
  let h = Math.sqrt((b.width * b.height) / aspect);
  h = Math.min(Math.max(h, min.height), max.height);
  const w = Math.min(Math.round(h * aspect), max.width); h = Math.round(w / aspect);
  let x = b.x + (b.width - w) / 2, y = b.y + (b.height - h) / 2;
  x = Math.min(Math.max(x, wa.x), wa.x + wa.width - w); y = Math.min(Math.max(y, wa.y), wa.y + wa.height - h);
  return round({ x, y, width: w, height: h });
}

// the zoomed window: the largest one at the aspect in the work area
const zoomBounds = (wa, aspect = ASPECT) => fitAspect(wa, aspect);
const sameBounds = (a, b, tol = 2) => !!a && !!b && ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= tol);

// the size to go back to from zoomed: the one before, moved inside the work area if the screen changed since
function restoreBounds(prev, wa, aspect = ASPECT) {
  if (!prev) return initialBounds(wa, aspect);
  const b = conform(prev, wa, aspect) || { ...prev };
  const max = fitAspect(wa, aspect);
  if (b.width > max.width) { b.width = max.width; b.height = max.height; }
  b.x = Math.min(Math.max(b.x, wa.x), wa.x + wa.width - b.width); b.y = Math.min(Math.max(b.y, wa.y), wa.y + wa.height - b.height);
  return round(b);
}

module.exports = { ASPECT, MIN_HEIGHT, fitAspect, minSize, initialBounds, isAspect, conform, zoomBounds, sameBounds, restoreBounds };
