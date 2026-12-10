"""prop_ladder — 1.8 m aluminium step ladder standing open, orange top cap
and feet, a paint tray with a roller on the tool shelf (the paint is M_Siding
= paint A: pass the house colour being painted). Faces -Y (steps toward the
street). Origin = footprint centre on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, SIDING, B  # noqa: E402

H = 1.8


def build(ctx):
    k = Kit(ctx)
    alu = ('M_Metal', 'metal.aluminium')
    orange = B('hazard.orange')
    top = (0, 0.0, H - 0.08)
    fy, by = -0.42, 0.4
    hw, tw = 0.26, 0.2
    for s in (-1, 1):
        k.beam(f'rail{s}', (s * tw, -0.02, H - 0.1), (s * hw, fy, 0.02), 0.03, 0.075, alu)
        k.beam(f'back{s}', (s * tw, 0.04, H - 0.1), (s * hw, by, 0.02), 0.028, 0.05, alu)
        k.box(f'foot{s}', (0.06, 0.1, 0.04), (s * hw, fy, 0.02), orange)
        k.box(f'bfoot{s}', (0.05, 0.08, 0.04), (s * hw, by, 0.02), orange)
        k.beam(f'spread{s}', (s * (hw - 0.02), fy * 0.5, 0.75), (s * (hw - 0.02), by * 0.5, 0.75), 0.012, 0.02,
               B('metal.steel'))
    for i in range(5):
        t = (i + 1) / 6
        z = H - 0.1 - t * (H - 0.12)
        y = -0.02 + (fy + 0.02) * t
        w = tw + (hw - tw) * t
        k.box(f'step{i}', (2 * w, 0.09, 0.025), (0, y - 0.01, z), alu)
    for z in (0.35, 0.95):
        t = 1 - (z - 0.02) / (H - 0.12)
        y = 0.04 + (by - 0.04) * t
        w = tw + (hw - tw) * t
        k.box(f'brace{z}', (2 * w, 0.02, 0.025), (0, y, z), alu)
    k.box('cap', (2 * tw + 0.08, 0.2, 0.07), (0, 0.0, H - 0.05), orange, bevel=0.012)
    # tool shelf with a paint tray + roller
    sz = 1.42
    k.box('shelf', (0.36, 0.26, 0.02), (0, 0.22, sz), orange)
    k.box('tray', (0.3, 0.24, 0.04), (0, 0.22, sz + 0.03), B('metal.aluminium'), open=('-z',))
    k.box('paint', (0.26, 0.16, 0.012), (0, 0.24, sz + 0.05), SIDING)
    k.cyl('roller', 0.04, 0.22, (0, 0.18, sz + 0.09), SIDING, segs=8, rot=(0, 90, 0))
    k.beam('rh', (0.12, 0.18, sz + 0.09), (0.15, 0.0, sz + 0.12), 0.012, 0.012, B('metal.steel'))
    k.beam('rg', (0.15, 0.0, sz + 0.12), (0.16, -0.14, sz + 0.13), 0.03, 0.03, B('hazard.yellow'))
    # drips on the steps
    for i, (x, zi) in enumerate(((0.08, 1), (-0.1, 3))):
        t = (zi + 1) / 6
        k.box(f'drip{i}', (0.05, 0.05, 0.006), (x, -0.02 + (fy + 0.02) * t - 0.01, H - 0.1 - t * (H - 0.12) + 0.015),
              SIDING, open=('-z',))
    k.finish(dist=0.35, strength=0.5)
