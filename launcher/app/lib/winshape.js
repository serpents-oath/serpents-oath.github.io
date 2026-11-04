'use strict';
// The launcher window's shape (Roy 2.11: "when the launcher is resized it must keep its proportions").
// The window is drawn for 3:2 (its first size has always been a 3:2 quarter of the screen); from 1.6.2 it stays 3:2:
//   * a live resize is held to 3:2 by BrowserWindow.setAspectRatio (Windows, macOS);
//   * the smallest size is 3:2 too (1020 x 680, less on a small screen);
//   * "maximize" (the title-bar button, a double-click on the bar) does not fill the screen, which is seldom 3:2: it makes
//     the largest 3:2 window that fits the work area, centred ("zoomed"), and the same button puts the earlier size back;
//   * anything that still lands off 3:2 (a Windows snap to half the screen, a window manager that ignores the hint)
//     is put back to 3:2 when the resize ends (conform).
// Plain geometry, no Electron here: test/winshape.test.mjs checks it.

const ASPECT = 3 / 2;
// The smallest size (Roy 4.11): the smallest 3:2 size at which every screen of the launcher (sign-in / register, the main page
// with its side panel, tiles and clip, install / update progress, the install panel, the dialogs, the footer) still fits whole, in
// Hebrew, English and Spanish, with nothing clipped, overlapping or dropped by a media query. Below 1020 x 680 the Spanish footer
// (the busy EXIT label, the HERCULES and account badges) no longer fits its row. test/minsize.test.mjs checks it in the real page.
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
