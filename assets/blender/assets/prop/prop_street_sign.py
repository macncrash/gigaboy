"""prop_street_sign — corner street-name sign: two green blades on a post.

A 3.2 m galvanised post carrying two crossed blades (0.8 x 0.16 m), white
border and white lettering on both faces: "ELM ST" runs along X (read from
the road, -Y) and "OAK AV" above it runs along Y. A cast cap and bracket.
Corner placement, park strip.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

GREEN = ('M_Base', 'trim.forest')
WHITE = ('M_Base', 'trim.white')
STEEL = ('M_Base', 'metal.steel')
H = 3.2


def blade(tag, text, z):
    """Blade along X centred on the post axis at height z, both faces lettered."""
    Q = [b.bx(f'{tag}_rim', (0.82, 0.024, 0.17), (0, 0, z), WHITE, bevel=0)]
    for sy in (-1, 1):
        Q.append(b.bx(f'{tag}_face{sy}', (0.79, 0.006, 0.14), (0, sy * 0.0145, z), GREEN, bevel=0))
        Q.append(b.glyphs(f'{tag}_txt{sy}', text, 0, z - 0.04, 0.08, sy * 0.0185, WHITE, stroke=0.016,
                          facing=sy, spacing=0.55))
    Q.append(b.bx(f'{tag}_clip', (0.09, 0.05, 0.05), (0, 0, z - 0.105), STEEL, bevel=0))
    return Q


def build(ctx):
    P = []
    b.sign_post('s', H - 0.43, P)
    P.extend(blade('a', 'ELM ST', H - 0.3))
    P.append(b.bx('stub', (0.04, 0.04, 0.12), (0, 0, H - 0.17), STEEL, bevel=0))
    P.extend(b.turn(blade('b', 'OAK AV', H - 0.08), 90))
    P.append(b.lathe('cap', [(0.03, H), (0.04, H + 0.03), (0.0, H + 0.08)], 6, STEEL, sharp=50))
    b.finish(P, rays=24, dist=0.3)
