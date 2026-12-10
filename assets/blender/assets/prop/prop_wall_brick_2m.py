"""prop_wall_brick_2m — one 2.0 m run of low red-brick garden wall, 0.9 m,
with a concrete coping and a taller pier at the run's -X end (runs tile end
to end like prop_fence_picket_2m). Courses are separate slightly proud
bricks over a mortar core, so the coursing reads. Runs along X; origin =
centre of the run. M_Brick + M_Base.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402

H, T = 0.82, 0.28
CH = 0.076


def build(ctx):
    k = Kit(ctx)
    pw = 0.44
    xa, xb = -1.0 + pw / 2, 1.0 - pw / 2
    k.box('core', (xb - xa, T - 0.02, H), ((xa + xb) / 2, 0, H / 2), B('concrete.curb'), open=('-z', '-x', '+x'))
    n = int(H / CH)
    for j in range(n):
        z = j * CH + CH / 2
        tone = ('masonry.brick', 'masonry.brick', 'masonry.chimney')[(j * 2) % 3]
        k.box(f'c{j}', (xb - xa, T, CH - 0.012), ((xa + xb) / 2, 0, z), ('M_Brick', tone), open=('-z', '+z', '-x', '+x'))
        # a few staggered head joints on the street face
        for i in range(5):
            x = xa + 0.12 + i * 0.27 + (0.135 if j % 2 else 0)
            if x < xb - 0.05:
                k.box(f'h{j}{i}', (0.012, 0.004, CH - 0.012), (x, -T / 2 - 0.001, z), B('concrete.curb'),
                      open=('+y', '-z', '+z', '-x', '+x'))
    k.box('coping', (xb - xa, T + 0.08, 0.06), ((xa + xb) / 2, 0, H + 0.03), B('concrete.sidewalk'), bevel=0.012,
          open=('-x', '+x'))
    # pier
    ph = 1.0
    k.box('pier', (pw, pw, ph), (-1.0, 0, ph / 2), ('M_Brick', 'masonry.brick'), bevel=0.008, open=('-z',))
    for z in (0.25, 0.5, 0.75):
        k.box(f'pb{z}', (pw + 0.012, pw + 0.012, 0.012), (-1.0, 0, z), B('concrete.curb'), open=('-z', '+z'))
    k.box('pcap', (pw + 0.08, pw + 0.08, 0.08), (-1.0, 0, ph + 0.04), B('concrete.sidewalk'), bevel=0.015)
    k.finish(dist=0.35, strength=0.5)
