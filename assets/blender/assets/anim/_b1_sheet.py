"""B1 clip contact sheet (dev tool, not an asset).

Builds a character, binds library clips to it the way the game does (same
local rotations; hips translation scaled by hip height / 0.95) and renders a
grid: one row per clip, one column per sampled time. With --move the root
travels at the clip's ground speed over a striped ground, so a planted foot
must stay on the same stripe from column to column.

  blender -b --factory-startup -noaudio --python assets/blender/assets/anim/_b1_sheet.py -- \
      --char char_karen --clips walk,idle --cols 8 [--view side|front|tq|back|chase] [--size 220] \
      [--lib anim_npc] [--move] [--veh veh_euni] --out sheet.png
"""
import argparse
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(os.path.dirname(ASSETS), 'lib'))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ASSETS, 'char'))
sys.path.insert(0, os.path.join(ASSETS, 'veh'))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
import gb  # noqa: E402
from gb import rig  # noqa: E402

VIEWS = {'side': (90, 6), 'front': (0, 6), 'tq': (35, 18), 'back': (180, 10), 'chase': (165, 24), 'left': (-90, 6)}


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def find(name):
    for d in os.listdir(ASSETS):
        p = os.path.join(ASSETS, d, name + '.py')
        if os.path.exists(p):
            return p
    raise SystemExit(f'no script {name}')


def fcurves(act):
    try:
        return act.fcurves
    except AttributeError:
        out = []
        for layer in act.layers:
            for st in layer.strips:
                for cb in st.channelbags:
                    out.extend(cb.fcurves)
        return out


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--char', default='char_karen')
    ap.add_argument('--lib', default='anim_npc')
    ap.add_argument('--clips', default='idle')
    ap.add_argument('--cols', type=int, default=8)
    ap.add_argument('--view', default='side')
    ap.add_argument('--size', type=int, default=220)
    ap.add_argument('--move', action='store_true')
    ap.add_argument('--veh', default=None)
    ap.add_argument('--out', required=True)
    a = ap.parse_args(argv)

    ctx = gb.begin('sheet')
    veh = None
    if a.veh:
        load(find(a.veh), a.veh).build(ctx)
        veh = [o for o in bpy.data.objects if o.type in ('MESH', 'EMPTY')]
    before = set(bpy.data.objects)
    load(find(a.char), a.char).build(ctx)
    char_arm = [o for o in bpy.data.objects if o.type == 'ARMATURE' and o not in before][0]
    char_objs = [o for o in bpy.data.objects if o not in before]
    k = char_arm.get('gb_hip_height', 0.95) / 0.95

    speeds = {}
    if a.lib == 'self':
        import _b1_dog
        speeds = dict(_b1_dog.SPEED)
        k = 1.0
    else:
        lib_arm = rig.humanoid(1.75, name='librig')
        libmod = load(find(a.lib), a.lib)
    if a.lib == 'self':
        pass
    elif a.lib == 'anim_npc':
        import _b1_npc_anim as M
        speeds = M.author(lib_arm, report=lambda m: print('GB_ANIM', m))
    else:
        libmod.build(ctx)
    actions = {act.name: act for act in bpy.data.actions}
    if a.lib == 'self':
        k = 1.0
    for act in actions.values():
        for fc in fcurves(act):
            if fc.data_path.endswith('location'):
                for kp in fc.keyframe_points:
                    kp.co[1] *= k
                    kp.handle_left[1] *= k
                    kp.handle_right[1] *= k
    for o in bpy.data.objects:
        if o.name.startswith('librig'):
            o.hide_render = True

    scene = bpy.context.scene
    # striped ground (0.25 m bands along Y) to judge foot slip
    me = bpy.data.meshes.new('pv_ground')
    verts, faces = [], []
    n = 80
    for i in range(n):
        y0 = -10 + i * 0.25
        b = len(verts)
        verts += [(-6, y0, 0), (6, y0, 0), (6, y0 + 0.25, 0), (-6, y0 + 0.25, 0)]
        faces.append((b, b + 1, b + 2, b + 3))
    me.from_pydata(verts, [], faces)
    me.update()
    m0 = bpy.data.materials.new('g0'); m0.use_nodes = True
    m0.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.36, 0.42, 0.30, 1)
    m1 = bpy.data.materials.new('g1'); m1.use_nodes = True
    m1.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.46, 0.52, 0.38, 1)
    me.materials.append(m0); me.materials.append(m1)
    for i, p in enumerate(me.polygons):
        p.material_index = i % 2
    scene.collection.objects.link(bpy.data.objects.new('pv_ground', me))
    world = bpy.data.worlds.new('pv_world'); world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.62, 0.70, 0.80, 1)
    scene.world = world
    sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 3.0; sd.angle = math.radians(4)
    sun = bpy.data.objects.new('sun', sd); sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    scene.collection.objects.link(sun)
    cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'
    cam = bpy.data.objects.new('cam', cd); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 8
    try:
        scene.view_settings.view_transform = 'Khronos PBR Neutral'
    except TypeError:
        pass
    S = a.size
    scene.render.resolution_x = S
    scene.render.resolution_y = int(S * 1.25)
    scene.render.image_settings.file_format = 'PNG'
    H = 2.2 if not a.veh else 2.4
    cd.ortho_scale = H * 1.25 / 1.25 * 1.0 + 0.3 if a.lib != 'self' else 1.4

    ad = char_arm.animation_data or char_arm.animation_data_create()
    clips = a.clips.split(',')
    rows = []
    tmp = a.out + '.tile.png'
    for clip in clips:
        act = actions[clip]
        f0, f1 = act.frame_range
        dur = max(1.0, f1 - f0)
        ad.action = act
        try:
            ad.action_slot = act.slots[0]
        except Exception:
            pass
        row = []
        for c in range(a.cols):
            fr = f0 + dur * c / a.cols if clip not in ('dodge_jump', 'catch', 'getup') else f0 + dur * c / (a.cols - 1)
            scene.frame_set(int(fr), subframe=fr - int(fr))
            dy = 0.0
            if a.move and clip in speeds:
                dy = -speeds[clip] * k * (fr - f0) / 30.0
            for o in char_objs:
                if o.parent is None:
                    o.location.y = dy
            bpy.context.view_layer.update()
            az, el = VIEWS[a.view]
            A, E = math.radians(az), math.radians(el)
            d = Vector((math.sin(A) * math.cos(E), -math.cos(A) * math.cos(E), math.sin(E)))
            centre = Vector((0, dy, 0.95 if not a.veh else 0.9)) if a.lib != 'self' else Vector((0, dy, 0.5))
            cam.location = centre + d * 12
            cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = tmp
            bpy.ops.render.render(write_still=True)
            img = bpy.data.images.load(tmp, check_existing=False)
            px = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
            bpy.data.images.remove(img)
            row.append(px)
        rows.append(np.concatenate(row, axis=1))
        print('GB_SHEET row', clip)
    sheet = np.concatenate(rows[::-1], axis=0)
    h, w = sheet.shape[:2]
    out = bpy.data.images.new('sheet', w, h)
    out.pixels = sheet.ravel()
    out.filepath_raw = a.out
    out.file_format = 'PNG'
    out.save()
    os.remove(tmp)
    print('GB_SHEET', a.out)


main()
