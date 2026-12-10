"""prop_firepit — back-yard stone fire ring with charred logs and two stump
seats. 1.1 m ring, stumps at ~1 m. M_Base stones/ash, M_Wood logs.
Origin = ring centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, BARK, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    greys = ('concrete.foundation', 'concrete.curb', 'roof.charcoal', 'concrete.sidewalk')
    n = 10
    for i in range(n):
        a = math.tau * i / n
        r = 0.5
        k.lump(f'st{i}', (math.cos(a) * r, math.sin(a) * r, 0.0), 0.15, greys[i % 4], scale=(1.0, 0.8, 0.75),
               segs=6, rings=3, jitter=0.2, sag=0.0, floor=0.0)
    k.cyl('ash', 0.42, 0.03, (0, 0, 0.015), B('roof.charcoal'), segs=10, open=('-z',))
    for i, a in enumerate((20, 80, 140)):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        k.rod(f'log{i}', (-c * 0.3, -s * 0.3, 0.06), (c * 0.25, s * 0.25, 0.14 + 0.03 * i), 0.05, B('ink'), segs=5)
    k.ball('ember', 0.09, (0, 0, 0.06), B('hazard.orange'), segs=6, rings=3, scale=(1.4, 1.4, 0.5))
    # stump seats
    for i, a in enumerate((-60, 200)):
        x, y = math.cos(math.radians(a)) * 1.05, math.sin(math.radians(a)) * 1.05
        k.cyl(f'stump{i}', 0.2, 0.42, (x, y, 0.21), BARK, segs=8, open=('-z',))
        k.cyl(f'top{i}', 0.18, 0.02, (x, y, 0.43), WOOD, segs=8, open=('-z',))
    k.finish(dist=0.3, strength=0.5)
