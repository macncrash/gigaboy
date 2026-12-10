"""prop_flowerbed_b — tall cottage border for against a wall or fence:
three sunflowers and two pink hollyhocks over low flowers, timber edging.
1.6 x 0.5 m bed, flowers to 1.75 m. Back edge at +Y (put it against the
wall). M_Base + M_Wood. Origin = bed centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, B, flowers  # noqa: E402


def sunflower(k, i, x, y, h, tilt):
    green = B('foliage.lime')
    hx, hy = x, y - 0.08
    k.rod(f'sf{i}', (x, y, 0.0), (hx, hy, h), 0.016, green, segs=5)
    for j, z in enumerate((0.45 * h, 0.7 * h)):
        s = 1 if j % 2 else -1
        k.beam(f'sl{i}{j}', (x, y, z), (x + s * 0.18, y - 0.04, z + 0.06), 0.11, 0.012, B('foliage.maple'))
    k.cyl(f'pet{i}', 0.16, 0.025, (hx, hy - 0.02, h), B('flower.yellow'), segs=10, rot=(90 - tilt, 0, 0))
    k.cyl(f'disc{i}', 0.08, 0.03, (hx, hy - 0.035, h), B('foliage.bark'), segs=8, rot=(90 - tilt, 0, 0))


def build(ctx):
    k = Kit(ctx)
    L, D = 1.6, 0.5
    k.box('soil', (L, D, 0.04), (0, 0, 0.02), B('foliage.mulch'), open=('-z',))
    k.box('edge', (L + 0.06, 0.04, 0.1), (0, -D / 2 - 0.02, 0.05), WOOD, open=('-z',))
    for s in (-1, 1):
        k.box(f'edge{s}', (0.04, D, 0.1), (s * (L / 2 + 0.01), 0, 0.05), WOOD, open=('-z',))
    sunflower(k, 0, -0.55, 0.1, 1.55, 15)
    sunflower(k, 1, 0.05, 0.12, 1.75, 5)
    sunflower(k, 2, 0.6, 0.08, 1.4, 22)
    for i, x in enumerate((-0.25, 0.35)):
        k.rod(f'hh{i}', (x, 0.15, 0.0), (x, 0.15, 1.3), 0.012, B('foliage.lime'), segs=4)
        for j in range(5):
            z = 0.55 + j * 0.16
            k.ball(f'hb{i}{j}', 0.075 - j * 0.008, (x + (0.03 if j % 2 else -0.03), 0.12, z), B('flower.pink'), segs=6,
                   rings=3)
        k.lump(f'hl{i}', (x, 0.15, 0.0), 0.16, 'foliage.oak', scale=(1, 1, 1.4), segs=6, rings=3, jitter=0.2, sag=0.0,
               floor=0.0)
    flowers(k, 'low0', (-0.4, -0.1, 0.04), 0.22, 6, ('flower.purple', 'flower.white'), h=0.22)
    flowers(k, 'low1', (0.35, -0.12, 0.04), 0.22, 6, ('flower.red', 'flower.yellow'), h=0.2)
    k.finish(dist=0.35, strength=0.5)
