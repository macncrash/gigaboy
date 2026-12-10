"""house_splitlevel_b — 1970s raised ranch / split-foyer.

10.8 m wide, 8 m deep box on two levels: a brick lower level with the
one-car garage tucked UNDER the house on the left, lap-sided upper level
that cantilevers 0.45 m over the garage. The entry is at mid-level: a
concrete landing 1.3 m up, reached by a side-running flight with iron rails,
under a small front gable and a flat canopy. Low 4:12 side-gable roof,
upstairs picture window (breakable `window_pane`) right, exterior brick
chimney on the right end, driveway left into the garage.

Variants: var_deck (rear deck off the upper level, stairs down),
var_shutters, var_ac, var_satdish, var_boxes (window boxes upstairs left).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402
import _a3_kit as A3  # noqa: E402

X0, X1, Y0, Y1 = -5.2, 5.6, 2.0, 10.0
YC, XC = 1.55, -0.7                 # cantilever front line, its right end
ZU = 2.6                            # upper floor
PLATE = ZU + 2.5
LAND = 1.3                          # entry landing height
DOOR_X = 0.6
GX, GW = -3.2, 3.0
PIC_X = 3.4


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    P += K.siding_bands('lower', X0, X1, Y0, Y1, 0.0, ZU, lod=1, mc=B.BRICK)
    pts = [(X0, YC), (XC, YC), (XC, Y0), (X1, Y0), (X1, Y1), (X0, Y1)]
    S += A3.siding_poly('upper', pts, ZU - 0.1, PLATE, board=0.24, lod=lod)
    P += S
    P += A3.corner_posts('corner', pts, ZU, PLATE - 0.25, idx=[0, 1, 3, 4, 5], lod=lod)
    P.append(K.box('canti', (XC - X0, Y0 - YC, 0.06), ((X0 + XC) / 2, (YC + Y0) / 2, ZU - 0.07), mc=K.TRIM, open=('+z',)))
    if not lod:
        P += A3.ring_poly('band', pts, ZU - 0.16, ZU + 0.06, out=0.04)
        P += K.trim_ring('brickcap', X0, X1, Y0, Y1, 0.0, 0.1, out=0.03, mc=B.CONCRETE)
    eave, rake = 0.5, 0.4
    ridge = PLATE + 0.12 + (Y1 - YC) / 2 * 0.33
    roof = K.gable_roof('roof', X0, X1, YC, Y1, PLATE, ridge, axis='X', eave=eave, rake=rake, tails=0, brackets=False,
                        vent=True, lod=lod)
    P += roof
    S += [o for o in roof if '_gable_' in o.name]
    G = B.Gable(X0, X1, YC, Y1, PLATE, ridge, 'X', eave, rake)
    P += B.gable_gutters('gut', G, pipes=[(1, X0 + 0.15), (-1, X1 - 0.15)], lod=lod)
    P += B.courses('crs', G, step=0.75, lod=lod)
    P += B.box_vent('tv', G, -1, 2.0, -2.0, lod=lod)
    P += B.pipe_vent('stack', 1.2, 7.5, G.ztop(7.5 - (YC + Y1) / 2), lod=lod)
    # small front gable over the entry, flat canopy over the door
    xg = K.gable_roof('xg', DOOR_X - 1.3, DOOR_X + 1.3, Y0, Y0 + 2.2, PLATE, PLATE + 0.12 + 1.3 * 0.85, axis='Y', eave=0.3,
                      rake=0.35, tails=0, brackets=False, vent=True, ends=('lo',), lod=lod)
    P += xg
    S += [o for o in xg if '_gable_' in o.name]
    P += B.A8.canopy('canopy', DOOR_X, Y0, LAND + 2.35, w=2.0, d=1.1, lod=lod)
    # chimney on the right end
    P += K.chimney('chim', (X1, 6.4, 0), 'right', top=ridge + 0.6, shoulder=PLATE - 0.6, lod=lod)

    # entry: landing at mid-level, flight running to the right
    lx0, lx1, ly0 = DOOR_X - 0.85, DOOR_X + 0.85, 0.45
    P.append(K.box('land', (lx1 - lx0, Y0 - ly0, LAND), (DOOR_X, (ly0 + Y0) / 2, LAND / 2), mc=B.CONCRETE,
                   bevel=0 if lod else 0.015, open=('+y', '-z')))
    st, run = B.steps('step', lx1, (ly0 + Y0) / 2 - 0.25, LAND, 6, w=1.05, tread=0.27, axis='+x', lod=lod)
    P += st
    if not lod:
        P.append(K.box('mat', (0.85, 0.5, 0.025), (DOOR_X, Y0 - 0.4, LAND + 0.012), mc=B.WOOD, open=('-z',)))
        # iron rails: landing front + along the flight (outer side)
        P += B.A8.rail_run('railF', (lx0 + 0.05, ly0 + 0.05), (lx1 - 0.05, ly0 + 0.05), LAND, h=0.9, spacing=0.14)
        P += B.A8.rail_run('railL', (lx0 + 0.05, ly0 + 0.05), (lx0 + 0.05, Y0 - 0.1), LAND, h=0.9, spacing=0.14)
        ya = ly0 + 0.03
        za, zb = LAND + 0.9, 0.22 + 0.9
        P.append(B.seg('railS', (lx1, ya, za), (lx1 + run, ya, zb), 0.05, 0.05, B.STEEL))
        for i in range(1, 6):
            t = i / 6
            x = lx1 + run * t
            zt = za + (zb - za) * t
            ztop = LAND - (LAND / 6) * (i + 0.5)
            P.append(K.box(f'railSp{i}', (0.03, 0.03, zt - ztop), (x, ya, (zt + ztop) / 2), mc=B.STEEL, open=('-z', '+z')))
    P += K.door('door', (DOOR_X, Y0, LAND), 'front', color='door.navy', lites=3, lod=lod)
    lamp_at = (DOOR_X - 0.8, Y0, LAND + 1.65)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (DOOR_X + 0.8, Y0, LAND + 1.7), 'front', lod=lod)
    P += K.window('stair', (DOOR_X, Y0, LAND + 2.65), 'front', w=1.0, h=0.55, upper=0, meeting=0, lod=lod)

    # garage under the cantilever
    P += B.A2.garage_door('gdoor', (GX, Y0, 0.0), 'front', w=GW, h=2.1, rows=4, cols=4, lod=lod)
    P += K.lamp('glamp', (GX + GW / 2 + 0.35, Y0, 1.9), 'front', lod=lod)
    # upstairs: two windows over the garage, picture window right
    wz = ZU + 0.8
    for i, x in enumerate((-4.2, -2.0)):
        P += K.window(f'upF{i}', (x, YC, wz), 'front', w=1.0, h=1.3, upper=0, meeting=0.5, lod=lod)
    pw, panes = B.A2.picture_window('pic', (PIC_X, Y0, ZU + 0.65), 'front', w=2.6, h=1.45, side=0.5, lod=lod)
    P += pw
    H.panes += panes
    P += K.window('lowF', (PIC_X, Y0, 1.05), 'front', w=1.5, h=0.85, upper=0, meeting=0, lod=lod)
    # sides + back
    for f, x in (('left', X0), ('right', X1)):
        for i, y in enumerate((3.6, 8.6)):
            P += K.window(f'{f}u{i}', (x, y, wz), f, w=0.9, h=1.2, upper=0, meeting=0.5, lod=lod)
    P += K.window('leftl', (X0, 8.0, 1.2), 'left', w=0.9, h=0.7, upper=0, meeting=0, lod=lod)
    P += K.window('slider', (-1.2, Y1, ZU + 0.05), 'back', w=1.9, h=2.05, upper=0, meeting=0, lod=lod)
    for i, x in enumerate((-4.0, 2.2, 4.3)):
        P += K.window(f'bu{i}', (x, Y1, wz), 'back', w=1.0, h=1.2, upper=0, meeting=0.5, lod=lod)
    P += K.door('bdoor', (2.4, Y1, 0.0), 'back', w=0.9, color='door.red', lites=1, lod=1)
    P += K.window('bl', (-3.6, Y1, 1.1), 'back', w=1.3, h=0.8, upper=0, meeting=0, lod=lod)
    P += B.meter('meter', (X0, 6.0, 0), 'left', lod=lod)
    P += B.hose_reel('hose', (X1, 9.0, 0), 'right', lod=lod)
    P += B.shrub('shr0', (4.6, Y0 - 0.5, 0), r=0.5, rng=rng, lod=lod)
    P += B.shrub('shr1', (2.2, Y0 - 0.45, 0), r=0.4, rng=rng, flowers='flower.pink', lod=lod)
    P += B.walk('walk', DOOR_X + 1.9, 0.0, 0.5, w=1.1, lod=lod)

    if not lod:
        # rear deck off the slider
        dk = []
        dz = ZU - 0.05
        dx0, dx1, dy1 = -3.4, 1.0, Y1 + 2.8
        dk.append(K.box('dk_floor', (dx1 - dx0, dy1 - Y1, 0.12), ((dx0 + dx1) / 2, (Y1 + dy1) / 2, dz - 0.06), mc=B.WOOD,
                        bevel=0.01))
        dk.append(K.box('dk_joist', (dx1 - dx0, 0.08, 0.25), ((dx0 + dx1) / 2, dy1 - 0.04, dz - 0.24), mc=B.WOOD))
        for i, x in enumerate((dx0 + 0.1, (dx0 + dx1) / 2, dx1 - 0.1)):
            dk.append(K.box(f'dk_post{i}', (0.14, 0.14, dz - 0.1), (x, dy1 - 0.12, (dz - 0.1) / 2), mc=B.WOOD, open=('-z',)))
        dk += B.wood_rail('dk_rb', (dx0 + 0.05, dy1 - 0.05), (dx1 - 1.0, dy1 - 0.05), dz, h=0.95, spacing=0.2, mc=B.WOOD)
        dk += B.wood_rail('dk_rl', (dx0 + 0.05, Y1 + 0.1), (dx0 + 0.05, dy1 - 0.05), dz, h=0.95, spacing=0.2, mc=B.WOOD)
        # stairs down to the yard along the right edge
        sx = dx1 - 0.5
        n = 9
        for i in range(1, n):
            z = dz - i * dz / n
            dk.append(K.box(f'dk_st{i}', (0.9, 0.26, 0.05), (sx, dy1 + i * 0.25, z), mc=B.WOOD))
        L = (n - 1) * 0.25
        for k in (-1, 1):
            dk.append(B.seg(f'dk_str{k}', (sx + k * 0.45, dy1, dz - 0.1), (sx + k * 0.45, dy1 + L + 0.2, 0.13), 0.05, 0.25,
                            B.WOOD))
        H.var('deck', dk)
        sh = []
        for i, x in enumerate((-4.2, -2.0)):
            sh += B.shutters(f'sh{i}', (x, YC, wz), 'front', 1.2, 1.35, louvres=True)
        H.var('shutters', sh)
        H.var('ac', B.condenser('ac', (X1, 3.5, 0), 'right'))
        H.var('satdish', B.sat_dish('dish', (X1, 8.4, PLATE - 0.3), 'right'))
        bx = []
        for i, x in enumerate((-4.2, -2.0)):
            bx += B.A8.window_box(f'wb{i}', (x, YC, wz - 0.12), 'front', w=1.1, flowers=('flower.red', 'flower.white')[i])
        H.var('boxes', bx)

    H.anchors = {
        'porch': (DOOR_X, 0.55, LAND),
        'door': (DOOR_X, Y0, LAND),
        'window': (PIC_X, 1.6, 0.0),
        'mailbox': (-1.0, -1.4, 0.0),
        'driveway': (GX, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (DOOR_X - 0.4, 1.1, LAND),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.sky', 'trim.white', 'roof.slate'))
