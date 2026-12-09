"""anim_rider_moped — clip library for a courier riding veh_moped.

Armature only (KIND='animlib'), shared humanoid rig, so the clips bind to any
courier (char_rider_multiapper by default). The rider's root sits at the
moped origin; hips are keyed (rotation + location) so the pelvis lands on
anchor_seat, hands on anchor_grip_L/R and the soles flat on the footboard at
anchor_pedal_L/R. Pose maths live in _a1_moped_anim.py (reusing _rider_anim).

Clips (30 fps) — the same 14 names as anim_rider_ebike:
  rest           2 frames, all bones zero (reference for additive poses)
  ride_idle      2.0 s loop, seated upright, looking around
  pedal          1.0 s loop: gentle seated bob + right wrist rolling the
                 throttle (no legs: feet stay flat on the board). The game's
                 cadence timeScale just makes the bob quicker.
  coast          1.0 s loop, throttle off, sat back
  throw_L/_R     0.5 s one-shot, release at frame 7 (0.23 s), other hand on
                 its grip, feet on the board
  steer_L/R_pose 2 frames, ADDITIVE vs `rest` (bars at +/-25 deg about the
                 24 deg steering axis); upper body + hips only
  brace          2-frame pose: hunched, elbows out, knees in
  bump_hop       0.6 s, stand up on the footboard and sit back down
  boost_tuck     1.0 s loop, chin down over the bar cowl, throttle pinned
  wipeout        1.0 s loop, forward somersault (shared with the e-bike)
  getup          1.2 s, lying face down -> standing (shared with the e-bike)
  celebrate      1.0 s, right-hand fist pump, seated
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import rig  # noqa: E402
import _a1_moped_anim  # noqa: E402

KIND = 'animlib'


def build(ctx):
    arm = rig.humanoid(1.75)
    _a1_moped_anim.author(arm, report=lambda m: print('GB_ANIM', m))
