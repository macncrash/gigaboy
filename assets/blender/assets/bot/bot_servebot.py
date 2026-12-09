"""bot_servebot — six-wheeled sidewalk delivery robot (the rival).

A rounded cooler body (paint A, M_CarPaint) on an ink skirt with six chunky
wheels, a white lid with a dark seam, a dark face visor with two big LED
eyes (M_Emit) facing -Y, red tail lights, and a tall safety flag on a whip.

Nodes
  wheel_FL/FR/RL/RR (+ wheel_ML/MR, the middle pair)  pivot at the axle,
                    spin about local X (three.js X); +angle rolls forward.
  lid               EMPTY on the lid's rear hinge (z 0.71, y +0.40 Blender)
                    with the mesh `lid_mesh`; rotate about local X to open.
  flag              EMPTY at the whip base on the lid's rear-left corner with
                    the mesh `flag_mesh`; wobble it about three.js Z / X.
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'veh'))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
from mathutils import Matrix, Vector as V  # noqa: E402
import _a5_kit as A  # noqa: E402

PAINT = ('M_CarPaint', 'paint.gig_orange')
INK = ('M_Base', 'ink')
WHITE = ('M_Base', 'trim.white')
HW = 0.29            # body half width
HL = 0.43            # body half length
ZB, ZT = 0.17, 0.70  # body bottom / top
R_W = 0.105
WX = 0.265
HINGE = (0.0, 0.40, 0.71)
WHIP = (0.20, 0.30, 0.78)


def build(ctx):
    P = []
    # chassis skirt + bumpers
    P.append(A.bx('skirt', (2 * HW - 0.10, 2 * HL - 0.06, 0.12), (0, 0, ZB + 0.01), INK, bevel=0.02))
    for e in (-1, 1):
        P.append(A.bx(f'bumper{e}', (2 * HW - 0.06, 0.06, 0.08), (0, e * (HL + 0.01), ZB + 0.05), INK, bevel=0.025))
    # body: soft side profile extruded across X
    prof = A.rounded_rect(2 * HL, ZT - ZB, 0.10, n=2, cx=0.0, cy_=(ZB + ZT) / 2)
    body = kv.rounded_prism('body', prof, 2 * HW, round_r=0.05, round_segs=2, mat=PAINT[0], color=PAINT[1],
                            bevel=0.0, cuts=(0.42,))
    P.append(body)
    # lid seam: dark band just under the lid
    P.append(A.bx('seam', (2 * HW - 0.03, 2 * HL - 0.05, 0.03), (0, 0, ZT - 0.005), INK))
    # face: dark visor with two big LED eyes + a smile bar
    # rounded_rect is CCW in (u, v); on the -Y face u runs along +X, v up
    vis = [V((u, -HL - 0.006, v)) for u, v in A.rounded_rect(0.44, 0.22, 0.06, n=2, cy_=0.52)]
    P.append(A.decal('visor', vis, ('M_Glass', 'glass.dark'), lift=0.0))
    for sx in (-1, 1):
        eye = A.cy(f'eye{sx}', 0.045, 0.03, (0, 0, 0), ('M_Emit', 'emit.led_blue'), segs=10, rot=(90, 0, 0),
                   open=('-z',))
        A.xform(eye, Matrix.Translation((sx * 0.10, -HL - 0.012, 0.535)) @ Matrix.Diagonal((1.0, 1.0, 1.35, 1.0)))
        P.append(eye)
    P.append(A.bx('smile', (0.12, 0.02, 0.025), (0, -HL - 0.012, 0.455), ('M_Emit', 'emit.led_blue'), open=('+y',)))
    # headlight strip under the face, tail lights at the back
    P.append(A.bx('headstrip', (0.30, 0.03, 0.04), (0, -HL - 0.004, 0.31), ('M_Emit', 'emit.headlight'), open=('+y',)))
    for sx in (-1, 1):
        P.append(A.bx(f'tail{sx}', (0.09, 0.03, 0.05), (sx * 0.17, HL + 0.004, 0.55), ('M_Emit', 'emit.taillight'),
                      open=('-y',)))
    # side stripe + reflector on each side
    for s in (-1, 1):
        n = V((s, 0, 0))
        u = V((0, 0, 1)).cross(n)
        P.append(A.decal_rect(f'stripe{s}', (s * HW, 0, 0.30), u, V((0, 0, 1)), 2 * HL - 0.16, 0.05, WHITE, lift=0.004))
        P.append(A.decal_rect(f'refl{s}', (s * HW, 0.30, 0.42), u, V((0, 0, 1)), 0.06, 0.06,
                              ('M_Base', 'hazard.red'), lift=0.004))
    # whip socket
    P.append(A.cy('socket', 0.03, 0.06, (WHIP[0], WHIP[1], ZT + 0.06), INK, segs=8))

    # lid (separate node, hinge at the rear top edge)
    L = []
    lprof = A.rounded_rect(2 * HL - 0.04, 0.10, 0.04, n=2, cy_=ZT + 0.06)
    lid = kv.rounded_prism('lid_shell', lprof, 2 * HW - 0.02, round_r=0.035, round_segs=1, mat=WHITE[0],
                           color=WHITE[1], bevel=0.0)
    L.append(lid)
    L.append(A.bx('lid_handle', (0.18, 0.04, 0.03), (0, -HL + 0.06, ZT + 0.125), INK, bevel=0.01, open=('-z',)))
    L.append(A.decal_rect('lid_logo', (0, 0.05, ZT + 0.111), V((1, 0, 0)), V((0, 1, 0)), 0.30, 0.30,
                          ('M_Base', 'paint.gig_orange'), lift=0.0))

    A.report(P + L, 'lod0')
    A.tag()
    gb.ao.bake(P + L, rays=40, dist=0.3, strength=0.55)
    mesh.join(P, 'lod0')
    # moving parts are EMPTIES with mesh children: the optimiser's quantize
    # step re-centres leaf mesh nodes on their bounding box, losing the pivot
    lid = kv.pivot_node('lid', HINGE)
    kv.join(L, 'lid_mesh', pivot=HINGE, parent=lid)

    # flag: whip + pennant, modelled around its base
    F = [A.cy('whip', 0.011, 1.6 - WHIP[2], (0, 0, (1.6 - WHIP[2]) / 2), INK, segs=6, open=('-z',))]
    pen = mesh.prism('pennant', [(0.0, 0.0), (0.26, 0.08), (0.0, 0.20)], 0.016, (0, 0, 0), mat='M_Base',
                     color='hazard.red', axis='X')
    # profile in YZ (u = y, v = z) -> pennant points backward (+Y) from the whip top
    A.xform(pen, Matrix.Translation((0, 0.0, 1.6 - WHIP[2] - 0.24)))
    pen.data.update()
    P2 = [mesh.finalize(pen, bevel=0.006)]
    gb.ao.bake(F + P2, rays=16, dist=0.1, strength=0.3, ground=False)
    fm = mesh.join(F + P2, 'flag_mesh')
    fm.location = WHIP
    flag = kv.pivot_node('flag', WHIP)
    kv.attach(fm, flag)

    for nm, x, y in (('wheel_FL', WX, -0.30), ('wheel_FR', -WX, -0.30), ('wheel_ML', WX, 0.0), ('wheel_MR', -WX, 0.0),
                     ('wheel_RL', WX, 0.30), ('wheel_RR', -WX, 0.30)):
        A.small_wheel(nm, R_W, 0.08, (x, y, R_W), outer=1 if x > 0 else -1)

    gb.collider(0, (0, 0, 0.42), (HW + 0.02, HL + 0.03, 0.42))
