"""Perspective "street view" previews for scenery (not an asset).

  blender -b --factory-startup -noaudio --python assets/blender/assets/house/_preview.py -- \
      --asset house_craftsman_a --out <dir> [--shots street,porch,...] [--size 768] [--with a,b,c]

Builds the asset like run.py (no export), adds a simple street context
(road / kerb / park strip / sidewalk / lawn in palette colours, all in the
house frame: the lot line is y=0, the road centre is y=-6) and renders
perspective shots. `--with` places other built scenery assets (mailbox, tree,
fence) at their street positions for a composite check.
"""
import argparse
import importlib.util
import glob
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'lib'))
import gb  # noqa: E402

# name: (camera position, look-at target, lens mm)
SHOTS = {
    # chase cam: 2.6 m high, ~12 m from the porch, 30 deg off the house normal
    'street': ((-1.6 + 12 * math.sin(math.radians(30)), 2.0 - 12 * math.cos(math.radians(30)), 2.6), (-0.6, 3.0, 2.2), 30),
    'street_l': ((-1.6 - 12 * math.sin(math.radians(30)), 2.0 - 12 * math.cos(math.radians(30)), 2.6), (0.0, 3.0, 2.2), 30),
    'chase': ((-14.0, -6.0, 2.6), (6.0, 0.0, 1.8), 32),          # riding past, looking down the street
    'far': ((14.0, -24.0, 7.0), (0.0, 4.0, 2.5), 45),
    'porch': ((-0.2, -3.2, 1.7), (-1.6, 1.0, 1.3), 30),
    'bay': ((3.2, -2.6, 1.6), (1.6, 1.5, 1.6), 32),
    'eave': ((-7.5, 0.5, 1.6), (-3.6, 6.0, 3.0), 28),
    'back3q': ((8.0, 18.5, 4.5), (0.0, 6.0, 2.2), 30),
    'prop': ((1.6, -2.4, 1.4), (0.0, 0.0, 0.7), 40),            # small props at the origin
    'prop2': ((-1.9, -1.6, 1.0), (0.0, 0.0, 0.6), 40),
    'eave_cu': ((-5.6, 3.0, 2.2), (-3.9, 4.5, 3.1), 35),
    'gable_cu': ((1.5, -2.5, 3.2), (0.5, 1.5, 4.2), 35),
    'tree': ((9.0, -9.0, 2.5), (0.0, 0.0, 3.3), 35),
}

# other assets placed in the house frame (x, y, rot_z deg)
PLACE = {
    'prop_mailbox_a': [(3.6, -1.4, 0)],
    'tree_oak_a': [(-3.0, -1.4, 0), (8.0, -1.4, 40)],
    'prop_fence_picket_2m': [(-4.0, 0.0, 0), (-2.65, 0.0, 0), (0.65, 0.0, 0), (2.4, 0.0, 0)],
}


def _plane(name, x0, x1, y0, y1, z, key):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*gb.pal(key), 1)
    b.inputs['Roughness'].default_value = 0.95
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def street():
    # (house frame) lot line y=0, sidewalk -1..0, park strip -1.8..-1, kerb -2..-1.8, road < -2
    _plane('ctx_road', -40, 40, -14, -2.0, 0.0, 'asphalt.base')
    _plane('ctx_kerb', -40, 40, -2.0, -1.8, 0.14, 'concrete.curb')
    _plane('ctx_strip', -40, 40, -1.8, -1.0, 0.02, 'grass.strip')
    _plane('ctx_walk', -40, 40, -1.0, 0.0, 0.03, 'concrete.sidewalk')
    _plane('ctx_lawn', -40, 40, 0.0, 40, 0.01, 'grass.lawn')
    _plane('ctx_drive', 2.4, 5.0, -2.0, 14, 0.035, 'concrete.driveway')
    _plane('ctx_line', -40, 40, -6.08, -5.92, 0.005, 'asphalt.line_yellow')


def import_glb(name, x, y, rz):
    path = os.path.join(ROOT, '..', 'glb', f'{name}.glb')
    if not os.path.exists(path):
        return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(f'ctx_{name}', None)
    bpy.context.scene.collection.objects.link(root)
    root.location = (x, y, 0)
    root.rotation_euler = (0, 0, math.radians(rz))
    for o in new:
        if o.parent is None:
            mw = o.matrix_world.copy()
            o.parent = root
            o.matrix_world = root.matrix_world @ mw
        if o.name.startswith('lod1'):
            o.hide_render = True


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    ap = argparse.ArgumentParser()
    ap.add_argument('--asset', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--shots', default='street,street_l,chase,far,porch,bay,eave,back3q')
    ap.add_argument('--size', type=int, default=768)
    ap.add_argument('--with', dest='others', default='')
    ap.add_argument('--nostreet', action='store_true')
    ap.add_argument('--lod1', action='store_true', help='render lod1 instead of lod0')
    a = ap.parse_args(argv)
    hit = glob.glob(os.path.join(ROOT, 'assets', '*', a.asset + '.py'))[0]
    spec = importlib.util.spec_from_file_location(a.asset, hit)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    ctx = gb.begin(a.asset)
    mod.build(ctx)
    for o in list(ctx.objects):
        if o.name.startswith('lod1'):
            o.hide_render = not a.lod1
        if o.name.startswith(('lod0', 'window_pane')):
            o.hide_render = a.lod1
    gb.preview.render(ctx, a.out, size=a.size, views=())       # lights, world, ground, ref post
    scene = bpy.context.scene
    if not a.nostreet:
        bpy.data.objects['pv_ground'].hide_render = True
        street()
        for n in [s for s in a.others.split(',') if s]:
            for x, y, rz in PLACE.get(n, []):
                import_glb(n, x, y, rz)
    cam = scene.camera
    cam.data.type = 'PERSP'
    scene.render.resolution_y = int(a.size * 0.66)
    scene.eevee.taa_render_samples = 32
    for name in a.shots.split(','):
        pos, tgt, lens = SHOTS[name]
        cam.data.lens = lens
        cam.location = pos
        d = Vector(tgt) - Vector(pos)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(a.out, f'{name}.png')
        bpy.ops.render.render(write_still=True)


main()
