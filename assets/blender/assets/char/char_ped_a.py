"""char_ped_a — everyday resident: the older man next door, 1.70 m.

Stocky with a round belly and a slightly forward head on the shared 17-bone
rig. Reads at 30 m by the flat cap, the belly under a knitted cardigan
(M_Cloth, paint A) over a collared shirt, pressed slacks (M_Trim, paint B),
brown loafers; up close: grey hair at the sides, glasses and a grey moustache.
Paintable A/B/skin, so the same model is many neighbours; doubles as the
customer who opens the door (anim_npc `catch`).
Materials: M_Cloth (cardigan), M_Trim (slacks), M_Skin, M_Base.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b1_body import Person, Shape, INK, WHITE, T, mesh, kv  # noqa: E402

KIND = 'skinned'

CARDI = ('M_Cloth', 'trim.forest')
PANTS = ('M_Trim', 'trim.navy')
SKIN = ('M_Skin', 'skin.b')
SHIRT = ('M_Base', 'trim.cream')
GREY = ('M_Base', 'hair.grey')
CAP = ('M_Base', 'roof.brown')
CAP2 = ('M_Base', 'wood.deck')
SHOE = ('M_Base', 'roof.brown')
BTN = ('M_Base', 'wood.natural')

BUILD = dict(arm_r=(0.066, 0.058, 0.054, 0.048), leg_r=(0.098, 0.084, 0.07, 0.054), shoulder=(0.08, 0.085, 0.075),
             hand=(0.05, 0.088, 0.1), head=(0.108, 0.112, 0.12), neck=0.05)


def build(ctx):
    b = Person(Shape(height=1.70, leg=0.94, torso=1.02, girth=1.14, depth=1.22, hips=1.1, shoulders=0.98, limb=1.04,
                     head=1.02, top=1.80), SKIN, BUILD)

    # ------------------------------------------------------------ torso: belly under the cardigan
    b.rbox('hips', 'pelvis', (0.31, 0.22, 0.21), (0, 0.012, 0.93), 0.075, PANTS)
    b.rbox('hips', 'belt', (0.315, 0.225, 0.03), (0, 0.012, 1.02), 0.012, ('M_Base', 'roof.brown'))
    b.ell('spine', 'belly', (0.165, 0.15, 0.15), (0, -0.025, 1.15), CARDI, segs=12, rings=7)
    b.rbox('chest', 'chest', (0.34, 0.23, 0.27), (0, 0.0, 1.355), 0.095, CARDI, segs=2)
    b.rbox('chest', 'shirt', (0.09, 0.03, 0.15), (0, -0.105, 1.40), 0.012, SHIRT)
    for sx in (1, -1):
        b.box('chest', f'collar_{sx}', (0.06, 0.03, 0.04), (sx * 0.035, -0.095, 1.47), SHIRT, rot=(0, sx * 25, 0))
    for i, z in enumerate((1.33, 1.24, 1.15)):
        b.ell('chest' if z > 1.28 else 'spine', f'button_{i}', (0.012, 0.008, 0.012), (0.032, -0.168 if z < 1.2 else -0.118, z),
              BTN, segs=5, rings=2)
    b.cap('spine', 'hem', (-0.15, 0.0, 1.05), (0.15, 0.0, 1.05), 0.05, 0.05, CARDI, segs=7, scale_x=1.0)
    b.neck(SKIN)

    # ------------------------------------------------------------ head: flat cap, glasses, moustache, grey sides
    hc = b.head(hair=None, brows='hair.grey', mouth=None)
    rx, ry, rz = BUILD['head']
    fy = hc[1] - ry
    b.ell('head', 'hair', (rx + 0.006, ry - 0.01, 0.075), (0, 0.022, 1.64), GREY, segs=10, rings=5)
    b.add('head', T.capsule('tache', (-0.032, fy + 0.01, 1.598), (0.032, fy + 0.01, 1.598), 0.014, 0.014, *GREY, segs=5,
                            cap_rings=1))
    # glasses: two lens frames + bridge
    for sx in (1, -1):
        b.add('head', T.rbox(f'lens_{sx}', (0.046, 0.012, 0.034), (sx * 0.043, fy + 0.002, 1.65), 0.008, *INK, segs=1))
        b.box('head', f'glass_arm_{sx}', (0.006, 0.09, 0.006), (sx * (rx - 0.004), fy + 0.05, 1.655), INK)
    b.box('head', 'glass_bridge', (0.03, 0.008, 0.006), (0, fy + 0.0, 1.656), INK)
    # flat cap: dome + forward bill
    hm = (0, 0.01, 1.695)
    b.add('head', T.dome('cap', (rx + 0.02, ry + 0.022, 0.085), hm, cut=0.0, mat=CAP[0], color=CAP[1], segs=12, rings=5,
                         rot=(10, 0, 0)))
    b.add('head', T.rbox('cap_bill', (0.19, 0.09, 0.022), (0, -ry - 0.02, 1.71), 0.01, *CAP, segs=1, rot=(-12, 0, 0)))
    b.lathe_z('head', 'cap_band', [(rx + 0.017, 1.685), (rx + 0.02, 1.70), (rx + 0.018, 1.71)], CAP2, segs=12,
              scale=(1, (ry + 0.02) / (rx + 0.017), 1))

    # ------------------------------------------------------------ arms: cardigan sleeves, shirt cuff; watch
    b.arms(CARDI, CARDI, cuff=SHIRT)
    wr = b.P('hand_L', 0.0)
    b.add('forearm_L', mesh.finalize(mesh.cyl('watch', 0.05, 0.02, (wr[0], 0, wr[2] + 0.06), 'M_Base', 'metal.chrome', segs=7),
                                     bevel=0))

    # ------------------------------------------------------------ legs: slacks with a crease, loafers
    b.legs(PANTS, cuff=False, hem=0.15, baggy=0.006)
    b.flats(SHOE)
    return b.finish()
