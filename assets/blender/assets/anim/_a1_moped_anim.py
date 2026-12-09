"""Pose + clip authoring for anim_rider_moped (A1).

Reuses the pose solver of _rider_anim (Skel, Pose, two-bone IK, additive keys,
wipeout/getup) and adds the scooter riding posture: sitting upright on a long
seat, feet flat on the footboard, hands on wide bars that turn about a steep
steering axis; `pedal` becomes a gentle seated bob with a throttle wrist.

Moped geometry below MUST match assets/veh/veh_moped.py (the pose preview tool
`_a1_pose_preview.py --check` asserts it against the built moped's anchors).
"""
import math
from mathutils import Vector, Quaternion
from gb import rig, anim
import _rider_anim as RA
from _rider_anim import E, Pose, Skel, additive_keys, SIT_POINT

V = Vector

# ---------------------------------------------------------------- moped (veh_moped)
SEAT = V((0.0, 0.26, 0.80))
GRIP_L = V((0.30, -0.22, 1.00))
FLOOR_Z = 0.30
FOOT_L = V((0.13, -0.08, FLOOR_Z + 0.025))     # anchor_pedal_L: shoe centre on the board (rib tops)
HEAD_ANGLE = 24.0
_T = math.tan(math.radians(HEAD_ANGLE))
STEER_PIVOT = V((0.0, -0.60 + 0.04 + (0.80 - 0.235) * _T, 0.80))
STEER_AXIS = V((0.0, math.sin(math.radians(HEAD_ANGLE)), math.cos(math.radians(HEAD_ANGLE))))
UPPER = RA.UPPER

# shoe geometry of the shared courier body (rest pose): ankle = foot bone head
ANKLE_ABOVE_SOLE = 0.10
ANKLE_BEHIND_SHOE = 0.062


def grip(sd, steer_deg=0.0):
    g = GRIP_L.copy()
    if sd == 'R':
        g.x = -g.x
    if steer_deg:
        g = RA.rot_about(g, STEER_PIVOT, STEER_AXIS, steer_deg)
    return g


def foot(sd):
    f = FOOT_L.copy()
    if sd == 'R':
        f.x = -f.x
    return f


def hand_on_grip(sd, steer_deg=0.0, throttle=0.0):
    """Wrist target + hand orientation wrapping the grip; `throttle` (deg)
    rolls the hand back about the grip axis (right hand twists the throttle)."""
    g = grip(sd, steer_deg)
    sx = 1 if sd == 'L' else -1
    dirn = V((sx * 0.30, -0.72, -0.62)).normalized()
    palm = V((0, -0.2, -1.0))
    palm = (palm - dirn * palm.dot(dirn)).normalized()
    axis = V((1, 0, 0))
    if throttle:
        q = Quaternion(axis, math.radians(throttle))
        dirn, palm = q @ dirn, q @ palm
    if steer_deg:
        q = Quaternion(STEER_AXIS, math.radians(steer_deg))
        dirn, palm = q @ dirn, q @ palm
    wrist = g - dirn * 0.058 - palm * 0.046
    return wrist, dirn, palm


def seated(sk, lean=0.0, twist=0.0, roll=0.0, steer=0.0, head_yaw=0.0, head_pitch=0.0, hips_lift=0.0,
           hips_fwd=0.0, arms=('L', 'R'), legs=True, pole_arm=None, throttle=0.0, feet_dy=0.0, knees_out=0.0,
           hips_lock=True):
    """Upright scooter posture. lean = extra forward lean (deg), twist = chest
    yaw, roll = lean into a turn, steer = bar angle the hands follow.
    hips_lock (default) keeps the pelvis and legs exactly in the base pose and
    bends the spine instead: the leg/hips channels of most clips then come out
    bit-identical, the exporter dedups them and the library stays small."""
    p = Pose(sk)
    if hips_lock and not (hips_lift or hips_fwd):
        p.W['hips'] = E(8, 0, 0)
        p.W['spine'] = E(5 + lean * 0.55, roll * 0.55, twist * 0.45)
        p.W['chest'] = E(4 + lean * 0.45, roll * 0.55, twist * 0.6)
    else:
        p.W['hips'] = E(8 + lean * 0.5, roll * 0.3, twist * 0.2)
        p.W['spine'] = E(5 + lean * 0.3, roll * 0.4, twist * 0.35)
        p.W['chest'] = E(4 + lean * 0.2, roll * 0.4, twist * 0.5)
    p.W['neck'] = E(-6 - lean * 0.4, -roll * 0.4, head_yaw * 0.4)
    p.W['head'] = E(-6 - lean * 0.45 + head_pitch, -roll * 0.4, head_yaw * 0.6)
    p.place_hips(SIT_POINT, SEAT + V((0, hips_fwd, 0.004 + hips_lift)))
    err = 0.0
    if legs:
        for sd in ('L', 'R'):
            sx = 1 if sd == 'L' else -1
            f = foot(sd)
            ank = V((f.x, f.y + ANKLE_BEHIND_SHOE + feet_dy, f.z + 0.002 + ANKLE_ABOVE_SOLE))
            err = max(err, p.leg(sd, ank, toe_pitch=0.0, pole=(sx * (0.30 + knees_out), -1.0, 0.0)))
    for sd in arms:
        w, d, pl = hand_on_grip(sd, steer, throttle if sd == 'R' else 0.0)
        err = max(err, p.arm(sd, w, d, pl, pole=pole_arm))
    p.err = err
    return p


def _clip(arm, name, frames, bones=None):
    keys = {}
    for f, pose in frames:
        keys[f] = pose.keys(bones) if isinstance(pose, Pose) else pose
    anim.clip(arm, name, keys)
    return keys


def throw_pose(sk, sd, phase):
    """'wind' | 'release' | 'follow' — sidearm toss to side `sd` with that hand,
    the other hand stays on its grip; seated upright, feet on the board."""
    sx = 1 if sd == 'L' else -1
    other = 'R' if sd == 'L' else 'L'
    if phase == 'wind':
        p = seated(sk, lean=-4, twist=-sx * 32, roll=sx * 3, head_yaw=sx * 40, arms=(other,))
        sh = p.H[f'upper_arm_{sd}']
        w = sh + V((sx * 0.22, 0.26, -0.02))
        p.arm(sd, w, V((sx * 0.3, -0.2, 0.9)).normalized(), V((-sx, 0.3, 0)), pole=(sx * 0.3, 0.2, -1))
    elif phase == 'release':
        p = seated(sk, lean=-2, twist=sx * 18, roll=sx * 9, head_yaw=sx * 45, arms=(other,))
        sh = p.H[f'upper_arm_{sd}']
        w = sh + V((sx * 0.50, -0.18, 0.06))
        p.arm(sd, w, V((sx * 0.9, -0.35, 0.1)).normalized(), V((0, -1, 0.2)), pole=(sx * 0.1, 0.4, -1))
    else:
        p = seated(sk, lean=4, twist=sx * 28, roll=sx * 4, head_yaw=sx * 25, arms=(other,))
        sh = p.H[f'upper_arm_{sd}']
        w = sh + V((sx * 0.16, -0.42, -0.16))
        p.arm(sd, w, V((-sx * 0.2, -0.85, -0.45)).normalized(), V((-sx * 0.6, 0, -0.8)), pole=(sx * 0.9, 0.3, -0.3))
    return p


def author(arm, report=print):
    sk = Skel(arm)
    allb = [n for n in rig.BONE_NAMES if n != 'root' and not n.startswith('prop')]

    zero = {b: {'rot': (0, 0, 0)} for b in allb}
    zero['hips'] = {'rot': (0, 0, 0), 'loc': (0, 0, 0)}
    anim.clip(arm, 'rest', {0: zero, 1: zero})

    base = seated(sk)
    report(f'seated reach error {base.err * 100:.1f} cm')

    # ride_idle: 2 s loop, look around, breathing
    fr = []
    for f in (0, 15, 30, 45, 60):
        b = math.sin(2 * math.pi * f / 60)
        # only the neck/head move: every other channel stays constant (small file)
        fr.append((f, seated(sk, head_yaw=10 * b, head_pitch=2 * math.cos(2 * math.pi * f / 60))))
    _clip(arm, 'ride_idle', fr)

    # pedal: 1 s loop = seated bob over the bumps + throttle wrist rolling on
    fr = []
    worst = 0.0
    for f in range(0, 31, 3):
        t = f / 30.0
        bob = math.sin(2 * math.pi * 2 * t)
        thr = 10 + 6 * math.sin(2 * math.pi * t)
        p = seated(sk, lean=1.5 + 1.2 * bob, roll=1.2 * math.sin(2 * math.pi * t),
                   head_pitch=-1.5 * bob, throttle=thr)
        worst = max(worst, p.err)
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    report(f'pedal worst reach error {worst * 100:.1f} cm')
    _clip(arm, 'pedal', fr)

    # coast: throttle off, sat back, relaxed, 1 s loop
    fr = []
    for f in (0, 8, 15, 23, 30):
        b = math.sin(2 * math.pi * f / 30)
        fr.append((f, seated(sk, lean=-4, head_pitch=-1 + 2 * b, throttle=-4)))
    _clip(arm, 'coast', fr)

    for sd in ('L', 'R'):
        fr = [(0, base), (3, throw_pose(sk, sd, 'wind')), (7, throw_pose(sk, sd, 'release')),
              (11, throw_pose(sk, sd, 'follow')), (15, base)]
        _clip(arm, f'throw_{sd}', fr)

    for sd, ang in (('L', 25.0), ('R', -25.0)):
        sx = 1 if sd == 'L' else -1
        p2 = seated(sk, steer=ang, twist=ang * 0.35, roll=sx * 6, head_yaw=ang * 0.6)
        report(f'steer {sd} reach error {p2.err * 100:.1f} cm')
        k = additive_keys(base, p2, UPPER + ['hips'])
        anim.clip(arm, f'steer_{sd}_pose', {0: k, 1: k})

    # brace: hunch, elbows out, knees grip in
    p = seated(sk, lean=14, head_pitch=-6, pole_arm=(1.0, 0.3, -0.2), knees_out=-0.04)
    for sd, sx in (('L', 1), ('R', -1)):
        w, d, pl = hand_on_grip(sd)
        p.arm(sd, w, d, pl, pole=(sx * 1.0, 0.25, -0.2))
    _clip(arm, 'brace', [(0, p), (1, p)])

    # bump_hop: stand up on the footboard and sit back down (0.6 s)
    def up(lift, fwd, lean):
        return seated(sk, lean=lean, hips_lift=lift, hips_fwd=fwd)
    fr = [(0, base), (4, up(0.0, 0.0, 10)), (8, up(0.20, -0.07, 16)), (12, up(0.16, -0.05, 14)), (18, base)]
    for f, q in fr:
        report(f'bump_hop f{f} reach {q.err * 100:.1f} cm')
    _clip(arm, 'bump_hop', fr)

    # boost_tuck: chin down over the bar cowl, elbows tucked, 1 s loop
    fr = []
    for f in (0, 8, 15, 23, 30):
        b = math.sin(2 * math.pi * f / 30)
        fr.append((f, seated(sk, lean=30, head_pitch=6 + 3 * b, hips_fwd=0.01, pole_arm=(0.25, 0.6, -0.8), throttle=20)))
    report(f'tuck reach {fr[0][1].err * 100:.1f} cm')
    _clip(arm, 'boost_tuck', fr)

    # celebrate: right-hand fist pump, left on the grip (1 s)
    def pump(h, out):
        q = seated(sk, lean=-2, head_pitch=12, twist=-6, arms=('L',))
        sh = q.H['upper_arm_R']
        w = sh + V((-0.10 - out, -0.06, h))
        q.arm('R', w, V((0, -0.15, 1)).normalized(), V((0.2, -1, 0)), pole=(-0.9, 0.1, -0.5))
        return q
    fr = [(0, base), (6, pump(0.42, 0.06)), (10, pump(0.22, 0.10)), (14, pump(0.44, 0.06)), (19, pump(0.26, 0.1)),
          (24, pump(0.42, 0.05)), (30, base)]
    _clip(arm, 'celebrate', fr)

    RA._wipeout(arm, sk)
    RA._getup(arm, sk)
    return sk
