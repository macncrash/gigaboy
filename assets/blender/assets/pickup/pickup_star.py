"""pickup_star — Star Power: a chubby, puffy five-point star with a cheerful
face on both sides (it spins). Gold-yellow body, ink eyes, pink cheeks.

Origin at the centre of the object (it floats and spins above the road).
"""
import math
import os
import sys

import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

GOLD = ('M_Base', 'hazard.yellow')
INK = ('M_Base', 'ink')
BLUSH = ('M_Base', 'flower.pink')
RO, RI = 0.385, 0.19         # tip / valley radius
RIM = 0.065                 # half thickness at the rim
PEAK = 0.11                 # half thickness of the central plateau
RP = 0.14                   # plateau corner radius


def star():
    """Puffy star: bevelled rim, arms sloping up to a flat central pentagon
    (the face sits on it), front and back."""
    bm = bmesh.new()
    ring = []
    for i in range(10):
        a = math.radians(90 + 36 * i)
        r = RO if i % 2 == 0 else RI
        ring.append((r * math.cos(a), r * math.sin(a)))
    plate = [(RP * math.cos(math.radians(90 + 36 * i)), RP * math.sin(math.radians(90 + 36 * i))) for i in range(1, 10, 2)]
    for side in (-1, 1):
        R = [bm.verts.new((x, side * RIM, z)) for x, z in ring]
        C = [bm.verts.new((x, side * PEAK, z)) for x, z in plate]
        bm.faces.new(C)
        for k in range(5):
            t = 2 * k                    # tip index in the ring
            va, vb = R[(t - 1) % 10], R[t + 1]
            pa, pb = C[(k - 1) % 5], C[k]
            bm.faces.new((pa, va, R[t]))
            bm.faces.new((pa, R[t], pb))
            bm.faces.new((pb, R[t], vb))
        if side < 0:
            F = R
        else:
            B = R
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((F[j], F[i], B[i], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh._new_object('star', bm, *GOLD)
    # bevel the front and back outlines and the side edges at the tips
    def pick(e):
        a, b = e.verts[0].co, e.verts[1].co
        rim = abs(abs(a.y) - RIM) < 1e-4 and abs(abs(b.y) - RIM) < 1e-4
        outline = rim and abs(a.y - b.y) < 1e-4 and any(abs(f.normal.y) < 0.3 for f in e.link_faces)
        tip = rim and abs(a.y - b.y) > 1e-3 and math.hypot(a.x, a.z) > RO - 1e-3
        return outline or tip
    return A.finalize_edges(o, 0.022, pick, sharp=30.0)


def face(side):
    """Eyes and cheeks on the central plateau of one side (0 front, 1 back)."""
    P = []
    M0 = A.rot(rz=180 * side) @ A.rot(at=(0, -PEAK, 0))
    for s in (-1, 1):
        lr = "LR"[s > 0]
        P.append(A.decal(f'eye{side}{lr}', A.circle(6, 0.036, s * 0.048, 0.03, sx=0.62), INK, M=M0, proud=0.003))
        P.append(A.decal(f'cheek{side}{lr}', A.circle(6, 0.02, s * 0.085, -0.025, sx=1.5), BLUSH, M=M0, proud=0.003))
    return P


def build(ctx):
    P = [star()] + face(0) + face(1)
    A.report('star', P)
    A.ao(P, dist=0.12, strength=0.4)
    o = mesh.join(P, 'lod0')
    A.recentre(o)
