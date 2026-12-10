"""prop_meter_box — the utility corner of a house wall: electric meter with
its glass dome on a socket box, conduit down into the ground and up to the
eave, and a gas meter with its riser pipes below.

Origin = on the ground at the WALL FACE (y = 0); everything stands proud of
the wall by < 0.3 m. 0.8 wide, 2.4 tall (conduit). M_Base + M_Metal + M_Glass.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    grey = ('M_Metal', 'metal.aluminium')
    # electric: socket box, dome meter, conduit
    ex = 0.18
    k.box('socket', (0.3, 0.12, 0.44), (ex, -0.06, 1.5), grey, bevel=0.012)
    k.cyl('ring', 0.115, 0.03, (ex, -0.135, 1.53), grey, segs=12, rot=(90, 0, 0))
    k.cyl('dome', 0.1, 0.1, (ex, -0.2, 1.53), ('M_Glass', 'glass.day'), segs=12, rot=(90, 0, 0), r_top=0.085)
    k.cyl('face', 0.075, 0.012, (ex, -0.19, 1.53), B('trim.white'), segs=10, rot=(90, 0, 0))
    k.box('dial', (0.09, 0.006, 0.025), (ex, -0.198, 1.55), B('ink'))
    k.rod('cond_dn', (ex, -0.04, 1.28), (ex, -0.04, 0.0), 0.025, grey, segs=6)
    k.rod('cond_up', (ex, -0.04, 1.72), (ex, -0.04, 2.4), 0.03, grey, segs=6)
    for z in (0.5, 2.05):
        k.box(f'strap{z}', (0.08, 0.02, 0.03), (ex, -0.075, z), grey)
    k.box('tag', (0.1, 0.01, 0.05), (ex, -0.125, 1.34), B('hazard.yellow'))
    # gas: riser out of the ground, regulator, meter body, outlet into the wall
    gx = -0.22
    yellow = B('hazard.yellow')
    k.tube('riser', [(gx - 0.1, -0.2, 0.0), (gx - 0.1, -0.2, 0.35), (gx - 0.1, -0.2, 0.62)], 0.022, yellow, n=6)
    k.cyl('reg', 0.07, 0.07, (gx - 0.1, -0.2, 0.42), B('metal.steel'), segs=8)
    k.box('gmeter', (0.3, 0.2, 0.34), (gx + 0.06, -0.2, 0.75), B('concrete.sidewalk'), bevel=0.025)
    k.box('gface', (0.16, 0.01, 0.1), (gx + 0.06, -0.305, 0.8), B('trim.white'))
    k.tube('inlet', [(gx - 0.1, -0.2, 0.62), (gx - 0.1, -0.2, 0.95), (gx - 0.02, -0.2, 0.95)], 0.02, yellow, n=6)
    k.tube('outlet', [(gx + 0.16, -0.2, 0.95), (gx + 0.25, -0.2, 0.95), (gx + 0.25, -0.2, 0.5), (gx + 0.25, 0.0, 0.5)],
           0.02, yellow, n=6)
    k.finish(dist=0.3, strength=0.5)
