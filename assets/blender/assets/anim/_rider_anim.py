"""Pose solver + clip authoring for anim_rider_ebike.

Poses are built in ARMATURE space (= bike space: the rider's root sits at the
bike origin) from a few intentions — torso lean/twist, where the hips sit,
where the hands and feet must be — and a small two-bone IK solver turns hand /
foot targets into limb rotations. `Pose.keys()` converts the result into the
`gb.anim.clip` convention (armature-axis rotations relative to the parent).

Bike geometry below MUST match assets/veh/veh_ebike.py (the pose preview tool
asserts it against the built bike's anchors).
"""
import math
from mathutils import Vector, Quaternion, Matrix, Euler
from gb import rig, anim

V = Vector

# ---------------------------------------------------------------- bike (veh_ebike)
SEAT = V((0.0, 0.255, 0.92))
GRIP_L = V((0.265, -0.215, 1.04))
BB = V((0.0, 0.03, 0.30))
CRANK = 0.17
PEDAL_X = 0.155
PEDAL_TOP = 0.015
HEAD_ANGLE = 20.0
STEER_PIVOT = V((0.0, -0.56 + 0.045 + (0.74 - 0.34) * math.tan(math.radians(20.0)), 0.74))
STEER_AXIS = V((0.0, math.sin(math.radians(20.0)), math.cos(math.radians(20.0))))

FPS = 30
UPPER = ['spine', 'chest', 'neck', 'head', 'shoulder_L', 'upper_arm_L', 'forearm_L', 'hand_L',
         'shoulder_R', 'upper_arm_R', 'forearm_R', 'hand_R']


def E(x=0.0, y=0.0, z=0.0):
    """Armature-axis Euler (degrees, XYZ) -> Quaternion."""
    return Euler((math.radians(x), math.radians(y), math.radians(z)), 'XYZ').to_quaternion()


def frame_rot(a0, b0, a1, b1):
    """Rotation taking the frame (a0, b0) onto (a1, b1); a = primary axis,
    b = secondary (orthogonalised)."""
    def basis(a, b):
        y = V(a).normalized()
        z = V(b) - y * V(b).dot(y)
        if z.length < 1e-6:
            z = V((0, 0, 1)) - y * y.z if abs(y.z) < 0.9 else V((0, -1, 0)) - y * (-y.y)
        z.normalize()
        x = y.cross(z)
        return Matrix((x, y, z)).transposed()
    return (basis(a1, b1) @ basis(a0, b0).transposed()).to_quaternion()


def two_bone(root, target, l1, l2, pole):
    d = target - root
    dist = max(1e-4, min(d.length, (l1 + l2) * 0.9995))
    u = d.normalized()
    ca = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    a = math.acos(max(-1.0, min(1.0, ca)))
    p = V(pole) - u * V(pole).dot(u)
    p.normalize()
    mid = root + u * (math.cos(a) * l1) + p * (math.sin(a) * l1)
    return mid, root + u * dist


def rot_about(p, centre, axis, deg):
    q = Quaternion(V(axis).normalized(), math.radians(deg))
    return centre + q @ (V(p) - centre)


class Skel:
    def __init__(self, arm):
        self.order = [n for n in rig.BONE_NAMES]
        self.b = {}
        for n in self.order:
            bone = arm.data.bones[n]
            self.b[n] = dict(parent=bone.parent.name if bone.parent else None, head=bone.head_local.copy(),
                             tail=bone.tail_local.copy(), R=bone.matrix_local.to_3x3().to_quaternion())
        self.len = {n: (self.b[n]['tail'] - self.b[n]['head']).length for n in self.order}

    def head(self, n):
        return self.b[n]['head']


class Pose:
    def __init__(self, sk):
        self.sk = sk
        self.W = {}      # bone -> rotation relative to the (posed) parent, armature axes
        self.D = {}      # bone -> absolute armature-space rotation (overrides W)
        self.loc = V((0, 0, 0))
        self.fk()

    def copy(self):
        p = Pose.__new__(Pose)
        p.sk = self.sk
        p.W = {k: v.copy() for k, v in self.W.items()}
        p.D = {k: v.copy() for k, v in self.D.items()}
        p.loc = self.loc.copy()
        p.fk()
        return p

    def fk(self):
        sk = self.sk
        self.Dw, self.H = {}, {}
        for n in sk.order:
            par = sk.b[n]['parent']
            Dp = self.Dw[par] if par else Quaternion()
            if n in self.D:
                Db = self.D[n]
            elif n in self.W:
                Db = Dp @ self.W[n]
            else:
                Db = Dp.copy()
            if par is None:
                H = sk.head(n).copy()
            elif n == 'hips':
                H = sk.head(n) + self.loc
            else:
                H = self.H[par] + Dp @ (sk.head(n) - sk.head(par))
            self.Dw[n], self.H[n] = Db, H
        return self

    def pt(self, bone, rest_point):
        """Posed position of a rest-space point carried by `bone`."""
        return self.H[bone] + self.Dw[bone] @ (V(rest_point) - self.sk.head(bone))

    def tail(self, bone):
        return self.pt(bone, self.sk.b[bone]['tail'])

    # -------------------------------------------------- placement helpers
    def place_hips(self, rest_point, target):
        """Translate the hips so that `rest_point` (carried by hips) lands on `target`."""
        self.fk()
        cur = self.pt('hips', rest_point)
        self.loc = self.loc + (V(target) - cur)
        self.fk()

    def leg(self, sd, ankle, toe_pitch=10.0, pole=None, roll=0.0):
        """IK the leg so the ankle (foot bone head) reaches `ankle`; the foot
        is pitched toes-down by `toe_pitch` degrees."""
        sx = 1 if sd == 'L' else -1
        self.fk()
        hip = self.H[f'thigh_{sd}']
        l1, l2 = self.sk.len[f'thigh_{sd}'], self.sk.len[f'shin_{sd}']
        pole = V(pole) if pole is not None else V((sx * 0.22, -1.0, 0.0))
        knee, ank = two_bone(hip, V(ankle), l1, l2, pole)
        fwd = lambda d: V(pole) - d * V(pole).dot(d)
        d1 = (knee - hip).normalized()
        d2 = (ank - knee).normalized()
        self.D[f'thigh_{sd}'] = frame_rot((0, 0, -1), (0, -1, 0), d1, fwd(d1))
        self.D[f'shin_{sd}'] = frame_rot((0, 0, -1), (0, -1, 0), d2, fwd(d2))
        fr = (self.sk.b[f'foot_{sd}']['tail'] - self.sk.head(f'foot_{sd}')).normalized()
        q = E(toe_pitch, roll * sx, 0)
        self.D[f'foot_{sd}'] = frame_rot(fr, (0, 0, 1), q @ fr, q @ V((0, 0, 1)))
        self.fk()
        return (self.H[f'foot_{sd}'] - V(ankle)).length

    def arm(self, sd, wrist, hand_dir, palm, pole=None):
        """IK the arm so the wrist (hand bone head) reaches `wrist`; the hand
        points along `hand_dir` with its palm facing `palm`."""
        sx = 1 if sd == 'L' else -1
        self.fk()
        sh = self.H[f'upper_arm_{sd}']
        l1, l2 = self.sk.len[f'upper_arm_{sd}'], self.sk.len[f'forearm_{sd}']
        pole = V(pole) if pole is not None else V((sx * 0.8, 0.7, -0.4))
        elbow, wr = two_bone(sh, V(wrist), l1, l2, pole)
        back = lambda d: -(V(pole) - d * V(pole).dot(d))
        d1 = (elbow - sh).normalized()
        d2 = (wr - elbow).normalized()
        self.D[f'upper_arm_{sd}'] = frame_rot((0, 0, -1), (0, -1, 0), d1, back(d1))
        self.D[f'forearm_{sd}'] = frame_rot((0, 0, -1), (0, -1, 0), d2, back(d2))
        self.D[f'hand_{sd}'] = frame_rot((0, 0, -1), (-sx, 0, 0), V(hand_dir), V(palm))
        self.fk()
        return (self.H[f'hand_{sd}'] - V(wrist)).length

    # -------------------------------------------------- export
    def keys(self, bones=None, loc=True):
        out = {}
        sk = self.sk
        for n in sk.order:
            if n == 'root' or n.startswith('prop') or (bones is not None and n not in bones):
                continue
            par = sk.b[n]['parent']
            Dp = self.Dw[par] if par else Quaternion()
            W = Dp.inverted() @ self.Dw[n]
            e = W.to_euler('XYZ')
            out[n] = {'rot': tuple(math.degrees(a) for a in e)}
        if loc and (bones is None or 'hips' in bones):
            out['hips']['loc'] = tuple(self.loc)
        return out

    def local_basis(self, n):
        """Blender pose-bone local quaternion of this pose (for additive maths)."""
        sk = self.sk
        par = sk.b[n]['parent']
        Dp = self.Dw[par] if par else Quaternion()
        W = Dp.inverted() @ self.Dw[n]
        R = sk.b[n]['R']
        return R.inverted() @ W @ R


def additive_keys(base, pose, bones):
    """Keys whose local rotations are base^-1 * pose (three.js additive
    blending against the `rest` clip: result = current * delta)."""
    out = {}
    for n in bones:
        R = base.sk.b[n]['R']
        dq = base.local_basis(n).inverted() @ pose.local_basis(n)
        W = R @ dq @ R.inverted()
        out[n] = {'rot': tuple(math.degrees(a) for a in W.to_euler('XYZ'))}
    out.setdefault('hips', {'rot': (0, 0, 0)})
    out['hips']['loc'] = tuple(pose.loc - base.loc)
    return out


# ---------------------------------------------------------------- rider on the bike
SIT_POINT = V((0.0, 0.035, 0.835))   # under the shorts, carried by the hips


def pedal_pos(sd, crank_deg):
    """Top of the pedal platform for crank angle (deg, +X rotation, 0 = L forward)."""
    t = math.radians(crank_deg)
    s = 1 if sd == 'L' else -1
    y = -CRANK * math.cos(t) * s
    z = -CRANK * math.sin(t) * s
    return V((s * PEDAL_X, BB.y + y, BB.z + z + PEDAL_TOP))


def grip(sd, steer_deg=0.0):
    g = GRIP_L.copy()
    if sd == 'R':
        g.x = -g.x
    if steer_deg:
        g = rot_about(g, STEER_PIVOT, STEER_AXIS, steer_deg)
    return g


def foot_on_pedal(p, sd, crank_deg, ankle_extra=0.0):
    """Ankle target for a foot with the ball over the pedal; ankling: heel
    drops over the top of the stroke and toes point down at the bottom."""
    t = math.radians(crank_deg if sd == 'L' else crank_deg + 180)
    pitch = 10.0 + 9.0 * math.sin(t) + ankle_extra
    off = E(pitch) @ V((0, 0.105, 0.095))
    return pedal_pos(sd, crank_deg) + off, pitch


def hand_on_grip(p, sd, steer_deg=0.0, wrist_up=0.0):
    """Wrist target + hand orientation so the palm wraps the grip."""
    g = grip(sd, steer_deg)
    sx = 1 if sd == 'L' else -1
    dirn = V((sx * 0.12, -0.80, -0.58)).normalized()
    if steer_deg:
        dirn = Quaternion(STEER_AXIS, math.radians(steer_deg)) @ dirn
    palm = V((0, -0.35, -1.0))
    palm = (palm - dirn * palm.dot(dirn)).normalized()
    wrist = g - dirn * 0.058 - palm * (0.046 + wrist_up)
    return wrist, dirn, palm


def seated(sk, crank=0.0, lean=0.0, twist=0.0, roll=0.0, steer=0.0, head_yaw=0.0, head_pitch=0.0,
           hips_lift=0.0, hips_fwd=0.0, arms=('L', 'R'), legs=True, pole_arm=None, sit=None):
    """The riding pose. lean = extra forward lean (deg), twist = chest yaw,
    roll = upper-body lean into a turn, steer = bar angle the hands follow."""
    p = Pose(sk)
    p.W['hips'] = E(24 + lean * 0.5, 0, 0)
    p.W['spine'] = E(6 + lean * 0.3, roll * 0.5, twist * 0.4)
    p.W['chest'] = E(6 + lean * 0.2, roll * 0.5, twist * 0.6)
    p.W['neck'] = E(-14 - lean * 0.45, -roll * 0.4, head_yaw * 0.4)
    p.W['head'] = E(-16 - lean * 0.45 + head_pitch, -roll * 0.4, head_yaw * 0.6)
    target = (sit if sit is not None else SEAT) + V((0, hips_fwd, 0.004 + hips_lift))
    p.place_hips(SIT_POINT, target)
    err = 0.0
    if legs:
        for sd in ('L', 'R'):
            ank, pitch = foot_on_pedal(p, sd, crank)
            err = max(err, p.leg(sd, ank, toe_pitch=pitch))
    for sd in arms:
        w, d, pl = hand_on_grip(p, sd, steer)
        err = max(err, p.arm(sd, w, d, pl, pole=pole_arm))
    p.err = err
    return p


# ---------------------------------------------------------------- clip authoring
def _clip(arm, name, frames, bones=None):
    keys = {}
    for f, pose in frames:
        keys[f] = pose.keys(bones) if isinstance(pose, Pose) else pose
    anim.clip(arm, name, keys)
    return keys


def throw_pose(sk, sd, phase, crank=0.0):
    """phase: 'wind' | 'release' | 'follow'. Throws to side `sd` with that hand."""
    sx = 1 if sd == 'L' else -1
    other = 'R' if sd == 'L' else 'L'
    if phase == 'wind':
        p = seated(sk, crank, lean=-6, twist=-sx * 30, roll=sx * 4, head_yaw=sx * 40, arms=(other,))
        sh = p.H[f'upper_arm_{sd}']
        w = sh + V((sx * 0.22, 0.24, -0.02))
        p.arm(sd, w, V((sx * 0.3, -0.2, 0.9)).normalized(), V((-sx, 0.3, 0)), pole=(sx * 0.3, 0.2, -1))
    elif phase == 'release':
        p = seated(sk, crank, lean=-2, twist=sx * 18, roll=sx * 10, head_yaw=sx * 45, arms=(other,))
        sh = p.H[f'upper_arm_{sd}']
        w = sh + V((sx * 0.50, -0.18, 0.06))
        p.arm(sd, w, V((sx * 0.9, -0.35, 0.1)).normalized(), V((0, -1, 0.2)), pole=(sx * 0.1, 0.4, -1))
    else:  # follow-through: arm sweeps forward and down across the bars
        p = seated(sk, crank, lean=4, twist=sx * 30, roll=sx * 4, head_yaw=sx * 25, arms=(other,))
        sh = p.H[f'upper_arm_{sd}']
        w = sh + V((sx * 0.14, -0.45, -0.18))
        p.arm(sd, w, V((-sx * 0.2, -0.85, -0.45)).normalized(), V((-sx * 0.6, 0, -0.8)), pole=(sx * 0.9, 0.3, -0.3))
    return p


def author(arm, report=print):
    sk = Skel(arm)
    allb = [n for n in rig.BONE_NAMES if n != 'root' and not n.startswith('prop')]

    # rest (reference for additive poses)
    zero = {b: {'rot': (0, 0, 0)} for b in allb}
    zero['hips'] = {'rot': (0, 0, 0), 'loc': (0, 0, 0)}
    anim.clip(arm, 'rest', {0: zero, 1: zero})

    base = seated(sk, 0.0)
    report(f'seated reach error {base.err * 100:.1f} cm')

    # ride_idle: 2 s breathing loop, feet level
    fr = []
    for f in (0, 15, 30, 45, 60):
        b = math.sin(2 * math.pi * f / 60)
        # only the head moves, so every other channel stays constant (small file)
        p = seated(sk, 0.0, head_yaw=8 * math.sin(2 * math.pi * f / 60), head_pitch=2 * b)
        fr.append((f, p))
    _clip(arm, 'ride_idle', fr)

    # pedal: exactly 1 s, one crank revolution; key every frame from IK
    fr = []
    worst = 0.0
    for f in range(0, 31):
        th = 360.0 * f / 30.0
        bob = math.sin(math.radians(2 * th))
        p = seated(sk, th % 360.0, lean=1.0 * bob, roll=1.5 * math.sin(math.radians(th)),
                   twist=2.0 * math.sin(math.radians(th)))
        worst = max(worst, p.err)
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    report(f'pedal worst reach error {worst * 100:.1f} cm')
    _clip(arm, 'pedal', fr)

    # coast: feet level, relaxed, slight bob, 1 s loop
    fr = []
    for f in (0, 8, 15, 23, 30):
        b = math.sin(2 * math.pi * f / 30)
        fr.append((f, seated(sk, 0.0, lean=-3, head_pitch=-2 + 3 * b)))
    _clip(arm, 'coast', fr)

    # throws: 0.5 s one-shots (full body; feet level, the exporter writes every bone anyway)
    for sd in ('L', 'R'):
        fr = [(0, base), (3, throw_pose(sk, sd, 'wind')), (7, throw_pose(sk, sd, 'release')),
              (11, throw_pose(sk, sd, 'follow')), (15, base)]
        _clip(arm, f'throw_{sd}', fr)

    # steering: additive 2-frame poses (delta vs. the seated pose)
    for sd, ang in (('L', 25.0), ('R', -25.0)):
        sx = 1 if sd == 'L' else -1
        p = seated(sk, 0.0, twist=ang * 0.45, roll=sx * 7, head_yaw=ang * 0.6)
        report(f'steer {sd} reach error {p.err * 100:.1f} cm (bars {ang} deg)')
        p2 = seated(sk, 0.0, steer=ang, twist=ang * 0.45, roll=sx * 7, head_yaw=ang * 0.6)
        report(f'steer {sd} reach error {p2.err * 100:.1f} cm')
        k = additive_keys(base, p2, UPPER + ['hips'])
        anim.clip(arm, f'steer_{sd}_pose', {0: k, 1: k})

    # brace: hunker down, elbows out, head tucked (2-frame pose, feet level)
    p = seated(sk, 0.0, lean=16, head_pitch=-6, pole_arm=(1.0, 0.3, -0.2))
    for sd, sx in (('L', 1), ('R', -1)):
        w, d, pl = hand_on_grip(p, sd)
        p.arm(sd, w, d, pl, pole=(sx * 1.0, 0.25, -0.2))
    _clip(arm, 'brace', [(0, p), (1, p)])

    # bump_hop: rise off the saddle onto level pedals, absorb, sit (0.6 s)
    def standing(lift, fwd, lean):
        q = seated(sk, 0.0, lean=lean, hips_lift=lift, hips_fwd=fwd)
        return q
    fr = [(0, base), (4, standing(0.0, 0.0, 10)), (8, standing(0.17, -0.10, 6)), (12, standing(0.14, -0.08, 8)),
          (18, base)]
    for f, q in fr:
        report(f'bump_hop f{f} reach {q.err * 100:.1f} cm')
    _clip(arm, 'bump_hop', fr)

    # boost_tuck: crouched aero tuck, 1 s loop with a little bob
    fr = []
    for f in (0, 8, 15, 23, 30):
        b = math.sin(2 * math.pi * f / 30)
        q = seated(sk, 0.0, lean=34, head_pitch=-6 + 3 * b, hips_fwd=0.03, pole_arm=(0.35, 0.6, -0.8))
        fr.append((f, q))
    report(f'tuck reach {fr[0][1].err * 100:.1f} cm')
    _clip(arm, 'boost_tuck', fr)

    # celebrate: fist pump with the right hand, left stays on the grip (1 s)
    def pump(h, out):
        q = seated(sk, 0.0, lean=-10, head_pitch=12, twist=-6, arms=('L',))
        sh = q.H['upper_arm_R']
        w = sh + V((-0.10 - out, -0.06, h))
        q.arm('R', w, V((0, -0.15, 1)).normalized(), V((0.2, -1, 0)), pole=(-0.9, 0.1, -0.5))
        return q
    fr = [(0, base), (6, pump(0.42, 0.06)), (10, pump(0.22, 0.10)), (14, pump(0.44, 0.06)), (19, pump(0.26, 0.1)),
          (24, pump(0.42, 0.05)), (30, base)]
    _clip(arm, 'celebrate', fr)

    # wipeout and getup (full body, off the bike)
    _wipeout(arm, sk)
    _getup(arm, sk)
    return sk


def _flail(sk, t, spin):
    """Body flailing while tumbling: forward somersault of `spin` degrees about
    a centre near the navel, arms windmilling, legs kicking."""
    p = Pose(sk)
    s = math.sin(2 * math.pi * t)
    c = math.cos(2 * math.pi * t)
    p.W['hips'] = E(spin, 0, 0)
    p.W['spine'] = E(10 + 8 * s, 5 * c, 0)
    p.W['chest'] = E(8 + 6 * c, -5 * s, 6 * s)
    p.W['neck'] = E(-10 + 10 * s, 0, 0)
    p.W['head'] = E(-12 + 12 * c, 0, 10 * c)
    for sd, sx, ph in (('L', 1, 0.0), ('R', -1, math.pi)):
        a = 2 * math.pi * t + ph
        p.W[f'upper_arm_{sd}'] = E(-90 + 70 * math.sin(a), sx * (70 + 30 * math.cos(a)), 0)
        p.W[f'forearm_{sd}'] = E(-40 - 30 * math.cos(a), 0, 0)
        p.W[f'hand_{sd}'] = E(-20, 0, 0)
        p.W[f'thigh_{sd}'] = E(-60 + 40 * math.sin(a + 1.0), sx * 18, 0)
        p.W[f'shin_{sd}'] = E(60 + 35 * math.cos(a + 1.0), 0, 0)
        p.W[f'foot_{sd}'] = E(15, 0, 0)
    centre = V((0, 0.0, 1.02))
    q = E(spin, 0, 0)
    h = sk.head('hips')
    p.loc = centre + q @ (h - centre) - h
    p.fk()
    return p


def _wipeout(arm, sk):
    fr = []
    for f in range(0, 31, 3):
        fr.append((f, _flail(sk, f / 30.0, 360.0 * f / 30.0)))
    fr[-1] = (30, _flail(sk, 1.0, 360.0))
    _clip(arm, 'wipeout', fr)


def _getup(arm, sk):
    """1.2 s: lying face down -> push up -> kneel -> one knee up -> standing."""
    def ground_pose(hip_pitch, hip_z, hip_y, spine, chest, head, hands, knees, feet):
        p = Pose(sk)
        p.W['hips'] = E(hip_pitch, 0, 0)
        p.W['spine'] = E(spine, 0, 0)
        p.W['chest'] = E(chest, 0, 0)
        p.W['neck'] = E(head * 0.5, 0, 0)
        p.W['head'] = E(head * 0.5, 0, 0)
        p.loc = V((0, hip_y, hip_z - sk.head('hips').z))
        p.fk()
        for sd, sx in (('L', 1), ('R', -1)):
            if hands is not None:
                hw = V(hands[sd])
                p.arm(sd, hw, V((0, -0.4, -1)).normalized(), V((0, 0, -1)) if hw.z < 0.3 else V((-sx, 0, 0)),
                      pole=(sx * 0.6, 0.8, 0.2))
            if knees is not None:
                k, ft, toe = knees[sd], feet[sd], 0.0
                p.leg(sd, V(ft), toe_pitch=toe, pole=V(k) - p.H[f'thigh_{sd}'])
        return p

    lie = Pose(sk)
    lie.W['hips'] = E(88, 0, 0)
    lie.W['neck'] = E(-20, 0, 0)
    lie.W['head'] = E(-25, 0, 12)
    for sd, sx in (('L', 1), ('R', -1)):
        lie.W[f'upper_arm_{sd}'] = E(-150, sx * 25, 0)
        lie.W[f'forearm_{sd}'] = E(-50, 0, 0)
        lie.W[f'thigh_{sd}'] = E(0, sx * 8, 0)
        lie.W[f'shin_{sd}'] = E(12, 0, 0)
        lie.W[f'foot_{sd}'] = E(70, 0, 0)
    lie.loc = V((0, 0.0, 0.14 - sk.head('hips').z))
    lie.fk()

    push = ground_pose(70, 0.30, 0.02, -10, -12, -30,
                       {'L': (0.24, -0.62, 0.11), 'R': (-0.24, -0.62, 0.11)},
                       {'L': (0.12, 0.40, 0.06), 'R': (-0.12, 0.40, 0.06)},
                       {'L': (0.12, 0.70, 0.12), 'R': (-0.12, 0.70, 0.12)})
    fours = ground_pose(20, 0.58, 0.15, 20, 20, -40,
                        {'L': (0.22, -0.42, 0.11), 'R': (-0.22, -0.42, 0.11)},
                        {'L': (0.12, -0.02, 0.06), 'R': (-0.12, -0.02, 0.06)},
                        {'L': (0.12, 0.40, 0.10), 'R': (-0.12, 0.40, 0.10)})
    kneel = ground_pose(5, 0.70, 0.12, 10, 5, -5,
                        {'L': (0.30, -0.20, 0.55), 'R': (-0.16, -0.30, 0.55)},
                        {'L': (0.12, 0.08, 0.06), 'R': (-0.12, -0.42, 0.50)},
                        {'L': (0.12, 0.42, 0.10), 'R': (-0.12, -0.28, 0.10)})
    rise = ground_pose(8, 0.88, 0.02, 8, 2, 0,
                       {'L': (0.30, -0.05, 0.80), 'R': (-0.24, -0.15, 0.80)},
                       {'L': (0.12, -0.10, 0.48), 'R': (-0.12, -0.22, 0.50)},
                       {'L': (0.11, 0.12, 0.10), 'R': (-0.11, -0.18, 0.10)})
    stand = Pose(sk)
    fr = [(0, lie), (8, push), (16, fours), (24, kneel), (30, rise), (36, stand)]
    _clip(arm, 'getup', fr)
