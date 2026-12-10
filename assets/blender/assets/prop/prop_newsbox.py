"""prop_newsbox — coin-op newspaper box on a pedestal, 1.05 m.

Body in paint slot A (classic red / blue / yellow boxes along a kerb from
one model), a chrome-framed front-page window on the door showing a
headline and photo block, a coin mechanism with a slot, a pull handle, a
sloped lid with a masthead strip, on a steel pedestal with a flat foot.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

BODY = ('M_Siding', 'hazard.red')
STEEL = ('M_Base', 'metal.steel')
CHROME = ('M_Metal', 'metal.chrome')
PAPER = ('M_Base', 'trim.white')
INK = ('M_Base', 'ink')
W, D = 0.5, 0.44
Z0, Z1 = 0.42, 1.0


def build(ctx):
    P = []
    P.append(b.bx('foot', (0.42, 0.42, 0.03), (0, 0, 0.015), STEEL, bevel=0.008))
    P.append(b.bx('stalk', (0.1, 0.1, Z0), (0, 0.02, Z0 / 2), STEEL, bevel=0.01))
    prof = [(-D / 2, Z0), (D / 2, Z0), (D / 2, Z1 + 0.03), (-D / 2 + 0.05, Z1 - 0.02), (-D / 2, Z1 - 0.05)]
    P.append(b.k.loft('body', [[b.Vector((x, y, z)) for y, z in prof] for x in (-W / 2, W / 2)], BODY,
                      cap_start=True, cap_end=True, bevel=0.015, sharp=30))
    P.append(b.bx('lid_strip', (W - 0.06, 0.2, 0.012), (0, 0.04, Z1 + 0.012), PAPER, bevel=0, rot=(-8, 0, 0)))
    # door window with a front page
    yf = -D / 2 - 0.01
    P.append(b.bx('frame', (W - 0.08, 0.02, 0.3), (0, yf, 0.79), CHROME, bevel=0.006))
    P.append(b.bx('page', (W - 0.13, 0.02, 0.25), (0, yf - 0.006, 0.79), PAPER, bevel=0))
    P.append(b.bx('headline', (W - 0.17, 0.02, 0.04), (0, yf - 0.009, 0.88), INK, bevel=0))
    P.append(b.bx('photo', (0.15, 0.02, 0.11), (-0.06, yf - 0.009, 0.76), ('M_Base', 'glass.dark'), bevel=0))
    for i in range(3):
        P.append(b.bx(f'col{i}', (0.12, 0.02, 0.012), (0.1, yf - 0.009, 0.8 - i * 0.03), INK, bevel=0))
    # coin box + handle
    P.append(b.bx('coin', (0.16, 0.05, 0.1), (0.1, yf - 0.01, 0.56), CHROME, bevel=0.01))
    P.append(b.bx('slot', (0.05, 0.01, 0.012), (0.1, yf - 0.036, 0.58), INK, bevel=0))
    P.append(b.bx('handle', (0.2, 0.04, 0.03), (-0.05, yf - 0.02, 0.62), CHROME, bevel=0.01))
    b.finish(P, rays=32, dist=0.25)
