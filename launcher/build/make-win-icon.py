#!/usr/bin/env python3
"""Windows icon (launcher/app/icon.ico) from the Medusa emblem (launcher/app/ui/assets/medusa-emblem.png).

    python3 launcher/build/make-win-icon.py [EMBLEM.png] [OUT.ico]      (needs Pillow)

The emblem is a round medallion with snake heads, a top knot and a bottom point sticking out of it. Windows draws the
taskbar / title-bar icon into a fixed 24 px slot (100%; 32/40/48 at 125-200%), so the round medallion itself is sized to
fill each canvas, keeping SAFE px of transparent margin round it; only the tips that stick out past the round silhouette
(the side snake heads' snouts) run to the canvas edge. Same art, same colours, same centre: only the scale changed
(round 63: 1.16x at 24 px, 1.19x at 32/48/64, 1.21x at 256 the old icon's linear size, about 1.4x its area; the old icon
kept the whole emblem, heads included, inside the square, so its round medallion was only 78% of the canvas).

Every size is drawn straight from the full-size emblem (no chain of downscales); 16-48 px get a light unsharp mask
(premultiplied, so the transparent edge gets no dark/light halo). Sizes below 256 are stored as classic 32-bit DIBs
(the most compatible form for resedit, NSIS and the shell), 256 as PNG.
The macOS .icns (make-icns.mjs) and icon.png / ui/assets/icon-*.png are not made here and are unchanged.
"""
import io, struct, sys
from PIL import Image, ImageChops, ImageFilter

HERE = __file__.rsplit('/', 1)[0]
SRC = sys.argv[1] if len(sys.argv) > 1 else HERE + '/../app/ui/assets/medusa-emblem.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE + '/../app/icon.ico'
SIZES = [16, 20, 24, 32, 40, 48, 64, 256]
R_SRC = 147.0   # radius of the medallion's round silhouette in the 352x316 emblem (median edge radius 146 over 72 rays)
SAFE = {16: 1, 20: 1, 24: 1, 32: 1, 40: 1.5, 48: 1.5, 64: 2, 256: 6}
SHARPEN = {16: 45, 20: 40, 24: 35, 32: 30, 40: 25, 48: 20}   # unsharp mask percent (radius 0.7 px): a light touch

def render(E, s):
    """the emblem drawn into an s x s canvas, its round silhouette (radius R_SRC) inset SAFE[s] px"""
    k = (s / 2 - SAFE[s]) / R_SRC                 # canvas px per emblem px
    cx, cy = E.width / 2, E.height / 2
    half = s / 2 / k
    P = int(half) + 2                              # pad so the box never leaves the source
    pad = Image.new('RGBA', (E.width + 2 * P, E.height + 2 * P), (0, 0, 0, 0)); pad.paste(E, (P, P))
    # resample and sharpen premultiplied (RGBa), so transparent pixels add no fringe or halo
    im = pad.convert('RGBa').resize((s, s), Image.LANCZOS, box=(cx - half + P, cy - half + P, cx + half + P, cy + half + P))
    if s in SHARPEN:
        r, g, b, a = im.split()
        rgb = Image.merge('RGB', (r, g, b)).filter(ImageFilter.UnsharpMask(radius=0.7, percent=SHARPEN[s], threshold=1))
        # (a premultiplied channel may not exceed alpha)
        im = Image.merge('RGBa', (*[ImageChops.darker(c, a) for c in rgb.split()], a))
    return im.convert('RGBA')

def dib(im):
    """32-bit BGRA DIB with an AND mask, as an .ico entry"""
    s = im.width
    hdr = struct.pack('<IiiHHIIiiII', 40, s, s * 2, 1, 32, 0, 0, 0, 0, 0, 0)
    px = im.load(); xor = bytearray()
    for y in range(s - 1, -1, -1):
        for x in range(s):
            r, g, b, a = px[x, y]; xor += bytes((b, g, r, a))
    row = ((s + 31) // 32) * 4; andm = bytearray()
    for y in range(s - 1, -1, -1):
        bits = bytearray(row)
        for x in range(s):
            if px[x, y][3] == 0: bits[x // 8] |= 0x80 >> (x % 8)
        andm += bits
    return hdr + bytes(xor) + bytes(andm)

def png(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()

def write_ico(images, path):
    data = [png(im) if im.width >= 256 else dib(im) for im in images]
    out = bytearray(struct.pack('<HHH', 0, 1, len(images)))
    off = 6 + 16 * len(images)
    for im, d in zip(images, data):
        w = 0 if im.width >= 256 else im.width
        out += struct.pack('<BBBBHHII', w, w, 0, 0, 1, 32, len(d), off); off += len(d)
    for d in data: out += d
    with open(path, 'wb') as f: f.write(out)

if __name__ == '__main__':
    E = Image.open(SRC).convert('RGBA')
    write_ico([render(E, s) for s in SIZES], OUT)
    print('wrote', OUT, SIZES)
