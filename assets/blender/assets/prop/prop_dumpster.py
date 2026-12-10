"""prop_dumpster — front-load steel dumpster, 1.9 x 1.25 x 1.3 m.

Sloped-front steel bin in paint slot A (green, blue or brown from one
model), two black plastic lids (one propped slightly open over a full
load of bags), fork pockets on both ends, reinforcing ribs, four
casters, a white stencil band and a hazard corner stripe. Behind the
corner shop, at the renovation house, in an alley mouth. Front (-Y).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

BODY = ('M_Siding', 'trim.forest')
LID = ('M_Base', 'rubber')
STEEL = ('M_Base', 'metal.steel')
W, D = 1.9, 1.25
ZB, ZT = 0.12, 1.22


def build(ctx):
    P = []
    yf, yb = -D / 2, D / 2
    prof = [(yf + 0.18, ZB), (yb, ZB), (yb, ZT), (yf, ZT - 0.12), (yf, 0.55)]
    P.append(b.k.loft('body', [[b.Vector((x, y, z)) for y, z in prof] for x in (-W / 2, W / 2)], BODY,
                      cap_start=True, cap_end=True, bevel=0.03, sharp=25))
    # lip round the top edge
    P.append(b.k.loft('lip', [[b.Vector((x, y, z)) for y, z in
                               [(yf - 0.04, ZT - 0.17), (yb + 0.04, ZT - 0.05), (yb + 0.04, ZT + 0.01),
                                (yf - 0.04, ZT - 0.11)]] for x in (-W / 2 - 0.03, W / 2 + 0.03)], BODY,
                      cap_start=True, cap_end=True, sharp=30))
    # lids: closed on +X, propped on -X with bags showing
    import math
    slope = math.degrees(math.atan2(0.12, D))
    P.append(b.bx('lid_a', (W / 2 - 0.04, D + 0.08, 0.05), (W / 4, 0, ZT - 0.03), LID, bevel=0.015, rot=(slope, 0, 0)))
    P.append(b.bx('lid_b', (W / 2 - 0.04, D + 0.08, 0.05), (-W / 4, -0.04, ZT + 0.13), LID, bevel=0.015,
                  rot=(slope + 14, 0, 0)))
    for i, (x, y, r, col) in enumerate(((-0.55, 0.15, 0.24, 'ink'), (-0.25, -0.1, 0.22, 'glass.dark'),
                                       (-0.7, -0.25, 0.2, 'ink'))):
        P.append(b.k.lump(ctx, f'bag{i}', (x, y, ZT - 0.05), r, scale=(1, 1, 0.8), color=col, segs=6, rings=3,
                          jitter=0.15))
    # fork pockets, ribs, casters
    for sx in (1, -1):
        P.append(b.bx(f'pocket{sx}', (0.1, D - 0.2, 0.14), (sx * (W / 2 + 0.05), 0.05, 0.85), STEEL, bevel=0))
    for i, x in enumerate((-0.45, 0.45)):
        P.append(b.bx(f'rib{i}', (0.06, 0.05, 0.55), (x, yb + 0.02, 0.6), BODY, bevel=0))
    for i, (x, y) in enumerate(((0.75, yf + 0.3), (-0.75, yf + 0.3), (0.75, yb - 0.15), (-0.75, yb - 0.15))):
        P.append(b.bx(f'fork{i}', (0.08, 0.08, 0.05), (x, y, ZB - 0.02), STEEL, bevel=0))
        P.append(b.cy(f'wheel{i}', 0.05, 0.05, (x, y, 0.05), LID, segs=6, rot=(0, 90, 0)))
    P.append(b.bx('stencil', (0.9, 0.01, 0.16), (0.2, yf - 0.005, 0.72), ('M_Base', 'trim.white'), bevel=0))
    P.append(b.glyphs('txt', 'NO PARKING', 0.2, 0.69, 0.06, yf - 0.012, BODY, stroke=0.013))
    b.finish(P, rays=32, dist=0.5)
