"""prop_yard_sign — corrugated-plastic lawn sign on an H wire stake
(campaign / "for sale" / "lawn care by..." / "proud parent of"). The panel
edge and top band are M_CarPaint (paint A — the sign's colour), white field
with bold black lettering bars on the street face (-Y). 0.6 x 0.7 m. Origin
= centre between the stake legs on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    z0, z1 = 0.28, 0.7
    k.box('panel', (0.6, 0.012, z1 - z0), (0, 0, (z0 + z1) / 2), PLASTIC)
    k.box('field', (0.56, 0.002, 0.25), (0, -0.007, z0 + 0.15), B('trim.white'), open=('+y', '-x', '+x', '-z', '+z'))
    for i, (w, z) in enumerate(((0.44, z0 + 0.22), (0.3, z0 + 0.12), (0.22, z0 + 0.05))):
        k.box(f'txt{i}', (w, 0.002, 0.045 if i == 0 else 0.03), (0, -0.0085, z), B('ink'),
              open=('+y', '-x', '+x', '-z', '+z'))
    k.box('band', (0.5, 0.002, 0.06), (0, -0.007, z1 - 0.06), B('trim.white'), open=('+y', '-x', '+x', '-z', '+z'))
    k.box('back', (0.56, 0.002, 0.38), (0, 0.007, (z0 + z1) / 2), B('trim.white'), open=('-y', '-x', '+x', '-z', '+z'))
    wire = B('metal.steel')
    for s in (-1, 1):
        k.ribbon(f'leg{s}', (s * 0.2, 0, 0.0), (s * 0.2, 0, z0 + 0.12), 0.008, 0.008, wire)
    k.ribbon('cross', (-0.2, 0.0, 0.22), (0.2, 0.0, 0.22), 0.008, 0.008, wire)
    k.finish(dist=0.15, strength=0.35)
