"""char_kid_a — a neighbourhood kid (about seven), 1.25 m.

Child proportions on the shared 17-bone rig: the body is scaled to ~0.72 of
the adult figure, but the head stays almost adult-sized, legs a touch shorter
and limbs a touch chubbier, so the silhouette says "kid" at 30 m. Backwards
baseball cap (M_Trim, paint B), a T-shirt (M_Cloth, paint A) with a chest
stripe, denim shorts, striped tube socks, bright high-top sneakers and a small
school backpack — the backpack and cap make the back view read.

Hip height 0.65 m: anim_npc's hips translation is scaled by the runtime
(hips / 0.95), and the walk then covers 1.25 x 0.69 = 0.86 m/s.
Materials: M_Cloth (T-shirt), M_Trim (cap), M_Skin, M_Base.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b1_body import Person, Shape, INK, WHITE, T, mesh, kv  # noqa: E402

KIND = 'skinned'

SHIRT = ('M_Cloth', 'cloth.yellow')
CAP = ('M_Trim', 'cloth.red')
SKIN = ('M_Skin', 'skin.c')
SHORTS = ('M_Base', 'cloth.denim')
HAIR = ('M_Base', 'hair.auburn')
SOCK = ('M_Base', 'cloth.white')
SOCK_STRIPE = ('M_Base', 'cloth.red')
SHOE = ('M_Base', 'cloth.teal')
BAG = ('M_Base', 'cloth.purple')
BAG2 = ('M_Base', 'hazard.yellow')
STRIPE = ('M_Base', 'cloth.white')

BUILD = dict(arm_r=(0.062, 0.054, 0.05, 0.046), leg_r=(0.095, 0.08, 0.07, 0.056), shoulder=(0.072, 0.078, 0.07),
             hand=(0.05, 0.088, 0.1), head=(0.112, 0.116, 0.124), neck=0.046)


def build(ctx):
    b = Person(Shape(height=1.25, leg=0.9, torso=0.94, girth=1.04, depth=1.08, limb=1.08, head=0.97, hand=1.12, neck=1.0,
                     shoulders=0.92), SKIN, BUILD)

    # ------------------------------------------------------------ torso
    b.rbox('hips', 'pelvis', (0.31, 0.23, 0.20), (0, 0.012, 0.93), 0.075, SHORTS)
    b.rbox('spine', 'belly', (0.315, 0.235, 0.26), (0, 0.0, 1.16), 0.09, SHIRT, segs=2)
    b.rbox('chest', 'chest', (0.33, 0.235, 0.27), (0, 0.0, 1.35), 0.095, SHIRT, segs=2)
    b.rbox('chest', 'stripe', (0.338, 0.243, 0.05), (0, 0.0, 1.33), 0.03, STRIPE)
    b.cap('chest', 'collar', (-0.06, -0.01, 1.475), (0.06, -0.01, 1.475), 0.03, 0.03, SHIRT, segs=6)
    b.neck(SKIN)

    # ------------------------------------------------------------ head: big eyes, freckles, cap on backwards
    hc = b.head(hair=None, brows='hair.auburn', cheeks='skin.d', mouth='smile', eye_y=-0.006)
    rx, ry, rz = BUILD['head']
    b.ell('head', 'hair', (rx + 0.006, ry + 0.004, 0.095), (0, 0.012, 1.672), HAIR, segs=10, rings=5)
    # tuft poking out of the cap's strap gap and over the ears
    b.add('head', T.capsule('tuft', (0, -0.06, 1.70), (0.02, -0.122, 1.665), 0.03, 0.018, *HAIR, segs=5, cap_rings=1))
    hm = (0, 0.004, 1.69)
    b.add('head', T.dome('cap', (rx + 0.018, ry + 0.016, 0.105), hm, cut=0.05, mat=CAP[0], color=CAP[1], segs=12, rings=6))
    b.add('head', T.rbox('cap_peak', (0.15, 0.12, 0.018), (0, ry + 0.07, 1.70), 0.008, *CAP, segs=1, rot=(8, 0, 0)))
    b.ell('head', 'cap_button', (0.016, 0.016, 0.012), (0, 0.004, 1.80), CAP, segs=6, rings=3)
    b.box('head', 'cap_strap', (0.05, 0.02, 0.02), (0, -ry - 0.008, 1.712), ('M_Base', 'ink'), rot=(-10, 0, 0))

    # ------------------------------------------------------------ arms: T-shirt sleeves
    b.sleeves_short(SHIRT)

    # ------------------------------------------------------------ legs: shorts, tube socks, high-tops
    b.legs_shorts(SHORTS, hem=0.60, sock=SOCK, sock_top=0.30)
    for sd, sx in (('L', 1), ('R', -1)):
        x = b.P(f'thigh_{sd}', 0.0)[0]
        r3 = BUILD['leg_r'][3]
        for i, z in enumerate((0.26, 0.29)):
            b.add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'sock_band_{sd}{i}', r3 + 0.005, 0.014, (x, 0, z), *SOCK_STRIPE, segs=7),
                                              bevel=0))
    b.sneakers(upper=SHOE, accent=STRIPE, chunky=1.06, high=True)

    # ------------------------------------------------------------ small school backpack
    by, bz = 0.17, 1.25
    b.rbox('chest', 'pack', (0.26, 0.13, 0.28), (0, by, bz), 0.05, BAG, segs=2)
    b.rbox('chest', 'pack_pocket', (0.18, 0.05, 0.12), (0, by + 0.07, bz - 0.06), 0.02, BAG2)
    b.cap('chest', 'pack_handle', (-0.04, by - 0.01, bz + 0.15), (0.04, by - 0.01, bz + 0.15), 0.012, 0.012, ('M_Base', 'ink'),
          segs=4)
    for sx in (1, -1):
        b.tube('chest', f'pack_strap_{sx}', [(sx * 0.09, 0.11, 1.40), (sx * 0.10, 0.02, 1.47), (sx * 0.11, -0.11, 1.40),
                                             (sx * 0.12, -0.12, 1.26), (sx * 0.13, 0.08, 1.13)], 0.013, BAG, segs=4)
    return b.finish()
