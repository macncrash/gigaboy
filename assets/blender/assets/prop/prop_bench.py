"""prop_bench — park bench, 1.8 m: cast-iron ends and wooden slats.

Two scrolled cast-iron end frames (seat, back and armrest in one profile)
carrying three seat slats and two back slats of warm wood, with a centre
support. Faces -Y. `anchor_seat` on the seat centre.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
import _b6d_kit as b  # noqa: E402

IRON = ('M_Base', 'trim.forest')
WOOD = ('M_Wood', 'wood.natural')
L = 1.8


def end_frame(name, x, w=0.05):
    """Side profile (Y, Z): front leg, seat rail, rear leg rising into the back."""
    prof = [(-0.30, 0.0), (-0.22, 0.0), (-0.2, 0.36), (0.12, 0.36), (0.2, 0.0), (0.28, 0.0), (0.24, 0.4),
            (0.3, 0.86), (0.24, 0.88), (0.16, 0.44), (-0.26, 0.44)]
    return b.k.loft(name, [[b.Vector((x + dx, y, z)) for y, z in prof] for dx in (-w / 2, w / 2)], IRON,
                    cap_start=True, cap_end=True, sharp=30)


def build(ctx):
    P = []
    for i, x in enumerate((-L / 2 + 0.1, L / 2 - 0.1)):
        P.append(end_frame(f'end{i}', x))
        P.append(b.bx(f'arm{i}', (0.07, 0.42, 0.04), (x, -0.08, 0.66), WOOD, bevel=0.012))
        P.append(b.bx(f'armpost{i}', (0.04, 0.04, 0.22), (x, -0.25, 0.54), IRON, bevel=0))
    P.append(end_frame('mid', 0.0, 0.035))
    for i in range(3):
        P.append(b.bx(f'seat{i}', (L, 0.11, 0.04), (0, -0.21 + i * 0.13, 0.465), WOOD, bevel=0.012))
    for i, (y, z) in enumerate(((0.235, 0.62), (0.265, 0.78))):
        P.append(b.bx(f'back{i}', (L, 0.04, 0.11), (0, y, z), WOOD, bevel=0.012, rot=(-14, 0, 0)))
    b.finish(P, rays=32, dist=0.3)
    gb.anchor('seat', (0, -0.07, 0.485))
