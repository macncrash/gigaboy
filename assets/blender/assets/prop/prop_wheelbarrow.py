"""prop_wheelbarrow — steel-tray wheelbarrow with wooden handles.

1.45 m long, 0.65 wide, 0.62 high; tray M_CarPaint (paint A: red, green,
orange). Wheel at -Y. Optional `var_load` (a heap of mulch and a trowel).
Origin = footprint centre on the ground.
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, WOOD, B  # noqa: E402


def rect(cx, cy, z, hx, hy):
    return [Vector((cx - hx, cy - hy, z)), Vector((cx + hx, cy - hy, z)), Vector((cx + hx, cy + hy, z)),
            Vector((cx - hx, cy + hy, z))]


def build(ctx):
    k = Kit(ctx)
    steel = B('metal.steel')
    # tray: lofted, slanted front, rolled rim
    k.loft('tray', [rect(0, -0.02, 0.3, 0.2, 0.22), rect(0, -0.08, 0.58, 0.32, 0.42)], PLASTIC, cap_start=True,
           cap_end=False)
    rim = rect(0, -0.08, 0.6, 0.33, 0.43)
    for i in range(4):
        k.rod(f'rim{i}', rim[i], rim[(i + 1) % 4], 0.018, PLASTIC, segs=5)
    # inner floor so the open tray shows a darker bottom
    k.box('floor', (0.38, 0.42, 0.01), (0, -0.02, 0.305), B('rubber'), open=('-z',))
    # handles / frame from the wheel to the grips
    for s in (-1, 1):
        k.beam(f'h{s}', (s * 0.12, -0.6, 0.24), (s * 0.28, 0.74, 0.56), 0.04, 0.05, WOOD)
        k.rod(f'grip{s}', (s * 0.275, 0.66, 0.555), (s * 0.285, 0.8, 0.565), 0.022, B('ink'))
        k.tube(f'leg{s}', [(s * 0.2, 0.22, 0.38), (s * 0.22, 0.32, 0.0), (s * 0.22, 0.45, 0.0)], 0.014, steel, n=5)
        k.beam(f'stay{s}', (s * 0.1, -0.55, 0.22), (s * 0.04, -0.62, 0.17), 0.02, 0.02, steel)
    k.wheel('wheel', 0.17, 0.08, (0, -0.62, 0.17), segs=12, hub=B('trim.white'))
    # load (variant)
    k.variant('var_load')
    k.lump('heap', (0, -0.08, 0.52), 0.3, 'foliage.mulch', scale=(1.0, 1.25, 0.45), segs=8, rings=4, jitter=0.15,
           sag=0.0, floor=0.55, node='var_load')
    k.beam('trowel', (0.05, 0.1, 0.62), (0.12, 0.3, 0.68), 0.03, 0.025, B('cloth.teal'), node='var_load')
    k.beam('trowelb', (0.0, -0.05, 0.6), (0.05, 0.1, 0.62), 0.07, 0.01, B('metal.aluminium'), node='var_load')
    k.finish(dist=0.35, strength=0.5)
