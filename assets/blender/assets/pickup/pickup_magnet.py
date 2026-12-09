"""pickup_magnet — Magnet: a fat red horseshoe magnet with chrome pole tips,
standing upright with the poles down.

Origin at the centre of the object (it floats and spins above the road).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

RED = ('M_Base', 'hazard.red')
TIP = ('M_Metal', 'metal.chrome')
RO, RI, CZ = 0.29, 0.115, 0.01   # outer / inner radius, arc centre height
LEG = -0.155                      # where the red stops and the tips begin
BOT = -0.29


def build(ctx):
    outer = A.arc(0, CZ, RO, 0, 180, 7)
    inner = A.arc(0, CZ, RI, 180, 0, 5)
    prof = [(RO, LEG)] + outer + [(-RO, LEG), (-RI, LEG)] + inner + [(RI, LEG)]
    P = [A.slab('horseshoe', prof, 0.17, RED, bevel=0.02, sharp=30.0)]
    w = RO - RI
    for s in (-1, 1):
        x = s * (RO + RI) / 2
        P.append(A.box(f'tip{"LR"[s > 0]}', (w + 0.004, 0.174, LEG - BOT + 0.02), (x, 0, (LEG + BOT) / 2 + 0.01), TIP, bevel=0.02, open=('+z',)))
    A.report('magnet', P)
    A.ao(P, dist=0.12, strength=0.4)
    mesh.join(P, 'lod0')
