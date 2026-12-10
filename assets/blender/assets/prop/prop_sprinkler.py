"""prop_sprinkler — rotary lawn sprinkler on a sled base with a hose stub.

Green sled base, yellow column; node `head` (two arms with nozzles) spins
about the vertical (three Y) at its pivot on the column top. Anchor
`nozzle` = where the spray starts (centre top of the head). M_Base.
Origin = base centre.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, B  # noqa: E402

ZH = 0.19


def build(ctx):
    k = Kit(ctx)
    green, yellow, ink = B('foliage.lime'), B('hazard.yellow'), B('ink')
    k.cyl('sled', 0.14, 0.03, (0, 0, 0.015), green, segs=8, r_top=0.12, open=('-z',))
    k.cyl('column', 0.03, ZH - 0.03, (0, 0, 0.03 + (ZH - 0.03) / 2), yellow, segs=6)
    k.rod('hose', (0.0, 0.1, 0.02), (0.0, 0.28, 0.02), 0.018, green, segs=5)
    k.box('coupler', (0.05, 0.05, 0.04), (0, 0.11, 0.03), B('metal.chrome'))
    k.node('head', pivot=(0, 0, ZH))
    k.cyl('hub', 0.035, 0.04, (0, 0, ZH + 0.02), yellow, segs=6, node='head')
    for s in (-1, 1):
        k.beam(f'arm{s}', (0, 0, ZH + 0.02), (s * 0.13, 0, ZH + 0.05), 0.025, 0.02, yellow, node='head')
        k.cyl(f'noz{s}', 0.015, 0.04, (s * 0.135, 0, ZH + 0.06), ink, segs=5, node='head')
    k.anchor('nozzle', (0, 0, ZH + 0.06))
    k.finish(dist=0.12, strength=0.4)
