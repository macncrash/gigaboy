"""char_jogger — the early-morning runner, 1.80 m.

Long-legged and lean on the shared 17-bone rig. Reads at 30 m by the running
singlet (M_Cloth, paint A) over bare arms and legs, short split running shorts,
a sweatband round the head (M_Trim, paint B, matching wristband), a phone
armband, earbuds and bright running shoes with white soles. Short dark hair,
light stubble. Plays anim_npc `jog` (2.3 m/s) and `run` (3.8 m/s), x hips/0.95.
Materials: M_Cloth (singlet), M_Trim (sweatband + wristband), M_Skin, M_Base.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b1_body import Person, Shape, INK, WHITE, T, mesh, kv  # noqa: E402

KIND = 'skinned'

TOP = ('M_Cloth', 'cloth.teal')
BAND = ('M_Trim', 'cloth.white')
SKIN = ('M_Skin', 'skin.d')
SHORTS = ('M_Base', 'cloth.black')
HAIR = ('M_Base', 'hair.black')
SHOE = ('M_Base', 'hazard.orange')
SOLE = ('M_Base', 'cloth.white')
SOCK = ('M_Base', 'cloth.white')
TRIM = ('M_Base', 'cloth.white')

BUILD = dict(arm_r=(0.056, 0.05, 0.047, 0.042), leg_r=(0.088, 0.074, 0.064, 0.048), shoulder=(0.07, 0.075, 0.07),
             hand=(0.046, 0.084, 0.10), head=(0.102, 0.11, 0.122), neck=0.046)


def build(ctx):
    b = Person(Shape(height=1.80, leg=1.05, torso=0.98, girth=0.94, depth=0.9, hips=0.92, shoulders=1.04, limb=0.95,
                     head=0.98), SKIN, BUILD)

    # ------------------------------------------------------------ torso: singlet (bare shoulders) + split shorts
    b.rbox('hips', 'pelvis', (0.30, 0.21, 0.19), (0, 0.012, 0.93), 0.07, SHORTS)
    b.rbox('hips', 'waist', (0.305, 0.215, 0.035), (0, 0.012, 1.03), 0.014, TRIM)
    b.rbox('spine', 'belly', (0.29, 0.20, 0.25), (0, 0.0, 1.17), 0.075, TOP, segs=2)
    b.rbox('chest', 'chest', (0.33, 0.215, 0.24), (0, 0.0, 1.345), 0.08, TOP, segs=2)
    # bare shoulders/traps above the singlet's straps
    b.rbox('chest', 'traps', (0.30, 0.17, 0.10), (0, 0.0, 1.44), 0.045, SKIN)
    for sx in (1, -1):
        b.box('chest', f'strap_{sx}', (0.05, 0.215, 0.03), (sx * 0.085, 0.0, 1.485), TOP)
    b.rbox('chest', 'bib', (0.15, 0.02, 0.11), (0, -0.108, 1.30), 0.01, ('M_Base', 'cloth.white'))
    b.box('chest', 'bib_num', (0.09, 0.008, 0.035), (0, -0.12, 1.30), INK)
    b.neck(SKIN)

    # ------------------------------------------------------------ head: short hair, stubble, sweatband, earbuds
    hc = b.head(hair=None, brows='hair.black', mouth='flat')
    rx, ry, rz = BUILD['head']
    b.ell('head', 'hair', (rx + 0.008, ry + 0.004, 0.092), (0, 0.012, 1.685), HAIR, segs=10, rings=5)
    b.ell('head', 'stubble', (rx - 0.012, 0.07, 0.055), (0, -0.045, 1.585), ('M_Base', 'hair.brown'), segs=8, rings=4)
    b.lathe_z('head', 'sweatband', [(rx + 0.012, 1.672), (rx + 0.016, 1.69), (rx + 0.016, 1.712), (rx + 0.01, 1.728)], BAND,
              segs=12, loc=(0, 0.0, 0), scale=(1.0, (ry + 0.01) / (rx + 0.012), 1))
    for sx in (1, -1):
        b.ell('head', f'earbud_{sx}', (0.014, 0.016, 0.016), (sx * (rx + 0.012), -0.004, 1.628), WHITE, segs=5, rings=3)

    # ------------------------------------------------------------ bare arms; armband + wristband
    r0, r1, r2, r3 = BUILD['arm_r']
    for sd, sx in (('L', 1), ('R', -1)):
        sh = b.P(f'upper_arm_{sd}', 0.0)
        el = b.P(f'forearm_{sd}', 0.0)
        wr = b.P(f'hand_{sd}', 0.0)
        b.ell(f'shoulder_{sd}', f'delt_{sd}', BUILD['shoulder'], (sh[0] - sx * 0.01, 0.0, sh[2] - 0.01), SKIN, segs=8, rings=4)
        b.cap(f'upper_arm_{sd}', f'arm_up_{sd}', (sh[0], 0, sh[2] - 0.04), el, r0, r1, SKIN, segs=7)
        b.cap(f'forearm_{sd}', f'arm_lo_{sd}', el, (wr[0], 0, wr[2] + 0.01), r2, r3, SKIN, segs=7)
        b.hand(sd, SKIN)
    sh = b.P('upper_arm_L', 0.0)
    b.add('upper_arm_L', mesh.finalize(mesh.cyl('armband', r0 + 0.01, 0.07, (sh[0], 0, sh[2] - 0.15), *SHORTS, segs=8), bevel=0))
    b.box('upper_arm_L', 'armband_phone', (0.012, 0.06, 0.10), (sh[0] + r0 + 0.014, 0, sh[2] - 0.15), INK)
    wr = b.P('hand_R', 0.0)
    b.add('forearm_R', mesh.finalize(mesh.cyl('wristband', r3 + 0.008, 0.05, (wr[0], 0, wr[2] + 0.04), *BAND, segs=8), bevel=0))

    # ------------------------------------------------------------ legs: split shorts, bare legs, ankle socks, runners
    b.legs_shorts(SHORTS, hem=0.72, sock=SOCK, sock_top=0.17)
    for sd, sx in (('L', 1), ('R', -1)):
        x = b.P(f'thigh_{sd}', 0.0)[0]
        b.box(f'thigh_{sd}', f'split_{sd}', (0.022, 0.06, 0.06), (x + sx * (BUILD['leg_r'][0] + 0.012), 0, 0.76), TRIM,
              rot=(0, -sx * 4, 0))
    b.sneakers(upper=SHOE, sole=SOLE, accent=('M_Base', 'ink'), chunky=1.0)
    return b.finish()
