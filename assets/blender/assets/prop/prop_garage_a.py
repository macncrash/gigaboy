"""prop_garage_a — detached one-car garage, front gable, roll-up door.

3.6 m wide x 6.2 m deep, eave 2.55, ridge 3.9. Walls M_Siding (paint A —
match or contrast the house), roof M_Roof (paint C), everything else M_Base
(white trim, dark glass, concrete). The street side (-Y) carries the
sectional door: node `door_roll`, pivot at the top of the opening on the
door's front face — translate it +Z (or rotate about local X) to open; a dark
interior sits behind it. Side window on +X, side entry door on -X, gable
louvre, coach lamp. Origin = footprint centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, SIDING, ROOF, B  # noqa: E402

W, D, EAVE, RIDGE = 3.6, 6.2, 2.55, 3.9
DW, DH = 2.5, 2.15
FY = -D / 2


def window(k, name, x, y, z, w, h, face):
    """Wall window on a side wall (face = +1 for +X wall, -1 for -X)."""
    white, glass = B('trim.white'), B('glass.dark')
    k.box(f'{name}_fr', (0.06, w + 0.14, h + 0.14), (x + face * 0.03, y, z), white, bevel=0.01, open=(('-x',) if face > 0 else ('+x',)))
    k.box(f'{name}_gl', (0.02, w, h), (x + face * 0.065, y, z), glass, open=(('-x',) if face > 0 else ('+x',)))
    k.box(f'{name}_mv', (0.03, 0.04, h), (x + face * 0.075, y, z), white, open=(('-x',) if face > 0 else ('+x',)))
    k.box(f'{name}_mh', (0.03, w, 0.04), (x + face * 0.075, y, z), white, open=(('-x',) if face > 0 else ('+x',)))
    k.box(f'{name}_sill', (0.1, w + 0.22, 0.05), (x + face * 0.05, y, z - h / 2 - 0.08), white, bevel=0.01)


def build(ctx):
    k = Kit(ctx)
    white, conc, ink = B('trim.white'), B('concrete.foundation'), B('ink')
    # foundation band + walls (one pentagon prism along Y)
    k.box('found', (W + 0.06, D + 0.06, 0.16), (0, 0, 0.08), conc, open=('-z',))
    prof = [(-W / 2, 0.16), (W / 2, 0.16), (W / 2, EAVE), (0, RIDGE), (-W / 2, EAVE)]
    k.prism('walls', prof, D, (0, 0, 0), SIDING, axis='Y')
    # lap-siding shadow lines on the long sides (cheap strips)
    for i in range(1, 9):
        z = 0.16 + i * 0.26
        for s in (-1, 1):
            k.box(f'lap{s}{i}', (0.02, D - 0.1, 0.025), (s * (W / 2 + 0.008), 0, z), SIDING,
                  open=('-x',) if s > 0 else ('+x',))
    # corner boards + frieze
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f'cb{sx}{sy}', (0.12, 0.12, EAVE - 0.16), (sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), (EAVE + 0.16) / 2),
                  white, open=('-z', '+z'))
        k.box(f'frieze{sx}', (0.05, D, 0.16), (sx * (W / 2 + 0.02), 0, EAVE - 0.08), white, open=('-z',))
    # door opening: trim surround, dark interior, the door node
    k.box('jambL', (0.14, 0.08, DH + 0.07), (-DW / 2 - 0.07, FY - 0.03, 0.16 + (DH + 0.07) / 2 - 0.08), white, bevel=0.01)
    k.box('jambR', (0.14, 0.08, DH + 0.07), (DW / 2 + 0.07, FY - 0.03, 0.16 + (DH + 0.07) / 2 - 0.08), white, bevel=0.01)
    k.box('header', (DW + 0.42, 0.09, 0.18), (0, FY - 0.035, DH + 0.09), white, bevel=0.01)
    k.box('inside', (DW, 0.04, DH), (0, FY + 0.16, DH / 2), ink, open=('+y',))
    k.node('door_roll', pivot=(0, FY - 0.01, DH))
    k.box('door', (DW, 0.05, DH - 0.02), (0, FY + 0.015, DH / 2), white, bevel=0.012, node='door_roll')
    for i in range(1, 4):
        z = i * DH / 4
        k.box(f'seam{i}', (DW - 0.06, 0.012, 0.03), (0, FY - 0.012, z), B('trim.cream'), node='door_roll',
              open=('+y',))
    for i in range(4):
        x = -DW / 2 + DW / 8 + i * DW / 4
        k.box(f'lite{i}', (DW / 4 - 0.14, 0.014, 0.26), (x, FY - 0.012, DH * 0.86), B('glass.dark'),
              node='door_roll', open=('+y',))
    k.box('handle', (0.18, 0.03, 0.04), (0, FY - 0.02, 0.4), B('metal.steel'), node='door_roll')
    # gable louvre
    k.prism('louvre', [(-0.32, 0), (0.32, 0), (0, 0.42)], 0.05, (0, FY - 0.02, EAVE + 0.32), white, axis='Y')
    for i in range(3):
        k.box(f'slat{i}', (0.42 - i * 0.12, 0.02, 0.03), (0, FY - 0.05, EAVE + 0.4 + i * 0.09), B('ink'), open=('+y',))
    # coach lamp over the door
    k.box('lampback', (0.1, 0.03, 0.18), (DW / 2 + 0.07, FY - 0.09, DH + 0.36), B('ink'))
    k.cyl('lamp', 0.07, 0.2, (DW / 2 + 0.07, FY - 0.16, DH + 0.36), B('emit.lamp'), segs=6, r_top=0.085)
    k.cyl('lampcap', 0.1, 0.06, (DW / 2 + 0.07, FY - 0.16, DH + 0.49), B('ink'), segs=6, r_top=0.03)
    # side window (+X) and side door (-X)
    window(k, 'win', W / 2, 0.8, 1.45, 0.9, 0.75, 1)
    x = -W / 2
    k.box('sd_fr', (0.06, 0.98, 2.1), (x - 0.03, 1.6, 0.16 + 1.03), white, bevel=0.01, open=('+x',))
    k.box('sd', (0.03, 0.82, 1.98), (x - 0.06, 1.6, 0.16 + 0.99), B('door.teal'), open=('+x',))
    k.box('sd_gl', (0.02, 0.5, 0.5), (x - 0.08, 1.6, 1.75), B('glass.dark'), open=('+x',))
    k.box('sd_knob', (0.05, 0.05, 0.05), (x - 0.09, 1.3, 1.15), B('metal.chrome'))
    k.box('sd_step', (0.4, 1.0, 0.16), (x - 0.2, 1.6, 0.08), B('concrete.curb'), bevel=0.01, open=('-z',))
    # roof: two slopes, fascia boards, ridge cap
    k.gable('roof', -W / 2, W / 2, -D / 2, D / 2, EAVE, RIDGE, over=0.32, thick=0.1, mc=ROOF)
    slope = (RIDGE - EAVE) / (W / 2)
    for s in (-1, 1):
        for y in (-D / 2 - 0.34, D / 2 + 0.34):
            k.beam(f'rake{s}{y:.0f}', (s * (W / 2 + 0.34), y, EAVE - slope * 0.34 - 0.02), (0, y, RIDGE + 0.06), 0.06, 0.14,
                   white)
    k.beam('ridgecap', (0, -D / 2 - 0.34, RIDGE + 0.15), (0, D / 2 + 0.34, RIDGE + 0.15), 0.18, 0.07, ROOF)
    # apron slab with an oil stain, drain gutter
    k.box('apron', (W - 0.2, 0.9, 0.05), (0, FY - 0.45, 0.025), B('concrete.driveway'), bevel=0.012, open=('-z',))
    k.cyl('stain', 0.35, 0.01, (0.15, FY - 0.3, 0.053), B('asphalt.patch'), segs=7)
    k.finish(dist=0.9, strength=0.55)
