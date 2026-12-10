"""prop_ac_unit — central-air condenser beside a house wall.

Origin = on the ground at the WALL FACE (y = 0), centred on the unit; the
unit stands on a concrete pad 0.12 m out from the wall and faces -Y. The
refrigerant line set and the electrical whip run back to the wall and up to
a disconnect box at 1.1 m. 0.95 wide, 1.2 high (box), 1.05 deep with pad.
M_Base (casing, pad, pipes) + M_Metal (fan guard).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    W, H = 0.76, 0.74
    cy = -0.12 - 0.48
    case, fins, dark = B('metal.aluminium'), B('metal.steel'), B('ink')
    k.box('pad', (0.95, 0.95, 0.08), (0, cy, 0.04), B('concrete.curb'), bevel=0.015, open=('-z',))
    k.box('fins', (W - 0.04, W - 0.04, H - 0.14), (0, cy, 0.08 + 0.06 + (H - 0.14) / 2), fins, open=('-z', '+z'))
    k.box('base', (W, W, 0.07), (0, cy, 0.08 + 0.035), case, bevel=0.01, open=('-z',))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f'cor{sx}{sy}', (0.07, 0.07, H - 0.12), (sx * (W / 2 - 0.035), cy + sy * (W / 2 - 0.035), 0.08 + H / 2),
                  case, open=('-z', '+z'))
    # grille rings on the fin faces
    for i in range(4):
        z = 0.24 + i * 0.13
        k.box(f'gr{i}', (W - 0.02, W - 0.02, 0.012), (0, cy, z), case, open=('-z', '+z'))
    k.box('top', (W + 0.02, W + 0.02, 0.06), (0, cy, 0.08 + H - 0.03), case, bevel=0.012)
    # fan: dark well, blades, guard ring + spokes
    zt = 0.08 + H
    k.cyl('well', 0.3, 0.01, (0, cy, zt + 0.002), dark, segs=12, open=('-z',))
    for i in range(3):
        a = 120 * i + 15
        k.box(f'blade{i}', (0.22, 0.08, 0.01), (math.cos(math.radians(a)) * 0.13, cy + math.sin(math.radians(a)) * 0.13,
                                               zt + 0.01), B('metal.steel'), rot=(12, 0, a))
    k.cyl('hub', 0.05, 0.04, (0, cy, zt + 0.02), B('metal.steel'), segs=8)
    k.cyl('ring', 0.31, 0.025, (0, cy, zt + 0.03), ('M_Metal', 'metal.steel'), segs=12, open=('-z',))
    for i in range(4):
        a = math.radians(45 * i)
        k.beam(f'spoke{i}', (math.cos(a) * 0.3, cy + math.sin(a) * 0.3, zt + 0.045), (-math.cos(a) * 0.3,
               cy - math.sin(a) * 0.3, zt + 0.045), 0.012, 0.012, ('M_Metal', 'metal.steel'))
    # service panel + label
    k.box('panel', (0.012, 0.22, 0.3), (W / 2 + 0.004, cy + 0.2, 0.5), case, open=('-x',))
    k.box('label', (0.006, 0.12, 0.08), (0, cy - W / 2 - 0.004, 0.62), B('trim.white'), open=('+y',))
    # line set to the wall and up
    copper, insul = B('roof.terracotta'), B('rubber')
    k.tube('suction', [(W / 2 - 0.1, cy + 0.2, 0.2), (W / 2 - 0.1, -0.06, 0.2), (W / 2 - 0.1, -0.05, 0.6)], 0.025, insul,
           n=6)
    k.tube('liquid', [(W / 2 - 0.18, cy + 0.2, 0.17), (W / 2 - 0.18, -0.05, 0.17), (W / 2 - 0.18, -0.04, 0.6)], 0.009,
           copper, n=5)
    k.box('discon', (0.2, 0.1, 0.28), (-0.3, -0.05, 1.1), B('concrete.sidewalk'), bevel=0.01)
    k.tube('whip', [(-0.3, -0.05, 0.96), (-0.3, -0.14, 0.6), (-0.3, cy + W / 2 - 0.1, 0.45)], 0.015, B('ink'), n=5)
    k.finish(dist=0.4, strength=0.5)
