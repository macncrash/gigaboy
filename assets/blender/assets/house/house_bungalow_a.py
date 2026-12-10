"""house_bungalow_a — 1920s front-gable bungalow with a deep porch.

8 m wide, 10 m body + a 2.1 m porch, one storey on a tall (0.72 m) brick
foundation, steep (~10:12) front gable that runs straight out over the
porch: the porch is INSIDE the main roof, carried on a heavy beam and two
pairs of posts on brick piers, with shingled gable and twin attic windows
above it. Door right of centre up four risers, tripartite window (the
breakable `window_pane`) left. Exterior chimney on the left wall, driveway
on the right, back door + stoop, meter, gutters and downpipes.

Variants: var_porch_rail (baluster rail between the piers), var_swing
(porch swing at the left end), var_awnings (striped awnings over the right
side windows), var_backporch (enclosed shed-roof back porch), var_satdish.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402

X0, X1 = -4.0, 4.0
YP, Y0, Y1 = 0.9, 3.0, 13.0         # porch front (beam line), front wall, back wall
FLOOR = 0.72
PLATE = FLOOR + 2.75
RIDGE = PLATE + 3.35
DOOR_X = 1.6
WIN_X = -1.75
PIER = 0.62
CH_Y = 8.2


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    # walls
    S += K.siding_bands('walls', X0, X1, Y0, Y1, FLOOR - 0.05, PLATE, board=0.19, lod=lod)
    P += S
    P += K.foundation('found', X0, X1, Y0, Y1, height=FLOOR, out=0.06, mc=B.BRICK, lod=lod)
    if not lod:
        P += K.trim_ring('watertable', X0, X1, Y0, Y1, FLOOR - 0.06, FLOOR + 0.1, out=0.05)
    P += K.corner_boards('corner', X0, X1, Y0, Y1, FLOOR + 0.1, PLATE, lod=lod)
    # roof: one gable from the porch beam to the back wall
    eave, rake = 0.55, 0.5
    roof = K.gable_roof('roof', X0, X1, YP, Y1, PLATE, RIDGE, axis='Y', eave=eave, rake=rake, vent=False,
                        skip=[(CH_Y - 0.5, CH_Y + 0.5, -1)], lod=lod)
    P += roof
    S += [o for o in roof if '_gable_' in o.name]
    G = B.Gable(X0, X1, YP, Y1, PLATE, RIDGE, 'Y', eave, rake)
    P += B.gable_gutters('gut', G, pipes=[(1, YP + 0.3), (1, Y1 - 0.3), (-1, Y1 - 0.3), (-1, YP + 0.3)], lod=lod)
    P += B.courses('crs', G, step=0.8, lod=lod)
    P += B.pipe_vent('stack', 1.6, 10.5, G.ztop(1.6), lod=lod)
    P += B.box_vent('tv', G, 1, 2.2, 7.0, lod=lod)
    # porch ceiling + beam line (the gable sits on the beam)
    P.append(K.box('porch_ceil', (X1 - X0, Y0 - YP, 0.06), (0, (YP + Y0) / 2, PLATE - 0.03), mc=K.TRIM, open=('+z',)))
    P.append(K.box('porch_beam', (X1 - X0 + 0.1, 0.32, 0.34), (0, YP + 0.12, PLATE - 0.17), mc=K.TRIM,
                   bevel=0 if lod else 0.02))
    # twin attic windows in the porch gable
    for i, x in enumerate((-0.55, 0.55)):
        P += K.window(f'attic{i}', (x, YP, PLATE + 1.05), 'front', w=0.62, h=0.95, upper=2, meeting=0.55, lod=lod)
    # porch deck on a brick skirt
    P.append(K.box('porch_base', (X1 - X0, Y0 - YP, FLOOR - 0.07), (0, (YP + Y0) / 2, (FLOOR - 0.07) / 2), mc=B.BRICK,
                   bevel=0 if lod else 0.015, open=('+y', '-z')))
    P.append(K.box('porch_deck', (X1 - X0 + 0.08, Y0 - YP + 0.04, 0.07), (0, (YP + Y0) / 2 - 0.02, FLOOR - 0.035),
                   mc=K.DECK, bevel=0 if lod else 0.012, open=('+y', '-z')))
    st, _toe = B.steps('step', DOOR_X, YP - 0.02, FLOOR, 4, w=1.6, tread=0.28, lod=lod)
    P += st
    if not lod:
        for k in (-1, 1):
            P.append(K.box(f'cheek{k}', (0.22, 0.86, FLOOR + 0.06), (DOOR_X + k * 0.92, YP - 0.43, (FLOOR + 0.06) / 2),
                           mc=B.BRICK, bevel=0.015, open=('-z',)))
            P.append(K.box(f'cheekcap{k}', (0.3, 0.92, 0.06), (DOOR_X + k * 0.92, YP - 0.43, FLOOR + 0.09), mc=B.CONCRETE,
                           bevel=0.012))
    # piers with paired posts
    zp = FLOOR + 0.95
    for i, x in enumerate((X0 + PIER / 2 + 0.02, X1 - PIER / 2 - 0.02)):
        P.append(K.box(f'pier{i}', (PIER, PIER, zp), (x, YP + 0.32, zp / 2), mc=B.BRICK, bevel=0 if lod else 0.02,
                       open=('-z',)))
        if not lod:
            P.append(K.box(f'piercap{i}', (PIER + 0.08, PIER + 0.08, 0.08), (x, YP + 0.32, zp + 0.04), mc=B.CONCRETE,
                           bevel=0.015))
        for k in (-1, 1):
            P.append(K.box(f'post{i}{k}', (0.16, 0.16, PLATE - 0.34 - zp - 0.08),
                           (x + k * 0.16, YP + 0.32, (PLATE - 0.34 + zp + 0.08) / 2), mc=K.TRIM,
                           bevel=0 if lod else 0.012, open=('-z', '+z')))
    P += K.planter('potL', (DOOR_X - 0.92, YP - 0.43, FLOOR + 0.12), flowers='flower.red', rng=rng, lod=lod)
    # front wall: door, lamp, number, tripartite feature window
    P += K.door('door', (DOOR_X, Y0, FLOOR), 'front', color='door.teal', lites=4, lod=lod)
    lamp_at = (DOOR_X - 0.85, Y0, FLOOR + 1.65)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (DOOR_X + 0.95, Y0, FLOOR + 1.6), 'front', lod=lod)
    P.append(K.box('mat', (0.9, 0.5, 0.025), (DOOR_X, Y0 - 0.4, FLOOR + 0.012), mc=B.WOOD, open=('-z',)))
    wz = FLOOR + 0.75
    win = K.window('feat', (WIN_X, Y0, wz), 'front', w=1.5, h=1.55, upper=4, meeting=0.62, lod=lod)
    H.panes += [o for o in win if o.name.endswith('_glass')]
    P += [o for o in win if not o.name.endswith('_glass')]
    for k in (-1, 1):
        P += K.window(f'side{k}', (WIN_X + k * 1.32, Y0, wz), 'front', w=0.6, h=1.55, upper=1, lod=lod)
    # left side: chimney between two small windows, two more windows
    P += K.chimney('chim', (X0, CH_Y, 0), 'left', top=RIDGE - 0.9, shoulder=2.6, lod=lod)
    for i, y in enumerate((CH_Y - 1.1, CH_Y + 1.1)):
        P += K.window(f'winLs{i}', (X0, y, FLOOR + 1.35), 'left', w=0.55, h=0.7, meeting=0, lod=lod)
    for i, y in enumerate((4.5, 11.3)):
        P += K.window(f'winL{i}', (X0, y, wz), 'left', w=0.95, h=1.5, upper=3, lod=lod)
    # right side (driveway): three windows, small bath window, meter
    for i, y in enumerate((4.6, 6.9, 10.2)):
        P += K.window(f'winR{i}', (X1, y, wz), 'right', w=0.95, h=1.5, upper=3, lod=lod)
    P += K.window('winRb', (X1, 12.0, FLOOR + 1.3), 'right', w=0.6, h=0.6, meeting=0, lod=lod)
    P += B.meter('meter', (X1, 8.6, 0), 'right', lod=lod)
    P += B.hose_reel('hose', (X1, 5.8, 0), 'right', lod=lod)
    # back: door + stoop, kitchen window pair, bedroom window
    P += K.door('bdoor', (1.9, Y1, FLOOR), 'back', w=0.9, color='door.navy', lites=1, lod=lod)
    P += K.stoop('bstoop', (1.9, Y1, 0), 'back', h=FLOOR, d=1.1, lod=lod)
    P.append(K.box('bstep2', (1.1, 0.3, FLOOR / 3), (1.9, Y1 + 1.4, FLOOR / 6), mc=B.CONCRETE, open=('-z',)))
    P += K.window('winB0', (-0.6, Y1, FLOOR + 1.05), 'back', w=1.4, h=1.1, upper=0, meeting=0.5, lod=lod)
    P += K.window('winB1', (-2.9, Y1, wz), 'back', w=0.95, h=1.5, upper=3, lod=lod)
    # foundation vents + shrubs
    if not lod:
        for i, (x, y, f) in enumerate(((-3.0, Y0, 'front'), (X0, 6.0, 'left'), (X1, 11.0, 'right'), (-1.5, Y1, 'back'))):
            F = K.frame((x, y, 0.38), f)
            P.append(K.box(f'fvent{i}', (0.42, 0.04, 0.2), (0, -0.07, 0), F, B.INK, open=('+y',)))
    P += B.shrub('shrubL', (-3.2, YP - 0.45, 0), r=0.5, rng=rng, lod=lod)
    P += B.shrub('shrubR', (3.4, YP - 0.4, 0), r=0.42, rng=rng, flowers='flower.white', lod=lod)

    if not lod:
        # --- variants ---
        z = FLOOR
        xs = DOOR_X - 0.92, DOOR_X + 0.92
        rail = []
        rail += B.wood_rail('railF0', (X0 + PIER + 0.02, YP + 0.32), (xs[0] - 0.11, YP + 0.32), z)
        rail += B.wood_rail('railF1', (xs[1] + 0.11, YP + 0.32), (X1 - PIER - 0.02, YP + 0.32), z)
        for k, x in ((0, X0 + 0.32), (1, X1 - 0.32)):
            rail += B.wood_rail(f'railS{k}', (x, YP + 0.63), (x, Y0 - 0.05), z)
        H.var('porch_rail', rail)
        H.var('swing', B.swing('swing', -2.55, 2.35, FLOOR, PLATE - 0.06))
        aw = []
        for i, y in enumerate((4.6, 6.9)):
            aw += B.awning(f'aw{i}', (X1, y, wz + 1.85), 'right', 1.35, depth=0.75, drop=0.6,
                           stripes=('cloth.teal', 'cloth.white'), n=5)
        H.var('awnings', aw)
        # enclosed back porch: shed-roof lean-to, x -3.8..0.9 behind the back wall
        bp, bs = [], []
        bx0, bx1, by1 = -3.8, 0.9, Y1 + 2.3
        bs += K.siding_bands('bp_walls', bx0, bx1, Y1 - 0.05, by1, FLOOR - 0.05, FLOOR + 2.3, board=0.19)
        bp += bs
        bp += K.foundation('bp_found', bx0, bx1, Y1 - 0.05, by1, height=FLOOR, out=0.05, mc=B.BRICK)
        prof = [(Y1 - 0.1, FLOOR + 2.95), (by1 + 0.4, FLOOR + 2.3), (by1 + 0.4, FLOOR + 2.16), (Y1 - 0.1, FLOOR + 2.81)]
        bp.append(K.prism('bp_roof', [(v, w) for v, w in prof], bx1 - bx0 + 0.6, ((bx0 + bx1) / 2, 0, 0), mc=K.ROOF,
                          axis='X', bevel=0.02))
        bp.append(K.box('bp_gutter', (bx1 - bx0 + 0.6, 0.13, 0.12), ((bx0 + bx1) / 2, by1 + 0.46, FLOOR + 2.2), mc=K.TRIM,
                        bevel=0.02))
        for i, x in enumerate((-3.0, -1.9, -0.8)):
            bp += K.window(f'bp_w{i}', (x, by1, FLOOR + 0.9), 'back', w=0.9, h=1.0, upper=0, meeting=0, lod=1)
        bp += K.window('bp_side', (bx0, Y1 + 1.15, FLOOR + 0.9), 'left', w=0.9, h=1.0, upper=0, meeting=0, lod=1)
        H.var('backporch', bp, bs)
        H.var('satdish', B.sat_dish('dish', (X1, Y1 - 1.2, PLATE - 0.25), 'right'))

    H.anchors = {
        'porch': (DOOR_X, 0.5, FLOOR - 2 * FLOOR / 4),
        'door': (DOOR_X, Y0, FLOOR),
        'window': (WIN_X, 2.3, 0.0),
        'mailbox': (4.2, -1.4, 0.0),
        'driveway': (5.6, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (DOOR_X - 1.0, 2.1, FLOOR),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.butter', 'trim.white', 'roof.brown'))
