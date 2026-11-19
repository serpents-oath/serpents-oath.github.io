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
  if c == 'g':
    x0, yy0, x1, yy1, m = digits[1]
    sub = rgb[yy0:yy1, x0:x1]; mm = m[yy0:yy1, x0:x1] & ~white[yy0:yy1, x0:x1]
    v = sub.max(2)
    rim = np.median(sub[mm & (v < 90)], axis=0)
    prof = []
    for fy in range(yy1 - yy0):
      row = sub[fy][mm[fy] & (v[fy] >= 140)]
      prof.append(np.median(row, axis=0) if len(row) else None)
    fills['g'] = (rim, prof, yy1 - yy0)

# ---- the '+' (green), drawn in the sheet's style at sheet scale x4, then brought down
def draw_plus(rim, prof, h):
  S = 4
  W = int(h * .72) * S; Hh = h * S
  cx, cy = W / 2, Hh * .52
  arm, t = Hh * .27, Hh * .095                           # half length, half thickness of the fill
  m = Image.new('L', (W, Hh), 0); d = ImageDraw.Draw(m)
  d.rounded_rectangle((cx - arm, cy - t, cx + arm, cy + t), radius=t * .7, fill=255)
  d.rounded_rectangle((cx - t, cy - arm, cx + t, cy + arm), radius=t * .7, fill=255)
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


rim, prof, gh = fills['g']
glyphs['g+'] = draw_plus(rim, prof, gh)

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
atlas.save(os.path.join(ROOT, 'assets/ui/dmgfont.png'), optimize=True)
buf = io.BytesIO(); atlas.save(buf, 'WEBP', quality=A.webp, method=6, alpha_quality=100)
url = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
digit_h = round(float(np.median([rects[c + str(i)][3] for c in COLORS for i in range(10)])), 1)
word_h = round(float(np.median([rects[c + w][3] for c in COLORS for w in WORDS])), 1)
js = ('// GENERATED by tools/dmgfont_extract.py (python3 -I tools/dmgfont_extract.py): do not edit by hand.\n'
      f'// Roy 19.11 dmgfont: atlas {W}x{Hh}, soften {A.soften}, digits x{A.scale}, words x{A.wscale} of refs/dmgfont_ref2.png.\n'
      '// R: name -> [x, y, w, h] in atlas px (name = colour o/r/p/b/g + glyph 0-9, +, DODGE, MISS, FAIL). DH / WH: the median\n'
      '// digit / word height in atlas px (js/dmgfont.js sizes every glyph in em from these).\n'
      f'export const W = {W}, H = {Hh}, DH = {digit_h}, WH = {word_h};\n'
      f'export const R = {json.dumps(rects, separators=(",", ":"))};\n'
      f'export const URL = "{url}";\n')
open(os.path.join(ROOT, 'js/dmgfont_data.js'), 'w').write(js)
print(f'atlas {W}x{Hh}, png {os.path.getsize(os.path.join(ROOT, "assets/ui/dmgfont.png"))} B, webp {len(buf.getvalue())} B, digit h {digit_h}, word h {word_h}')
