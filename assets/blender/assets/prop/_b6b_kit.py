"""_b6b_kit — private helpers for package B6b (yard and household props).

One `Kit` per asset collects parts, optional moving nodes and variant parts,
then `finish()` does stable normals -> AO -> join -> pivots -> anchors:

    from _b6b_kit import Kit, WOOD, ...
    def build(ctx):
        k = Kit(ctx)
        k.box('seat', (0.5, 0.4, 0.04), (0, 0, 0.42), WOOD)
        k.node('flag', pivot=(0.1, 0, 1.0))           # moving part (empty + `flag_mesh`)
        k.box('flag_cloth', ..., node='flag')
        k.variant('var_basket')                       # optional part under lod0
        k.box('basket', ..., node='var_basket')
        k.anchor('nozzle', (0, 0, 0.2))
        k.finish()

Every builder takes world-space positions (Blender: +Z up, front = -Y) and a
material pair `mc = (material, palette key)`. Moving nodes become an empty
at the pivot with the mesh in a child `<name>_mesh`, so pivots survive the
optimiser for any node name (`head`, `flag`, `door_roll`...).
"""
import math
import os
import sys
import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K, kit_vehicle as KV  # noqa: E402
import _a6_kit as A  # noqa: E402

I4 = Matrix.Identity(4)

# --- material pairs -------------------------------------------------------
WOOD = ('M_Wood', 'wood.natural')
DECK = ('M_Wood', 'wood.deck')
FENCE = ('M_Wood', 'wood.fence')
BARK = ('M_Wood', 'foliage.bark')
STEEL = ('M_Metal', 'metal.steel')
ALU = ('M_Metal', 'metal.aluminium')
CHROME = ('M_Metal', 'metal.chrome')
BRICK = ('M_Brick', 'masonry.brick')
SIDING = ('M_Siding', 'siding.sage')       # paint A
TRIM = ('M_Trim', 'trim.white')            # paint B
ROOF = ('M_Roof', 'roof.brown')            # paint C
CLOTH = ('M_Cloth', 'cloth.teal')          # paint A
PLASTIC = ('M_CarPaint', 'cloth.red')      # paint A (glossy)
GLASS = ('M_Glass', 'glass.dark')
WATER = ('M_Glass', 'glass.day')


def B(key):
    """M_Base with a palette colour."""
    return ('M_Base', key)


class Kit:
    def __init__(self, ctx):
        self.ctx = ctx
        self.rng = ctx.rng
        self.P = []
        self.nodes = {}        # name -> {'pivot', 'parts', 'parent'}
        self.vars = {}         # name -> parts
        self.anchors = []

    # ------------------------------------------------------------------ util
    def _put(self, o, node):
        if node is None:
            self.P.append(o)
        elif node in self.nodes:
            self.nodes[node]['parts'].append(o)
        elif node in self.vars:
            self.vars[node].append(o)
        else:
            raise KeyError(f'unknown node {node}')
        return o

    def node(self, name, pivot, parent=None):
        """Declare a moving node (pivot in world space)."""
        self.nodes[name] = {'pivot': Vector(pivot), 'parts': [], 'parent': parent}

    def variant(self, name):
        assert name.startswith('var_')
        self.vars[name] = []

    def anchor(self, name, loc):
        self.anchors.append((name, tuple(loc)))

    # -------------------------------------------------------------- builders
    def box(self, name, size, loc, mc, bevel=0.0, rot=(0, 0, 0), open=(), node=None, M=I4):
        return self._put(K.box(name, size, loc, M=M, mc=mc, bevel=bevel, rot=rot, open=open), node)

    def cyl(self, name, r, depth, loc, mc, segs=8, bevel=0.0, rot=(0, 0, 0), r_top=None, open=(), node=None, M=I4):
        return self._put(K.cyl(name, r, depth, loc, M=M, mc=mc, bevel=bevel, segs=segs, rot=rot, r_top=r_top,
                               open=open), node)

    def prism(self, name, prof, depth, loc, mc, axis='Y', bevel=0.0, rot=(0, 0, 0), node=None, M=I4):
        return self._put(K.prism(name, prof, depth, loc, M=M, mc=mc, bevel=bevel, axis=axis, rot=rot), node)

    def poly(self, name, verts, faces, mc, bevel=0.0, sharp=35.0, node=None, fix=True):
        return self._put(K.poly(name, verts, faces, mc=mc, bevel=bevel, sharp=sharp, fix_normals=fix), node)

    def tube(self, name, pts, r, mc, n=6, r_end=None, caps=(True, True), sharp=50.0, node=None):
        return self._put(A.tube(name, pts, r, mc, n=n, r_end=r_end, caps=caps, sharp=sharp), node)

    def lathe(self, name, prof, n, mc, at=(0, 0, 0), cap_top=True, cap_bottom=False, sharp=40.0, sx=1.0, sy=1.0,
              node=None, paints=()):
        return self._put(A.lathe(name, prof, n, mc, at=at, cap_top=cap_top, cap_bottom=cap_bottom, sharp=sharp,
                                 sx=sx, sy=sy, paints=paints), node)

    def loft(self, name, rings, mc, cap_start=False, cap_end=True, sharp=40.0, node=None):
        return self._put(A.loft(name, rings, mc, cap_start=cap_start, cap_end=cap_end, sharp=sharp), node)

    def ball(self, name, r, loc, mc, segs=8, rings=5, scale=(1, 1, 1), smooth=True, node=None, jitter=0.0):
        """Deterministic UV sphere (bmesh's own is not byte-stable)."""
        bm = A.uv_sphere(bmesh.new(), segs, rings, r)
        for v in bm.verts:
            j = 1.0 + ((self.rng.random() * 2 - 1) * jitter if jitter else 0.0)
            v.co = Vector((v.co.x * scale[0] * j, v.co.y * scale[1] * j, v.co.z * scale[2] * j)) + Vector(loc)
        if jitter:
            A._fan_triangulate(bm)
        o = mesh._new_object(name, bm, mc[0], mc[1])
        mesh.finalize(o, bevel=0, sharp_deg=180 if smooth else 0, weighted=False)
        return self._put(o, node)

    def lump(self, name, at, r, color, scale=(1, 1, 1), segs=7, rings=4, jitter=0.12, sag=0.4, top=None,
             mat='M_Base', floor=None, node=None):
        return self._put(A.lump(self.ctx, name, at, r, scale=scale, color=color, segs=segs, rings=rings,
                                jitter=jitter, sag=sag, top=top, mat=mat, floor=floor), node)

    def puff(self, name, at, half, color, e=3.5, segs=8, rings=5, jitter=0.06, top=None, mat='M_Base', floor=None,
             node=None):
        return self._put(A.puff(self.ctx, name, at, half, color=color, e=e, segs=segs, rings=rings, jitter=jitter,
                                top=top, mat=mat, floor=floor), node)

    def beam(self, name, p0, p1, w, h, mc, bevel=0.0, open=(), roll=0.0, node=None):
        """Box of cross-section w x h running from p0 to p1 (lumber, rails,
        ladder stiles). `open` drops faces in beam-local dirs ('+z' = p1 end)."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        q = d.normalized().to_track_quat('Z', 'Y')
        M = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, 'Z')
        return self.box(name, (w, h, d.length), (0, 0, 0), mc, bevel=bevel, open=open, node=node, M=M)

    def rod(self, name, p0, p1, r, mc, segs=6, caps=True, node=None):
        """Straight round bar p0 -> p1."""
        return self.tube(name, [p0, p1], r, mc, n=segs, caps=(caps, caps), node=node)

    def ribbon(self, name, p0, p1, w, t, mc, node=None, keep='xy'):
        """Thin strap/wire/chain without end caps. keep='xy' -> 4 long faces
        (8 tris); 'x' -> only the faces normal to the horizontal perpendicular
        of p0->p1 (a wire mesh seen from the front, 4 tris); 'y' -> the other pair."""
        drop = ['-z', '+z'] + (['-y', '+y'] if keep == 'x' else []) + (['-x', '+x'] if keep == 'y' else [])
        return self.beam(name, p0, p1, w, t, mc, open=tuple(drop), node=node)

    def wheel(self, name, r, w, loc, tyre=B('rubber'), hub=B('trim.white'), segs=10, hub_r=0.55, axis='X',
              node=None):
        """Toy wheel: tyre cylinder + proud hub disc on both sides."""
        rot = (0, 90, 0) if axis == 'X' else (90, 0, 0)
        self.cyl(f'{name}_t', r, w, loc, tyre, segs=segs, rot=rot, bevel=0.01 if r >= 0.15 else 0.0, node=node)
        self.cyl(f'{name}_h', r * hub_r, w + 0.012, loc, hub, segs=max(6, segs - 2), rot=rot, node=node)

    def gable(self, name, x0, x1, y0, y1, z0, ridge, over=0.12, thick=0.06, mc=ROOF, node=None):
        """Simple two-slope roof with the ridge along Y (front gable)."""
        cx = (x0 + x1) / 2
        run = (x1 - x0) / 2
        slope = (ridge - z0) / run
        parts = []
        for s in (-1, 1):
            e = Vector((cx + s * (run + over), 0, z0 - slope * over))
            r = Vector((cx, 0, ridge))
            nrm = Vector((s * slope, 0, 1)).normalized()
            off = nrm * thick / 2
            # extend a little past the ridge so the two boards meet without a gap
            r2 = r + (r - e).normalized() * (thick * slope / max(1.0, math.hypot(1, slope)))
            p0, p1 = e + off, r2 + off
            p0.y = p1.y = (y0 + y1) / 2
            parts.append(self.beam(f'{name}_{"L" if s > 0 else "R"}', p0, p1, y1 - y0 + 2 * over, thick, mc,
                                   bevel=0.012, node=node))
        return parts

    # ---------------------------------------------------------------- finish
    def finish(self, dist=0.4, strength=0.5, rays=48):
        K.tag_materials()
        allparts = list(self.P)
        for n in self.nodes.values():
            allparts += n['parts']
        for v in self.vars.values():
            allparts += v
        if os.environ.get('B6B_TRIS') and os.environ.get('GB_SCRATCH'):
            rows = sorted(((mesh.tri_count(o), o.name) for o in allparts), reverse=True)
            with open(os.path.join(os.environ['GB_SCRATCH'], f'tris_{gb.ctx().name}.txt'), 'w') as f:
                f.write(f'total {sum(t for t, _ in rows)}\n' + ''.join(f'{t:5d} {n}\n' for t, n in rows))
        A.stable_normals(allparts)
        gb.ao.bake(allparts, rays=rays, dist=dist, strength=strength)
        lod0 = mesh.join(self.P, 'lod0')
        made = {'lod0': lod0}
        for name, parts in self.vars.items():
            v = mesh.join(parts, name)
            _attach(v, lod0)
            made[name] = v
        # parents first
        order = sorted(self.nodes, key=lambda n: (self.nodes[n]['parent'] is not None, n))
        for name in order:
            spec = self.nodes[name]
            piv = KV.pivot_node(name, tuple(spec['pivot']))
            if spec['parent']:
                _attach(piv, made[spec['parent']])
            m = mesh.join(spec['parts'], f'{name}_mesh')
            m.data.transform(Matrix.Translation(-spec['pivot']))
            m.matrix_basis = Matrix.Translation(spec['pivot'])
            _attach(m, piv)
            made[name] = piv
        for name, loc in self.anchors:
            gb.anchor(name, loc)
        tris = sum(mesh.tri_count(o) for o in gb.ctx().objects if o.type == 'MESH')
        print(f'GB_TRIS total={tris}')
        return made


def _attach(child, parent):
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.matrix_basis = parent.matrix_world.inverted() @ mw
    bpy.context.view_layer.update()
    return child


# --- shared little recipes ------------------------------------------------
def flowers(k, name, at, spread, n, colors, leaf='foliage.lime', h=0.18, size=0.045, node=None, mound=True):
    """A clump of leafy mound + `n` coloured flower heads scattered over it."""
    x, y, z = at
    if mound:
        k.lump(f'{name}_lf', (x, y, z + h * 0.45), spread, leaf, scale=(1, 1, h / spread), segs=6, rings=3,
               jitter=0.18, sag=0.2, floor=z, node=node)
    for i in range(n):
        a = (i / n) * math.tau + k.rng.random() * 0.6
        rr = spread * (0.25 + 0.6 * k.rng.random())
        fx, fy = x + math.cos(a) * rr, y + math.sin(a) * rr
        fz = z + h * (0.75 + 0.35 * (1 - rr / spread))
        k.ball(f'{name}_f{i}', size, (fx, fy, fz), B(colors[i % len(colors)]), segs=5, rings=3, node=node)
