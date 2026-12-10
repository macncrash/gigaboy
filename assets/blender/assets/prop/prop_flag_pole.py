"""prop_flag_pole — front-yard flagpole, 5.6 m, with a rippling flag.

Tapered white pole on a concrete collar with a small flower ring, gold
ball, halyard and cleat. The flag (stars-and-stripes styling, 1.5 x 0.9 m)
is node `flag`, pivot on the pole axis at the flag's top hoist corner —
rotate it about the local vertical (three Y) to swing with the wind.
Origin = pole base.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B, flowers  # noqa: E402

H = 5.6
FW, FH = 1.5, 0.9
TOPZ = H - 0.18


def build(ctx):
    k = Kit(ctx)
    white = B('trim.white')
    k.cyl('collar', 0.32, 0.12, (0, 0, 0.06), B('concrete.curb'), segs=10, bevel=0.015, open=('-z',))
    k.lathe('pole', [(0.06, 0.1), (0.05, H * 0.5), (0.035, H - 0.06), (0.0, H - 0.05)], 8, white)
    k.ball('ball', 0.075, (0, 0, H + 0.03), B('hazard.yellow'), segs=8, rings=5)
    k.cyl('truck', 0.05, 0.05, (0, 0, H - 0.07), white, segs=8)
    k.ribbon('halyard', (0.045, -0.02, TOPZ), (0.05, -0.02, 1.2), 0.008, 0.008, B('ink'))
    k.box('cleat', (0.03, 0.02, 0.14), (0.055, -0.02, 1.15), B('metal.aluminium'))
    flowers(k, 'ring', (0, 0, 0.0), 0.5, 10, ('flower.red', 'flower.white', 'flower.purple'), h=0.18, size=0.05,
            mound=False)
    for i in range(6):
        a = math.tau * i / 6
        k.lump(f'lv{i}', (math.cos(a) * 0.45, math.sin(a) * 0.45, 0.0), 0.14, 'foliage.oak', scale=(1, 1, 0.8), segs=5,
               rings=3, jitter=0.2, sag=0.0, floor=0.0)
    # flag: grid along X (fly) with a travelling ripple in Y
    k.node('flag', pivot=(0, 0, TOPZ))
    cols = 8
    stripes = 7
    canton_rows, canton_cols = 4, 3

    def pos(c, z):
        x = 0.06 + FW * c / cols
        amp = 0.09 * (c / cols) ** 0.8
        y = math.sin(c / cols * math.pi * 2.2) * amp
        zz = z - 0.04 * (c / cols) ** 1.5
        return (x, y, zz)

    for r in range(stripes):
        z1 = TOPZ - FH * r / stripes
        z0 = TOPZ - FH * (r + 1) / stripes
        col = 'hazard.red' if r % 2 == 0 else 'trim.white'
        verts, faces = [], []
        for c in range(cols + 1):
            verts += [pos(c, z0), pos(c, z1)]
        for c in range(cols):
            a = 2 * c
            faces.append((a, a + 2, a + 3, a + 1))
        k.poly(f'stripe{r}', verts, faces, B(col), node='flag', fix=False)
        k.poly(f'stripeb{r}', verts, [tuple(reversed(f)) for f in faces], B(col), node='flag', fix=False)
    # canton (both sides, a hair proud)
    z0 = TOPZ - FH * canton_rows / stripes
    for side, dy in ((0, -0.006), (1, 0.006)):
        verts, faces = [], []
        for c in range(canton_cols + 1):
            a, b = pos(c, z0), pos(c, TOPZ)
            verts += [(a[0], a[1] + dy, a[2]), (b[0], b[1] + dy, b[2])]
        for c in range(canton_cols):
            a = 2 * c
            faces.append((a, a + 2, a + 3, a + 1))
        k.poly(f'canton{side}a', verts, faces, B('door.navy'), node='flag', fix=False)
        k.poly(f'canton{side}b', verts, [tuple(reversed(f)) for f in faces], B('door.navy'), node='flag', fix=False)
        for i in range(6):
            c = 0.4 + (i % 3) * 0.9
            zz = z0 + 0.1 + (i // 3) * 0.22
            p = pos(c, zz)
            k.box(f'star{side}{i}', (0.05, 0.004, 0.05), (p[0], p[1] + dy * 1.8, p[2]), white, rot=(0, 45, 0),
                  node='flag', open=('+y',) if side == 0 else ('-y',))
    k.box('hoist', (0.03, 0.03, FH), (0.05, 0, TOPZ - FH / 2), white, node='flag')
    k.finish(dist=0.4, strength=0.45)
