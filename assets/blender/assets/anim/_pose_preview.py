"""Rider-on-bike pose preview (dev tool, not an asset).

Builds veh_ebike + char_rider in one scene, authors the anim_rider_ebike
clips onto the rider's armature, applies a clip at a frame (pedal clips also
turn the crank; steer poses are layered ADDITIVELY over ride_idle and turn the
bars) and renders perspective views, including the chase camera.

  blender -b --factory-startup -noaudio --python assets/blender/assets/anim/_pose_preview.py -- \
      --poses pedal:0,pedal:8,throw_R:7 [--views side,chase,front,back] [--size 560] \
      [--out assets/previews/anim_rider_ebike] [--no-rider] [--no-bike] [--check]
Output: <out>/<clip>_<frame>_<view>.png
"""
import argparse
import importlib.util
import math
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(ASSETS)))
sys.path.insert(0, os.path.join(os.path.dirname(ASSETS), 'lib'))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from mathutils import Vector, Matrix  # noqa: E402
import gb  # noqa: E402
import _rider_anim as RA  # noqa: E402

CAMS = {  # name: (camera position, look-at, focal mm)
    'side': ((4.6, -0.15, 1.05), (0, -0.05, 0.82), 50),
    'chase': ((1.1, 4.6, 2.35), (0, -0.25, 0.92), 50),
    'back': ((0.0, 4.4, 1.9), (0, -0.2, 0.92), 50),
    'front': ((-1.6, -4.2, 1.45), (0, 0.0, 0.85), 50),
    'top': ((0.4, 1.2, 5.0), (0, 0, 0.6), 50),
    'side_r': ((-4.6, -0.15, 1.05), (0, -0.05, 0.82), 50),
    'face': ((-0.45, -1.6, 1.6), (0, -0.12, 1.42), 60),
    'bag': ((0.6, 1.9, 2.0), (0, 0.05, 1.3), 60),
    'bike_chase': ((0.9, 3.4, 1.7), (0, 0.0, 0.6), 50),
    'car_tq': ((4.6, -6.4, 2.8), (0, -0.3, 0.55), 50),
    'car_rear': ((-3.2, 7.0, 2.6), (0, 0.3, 0.55), 50),
    'car_side': ((7.5, 0.0, 1.3), (0, 0.0, 0.62), 50),
    'car_fender': ((3.2, -3.4, 1.1), (0.7, -1.6, 0.55), 50),
}


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def setup_render(size):
    scene = bpy.context.scene
    gme = bpy.data.meshes.new('pv_ground')
    s = 40
    gme.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new('pv_ground', gme)
    gm = bpy.data.materials.new('pv_ground')
    gm.use_nodes = True
    b = gm.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (0.13, 0.13, 0.16, 1)   # asphalt-ish
    b.inputs['Roughness'].default_value = 1.0
    gme.materials.append(gm)
    scene.collection.objects.link(ground)
    # 1.75 m reference post beside the bike
    rme = bpy.data.meshes.new('pv_ref')
    x0, y0 = 0.9, -1.2
    rme.from_pydata([(x0, y0, 0), (x0 + 0.1, y0, 0), (x0 + 0.1, y0, 1.75), (x0, y0, 1.75),
                     (x0, y0 + 0.1, 0), (x0 + 0.1, y0 + 0.1, 0), (x0 + 0.1, y0 + 0.1, 1.75), (x0, y0 + 0.1, 1.75)],
                    [], [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7)])
    scene.collection.objects.link(bpy.data.objects.new('pv_ref', rme))
    world = bpy.data.worlds.new('pv_world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.52, 0.65, 0.80, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    scene.world = world
    sd = bpy.data.lights.new('pv_sun', 'SUN')
    sd.energy = 3.2
    sd.color = (1.0, 0.88, 0.72)
    sd.angle = math.radians(3)
    sun = bpy.data.objects.new('pv_sun', sd)
    sun.rotation_euler = (math.radians(52), 0, math.radians(-40))
    scene.collection.objects.link(sun)
    cd = bpy.data.cameras.new('pv_cam')
    cam = bpy.data.objects.new('pv_cam', cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 16
    try:
        scene.view_settings.view_transform = 'Khronos PBR Neutral'
    except TypeError:
        scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = 'PNG'
    return cam


def shoot(cam, view, path):
    pos, at, lens = CAMS[view]
    cam.data.lens = lens
    cam.location = pos
    d = (Vector(at) - Vector(pos)).normalized()
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def apply_clip(arm, clip, frame, base='ride_idle'):
    ad = arm.animation_data
    for t in ad.nla_tracks:
        t.mute = True
        t.is_solo = False
        for st in t.strips:
            st.blend_type = 'REPLACE'
            st.extrapolation = 'HOLD'
    ad.action = None
    if clip.endswith('_pose'):          # additive pose layered over the base clip
        ad.nla_tracks[base].mute = False
        tr = ad.nla_tracks[clip]
        tr.mute = False
        tr.strips[0].blend_type = 'COMBINE'
    else:
        ad.nla_tracks[clip].mute = False
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--poses', default='ride_idle:0')
    ap.add_argument('--views', default='side,chase,front')
    ap.add_argument('--size', type=int, default=560)
    ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'previews', 'anim_rider_ebike'))
    ap.add_argument('--no-rider', action='store_true')
    ap.add_argument('--no-bike', action='store_true')
    ap.add_argument('--veh', default='veh_ebike', help='vehicle script to load (anchor checks only for veh_ebike)')
    a = ap.parse_args(argv)
    ctx = gb.begin('pose_preview')
    objs = {}
    if not a.no_bike:
        load(os.path.join(ASSETS, 'veh', a.veh + '.py'), a.veh).build(ctx)
        objs = {o.name: o for o in bpy.data.objects}
        bpy.context.view_layer.update()
        mw = lambda n: objs[n].matrix_world.translation
        checks = {} if a.veh != 'veh_ebike' else {'anchor_seat': RA.SEAT, 'anchor_grip_L': RA.grip('L'), 'anchor_grip_R': RA.grip('R'),
                  'anchor_pedal_L': RA.pedal_pos('L', 0), 'anchor_pedal_R': RA.pedal_pos('R', 0)}
        for n, want in checks.items():
            err = (mw(n) - want).length
            print(f'GB_CHECK {n:16s} bike={tuple(round(v, 3) for v in mw(n))} anim={tuple(round(v, 3) for v in want)} '
                  f'{"OK" if err < 0.005 else "MISMATCH %.3f" % err}')
    arm = None
    if not a.no_rider:
        arm, body = load(os.path.join(ASSETS, 'char', 'char_rider.py'), 'char_rider').build(ctx)
        RA.author(arm, report=lambda m: None)
    cam = setup_render(a.size)
    os.makedirs(a.out, exist_ok=True)
    for spec in a.poses.split(','):
        clip, frame = spec.split(':')
        frame = int(frame)
        if arm is not None and clip != 'none':
            apply_clip(arm, clip, frame)
        if objs and a.veh == 'veh_ebike':
            crank = 360.0 * frame / 30.0 if clip == 'pedal' else 0.0
            objs['crank'].rotation_euler.x = math.radians(crank)
            for s in ('pedal_L', 'pedal_R'):
                objs[s].rotation_euler.x = -math.radians(crank)
            steer = {'steer_L_pose': 25.0, 'steer_R_pose': -25.0}.get(clip, 0.0)
            m = Matrix.Rotation(math.radians(-RA.HEAD_ANGLE), 3, 'X') @ Matrix.Rotation(math.radians(steer), 3, 'Z')
            objs['steer_pivot'].rotation_euler = m.to_euler('XYZ')
            bpy.context.view_layer.update()
        for v in a.views.split(','):
            shoot(cam, v, os.path.join(a.out, f'{clip}_{frame}_{v}.png'))
            print('GB_PREVIEW', os.path.join(a.out, f'{clip}_{frame}_{v}.png'))


main()
