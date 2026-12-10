"""prop_barrier — roadworks barricade, 1.6 m: striped boards on A-frame legs.

Two horizontal boards with orange-and-white diagonal stripes on both faces,
on a pair of white folding A-frame legs with black sandbag feet, and an
amber flashing lamp on the top corner (`anchor_glow_lamp`). Put it beside
the pothole or across a lane with cones.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
import _b6d_kit as b  # noqa: E402

WHITE = ('M_Base', 'trim.white')
ORANGE = ('M_Base', 'hazard.orange')
BLACK = ('M_Base', 'rubber')
LAMP = ('M_Emit', 'emit.lamp')
L = 1.6


def stripes(tag, zc, h, y, P, n=5):
    """Diagonal orange bands across a board face at y (slanting down to +X)."""
    pitch = L / n
    w = pitch * 0.5
    polys = []
    for i in range(n):
        x0 = -L / 2 + i * pitch + 0.04
        q = [(x0, zc + h / 2), (x0 + w, zc + h / 2), (x0 + w + h * 0.8, zc - h / 2), (x0 + h * 0.8, zc - h / 2)]
        polys.append([(min(max(u, -L / 2 + 0.01), L / 2 - 0.01), v) for u, v in q])
    P.append(b.decal(tag, polys, y, ORANGE, facing=1 if y > 0 else -1))


def build(ctx):
    P = []
    for i, zc in enumerate((0.95, 0.62)):
        P.append(b.bx(f'board{i}', (L, 0.025, 0.2), (0, 0, zc), WHITE, bevel=0.006))
        for sy in (-1, 1):
            stripes(f'st{i}{sy}', zc, 0.17, sy * 0.0135, P)
    for i, x in enumerate((-L / 2 + 0.15, L / 2 - 0.15)):
        for sy in (-1, 1):
            P.append(b.tube(f'leg{i}{sy}', [(x, 0, 1.08), (x, sy * 0.38, 0.03)], 0.025, WHITE, n=4))
        P.append(b.bx(f'hinge{i}', (0.06, 0.06, 0.06), (x, 0, 1.08), ('M_Base', 'metal.steel'), bevel=0))
        P.append(b.tube(f'brace{i}', [(x, -0.2, 0.5), (x, 0.2, 0.5)], 0.012, ('M_Base', 'metal.steel'), n=4))
        for sy in (-1, 1):
            P.append(b.k.puff(ctx, f'bag{i}{sy}', (x, sy * 0.38, 0.06), (0.11, 0.18, 0.06), color='rubber', segs=6,
                              rings=3, floor=0.0))
    lx = L / 2 - 0.15
    P.append(b.bx('lamp_base', (0.08, 0.06, 0.05), (lx, 0, 1.08 + 0.055), BLACK, bevel=0))
    P.append(b.lathe('lamp', [(0.07, 1.16), (0.075, 1.2), (0.07, 1.26), (0.0, 1.27)], 8, LAMP, at=(lx, 0, 0),
                     sy=0.6, sharp=60))
    b.finish(P, rays=24, dist=0.3)
    gb.anchor('glow_lamp', (lx, 0, 1.22))
