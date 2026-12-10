"""prop_hoop — portable driveway basketball hoop: black water-filled base at
the back (+Y), a slanted pole, white backboard with the orange square, an
orange rim and a cord net, facing -Y (the drive / street). 3.2 m tall.
M_Base. Origin = footprint centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    ink, white, orange = B('ink'), B('trim.white'), B('hazard.orange')
    steel = B('metal.steel')
    # base: tapered tank with two little wheels at the back
    k.prism('base', [(-0.05, 0.0), (0.45, 0.0), (0.42, 0.28), (0.0, 0.3)][::-1], 0.66, (0, 0, 0), B('rubber'), axis='X',
            bevel=0.02)
    for s in (-1, 1):
        k.cyl(f'wh{s}', 0.06, 0.04, (s * 0.35, 0.42, 0.06), ink, segs=6, rot=(0, 90, 0))
    # pole leaning forward to the board
    k.rod('pole', (0, 0.12, 0.25), (0, -0.05, 2.75), 0.05, steel, segs=6)
    k.beam('arm', (0, -0.05, 2.6), (0, -0.28, 2.72), 0.08, 0.05, steel)
    k.beam('arm2', (0, -0.05, 2.9), (0, -0.28, 2.85), 0.08, 0.05, steel)
    # backboard
    by = -0.31
    k.box('board', (1.12, 0.04, 0.72), (0, by, 2.84), white)
    k.box('rimpad', (1.16, 0.05, 0.05), (0, by, 2.47), ink)
    for (sx, sz, x, z) in ((0.46, 0.03, 0, 2.97), (0.46, 0.03, 0, 2.66), (0.03, 0.34, -0.215, 2.815),
                           (0.03, 0.34, 0.215, 2.815)):
        k.box(f'sq{x}{z}', (sx, 0.006, sz), (x, by - 0.023, z), orange, open=('+y',))
    # rim + net
    ry, rz, rr = by - 0.27, 2.62, 0.22
    k.cyl('rim', rr, 0.02, (0, ry, rz), orange, segs=12, open=('-z', '+z'))
    k.box('brk', (0.12, 0.2, 0.03), (0, by - 0.1, rz - 0.01), orange)
    n = 6
    for i in range(n):
        a = math.tau * i / n
        b = math.tau * (i + 0.5) / n
        p0 = (math.cos(a) * rr, ry + math.sin(a) * rr, rz)
        p1 = (math.cos(b) * rr * 0.6, ry + math.sin(b) * rr * 0.6, rz - 0.38)
        k.ribbon(f'net{i}', p0, p1, 0.012, 0.012, white)
    k.cyl('netring', rr * 0.6, 0.015, (0, ry, rz - 0.38), white, segs=6, open=('-z', '+z'))
    k.finish(dist=0.4, strength=0.45)
