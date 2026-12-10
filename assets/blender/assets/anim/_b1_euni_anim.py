"""Pose + clip authoring for anim_rider_euni (B1): standing on an electric unicycle.

The rider stands on the two fold-out pedals of veh_euni (no bars, no seat),
knees soft and pressed in against the leg pads, arms free for balance. An EUC
is ridden with the body: lean forward to go, lean back to slow, twist the
hips and shoulders to carve. Reuses the A1 pose solver (_rider_anim) and the
B1 standing helpers (_b1_npc_anim).

Euni geometry below MUST match assets/veh/veh_euni.py.
"""
import math
from mathutils import Vector
from gb import rig, anim
import _rider_anim as RA
from _rider_anim import E, Pose, Skel, additive_keys
import _b1_npc_anim as NA

V = Vector

# ---------------------------------------------------------------- veh_euni
PEDAL_X = 0.122
PEDAL_TOP = 0.128 + 0.003          # anchor_pedal_L z (platform top)
ANKLE_FWD = 0.025                  # ankle sits behind the shoe centre (shoe centre = pedal centre)
ANKLE_Z = PEDAL_TOP + NA.ANKLE_Z
STAND_DZ = PEDAL_TOP - 0.045       # hips drop vs rest: straight legs would be +PEDAL_TOP
UPPER = RA.UPPER


def feet():
    return {'L': (PEDAL_X, ANKLE_FWD, ANKLE_Z), 'R': (-PEDAL_X, ANKLE_FWD, ANKLE_Z)}


BASE_LEAN = 4.0


def ride(sk, lean=0.0, crouch=0.0, twist=0.0, roll=0.0, head_yaw=0.0, head_pitch=0.0, arms_out=22.0, arms_fwd=8.0,
         elbow=18.0, arms=('L', 'R'), knees_in=0.10, sway=0.0, lock=False):
    """Standing on the pedals. lean = forward lean of the whole body (deg,
    + = forward: speeding up), crouch = extra knee bend (m of hip drop),
    twist = shoulders/hips yaw into a carve, roll = lean sideways.
    lock: pelvis + legs stay exactly in the base stance (lean BASE_LEAN) and
    the spine takes the lean/twist/roll instead. Locked clips then share
    bit-identical leg/hips channels, which the optimiser dedups (the GLB's
    size is mostly per-channel JSON)."""
    if lock:
        p = ride(sk, lean=BASE_LEAN, knees_in=0.10)
        dl = lean - BASE_LEAN
        p.W['spine'] = E(BASE_LEAN * 0.25 + 2 + dl * 0.6, roll * 0.55 + sway, twist * 0.5)
        p.W['chest'] = E(BASE_LEAN * 0.2 + 2 + dl * 0.45, roll * 0.5, twist * 0.6)
        p.W['neck'] = E(-lean * 0.35, -roll * 0.3, head_yaw * 0.4)
        p.W['head'] = E(-lean * 0.35 + head_pitch, -roll * 0.3, head_yaw * 0.6)
        p.fk()
        for sd in ('L', 'R'):
            if sd in arms:
                NA.relax_arm(p, sd, fwd=-arms_fwd, out=arms_out, bend=elbow, twist=-6)
            else:
                NA.relax_arm(p, sd)
        p.fk()
        p.err = 0.0
        return p
    p = Pose(sk)
    # the lean pivots at the ankles: tip the pelvis forward over the feet
    hip_h = 0.95 + STAND_DZ - crouch - ANKLE_Z
    dy = -math.sin(math.radians(lean * 0.6)) * hip_h
    NA.torso(p, hips=(lean * 0.35 + crouch * 60, roll * 0.3 + sway, twist * 0.35),
             spine=(lean * 0.25 + 2, roll * 0.3, twist * 0.3),
             chest=(lean * 0.2 + 2, roll * 0.3, twist * 0.35),
             neck=(-lean * 0.35 - crouch * 25, -roll * 0.3, head_yaw * 0.4),
             head=(-lean * 0.35 - crouch * 25 + head_pitch, -roll * 0.3, head_yaw * 0.6))
    p.loc = V((sway * 0.004, dy + crouch * 0.25, STAND_DZ - crouch))
    p.fk()
    for sd in ('L', 'R'):
        sx = 1 if sd == 'L' else -1
        if sd in arms:
            NA.relax_arm(p, sd, fwd=-arms_fwd, out=arms_out, bend=elbow, twist=-6)   # relax_arm: + fwd swings the arm BACK
        else:
            NA.relax_arm(p, sd)
    p.fk()
    p.err = NA.plant(p, feet(), (0.0, 0.0), knees_out=-knees_in)
    return p


def throw_pose(sk, sd, phase):
    """'wind' | 'release' | 'follow' — sidearm toss to side `sd`; the other
    arm stays out for balance."""
    sx = 1 if sd == 'L' else -1
    other = 'R' if sd == 'L' else 'L'
    if phase == 'wind':
        p = ride(sk, lean=2, twist=-sx * 34, roll=sx * 3, head_yaw=sx * 45, arms=(other,), arms_out=35, lock=True)
        w = p.H[f'upper_arm_{sd}'] + V((sx * 0.22, 0.28, -0.04))
        p.arm(sd, w, V((sx * 0.3, -0.2, 0.9)).normalized(), V((-sx, 0.3, 0)), pole=(sx * 0.3, 0.2, -1))
    elif phase == 'release':
        p = ride(sk, lean=4, twist=sx * 20, roll=sx * 8, head_yaw=sx * 50, arms=(other,), arms_out=40, lock=True)
        w = p.H[f'upper_arm_{sd}'] + V((sx * 0.52, -0.16, 0.06))
        p.arm(sd, w, V((sx * 0.9, -0.35, 0.1)).normalized(), V((0, -1, 0.2)), pole=(sx * 0.1, 0.4, -1))
    else:
        p = ride(sk, lean=6, twist=sx * 30, roll=sx * 4, head_yaw=sx * 25, arms=(other,), arms_out=30, lock=True)
        w = p.H[f'upper_arm_{sd}'] + V((sx * 0.16, -0.42, -0.18))
        p.arm(sd, w, V((-sx * 0.2, -0.85, -0.45)).normalized(), V((-sx * 0.6, 0, -0.8)), pole=(sx * 0.9, 0.3, -0.3))
    return p


def author(arm, report=print):
    sk = Skel(arm)
    allb = [n for n in rig.BONE_NAMES if n != 'root' and not n.startswith('prop')]
    zero = {b: {'rot': (0, 0, 0)} for b in allb}
    zero['hips'] = {'rot': (0, 0, 0), 'loc': (0, 0, 0)}
    anim.clip(arm, 'rest', {0: zero, 1: zero})
    clip = NA._clip

    base = ride(sk, lean=BASE_LEAN)
    report(f'stand reach error {base.err * 100:.1f} cm')

    # ride_idle: 2 s, hovering in place (fore/aft balance rock), looking about
    fr = []
    for f in (0, 15, 30, 45, 60):
        s = math.sin(2 * math.pi * f / 60)
        c = math.cos(2 * math.pi * f / 60)
        fr.append((f, ride(sk, lean=3 + 2.5 * c, head_yaw=14 * s, arms_out=26 + 6 * c, sway=1.5 * s, lock=True)))
    clip(arm, 'ride_idle', fr)

    # pedal (= riding, the main loop; the game time-scales it with speed):
    # leaning into the ride, a soft two-beat knee pump over the road, arms
    # breathing out and in for balance
    fr = []
    worst = 0.0
    for f in (0, 5, 10, 15, 20, 25, 30):
        t = f / 30.0
        b = math.sin(2 * math.pi * 2 * t)
        s = math.sin(2 * math.pi * t)
        p = ride(sk, lean=13 + 1.5 * b, crouch=0.012 + 0.010 * b, sway=2.0 * s, roll=1.5 * s,
                 arms_out=20 + 5 * math.cos(2 * math.pi * t), elbow=20 + 4 * b, head_pitch=-1.5 * b)
        worst = max(worst, p.err)
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    report(f'pedal worst reach error {worst * 100:.1f} cm')
    clip(arm, 'pedal', fr)

    # coast (brakes): lean back against the wheel, arms out wider
    fr = []
    for f in (0, 15, 30):
        b = math.sin(2 * math.pi * f / 30)
        fr.append((f, ride(sk, lean=-7, arms_out=34 + 3 * b, arms_fwd=16, head_pitch=4, lock=True)))
    clip(arm, 'coast', fr)

    for sd in ('L', 'R'):
        fr = [(0, base), (3, throw_pose(sk, sd, 'wind')), (7, throw_pose(sk, sd, 'release')),
              (11, throw_pose(sk, sd, 'follow')), (15, base)]
        clip(arm, f'throw_{sd}', fr)

    # steer poses (ADDITIVE vs rest): carve by twisting shoulders + hips and
    # leaning into the turn; the leading arm drops, the outside arm lifts
    for sd, sx in (('L', 1), ('R', -1)):
        p2 = ride(sk, lean=4, twist=sx * 22, roll=sx * 9, head_yaw=sx * 20, arms_out=22)
        NA.relax_arm(p2, sd, fwd=-4, out=14, bend=16)
        o = 'R' if sd == 'L' else 'L'
        NA.relax_arm(p2, o, fwd=-14, out=42, bend=22)
        p2.fk()
        k = additive_keys(base, p2, UPPER + ['hips'])
        anim.clip(arm, f'steer_{sd}_pose', {0: k, 1: k})

    # brace: knees deep, arms wide, chin down
    p = ride(sk, lean=10, crouch=0.09, arms_out=48, arms_fwd=20, elbow=30, head_pitch=-6, knees_in=0.14)
    report(f'brace reach {p.err * 100:.1f} cm')
    clip(arm, 'brace', [(0, p), (1, p)])

    # bump_hop: absorb, spring up (the knees extend), absorb the landing
    fr = [(0, base), (4, ride(sk, lean=8, crouch=0.10, arms_out=30)), (8, ride(sk, lean=4, crouch=-0.02, arms_out=55, arms_fwd=20)),
          (13, ride(sk, lean=8, crouch=0.08, arms_out=40)), (18, base)]
    for f, q in fr:
        report(f'bump_hop f{f} reach {q.err * 100:.1f} cm')
    clip(arm, 'bump_hop', fr)

    # boost_tuck: speed-skater tuck, deep lean, arms swept back
    fr = []
    for f in (0, 15, 30):
        b = math.sin(2 * math.pi * f / 30)
        q = ride(sk, lean=28, crouch=0.10 + 0.01 * b, head_pitch=14, knees_in=0.12)
        for sd in ('L', 'R'):
            NA.relax_arm(q, sd, fwd=40, out=12, bend=8, wrist=10)
        q.fk()
        fr.append((f, q))
    report(f'tuck reach {fr[0][1].err * 100:.1f} cm')
    clip(arm, 'boost_tuck', fr)

    # celebrate: right fist pump, left arm out for balance (1 s)
    def pump(h, out):
        q = ride(sk, lean=2, head_pitch=12, twist=-6, arms=('L',), arms_out=40, lock=True)
        w = q.H['upper_arm_R'] + V((-0.10 - out, -0.06, h))
        q.arm('R', w, V((0, -0.15, 1)).normalized(), V((0.2, -1, 0)), pole=(-0.9, 0.1, -0.5))
        return q
    fr = [(0, base), (6, pump(0.42, 0.06)), (10, pump(0.22, 0.10)), (14, pump(0.44, 0.06)), (19, pump(0.26, 0.1)),
          (24, pump(0.42, 0.05)), (30, base)]
    clip(arm, 'celebrate', fr)

    # shared with the e-bike; re-keyed LINEAR so the optimiser keeps only the
    # authored keys (Bezier keeps every sampled frame: ~2x the bytes)
    RA._wipeout(arm, sk)
    RA._getup(arm, sk)
    import bpy
    for name in ('wipeout', 'getup'):
        for fc in NA.fcurves(bpy.data.actions[name]):
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'
    return sk
