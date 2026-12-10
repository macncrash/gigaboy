"""prop_flamingo — the plastic lawn flamingo, 0.9 m, on two wire legs.

Body side-on along Y (head at -Y), S-curved neck, black-tipped beak, wing
fold, steel wire legs with a knee. M_Base. Origin = between the feet.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    pink, deep = B('flower.pink'), B('cloth.pink')
    wire = ('M_Base', 'metal.steel')
    bz = 0.56
    k.ball('body', 0.11, (0, 0.04, bz), pink, segs=7, rings=4, scale=(0.85, 1.55, 0.9))
    k.ball('wing', 0.09, (0, 0.09, bz + 0.03), deep, segs=5, rings=3, scale=(1.05, 1.5, 0.6))
    k.prism('tail', [(0.14, bz + 0.0), (0.27, bz + 0.07), (0.25, bz + 0.03)], 0.08, (0, 0, 0), deep, axis='X')
    k.tube('neck', [(0, -0.1, bz + 0.05), (0, -0.16, bz + 0.15), (0, -0.1, bz + 0.25), (0, -0.07, bz + 0.3),
                    (0, -0.12, bz + 0.34)], 0.028, pink, n=5, r_end=0.024)
    k.ball('head', 0.045, (0, -0.14, bz + 0.345), pink, segs=5, rings=4, scale=(0.9, 1.2, 1))
    k.ball('eye', 0.012, (0.035, -0.15, bz + 0.36), B('ink'), segs=3, rings=2)
    k.ball('eye2', 0.012, (-0.035, -0.15, bz + 0.36), B('ink'), segs=3, rings=2)
    k.tube('beak', [(0, -0.17, bz + 0.34), (0, -0.215, bz + 0.32), (0, -0.225, bz + 0.29)], 0.016, B('trim.white'), n=4,
           r_end=0.01)
    k.tube('tip', [(0, -0.225, bz + 0.295), (0, -0.228, bz + 0.27)], 0.01, B('ink'), n=4, r_end=0.004)
    for s in (-1, 1):
        x = s * 0.025
        k.tube(f'leg{s}', [(x, 0.05, bz - 0.06), (x, 0.08, 0.3), (x * 1.2, 0.04, 0.0)], 0.006,
               wire, n=4)
    k.finish(dist=0.2, strength=0.4)
