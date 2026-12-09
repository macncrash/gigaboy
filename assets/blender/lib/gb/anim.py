"""Keyframed clips -> NLA tracks (one track per clip, named after the clip).

Rotations are given in ARMATURE SPACE as Euler XYZ degrees relative to the
rest pose (Blender axes: +X = character's left, -Y = front, +Z = up), which
is far easier to reason about than bone-local axes:
  rot=(-40, 0, 0) on a limb  -> swings it FORWARD/up   (negative X)
  rot=( 40, 0, 0)            -> swings it BACKWARD
  rot=(0, 0,  30)            -> yaws to the character's LEFT
  rot=(0, 25, 0) on arm_L    -> lifts it sideways away from the body (L side)
Child bones inherit parent motion, as usual."""
import math
import bpy
from mathutils import Euler, Vector


def _local_quat(pbone, rot_deg):
    rest = pbone.bone.matrix_local.to_3x3()
    world = Euler([math.radians(a) for a in rot_deg], 'XYZ').to_matrix()
    return (rest.inverted() @ world @ rest).to_quaternion()


def _local_loc(pbone, loc):
    return pbone.bone.matrix_local.to_3x3().inverted() @ Vector(loc)


def clip(arm, name, keys, fps=30):
    """keys: {frame: {bone: {'rot': (x, y, z) deg, 'loc': (x, y, z) m}}}.
    For a seamless loop make the last frame equal the first. Only 'hips' and
    'root' should use 'loc'."""
    scene = bpy.context.scene
    scene.render.fps = fps
    ad = arm.animation_data or arm.animation_data_create()
    act = bpy.data.actions.new(name)
    ad.action = act
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    last = None
    for frame in sorted(keys):
        for bone in sorted(keys[frame]):
            ch = keys[frame][bone]
            pb = arm.pose.bones[bone]
            if 'rot' in ch:
                q = _local_quat(pb, ch['rot'])
                prev = pb.rotation_quaternion.copy()
                if prev.dot(q) < 0:
                    q.negate()
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=frame)
            if 'loc' in ch:
                pb.location = _local_loc(pb, ch['loc'])
                pb.keyframe_insert('location', frame=frame)
        last = frame
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, int(min(keys)), act)
    strip.name = name
    if slot is not None:
        try:
            strip.action_slot = slot
        except Exception:
            pass
    ad.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    scene.frame_start = 0
    scene.frame_end = max(scene.frame_end if scene.frame_end != 250 else 0, int(last))
    return act
