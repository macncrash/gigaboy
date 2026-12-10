"""char_dog — a medium, friendly, slightly scruffy neighbourhood mutt.

1.0 m nose to rump, 0.58 m at the shoulder. Lab-ish build: deep chest, tucked
belly, long muzzle, floppy ears, a thick otter tail; coat M_Cloth (paint A —
tan by default; any palette colour gives a different dog), cream muzzle, chest
blaze and socks, a red collar with a gold tag, black nose and eyes.
Own small rig (see _b1_dog.py for bone names); clips live IN this GLB:

  rest   2 frames, all bones zero
  idle   2.0 s loop: panting, tail wag, looks about, head tilt
  trot   0.5 s loop, diagonal gait, 1.9 m/s ground speed
  run    0.4 s loop, gallop, 5.5 m/s ground speed (ears back, tongue out)
  bark   1.0 s loop, braced, two barks
  sit    2.0 s loop, sitting, tail sweeping
  jump   0.8 s one-shot, springs ~0.45 m up and lands where it started

Only `root` translates; move the dog's object at SPEED x timeScale for
trot/run and the paws stay planted.
Materials: M_Cloth (coat), M_Base.
"""
import math
import os
import sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'anim'))
import gb  # noqa: E402
from gb import rig, mesh  # noqa: E402
from gb import kit_vehicle as kv  # noqa: E402
import _toy as T  # noqa: E402
import _b1_dog as D  # noqa: E402

KIND = 'skinned'

COAT = ('M_Cloth', 'wood.natural')
CREAM = ('M_Base', 'trim.cream')
INK = ('M_Base', 'ink')
WHITE = ('M_Base', 'cloth.white')
COLLAR = ('M_Base', 'cloth.red')
GOLD = ('M_Base', 'hazard.yellow')
TONGUE = ('M_Base', 'flower.pink')
DARK = ('M_Base', 'wood.deck')


def build(ctx):
    arm = D.make_rig()
    parts = {}

    def add(bone, o):
        parts.setdefault(bone, []).append(o)
        return o

    def ell(bone, name, r, c, mat, segs=10, rings=6, rot=(0, 0, 0)):
        return add(bone, T.ellipsoid(name, r, c, *mat, segs=segs, rings=rings, rot=rot))

    def cap(bone, name, a, b, r0, r1, mat, segs=8, scale_x=1.0):
        return add(bone, T.capsule(name, a, b, r0, r1, *mat, segs=segs, cap_rings=1, scale_x=scale_x))

    # ------------------------------------------------------------ body: deep chest, tucked belly, round rump
    ell('root', 'rump', (0.115, 0.17, 0.125), (0, 0.17, 0.50), COAT, segs=8, rings=6)
    ell('root', 'belly', (0.11, 0.19, 0.115), (0, -0.04, 0.51), COAT, segs=8, rings=6)
    ell('root', 'chest', (0.125, 0.16, 0.155), (0, -0.22, 0.49), COAT, segs=8, rings=6)
    ell('root', 'blaze', (0.075, 0.05, 0.10), (0, -0.335, 0.46), CREAM, segs=7, rings=4)
    # scruff along the back (a little ridge so the back view is not a sausage)
    cap('root', 'ridge', (0, 0.10, 0.60), (0, -0.20, 0.625), 0.045, 0.05, COAT, segs=6, scale_x=1.4)

    # ------------------------------------------------------------ neck + collar
    cap('d_head', 'neck', (0, -0.29, 0.55), (0, -0.42, 0.67), 0.078, 0.07, COAT, segs=8)
    ring = []
    for k in range(9):
        a = 2 * math.pi * k / 8
        c, s = math.cos(a), math.sin(a)
        # ring around the neck axis (tilted ~50 deg forward)
        ring.append((0.083 * c, -0.345 + 0.06 * s, 0.598 - 0.05 * s))
    add('d_head', kv.tube('collar', ring, 0.018, *COLLAR, segs=4, bevel=0))
    add('d_head', mesh.finalize(mesh.cyl('tag', 0.022, 0.008, (0, -0.415, 0.525), *GOLD, segs=8, rot=(80, 0, 0)), bevel=0))

    # ------------------------------------------------------------ head: skull, muzzle, jaw, nose, eyes, ears
    ell('d_head', 'skull', (0.085, 0.095, 0.085), (0, -0.455, 0.705), COAT, segs=8, rings=6)
    cap('d_head', 'muzzle', (0, -0.50, 0.675), (0, -0.605, 0.665), 0.052, 0.045, CREAM, segs=8, scale_x=1.05)
    ell('d_head', 'nose', (0.028, 0.02, 0.022), (0, -0.655, 0.682), INK, segs=6, rings=4)
    ell('d_head', 'brow', (0.07, 0.04, 0.03), (0, -0.52, 0.735), COAT, segs=8, rings=4)
    for sx in (1, -1):
        ell('d_head', f'eye_{sx}', (0.016, 0.012, 0.017), (sx * 0.045, -0.535, 0.722), INK, segs=5, rings=3)
        ell('d_head', f'glint_{sx}', (0.005, 0.004, 0.005), (sx * 0.048, -0.545, 0.728), WHITE, segs=4, rings=2)
    # lower jaw dropped open a little (happy pant), tongue lolling
    cap('d_head', 'jaw', (0, -0.49, 0.628), (0, -0.585, 0.605), 0.034, 0.028, CREAM, segs=5)
    add('d_head', T.rbox('tongue', (0.042, 0.075, 0.014), (0, -0.585, 0.628), 0.007, *TONGUE, segs=1, rot=(-25, 0, 0)))
    ell('d_head', 'mouth', (0.04, 0.05, 0.012), (0, -0.565, 0.645), INK, segs=6, rings=3)
    for sd, sx in (('L', 1), ('R', -1)):
        add('d_head', T.rbox(f'ear_{sd}', (0.022, 0.075, 0.115), (sx * 0.095, -0.432, 0.70), 0.02, *DARK, segs=1,
                                 rot=(0, sx * 22, 0)))

    # ------------------------------------------------------------ tail (otter tail, cream tip)
    cap('d_tail', 'tail1', (0, 0.29, 0.53), (0, 0.42, 0.60), 0.04, 0.03, COAT, segs=5)
    cap('d_tail', 'tail2', (0, 0.42, 0.60), (0, 0.53, 0.70), 0.03, 0.018, COAT, segs=5)

    # ------------------------------------------------------------ legs
    for sd, sx in (('L', 1), ('R', -1)):
        x = sx * 0.085
        cap(f'fleg_up_{sd}', f'fshoulder_{sd}', (x, -0.235, 0.47), (x, -0.20, 0.27), 0.06, 0.04, COAT, segs=5)
        cap(f'fleg_lo_{sd}', f'fforearm_{sd}', (x, -0.20, 0.27), (x, -0.22, 0.085), 0.036, 0.03, COAT, segs=5)
        cap(f'fleg_lo_{sd}', f'fsock_{sd}', (x, -0.218, 0.15), (x, -0.22, 0.08), 0.033, 0.032, CREAM, segs=5)
        ell(f'fleg_lo_{sd}', f'fpaw_{sd}', (0.038, 0.055, 0.03), (x, -0.245, 0.032), CREAM, segs=6, rings=3)
        x = sx * 0.08
        ell(f'hleg_up_{sd}', f'thigh_{sd}', (0.065, 0.11, 0.12), (x + sx * 0.01, 0.18, 0.41), COAT, segs=8, rings=5,
            rot=(30, 0, 0))
        cap(f'hleg_up_{sd}', f'stifle_{sd}', (x, 0.20, 0.42), (x, 0.13, 0.30), 0.05, 0.04, COAT, segs=5)
        cap(f'hleg_lo_{sd}', f'shank_{sd}', (x, 0.13, 0.30), (x, 0.27, 0.155), 0.038, 0.03, COAT, segs=5)
        cap(f'hleg_lo_{sd}', f'hock_{sd}', (x, 0.27, 0.155), (x, 0.25, 0.07), 0.03, 0.03, CREAM, segs=5)
        ell(f'hleg_lo_{sd}', f'hpaw_{sd}', (0.036, 0.052, 0.03), (x, 0.225, 0.032), CREAM, segs=6, rings=3)

    for bone, objs in parts.items():
        gb.ao.bake(objs, ground=False, rays=24, dist=0.1, strength=0.45)
    tot = sum(mesh.tri_count(o) for objs in parts.values() for o in objs)
    print(f'GB_TRIS total {tot}')
    if os.environ.get('GB_TRIS'):
        for o in sorted((o for objs in parts.values() for o in objs), key=lambda o: -mesh.tri_count(o)):
            print(f'GB_TRIS {o.name:22s} {mesh.tri_count(o)}')
    body = rig.skin_rigid(arm, parts)
    D.author(arm, report=lambda m: print('GB_ANIM', m))
    return arm, body

