"""prop_bin_trash — dark green wheelie trash cart, 1.05 m, lid hinged at the back.

See _a6_bin.py for the build. Front (-Y) carries a lift-comb bar and a white
address sticker; wheels and handle at the back (+Y). Node `lid`: pivot on the
hinge, rotate about local X to open.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _a6_bin  # noqa: E402


def emblem(yf, tilt):
    z = 0.55
    return [K.box('sticker', (0.2, 0.012, 0.13), (0, yf(z) - 0.004, z), mc=('M_Base', 'trim.white'), rot=(tilt, 0, 0),
                  bevel=0.004, open=('+y',)),
            K.box('number', (0.12, 0.008, 0.035), (0, yf(z) - 0.01, z), mc=('M_Base', 'ink'), rot=(tilt, 0, 0),
                  open=('+y',))]


def build(ctx):
    _a6_bin.build_bin(ctx, 'trim.forest', 'trim.forest', emblem)
