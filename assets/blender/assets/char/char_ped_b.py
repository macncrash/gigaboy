"""char_ped_b — everyday resident: woman with a tote bag, 1.62 m.

Slim, narrow-shouldered on the shared 17-bone rig. Reads at 30 m by the long
dark hair in a high ponytail, a fitted top (M_Cloth, paint A) over an A-line
skirt to the knee (M_Trim, paint B) and a big striped canvas tote carried in
her LEFT hand (it swings with the arm); bare legs, simple flats, hoop
earrings. Paintable A/B/skin; doubles as the customer who opens the door.
Materials: M_Cloth (top), M_Trim (skirt), M_Skin, M_Base.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b1_body import Person, Shape, INK, WHITE, T, mesh, kv  # noqa: E402

KIND = 'skinned'

TOP = ('M_Cloth', 'cloth.teal')
SKIRT = ('M_Trim', 'flower.yellow')
SKIN = ('M_Skin', 'skin.e')
HAIR = ('M_Base', 'hair.black')
TOTE = ('M_Base', 'trim.cream')
TOTE2 = ('M_Base', 'door.red')
SHOE = ('M_Base', 'door.red')
GOLD = ('M_Base', 'hazard.yellow')

BUILD = dict(arm_r=(0.052, 0.046, 0.043, 0.038), leg_r=(0.086, 0.072, 0.06, 0.045), shoulder=(0.062, 0.07, 0.062),
             hand=(0.042, 0.076, 0.09), head=(0.102, 0.108, 0.12), neck=0.04)


def build(ctx):
    b = Person(Shape(height=1.62, leg=1.02, torso=0.96, girth=0.9, depth=0.92, hips=1.0, shoulders=0.84, limb=0.92,
                     head=0.98, hand=0.92, top=1.79), SKIN, BUILD)

    # ------------------------------------------------------------ torso: fitted top, A-line skirt
    b.rbox('spine', 'waist', (0.27, 0.19, 0.24), (0, 0.004, 1.165), 0.075, TOP, segs=2)
    b.rbox('chest', 'chest', (0.31, 0.21, 0.26), (0, 0.0, 1.355), 0.085, TOP, segs=2)
    b.cap('chest', 'neckline', (-0.07, -0.02, 1.47), (0.07, -0.02, 1.47), 0.026, 0.026, TOP, segs=6)
    b.lathe_z('hips', 'skirt', [(0.0, 1.06), (0.155, 1.06), (0.168, 1.0), (0.24, 0.60), (0.235, 0.57), (0.0, 0.57)], SKIRT,
              segs=12, loc=(0, 0.012, 0), scale=(1.0, 0.82, 1.0))
    b.lathe_z('hips', 'skirt_band', [(0.158, 1.075), (0.162, 1.05), (0.172, 1.02)], ('M_Base', 'ink'), segs=12, loc=(0, 0.012, 0),
              scale=(1.0, 0.82, 1.0))
    b.neck(SKIN)

    # ------------------------------------------------------------ head: long hair, high ponytail, hoops
    hc = b.head(hair=None, brows='hair.black', cheeks='skin.f', mouth='smile')
    rx, ry, rz = BUILD['head']
    b.ell('head', 'hair', (rx + 0.012, ry + 0.01, 0.1), (0, 0.01, 1.682), HAIR, segs=10, rings=6)
    b.ell('head', 'hair_back', (rx + 0.004, 0.07, 0.10), (0, 0.06, 1.63), HAIR, segs=8, rings=5)
    b.add('head', T.capsule('bangs', (0.08, -0.08, 1.73), (-0.05, -0.105, 1.715), 0.028, 0.02, *HAIR, segs=6, cap_rings=1))
    b.ell('head', 'tie', (0.03, 0.03, 0.022), (0, 0.10, 1.745), ('M_Base', 'door.red'), segs=6, rings=3)
    b.add('head', T.capsule('pony', (0, 0.12, 1.745), (0, 0.17, 1.52), 0.045, 0.02, *HAIR, segs=7, cap_rings=1))
    for sx in (1, -1):
        b.tube('head', f'hoop_{sx}', [(sx * 0.106, -0.004, 1.60), (sx * 0.112, -0.02, 1.565), (sx * 0.11, 0.004, 1.548),
                                      (sx * 0.108, 0.018, 1.57), (sx * 0.106, -0.004, 1.60)], 0.005, GOLD, segs=4)

    # ------------------------------------------------------------ arms: short sleeves; tote in the left hand
    b.sleeves_short(TOP)
    wr = b.P('hand_L', 0.0)
    ty = 0.0
    tz = wr[2] - 0.30
    b.rbox('hand_L', 'tote', (0.10, 0.36, 0.34), (wr[0] + 0.07, ty, tz), 0.03, TOTE)
    for i, dz in enumerate((-0.06, 0.03)):
        b.box('hand_L', f'tote_stripe_{i}', (0.104, 0.364, 0.04), (wr[0] + 0.07, ty, tz + dz), TOTE2)
    for sy in (1, -1):
        b.tube('hand_L', f'tote_handle_{sy}', [(wr[0] + 0.07, ty + sy * 0.10, tz + 0.17), (wr[0] + 0.04, ty + sy * 0.05, wr[2] - 0.04),
                                                (wr[0] + 0.03, 0.0, wr[2] - 0.06)], 0.009, TOTE, segs=4)

    # ------------------------------------------------------------ legs: bare legs, flats
    r0, r1, r2, r3 = BUILD['leg_r']
    for sd, sx in (('L', 1), ('R', -1)):
        hp = b.P(f'thigh_{sd}', 0.0)
        kn = b.P(f'shin_{sd}', 0.0)
        x = hp[0]
        b.cap(f'thigh_{sd}', f'thigh_{sd}', (x, 0.0, hp[2] - 0.02), kn, r0, r1 - 0.008, SKIN, segs=7)
        b.cap(f'shin_{sd}', f'calf_{sd}', kn, (x, 0, 0.12), r2, r3, SKIN, segs=7)
    b.flats(SHOE)
    return b.finish()
