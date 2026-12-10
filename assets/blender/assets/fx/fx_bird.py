"""fx_bird — a tiny street pigeon for ambient life (rooftops, wires, lawns).

Rigid hierarchy (KIND='rigid_anim', no skin): faces -Y (+Z in three.js).
  body          grey body + head + beak + tail + feet (one mesh), origin at
                the feet (perched on z=0)
  wing_L/_R     pivot empties at the shoulders; each holds its wing mesh.
                Rotate about the local Y (forward) axis to flap.
Clips (object rotations only, 30 fps):
  flap   0.3 s loop, full wingbeat + body pitch rock
  glide  1.0 s loop, wings held out in a shallow V, slow bank sway
  perch  2.0 s loop, wings folded, head bob-and-peck
Wingspan 0.48 m with the wings out; 0.14 m tall perched.
Materials: M_Base only (vertex colours).
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'char'))
import bpy  # noqa: E402
import gb  # noqa: E402
from gb import mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _toy as T  # noqa: E402

KIND = 'rigid_anim'
GREY = 'metal.aluminium'
WING = 'metal.steel'
DARK = 'ink'
NECK = 'trim.forest'
BEAK = 'hazard.yellow'
SHOULDER = (0.026, -0.02, 0.085)


def build(ctx):
    parts = [
        T.ellipsoid('torso', (0.042, 0.075, 0.045), (0, 0.0, 0.07), 'M_Base', GREY, segs=6, rings=4, rot=(-12, 0, 0)),
        T.ellipsoid('head', (0.024, 0.03, 0.026), (0, -0.07, 0.112), 'M_Base', NECK, segs=5, rings=3),
        mesh.finalize(mesh.box('beak', (0.008, 0.022, 0.008), (0, -0.1, 0.11), 'M_Base', BEAK, rot=(10, 0, 0)), bevel=0),
        mesh.finalize(mesh.box('tail', (0.045, 0.07, 0.008), (0, 0.10, 0.058), 'M_Base', WING, rot=(-14, 0, 0)), bevel=0),
    ]
    parts.append(mesh.finalize(mesh.box('legs', (0.03, 0.006, 0.03), (0, 0.0, 0.015), 'M_Base', 'flower.pink'), bevel=0))
    gb.ao.bake(parts, rays=16, dist=0.05, strength=0.35)
    body = kv.join(parts, 'body')
    wings = {}
    for sd, sx in (('L', 1), ('R', -1)):
        piv = kv.pivot_node(f'wing_{sd}', (sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]), parent=body)
        # tapered, swept-back wing: broad at the shoulder, pointed primaries
        prof = [(0.0, -0.03), (0.10, -0.025), (0.215, 0.045), (0.11, 0.06), (0.0, 0.055)]
        if sx < 0:
            prof = [(-u, v) for u, v in reversed(prof)]
        w = mesh.finalize(mesh.prism(f'wing_{sd}_m', prof, 0.01, (sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]),
                                     'M_Base', WING, axis='Z'), bevel=0)
        gb.ao.bake([w], ground=False, rays=8, dist=0.03, strength=0.2)
        kv.join([w], f'wing_{sd}_skin', pivot=(sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]), parent=piv)
        wings[sd] = piv
    _author(body, wings)


def _key(objs_rot, frames, name):
    """objs_rot(t) -> {obj: (rx, ry, rz) deg}; one action, one slot per object."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    objs = list(objs_rot(0.0).keys())
    for o in objs:
        ad = o.animation_data or o.animation_data_create()
        ad.action = act
    for f in frames:
        rots = objs_rot(f)
        for o, r in rots.items():
            if o.animation_data.action != act:
                o.animation_data.action = act
            o.rotation_euler = [math.radians(a) for a in r]
            o.keyframe_insert('rotation_euler', frame=f)
    for fc in _fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    # park the action on an NLA track per object (with its slot) so the
    # exporter sees every clip, not just the active one
    for o in objs:
        ad = o.animation_data
        ad.action = act
        slot = getattr(ad, 'action_slot', None)
        tr = ad.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, int(frames[0]), act)
        st.extrapolation = 'NOTHING'      # no hold: the rest pose stays wings-out
        if slot is not None:
            try:
                st.action_slot = slot
            except Exception:
                pass
        ad.action = None
        o.rotation_euler = (0, 0, 0)
    return act


def _fcurves(act, o=None):
    try:
        return list(act.fcurves)
    except AttributeError:
        out = []
        for layer in act.layers:
            for st in layer.strips:
                for cb in st.channelbags:
                    out += list(cb.fcurves)
        return out


def _author(body, wings):
    L, R = wings['L'], wings['R']
    bpy.context.scene.render.fps = 30

    def flap(f):
        t = f / 9.0
        a = 50 * math.cos(2 * math.pi * t)          # + = up
        return {body: (6 * math.sin(2 * math.pi * t), 0, 0), L: (0, -a, 0), R: (0, a, 0)}
    _key(flap, [0, 2, 3, 5, 7, 9], 'flap')

    def glide(f):
        t = f / 30.0
        s = math.sin(2 * math.pi * t)
        return {body: (-4, 6 * s, 0), L: (0, -12 + 4 * s, 0), R: (0, 12 + 4 * s, 0)}
    _key(glide, [0, 8, 15, 23, 30], 'glide')

    def perch(f):
        t = f / 60.0
        peck = max(0.0, math.sin(2 * math.pi * 2 * t)) ** 3
        # wings swept back along the flanks, tips drooping over the tail
        return {body: (28 * peck, 0, 10 * math.sin(2 * math.pi * t)), L: (0, 14, 84), R: (0, -14, -84)}
    _key(perch, [0, 6, 9, 15, 30, 36, 39, 45, 60], 'perch')
    # rest pose = wings out (the glTF node transforms come from the evaluated
    # scene): mute the parked tracks; the ACTIONS export still writes them
    for o in (body, L, R):
        for tr in o.animation_data.nla_tracks:
            tr.mute = True
        o.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
