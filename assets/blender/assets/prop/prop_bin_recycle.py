"""prop_bin_recycle — blue wheelie recycling cart, 1.05 m, lid hinged at the back.

See _a6_bin.py for the build. Front (-Y) carries a lift-comb bar and a white
chasing-arrows triangle; wheels and handle at the back (+Y). Node `lid`:
pivot on the hinge, rotate about local X to open.
"""
import os
import sys
import math
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh, kit_house as K  # noqa: E402
import _a6_bin  # noqa: E402


def emblem(yf, tilt):
    """Three white bars in a triangle, each with an arrow-head notch."""
    z0, r = 0.52, 0.085
    out = []
    WH = ('M_Base', 'trim.white')
    for i in range(3):
        a = math.radians(90 + 120 * i + 60)
        cx, cz = math.cos(a) * r * 0.5, math.sin(a) * r * 0.5
        o = mesh.box(f'arrow{i}', (0.12, 0.012, 0.028), (0, 0, 0), mat=WH[0], color=WH[1])
        K._drop(o, ('+y',))
        rot = Matrix.Rotation(math.radians(-(120 * i + 60 + 90) + 90), 4, 'Y')
        o.data.transform(Matrix.Translation((cx, yf(z0 + cz) - 0.004, z0 + cz)) @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ rot)
        out.append(K._place(o, K.I4, 0.0))
        tip = mesh.cyl(f'tip{i}', 0.03, 0.012, (0, 0, 0), mat=WH[0], color=WH[1], segs=3, rot=(90, 0, 0))
        tip.data.transform(tip.matrix_basis)
        tip.matrix_basis = K.I4.copy()
        b = math.radians(90 + 120 * i)
        tx, tz = math.cos(b) * r, math.sin(b) * r
        tip.data.transform(Matrix.Translation((tx, yf(z0 + tz) - 0.004, z0 + tz)) @ Matrix.Rotation(math.radians(tilt), 4, 'X')
                           @ Matrix.Rotation(math.radians(-(120 * i)), 4, 'Y'))
        out.append(K._place(tip, K.I4, 0.0))
    return out


def build(ctx):
    _a6_bin.build_bin(ctx, 'paint.van_stripe', 'paint.van_stripe', emblem)
