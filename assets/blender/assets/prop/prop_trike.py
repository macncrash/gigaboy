"""prop_trike — child's tricycle left on the drive or lawn.

0.8 m long, 0.6 high. Frame M_CarPaint (paint A: red, teal, pink...),
white plastic step, black tyres, white bars with tassels. Front wheel with
pedals at -Y. Origin = footprint centre on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    white = B('trim.white')
    fy, fr = -0.3, 0.19          # front axle y, radius
    ry, rr = 0.24, 0.12          # rear axle
    k.wheel('fw', fr, 0.06, (0, fy, fr), segs=10, hub=white)
    for s in (-1, 1):
        k.wheel(f'rw{s}', rr, 0.05, (s * 0.22, ry, rr), segs=10, hub=white)
    k.rod('raxle', (-0.25, ry, rr), (0.25, ry, rr), 0.012, B('metal.steel'))
    # pedals on the front hub
    for s in (-1, 1):
        k.box(f'crank{s}', (0.015, 0.03, 0.1), (s * 0.05, fy, fr + s * 0.045), B('metal.steel'))
        k.box(f'pedal{s}', (0.07, 0.05, 0.025), (s * 0.085, fy, fr + s * 0.09), B('ink'))
    # fork + steering column + bars
    for s in (-1, 1):
        k.rod(f'fork{s}', (s * 0.04, fy, fr), (s * 0.025, fy + 0.03, 0.42), 0.014, PLASTIC)
    k.rod('column', (0, fy + 0.03, 0.4), (0, fy + 0.06, 0.56), 0.02, PLASTIC)
    k.rod('bars', (-0.2, fy + 0.09, 0.6), (0.2, fy + 0.09, 0.6), 0.014, white)
    k.rod('stem', (0, fy + 0.06, 0.55), (0, fy + 0.09, 0.6), 0.016, white)
    for s in (-1, 1):
        k.rod(f'grip{s}', (s * 0.12, fy + 0.09, 0.6), (s * 0.21, fy + 0.09, 0.6), 0.022, B('cloth.pink'))
        for j in range(3):
            k.ribbon(f'tas{s}{j}', (s * 0.215, fy + 0.09, 0.6), (s * (0.24 + 0.02 * j), fy + 0.09 + (j - 1) * 0.02, 0.47),
                     0.012, 0.004, B(('hazard.yellow', 'cloth.pink', 'cloth.teal')[j]))
    # main frame: head down and back to the rear axle, a step platform
    k.tube('frame', [(0, fy + 0.04, 0.42), (0, -0.12, 0.3), (0, 0.08, 0.24), (0, ry - 0.02, rr + 0.04)], 0.028, PLASTIC,
           n=7)
    k.box('step', (0.42, 0.16, 0.03), (0, ry + 0.02, rr + 0.03), white, bevel=0.01)
    for s in (-1, 1):
        k.box(f'fender{s}', (0.06, 0.16, 0.025), (s * 0.22, ry, 2 * rr + 0.015), PLASTIC)
    # seat post + saddle
    k.rod('post', (0, 0.0, 0.25), (0, 0.04, 0.36), 0.018, PLASTIC)
    k.box('seat', (0.17, 0.2, 0.05), (0, 0.04, 0.39), B('ink'), bevel=0.02)
    k.box('back', (0.15, 0.03, 0.08), (0, 0.13, 0.44), B('ink'), rot=(-12, 0, 0))
    k.finish(dist=0.2, strength=0.5)
