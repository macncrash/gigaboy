"""veh_compact — tall little city car, 3.55 x 1.62 x 1.55 m.

Short stubby nose, a tall upright glasshouse with a steep windscreen and a
near-vertical tail, big round headlamps and small 0.3 m wheels pushed to
the corners, a contrasting white roof, black cladding and bumpers. The
shortest car on the street — fits in front of a hydrant. Paint A = body.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
import _b6d_car as C  # noqa: E402
from _b6d_car import S, G, side_s  # noqa: E402

PAINT = 'siding.mint'
R_WHEEL, W_WHEEL = 0.30, 0.19
AXLE_F, AXLE_R = -1.17, 1.14
TRACK = 0.68
ARCH = 0.36
SILL = 0.21
Y0, Y1 = -1.74, 1.74
YF, YR = Y0 - 0.03, Y1 + 0.03


def build(ctx):
    keys = [
        (Y0, dict(zb=0.30, hwb=0.75, hw=0.79, zw=0.45, zs=0.70, hws=0.78, hwc=0.75, zt=0.74, hwt=0.66, rt=0.06,
                  crown=0.01, rb=0.07)),
        (-1.62, dict(zb=SILL, hwb=0.77, hw=0.81, zw=0.47, zs=0.80, hws=0.80, hwc=0.77, zt=0.84, hwt=0.70, rt=0.07)),
        (-1.28, dict(zs=0.86, hwc=0.76, zt=0.90, hwt=0.72)),                      # windscreen base
        (-0.5, dict(zs=0.90, hwc=0.75, zt=1.53, hwt=0.66, rt=0.12, crown=0.02)),  # windscreen top
        (1.5, dict(zs=0.92, zt=1.53, hwc=0.74, hwt=0.66)),
        (Y1, dict(zb=0.32, hwb=0.77, hw=0.80, zw=0.46, zs=0.90, hws=0.78, hwc=0.72, zt=1.48, hwt=0.62, rt=0.10,
                  rb=0.07)),
    ]
    ys = [Y0, -1.62, -1.45, -1.28, -0.9, -0.5, 0.2, 0.9, 1.5, Y1]
    body = B.Loft('compact_body', keys, ys, color=PAINT, end_inset=((0.03, 0.05), (0.03, 0.05)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH), (AXLE_R, R_WHEEL, ARCH)], arch_segs=14)
    P = [body.obj]
    P.append(body.patch('ws', (-1.22, -0.56), (7.2, S(7.2)), ny=2, ns=4, **G))
    P.append(body.patch('roof', (-0.45, 1.52), (7.5, S(7.5)), mat='M_Base', color='trim.white', ny=2, ns=6,
                        proud=0.006, thick=0.02))
    for sd, side in (('L', 1), ('R', -1)):
        P.append(body.patch(f'win_f{sd}', ((-1.15, -0.62), -0.02), side_s(side, 5.25, 6.85), ny=1, ns=2, **G))
        P.append(body.patch(f'win_r{sd}', (0.1, 0.85), side_s(side, 5.25, 6.85), ny=1, ns=2, **G))
        P.append(body.patch(f'win_q{sd}', (0.95, 1.48), side_s(side, 5.25, 6.85), ny=1, ns=2, **G))
        P.append(body.seam(f'seam_a{sd}', 0.03, 1.6, 5.15, side))
        P.append(body.seam(f'seam_b{sd}', 0.9, 1.6, 5.15, side))
        p = body.pt(-0.2, 4.1 if side > 0 else S(4.1))
        P.append(B.box(f'handle_{sd}', (0.03, 0.13, 0.03), (p.x, -0.2, p.z), color='metal.aluminium'))
        P.append(body.patch(f'clad_{sd}', (AXLE_F + ARCH + 0.02, AXLE_R - ARCH - 0.02), side_s(side, 0.0, 1.5),
                            mat='M_Base', color='rubber', ny=1, ns=1, proud=0.006, thick=0.03))
    C.mirrors(P, -1.1, 1.0, 0.86, color='rubber')
    # face: round lamps, small grille slot, black bumpers
    for sd, sx in (('L', 1), ('R', -1)):
        lens = mesh.cyl(f'head_{sd}', 0.1, 0.05, (sx * 0.56, YF + 0.03, 0.72), 'M_Emit', 'emit.headlight', segs=10,
                        rot=(90, 0, 0))
        P.append(mesh.finalize(lens, bevel=0.01))
        ring = mesh.cyl(f'headbz_{sd}', 0.125, 0.04, (sx * 0.56, YF + 0.045, 0.72), 'M_Base', 'metal.chrome', segs=10,
                        rot=(90, 0, 0))
        P.append(mesh.finalize(ring, bevel=0))
        C.gb.anchor(f'headlight_{sd}', (sx * 0.56, YF - 0.02, 0.72))
    C.lamps(P, rear=(0.66, YR, 1.0, 0.1, 0.28))
    P.append(B.box('grille', (0.5, 0.05, 0.08), (0, YF + 0.01, 0.62), color='ink', bevel=0.01))
    P.append(B.box('bumper_f', (1.6, 0.1, 0.2), (0, YF + 0.0, 0.38), color='rubber', bevel=0.04))
    P += kv.plate('plate_f', (0, YF - 0.055, 0.38), facing=-1)
    P.append(B.box('rear_glass', (1.08, 0.03, 0.4), (0, YR, 1.2), mat='M_Glass', color='glass.dark'))
    P.append(B.box('bumper_r', (1.6, 0.1, 0.2), (0, YR, 0.4), color='rubber', bevel=0.04))
    P += kv.plate('plate_r', (0, YR + 0.006, 0.66), facing=1)
    C.finish(P, collider=((0, 0, 0.78), (0.82, 1.79, 0.76)))
    C.wheels(R_WHEEL, W_WHEEL, (AXLE_F, AXLE_R), TRACK, segs=12, rim_ratio=0.62)
