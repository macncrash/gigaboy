"""house_ranch_b — 1970s L-shaped ranch with a street-facing two-car garage.

12.7 m wide. A 7 m deep side-gabled living wing on the left (low 5:12 roof)
meets a front-gabled garage wing on the right that pushes 2.4 m closer to
the street; the porch sits in the crook of the L under a shed roof on three
posts. Brick wainscot all round, wide lap siding above, big picture window
(breakable `window_pane`) on the living wing, two-car sectional door under
the garage gable, driveway in front of it. Chimney through the back slope,
side door and patio door at the back.

Variants: var_garage_door_b (carriage-house doors over the sectional),
var_shutters, var_solar (array on the garage's right slope), var_ac,
var_planter (brick planter + shrubs under the picture window).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402
import _a3_kit as A3  # noqa: E402

X0, XG, X1 = -6.3, 0.6, 6.4          # left wall, living/garage split, right wall
YG, YM, Y1 = 1.0, 3.4, 10.4          # garage front, living front, back
FLOOR = 0.3
PLATE = 2.9
WAIN = 0.95
GX, GW, GH = 3.5, 4.9, 2.2
DOOR_X = -1.2
PW_X = -4.3


def wain(name, a, b, face, z1=WAIN, lod=0):
    """Brick wainscot slab along a wall segment a..b (world (x, y))."""
    (ax, ay), (bx, by) = a, b
    t = 0.09
    F = K.frame(((ax + bx) / 2, (ay + by) / 2, 0), face)
    L = abs(bx - ax) + abs(by - ay)
    p = [K.box(name, (L + (0.18 if face in ('left', 'right') else 0.0), t, z1), (0, -t / 2, z1 / 2), F, B.BRICK,
               bevel=0 if lod else 0.012, open=('+y', '-z'))]
    if not lod:
        p.append(K.box(f'{name}_cap', (L + 0.04, t + 0.06, 0.06), (0, -t / 2 - 0.02, z1 + 0.03), F, B.CONCRETE, bevel=0.01,
                       open=('+y',)))
    return p


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    pts = [(X0, YM), (XG, YM), (XG, YG), (X1, YG), (X1, Y1), (X0, Y1)]
    S += A3.siding_poly('walls', pts, 0.0, PLATE, board=0.26, lod=lod)
    P += S
    P += A3.corner_posts('corner', pts, WAIN + 0.06, PLATE - 0.3, idx=[0, 2, 3, 4, 5], lod=lod)
    # wainscot segments (gaps for the front door and garage door)
    segs = [('wF0', (X0, YM), (DOOR_X - 0.7, YM), 'front'), ('wF1', (DOOR_X + 0.7, YM), (XG, YM), 'front'),
            ('wGL', (XG, YG), (XG, YM), 'left'), ('wG0', (XG, YG), (GX - GW / 2 - 0.16, YG), 'front'),
            ('wG1', (GX + GW / 2 + 0.16, YG), (X1, YG), 'front'), ('wR0', (X1, YG), (X1, 6.3), 'right'),
            ('wR1', (X1, 7.5), (X1, Y1), 'right'), ('wB0', (X0, Y1), (-3.3, Y1), 'back'), ('wB1', (-0.6, Y1), (X1, Y1), 'back'),
            ('wL', (X0, YM), (X0, Y1), 'left')]
    for n, a, b, f in segs:
        P += wain(n, a, b, f, lod=lod)
    # roofs: living wing side gable + garage front gable
    gm = K.gable_roof('roofM', X0, XG, YM, Y1, PLATE, PLATE + 0.12 + 3.5 * 0.42, axis='X', eave=0.55, rake=0.35, tails=0,
                      brackets=False, vent=True, lod=lod)
    P += gm
    S += [o for o in gm if '_gable_' in o.name]
    GM = B.Gable(X0, XG, YM, Y1, PLATE, PLATE + 0.12 + 3.5 * 0.42, 'X', 0.55, 0.35)
    gg = K.gable_roof('roofG', XG, X1, YG, Y1, PLATE, PLATE + 0.12 + 2.9 * 0.4, axis='Y', eave=0.4, rake=0.4, tails=0,
                      brackets=False, vent=True, ends=('lo', 'hi'), lod=lod)
    P += gg
    S += [o for o in gg if '_gable_' in o.name]
    GG = B.Gable(XG, X1, YG, Y1, PLATE, PLATE + 0.12 + 2.9 * 0.4, 'Y', 0.4, 0.4)
    P += B.gable_gutters('gutM', GM, pipes=[(1, X0 + 0.15), (-1, X0 + 0.15)], lod=lod)
    P += B.gable_gutters('gutG', GG, sides=(1,), pipes=[(1, YG + 0.3), (1, Y1 - 0.3)], lod=lod)
    P += B.courses('crsM', GM, step=0.7, lod=lod)
    P += B.courses('crsG', GG, step=0.7, lod=lod)
    P += B.box_vent('tv0', GM, 1, 1.6, -4.6, lod=lod)
    P += B.pipe_vent('stack', -1.0, 8.6, GM.ztop(8.6 - (YM + Y1) / 2), lod=lod)
    P += B.ridge_chimney('chim', -2.6, 8.4, GM.ztop(8.4 - (YM + Y1) / 2) - 0.4, GM.ridge_z + 0.75, w=1.1, d=0.6, lod=lod)

    # porch in the crook: slab, step, shed roof on three posts
    px0 = -3.7
    P.append(K.box('pslab', (XG - px0, YM - 0.7, FLOOR), ((px0 + XG) / 2, (0.7 + YM) / 2, FLOOR / 2), mc=B.CONCRETE,
                   bevel=0 if lod else 0.015, open=('-z',)))
    st, _ = B.steps('pstep', DOOR_X, 0.7, FLOOR, 2, w=1.6, lod=lod)
    P += st
    zr0, zr1 = 2.45, 2.95
    prof = [(0.55, zr0 + 0.12), (YM - 0.3, zr1 + 0.12), (YM - 0.3, zr1), (0.55, zr0)]
    P.append(K.prism('proof', prof, XG - px0 + 0.4, ((px0 + XG) / 2 - 0.2, 0, 0), mc=K.ROOF, axis='X',
                     bevel=0 if lod else 0.015))
    P.append(K.box('pfascia', (XG - px0 + 0.44, 0.06, 0.22), ((px0 + XG) / 2 - 0.2, 0.52, zr0 + 0.02), mc=K.TRIM,
                   bevel=0 if lod else 0.01))
    for i, x in enumerate((px0 + 0.1, DOOR_X + 1.0, XG - 0.2)):
        P.append(K.box(f'ppost{i}', (0.14, 0.14, zr0 - FLOOR + 0.05), (x, 0.85, (zr0 + FLOOR) / 2), mc=K.TRIM,
                       bevel=0 if lod else 0.012, open=('-z',)))
    P += K.door('door', (DOOR_X, YM, FLOOR), 'front', color='door.yellow', lites=3, lod=lod)
    if not lod:
        P.append(K.box('slite', (0.32, 0.03, 1.9), (DOOR_X - 0.78, YM - B.LIP - 0.01, FLOOR + 1.0), mc=B.GLASS, open=('+y',)))
    lamp_at = (DOOR_X + 0.85, YM, FLOOR + 1.7)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.lamp('lampG', (XG, 2.1, 1.9), 'left', lod=lod)
    P += K.plaque('num', (XG, 2.8, 1.8), 'left', lod=lod)
    P.append(K.box('mat', (0.9, 0.5, 0.025), (DOOR_X, YM - 0.4, FLOOR + 0.012), mc=B.WOOD, open=('-z',)))
    P += K.planter('pot', (XG - 0.45, YM - 0.5, FLOOR), flowers='flower.red', rng=rng, lod=lod)

    # picture window on the living wing, small window at the left end
    pw, panes = B.A2.picture_window('pic', (PW_X, YM, 1.05), 'front', w=2.7, h=1.45, side=0.55, lod=lod)
    P += pw
    H.panes += panes
    P += K.window('winF', (-2.35, YM, 1.3), 'front', w=0.7, h=1.1, upper=0, meeting=0.5, lod=lod)
    # garage: two-car sectional door, gable vent
    P += B.A9.garage_door('gdoor', (GX, YG, 0.0), 'front', w=GW, h=GH, rows=4, lod=lod)
    P += K.lamp('lampG2', (X1 - 0.35, YG, 2.0), 'front', lod=lod)
    # right side: side door + window; left end: two windows
    P += K.door('sdoor', (X1, 6.9, 0.0), 'right', w=0.85, color='door.navy', lites=1, lod=lod)
    P += K.window('winR', (X1, 9.0, 1.3), 'right', w=0.8, h=0.8, upper=0, meeting=0, lod=lod)
    for i, y in enumerate((5.0, 8.6)):
        P += K.window(f'winL{i}', (X0, y, 1.25), 'left', w=1.1, h=1.1, upper=0, meeting=0.5, lod=lod)
    # back: patio slider + windows + patio slab
    P += K.window('slider', (-1.95, Y1, FLOOR + 0.05), 'back', w=2.1, h=2.0, upper=0, meeting=0, lod=lod)
    if not lod:
        P.append(K.box('slider_mull', (0.06, 0.06, 2.0), (-1.95, Y1 + B.LIP + 0.03, FLOOR + 1.05), mc=K.TRIM))
    P.append(K.box('patio', (4.2, 2.6, 0.12), (-2.2, Y1 + 1.3, 0.06), mc=B.PAVE, bevel=0 if lod else 0.01, open=('-z',)))
    for i, (x, w) in enumerate(((-5.0, 1.3), (1.6, 0.7), (4.2, 1.1))):
        P += K.window(f'winB{i}', (x, Y1, 1.25), 'back', w=w, h=1.1 if w > 1 else 0.7, upper=0, meeting=0.5, lod=lod)
    P += B.meter('meter', (X1, 4.3, 0), 'right', lod=lod)
    P += B.hose_reel('hose', (X0, 6.8, 0), 'left', lod=lod)
    P += B.shrub('shr0', (-6.1, YM - 0.45, 0), r=0.32, rng=rng, lod=lod)
    P += B.shrub('shr1', (-2.45, YM - 0.45, 0), r=0.34, rng=rng, flowers='flower.yellow', lod=lod)
    P += B.shrub('shr2', (X1 - 0.1, YG - 0.45, 0), r=0.4, rng=rng, lod=lod)

    if not lod:
        # carriage-house doors layered on the sectional
        cd = []
        for k in (-1, 1):
            x = GX + k * GW / 4
            cd.append(K.box(f'cd_slab{k}', (GW / 2 - 0.06, 0.05, GH - 0.04), (x, YG - B.LIP - 0.035, GH / 2), mc=B.WOOD,
                            bevel=0.01, open=('+y',)))
            for r, z in enumerate((0.55, 1.15)):
                cd.append(K.box(f'cd_x{k}{r}', (GW / 2 - 0.3, 0.03, 0.08), (x, YG - B.LIP - 0.07, z), mc=('M_Base', 'wood.deck'),
                                open=('+y',)))
            for j in range(3):
                cd.append(K.box(f'cd_l{k}{j}', (0.5, 0.03, 0.42), (x + (j - 1) * 0.68, YG - B.LIP - 0.07, GH - 0.42),
                                mc=B.GLASS, open=('+y',)))
            cd.append(K.box(f'cd_h{k}', (0.05, 0.05, 0.3), (GX + k * 0.25, YG - B.LIP - 0.09, 1.0), mc=B.STEEL))
        H.var('garage_door_b', cd)
        sh = B.shutters('shP', (PW_X, YM, 1.05), 'front', 3.0, 1.5, louvres=True)
        H.var('shutters', sh)
        H.var('solar', B.solar('pv', GG, 1, 3.0, 8.6, 0.5, 2.5))
        H.var('ac', B.condenser('ac', (-4.6, Y1, 0), 'back'))
        pl = []
        x0, x1 = PW_X - 1.45, PW_X + 1.45
        pl.append(K.box('pl_wall', (x1 - x0, 0.55, 0.45), ((x0 + x1) / 2, YM - 0.39, 0.225), mc=B.BRICK, bevel=0.015,
                        open=('+y', '-z')))
        pl.append(K.box('pl_cap', (x1 - x0 + 0.06, 0.6, 0.06), ((x0 + x1) / 2, YM - 0.39, 0.48), mc=B.CONCRETE, bevel=0.012,
                        open=('-z',)))
        for i, x in enumerate((x0 + 0.5, (x0 + x1) / 2, x1 - 0.5)):
            pl += B.shrub(f'pl_s{i}', (x, YM - 0.4, 0.4), r=0.3, rng=rng, flowers='flower.pink' if i == 1 else None)
        H.var('planter', pl)

    H.anchors = {
        'porch': (DOOR_X, 0.55, FLOOR / 2),
        'door': (DOOR_X, YM, FLOOR),
        'window': (PW_X, 2.4, 0.0),
        'mailbox': (-5.4, -1.4, 0.0),
        'driveway': (GX, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (-0.4, 2.3, FLOOR),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.teal', 'trim.white', 'roof.charcoal'))
