"""house_farmhouse_a — two-storey farmhouse with a wrap-around porch and a
standing-seam metal roof.

8.4 m wide, 6.5 m deep main block, two full storeys on a 0.6 m foundation,
9:12 side-gable roof with a steep centre cross gable (tall attic window) on
the front; a one-storey kitchen ell runs off the back. The porch wraps the
front and the left side under one hipped shed roof on square posts; centre
door with a transom, feature window (breakable `window_pane`) front right,
driveway on the right. Every roof is standing-seam metal.

Variants: var_porch_rail, var_swing (left side of the porch), var_rockers
(two rocking chairs front right), var_chimney (brick stack on the right
end of the ridge), var_solar (array on the back slope).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402
import _a3_kit as A3  # noqa: E402

X0, X1, Y0, Y1 = -4.2, 4.2, 3.0, 9.5
FLOOR = 0.6
Z2 = FLOOR + 2.75                  # second floor
PLATE = Z2 + 2.55
HW = (Y1 - Y0) / 2
RIDGE = PLATE + 0.14 + HW * 0.75
PF, PL = 0.8, -6.4                  # porch front line (y), porch left line (x)
PZ0 = FLOOR + 2.6                   # porch roof eave (top) at the outer edge
EX0, EX1, EY1 = -3.4, 1.4, 13.3     # kitchen ell
EPLATE = FLOOR + 2.6
WIN_X = 2.9


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    S += K.siding_bands('walls', X0, X1, Y0, Y1, FLOOR - 0.05, PLATE, board=0.25, lod=lod)
    S += K.siding_bands('ell', EX0, EX1, Y1 - 0.1, EY1, FLOOR - 0.05, EPLATE, board=0.25, lod=lod)
    P += S
    P += K.foundation('found', X0, X1, Y0, Y1, height=FLOOR, lod=lod)
    P += K.foundation('efound', EX0, EX1, Y1 - 0.1, EY1, height=FLOOR, lod=lod)
    P += K.corner_boards('corner', X0, X1, Y0, Y1, FLOOR, PLATE, w=0.18, lod=lod)
    P += B.keep(K.corner_boards('ecorner', EX0, EX1, Y1, EY1, FLOOR, EPLATE, lod=lod), ('_2', '_3'))
    if not lod:
        P += K.trim_ring('frieze', X0, X1, Y0, Y1, PLATE - 0.24, PLATE, out=0.03)
    # roofs: main side gable, front cross gable, ell gable (metal)
    eave, rake = 0.45, 0.35
    rm = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='X', eave=eave, rake=rake, tails=0, brackets=False,
                      vent=False, lod=lod)
    P += rm
    S += [o for o in rm if '_gable_' in o.name]
    G = B.Gable(X0, X1, Y0, Y1, PLATE, RIDGE, 'X', eave, rake)
    P += B.seams('seam', G, step=0.62, lod=lod)
    P += B.gable_gutters('gut', G, pipes=[(1, X1 - 0.15), (-1, X0 + 0.15)], lod=lod)
    cg_r = PLATE + 0.12 + 1.4 * 1.25
    rc = K.gable_roof('xg', -1.4, 1.4, Y0, Y0 + 2.6, PLATE, cg_r, axis='Y', eave=0.3, rake=0.3, tails=0, brackets=False,
                      vent=False, ends=('lo',), lod=lod)
    P += rc
    S += [o for o in rc if '_gable_' in o.name]
    P += B.seams('xseam', B.Gable(-1.4, 1.4, Y0, Y0 + 2.6, PLATE, cg_r, 'Y', 0.3, 0.3), step=0.62, lod=lod)
    er = EPLATE + 0.12 + 2.4 * 0.75
    re = K.gable_roof('eroof', EX0, EX1, Y1, EY1, EPLATE, er, axis='Y', eave=0.4, rake=0.35, tails=0, brackets=False,
                      vent=False, ends=('hi',), lod=lod)
    P += re
    S += [o for o in re if '_gable_' in o.name]
    GE = B.Gable(EX0, EX1, Y1, EY1, EPLATE, er, 'Y', 0.4, 0.35)
    P += B.seams('eseam', GE, step=0.62, lod=lod)
    P += B.gable_gutters('egut', GE, pipes=[(1, EY1 - 0.3)], lod=lod)

    # wrap-around porch: decks, skirt, roof, posts, steps
    dz = FLOOR
    P.append(K.box('deckF', (X1 - PL + 0.06, Y0 - PF, 0.07), ((PL + X1) / 2, (PF + Y0) / 2, dz - 0.035), mc=K.DECK,
                   bevel=0 if lod else 0.01, open=('+y', '-z')))
    P.append(K.box('deckL', (X0 - PL, 4.0, 0.07), ((PL + X0) / 2, Y0 + 2.0, dz - 0.035), mc=K.DECK,
                   bevel=0 if lod else 0.01, open=('+x', '-z', '-y')))
    P.append(K.box('skirtF', (X1 - PL, Y0 - PF, dz - 0.07), ((PL + X1) / 2, (PF + Y0) / 2, (dz - 0.07) / 2), mc=K.TRIM,
                   open=('+y', '-z')))
    P.append(K.box('skirtL', (X0 - PL, 4.0, dz - 0.07), ((PL + X0) / 2, Y0 + 2.0, (dz - 0.07) / 2), mc=K.TRIM,
                   open=('+x', '-z', '-y')))
    if not lod:
        for i, (c, s) in enumerate((((PL + X1) / 2 + 0.3, (X1 - PL - 0.8, 0.02, dz - 0.25)),)):
            P.append(K.box(f'lattice{i}', s, (c, PF - 0.012, (dz - 0.07) / 2), mc=B.INK, open=('+y',)))
        P.append(K.box('latticeL', (0.02, 3.6, dz - 0.25), (PL - 0.012, Y0 + 2.0, (dz - 0.07) / 2), mc=B.INK, open=('+x',)))
    st, _ = B.steps('step', 0.0, PF, dz, 3, w=1.6, lod=lod)
    P += st
    e = 0.25
    d = Y0 - PF + e
    outer = [(PL - e, Y0 + 4.0), (PL - e, PF - e), (X1 + e, PF - e)]
    inner = [(X0, Y0 + 4.0), (X0, Y0), (X1 + e, Y0)]
    P += A3.porch_roof('proof', outer, inner, PZ0, PZ0 + d * 0.28, thick=0.12, lod=lod)
    pc = PZ0 - 0.12 - 0.2
    posts = [(PL + 0.12, PF + 0.12), (-3.3, PF + 0.12), (-0.95, PF + 0.12), (0.95, PF + 0.12), (X1 - 0.12, PF + 0.12),
             (PL + 0.12, Y0 + 1.6), (PL + 0.12, Y0 + 3.85)]
    for i, (x, y) in enumerate(posts):
        P.append(K.box(f'post{i}', (0.15, 0.15, pc - dz), (x, y, (pc + dz) / 2), mc=K.TRIM, bevel=0 if lod else 0.012,
                       open=('-z', '+z')))
        if not lod:
            P.append(K.box(f'postc{i}', (0.22, 0.22, 0.12), (x, y, pc - 0.06), mc=K.TRIM, open=('+z',)))
    # front door with transom, lamp, windows
    P += K.door('door', (0.0, Y0, FLOOR), 'front', color='door.red', lites=2, lod=lod)
    if not lod:
        P.append(K.box('transom', (0.95, 0.03, 0.32), (0.0, Y0 - B.LIP - 0.01, FLOOR + 2.5), mc=B.GLASS, open=('+y',)))
        P.append(K.box('transomh', (1.3, 0.08, 0.12), (0.0, Y0 - B.LIP - 0.04, FLOOR + 2.72), mc=K.TRIM, open=('+y',)))
    lamp_at = (0.85, Y0, FLOOR + 1.75)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (-0.85, Y0, FLOOR + 1.75), 'front', lod=lod)
    if not lod:
        P.append(K.box('mat', (0.9, 0.5, 0.025), (0.0, Y0 - 0.4, FLOOR + 0.012), mc=B.WOOD, open=('-z',)))
    wz, wz2 = FLOOR + 0.6, Z2 + 0.75
    fw = K.window('feat', (WIN_X, Y0, wz), 'front', w=1.0, h=1.75, upper=1, meeting=0.5, lod=lod)
    H.panes += [o for o in fw if o.name.endswith('_glass')]
    P += [o for o in fw if not o.name.endswith('_glass')]
    P += K.window('winF0', (-2.9, Y0, wz), 'front', w=1.0, h=1.75, upper=1, meeting=0.5, lod=lod)
    for i, x in enumerate((-2.9, 2.9)):
        P += K.window(f'up{i}', (x, Y0, wz2), 'front', w=0.9, h=1.45, upper=1, meeting=0.5, lod=lod)
    P += K.window('attic', (0.0, Y0, PLATE + 0.25), 'front', w=0.7, h=1.2, upper=1, meeting=0.5, lod=lod)
    if not lod:
        P.append(K.prism('attic_hd', [(-0.5, 0), (0.5, 0), (0, 0.32)], 0.08, (0, Y0 - B.LIP - 0.04, PLATE + 1.62), mc=K.TRIM,
                         axis='Y'))
    # sides
    for f, x in (('left', X0), ('right', X1)):
        for i, y in enumerate((4.3, 8.2)):
            P += K.window(f'{f}g{i}', (x, y, wz), f, w=0.9, h=1.6, upper=0, meeting=0.5, lod=lod)
            P += K.window(f'{f}u{i}', (x, y, wz2), f, w=0.9, h=1.45, upper=0, meeting=0.5, lod=lod)
        P += K.window(f'{f}a', (x, (Y0 + Y1) / 2, PLATE + 0.35), f, w=0.6, h=0.9, upper=0, meeting=0, lod=lod)
    # back + ell
    for i, x in enumerate((-2.4, 2.4)):
        P += K.window(f'bu{i}', (x, Y1, wz2), 'back', w=0.9, h=1.45, upper=1, meeting=0.5, lod=lod)
    P += K.window('bg', (2.9, Y1, wz), 'back', w=0.9, h=1.6, upper=1, meeting=0.5, lod=lod)
    for i, y in enumerate((10.6, 12.3)):
        P += K.window(f'el{i}', (EX0, y, FLOOR + 0.9), 'left', w=0.9, h=1.3, upper=1, meeting=0.5, lod=lod)
    P += K.window('er', (EX1, 12.4, FLOOR + 1.1), 'right', w=1.2, h=1.0, upper=0, meeting=0, lod=lod)
    P += K.door('bdoor', (EX1, 10.7, FLOOR), 'right', w=0.9, color='door.teal', lites=1, lod=1)
    P += K.stoop('bstoop', (EX1, 10.7, 0), 'right', h=FLOOR, rail=False, lod=lod)
    P += K.window('eb', (-1.0, EY1, FLOOR + 0.9), 'back', w=1.0, h=1.3, upper=1, meeting=0.5, lod=lod)
    P += B.meter('meter', (X1, 6.3, 0), 'right', lod=lod)
    P += B.shrub('shr0', (2.6, PF - 0.5, 0), r=0.5, rng=rng, lod=lod)

    if not lod:
        rail = []
        z = dz
        yr = PF + 0.12
        for k, (a, b) in enumerate((((PL + 0.2, yr), (-3.38, yr)), ((-3.22, yr), (-1.03, yr)), ((1.03, yr), (X1 - 0.2, yr)),
                                    ((PL + 0.12, PF + 0.2), (PL + 0.12, Y0 + 1.52)),
                                    ((PL + 0.12, Y0 + 1.68), (PL + 0.12, Y0 + 3.77)))):
            rail += B.wood_rail(f'rail{k}', a, b, z, h=0.85, spacing=0.25)
        H.var('porch_rail', rail)
        H.var('swing', B.swing('swing', PL + 1.2, Y0 + 2.6, dz, PZ0 - 0.1, rot=-90))
        rk = B.rocker('rock0', 1.9, 2.0, dz, rot=-15) + B.rocker('rock1', 3.4, 2.1, dz, rot=15, cushion='cloth.teal')
        H.var('rockers', rk)
        H.var('chimney', B.ridge_chimney('chim', 3.1, (Y0 + Y1) / 2 + 0.3, RIDGE - 0.8, RIDGE + 0.9, w=0.8, d=0.6))
        H.var('solar', B.solar('pv', G, -1, X0 + 0.6, -0.2, 0.5, 2.9))

    H.anchors = {
        'porch': (0.0, 0.5, dz / 3),
        'door': (0.0, Y0, FLOOR),
        'window': (WIN_X, 2.0, 0.0),
        'mailbox': (3.4, -1.4, 0.0),
        'driveway': (5.6, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (-1.9, 1.9, dz),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.cream', 'trim.white', 'roof.slate'))
