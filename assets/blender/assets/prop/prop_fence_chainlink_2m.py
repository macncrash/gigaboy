"""prop_fence_chainlink_2m — one 2.0 m run of galvanised chain-link fence,
1.2 m high: round terminal post with a dome cap at the run's -X end (like
prop_fence_picket_2m, runs tile end to end), top rail, bottom tension wire
and the diamond mesh as thin wires (opaque, readable as a lattice).
Runs along X; origin = centre of the run on the ground. M_Metal.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit  # noqa: E402

H = 1.2
GALV = ('M_Metal', 'metal.aluminium')


def clip(x0, z0, dx, x_lo, x_hi, z_lo, z_hi):
    """Line x = x0 + dx * (z - z0) clipped to the box; returns two points or None."""
    pts = []
    for z in (z_lo, z_hi):
        x = x0 + dx * (z - z0)
        if x_lo <= x <= x_hi:
            pts.append((x, z))
    for x in (x_lo, x_hi):
        z = z0 + (x - x0) / dx
        if z_lo < z < z_hi:
            pts.append((x, z))
    pts = sorted(set(pts), key=lambda p: p[1])
    return (pts[0], pts[-1]) if len(pts) >= 2 and pts[0] != pts[-1] else None


def build(ctx):
    k = Kit(ctx)
    k.rod('post', (-1.0, 0, 0.0), (-1.0, 0, H + 0.04), 0.035, GALV, segs=8, caps=False)
    k.lathe('cap', [(0.045, H + 0.02), (0.045, H + 0.06), (0.025, H + 0.09), (0.0, H + 0.095)], 8, GALV)
    k.rod('rail', (-1.0, 0.0, H - 0.02), (1.0, 0.0, H - 0.02), 0.021, GALV, segs=6, caps=False)
    k.box('band', (0.03, 0.08, 0.04), (-0.97, 0, H - 0.02), GALV)
    k.ribbon('wire', (-1.0, 0.0, 0.05), (1.0, 0.0, 0.05), 0.008, 0.008, GALV)
    step = 0.17
    x_lo, x_hi, z_lo, z_hi = -0.965, 1.0, 0.05, H - 0.04
    i = 0
    for sgn in (1, -1):
        x0 = -2.4
        while x0 < 2.4:
            seg = clip(x0, z_lo, sgn, x_lo, x_hi, z_lo, z_hi)
            if seg:
                (xa, za), (xb, zb) = seg
                k.ribbon(f'm{i}', (xa, -0.008 * sgn, za), (xb, -0.008 * sgn, zb), 0.013, 0.004, GALV, keep='x')
                i += 1
            x0 += step
    k.finish(dist=0.3, strength=0.4)
