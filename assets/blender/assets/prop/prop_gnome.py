"""prop_gnome — garden gnome, 0.5 m: tall red hat, white beard, blue coat
with a belt, brown boots, holding a little lantern. M_Base. Faces -Y.
Origin = base centre.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    k.cyl('base', 0.11, 0.03, (0, 0, 0.015), B('grass.shade'), segs=6, open=('-z',))
    for s in (-1, 1):
        k.ball(f'boot{s}', 0.045, (s * 0.045, -0.025, 0.05), B('foliage.bark'), segs=4, rings=3, scale=(1, 1.4, 0.8))
    k.lathe('coat', [(0.09, 0.04), (0.095, 0.1), (0.08, 0.2), (0.055, 0.25)], 7, B('cloth.denim'), cap_top=False)
    k.cyl('belt', 0.088, 0.025, (0, 0, 0.14), B('ink'), segs=7, r_top=0.085, open=('-z', '+z'))
    for s in (-1, 1):
        k.ball(f'arm{s}', 0.032, (s * 0.085, -0.02, 0.17), B('cloth.denim'), segs=4, rings=3, scale=(1, 1, 1.5))
        k.ball(f'hand{s}', 0.025, (s * 0.08, -0.05, 0.12), B('skin.b'), segs=4, rings=2)
    k.ball('face', 0.06, (0, -0.01, 0.29), B('skin.b'), segs=7, rings=4)
    k.ball('nose', 0.022, (0, -0.07, 0.29), B('skin.c'), segs=4, rings=3)
    k.lathe('beard', [(0.065, 0.28), (0.06, 0.22), (0.0, 0.15)], 7, B('trim.white'), at=(0, -0.025, 0), cap_top=True,
            cap_bottom=False)
    k.lathe('hat', [(0.072, 0.31), (0.06, 0.38), (0.03, 0.45), (0.0, 0.5)], 7, B('hazard.red'), cap_top=False,
            cap_bottom=False)
    k.cyl('brim', 0.075, 0.02, (0, 0, 0.315), B('hazard.red'), segs=7, open=('+z',))
    # lantern in the right hand
    k.box('lantern', (0.04, 0.04, 0.05), (-0.08, -0.07, 0.085), B('emit.lamp'))
    k.finish(dist=0.15, strength=0.45)
