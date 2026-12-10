"""prop_no_parking_sign — NO PARKING sign with arrows, 0.3 x 0.45 m.

White face, a red circle-and-slash over a black P, "NO" above it and a red
double arrow below; aluminium back; bottom edge at 2.0 m on a galvanised
post. Kerbside in front of hydrants, driveways of the corner shop, the bus
stop.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

WHITE = ('M_Base', 'trim.white')
RED = ('M_Base', 'hazard.red')
INK = ('M_Base', 'ink')
BACK = ('M_Base', 'metal.aluminium')
W, HT = 0.32, 0.46
ZC = 2.0 + HT / 2
Y = -0.045


def build(ctx):
    P = []
    b.sign_post('s', ZC + HT / 2 + 0.05, P)
    P.append(b.slab('rim', b.rect(W, HT, 0, ZC, 0.025), 0.02, Y, WHITE, bevel=0.004))
    P.append(b.slab('back', b.rect(W - 0.02, HT - 0.02, 0, ZC, 0.02), 0.006, Y + 0.012, BACK))
    P.append(b.slab('edge', b.rect(W - 0.02, HT - 0.02, 0, ZC, 0.02), 0.004, Y - 0.011, RED))
    P.append(b.slab('face', b.rect(W - 0.04, HT - 0.04, 0, ZC, 0.015), 0.004, Y - 0.013, WHITE))
    cz = ZC + 0.01
    P.append(b.slab('ring', b.ngon(14, 0.115, cz=cz), 0.004, Y - 0.016, RED))
    P.append(b.slab('ring_in', b.ngon(14, 0.093, cz=cz), 0.004, Y - 0.018, WHITE))
    P.append(b.glyphs('p', 'P', 0, cz - 0.07, 0.14, Y - 0.021, INK, stroke=0.03))
    P.append(b.bx('slash', (0.2, 0.006, 0.026), (0, Y - 0.024, cz), RED, bevel=0, rot=(0, 45, 0)))
    P.append(b.glyphs('no', 'NO', 0, ZC + 0.145, 0.055, Y - 0.016, INK, stroke=0.013))
    az = ZC - 0.17
    P.append(b.bx('arrow', (0.2, 0.006, 0.018), (0, Y - 0.016, az), RED, bevel=0))
    for sx in (1, -1):
        tri = [(sx * 0.13, az), (sx * 0.085, az + 0.035), (sx * 0.085, az - 0.035)]
        if sx < 0:
            tri = tri[::-1]
        P.append(b.slab(f'head{sx}', tri, 0.006, Y - 0.016, RED))
    b.bolts('bolt', [(0, ZC + 0.2), (0, ZC - 0.2)], Y - 0.016, P, r=0.009)
    b.finish(P, rays=24, dist=0.3)
