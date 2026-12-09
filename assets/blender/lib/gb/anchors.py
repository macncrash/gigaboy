"""Gameplay anchors and colliders, exported as empty nodes."""
import bpy
from mathutils import Matrix, Vector
import gb


def _empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = 'PLAIN_AXES'
    e.empty_display_size = 0.2
    bpy.context.scene.collection.objects.link(e)
    if parent is not None:
        # `loc` is in world space: convert through the parent's full, current
        # transform (rotation included; freshly made parents need an update).
        bpy.context.view_layer.update()
        e.parent = parent
        e.matrix_basis = parent.matrix_world.inverted() @ Matrix.Translation(Vector(loc))
    else:
        e.location = loc
    gb.ctx().add(e)
    return e


def anchor(name, loc, parent=None):
    """Empty named anchor_<name> at Blender-space `loc` (world coords)."""
    return _empty(f'anchor_{name}', loc, parent)


def collider(index, center, half_extents, parent=None):
    """Box collider empty: col_box_<index>; scale = half extents."""
    e = _empty(f'col_box_{index}', center, parent)
    e.scale = half_extents
    return e
