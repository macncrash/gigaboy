"""char_rider_zoomer — The Zoomer, the electric-unicycle courier.

Lanky and slim (thin limbs, narrow torso) on the shared rig. Reads from behind
at 30 m by a big round matte-black full-face helmet with a white racing stripe
and a little rear spoiler, a tall slim white roll-top backpack, a cyan hoodie
(M_Cloth, the recolourable garment) and black joggers with white side stripes
down to white high-tops. The glossy visor is down: no face, all speed.

Materials: M_Cloth (hoodie), M_Skin (neck, hands), M_Base, M_Glass (visor).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import rig, mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _toy as T  # noqa: E402
from _a1_courier import Courier, SLIM, patch, INK, WHITE  # noqa: E402

KIND = 'skinned'

HOODIE = ('M_Cloth', 'paint.player_cyan')
SKIN = ('M_Skin', 'skin.e')
JOG = ('M_Base', 'cloth.black')
SHELL = ('M_Base', 'ink')
VISOR = ('M_Glass', 'glass.day')
PACK = ('M_Base', 'cloth.white')
CYAN = ('M_Base', 'paint.player_cyan')


def build(ctx, arm=None):
    arm = arm or rig.humanoid(1.75)
    c = Courier(arm, SKIN, SLIM)

    # ------------------------------------------------------------ torso: hoodie over joggers
    c.add('hips', T.rbox('pelvis', (0.30, 0.215, 0.20), (0, 0.01, 0.925), 0.07, *JOG))
    c.add('hips', T.rbox('hem', (0.315, 0.225, 0.055), (0, 0.01, 1.03), 0.022, *HOODIE, segs=1))
    c.add('spine', T.rbox('belly', (0.305, 0.205, 0.25), (0, 0.0, 1.17), 0.075, *HOODIE))
    c.add('spine', T.rbox('pocket', (0.20, 0.035, 0.09), (0, -0.098, 1.13), 0.018, *HOODIE, segs=1))
    c.add('chest', T.rbox('chest', (0.345, 0.22, 0.27), (0, 0.0, 1.36), 0.085, *HOODIE))
    # hood down, bunched behind the neck
    c.add('chest', T.capsule('hood', (-0.10, 0.085, 1.475), (0.10, 0.085, 1.475), 0.058, 0.058, *HOODIE, segs=8))
    c.add('chest', T.ellipsoid('hood_back', (0.11, 0.05, 0.07), (0, 0.11, 1.43), *HOODIE, segs=8, rings=5))
    for sx in (1, -1):
        c.add('chest', kv.tube(f'string_{sx}', [(sx * 0.03, -0.11, 1.45), (sx * 0.036, -0.125, 1.34)], 0.007, *WHITE, segs=4, bevel=0))
    c.neck(SKIN)

    # ------------------------------------------------------------ head: full-face helmet, visor down
    c.head(hair=None, brows=None, cheeks=None, smile=False, ears=False)
    hm = (0, 0.006, 1.662)
    R = (0.146, 0.16, 0.154)
    c.add('head', T.dome('helmet', R, hm, cut=-0.80, mat=SHELL[0], color=SHELL[1], segs=14, rings=9, rot=(-4, 0, 0), rim=0.03))
    c.add('head', patch('visor', (R[0] + 0.004, R[1] + 0.006, R[2] + 0.004), hm, (-64, 64), (-24, 22), 0.02, *VISOR,
                        segs=(9, 3), rot=(-4, 0, 0)))
    # visor pivots + white racing stripe front-to-back over the crown
    for sx in (1, -1):
        c.add('head', T.ellipsoid(f'visor_pivot_{sx}', (0.012, 0.022, 0.022), (sx * (R[0] + 0.004), hm[1] - 0.03, hm[2] + 0.005),
                                  *WHITE, segs=6, rings=4))
    c.add('head', patch('stripe', (R[0] + 0.003, R[1] + 0.003, R[2] + 0.003), hm, (-9, 9), (24, 90), 0.01, *WHITE,
                        segs=(2, 5), rot=(-4, 0, 0), inner=False))
    c.add('head', patch('stripe_back', (R[0] + 0.003, R[1] + 0.003, R[2] + 0.003), hm, (171, 189), (-30, 90), 0.01, *WHITE,
                        segs=(2, 7), rot=(-4, 0, 0), inner=False))
    # chin vent + rear spoiler (silhouette from behind)
    c.add('head', T.rbox('chin_vent', (0.07, 0.03, 0.03), (0, hm[1] - R[1] + 0.008, 1.565), 0.01, *INK, segs=1, rot=(-25, 0, 0)))
    c.add('head', T.rbox('spoiler', (0.16, 0.05, 0.026), (0, hm[1] + R[1] - 0.004, hm[2] + 0.07), 0.012, *SHELL, segs=1,
                         rot=(-30, 0, 0)))

    # ------------------------------------------------------------ slim roll-top backpack (rigid to chest)
    by, bz = 0.168, 1.27
    bw, bd, bh = 0.29, 0.15, 0.44
    c.add('chest', T.rbox('pack', (bw, bd, bh), (0, by, bz), 0.05, *PACK))
    c.add('chest', T.capsule('rolltop', (-bw / 2 + 0.01, by, bz + bh / 2 + 0.01), (bw / 2 - 0.01, by, bz + bh / 2 + 0.01),
                             0.035, 0.035, *INK, segs=8, cap_rings=1))
    for sx in (1, -1):
        c.add('chest', mesh.finalize(mesh.box(f'pack_strap_{sx}', (0.028, 0.012, 0.30), (sx * 0.075, by + bd / 2 + 0.002, bz + 0.07),
                                              *INK), bevel=0))
        c.add('chest', mesh.finalize(mesh.box(f'pack_buckle_{sx}', (0.04, 0.016, 0.03), (sx * 0.075, by + bd / 2 + 0.006, bz - 0.06),
                                              'M_Base', 'metal.aluminium'), bevel=0))
    c.add('chest', T.rbox('pack_stripe', (0.20, 0.012, 0.035), (0, by + bd / 2 + 0.003, bz - 0.15), 0.008, *CYAN, segs=1))
    c.add('chest', T.rbox('pack_pocket', (0.20, 0.03, 0.12), (0, by + bd / 2 + 0.008, bz - 0.12), 0.02, *PACK, segs=1))
    for sx in (1, -1):
        c.add('chest', kv.tube(f'strap_bag_{sx}', [(sx * 0.105, 0.12, 1.47), (sx * 0.11, 0.05, 1.52), (sx * 0.11, -0.08, 1.485),
                                                  (sx * 0.115, -0.122, 1.39), (sx * 0.12, -0.118, 1.25), (sx * 0.14, 0.0, 1.17)],
                               0.015, *INK, segs=4, radius2=0.012, fillet=0.04, fillet_steps=1, bevel=0))
    c.add('chest', kv.tube('sternum', [(0.11, -0.124, 1.36), (-0.11, -0.124, 1.36)], 0.01, *INK, segs=4, bevel=0))

    # ------------------------------------------------------------ limbs
    c.arms(HOODIE, HOODIE)
    c.legs(JOG, stripe=WHITE)
    c.shoes(upper=WHITE, sole=SHELL, accent=CYAN, high=True)
    body = c.finish()
    return arm, body
