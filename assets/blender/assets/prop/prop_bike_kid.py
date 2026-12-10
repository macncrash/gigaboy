"""prop_bike_kid — 16" child's bike resting on its kickstand.

1.15 m long, 0.75 high, leaning 7 deg onto the kickstand on its left (+X).
Frame M_CarPaint (paint A), white tyre walls, black saddle, bar tassels,
chain guard. Optional part `var_training_wheels` (any subset looks right).
Front at -Y; origin = footprint centre on the ground.

Lying on the lawn: rotate the instance ~78 deg about its forward axis (three
+Z) toward the right (-X, away from the kickstand) — see the report.
"""
import math
import os
import sys
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402

LEAN = 7.0


def build(ctx):
    k = Kit(ctx)
    white, steel, ink = B('trim.white'), B('metal.steel'), B('ink')
    r = 0.21
    fy, ry = -0.39, 0.37
    head = (0, -0.29, 0.56)
    bb = (0, 0.0, 0.22)
    seat = (0, 0.12, 0.56)
    for nm, y in (('fw', fy), ('rw', ry)):
        k.cyl(f'{nm}_t', r, 0.055, (0, y, r), B('rubber'), segs=12, rot=(0, 90, 0), bevel=0.01)
        k.cyl(f'{nm}_w', r * 0.78, 0.058, (0, y, r), white, segs=10, rot=(0, 90, 0))
        k.cyl(f'{nm}_hub', 0.035, 0.08, (0, y, r), steel, segs=6, rot=(0, 90, 0))
    # frame tubes
    tr = 0.019
    k.rod('down', head, bb, tr, PLASTIC, segs=6)
    k.rod('top', (0, -0.27, 0.5), (0, 0.1, 0.48), tr, PLASTIC, segs=6)
    k.rod('seatt', bb, seat, tr, PLASTIC, segs=6)
    for s in (-1, 1):
        k.rod(f'chain{s}', (s * 0.03, bb[1], bb[2]), (s * 0.04, ry, r), 0.013, PLASTIC, segs=5)
        k.rod(f'stay{s}', (s * 0.025, 0.1, 0.48), (s * 0.04, ry, r), 0.012, PLASTIC, segs=5)
        k.rod(f'fork{s}', (s * 0.03, head[1] - 0.02, head[2] - 0.08), (s * 0.04, fy, r), 0.014, PLASTIC, segs=5)
    k.rod('headt', (0, head[1] - 0.03, head[2] - 0.1), (0, head[1] + 0.01, head[2] + 0.03), 0.026, PLASTIC, segs=6)
    # bars + grips + tassels
    k.rod('stem', (0, head[1] + 0.01, head[2]), (0, head[1] + 0.02, 0.72), 0.014, steel)
    k.tube('bar', [(-0.25, head[1] + 0.1, 0.73), (-0.12, head[1] + 0.04, 0.73), (0.12, head[1] + 0.04, 0.73),
                   (0.25, head[1] + 0.1, 0.73)], 0.012, steel, n=5)
    for s in (-1, 1):
        k.rod(f'grip{s}', (s * 0.17, head[1] + 0.07, 0.73), (s * 0.255, head[1] + 0.1, 0.73), 0.02, ink)
        for j in range(3):
            k.ribbon(f'tas{s}{j}', (s * 0.26, head[1] + 0.1, 0.73),
                     (s * (0.28 + 0.015 * j), head[1] + 0.12 + (j - 1) * 0.02, 0.6), 0.012, 0.004,
                     B(('cloth.pink', 'hazard.yellow', 'trim.white')[j]))
    # saddle
    k.rod('spost', seat, (0, 0.14, 0.62), 0.012, steel)
    k.poly('saddle', [(-0.075, 0.05, 0.62), (0.075, 0.05, 0.62), (0.075, 0.24, 0.62), (-0.075, 0.24, 0.62),
                      (-0.03, -0.02, 0.63), (0.03, -0.02, 0.63),
                      (-0.075, 0.05, 0.66), (0.075, 0.05, 0.66), (0.075, 0.24, 0.67), (-0.075, 0.24, 0.67),
                      (-0.03, -0.02, 0.655), (0.03, -0.02, 0.655)],
           [(0, 1, 5, 4), (6, 10, 11, 7), (0, 3, 2, 1), (6, 7, 8, 9), (1, 2, 8, 7), (3, 0, 6, 9), (2, 3, 9, 8),
            (4, 5, 11, 10), (0, 4, 10, 6), (5, 1, 7, 11)], ink)
    # chainring + guard (right side, -X), pedals
    k.cyl('ring', 0.08, 0.012, (-0.05, bb[1], bb[2]), steel, segs=10, rot=(0, 90, 0))
    k.box('guard', (0.02, ry - 0.02, 0.07), (-0.065, ry / 2, (bb[2] + r) / 2 + 0.04), PLASTIC,
          rot=(math.degrees(math.atan2(r - bb[2], ry)), 0, 0))
    for s in (-1, 1):
        k.box(f'crank{s}', (0.014, 0.03, 0.13), (s * 0.075, bb[1] + s * 0.03, bb[2] - s * 0.05), steel, rot=(-s * 30, 0, 0))
        k.box(f'pedal{s}', (0.08, 0.05, 0.022), (s * 0.12, bb[1] + s * 0.06, bb[2] - s * 0.1), ink)
    # fenders
    for nm, y in (('ff', fy), ('rf', ry)):
        k.tube(f'{nm}', [(0, y + (r + 0.03) * math.cos(math.radians(a)), r + (r + 0.03) * math.sin(math.radians(a)))
                         for a in ((30, 60, 90, 120, 150) if nm == 'ff' else (40, 70, 100, 130, 160))], 0.03, white,
               n=4)
    # kickstand on the left (+X): lands on the ground after the lean
    t = math.tan(math.radians(LEAN))
    k.rod('kick', (0.03, 0.05, 0.21), (0.17, 0.2, 0.17 * t), 0.011, steel)
    # training wheels (variant)
    k.variant('var_training_wheels')
    tw = 0.075
    for s in (-1, 1):
        x = s * 0.2
        z = tw + 0.2 * t if s > 0 else tw     # the kickstand side lands on the ground after the lean
        k.cyl(f'tw{s}', tw, 0.03, (x, ry + 0.02, z), B('rubber'), segs=10, rot=(0, 90, 0), node='var_training_wheels')
        k.cyl(f'twh{s}', tw * 0.6, 0.034, (x, ry + 0.02, z), white, segs=8, rot=(0, 90, 0), node='var_training_wheels')
        k.tube(f'twb{s}', [(x, ry + 0.02, z), (s * 0.09, ry + 0.02, z + 0.07), (s * 0.04, ry, r)], 0.01, steel, n=4,
               node='var_training_wheels')
    # lean everything about the wheel contact line (Y axis at the ground)
    R = Matrix.Rotation(math.radians(LEAN), 4, 'Y')
    for o in k.P + k.vars['var_training_wheels']:
        o.data.transform(R)
    k.finish(dist=0.2, strength=0.5)
