"""prop_electrical_box — green utility pedestal cabinet, 1.15 m.

The kind of box a utility drops on every second park strip: a sloped-top
steel cabinet on a concrete pad, double doors with a handle and padlock
facing -Y, louvre vents on both ends, a warning sticker and a utility
number plate. Slightly scuffed concrete pad.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

GREEN = ('M_Base', 'trim.forest')
PAD = ('M_Base', 'concrete.foundation')
STEEL = ('M_Base', 'metal.steel')
CHROME = ('M_Metal', 'metal.chrome')
YEL = ('M_Base', 'hazard.yellow')
W, D, H = 0.9, 0.52, 1.05


def build(ctx):
    P = []
    P.append(b.bx('pad', (W + 0.3, D + 0.3, 0.1), (0, 0, 0.05), PAD, bevel=0.02))
    prof = [(-D / 2, 0.1), (D / 2, 0.1), (D / 2, H), (0.05, H + 0.08), (-D / 2, H + 0.02)]
    P.append(b.k.loft('body', [[b.Vector((x, y, z)) for (y, z) in prof] for x in (-W / 2, W / 2)], GREEN,
                      cap_start=True, cap_end=True, bevel=0.015, sharp=30))
    P.append(b.bx('plinth', (W + 0.04, D + 0.04, 0.08), (0, 0, 0.14), STEEL, bevel=0.01))
    # doors
    for sx in (1, -1):
        P.append(b.bx(f'door{sx}', (W / 2 - 0.05, 0.02, H - 0.25), (sx * W / 4, -D / 2 - 0.01, 0.6), GREEN,
                      bevel=0.008))
    P.append(b.bx('seam', (0.012, 0.025, H - 0.25), (0, -D / 2 - 0.014, 0.6), STEEL, bevel=0))
    P.append(b.bx('handle', (0.03, 0.05, 0.16), (0.06, -D / 2 - 0.035, 0.68), CHROME, bevel=0.008))
    P.append(b.bx('lock', (0.05, 0.03, 0.06), (-0.06, -D / 2 - 0.03, 0.68), CHROME, bevel=0.008))
    P.append(b.bx('sticker', (0.2, 0.01, 0.13), (-W / 4, -D / 2 - 0.025, 0.88), YEL, bevel=0))
    P.append(b.glyphs('warn', 'DANGER', -W / 4, 0.86, 0.035, -D / 2 - 0.031, ('M_Base', 'ink')))
    P.append(b.bx('number', (0.14, 0.01, 0.06), (W / 4, -D / 2 - 0.025, 0.9), ('M_Base', 'trim.white'), bevel=0))
    # end louvres
    for sx in (1, -1):
        for i in range(3):
            P.append(b.bx(f'louvre{sx}{i}', (0.02, 0.3, 0.03), (sx * (W / 2 + 0.01), 0, 0.55 + i * 0.09), STEEL,
                          bevel=0))
    b.finish(P, rays=32, dist=0.3)
