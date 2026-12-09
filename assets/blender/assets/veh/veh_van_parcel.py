"""veh_van_parcel — the parcel delivery step-van.

Tall cargo box with softly rounded roof edges, a flat nose with a short
sloping hood, an upright windscreen under a brow with amber clearance
lamps, round headlights, a roll-up rear door with slats, and a blank
swoosh/arrow stripe (paint.van_stripe) down both sides — no real logos.
The amber roof `beacon` is its own node (M_Emit, pivot at its centre).
Paint A = body (M_CarPaint).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
from _a4_body import S  # noqa: E402

PAINT = 'paint.van'
STRIPE = 'paint.van_stripe'
R_WHEEL, W_WHEEL = 0.385, 0.24
AXLE_F, AXLE_R = -1.70, 1.25
TRACK = 0.80
ARCH = 0.465
SILL = 0.34
Y0, Y1 = -2.46, 2.46
END = 0.03
YF, YR = Y0 - END, Y1 + END
HW = 0.95


def side_s(side, a, b):
    return (a, b) if side > 0 else (S(b), S(a))


def build(ctx):
    keys = [
        (Y0, dict(zb=0.37, hwb=0.88, hw=0.915, zw=0.55, zs=0.95, hws=0.905, hwc=0.89, zt=1.02, hwt=0.74, rt=0.08,
                  crown=0.01, rb=0.06)),
        (-2.36, dict(zb=SILL, hwb=0.925, hw=HW, zw=0.56, zs=1.06, hws=HW, hwc=0.945, zt=1.14, hwt=0.80, rt=0.09)),
        (-2.24, dict(zs=1.13, zt=1.23, hwt=0.82)),                                   # windscreen base
        (-2.07, dict(zs=1.17, hwc=0.945, zt=2.17, hwt=0.84, rt=0.14, crown=0.02)),     # windscreen top
        (-1.92, dict(zs=1.20, hwc=HW, zt=2.36, hwt=0.84, rt=0.13)),                   # brow
        (-1.60, dict(zt=2.40, hwt=0.85)),
        (2.36, dict(zt=2.40, hwt=0.85)),
        (Y1, dict(zb=0.40, hwb=0.90, hw=0.935, hws=0.935, hwc=0.935, zt=2.36, hwt=0.82, rt=0.11)),
    ]
    ys = [Y0, -2.36, -2.24, -2.07, -1.92, -1.60, -0.95, -0.25, 0.45, 1.85, 2.36, Y1]
    body = B.Loft('van_body', keys, ys, color=PAINT, end_inset=((END, 0.04), (END, 0.04)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH), (AXLE_R, R_WHEEL, ARCH)], arch_segs=18)
    parts = [body.obj]
    G = dict(mat='M_Glass', color='glass.dark')

    # --- cab glass + doors
    parts.append(body.patch('ws', (-2.22, -2.10), (7.15, S(7.15)), ny=2, ns=4, **G))
    for sd, side in (('L', 1), ('R', -1)):
        parts.append(body.patch(f'win_{sd}', ((-2.00, -1.97), -1.50), side_s(side, 5.12, 5.78), ny=1, ns=2, **G))
        parts.append(body.seam(f'seam_d{sd}', -1.40, 1.0, 5.85, side))
        parts.append(body.seam(f'seam_c{sd}', -1.20, 1.0, 5.85, side))       # cab / cargo box joint
        p = body.pt(-1.52, 5.0 if side > 0 else S(5.0))
        parts.append(B.box(f'handle_{sd}', (0.03, 0.14, 0.035), (p.x, -1.52, p.z), color='metal.aluminium'))
        # rub rail along the cargo box, arch lips
        x = side * (HW - 0.005)
        parts.append(B.arch_lip(f'lip_f{sd}', AXLE_F, R_WHEEL, ARCH + 0.015, x, color='ink'))
        parts.append(B.arch_lip(f'lip_r{sd}', AXLE_R, R_WHEEL, ARCH + 0.015, x, color='ink'))
        # the blank swoosh + arrow livery
        parts.append(B.decal(f'stripe_{sd}', livery(), 'x', side * (HW + 0.004), facing=side, color=STRIPE))
        # west-coast mirrors on arms
        parts.append(kv.tube(f'mirror_arm_{sd}', [(side * 0.90, -2.12, 1.50), (side * 1.03, -2.20, 1.55),
                                                    (side * 1.03, -2.20, 1.95), (side * 0.90, -2.12, 2.00)],
                             0.012, color='metal.steel', segs=4, bevel=0.0))
        parts.append(B.box(f'mirror_{sd}', (0.07, 0.05, 0.30), (side * 1.045, -2.21, 1.75), color='ink', bevel=0.015))
        parts.append(B.box(f'mirror_glass_{sd}', (0.055, 0.02, 0.26), (side * 1.045, -2.185, 1.75), mat='M_Glass',
                           color='glass.day'))

    # --- flat nose: black grille with bars, round headlights, amber indicators, steel bumper
    parts.append(B.box('grille', (0.84, 0.05, 0.26), (0, YF + 0.008, 0.74), color='ink', bevel=0.02))
    for i, z in enumerate((0.67, 0.74, 0.81)):
        parts.append(B.box(f'grille_bar{i}', (0.80, 0.03, 0.025), (0, YF - 0.01, z), color='metal.chrome'))
    for sd, sx in (('L', 1), ('R', -1)):
        parts += kv.light(f'head_{sd}', (0.20, 0.20), (sx * 0.66, YF + 0.0, 0.76), facing=-1, shape='round',
                          color='emit.headlight', bezel='metal.chrome')
        gb.anchor(f'headlight_{sd}', (sx * 0.66, YF - 0.04, 0.76))
        parts.append(B.box(f'ind_{sd}', (0.14, 0.03, 0.06), (sx * 0.66, YF - 0.005, 0.59), mat='M_Emit',
                           color='hazard.orange'))
        parts.append(B.box(f'clear_{sd}', (0.10, 0.03, 0.04), (sx * 0.55, -1.94, 2.33), mat='M_Emit', color='hazard.orange'))
    parts.append(B.box('clear_C', (0.10, 0.03, 0.04), (0, -1.945, 2.34), mat='M_Emit', color='hazard.orange'))
    parts.append(B.box('bumper_f', (1.84, 0.12, 0.20), (0, YF - 0.02, 0.44), color='metal.steel', bevel=0.03))
    parts += kv.plate('plate_f', (0, YF - 0.085, 0.44), facing=-1)

    # --- rear: roll-up door with slats, frame, tail lamps, bumper step
    door_w, z0, z1 = 1.42, 0.60, 2.22
    parts.append(B.box('door', (door_w, 0.03, z1 - z0), (0, YR + 0.004, (z0 + z1) / 2), color='metal.aluminium'))
    for i in range(7):
        z = z0 + (z1 - z0) * (i + 1) / 8
        parts.append(B.box(f'slat{i}', (door_w - 0.04, 0.02, 0.018), (0, YR + 0.02, z), color='metal.steel'))
    for sx in (1, -1):
        parts.append(B.box(f'jamb_{sx}', (0.06, 0.05, z1 - z0 + 0.06), (sx * (door_w / 2 + 0.03), YR + 0.01, (z0 + z1) / 2),
                           color='ink'))
    parts.append(B.box('header', (door_w + 0.12, 0.05, 0.08), (0, YR + 0.01, z1 + 0.04), color='ink'))
    parts.append(B.box('door_handle', (0.30, 0.04, 0.04), (0, YR + 0.03, z0 + 0.10), color='metal.chrome'))
    for sd, sx in (('L', 1), ('R', -1)):
        parts.append(B.box(f'tail_{sd}', (0.12, 0.05, 0.30), (sx * 0.84, YR - 0.005, 0.86), mat='M_Emit',
                           color='emit.taillight', bevel=0.012))
        parts.append(B.box(f'turn_{sd}', (0.12, 0.05, 0.12), (sx * 0.84, YR - 0.005, 0.62), mat='M_Emit',
                           color='hazard.orange', bevel=0.012))
        parts.append(B.box(f'tailbz_{sd}', (0.15, 0.04, 0.47), (sx * 0.84, YR - 0.012, 0.77), color='ink'))
        parts.append(B.box(f'clear_r{sd}', (0.10, 0.03, 0.04), (sx * 0.70, YR + 0.0, 2.32), mat='M_Emit',
                           color='emit.taillight'))
        gb.anchor(f'taillight_{sd}', (sx * 0.84, YR + 0.03, 0.86))
    parts.append(B.box('bumper_r', (1.86, 0.16, 0.16), (0, YR + 0.04, 0.42), color='rubber', bevel=0.03))
    parts.append(B.box('step_r', (0.90, 0.16, 0.03), (0, YR + 0.06, 0.515), color='metal.steel'))
    parts += kv.plate('plate_r', (0, YR + 0.13, 0.40), facing=1)

    # --- roof: beacon base, vent
    parts.append(B.box('beacon_base', (0.26, 0.26, 0.05), (0, -1.45, 2.42), color='ink', bevel=0.015))
    parts.append(B.box('vent', (0.50, 0.42, 0.07), (0, 0.80, 2.43), color='metal.aluminium'))
    parts.append(B.box('ws_divider', (0.05, 0.05, 0.95), (0, -2.15, 1.70), mat='M_CarPaint', color=PAINT, rot=(-10, 0, 0)))

    gb.ao.bake(parts, rays=32, dist=0.6, strength=0.55)
    kv.join(parts, 'lod0')

    beacon = mesh.cyl('beacon', 0.095, 0.15, (0, -1.45, 2.52), mat='M_Emit', color='hazard.orange', segs=10,
                      radius_top=0.07)
    mesh.finalize(beacon, bevel=0.012)

    for name, y, sx in (('wheel_FL', AXLE_F, 1), ('wheel_FR', AXLE_F, -1), ('wheel_RL', AXLE_R, 1), ('wheel_RR', AXLE_R, -1)):
        B.wheel(name, R_WHEEL, W_WHEEL, (sx * TRACK, y, R_WHEEL), sx, segs=14, rim_ratio=0.60, rim_color='metal.chrome',
                slot_color='metal.steel')

    gb.collider(0, (0, 0, 1.22), (HW, 2.50, 1.20))


def livery():
    """Blank swoosh + arrow (side view, y forward = -): a band with an
    arrowhead pointing to the front and a thinner swoosh curving up under it."""
    polys = [
        [(2.30, 1.22), (2.30, 1.42), (-0.85, 1.42), (-0.85, 1.22)],            # band
        [(-0.85, 1.06), (-0.85, 1.58), (-1.30, 1.32)],                        # arrowhead
    ]
    n = 5
    pts = []
    for k in range(n + 1):
        t = k / n
        y = 2.30 - (2.30 + 0.75) * t
        z = 0.96 + 0.20 * t * t
        pts.append((y, z))
    for (ya, za), (yb, zb) in zip(pts, pts[1:]):
        th_a = 0.10 * (1 - 0.7 * (2.30 - ya) / 3.05)
        th_b = 0.10 * (1 - 0.7 * (2.30 - yb) / 3.05)
        polys.append([(ya, za), (ya, za + th_a), (yb, zb + th_b), (yb, zb)])
    return polys
