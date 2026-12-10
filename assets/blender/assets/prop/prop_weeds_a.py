"""prop_weeds_a — an unkempt clump of weeds: dry and green grass blades,
a dandelion rosette with yellow flowers and two seed clocks, a few seed
stalks. 0.8 m across, ~0.55 high. Drop several around a neglected lot, in
kerb cracks, along fences. M_Base. Origin = clump centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402

GREENS = ('grass.dry', 'foliage.lime', 'grass.shade', 'grass.dry', 'grass.strip')


def blade(k, name, x, y, ang, lean, h, w, color):
    """Thin tetrahedral blade: triangular foot on the ground, tip leaning out."""
    c, s = math.cos(ang), math.sin(ang)
    px, py = -s, c
    tip = (x + c * lean, y + s * lean, h)
    v = [(x + px * w, y + py * w, 0.0), (x - px * w, y - py * w, 0.0), (x - c * w * 0.6, y - s * w * 0.6, 0.0), tip]
    k.poly(name, v, [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], B(color), fix=True, sharp=180)


def build(ctx):
    k = Kit(ctx)
    r = k.rng
    for i in range(34):
        a = r.random() * math.tau
        d = 0.05 + r.random() * 0.28
        x, y = math.cos(a) * d, math.sin(a) * d
        blade(k, f'b{i}', x, y, a + (r.random() - 0.5) * 0.8, 0.08 + r.random() * 0.18, 0.2 + r.random() * 0.32,
              0.02 + r.random() * 0.012, GREENS[i % len(GREENS)])
    # dandelion rosette + flowers + clocks
    for i in range(6):
        a = math.tau * i / 6 + 0.3
        k.beam(f'leaf{i}', (0.12, -0.1, 0.01), (0.12 + math.cos(a) * 0.17, -0.1 + math.sin(a) * 0.17, 0.03), 0.06, 0.01,
               B('foliage.maple'))
    for i, (dx, dy, h, col) in enumerate(((0.05, -0.02, 0.24, 'flower.yellow'), (0.16, -0.16, 0.2, 'flower.yellow'),
                                          (0.2, -0.04, 0.33, 'flower.white'), (0.06, -0.18, 0.3, 'flower.white'))):
        k.rod(f'st{i}', (0.12, -0.1, 0.02), (dx, dy, h), 0.006, B('foliage.lime'), segs=3, caps=False)
        k.ball(f'hd{i}', 0.035 if col == 'flower.yellow' else 0.045, (dx, dy, h), B(col), segs=6, rings=4)
    # seed stalks
    for i in range(4):
        a = math.tau * i / 4 + 1.0
        x, y = math.cos(a) * 0.15, math.sin(a) * 0.15
        tip = (x * 1.6, y * 1.6, 0.5 + 0.05 * i)
        k.rod(f'ss{i}', (x, y, 0.0), tip, 0.006, B('grass.dry'), segs=3, caps=False)
        k.ball(f'sh{i}', 0.03, tip, B('concrete.driveway'), segs=4, rings=3, scale=(1, 1, 2.2))
    k.finish(dist=0.2, strength=0.45)
