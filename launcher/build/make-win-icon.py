#!/usr/bin/env python3
"""Windows icon (launcher/app/icon.ico) from the game's emblem (launcher/build/brand/emblem.png).

    python3 launcher/build/make-win-icon.py [EMBLEM.png] [OUT.ico] [SIZES, e.g. 16,32,48]      (needs Pillow)

Roy 20.11 (the new logo): the emblem is the temple with the Medusa (no text), about square. Windows draws the taskbar /
title-bar icon into a fixed 24 px slot (100%; 32/40/48 at 125-200%), and the whole temple is mush below 48 px, so:
  48, 64, 128, 256 px   the whole emblem, SAFE px of transparent margin on its tight side
  24, 32, 40 px         her face with the nearest snakes, a full square tile with rounded corners
  16, 20 px             her face closer still (the glowing eyes are what reads at that size)
Every size is drawn straight from the full-size emblem (no chain of downscales); 16-48 px get a light unsharp mask
(premultiplied, so the transparent edge gets no dark/light halo). Sizes below 256 are stored as classic 32-bit DIBs
(the most compatible form for resedit, NSIS and the shell), 256 as PNG.
The macOS .icns (make-icns.mjs, from ui/assets/icon-128/256.png) and the other PNGs are made by make-brand.py.
"""
import io, struct, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = __file__.rsplit('/', 1)[0]
SRC = sys.argv[1] if len(sys.argv) > 1 else HERE + '/brand/emblem.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE + '/../app/icon.ico'
SIZES = [int(v) for v in sys.argv[3].split(',')] if len(sys.argv) > 3 else [16, 20, 24, 32, 40, 48, 64, 128, 256]
SAFE = {48: 1, 64: 1, 128: 2, 256: 4}
# her face in the emblem, as fractions of its width / height: centre x, centre y, half-size of the square cut
FACE = {16: (0.5026, 0.4654, 0.130), 20: (0.5026, 0.4654, 0.130), 24: (0.5026, 0.4742, 0.174), 32: (0.5026, 0.4742, 0.174), 40: (0.5026, 0.4742, 0.174)}
SHARPEN = {16: 45, 20: 40, 24: 35, 32: 30, 40: 25, 48: 20}   # unsharp mask percent (radius 0.7 px): a light touch

def render(E, s):
    """the icon at s x s: the whole emblem (48 px and up) or her face on a rounded tile (below)"""
    if s in FACE:
        fx, fy, fr = FACE[s]; cx, cy, r = fx * E.width, fy * E.height, fr * E.width
        im = E.convert('RGBa').resize((s, s), Image.LANCZOS, box=(cx - r, cy - r, cx + r, cy + r))
    else:
        k = min((s - 2 * SAFE[s]) / E.width, (s - 2 * SAFE[s]) / E.height)
        w, h = round(E.width * k), round(E.height * k)
        im = Image.new('RGBa', (s, s), (0, 0, 0, 0)); im.paste(E.convert('RGBa').resize((w, h), Image.LANCZOS), ((s - w) // 2, (s - h) // 2))
    # sharpen premultiplied (RGBa), so transparent pixels add no fringe or halo
    if s in SHARPEN:
        r, g, b, a = im.split()
        rgb = Image.merge('RGB', (r, g, b)).filter(ImageFilter.UnsharpMask(radius=0.7, percent=SHARPEN[s], threshold=1))
        # (a premultiplied channel may not exceed alpha)
        im = Image.merge('RGBa', (*[ImageChops.darker(c, a) for c in rgb.split()], a))
    im = im.convert('RGBA')
    if s in FACE:   # the tile's rounded corners (drawn at 4x, so the curve is smooth)
        m = Image.new('L', (s * 4, s * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, s * 4 - 1, s * 4 - 1), radius=round(s * 4 * 0.2), fill=255)
        im.putalpha(ImageChops.darker(im.getchannel('A'), m.resize((s, s), Image.LANCZOS)))
    return im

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
