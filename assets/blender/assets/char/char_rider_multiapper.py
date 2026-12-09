"""char_rider_multiapper — The Multi-Apper, the thermal-bag moped courier.

Stocky build (broad torso, thick limbs) on the shared rig. Reads from behind
at 30 m by a wide quilted puffy vest (M_Cloth, pink by default), a purple
open-face helmet with goggles pushed up and an auburn ponytail swinging out
underneath, a small yellow insulated backpack AND a teal sling bag on the
right hip (two apps, two bags), black long sleeves, khaki cargo trousers and
a phone-mount gauntlet with a glowing screen on the left forearm.

Materials: M_Cloth (vest), M_Skin (face, hands), M_Base, M_Emit (phone).
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import rig, mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _toy as T  # noqa: E402
from _a1_courier import Courier, STOCKY, patch, INK, WHITE  # noqa: E402

KIND = 'skinned'

VEST = ('M_Cloth', 'paint.player_pink')
SKIN = ('M_Skin', 'skin.a')
SLEEVE = ('M_Base', 'cloth.black')
PANTS = ('M_Base', 'cloth.khaki')
HELMET = ('M_Base', 'cloth.purple')
HAIR = ('M_Base', 'hair.auburn')
PACK = ('M_Base', 'cloth.yellow')
SLING = ('M_Base', 'cloth.teal')
ACCENT = ('M_Base', 'cloth.pink')


def build(ctx, arm=None):
    arm = arm or rig.humanoid(1.75)
    c = Courier(arm, SKIN, STOCKY)

    # ------------------------------------------------------------ torso: long sleeve under a quilted puffy vest
    c.add('hips', T.rbox('pelvis', (0.35, 0.24, 0.20), (0, 0.01, 0.925), 0.075, *PANTS))
    c.add('hips', mesh.finalize(mesh.box('belt', (0.34, 0.235, 0.035), (0, 0.01, 1.01), *INK), bevel=0))
    c.add('hips', mesh.finalize(mesh.box('buckle', (0.05, 0.02, 0.035), (0, -0.115, 1.01), 'M_Base', 'metal.aluminium'), bevel=0))
    # vest: two puffy quilted bands per bone (the grooves read as quilting)
    c.add('spine', T.rbox('vest_q1', (0.40, 0.275, 0.13), (0, 0.0, 1.09), 0.06, *VEST))
    c.add('spine', T.rbox('vest_q2', (0.415, 0.285, 0.135), (0, 0.0, 1.21), 0.062, *VEST))
    c.add('chest', T.rbox('vest_q3', (0.44, 0.295, 0.14), (0, 0.0, 1.33), 0.064, *VEST))
    c.add('chest', T.rbox('vest_q4', (0.43, 0.285, 0.12), (0, 0.003, 1.445), 0.056, *VEST))
    collar = [(0.085 * math.cos(math.radians(a)), 0.012 + 0.075 * math.sin(math.radians(a)), 1.505) for a in range(-60, 241, 50)]
    c.add('chest', kv.tube('collar', collar, 0.03, *VEST, segs=4, radius2=0.042, side=(0, 0, 1), bevel=0))
    c.add('chest', mesh.finalize(mesh.box('zip', (0.012, 0.02, 0.44), (0, -0.147, 1.27), *INK, rot=(0, 0, 0)), bevel=0))
    c.add('chest', mesh.finalize(mesh.box('zip_pull', (0.02, 0.02, 0.04), (0, -0.155, 1.45), 'M_Base', 'metal.aluminium'), bevel=0))
    c.neck(SKIN)

    # ------------------------------------------------------------ head: purple open-face helmet, goggles up, ponytail
    c.head(hair=HAIR[1], brows=HAIR[1], cheeks='flower.pink', ears=False)
    hm = (0, 0.008, 1.668)
    R = (0.136, 0.15, 0.138)
    rot = (-8, 0, 0)
    c.add('head', T.dome('helmet', R, hm, cut=0.02, mat=HELMET[0], color=HELMET[1], segs=14, rings=8, rot=rot, rim=0.0))
    # shell continues down the sides and back to the jaw (face open)
    c.add('head', patch('helmet_side', R, hm, (62, 298), (-64, 4), 0.03, *HELMET, segs=(10, 3), rot=rot, inner=False))
    c.add('head', patch('helmet_rim', (R[0] + 0.006, R[1] + 0.006, R[2] + 0.006), hm, (60, 300), (-66, -56), 0.034, *INK,
                        segs=(10, 1), rot=rot, inner=False))
    c.add('head', patch('helmet_stripe', (R[0] + 0.003, R[1] + 0.003, R[2] + 0.003), hm, (-10, 10), (6, 90), 0.01, *WHITE,
                        segs=(2, 5), rot=rot, inner=False))
    c.add('head', patch('helmet_stripe_b', (R[0] + 0.003, R[1] + 0.003, R[2] + 0.003), hm, (170, 190), (-50, 90), 0.01, *WHITE,
                        segs=(2, 7), rot=rot, inner=False))
    # goggles pushed up on the shell front: strap band + two lenses
    c.add('head', patch('goggle_band', (R[0] + 0.008, R[1] + 0.008, R[2] + 0.008), hm, (-100, 100), (8, 22), 0.016, *INK,
                        segs=(10, 1), rot=rot, inner=False))
    for sx in (1, -1):
        gp = (sx * 0.052, hm[1] - 0.142, hm[2] + 0.04)
        c.add('head', T.ellipsoid(f'goggle_lens_{sx}', (0.032, 0.014, 0.025), (gp[0], gp[1] - 0.012, gp[2] + 0.004), 'M_Base',
                                  'glass.day', segs=6, rings=3, rot=(-30, 0, 0)))
        c.add('head', kv.tube(f'chin_strap_{sx}', [(sx * 0.118, -0.02, 1.62), (sx * 0.085, -0.06, 1.53)], 0.0075, *INK, segs=4,
                              bevel=0))
    # ponytail out of the helmet's back, yellow scrunchie
    c.add('head', T.ellipsoid('scrunchie', (0.036, 0.03, 0.036), (0, 0.15, 1.575), *PACK, segs=6, rings=4))
    c.add('head', T.capsule('ponytail', (0, 0.16, 1.578), (0.006, 0.235, 1.535), 0.045, 0.034, *HAIR, segs=6, cap_rings=2))
    c.add('head', T.capsule('ponytail_tip', (0.006, 0.232, 1.535), (0.016, 0.262, 1.475), 0.032, 0.012, *HAIR, segs=6,
                            cap_rings=1))

    # ------------------------------------------------------------ bag 1: small insulated backpack (yellow)
    by, bz = 0.245, 1.31
    bw, bd, bh = 0.32, 0.18, 0.28
    c.add('chest', T.rbox('pack', (bw, bd, bh), (0, by, bz), 0.05, *PACK))
    c.add('chest', T.rbox('pack_lid', (bw + 0.016, bd + 0.016, 0.05), (0, by, bz + bh / 2 - 0.012), 0.02, *PACK, segs=1))
    c.add('chest', mesh.finalize(mesh.box('pack_zip', (bw + 0.008, bd + 0.008, 0.014), (0, by, bz + bh / 2 - 0.042), *INK), bevel=0))
    c.add('chest', T.rbox('pack_patch', (0.13, 0.02, 0.10), (0, by + bd / 2 + 0.004, bz - 0.02), 0.025, *INK, segs=1))
    c.add('chest', mesh.finalize(mesh.cyl('pack_dot', 0.03, 0.02, (0, by + bd / 2 + 0.012, bz - 0.02), *WHITE, segs=8,
                                          rot=(90, 0, 0)), bevel=0))
    for sx in (1, -1):
        c.add('chest', kv.tube(f'strap_bag_{sx}', [(sx * 0.12, 0.16, 1.49), (sx * 0.125, 0.06, 1.535), (sx * 0.125, -0.09, 1.50),
                                                  (sx * 0.13, -0.155, 1.40), (sx * 0.135, -0.15, 1.24), (sx * 0.16, 0.0, 1.15)],
                               0.016, *INK, segs=4, radius2=0.012, bevel=0))
    # ------------------------------------------------------------ bag 2: teal sling bag on the right hip
    c.add('chest', kv.tube('sling_strap', [(0.16, -0.10, 1.50), (0.05, -0.168, 1.38), (-0.12, -0.165, 1.18),
                                           (-0.22, -0.04, 1.08)], 0.02, *INK, segs=4, radius2=0.008, fillet=0.06,
                           fillet_steps=1, bevel=0))
    c.add('hips', T.rbox('sling', (0.10, 0.22, 0.15), (-0.225, 0.02, 1.0), 0.035, *SLING, segs=1, rot=(0, -10, 0)))
    c.add('hips', T.rbox('sling_flap', (0.105, 0.225, 0.06), (-0.232, 0.02, 1.055), 0.02, *SLING, segs=1, rot=(0, -10, 0)))
    c.add('hips', mesh.finalize(mesh.box('sling_clip', (0.02, 0.05, 0.03), (-0.285, 0.02, 1.03), *INK, rot=(0, -10, 0)), bevel=0))

    # ------------------------------------------------------------ limbs
    c.arms(SLEEVE, SLEEVE)
    # phone-mount gauntlet on the left forearm: bracer + phone + glowing screen
    wr = c.P('hand_L', 0.0)
    el = c.P('forearm_L', 0.0)
    gz = wr[2] + 0.11
    c.add('forearm_L', mesh.finalize(mesh.cyl('gauntlet', STOCKY['arm_r'][3] + 0.014, 0.13, (wr[0], 0, gz), *INK, segs=8), bevel=0))
    c.add('forearm_L', T.rbox('phone', (0.018, 0.085, 0.14), (wr[0] + 0.072, 0, gz), 0.008, *INK, segs=1))
    c.add('forearm_L', mesh.finalize(mesh.box('screen', (0.012, 0.07, 0.12), (wr[0] + 0.078, 0, gz), 'M_Emit', 'emit.led_blue'),
                                     bevel=0))
    c.add('forearm_L', mesh.finalize(mesh.box('phone_clamp', (0.03, 0.05, 0.03), (wr[0] + 0.058, 0, gz), 'M_Base', 'metal.aluminium'),
                                     bevel=0))
    c.legs(PANTS, cuff=PANTS, pockets=PANTS)
    c.shoes(upper=WHITE, sole=('M_Base', 'rubber'), accent=ACCENT)
    body = c.finish()
    return arm, body
