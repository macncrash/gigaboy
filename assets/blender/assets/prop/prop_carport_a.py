"""prop_carport_a — open single carport over a driveway.

3.3 m wide x 5.6 m deep; four square posts and side beams in M_Trim (paint
B), a corrugated lean-to roof in M_Roof (paint C) falling from 2.55 at the
front to 2.3 at the back, gutter on the back edge. A little life in the
back corner (M_Base): a stack of old tyres, a storage tote and a gas can —
kept behind y = +2.0 so a parked car (4.2 m) still fits. Faces -Y; origin
= footprint centre (put it on the driveway, open end to the street).
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, TRIM, ROOF, B  # noqa: E402

W, D, HF, HB = 3.3, 5.6, 2.55, 2.3


def build(ctx):
    k = Kit(ctx)
    hw, hd = W / 2, D / 2
    post = 0.1

    def zt(y):  # underside of the roof beams at y
        return HF + (HB - HF) * (y + hd) / D

    for sx in (-1, 1):
        for y in (-hd + 0.25, hd - 0.25):
            x = sx * (hw - 0.08)
            k.box(f'post{sx}{y:.0f}', (post, post, zt(y) - 0.02), (x, y, (zt(y) - 0.02) / 2), TRIM, bevel=0.01, open=('-z',))
            k.box(f'foot{sx}{y:.0f}', (0.2, 0.2, 0.05), (x, y, 0.025), B('concrete.curb'), bevel=0.01, open=('-z',))
            # knee braces
            for dy in (1, -1):
                if (y < 0 and dy < 0) or (y > 0 and dy > 0):
                    continue
                k.beam(f'kb{sx}{y:.0f}{dy}', (x, y, zt(y) - 0.55), (x, y + dy * 0.5, zt(y + dy * 0.5) - 0.12), 0.06, 0.06,
                       TRIM)
        k.beam(f'beam{sx}', (sx * (hw - 0.08), -hd, zt(-hd) - 0.08 + 0.01), (sx * (hw - 0.08), hd, zt(hd) - 0.08 + 0.01),
               0.09, 0.18, TRIM, bevel=0.01)
    # cross rafters
    for i in range(5):
        y = -hd + 0.15 + i * (D - 0.3) / 4
        k.box(f'raf{i}', (W, 0.06, 0.1), (0, y, zt(y) + 0.06), TRIM, open=('-x', '+x'))
    # corrugated roof: zig-zag profile across X, extruded along the slope
    n = 12
    top, bot = [], []
    for i in range(n * 2 + 1):
        x = -hw - 0.12 + (W + 0.24) * i / (n * 2)
        z = 0.035 if i % 2 else 0.0
        top.append((x, z + 0.012))
        bot.append((x, z))
    prof = top + list(reversed(bot))
    prof = list(reversed(prof))  # counter-clockwise
    import math
    ang = math.degrees(math.atan2(HF - HB, D))
    k.prism('roof', prof, D + 0.3, (0, 0, (HF + HB) / 2 + 0.12), ROOF, axis='Y', rot=(-ang, 0, 0))
    # front fascia + back gutter
    k.box('fascia', (W + 0.26, 0.05, 0.16), (0, -hd - 0.16, HF + 0.08), TRIM, bevel=0.01)
    k.cyl('gutter', 0.06, W + 0.26, (0, hd + 0.17, HB + 0.07), TRIM, segs=6, rot=(0, 90, 0))
    k.cyl('down', 0.035, HB, (hw + 0.08, hd + 0.17, HB / 2 + 0.04), TRIM, segs=6)
    # back-corner clutter
    for i in range(3):
        k.lathe(f'tyre{i}', [(0.2, 0.0), (0.31, 0.02), (0.31, 0.17), (0.2, 0.19), (0.2, 0.0)], 8, B('rubber'),
                at=(-hw + 0.45, hd - 0.5, i * 0.2), cap_top=False, cap_bottom=False)
    k.box('tote', (0.6, 0.4, 0.34), (-hw + 1.1, hd - 0.35, 0.17), B('door.navy'), bevel=0.02, open=('-z',))
    k.box('totelid', (0.64, 0.44, 0.05), (-hw + 1.1, hd - 0.35, 0.36), B('hazard.yellow'), bevel=0.015, open=('-z',))
    k.box('gascan', (0.2, 0.3, 0.28), (hw - 0.45, hd - 0.4, 0.14), B('hazard.red'), bevel=0.03, open=('-z',))
    k.beam('spout', (hw - 0.45, hd - 0.5, 0.27), (hw - 0.45, hd - 0.62, 0.36), 0.04, 0.04, B('hazard.yellow'))
    k.finish(dist=0.9, strength=0.5)
