"""prop_bus_stop — bus shelter with a bench, an ad panel and the stop flag.

3.0 x 1.5 m shelter, 2.55 m tall, open toward the road (-Y): navy steel
frame, opaque blue glass back wall and side screens, a curved navy roof
with a white fascia band, a wooden-slat bench inside, an ad panel on the
+X end and, at the -X front corner, the BUS stop flag on its own post with
a timetable box. Origin at the footprint centre; put the front edge at the
back of the sidewalk or on the park strip facing the road.

Anchors: `anchor_seat` (bench, sitting NPC), `anchor_wait` (standing spot
by the flag), `anchor_flag` (top of the stop flag).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
import _b6d_kit as b  # noqa: E402

NAVY = ('M_Base', 'trim.navy')
GLASS = ('M_Glass', 'glass.day')
WHITE = ('M_Base', 'trim.white')
WOOD = ('M_Base', 'wood.natural')
STEEL = ('M_Base', 'metal.steel')
BLUE = ('M_Base', 'door.navy')
W, D, H = 3.0, 1.5, 2.45
Y0, Y1 = -D / 2, D / 2


def build(ctx):
    P = []
    P.append(b.bx('pad', (W + 0.3, D + 0.3, 0.06), (0, 0, 0.03), ('M_Base', 'concrete.sidewalk'), bevel=0))
    for i, (x, y) in enumerate(((W / 2 - 0.05, Y0 + 0.1), (-W / 2 + 0.05, Y0 + 0.1), (W / 2 - 0.05, Y1 - 0.05),
                                (-W / 2 + 0.05, Y1 - 0.05))):
        P.append(b.bx(f'post{i}', (0.08, 0.08, H), (x, y, H / 2), NAVY, bevel=0))
    # back wall glass in two bays + rails
    for i, x in enumerate((-W / 4, W / 4)):
        P.append(b.bx(f'back{i}', (W / 2 - 0.12, 0.03, 1.75), (x, Y1 - 0.05, 1.15), GLASS, bevel=0))
    P.append(b.bx('rail_lo', (W, 0.06, 0.06), (0, Y1 - 0.05, 0.25), NAVY, bevel=0))
    P.append(b.bx('rail_hi', (W, 0.06, 0.06), (0, Y1 - 0.05, 2.05), NAVY, bevel=0))
    # side screens: glass on -X, ad box on +X
    P.append(b.bx('side_glass', (0.03, D - 0.25, 1.7), (-W / 2 + 0.05, 0.05, 1.15), GLASS, bevel=0))
    P.append(b.bx('ad_box', (0.14, D - 0.3, 1.75), (W / 2 - 0.05, 0.05, 1.15), NAVY, bevel=0.02))
    for sx in (1, -1):
        x = W / 2 - 0.05 + sx * 0.075
        P.append(b.bx(f'ad{sx}', (0.01, D - 0.45, 1.55), (x, 0.05, 1.17), WHITE, bevel=0))
        P.append(b.bx(f'ad_a{sx}', (0.012, D - 0.55, 0.7), (x, 0.05, 1.5), ('M_Base', 'door.yellow'), bevel=0))
        P.append(b.bx(f'ad_b{sx}', (0.014, 0.5, 0.42), (x, -0.12, 0.75), ('M_Base', 'hazard.red'), bevel=0))
    # curved roof (profile in YZ, extruded along X) + fascia
    prof = [(Y0 - 0.15, H), (Y1 + 0.1, H), (Y1 + 0.1, H + 0.08), (0.3, H + 0.16), (-0.2, H + 0.17), (Y0 - 0.15, H + 0.1)]
    P.append(b.k.loft('roof', [[b.Vector((x, y, z)) for y, z in prof] for x in (-W / 2 - 0.12, W / 2 + 0.12)], NAVY,
                      cap_start=True, cap_end=True, sharp=30))
    P.append(b.bx('fascia', (W + 0.26, 0.04, 0.1), (0, Y0 - 0.17, H + 0.05), WHITE, bevel=0))
    # bench inside
    for x in (-0.9, 0.9):
        P.append(b.bx(f'bleg{x}', (0.05, 0.38, 0.42), (x, Y1 - 0.3, 0.27), STEEL, bevel=0))
    for i in range(3):
        P.append(b.bx(f'slat{i}', (2.1, 0.1, 0.035), (0, Y1 - 0.42 + i * 0.12, 0.49), WOOD, bevel=0))
    # stop flag on its own post at the front -X corner
    fx, fy = -W / 2 - 0.35, Y0 + 0.05
    b.sign_post('flag', 2.75, P, x=fx, y=fy)
    P.append(b.bx('flag', (0.03, 0.48, 0.5), (fx, fy - 0.0, 2.45), BLUE, bevel=0))
    for sx in (1, -1):
        P.append(b.bx(f'bus_icon{sx}', (0.006, 0.26, 0.15), (fx + sx * 0.018, fy, 2.38), WHITE, bevel=0))
    P.append(b.bx('flag_top', (0.035, 0.5, 0.06), (fx, fy, 2.71), WHITE, bevel=0))
    P.append(b.bx('timetable', (0.06, 0.26, 0.4), (fx, fy, 1.45), STEEL, bevel=0))
    P.append(b.bx('timetable_f', (0.01, 0.2, 0.32), (fx - 0.035, fy, 1.45), WHITE, bevel=0))
    b.finish(P, rays=32, dist=0.6)
    gb.anchor('seat', (0, Y1 - 0.3, 0.51))
    gb.anchor('wait', (fx + 0.4, fy - 0.3, 0.06))
    gb.anchor('flag', (fx, fy, 2.7))
