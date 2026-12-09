"""Mesh builders. Everything is built with bmesh/data APIs (no bpy.ops), so
scripts are deterministic and work headless.

Every builder takes `mat` (library material name) and `color` (palette key).
For paint-slot materials (M_Siding, M_Trim, M_CarPaint, M_Cloth, M_Skin) the
vertex colour stays white (AO only) and `color` is just the Blender preview
colour — the game supplies the real paint at runtime."""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import gb
from . import materials
from .palette import pal

COL = 'Col'


def _new_object(name, bm, mat, color, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = Euler([math.radians(a) for a in rot], 'XYZ')
    if parent is not None:
        obj.parent = parent
    if mat:
        slot = materials.paint_slot(mat)
        me.materials.append(materials.mat(mat, preview=color if slot else None))
        paint(obj, 'white' if slot else color)
    gb.ctx().add(obj)
    return obj


def paint(obj, key, faces=None):
    """Fill vertex colour 'Col' with a palette colour (all faces, or `faces`
    = iterable of polygon indices)."""
    me = obj.data
    attr = me.color_attributes.get(COL) or me.color_attributes.new(COL, 'BYTE_COLOR', 'CORNER')
    me.color_attributes.active_color = attr
    me.color_attributes.render_color_index = me.color_attributes.find(COL)
    r, g, b = pal(key)
    polys = me.polygons if faces is None else [me.polygons[i] for i in faces]
    for p in polys:
        for li in p.loop_indices:
            attr.data[li].color = (r, g, b, 1.0)
    return obj


def box(name, size, loc=(0, 0, 0), mat='M_Base', color='white', rot=(0, 0, 0), parent=None):
    """Axis-aligned box of `size` (x, y, z) CENTRED at `loc`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    return _new_object(name, bm, mat, color, loc, rot, parent)


def cyl(name, radius, depth, loc=(0, 0, 0), mat='M_Base', color='white', segs=16,
        rot=(0, 0, 0), radius_top=None, parent=None):
    """Cylinder/cone along local Z, centred at `loc`."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=radius, radius2=radius if radius_top is None else radius_top,
                          depth=depth)
    return _new_object(name, bm, mat, color, loc, rot, parent)


def sphere(name, radius, loc=(0, 0, 0), mat='M_Base', color='white', segs=12, rings=8,
           scale=(1, 1, 1), parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    return _new_object(name, bm, mat, color, loc, (0, 0, 0), parent)


def prism(name, profile, depth, loc=(0, 0, 0), mat='M_Base', color='white', axis='Y',
          rot=(0, 0, 0), parent=None):
    """Extrude a closed 2D `profile` [(u, v), ...] (counter-clockwise) by
    `depth`, centred on the extrusion axis. axis='Y': profile in XZ, runs
    along Y (gable roofs, car side profiles turned 90). axis='X': profile in
    YZ. axis='Z': profile in XY."""
    bm = bmesh.new()
    h = depth / 2.0

    def to3(u, v, d):
        if axis == 'Y':
            return (u, d, v)
        if axis == 'X':
            return (d, u, v)
        return (u, v, d)

    front = [bm.verts.new(to3(u, v, -h)) for u, v in profile]
    back = [bm.verts.new(to3(u, v, h)) for u, v in profile]
    n = len(profile)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([front[j], front[i], back[i], back[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _new_object(name, bm, mat, color, loc, rot, parent)


def finalize(obj, bevel=0.03, sharp_deg=35.0, weighted=True):
    """Bevel hard edges (1 segment, hardened normals), mark sharp edges by
    angle, shade smooth and apply weighted normals. Call once per mesh, after
    painting, before AO."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    lim = math.radians(sharp_deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > lim)
    bm.to_mesh(me)
    bm.free()
    if bevel and bevel > 0:
        m = obj.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = 1
        m.limit_method = 'ANGLE'
        m.angle_limit = lim
        m.harden_normals = True
        m.miter_outer = 'MITER_SHARP'
    if weighted:
        w = obj.modifiers.new('wn', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
        w.weight = 50
    apply_modifiers(obj)
    return obj


def apply_modifiers(obj):
    """Bake the modifier stack into the mesh without bpy.ops."""
    if not obj.modifiers:
        return obj
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    new = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = obj.data
    name = old.name
    obj.modifiers.clear()
    obj.data = new
    bpy.data.meshes.remove(old)
    new.name = name
    attr = new.color_attributes.get(COL)
    if attr:
        new.color_attributes.active_color = attr
        new.color_attributes.render_color_index = new.color_attributes.find(COL)
    return obj


def join(objs, name, parent=None):
    """Join meshes into one object named `name`. Keeps vertex colours, custom
    normals, vertex groups and material slots. Order is sorted by name for
    determinism."""
    objs = sorted(objs, key=lambda o: o.name)
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=objs[0], object=objs[0],
                                       selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
    out = objs[0]
    c = gb.ctx()
    c.objects[:] = [o for o in c.objects if o is out or o not in objs]
    for me in [m for m in bpy.data.meshes if m.users == 0]:
        bpy.data.meshes.remove(me)
    out.name = name
    out.data.name = name
    # The joined node keeps the first part's transform; bake its rotation and
    # scale into the mesh so pivots (wheels, cranks, lids) spin on clean axes.
    loc, rot, scale = out.matrix_basis.decompose()
    rs = rot.to_matrix().to_4x4() @ Matrix.Diagonal(scale).to_4x4()
    if not rs.is_identity if hasattr(rs, 'is_identity') else rs != Matrix.Identity(4):
        out.data.transform(rs)
        out.matrix_basis = Matrix.Translation(loc)
    if parent is not None:
        out.parent = parent
    attr = out.data.color_attributes.get(COL)
    if attr:
        out.data.color_attributes.active_color = attr
        out.data.color_attributes.render_color_index = out.data.color_attributes.find(COL)
    return out


def tri_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)
