"""char_karen — the level-6 hazard: "I want to speak to your manager."

Reads at 30 m by silhouette: the stacked, spiky-backed asymmetric bob (blond
with darker lowlights) with sunglasses parked on top, a bright cardigan
(M_Cloth, paint A), cropped capris (M_Trim, paint B), a quilted cross-body
handbag on her right hip and a phone in a loud case in her LEFT hand — her
right hand is free to shake a fist. Her GLB carries one clip of its own,
`film_fist` (1.0 s loop: phone held up filming you + right fist shaking),
authored like the anim_npc library; everything else comes from anim_npc. Angry brows, a flat frown.

Shared rig, re-proportioned: 1.68 m, wider hips, narrow shoulders.
Materials: M_Cloth (cardigan), M_Trim (capris), M_Skin, M_Base.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'anim'))
from _b1_body import Person, Shape, INK, WHITE, T, mesh, kv  # noqa: E402

KIND = 'skinned'

TOP = ('M_Cloth', 'cloth.pink')
PANTS = ('M_Trim', 'cloth.white')
SKIN = ('M_Skin', 'skin.a')
HAIR = ('M_Base', 'hair.blond')
LOW = ('M_Base', 'hair.auburn')
BAG = ('M_Base', 'wood.natural')
SHOE = ('M_Base', 'door.navy')
CASE = ('M_Base', 'cloth.purple')
GOLD = ('M_Base', 'hazard.yellow')
TRIM = ('M_Base', 'cloth.white')

BUILD = dict(arm_r=(0.056, 0.048, 0.045, 0.04), leg_r=(0.092, 0.076, 0.064, 0.048), shoulder=(0.068, 0.074, 0.066),
             hand=(0.044, 0.078, 0.092), head=(0.104, 0.11, 0.12), neck=0.042)


def build(ctx):
    b = Person(Shape(height=1.68, girth=0.98, hips=1.10, depth=1.0, shoulders=0.86, limb=0.96, head=1.0, hand=0.95),
               SKIN, BUILD)
    add = b.add

    # ------------------------------------------------------------ torso: cardigan over a shell top
    b.rbox('hips', 'pelvis', (0.31, 0.22, 0.21), (0, 0.012, 0.93), 0.075, PANTS)
    b.rbox('hips', 'hem', (0.325, 0.235, 0.06), (0, 0.008, 1.03), 0.024, TOP)
    b.rbox('spine', 'belly', (0.30, 0.215, 0.25), (0, 0.004, 1.17), 0.08, TOP, segs=2)
    b.rbox('chest', 'chest', (0.33, 0.225, 0.27), (0, 0.0, 1.355), 0.09, TOP, segs=2)
    # cardigan opening: shell top strip + buttons down the front
    b.rbox('chest', 'shell', (0.075, 0.03, 0.17), (0, -0.104, 1.38), 0.012, TRIM)
    b.rbox('spine', 'shell_lo', (0.07, 0.03, 0.2), (0, -0.098, 1.17), 0.012, TRIM)
    for i, z in enumerate((1.30, 1.21, 1.12)):
        b.ell('spine' if z < 1.25 else 'chest', f'button_{i}', (0.011, 0.008, 0.011), (0.05, -0.112, z), GOLD, segs=5, rings=2)
    b.cap('chest', 'collar', (-0.085, -0.02, 1.47), (0.085, -0.02, 1.47), 0.03, 0.03, TOP, segs=6)
    b.neck(SKIN)
    # necklace
    b.tube('chest', 'necklace', [(0.06, -0.06, 1.48), (0.03, -0.105, 1.44), (-0.03, -0.105, 1.44), (-0.06, -0.06, 1.48)],
           0.007, GOLD, segs=4)

    # ------------------------------------------------------------ head + the haircut
    hc = b.head(hair=None, brows='angry:hair.auburn', cheeks=None, mouth='frown')
    rx, ry, rz = BUILD['head']
    # cap of hair over the crown, volume at the back
    b.ell('head', 'hair_crown', (rx + 0.016, ry + 0.012, 0.098), (0, 0.006, 1.695), HAIR, segs=12, rings=6)
    b.ell('head', 'hair_back', (rx + 0.004, 0.085, 0.085), (0, 0.06, 1.665), HAIR, segs=10, rings=6)
    # the stacked spiky back: short tufts pointing back-up
    for i, (x, z, ang) in enumerate(((0.03, 1.74, 30), (-0.03, 1.735, 30), (0.06, 1.70, 12), (-0.06, 1.70, 12),
                                     (0.0, 1.69, 8))):
        b.add('head', T.capsule(f'spike_{i}', (x * 0.8, 0.06, z - 0.02), (x * 1.15, 0.165, z + 0.05 * (ang / 35.0)),
                                0.032, 0.012, *HAIR, segs=6, cap_rings=1))
    # long angled front panels to the chin (the asymmetric bob: left longer)
    for sx, low in ((1, 1.545), (-1, 1.575)):
        b.add('head', T.capsule(f'bob_{sx}', (sx * 0.095, 0.02, 1.70), (sx * 0.10, -0.06, low), 0.04, 0.03, *HAIR, segs=7,
                                cap_rings=1, scale_x=0.7))
    # side-swept bangs
    b.add('head', T.capsule('bangs', (0.075, -0.085, 1.735), (-0.07, -0.098, 1.70), 0.03, 0.022, *HAIR, segs=7, cap_rings=1))
    # lowlights
    for sx in (1, -1):
        b.add('head', T.capsule(f'lowlight_{sx}', (sx * 0.04, -0.07, 1.775), (sx * 0.06, 0.08, 1.77), 0.016, 0.014, *LOW,
                                segs=5, cap_rings=1))
    # sunglasses parked on top of the head
    b.box('head', 'shades_l', (0.062, 0.018, 0.038), (0.04, -0.072, 1.795), INK, rot=(-50, 0, 0))
    b.box('head', 'shades_r', (0.062, 0.018, 0.038), (-0.04, -0.072, 1.795), INK, rot=(-50, 0, 0))
    b.tube('head', 'shades_arm', [(0.10, -0.03, 1.765), (0.075, -0.07, 1.79), (-0.075, -0.07, 1.79), (-0.10, -0.03, 1.765)],
           0.006, INK, segs=4)
    for sx in (1, -1):
        b.ell('head', f'earring_{sx}', (0.012, 0.012, 0.014), (sx * 0.106, 0.0, 1.585), GOLD, segs=5, rings=2)

    # ------------------------------------------------------------ arms (long cardigan sleeves) + phone in the LEFT hand
    b.arms(TOP, TOP, cuff=TOP)
    wr = b.P('hand_L', 0.0)
    b.rbox('hand_L', 'phone', (0.02, 0.085, 0.16), (wr[0] + 0.03, -0.02, wr[2] - 0.075), 0.012, CASE)
    b.box('hand_L', 'phone_screen', (0.004, 0.07, 0.135), (wr[0] + 0.041, -0.02, wr[2] - 0.075), INK)
    # watch on the right wrist
    wr = b.P('hand_R', 0.0)
    add('forearm_R', mesh.finalize(mesh.cyl('watch', 0.046, 0.022, (wr[0], 0, wr[2] + 0.05), 'M_Base', 'hazard.yellow', segs=8),
                                   bevel=0))

    # ------------------------------------------------------------ capris + flats
    r0, r1, r2, r3 = BUILD['leg_r']
    for sd, sx in (('L', 1), ('R', -1)):
        hp = b.P(f'thigh_{sd}', 0.0)
        kn = b.P(f'shin_{sd}', 0.0)
        x = hp[0]
        b.cap(f'thigh_{sd}', f'thigh_{sd}', (x, 0.0, hp[2] - 0.02), kn, r0, r1, PANTS, cap_rings=2)
        b.cap(f'shin_{sd}', f'capri_{sd}', kn, (x, 0, 0.33), r2 + 0.004, r2, PANTS)
        b.add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'capri_hem_{sd}', r2 + 0.006, 0.03, (x, 0, 0.335), *PANTS, segs=8), bevel=0))
        b.cap(f'shin_{sd}', f'calf_{sd}', (x, 0, 0.34), (x, 0, 0.12), r2 - 0.012, r3 - 0.008, SKIN, segs=7)
    b.flats(SHOE)

    # ------------------------------------------------------------ cross-body quilted handbag (right hip), strap over the left shoulder
    b.rbox('hips', 'bag', (0.07, 0.22, 0.17), (-0.205, 0.07, 0.93), 0.03, BAG)
    b.rbox('hips', 'bag_flap', (0.078, 0.225, 0.07), (-0.207, 0.07, 0.99), 0.02, BAG)
    b.ell('hips', 'bag_clasp', (0.01, 0.018, 0.014), (-0.247, 0.07, 0.97), GOLD, segs=5, rings=2)
    b.tube('chest', 'bag_strap', [(0.12, -0.10, 1.47), (0.06, -0.12, 1.38), (-0.08, -0.12, 1.20), (-0.17, -0.06, 1.06)],
           0.01, BAG, segs=4)
    b.tube('chest', 'bag_strap_b', [(0.12, 0.08, 1.47), (0.02, 0.125, 1.35), (-0.13, 0.12, 1.15), (-0.19, 0.07, 1.06)],
           0.01, BAG, segs=4)
    arm, body = b.finish()
    # her own clip (bound like the anim_npc library, authored on the design rig)
    import _b1_npc_anim as NA
    NA.author(arm, report=lambda m: None, names=['film_fist'], sk=NA.design_skel())
    return arm, body
