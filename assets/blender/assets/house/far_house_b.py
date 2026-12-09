"""far_house_b — back-row / horizon silhouette of a two-storey cross-gabled
house (<= 250 tris, 3 materials, no LODs or anchors).

Side-gabled two-storey body with a tall front-gabled wing on the left, a
shed-roofed porch on the right on two posts, a chimney, flat dark window
quads in white frames. Reads as "Victorian-ish two-storey" at 30-60 m and
breaks the roofline next to the bungalows.
"""
import bmesh
import gb
from gb import mesh

SID = ('M_Siding', 'siding.mint')
ROOF = ('M_Roof', 'roof.slate')
DARK = ('M_Base', 'glass.dark')
WHITE = ('M_Base', 'trim.white')
BRICK = ('M_Base', 'masonry.chimney')
DECK = ('M_Base', 'wood.deck')

X0, X1, Y0, Y1 = -3.6, 3.6, 2.2, 10.2
EAVE, RIDGE = 5.8, 8.7
WX0, WX1, WY0 = -3.4, -0.4, 1.2          # front wing
WRIDGE = 8.3


def _poly(name, verts, faces, mc, recalc=False):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return mesh.finalize(o, bevel=0, sharp_deg=30)


def box(name, size, loc, mc, open_=()):
    o = mesh.box(name, size, loc, mat=mc[0], color=mc[1])
    if open_:
        vec = {'-z': (0, 0, -1), '+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1)}
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.normal_update()
        kill = [f for f in bm.faces if any(f.normal.dot(vec[d]) > 0.95 for d in open_)]
        bmesh.ops.delete(bm, geom=kill, context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    return mesh.finalize(o, bevel=0, sharp_deg=30)


def slab(name, a, b, c, mc, thick=0.16):
    """Two-pitch roof slab; a/b/c = (end0, end1) points of the left eave,
    ridge and right eave lines."""
    top = [a[0], b[0], c[0], a[1], b[1], c[1]]
    bot = [(x, y, z - thick) for x, y, z in top]
    v = top + bot
    f = [(0, 3, 4, 1), (1, 4, 5, 2), (7, 10, 9, 6), (8, 11, 10, 7),
         (0, 1, 7, 6), (1, 2, 8, 7), (3, 9, 10, 4), (4, 10, 11, 5), (0, 6, 9, 3), (2, 5, 11, 8)]
    return _poly(name, v, f, mc, recalc=True)


def gable_block(name, x0, x1, y0, y1, z0, ridge, axis, ov=0.35, mc_wall=SID, mc_roof=ROOF):
    """Walls (open bottom) with gable ends + an overhanging roof slab."""
    p = []
    if axis == 'X':        # ridge along X, gables at x0/x1
        ym = (y0 + y1) / 2
        v = [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0),
             (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, ym, ridge - 0.15), (x1, ym, ridge - 0.15)]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (7, 4, 8), (5, 6, 9)]
        p.append(_poly(name, v, f, mc_wall))
        hw = (y1 - y0) / 2 + ov
        zl = ridge - (ridge - z0) * hw / ((y1 - y0) / 2)
        p.append(slab(name + '_roof', ((x0 - ov, ym - hw, zl), (x1 + ov, ym - hw, zl)),
                      ((x0 - ov, ym, ridge), (x1 + ov, ym, ridge)), ((x0 - ov, ym + hw, zl), (x1 + ov, ym + hw, zl)), mc_roof))
    else:                  # ridge along Y, gable at y0 only (back end buried)
        xm = (x0 + x1) / 2
        v = [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0),
             (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (xm, y0, ridge - 0.15)]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (4, 5, 8)]
        p.append(_poly(name, v, f, mc_wall))
        hw = (x1 - x0) / 2 + ov
        zl = ridge - (ridge - z0) * hw / ((x1 - x0) / 2)
        p.append(slab(name + '_roof', ((xm - hw, y0 - ov, zl), (xm - hw, y1, zl)),
                      ((xm, y0 - ov, ridge), (xm, y1, ridge)), ((xm + hw, y0 - ov, zl), (xm + hw, y1, zl)), mc_roof))
    return p


def win(name, x, y, z, w=0.9, h=1.4, face='front'):
    """Dark glass quad in a white frame slab, on a wall facing -Y (front) or +-X."""
    if face == 'front':
        fr = box(name + '_f', (w + 0.24, 0.08, h + 0.24), (x, y - 0.02, z + h / 2), WHITE, ('+y',))
        gl = _poly(name, [(x - w / 2, y - 0.065, z), (x + w / 2, y - 0.065, z), (x + w / 2, y - 0.065, z + h),
                          (x - w / 2, y - 0.065, z + h)], [(0, 1, 2, 3)], DARK)
        return [fr, gl]
    if face == 'back':
        return [_poly(name, [(x + w / 2, y + 0.03, z), (x - w / 2, y + 0.03, z), (x - w / 2, y + 0.03, z + h),
                             (x + w / 2, y + 0.03, z + h)], [(0, 1, 2, 3)], DARK)]
    s = 1 if face == 'right' else -1
    return [_poly(name, [(x + s * 0.03, y - w / 2, z), (x + s * 0.03, y + w / 2, z), (x + s * 0.03, y + w / 2, z + h),
                         (x + s * 0.03, y - w / 2, z + h)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], DARK)]


def build(ctx):
    P = []
    P += gable_block('body', X0, X1, Y0, Y1, EAVE, RIDGE, 'X')
    P += gable_block('wing', WX0, WX1, WY0, Y0 + 2.0, EAVE, WRIDGE, 'Y')
    # porch on the right: deck, two posts, shed roof
    P.append(box('deck', (3.4, 1.7, 0.45), (1.55, Y0 - 0.85, 0.225), DECK, ('-z', '+y')))
    for i, x in enumerate((0.0, 3.1)):
        P.append(box(f'post{i}', (0.18, 0.18, 2.5), (x, Y0 - 1.5, 0.45 + 1.25), WHITE, ('-z', '+z')))
    r = [(-0.3, Y0 - 1.9, 2.9), (3.5, Y0 - 1.9, 2.9), (3.5, Y0, 3.55), (-0.3, Y0, 3.55),
         (-0.3, Y0 - 1.9, 2.75), (3.5, Y0 - 1.9, 2.75)]
    P.append(_poly('proof', r, [(0, 1, 2, 3), (4, 5, 1, 0), (5, 4, 3, 2), (0, 3, 4), (1, 5, 2)], ROOF, recalc=True))
    P.append(box('chim', (0.7, 0.6, 2.6), (2.2, 7.6, RIDGE - 0.4), BRICK, ('-z',)))
    # windows: wing (2 storeys + attic), body front upstairs, door, sides
    P += win('w_wing1', (WX0 + WX1) / 2, WY0, 1.0, w=1.4)
    P += win('w_wing2', (WX0 + WX1) / 2, WY0, 3.6, w=1.1)
    P += win('w_att', (WX0 + WX1) / 2, WY0, 6.3, w=0.6, h=0.8)
    P += win('w_up', 1.7, Y0, 3.6, w=1.0)
    P += win('door', 1.0, Y0, 0.45, w=0.9, h=2.1)
    P += win('w_dn', 2.5, Y0, 1.0, w=0.9, h=1.4)
    for i, y in enumerate((4.5, 8.0)):
        for k, z in enumerate((1.0, 3.6)):
            P += win(f'wl{i}{k}', X0, y, z, face='left')
            P += win(f'wr{i}{k}', X1, y, z, face='right')
    for i, x in enumerate((-1.8, 1.8)):
        for k, z in enumerate((1.0, 3.6)):
            P += win(f'wb{i}{k}', x, Y1, z, face='back')
    gb.ao.bake(P, rays=24, dist=1.4, strength=0.5)
    lod0 = mesh.join(P, 'far_house_b')
    print(f'GB_TRIS far={mesh.tri_count(lod0)}')
