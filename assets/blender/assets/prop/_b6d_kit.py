"""_b6d_kit — private helpers for package B6d (public street furniture).

Thin layer over the A6 kit (imported, not edited) plus what signs, poles and
kerbside boxes need:

    bx(name, size, loc, mc, bevel)        finished box (centre loc)
    cy(name, r, h, loc, mc, segs, ...)    finished cylinder (centre loc), along Z or rot
    slab(name, pts, depth, y, mc)         flat plate from a 2D (x, z) polygon, thickness along Y
    plate_sign(name, pts, y, face, rim)   two-tone sign plate: rim slab + face slab in front
    glyphs(name, text, x, z, h, y, mc)    stroke-font lettering, one quad per stroke, facing -Y
    ngon(n, r, phase)                      regular polygon points
    finish(P, ...)                         stable normals + AO + join into lod0, prints tris
"""
import math
import os
import bmesh
from mathutils import Vector
import gb
from gb import mesh
import _a6_kit as k  # noqa: F401  (re-exported: k.lathe, k.tube, k.loft, k.puff, ...)

lathe, tube, loft, puff, blob, lump = k.lathe, k.tube, k.loft, k.puff, k.blob, k.lump


def bx(name, size, loc, mc, bevel=0.012, rot=(0, 0, 0), sharp=35):
    o = mesh.box(name, size, loc, mc[0], mc[1], rot=rot)
    return mesh.finalize(o, bevel=bevel, sharp_deg=sharp)


def cy(name, r, h, loc, mc, segs=8, rot=(0, 0, 0), rt=None, bevel=0.0, sharp=40):
    o = mesh.cyl(name, r, h, loc, mc[0], mc[1], segs=segs, rot=rot, radius_top=rt)
    return mesh.finalize(o, bevel=bevel, sharp_deg=sharp)


def ngon(n, r, phase=None, cx=0.0, cz=0.0):
    if phase is None:
        phase = math.pi / n
    return [(cx + math.cos(phase + math.tau * i / n) * r, cz + math.sin(phase + math.tau * i / n) * r) for i in range(n)]


def rect(w, h, cx=0.0, cz=0.0, chamfer=0.0):
    a, b = w / 2, h / 2
    if chamfer <= 0:
        return [(cx - a, cz - b), (cx + a, cz - b), (cx + a, cz + b), (cx - a, cz + b)]
    c = chamfer
    return [(cx - a + c, cz - b), (cx + a - c, cz - b), (cx + a, cz - b + c), (cx + a, cz + b - c),
            (cx + a - c, cz + b), (cx - a + c, cz + b), (cx - a, cz + b - c), (cx - a, cz - b + c)]


def slab(name, pts, depth, y, mc, bevel=0.0, sharp=40):
    """Prism from a CCW (x, z) polygon, centred at y, `depth` thick along Y."""
    o = mesh.prism(name, pts, depth, (0, y, 0), mc[0], mc[1], axis='Y')
    return mesh.finalize(o, bevel=bevel, sharp_deg=sharp)


def decal(name, polys, y, mc, facing=-1):
    """Flat one-sided polygons [(x, z), ...] on the plane y, facing -Y
    (facing=+1: +Y). For stripes and markings that sit on a face."""
    bm = bmesh.new()
    for pts in polys:
        f = bm.faces.new([bm.verts.new((u, y, v)) for u, v in pts])
        f.normal_update()
        if f.normal.y * facing < 0:
            f.normal_flip()
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return mesh.finalize(o, bevel=0, sharp_deg=10, weighted=False)


def plate_sign(name, pts_rim, pts_face, y, face, rim, depth=0.03, both=True):
    """Sign plate: a rim slab and a face slab 4 mm proud of it on the -Y side
    (and the +Y side when `both`, else the back stays the rim colour)."""
    P = [slab(f'{name}_rim', pts_rim, depth, y, rim, bevel=0.006)]
    P.append(slab(f'{name}_face', pts_face, 0.008, y - depth / 2 - 0.002, face))
    if both:
        P.append(slab(f'{name}_back', pts_face, 0.008, y + depth / 2 + 0.002, face))
    return P


# ------------------------------------------------------------------ lettering
# strokes on a 2 x 4 grid (x 0..2, z 0..4), (x0, z0, x1, z1)
_G = {
    'A': [(0, 0, 0, 3), (2, 0, 2, 3), (0, 3, 1, 4), (1, 4, 2, 3), (0, 2, 2, 2)],
    'B': [(0, 0, 0, 4), (0, 4, 1.6, 4), (0, 2, 1.6, 2), (0, 0, 1.6, 0), (2, 2.4, 2, 3.6), (2, 0.4, 2, 1.6)],
    'C': [(0, 0, 0, 4), (0, 4, 2, 4), (0, 0, 2, 0)],
    'D': [(0, 0, 0, 4), (0, 4, 1.4, 4), (0, 0, 1.4, 0), (2, 0.6, 2, 3.4)],
    'E': [(0, 0, 0, 4), (0, 4, 2, 4), (0, 2, 1.5, 2), (0, 0, 2, 0)],
    'G': [(0, 0, 0, 4), (0, 4, 2, 4), (0, 0, 2, 0), (2, 0, 2, 2), (1, 2, 2, 2)],
    'I': [(1, 0, 1, 4)],
    'K': [(0, 0, 0, 4), (0, 2, 2, 4), (0.6, 2.6, 2, 0)],
    'L': [(0, 0, 0, 4), (0, 0, 2, 0)],
    'M': [(0, 0, 0, 4), (2, 0, 2, 4), (0, 4, 1, 2), (1, 2, 2, 4)],
    'N': [(0, 0, 0, 4), (2, 0, 2, 4), (0, 4, 2, 0)],
    'O': [(0, 0, 0, 4), (2, 0, 2, 4), (0, 4, 2, 4), (0, 0, 2, 0)],
    'P': [(0, 0, 0, 4), (0, 4, 2, 4), (2, 2, 2, 4), (0, 2, 2, 2)],
    'R': [(0, 0, 0, 4), (0, 4, 2, 4), (2, 2, 2, 4), (0, 2, 2, 2), (0.8, 2, 2, 0)],
    'S': [(0, 4, 2, 4), (0, 2, 0, 4), (0, 2, 2, 2), (2, 0, 2, 2), (0, 0, 2, 0)],
    'T': [(0, 4, 2, 4), (1, 0, 1, 4)],
    'U': [(0, 0, 0, 4), (2, 0, 2, 4), (0, 0, 2, 0)],
    'V': [(0, 4, 1, 0), (1, 0, 2, 4)],
    'W': [(0, 4, 0, 0), (2, 4, 2, 0), (0, 0, 1, 2), (1, 2, 2, 0)],
    'Y': [(0, 4, 1, 2), (2, 4, 1, 2), (1, 0, 1, 2)],
    'H': [(0, 0, 0, 4), (2, 0, 2, 4), (0, 2, 2, 2)],
    'X': [(0, 0, 2, 4), (0, 4, 2, 0)],
    '0': [(0, 0, 0, 4), (2, 0, 2, 4), (0, 4, 2, 4), (0, 0, 2, 0)],
    '1': [(1, 0, 1, 4), (0.4, 3.4, 1, 4)],
    '2': [(0, 4, 2, 4), (2, 2, 2, 4), (0, 2, 2, 2), (0, 0, 0, 2), (0, 0, 2, 0)],
    '3': [(0, 4, 2, 4), (2, 0, 2, 4), (0.6, 2, 2, 2), (0, 0, 2, 0)],
    '5': [(0, 4, 2, 4), (0, 2, 0, 4), (0, 2, 2, 2), (2, 0, 2, 2), (0, 0, 2, 0)],
    '-': [(0.3, 2, 1.7, 2)],
}


def glyphs(name, text, x, z, h, y, mc, stroke=None, facing=-1, align='center', spacing=0.5):
    """Stroke lettering on a plane at `y` facing -Y (facing=+1: +Y, mirrored
    so it reads from behind). `h` = cap height, `x`,`z` = anchor (centre of
    the line for align='center', bottom). One quad per stroke."""
    u = h / 4.0
    s = stroke or u * 0.7
    cw = 2 * u
    adv = cw + spacing * cw
    width = len(text) * adv - spacing * cw
    x0 = x - width / 2 if align == 'center' else x
    bm = bmesh.new()
    for ci, ch in enumerate(text):
        for (a0, b0, a1, b1) in _G.get(ch, []):
            p0 = Vector((x0 + ci * adv + a0 * u, z + b0 * u))
            p1 = Vector((x0 + ci * adv + a1 * u, z + b1 * u))
            d = p1 - p0
            if d.length < 1e-6:
                continue
            t = d.normalized()
            nrm = Vector((-t.y, t.x)) * (s / 2)
            ext = t * (s / 2)
            q = [p0 - ext - nrm, p1 + ext - nrm, p1 + ext + nrm, p0 - ext + nrm]
            if facing > 0:   # mirror about x so it reads from +Y
                q = [Vector((2 * x - p.x, p.y)) for p in q]
            vs = [bm.verts.new((p.x, y, p.y)) for p in q]
            f = bm.faces.new(vs)
            f.normal_update()
            if f.normal.y * facing < 0:
                f.normal_flip()
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return mesh.finalize(o, bevel=0, sharp_deg=10, weighted=False)


POST = ('M_Base', 'metal.aluminium')
BOLT = ('M_Base', 'metal.chrome')


def sign_post(name, h, P, y=0.0, x=0.0, w=0.055):
    """Galvanised square sign post with a ground sleeve and a cap."""
    P.append(bx(f'{name}_post', (w, w, h), (x, y, h / 2), POST, bevel=0.008))
    P.append(bx(f'{name}_sleeve', (w + 0.03, w + 0.03, 0.22), (x, y, 0.11), ('M_Base', 'metal.steel'), bevel=0))
    P.append(bx(f'{name}_cap', (w + 0.012, w + 0.012, 0.02), (x, y, h + 0.01), POST, bevel=0))


def bolts(name, pts, y, P, r=0.014):
    for i, (x, z) in enumerate(pts):
        P.append(cy(f'{name}{i}', r, 0.012, (x, y, z), BOLT, segs=6, rot=(90, 0, 0)))


def turn(objs, deg, pivot=(0.0, 0.0)):
    """Rotate finished parts about the vertical axis through `pivot` (x, y)."""
    from mathutils import Matrix
    M = Matrix.Translation((pivot[0], pivot[1], 0)) @ Matrix.Rotation(math.radians(deg), 4, 'Z') @ \
        Matrix.Translation((-pivot[0], -pivot[1], 0))
    for o in objs:
        o.data.transform(o.matrix_basis)
        o.matrix_basis = Matrix.Identity(4)
        o.data.transform(M)
        o.data.update()
    return objs


def finish(P, name='lod0', rays=40, dist=0.4, strength=0.5, ground=True):
    if os.environ.get('B6D_DEBUG'):
        print('GB_PARTS', name, sorted(((mesh.tri_count(o), o.name) for o in P), reverse=True)[:12])
    k.stable_normals(P)
    gb.ao.bake(P, rays=rays, dist=dist, strength=strength, ground=ground)
    o = mesh.join(P, name)
    print(f'GB_TRIS {name}={mesh.tri_count(o)}')
    return o
