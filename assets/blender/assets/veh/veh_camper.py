"""veh_camper — small vintage "canned ham" travel trailer, 4.4 x 2.0 x 2.3 m.

No cab: a rounded two-tone shell (cream body, paint-A belt stripe, skirt
and door) on a single axle with skirted arches, wrap-around front window
over the A-frame tongue with its coupler, jack stand, twin propane bottles
and a battery box; a rolled awning rail, a porch light, roof vent and AC
pod; tail lamps and a plate at the back. Parked in a side yard or on the
street in front of a house for the summer. Single axle: nodes `wheel_RL`
and `wheel_RR`; `anchor_hitch` at the coupler.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
import _b6d_car as C  # noqa: E402
from _b6d_car import S, G, side_s  # noqa: E402

PAINT = 'door.teal'
BODY = ('M_Base', 'siding.cream')
R_WHEEL, W_WHEEL = 0.3, 0.19
AXLE = 0.55
TRACK = 0.86
ARCH = 0.36
Y0, Y1 = -1.55, 2.25


def build(ctx):
    keys = [
        (Y0, dict(zb=0.80, hwb=0.86, hw=0.92, zw=1.00, zs=1.45, hws=0.92, hwc=0.9, zt=1.62, hwt=0.70, rt=0.12,
                  crown=0.02, rb=0.12)),
        (-1.42, dict(zb=0.52, hwb=0.94, hw=0.98, zw=0.8, zs=1.8, hws=0.98, hwc=0.97, zt=1.98, hwt=0.82, rt=0.16)),
        (-1.1, dict(zb=0.42, hwb=0.96, hw=0.99, zw=0.7, zs=1.95, hws=0.99, hwc=0.98, zt=2.2, hwt=0.84, rt=0.16)),
        (1.85, dict(zb=0.42, zs=1.95, zt=2.2)),
        (2.12, dict(zb=0.5, zs=1.8, zt=2.02, hwt=0.82)),
        (Y1, dict(zb=0.78, hwb=0.88, hw=0.94, zw=0.95, zs=1.5, hws=0.93, hwc=0.9, zt=1.66, hwt=0.7, rt=0.12)),
    ]
    ys = [Y0, -1.42, -1.1, -0.6, 0.0, 0.6, 1.2, 1.85, 2.12, Y1]
    body = B.Loft('shell', keys, ys, mat='M_Base', color=BODY[1], end_inset=((0.04, 0.06), (0.04, 0.06)),
                  bevel=0.0, arches=[(AXLE, R_WHEEL, ARCH)], arch_segs=14)
    P = [body.obj]
    paint = dict(mat='M_CarPaint', color=PAINT, ny=2, proud=0.006, thick=0.02)
    for sd, side in (('L', 1), ('R', -1)):
        P.append(body.patch(f'belt_{sd}', (-1.3, 2.02), side_s(side, 2.3, 2.6), ns=1, **paint))
        P.append(body.patch(f'skirt_f{sd}', (-1.1, AXLE - ARCH - 0.04), side_s(side, 0.3, 1.3), ns=1, **paint))
        P.append(body.patch(f'skirt_r{sd}', (AXLE + ARCH + 0.04, 1.85), side_s(side, 0.3, 1.3), ns=1, **paint))
        P.append(body.patch(f'win_{sd}', (1.0, 1.75), side_s(side, 3.0, 3.9), ny=1, ns=1, **G))
        if side > 0:
            P.append(body.patch(f'win_big{sd}', (-0.75, 0.35), side_s(side, 3.0, 3.9), ny=1, ns=1, **G))
        P.append(body.patch(f'drip_{sd}', (-1.3, 2.0), side_s(side, 5.9, 6.05), mat='M_Base', color='metal.aluminium',
                            ny=2, ns=1, proud=0.01, thick=0.02))
    # front wrap window + stone guard
    P.append(B.box('win_front', (1.3, 0.05, 0.3), (0, -1.535, 1.56), mat='M_Glass', color='glass.dark',
                   rot=(-28, 0, 0)))
    P.append(B.box('stone_guard', (1.5, 0.04, 0.22), (0, -1.6, 1.0), mat='M_Base', color='metal.aluminium',
                   rot=(12, 0, 0)))
    # door on the curb side (-X) with its window, handle and porch light; awning rail above
    dz0, dz1, dy = 0.48, 1.88, -0.55
    P.append(body.patch('door', (dy - 0.32, dy + 0.32), (S(3.95), S(0.25)), mat='M_CarPaint', color=PAINT, ny=1, ns=4,
                        proud=0.012, thick=0.03))
    P.append(body.patch('door_win', (dy - 0.18, dy + 0.18), (S(3.8), S(3.2)), ny=1, ns=1, proud=0.02, thick=0.03,
                        mat='M_Glass', color='glass.dark'))
    p = body.pt(dy + 0.24, S(2.6))
    P.append(B.box('door_handle', (0.04, 0.05, 0.1), (p.x - 0.03, dy + 0.24, p.z), color='metal.chrome'))
    P.append(B.box('step', (0.3, 0.5, 0.05), (-1.08, dy, 0.32), color='metal.aluminium'))
    P.append(B.box('awning', (0.12, 2.4, 0.1), (-1.02, 0.15, 2.0), color='metal.aluminium', bevel=0.02))
    P.append(B.box('porchlight', (0.06, 0.1, 0.12), (-1.0, dy + 0.48, 1.7), mat='M_Emit', color='emit.lamp'))
    P.append(B.box('side_win_c', (0.04, 0.7, 0.42), (-0.99, 1.05, 1.32), mat='M_Glass', color='glass.dark'))
    # roof vent + AC pod
    P.append(B.box('vent', (0.4, 0.4, 0.08), (0, 1.2, 2.24), color='metal.aluminium', bevel=0.02))
    P.append(B.box('ac', (0.6, 0.75, 0.2), (0, -0.2, 2.28), color='metal.aluminium', bevel=0.05))
    # tongue: A-frame, coupler, jack, propane bottles, battery box
    for sx in (1, -1):
        P.append(kv.tube(f'aframe{sx}', [(sx * 0.62, -1.2, 0.45), (sx * 0.05, -2.45, 0.42)], 0.04, color='ink',
                         segs=4, bevel=0.0))
    P.append(B.box('coupler', (0.14, 0.32, 0.1), (0, -2.55, 0.44), color='metal.steel'))
    P.append(mesh.finalize(mesh.cyl('jack', 0.035, 0.42, (0, -2.25, 0.21), 'M_Base', 'metal.steel', segs=6), bevel=0))
    P.append(B.box('jackfoot', (0.16, 0.16, 0.03), (0, -2.25, 0.015), color='metal.steel'))
    for i, x in enumerate((-0.18, 0.18)):
        P.append(mesh.finalize(mesh.cyl(f'propane{i}', 0.15, 0.48, (x, -1.82, 0.72), 'M_Base', 'trim.white',
                                        segs=8), bevel=0.03, sharp_deg=50))
    P.append(B.box('battery', (0.36, 0.22, 0.2), (0, -2.12, 0.55), color='ink'))
    # chassis rails under the shell, fender tops, tail
    for sx in (1, -1):
        P.append(B.box(f'frame{sx}', (0.08, 3.5, 0.1), (sx * 0.62, 0.35, 0.4), color='ink'))
    C.lamps(P, rear=(0.6, Y1 + 0.05, 1.0, 0.12, 0.2))
    P += kv.plate('plate_r', (0, Y1 + 0.08, 0.86), facing=1)
    P.append(B.box('bumper_r', (1.5, 0.1, 0.1), (0, Y1 + 0.02, 0.62), color='metal.chrome'))
    C.finish(P, collider=((0, 0.3, 1.2), (1.0, 2.0, 1.1)))
    gb.anchor('hitch', (0, -2.62, 0.44))
    C.wheels(R_WHEEL, W_WHEEL, (AXLE, AXLE), TRACK, segs=12, rim_ratio=0.62, rim_color='trim.white',
             names=(('wheel_RL', 0, 1), ('wheel_RR', 1, -1)))
