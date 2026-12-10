"""prop_picnic_table — classic timber picnic table with attached benches.

1.8 m long, 1.6 m across the benches, top at 0.76. M_Wood boards with
crossed A-legs and braces. Long axis along X. Origin = centre on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, DECK  # noqa: E402

L = 1.8


def build(ctx):
    k = Kit(ctx)
    for i in range(5):
        y = -0.3 + i * 0.15
        k.box(f'top{i}', (L, 0.135, 0.04), (0, y, 0.76), WOOD if i % 2 else DECK, bevel=0.008)
    for s in (-1, 1):
        for j in range(2):
            y = s * (0.6 + j * 0.13 - 0.065)
            k.box(f'bench{s}{j}', (L, 0.12, 0.04), (0, y, 0.45), DECK if j else WOOD, bevel=0.008)
    for x in (-0.62, 0.62):
        k.box(f'cleat{x}', (0.06, 0.7, 0.06), (x, 0, 0.71), DECK)
        k.box(f'bsup{x}', (0.06, 1.62, 0.07), (x, 0, 0.395), DECK)
        for s in (-1, 1):
            k.beam(f'leg{x}{s}', (x, s * 0.2, 0.74), (x, s * 0.62, 0.0), 0.06, 0.09, WOOD)
        k.beam(f'brace{x}', (x, 0, 0.395), (x * 0.25, 0, 0.71), 0.05, 0.06, DECK)
    k.finish(dist=0.4, strength=0.55)
