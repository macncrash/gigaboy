"""A1 rider-on-vehicle pose preview + contact check (dev tool, not an asset).

Like _pose_preview.py, but for any courier on either vehicle:

  blender -b --factory-startup -noaudio --python assets/blender/assets/anim/_a1_pose_preview.py -- \
      --veh veh_moped --char char_rider_multiapper --poses pedal:0,throw_R:7 \
      [--views side,chase,front] [--size 560] [--out DIR] [--check]

--veh veh_moped uses the anim_rider_moped clips (_a1_moped_anim), --veh
veh_ebike the anim_rider_ebike clips (_rider_anim). Steer poses are layered
additively over ride_idle and turn the bars; e-bike pedal clips turn the crank.

--check prints, per pose: the anchor/constant agreement, the distance from each
posed hand to its grip, each sole to its pedal/footboard, the pelvis to the
seat, and how many posed body vertices sit inside the vehicle's solid parts
(lod0 / front fairing) — the numbers to keep at ~0.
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
from mathutils.bvhtree import BVHTree  # noqa: E402
import gb  # noqa: E402

CAMS = {  # name: (camera position, look-at, focal mm)
    'side': ((4.6, -0.15, 1.05), (0, -0.05, 0.82), 50),
    'side_r': ((-4.6, -0.15, 1.05), (0, -0.05, 0.82), 50),
    'chase': ((1.1, 4.6, 2.35), (0, -0.25, 0.92), 50),
    'back': ((0.0, 4.4, 1.9), (0, -0.2, 0.92), 50),
    'front': ((-1.6, -4.2, 1.45), (0, 0.0, 0.85), 50),
    'tq': ((2.6, -3.0, 1.7), (0, 0.0, 0.8), 50),
    'top': ((0.4, 1.2, 5.0), (0, 0, 0.6), 50),
    'knee': ((1.6, -1.3, 1.1), (0.1, -0.2, 0.7), 50),
    'face': ((-0.45, -1.6, 1.6), (0, -0.12, 1.42), 60),
    'far_chase': ((0.0, 30.0, 9.0), (0, 0, 0.9), 50),
}


def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def setup_render(size):
    scene = bpy.context.scene
    gme = bpy.data.meshes.new('pv_ground')
    s = 60
    gme.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new('pv_ground', gme)
    gm = bpy.data.materials.new('pv_ground')
    gm.use_nodes = True
    b = gm.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (0.13, 0.13, 0.16, 1)
    b.inputs['Roughness'].default_value = 1.0
    gme.materials.append(gm)
    scene.collection.objects.link(ground)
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
    cam = bpy.data.objects.new('pv_cam', bpy.data.cameras.new('pv_cam'))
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
    if clip.endswith('_pose'):
        ad.nla_tracks[base].mute = False
        tr = ad.nla_tracks[clip]
        tr.mute = False
        tr.strips[0].blend_type = 'COMBINE'
    else:
        ad.nla_tracks[clip].mute = False
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()


def bvh_of(objs):
    """World-space BVH of (evaluated) mesh objects."""
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        mw = o.matrix_world
        base = len(verts)
        verts.extend(mw @ v.co for v in me.vertices)
        polys.extend([base + i for i in p.vertices] for p in me.polygons)
        ev.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys)


def inside_count(points, bvh):
    """Points inside a closed-ish solid: ray parity along +Z and -X (both must
    say inside). Returns the indices (into `points`) found inside."""
    n = []
    for k, p in enumerate(points):
        ins = True
        for d in (Vector((0, 0, 1)), Vector((-1, 0, 0.001))):
            hits, o = 0, p.copy()
            for _ in range(12):
                loc, nrm, idx, dist = bvh.ray_cast(o, d)
                if loc is None:
                    break
                hits += 1
                o = loc + d * 1e-4
            ins = ins and (hits % 2 == 1)
        if ins:
            n.append(k)
    return n


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--veh', default='veh_moped')
    ap.add_argument('--char', default='char_rider_multiapper')
    ap.add_argument('--poses', default='ride_idle:0')
    ap.add_argument('--views', default='side,chase,front')
    ap.add_argument('--size', type=int, default=560)
    ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'previews', 'anim_rider_moped'))
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--no-render', action='store_true')
    a = ap.parse_args(argv)
    moped = a.veh == 'veh_moped'
    if moped:
        import _a1_moped_anim as M
    else:
        import _rider_anim as M
    ctx = gb.begin('a1_pose_preview')
    load(os.path.join(ASSETS, 'veh', a.veh + '.py'), a.veh).build(ctx)
    objs = {o.name: o for o in bpy.data.objects}
    bpy.context.view_layer.update()
    mw = lambda n: objs[n].matrix_world.translation.copy()
    if moped:
        want = {'anchor_seat': M.SEAT, 'anchor_grip_L': M.grip('L'), 'anchor_grip_R': M.grip('R'),
                'anchor_pedal_L': M.foot('L'), 'anchor_pedal_R': M.foot('R')}
    else:
        want = {'anchor_seat': M.SEAT, 'anchor_grip_L': M.grip('L'), 'anchor_grip_R': M.grip('R'),
                'anchor_pedal_L': M.pedal_pos('L', 0), 'anchor_pedal_R': M.pedal_pos('R', 0)}
    for n, w in want.items():
        err = (mw(n) - w).length
        print(f'GB_CHECK {n:16s} veh={tuple(round(v, 3) for v in mw(n))} anim={tuple(round(v, 3) for v in w)} '
              f'{"OK" if err < 0.005 else "MISMATCH %.3f" % err}')
    veh_meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    arm, body = load(os.path.join(ASSETS, 'char', a.char + '.py'), a.char).build(ctx)
    M.author(arm, report=lambda m: print('GB_ANIM', m))
    cam = None if a.no_render else setup_render(a.size)
    os.makedirs(a.out, exist_ok=True)
    solid = [o for o in veh_meshes if o.name in ('lod0', 'front', 'fork')]
    for spec in a.poses.split(','):
        clip, frame = spec.split(':')
        frame = int(frame)
        apply_clip(arm, clip, frame)
        steer = {'steer_L_pose': 25.0, 'steer_R_pose': -25.0}.get(clip, 0.0)
        ha = M.HEAD_ANGLE
        m = Matrix.Rotation(math.radians(-ha), 3, 'X') @ Matrix.Rotation(math.radians(steer), 3, 'Z')
        objs['steer_pivot'].rotation_euler = m.to_euler('XYZ')
        if not moped:
            crank = 360.0 * frame / 30.0 if clip == 'pedal' else 0.0
            objs['crank'].rotation_euler.x = math.radians(crank)
            for s in ('pedal_L', 'pedal_R'):
                objs[s].rotation_euler.x = -math.radians(crank)
        bpy.context.view_layer.update()
        if a.check:
            pb = arm.pose.bones
            W = lambda b, t=0.0: arm.matrix_world @ (pb[b].head if t == 0 else pb[b].tail)
            msg = []
            for sd in ('L', 'R'):
                if clip.startswith('throw') or clip in ('wipeout', 'getup', 'celebrate') and sd == 'R':
                    continue
                g = mw(f'anchor_grip_{sd}')
                # grip should sit ~in the palm: hand bone midpoint
                hm = (W(f'hand_{sd}') + W(f'hand_{sd}', 1)) / 2
                msg.append(f'hand{sd}->grip {(hm - g).length * 100:4.1f}cm')
            if clip not in ('wipeout', 'getup'):
                for sd in ('L', 'R'):
                    an = W(f'foot_{sd}')
                    p = mw(f'anchor_pedal_{sd}')
                    msg.append(f'ankle{sd} z-above-pedal {(an.z - p.z) * 100:4.1f}cm dy {(an.y - p.y) * 100:4.1f}')
            hips = W('hips')
            msg.append(f'hips z {hips.z:.3f}')
            dg = bpy.context.evaluated_depsgraph_get()
            ev = body.evaluated_get(dg)
            me = ev.to_mesh()
            pts = [(body.matrix_world @ v.co, v.groups[0].group if v.groups else -1) for v in me.vertices]
            ev.to_mesh_clear()
            bvh = bvh_of(solid)
            # only test points near the vehicle to keep it fast
            near = [(p, g) for p, g in pts if -1.0 < p.y < 1.0 and abs(p.x) < 0.45 and p.z < 1.35]
            ins = inside_count([p for p, g in near], bvh)
            by = {}
            for k in ins:
                gname = body.vertex_groups[near[k][1]].name if near[k][1] >= 0 else '?'
                by[gname] = by.get(gname, 0) + 1
                if os.environ.get('GB_DEBUG'):
                    print('GB_INSIDE', gname, tuple(round(c, 3) for c in near[k][0]))
            msg.append(f'body-verts-inside-vehicle {len(ins)} {by}')
            print(f'GB_CHECK {clip}:{frame} ' + ' | '.join(msg))
        if cam is not None:
            for v in a.views.split(','):
                path = os.path.join(a.out, f'{a.char}_{a.veh}_{clip}_{frame}_{v}.png')
                shoot(cam, v, path)
                print('GB_PREVIEW', path)


main()
