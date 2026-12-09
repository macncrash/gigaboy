"""pickup_energy — Energy Drink power-up: a chunky white energy-drink can
with aluminium ends, a cyan band and a glowing cyan lightning bolt on the
front and back (it spins, so both sides carry the icon).

Origin at the centre of the object (it floats and spins above the road).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

CAN = ('M_Base', 'cloth.white')
ALU = ('M_Metal', 'metal.aluminium')
BOLT = ('M_Emit', 'paint.player_cyan')
R = 0.137
H = 0.35


def bolt(name, M):
    # lightning bolt, front face toward -Y, standing proud of the can face
    pts = [(-0.025, 0.235), (0.08, 0.235), (0.03, 0.045), (0.088, 0.045),
           (-0.05, -0.24), (-0.008, -0.035), (-0.07, -0.035)]
    return A.slab(name, pts, 0.03, BOLT, M=M, back=False, wrap=R, proud=0.01)


def build(ctx):
    prof = [(0.098, -H), (0.128, -H + 0.026), (R, -H + 0.06), (R, 0.13), (R, 0.215),
            (0.126, 0.262), (0.1, 0.318), (0.1, H)]
    can = A.lathe('can', prof, 12, CAN, sharp=35.0,
                  bands={3: 'paint.player_cyan'},
                  mats={0: ALU, 1: ALU, 5: ALU, 6: ALU, 'cap0': ALU, 'cap1': ALU})
    P = [can,
         bolt('bolt_f', A.I4),
         bolt('bolt_b', A.rot(rz=180)),
         A.box('tab', (0.07, 0.035, 0.012), (0.0, -0.02, H + 0.004), ALU, open=('-z',))]
    A.report('energy', P)
    A.ao(P, dist=0.12, strength=0.45)
    mesh.join(P, 'lod0')
