"""_b6d_car — private helpers for package B6d parked/ambient vehicles.

Builds on the A4 lofted body (`_a4_body`, imported, not edited) and
gb.kit_vehicle. Axes as everywhere: +X = vehicle's left, -Y = front.

    side_s(side, a, b)                  s-range on the left (+1) / right (-1) side
    lamps(parts, front, rear)           head/tail lamps with bezels + the four anchors
    mirrors(parts, y, z, x)             black wing mirrors
    roof_rails(parts, x, y0, y1, z)     rails on feet (+ optional cross bars)
    wheels(R, W, axles, track, ...)     wheel_FL/FR/RL/RR nodes (pivot at the axle)
    finish(parts, collider)             AO + join lod0 (+ debug tri breakdown)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _a4_body as B  # noqa: E402
from _a4_body import S  # noqa: E402,F401

G = dict(mat='M_Glass', color='glass.dark')


def side_s(side, a, b):
    return (a, b) if side > 0 else (S(b), S(a))


def lamps(parts, front=None, rear=None):
    """front = (x, y, z, w, h) per side (mirrored), rear likewise. Adds anchors."""
    for sd, sx in (('L', 1), ('R', -1)):
        if front:
            x, y, z, w, h = front
            parts.append(B.box(f'head_{sd}', (w, 0.05, h), (sx * x, y + 0.004, z), mat='M_Emit',
                               color='emit.headlight', bevel=0.012))
            parts.append(B.box(f'headbz_{sd}', (w + 0.04, 0.03, h + 0.03), (sx * x, y + 0.012, z), color='ink'))
            gb.anchor(f'headlight_{sd}', (sx * x, y - 0.025, z))
        if rear:
            x, y, z, w, h = rear
            parts.append(B.box(f'tail_{sd}', (w, 0.05, h), (sx * x, y - 0.004, z), mat='M_Emit',
                               color='emit.taillight', bevel=0.012))
            parts.append(B.box(f'tailbz_{sd}', (w + 0.03, 0.03, h + 0.03), (sx * x, y - 0.012, z), color='ink'))
            gb.anchor(f'taillight_{sd}', (sx * x, y + 0.025, z))


def mirrors(parts, y, z, x, color='rubber'):
    for sd, side in (('L', 1), ('R', -1)):
        parts.append(B.box(f'mirror_{sd}', (0.15, 0.08, 0.11), (side * x, y, z), mat='M_Base', color=color,
                           bevel=0.025))
        parts.append(B.box(f'mirror_glass_{sd}', (0.11, 0.02, 0.08), (side * x, y + 0.04, z), mat='M_Glass',
                           color='glass.day'))


def roof_rails(parts, x, y0, y1, z, bars=(), color='rubber'):
    for sd, side in (('L', 1), ('R', -1)):
        xx = side * x
        parts.append(kv.tube(f'rail_{sd}', [(xx, y0, z - 0.02), (xx, y0 + 0.1, z + 0.05), (xx, y1 - 0.1, z + 0.05),
                                            (xx, y1, z - 0.02)], 0.022, color=color, segs=4, radius2=0.028,
                             side=(1, 0, 0), fillet=0.05, fillet_steps=1, bevel=0.0))
    for i, y in enumerate(bars):
        parts.append(B.box(f'bar{i}', (2 * x + 0.04, 0.06, 0.03), (0, y, z + 0.07), color=color))


def wheels(R, W, axles, track, segs=14, rim_ratio=0.64, rim_color='metal.aluminium', names=None, **kw):
    out = []
    names = names or (('wheel_FL', 0, 1), ('wheel_FR', 0, -1), ('wheel_RL', 1, 1), ('wheel_RR', 1, -1))
    for name, ai, sx in names:
        out.append(B.wheel(name, R, W, (sx * track, axles[ai], R), sx, segs=segs, rim_ratio=rim_ratio,
                           rim_color=rim_color, **kw))
    return out


def finish(parts, collider=None, name='lod0', dist=0.6):
    if os.environ.get('B6D_DEBUG'):
        print('GB_PARTS', name, sorted(((mesh.tri_count(o), o.name) for o in parts), reverse=True)[:14])
    gb.ao.bake(parts, rays=32, dist=dist, strength=0.55)
    o = kv.join(parts, name)
    print(f'GB_TRIS {name}={mesh.tri_count(o)}')
    if collider:
        gb.collider(0, collider[0], collider[1])
    return o
