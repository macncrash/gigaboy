"""Shared humanoid rig. Every character uses the SAME bone names and rest
orientations (only lengths scale), so clips from an animation library bind to
any character by bone name.

Rest pose: standing, arms straight down at the sides, facing -Y.
Skinning is rigid: each body part is 100% weighted to one bone."""
import bpy
from mathutils import Vector
import gb

# name: (parent, head, tail, deform)  — metres for a 1.75 m adult, Blender space
_BONES = [
    ('root', None, (0, 0, 0), (0, 0, 0.12), False),
    ('hips', 'root', (0, 0, 0.95), (0, 0, 1.10), True),
    ('spine', 'hips', (0, 0, 1.10), (0, 0, 1.28), True),
    ('chest', 'spine', (0, 0, 1.28), (0, 0, 1.48), True),
    ('neck', 'chest', (0, 0, 1.48), (0, 0, 1.56), True),
    ('head', 'neck', (0, 0, 1.56), (0, 0, 1.78), True),
    ('shoulder_L', 'chest', (0.04, 0, 1.44), (0.19, 0, 1.44), True),
    ('upper_arm_L', 'shoulder_L', (0.19, 0, 1.44), (0.19, 0, 1.16), True),
    ('forearm_L', 'upper_arm_L', (0.19, 0, 1.16), (0.19, 0, 0.90), True),
    ('hand_L', 'forearm_L', (0.19, 0, 0.90), (0.19, 0, 0.78), True),
    ('prop_L', 'hand_L', (0.19, 0, 0.82), (0.19, -0.1, 0.82), False),
    ('thigh_L', 'hips', (0.09, 0, 0.95), (0.09, 0, 0.52), True),
    ('shin_L', 'thigh_L', (0.09, 0, 0.52), (0.09, 0, 0.10), True),
    ('foot_L', 'shin_L', (0.09, 0, 0.10), (0.09, -0.17, 0.02), True),
]


def _mirror(name, parent, head, tail, deform):
    flip = lambda v: (-v[0], v[1], v[2])
    return (name[:-2] + '_R', parent[:-2] + '_R' if parent.endswith('_L') else parent,
            flip(head), flip(tail), deform)


BONES = list(_BONES) + [_mirror(*b) for b in _BONES if b[0].endswith('_L')]
BONE_NAMES = [b[0] for b in BONES]
ADULT_HIP = 0.95


def humanoid(height=1.75, name='rig'):
    """Create the shared armature scaled to `height`. Returns the armature
    object (at origin, identity transform)."""
    s = height / 1.75
    data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[arm]):
        bpy.ops.object.mode_set(mode='EDIT')
        eb = data.edit_bones
        for bname, parent, head, tail, deform in BONES:
            b = eb.new(bname)
            b.head = Vector(head) * s
            b.tail = Vector(tail) * s
            b.use_deform = deform
            if parent:
                b.parent = eb[parent]
            # identical roll rule for every character: bone Z faces front (-Y)
            # (feet point forward, so their Z faces up instead)
            b.align_roll(Vector((0, 0, 1)) if bname.startswith(('foot', 'prop')) else Vector((0, -1, 0)))
        bpy.ops.object.mode_set(mode='OBJECT')
    arm['gb_hip_height'] = ADULT_HIP * s
    gb.ctx().add(arm)
    return arm


def bone_pos(arm, bone, t=0.5):
    """Armature-space point along a bone (t=0 head, 1 tail) — use this to place
    body parts so every proportion works."""
    b = arm.data.bones[bone]
    return b.head_local.lerp(b.tail_local, t)


def skin_rigid(arm, parts, name='body'):
    """parts: {bone_name: [mesh objects]}. Joins everything into one skinned
    mesh, each part 100% weighted to its bone."""
    all_objs = []
    for bone in sorted(parts):
        if bone not in arm.data.bones:
            raise KeyError(f'skin_rigid: unknown bone "{bone}"')
        for o in parts[bone]:
            vg = o.vertex_groups.new(name=bone)
            vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
            all_objs.append(o)
    body = gb.mesh.join(all_objs, name)
    body.parent = arm
    mod = body.modifiers.new('armature', 'ARMATURE')
    mod.object = arm
    return body
