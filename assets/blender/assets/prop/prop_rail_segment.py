"""prop_rail_segment — a 4 m tile of standard-gauge track running along X.

Six timber sleepers (2.2 m long) carrying two steel I-section rails. Rail heads
are 1.435 m apart (inner faces); the running surface is polished aluminium
grey so the rails read as two bright lines from the chase camera. Tiles
butt end to end along X (sleepers are evenly spaced with half a gap at each
end, the rails are open-ended). Rail top = 0.18 m above the origin.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'veh'))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a5_kit as A  # noqa: E402

L = 4.0
GAUGE = 1.435
HEAD = 0.08               # rail head width
RAIL_Y = GAUGE / 2 + HEAD / 2
TOP = 0.18
SLEEPER_TOP = 0.075
N = 6


def rail_profile():
    """I-section (y, z) CCW seen from +X: foot, web, head with chamfered top."""
    f, ft, w, hz, h, c = 0.075, 0.02, 0.024, TOP - 0.05, HEAD / 2, 0.012
    z0 = SLEEPER_TOP
    return [(-f, z0), (f, z0), (f, z0 + ft), (w, z0 + ft + 0.012), (w, hz), (h, hz + 0.008), (h, TOP - c),
            (h - c, TOP), (-h + c, TOP), (-h, TOP - c), (-h, hz + 0.008), (-w, hz), (-w, z0 + ft + 0.012),
            (-f, z0 + ft)]


def build(ctx):
    P = []
    wood = ('M_Wood', 'foliage.bark')
    step = L / N
    for i in range(N):
        x = -L / 2 + step * (i + 0.5)
        # tiny deterministic jitter so the sleepers do not look stamped
        dx = (ctx.rng.random() - 0.5) * 0.04
        P.append(A.bx(f'sleeper{i}', (0.24, 2.2, SLEEPER_TOP), (x + dx, 0, SLEEPER_TOP / 2), wood, bevel=0.02,
                      open=('-z',)))
    prof = rail_profile()
    for s in (-1, 1):
        r = mesh.prism(f'rail{s}', [(y, z) for y, z in prof], L, (0, s * RAIL_Y, 0), mat='M_Metal',
                       color='metal.steel', axis='X')
        # polished running surface: faces whose normal points up near the top
        top = [p.index for p in r.data.polygons if p.normal.z > 0.5 and p.center.z > TOP - 0.02]
        mesh.paint(r, 'metal.aluminium', faces=top)
        # open ends: tiles butt together
        K_drop_ends(r)
        mesh.finalize(r, bevel=0, sharp_deg=30)
        P.append(r)
    A.tag()
    gb.ao.bake(P, rays=32, dist=0.25, strength=0.5)
    mesh.join(P, 'lod0')


def K_drop_ends(obj):
    from gb import kit_house as K
    K._drop(obj, ('-x', '+x'))
