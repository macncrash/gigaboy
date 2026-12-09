"""prop_crossing_signal — US-style railroad crossing signal with drop gate.

Galvanised mast on a concrete footing, white crossbuck with black lettering
dashes, a bell on top, a crossarm carrying two big red lamps (black
back-plates and hoods, lenses that shine both ways so the signal works from
either side of the road), and a gate mechanism with a red/white striped boom.

Nodes
  lamp_L, lamp_R  the two red lenses (M_Emit only), lamp_L on the model's
                  left (+X Blender = +X three.js), lamp_R on -X. Each lens
                  shows on the front (-Y Blender / +Z three.js) and the back.
  boom_pivot      EMPTY at the gate hinge (x 0.42, height 1.05). Children:
                  `boom` (striped arm with 3 lamps) and `boom_weight`
                  (counterweight). REST POSE = DOWN: the boom lies along +X
                  (three.js +X). Raise it with boom_pivot.rotation.z = +PI/2
                  (three.js, rotation about +Z lifts +X toward +Y).
The origin is the foot of the mast. Place the signal so +X points at the
road centre (rotate 180 deg about the vertical for the other shoulder).
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'veh'))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _a5_kit as A  # noqa: E402

MAST_R = 0.075
MAST_TOP = 4.05
ARM_Z = 3.05
LAMP_X = 0.44
PIVOT = (0.42, 0.0, 1.05)
BOOM_LEN = 5.0

STEEL = ('M_Metal', 'metal.aluminium')
DARK = ('M_Base', 'ink')
WHITE = ('M_Base', 'trim.white')
RED = ('M_Base', 'hazard.red')


def build(ctx):
    P = []
    # footing + mast + cap
    P.append(A.bx('footing', (0.62, 0.62, 0.16), (0, 0, 0.08), ('M_Base', 'concrete.foundation'),
                  open=('-z',)))
    P.append(A.cy('mast', MAST_R, MAST_TOP - 0.2, (0, 0, 0.2 + (MAST_TOP - 0.2) / 2), STEEL, segs=12,
                  open=('-z', '+z')))
    # bell on top
    P.append(A.cy('bell', 0.15, 0.22, (0, 0, MAST_TOP + 0.11), ('M_Metal', 'metal.chrome'), segs=6, r_top=0.07))

    # crossbuck: two boards crossed at +-45 deg, front and back faces
    cz = 3.72
    for k, ang in enumerate((40, -40)):
        P.append(A.bx(f'buck{k}', (1.30, 0.045, 0.23), (0, -0.11, cz), WHITE, bevel=0.012, rot=(0, ang, 0)))
        # "RAILROAD CROSSING" lettering as a few ink dashes along each board (front only)
        for j, t in enumerate((-0.36, 0.36)):
            a = math.radians(ang)
            x, z = t * math.cos(a), -t * math.sin(a)
            P.append(A.bx(f'buck{k}_t{j}', (0.26, 0.012, 0.07), (x, -0.137, cz + z), DARK, rot=(0, ang, 0),
                          open=('+y', '-x', '+x', '-z', '+z')))
    P.append(A.bx('buck_clamp', (0.18, 0.1, 0.18), (0, -0.07, cz), STEEL, open=('+y',)))

    # crossarm with the two lamp assemblies (back-plate, hoods)
    P.append(A.bx('crossarm', (1.25, 0.09, 0.09), (0, 0, ARM_Z), STEEL, open=('-x', '+x')))
    for sx in (-1, 1):
        x = sx * LAMP_X
        P.append(A.cy(f'plate{sx}', 0.27, 0.05, (x, 0, ARM_Z), DARK, segs=12, rot=(90, 0, 0)))
        P.append(A.bx(f'plate_arm{sx}', (0.06, 0.06, 0.22), (x, 0, ARM_Z + 0.16), STEEL, open=('-z', '+z')))
        # hood: one thick half tube through the back-plate, shading the lens on both faces
        hood = kv.lathe(f'hood{sx}', [(-0.2, 0.185), (0.2, 0.185), (0.2, 0.21), (-0.2, 0.21)], segs=4,
                        mat=DARK[0], color=DARK[1], arc=(0, 180), closed=True)
        A.xform(hood, A.Matrix.Translation((x, 0, ARM_Z)) @ A.Matrix.Rotation(math.radians(90), 4, 'Z'))
        P.append(mesh.finalize(hood, bevel=0, sharp_deg=50))

    # gate mechanism on the road side of the mast
    P.append(A.bx('gate_box', (0.28, 0.34, 0.62), (0.14, 0, 1.12), STEEL, bevel=0.03, open=('-z',)))
    P.append(A.cy('hub', 0.11, 0.42, PIVOT, DARK, segs=6, rot=(90, 0, 0)))

    A.report(P, 'lod0')
    A.tag()
    gb.ao.bake(P, rays=40, dist=0.5, strength=0.5)
    mesh.join(P, 'lod0')

    # lamps: lens through the back-plate, visible both sides (one mesh each)
    for sx, nm in ((1, 'lamp_L'), (-1, 'lamp_R')):
        lens = A.cy(nm, 0.17, 0.13, (0, 0, 0), ('M_Emit', 'emit.taillight'), segs=12, rot=(90, 0, 0))
        lens.location = (sx * LAMP_X, 0, ARM_Z)

    # boom (children of an empty pivot)
    pivot = kv.pivot_node('boom_pivot', PIVOT)
    B = [A.banded_bar('boom_bar', PIVOT[0] + 0.12, PIVOT[0] + BOOM_LEN, 0.12, 0.15, 0.62, ('hazard.red', 'trim.white'),
                      taper=0.35, chamfer=0.03, hex=True, loc=(0, 0, PIVOT[2]))]
    # boom lamps (red, on top)
    for k, xx in enumerate((2.2, BOOM_LEN - 0.15)):
        B.append(A.bx(f'blamp{k}', (0.09, 0.07, 0.07), (PIVOT[0] + xx, 0, PIVOT[2] + 0.06 * (1 - 0.35 * xx / BOOM_LEN) + 0.03),
                      ('M_Emit', 'emit.taillight'), open=('-z',)))
    W = [A.bx('boom_weight_arm', (0.7, 0.07, 0.07), (PIVOT[0] - 0.35, -0.24, PIVOT[2]), DARK, open=('+x', '-x')),
         A.bx('boom_weight_box', (0.26, 0.16, 0.3), (PIVOT[0] - 0.62, -0.24, PIVOT[2]), DARK)]
    A.report(B + W, 'boom')
    gb.ao.bake(B + W, rays=24, dist=0.3, strength=0.45, ground=False)
    kv.join(B, 'boom', pivot=PIVOT, parent=pivot)
    kv.join(W, 'boom_weight', pivot=PIVOT, parent=pivot)

    gb.collider(0, (0, 0, 2.1), (0.3, 0.3, 2.1))
