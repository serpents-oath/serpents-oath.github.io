#!/usr/bin/env python3
# dmgfont (Roy 19.11): build the bitmap DAMAGE font the floating combat numbers are drawn with (js/dmgfont.js) from Roy's sheet
# refs/dmgfont_ref2.png (1536x1024: five rows, each the digits 0-9 and the words DODGE, MISS, FAIL; orange = her normal hit,
# red = crit, purple = the hit at the top of its roll, blue = a monster's hit on her, green = heals). Only the big top rows are
# read (the boxes under the rule are examples / a mock atlas with a baked backdrop).
#   python3 -I tools/dmgfont_extract.py [--ref PATH] [--soften 0.15] [--scale 0.85] [--wscale 0.62] [--webp 85]
# writes assets/ui/dmgfont.png (the atlas, kept for looking at) and js/dmgfont_data.js (the same atlas as ONE WebP data URL, plus
# every glyph's rect and advance): the launcher ships game.js / style.css only, no loose images, so the sheet travels in the code.
# Keying: the glyphs wear a white outline; whatever non-white region touches the edge of a row band is backdrop (the dark
# gradient and the coloured glow), everything inside the outline is the glyph (fill, dark rim, the counters of 0 / 6 / 8 / 9 / D /
# O / A are rim colour on this sheet). The backdrop pixels just outside the outline get an alpha from their brightness over the
# local backdrop and the outline's white as colour (an anti-aliased edge, no dark halo). Roy 19.11 ("15% softer, not so
# glaring"): --soften s multiplies the coloured pixels' saturation by 1 - s and pulls their brightness down by up to s (the
# brighter the more); the white outline stays. The '+' of a heal is drawn here in the sheet's style (the examples' "+1250" has
# its plus fused to the 1): a slanted rounded cross, the green row's rim and fill gradient, the same white outline.
import argparse, base64, io, json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('--ref', default='/mnt/project-files/serpents-oath/refs/dmgfont_ref2.png')
ap.add_argument('--soften', type=float, default=0.15)
ap.add_argument('--scale', type=float, default=0.85)   # digits: sheet px -> atlas px (sheet digits ~70 px tall; drawn ~35-58 px)
ap.add_argument('--wscale', type=float, default=0.62)  # words (MISS drawn ~25 px tall)
ap.add_argument('--webp', type=int, default=85)
# Roy 19.11 ("a little less drawn": on a scale from the previous font, 0, to this sheet, 100, first 20% then 50% toward the
# previous as previews; his pick: 30%, the game's font): --old t pulls the sheet's drawn traits t of the way toward the old flat
# Silkscreen look (see toward_old). THE SHIPPED FONT IS --old 0.3 (the default); --old 0 is the sheet as first extracted.
# --suffix names other outputs (assets/ui/dmgfont<suffix>.png, js/dmgfont_data<suffix>.js) for previews.
ap.add_argument('--old', type=float, default=0.3)
ap.add_argument('--suffix', default='')
# Roy 19.11 colours ("the old colours were a bit better"): crit 20% more pink than the sheet's red (toward the previous font's
# crit pink #ff4f86), damage taken the previous font's red (#f0262a, as it was: not softened) instead of blue, MISS ~15%
# brighter; normal, max and heal as they were. --colours 0 builds the sheet's own colours.
ap.add_argument('--colours', type=int, default=1)
ap.add_argument('--crit-pink', type=float, default=0.2)
ap.add_argument('--miss-bright', type=float, default=0.15)
A = ap.parse_args()

COLORS = ['o', 'r', 'p', 'b', 'g']                      # orange, red, purple, blue, green (the sheet's rows, top to bottom)
BANDS = [(48, 137), (164, 254), (281, 371), (398, 489), (518, 610)]
X0, X1 = 205, 1530                                     # right of the row labels
WORDS = ['DODGE', 'MISS', 'FAIL']
WHITE = 175                                            # min channel above this: the outline

src = np.asarray(Image.open(A.ref).convert('RGB')).astype(np.float32)


def dilate(m, r):
  o = m.copy()
  for _ in range(r):
    n = o.copy(); n[1:] |= o[:-1]; n[:-1] |= o[1:]; n[:, 1:] |= o[:, :-1]; n[:, :-1] |= o[:, 1:]; o = n
  return o


def dil_round(m, r):
  """dilation by ~r px with a round-ish (octagonal) kernel: cross and square steps in turn"""
  o = m.copy()
  for i in range(r):
    n = o.copy(); n[1:] |= o[:-1]; n[:-1] |= o[1:]; n[:, 1:] |= o[:, :-1]; n[:, :-1] |= o[:, 1:]
    if i % 2: n[1:, 1:] |= o[:-1, :-1]; n[:-1, :-1] |= o[1:, 1:]; n[1:, :-1] |= o[:-1, 1:]; n[:-1, 1:] |= o[1:, :-1]
    o = n
  return o


def key_band(y0, y1):
  """RGBA of one row band, the backdrop keyed out; returns (rgba float array, component label image, labels)"""
  a = src[y0:y1, X0:X1]
  mn = a.min(2)
  white = mn > WHITE
  # backdrop: the non-white region connected to the band's edge (C flood fill)
  im = Image.fromarray(np.where(white, 255, 0).astype(np.uint8)).copy()
  H, W = mn.shape
  for x in range(0, W, 7):
    for y in (0, H - 1):
      if im.getpixel((x, y)) == 0: ImageDraw.floodfill(im, (x, y), 128)
  for y in range(0, H, 7):
    for x in (0, W - 1):
      if im.getpixel((x, y)) == 0: ImageDraw.floodfill(im, (x, y), 128)
  bg = np.asarray(im) == 128
  fg = ~bg
  # the backdrop's own level near the glyphs (its min channel), 6-14 px out
  ring = dilate(fg, 14) & ~dilate(fg, 6)
  bgl = float(np.median(mn[ring]))
  alpha = fg.astype(np.float32)
  rgb = a.copy()
  edge = dilate(fg, 3) & bg
  e = np.clip((mn - bgl) / (235.0 - bgl), 0, 1)
  alpha[edge] = e[edge] ** 1.15
  rgb[edge] = 255.0
  # the outline's own anti-aliased outer pixels (inside fg, greyed by the backdrop): white
  ow = fg & dilate(bg, 1) & (mn > WHITE * .8)
  rgb[ow] = 255.0
  return rgb, alpha, fg, white


def soften(rgb, alpha, white, s):
  """Roy 19.11: the colours 15% softer: saturation x (1 - s), brightness down by up to s (bright pixels most); white kept"""
  if s <= 0: return rgb
  c = rgb / 255.0
  mx = c.max(2); mnc = c.min(2); d = mx - mnc
  sat = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
  coloured = (sat > 0.18) & ~white & (alpha > 0)
  v = mx * (1 - s * mx)                                   # the brighter, the more it comes down
  s2 = sat * (1 - s)
  # rebuild from HSV-ish: keep the hue (the colour's ratios), set new value / saturation
  with np.errstate(invalid='ignore', divide='ignore'):
    k = np.where((d > 0)[..., None], (c - mnc[..., None]) / np.maximum(d, 1e-6)[..., None], 0)   # 0..1 hue shape per channel
  out = (v * (1 - s2))[..., None] + k * (v * s2)[..., None]
  res = np.where(coloured[..., None], out * 255.0, rgb)
  return res


def rgb2hsv(c):
  mx = c.max(-1); mn = c.min(-1); d = mx - mn
  r, g, b = c[..., 0], c[..., 1], c[..., 2]
  with np.errstate(invalid='ignore', divide='ignore'):
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
  h = np.where(d > 0, h, 0)
  return np.stack([h % 1, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx], -1)


def hsv2rgb(x):
  h, s, v = x[..., 0] * 6, x[..., 1], x[..., 2]
  i = np.floor(h) % 6; f = h - np.floor(h)
  p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
  sel = [i == k for k in range(6)]
  r = np.select(sel, [v, q, p, p, t, v]); g = np.select(sel, [t, v, v, q, p, p]); b = np.select(sel, [p, p, t, v, v, q])
  return np.stack([r, g, b], -1)


def coloured_mask(rgb, alpha, white):
  hsv = rgb2hsv(rgb / 255.0)
  return (hsv[..., 1] > 0.18) & ~white & (alpha > 0), hsv


def fill_hsv(rgb, alpha, white):
  """the row's fill colour: the median of its bright coloured pixels (the rim is dark), as hsv (hue as a circular mean)"""
  m, hsv = coloured_mask(rgb, alpha, white)
  f = hsv[m & (hsv[..., 2] > 0.55)]
  a = 2 * np.pi * f[:, 0]
  return np.array([(np.arctan2(np.sin(a).mean(), np.cos(a).mean()) / (2 * np.pi)) % 1, np.median(f[:, 1]), np.median(f[:, 2])])


def recolour(rgb, alpha, white, target):
  """every coloured pixel (fill, gloss, rim) moved so that the row's fill colour becomes target (rgb 0-255): its hue rotated by
  the same angle, its saturation and value scaled by the same ratios, so the gradient, highlights and dark rim keep their shape"""
  m, hsv = coloured_mask(rgb, alpha, white)
  f = fill_hsv(rgb, alpha, white); t = rgb2hsv(np.array(target, np.float32) / 255.0)
  o = hsv.copy()
  o[..., 0] = (hsv[..., 0] + (t[0] - f[0])) % 1
  o[..., 1] = np.clip(hsv[..., 1] * t[1] / f[1], 0, 1)
  o[..., 2] = np.clip(hsv[..., 2] * t[2] / f[2], 0, 1)
  return np.where(m[..., None], hsv2rgb(o) * 255.0, rgb)


def brighten(im, k):
  """a glyph's coloured pixels (not its white outline) k brighter: value x (1 + k), saturation kept"""
  a = np.asarray(im).astype(np.float32)
  white = a[..., :3].min(2) > WHITE
  m, hsv = coloured_mask(a[..., :3], a[..., 3], white)
  hsv[..., 2] = np.clip(hsv[..., 2] * (1 + k), 0, 1)
  a[..., :3] = np.where(m[..., None], hsv2rgb(hsv) * 255.0, a[..., :3])
  return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')


OLD_CRIT_PINK = (255, 79, 134)                          # the previous font's crit (style.css before dmgfont: #ff4f86)
OLD_HURT_RED = (240, 38, 42)                            # the previous font's damage taken (#f0262a)


def comps(fg):
  """connected components of fg (C flood fill), as boxes left to right"""
  lab = Image.fromarray(fg.astype(np.uint8) * 255)
  arr = np.asarray(lab).copy()
  boxes = []
  val = 1
  while True:
    ys, xs = np.nonzero(arr == 255)
    if not len(ys): break
    im = Image.fromarray(arr).copy()
    ImageDraw.floodfill(im, (int(xs[0]), int(ys[0])), val)
    arr = np.asarray(im).copy()
    m = arr == val
    yy, xx = np.nonzero(m)
    if m.sum() > 120: boxes.append((xx.min(), yy.min(), xx.max() + 1, yy.max() + 1, m))
    val += 1
    if val >= 250: raise SystemExit('too many components')
  boxes.sort(key=lambda b: b[0])
  return boxes


glyphs = {}   # name -> RGBA image (sheet scale)
fills = {}
for ci, (c, (y0, y1)) in enumerate(zip(COLORS, BANDS)):
  rgb, alpha, fg, white = key_band(y0, y1)
  rgb = soften(rgb, alpha, white, A.soften)
  if A.colours and c == 'r':                           # crit: the softened red, crit_pink of the way toward the old pink
    f = hsv2rgb(fill_hsv(rgb, alpha, white)) * 255.0
    rgb = recolour(rgb, alpha, white, f + (np.array(OLD_CRIT_PINK) - f) * A.crit_pink)
  if A.colours and c == 'b':                           # damage taken: the old red, as it was
    rgb = recolour(rgb, alpha, white, OLD_HURT_RED)
  bs = comps(fg)
  digits = [b for b in bs if b[0] < 880 - X0]
  words = [b for b in bs if b[0] >= 880 - X0]
  if len(digits) != 10 or len(words) != 3: raise SystemExit(f'row {c}: {len(digits)} digits, {len(words)} words (want 10 + 3)')
  for name, b in [(str(i), d) for i, d in enumerate(digits)] + list(zip(WORDS, words)):
    x0, yy0, x1, yy1, m = b
    pad = 3
    x0, yy0, x1, yy1 = max(0, x0 - pad), max(0, yy0 - pad), min(fg.shape[1], x1 + pad), min(fg.shape[0], yy1 + pad)
    own = dilate(m, 4)[yy0:yy1, x0:x1]                  # only this glyph's pixels (a neighbour's edge is cut away)
    al = alpha[yy0:yy1, x0:x1] * own
    out = np.dstack([rgb[yy0:yy1, x0:x1], al * 255]).clip(0, 255).astype(np.uint8)
    glyphs[c + name] = Image.fromarray(out, 'RGBA')
  # the green row's fill and rim (for the drawn '+'): per height fraction, the fill's median colour; the rim's median
  if c in ('g', 'o'):
    x0, yy0, x1, yy1, m = digits[1]
    sub = rgb[yy0:yy1, x0:x1]; mm = m[yy0:yy1, x0:x1] & ~white[yy0:yy1, x0:x1]
    v = sub.max(2)
    rim = np.median(sub[mm & (v < 90)], axis=0)
    prof = []
    for fy in range(yy1 - yy0):
      row = sub[fy][mm[fy] & (v[fy] >= 140)]
      prof.append(np.median(row, axis=0) if len(row) else None)
    fills[c] = (rim, prof, yy1 - yy0)

# ---- the '+' (green), drawn in the sheet's style at sheet scale x4, then brought down
def paint(m, S, rim, prof):
  """a drawn fill mask (x S supersampled) in the sheet's style: its slant, ~4.5 px dark rim, ~3.5 px white outline, and the
  row's fill gradient (prof: the fill colour per height fraction of a digit), brought down to sheet scale"""
  Hh, W = m.size[1], m.size[0]
  cy = Hh * .52
  m = m.transform(m.size, Image.AFFINE, (1, .16, -.16 * cy, 0, 1, 0), resample=Image.BILINEAR)   # the sheet's slant
  fill = np.asarray(m) > 127
  rimm = dil_round(fill, int(4.5 * S))                  # the sheet's ~4.5 px dark rim
  outm = dil_round(rimm, int(3.5 * S))                  # and its ~3.5 px white outline
  img = np.zeros((Hh, W, 4), np.float32)
  img[outm] = (255, 255, 255, 255)
  img[rimm] = (*rim, 255)
  good = [p for p in prof if p is not None]
  for y in range(Hh):
    fy = y / Hh
    p = prof[min(len(prof) - 1, int(fy * len(prof)))]
    if p is None: p = good[0] if fy < .5 else good[-1]
    img[y][fill[y]] = (*p, 255)
  im = Image.fromarray(img.clip(0, 255).astype(np.uint8), 'RGBA')
  return im.resize((W // S, Hh // S), Image.LANCZOS)


def draw_plus(rim, prof, h):
  S = 4
  W = int(h * .72) * S; Hh = h * S
  cx, cy = W / 2, Hh * .52
  arm, t = Hh * .27, Hh * .095                           # half length, half thickness of the fill
  m = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(m)
  d.rounded_rectangle((cx - arm, cy - t, cx + arm, cy + t), radius=t * .7, fill=255)
  d.rounded_rectangle((cx - t, cy - arm, cx + t, cy + arm), radius=t * .7, fill=255)
  return paint(m, S, rim, prof)


# expfont (Roy 19.11: the EXP gain "like the DMG font, noticeably smaller, a soft white"): the sheet has no X or P, so the word
# EXP is drawn here in the style of its words (DODGE / MISS / FAIL: heavy rounded capitals, rims merged, one outline round the
# word), at their height (66 sheet px with rim and outline), in the orange row's rim and gradient; js/dmgfont.js sizes it.
def draw_exp(rim, prof):
  S = 4; hf = 46                                         # the fill's cap height (sheet px)
  t = hf * .29                                           # stroke
  m0 = 10                                                # room for the slant, rim and outline
  ws = [hf * .62, hf * .80, hf * .66]; gap = 3.0
  W = int((m0 * 2 + sum(ws) + 2 * gap + hf * .2)) * S; Hh = (hf + 2 * m0) * S
  m = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(m)
  y0, y1 = m0 * S, (m0 + hf) * S; T = t * S; r = T * .45
  x = m0 * S
  # E: stem and three bars (the middle one shorter)
  w = ws[0] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x, y0, x + w, y0 + T), radius=r, fill=255)
  d.rounded_rectangle((x, (y0 + y1) / 2 - T * .46, x + w * .88, (y0 + y1) / 2 + T * .46), radius=r, fill=255)
  d.rounded_rectangle((x, y1 - T, x + w, y1), radius=r, fill=255)
  x += w + gap * S
  # X: two thick strokes corner to corner, round ends
  w = ws[1] * S; tt = T * 1.0
  for (ax, ay, bx, by) in ((x + tt / 2, y0 + tt / 2, x + w - tt / 2, y1 - tt / 2), (x + w - tt / 2, y0 + tt / 2, x + tt / 2, y1 - tt / 2)):
    d.line((ax, ay, bx, by), fill=255, width=int(tt))
    for (px, py) in ((ax, ay), (bx, by)): d.ellipse((px - tt / 2, py - tt / 2, px + tt / 2, py + tt / 2), fill=255)
  x += w + gap * S
  # P: stem and a round bowl over the top 62%
  w = ws[2] * S; bh = (y1 - y0) * .62
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x, y0, x + w, y0 + bh), radius=bh / 2, fill=255)
  ih = bh - 2 * T * .92
  d.rounded_rectangle((x + T, y0 + T * .92, x + w - T * .92, y0 + T * .92 + ih), radius=max(1, ih / 2), fill=0)
  return paint(m, S, rim, prof)


# behindfont (Roy 19.11: "the BEHIND text in our font too, in yellow"): the sheet has no B, H or N, so the word BEHIND is drawn
# here as EXP is (the same capitals, stroke, gaps and height), in the orange row's style, then turned yellow (BEHIND_YELLOW, below)
def draw_behind(rim, prof):
  S = 4; hf = 46; t = hf * .29; m0 = 10; gap = 3.0
  ws = [hf * .66, hf * .62, hf * .70, t, hf * .72, hf * .70]   # B E H I N D
  W = int((m0 * 2 + sum(ws) + (len(ws) - 1) * gap + hf * .2)) * S; Hh = (hf + 2 * m0) * S
  m = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(m)
  y0, y1 = m0 * S, (m0 + hf) * S; T = t * S; r = T * .45; ym = (y0 + y1) / 2
  x = m0 * S
  def bowl(x, w, ya, yb):                               # a round bowl right of a stem, from ya to yb (its counter cut out)
    h = yb - ya; d.rounded_rectangle((x, ya, x + w, yb), radius=h / 2, fill=255)
    ih = h - 2 * T * .92
    if ih > 0: d.rounded_rectangle((x + T, ya + T * .92, x + w - T * .92, ya + T * .92 + ih), radius=max(1, ih / 2), fill=0)
  # B: stem, a smaller top bowl and a bigger bottom one
  w = ws[0] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  bowl(x, w * .92, y0, ym + T * .46); bowl(x, w, ym - T * .46, y1)
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  x += w + gap * S
  # E: as in EXP
  w = ws[1] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x, y0, x + w, y0 + T), radius=r, fill=255)
  d.rounded_rectangle((x, ym - T * .46, x + w * .88, ym + T * .46), radius=r, fill=255)
  d.rounded_rectangle((x, y1 - T, x + w, y1), radius=r, fill=255)
  x += w + gap * S
  # H: two stems and a bar
  w = ws[2] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x + w - T, y0, x + w, y1), radius=r, fill=255)
  d.rounded_rectangle((x, ym - T * .46, x + w, ym + T * .46), radius=r, fill=255)
  x += w + gap * S
  # I: one stem
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  x += ws[3] * S + gap * S
  # N: two stems and a thick diagonal from the top left to the bottom right
  w = ws[4] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x + w - T, y0, x + w, y1), radius=r, fill=255)
  d.polygon([(x, y0 + r), (x + T * 1.05, y0), (x + w, y1 - r), (x + w - T * 1.05, y1)], fill=255)
  x += w + gap * S
  # D: a stem and one tall bowl
  w = ws[5] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  h = y1 - y0; d.rounded_rectangle((x, y0, x + w, y1), radius=h * .42, fill=255)
  d.rounded_rectangle((x + T, y0 + T * .92, x + w - T * .92, y1 - T * .92), radius=max(1, (h - 2 * T * .92) * .4), fill=0)
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  return paint(m, S, rim, prof)


# pq1melody (Roy 19.11: a wrong song in the grove's flute stones shows "NOPE" in our font, in red): the word NOPE drawn like EXP
# above (the sheet has no N or P), in the orange row's style; recoloured to the damage-taken red below, its own atlas row 'n'
def draw_nope(rim, prof):
  S = 4; hf = 46
  t = hf * .29
  m0 = 10
  ws = [hf * .9, hf * .96, hf * .76, hf * .68]; gap = 5.0
  W = int((m0 * 2 + sum(ws) + 3 * gap + hf * .2)) * S; Hh = (hf + 2 * m0) * S
  m = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(m)
  y0, y1 = m0 * S, (m0 + hf) * S; T = t * S; r = T * .45
  x = m0 * S
  # N: two stems and the diagonal from the top of the left to the foot of the right, round ends
  w = ws[0] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x + w - T, y0, x + w, y1), radius=r, fill=255)
  d.line((x + T / 2, y0 + T / 2, x + w - T / 2, y1 - T / 2), fill=255, width=int(T * 1.05))
  for (px, py) in ((x + T / 2, y0 + T / 2), (x + w - T / 2, y1 - T / 2)): d.ellipse((px - T / 2, py - T / 2, px + T / 2, py + T / 2), fill=255)
  x += w + gap * S
  # O: a thick rounded ring
  w = ws[1] * S
  d.rounded_rectangle((x, y0, x + w, y1), radius=w * .46, fill=255)
  d.rounded_rectangle((x + T, y0 + T * .92, x + w - T, y1 - T * .92), radius=max(1, (w - 2 * T) * .46), fill=0)
  x += w + gap * S
  # P: stem and a round bowl over the top 62% (as EXP's)
  w = ws[2] * S; bh = (y1 - y0) * .62
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x, y0, x + w, y0 + bh), radius=bh / 2, fill=255)
  ih = bh - 2 * T * .92
  d.rounded_rectangle((x + T, y0 + T * .92, x + w - T * .92, y0 + T * .92 + ih), radius=max(1, ih / 2), fill=0)
  x += w + gap * S
  # E: stem and three bars (the middle one shorter), as EXP's
  w = ws[3] * S
  d.rounded_rectangle((x, y0, x + T, y1), radius=r, fill=255)
  d.rounded_rectangle((x, y0, x + w, y0 + T), radius=r, fill=255)
  d.rounded_rectangle((x, (y0 + y1) / 2 - T * .46, x + w * .88, (y0 + y1) / 2 + T * .46), radius=r, fill=255)
  d.rounded_rectangle((x, y1 - T, x + w, y1), radius=r, fill=255)
  return paint(m, S, rim, prof)


rim, prof, gh = fills['g']
glyphs['g+'] = draw_plus(rim, prof, gh)
# expfont: the '+' and the word EXP in the orange row's style, for the white EXP row (made below; not in the atlas as orange)
rim, prof, gh = fills['o']
glyphs['o+'] = draw_plus(rim, prof, gh)
glyphs['oEXP'] = draw_exp(rim, prof)
glyphs['oBEHIND'] = draw_behind(rim, prof)               # behindfont (turned yellow below; not in the atlas as orange)
glyphs['oNOPE'] = draw_nope(rim, prof)                 # pq1melody (made red below, row 'n'; not in the atlas as orange)


# ---- --old t: t of the way back toward the previous font (flat pixel digits, upright, one dark outline, no gloss)
SLANT = 0.17                                           # the sheet's lean (centre line of 0 / 4 / 7 / MISS: 0.10-0.20)
def toward_old(im, t):
  """the drawn traits of one glyph pulled t toward the old font, its painted height kept:
  gloss - the fill's top-to-bottom gradient and its white highlight blobs blend 2t (at most 0.85: a hint stays) toward the
          fill's flat median colour (the old digits were one flat colour; 2t because the gloss is the most "drawn" trait);
  lean - the italic shear comes back by t (upright old digits);
  white outline - thinned by t of its ~3.5 sheet px (old digits had none), then the glyph is scaled back to its height;
  edge - the soft anti-aliased edge of the alpha gets t harder (the old pixel font's crisp edge)."""
  a = np.asarray(im).astype(np.float32)
  rgb, al = a[..., :3], a[..., 3]
  mn = rgb.min(2); mx = rgb.max(2)
  solid = al > 127
  white = solid & (mn > WHITE)
  # the outline white: white reached from outside (flood over not-solid-or-white from the border); the rest is highlight
  m = Image.fromarray(np.where(~solid | white, 255, 0).astype(np.uint8)).copy()
  pm = Image.fromarray(np.pad(np.asarray(m), 1, constant_values=255)).copy()
  ImageDraw.floodfill(pm, (0, 0), 128)
  outside = np.asarray(pm)[1:-1, 1:-1] == 128
  ring = outside & white
  inner = solid & ~outside
  fillm = inner & (mx >= 120)                          # the bright fill and its highlights (the dark rim is < ~110)
  if fillm.sum():
    flat = np.median(rgb[fillm & ~white], axis=0) if (fillm & ~white).sum() else np.median(rgb[fillm], axis=0)
    k = min(0.85, 2 * t)
    rgb[fillm] = rgb[fillm] + (flat - rgb[fillm]) * k
  # thin the white outline: erode the silhouette by e sheet px (ring pixels only; the rim never moves)
  e = 3.5 * t
  sil = (al / 255.0)
  er = np.asarray(Image.fromarray((sil * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255
  for _ in range(int(e) - 1):
    er = np.asarray(Image.fromarray((er * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255
  fr = e - int(e)
  er2 = np.asarray(Image.fromarray((er * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255
  new = er * (1 - fr) + er2 * fr if int(e) >= 1 else sil * (1 - fr) + er * fr
  keep = ~(ring | (~solid))                            # inside the ring: untouched
  new = np.where(keep, sil, np.minimum(sil, new))
  # harder edge: alpha contrast around 0.5
  hk = 1 + t
  new = np.clip((new - .5) * hk + .5, 0, 1)
  out = np.dstack([rgb, new * 255]).clip(0, 255).astype(np.uint8)
  g = Image.fromarray(out, 'RGBA')
  # upright by t: undo t of the lean (x' = x - t*SLANT*(cy - y)), about the vertical centre, widening the box as needed
  sh = t * SLANT
  if sh:
    pad = int(np.ceil(sh * g.height / 2)) + 1
    big = Image.new('RGBA', (g.width + 2 * pad, g.height), (0, 0, 0, 0)); big.paste(g, (pad, 0))
    cy = g.height / 2
    pa = np.asarray(big).astype(np.float32); pa[..., :3] *= pa[..., 3:4] / 255
    pr = Image.fromarray(pa.clip(0, 255).astype(np.uint8), 'RGBA').transform(big.size, Image.AFFINE, (1, -sh, sh * cy, 0, 1, 0),
                                                                              resample=Image.BICUBIC)
    r = np.asarray(pr).astype(np.float32); al2 = r[..., 3:4]
    r[..., :3] = np.where(al2 > 0, r[..., :3] * 255 / np.maximum(al2, 1), 0)
    g = Image.fromarray(r.clip(0, 255).astype(np.uint8), 'RGBA')
  # scale back to the glyph's painted height before, on a box with the same clear margins (sizes stay the shipped font's)
  def bbox(x): return x.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
  b0, b1 = bbox(im), bbox(g)
  k = (b0[3] - b0[1]) / (b1[3] - b1[1])
  g = g.crop(b1)
  g = g.resize((max(1, round(g.width * k)), b0[3] - b0[1]), Image.LANCZOS)
  box = Image.new('RGBA', (b0[0] + g.width + im.width - b0[2], im.height), (0, 0, 0, 0))
  box.paste(g, (b0[0], b0[1]))
  return box

if A.colours and A.miss_bright:                         # MISS a little brighter (every colour's; only the orange one is shown)
  for c in COLORS: glyphs[c + 'MISS'] = brighten(glyphs[c + 'MISS'], A.miss_bright)

if A.old > 0:
  glyphs = {n: toward_old(g, A.old) for n, g in glyphs.items()}

# expfont (Roy 19.11 "a soft white"): the white row 'w' (digits, '+', EXP) is the orange row's finished glyphs recoloured: every
# coloured pixel turned by one hue / saturation / value move so the orange fill becomes SOFT_WHITE (its gradient and its dark rim,
# now a warm grey, keep their shape); the white outline stays
SOFT_WHITE = (236, 232, 222)
def orange_fill():
  px = []
  for i in range(10):
    a = np.asarray(glyphs['o' + str(i)]).astype(np.float32)
    m, hsv = coloured_mask(a[..., :3], a[..., 3], a[..., :3].min(2) > WHITE)
    px.append(hsv[m & (hsv[..., 2] > 0.55)])
  f = np.concatenate(px); ang = 2 * np.pi * f[:, 0]
  return np.array([(np.arctan2(np.sin(ang).mean(), np.cos(ang).mean()) / (2 * np.pi)) % 1, np.median(f[:, 1]), np.median(f[:, 2])])
OF = orange_fill()
def to_white(im):
  a = np.asarray(im).astype(np.float32)
  m, hsv = coloured_mask(a[..., :3], a[..., 3], a[..., :3].min(2) > WHITE)
  t = rgb2hsv(np.array(SOFT_WHITE, np.float32) / 255.0)
  o = hsv.copy()
  o[..., 0] = (hsv[..., 0] + (t[0] - OF[0])) % 1
  o[..., 1] = np.clip(hsv[..., 1] * t[1] / OF[1], 0, 1)
  o[..., 2] = np.clip(hsv[..., 2] * t[2] / OF[2], 0, 1)
  a[..., :3] = np.where(m[..., None], hsv2rgb(o) * 255.0, a[..., :3])
  return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
for n in [str(i) for i in range(10)] + ['+', 'EXP']: glyphs['w' + n] = to_white(glyphs['o' + n])

# behindfont (Roy 19.11 "in yellow"): BEHIND the orange row's way, its fill moved to a clear yellow (the 15%-soft family of the
# other colours: the previous font's #ffe36a damage yellow, a little deeper so it reads on grass)
BEHIND_YELLOW = (242, 208, 64)
def to_rgb(im, target):
  a = np.asarray(im).astype(np.float32)
  m, hsv = coloured_mask(a[..., :3], a[..., 3], a[..., :3].min(2) > WHITE)
  t = rgb2hsv(np.array(target, np.float32) / 255.0)
  o = hsv.copy()
  o[..., 0] = (hsv[..., 0] + (t[0] - OF[0])) % 1
  o[..., 1] = np.clip(hsv[..., 1] * t[1] / OF[1], 0, 1)
  o[..., 2] = np.clip(hsv[..., 2] * t[2] / OF[2], 0, 1)
  a[..., :3] = np.where(m[..., None], hsv2rgb(o) * 255.0, a[..., :3])
  return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
glyphs['yBEHIND'] = to_rgb(glyphs['oBEHIND'], BEHIND_YELLOW)
# pq1melody: NOPE in the damage-taken red (the game's red, OLD_HURT_RED; the blue row of the sheet is drawn in it too)
def to_red(im):
  a = np.asarray(im).astype(np.float32)
  a[..., :3] = recolour(a[..., :3], a[..., 3], a[..., :3].min(2) > WHITE, OLD_HURT_RED)
  return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
glyphs['nNOPE'] = to_red(glyphs['oNOPE'])

# ---- the atlas: one row per colour: digits (x scale), the '+' on green, then the words (x wscale)
def scaled(im, k):
  w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
  # premultiplied resize, so the transparent edge brings in no colour
  a = np.asarray(im).astype(np.float32); a[..., :3] *= a[..., 3:4] / 255
  r = np.asarray(Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS)).astype(np.float32)
  al = r[..., 3:4]; r[..., :3] = np.where(al > 0, r[..., :3] * 255 / np.maximum(al, 1), 0)
  return Image.fromarray(r.clip(0, 255).astype(np.uint8), 'RGBA')

order = []
for c in COLORS:
  row = [(c + str(i), A.scale) for i in range(10)]
  if c == 'g': row.append(('g+', A.scale))
  row += [(c + w, A.wscale) for w in WORDS]
  order.append(row)
order.append([('w' + str(i), A.scale) for i in range(10)] + [('w+', A.scale), ('wEXP', A.wscale)]   # expfont: the EXP row, last
             + [('yBEHIND', A.wscale)])                # behindfont: the yellow BEHIND at its end (no other rect moves)
order.append([('nNOPE', A.wscale)])                    # pq1melody: the red NOPE row (after EXP)
items = {n: scaled(glyphs[n], k) for row in order for n, k in row}
GAP = 4                                                # (a sprite drawn at a fraction of a px never picks up its neighbour)
rows_h = [max(items[n].height for n, _ in row) for row in order]
W = max(sum(items[n].width + GAP for n, _ in row) for row in order)
Hh = sum(h + GAP for h in rows_h)
atlas = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
rects = {}
y = 0
for row, rh in zip(order, rows_h):
  x = 0
  for n, k in row:
    im = items[n]
    atlas.paste(im, (x, y + rh - im.height))           # bottom-aligned in the row
    rects[n] = [x, y + rh - im.height, im.width, im.height]
    x += im.width + GAP
  y += rh + GAP

os.makedirs(os.path.join(ROOT, 'assets/ui'), exist_ok=True)
atlas.save(os.path.join(ROOT, f'assets/ui/dmgfont{A.suffix}.png'), optimize=True)
buf = io.BytesIO(); atlas.save(buf, 'WEBP', quality=A.webp, method=6, alpha_quality=100)
url = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
digit_h = round(float(np.median([rects[c + str(i)][3] for c in COLORS for i in range(10)])), 1)
word_h = round(float(np.median([rects[c + w][3] for c in COLORS for w in WORDS])), 1)
js = ('// GENERATED by tools/dmgfont_extract.py (python3 -I tools/dmgfont_extract.py): do not edit by hand.\n'
      f'// Roy 19.11 dmgfont: atlas {W}x{Hh}, soften {A.soften}, digits x{A.scale}, words x{A.wscale} of refs/dmgfont_ref2.png.\n'
      + (f'// --old {A.old}: that much of the way back toward the previous font (Roy 19.11: 0.3 ships).\n' if A.old else '')
      + (f'// colours: crit {A.crit_pink} toward the old pink, damage taken the old red, MISS +{A.miss_bright} (Roy 19.11).\n' if A.colours else '')
      + 
      '// R: name -> [x, y, w, h] in atlas px (name = colour o/r/p/b/g + glyph 0-9, +, DODGE, MISS, FAIL; w: the soft white EXP row,\n'
      '// 0-9, + and EXP; yBEHIND: the yellow BEHIND; n: the red NOPE word). DH / WH: the median\n'
      '// digit / word height in atlas px (js/dmgfont.js sizes every glyph in em from these).\n'
      f'export const W = {W}, H = {Hh}, DH = {digit_h}, WH = {word_h};\n'
      f'export const R = {json.dumps(rects, separators=(",", ":"))};\n'
      f'export const URL = "{url}";\n')
open(os.path.join(ROOT, f'js/dmgfont_data{A.suffix}.js'), 'w').write(js)
print(f'atlas {W}x{Hh}, png {os.path.getsize(os.path.join(ROOT, f"assets/ui/dmgfont{A.suffix}.png"))} B, webp {len(buf.getvalue())} B, digit h {digit_h}, word h {word_h}')
