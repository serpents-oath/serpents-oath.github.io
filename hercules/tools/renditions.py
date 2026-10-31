#!/usr/bin/env python3
"""HERCULES logo renditions, made from the one source (hercules/brand/hercules-logo-source.png, 1536x1024 RGBA, the
artwork exactly as supplied). Run once after the source changes; the outputs are committed.

  python3 hercules/tools/renditions.py

Scaling is "pixel-aware": only whole-number factors of the source (2, 8, 16), each output pixel the average of its
factor x factor block of source pixels, computed in premultiplied alpha (so the transparent glow never turns grey or
dark-fringed). No resampling filter smears across block borders, and the aspect ratio is exactly 3:2 every time.
The alpha channel is kept; nothing is flattened onto a background.

Writes:
  hercules/hercules-badge.png        96x64    the in-game badge, 1x           (part of the HERCULES package)
  hercules/hercules-badge-2x.png    192x128   the in-game badge, 2x           (part of the HERCULES package)
  launcher/app/ui/assets/hercules/
    hercules-logo.png               768x512   the pre-launch splash, 1x
    hercules-logo-2x.png           1536x1024  the splash on a 2x display (the source, re-encoded losslessly)
    hercules-badge.png / -2x.png              the small logo in the launcher's install phase and notices
"""
import os, shutil
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PKG = os.path.dirname(HERE)
ROOT = os.path.dirname(PKG)
SRC = os.path.join(PKG, 'brand', 'hercules-logo-source.png')
LAUNCHER = os.path.join(ROOT, 'launcher', 'app', 'ui', 'assets', 'hercules')


def box(im, f):
    """Average each f x f block in premultiplied alpha (an exact integer downscale)."""
    w, h = im.size
    assert w % f == 0 and h % f == 0, (w, h, f)
    pm = im.convert('RGBa')  # premultiplied
    small = pm.reduce(f)     # Image.reduce: the plain mean of each f x f block
    return small.convert('RGBA')


def save(im, path):
    im.save(path, optimize=True)
    print(f'{os.path.relpath(path, ROOT)}  {im.size[0]}x{im.size[1]}  {os.path.getsize(path)} bytes')


src = Image.open(SRC)
assert src.mode == 'RGBA' and src.size == (1536, 1024), (src.mode, src.size)
os.makedirs(LAUNCHER, exist_ok=True)
pkg = {'hercules-badge.png': box(src, 16), 'hercules-badge-2x.png': box(src, 8)}
app = {'hercules-logo.png': box(src, 2), 'hercules-logo-2x.png': src.copy(), **pkg}
for name, im in pkg.items():
    save(im, os.path.join(PKG, name))
for name, im in app.items():
    save(im, os.path.join(LAUNCHER, name))
