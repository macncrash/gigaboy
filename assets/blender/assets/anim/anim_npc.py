"""anim_npc — clip library for the street's people (B1).

Armature only (KIND='animlib'), the shared humanoid rig, so the clips bind by
bone name to char_karen, char_kid_a, char_jogger and char_ped_a/b/c (and the
couriers). Root on the ground at the origin, facing -Y; the game moves the
root. Only `hips` translates (the runtime rescales it by hip height / 0.95).
Pose maths in _b1_npc_anim.py.

Clips (30 fps; loops end on their first frame):
  rest         2 frames, every bone zero (reference for additive poses)
  idle         4.0 s loop: breathing, weight shift, glances around
  walk         1.0 s loop, 1.25 m/s ground speed (feet planted: move the root
               at 1.25 x hips/0.95 m/s x timeScale and nothing slides)
  jog          0.7 s loop, 2.3 m/s          run       0.6 s loop, 3.8 m/s
  carry_walk   1.0 s loop, 1.15 m/s, parcel held at the chest
  drag_bin     1.2 s loop, 0.9 m/s, right hand towing a wheelie bin behind
  wave         1.2 s loop, right hand waving by the head
  shake_fist   1.0 s loop, right fist shaking, left hand on the hip
  point        1.0 s loop, right arm pointing ahead (at the street)
  yell         1.0 s loop, hands cupped at the mouth
  phone        2.0 s loop, phone held up in the LEFT hand (reading / filming)
  phone_talk   3.0 s loop, phone at the left ear, right hand gesturing
  film_fist    1.0 s loop (Karen): phone up filming you + right fist shaking
  cheer        0.8 s loop, arms up in a V, little hops
  dodge_jump   0.9 s one-shot, startled jump straight up, ends at rest
  water        2.0 s loop, two-handed hose nozzle aimed at a bed in front
  water_lawn   4.0 s loop, one-handed hose sweeping the lawn side to side
  sit          3.0 s loop, seated: sit-bone point 0.42 m up, 0.08 m behind
               the root; feet flat 0.40 m in front; hands on the knees
  catch        1.0 s one-shot, reach up for a thrown parcel, pull it in;
               its last frame IS `carry` (parcel centre ~ (0, 1.10, 0.31)
               three.js, adult) so it chains straight into `carry`
  carry        2.0 s loop, standing, parcel held at the chest
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import rig  # noqa: E402
import _b1_npc_anim  # noqa: E402

KIND = 'animlib'


CLIPS = ['rest', 'idle', 'walk', 'jog', 'run', 'wave', 'shake_fist', 'point', 'yell', 'phone_talk', 'cheer',
         'dodge_jump', 'water_lawn', 'drag_bin', 'sit', 'catch']


def build(ctx):
    arm = rig.humanoid(1.75)
    # the shoulder bones are never animated (identity in every clip): leave
    # them out of the library so each clip carries 18 channels, not 20
    for sd in ('L', 'R'):
        arm.data.bones[f'shoulder_{sd}'].use_deform = False
    _b1_npc_anim.author(arm, report=lambda m: print('GB_ANIM', m), names=CLIPS)
