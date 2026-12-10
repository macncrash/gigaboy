"""prop_wall_stone_2m — one 2.0 m run of low dry-stone retaining wall,
0.6 m, three courses of irregular field stones under flat cap stones, a
dark core showing in the joints. Tiles end to end along X (no post); origin
= centre of the run, street face -Y. M_Base.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402

H, T = 0.58, 0.42
TONES = ('concrete.foundation', 'concrete.curb', 'concrete.sidewalk', 'cloth.khaki', 'concrete.driveway', 'roof.charcoal')


def stone(k, name, x0, x1, z0, z1, tone):
    j = lambda: (k.rng.random() * 2 - 1) * 0.025  # noqa: E731
    y0, y1 = -T / 2 - 0.01 - abs(j()), T / 2
    v = []
    for z in (z0, z1):
        for y in (y0, y1):
            for x in (x0, x1):
                v.append((x + j(), y + (j() if y == y0 else 0), z + (j() * 0.6 if z == z1 else 0)))
    # 0..3 bottom (x0y0, x1y0, x0y1, x1y1), 4..7 top
    q = [(0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6), (4, 5, 7, 6)]
    f = [t for a, b, c, d in q for t in ((a, b, c), (a, c, d))]   # explicit triangles: stable bytes
    k.poly(name, v, f, B(tone), fix=True)


def build(ctx):
    k = Kit(ctx)
    k.box('core', (2.0, T - 0.06, H - 0.02), (0, 0.02, (H - 0.02) / 2), B('ink'), open=('-z', '-x', '+x'))
    courses = ((0.0, 0.2), (0.2, 0.38), (0.38, 0.52))
    idx = 0
    for j, (z0, z1) in enumerate(courses):
        x = -1.0 + (0.0 if j % 2 == 0 else -0.15)
        while x < 1.0:
            w = 0.28 + k.rng.random() * 0.22
            xa, xb = max(x, -1.0), min(x + w, 1.0)
            if xb - xa > 0.06:
                stone(k, f's{idx}', xa + 0.012, xb - 0.012, z0 + 0.01, z1 - 0.01, TONES[(idx * 7) % len(TONES)])
                idx += 1
            x += w
    x = -1.0
    while x < 1.0:
        w = 0.45 + k.rng.random() * 0.2
        xb = min(x + w, 1.0)
        stone(k, f'cap{idx}', x + 0.01, xb - 0.01, 0.52, H, TONES[(idx * 5 + 2) % len(TONES)])
        idx += 1
        x += w
    # a tuft of grass and some moss at the foot
    k.lump('tuft', (0.55, -T / 2 - 0.05, 0.0), 0.1, 'grass.shade', scale=(1.6, 0.8, 0.9), segs=5, rings=3, jitter=0.25,
           sag=0.0, floor=0.0)
    k.finish(dist=0.3, strength=0.5)
