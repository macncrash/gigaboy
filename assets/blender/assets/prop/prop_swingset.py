"""prop_swingset — back-yard metal A-frame swing set with a slide.

3.0 m top bar at 2.1 m, A-frame legs splayed to +-0.8 m; tubes M_CarPaint
(paint A: green, blue, red), two belt swings on chains, a yellow slide off
the +X end whose A-frame doubles as the ladder. Faces -Y (swings swing in Y).
Origin = centre of the top bar's footprint.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402

L, TOP, SPLAY = 3.0, 2.1, 0.8


def build(ctx):
    k = Kit(ctx)
    r = 0.032
    chain, seat, slide = B('metal.aluminium'), B('rubber'), B('hazard.yellow')
    hl = L / 2
    k.rod('top', (-hl - 0.08, 0, TOP), (hl + 0.08, 0, TOP), r * 1.2, PLASTIC, segs=8)
    for s in (-1, 1):
        x = s * hl
        for sy in (-1, 1):
            k.rod(f'leg{s}{sy}', (x, 0, TOP + 0.02), (x + s * 0.18, sy * SPLAY, 0.0), r, PLASTIC, segs=6)
        k.cyl(f'cap{s}', r * 1.6, 0.12, (x + s * 0.04, 0, TOP), PLASTIC, segs=8, rot=(0, 90, 0))
        # rungs: the A-frame is a ladder at the slide end, one brace at the other
        rungs = (0.45, 0.85, 1.25) if s > 0 else (0.6,)
        for z in rungs:
            f = 1 - z / (TOP + 0.02)
            k.rod(f'rung{s}{z}', (x + s * 0.18 * f, -SPLAY * f, z), (x + s * 0.18 * f, SPLAY * f, z), r * 0.7,
                  PLASTIC, segs=5)
    # two swings
    for i, x in enumerate((-0.75, 0.15)):
        for sx in (-1, 1):
            k.ribbon(f'ch{i}{sx}', (x + sx * 0.22, 0, TOP - 0.03), (x + sx * 0.21, 0, 0.5), 0.018, 0.01, chain)
        k.beam(f'seat{i}', (x - 0.23, 0, 0.47), (x + 0.23, 0, 0.47), 0.16, 0.03, seat, bevel=0.01)
    # glider-style trapeze bar
    x = 0.95
    for sx in (-1, 1):
        k.ribbon(f'tr{sx}', (x + sx * 0.18, 0, TOP - 0.03), (x + sx * 0.18, 0, 1.15), 0.018, 0.01, chain)
    k.rod('trbar', (x - 0.2, 0, 1.15), (x + 0.2, 0, 1.15), 0.02, B('hazard.red'))
    # slide off the +X end
    x0 = hl + 0.18 * (1 - 1.3 / (TOP + 0.02))
    k.box('deck', (0.4, 0.55, 0.04), (x0 + 0.12, 0, 1.3), slide, bevel=0.01)
    import math
    run = 1.9
    a = math.degrees(math.atan2(1.15, run))
    import mathutils
    p0, p1 = mathutils.Vector((x0 + 0.3, 0, 1.3)), mathutils.Vector((x0 + 0.3 + run, 0, 0.2))
    k.beam('chute', p0, p1, 0.46, 0.03, slide, bevel=0.01)
    for sy in (-1, 1):
        k.beam(f'lip{sy}', p0 + mathutils.Vector((0, sy * 0.24, 0.05)), p1 + mathutils.Vector((0, sy * 0.24, 0.05)),
               0.03, 0.12, slide, bevel=0.008)
    k.beam('runout', p1, p1 + mathutils.Vector((0.4, 0, 0)), 0.46, 0.03, slide, bevel=0.01)
    k.rod('sleg', p1 + mathutils.Vector((0.35, 0, 0)), (p1.x + 0.35, 0, 0), 0.025, PLASTIC)
    k.finish(dist=0.4, strength=0.5)
