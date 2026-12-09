"""Fixed-rig preview renders. Call AFTER export: preview objects are added to
the scene and must never be exported."""
import math
import os
import bpy
from mathutils import Vector

VIEWS = {  # name: (azimuth deg from front, elevation deg)
    'front': (0, 8),
    'three_quarter': (35, 25),
    'side': (90, 8),
    'back': (160, 20),
    'top': (20, 70),
}


def _bounds(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != 'MESH':
            continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


def render(ctx, out_dir, size=512, engine=None, views=('front', 'three_quarter', 'side', 'back')):
    engine = engine or os.environ.get('GB_PREVIEW', 'EEVEE').upper()
    scene = bpy.context.scene
    os.makedirs(out_dir, exist_ok=True)
    # lod1 overlaps lod0: never show both
    for o in bpy.context.scene.objects:
        if o.name == 'lod1' or (o.parent and o.parent.name == 'lod1'):
            o.hide_render = True
    lo, hi = _bounds([o for o in ctx.objects if not o.hide_render])
    centre = (lo + hi) / 2
    radius = max((hi - lo).length / 2, 0.3)

    # Ground / shadow catcher
    gme = bpy.data.meshes.new('pv_ground')
    s = radius * 12
    gme.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new('pv_ground', gme)
    gm = bpy.data.materials.new('pv_ground')
    gm.use_nodes = True
    bsdf = gm.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.58, 0.54, 0.46, 1)
    bsdf.inputs['Roughness'].default_value = 1.0
    gme.materials.append(gm)
    scene.collection.objects.link(ground)

    # Scale reference: 1.75 m grey post, offset to the side
    rme = bpy.data.meshes.new('pv_ref')
    x0 = hi.x + 0.5
    rme.from_pydata(
        [(x0, lo.y, 0), (x0 + 0.3, lo.y, 0), (x0 + 0.3, lo.y, 1.75), (x0, lo.y, 1.75),
         (x0, lo.y + 0.15, 0), (x0 + 0.3, lo.y + 0.15, 0), (x0 + 0.3, lo.y + 0.15, 1.75), (x0, lo.y + 0.15, 1.75)],
        [], [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7)])
    ref = bpy.data.objects.new('pv_ref', rme)
    scene.collection.objects.link(ref)

    world = bpy.data.worlds.new('pv_world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.52, 0.65, 0.80, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    scene.world = world

    sun_d = bpy.data.lights.new('pv_sun', 'SUN')
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.88, 0.72)
    sun_d.angle = math.radians(3)
    sun = bpy.data.objects.new('pv_sun', sun_d)
    sun.rotation_euler = (math.radians(52), 0, math.radians(-40))
    scene.collection.objects.link(sun)

    cam_d = bpy.data.cameras.new('pv_cam')
    cam_d.type = 'ORTHO'
    cam_d.ortho_scale = radius * 2.5
    cam_d.clip_end = 500
    cam = bpy.data.objects.new('pv_cam', cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    if engine == 'WORKBENCH':
        scene.render.engine = 'BLENDER_WORKBENCH'
        scene.display.shading.light = 'STUDIO'
        scene.display.shading.color_type = 'VERTEX'
    else:
        scene.render.engine = 'BLENDER_EEVEE'
        scene.eevee.taa_render_samples = 16
    try:
        scene.view_settings.view_transform = 'Khronos PBR Neutral'
    except TypeError:
        scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'

    paths = []
    for v in views:
        az, el = VIEWS[v]
        a, e = math.radians(az), math.radians(el)
        # front = -Y, so the camera sits at -Y for azimuth 0
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        cam.location = centre + d * (radius * 6 + 5)
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, f'{v}.png')
        bpy.ops.render.render(write_still=True)
        paths.append(scene.render.filepath)
    return paths
