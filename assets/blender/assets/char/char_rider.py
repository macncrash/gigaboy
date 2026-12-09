"""char_rider — the GIGaBOY courier (golden-sample character).

Toy action-figure construction on the shared rig (rig.humanoid(1.75)):
every piece is 100% weighted to one bone, and every joint has a rounded cap
that belongs to the PARENT bone (shoulder ball on shoulder_*, elbow end of
the upper-arm capsule, knee end of the thigh, ...), so limbs never open a gap
when they bend.

Colour blocking: hoodie = M_Cloth (paint A, the one recolourable garment);
delivery backpack teal with the orange GIG logo panel (the hero element the
chase camera sees all game); white helmet with an orange crest, dark vents
and a red blinkie; denim shorts, white socks + sneakers; M_Skin for skin.
Materials: M_Cloth, M_Skin, M_Base, M_Emit.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import rig, mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _toy as T  # noqa: E402

KIND = 'skinned'

HOODIE = ('M_Cloth', 'paint.gig_orange')
SKIN = ('M_Skin', 'skin.c')
SHORTS = ('M_Base', 'cloth.denim')
BAG = ('M_Base', 'cloth.teal')
INK = ('M_Base', 'ink')
WHITE = ('M_Base', 'cloth.white')
LOGO = ('M_Base', 'paint.gig_orange')
HAIR = ('M_Base', 'hair.brown')
SOLE = ('M_Base', 'rubber')


def build(ctx, arm=None):
    arm = arm or rig.humanoid(1.75)
    P = lambda b, t=0.5: tuple(rig.bone_pos(arm, b, t))
    parts = {}

    def add(bone, *objs):
        parts.setdefault(bone, []).extend(objs)

    # ------------------------------------------------------------ torso
    # shorts / pelvis
    add('hips', T.rbox('shorts', (0.33, 0.23, 0.20), (0, 0.01, 0.925), 0.07, *SHORTS))
    add('hips', T.rbox('waistband', (0.335, 0.235, 0.04), (0, 0.01, 1.03), 0.018, *HOODIE, segs=1))
    # hoodie: belly + chest, with a kangaroo pocket and drawstrings
    add('spine', T.rbox('belly', (0.335, 0.225, 0.24), (0, 0.0, 1.17), 0.08, *HOODIE))
    add('spine', T.rbox('pocket', (0.22, 0.04, 0.10), (0, -0.108, 1.13), 0.02, *HOODIE, segs=1))
    add('chest', T.rbox('chest', (0.385, 0.245, 0.27), (0, 0.0, 1.36), 0.09, *HOODIE))
    add('chest', T.capsule('hood', (-0.11, 0.075, 1.48), (0.11, 0.075, 1.48), 0.055, 0.055, *HOODIE, segs=8))
    add('chest', T.capsule('collar_L', (0.11, 0.075, 1.48), (0.06, -0.075, 1.47), 0.04, 0.032, *HOODIE, segs=6))
    add('chest', T.capsule('collar_R', (-0.11, 0.075, 1.48), (-0.06, -0.075, 1.47), 0.04, 0.032, *HOODIE, segs=6))
    for sx in (1, -1):
        add('chest', kv.tube(f'string_{sx}', [(sx * 0.035, -0.115, 1.45), (sx * 0.04, -0.13, 1.33)], 0.007, *WHITE, segs=4, bevel=0))
    add('neck', T.capsule('neck', (0, 0.005, 1.45), (0, 0.0, 1.56), 0.048, 0.046, *SKIN, segs=8, cap_rings=1))

    # ------------------------------------------------------------ head
    hc = (0, -0.008, 1.645)
    add('head', T.ellipsoid('head', (0.108, 0.114, 0.124), hc, *SKIN, segs=12, rings=9))
    for sx in (1, -1):
        add('head', T.ellipsoid(f'ear_{sx}', (0.022, 0.032, 0.04), (sx * 0.104, 0.004, 1.632), *SKIN, segs=6, rings=4))
        add('head', T.ellipsoid(f'earbud_{sx}', (0.014, 0.016, 0.016), (sx * 0.122, -0.004, 1.628), *WHITE, segs=5, rings=3))
        add('head', T.ellipsoid(f'eye_{sx}', (0.017, 0.012, 0.024), (sx * 0.042, -0.108, 1.648), *INK, segs=6, rings=4))
        add('head', T.ellipsoid(f'glint_{sx}', (0.006, 0.006, 0.007), (sx * 0.046, -0.117, 1.657), *WHITE, segs=4, rings=3))
        add('head', kv.tube(f'brow_{sx}', [(sx * 0.024, -0.108, 1.688), (sx * 0.064, -0.100, 1.694)], 0.0075, *HAIR,
                            segs=4, bevel=0))
        add('head', T.ellipsoid(f'cheek_{sx}', (0.022, 0.01, 0.016), (sx * 0.068, -0.094, 1.605), 'M_Base', 'skin.d',
                                segs=6, rings=4))
    add('head', T.ellipsoid('nose', (0.02, 0.022, 0.024), (0, -0.118, 1.622), *SKIN, segs=6, rings=4))
    add('head', kv.tube('smile', [(-0.03, -0.107, 1.592), (-0.012, -0.113, 1.582), (0.012, -0.113, 1.582), (0.03, -0.107, 1.592)],
                        0.0055, *INK, segs=4, bevel=0))
    # hair peeking out under the helmet (nape + sideburns)
    add('head', T.ellipsoid('hair', (0.112, 0.112, 0.10), (0, 0.016, 1.665), *HAIR, segs=10, rings=6))
    # helmet: white shell, orange crest, dark vents, visor, red blinkie, strap
    hm = (0, 0.002, 1.668)
    add('head', T.dome('helmet', (0.132, 0.148, 0.135), hm, cut=-0.02, mat='M_Base', color='cloth.white', segs=16,
                       rings=8, rot=(-6, 0, 0), rim=0.03))
    add('head', T.dome('crest', (0.032, 0.157, 0.149), hm, cut=0.35, mat='M_Base', color='paint.gig_orange', segs=8,
                       rings=10, rot=(-6, 0, 0)))
    for sx in (1, -1):
        add('head', T.dome(f'vent_{sx}', (0.018, 0.12, 0.135), (sx * 0.064, hm[1], hm[2]), cut=0.45, mat='M_Base',
                           color='ink', segs=6, rings=8, rot=(-6, 0, 0)))
        add('head', kv.tube(f'strap_{sx}', [(sx * 0.116, -0.03, 1.66), (sx * 0.09, -0.055, 1.55)], 0.007, *INK, segs=4, bevel=0))
    add('head', T.rbox('visor', (0.20, 0.07, 0.022), (0, -0.142, 1.705), 0.01, *INK, segs=1, rot=(14, 0, 0)))
    add('head', T.rbox('blinkie', (0.05, 0.02, 0.026), (0, 0.15, 1.69), 0.008, 'M_Emit', 'emit.taillight', segs=1,
                       rot=(-20, 0, 0)))

    # ------------------------------------------------------------ backpack (rigid to chest)
    by, bz = 0.258, 1.265          # bag centre
    bw, bd, bh = 0.42, 0.28, 0.42
    add('chest', T.rbox('bag', (bw, bd, bh), (0, by, bz), 0.05, *BAG))
    add('chest', T.rbox('bag_lid', (bw + 0.02, bd + 0.02, 0.06), (0, by, bz + bh / 2 - 0.01), 0.025, *BAG, segs=1))
    add('chest', T.rbox('bag_piping', (bw + 0.012, bd + 0.012, 0.018), (0, by, bz + bh / 2 - 0.045), 0.008, *WHITE, segs=1))
    add('chest', T.rbox('bag_reflect', (bw + 0.008, bd + 0.008, 0.035), (0, by, bz - bh / 2 + 0.07), 0.012, 'M_Base',
                        'trim.white', segs=1))
    add('chest', kv.tube('bag_handle', [(-0.07, by, bz + bh / 2 + 0.02), (-0.05, by, bz + bh / 2 + 0.065),
                                        (0.05, by, bz + bh / 2 + 0.065), (0.07, by, bz + bh / 2 + 0.02)],
                         0.013, *INK, segs=6, side=(0, 1, 0), fillet=0.02, fillet_steps=1, bevel=0))
    # logo panel facing the camera (+Y) with a white roundel and an ink "G"
    ly = by + bd / 2
    add('chest', T.rbox('logo_panel', (0.30, 0.03, 0.26), (0, ly, bz + 0.01), 0.03, *LOGO, segs=1))
    add('chest', mesh.finalize(mesh.cyl('logo_disc', 0.085, 0.02, (0, ly + 0.012, bz + 0.015), 'M_Base', 'cloth.white',
                                        segs=14, rot=(90, 0, 0)), bevel=0))
    import math
    garc = []
    for k in range(9):
        a = math.radians(40 + k * 34)          # 40..312 deg, open on the right
        garc.append((0.05 * math.cos(a), ly + 0.024, bz + 0.015 + 0.05 * math.sin(a)))
    garc = [(-x, y, z) for x, y, z in garc]    # seen from behind (+Y), mirror so it reads as "G"
    add('chest', kv.tube('logo_g', garc, 0.011, *INK, segs=4, side=(0, 1, 0), bevel=0))
    add('chest', mesh.finalize(mesh.box('logo_g_bar', (0.045, 0.012, 0.02), (-0.028, ly + 0.024, bz + 0.012), *INK), bevel=0))
    # shoulder straps over the hoodie
    for sx in (1, -1):
        add('chest', kv.tube(f'strap_bag_{sx}', [(sx * 0.115, 0.13, 1.47), (sx * 0.12, 0.05, 1.525), (sx * 0.12, -0.08, 1.49),
                                                (sx * 0.125, -0.13, 1.39), (sx * 0.13, -0.125, 1.25), (sx * 0.15, 0.0, 1.17)],
                             0.016, *INK, segs=4, radius2=0.03 * 0.5, fillet=0.04, fillet_steps=1, bevel=0))
        add('chest', mesh.finalize(mesh.box(f'strap_buckle_{sx}', (0.042, 0.022, 0.035), (sx * 0.127, -0.14, 1.33), 'M_Base',
                                            'metal.aluminium'), bevel=0))

    # ------------------------------------------------------------ arms
    for sd, sx in (('L', 1), ('R', -1)):
        sh = P(f'upper_arm_{sd}', 0.0)
        el = P(f'forearm_{sd}', 0.0)
        wr = P(f'hand_{sd}', 0.0)
        add(f'shoulder_{sd}', T.ellipsoid(f'shoulder_cap_{sd}', (0.085, 0.09, 0.08), (sh[0] - sx * 0.01, 0.0, sh[2] - 0.01),
                                          *HOODIE, segs=8, rings=6))
        add(f'upper_arm_{sd}', T.capsule(f'sleeve_up_{sd}', (sh[0], 0, sh[2] - 0.04), el, 0.068, 0.058, *HOODIE, segs=8))
        add(f'forearm_{sd}', T.capsule(f'sleeve_lo_{sd}', el, (wr[0], 0, wr[2] + 0.05), 0.056, 0.05, *HOODIE, segs=8))
        add(f'forearm_{sd}', mesh.finalize(mesh.cyl(f'cuff_{sd}', 0.052, 0.04, (wr[0], 0, wr[2] + 0.035), *HOODIE, segs=8),
                                           bevel=0))
        add(f'forearm_{sd}', T.capsule(f'wrist_{sd}', (wr[0], 0, wr[2] + 0.03), (wr[0], 0, wr[2] - 0.01), 0.033, 0.033, *SKIN,
                                       segs=6, cap_rings=1))
        # chunky mitten hand: palm faces the body; thumb forward
        add(f'hand_{sd}', T.rbox(f'hand_{sd}', (0.05, 0.088, 0.105), (wr[0], 0.0, wr[2] - 0.055), 0.022, *SKIN))
        add(f'hand_{sd}', T.capsule(f'thumb_{sd}', (wr[0] - sx * 0.005, -0.035, wr[2] - 0.02), (wr[0] - sx * 0.012, -0.055, wr[2] - 0.07),
                                    0.016, 0.014, *SKIN, segs=6, cap_rings=1))

    # ------------------------------------------------------------ legs
    for sd, sx in (('L', 1), ('R', -1)):
        hp = P(f'thigh_{sd}', 0.0)
        kn = P(f'shin_{sd}', 0.0)
        an = P(f'foot_{sd}', 0.0)
        x = hp[0]
        add(f'thigh_{sd}', T.capsule(f'shorts_leg_{sd}', (x, 0.0, hp[2] - 0.02), (x, 0.0, 0.70), 0.10, 0.09, *SHORTS, segs=8))
        add(f'thigh_{sd}', mesh.finalize(mesh.cyl(f'shorts_hem_{sd}', 0.093, 0.03, (x, 0, 0.685), *SHORTS, segs=8), bevel=0))
        add(f'thigh_{sd}', T.capsule(f'thigh_skin_{sd}', (x, 0, 0.70), kn, 0.072, 0.066, *SKIN, segs=8, cap_rings=1))
        add(f'shin_{sd}', T.capsule(f'calf_{sd}', kn, (x, 0, 0.17), 0.066, 0.05, *SKIN, segs=8))
        add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'sock_{sd}', 0.056, 0.12, (x, 0, 0.175), *WHITE, segs=8), bevel=0))
        add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'sock_band_{sd}', 0.058, 0.018, (x, 0, 0.215), 'M_Base', 'cloth.teal', segs=8),
                                        bevel=0))
        # sneaker: white upper, dark sole, orange accent, toe cap
        add(f'foot_{sd}', T.rbox(f'shoe_{sd}', (0.122, 0.275, 0.11), (x, -0.062, 0.075), 0.05, *WHITE))
        add(f'foot_{sd}', T.rbox(f'sole_{sd}', (0.128, 0.29, 0.04), (x, -0.062, 0.02), 0.016, *SOLE, segs=1))
        add(f'foot_{sd}', T.rbox(f'swoosh_{sd}', (0.116, 0.12, 0.022), (x, -0.035, 0.07), 0.01, *LOGO, segs=1, rot=(12, 0, 0)))

    # AO per bone group (parts that move relative to each other must not shadow each other)
    for bone, objs in parts.items():
        gb.ao.bake(objs, ground=False, rays=32, dist=0.12, strength=0.45)
    if os.environ.get('GB_TRIS'):
        for bone, objs in sorted(parts.items()):
            for o in objs:
                print(f'GB_TRIS {bone:14s} {o.name:22s} {mesh.tri_count(o)}')
    body = rig.skin_rigid(arm, parts)
    return arm, body
