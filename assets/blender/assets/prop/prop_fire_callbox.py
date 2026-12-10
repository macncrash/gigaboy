"""prop_fire_callbox — old red fire-alarm call box on a fluted post, 1.9 m.

A cast pedestal on a square foot, a fluted red post with a yellow band, and
at chest height the alarm box with a domed hood, a white "pull" door panel
facing -Y and a little lever, crowned by a red glass lamp globe (glows at
night, anchor `glow_lamp`).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
import _b6d_kit as b  # noqa: E402

RED = ('M_Base', 'hazard.red')
WHITE = ('M_Base', 'trim.white')
GOLD = ('M_Base', 'hazard.yellow')
LAMP = ('M_Emit', 'emit.taillight')


def build(ctx):
    P = []
    P.append(b.lathe('foot', [(0.2, 0.0), (0.2, 0.06), (0.15, 0.1), (0.1, 0.22), (0.07, 0.3)], 4, RED,
                     phase=0.785, cap_top=False, sharp=30))
    P.append(b.lathe('post', [(0.065, 0.28), (0.055, 1.08)], 8, RED, star=0.12, cap_top=False, sharp=25))
    P.append(b.lathe('band', [(0.07, 0.7), (0.07, 0.78)], 8, GOLD, cap_top=False, sharp=40))
    P.append(b.lathe('neck', [(0.06, 1.05), (0.12, 1.12)], 8, RED, cap_top=False, sharp=40))
    # the box
    P.append(b.bx('box', (0.3, 0.22, 0.38), (0, 0, 1.31), RED, bevel=0.025))
    P.append(b.bx('hood', (0.36, 0.28, 0.06), (0, 0, 1.52), RED, bevel=0.025))
    P.append(b.lathe('dome', [(0.12, 1.54), (0.1, 1.6), (0.05, 1.63), (0.0, 1.64)], 8, RED, sharp=50))
    P.append(b.bx('door', (0.2, 0.02, 0.24), (0, -0.115, 1.3), WHITE, bevel=0.006))
    P.append(b.glyphs('pull', 'PULL', 0, 1.36, 0.045, -0.127, RED))
    P.append(b.bx('lever', (0.06, 0.04, 0.05), (0, -0.135, 1.24), GOLD, bevel=0.008))
    P.append(b.bx('hinge', (0.03, 0.03, 0.24), (0.11, -0.115, 1.3), GOLD, bevel=0))
    # lamp globe
    P.append(b.lathe('globe_base', [(0.05, 1.62), (0.06, 1.67)], 8, GOLD, cap_top=False, sharp=40))
    P.append(b.lathe('globe', [(0.055, 1.67), (0.085, 1.72), (0.085, 1.79), (0.05, 1.84), (0.0, 1.85)], 8, LAMP,
                     sharp=70))
    P.append(b.lathe('cap', [(0.05, 1.84), (0.035, 1.88), (0.0, 1.9)], 6, GOLD, sharp=40))
    b.finish(P, rays=32, dist=0.25)
    gb.anchor('glow_lamp', (0, 0, 1.75))
