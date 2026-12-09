"""veh_prius — the silent, smug hybrid hatchback.

One-box teardrop: a low sloping nose, a long raked windscreen running into a
roof that peaks just behind the front doors and falls away to a Kamm tail
with split rear glass (sloped upper hatch glass, a spoiler lip, then a
vertical glass strip) and tall wrap-around tail lamps. Lofted body (see
_a4_body) so the sections are round; black arch mouldings and sill cladding
make the arches read. Paint A = body (M_CarPaint).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
from _a4_body import S  # noqa: E402

PAINT = 'paint.prius'
R_WHEEL, W_WHEEL = 0.33, 0.20
AXLE_F, AXLE_R = -1.28, 1.30
TRACK = 0.665
ARCH = 0.39
SILL = 0.20
Y0, Y1 = -1.96, 1.98            # first / last full station
END = 0.025                     # end-cap rounding step
YF, YR = Y0 - END, Y1 + END     # the flat front / rear faces


def side_s(side, a, b):
    return (a, b) if side > 0 else (S(b), S(a))


def build(ctx):
    keys = [
        (Y0, dict(zb=0.24, hwb=0.66, hw=0.71, zw=0.40, zs=0.60, hws=0.68, hwc=0.62, zt=0.645, hwt=0.50, rt=0.06,
                  crown=0.01, rb=0.05)),
        (-1.86, dict(zb=SILL, hwb=0.70, hw=0.765, zw=0.42, zs=0.67, hws=0.745, hwc=0.70, zt=0.715, hwt=0.58, rt=0.08)),
        (-1.55, dict(hwb=0.72, hw=0.775, zs=0.735, hws=0.755, hwc=0.72, zt=0.79, hwt=0.62, rt=0.09, crown=0.03)),
        (-1.00, dict(hw=0.775, zw=0.45, zs=0.80, hws=0.755, hwc=0.725, zt=0.865, hwt=0.62, rt=0.08, crown=0.03)),
        (-0.86, dict(zs=0.82, hwc=0.70, zt=0.90, hwt=0.60, rt=0.08)),                 # windscreen base
        (-0.10, dict(zs=0.86, hwc=0.685, zt=1.31, hwt=0.56, rt=0.11, crown=0.03)),    # windscreen top
        (0.15, dict(zs=0.875, zt=1.355, hwt=0.565)),                                  # roof peak
        (0.90, dict(zs=0.90, zt=1.285, hwt=0.56, hwc=0.69)),
        (1.30, dict(zs=0.92, zt=1.18, hwt=0.55, hwc=0.685, hws=0.75)),                # hatch glass top
        (1.76, dict(zs=0.95, zt=1.045, hwt=0.53, hwc=0.66, hws=0.73, hw=0.765, rt=0.06)),
        (Y1, dict(zb=0.26, hwb=0.68, hw=0.745, zw=0.48, zs=0.93, hws=0.715, hwc=0.64, zt=1.0, hwt=0.52, rt=0.06,
                  rb=0.05)),
    ]
    ys = [Y0, -1.86, -1.70, -1.55, -1.00, -0.86, -0.50, -0.10, 0.15, 0.55, 0.90, 1.30, 1.55, 1.76, Y1]
    body = B.Loft('car_body', keys, ys, color=PAINT, end_inset=((END, 0.035), (END, 0.035)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH), (AXLE_R, R_WHEEL, ARCH)], arch_segs=18)
    parts = [body.obj]
    G = dict(mat='M_Glass', color='glass.dark')

    # --- greenhouse: long raked windscreen, three side windows a side, sloped hatch glass
    parts.append(body.patch('ws', (-0.80, -0.16), (7.2, S(7.2)), ny=3, ns=4, **G))
    parts.append(body.patch('rear_hatch', (1.33, 1.70), (7.0, S(7.0)), ny=2, ns=4, **G))
    for sd, side in (('L', 1), ('R', -1)):
        parts.append(body.patch(f'win_f{sd}', ((-0.64, -0.22), 0.07), side_s(side, 5.25, 6.75), ny=2, ns=2, **G))
        parts.append(body.patch(f'win_r{sd}', (0.17, (1.05, 0.90)), side_s(side, 5.25, 6.75), ny=2, ns=2, **G))
        parts.append(body.patch(f'win_q{sd}', ((1.14, 1.00), (1.62, 1.32)), side_s(side, 5.3, 6.6), ny=2, ns=2, **G))
        # black sill cladding, door seams, handles, arch mouldings, mirrors
        parts.append(body.patch(f'clad_{sd}', (AXLE_F + ARCH + 0.02, AXLE_R - ARCH - 0.02), side_s(side, 0.0, 1.5),
                                mat='M_Base', color='rubber', ny=1, ns=2, proud=0.006, thick=0.03))
        for y in (0.12, 0.98):
            parts.append(body.seam(f'seam_{sd}{y}', y, 1.6, 5.1, side))
        parts.append(body.seam(f'seam_{sd}f', -0.72, 2.2, 5.1, side))
        for y in (-0.20, 0.66):
            p = body.pt(y, 3.6 if side > 0 else S(3.6))
            parts.append(B.box(f'handle_{sd}{y}', (0.03, 0.15, 0.03), (p.x, y, p.z), color='metal.aluminium'))
        x = side * 0.765
        parts.append(B.arch_lip(f'lip_f{sd}', AXLE_F, R_WHEEL, ARCH + 0.015, x))
        parts.append(B.arch_lip(f'lip_r{sd}', AXLE_R, R_WHEEL, ARCH + 0.015, x))
        parts.append(B.box(f'mirror_{sd}', (0.15, 0.08, 0.09), (side * 0.80, -0.66, 0.95), mat='M_CarPaint', color=PAINT,
                           bevel=0.025))
        parts.append(B.box(f'mirror_stalk_{sd}', (0.10, 0.04, 0.03), (side * 0.72, -0.66, 0.93), mat='M_CarPaint',
                           color=PAINT))
        parts.append(B.box(f'mirror_glass_{sd}', (0.11, 0.02, 0.06), (side * 0.80, -0.62, 0.95), mat='M_Glass',
                           color='glass.day'))

    # --- face: swept headlights on the nose corners, slim upper slot, big black lower mouth
    for sd, sx in (('L', 1), ('R', -1)):
        # swept headlights: a lens on the nose face wrapping back along the fender corner
        parts.append(B.box(f'head_{sd}', (0.30, 0.04, 0.08), (sx * 0.47, YF + 0.004, 0.565), mat='M_Emit',
                           color='emit.headlight', bevel=0.012, rot=(0, -sx * 9, 0)))
        parts.append(B.box(f'headbz_{sd}', (0.34, 0.03, 0.105), (sx * 0.47, YF + 0.008, 0.565), color='ink',
                           rot=(0, -sx * 9, 0)))
        gb.anchor(f'headlight_{sd}', (sx * 0.58, YF - 0.01, 0.62))
        parts.append(B.box(f'fog_{sd}', (0.12, 0.03, 0.045), (sx * 0.50, YF - 0.008, 0.34), mat='M_Emit',
                           color='emit.headlight'))
        # tall tail lamps up the rear corners, wrapping onto the sides
        parts.append(B.box(f'tail_{sd}', (0.12, 0.05, 0.36), (sx * 0.60, YR - 0.01, 0.73), mat='M_Emit',
                           color='emit.taillight', bevel=0.012))
        parts.append(B.box(f'tailbz_{sd}', (0.15, 0.04, 0.39), (sx * 0.60, YR - 0.016, 0.73), color='ink'))
        gb.anchor(f'taillight_{sd}', (sx * 0.60, YR + 0.02, 0.73))
    parts.append(B.box('mouth', (0.92, 0.05, 0.17), (0, YF + 0.005, 0.37), color='ink', bevel=0.03))
    parts.append(B.box('mouth_bar', (0.86, 0.03, 0.02), (0, YF - 0.012, 0.395), color='metal.steel'))
    parts.append(B.box('slot', (0.54, 0.04, 0.04), (0, YF + 0.008, 0.55), color='ink'))
    parts.append(B.box('badge_f', (0.08, 0.03, 0.06), (0, YF - 0.012, 0.55), color='metal.chrome'))
    parts += kv.plate('plate_f', (0, YF - 0.022, 0.36), facing=-1)

    # --- tail: vertical glass strip, spoiler lip at the glass split, black bumper insert
    parts.append(B.box('rear_glass_v', (0.92, 0.03, 0.13), (0, YR, 0.865), mat='M_Glass', color='glass.dark'))
    parts.append(B.box('spoiler', (1.08, 0.10, 0.035), (0, 1.80, 1.075), color='rubber', bevel=0.012))
    parts.append(B.box('rear_insert', (1.24, 0.05, 0.11), (0, YR + 0.002, 0.36), color='rubber'))
    parts.append(B.box('reflector_L', (0.10, 0.02, 0.03), (0.52, YR + 0.026, 0.36), mat='M_Emit', color='emit.taillight'))
    parts.append(B.box('reflector_R', (0.10, 0.02, 0.03), (-0.52, YR + 0.026, 0.36), mat='M_Emit', color='emit.taillight'))
    parts += kv.plate('plate_r', (0, YR + 0.008, 0.56), facing=1)
    parts.append(B.box('badge_r', (0.10, 0.03, 0.045), (0, YR + 0.006, 0.69), color='metal.chrome'))
    parts.append(B.box('badge_hy', (0.12, 0.03, 0.03), (0.40, YR + 0.006, 0.60), color='emit.led_blue'))

    gb.ao.bake(parts, rays=32, dist=0.6, strength=0.55)
    kv.join(parts, 'lod0')

    for name, y, sx in (('wheel_FL', AXLE_F, 1), ('wheel_FR', AXLE_F, -1), ('wheel_RL', AXLE_R, 1), ('wheel_RR', AXLE_R, -1)):
        B.wheel(name, R_WHEEL, W_WHEEL, (sx * TRACK, y, R_WHEEL), sx, segs=14, rim_ratio=0.66)

    gb.collider(0, (0, 0, 0.67), (0.775, 1.99, 0.66))
