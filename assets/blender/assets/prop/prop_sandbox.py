"""prop_sandbox — wooden back-yard sandbox, 1.6 m square, with corner seats,
a half-built sand castle, a red bucket and a yellow spade.

M_Wood frame, M_Base sand and toys. Origin = centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, DECK, B  # noqa: E402

S, H, T = 1.6, 0.28, 0.06


def build(ctx):
    k = Kit(ctx)
    sand = B('cloth.khaki')
    h = S / 2
    for i, (sx, sy) in enumerate(((0, -1), (0, 1), (-1, 0), (1, 0))):
        if sx == 0:
            k.box(f'board{i}', (S, T, H), (0, sy * (h - T / 2), H / 2), WOOD, bevel=0.012, open=('-z',))
        else:
            k.box(f'board{i}', (T, S - 2 * T, H), (sx * (h - T / 2), 0, H / 2), WOOD, bevel=0.012, open=('-z',))
    # triangular corner seats
    for i, (sx, sy) in enumerate(((-1, -1), (1, 1))):
        c = (sx * h, sy * h)
        pts = [(c[0], c[1]), (c[0] - sx * 0.42, c[1]), (c[0], c[1] - sy * 0.42)]
        verts = [(x, y, H) for x, y in pts] + [(x, y, H + 0.035) for x, y in pts]
        k.poly(f'seat{i}', verts, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], DECK, bevel=0.008)
    for i in range(4):
        sx, sy = (-1, 1, -1, 1)[i], (-1, -1, 1, 1)[i]
        k.box(f'post{i}', (0.08, 0.08, H + 0.02), (sx * (h - 0.04), sy * (h - 0.04), (H + 0.02) / 2), DECK,
              bevel=0.01, open=('-z',))
    # sand: flat fill + a lumpy heap
    k.box('fill', (S - 2 * T, S - 2 * T, 0.02), (0, 0, H - 0.07), sand, open=('-z',))
    k.lump('heap', (0.3, 0.25, H - 0.07), 0.38, 'cloth.khaki', scale=(1, 0.8, 0.35), segs=8, rings=4, jitter=0.15,
           sag=0.0, floor=H - 0.07)
    # castle
    cx, cy, cz = -0.25, 0.15, H - 0.06
    k.lathe('castle', [(0.14, 0), (0.12, 0.1), (0.09, 0.1), (0.08, 0.18), (0.0, 0.18)], 6, sand, at=(cx, cy, cz))
    k.lathe('tower', [(0.06, 0), (0.05, 0.12), (0.0, 0.12)], 6, sand, at=(cx + 0.18, cy - 0.05, cz))
    # bucket on its side + spade
    k.lathe('bucket', [(0.0, 0.0), (0.06, 0.0), (0.085, 0.14), (0.075, 0.14), (0.05, 0.015)], 8, B('hazard.red'),
            at=(0, 0, 0), cap_top=False)
    from mathutils import Matrix
    o = k.P[-1]
    o.data.transform(Matrix.Translation((0.35, -0.35, H - 0.06 + 0.085)) @ Matrix.Rotation(math.radians(80), 4, 'X') @
                     Matrix.Translation((0, 0, -0.07)))
    k.beam('handle', (0.45, -0.32, H), (0.4, -0.27, H + 0.03), 0.012, 0.012, B('hazard.yellow'))
    k.beam('spade', (-0.1, -0.4, H - 0.04), (0.12, -0.5, H - 0.02), 0.03, 0.025, B('hazard.yellow'))
    k.beam('blade', (0.12, -0.5, H - 0.02), (0.24, -0.555, H - 0.03), 0.1, 0.015, B('hazard.yellow'))
    k.finish(dist=0.3, strength=0.5)
