"""prop_utility_pole — creosoted wooden power pole, 10 m, with a crossarm.

Tapered dark pole with a weathered butt band and climbing-step bolts, a
2.4 m crossarm along X braced by two diagonal struts, three green-glass
pin insulators (L, centre top pin, R), a lower comms clamp with a cable
spool bracket, and a grey pole-top transformer can (node `var_transformer`,
optional) with its bushing and a fuse cutout.

Placement: model X is the crossarm. Put the pole UNROTATED (crossarm across
the road, three.js x) so wires run along the street between matching
anchors of neighbouring poles: `anchor_wire_L` (+X end), `anchor_wire_R`
(-X end), `anchor_wire_C` (top pin), `anchor_cable` (comms line, lower) and
`anchor_drop` (service drop to houses, on the pole axis).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _b6d_kit as b  # noqa: E402

POLE = ('M_Wood', 'foliage.bark')
ARM = ('M_Wood', 'foliage.mulch')
GLASS = ('M_Base', 'foliage.lime')
STEEL = ('M_Base', 'metal.steel')
CAN = ('M_Base', 'metal.aluminium')
ARM_Z = 9.15
TOP = 9.9
INS = [(0.035, 0.0), (0.078, 0.06), (0.07, 0.15), (0.0, 0.22)]


def build(ctx):
    P = []
    P.append(b.lathe('pole', [(0.165, 0.0), (0.155, 1.2), (0.15, 1.9), (0.118, TOP - 0.05), (0.10, TOP)], 8, POLE, sharp=50,
                     paints=[('foliage.mulch', lambda c, n: c.z < 1.0)]))
    # crossarm (along X) with braces
    P.append(b.bx('xarm', (2.4, 0.11, 0.12), (0, -0.17, ARM_Z), ARM, bevel=0.015))
    for sx in (1, -1):
        P.append(b.tube(f'brace{sx}', [(sx * 0.02, -0.13, ARM_Z - 0.62), (sx * 0.62, -0.13, ARM_Z - 0.05)],
                        0.022, STEEL, n=4))
    # insulators: pins on the arm (L, R, inner L, inner R) + a top pin
    pins = [(1.08, -0.17, ARM_Z + 0.06), (-1.08, -0.17, ARM_Z + 0.06), (0.55, -0.17, ARM_Z + 0.06)]
    for i, (x, y, z) in enumerate(pins):
        P.append(b.lathe(f'ins{i}', INS, 6, GLASS, at=(x, y, z), sharp=60))
    P.append(b.bx('toppin', (0.05, 0.05, 0.25), (0, 0, TOP + 0.1), STEEL, bevel=0))
    P.append(b.lathe('ins_top', INS, 6, GLASS, at=(0, 0, TOP + 0.2), sharp=60))
    # comms clamp + drop bracket (rings round the pole)
    P.append(b.bx('cable_arm', (0.08, 0.32, 0.06), (0, -0.25, 6.4), STEEL, bevel=0))
    P.append(b.lathe('drop_ring', [(0.14, 7.05), (0.14, 7.15)], 8, STEEL, cap_top=False, sharp=60))
    P.append(b.cy('drop_spool', 0.06, 0.12, (0, 0.2, 7.1), GLASS, segs=6))
    # climbing-step bolts, alternating sides, from 2.4 m up
    for i in range(3):
        z = 2.6 + i * 0.6
        sx = 1 if i % 2 else -1
        P.append(b.bx(f'step{i}', (0.22, 0.03, 0.03), (sx * 0.2, 0, z), STEEL, bevel=0))
    # pole tag plate
    P.append(b.bx('tag', (0.12, 0.02, 0.16), (0, -0.155, 1.8), ('M_Base', 'hazard.yellow'), bevel=0))
    lod0 = b.finish(P, rays=32, dist=0.6)

    # transformer can on a bracket, on +Y side below the arm (optional part)
    T = []
    tz = 7.85
    T.append(b.bx('t_bracket', (0.1, 0.26, 0.7), (0, 0.19, tz), STEEL, bevel=0))
    T.append(b.lathe('t_can', [(0.25, tz - 0.42), (0.27, tz - 0.38), (0.27, tz + 0.32), (0.25, tz + 0.36),
                               (0.0, tz + 0.42)], 8, CAN, at=(0, 0.52, 0), cap_bottom=True,
                     sharp=45))
    T.append(b.lathe('t_bush', [(0.045, 0.0), (0.05, 0.08), (0.0, 0.15)], 5, GLASS,
                     at=(0, 0.48, tz + 0.40), sharp=60))
    T.append(b.bx('t_cutout', (0.05, 0.05, 0.36), (0.22, -0.12, ARM_Z - 0.3), GLASS, bevel=0))
    T.append(b.tube('t_lead', [(0, 0.48, tz + 0.55), (0.1, 0.2, ARM_Z - 0.1), (0.22, -0.1, ARM_Z - 0.1)],
                    0.012, STEEL, n=4))
    var = b.finish(T, name='var_transformer', rays=24, dist=0.4)
    kv.attach(var, lod0)

    gb.anchor('wire_L', (1.08, -0.17, ARM_Z + 0.2))
    gb.anchor('wire_R', (-1.08, -0.17, ARM_Z + 0.2))
    gb.anchor('wire_C', (0, 0, TOP + 0.36))
    gb.anchor('cable', (0, -0.42, 6.4))
    gb.anchor('drop', (0, 0.2, 7.1))
