"""veh_wagon — old-school family station wagon, 4.7 x 1.74 x 1.5 m (rails).

Long, low and square: a long flat bonnet, a raked windscreen, a roof that
runs flat all the way to a near-vertical tailgate, a third side window,
roof rails, chrome bumpers and — the giveaway — fake wood-grain side
panels in cream pinstripe frames. The car that has been in the driveway
since 1989. Paint A = body (M_CarPaint).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
import _b6d_car as C  # noqa: E402
from _b6d_car import S, G, side_s  # noqa: E402

PAINT = 'siding.sky'
R_WHEEL, W_WHEEL = 0.31, 0.21
AXLE_F, AXLE_R = -1.42, 1.40
TRACK = 0.73
ARCH = 0.39
SILL = 0.24
Y0, Y1 = -2.32, 2.32
YF, YR = Y0 - 0.03, Y1 + 0.03


def build(ctx):
    keys = [
        (Y0, dict(zb=0.30, hwb=0.80, hw=0.85, zw=0.42, zs=0.64, hws=0.84, hwc=0.80, zt=0.68, hwt=0.70, rt=0.05,
                  crown=0.01, rb=0.05)),
        (-2.2, dict(zb=SILL, hwb=0.83, hw=0.87, zw=0.45, zs=0.74, hws=0.86, hwc=0.82, zt=0.78, hwt=0.74, rt=0.06)),
        (-0.95, dict(zs=0.82, hwc=0.80, zt=0.86, hwt=0.76)),                    # windscreen base
        (-0.32, dict(zs=0.84, hwc=0.79, zt=1.38, hwt=0.70, rt=0.08, crown=0.02)),  # windscreen top
        (2.18, dict(zs=0.86, zt=1.38, hwc=0.79, hwt=0.70)),
        (Y1, dict(zb=0.30, hwb=0.81, hw=0.85, zw=0.44, zs=0.84, hws=0.83, hwc=0.77, zt=1.34, hwt=0.66, rt=0.07,
                  rb=0.05)),
    ]
    ys = [Y0, -2.2, -2.0, -0.95, -0.65, -0.32, 0.3, 1.0, 1.8, 2.18, Y1]
    body = B.Loft('wagon_body', keys, ys, color=PAINT, end_inset=((0.03, 0.04), (0.03, 0.04)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH), (AXLE_R, R_WHEEL, ARCH)], arch_segs=14)
    P = [body.obj]
    P.append(body.patch('ws', (-0.9, -0.38), (7.2, S(7.2)), ny=2, ns=4, **G))
    wood = dict(mat='M_Base', color='wood.natural', ny=1, ns=1, proud=0.005, thick=0.02)
    trim = dict(mat='M_Base', color='trim.cream', ny=1, ns=1, proud=0.007, thick=0.02)
    for sd, side in (('L', 1), ('R', -1)):
        P.append(body.patch(f'win_f{sd}', ((-0.86, -0.42), 0.12), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        P.append(body.patch(f'win_r{sd}', (0.24, 1.05), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        P.append(body.patch(f'win_q{sd}', (1.15, 2.1), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        # wood-grain panel between the arches and above the rear arch, cream frame
        y0, y1 = AXLE_F + ARCH + 0.06, AXLE_R - ARCH - 0.06
        P.append(body.patch(f'wood_{sd}', (y0, y1), side_s(side, 1.9, 3.9), **wood))
        P.append(body.patch(f'woodq_{sd}', (y1 + 0.02, 2.22), side_s(side, 3.25, 3.9), **wood))
        P.append(body.patch(f'pin_t{sd}', (y0, 2.22), side_s(side, 3.9, 4.05), **trim))
        P.append(body.patch(f'pin_b{sd}', (y0, y1), side_s(side, 1.75, 1.9), **trim))
        P.append(body.seam(f'seam_a{sd}', 0.18, 1.8, 5.15, side))
        P.append(body.seam(f'seam_b{sd}', 1.1, 1.8, 5.15, side))
        for y in (-0.1, 0.95):
            p = body.pt(y, 4.15 if side > 0 else S(4.15))
            P.append(B.box(f'handle_{sd}{y}', (0.03, 0.14, 0.03), (p.x, y, p.z), color='metal.chrome'))
    C.mirrors(P, -0.86, 0.94, 0.9, color='metal.chrome')
    C.roof_rails(P, 0.58, -0.1, 2.05, 1.4, color='metal.aluminium')
    # face: wide chrome grille, quad square lamps; chrome bumpers
    C.lamps(P, front=(0.6, YF, 0.58, 0.24, 0.13), rear=(0.66, YR, 0.68, 0.24, 0.16))
    P.append(B.box('grille', (0.76, 0.05, 0.17), (0, YF + 0.006, 0.57), color='ink', bevel=0.01))
    for i, x in enumerate((-0.25, 0.0, 0.25)):
        P.append(B.box(f'grille_v{i}', (0.02, 0.04, 0.17), (x, YF - 0.01, 0.57), color='metal.chrome'))
    P.append(B.box('bumper_f', (1.76, 0.1, 0.13), (0, YF - 0.01, 0.38), mat='M_Metal', color='metal.chrome',
                   bevel=0.025))
    P += kv.plate('plate_f', (0, YF - 0.065, 0.38), facing=-1)
    P.append(B.box('rear_glass', (1.24, 0.03, 0.44), (0, YR, 1.1), mat='M_Glass', color='glass.dark'))
    P.append(B.box('gate_wood', (1.2, 0.02, 0.2), (0, YR + 0.004, 0.66), color='wood.natural'))
    P.append(B.box('bumper_r', (1.76, 0.1, 0.13), (0, YR + 0.01, 0.38), mat='M_Metal', color='metal.chrome',
                   bevel=0.025))
    P += kv.plate('plate_r', (0, YR + 0.006, 0.52), facing=1)
    P.append(B.box('sticker', (0.24, 0.02, 0.06), (-0.5, YR + 0.07, 0.38), color='door.red'))
    C.finish(P, collider=((0, 0, 0.72), (0.87, 2.36, 0.68)))
    C.wheels(R_WHEEL, W_WHEEL, (AXLE_F, AXLE_R), TRACK, segs=12, rim_ratio=0.62, rim_color='metal.chrome')
