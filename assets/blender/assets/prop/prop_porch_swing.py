"""prop_porch_swing — slatted wooden swing bench hung from its own A-frame.

2.4 m wide frame, 2.05 m tall; bench M_Wood with a seat cushion and two
throw pillows in M_Cloth (paint A), chains M_Base. Stands on a lawn or a
wide porch with no ceiling needed. Faces -Y. Origin = footprint centre.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, DECK, CLOTH, B  # noqa: E402

TOP = 2.05


def build(ctx):
    k = Kit(ctx)
    chain = B('metal.steel')
    k.box('beam', (2.5, 0.12, 0.16), (0, 0, TOP), WOOD, bevel=0.012)
    for s in (-1, 1):
        x = s * 1.12
        for sy in (-1, 1):
            k.beam(f'leg{s}{sy}', (x, 0, TOP + 0.02), (x + s * 0.08, sy * 0.72, 0.0), 0.09, 0.09, WOOD, bevel=0.008)
        k.beam(f'tie{s}', (x + s * 0.06, -0.55, 0.55), (x + s * 0.06, 0.55, 0.55), 0.05, 0.1, DECK)
        k.box(f'gus{s}', (0.04, 0.3, 0.2), (x, 0, TOP - 0.16), DECK)
    # bench
    zs = 0.46
    k.box('seatframe', (1.36, 0.52, 0.06), (0, 0, zs), WOOD, bevel=0.01)
    for i in range(6):
        k.beam(f'bs{i}', (-0.6 + i * 0.24, 0.24, zs + 0.03), (-0.6 + i * 0.24, 0.3, zs + 0.55), 0.13, 0.025, DECK)
    k.beam('btop', (-0.68, 0.3, zs + 0.56), (0.68, 0.3, zs + 0.56), 0.07, 0.05, WOOD, bevel=0.01)
    for s in (-1, 1):
        k.box(f'arm{s}', (0.07, 0.5, 0.04), (s * 0.66, -0.02, zs + 0.26), WOOD, bevel=0.01)
        k.box(f'ap{s}', (0.05, 0.05, 0.24), (s * 0.66, -0.22, zs + 0.13), WOOD)
        # chains: front from the arm, back from the back top, both to the beam
        k.ribbon(f'cf{s}', (s * 0.66, -0.22, zs + 0.28), (s * 0.72, 0, TOP - 0.08), 0.02, 0.012, chain)
        k.ribbon(f'cb{s}', (s * 0.66, 0.3, zs + 0.58), (s * 0.72, 0, TOP - 0.08), 0.02, 0.012, chain)
    # cushion + pillows (paint A)
    k.box('cushion', (1.22, 0.46, 0.07), (0, -0.02, zs + 0.065), CLOTH, bevel=0.025)
    for s in (-1, 1):
        k.box(f'pillow{s}', (0.3, 0.12, 0.28), (s * 0.42, 0.17, zs + 0.24), CLOTH, bevel=0.04, rot=(-15, 0, s * 8))
    k.finish(dist=0.4, strength=0.5)
