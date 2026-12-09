"""bot_roomba — a robot vacuum that wandered into the road.

Exaggerated to 0.8 m across so it reads from the chase camera: a white
disc body with a dark glossy lid, a steel front bumper (front = -Y), one
green status LED by the clean button, a little side brush poking out at the
front right, and a pair of googly sticker eyes on top whose pupils look in
different directions. One static node (lod0); origin on the ground at the
centre.
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'veh'))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a5_kit as A  # noqa: E402

R = 0.40
TOP = 0.175


def build(ctx):
    P = []
    body = A.lathe_z('body', [(0.35, 0.012), (0.39, 0.035), (R, 0.10), (0.385, 0.155), (0.345, TOP)], segs=18,
                     mc=('M_Base', 'trim.white'), caps=True, sharp=50)
    P.append(body)
    # dark glossy lid
    P.append(A.cy('lid', 0.30, 0.03, (0, 0.02, TOP + 0.005), ('M_Glass', 'glass.dark'), segs=16, open=('-z',)))
    # front bumper: steel half ring proud of the body (front = -Y)
    P.append(A.lathe_z('bumper', [(R - 0.01, 0.03), (R + 0.025, 0.045), (R + 0.025, 0.12), (R - 0.01, 0.135)],
                       segs=8, arc=(200, 340), mc=('M_Base', 'metal.steel'), closed=True, sharp=50))
    # clean button + LED
    P.append(A.cy('button', 0.07, 0.03, (0, 0.17, TOP + 0.02), ('M_Base', 'metal.aluminium'), segs=10, open=('-z',)))
    P.append(A.bx('led', (0.05, 0.03, 0.02), (0.11, 0.17, TOP + 0.022), ('M_Emit', 'emit.led_green'), open=('-z',)))
    # googly eyes: white sticker discs with ink pupils pointing different ways
    for sx, (px, py) in ((-1, (-0.035, -0.035)), (1, (0.035, 0.02))):
        c = (sx * 0.125, -0.12, TOP + 0.02)
        P.append(A.cy(f'eye{sx}', 0.11, 0.034, c, ('M_Base', 'trim.white'), segs=12, open=('-z',), r_top=0.092))
        P.append(A.cy(f'pupil{sx}', 0.055, 0.012, (c[0] + px, c[1] + py, c[2] + 0.02), ('M_Base', 'ink'), segs=8,
                      open=('-z',)))
    # side brush: three ink bristle arms under the front-right edge
    hub = (-0.28, -0.24, 0.02)
    for k in range(3):
        a = math.radians(20 + 120 * k)
        P.append(A.bx(f'bristle{k}', (0.17, 0.025, 0.012), (hub[0] + 0.085 * math.cos(a), hub[1] + 0.085 * math.sin(a),
                                                              hub[2]), ('M_Base', 'ink'), rot=(0, 0, math.degrees(a))))
    A.report(P, 'lod0')
    A.tag()
    gb.ao.bake(P, rays=40, dist=0.25, strength=0.55)
    mesh.join(P, 'lod0')
    gb.collider(0, (0, 0, 0.1), (R, R, 0.1))
