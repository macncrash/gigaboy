"""veh_sedan — friendly rounded 4-door sedan (golden sample for cars).

Built almost entirely from gb.kit_vehicle: a side profile with wheel-arch
notches becomes the soft lower body, a tapered greenhouse sits on it with
inset glass, then lamps, bumpers, mirrors, plates, handles and door seams.
Paint A = body (M_CarPaint). Wheels are rigid nodes spinning about local X.
"""
import math
import gb
from gb import mesh
from gb import kit_vehicle as kv

PAINT = 'paint.sedan'
R_WHEEL, W_WHEEL = 0.335, 0.21
AXLE_F, AXLE_R = -1.30, 1.28
TRACK = 0.70                      # wheel centre |x|
HW = 0.825                        # body half width
ARCH = 0.40


def arch(yc, a0=-17, a1=197, n=7):
    """Wheel-arch notch points (traversed rear -> front along the sill)."""
    pts = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        pts.append((yc + ARCH * math.cos(a), R_WHEEL + ARCH * math.sin(a)))
    return pts


def build(ctx):
    sill = 0.21
    profile = ([(-2.02, sill), (-2.10, 0.30), (-2.12, 0.50), (-2.07, 0.65), (-1.88, 0.75), (-1.45, 0.815), (-0.88, 0.865),
                (0.95, 0.88), (1.55, 0.865), (1.90, 0.825), (2.08, 0.74), (2.11, 0.58), (2.09, 0.30), (2.00, sill)]
               + arch(AXLE_R) + arch(AXLE_F))
    shell = kv.car_body('car', profile, HW * 2, cabin=(-0.88, -0.16, 0.62, 1.08, 0.87, 1.345),
                        cabin_width=1.50, cabin_top_width=1.20, round_r=0.13, cabin_round=0.12, body_cuts=(0.40, 0.62), body_round_only=range(0, 13),
                        color=PAINT, glass_color='glass.dark', pillar=0.075, b_pillar=0.20, b_pillar_w=0.09)
    parts = [shell.body, shell.cabin] + shell.glass

    # dark wheel wells fill the arch tunnels
    for yc in (AXLE_F, AXLE_R):
        parts.append(mesh.finalize(mesh.box(f'well_{yc}', (2 * (TRACK - 0.08), 0.78, 0.46), (0, yc, 0.48), 'M_Base', 'ink'), bevel=0))

    # lamps (+ anchors), grille, bumpers, plates
    for sd, sx in (('L', 1), ('R', -1)):
        parts += kv.light(f'head_{sd}', (0.30, 0.12), (sx * 0.56, -2.095, 0.53), facing=-1, color='emit.headlight',
                          bezel='metal.chrome')
        parts += kv.light(f'tail_{sd}', (0.30, 0.11), (sx * 0.58, 2.085, 0.60), facing=1, color='emit.taillight',
                          bezel='ink')
        gb.anchor(f'headlight_{sd}', (sx * 0.56, -2.135, 0.53))
        gb.anchor(f'taillight_{sd}', (sx * 0.58, 2.125, 0.60))
    parts.append(mesh.finalize(mesh.box('grille', (0.62, 0.05, 0.15), (0, -2.10, 0.46), 'M_Base', 'ink'), bevel=0.02))
    for i, z in enumerate((0.43, 0.49)):
        parts.append(mesh.finalize(mesh.box(f'grille_bar{i}', (0.60, 0.03, 0.018), (0, -2.122, z), 'M_Base', 'metal.chrome'),
                                   bevel=0))
    parts.append(kv.bumper('bumper_f', 1.66, -2.13, 0.30, height=0.15, depth=0.13, wrap=0.30, facing=-1,
                           color='metal.aluminium'))
    parts.append(kv.bumper('bumper_r', 1.66, 2.12, 0.30, height=0.15, depth=0.13, wrap=0.30, facing=1,
                           color='metal.aluminium'))
    parts += kv.plate('plate_f', (0, -2.205, 0.30), facing=-1)
    parts += kv.plate('plate_r', (0, 2.112, 0.46), facing=1)

    # mirrors, handles, door seams, side skirts
    for sd, sx in (('L', 1), ('R', -1)):
        parts += kv.mirror(f'mirror_{sd}', sx, (sx * 0.73, -0.70, 0.95), color=PAINT)
        for y in (-0.22, 0.62):
            parts.append(kv.handle(f'handle_{sd}{y}', (sx * HW, y, 0.77), sx))
        for y in (-0.84, 0.20, 1.04):
            parts.append(kv.seam(f'seam_{sd}{y}', sx * (HW - 0.01), y, 0.27, 0.86))
        parts.append(mesh.finalize(mesh.box(f'skirt_{sd}', (0.04, 1.80, 0.07), (sx * (HW - 0.005), -0.01, 0.255), 'M_Base', 'ink'),
                                   bevel=0))

    gb.ao.bake(parts, rays=32, dist=0.6, strength=0.55)
    kv.join(parts, 'lod0')

    for name, y, sx in (('wheel_FL', AXLE_F, 1), ('wheel_FR', AXLE_F, -1), ('wheel_RL', AXLE_R, 1), ('wheel_RR', AXLE_R, -1)):
        kv.wheel(name, R_WHEEL, W_WHEEL, (sx * TRACK, y, R_WHEEL), segs=16, style='hubcap', spokes=4, outer=sx, rim_ratio=0.64,
                 rim_mat='M_Metal', rim_color='metal.chrome', hub_color='metal.steel')

    gb.collider(0, (0, 0, 0.69), (HW, 2.13, 0.66))
