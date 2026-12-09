"""far_apt_a — back-row apartment-block silhouette (<= 300 tris).

Three-storey flat-roofed block (17 x 9 m) with a raised entrance bay in
the middle, a projecting cornice, a stair bulkhead and a water tank on the
roof, a grid of flat window quads front and back and a door under a small
canopy. Same frame as the hero houses: origin on the ground at the centre of
the front lot line, faces -Y; no lod nodes, no anchors. Three materials:
body (paint A), roof deck / tank cap (paint C), base for glass, stone and
wood (baked).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402

SID = ('M_Siding', 'siding.barn')
ROOF = ('M_Roof', 'roof.charcoal')
GLASS = ('M_Base', 'glass.dark')
STONE = ('M_Base', 'trim.cream')
WOOD = ('M_Base', 'wood.natural')
DOOR = ('M_Base', 'door.navy')
X0, X1, Y0, Y1 = -8.5, 8.5, 1.0, 10.0
H = 9.4


def quad(name, at, face, w, h, mc=GLASS):
    F = K.frame(at, face)
    return K.box(name, (w, 0.02, h), (0, -0.02, h / 2), F, mc, open=('+y', '-x', '+x', '-z', '+z'))


def build(ctx):
    P = []
    P.append(K.box('body', (X1 - X0, Y1 - Y0, H), (0, (Y0 + Y1) / 2, H / 2), mc=SID, open=('-z', '+z')))
    # roof deck sunk behind the parapet + parapet top band (stone)
    P.append(K.box('deck', (X1 - X0 - 0.4, Y1 - Y0 - 0.4, 0.1), (0, (Y0 + Y1) / 2, H - 0.75), mc=ROOF, open=('-z',)))
    # parapet inner faces (ring wound clockwise so it faces inward)
    xi0, xi1, yi0, yi1 = X0 + 0.2, X1 - 0.2, Y0 + 0.2, Y1 - 0.2
    ring = [(xi0, yi0), (xi0, yi1), (xi1, yi1), (xi1, yi0)]
    v = [(x, y, H - 0.7) for x, y in ring] + [(x, y, H) for x, y in ring]
    P.append(K.poly('pin', v, [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], mc=SID))
    # parapet top
    v = [(X0, Y0, H), (X1, Y0, H), (X1, Y1, H), (X0, Y1, H)] + [(x, y, H) for x, y in ring[::-1]]
    P.append(K.poly('ptop', [v[0], v[1], v[2], v[3], (xi0, yi0, H), (xi1, yi0, H), (xi1, yi1, H), (xi0, yi1, H)],
                    [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mc=STONE))
    # cornice: projecting band along the front and sides
    P.append(K.box('cornice', (X1 - X0 + 0.6, 0.5, 0.45), (0, Y0 - 0.05, H - 0.95), mc=STONE, open=('+y',)))
    P.append(K.box('base', (X1 - X0 + 0.12, Y1 - Y0 + 0.12, 0.6), (0, (Y0 + Y1) / 2, 0.3), mc=STONE, open=('-z', '+z')))
    # centre entrance bay, a little taller and forward
    P.append(K.box('bay', (3.6, 0.5, H + 0.7), (0, Y0 - 0.2, (H + 0.7) / 2), mc=SID, open=('-z', '+y')))
    P.append(K.box('baycap', (3.9, 0.7, 0.25), (0, Y0 - 0.2, H + 0.75), mc=STONE, open=('-z',)))
    P.append(K.box('canopy', (2.2, 1.0, 0.2), (0, Y0 - 0.95, 2.9), mc=ROOF))
    P.append(quad('door', (0, Y0 - 0.45, 0.4), 'front', 1.3, 2.3, DOOR))
    # windows: front (skip the bay column on the ground floor), back, sides
    xs = (-7.2, -5.6, -4.0, 4.0, 5.6, 7.2)
    for fi in range(3):
        z = 1.3 + fi * 2.8
        for i, x in enumerate(xs):
            P.append(quad(f'wf{fi}{i}', (x, Y0, z), 'front', 1.0, 1.5))
        if fi:
            P.append(quad(f'wb{fi}', (0, Y0 - 0.45, z), 'front', 1.6, 1.5))
        for i, x in enumerate((-6.0, -2.0, 2.0, 6.0)):
            P.append(quad(f'wk{fi}{i}', (x, Y1, z), 'back', 1.0, 1.4))
        for si, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
            P.append(quad(f'ws{fi}{si}', (x, 5.5, z), face, 1.0, 1.4))
    # roof: stair bulkhead + water tank on legs
    P.append(K.box('bulk', (2.4, 2.0, 2.0), (-4.0, 6.0, H - 0.7 + 1.0), mc=SID, open=('-z',)))
    for i, (dx, dy) in enumerate(((-0.7, -0.7), (0.7, 0.7))):
        P.append(K.box(f'leg{i}', (0.15, 0.15, 1.5), (3.5 + dx, 6.0 + dy, H - 0.7 + 0.75), mc=GLASS, open=('-z', '+z')))
    P.append(K.cyl('tank', 1.1, 1.9, (3.5, 6.0, H - 0.7 + 1.5 + 0.95), mc=WOOD, segs=8))
    P.append(K.cyl('tcap', 1.2, 0.7, (3.5, 6.0, H - 0.7 + 3.4 + 0.35), mc=ROOF, segs=8, r_top=0.1, open=('-z',)))
    gb.ao.bake(P, rays=32, dist=1.5, strength=0.5)
    K.tag_materials()
    body = mesh.join(P, 'far_apt_a')
    print(f'GB_TRIS lod0={mesh.tri_count(body)}')
