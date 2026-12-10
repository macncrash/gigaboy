"""prop_kiddie_pool — hard plastic paddling pool on the lawn, 1.5 m across.

Shell M_CarPaint (paint A: blue, pink, green...) with white printed fish,
water M_Glass, a rubber duck and a striped beach ball beside it.
Origin = pool centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, WATER, B  # noqa: E402

R, H = 0.75, 0.28


def build(ctx):
    k = Kit(ctx)
    n = 16
    # shell: outer wall with a rolled rim, inner wall down to a floor
    k.lathe('shell', [(R - 0.04, 0.0), (R, 0.03), (R, H - 0.03), (R + 0.03, H), (R - 0.01, H + 0.03), (R - 0.06, H),
                      (R - 0.08, 0.06)], n, PLASTIC, cap_top=False)
    k.cyl('water', R - 0.075, 0.03, (0, 0, H - 0.07), WATER, segs=n, open=('-z',))
    # printed fish on the outside wall
    for i in range(5):
        a = math.tau * (i + 0.3) / 5
        x, y = math.cos(a) * (R + 0.005), math.sin(a) * (R + 0.005)
        rot = (0, 0, math.degrees(a) + 90)
        k.box(f'fish{i}', (0.16, 0.012, 0.07), (x, y, H * 0.5), B('trim.white'), rot=rot, open=('-y',))
        k.box(f'tail{i}', (0.05, 0.012, 0.09), (x + math.cos(a + math.pi / 2) * 0.09, y + math.sin(a + math.pi / 2) * 0.09,
                                               H * 0.5), B('hazard.yellow'), rot=rot, open=('-y',))
    # rubber duck floating
    dx, dy, dz = 0.18, -0.15, H - 0.06
    k.ball('duck', 0.07, (dx, dy, dz + 0.03), B('hazard.yellow'), segs=7, rings=4, scale=(1, 1.3, 0.75))
    k.ball('dhead', 0.045, (dx, dy - 0.06, dz + 0.1), B('hazard.yellow'), segs=6, rings=4)
    k.box('beak', (0.035, 0.04, 0.018), (dx, dy - 0.11, dz + 0.095), B('hazard.orange'))
    # beach ball on the grass
    bx, by, br = R + 0.35, -0.35, 0.16
    o = k.ball('bball', br, (bx, by, br), B('trim.white'), segs=8, rings=5, smooth=True)
    cols = ['hazard.red', 'trim.white', 'door.navy', 'trim.white', 'hazard.yellow', 'trim.white', 'cloth.teal', 'trim.white']
    from gb import mesh
    for c in set(cols):
        faces = [p.index for p in o.data.polygons
                 if cols[int(((math.atan2(p.center.y - by, p.center.x - bx) + math.pi) / math.tau) * 8) % 8] == c]
        if faces:
            mesh.paint(o, c, faces=faces)
    k.finish(dist=0.35, strength=0.5)
