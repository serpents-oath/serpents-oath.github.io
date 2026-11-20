#!/usr/bin/env python3
# potions v1 (Roy 19.11, the "HP/MP useables 160 v1" package): pack the package's icons that the game actually uses into ONE
# atlas, the existing draughts' new looks (js/potionlook.js LOOK) and the proposed ladder's (js/potions.js LADDER_V1, behind
# its flag). Each 128 px concept icon is cropped to its drawn pixels, shrunk (box filter on premultiplied colour, then a hard
# alpha edge, so it stays crisp under image-rendering: pixelated; stray specks of the cut-out dropped; the atlas in 256 colours)
# into two cells:
#   48 px (the drawing fits 40 px: weapons.js ICON_EDGE 4 clear on each side) for every item square (satchel, shops, tooltips,
#        loot float, trade, bank, quick slots; 24 / 96 px squares are exact halves / doubles)
#   36 px (the drawing fits 32 px) for the HUD's potion keys (style.css .slot.potion .ic: 36 px)
# nopebig (Roy 20.11: "the potions look really good, maybe pixelate them 10% more"): each drawing is shrunk to COARSE (90%) of
# its fit (40 -> 36 px, 32 -> 29 px) and then grown back to the fit by nearest neighbour, so its pixels are ~10% larger at the
# same picture size (alpha stays 0 / 255, no blur); cells and ids unchanged.
#   python3 -I tools/potionicons_build.py [--pkg DIR]
# writes assets/ui/potions_v1.png (the atlas, kept for looking at) and js/potionart_data.js (the same atlas as ONE PNG data URL,
# plus each id's cell): the launcher ships game.js / style.css only, no loose images (as tools/dmgfont_extract.py), so the
# atlas travels in the code. The ids and candidate numbers below must match js/potionlook.js (tests/potions_v1.mjs checks it).
import argparse, base64, io, os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('--pkg', default='/mnt/project-files/serpents-oath/refs/potions_v1/SerpentsOath_HP_MP_Useables_160_v1')
A = ap.parse_args()

# game id -> the package candidate whose icon it wears (USE-HP-nnn / USE-MP-nnn; the icon file is ICO-..-nnn)
CELLS = [
    # the existing 43 draughts (ids, effects, prices unchanged; Old_Item_ID_to_Visual_Candidate_Map.csv says why each)
    ('potion_hp', 'HP-004'), ('potion_hp1', 'HP-006'), ('potion_hp2', 'HP-013'), ('potion_hp3', 'HP-018'), ('potion_hp4', 'HP-022'),
    ('potion_hp5', 'HP-028'), ('potion_hp6', 'HP-030'), ('potion_hp7', 'HP-035'), ('potion_hp8', 'HP-037'), ('potion_hp9', 'HP-038'),
    ('potion_hp10', 'HP-043'),
    ('potion_mp', 'MP-005'), ('potion_mp1', 'MP-006'), ('potion_mp2', 'MP-009'), ('potion_mp3', 'MP-015'), ('potion_mp4', 'MP-020'),
    ('potion_mp5', 'MP-024'), ('potion_mp6', 'MP-028'), ('potion_mp7', 'MP-030'), ('potion_mp8', 'MP-035'), ('potion_mp9', 'MP-037'),
    ('potion_mp10', 'MP-041'),
    ('potion_hpp25', 'HP-055'), ('potion_hpp30', 'HP-056'), ('potion_hpp50', 'HP-064'), ('potion_hpp100', 'HP-080'),
    ('potion_mpp25', 'MP-055'), ('potion_mpp30', 'MP-056'), ('potion_mpp50', 'MP-064'), ('potion_mpp100', 'MP-080'),
    ('potion_both1', 'MP-001'), ('potion_both2', 'HP-003'), ('potion_both3', 'MP-003'), ('potion_both4', 'MP-013'), ('potion_both5', 'HP-027'),
    ('potion_both6', 'MP-026'), ('potion_both7', 'HP-051'), ('potion_both8', 'MP-045'), ('potion_both9', 'MP-061'), ('potion_both10', 'MP-072'),
    ('potion_bothp30', 'MP-069'), ('potion_bothp50', 'MP-071'), ('potion_bothp100', 'HP-079'),
    # the proposed ladder (js/potions.js LADDER_V1, OFF by default)
    ('potion_hp11', 'HP-045'), ('potion_hp12', 'HP-050'),
    ('potion_mp11', 'MP-044'), ('potion_mp12', 'MP-046'), ('potion_mp13', 'MP-050'), ('potion_mp14', 'MP-053'),
    ('potion_hpp75', 'HP-077'), ('potion_mpp75', 'MP-077'),
]
COLS, BIG, SMALL = 8, 48, 36
FIT = {BIG: 40, SMALL: 32}
COARSE = .9  # nopebig (Roy 20.11): the drawing's own resolution, as a share of its fit

def keep_mask(m):
    # the 4-connected pieces of the drawing; pieces under 2% of the drawn pixels are dropped
    H, W = m.shape; lab = np.zeros((H, W), np.int32); sizes = [0]; n = 0
    for y0 in range(H):
        for x0 in range(W):
            if not m[y0, x0] or lab[y0, x0]: continue
            n += 1; lab[y0, x0] = n; st = [(y0, x0)]; c = 0
            while st:
                y, x = st.pop(); c += 1
                for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= yy < H and 0 <= xx < W and m[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; st.append((yy, xx))
            sizes.append(c)
    tot = sum(sizes); ok = np.array([False] + [c >= .02 * tot for c in sizes[1:]])
    return ok[lab].astype(np.float32)

def shrink(path, cell):
    a = np.array(Image.open(path).convert('RGBA')).astype(np.float32)
    a[..., 3] *= keep_mask(a[..., 3] > 16)  # (stray specks of the cut-out, e.g. HP-018's, would shrink the picture)
    ys, xs = np.where(a[..., 3] > 16)
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = a.shape[:2]; s = max(h, w)
    sq = np.zeros((s, s, 4), np.float32); sq[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = a
    sq[..., :3] *= sq[..., 3:4] / 255  # premultiplied: no dark fringe from the cleared background
    fit = FIT[cell]; lo = round(fit * COARSE)  # (nopebig: drawn at lo px, shown at fit px)
    r = np.stack([np.array(Image.fromarray(sq[..., k], 'F').resize((lo, lo), Image.BOX)) for k in range(4)], -1)
    al = r[..., 3]
    out = np.zeros((lo, lo, 4), np.uint8)
    out[..., :3] = np.clip(np.where(al[..., None] > 1, r[..., :3] * 255 / np.maximum(al[..., None], 1), 0), 0, 255)
    out[..., 3] = np.where(al >= 110, 255, 0)  # a hard edge: crisp at any whole-pixel scale
    big = Image.fromarray(out, 'RGBA').resize((fit, fit), Image.NEAREST)  # (nopebig: whole pixels, ~10% coarser)
    c = Image.new('RGBA', (cell, cell)); o = (cell - fit) // 2; c.paste(big, (o, o))
    return c

assert len({i for i, _ in CELLS}) == len(CELLS) and len({c for _, c in CELLS}) == len(CELLS), 'an id or a candidate twice'
rows = (len(CELLS) + COLS - 1) // COLS
SMALL_Y = rows * BIG
atlas = Image.new('RGBA', (COLS * BIG, SMALL_Y + rows * SMALL))
for n, (gid, cand) in enumerate(CELLS):
    kind, num = cand.split('-')
    src = os.path.join(A.pkg, 'icons', kind.lower(), f'ICO-{kind}-{num}.png')
    atlas.paste(shrink(src, BIG), ((n % COLS) * BIG, (n // COLS) * BIG))
    atlas.paste(shrink(src, SMALL), ((n % COLS) * SMALL, SMALL_Y + (n // COLS) * SMALL))
os.makedirs(os.path.join(ROOT, 'assets', 'ui'), exist_ok=True)
atlas = atlas.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)  # 256 colours: ~1/3 the bytes, no visible change
atlas.save(os.path.join(ROOT, 'assets', 'ui', 'potions_v1.png'), optimize=True)
buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
url = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
cells = ', '.join(f"{gid}: [{n}, 'USE-{cand}']" for n, (gid, cand) in enumerate(CELLS))
with open(os.path.join(ROOT, 'js', 'potionart_data.js'), 'w', newline='\n') as f:
    f.write('// GENERATED by tools/potionicons_build.py (python3 -I tools/potionicons_build.py): do not edit by hand.\n')
    f.write(f'// potions v1 (Roy 19.11): {len(CELLS)} icons of the "HP/MP useables 160 v1" package, {atlas.width}x{atlas.height}: cell n at\n')
    f.write(f'// ((n % COLS) * BIG, floor(n / COLS) * BIG) at 48 px and ((n % COLS) * SMALL, SMALL_Y + floor(n / COLS) * SMALL) at 36 px.\n')
    f.write(f'export const COLS = {COLS}, BIG = {BIG}, SMALL = {SMALL}, SMALL_Y = {SMALL_Y};\n')
    f.write(f'export const CELL = {{ {cells} }};\n')
    f.write(f"export const URL = '{url}';\n")
print(f'{len(CELLS)} icons, atlas {atlas.width}x{atlas.height}, {len(buf.getvalue())} bytes')
