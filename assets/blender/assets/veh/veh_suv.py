"""veh_suv — boxy mid-size SUV, 4.7 x 1.86 x 1.85 m (rails).

Tall and square where the sedan is low and round: a high flat bonnet, an
upright windscreen, a long flat roof with rails and two cross bars, a
square tail with a spare wheel in a paint-matched cover on the tailgate,
black arch cladding and side steps, big 0.38 m wheels and more ground
clearance. Paint A = body (M_CarPaint). Wheels are rigid nodes spinning
about local X, like the other cars.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
import _b6d_car as C  # noqa: E402
from _b6d_car import S, G, side_s  # noqa: E402

PAINT = 'roof.slate'
R_WHEEL, W_WHEEL = 0.38, 0.25
AXLE_F, AXLE_R = -1.42, 1.38
TRACK = 0.79
ARCH = 0.46
SILL = 0.38
Y0, Y1 = -2.28, 2.22
YF, YR = Y0 - 0.03, Y1 + 0.03


def build(ctx):
    keys = [
        (Y0, dict(zb=0.46, hwb=0.82, hw=0.89, zw=0.62, zs=0.92, hws=0.88, hwc=0.84, zt=0.98, hwt=0.74, rt=0.06,
                  crown=0.01, rb=0.07)),
        (-2.16, dict(zb=SILL, hwb=0.86, hw=0.93, zw=0.64, zs=1.02, hws=0.92, hwc=0.88, zt=1.06, hwt=0.80, rt=0.07)),
        (-1.12, dict(zs=1.07, hwc=0.86, zt=1.12, hwt=0.80, rt=0.07)),                  # windscreen base
        (-0.55, dict(zs=1.09, hwc=0.85, zt=1.80, hwt=0.77, rt=0.10, crown=0.02)),      # windscreen top
        (2.02, dict(zs=1.10, zt=1.80, hwc=0.85, hwt=0.77)),
        (Y1, dict(zb=0.46, hwb=0.84, hw=0.90, zw=0.64, zs=1.08, hws=0.88, hwc=0.83, zt=1.76, hwt=0.73, rt=0.08,
                  rb=0.07)),
    ]
    ys = [Y0, -2.16, -2.0, -1.12, -0.85, -0.55, 0.1, 0.8, 1.6, 2.02, Y1]
    body = B.Loft('suv_body', keys, ys, color=PAINT, end_inset=((0.03, 0.05), (0.03, 0.05)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH), (AXLE_R, R_WHEEL, ARCH)], arch_segs=14)
    P = [body.obj]
    P.append(body.patch('ws', (-1.06, -0.6), (7.2, S(7.2)), ny=2, ns=4, **G))
    for sd, side in (('L', 1), ('R', -1)):
        P.append(body.patch(f'win_f{sd}', ((-1.0, -0.62), -0.04), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        P.append(body.patch(f'win_r{sd}', (0.06, 0.92), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        P.append(body.patch(f'win_q{sd}', (1.02, 1.95), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        P.append(body.seam(f'seam_a{sd}', -0.02, 1.6, 5.15, side))
        P.append(body.seam(f'seam_b{sd}', 1.0, 1.6, 5.15, side))
        for y in (-0.22, 0.86):
            p = body.pt(y, 4.2 if side > 0 else S(4.2))
            P.append(B.box(f'handle_{sd}{y}', (0.03, 0.15, 0.035), (p.x, y, p.z), color='metal.aluminium'))
        P.append(body.patch(f'clad_{sd}', (AXLE_F + ARCH + 0.02, AXLE_R - ARCH - 0.02), side_s(side, 0.0, 1.8),
                            mat='M_Base', color='rubber', ny=1, ns=2, proud=0.006, thick=0.03))
        x = side * 0.93
        P.append(B.arch_lip(f'lip_f{sd}', AXLE_F, R_WHEEL, ARCH + 0.02, x, r=0.045, r2=0.06, segs=3))
        P.append(B.arch_lip(f'lip_r{sd}', AXLE_R, R_WHEEL, ARCH + 0.02, x, r=0.045, r2=0.06, segs=3))
        P.append(B.box(f'step_{sd}', (0.12, 1.6, 0.05), (side * 0.95, -0.02, 0.36), color='rubber'))
    C.mirrors(P, -1.0, 1.18, 0.98)
    C.roof_rails(P, 0.62, -0.35, 1.9, 1.82, bars=(0.15, 1.35))
    # face: tall square grille, square lamps, black bumper with a skid plate
    C.lamps(P, front=(0.62, YF, 0.86, 0.28, 0.14), rear=(0.78, YR, 1.08, 0.12, 0.34))
    P.append(B.box('grille', (0.86, 0.05, 0.26), (0, YF + 0.006, 0.83), color='ink', bevel=0.02))
    for i, z in enumerate((0.78, 0.86)):
        P.append(B.box(f'grille_bar{i}', (0.84, 0.04, 0.025), (0, YF - 0.012, z), color='metal.chrome'))
    P.append(B.box('bumper_f', (1.78, 0.12, 0.22), (0, YF + 0.01, 0.55), color='rubber', bevel=0.03))
    P += kv.plate('plate_f', (0, YF - 0.065, 0.6), facing=-1)
    # tail: glass, hinge seam, spare wheel, bumper
    P.append(B.box('rear_glass', (1.2, 0.03, 0.42), (0, YR, 1.46), mat='M_Glass', color='glass.dark'))
    P.append(B.box('hatch_seam', (1.36, 0.02, 0.01), (0, YR + 0.002, 0.62), color='ink'))
    spare_t = mesh.cyl('spare_tyre', 0.34, 0.2, (0.1, YR + 0.12, 0.98), 'M_Base', 'rubber', segs=12, rot=(90, 0, 0))
    P.append(mesh.finalize(spare_t, bevel=0.03, sharp_deg=50))
    spare_c = mesh.cyl('spare_cover', 0.3, 0.06, (0.1, YR + 0.22, 0.98), 'M_CarPaint', PAINT, segs=12, rot=(90, 0, 0))
    P.append(mesh.finalize(spare_c, bevel=0.02, sharp_deg=50))
    P.append(B.box('bumper_r', (1.8, 0.12, 0.22), (0, YR + 0.01, 0.55), color='rubber', bevel=0.03))
    P += kv.plate('plate_r', (-0.45, YR + 0.004, 0.76), facing=1)
    C.finish(P, collider=((0, 0, 0.95), (0.93, 2.3, 0.9)))
    C.wheels(R_WHEEL, W_WHEEL, (AXLE_F, AXLE_R), TRACK, segs=12, rim_ratio=0.6)
