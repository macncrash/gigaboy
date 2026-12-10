"""prop_doghouse — gabled backyard doghouse with an arched door, name board,
food bowl and a chewed ball. Walls M_Siding (paint A, match the house),
roof M_Roof (paint C), white trim / bowl in M_Base. Faces -Y; ~0.9 x 1.15.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, SIDING, ROOF, B  # noqa: E402

W, D, WALL, RIDGE, FLOOR = 0.78, 0.95, 0.58, 0.95, 0.09


def arch(w, h, n=6):
    r = w / 2
    pts = [(-r, 0), (r, 0)]
    for i in range(n + 1):
        a = math.pi * i / n
        pts.append((r * math.cos(a), h - r + r * math.sin(a)))
    return pts


def build(ctx):
    k = Kit(ctx)
    white = B('trim.white')
    # skids + floor
    for x in (-W / 2 + 0.06, W / 2 - 0.06):
        k.box(f'skid{x:.1f}', (0.07, D + 0.06, FLOOR), (x, 0, FLOOR / 2), B('wood.deck'), bevel=0.01, open=('-z',))
    # body: pentagon prism along Y
    prof = [(-W / 2, FLOOR), (W / 2, FLOOR), (W / 2, WALL), (0, RIDGE), (-W / 2, WALL)]
    k.prism('body', prof, D, (0, 0, 0), SIDING, axis='Y', bevel=0.012)
    # corner boards + gable trim
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f'cb{sx}{sy}', (0.05, 0.05, WALL - FLOOR), (sx * (W / 2 - 0.012), sy * (D / 2 - 0.012),
                  (WALL + FLOOR) / 2), white, open=('-z', '+z'))
    k.box('sill', (W + 0.04, D + 0.04, 0.04), (0, 0, FLOOR + 0.02), white, bevel=0.01, open=('-z',))
    # door: white arched frame, dark opening proud of it
    k.prism('door_rim', arch(0.4, 0.5), 0.03, (0, -D / 2 - 0.01, FLOOR + 0.02), white, axis='Y')
    k.prism('door_hole', arch(0.31, 0.44), 0.02, (0, -D / 2 - 0.022, FLOOR + 0.03), B('ink'), axis='Y')
    # name board over the door
    k.box('board', (0.3, 0.025, 0.09), (0, -D / 2 - 0.012, 0.73), B('wood.natural'), bevel=0.008, open=('+y',))
    for i in range(4):
        k.box(f'ltr{i}', (0.035, 0.01, 0.045), (-0.075 + i * 0.05, -D / 2 - 0.026, 0.73), B('ink'),
              open=('+y', '-z', '+z', '-x', '+x'))
    # roof
    k.gable('roof', -W / 2, W / 2, -D / 2, D / 2, WALL, RIDGE, over=0.1, thick=0.05, mc=ROOF)
    k.beam('ridge', (0, -D / 2 - 0.11, RIDGE + 0.065), (0, D / 2 + 0.11, RIDGE + 0.065), 0.06, 0.05, ROOF)
    # bowl + bone + ball
    k.lathe('bowl', [(0.1, 0.0), (0.12, 0.06), (0.1, 0.065), (0.085, 0.03)], 8, B('hazard.red'), at=(-0.28, -0.75, 0),
            cap_top=True)
    k.cyl('food', 0.088, 0.01, (-0.28, -0.75, 0.045), B('foliage.bark'), segs=8, open=('-z',))
    k.ball('ball', 0.055, (0.3, -0.68, 0.055), B('hazard.yellow'), segs=7, rings=4)
    k.beam('bone', (0.05, -0.8, 0.022), (0.2, -0.86, 0.022), 0.03, 0.03, B('trim.cream'))
    for i, p in enumerate(((0.05, -0.8), (0.2, -0.86))):
        k.beam(f'knob{i}', (p[0] - 0.012, p[1] - 0.035, 0.024), (p[0] + 0.012, p[1] + 0.035, 0.024), 0.045, 0.045,
               B('trim.cream'))
    k.finish(dist=0.35)
