"""prop_clothesline — back-yard washing line between two T-posts with a load
of laundry. 3.8 m between posts, 1.95 high. Shirts, a towel and a sheet in
M_Cloth (paint A — the household's colour), white sheet, jeans and socks in
fixed colours (M_Base), galvanised posts M_Metal. Line runs along X.
Origin = centre on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, CLOTH, B  # noqa: E402

HX, TOP = 1.9, 1.95
LINES = (-0.28, 0.0, 0.28)
Z = TOP - 0.06


def sag(x):
    return Z - 0.12 * (1 - (x / HX) ** 2)


def hang(k, name, x0, x1, y, drop, mc, shape='rect'):
    """Garment hanging below the line between x0 and x1 (follows the sag)."""
    za, zb = sag(x0) - 0.01, sag(x1) - 0.01
    t = 0.012
    if shape == 'shirt':
        w = x1 - x0
        prof = [(x0, za), (x1, zb), (x1 + 0.08, zb - 0.18), (x1 - 0.02, zb - 0.22), (x1 - 0.04, zb - drop),
                (x0 + 0.04, za - drop), (x0 + 0.02, za - 0.22), (x0 - 0.08, za - 0.18)]
    elif shape == 'jeans':
        m = (x0 + x1) / 2
        prof = [(x0, za), (x1, zb), (x1 - 0.01, zb - drop), (m + 0.03, zb - drop), (m, za - 0.22),
                (m - 0.03, za - drop), (x0 + 0.01, za - drop)]
    else:
        prof = [(x0, za), (x1, zb), (x1, zb - drop), (x0, za - drop)]
    prof = list(reversed(prof))
    k.prism(name, prof, t, (0, y, 0), mc, axis='Y')
    for i, x in enumerate((x0 + 0.03, x1 - 0.03)):
        k.box(f'{name}_peg{i}', (0.02, 0.03, 0.06), (x, y, sag(x) + 0.0), B('wood.natural'))


def build(ctx):
    k = Kit(ctx)
    galv = ('M_Metal', 'metal.aluminium')
    for s in (-1, 1):
        x = s * HX
        k.box(f'post{s}', (0.07, 0.07, TOP), (x, 0, TOP / 2), galv, open=('-z',))
        k.box(f'arm{s}', (0.06, 0.78, 0.06), (x, 0, TOP - 0.03), galv)
        for sy in (-1, 1):
            k.beam(f'br{s}{sy}', (x, 0, TOP - 0.32), (x, sy * 0.25, TOP - 0.06), 0.04, 0.04, galv)
        k.cyl(f'foot{s}', 0.12, 0.06, (x, 0, 0.03), B('concrete.curb'), segs=8, open=('-z',))
    for i, y in enumerate(LINES):
        for j in range(4):
            xa, xb = -HX + j * HX / 2, -HX + (j + 1) * HX / 2
            k.ribbon(f'ln{i}{j}', (xa, y, sag(xa)), (xb, y, sag(xb)), 0.012, 0.012, B('trim.white'))
    # front line: two shirts, towel, socks
    hang(k, 'shirt0', -1.6, -1.15, LINES[0], 0.62, CLOTH, 'shirt')
    hang(k, 'towel', -0.95, -0.45, LINES[0], 0.7, B('cloth.yellow'))
    hang(k, 'shirt1', -0.25, 0.2, LINES[0], 0.6, B('trim.white'), 'shirt')
    for i, x in enumerate((0.45, 0.6, 0.78)):
        hang(k, f'sock{i}', x, x + 0.1, LINES[0], 0.25, B(('cloth.red', 'cloth.white', 'cloth.black')[i]))
    hang(k, 'jeans', 1.0, 1.4, LINES[0], 0.85, B('cloth.denim'), 'jeans')
    # middle line: big white sheet
    hang(k, 'sheet', -1.2, 0.4, LINES[1], 1.05, B('cloth.white'))
    hang(k, 'pillow', 0.7, 1.25, LINES[1], 0.45, CLOTH)
    # back line: coloured sheet + towels
    hang(k, 'sheet2', -0.3, 1.3, LINES[2], 0.95, CLOTH)
    hang(k, 'towel2', -1.4, -0.8, LINES[2], 0.65, B('cloth.teal'))
    k.box('basket', (0.55, 0.4, 0.28), (1.2, -0.75, 0.14), B('trim.white'), bevel=0.03, open=('-z',))
    k.lump('wash', (1.2, -0.75, 0.25), 0.22, 'cloth.pink', scale=(1.2, 0.8, 0.4), segs=6, rings=3, jitter=0.25, sag=0.0,
           floor=0.25)
    k.finish(dist=0.35, strength=0.45)
