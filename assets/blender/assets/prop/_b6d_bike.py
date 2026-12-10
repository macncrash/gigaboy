"""_b6d_bike — a plain commuter bicycle for package B6d.

Used by prop_bike_rack (static, frame colour baked) and veh_bicycle_parked
(frame in the paint slot, wheels as separate `wheel_front`/`wheel_rear`
nodes). Side profile in YZ, front toward -Y, axle height = wheel radius.

    bike(name, mc_frame, x=0, y=0, wheels=True) -> (static parts, wheel part lists)
"""
import math
from mathutils import Vector
import _b6d_kit as b

R = 0.335                       # wheel radius (700c-ish, toy-chunky)
AX_F, AX_R = -0.53, 0.52        # axle y
BLACK = ('M_Base', 'rubber')
STEEL = ('M_Base', 'metal.steel')
SILVER = ('M_Base', 'metal.chrome')
SADDLE = ('M_Base', 'ink')


def wheel_parts(name, at, segs=12):
    """Tyre ring + crossed spokes + hub, centred at `at` (axle along X)."""
    x, y, z = at
    ring = [Vector((x, y + math.cos(math.tau * i / segs) * (R - 0.02), z + math.sin(math.tau * i / segs) * (R - 0.02)))
            for i in range(segs + 1)]
    P = [b.tube(f'{name}_tyre', ring, 0.028, BLACK, n=3, caps=(False, False), sharp=80)]
    for i, a in enumerate((0, 90)):
        P.append(b.bx(f'{name}_sp{i}', (0.008, 0.012, 2 * (R - 0.04)), (x, y, z), SILVER, bevel=0, rot=(a, 0, 0)))
    P.append(b.cy(f'{name}_hub', 0.03, 0.09, (x, y, z), STEEL, segs=5, rot=(0, 90, 0)))
    return P


def bike(name, frame, x=0.0, y=0.0, wheels=True, stand=True, fenders=True, segs=12):
    """Returns (frame parts, {'front': [...], 'rear': [...]}) in world space,
    the bike centred at (x, y) along its length."""
    V = lambda py, pz, px=0.0: Vector((x + px, y + py, pz))
    BB, S, H, Hb = V(0.06, 0.30), V(0.20, 0.82), V(-0.38, 0.86), V(-0.42, 0.72)
    RA, FA = V(AX_R, R), V(AX_F, R)
    P = []
    P.append(b.tube(f'{name}_seat', [BB, S + Vector((0, 0.01, 0.04))], 0.022, frame, n=4))
    P.append(b.tube(f'{name}_top', [S, H], 0.02, frame, n=4))
    P.append(b.tube(f'{name}_down', [BB, Hb], 0.026, frame, n=4))
    P.append(b.tube(f'{name}_head', [Hb - Vector((0, -0.01, 0.03)), H + Vector((0, 0.01, 0.05))], 0.027, frame, n=4))
    for sx in (1, -1):
        o = Vector((sx * 0.05, 0, 0))
        P.append(b.tube(f'{name}_cs{sx}', [BB + o * 0.5, RA + o], 0.013, frame, n=4))
        P.append(b.tube(f'{name}_ss{sx}', [S + o * 0.3, RA + o], 0.012, frame, n=4))
        P.append(b.tube(f'{name}_fk{sx}', [Hb + o * 0.6, FA + o + Vector((0, -0.04, 0))], 0.014, STEEL, n=4))
    # bars, stem, saddle, seatpost, cranks, chainring, fenders
    P.append(b.tube(f'{name}_stem', [H + Vector((0, 0, 0.04)), V(-0.34, 0.98)], 0.016, STEEL, n=4))
    P.append(b.tube(f'{name}_bars', [V(-0.30, 0.99, 0.26), V(-0.36, 0.98, 0.18), V(-0.36, 0.98, -0.18),
                                     V(-0.30, 0.99, -0.26)], 0.013, STEEL, n=4))
    for sx in (1, -1):
        P.append(b.bx(f'{name}_grip{sx}', (0.1, 0.035, 0.035), (x + sx * 0.25, y - 0.31, 0.99), BLACK, bevel=0))
    P.append(b.tube(f'{name}_post', [S, V(0.23, 0.94)], 0.014, SILVER, n=4))
    P.append(b.bx(f'{name}_saddle', (0.13, 0.25, 0.05), (x, y + 0.25, 0.96), SADDLE, bevel=0))
    P.append(b.cy(f'{name}_ring', 0.095, 0.012, (x - 0.06, y + 0.06, 0.30), STEEL, segs=8, rot=(0, 90, 0)))
    P.append(b.bx(f'{name}_crank', (0.02, 0.03, 0.34), (x - 0.075, y + 0.06, 0.30), STEEL, bevel=0, rot=(25, 0, 0)))
    for sx, dz in ((-1, -0.15), (1, 0.15)):
        P.append(b.bx(f'{name}_pedal{sx}', (0.09, 0.05, 0.02), (x + sx * 0.12, y + 0.06 - dz * 0.42, 0.30 + dz * 0.9),
                      BLACK, bevel=0))
    for tag, ay, a0, a1 in ((('ff', AX_F, 35, 140), ('rf', AX_R, 30, 150)) if fenders else ()):
        pts = []
        for i in range(5):
            a = math.radians(a0 + (a1 - a0) * i / 4)
            pts.append(V(ay + math.cos(a) * (R + 0.03), R + math.sin(a) * (R + 0.03)))
        P.append(b.tube(f'{name}_{tag}', pts, 0.02, SILVER, n=3, caps=(False, False)))
    if stand:
        P.append(b.tube(f'{name}_stand', [V(0.12, 0.28, 0.03), V(0.2, 0.01, 0.2)], 0.01, STEEL, n=4))
    W = {}
    if wheels:
        W['front'] = wheel_parts(f'{name}_wf', (x, y + AX_F, R), segs)
        W['rear'] = wheel_parts(f'{name}_wr', (x, y + AX_R, R), segs)
    return P, W
