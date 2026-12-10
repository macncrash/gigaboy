"""prop_satdish — satellite TV dish on a wall bracket, aimed up at the sky.

Origin = the bottom of the wall plate, on the WALL FACE (y = 0); the dish
reaches 0.75 out from the wall. Mount it under an eave or on a gable end
at 2.5-5 m, facing away from the wall. Dish 0.62 m, white M_Base; bracket
and LNB arm M_Metal; a cable drops to the plate.
"""
import math
import os
import sys
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402

TILT = 35.0


def build(ctx):
    k = Kit(ctx)
    steel = ('M_Metal', 'metal.aluminium')
    white = B('trim.white')
    k.box('plate', (0.18, 0.02, 0.28), (0, -0.01, 0.14), steel, bevel=0.006)
    k.beam('arm', (0, -0.02, 0.2), (0, -0.4, 0.2), 0.045, 0.045, steel)
    k.beam('strut', (0, -0.02, 0.05), (0, -0.3, 0.19), 0.03, 0.03, steel)
    th = math.radians(90 - TILT)
    Rx = Matrix.Rotation(th, 4, 'X')
    n = (Rx @ Vector((0, 0, 1))).normalized()          # dish axis: out from the wall and up
    d = (Rx @ Vector((0, -1, 0))).normalized()         # in-plane 'down'
    c = Vector((0, -0.47, 0.5))
    R = 0.31
    k.rod('mast', (0, -0.4, 0.18), tuple(c - n * 0.03), 0.025, steel, segs=6)
    # dish: a shallow shell built around +Z, then turned onto the axis
    k.lathe('dish', [(0.0, 0.0), (R * 0.5, 0.012), (R, 0.05), (R + 0.012, 0.045), (R * 0.5, -0.004), (0.0, -0.016)],
            12, white, cap_top=False)
    k.P[-1].data.transform(Matrix.Translation(c) @ Rx)
    f = c + n * 0.4
    b = c + d * R * 0.9
    k.rod('feedarm', tuple(b + n * 0.03), tuple(f - n * 0.04), 0.012, steel, segs=5)
    k.box('lnb', (0.06, 0.07, 0.12), (0, 0, 0), B('metal.steel'), M=Matrix.Translation(f) @ Rx)
    k.cyl('lnbhorn', 0.035, 0.05, (0, 0, 0), white, segs=8, M=Matrix.Translation(f - n * 0.075) @ Rx)
    k.tube('cable', [tuple(b + n * 0.05), (0.03, -0.42, 0.2), (0.05, -0.03, 0.15), (0.05, -0.03, 0.0)],
           0.008, B('ink'), n=4)
    k.finish(dist=0.25, strength=0.45)
