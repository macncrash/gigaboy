"""prop_ringcam_post — a smart doorbell camera on a short post.

Exaggerated so it reads from the road: a dark steel post on a concrete
footing carrying an oversized doorbell unit facing the street (-Y) — silver
faceplate, black glass top with the camera lens, a rain hood, and the
glowing blue ring around the button (M_Emit). anchor_emitter sits on the
lens (the scan beam starts there).
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'veh'))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
from mathutils import Matrix, Vector as V  # noqa: E402
import _a5_kit as A  # noqa: E402

POST = 0.09
TOP = 1.30
UNIT_W, UNIT_H, UNIT_D = 0.20, 0.38, 0.07
UNIT_Z = 1.10                        # unit centre height
FACE_Y = -POST / 2 - UNIT_D          # front face of the unit
STEEL = ('M_Base', 'metal.steel')
SILVER = ('M_Base', 'metal.aluminium')
GLASS = ('M_Base', 'glass.dark')


def build(ctx):
    P = []
    P.append(A.bx('footing', (0.30, 0.30, 0.06), (0, 0, 0.03), ('M_Base', 'concrete.foundation'), bevel=0.015,
                  open=('-z',)))
    P.append(A.bx('post', (POST, POST, TOP - 0.06), (0, 0, 0.06 + (TOP - 0.06) / 2), STEEL, bevel=0.012,
                  open=('-z',)))
    P.append(A.bx('cap', (POST + 0.03, POST + 0.03, 0.04), (0, 0, TOP + 0.01), STEEL, open=('-z',)))
    # doorbell unit: rounded slab proud of the post front
    prof = A.rounded_rect(UNIT_D, UNIT_H, 0.03, n=2, cx=-POST / 2 - UNIT_D / 2, cy_=UNIT_Z)
    unit = kv.rounded_prism('unit', prof, UNIT_W, round_r=0.025, round_segs=1, mat=SILVER[0], color=SILVER[1],
                            bevel=0.0)
    P.append(unit)
    # black glass upper panel + lens
    fz = UNIT_Z + 0.07
    P.append(A.decal('glass', [V((x, FACE_Y - 0.002, z)) for x, z in A.rounded_rect(UNIT_W - 0.04, 0.17, 0.03, n=2,
                                                                                    cy_=fz)], GLASS))
    P.append(A.cy('lens', 0.035, 0.03, (0, FACE_Y - 0.006, fz + 0.02), ('M_Base', 'ink'), segs=10, rot=(90, 0, 0),
                  open=('-z',)))
    P.append(A.cy('lens_glint', 0.012, 0.01, (0.012, FACE_Y - 0.022, fz + 0.032), ('M_Base', 'trim.white'), segs=5,
                  rot=(90, 0, 0), open=('-z',)))
    # rain hood over the unit
    P.append(A.bx('hood', (UNIT_W + 0.03, 0.06, 0.025), (0, FACE_Y + 0.02, UNIT_Z + UNIT_H / 2 + 0.005), STEEL,
                  rot=(-12, 0, 0), open=('+y',)))
    # button: dark centre inside the glowing ring
    bz = UNIT_Z - 0.09
    P.append(A.cy('button', 0.038, 0.02, (0, FACE_Y - 0.004, bz), ('M_Base', 'ink'), segs=10, rot=(90, 0, 0),
                  open=('-z',)))
    A.report(P, 'lod0')
    A.tag()
    gb.ao.bake(P, rays=32, dist=0.2, strength=0.5)
    mesh.join(P, 'lod0')
    # the ring (emissive, its own mesh in lod0 would also do; keep it in lod0)
    # front face + outer wall only (the back and inside are buried in the unit)
    ring = kv.lathe('ring', [(-0.012, 0.066), (0.012, 0.066), (0.012, 0.042)], segs=12,
                    mat='M_Emit', color='emit.led_blue', closed=False, caps=False)
    A.xform(ring, Matrix.Translation((0, FACE_Y - 0.004, bz)) @ Matrix.Rotation(math.radians(-90), 4, 'Z'))
    mesh.finalize(ring, bevel=0, sharp_deg=50)
    lod = [o for o in gb.ctx().objects if o.name == 'lod0'][0]
    mesh.join([lod, ring], 'lod0')
    gb.anchor('emitter', (0, FACE_Y - 0.025, fz + 0.02))
    gb.collider(0, (0, 0, 0.7), (0.15, 0.15, 0.7))
