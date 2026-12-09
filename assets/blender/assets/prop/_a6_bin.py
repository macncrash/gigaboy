"""_a6_bin — shared builder for the wheelie bins (prop_bin_trash, prop_bin_recycle).

A tapered cart body (wider at the top, chamfered corners, a rolled rim and a
lift-comb bar on the front), two rubber wheels on an axle and a push handle
at the back (+Y), and a separate `lid` node hinged along the back edge
(pivot on the hinge line, local X axis). Rotate `lid` about its local X
(Blender) by -90..-110 deg to flip it open backwards; in three.js that is a
positive rotation.x. The opening under the lid is a dark cap so an open lid
shows a hole, not a solid block.
"""
import math
from mathutils import Matrix, Vector
import gb
from gb import mesh, kit_house as K
import _a6_kit as k

W0, D0 = 0.48, 0.55     # body bottom (x, y)
W1, D1 = 0.56, 0.64     # body top
Z0, Z1 = 0.07, 0.93
HINGE = (0.0, 0.345, 0.985)
RUBBER = ('M_Base', 'rubber')


def rect_ring(w, d, z, c=0.05, y0=0.0):
    """Chamfered rectangle (8 points) centred on (0, y0) at height z."""
    hw, hd = w / 2, d / 2
    return [Vector(p) for p in ((hw - c, -hd + y0, z), (hw, -hd + c + y0, z), (hw, hd - c + y0, z), (hw - c, hd + y0, z),
                                (-hw + c, hd + y0, z), (-hw, hd - c + y0, z), (-hw, -hd + c + y0, z), (-hw + c, -hd + y0, z))]


def build_bin(ctx, body_key, lid_key, emblem):
    BODY = ('M_Base', body_key)
    LIDC = ('M_Base', lid_key)
    P = []
    rings = [rect_ring(W0 - 0.04, D0 - 0.04, 0.035, 0.05), rect_ring(W0, D0, Z0, 0.06),
             rect_ring(W1, D1, Z1, 0.07), rect_ring(W1 + 0.035, D1 + 0.03, Z1 + 0.02, 0.075),
             rect_ring(W1 + 0.035, D1 + 0.03, Z1 + 0.05, 0.075), rect_ring(W1 - 0.01, D1 - 0.03, Z1 + 0.05, 0.06)]
    # the top cap (inside of the cart) is dark so an open lid shows a hole
    P.append(k.loft('body', rings, BODY, cap_start=True, cap_end=True, sharp=40,
                    paints=[('ink', lambda c, n: n.z > 0.9 and c.z > Z1 + 0.04)]))
    # vertical ribs on the sides (medium detail that catches light)
    for sx in (-1, 1):
        for y in (-0.12, 0.12):
            x = sx * ((W0 + W1) / 4 + 0.008)
            P.append(K.box(f'rib{sx}{y}', (0.03, 0.05, Z1 - Z0 - 0.16), (x, y, (Z0 + Z1) / 2 + 0.02), mc=BODY,
                           rot=(0, sx * 2.7, 0), open=('-x' if sx > 0 else '+x', '-z')))
    # lift-comb bar across the front and the emblem/sticker under it
    tilt = math.degrees(math.atan2((D1 - D0) / 2, Z1 - Z0))
    yf = lambda z: -(D0 / 2 + (D1 - D0) / 2 * (z - Z0) / (Z1 - Z0))
    P.append(K.box('comb', (W1 - 0.08, 0.05, 0.07), (0, yf(0.80) - 0.02, 0.80), mc=BODY, rot=(tilt, 0, 0), open=('+y',)))
    P += emblem(yf, tilt)
    # push handle at the back on two brackets
    hy, hz = D1 / 2 + 0.06, Z1 - 0.02
    P.append(k.tube('handle', [Vector((-W1 / 2 + 0.03, hy, hz)), Vector((W1 / 2 - 0.03, hy, hz))], 0.022, BODY, n=6))
    for sx in (-1, 1):
        P.append(K.box(f'brk{sx}', (0.04, 0.09, 0.05), (sx * (W1 / 2 - 0.07), hy - 0.04, hz - 0.01), mc=BODY,
                       open=('+y',)))
    # wheels on an axle at the back bottom, in wheel wells
    wy, wz, wr = D0 / 2 - 0.02, 0.093, 0.093
    P.append(k.tube('axle', [Vector((-W0 / 2 - 0.05, wy, wz)), Vector((W0 / 2 + 0.05, wy, wz))], 0.018, RUBBER, n=4,
                    caps=(False, False)))
    for sx in (-1, 1):
        x = sx * (W0 / 2 + 0.035)
        P.append(k.tube(f'wheel{sx}', [Vector((x - sx * 0.03, wy, wz)), Vector((x + sx * 0.03, wy, wz))], wr, RUBBER,
                        n=8, caps=(False, True), sharp=40,
                        paints=[('metal.steel', lambda c, nn, s=sx: nn.x * s > 0.9)]))
    # lid: slightly domed slab with an overhanging front lip, modelled in place
    L = []
    lw, ld = W1 + 0.07, D1 + 0.08
    lid_rings = [rect_ring(lw, ld, HINGE[2] - 0.005, 0.07, y0=-0.01),
                 rect_ring(lw, ld, HINGE[2] + 0.035, 0.07, y0=-0.01),
                 rect_ring(lw - 0.08, ld - 0.09, HINGE[2] + 0.06, 0.05, y0=-0.01)]
    L.append(k.loft('lid_top', lid_rings, LIDC, cap_start=True, cap_end=True, sharp=30))
    L.append(K.box('lid_lip', (lw - 0.16, 0.04, 0.075), (0, -ld / 2 - 0.0, HINGE[2] - 0.02), mc=LIDC, open=('+y',)))
    L.append(K.box('lid_grip', (0.2, 0.045, 0.025), (0, -ld / 2 - 0.02, HINGE[2] + 0.03), mc=LIDC, open=('+y',)))
    for sx in (-1, 1):
        L.append(k.tube(f'knuckle{sx}', [Vector((sx * 0.12 - 0.05, HINGE[1], HINGE[2])),
                                         Vector((sx * 0.12 + 0.05, HINGE[1], HINGE[2]))], 0.024, LIDC, n=5))
    k.stable_normals(P + L)
    gb.ao.bake(P + L, rays=48, dist=0.3, strength=0.5)
    body = mesh.join(P, 'lod0')
    lid = mesh.join(L, 'lid')
    lid.data.transform(Matrix.Translation((-HINGE[0], -HINGE[1], -HINGE[2])))
    lid.location = HINGE
    print(f'GB_TRIS lod0={mesh.tri_count(body)} lid={mesh.tri_count(lid)}')
    return body, lid
