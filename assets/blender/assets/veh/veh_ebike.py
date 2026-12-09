"""veh_ebike — the GIGaBOY courier's chunky fat-tyre e-bike (golden sample).

Rigid hierarchy (all pivots exact, see STYLE.md reserved names):
  lod0                 frame, battery, rack, mudguard, saddle (static)
  wheel_rear           spins about local X at the rear axle
  steer_pivot          yaw about its local Z = the head-tube axis (tilted 20 deg
                       back, so `rotation.y = steer` in three.js yaws correctly);
                       children: fork/bars/headlight mesh, wheel_front,
                       anchor_grip_L/R, anchor_headlight
  crank                spins about local X at the bottom bracket; +angle about
                       +X = forward pedalling; at angle 0 pedal_L is FORWARD
                       (horizontal crank, feet level)
    pedal_L / pedal_R  pedal platforms (counter-rotate to keep them level);
                       anchor_pedal_L/R on the platform top
The rider stands at the bike origin; all anchors are in bike space.
"""
import math
import gb
from gb import mesh
from gb import kit_vehicle as kv

PAINT = 'paint.player_green'

# ---- geometry (metres, Blender space; front = -Y) -------------------------
R_WHEEL = 0.34
TYRE_W = 0.115
FRONT_AXLE = (0.0, -0.56, R_WHEEL)
REAR_AXLE = (0.0, 0.56, R_WHEEL)
HEAD_ANGLE = 20.0                       # steer axis tilt from vertical (deg)
FORK_OFFSET = 0.045
BB = (0.0, 0.03, 0.30)                  # bottom bracket
CRANK_LEN = 0.17
PEDAL_X = 0.155
SEAT_TOP = 0.92
SEAT_Y = 0.255                          # sit-bone point on the saddle
GRIP = (0.265, -0.215, 1.04)            # left grip centre (right = mirror)
RACK_Z = 0.80
# mudguard cross-section (x, r): curved shell hugging the tyre
GUARD = [(-0.08, 0.37), (-0.052, 0.405), (0.052, 0.405), (0.08, 0.37)]
T20 = math.tan(math.radians(HEAD_ANGLE))


def axis_y(z):
    """Y of the steering axis at height z."""
    return FRONT_AXLE[1] + FORK_OFFSET + (z - FRONT_AXLE[2]) * T20


STEER_PIVOT = (0.0, axis_y(0.74), 0.74)


def build(ctx):
    static = []
    steer = []

    def S(o):
        static.append(o)
        return o

    def T(o):
        steer.append(o)
        return o

    # ---------------- frame (paint A)
    ht_bot, ht_top = (0, axis_y(0.62), 0.62), (0, axis_y(0.87), 0.87)
    S(kv.tube('head_tube', [ht_bot, ht_top], 0.042, 'M_CarPaint', PAINT, segs=10, bevel=0))
    dt_top = (0, axis_y(0.67), 0.67)
    S(kv.tube('down_tube', [dt_top, (0, -0.10, 0.44), (0, BB[1] - 0.02, BB[2] + 0.02)], 0.04, 'M_CarPaint',
              PAINT, segs=8, radius2=0.056, fillet=0.12, fillet_steps=2, bevel=0))
    st_dir = (0, math.cos(math.radians(72)), math.sin(math.radians(72)))
    st_top = tuple(BB[i] + st_dir[i] * 0.43 for i in range(3))
    S(kv.tube('seat_tube', [BB, st_top], 0.036, 'M_CarPaint', PAINT, segs=8, bevel=0))
    S(kv.tube('top_tube', [(0, axis_y(0.82), 0.82), (0, -0.05, 0.74), (0, st_top[1] - 0.01, st_top[2] - 0.04)],
              0.032, 'M_CarPaint', PAINT, segs=8, radius2=0.04, fillet=0.10, fillet_steps=2, bevel=0))
    for sx in (1, -1):
        S(kv.tube(f'chainstay_{sx}', [(0, BB[1] + 0.03, BB[2]), (sx * 0.07, 0.20, 0.31), (sx * 0.085, REAR_AXLE[1], REAR_AXLE[2])],
                  0.021, 'M_CarPaint', PAINT, segs=6, radius2=0.027, bevel=0))
        S(kv.tube(f'seatstay_{sx}', [(0, st_top[1] - 0.03, st_top[2] - 0.08), (sx * 0.07, 0.30, 0.56),
                                     (sx * 0.085, REAR_AXLE[1], REAR_AXLE[2] + 0.01)],
                  0.019, 'M_CarPaint', PAINT, segs=6, bevel=0))
        S(mesh.finalize(mesh.box(f'dropout_{sx}', (0.022, 0.07, 0.06), (sx * 0.085, REAR_AXLE[1] + 0.01, REAR_AXLE[2]),
                                 'M_CarPaint', PAINT), bevel=0))
    S(mesh.finalize(mesh.cyl('bb_shell', 0.042, 0.10, BB, 'M_CarPaint', PAINT, segs=8, rot=(0, 90, 0)), bevel=0))

    # battery on the down tube: dark pack, alu end cap, 3 green charge LEDs
    a = math.atan2(BB[2] - dt_top[2], BB[1] - dt_top[1])
    d = (math.cos(a), math.sin(a))
    nrm = (-d[1], d[0])
    if nrm[1] < 0:
        nrm = (-nrm[0], -nrm[1])
    mid = ((dt_top[1] + BB[1]) / 2 + 0.01, (dt_top[2] + BB[2]) / 2 + 0.02)
    off = 0.075
    bc = (0, mid[0] + nrm[0] * off, mid[1] + nrm[1] * off)
    rot = (math.degrees(a), 0, 0)
    S(mesh.finalize(mesh.box('battery', (0.092, 0.34, 0.085), bc, 'M_Base', 'ink', rot=rot), bevel=0.022))
    cap_c = (0, bc[1] - d[0] * 0.17, bc[2] - d[1] * 0.17)
    S(mesh.finalize(mesh.box('battery_cap', (0.098, 0.05, 0.09), cap_c, 'M_Metal', 'metal.aluminium', rot=rot), bevel=0))
    for i in range(3):
        t = -0.02 + i * 0.035
        p = (0.047, bc[1] + d[0] * t + nrm[0] * 0.012, bc[2] + d[1] * t + nrm[1] * 0.012)
        S(mesh.finalize(mesh.box(f'led{i}', (0.012, 0.022, 0.016), p, 'M_Emit', 'emit.led_green', rot=rot), bevel=0))

    # seatpost + saddle (leather brown)
    sp_top = (0, BB[1] + st_dir[1] * 0.585, BB[2] + st_dir[2] * 0.585)
    S(kv.tube('seatpost', [st_top, sp_top], 0.017, 'M_Metal', 'metal.aluminium', segs=6, bevel=0))
    S(mesh.finalize(mesh.box('saddle_clamp', (0.05, 0.08, 0.035), (0, sp_top[1] + 0.01, sp_top[2] + 0.005),
                             'M_Metal', 'metal.steel'), bevel=0))
    outline = [(0.0, 0.085), (0.045, 0.11), (0.06, 0.20), (0.115, 0.30), (0.09, 0.375),
               (-0.09, 0.375), (-0.115, 0.30), (-0.06, 0.20), (-0.045, 0.11)]
    outline = list(reversed(outline))
    saddle = mesh.prism('saddle', outline, 0.065, (0, 0, SEAT_TOP - 0.0325), 'M_Base', 'foliage.bark', axis='Z')
    S(mesh.finalize(saddle, bevel=0.024, sharp_deg=30))
    S(mesh.finalize(mesh.box('saddle_base', (0.16, 0.20, 0.02), (0, 0.29, SEAT_TOP - 0.07), 'M_Base', 'rubber'), bevel=0))

    # rear rack (dark steel) with deck, side rails and struts to the dropouts
    rk0, rk1 = 0.22, 0.76
    for sx in (1, -1):
        S(kv.tube(f'rack_rail_{sx}', [(sx * 0.085, rk0 + 0.04, RACK_Z - 0.06), (sx * 0.09, rk0 + 0.10, RACK_Z),
                                      (sx * 0.09, rk1, RACK_Z), (sx * 0.09, rk1 + 0.005, RACK_Z - 0.06)],
                  0.011, 'M_Metal', 'metal.steel', segs=5, bevel=0))
        S(kv.tube(f'rack_strut_{sx}', [(sx * 0.09, rk1 - 0.03, RACK_Z - 0.01), (sx * 0.095, REAR_AXLE[1] + 0.03, REAR_AXLE[2] + 0.02)],
                  0.010, 'M_Metal', 'metal.steel', segs=6, bevel=0))
    S(mesh.finalize(mesh.box('rack_deck', (0.17, 0.50, 0.022), (0, (rk0 + rk1) / 2 + 0.03, RACK_Z + 0.006), 'M_Metal',
                             'metal.steel'), bevel=0.008))
    for i, y in enumerate((0.40, 0.60)):
        S(mesh.finalize(mesh.box(f'rack_slat{i}', (0.20, 0.035, 0.02), (0, y, RACK_Z + 0.017), 'M_Base', 'rubber'),
                        bevel=0))
    # tail light on the rack end
    tl = (0.0, rk1 + 0.035, RACK_Z - 0.03)
    for o in kv.light('taillight', (0.10, 0.04), tl, facing=1, color='emit.taillight', bezel='rubber'):
        S(o)

    # rear mudguard (paint) under the rack
    S(mesh.finalize(kv.lathe('guard_rear', GUARD, segs=14, loc=REAR_AXLE, mat='M_CarPaint', color=PAINT, closed=True,
                             arc=(-24, 132)), bevel=0, sharp_deg=60))

    # drivetrain (static parts): chain runs + chain guard on the right (-X)
    cx = -0.075
    S(mesh.finalize(mesh.box('chain_top', (0.012, 0.56, 0.014), (cx, (BB[1] + REAR_AXLE[1]) / 2, 0.375), 'M_Base', 'metal.steel',
                             rot=(4.5, 0, 0)), bevel=0))
    S(mesh.finalize(mesh.box('chain_bot', (0.012, 0.56, 0.014), (cx, (BB[1] + REAR_AXLE[1]) / 2 + 0.01, 0.235), 'M_Base', 'metal.steel',
                             rot=(-8, 0, 0)), bevel=0))
    S(mesh.finalize(mesh.cyl('cog', 0.05, 0.016, (cx, REAR_AXLE[1], REAR_AXLE[2]), 'M_Metal', 'metal.steel', segs=10, rot=(0, 90, 0)), bevel=0))
    guard = [(BB[1] - 0.11, 0.34), (BB[1] - 0.06, 0.405), (REAR_AXLE[1] - 0.07, 0.405),
             (REAR_AXLE[1] - 0.03, 0.375), (REAR_AXLE[1] - 0.07, 0.35), (BB[1] + 0.05, 0.33)]
    guard = [(y, z) for y, z in guard]
    S(kv.rounded_prism('chain_guard', list(reversed(guard)), 0.02, round_r=0,
                       mat='M_Base', color='rubber', loc=(cx - 0.02, 0, 0), bevel=0.005))

    # side stand folded along the left chainstay
    S(kv.tube('kickstand', [(0.075, 0.12, 0.29), (0.10, 0.40, 0.25)], 0.012, 'M_Metal', 'metal.steel', segs=6, bevel=0))

    # ---------------- steering assembly (built in world space, pivot set after)
    crown_z = 0.60
    T(mesh.finalize(mesh.box('fork_crown', (0.22, 0.07, 0.045), (0, axis_y(crown_z) - 0.02, crown_z), 'M_CarPaint', PAINT,
                             rot=(-HEAD_ANGLE, 0, 0)), bevel=0.014))
    for sx in (1, -1):
        top = (sx * 0.085, axis_y(crown_z) - 0.035, crown_z)
        low = (sx * 0.085, FRONT_AXLE[1] + 0.02 * T20, 0.47)
        T(kv.tube(f'fork_stanchion_{sx}', [top, (low[0], low[1] + 0.0, 0.47)], 0.021, 'M_Metal', 'metal.aluminium', segs=8, bevel=0))
        T(kv.tube(f'fork_lower_{sx}', [(sx * 0.085, FRONT_AXLE[1] + (0.52 - 0.34) * T20, 0.52),
                                       (sx * 0.085, FRONT_AXLE[1] - 0.005, FRONT_AXLE[2] - 0.01)],
                  0.031, 'M_CarPaint', PAINT, segs=8, bevel=0))
    # stem + display
    stem_base = (0, axis_y(0.96), 0.96)
    clamp = (0, axis_y(0.96) - 0.075, 1.005)
    T(kv.tube('stem', [stem_base, clamp], 0.022, 'M_Metal', 'metal.steel', segs=8, bevel=0))
    # bars: riser, swept back to the grips
    gx, gy, gz = GRIP
    bar = [(-0.31, gy, gz), (-0.20, gy - 0.025, gz - 0.008), (-0.10, clamp[1] + 0.005, clamp[2]), (0.10, clamp[1] + 0.005, clamp[2]),
           (0.20, gy - 0.025, gz - 0.008), (0.31, gy, gz)]
    T(kv.tube('bars', bar, 0.014, 'M_Metal', 'metal.steel', segs=6, side=(0, 0, 1), fillet=0.05, fillet_steps=1, bevel=0))
    for sx in (1, -1):
        T(mesh.finalize(mesh.cyl(f'grip_{sx}', 0.024, 0.12, (sx * (gx + 0.005), gy, gz), 'M_Base', 'foliage.bark', segs=8,
                                 rot=(0, 90, 0)), bevel=0))
        # brake lever
        T(kv.tube(f'lever_{sx}', [(sx * 0.17, gy - 0.03, gz + 0.01), (sx * 0.21, gy - 0.07, gz - 0.005), (sx * 0.29, gy - 0.065, gz - 0.01)],
                  0.007, 'M_Metal', 'metal.aluminium', segs=4, bevel=0))
    disp_c = (0, clamp[1] + 0.012, clamp[2] + 0.045)
    T(mesh.finalize(mesh.box('display', (0.085, 0.03, 0.055), disp_c, 'M_Base', 'ink', rot=(-30, 0, 0)), bevel=0.01))
    T(mesh.finalize(mesh.box('display_screen', (0.066, 0.02, 0.038), (0, disp_c[1] + 0.008, disp_c[2] + 0.005), 'M_Emit',
                             'emit.led_blue', rot=(-30, 0, 0)), bevel=0))
    # headlight: round lamp on a bracket in front of the head tube
    hl_z = 0.90
    hl = (0, axis_y(hl_z) - 0.105, hl_z)
    T(mesh.finalize(mesh.box('lamp_bracket', (0.03, 0.08, 0.02), (0, axis_y(hl_z) - 0.045, hl_z - 0.035), 'M_Metal', 'metal.steel'), bevel=0))
    T(mesh.finalize(mesh.cyl('lamp_body', 0.056, 0.075, (0, hl[1] + 0.012, hl_z), 'M_Base', 'ink', segs=12, rot=(90, 0, 0),
                             radius_top=0.048), bevel=0))
    T(mesh.finalize(mesh.cyl('lamp_lens', 0.044, 0.02, (0, hl[1] - 0.025, hl_z), 'M_Emit', 'emit.headlight', segs=12,
                             rot=(90, 0, 0)), bevel=0))
    # front mudguard (turns with the fork)
    fg = kv.lathe('guard_front', GUARD, segs=12, loc=FRONT_AXLE, mat='M_CarPaint', color=PAINT, closed=True, arc=(66, 205))
    T(mesh.finalize(fg, bevel=0, sharp_deg=60))

    # ---------------- AO + joins
    gb.ao.bake(static + steer, rays=32, dist=0.5, strength=0.55)
    kv.join(static, 'lod0')
    pivot = kv.pivot_node('steer_pivot', STEER_PIVOT, (-HEAD_ANGLE, 0, 0))
    kv.join(steer, 'fork', pivot=STEER_PIVOT, rot=(-HEAD_ANGLE, 0, 0), parent=pivot)

    # ---------------- wheels (own AO; pivot at axles)
    common = dict(segs=20, style='spokes', spokes=5, rim_ratio=0.64, rim_mat='M_Metal', rim_color='metal.aluminium',
                  hub_color='metal.steel')
    kv.wheel('wheel_rear', R_WHEEL, TYRE_W, REAR_AXLE, hub_scale=1.5, **common)
    kv.wheel('wheel_front', R_WHEEL, TYRE_W, FRONT_AXLE, parent=pivot, **common)

    # ---------------- crank + pedals (crank angle 0: pedal_L forward)
    crank = kv.pivot_node('crank', BB)
    parts = []
    parts.append(mesh.finalize(mesh.cyl('chainring', 0.095, 0.014, (-0.085, BB[1], BB[2]), 'M_Metal', 'metal.aluminium', segs=14,
                                        rot=(0, 90, 0)), bevel=0))
    parts.append(mesh.finalize(mesh.cyl('chainring_hub', 0.05, 0.02, (-0.093, BB[1], BB[2]), 'M_Base', 'metal.steel', segs=8,
                                        rot=(0, 90, 0)), bevel=0))
    for sx, dy in ((1, -1), (-1, 1)):
        parts.append(mesh.finalize(mesh.box(f'crank_arm_{sx}', (0.022, CRANK_LEN + 0.04, 0.034),
                                            (sx * 0.112, BB[1] + dy * CRANK_LEN / 2, BB[2]), 'M_Metal', 'metal.aluminium'),
                                   bevel=0.009))
    gb.ao.bake(parts, ground=False, dist=0.15, strength=0.4)
    kv.join(parts, 'crank_arms', pivot=BB, parent=crank)
    for side, sx, dy in (('L', 1, -1), ('R', -1, 1)):
        pc = (sx * PEDAL_X, BB[1] + dy * CRANK_LEN, BB[2])
        ped = kv.pivot_node(f'pedal_{side}', pc, parent=crank)
        pp = [mesh.finalize(mesh.box(f'pedal_body_{side}', (0.10, 0.085, 0.026), pc, 'M_Base', 'rubber'), bevel=0.006),
              mesh.finalize(mesh.box(f'pedal_plate_{side}', (0.104, 0.06, 0.03), pc, 'M_Metal', 'metal.aluminium'), bevel=0)]
        gb.ao.bake(pp, ground=False, dist=0.05, strength=0.3)
        kv.join(pp, f'pedal_{side}_mesh', pivot=pc, parent=ped)
        kv.anchor(f'pedal_{side}', (pc[0], pc[1], pc[2] + 0.015), parent=ped)

    # ---------------- anchors
    gb.anchor('seat', (0, SEAT_Y, SEAT_TOP))
    for side, sx in (('L', 1), ('R', -1)):
        kv.anchor(f'grip_{side}', (sx * GRIP[0], GRIP[1], GRIP[2]), parent=pivot)
    kv.anchor('headlight', (0, hl[1] - 0.036, hl_z), parent=pivot)
    gb.anchor('taillight', (0, tl[1] + 0.03, tl[2]))
    gb.anchor('bag', (0, 0.50, RACK_Z + 0.03))
    gb.anchor('throw', (0, -0.05, 1.25))
