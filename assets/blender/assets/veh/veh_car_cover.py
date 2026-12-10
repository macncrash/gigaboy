"""veh_car_cover — a car parked under a fitted tarp, 4.3 x 1.8 x 1.42 m.

A sedan-shaped mound in a slack cloth cover (paint slot A, M_Cloth): the
bonnet, cabin and boot still read through it, but the sections wobble
from station to station so the fabric sags in folds, the hem hangs
unevenly over the tops of the wheels, mirror bumps poke out, and two
black ratchet straps cinch it down. Tyres and the bottoms of the hubcaps
show underneath. "Project car" in a driveway or a long-term street park.
Wheels are rigid nodes like the other cars.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
import _a4_body as B  # noqa: E402
import _b6d_car as C  # noqa: E402
from _b6d_car import S  # noqa: E402

PAINT = 'metal.aluminium'
R_WHEEL, W_WHEEL = 0.33, 0.21
AXLE_F, AXLE_R = -1.32, 1.3
TRACK = 0.7
Y0, Y1 = -2.12, 2.12


def build(ctx):
    base = [
        (Y0, dict(zb=0.42, hwb=0.82, hw=0.86, zw=0.5, zs=0.64, hws=0.84, hwc=0.8, zt=0.68, hwt=0.68, rt=0.08,
                  crown=0.01, rb=0.06)),
        (-1.9, dict(zb=0.36, hwb=0.87, hw=0.9, zw=0.55, zs=0.82, hws=0.88, hwc=0.84, zt=0.86, hwt=0.74, rt=0.1)),
        (-0.9, dict(zs=0.9, hwc=0.82, zt=0.95, hwt=0.74)),
        (-0.2, dict(zs=0.92, hwc=0.8, zt=1.38, hwt=0.6, rt=0.16, crown=0.03)),
        (0.62, dict(zs=0.93, hwc=0.8, zt=1.38, hwt=0.6)),
        (1.15, dict(zs=0.92, hwc=0.82, zt=0.98, hwt=0.72, rt=0.12)),
        (1.95, dict(zs=0.9, zt=0.92, hwc=0.82, hwt=0.72)),
        (Y1, dict(zb=0.44, hwb=0.82, hw=0.86, zw=0.52, zs=0.74, hws=0.84, hwc=0.8, zt=0.78, hwt=0.68, rt=0.08)),
    ]
    ys = [Y0, -1.9, -1.7, -1.45, -1.15, -0.9, -0.55, -0.2, 0.2, 0.62, 0.9, 1.15, 1.45, 1.7, 1.95, Y1]
    # folds: wobble each station's widths and heights a little, and scallop the hem
    keys = B.fill(base)
    stations = []
    for i, y in enumerate(ys):
        p = B.lerp_keys(keys, y)
        if 0 < i < len(ys) - 1:
            w = (ctx.rng.random() * 2 - 1)
            p['hw'] += 0.018 * w
            p['hws'] += 0.014 * w
            p['zt'] += 0.025 * (ctx.rng.random() * 2 - 1)
            p['zb'] = p['zb'] + (0.06 if i % 2 else 0.0)
        stations.append((y, p))
    body = B.Loft('cover', stations, ys, mat='M_Cloth', color=PAINT, end_inset=((0.03, 0.05), (0.03, 0.05)),
                  bevel=0.0, sharp_deg=60)
    P = [body.obj]
    for sd, side in (('L', 1), ('R', -1)):
        P.append(mesh.finalize(mesh.sphere(f'mirror_{sd}', 0.09, (side * 0.88, -0.82, 0.95), 'M_Cloth', PAINT,
                                           segs=6, rings=4, scale=(1.2, 0.9, 0.8)), bevel=0))
    for i, y in enumerate((-0.95, 1.05)):
        P.append(body.patch(f'strap{i}', (y - 0.03, y + 0.03), (0.4, S(0.4)), mat='M_Base', color='ink', ny=1, ns=18,
                            proud=0.006, thick=0.02))
        P.append(B.box(f'buckle{i}', (0.04, 0.08, 0.1), (0.865, y, 0.62), color='metal.steel'))
    # dark underside between the wheels so the hem reads as hanging cloth
    P.append(B.box('under', (1.5, 3.6, 0.2), (0, 0, 0.32), color='ink'))
    C.finish(P, collider=((0, 0, 0.71), (0.9, 2.15, 0.7)))
    C.wheels(R_WHEEL, W_WHEEL, (AXLE_F, AXLE_R), TRACK, segs=12, rim_ratio=0.64)
