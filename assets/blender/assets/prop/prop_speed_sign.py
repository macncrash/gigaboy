"""prop_speed_sign — SPEED LIMIT 25 regulatory sign, 0.6 x 0.75 m.

White face with a black border and black lettering on the -Y side,
aluminium back, on a galvanised square post, bottom edge at 1.9 m. Place
on the right-hand park strip facing traffic, a block in from a corner.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

WHITE = ('M_Base', 'trim.white')
INK = ('M_Base', 'ink')
BACK = ('M_Base', 'metal.aluminium')
W, HT = 0.6, 0.75
ZC = 1.9 + HT / 2
Y = -0.045


def build(ctx):
    P = []
    b.sign_post('s', ZC + HT / 2 + 0.05, P)
    P.append(b.slab('rim', b.rect(W, HT, 0, ZC, 0.04), 0.022, Y, WHITE, bevel=0.004))
    P.append(b.slab('border', b.rect(W - 0.03, HT - 0.03, 0, ZC, 0.03), 0.006, Y - 0.013, INK))
    P.append(b.slab('face', b.rect(W - 0.06, HT - 0.06, 0, ZC, 0.02), 0.006, Y - 0.016, WHITE))
    P.append(b.slab('back', b.rect(W - 0.02, HT - 0.02, 0, ZC, 0.03), 0.006, Y + 0.013, BACK))
    P.append(b.glyphs('l1', 'SPEED', 0, ZC + 0.21, 0.075, Y - 0.02, INK, stroke=0.017, spacing=0.45))
    P.append(b.glyphs('l2', 'LIMIT', 0, ZC + 0.09, 0.075, Y - 0.02, INK, stroke=0.017, spacing=0.45))
    P.append(b.glyphs('num', '25', 0, ZC - 0.26, 0.29, Y - 0.02, INK, stroke=0.05, spacing=0.4))
    b.bolts('bolt', [(0, ZC + 0.33), (0, ZC - 0.33)], Y - 0.02, P, r=0.011)
    b.finish(P, rays=24, dist=0.3)
