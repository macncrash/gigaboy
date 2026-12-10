"""prop_sawhorse — a house being worked on: two timber sawhorses with a
plank across, a circular saw and a tape measure on it, a stack of offcuts
and a drift of sawdust. 1.6 x 0.7 m, 0.85 high. M_Wood + M_Base.
Origin = centre on the ground; plank along X.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, DECK, B  # noqa: E402

TOP = 0.72


def horse(k, name, x):
    k.box(f'{name}_beam', (0.09, 0.9, 0.09), (x, 0, TOP - 0.045), DECK, bevel=0.008)
    for sy in (-1, 1):
        for sx in (-1, 1):
            k.beam(f'{name}_l{sx}{sy}', (x + sx * 0.03, sy * 0.36, TOP - 0.08), (x + sx * 0.24, sy * 0.42, 0.0), 0.05,
                   0.07, WOOD)
        k.box(f'{name}_g{sy}', (0.42, 0.02, 0.14), (x, sy * 0.4, 0.28), DECK)
    k.box(f'{name}_tray', (0.36, 0.62, 0.02), (x, 0, 0.18), DECK)


def build(ctx):
    k = Kit(ctx)
    horse(k, 'h0', -0.55)
    horse(k, 'h1', 0.55)
    k.box('plank', (1.8, 0.3, 0.045), (0, 0.02, TOP + 0.0225), B('wood.natural'), bevel=0.008)
    # pencil line + circular saw + tape measure
    k.box('line', (0.006, 0.3, 0.002), (0.32, 0.02, TOP + 0.046), B('ink'))
    sx = -0.15
    k.box('saw', (0.22, 0.18, 0.1), (sx, 0.02, TOP + 0.095), B('hazard.yellow'), bevel=0.02)
    k.cyl('guard', 0.1, 0.03, (sx + 0.02, -0.08, TOP + 0.1), B('metal.aluminium'), segs=10, rot=(90, 0, 0))
    k.beam('sawh', (sx - 0.06, 0.02, TOP + 0.15), (sx + 0.08, 0.02, TOP + 0.2), 0.04, 0.035, B('ink'))
    k.box('tape', (0.07, 0.07, 0.035), (0.55, -0.05, TOP + 0.063), B('hazard.yellow'), bevel=0.01)
    # offcuts + sawdust
    for i in range(4):
        k.box(f'off{i}', (0.3 - i * 0.04, 0.09, 0.04), (0.1 + i * 0.03, -0.55 - (i % 2) * 0.05, 0.02 + 0.04 * (i // 2)),
              B('wood.natural' if i % 2 else 'wood.deck'), rot=(0, 0, 10 * i - 15))
    k.lump('dust', (0.3, 0.05, 0.0), 0.25, 'cloth.khaki', scale=(1.4, 1.0, 0.12), segs=7, rings=3, jitter=0.2, sag=0.0,
           floor=0.0)
    k.finish(dist=0.35, strength=0.5)
