"""prop_storm_drain — kerb inlet with a gutter grate.

Origin at the foot of the kerb face (street frame x = 4.0), front (-Y)
toward the road. A cast-iron grate set in a concrete apron in the gutter
(-Y side, 2 cm proud), and in the kerb itself a concrete inlet hood
(kerb height 0.14) with a dark throat opening facing the road and a
stencilled "NO DUMPING" stripe on its top. Lie flat; no collision needed.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

CONC = ('M_Base', 'concrete.curb')
APRON = ('M_Base', 'concrete.driveway')
IRON = ('M_Base', 'metal.steel')
DARK = ('M_Base', 'ink')


def build(ctx):
    P = []
    # gutter apron + grate
    P.append(b.bx('apron', (1.3, 0.62, 0.03), (0, -0.33, 0.005), APRON, bevel=0.01))
    P.append(b.bx('frame', (0.98, 0.46, 0.03), (0, -0.30, 0.02), IRON, bevel=0.008))
    P.append(b.bx('hole', (0.88, 0.36, 0.02), (0, -0.30, 0.028), DARK, bevel=0))
    for i in range(7):
        x = -0.39 + i * 0.13
        P.append(b.bx(f'bar{i}', (0.045, 0.36, 0.025), (x, -0.30, 0.035), IRON, bevel=0))
    P.append(b.bx('cross', (0.88, 0.04, 0.02), (0, -0.30, 0.042), IRON, bevel=0))
    # kerb inlet hood: concrete block flush with the kerb, throat facing -Y
    P.append(b.bx('hood', (1.6, 0.34, 0.12), (0, 0.17, 0.10), CONC, bevel=0.015))
    P.append(b.bx('lintel_l', (0.25, 0.34, 0.06), (0.68, 0.17, 0.03), CONC, bevel=0.01))
    P.append(b.bx('lintel_r', (0.25, 0.34, 0.06), (-0.68, 0.17, 0.03), CONC, bevel=0.01))
    P.append(b.bx('throat', (1.12, 0.2, 0.06), (0, 0.10, 0.03), DARK, bevel=0))
    P.append(b.bx('stencil', (0.7, 0.12, 0.01), (0, 0.14, 0.162), ('M_Base', 'trim.white'), bevel=0))
    P.append(b.bx('stencil2', (0.5, 0.03, 0.011), (0, 0.14, 0.163), ('M_Base', 'trim.navy'), bevel=0))
    b.finish(P, rays=24, dist=0.25)
