"""veh_train_car — a 40-foot-style boxcar (reusable; chain behind the loco).

Long in X, centred on the origin, wheels on rails 1.435 m apart with treads
at z = 0.18 (the top of prop_rail_segment). Paint A (M_CarPaint) = the body,
its exterior posts, end ribs and sliding door. Fixed colours: ink underframe
and trucks, aluminium door tracks, white ladders, grab irons and reporting
marks, and graffiti (a few bubble shapes and a tag) over the door.

Anchors couple_front (-X) / couple_rear (+X) are the coupler faces: place
cars so neighbouring anchors coincide (car pitch = 12.0 m; loco to first
car: put the car's couple_front on the loco's couple_rear).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
from mathutils import Vector as V  # noqa: E402
import _a5_kit as A  # noqa: E402

PAINT = ('M_CarPaint', 'roof.slate')
INK = ('M_Base', 'ink')
WHITE = ('M_Base', 'trim.white')
ALU = ('M_Base', 'metal.aluminium')

BX = 5.72            # body half length
BY = 1.36            # body half width
Z0, ZE, ZR = 1.12, 3.20, 3.36   # body bottom, eave, roof crown
TRUCK_X = 4.25
Z = V((0, 0, 1))


def su(n):
    return Z.cross(V(n))


def blob(c, u, rx, rz, n=10, rot=0.0, wob=None):
    """Convex-ish ellipse polygon on a vertical face (points CCW from outside)."""
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        r = 1.0 if wob is None else wob[i % len(wob)]
        x, z = rx * r * math.cos(a), rz * r * math.sin(a)
        cr, sr = math.cos(rot), math.sin(rot)
        x, z = x * cr - z * sr, x * sr + z * cr
        pts.append(V(c) + u * x + Z * z)
    return pts


def build(ctx):
    P = []
    # ------------------------------------------------------------ body
    prof = [(-BY, Z0), (BY, Z0), (BY, ZE), (BY - 0.18, ZR), (-BY + 0.18, ZR), (-BY, ZE)]
    P.append(A.rprism_y('body', prof, 2 * BX, (0, 0, 0), PAINT, round_r=0.05, round_segs=1, bevel=0.0,
                        cuts=(2.2,)))
    # roof running seams (ink lines across the roof)
    for k in range(-6, 7):
        x = k * 0.84
        P.append(A.decal_rect(f'roofseam{k}', (x, 0, ZR + 0.002), V((0, 1, 0)), V((-1, 0, 0)), 2 * BY - 0.4, 0.035, INK,
                              lift=0.0))
    # side sill + eave angle (body colour, give the side a top and bottom edge)
    for s in (-1, 1):
        P.append(A.bx(f'sill{s}', (2 * BX - 0.1, 0.06, 0.16), (0, s * (BY + 0.02), Z0 + 0.08), PAINT,
                      open=(('-y',) if s > 0 else ('+y',))))
        P.append(A.bx(f'eave{s}', (2 * BX - 0.02, 0.05, 0.08), (0, s * (BY + 0.015), ZE - 0.02), PAINT,
                      open=(('-y',) if s > 0 else ('+y',))))
    # exterior posts (skipping the door opening)
    xs = [x for x in [-5.3 + 0.72 * i for i in range(15)] if abs(x) > 1.85]
    for s in (-1, 1):
        for i, x in enumerate(xs):
            P.append(A.bx(f'post{s}{i}', (0.08, 0.05, ZE - Z0 - 0.26), (x, s * (BY + 0.02), (Z0 + ZE) / 2 + 0.02),
                          PAINT, open=(('-y', '-z', '+z') if s > 0 else ('+y', '-z', '+z'))))
    # ends: horizontal corrugations + end posts
    for e in (-1, 1):
        for k, z in enumerate((1.55, 2.05, 2.55, 3.0)):
            P.append(A.bx(f'endrib{e}{k}', (0.06, 2 * BY - 0.24, 0.16), (e * (BX + 0.02), 0, z), PAINT, bevel=0.02,
                          open=(('-x',) if e > 0 else ('+x',))))
    # ------------------------------------------------------------ door
    for s in (-1, 1):
        y = s * (BY + 0.04)
        P.append(A.bx(f'door{s}', (3.0, 0.07, ZE - Z0 - 0.2), (0, y, (Z0 + ZE) / 2), PAINT, bevel=0.02,
                      open=(('-y',) if s > 0 else ('+y',))))
        n = V((0, s, 0))
        u = su(n)
        yd = s * (BY + 0.075)
        for k, x in enumerate((-0.75, 0.0, 0.75)):
            P.append(A.decal_rect(f'dseam{s}{k}', (x, yd, (Z0 + ZE) / 2), u, Z, 0.03, ZE - Z0 - 0.3, INK, lift=0.004))
        # door tracks: top and bottom, the door slides toward +X
        for z in (Z0 + 0.06, ZE - 0.04):
            P.append(A.bx(f'track{s}{z:.1f}', (6.2, 0.07, 0.07), (1.5, s * (BY + 0.06), z), ALU,
                          open=(('-y',) if s > 0 else ('+y',))))
        # locking bars + handles at the door edges
        for k, x in enumerate((-1.38, 1.38)):
            P.append(A.bx(f'lockbar{s}{k}', (0.05, 0.05, ZE - Z0 - 0.35), (x, s * (BY + 0.10), (Z0 + ZE) / 2), ALU,
                          open=('-z', '+z')))
        # graffiti over the door: ink outline blobs, colour bubbles, a tag
        g = ctx.rng
        base = V((-0.1 * s, yd, 2.12))
        cols = ['paint.player_pink', 'hazard.yellow', 'cloth.teal']
        g.shuffle(cols)
        bubbles = [(-0.85, 0.08, 0.62, 0.52, 0.25), (0.05, -0.02, 0.72, 0.58, -0.15), (0.92, 0.12, 0.55, 0.48, 0.3)]
        for k, (du, dz, rx, rz, rot) in enumerate(bubbles):
            wob = [1.0 + (g.random() - 0.5) * 0.18 for _ in range(10)]
            c = base + u * du + Z * dz
            P.append(A.decal(f'gfo{s}{k}', blob(c, u, rx + 0.07, rz + 0.07, rot=rot, wob=wob), INK, lift=0.010))
            P.append(A.decal(f'gfc{s}{k}', blob(c, u, rx, rz, rot=rot, wob=wob), ('M_Base', cols[k]), lift=0.016))
            P.append(A.decal(f'gfh{s}{k}', blob(c + u * (-rx * 0.35) + Z * (rz * 0.45), u, rx * 0.22, rz * 0.12, n=6,
                                                rot=rot), WHITE, lift=0.022))
        # tag: zig-zag ink strokes under the bubbles
        zz = [(-1.25, -0.72), (-0.85, -0.45), (-0.45, -0.78), (-0.05, -0.48), (0.35, -0.80), (0.85, -0.52), (1.15, -0.75)]
        for k in range(len(zz) - 1):
            a, b = V(zz[k]), V(zz[k + 1])
            d = (b - a).normalized()
            nrm = V((-d.y, d.x)) * 0.035
            q = [a - nrm, b - nrm, b + nrm, a + nrm]
            P.append(A.decal(f'tag{s}{k}', [base + u * p.x + Z * p.y for p in q], INK, lift=0.020))
        # reporting marks + capacity stencils (white block letters)
        xr = -BX + 0.55 if s < 0 else BX - 0.55
        P += A.text_decals(f'rm{s}', 'GIGX', V((xr, s * (BY + 0.01), 1.62)), u, 0.30, WHITE, lift=0.05)
        P += A.text_decals(f'no{s}', '80742', V((xr, s * (BY + 0.01), 1.28)), u, 0.18, WHITE, lift=0.05)
        # grab irons by the ladders
        P += A.ladder(f'lad{s}', s * -(BX - 0.32) if s > 0 else -(BX - 0.32) * s, s * (BY + 0.08), Z0 + 0.2, ZE - 0.15,
                      w=0.42, rungs=6, mc=WHITE, rail=0.035)

    # ------------------------------------------------------------ underframe
    P.append(A.bx('centre_sill', (2 * BX - 0.2, 0.55, 0.3), (0, 0, Z0 - 0.15), INK, open=('+z',)))
    for e in (-1, 1):
        P.append(A.bx(f'bolster{e}', (0.5, 2 * BY - 0.2, 0.22), (e * TRUCK_X, 0, Z0 - 0.11), INK, open=('+z',)))
        P += A.truck(f'truck{e}', e * TRUCK_X, R=0.42, wheelbase=1.75, frame_y=0.95, lite=True)
        P += A.coupler(f'coupler{e}', e * 6.0, e, z=0.9)
        # end platform + brake wheel at the +X end
        P.append(A.bx(f'platform{e}', (0.3, 1.2, 0.06), (e * (BX + 0.1), 0, Z0 - 0.02), INK))
    P.append(A.cy('brake_wheel', 0.24, 0.05, (BX + 0.12, 0.45, 2.95), INK, segs=10, rot=(0, 90, 0)))
    P.append(A.bx('brake_shaft', (0.05, 0.05, 1.7), (BX + 0.1, 0.45, 2.05), INK, open=('-z', '+z')))
    for e in (-1, 1):
        P += A.ladder(f'endlad{e}', e * (BX + 0.08), -0.85, Z0 + 0.2, ZE - 0.15, w=0.42, rungs=6, mc=WHITE,
                      rail=0.035, facing='x')

    A.report(P, 'lod0')
    A.tag()
    gb.ao.bake(P, rays=40, dist=0.9, strength=0.55)
    mesh.join(P, 'lod0')
    gb.anchor('couple_front', (-6.0, 0, 0.9))
    gb.anchor('couple_rear', (6.0, 0, 0.9))
    gb.collider(0, (0, 0, 1.78), (6.0, 1.42, 1.6))
