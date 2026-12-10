"""prop_hose_reel — garden hose reel cart, hose wound on and a length
trailing across the grass to a spray nozzle. 0.6 wide, 0.85 high.
Green hose M_Base, frame M_Metal (dark), wheels. Origin = cart centre.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    frame = ('M_Metal', 'metal.steel')
    hose = B('foliage.lime')
    zc = 0.42
    for s in (-1, 1):
        x = s * 0.25
        k.tube(f'side{s}', [(x, -0.2, 0.08), (x, 0.0, zc), (x, 0.22, 0.1)], 0.016, frame, n=5)
        k.cyl(f'disc{s}', 0.24, 0.02, (s * 0.2, 0, zc), frame, segs=10, rot=(0, 90, 0))
        k.tube(f'hdl{s}', [(x, 0.0, zc), (x, 0.08, 0.7), (x, 0.06, 0.85)], 0.016, frame, n=5)
    k.rod('hbar', (-0.25, 0.06, 0.85), (0.25, 0.06, 0.85), 0.02, B('ink'))
    k.rod('axle', (-0.28, -0.2, 0.08), (0.28, -0.2, 0.08), 0.01, frame)
    for s in (-1, 1):
        k.wheel(f'w{s}', 0.08, 0.04, (s * 0.29, -0.2, 0.08), segs=8, hub=B('trim.white'))
        k.box(f'foot{s}', (0.04, 0.06, 0.02), (s * 0.25, 0.22, 0.01), B('ink'))
    # wound hose: drum + three proud coils
    k.cyl('drum', 0.16, 0.38, (0, 0, zc), hose, segs=12, rot=(0, 90, 0))
    for i in range(4):
        k.cyl(f'coil{i}', 0.18, 0.05, (-0.15 + i * 0.1, 0, zc), hose, segs=12, rot=(0, 90, 0), open=('-z', '+z'))
    # trailing hose to the nozzle
    pts = [(0.12, -0.15, zc - 0.13), (0.2, -0.3, 0.04), (0.3, -0.6, 0.02), (0.15, -0.95, 0.02), (-0.2, -1.1, 0.02),
           (-0.45, -0.95, 0.02)]
    k.tube('trail', pts, 0.018, hose, n=5)
    k.rod('nozzle', (-0.45, -0.95, 0.025), (-0.55, -0.85, 0.03), 0.025, B('hazard.yellow'), segs=6)
    k.box('trigger', (0.03, 0.08, 0.06), (-0.5, -0.9, 0.06), B('ink'), rot=(0, 0, 45))
    k.finish(dist=0.3, strength=0.5)
