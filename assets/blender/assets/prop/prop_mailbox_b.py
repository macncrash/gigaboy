"""prop_mailbox_b — brick pillar mailbox at the kerb.

0.56 m square brick column, 1.32 m to the top of its concrete cap and
finial; the mailbox is built in near the top with its arched door facing
the street (-Y) in M_Trim (paint B), a newspaper slot below, a white house
number plaque, a concrete plinth. Node `flag` (red, on the +X face of the
pillar beside the door; pivot at its hinge, rotate about local X — Blender
X — by -90 deg to raise it, as on prop_mailbox_a). Anchor `slot` at the door.
Origin = centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, TRIM, B  # noqa: E402

PW, PH = 0.56, 1.18


def arch(w, h, n=6, grow=0.0):
    r = w / 2 + grow
    side = h - w / 2
    return [(-r, -grow), (r, -grow)] + [(r * math.cos(math.pi * i / n), side + r * math.sin(math.pi * i / n))
                                       for i in range(n + 1)]


def build(ctx):
    k = Kit(ctx)
    conc = B('concrete.sidewalk')
    fy = -PW / 2
    k.box('plinth', (PW + 0.08, PW + 0.08, 0.12), (0, 0, 0.06), B('concrete.curb'), bevel=0.012, open=('-z',))
    k.box('pillar', (PW, PW, PH - 0.12), (0, 0, 0.12 + (PH - 0.12) / 2), ('M_Brick', 'masonry.brick'), open=('-z', '+z'))
    for z in (0.35, 0.58, 0.81):
        k.box(f'band{z}', (PW + 0.012, PW + 0.012, 0.014), (0, 0, z), B('concrete.curb'), open=('-z', '+z'))
    k.box('soldier', (PW + 0.03, PW + 0.03, 0.08), (0, 0, PH - 0.04), ('M_Brick', 'masonry.chimney'), open=('-z',))
    k.box('cap', (PW + 0.12, PW + 0.12, 0.07), (0, 0, PH + 0.035), conc, bevel=0.015)
    k.cyl('cap2', (PW + 0.02) * 0.62, 0.08, (0, 0, PH + 0.11), conc, segs=4, r_top=0.08, rot=(0, 0, 45), open=('-z',))
    k.ball('finial', 0.06, (0, 0, PH + 0.2), conc, segs=7, rings=4)
    # mailbox door (arched) set in the face, with frame + latch
    dz = 0.78
    k.prism('frame', arch(0.3, 0.34, grow=0.03), 0.03, (0, fy - 0.006, dz), TRIM, axis='Y')
    k.prism('door', arch(0.3, 0.34), 0.03, (0, fy - 0.02, dz), TRIM, axis='Y')
    k.box('latch', (0.05, 0.02, 0.04), (0, fy - 0.04, dz + 0.3), B('metal.chrome'))
    k.box('paper', (0.32, 0.02, 0.1), (0, fy - 0.006, 0.52), B('ink'), open=('+y',))
    k.box('plaque', (0.3, 0.02, 0.11), (0, fy - 0.008, 0.28), B('trim.white'), bevel=0.006, open=('+y',))
    for i in range(3):
        k.box(f'num{i}', (0.035, 0.006, 0.065), (-0.06 + i * 0.06, fy - 0.02, 0.28), B('ink'), open=('+y',))
    # flag on the +X face
    hinge = (PW / 2 + 0.012, fy + 0.12, dz + 0.12)
    k.node('flag', pivot=hinge)
    red = B('hazard.red')
    k.box('fl_arm', (0.012, 0.2, 0.025), (hinge[0], hinge[1] - 0.09, hinge[2]), red, node='flag')
    k.box('fl_plate', (0.012, 0.1, 0.08), (hinge[0], hinge[1] - 0.17, hinge[2] + 0.032), red, node='flag')
    k.anchor('slot', (0, fy - 0.04, dz + 0.15))
    k.finish(dist=0.35, strength=0.5)
