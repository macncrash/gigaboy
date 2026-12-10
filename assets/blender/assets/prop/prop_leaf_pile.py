"""prop_leaf_pile — a raked heap of autumn leaves with a rake left lying on
it and leaves scattered around. Heap 1.3 x 1.1 m, 0.5 high. M_Base +
M_Wood (rake handle). Origin = heap centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, B  # noqa: E402
from gb import mesh  # noqa: E402

COLS = ('foliage.autumn_a', 'foliage.autumn_b', 'flower.yellow', 'foliage.autumn_a', 'foliage.autumn_b', 'hazard.orange')


def build(ctx):
    k = Kit(ctx)
    r = k.rng
    heap = k.lump('heap', (0, 0, 0.0), 0.62, 'foliage.autumn_a', scale=(1.05, 0.9, 0.78), segs=12, rings=7, jitter=0.16,
                  sag=0.0, floor=0.0)
    k.lump('heap2', (0.45, 0.25, 0.0), 0.32, 'foliage.autumn_b', scale=(1, 1, 0.8), segs=7, rings=4, jitter=0.18,
           sag=0.0, floor=0.0)
    for o in k.P:
        for c in COLS:
            faces = [p.index for p in o.data.polygons if COLS[int(r.random() * len(COLS))] == c]
            if faces:
                mesh.paint(o, c, faces=faces)
    # scattered leaves (top faces only)
    for i in range(22):
        a = r.random() * math.tau
        d = 0.65 + r.random() * 0.6
        k.box(f'lf{i}', (0.08, 0.055, 0.008), (math.cos(a) * d, math.sin(a) * d * 0.9, 0.006), B(COLS[i % len(COLS)]),
              rot=(0, 0, r.random() * 180), open=('-z', '-x', '+x', '-y', '+y'))
    # rake lying across the heap
    p0, p1 = (-1.1, -0.55, 0.03), (0.2, 0.05, 0.47)
    k.beam('handle', p0, p1, 0.035, 0.035, WOOD)
    hx, hy, hz = p1[0] + 0.06, p1[1] + 0.03, p1[2] + 0.02
    k.poly('fan', [(hx, hy, hz), (hx + 0.36, hy + 0.32, hz + 0.02), (hx + 0.52, hy - 0.02, hz + 0.02),
                   (hx, hy, hz + 0.015), (hx + 0.36, hy + 0.32, hz + 0.035), (hx + 0.52, hy - 0.02, hz + 0.035)],
           [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], B('cloth.teal'))
    k.finish(dist=0.4, strength=0.5)
