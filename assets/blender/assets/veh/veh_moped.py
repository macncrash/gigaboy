"""veh_moped — The Multi-Apper's chunky electric delivery scooter.

Step-through scooter: a nose fairing / leg shield with a round headlight on
its face, a flat footboard, a rounded rear body over a small fat rear wheel, a
long two-step seat and a big insulated thermal box (paint A fabric) on the
rear rack with three stacked app stickers on its back. Tall mirrors on stalks
and the wide box give a silhouette from behind that cannot be mistaken for
the e-bike.

Rigid hierarchy (same names as veh_ebike minus the crank/pedals):
  lod0                 fairing, footboard, body, seat, rack, box (static)
  wheel_rear           spins about local X at the rear axle
  steer_pivot          empty; yaw about its local Z = the steering axis (tilted
                       HEAD_ANGLE back, so `rotation.y = steer` in three.js
                       yaws correctly); children: fork/fender/cowl/bars/mirrors
                       mesh, wheel_front, anchor_grip_L/R
Anchors (bike space; the rider's root stands at the origin):
  seat        sit-bone point on the seat          pedal_L/R  feet on the footboard
  grip_L/R    on the steering (follow the bars)   bag        top of the thermal box
  throw       release point by the rider's chest  headlight / taillight lenses
Materials: M_CarPaint (body, paint A), M_Cloth (thermal box, paint A), M_Base,
M_Metal, M_Emit.
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'char'))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _toy as TY  # noqa: E402

PAINT = 'paint.player_pink'
BODY = ('M_CarPaint', PAINT)
BOXC = ('M_Cloth', PAINT)
INK = ('M_Base', 'ink')
RUB = ('M_Base', 'rubber')
STEEL = ('M_Metal', 'metal.steel')
ALU = ('M_Metal', 'metal.aluminium')
CHROME = ('M_Metal', 'metal.chrome')

# ---- geometry (metres, Blender space; front = -Y). Mirrored in anim/_a1_moped_anim.py
R_WHEEL = 0.235
TYRE_W = 0.15
FRONT_AXLE = (0.0, -0.60, R_WHEEL)
REAR_AXLE = (0.0, 0.56, R_WHEEL)
HEAD_ANGLE = 24.0                      # steering axis tilt from vertical (deg)
FORK_OFFSET = 0.04
T_HA = math.tan(math.radians(HEAD_ANGLE))
FLOOR_Z = 0.30                         # footboard top
SEAT_Z = 0.80                          # rider's part of the seat (top)
SEAT_Y = 0.26                          # sit-bone point
GRIP = (0.30, -0.22, 1.00)             # left grip centre (right = mirror)
FOOT = (0.13, -0.08)                   # left foot centre on the footboard (x, y)
RACK_Z = 0.775
BOX = (0.52, 0.40, 0.40)               # thermal box w, d, h
BOX_C = (0.0, 0.68, RACK_Z + 0.012 + BOX[2] / 2)


def axis_y(z):
    """Y of the steering axis at height z."""
    return FRONT_AXLE[1] + FORK_OFFSET + (z - FRONT_AXLE[2]) * T_HA


STEER_PIVOT = (0.0, axis_y(0.80), 0.80)


def fin(o, bevel=0.0, sharp=35):
    return mesh.finalize(o, bevel=bevel, sharp_deg=sharp)


def build(ctx):
    static, steer = [], []
    S = lambda o: static.append(o) or o
    T = lambda o: steer.append(o) or o

    # ================================================================ static body
    # --- nose fairing / leg shield (wraps the steering column)
    fz0, fz1 = 0.56, 1.0
    apron = [(axis_y(fz0) - 0.09, fz0), (-0.33, 0.50), (-0.31, FLOOR_Z - 0.06), (-0.27, FLOOR_Z - 0.06),
             (-0.30, 0.62), (-0.295, 0.80), (-0.25, 0.93), (axis_y(fz1) + 0.045, fz1), (axis_y(fz1) - 0.07, fz1),
             (axis_y(0.90) - 0.105, 0.90), (axis_y(0.80) - 0.12, 0.80), (axis_y(0.68) - 0.115, 0.68)]
    S(kv.rounded_prism('apron', apron, 0.46, round_r=0.07, round_segs=2, taper=(0.5, 1.0, 0.74),
                       mat=BODY[0], color=PAINT, bevel=0.0, cuts=(0.7,)))
    # dark kick panel on the rider side of the shield + glovebox lid
    S(fin(mesh.box('shield_inner', (0.30, 0.02, 0.30), (0, -0.30, 0.65), *INK, rot=(1, 0, 0)), 0))
    S(fin(mesh.box('glovebox', (0.16, 0.02, 0.07), (0, -0.276, 0.86), *RUB, rot=(-19, 0, 0)), 0))

    # headlight on the face of the fairing (tilted with the face)
    hz = 0.80
    face_y = axis_y(hz) - 0.12
    tilt = 90 - HEAD_ANGLE + 2
    n = (0, -math.sin(math.radians(tilt)), math.cos(math.radians(tilt)))   # lamp axis (forward, slightly up)
    hl = (0, face_y + n[1] * 0.02, hz + n[2] * 0.02)
    S(fin(mesh.cyl('lamp_bezel', 0.088, 0.05, hl, *CHROME, segs=16, rot=(tilt, 0, 0)), 0))
    hl_lens = (0, hl[1] + n[1] * 0.018, hl[2] + n[2] * 0.018)
    S(fin(mesh.cyl('lamp_lens', 0.07, 0.03, hl_lens, 'M_Emit', 'emit.headlight', segs=16, rot=(tilt, 0, 0)), 0.012))
    # "horn grille" tie under the lamp + indicators on the fairing shoulders
    gz = 0.64
    S(fin(mesh.box('grille', (0.11, 0.03, 0.075), (0, axis_y(gz) - 0.122, gz), *INK, rot=(-HEAD_ANGLE, 0, 0)), 0.012))
    for i in range(2):
        zz = gz - 0.012 + i * 0.024
        S(fin(mesh.box(f'grille_bar{i}', (0.09, 0.012, 0.008), (0, axis_y(zz) - 0.138, zz), *CHROME,
                       rot=(-HEAD_ANGLE, 0, 0)), 0))
    for sx in (1, -1):
        iz = 0.93
        S(fin(mesh.box(f'indicator_{sx}', (0.06, 0.03, 0.035), (sx * 0.125, axis_y(iz) - 0.06, iz), 'M_Emit', 'emit.lamp',
                       rot=(-HEAD_ANGLE, 0, 0)), 0))

    # --- footboard with rubber ribs and side trims
    fy0, fy1 = -0.32, 0.14
    S(fin(mesh.box('floor', (0.40, fy1 - fy0, 0.10), (0, (fy0 + fy1) / 2, FLOOR_Z - 0.05), *BODY), 0.025))
    S(fin(mesh.box('floor_mat', (0.31, fy1 - fy0 - 0.08, 0.012), (0, (fy0 + fy1) / 2 + 0.01, FLOOR_Z + 0.004), *RUB), 0))
    for i in range(4):
        x = -0.105 + i * 0.07
        S(fin(mesh.box(f'rib{i}', (0.022, fy1 - fy0 - 0.12, 0.012), (x, (fy0 + fy1) / 2 + 0.01, FLOOR_Z + 0.013), *INK), 0))
    for sx in (1, -1):
        S(fin(mesh.box(f'floor_trim_{sx}', (0.02, fy1 - fy0 - 0.02, 0.03), (sx * 0.20, (fy0 + fy1) / 2, FLOOR_Z - 0.015),
                       *ALU), 0))
    # belly pan under the floor
    S(fin(mesh.box('belly', (0.30, 0.50, 0.08), (0, -0.10, 0.19), *INK), 0))

    # --- rear body over the rear wheel (wheel-arch notch, rounded outline)
    ay, az, ar = REAR_AXLE[1], REAR_AXLE[2], 0.30
    arch = [(ay + ar * math.cos(math.radians(a)), az + ar * math.sin(math.radians(a))) for a in (160, 128, 96, 64, 34)]
    body = [(0.10, 0.22), (0.245, 0.22)] + arch + [(0.86, 0.47), (0.885, 0.63), (0.74, 0.735), (0.06, 0.725),
                                                   (-0.01, 0.66), (0.10, FLOOR_Z)]
    n_arch = len(arch)
    rounded = [0] + list(range(n_arch + 2, len(body)))
    S(kv.rounded_prism('body', body, 0.40, round_r=0.06, round_segs=2, taper=(0.22, 0.73, 0.82),
                       mat=BODY[0], color=PAINT, bevel=0.0, round_only=rounded, cuts=(0.45, 0.62)))
    # side accent stripe + chrome badge on each side
    for sx in (1, -1):
        def hx(z):
            return 0.20 * (1 + (0.82 - 1) * (z - 0.22) / (0.73 - 0.22))
        S(fin(mesh.box(f'stripe_{sx}', (0.02, 0.52, 0.045), (sx * (hx(0.62) + 0.002), 0.38, 0.625), 'M_Base', 'cloth.white',
                       rot=(0, sx * -3, 0)), 0))
        S(fin(mesh.box(f'badge_{sx}', (0.02, 0.07, 0.03), (sx * (hx(0.54) + 0.004), 0.16, 0.54), *CHROME), 0))
    # motor swing arm (right) + shock (left)
    S(fin(mesh.box('swingarm', (0.07, 0.40, 0.10), (-0.115, 0.38, 0.27), *INK, rot=(-6, 0, 0)), 0.025))
    S(fin(mesh.cyl('motor_cap', 0.12, 0.05, (-0.115, REAR_AXLE[1], REAR_AXLE[2]), *ALU, segs=10, rot=(0, 90, 0)), 0))
    S(kv.tube('shock_spring', [(0.105, 0.59, 0.27), (0.105, 0.71, 0.47)], 0.028, *BODY, segs=8, bevel=0))
    S(kv.tube('shock_rod', [(0.105, 0.575, 0.235), (0.105, 0.72, 0.49)], 0.014, *CHROME, segs=6, bevel=0))
    # side stand (folded) and passenger peg
    S(kv.tube('kickstand', [(0.13, 0.04, 0.18), (0.16, 0.26, 0.12)], 0.013, *STEEL, segs=6, bevel=0))

    # --- tail: lamp, rear hugger, plate
    tl = (0.0, 0.888, 0.565)
    S(fin(mesh.box('tail_bezel', (0.20, 0.04, 0.075), (0, tl[1] - 0.01, tl[2]), *INK, rot=(14, 0, 0)), 0.012))
    S(fin(mesh.box('taillight_lens', (0.17, 0.035, 0.05), (0, tl[1] + 0.004, tl[2]), 'M_Emit', 'emit.taillight',
                   rot=(14, 0, 0)), 0.01))
    for sx in (1, -1):
        S(fin(mesh.box(f'rear_ind_{sx}', (0.045, 0.03, 0.03), (sx * 0.15, 0.872, 0.52), 'M_Emit', 'emit.lamp'), 0))
    S(fin(kv.lathe('hugger', [(-0.085, 0.27), (-0.06, 0.295), (0.06, 0.295), (0.085, 0.27)], segs=8, loc=REAR_AXLE,
                   mat='M_Base', color='rubber', closed=True, arc=(-28, 34)), 0, 60))
    S(fin(mesh.box('plate_bracket', (0.05, 0.12, 0.03), (0, 0.86, 0.44), *INK, rot=(-30, 0, 0)), 0))
    for o in kv.plate('plate', (0, 0.915, 0.40), facing=1, size=(0.17, 0.10)):
        S(o)

    # --- seat: rider's pan + raised pillion hump, white piping
    seat = [(-0.06, SEAT_Z - 0.13), (0.45, SEAT_Z - 0.13), (0.465, SEAT_Z + 0.02), (0.44, SEAT_Z + 0.05),
            (0.39, SEAT_Z + 0.035), (0.30, SEAT_Z + 0.003), (0.04, SEAT_Z), (-0.075, SEAT_Z - 0.04)]
    S(kv.rounded_prism('seat', seat, 0.33, round_r=0.05, round_segs=2, taper=(SEAT_Z - 0.13, SEAT_Z + 0.06, 0.86),
                       mat='M_Base', color='ink', bevel=0.0))
    S(fin(mesh.box('seat_piping', (0.33, 0.50, 0.018), (0, 0.20, SEAT_Z - 0.105), 'M_Base', 'cloth.white'), 0))

    # --- rear rack + grab rails
    rk0, rk1 = 0.46, 0.90
    for sx in (1, -1):
        S(kv.tube(f'rack_rail_{sx}', [(sx * 0.17, rk0, RACK_Z - 0.10), (sx * 0.20, rk0 + 0.05, RACK_Z),
                                      (sx * 0.20, rk1, RACK_Z), (sx * 0.17, rk1 + 0.01, RACK_Z - 0.05)],
                  0.014, *STEEL, segs=5, fillet=0.03, fillet_steps=1, bevel=0))

    # --- the thermal box (paint A fabric) on the rack
    bw, bd, bh = BOX
    bx, by, bz = BOX_C
    S(TY.rbox('box', (bw, bd, bh), BOX_C, 0.045, 'M_Base', 'cloth.white', segs=2))
    S(TY.rbox('box_lid', (bw + 0.02, bd + 0.02, 0.075), (bx, by, bz + bh / 2 - 0.02), 0.03, *BOXC, segs=1))
    S(TY.rbox('box_zip', (bw + 0.012, bd + 0.012, 0.016), (bx, by, bz + bh / 2 - 0.065), 0.006, *INK, segs=1))
    S(TY.rbox('box_band', (bw + 0.008, bd + 0.008, 0.032), (bx, by, bz - bh / 2 + 0.075), 0.01, *BOXC, segs=1))
    S(fin(mesh.box('box_base', (bw + 0.01, bd + 0.01, 0.03), (bx, by, bz - bh / 2 + 0.01), *INK), 0))
    S(kv.tube('box_handle', [(-0.09, by, bz + bh / 2 + 0.01), (-0.065, by, bz + bh / 2 + 0.06),
                             (0.065, by, bz + bh / 2 + 0.06), (0.09, by, bz + bh / 2 + 0.01)],
              0.014, *INK, segs=4, side=(0, 1, 0), fillet=0.02, fillet_steps=1, bevel=0))
    for sx in (1, -1):   # side straps
        S(fin(mesh.box(f'box_strap_{sx}', (0.012, 0.05, bh - 0.04), (sx * (bw / 2 + 0.004), by + 0.11, bz - 0.01), *INK), 0))
        S(fin(mesh.box(f'box_strap2_{sx}', (0.012, 0.05, bh - 0.04), (sx * (bw / 2 + 0.004), by - 0.11, bz - 0.01), *INK), 0))
    # three stacked app stickers on the back face (ink glyphs only, no brands)
    back = by + bd / 2
    stickers = [('cloth.yellow', 0.11, 4), ('cloth.teal', 0.0, -3), ('cloth.red', -0.11, 2)]
    for i, (col, dz, roll) in enumerate(stickers):
        cz = bz + 0.01 + dz
        cx = 0.0 + (0.012 if i == 1 else -0.01)
        S(TY.rbox(f'sticker{i}', (0.24, 0.014, 0.098), (cx, back + 0.004, cz), 0.018, 'M_Base', col, segs=1, rot=(0, roll, 0)))
        gy = back + 0.013
        if i == 0:      # ring + dot ("pin")
            ring = [(cx + 0.032 * math.cos(math.radians(a)), gy, cz + 0.032 * math.sin(math.radians(a))) for a in range(0, 361, 60)]
            S(kv.tube('glyph_ring', ring, 0.007, *INK, segs=4, side=(0, 1, 0), bevel=0))
            S(fin(mesh.box('glyph_bar0', (0.06, 0.012, 0.016), (cx + 0.065, gy, cz + 0.012), *INK), 0))
            S(fin(mesh.box('glyph_bar1', (0.045, 0.012, 0.016), (cx + 0.057, gy, cz - 0.014), *INK), 0))
        elif i == 1:    # double chevron (">>")
            for k in range(2):
                ox = cx - 0.035 + k * 0.05
                S(kv.tube(f'glyph_chev{k}', [(ox - 0.02, gy, cz + 0.03), (ox + 0.02, gy, cz), (ox - 0.02, gy, cz - 0.03)],
                          0.009, *INK, segs=4, side=(0, 1, 0), bevel=0))
            S(fin(mesh.box('glyph_dash', (0.04, 0.012, 0.016), (cx + 0.06, gy, cz), *INK), 0))
        else:           # lightning bolt in a rounded square
            S(fin(mesh.box('glyph_sq', (0.06, 0.012, 0.06), (cx - 0.05, gy - 0.002, cz), *INK), 0))
            S(kv.tube('glyph_bolt', [(cx - 0.04, gy + 0.004, cz + 0.022), (cx - 0.058, gy + 0.004, cz - 0.002),
                                     (cx - 0.042, gy + 0.004, cz + 0.002), (cx - 0.06, gy + 0.004, cz - 0.024)],
                      0.006, 'M_Base', 'cloth.yellow', segs=4, side=(0, 1, 0), bevel=0))
            S(fin(mesh.box('glyph_line0', (0.08, 0.012, 0.014), (cx + 0.035, gy, cz + 0.012), *INK), 0))
            S(fin(mesh.box('glyph_line1', (0.06, 0.012, 0.014), (cx + 0.025, gy, cz - 0.014), *INK), 0))
    # reflective LED strip on the box back, under the stickers
    S(fin(mesh.box('box_led', (0.30, 0.016, 0.022), (0, back + 0.004, bz - bh / 2 + 0.075), 'M_Emit', 'emit.taillight'), 0))

    # ================================================================ steering assembly
    # fork sliders from under the fairing down to the axle (follow the axis)
    for sx in (1, -1):
        top = (sx * 0.095, axis_y(0.60) - 0.01, 0.60)
        bot = (sx * 0.095, FRONT_AXLE[1] - 0.01, FRONT_AXLE[2] + 0.02)
        T(kv.tube(f'fork_{sx}', [top, bot], 0.026, *ALU, segs=8, bevel=0))
        T(kv.tube(f'fork_boot_{sx}', [(top[0], axis_y(0.58) - 0.01, 0.58), (top[0], axis_y(0.46) - 0.01, 0.46)], 0.033,
                  *INK, segs=8, bevel=0))
    T(fin(mesh.box('fork_crown', (0.26, 0.09, 0.05), (0, axis_y(0.585) - 0.01, 0.585), *INK, rot=(-HEAD_ANGLE, 0, 0)), 0.015))
    # front fender (paint) hugging the tyre
    fender = [(-0.095, 0.27), (-0.07, 0.30), (0.07, 0.30), (0.095, 0.27)]
    T(fin(kv.lathe('fender', fender, segs=9, loc=FRONT_AXLE, mat=BODY[0], color=PAINT, closed=True, arc=(52, 160)), 0, 60))
    # handlebar cowl on top of the column: rounded shell with the speedo
    cz = 1.0
    cy = axis_y(cz)
    T(TY.rbox('cowl', (0.25, 0.17, 0.10), (0, cy + 0.005, cz), 0.045, *BODY, segs=2, rot=(-8, 0, 0)))
    T(fin(mesh.box('cowl_top', (0.17, 0.11, 0.03), (0, cy + 0.02, cz + 0.05), *INK, rot=(-20, 0, 0)), 0))
    T(fin(mesh.box('speedo', (0.10, 0.02, 0.05), (0, cy + 0.05, cz + 0.058), 'M_Emit', 'emit.led_blue', rot=(-62, 0, 0)), 0))
    # bars + grips + levers + throttle collar
    gx, gy, gz = GRIP
    T(kv.tube('bars', [(-gx - 0.06, gy, gz), (-0.12, gy + 0.005, gz), (0.12, gy + 0.005, gz), (gx + 0.06, gy, gz)], 0.014,
              *STEEL, segs=6, bevel=0))
    for sx in (1, -1):
        T(fin(mesh.cyl(f'grip_{sx}', 0.025, 0.12, (sx * (gx + 0.01), gy, gz), *RUB, segs=8, rot=(0, 90, 0)), 0))
        T(kv.tube(f'lever_{sx}', [(sx * (gx - 0.09), gy - 0.03, gz + 0.01), (sx * (gx - 0.04), gy - 0.065, gz),
                                  (sx * (gx + 0.04), gy - 0.06, gz - 0.005)], 0.008, *ALU, segs=4, bevel=0))
        # mirrors on tall stalks
        m0 = (sx * 0.19, gy - 0.005, gz + 0.01)
        m1 = (sx * 0.25, gy - 0.045, gz + 0.12)
        mh = (sx * 0.30, gy - 0.075, gz + 0.20)
        T(kv.tube(f'mirror_stalk_{sx}', [m0, m1, (mh[0] - sx * 0.01, mh[1], mh[2] - 0.035)], 0.010, *CHROME, segs=5,
                  fillet=0.03, fillet_steps=1, bevel=0))
        T(TY.rbox(f'mirror_{sx}', (0.13, 0.04, 0.08), mh, 0.025, *INK, segs=1, rot=(0, -sx * 8, sx * 10)))
        T(fin(mesh.box(f'mirror_glass_{sx}', (0.10, 0.012, 0.055), (mh[0] + sx * 0.003, mh[1] + 0.02, mh[2]), *CHROME,
                       rot=(0, -sx * 8, sx * 10)), 0))

    # ================================================================ AO + joins
    gb.ao.bake(static + steer, rays=32, dist=0.45, strength=0.55)
    kv.join(static, 'lod0')
    pivot = kv.pivot_node('steer_pivot', STEER_PIVOT, (-HEAD_ANGLE, 0, 0))
    kv.join(steer, 'front', pivot=STEER_PIVOT, rot=(-HEAD_ANGLE, 0, 0), parent=pivot)

    # ================================================================ wheels (pivot at the axles)
    common = dict(segs=14, style='spokes', spokes=5, rim_ratio=0.58, rim_mat='M_Metal', rim_color='metal.aluminium',
                  hub_color='metal.steel')
    kv.wheel('wheel_rear', R_WHEEL, TYRE_W, REAR_AXLE, hub_scale=1.6, **common)
    kv.wheel('wheel_front', R_WHEEL, TYRE_W, FRONT_AXLE, parent=pivot, **common)

    # ================================================================ anchors
    gb.anchor('seat', (0, SEAT_Y, SEAT_Z))
    for side, sx in (('L', 1), ('R', -1)):
        kv.anchor(f'grip_{side}', (sx * GRIP[0], GRIP[1], GRIP[2]), parent=pivot)
        gb.anchor(f'pedal_{side}', (sx * FOOT[0], FOOT[1], FLOOR_Z + 0.025))
    gb.anchor('headlight', hl_lens)
    gb.anchor('taillight', (0, tl[1] + 0.03, tl[2]))
    gb.anchor('bag', (0, by, bz + bh / 2 + 0.02))
    gb.anchor('throw', (0, 0.12, 1.32))
