"""anim_rider_euni — clip library for a courier standing on veh_euni.

Armature only (KIND='animlib'), shared humanoid rig (deforming shoulders, like
anim_rider_ebike), so the clips bind to any courier (char_rider_zoomer by
default). The root sits at the euni origin; hips are keyed (rotation +
location) so the soles stand on anchor_pedal_L/R, knees soft and pressed in
against the leg pads. No bars, no seat: the arms are free for balance. Pose
maths live in _b1_euni_anim.py.

Clips (30 fps) — the same 14 names as anim_rider_ebike:
  rest           2 frames, all bones zero (reference for additive poses)
  ride_idle      2.0 s loop, hovering in place: fore/aft balance rock, looking about
  pedal          1.0 s loop = riding: leaning in, soft two-beat knee pump,
                 arms breathing for balance (the game's cadence timeScale
                 just quickens it; no legs cycle on a unicycle)
  coast          1.0 s loop, leaning back to slow, arms wide
  throw_L/_R     0.5 s one-shot, release at frame 7 (0.23 s), feet on the pedals
  steer_L/R_pose 2 frames, ADDITIVE vs `rest`: carve = shoulder + hip twist and
                 a lean into the turn; upper body + hips only
  brace          2-frame pose: knees deep, arms wide
  bump_hop       0.6 s, absorb, extend, absorb the landing (feet stay planted)
  boost_tuck     1.0 s loop, speed-skater tuck, arms swept back
  wipeout        1.0 s loop, forward somersault (shared with the e-bike)
  getup          1.2 s, lying face down -> standing (shared with the e-bike)
  celebrate      1.0 s, right-hand fist pump, left arm out
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import rig  # noqa: E402
import _b1_euni_anim  # noqa: E402

KIND = 'animlib'


def build(ctx):
    arm = rig.humanoid(1.75)
    _b1_euni_anim.author(arm, report=lambda m: print('GB_ANIM', m))
