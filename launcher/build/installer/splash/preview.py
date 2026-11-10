#!/usr/bin/env python3
"""Preview PNG of the setup splash over desktop-like wallpapers (uses the preview binary built from render.c).

  preview.py PREVIEW_BIN OUT.png
"""
import math, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFilter

bin_, out = sys.argv[1:3]

def splash(scale, prog, pct, status):
    with tempfile.TemporaryDirectory() as d:
        raw = os.path.join(d, 's.raw')
        w, h = map(int, subprocess.check_output([bin_, raw, str(scale), str(prog), str(pct), status]).split())
        data = bytearray(open(raw, 'rb').read())
    for i in range(0, len(data), 4):  # premultiplied BGRA -> straight RGBA
        b, g, r, a = data[i:i + 4]
        if a:
            data[i:i + 4] = bytes((min(255, r * 255 // a), min(255, g * 255 // a), min(255, b * 255 // a), a))
    return Image.frombytes('RGBA', (w, h), bytes(data))

def bloom(w, h, light=False):
    """a Windows 11 'bloom'-like wallpaper: soft blue gradient with a glowing ribbon"""
    img = Image.new('RGB', (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            u, v = x / w, y / h
            if light:
                base = (int(196 + 40 * v), int(214 + 30 * v), int(236 + 15 * v))
            else:
                base = (int(8 + 20 * u), int(22 + 40 * v), int(70 + 80 * (1 - v) * u))
            px[x, y] = base
    rib = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(rib)
    for i in range(14):
        t = i / 13
        d.ellipse([w * (0.25 + 0.1 * t), h * (0.15 + 0.2 * t), w * (0.95 - 0.05 * t), h * (1.25 - 0.1 * t)],
                  outline=255, width=int(w * 0.03))
    rib = rib.filter(ImageFilter.GaussianBlur(w * 0.03))
    col = (120, 170, 255) if not light else (70, 120, 220)
    img = Image.composite(Image.new('RGB', (w, h), col), img, rib.point(lambda a: int(a * (0.55 if not light else 0.45))))
    return img

def taskbar(img):
    d = ImageDraw.Draw(img, 'RGBA')
    w, h = img.size
    d.rectangle([0, h - 48, w, h], fill=(28, 32, 40, 225))
    for i in range(5):
        x = w // 2 - 120 + i * 48
        d.rounded_rectangle([x, h - 40, x + 32, h - 8], 6, fill=(255, 255, 255, 40 if i != 4 else 90))
    return img

W, H = 1600, 900
main = taskbar(bloom(W, H))
s = splash(1, 0.42, 42, 'Installing…')
main.paste(s, ((W - s.width) // 2, (H - 48 - s.height) // 2), s)
# two smaller desktops below: a light wallpaper mid-install, and the last moment
sw, sh = 790, 444
a = taskbar(bloom(sw * 2, sh * 2, light=True))
s2 = splash(1, 0.74, 74, 'Installing…')
a.paste(s2, ((a.width - s2.width) // 2, (a.height - 48 - s2.height) // 2), s2)
b = taskbar(bloom(sw * 2, sh * 2))
s3 = splash(1, 1, 100, 'Ready! Opening the launcher…')
b.paste(s3, ((b.width - s3.width) // 2, (b.height - 48 - s3.height) // 2), s3)
sheet = Image.new('RGB', (W + 40, H + sh + 80), (18, 18, 16))
sheet.paste(main, (20, 20))
sheet.paste(a.resize((sw, sh), Image.LANCZOS), (20, H + 50))
sheet.paste(b.resize((sw, sh), Image.LANCZOS), (20 + sw + 20, H + 50))
d = ImageDraw.Draw(sheet)
d.text((24, H + 28), 'Light wallpaper, 74% (shown at 50%)', fill=(190, 185, 170))
d.text((24 + sw + 20, H + 28), 'Done: the launcher opens and this closes (shown at 50%)', fill=(190, 185, 170))
sheet.save(out)
