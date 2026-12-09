"""veh_train_loco — chunky North-American road-switcher diesel.

The train runs along X: the loco is long in X, centred on the origin, nose
(short hood, cab, headlight, hazard chevrons, cow-catcher) at -X — the
direction the game sweeps the train (+X -> -X). Wheels ride rails 1.435 m
apart: their treads touch z = 0.18, the top of prop_rail_segment, so place
the loco at the same origin as the track (y = 0 three.js).

Paint A (M_CarPaint) = body: short hood, cab, long hood. Fixed colours:
ink frame/trucks/fuel tank, white cab roof, safety-yellow handrails, steps
and chevrons, chrome horn.

Anchors: headlight (front lamp face, beam along -X), ditch_L/ditch_R,
taillight (rear hood lamp), couple_front/couple_rear (coupler faces; chain
cars so their couplers touch).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
from mathutils import Vector as V  # noqa: E402
import _a5_kit as A  # noqa: E402

PAINT = ('M_CarPaint', 'hazard.orange')
INK = ('M_Base', 'ink')
STEEL = ('M_Base', 'metal.steel')
YEL = ('M_Base', 'hazard.yellow')
WHITE = ('M_Base', 'trim.white')
GLASS = ('M_Glass', 'glass.dark')
CHROME = ('M_Metal', 'metal.chrome')

DECK_X = 6.62           # deck half length
DECK_Y = 1.40           # deck half width (2.8)
DECK_Z0, DECK_Z1 = 1.26, 1.56
HOOD_Y = 0.93
HOOD_Z = 3.30
HOOD_X0, HOOD_X1 = -2.55, 6.50
CAB_X0, CAB_X1 = -4.95, -2.55
CAB_Y = 1.34
CAB_Z = 3.70
NOSE_X0 = -6.50
NOSE_Z = 2.80
TRUCK_X = 4.45
Z = V((0, 0, 1))


def side_u(n):
    """Horizontal decal axis for a vertical face with outward normal n."""
    return Z.cross(V(n))


def build(ctx):
    P = []
    # ------------------------------------------------------------ underframe
    deck = A.bx('deck', (2 * DECK_X, 2 * DECK_Y, DECK_Z1 - DECK_Z0), (0, 0, (DECK_Z0 + DECK_Z1) / 2), INK, bevel=0.03)
    P.append(deck)
    # reflective sill stripe + end beams with hazard stripes
    for s in (-1, 1):
        n = V((0, s, 0))
        P.append(A.decal_rect(f'sill{s}', (0, s * DECK_Y, DECK_Z0 + 0.12), side_u(n), Z, 2 * DECK_X - 0.5, 0.08,
                              YEL, lift=0.006))
    for e in (-1, 1):
        x = e * DECK_X
        n = V((e, 0, 0))
        u = side_u(n)
        o = V((x, 0, DECK_Z0 + 0.03)) - u * (DECK_Y - 0.05)
        P += A.stripe_decals(f'beam{e}', o, u, Z, 2 * DECK_Y - 0.1, DECK_Z1 - DECK_Z0 - 0.06, band=0.16, slope=0.9,
                             chevron=True, lift=0.008)
    # fuel tank + air reservoirs
    tank = [(-2.35, 0.78), (-2.25, 0.62), (-2.05, 0.55), (2.05, 0.55), (2.25, 0.62), (2.35, 0.78), (2.35, DECK_Z0),
            (-2.35, DECK_Z0)]
    P.append(A.rprism_x('tank', tank, 2.2, (0, 0, 0), STEEL, round_r=0.08, round_segs=2, bevel=0.0))
    for s in (-1, 1):
        P.append(A.decal_rect(f'tank_band{s}', (0, s * 1.1, 0.95), side_u((0, s, 0)), Z, 4.4, 0.06, YEL, lift=0.006))
        P.append(A.cy(f'filler{s}', 0.07, 0.06, (1.7, s * 1.12, 1.05), ('M_Metal', 'metal.aluminium'), segs=8,
                      rot=(90, 0, 0), open=('-z',) if s < 0 else ('+z',)))
    # trucks
    for e in (-1, 1):
        P += A.truck(f'truck{e}', e * TRUCK_X, R=0.46, wheelbase=1.95)
    # pilots: cow-catcher plow + couplers
    for e in (-1, 1):
        xb = e * DECK_X
        tip = e * (DECK_X + (0.36 if e < 0 else 0.22))
        plow = [(xb, -1.25), (xb, 1.25), (tip, 0.55), (tip, -0.55)]
        if e > 0:
            plow = plow[::-1]
        pl = mesh.prism(f'plow{e}', [(x, y) for x, y in plow], 0.62, (0, 0, 0.62), mat=STEEL[0], color=STEEL[1],
                        axis='Z')
        P.append(mesh.finalize(pl, bevel=0.025, sharp_deg=30))
        for k, zz in enumerate((0.45, 0.62, 0.79)):
            # cow-catcher slats: yellow bars across the front of the plow
            P.append(A.bx(f'slat{e}{k}', (0.05, 1.2, 0.05), (tip + e * 0.02, 0, zz), YEL, open=('-y', '+y')))
        P += A.coupler(f'coupler{e}', e * 7.0, e, z=0.98)
    # walkway steps at the four corners
    for e in (-1, 1):
        for s in (-1, 1):
            P += A.ladder(f'step{e}{s}', e * (DECK_X - 0.45), s * (DECK_Y - 0.03), 0.42, DECK_Z0, w=0.46, rungs=2,
                          mc=YEL, rail=0.04)

    # ------------------------------------------------------------ superstructure
    hr = 0.10
    hood_prof = [(-HOOD_Y, DECK_Z1 - 0.02), (HOOD_Y, DECK_Z1 - 0.02), (HOOD_Y, HOOD_Z - hr * 1.4),
                 (HOOD_Y - hr * 0.4, HOOD_Z - hr * 0.4), (HOOD_Y - hr * 1.4, HOOD_Z),
                 (-HOOD_Y + hr * 1.4, HOOD_Z), (-HOOD_Y + hr * 0.4, HOOD_Z - hr * 0.4), (-HOOD_Y, HOOD_Z - hr * 1.4)]
    P.append(A.rprism_y('hood', hood_prof, HOOD_X1 - HOOD_X0, ((HOOD_X0 + HOOD_X1) / 2, 0, 0), PAINT,
                        round_r=0.07, round_segs=2, bevel=0.0, cuts=(2.4,)))
    cr = 0.16
    cab_prof = [(-CAB_Y, DECK_Z1 - 0.02), (CAB_Y, DECK_Z1 - 0.02), (CAB_Y, CAB_Z - cr), (CAB_Y - cr * 0.35, CAB_Z - cr * 0.3),
                (CAB_Y - cr, CAB_Z), (-CAB_Y + cr, CAB_Z), (-CAB_Y + cr * 0.35, CAB_Z - cr * 0.3), (-CAB_Y, CAB_Z - cr)]
    P.append(A.rprism_y('cab', cab_prof, CAB_X1 - CAB_X0, ((CAB_X0 + CAB_X1) / 2, 0, 0), PAINT, round_r=0.06,
                        round_segs=2, bevel=0.0, cuts=(2.6,)))
    # white roof cap with a slight overhang + rain gutters
    roof_prof = [(-CAB_Y - 0.03, CAB_Z - 0.10), (CAB_Y + 0.03, CAB_Z - 0.10), (CAB_Y + 0.03, CAB_Z - 0.05),
                 (CAB_Y - cr + 0.05, CAB_Z + 0.07), (-CAB_Y + cr - 0.05, CAB_Z + 0.07), (-CAB_Y - 0.03, CAB_Z - 0.05)]
    P.append(A.rprism_y('cab_roof', roof_prof, CAB_X1 - CAB_X0 + 0.08, ((CAB_X0 + CAB_X1) / 2, 0, 0), WHITE,
                        round_r=0.03, round_segs=1, bevel=0.0))
    # short hood / nose with a raked top front
    nose = [(NOSE_X0, DECK_Z1 - 0.02), (CAB_X0 + 0.05, DECK_Z1 - 0.02), (CAB_X0 + 0.05, NOSE_Z),
            (NOSE_X0 + 0.38, NOSE_Z), (NOSE_X0, NOSE_Z - 0.26)]
    P.append(A.rprism_x('nose', nose, 2 * HOOD_Y, (0, 0, 0), PAINT, round_r=0.07, round_segs=2, bevel=0.0))

    # nose front: chevrons below the headlight, number boards, headlight, bell
    n = V((-1, 0, 0))
    u = side_u(n)
    W = 2 * HOOD_Y - 0.14
    o = V((NOSE_X0, 0, DECK_Z1 + 0.06)) - u * (W / 2)
    P.append(A.decal_rect('nose_back', V((NOSE_X0, 0, DECK_Z1 + 0.06 + 0.35)), u, Z, W, 0.70, INK, lift=0.006))
    P += A.stripe_decals('nose', o, u, Z, W, 0.70, band=0.17, slope=0.8, chevron=True, lift=0.012)
    P.append(A.bx('lamp_box', (0.12, 0.62, 0.30), (NOSE_X0 - 0.04, 0, 2.30), INK, bevel=0.03))
    for s in (-1, 1):
        P.append(A.cy(f'head{s}', 0.10, 0.06, (NOSE_X0 - 0.10, s * 0.15, 2.30), ('M_Emit', 'emit.headlight'), segs=10,
                      rot=(0, 90, 0), open=('+z',)))
        # number boards at the nose shoulders
        P.append(A.bx(f'numboard{s}', (0.06, 0.34, 0.16), (NOSE_X0 + 0.01, s * 0.62, 2.40), WHITE, open=('+x',)))
        for k in range(3):
            P.append(A.decal_rect(f'num{s}{k}', (NOSE_X0 - 0.025, s * 0.62 + (k - 1) * 0.09, 2.40), u, Z, 0.045, 0.10,
                                  INK, lift=0.0))
        # ditch lights on the pilot
        P.append(A.bx(f'ditch_box{s}', (0.10, 0.20, 0.20), (-DECK_X - 0.02, s * 1.05, DECK_Z1 + 0.14), INK, bevel=0.02))
        P.append(A.cy(f'ditch{s}', 0.07, 0.05, (-DECK_X - 0.07, s * 1.05, DECK_Z1 + 0.14), ('M_Emit', 'emit.headlight'),
                      segs=8, rot=(0, 90, 0), open=('+z',)))
    gb.anchor('headlight', (NOSE_X0 - 0.14, 0, 2.30))
    gb.anchor('ditch_L', (-DECK_X - 0.11, 1.05, DECK_Z1 + 0.14))
    gb.anchor('ditch_R', (-DECK_X - 0.11, -1.05, DECK_Z1 + 0.14))
    # nose door (toilet hatch) seams on the raked top + grab irons
    P.append(A.bx('nose_grab', (0.04, 0.9, 0.04), (NOSE_X0 - 0.06, 0, DECK_Z1 + 0.86), YEL, open=('-y', '+y')))

    # cab windows: front (over the nose), sides, rear (over the hood)
    for s in (-1, 1):
        # windscreens in ink frames
        c = V((CAB_X0 - 0.005, s * 0.62, 3.22))
        P.append(A.decal_rect(f'wsf{s}', c, side_u((-1, 0, 0)), Z, 0.98, 0.62, INK, lift=0.004))
        P.append(A.decal_rect(f'ws{s}', c, side_u((-1, 0, 0)), Z, 0.86, 0.50, GLASS, lift=0.012))
        # side windows: sliding + fixed
        y = s * CAB_Y
        nn = V((0, s, 0))
        for k, (xc, w) in enumerate(((-4.47, 0.70), (-3.42, 0.95))):
            P.append(A.decal_rect(f'sidef{s}{k}', (xc, y, 3.05), side_u(nn), Z, w + 0.12, 0.70, INK, lift=0.004))
            P.append(A.decal_rect(f'side{s}{k}', (xc, y, 3.05), side_u(nn), Z, w, 0.58, GLASS, lift=0.012))
        # sun visor over the side windows
        P.append(A.bx(f'visor{s}', (1.95, 0.12, 0.04), (-3.85, y + s * 0.06, 3.44), INK, open=()))
        # rear cab windows beside the hood
        P.append(A.decal_rect(f'rear{s}', (CAB_X1 + 0.005, s * 1.13, 3.0), side_u((1, 0, 0)), Z, 0.32, 0.55, GLASS,
                              lift=0.006))
        # cab side number + grab iron
        P.append(A.bx(f'cab_grab{s}', (0.04, 0.05, 0.9), (CAB_X1 - 0.12, y + s * 0.04, 2.2), YEL))
    # horn: three chrome trumpets on a bracket over the cab
    P.append(A.bx('horn_base', (0.16, 0.30, 0.10), (-3.35, 0.45, CAB_Z + 0.10), CHROME, open=('-z',)))
    for k, (dx, ln) in enumerate(((-1, 0.34), (1, 0.26), (-1, 0.22))):
        yy = 0.33 + k * 0.12
        P.append(A.cy(f'horn{k}', 0.035, ln, (-3.35 + dx * ln / 2, yy, CAB_Z + 0.20), CHROME, segs=8,
                      rot=(0, 90 * dx, 0), r_top=0.085, open=('+z',)))
    # cab air-conditioner on the roof
    P.append(A.bx('aircon', (0.75, 0.95, 0.20), (-4.25, -0.3, CAB_Z + 0.12), ('M_Base', 'metal.aluminium'), bevel=0.03,
                  open=('-z',)))
    P.append(A.decal_rect('aircon_grille', (-4.25, -0.3, CAB_Z + 0.221), V((1, 0, 0)), V((0, 1, 0)), 0.55, 0.7, INK,
                          lift=0.0))

    # long hood details: door seams, radiator grilles, fans, blister, stack
    for s in (-1, 1):
        y = s * HOOD_Y
        nn = V((0, s, 0))
        u = side_u(nn)
        for k, x in enumerate((-1.75, -0.85, 0.05, 0.95, 1.85, 2.75, 3.65)):
            P.append(A.decal_rect(f'seam{s}{k}', (x, y, 2.40), u, Z, 0.035, 1.45, INK, lift=0.006))
        for k, x in enumerate((-1.30, 0.50, 2.30)):
            P.append(A.decal_rect(f'latch{s}{k}', (x, y, 2.55), u, Z, 0.10, 0.05, CHROME, lift=0.009))
        # herald (white disc, ink arrow) followed by blocky "GIG" lettering;
        # laid out along u so it reads left-to-right on both sides
        c0 = V((1.7, y, 2.42))
        hc = c0 + u * -1.15
        disc = [hc + u * (0.42 * math.cos(math.radians(a))) + Z * (0.42 * math.sin(math.radians(a)))
                for a in range(0, 360, 30)]
        P.append(A.decal(f'herald{s}', disc, WHITE, lift=0.008))
        tri = [hc + u * -0.16 + Z * -0.20, hc + u * 0.24 + Z * 0.0, hc + u * -0.16 + Z * 0.20]
        P.append(A.decal(f'herald_arrow{s}', tri, INK, lift=0.014))
        for k, (du, dz, w, h) in enumerate(A.glyphs('GIG', 0.50, 0.10, 0.16)):
            P.append(A.decal_rect(f'gig{s}{k}', c0 + u * (-0.55 + du) + Z * dz, u, Z, w, h, WHITE, lift=0.008))
        # inertial filter grille high on the hood behind the cab
        P.append(A.decal_rect(f'filter{s}', (-2.0, y, 3.02), u, Z, 0.8, 0.32, INK, lift=0.008))
        for k in range(2):
            P.append(A.decal_rect(f'filterbar{s}{k}', (-2.0, y, 2.94 + k * 0.16), u, Z, 0.8, 0.04,
                                  ('M_Base', 'metal.aluminium'), lift=0.014))
        # radiator grille at the rear of the hood
        P.append(A.decal_rect(f'rad{s}', (5.20, y, 2.62), u, Z, 2.0, 1.05, INK, lift=0.008))
        for k in range(4):
            P.append(A.decal_rect(f'radbar{s}{k}', (5.20, y, 2.24 + k * 0.25), u, Z, 2.0, 0.05, ('M_Base', 'metal.aluminium'),
                                  lift=0.014))
    # roof: two radiator fans, dynamic-brake blister, exhaust stack
    for k, x in enumerate((4.65, 5.75)):
        P.append(A.cy(f'fan{k}', 0.40, 0.10, (x, 0, HOOD_Z + 0.03), INK, segs=12, open=('-z',)))
        P.append(A.decal_rect(f'fan_bar{k}a', (x, 0, HOOD_Z + 0.081), V((1, 0, 0)), V((0, 1, 0)), 0.76, 0.05,
                              ('M_Base', 'metal.aluminium'), lift=0.0))
        P.append(A.decal_rect(f'fan_bar{k}b', (x, 0, HOOD_Z + 0.082), V((0, 1, 0)), V((-1, 0, 0)), 0.76, 0.05,
                              ('M_Base', 'metal.aluminium'), lift=0.0))
    P.append(A.rprism_y('blister', [(-0.75, HOOD_Z - 0.05), (0.75, HOOD_Z - 0.05), (0.62, HOOD_Z + 0.16),
                                    (-0.62, HOOD_Z + 0.16)], 1.9, (1.6, 0, 0), PAINT, round_r=0.05, round_segs=1,
                        bevel=0.0))
    P.append(A.decal_rect('blister_grille', (1.6, 0, HOOD_Z + 0.161), V((1, 0, 0)), V((0, 1, 0)), 1.6, 1.0, INK, lift=0.004))
    P.append(A.bx('stack', (0.55, 0.22, 0.16), (-0.6, 0, HOOD_Z + 0.06), INK, bevel=0.03, open=('-z',)))
    # hood rear end: tail light + number board
    P.append(A.bx('tail_box', (0.08, 0.5, 0.22), (HOOD_X1 + 0.03, 0, 3.0), INK, bevel=0.02))
    P.append(A.cy('tail', 0.08, 0.05, (HOOD_X1 + 0.08, 0, 3.0), ('M_Emit', 'emit.headlight'), segs=8, rot=(0, 90, 0),
                  open=('-z',)))
    gb.anchor('taillight', (HOOD_X1 + 0.11, 0, 3.0))
    P.append(A.decal_rect('rear_back', (HOOD_X1, 0, 2.15), side_u((1, 0, 0)), Z, 2 * HOOD_Y - 0.14, 0.9, INK, lift=0.006))
    P += A.stripe_decals('rear', V((HOOD_X1, 0, 1.70)) - side_u((1, 0, 0)) * (HOOD_Y - 0.07), side_u((1, 0, 0)), Z,
                         2 * HOOD_Y - 0.14, 0.9, band=0.17, slope=0.8, chevron=True, lift=0.012)

    # handrails: front platform (around the nose) and the long-hood walkway
    rail_z = DECK_Z1 + 0.95
    rails = [[(CAB_X0 + 0.05, 1.33, rail_z), (-DECK_X + 0.06, 1.33, rail_z), (-DECK_X + 0.06, 0.55, rail_z)],
             [(-DECK_X + 0.06, -0.55, rail_z), (-DECK_X + 0.06, -1.33, rail_z), (CAB_X0 + 0.05, -1.33, rail_z)],
             [(CAB_X1 - 0.05, 1.33, rail_z), (DECK_X - 0.06, 1.33, rail_z), (DECK_X - 0.06, -1.33, rail_z),
              (CAB_X1 - 0.05, -1.33, rail_z)]]
    for k, pts in enumerate(rails):
        P.append(kv.tube(f'rail{k}', pts, 0.028, mat=YEL[0], color=YEL[1], segs=6, fillet=0.15, fillet_steps=2,
                         bevel=0.0))
    posts = [(-DECK_X + 0.06, 1.33), (-DECK_X + 0.06, -1.33), (-DECK_X + 0.06, 0.55), (-DECK_X + 0.06, -0.55),
             (-5.6, 1.33), (-5.6, -1.33)]
    for x in (-0.9, 1.9, 4.6, DECK_X - 0.06):
        posts += [(x, 1.33), (x, -1.33)]
    posts += [(DECK_X - 0.06, 0.0)]
    for k, (x, y) in enumerate(posts):
        P.append(A.bx(f'post{k}', (0.05, 0.05, rail_z - DECK_Z1), (x, y, (rail_z + DECK_Z1) / 2), YEL,
                      open=('-z', '+z')))

    A.report(P, 'lod0')
    A.tag()
    gb.ao.bake(P, rays=40, dist=0.9, strength=0.55)
    mesh.join(P, 'lod0')
    gb.anchor('couple_front', (-7.0, 0, 0.98))
    gb.anchor('couple_rear', (7.0, 0, 0.98))
    gb.collider(0, (0, 0, 1.95), (6.9, 1.4, 1.8))
