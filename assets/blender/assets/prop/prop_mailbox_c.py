"""prop_mailbox_c — wall-style locking letterbox on a single post.

A tall narrow letterbox (M_Trim, paint B) with a sloped lid and mail slot
hangs on a little roofed backboard atop a 4x4 post; a round newspaper tube
under it and house numbers on the board — a different silhouette from the
kerbside tunnel box. Faces -Y. Node `flag` (red, +X side; pivot at its
hinge, rotate about Blender X by -90 deg to raise). Anchor `slot` at the
lid slot. Origin = post base.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, TRIM, WOOD, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    k.box('post', (0.09, 0.09, 1.38), (0, 0.04, 0.69), WOOD, bevel=0.01, open=('-z',))
    k.box('board', (0.46, 0.035, 0.6), (0, -0.02, 1.25), WOOD, bevel=0.01)
    # little gable roof over the board
    k.gable('roof', -0.26, 0.26, -0.06, 0.02, 1.55, 1.68, over=0.04, thick=0.025, mc=('M_Wood', 'wood.deck'))
    k.prism('gab', [(-0.23, 1.55), (0.23, 1.55), (0, 1.66)], 0.03, (0, -0.02, 0), WOOD, axis='Y')
    # letterbox: front-sloped lid
    bx, by = 0.0, -0.1
    W, D, H, z0 = 0.32, 0.12, 0.36, 1.0
    prof = [(-D / 2, 0), (D / 2, 0), (D / 2, H), (-D / 2, H - 0.06)]
    k.prism('box', [(by + u, z0 + v) for u, v in prof], W, (bx, 0, 0), TRIM, axis='X', bevel=0.008)
    k.prism('lid', [(by - D / 2 - 0.02, z0 + H - 0.075), (by + D / 2 + 0.01, z0 + H - 0.0), (by + D / 2 + 0.01, z0 + H + 0.025),
                    (by - D / 2 - 0.02, z0 + H - 0.05)], W + 0.03, (bx, 0, 0), TRIM, axis='X', bevel=0.006)
    k.box('slot', (0.22, 0.01, 0.025), (bx, by - D / 2 - 0.004, z0 + H - 0.12), B('ink'), open=('+y',))
    k.box('lock', (0.03, 0.01, 0.03), (bx, by - D / 2 - 0.004, z0 + 0.12), B('metal.chrome'), open=('+y',))
    # newspaper tube under the box
    k.cyl('tube', 0.07, 0.4, (0, -0.1, 0.84), TRIM, segs=8, rot=(90, 0, 0))
    k.cyl('tubehole', 0.055, 0.01, (0, -0.302, 0.84), B('ink'), segs=8, rot=(90, 0, 0))
    k.box('tubebrk', (0.04, 0.12, 0.1), (0, -0.02, 0.84), B('metal.steel'))
    # numbers on the board above the box
    k.box('plate', (0.28, 0.01, 0.07), (0, -0.04, 1.46), B('trim.white'), open=('+y',))
    for i in range(4):
        k.box(f'num{i}', (0.03, 0.006, 0.05), (-0.09 + i * 0.06, -0.046, 1.46), B('ink'), open=('+y',))
    hinge = (W / 2 + 0.008, by + 0.02, z0 + 0.12)
    k.node('flag', pivot=hinge)
    red = B('hazard.red')
    k.box('fl_arm', (0.012, 0.16, 0.022), (hinge[0], hinge[1] - 0.07, hinge[2]), red, node='flag')
    k.box('fl_plate', (0.012, 0.08, 0.07), (hinge[0], hinge[1] - 0.13, hinge[2] + 0.03), red, node='flag')
    k.anchor('slot', (bx, by - D / 2 - 0.01, z0 + H - 0.12))
    k.finish(dist=0.3, strength=0.5)
