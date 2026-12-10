"""house_ranch_c — long, low 1950s ranch with a carport.

13.2 m of roof: a 9 m house on a slab (0.15 m) plus a 4.2 m carport on the
right, all under ONE very low (3:12) side-gable roof with deep 0.9 m eaves;
the carport end is an open gable carried on a beam and slim steel posts.
Left third is a brick bedroom wing with high ribbon windows; a 3.4 m
picture window (breakable `window_pane`) in the middle; the door with a
side lite opens off a long low stoop by the carport. Squat brick chimney,
patio slider at the back, gutters and downpipes.

Variants: var_storage (storage closet + shelves at the back of the
carport), var_planter (long brick planter under the picture window),
var_satdish, var_ac (window unit in the bedroom wing), var_lamppost.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402

X0, XC, X1 = -6.3, 2.4, 6.3           # house left, house right / carport left, carport right
Y0, Y1 = 1.4, 9.6
FLOOR = 0.15
PLATE = 2.65
HW = (Y1 - Y0) / 2
RIDGE = PLATE + 0.12 + HW * 0.25
EAVE, RAKE = 0.9, 0.42
XB = -3.6                             # brick wing / sided body split
PIC_X = -1.5
DOOR_X = 1.3


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    # walls: brick wing on the left, wide lap siding on the rest
    P += K.siding_bands('brick', X0, XB, Y0, Y1, 0.0, PLATE, lod=1, mc=B.BRICK)
    S += K.siding_bands('walls', XB, XC, Y0, Y1, FLOOR, PLATE, board=0.3, lod=lod)
    P += S
    P += K.foundation('found', XB, XC, Y0, Y1, height=FLOOR, out=0.03, lod=lod)
    if not lod:
        for i, (y, f) in enumerate(((Y0, 'front'), (Y1, 'back'))):
            F = K.frame((XB, y, 0), f)
            P.append(K.box(f'split{i}', (0.16, 0.08, PLATE - FLOOR), (0, -0.05, (PLATE + FLOOR) / 2), F, K.TRIM, open=('+y',)))
        P += K.trim_ring('brickcap', X0, XB, Y0, Y1, 0.0, 0.12, out=0.04, mc=B.CONCRETE)
    P += B.keep(K.corner_boards('corner', XB, XC, Y0, Y1, FLOOR, PLATE, lod=lod), ('_1', '_2'))
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='X', eave=EAVE, rake=RAKE, tails=0, brackets=False,
                        vent=False, lod=lod)
    P += roof
    S += [o for o in roof if '_gable_' in o.name]
    G = B.Gable(X0, X1, Y0, Y1, PLATE, RIDGE, 'X', EAVE, RAKE)
    P += B.gable_gutters('gut', G, pipes=[(1, X0 + 0.2), (1, XC - 0.2), (-1, X0 + 0.2), (-1, X1 - 0.2)], lod=lod)
    P += B.courses('crs', G, step=0.85, lod=lod)
    P += B.pipe_vent('stack', 0.6, 7.2, G.ztop(7.2 - (Y0 + Y1) / 2), lod=lod)
    P += B.pipe_vent('stack2', -4.6, 7.0, G.ztop(7.0 - (Y0 + Y1) / 2), h=0.25, lod=lod)
    P += B.ridge_chimney('chim', -2.6, 6.4, G.ztop(0.9) - 0.3, RIDGE + 0.55, w=1.3, d=0.62, lod=lod)

    # carport: slab, header beams, posts, ceiling
    P.append(K.box('cslab', (X1 - XC + 0.2, Y1 - Y0 + 1.4, 0.1), ((XC + X1) / 2 + 0.1, (Y0 + Y1) / 2 - 0.7, 0.05), mc=B.PAVE,
                   bevel=0 if lod else 0.01, open=('-z',)))
    for i, y in enumerate((Y0, Y1)):
        P.append(K.box(f'chead{i}', (X1 - XC + 0.1, 0.2, 0.32), ((XC + X1) / 2, y, PLATE - 0.16), mc=K.TRIM,
                       bevel=0 if lod else 0.012))
    P.append(K.box('cbeam', (0.22, Y1 - Y0 + 0.2, 0.32), (X1 - 0.11, (Y0 + Y1) / 2, PLATE - 0.16), mc=K.TRIM,
                   bevel=0 if lod else 0.012))
    P.append(K.box('cceil', (X1 - XC, Y1 - Y0, 0.05), ((XC + X1) / 2, (Y0 + Y1) / 2, PLATE - 0.02), mc=K.TRIM, open=('+z',)))
    for i, y in enumerate((Y0 + 0.12, (Y0 + Y1) / 2, Y1 - 0.12)):
        P.append(K.box(f'cpost{i}', (0.11, 0.11, PLATE - 0.42), (X1 - 0.13, y, (PLATE - 0.32) / 2 + 0.05), mc=B.STEEL,
                       open=('-z', '+z')))
        if not lod:
            P.append(K.box(f'cfoot{i}', (0.26, 0.26, 0.1), (X1 - 0.13, y, 0.13), mc=B.CONCRETE, bevel=0.01))
    # side door from the carport into the house, kitchen window
    P += K.door('cdoor', (XC, 6.6, FLOOR), 'right', w=0.85, color='door.yellow', lites=1, lod=lod)
    P += K.window('cwin', (XC, 4.2, 1.25), 'right', w=1.2, h=0.9, upper=0, meeting=0.5, lod=lod)
    P += K.stoop('cstoop', (XC, 6.6, 0), 'right', w=1.2, d=0.8, h=FLOOR, rail=False, lod=lod)

    # front: long low stoop, door + side lite, picture window, ribbon windows
    P.append(K.box('stoop', (3.8, Y0 - 0.42, FLOOR + 0.04), (0.6, (0.42 + Y0) / 2, (FLOOR + 0.04) / 2), mc=B.CONCRETE,
                   bevel=0 if lod else 0.012, open=('+y', '-z')))
    P += K.door('door', (DOOR_X, Y0, FLOOR), 'front', color='door.teal', lites=3, lod=lod)
    if not lod:
        P.append(K.box('slite', (0.34, 0.03, 2.0), (DOOR_X - 0.78, Y0 - B.LIP - 0.01, FLOOR + 1.05), mc=B.GLASS, open=('+y',)))
        P.append(K.box('slitef', (0.46, 0.06, 2.15), (DOOR_X - 0.78, Y0 - B.LIP - 0.0, FLOOR + 1.05), mc=K.TRIM, open=('+y',)))
    lamp_at = (DOOR_X + 0.85, Y0, FLOOR + 1.7)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (DOOR_X + 0.85, Y0, FLOOR + 1.2), 'front', lod=lod)
    P.append(K.box('mat', (0.9, 0.5, 0.025), (DOOR_X, Y0 - 0.4, FLOOR + 0.052), mc=B.WOOD, open=('-z',)))
    pw, panes = B.A2.picture_window('pic', (PIC_X, Y0, 0.7), 'front', w=3.4, h=1.65, side=0.6, lod=lod)
    P += pw
    H.panes += panes
    for i, x in enumerate((-5.6, -4.4)):
        P += K.window(f'rib{i}', (x, Y0, 1.55), 'front', w=1.05, h=0.7, upper=0, meeting=0, lod=lod)
    # left end, back
    for i, y in enumerate((3.2, 7.8)):
        P += K.window(f'winL{i}', (X0, y, 1.5), 'left', w=1.1, h=0.75, upper=0, meeting=0, lod=lod)
    P += K.window('slider', (-1.3, Y1, FLOOR + 0.02), 'back', w=2.3, h=2.05, upper=0, meeting=0, lod=lod)
    if not lod:
        P.append(K.box('slider_mull', (0.06, 0.06, 2.05), (-1.3, Y1 + B.LIP + 0.03, FLOOR + 1.05), mc=K.TRIM))
    P.append(K.box('patio', (4.8, 2.8, 0.1), (-1.6, Y1 + 1.4, 0.05), mc=B.PAVE, bevel=0 if lod else 0.01, open=('-z',)))
    for i, (x, w, z, h) in enumerate(((-5.2, 1.1, 1.5, 0.75), (1.0, 0.9, 1.3, 0.9))):
        P += K.window(f'winB{i}', (x, Y1, z), 'back', w=w, h=h, upper=0, meeting=0 if h < 0.8 else 0.5, lod=lod)
    P += B.meter('meter', (X0, 5.6, 0), 'left', lod=lod)
    P += B.hose_reel('hose', (XC, 8.6, 0), 'right', lod=lod)
    P += B.shrub('shr0', (-6.0, Y0 - 0.55, 0), r=0.55, rng=rng, lod=lod)
    P += B.shrub('shr1', (-4.15, Y0 - 0.5, 0), r=0.38, rng=rng, lod=lod)
    P += B.walk('walk', DOOR_X - 0.2, 0.0, 0.42, w=1.1, lod=lod)

    if not lod:
        st = []
        sx0, sy0 = XC + 0.02, Y1 - 1.3
        st += K.siding_bands('st_walls', sx0, X1 - 0.3, sy0, Y1, 0.1, PLATE - 0.32, board=0.3)
        st.append(K.box('st_top', (X1 - 0.3 - sx0, Y1 - sy0, 0.05), ((sx0 + X1 - 0.3) / 2, (sy0 + Y1) / 2, PLATE - 0.33),
                        mc=K.TRIM))
        for k, x in enumerate((XC + 1.1, XC + 2.5)):
            st.append(K.box(f'st_door{k}', (1.2, 0.05, 1.95), (x, sy0 - B.LIP - 0.02, 1.08), mc=K.TRIM, bevel=0.01, open=('+y',)))
            st.append(K.box(f'st_knob{k}', (0.04, 0.05, 0.12), (x + 0.45, sy0 - B.LIP - 0.06, 1.1), mc=B.STEEL))
        st.append(K.box('st_shelf', (0.5, 1.6, 0.05), (X1 - 0.55, 5.6, 1.2), mc=B.WOOD))
        for k, (y, c) in enumerate(((5.2, 'cloth.red'), (5.7, 'cloth.teal'), (6.1, 'wood.natural'))):
            st.append(K.box(f'st_bin{k}', (0.42, 0.38, 0.32), (X1 - 0.55, y, 1.39), mc=('M_Base', c), bevel=0.02))
        H.var('storage', st, [o for o in st if o.name.startswith('st_walls')])
        pl = []
        x0, x1 = -3.5, -1.4
        pl.append(K.box('pl_wall', (x1 - x0, 0.6, 0.42), ((x0 + x1) / 2, Y0 - 0.42, 0.21), mc=B.BRICK, bevel=0.015,
                        open=('+y', '-z')))
        pl.append(K.box('pl_cap', (x1 - x0 + 0.06, 0.66, 0.05), ((x0 + x1) / 2, Y0 - 0.42, 0.445), mc=B.CONCRETE, bevel=0.012,
                        open=('-z',)))
        for i, x in enumerate((x0 + 0.45, (x0 + x1) / 2, x1 - 0.45)):
            pl += B.shrub(f'pl_s{i}', (x, Y0 - 0.42, 0.35), r=0.26, rng=rng, flowers=('flower.yellow' if i % 2 else None))
        H.var('planter', pl)
        H.var('satdish', B.sat_dish('dish', (-5.6, Y1, PLATE - 0.3), 'back'))
        H.var('ac', B.window_ac('wac', (-4.4, Y0, 1.5), 'front'))
        lp = [K.cyl('lp_post', 0.05, 1.6, (-0.4, 0.25, 0.8), mc=B.INK, segs=6, open=('-z',)),
              K.cyl('lp_base', 0.12, 0.1, (-0.4, 0.25, 0.05), mc=B.INK, segs=6, open=('-z',)),
              K.box('lp_lamp', (0.24, 0.24, 0.3), (-0.4, 0.25, 1.75), mc=B.LIT, bevel=0.015),
              K.cyl('lp_cap', 0.22, 0.12, (-0.4, 0.25, 1.96), mc=B.INK, segs=4, r_top=0.04, rot=(0, 0, 45))]
        H.var('lamppost', lp)

    H.anchors = {
        'porch': (DOOR_X, 0.55, FLOOR + 0.04),
        'door': (DOOR_X, Y0, FLOOR),
        'window': (PIC_X, 0.9, 0.0),
        'mailbox': (-3.4, -1.4, 0.0),
        'driveway': (4.35, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (0.0, 0.9, FLOOR + 0.04),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.mustard', 'trim.cream', 'roof.brown'))
