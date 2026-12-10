"""B1 dog: its own small rig, a tiny FK/IK pose solver and the clips.

Rig (Blender space, dog faces -Y, ground z=0; 11 bones, every one deforms):
  root                 the whole trunk (head at the rump, 0.50 m up): the
                       ONLY bone that translates (bob, sit, jump) and the
                       pivot the body pitches about. Not called `hips` on
                       purpose: the runtime Animator rescales `hips`
                       translation by hip height / 0.95, which is for humans.
  root -> d_head (neck base -> nose, mouth modelled open);  root -> d_tail
  root -> fleg_up_L -> fleg_lo_L        front legs (paw rigid on the lower leg)
  root -> hleg_up_L -> hleg_lo_L        hind legs (stifle -> paw; the hock bend
                                        is modelled into the lower leg)
  (+ _R mirrors). No bone shares a name with the humanoid rig except `root`.

Clips are keyed like gb.anim (armature-axis rotations relative to the parent)
and the legs are solved with IK against planted paw contacts that travel
backward at the clip's ground speed (SPEED), so trot/run do not slide when
the root moves at that speed.
"""
import math
import bpy
from mathutils import Vector, Quaternion, Euler
import gb
from gb import anim
from _rider_anim import E, frame_rot, two_bone  # noqa: F401  (anim helpers; anim dir is on sys.path)

V = Vector
FPS = 30

# name: (parent, head, tail). Lean on purpose: every bone costs a channel in
# every clip, and the clips live in this GLB (48 KB budget): no jaw, no ears,
# no separate chest — the bark is a head thrust (from behind, where the chase
# camera sees the dog, a jaw would not show anyway).
_BONES = [
    ('root', None, (0, 0.22, 0.50), (0, -0.30, 0.56)),          # rump -> withers: the whole trunk; translates
    ('d_head', 'root', (0, -0.30, 0.56), (0, -0.62, 0.67)),      # neck base -> nose: neck + head
    ('d_tail', 'root', (0, 0.30, 0.53), (0, 0.50, 0.66)),
    ('fleg_up_L', 'root', (0.085, -0.22, 0.45), (0.085, -0.20, 0.27)),
    ('fleg_lo_L', 'fleg_up_L', (0.085, -0.20, 0.27), (0.085, -0.22, 0.075)),
    ('hleg_up_L', 'root', (0.08, 0.22, 0.46), (0.08, 0.13, 0.30)),
    ('hleg_lo_L', 'hleg_up_L', (0.08, 0.13, 0.30), (0.08, 0.25, 0.065)),
]


def _mirror(b):
    n, par, h, t = b
    f = lambda v: (-v[0], v[1], v[2])
    return (n[:-2] + '_R', par[:-2] + '_R' if par.endswith('_L') else par, f(h), f(t))


BONES = _BONES + [_mirror(b) for b in _BONES if b[0].endswith('_L')]
ORDER = [b[0] for b in BONES]
FRONT_DROP = 0.075    # front: lower-leg tail above the paw's ground contact
HIND_DROP = 0.065     # hind: lower-leg tail above the paw's ground contact
FRONT_PAW_Y = -0.22
HIND_PAW_Y = 0.25


def make_rig(name='dog_rig'):
    data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[arm]):
        bpy.ops.object.mode_set(mode='EDIT')
        eb = data.edit_bones
        for n, par, h, t in BONES:
            b = eb.new(n)
            b.head = V(h)
            b.tail = V(t)
            b.use_deform = True
            if par:
                b.parent = eb[par]
            # bone X stays the dog's lateral axis (+X) for every bone
            b.align_roll(V((0, 0, 1)) if abs(V(t).z - V(h).z) < 0.6 * (V(t) - V(h)).length else V((0, -1, 0)))
        bpy.ops.object.mode_set(mode='OBJECT')
    gb.ctx().add(arm)
    return arm


class DSkel:
    def __init__(self, arm):
        self.order = ORDER
        self.b = {}
        for n in ORDER:
            bone = arm.data.bones[n]
            self.b[n] = dict(parent=bone.parent.name if bone.parent else None, head=bone.head_local.copy(),
                             tail=bone.tail_local.copy(), R=bone.matrix_local.to_3x3().to_quaternion(),
                             x=(bone.matrix_local.to_3x3() @ V((1, 0, 0))).normalized())
        self.len = {n: (self.b[n]['tail'] - self.b[n]['head']).length for n in ORDER}

    def head(self, n):
        return self.b[n]['head']

    def dir(self, n):
        return (self.b[n]['tail'] - self.b[n]['head']).normalized()


class DPose:
    def __init__(self, sk):
        self.sk = sk
        self.W, self.D = {}, {}
        self.loc = V((0, 0, 0))
        self.fk()

    def fk(self):
        sk = self.sk
        self.Dw, self.H = {}, {}
        for n in sk.order:
            par = sk.b[n]['parent']
            Dp = self.Dw[par] if par else Quaternion()
            Db = self.D[n] if n in self.D else (Dp @ self.W[n] if n in self.W else Dp.copy())
            H = sk.head(n) + self.loc if par is None else self.H[par] + Dp @ (sk.head(n) - sk.head(par))
            self.Dw[n], self.H[n] = Db, H
        return self

    def pt(self, bone, rest_point):
        return self.H[bone] + self.Dw[bone] @ (V(rest_point) - self.sk.head(bone))

    def tail(self, bone):
        return self.pt(bone, self.sk.b[bone]['tail'])

    def aim(self, bone, direction, lateral=(1, 0, 0)):
        sk = self.sk
        x0 = sk.b[bone]['x']
        lat = V(lateral) if V(lateral).dot(x0) >= 0 else -V(lateral)
        self.D[bone] = frame_rot(sk.dir(bone), x0, V(direction).normalized(), lat)

    def ik2(self, b1, b2, target, pole):
        self.fk()
        root = self.H[b1]
        l1, l2 = self.sk.len[b1], self.sk.len[b2]
        knee, end = two_bone(root, V(target), l1, l2, V(pole))
        self.aim(b1, knee - root)
        self.aim(b2, end - knee)
        self.fk()
        return (self.tail(b2) - V(target)).length

    def front_leg(self, sd, paw, pitch=0.0):
        """paw = ground contact under the front paw (x, y, z)."""
        return self.ik2(f'fleg_up_{sd}', f'fleg_lo_{sd}', V(paw) + V((0, 0, FRONT_DROP)), (0, 1.0, 0.15))

    def hind_leg(self, sd, paw, meta_pitch=0.0, pitch=0.0):
        """paw = ground contact under the hind paw (stifle points forward)."""
        return self.ik2(f'hleg_up_{sd}', f'hleg_lo_{sd}', V(paw) + V((0, 0, HIND_DROP)), (0, -1.0, 0.1))

    def keys(self):
        out = {}
        sk = self.sk
        for n in sk.order:
            par = sk.b[n]['parent']
            Dp = self.Dw[par] if par else Quaternion()
            W = Dp.inverted() @ self.Dw[n]
            out[n] = {'rot': tuple(math.degrees(a) for a in W.to_euler('XYZ'))}
        out['root']['loc'] = tuple(self.loc)
        return out


def fcurves(act):
    try:
        return list(act.fcurves)
    except AttributeError:
        return [fc for layer in act.layers for st in layer.strips for cb in st.channelbags for fc in cb.fcurves]


def clip(arm, name, frames, interp='LINEAR'):
    act = anim.clip(arm, name, {f: p.keys() if isinstance(p, DPose) else p for f, p in frames})
    for fc in fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = interp
    return act


# ---------------------------------------------------------------- body posture
def body(p, pitch=0.0, roll=0.0, yaw=0.0, chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), jaw=0.0, tail=(0, 0, 0),
         dz=0.0, dy=0.0, **_):
    """Root translation + spine chain (armature-axis degrees, relative to
    parent). pitch > 0 noses the body down (about the rump)."""
    p.loc = V((0, dy, dz))
    p.W['root'] = E(pitch, roll, yaw)
    p.W['d_head'] = E(neck[0] + head[0], neck[1] + head[1], neck[2] + head[2])
    p.W['d_tail'] = E(*tail)
    p.fk()


def stand_legs(p, spread=0.0, fy=0.0, hy=0.0):
    err = 0.0
    for sd, sx in (('L', 1), ('R', -1)):
        err = max(err, p.front_leg(sd, (sx * (0.085 + spread), FRONT_PAW_Y + fy, 0.0)))
        err = max(err, p.hind_leg(sd, (sx * (0.08 + spread), HIND_PAW_Y + hy, 0.0)))
    return err


# ---------------------------------------------------------------- gaits
def paw_path(phase, duty, v, T, y_mid, lift, reach_back=0.0):
    """Ground contact (y, z, swing 0..1 or -1 in stance) for one paw at
    `phase` (0 = touch-down)."""
    ph = phase % 1.0
    ts = duty * T
    half = v * ts / 2.0
    y_td = y_mid - half          # touch-down (front of the stance)
    y_lo = y_mid + half          # lift-off
    t = ph * T
    if t <= ts:
        return V((0, y_td + v * t, 0.0)), -1.0
    s = (t - ts) / (T - ts)
    # Hermite from lift-off (moving back at v) to touch-down (moving back at v)
    Ts = T - ts
    m = V((0, v * Ts * 0.6, 0))
    P0, P1 = V((0, y_lo, 0)), V((0, y_td, 0))
    h00, h10 = 2 * s ** 3 - 3 * s ** 2 + 1, s ** 3 - 2 * s ** 2 + s
    h01, h11 = -2 * s ** 3 + 3 * s ** 2, s ** 3 - s ** 2
    P = P0 * h00 + m * h10 + P1 * h01 + m * h11
    P.y += reach_back * math.sin(math.pi * s) * (1 - s)
    P.z = lift * math.sin(math.pi * s) ** 1.2
    return P, s


SPEED = {}


def gait(sk, name, *, T, v, duty, offsets, lift_f, lift_h, bob, pitch_amp=0.0, spine_flex=0.0, head_bob=3.0,
         tail_wag=10.0, dz=0.0, head_pitch=0.0, ears_back=0.0, jaw=0.0, step=1, report=print):
    """offsets: phase offset per leg {'FL','FR','HL','HR'}."""
    n = round(T * FPS)
    T = n / FPS
    SPEED[name] = v
    fr = []
    worst = 0.0
    for f in range(0, n + 1, step):
        ph = (f % n) / n
        c2 = math.cos(4 * math.pi * ph)
        s1 = math.sin(2 * math.pi * ph)
        flex = math.sin(2 * math.pi * (ph + 0.15))
        p = DPose(sk)
        body(p, pitch=pitch_amp * flex, spine=(spine_flex * flex, 0, 0), chest=(spine_flex * 0.6 * flex, 0, 0),
             neck=(-head_bob * c2 - pitch_amp * flex * 0.5 + head_pitch * 0.5, 0, 0),
             head=(-head_bob * 0.5 * c2 + head_pitch * 0.5, 0, 0), jaw=jaw, ears=(ears_back, 0),
             tail=(-10 + 6 * c2, 0, tail_wag * s1), tail2=(-6, 0, tail_wag * 0.8 * math.sin(2 * math.pi * ph - 0.8)),
             dz=dz - bob * c2)
        err = 0.0
        for leg, sd, sx, front in (('FL', 'L', 1, True), ('FR', 'R', -1, True), ('HL', 'L', 1, False), ('HR', 'R', -1, False)):
            P, s = paw_path(ph - offsets[leg], duty, v, T, FRONT_PAW_Y if front else HIND_PAW_Y, lift_f if front else lift_h)
            P.x = sx * (0.085 if front else 0.08)
            if front:
                curl = 0.0 if s < 0 else 70 * math.sin(math.pi * s)
                err = max(err, p.front_leg(sd, P, pitch=curl))
            else:
                meta = 0.0 if s < 0 else 35 * math.sin(math.pi * min(1.0, s * 1.3))
                curl = 0.0 if s < 0 else 50 * math.sin(math.pi * s)
                err = max(err, p.hind_leg(sd, P, meta_pitch=meta, pitch=curl))
        worst = max(worst, err)
        fr.append((f, p))
    fr[-1] = (n, fr[0][1])
    report(f'dog {name}: {n} frames, {v:.2f} m/s, worst paw reach {worst * 100:.1f} cm')
    return fr


def author(arm, report=print):
    sk = DSkel(arm)
    zero = {n: {'rot': (0, 0, 0)} for n in ORDER}
    zero['root']['loc'] = (0, 0, 0)
    clip(arm, 'rest', [(0, zero), (1, zero)])

    # idle: 2 s, breathing/panting, tail wag, head looks about and tilts
    fr = []
    for f in range(0, 61, 5):
        t = f / 60.0
        s = math.sin(2 * math.pi * t)
        w = math.sin(2 * math.pi * 3 * t)
        p = DPose(sk)
        body(p, pitch=0, spine=(0.8 * math.sin(4 * math.pi * t), 0, 0), neck=(-4, 0, 10 * s), head=(4 * s, 8 * max(0, s), 12 * s),
             jaw=8 + 4 * math.sin(8 * math.pi * t), ears=(-4 + 6 * max(0, s), 0), tail=(-18, 0, 28 * w), tail2=(-8, 0, 20 * w),
             dz=-0.004)
        stand_legs(p)
        fr.append((f, p))
    fr[-1] = (60, fr[0][1])
    clip(arm, 'idle', fr)

    # trot: diagonal pairs, 0.5 s cycle, 1.9 m/s
    clip(arm, 'trot', gait(sk, 'trot', T=16 / 30, v=1.9, duty=0.52, offsets={'FL': 0.0, 'HR': 0.02, 'FR': 0.5, 'HL': 0.52},
                           lift_f=0.09, lift_h=0.07, bob=0.012, pitch_amp=1.0, spine_flex=1.0, head_bob=3, tail_wag=14,
                           dz=-0.01, step=2, report=report))
    # run: rotary gallop, 0.4 s cycle, 5.5 m/s; ears back, tongue out
    clip(arm, 'run', gait(sk, 'run', T=0.4, v=5.5, duty=0.26, offsets={'HL': 0.0, 'HR': 0.08, 'FL': 0.42, 'FR': 0.52},
                          lift_f=0.16, lift_h=0.13, bob=0.03, pitch_amp=5.0, spine_flex=9.0, head_bob=4, tail_wag=4,
                          dz=-0.05, head_pitch=6, ears_back=40, jaw=14, step=2, report=report))

    # bark: braced, head thrust forward on each bark (1.0 s, two barks)
    fr = []
    for f in (0, 4, 8, 15, 19, 23, 30):
        t = f / 30.0
        k = max(0.0, math.sin(2 * math.pi * 2 * t)) ** 0.7
        p = DPose(sk)
        body(p, pitch=3 + 2 * k, spine=(-2 * k, 0, 0), chest=(-3 * k, 0, 0), neck=(-8 - 10 * k, 0, 0), head=(-6 + 6 * k, 0, 0),
             jaw=4 + 34 * k, ears=(-20 + 25 * k, 10), tail=(-38, 0, 6 * math.sin(2 * math.pi * 4 * t)), tail2=(-10, 0, 0),
             dz=-0.03 + 0.01 * k, dy=0.02 - 0.02 * k)
        stand_legs(p, spread=0.02, fy=-0.05, hy=0.03)
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    clip(arm, 'bark', fr)

    # sit: on the haunches, front legs straight, tail sweeping the ground (2 s)
    fr = []
    for f in range(0, 61, 6):
        t = f / 60.0
        s = math.sin(2 * math.pi * t)
        w = math.sin(2 * math.pi * 2 * t)
        p = DPose(sk)
        body(p, pitch=-40, chest=(-4, 0, 0), neck=(22, 0, 6 * s), head=(18, 10 * max(0.0, s), 8 * s),
             jaw=6 + 4 * math.sin(8 * math.pi * t), tail=(-25, 0, 30 * w), dz=-0.27)
        for sd, sx in (('L', 1), ('R', -1)):
            p.front_leg(sd, (sx * 0.075, FRONT_PAW_Y + 0.07, 0.0))
            p.hind_leg(sd, (sx * 0.10, 0.0, 0.0))
        fr.append((f, p))
    fr[-1] = (60, fr[0][1])
    clip(arm, 'sit', fr)

    # jump: one-shot 0.8 s, crouch, spring up ~0.45 m, forelegs tucked, land
    def jp(dz, pitch, tuck, reach, crouch=0.0):
        p = DPose(sk)
        body(p, pitch=pitch, spine=(-4 * tuck, 0, 0), neck=(-10 * reach, 0, 0), head=(4, 0, 0), ears=(-10 + 30 * tuck, 0),
             tail=(-20 + 20 * tuck, 0, 0), dz=dz - crouch)
        for sd, sx in (('L', 1), ('R', -1)):
            p.front_leg(sd, (sx * 0.085, FRONT_PAW_Y - 0.10 * reach + 0.06 * tuck, max(0.0, dz - crouch) + 0.16 * tuck),
                        pitch=60 * tuck)
            p.hind_leg(sd, (sx * 0.08, HIND_PAW_Y + 0.08 * tuck, max(0.0, dz - crouch) * 0.85 + 0.05 * tuck),
                       meta_pitch=25 * tuck, pitch=35 * tuck)
        return p
    fr = [(0, jp(0, 0, 0, 0)), (4, jp(0, 5, 0, 0, crouch=0.10)), (9, jp(0.36, -14, 0.8, 0.5)), (13, jp(0.42, 0, 1.0, 0.3)),
          (18, jp(0.0, 6, 0, 0.2, crouch=0.06)), (24, jp(0, 0, 0, 0))]
    clip(arm, 'jump', fr)
    return SPEED
