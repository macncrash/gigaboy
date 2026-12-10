"""anim_rider_ebike — clip library for the courier riding veh_ebike.

Armature only (KIND='animlib'), shared humanoid rig. The rider's root sits at
the bike origin; hips are keyed (rotation + location) so the pelvis lands on
anchor_seat, hands on anchor_grip_L/R and feet on the pedals.

Clips (30 fps):
  rest           2 frames, all bones zero (reference for additive poses)
  ride_idle      2.0 s loop, seated, feet level (crank angle 0), breathing
  pedal          1.0 s loop = ONE crank revolution: drive crank = 360 deg * t
                 about +X (0 = pedal_L forward); frame 30 == frame 0
  coast          1.0 s loop, feet level, relaxed
  throw_L/_R     0.5 s one-shot, release at frame 7 (0.23 s); feet level
                 (glTF export writes every bone, so no clip is a partial layer)
  steer_L/R_pose 2 frames, ADDITIVE vs `rest` (bars at +/-25 deg); only the
                 upper body + hips carry a delta (legs = identity)
  brace          2-frame pose, feet level
  bump_hop       0.6 s, stand on level pedals and sit back down
  boost_tuck     1.0 s loop, aero tuck, feet level
  wipeout        1.0 s loop, forward somersault + flailing (360 deg/s about
                 a point 1.02 m above the root); the game moves the root
  getup          1.2 s, lying face down -> standing (rest pose at the end)
  celebrate      1.0 s, right-hand fist pump, seated, feet level
  pedal_stand    1.0 s loop = ONE crank revolution (same crank convention as
                 `pedal`): out of the saddle, hips over the cranks, weight
                 swinging from pedal to pedal; the game rocks the bike under it
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import rig  # noqa: E402
import _rider_anim  # noqa: E402

KIND = 'animlib'


def _pedal_stand(arm, sk, report):
    """Standing sprint: one crank revolution, keyed every 3rd frame from IK
    (the pedal clip keys every frame; this one has to fit the size budget)."""
    import math
    from gb import anim
    fr = {}
    worst = 0.0
    poses = []
    frames = list(range(0, 31, 3))
    for f in frames:
        th = 360.0 * f / 30.0
        s1 = math.sin(math.radians(th))
        s2 = math.sin(math.radians(2 * th))
        p = _rider_anim.seated(sk, th % 360.0, lean=16 + 3 * s2, roll=7 * s1, twist=4 * s1,
                               hips_lift=0.115 - 0.02 * s2, hips_fwd=-0.13, head_pitch=4)
        worst = max(worst, p.err)
        poses.append(p)
    poses[-1] = poses[0]
    for f, p in zip(frames, poses):
        fr[f] = p.keys()
    report(f'pedal_stand worst reach error {worst * 100:.1f} cm')
    anim.clip(arm, 'pedal_stand', fr)


def build(ctx):
    arm = rig.humanoid(1.75)
    report = lambda m: print('GB_ANIM', m)  # noqa: E731
    sk = _rider_anim.author(arm, report=report)
    _pedal_stand(arm, sk, report)
