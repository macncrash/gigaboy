"""char_ped_c — everyday resident: the teenager with the skateboard, 1.72 m.

Lanky and narrow on the shared 17-bone rig (long legs, thin limbs, big feet).
Reads at 30 m by the oversized hoodie (M_Cloth, paint A) with the hood down,
a slouchy beanie (M_Trim, paint B), baggy jeans over chunky skate shoes,
headphones round the neck and a skateboard carried upright in the RIGHT hand
(deck, trucks and wheels). Paintable A/B/skin.
Materials: M_Cloth (hoodie), M_Trim (beanie), M_Skin, M_Base.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b1_body import Person, Shape, INK, WHITE, T, mesh, kv  # noqa: E402

KIND = 'skinned'

HOODIE = ('M_Cloth', 'cloth.purple')
BEANIE = ('M_Trim', 'hazard.orange')
SKIN = ('M_Skin', 'skin.f')
JEANS = ('M_Base', 'cloth.denim')
HAIR = ('M_Base', 'hair.brown')
SHOE = ('M_Base', 'cloth.black')
SOLE = ('M_Base', 'cloth.white')
DECK = ('M_Base', 'cloth.red')
GRIP = ('M_Base', 'ink')
METAL = ('M_Base', 'metal.aluminium')
WHEEL = ('M_Base', 'flower.white')
PHONES = ('M_Base', 'ink')

BUILD = dict(arm_r=(0.064, 0.058, 0.054, 0.05), leg_r=(0.092, 0.084, 0.076, 0.07), shoulder=(0.075, 0.08, 0.072),
             hand=(0.044, 0.08, 0.096), head=(0.1, 0.108, 0.118), neck=0.04)


def build(ctx):
    b = Person(Shape(height=1.72, leg=1.06, torso=0.96, girth=0.88, depth=0.92, hips=0.9, shoulders=0.92, limb=0.86,
                     head=0.97, top=1.80), SKIN, BUILD)

    # ------------------------------------------------------------ torso: oversized hoodie, hood down
    b.rbox('hips', 'pelvis', (0.30, 0.22, 0.20), (0, 0.012, 0.93), 0.07, JEANS)
    b.rbox('hips', 'hem', (0.35, 0.25, 0.08), (0, 0.006, 1.00), 0.03, HOODIE)
    b.rbox('spine', 'belly', (0.34, 0.235, 0.25), (0, 0.0, 1.16), 0.09, HOODIE, segs=2)
    b.rbox('spine', 'pocket', (0.22, 0.035, 0.10), (0, -0.115, 1.11), 0.018, HOODIE)
    b.rbox('chest', 'chest', (0.36, 0.24, 0.27), (0, 0.0, 1.355), 0.095, HOODIE, segs=2)
    b.cap('chest', 'hood', (-0.11, 0.075, 1.47), (0.11, 0.075, 1.47), 0.06, 0.06, HOODIE, segs=7)
    b.ell('chest', 'hood_back', (0.12, 0.06, 0.08), (0, 0.12, 1.42), HOODIE, segs=8, rings=4)
    for sx in (1, -1):
        b.tube('chest', f'string_{sx}', [(sx * 0.03, -0.115, 1.45), (sx * 0.036, -0.13, 1.33)], 0.007, WHITE, segs=4)
    b.neck(SKIN)
    # headphones resting round the neck
    b.lathe_z('chest', 'phones_band', [(0.085, 1.47), (0.09, 1.485), (0.085, 1.50)], PHONES, segs=10, loc=(0, 0.01, 0))
    for sx in (1, -1):
        b.ell('chest', f'phones_cup_{sx}', (0.03, 0.045, 0.045), (sx * 0.09, -0.04, 1.47), PHONES, segs=7, rings=4)

    # ------------------------------------------------------------ head: slouchy beanie, hair, bored face
    hc = b.head(hair=None, brows='hair.brown', mouth='flat', eye_y=-0.004)
    rx, ry, rz = BUILD['head']
    b.ell('head', 'hair', (rx + 0.008, ry + 0.006, 0.09), (0, 0.016, 1.66), HAIR, segs=10, rings=5)
    b.add('head', T.capsule('fringe', (0.07, -0.09, 1.70), (-0.06, -0.106, 1.675), 0.026, 0.02, *HAIR, segs=6, cap_rings=1))
    hm = (0, 0.02, 1.70)
    b.add('head', T.dome('beanie', (rx + 0.02, ry + 0.02, 0.13), hm, cut=-0.05, mat=BEANIE[0], color=BEANIE[1], segs=12,
                         rings=6, rot=(-14, 0, 0)))
    b.lathe_z('head', 'beanie_cuff', [(rx + 0.022, 1.676), (rx + 0.03, 1.69), (rx + 0.03, 1.73), (rx + 0.02, 1.742)], BEANIE,
              segs=12, loc=(0, 0.006, 0), scale=(1, (ry + 0.02) / (rx + 0.022), 1))
    b.ell('head', 'beanie_slouch', (0.07, 0.07, 0.06), (0, 0.10, 1.80), BEANIE, segs=8, rings=4)

    # ------------------------------------------------------------ arms: long baggy sleeves
    b.arms(HOODIE, HOODIE, cuff=HOODIE, cuff_h=0.05)

    # ------------------------------------------------------------ skateboard upright in the right hand
    wr = b.P('hand_R', 0.0)
    dx = wr[0] - 0.075
    dz = wr[2] - 0.08
    b.rbox('hand_R', 'deck', (0.02, 0.21, 0.80), (dx, -0.02, dz - 0.18), 0.02, DECK)
    b.box('hand_R', 'grip', (0.006, 0.19, 0.74), (dx + 0.012, -0.02, dz - 0.18), GRIP)
    for i, zz in enumerate((dz + 0.10, dz - 0.46)):
        b.box('hand_R', f'truck_{i}', (0.04, 0.15, 0.04), (dx - 0.03, -0.02, zz), METAL)
        for sy in (1, -1):
            b.add('hand_R', mesh.finalize(mesh.cyl(f'wheel_{i}{sy}', 0.028, 0.032, (dx - 0.05, -0.02 + sy * 0.085, zz), *WHEEL,
                                                   segs=7, rot=(90, 0, 0)), bevel=0))

    # ------------------------------------------------------------ legs: baggy jeans over chunky skate shoes
    b.legs(JEANS, cuff=False, hem=0.15, baggy=0.012)
    b.sneakers(upper=SHOE, sole=SOLE, accent=SOLE, chunky=1.12)
    return b.finish()
