#!/usr/bin/env python3
"""The game's logo renditions (Roy 20.11: the new logo, logotype and desktop icon, on every platform), all made from the
two masters in launcher/build/brand/ (Roy's "Medusa logo package", cleaned by --import below):

    brand/emblem.png     the temple with the Medusa, no text (the app / desktop icon), trimmed
    brand/logotype.png   the gold "The Serpent's Oath" wordmark, trimmed

    python3 launcher/build/make-brand.py                       every file below, in place      (needs Pillow)
    python3 launcher/build/make-brand.py --import PKG_DIR      the masters again from Roy's three PNGs
    python3 launcher/build/make-brand.py --web OUT FULL.png    web-ready copies for the website (FULL = the full logo)

What it writes (the same names as the files they replace; the same pixel sizes but for the two logotypes, whose shape is new):
    launcher/app/icon.png, ui/assets/icon-64/128/256.png   the whole emblem, square (window icon on Linux/macOS, the .icns)
    launcher/app/icon.ico                                    make-win-icon.py (16-40 px: her face; 48 px and up: the emblem)
    launcher/app/ui/assets/medusa-emblem.png  352x316        CAMPAIGN's round medallion: her head, cut round (the temple's
                                                             corners would be cut off by the round disc, and at 54 px it is mush)
    launcher/app/ui/assets/logotype.png       702x344        the sign-in page's crest: the wordmark at 80% of the box's height (as
                                                             tall a box as the old crest's, so the card under it does not move)
    launcher/build/installer/splash/logotype.png  702 wide   the setup splash (then: splash/build-plugin.sh for the DLL)
    img/medusa-emblem.png 192x172 + js/online/emblemdata.js  the relief on the online temple's frieze (the whole emblem)
    js/logodata.js                                           the wordmark for the game's home screen (inlined, as the emblem is)
The art is drawn smooth (not on a pixel grid), so every size is one Lanczos pass from the master, premultiplied (no fringe).
"""
import base64, io, os, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(HERE + '/../..')
BRAND = HERE + '/brand'
# her head in brand/emblem.png, as fractions of its width / height (so a re-imported master keeps them): centre, and the
# half-size of the square cut for the round medallion
HEAD = (0.5026, 0.4654, 0.262)

def clean(im):
    """Roy's PNGs as they came (AI-made): the solid parts are alpha 250-253, not 255, and there is faint noise (alpha 1-2)
    far from the art. Alpha is stretched (8 -> 0, 244 -> 255: the dark soft edge stays), stray specks more than 12 px
    from the art are dropped, and the picture is trimmed to what is left."""
    im = im.convert('RGBA'); a = im.getchannel('A')
    near = a.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MaxFilter(25))
    a = ImageChops.darker(a.point(lambda v: max(0, min(255, round((v - 8) * 255 / 236)))), near)
    im.putalpha(a)
    return im.crop(a.getbbox())

def scaled(im, w, h):
    return im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')

def fit(im, W, H, pad=0):
    """im whole, centred in a W x H transparent canvas, pad px clear on the tight side"""
    k = min((W - 2 * pad) / im.width, (H - 2 * pad) / im.height)
    w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.alpha_composite(scaled(im, w, h), ((W - w) // 2, (H - h) // 2))
    return c

def to_width(im, w):
    return im if im.width <= w else scaled(im, w, round(im.height * w / im.width))

def medallion(E, W, H):
    """her head cut round (4x supersampled edge), centred in W x H"""
    cx, cy, r = HEAD[0] * E.width, HEAD[1] * E.height, HEAD[2] * E.width
    d = min(W, H)
    head = scaled(E.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))), d, d)
    m = Image.new('L', (d * 4, d * 4), 0); ImageDraw.Draw(m).ellipse((2, 2, d * 4 - 3, d * 4 - 3), fill=255)
    head.putalpha(ImageChops.darker(head.getchannel('A'), m.resize((d, d), Image.LANCZOS)))
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.alpha_composite(head, ((W - d) // 2, (H - d) // 2))
    return c

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'PNG', optimize=True); print('wrote', os.path.relpath(path, ROOT) if path.startswith(ROOT) else path, im.size, os.path.getsize(path))

def data_url(im, fmt, **kw):
    b = io.BytesIO(); im.save(b, fmt, **kw)
    return f'data:image/{fmt.lower()};base64,' + base64.b64encode(b.getvalue()).decode()

def ico(src, out, *sizes):
    subprocess.check_call([sys.executable, HERE + '/make-win-icon.py', src, out, *sizes])

def game_and_launcher():
    E, T = Image.open(BRAND + '/emblem.png').convert('RGBA'), Image.open(BRAND + '/logotype.png').convert('RGBA')
    app = ROOT + '/launcher/app'
    for s, p in ((256, app + '/icon.png'), (256, app + '/ui/assets/icon-256.png'), (128, app + '/ui/assets/icon-128.png'), (64, app + '/ui/assets/icon-64.png')):
        save(fit(E, s, s, max(1, s // 64)), p)
    ico(BRAND + '/emblem.png', app + '/icon.ico')
    save(medallion(E, 352, 316), app + '/ui/assets/medusa-emblem.png')
    save(fit(T, 702, 344), app + '/ui/assets/logotype.png')
    save(to_width(T, 702), HERE + '/installer/splash/logotype.png')
    frieze = medallion(E, 192, 172); save(frieze, ROOT + '/img/medusa-emblem.png')
    with open(ROOT + '/js/online/emblemdata.js', 'w') as f:
        f.write('// The Medusa emblem for the temple frieze (img/medusa-emblem.png, 192 px), inlined so the launcher\'s one-file build has it\n'
                '// (there import.meta.url is empty and a relative image URL cannot be resolved). Written by launcher/build/make-brand.py.\n'
                f"export const EMBLEM_DATA = '{data_url(frieze, 'PNG', optimize=True)}';\n")
    word = to_width(T, 900)
    with open(ROOT + '/js/logodata.js', 'w') as f:
        f.write('// The game\'s logotype (Roy 20.11: the new gold wordmark) for the home screen (js/home.js), inlined for the same reason as\n'
                '// js/online/emblemdata.js: the launcher\'s one-file build has no image files beside it. Written by launcher/build/make-brand.py.\n'
                f'export const LOGOTYPE_W = {word.width}, LOGOTYPE_H = {word.height};\n'
                f"export const LOGOTYPE = '{data_url(word, 'WEBP', quality=90, method=6)}';\n")
    print('wrote js/online/emblemdata.js', os.path.getsize(ROOT + '/js/online/emblemdata.js'), 'js/logodata.js', os.path.getsize(ROOT + '/js/logodata.js'))

def web(out, full_path):
    E, T, F = Image.open(BRAND + '/emblem.png').convert('RGBA'), Image.open(BRAND + '/logotype.png').convert('RGBA'), clean(Image.open(full_path))
    for name, im in (('logo_full', to_width(F, 1200)), ('logotype', to_width(T, 900))):
        save(im, f'{out}/{name}.png'); im.save(f'{out}/{name}.webp', 'WEBP', quality=90, method=6); print('wrote', f'{out}/{name}.webp', os.path.getsize(f'{out}/{name}.webp'))
    for s in (512, 192, 180):
        save(fit(E, s, s, max(1, s // 64)), f'{out}/emblem-{s}.png')
    ico(BRAND + '/emblem.png', f'{out}/favicon.ico', '16,32,48')   # (a light favicon: the three sizes browsers ask for)
    # 32 and 16 px: the icon's own drawings (her face: the whole temple is mush at that size)
    for s in (32, 16):
        with Image.open(f'{out}/favicon.ico') as i:
            i.size = (s, s); save(i.convert('RGBA'), f'{out}/emblem-{s}.png')

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--import']:
        pkg = a[1]
        save(clean(Image.open(pkg + '/03_The_Serpents_Oath_Medusa_Emblem_No_Text.png')), BRAND + '/emblem.png')
        save(clean(Image.open(pkg + '/02_The_Serpents_Oath_Medusa_Logotype.png')), BRAND + '/logotype.png')
    elif a[:1] == ['--web']: web(a[1], a[2])
    else: game_and_launcher()
