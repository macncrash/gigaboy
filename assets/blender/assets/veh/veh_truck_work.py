"""veh_truck_work — tradesman's pickup with a ladder rack, 5.4 x 1.95 x 2.2 m.

A square two-door cab on a high chassis, an open bed with a dark floor,
a crossover aluminium toolbox behind the cab, and a steel ladder rack
over the bed carrying an aluminium extension ladder that overhangs the
tailgate with a red flag on its end. Amber beacon on the cab roof, black
bumpers, mud flaps. Paint A = cab and bed (M_CarPaint). The tallest,
busiest silhouette of the parked cars — the contractor at the house being
renovated.
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
import _b6d_car as C  # noqa: E402
from _b6d_car import S, G, side_s  # noqa: E402

PAINT = 'paint.van'
R_WHEEL, W_WHEEL = 0.38, 0.25
AXLE_F, AXLE_R = -1.78, 1.52
TRACK = 0.8
ARCH = 0.46
SILL = 0.42
Y0, YC = -2.62, -0.18          # cab loft from the nose to the cab back
YB0, YB1 = -0.1, 2.62           # bed
BED_Z0, BED_Z1 = 0.62, 1.16
HW = 0.95
STEEL = 'metal.steel'


def bed_side(name, x):
    """Bed side wall: profile in (y, z) with the rear wheel-arch notch, extruded along X."""
    pts = [(YB0, BED_Z0 - 0.12), (AXLE_R - ARCH - 0.02, BED_Z0 - 0.12)]
    for k in range(9):
        a = math.radians(180 - k * 22.5)
        pts.append((AXLE_R + (ARCH + 0.02) * math.cos(a), R_WHEEL + (ARCH + 0.02) * math.sin(a)))
    pts += [(AXLE_R + ARCH + 0.02, BED_Z0 - 0.12), (YB1, BED_Z0 - 0.12), (YB1, BED_Z1), (YB0, BED_Z1)]
    o = mesh.prism(name, pts, 0.07, (x, 0, 0), 'M_CarPaint', PAINT, axis='X')
    return mesh.finalize(o, bevel=0.015, sharp_deg=40)


def build(ctx):
    keys = [
        (Y0, dict(zb=0.50, hwb=0.86, hw=0.92, zw=0.68, zs=1.00, hws=0.91, hwc=0.86, zt=1.04, hwt=0.76, rt=0.05,
                  crown=0.01, rb=0.07)),
        (-2.5, dict(zb=SILL, hwb=0.90, hw=0.96, zw=0.70, zs=1.10, hws=0.95, hwc=0.90, zt=1.14, hwt=0.82, rt=0.06)),
        (-1.25, dict(zs=1.14, hwc=0.88, zt=1.18, hwt=0.82)),                       # windscreen base
        (-0.72, dict(zs=1.16, hwc=0.86, zt=1.90, hwt=0.77, rt=0.09, crown=0.02)),  # windscreen top
        (YC, dict(zs=1.16, zt=1.90, hwc=0.86, hwt=0.77, rt=0.08)),
    ]
    ys = [Y0, -2.5, -2.3, -1.25, -0.98, -0.72, -0.45, YC]
    body = B.Loft('cab_body', keys, ys, color=PAINT, end_inset=((0.03, 0.05), (0.02, 0.02)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH)], arch_segs=14)
    P = [body.obj]
    P.append(body.patch('ws', (-1.2, -0.78), (7.2, S(7.2)), ny=2, ns=4, **G))
    P.append(B.box('cab_glass_r', (1.1, 0.03, 0.36), (0, YC + 0.03, 1.62), mat='M_Glass', color='glass.dark'))
    for sd, side in (('L', 1), ('R', -1)):
        P.append(body.patch(f'win_{sd}', ((-1.12, -0.8), -0.32), side_s(side, 5.25, 6.8), ny=1, ns=2, **G))
        P.append(body.seam(f'seam_{sd}', -0.25, 1.6, 5.15, side))
        P.append(body.seam(f'seam_f{sd}', -1.3, 1.6, 4.9, side))
        p = body.pt(-0.42, 4.2 if side > 0 else S(4.2))
        P.append(B.box(f'handle_{sd}', (0.03, 0.15, 0.035), (p.x, -0.42, p.z), color='rubber'))
        P.append(B.arch_lip(f'lip_f{sd}', AXLE_F, R_WHEEL, ARCH + 0.02, side * 0.95, r=0.045, r2=0.06, segs=3))
        P.append(B.arch_lip(f'lip_r{sd}', AXLE_R, R_WHEEL, ARCH + 0.04, side * (HW + 0.02), r=0.045, r2=0.06, segs=3))
        P.append(bed_side(f'bed_{sd}', side * (HW - 0.035)))
        P.append(B.box(f'rail_cap_{sd}', (0.1, YB1 - YB0, 0.03), (side * (HW - 0.035), (YB0 + YB1) / 2, BED_Z1 + 0.015),
                       color='rubber'))
        P.append(B.box(f'flap_{sd}', (0.24, 0.02, 0.28), (side * TRACK, AXLE_R + 0.52, 0.32), color='rubber'))
        P.append(B.box(f'step_{sd}', (0.12, 0.9, 0.05), (side * 0.95, -0.75, 0.4), color='rubber'))
    C.mirrors(P, -1.08, 1.26, 1.0, color='rubber')
    # bed: front wall, tailgate, floor, chassis filler, toolbox
    P.append(B.box('bed_front', (2 * HW, 0.07, BED_Z1 - BED_Z0 + 0.12), (0, YB0 + 0.035, (BED_Z0 + BED_Z1) / 2 - 0.06),
                   mat='M_CarPaint', color=PAINT, bevel=0.015))
    P.append(B.box('tailgate', (2 * HW, 0.07, BED_Z1 - BED_Z0 + 0.12), (0, YB1 - 0.035, (BED_Z0 + BED_Z1) / 2 - 0.06),
                   mat='M_CarPaint', color=PAINT, bevel=0.015))
    P.append(B.box('gate_handle', (0.24, 0.03, 0.05), (0, YB1 + 0.004, BED_Z1 - 0.12), color='rubber'))
    P.append(B.box('bed_floor', (2 * HW - 0.12, YB1 - YB0 - 0.12, 0.04), (0, (YB0 + YB1) / 2, BED_Z0), color='ink'))
    P.append(B.box('chassis', (1.3, YB1 - YB0, 0.25), (0, (YB0 + YB1) / 2, 0.52), color='ink'))
    P.append(B.box('toolbox', (2 * HW + 0.04, 0.5, 0.24), (0, YB0 + 0.32, BED_Z1 + 0.1), mat='M_Metal',
                   color='metal.chrome', bevel=0.02))
    P.append(B.box('toolbox_lid', (2 * HW - 0.1, 0.02, 0.02), (0, YB0 + 0.06, BED_Z1 + 0.2), color='ink'))
    # ladder rack + ladder
    RZ = 2.02
    for i, y in enumerate((YB0 + 0.62, YB1 - 0.12)):
        for sx in (1, -1):
            P.append(B.box(f'upright{i}{sx}', (0.06, 0.06, RZ - BED_Z1), (sx * (HW - 0.03), y, (RZ + BED_Z1) / 2),
                           color=STEEL))
        P.append(B.box(f'cross{i}', (2 * HW, 0.07, 0.07), (0, y, RZ), color=STEEL))
    P.append(B.box('cross_front', (2 * HW, 0.07, 0.07), (0, -0.62, RZ), color=STEEL))
    for sx in (1, -1):
        P.append(B.box(f'side_rail{sx}', (0.06, YB1 - 0.12 + 0.62, 0.06), (sx * (HW - 0.03), (YB1 - 0.12 - 0.62) / 2, RZ),
                       color=STEEL))
        P.append(B.box(f'brace{sx}', (0.05, 0.05, 0.9), (sx * (HW - 0.03), -0.36, RZ - 0.32), color=STEEL,
                       rot=(-40, 0, 0)))
    LX, L0, L1 = 0.3, -0.85, 3.05
    for sx in (1, -1):
        P.append(B.box(f'ladder_rail{sx}', (0.04, L1 - L0, 0.08), (LX + sx * 0.2, (L0 + L1) / 2, RZ + 0.075),
                       color='metal.aluminium'))
    for i in range(7):
        P.append(B.box(f'rung{i}', (0.4, 0.035, 0.03), (LX, L0 + 0.2 + i * 0.6, RZ + 0.075), color='metal.aluminium'))
    P.append(B.box('flag', (0.02, 0.28, 0.24), (LX, L1 + 0.12, RZ - 0.05), color='hazard.red'))
    # face, beacon, lamps, bumpers
    C.lamps(P, front=(0.64, Y0 - 0.03, 0.9, 0.26, 0.16), rear=(0.88, YB1 + 0.02, 0.92, 0.1, 0.3))
    P.append(B.box('grille', (0.92, 0.05, 0.3), (0, Y0 - 0.025, 0.88), color='ink', bevel=0.02))
    P.append(B.box('grille_bar', (0.9, 0.04, 0.05), (0, Y0 - 0.045, 0.9), color='metal.aluminium'))
    P.append(B.box('bumper_f', (1.86, 0.14, 0.22), (0, Y0 - 0.03, 0.56), color='rubber', bevel=0.03))
    P += kv.plate('plate_f', (0, Y0 - 0.105, 0.56), facing=-1)
    P.append(B.box('bumper_r', (1.86, 0.14, 0.18), (0, YB1 + 0.07, 0.5), color='rubber', bevel=0.03))
    P += kv.plate('plate_r', (0, YB1 + 0.145, 0.5), facing=1)
    P.append(B.box('beacon_base', (0.22, 0.12, 0.04), (0, -0.9, 1.93), color='rubber'))
    bc = mesh.cyl('beacon', 0.07, 0.11, (0, -0.9, 2.0), 'M_Base', 'hazard.orange', segs=8)
    P.append(mesh.finalize(bc, bevel=0.01))
    C.finish(P, collider=((0, 0, 1.0), (HW, 2.7, 1.0)))
    C.wheels(R_WHEEL, W_WHEEL, (AXLE_F, AXLE_R), TRACK, segs=12, rim_ratio=0.58, rim_color='metal.steel')
