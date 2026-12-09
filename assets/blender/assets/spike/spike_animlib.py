import gb
from gb import rig, anim
KIND = 'animlib'


def build(ctx):
    arm = rig.humanoid(1.75)
    anim.clip(arm, 'rest', {0: {b: {'rot': (0, 0, 0)} for b in rig.BONE_NAMES if b != 'root'}, 1: {b: {'rot': (0, 0, 0)} for b in rig.BONE_NAMES if b != 'root'}})
    walk = {}
    for f, a in ((0, 30), (15, -30), (30, 30)):
        walk[f] = {
            'thigh_L': {'rot': (-a, 0, 0)}, 'thigh_R': {'rot': (a, 0, 0)},
            'shin_L': {'rot': (max(a, 0) * 1.2, 0, 0)}, 'shin_R': {'rot': (max(-a, 0) * 1.2, 0, 0)},
            'upper_arm_L': {'rot': (a, 0, 0)}, 'upper_arm_R': {'rot': (-a, 0, 0)},
            'hips': {'loc': (0, 0, 0.02 if f == 15 else 0)},
        }
    anim.clip(arm, 'walk', walk)
    anim.clip(arm, 'wave', {
        0: {'upper_arm_R': {'rot': (0, 0, 0)}, 'forearm_R': {'rot': (0, 0, 0)}},
        8: {'upper_arm_R': {'rot': (0, 150, 0)}, 'forearm_R': {'rot': (0, 20, 0)}},
        14: {'upper_arm_R': {'rot': (0, 150, 0)}, 'forearm_R': {'rot': (0, -30, 0)}},
        20: {'upper_arm_R': {'rot': (0, 150, 0)}, 'forearm_R': {'rot': (0, 20, 0)}},
        30: {'upper_arm_R': {'rot': (0, 0, 0)}, 'forearm_R': {'rot': (0, 0, 0)}},
    })
    anim.clip(arm, 'lean_pose', {0: {'spine': {'rot': (0, 15, 0)}}, 1: {'spine': {'rot': (0, 15, 0)}}})
