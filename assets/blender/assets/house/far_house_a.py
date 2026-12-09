"""far_house_a — back-row / horizon single-storey house silhouette (<= 250 tris).

Side-gabled body with a front-gabled wing on the left, a little shed roof
over the door, an end chimney on the right and flat window quads. Same frame
as the hero houses: origin on the ground at the centre of the front lot
line, faces -Y; no lod nodes, no anchors. Three materials (siding, roof,
base for glass/door/brick).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402

SID = ('M_Siding', 'siding.cream')
ROOF = ('M_Roof', 'roof.brown')
GLASS = ('M_Base', 'glass.dark')
DOOR = ('M_Base', 'door.red')
BRICK = ('M_Base', 'masonry.chimney')
PLATE = 2.8


def gable_block(name, x0, x1, y0, y1, ridge, axis, eave=0.35, rake=0.3, t=0.15):
    """Walls + gable ends as one prism, roof as two slabs (no bottom faces)."""
    parts = []
    if axis == 'X':           # ridge along X: profile in (y, z), extrude along X
        a, b, c = y0, y1, (x0 + x1) / 2
        L, ax = x1 - x0, 'X'
    else:                     # ridge along Y: profile in (x, z), extrude along Y
        a, b, c = x0, x1, (y0 + y1) / 2
        L, ax = y1 - y0, 'Y'
    m = (a + b) / 2
    prof = [(a, 0), (b, 0), (b, PLATE), (m, ridge - t), (a, PLATE)]
    loc = (c, 0, 0) if ax == 'X' else (0, c, 0)
    w = K.prism(f'{name}_walls', prof, L, loc, mc=SID, axis=ax)
    K._drop(w, ('-z',))
    parts.append(w)
    s = (ridge - t - PLATE) / (m - a)
    for sd in (-1, 1):
        e = b + eave if sd > 0 else a - eave
        ze = ridge - s * abs(e - m)
        slab = [(m, ridge), (e, ze), (e, ze - t), (m, ridge - t)]
        if sd < 0:
            slab = slab[::-1]
        parts.append(K.prism(f'{name}_roof{sd}', slab, L + 2 * rake, loc, mc=ROOF, axis=ax))
    return parts


def quad(name, at, face, w, h, mc):
    """Flat window/door quad standing just proud of a wall."""
    F = K.frame(at, face)
    return K.box(name, (w, 0.02, h), (0, -0.02, h / 2), F, mc, open=('+y', '-x', '+x', '-z', '+z'))


def build(ctx):
    P = []
    P += gable_block('main', -4.0, 4.0, 3.0, 9.0, 5.3, 'X')
    P += gable_block('wing', -3.7, -0.5, 1.2, 4.6, 4.9, 'Y')
    # chimney on the right gable end
    ch = K.box('chimney', (0.6, 0.9, 5.8), (4.3, 6.2, 2.9), mc=BRICK)
    K._drop(ch, ('-z',))
    P.append(ch)
    # shed roof over the door
    P.append(K.prism('hood', [(2.2, 2.45), (3.0, 2.75), (3.0, 2.85), (2.2, 2.55)], 2.0, (1.6, 0, 0), mc=ROOF, axis='X'))
    P.append(quad('door', (1.6, 3.0, 0.0), 'front', 0.95, 2.1, DOOR))
    for i, (x, y, f, w, h, z) in enumerate((
            (-2.1, 1.2, 'front', 1.5, 1.3, 0.9), (3.1, 3.0, 'front', 1.0, 1.3, 0.9), (-2.1, 1.2, 'front', 0.5, 0.4, 3.5),
            (-4.0, 6.5, 'left', 1.0, 1.2, 0.9), (4.0, 4.2, 'right', 0.9, 1.2, 0.9), (4.0, 8.0, 'right', 0.9, 1.2, 0.9),
            (-2.0, 9.0, 'back', 1.2, 1.2, 0.9), (1.5, 9.0, 'back', 0.9, 1.0, 1.1))):
        P.append(quad(f'win{i}', (x, y, z), f, w, h, GLASS))
    for o in P:
        mesh.finalize(o, bevel=0, sharp_deg=30)
    K.tag_materials()
    gb.ao.bake(P, rays=32, dist=1.6, strength=0.5)
    body = mesh.join(P, 'far_house_a')
    print(f'GB_TRIS lod0={mesh.tri_count(body)}')
