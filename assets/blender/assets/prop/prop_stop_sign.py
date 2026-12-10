"""prop_stop_sign — US stop sign, 0.76 m octagon, bottom edge at 2.1 m.

Red face with a white rim and white STOP lettering on the -Y side, a plain
aluminium back, two bolts, on a galvanised square post with a ground
sleeve. Place on the right-hand park strip at the corner, facing oncoming
traffic.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

RED = ('M_Base', 'hazard.red')
WHITE = ('M_Base', 'trim.white')
BACK = ('M_Base', 'metal.aluminium')
R = 0.38 / 0.92388      # circumradius for 0.76 across flats
ZC = 2.1 + 0.38
Y = -0.045


def build(ctx):
    P = []
    b.sign_post('s', 2.86, P)
    P.append(b.slab('rim', b.ngon(8, R, cz=ZC), 0.026, Y, WHITE, bevel=0.005))
    P.append(b.slab('face', b.ngon(8, R - 0.03, cz=ZC), 0.008, Y - 0.016, RED))
    P.append(b.slab('back', b.ngon(8, R - 0.015, cz=ZC), 0.008, Y + 0.016, BACK))
    P.append(b.glyphs('stop', 'STOP', 0, ZC - 0.085, 0.17, Y - 0.0205, WHITE, stroke=0.036, spacing=0.62))
    b.bolts('bolt', [(0, ZC + 0.27), (0, ZC - 0.27)], Y - 0.022, P)
    b.finish(P, rays=24, dist=0.3)
