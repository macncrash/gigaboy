"""veh_minivan — the tall soccer-mom box.

Short sloping nose, a steep windscreen running into a long flat roof with
roof rails, a near-vertical rear hatch with a big glass and the obligatory
stick-figure-family decal (ink quads), a sliding side door (seams + the
track groove under the rear quarter glass) and tall tail lamps up the D
pillars. Lofted body from _a4_body. Paint A = body (M_CarPaint).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
from _a4_body import S  # noqa: E402

PAINT = 'paint.minivan'
R_WHEEL, W_WHEEL = 0.345, 0.215
AXLE_F, AXLE_R = -1.48, 1.40
TRACK = 0.74
ARCH = 0.42
SILL = 0.22
Y0, Y1 = -2.25, 2.25
END = 0.03
YF, YR = Y0 - END, Y1 + END


def side_s(side, a, b):
    return (a, b) if side > 0 else (S(b), S(a))


def build(ctx):
    keys = [
        (Y0, dict(zb=0.27, hwb=0.77, hw=0.83, zw=0.45, zs=0.72, hws=0.81, hwc=0.76, zt=0.78, hwt=0.62, rt=0.07,
                  crown=0.01, rb=0.06)),
        (-2.14, dict(zb=SILL, hwb=0.81, hw=0.87, zw=0.47, zs=0.81, hws=0.855, hwc=0.82, zt=0.87, hwt=0.70, rt=0.09)),
        (-1.85, dict(hw=0.875, zs=0.90, hws=0.86, hwc=0.83, zt=0.97, hwt=0.73, crown=0.03)),
        (-1.50, dict(zw=0.50, zs=0.96, hwc=0.82, zt=1.04, hwt=0.72, rt=0.08)),                  # windscreen base
        (-0.55, dict(zs=1.01, hwc=0.80, zt=1.615, hwt=0.71, rt=0.13, crown=0.03)),              # windscreen top
        (0.10, dict(zs=1.02, zt=1.645)),
        (1.90, dict(zs=1.04, zt=1.64, hwc=0.80, hwt=0.71)),
        (2.16, dict(zs=1.04, zt=1.615, hwc=0.79, hwt=0.69, rt=0.12)),
        (Y1, dict(zb=0.30, hwb=0.80, hw=0.855, zw=0.50, zs=1.02, hws=0.835, hwc=0.775, zt=1.565, hwt=0.66, rt=0.10,
                  rb=0.06)),
    ]
    ys = [Y0, -2.14, -1.98, -1.85, -1.50, -1.00, -0.55, 0.10, 0.70, 1.90, 2.16, Y1]
    body = B.Loft('van_body', keys, ys, color=PAINT, end_inset=((END, 0.04), (END, 0.04)), bevel=0.0,
                  arches=[(AXLE_F, R_WHEEL, ARCH), (AXLE_R, R_WHEEL, ARCH)], arch_segs=18)
    parts = [body.obj]
    G = dict(mat='M_Glass', color='glass.dark')

    # --- glass: windscreen, front door, sliding door, long rear quarter
    parts.append(body.patch('ws', (-1.42, -0.62), (7.2, S(7.2)), ny=2, ns=4, **G))
    for sd, side in (('L', 1), ('R', -1)):
        parts.append(body.patch(f'win_f{sd}', ((-1.30, -0.70), -0.30), side_s(side, 5.2, 6.8), ny=2, ns=2, **G))
        parts.append(body.patch(f'win_s{sd}', (-0.17, 0.72), side_s(side, 5.2, 6.8), ny=1, ns=2, **G))
        parts.append(body.patch(f'win_q{sd}', (0.85, (2.02, 1.96)), side_s(side, 5.2, 6.8), ny=2, ns=2, **G))
        # sliding door: front + rear seams, the track groove under the quarter glass, handle
        parts.append(body.seam(f'seam_b{sd}', -0.24, 1.5, 5.15, side))
        parts.append(body.seam(f'seam_s{sd}', 0.79, 1.5, 5.15, side))
        parts.append(body.patch(f'track_{sd}', (0.79, 2.02), side_s(side, 4.72, 4.84), mat='M_Base', color='ink',
                                ny=1, ns=1, proud=0.004, thick=0.02))
        for y in (-0.42, 0.62):
            p = body.pt(y, 3.7 if side > 0 else S(3.7))
            parts.append(B.box(f'handle_{sd}{y}', (0.03, 0.16, 0.035), (p.x, y, p.z), color='metal.aluminium'))
        # lower cladding + arch mouldings
        parts.append(body.patch(f'clad_{sd}', (AXLE_F + ARCH + 0.02, AXLE_R - ARCH - 0.02), side_s(side, 0.0, 1.6),
                                mat='M_Base', color='rubber', ny=1, ns=2, proud=0.006, thick=0.03))
        x = side * 0.865
        parts.append(B.arch_lip(f'lip_f{sd}', AXLE_F, R_WHEEL, ARCH + 0.015, x))
        parts.append(B.arch_lip(f'lip_r{sd}', AXLE_R, R_WHEEL, ARCH + 0.015, x))
        # mirrors
        parts.append(B.box(f'mirror_{sd}', (0.16, 0.08, 0.11), (side * 0.91, -1.18, 1.10), mat='M_Base', color='rubber',
                           bevel=0.025))
        parts.append(B.box(f'mirror_glass_{sd}', (0.12, 0.02, 0.08), (side * 0.91, -1.14, 1.10), mat='M_Glass',
                           color='glass.day'))
        # roof rails on three feet
        x = side * 0.56
        parts.append(kv.tube(f'rail_{sd}', [(x, -0.40, 1.655), (x, -0.30, 1.72), (x, 1.80, 1.72), (x, 1.92, 1.655)],
                             0.022, color='rubber', segs=4, radius2=0.03, side=(1, 0, 0), fillet=0.06,
                             fillet_steps=1, bevel=0.0))
        parts.append(B.box(f'rail_foot_{sd}', (0.05, 0.10, 0.06), (x, 0.75, 1.69), color='rubber'))

    # --- face: wide grille with a chrome bar, big wrap headlights, black lower bumper
    for sd, sx in (('L', 1), ('R', -1)):
        parts.append(B.box(f'head_{sd}', (0.34, 0.05, 0.13), (sx * 0.56, YF + 0.004, 0.64), mat='M_Emit',
                           color='emit.headlight', bevel=0.015, rot=(0, -sx * 6, 0)))
        parts.append(B.box(f'headbz_{sd}', (0.38, 0.03, 0.16), (sx * 0.56, YF + 0.01, 0.64), color='ink',
                           rot=(0, -sx * 6, 0)))
        gb.anchor(f'headlight_{sd}', (sx * 0.56, YF - 0.025, 0.64))
        parts.append(B.box(f'fog_{sd}', (0.10, 0.03, 0.05), (sx * 0.60, YF - 0.008, 0.38), mat='M_Emit',
                           color='emit.headlight'))
        # tall tail lamps up the D pillars + amber turn segment
        parts.append(B.box(f'tail_{sd}', (0.13, 0.05, 0.50), (sx * 0.71, YR - 0.01, 1.00), mat='M_Emit',
                           color='emit.taillight', bevel=0.015))
        parts.append(B.box(f'tailbz_{sd}', (0.16, 0.04, 0.53), (sx * 0.71, YR - 0.016, 1.00), color='ink'))
        gb.anchor(f'taillight_{sd}', (sx * 0.71, YR + 0.03, 1.00))
    parts.append(B.box('grille', (0.66, 0.05, 0.14), (0, YF + 0.006, 0.62), color='ink', bevel=0.02))
    parts.append(B.box('grille_bar', (0.70, 0.04, 0.035), (0, YF - 0.012, 0.64), color='metal.chrome'))
    parts.append(B.box('badge_f', (0.10, 0.03, 0.07), (0, YF - 0.028, 0.64), color='metal.chrome'))
    parts.append(B.box('bumper_f', (1.56, 0.06, 0.16), (0, YF + 0.002, 0.40), color='rubber', bevel=0.03))
    parts.append(B.box('mouth', (0.70, 0.03, 0.07), (0, YF - 0.025, 0.40), color='ink'))
    parts += kv.plate('plate_f', (0, YF - 0.035, 0.50), facing=-1)

    # --- rear hatch: big glass, hatch outline, spoiler + 3rd brake light, bumper, the family
    parts.append(B.box('rear_glass', (1.16, 0.03, 0.38), (0, YR, 1.31), mat='M_Glass', color='glass.dark'))
    parts.append(B.box('spoiler', (1.22, 0.12, 0.05), (0, YR - 0.03, 1.555), mat='M_CarPaint', color=PAINT, bevel=0.02))
    parts.append(B.box('brake3', (0.30, 0.03, 0.03), (0, YR + 0.03, 1.55), mat='M_Emit', color='emit.taillight'))
    for sx in (1, -1):
        parts.append(B.box(f'hatch_seam_{sx}', (0.01, 0.02, 0.98), (sx * 0.625, YR + 0.002, 1.02), color='ink'))
    parts.append(B.box('hatch_seam_b', (1.26, 0.02, 0.01), (0, YR + 0.002, 0.53), color='ink'))
    parts.append(B.box('hatch_handle', (0.22, 0.03, 0.04), (0, YR + 0.006, 1.06), color='metal.chrome'))
    parts += kv.plate('plate_r', (0, YR + 0.004, 0.66), facing=1)
    parts.append(B.box('bumper_r', (1.60, 0.07, 0.16), (0, YR + 0.004, 0.40), color='rubber', bevel=0.03))
    parts += family(YR + 0.004, -0.60, 0.78)

    gb.ao.bake(parts, rays=32, dist=0.6, strength=0.55)
    kv.join(parts, 'lod0')

    for name, y, sx in (('wheel_FL', AXLE_F, 1), ('wheel_FR', AXLE_F, -1), ('wheel_RL', AXLE_R, 1), ('wheel_RR', AXLE_R, -1)):
        B.wheel(name, R_WHEEL, W_WHEEL, (sx * TRACK, y, R_WHEEL), sx, segs=14, rim_ratio=0.64)

    gb.collider(0, (0, 0, 0.83), (0.875, 2.29, 0.82))


def family(y, x0, z0, scale=1.0):
    """Stick-figure family (dad, mom, two kids, dog) as ink sticker quads on
    the hatch, standing on z0, the row running from x0 toward +X."""
    r = []

    def person(x, h, dress=False):
        s = h / 0.24
        r.append((0.036 * s, 0.036 * s, x, z0 + h - 0.018 * s, 45))       # head (a diamond reads rounder)
        if dress:
            r.append((0.05 * s, 0.075 * s, x, z0 + h * 0.47, 0))           # dress
        else:
            r.append((0.014 * s, 0.10 * s, x, z0 + h * 0.53, 0))           # torso
        r.append((0.085 * s, 0.012 * s, x, z0 + h * 0.67, 0))              # arms
        for sg in (1, -1):
            r.append((0.013 * s, 0.11 * s, x + sg * 0.017 * s, z0 + h * 0.21, sg * 14))   # legs

    xs = [x0, x0 + 0.13 * scale, x0 + 0.245 * scale, x0 + 0.33 * scale]
    for x, h, d in zip(xs, (0.30, 0.28, 0.19, 0.16), (False, True, False, True)):
        person(x, h * scale, d)
    xd = x0 + 0.43 * scale
    r += [(0.09 * scale, 0.032 * scale, xd, z0 + 0.065 * scale, 0), (0.034 * scale, 0.034 * scale, xd + 0.05 * scale, z0 + 0.095 * scale, 45),
          (0.011 * scale, 0.05 * scale, xd - 0.035 * scale, z0 + 0.025 * scale, 0), (0.011 * scale, 0.05 * scale, xd + 0.035 * scale, z0 + 0.025 * scale, 0),
          (0.04 * scale, 0.01 * scale, xd - 0.06 * scale, z0 + 0.085 * scale, 35)]
    return [B.stickers('family', r, y, facing=1)]
