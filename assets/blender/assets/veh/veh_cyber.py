"""veh_cyber — the angular stainless pickup.

Flat folded planes only: a sheer wedge whose hood and windscreen are one
plane rising to a single roof apex, then one long straight "sail" down to
the tail; vertical slab flanks with angular trapezoid wheel arches and
black arch cladding; a full-width light bar across the front and the rear.
Unmistakable and slightly ridiculous. Lofted from linearly interpolated
sections (so every face is planar) with sharp, bevelled folds.
Paint A = body (M_CarPaint, default paint.cyber = brushed stainless).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
from _a4_body import S  # noqa: E402

PAINT = 'paint.cyber'
R_WHEEL, W_WHEEL = 0.41, 0.27
AXLE_F, AXLE_R = -1.62, 1.55
TRACK = 0.79
SILL = 0.44
Y0, Y1 = -2.48, 2.48
END = 0.012
YF, YR = Y0 - END, Y1 + END
HW = 0.95


def arch_poly(yc):
    """Trapezoid arch (side view) around the axle."""
    return [(yc - 0.57, -0.3), (yc + 0.57, -0.3), (yc + 0.57, 0.50), (yc + 0.35, 0.92), (yc - 0.35, 0.92),
            (yc - 0.57, 0.50)]


def side_s(side, a, b):
    return (a, b) if side > 0 else (S(b), S(a))


def build(ctx):
    sharp = dict(rt=0.03, rb=0.02, crown=0.0)
    keys = [
        (Y0, dict(zb=0.53, hwb=0.925, hw=0.94, zw=0.58, zs=0.99, hws=0.94, hwc=0.935, zt=1.035, hwt=0.88, **sharp)),
        (-2.30, dict(zb=SILL, hwb=0.94, hw=HW, zw=0.50, zs=1.00, hws=HW, hwc=0.945, zt=1.10, hwt=0.86)),
        (-0.30, dict(zs=1.07, hwc=0.93, zt=1.70, hwt=0.58)),                              # roof apex
        (2.30, dict(zs=1.10, hwc=0.94, zt=1.175, hwt=0.87)),
        (Y1, dict(zb=0.56, hwb=0.935, hw=0.945, hws=0.945, hwc=0.935, zs=1.10, zt=1.15, hwt=0.87)),
    ]
    ys = [Y0, -2.30, -1.62, -0.95, -0.30, 0.45, 1.20, 1.90, 2.30, Y1]
    body = B.Loft('cyber_body', keys, ys, color=PAINT, end_inset=((END, 0.012), (END, 0.012)), bevel=0.0, arches=[arch_poly(AXLE_F), arch_poly(AXLE_R)])
    parts = [body.obj]
    G = dict(mat='M_Glass', color='glass.dark')

    # --- glass: the windscreen is just the upper half of the hood plane; trapezoid side glass
    parts.append(body.patch('ws', (-1.62, -0.42), (7.05, S(7.05)), ny=1, ns=2, **G))
    parts.append(body.patch('rear_win', (-0.16, 0.30), (7.2, S(7.2)), ny=1, ns=2, **G))
    for sd, side in (('L', 1), ('R', -1)):
        parts.append(body.patch(f'win_{sd}', ((-1.12, -0.56), (0.62, -0.02)), side_s(side, 5.12, 5.86), ny=1, ns=1, **G))
        parts.append(body.seam(f'seam_b{sd}', -0.36, 1.3, 5.2, side))
        parts.append(body.seam(f'seam_r{sd}', 0.62, 1.3, 5.2, side))
        parts.append(body.seam(f'seam_f{sd}', -1.12, 2.0, 5.2, side))
        # black angular arch cladding along the arch top
        x = side * (HW + 0.012)
        for tag, yc in (('f', AXLE_F), ('r', AXLE_R)):
            p = arch_poly(yc)
            pts = [(x, p[0][0] - 0.0, 0.46), (x, p[5][0], p[5][1]), (x, p[4][0], p[4][1]), (x, p[3][0], p[3][1]),
                   (x, p[2][0], p[2][1]), (x, p[1][0], 0.46)]
            pts = [(x, y + (0.035 if y < yc else -0.035) * 0, z) for x, y, z in pts]
            parts.append(kv.tube(f'clad_{tag}{sd}', pts, 0.022, color='rubber', segs=4, radius2=0.06, side=(1, 0, 0),
                                 bevel=0.0))
        # lower black rocker
        parts.append(body.patch(f'rocker_{sd}', (AXLE_F + 0.60, AXLE_R - 0.60), side_s(side, 1.0, 2.2), mat='M_Base',
                                color='rubber', ny=1, ns=1, proud=0.008, thick=0.03))
        parts.append(B.box(f'mirror_{sd}', (0.12, 0.10, 0.07), (side * 0.99, -1.18, 1.17), mat='M_CarPaint',
                           color=PAINT))
        parts.append(B.box(f'mirror_glass_{sd}', (0.09, 0.02, 0.05), (side * 1.00, -1.13, 1.17), mat='M_Glass',
                           color='glass.day'))

    # --- front: one full-width light bar on the wedge tip, black lower fascia
    parts.append(B.box('lightbar_f', (1.82, 0.035, 0.045), (0, YF - 0.004, 1.0), mat='M_Emit', color='emit.headlight'))
    parts.append(B.box('lightbar_f_bz', (1.86, 0.03, 0.065), (0, YF + 0.004, 1.0), color='ink'))
    parts.append(B.box('fascia_f', (1.70, 0.05, 0.20), (0, YF + 0.01, 0.64), color='rubber', bevel=0.012))
    parts.append(B.box('intake_f', (0.90, 0.03, 0.05), (0, YF - 0.02, 0.64), color='ink'))
    parts += kv.plate('plate_f', (0, YF - 0.025, 0.80), facing=-1)
    for sd, sx in (('L', 1), ('R', -1)):
        gb.anchor(f'headlight_{sd}', (sx * 0.82, YF - 0.03, 1.005))
        gb.anchor(f'taillight_{sd}', (sx * 0.82, YR + 0.03, 1.10))

    # --- rear: red light bar across the tailgate top, tailgate seam, black bumper, plate
    parts.append(B.box('lightbar_r', (1.82, 0.035, 0.06), (0, YR + 0.004, 1.09), mat='M_Emit', color='emit.taillight'))
    parts.append(B.box('lightbar_r_bz', (1.86, 0.03, 0.08), (0, YR - 0.004, 1.09), color='ink'))
    parts.append(B.box('gate_seam', (1.80, 0.02, 0.012), (0, YR + 0.002, 0.66), color='ink'))
    parts.append(B.box('bumper_r', (1.76, 0.06, 0.16), (0, YR + 0.01, 0.62), color='rubber', bevel=0.012))
    parts += kv.plate('plate_r', (0, YR + 0.02, 0.84), facing=1)

    gb.ao.bake(parts, rays=32, dist=0.6, strength=0.55)
    kv.join(parts, 'lod0')

    for name, y, sx in (('wheel_FL', AXLE_F, 1), ('wheel_FR', AXLE_F, -1), ('wheel_RL', AXLE_R, 1), ('wheel_RR', AXLE_R, -1)):
        B.wheel(name, R_WHEEL, W_WHEEL, (sx * TRACK, y, R_WHEEL), sx, segs=14, rim_ratio=0.66, rim_mat='M_Base',
                rim_color='metal.steel', slot_color='ink', dish=0.7)

    gb.collider(0, (0, 0, 0.85), (HW, 2.49, 0.85))
