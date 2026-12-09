"""gb — GIGaBOY Blender helper library.

The ONLY way asset scripts should touch Blender. Conventions (see
docs/overhaul/STYLE.md): 1 unit = 1 m; model FRONT faces Blender -Y (becomes
three.js +Z); up is +Z; origin on the ground at the footprint centre; node
names use [A-Za-z0-9_] only with _L/_R suffixes.
"""
import zlib
import random
import bpy

from . import palette, materials, mesh, ao, anchors, export, preview, rig, anim  # noqa: F401
from .palette import pal  # noqa: F401
from .materials import mat  # noqa: F401
from .anchors import anchor, collider  # noqa: F401


class Ctx:
    def __init__(self, name):
        self.name = name
        self.rng = random.Random(zlib.crc32(name.encode()))
        self.objects = []  # every exported object, in creation order

    def add(self, obj):
        self.objects.append(obj)
        return obj


_ctx = None


def begin(name):
    """Factory-clean scene, metric units, 30 fps, seeded rng."""
    global _ctx
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    scene.render.fps = 30
    materials._cache.clear()
    _ctx = Ctx(name)
    return _ctx


def ctx():
    return _ctx
