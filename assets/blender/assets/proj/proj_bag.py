"""proj_bag — thrown takeaway order: a kraft paper bag with gusseted sides,
the top folded over once into a flap down the front, an orange GIG sticker
and a white receipt stapled to the flap.

Origin at the centre of the object (it is thrown and tumbles).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

KRAFT = ('M_Base', 'wood.natural')
PAPER = ('M_Base', 'trim.white')
INK = ('M_Base', 'ink')
ORANGE = ('M_Base', 'paint.gig_orange')
W, D = 0.28, 0.17       # bag body
Z0, Z1 = -0.18, 0.135   # body bottom / top
G = 0.03                # gusset depth


def body():
    # plan profile with the side gussets folded in
    plan = [(-W / 2, -D / 2), (W / 2, -D / 2), (W / 2 - G, 0.0), (W / 2, D / 2), (-W / 2, D / 2), (-W / 2 + G, 0.0)]
    o = mesh.prism('bag', plan, Z1 - Z0, (0, 0, (Z0 + Z1) / 2), mat=KRAFT[0], color=KRAFT[1], axis='Z')
    A._tri_caps_z(o)
    o.data.transform(o.matrix_basis)
    o.matrix_basis = A.I4.copy()

    def pick(e):        # bevel the rims and the four outer corners only
        a, b = e.verts[0].co, e.verts[1].co
        if abs(a.z - b.z) < 1e-5:
            return len(e.link_faces) == 2 and any(abs(f.normal.z) > 0.9 for f in e.link_faces)
        return abs(abs(a.x) - W / 2) < 1e-5 and abs(abs(a.y) - D / 2) < 1e-5
    return A.finalize_edges(o, 0.014, pick)


def build(ctx):
    FT = 0.012          # flap thickness
    P = [body(),
         # folded-over top: a band across the top and a flap down the front
         A.box('fold', (W + 0.01, D + 0.012, 0.03), (0, 0.0, Z1 + 0.012), KRAFT, bevel=0.012, open=('-z',)),
         A.box('flap', (W + 0.01, FT, 0.07), (0, -D / 2 - FT / 2 + 0.0, Z1 - 0.035), KRAFT, open=('+y', '+z'))]
    # receipt stapled to the flap, hanging down the front
    rec = A.rot(rx=4, at=(0.065, -D / 2 - FT - 0.004, Z1 - 0.075))
    P.append(A.box('receipt', (0.075, 0.005, 0.13), (0, 0, 0), PAPER, M=rec, open=('+y',)))
    for i, z in enumerate((0.04, 0.018, -0.004)):
        P.append(A.decal(f'rline{i}', A.rect(0.05 if i else 0.035, 0.008, -0.004 * i, z), INK, M=rec, proud=0.003))
    P.append(A.box('staple', (0.03, 0.004, 0.006), (0, -0.003, 0.055), ('M_Metal', 'metal.chrome'), M=rec, open=('+y',)))
    # GIG sticker on the front
    P.append(A.decal('sticker', A.circle(8, 0.048, a0=22.5), ORANGE, M=A.rot(at=(-0.05, -D / 2, -0.06)), proud=0.003))
    A.report('bag', P)
    A.ao(P, dist=0.08, strength=0.45)
    o = mesh.join(P, 'lod0')
    A.recentre(o)
