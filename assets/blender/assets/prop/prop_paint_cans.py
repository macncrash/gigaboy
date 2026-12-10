"""prop_paint_cans — exterior painting in progress: gallon cans and a
five-gallon bucket on a drop cloth, one open with a brush across it, a
roller in its tray, drips down the sides. The wet paint is M_Siding (paint A
— pass the colour the house is being painted). 1.1 x 0.8 m. Origin = centre.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, SIDING, B  # noqa: E402


def can(k, name, x, y, r, h, label, open_=False, lid_color='metal.aluminium'):
    alu = ('M_Metal', 'metal.aluminium')
    k.cyl(name, r, h, (x, y, h / 2 + 0.01), alu, segs=10, open=('-z',))
    k.cyl(f'{name}_lb', r + 0.003, h * 0.45, (x, y, h * 0.45 + 0.01), B(label), segs=10, open=('-z', '+z'))
    if open_:
        k.cyl(f'{name}_pt', r - 0.01, 0.006, (x, y, h + 0.006), SIDING, segs=10, open=('-z',))
        k.box(f'{name}_dr', (0.03, 0.006, h * 0.4), (x + 0.02, y - r - 0.002, h * 0.78), SIDING, open=('+y',))
    else:
        k.cyl(f'{name}_lid', r + 0.004, 0.012, (x, y, h + 0.016), B(lid_color), segs=10, open=('-z',))
        k.box(f'{name}_dr', (0.025, 0.006, h * 0.25), (x - 0.03, y - r - 0.002, h * 0.86), SIDING, open=('+y',))
    k.tube(f'{name}_bail', [(x - r, y, h * 0.8), (x - r * 0.6, y, h + 0.07), (x + r * 0.6, y, h + 0.07), (x + r, y, h * 0.8)],
           0.004, ('M_Metal', 'metal.steel'), n=3)


def build(ctx):
    k = Kit(ctx)
    k.box('cloth', (1.15, 0.85, 0.01), (0, 0, 0.005), B('cloth.white'), open=('-z',))
    for i, (x, y) in enumerate(((-0.4, 0.2), (0.3, -0.25), (0.1, 0.3))):
        k.cyl(f'splat{i}', 0.05 + 0.02 * i, 0.004, (x, y, 0.011), SIDING, segs=6, open=('-z',))
    k.lathe('bucket', [(0.14, 0.01), (0.15, 0.36), (0.155, 0.37)], 12, B('trim.white'), at=(-0.3, 0.12, 0), cap_top=False,
            cap_bottom=False)
    k.cyl('bucketpaint', 0.145, 0.006, (-0.3, 0.12, 0.33), SIDING, segs=12, open=('-z',))
    k.box('bucketlbl', (0.18, 0.01, 0.12), (-0.3, 0.12 - 0.15, 0.2), B('hazard.orange'), rot=(-2, 0, 0), open=('+y',))
    can(k, 'c0', 0.05, 0.15, 0.085, 0.19, 'door.navy', open_=True)
    can(k, 'c1', 0.24, 0.2, 0.085, 0.19, 'hazard.red')
    can(k, 'c2', 0.16, 0.02, 0.06, 0.13, 'trim.white')
    k.cyl('lidoff', 0.088, 0.012, (0.22, -0.18, 0.017), B('metal.aluminium'), segs=10, open=('-z',))
    k.cyl('lidpaint', 0.06, 0.004, (0.22, -0.18, 0.025), SIDING, segs=8, open=('-z',))
    # brush across the open can
    k.beam('brushh', (-0.06, 0.15, 0.205), (0.2, 0.13, 0.21), 0.025, 0.015, B('wood.natural'))
    k.box('bristle', (0.06, 0.07, 0.02), (-0.08, 0.15, 0.206), SIDING)
    # roller tray + roller
    k.box('tray', (0.3, 0.38, 0.05), (-0.25, -0.22, 0.035), B('metal.aluminium'), open=('-z',))
    k.box('traypaint', (0.26, 0.18, 0.006), (-0.25, -0.3, 0.062), SIDING)
    k.cyl('roller', 0.04, 0.22, (-0.25, -0.12, 0.1), SIDING, segs=8, rot=(0, 90, 0))
    k.tube('frame', [(-0.13, -0.12, 0.1), (-0.11, -0.05, 0.12), (-0.11, 0.08, 0.13)], 0.006, ('M_Metal', 'metal.steel'), n=3)
    k.beam('grip', (-0.11, 0.08, 0.13), (-0.12, 0.22, 0.14), 0.03, 0.03, B('hazard.yellow'))
    k.finish(dist=0.25, strength=0.5)
