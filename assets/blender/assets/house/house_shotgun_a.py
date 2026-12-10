"""house_shotgun_a — Southern shotgun house: 5.5 m wide, 13.4 m long, raised.

One room wide and four deep, the floor 1.0 m up on brick piers with dark
lattice between them, tall 3.2 m ceilings, a steep (10:12) front gable with
fish-scale shingles and a sunburst vent, and a full-width porch under a
hipped overhang on turned posts with scroll brackets. Floor-to-ceiling
front window (breakable `window_pane`) left, door right, five steps down to
the walk. Long sides lined with tall windows; back door + steps.

Variants: var_camelback (two-storey rear "camelback" addition),
var_shutters (full-height louvred shutters, roof colour), var_porch_rail
(iron rail), var_ac (window unit on the side), var_ferns (hanging ferns).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402
import _a3_kit as A3  # noqa: E402

X0, X1, Y0, Y1 = -2.75, 2.75, 2.6, 16.0
FLOOR = 1.0
PLATE = FLOOR + 3.2
HW = (X1 - X0) / 2
RIDGE = PLATE + 0.14 + HW * 0.85
PF = 1.05                            # porch front
PZ = PLATE - 0.15                    # porch roof eave (outer, top)
DOOR_X, WIN_X = 1.45, -1.25
CY0 = 10.6                           # camelback starts here


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    S += K.siding_bands('walls', X0, X1, Y0, Y1, FLOOR - 0.05, PLATE, board=0.2, lod=lod)
    P += S
    # brick piers + dark lattice skirt under the house
    P += K.siding_bands('skirt', X0 + 0.06, X1 - 0.06, Y0 + 0.06, Y1 - 0.06, 0.0, FLOOR - 0.05, lod=1, mc=B.INK)
    piers = [(x, y) for y in (Y0 + 0.2, 6.0, 9.4, 12.8, Y1 - 0.2) for x in (X0 + 0.2, X1 - 0.2)]
    for i, (x, y) in enumerate(piers):
        P.append(K.box(f'pier{i}', (0.42, 0.42, FLOOR - 0.04), (x, y, (FLOOR - 0.04) / 2), mc=B.BRICK,
                       bevel=0 if lod else 0.012, open=('-z',)))
    P += K.corner_boards('corner', X0, X1, Y0, Y1, FLOOR - 0.05, PLATE, w=0.16, lod=lod)
    if not lod:
        P += K.trim_ring('sill', X0, X1, Y0, Y1, FLOOR - 0.12, FLOOR + 0.06, out=0.05)
        P += K.trim_ring('frieze', X0, X1, Y0, Y1, PLATE - 0.3, PLATE, out=0.03)
    eave, rake = 0.4, 0.35
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='Y', eave=eave, rake=rake, tails=0, brackets=False,
                        vent=False, fill=False, lod=lod)
    P += roof
    S += [o for o in roof if '_gable_hi' in o.name]
    G = B.Gable(X0, X1, Y0, Y1, PLATE, RIDGE, 'Y', eave, rake)
    P += B.gable_gutters('gut', G, pipes=[(1, Y0 + 0.4), (-1, Y1 - 0.3)], lod=lod)
    P += B.courses('crs', G, step=0.7, lod=lod)
    P += B.pipe_vent('stack', 0.9, 8.6, G.ztop(0.9), lod=lod)
    P += B.box_vent('tv', G, -1, 1.2, 8.0, lod=lod)
    # front gable: fish-scale shingles and a half-round sunburst vent
    if not lod:
        fs = A3.fishscale('fish', K.frame((0, Y0, 0), 'front'), PLATE + 0.02, lambda x: RIDGE - 0.16 - abs(x) * 0.85 - 0.02,
                          (-HW + 0.05, HW - 0.05), sw=0.34, rh=0.26)
        P += fs
        o = B.mesh.cyl('sun', 0.55, 0.06, (0, 0, 0), mat='M_Trim', color='trim.white', segs=12)
        o.data.transform(K.frame((0, Y0 - 0.07, PLATE + 0.45), 'front') @ B.Matrix.Rotation(1.5708, 4, 'X'))
        P.append(B.mesh.finalize(o, bevel=0))
        for k in range(5):
            P.append(K.box(f'ray{k}', (0.05, 0.03, 0.42), (0, 0, 0.21), K.frame((0, Y0 - 0.11, PLATE + 0.45), 'front')
                           @ B.Matrix.Rotation((k - 2) * 0.55, 4, 'Y'), B.INK))
    # porch: deck, steps, hipped overhang on turned posts with brackets
    P.append(K.box('pdeck', (X1 - X0 + 0.1, Y0 - PF, 0.08), (0, (PF + Y0) / 2, FLOOR - 0.04), mc=K.DECK,
                   bevel=0 if lod else 0.01, open=('+y', '-z')))
    P.append(K.box('pskirt', (X1 - X0, Y0 - PF, FLOOR - 0.08), (0, (PF + Y0) / 2 + 0.02, (FLOOR - 0.08) / 2), mc=B.INK,
                   open=('+y', '-z')))
    for i, x in enumerate((X0 + 0.2, X1 - 0.2)):
        P.append(K.box(f'ppier{i}', (0.42, 0.42, FLOOR - 0.08), (x, PF + 0.2, (FLOOR - 0.08) / 2), mc=B.BRICK,
                       bevel=0 if lod else 0.012, open=('-z',)))
    st, _ = B.steps('step', DOOR_X, PF, FLOOR, 5, w=1.4, tread=0.27, mc=B.BRICK, lod=lod)
    P += st
    e = 0.2
    P.append(K.prism('proof', [(PF - e, PZ), (Y0 + 0.05, PZ + 0.45), (Y0 + 0.05, PZ + 0.33), (PF - e, PZ - 0.12)],
                     X1 - X0 + 2 * e, (0, 0, 0), mc=K.ROOF, axis='X', bevel=0 if lod else 0.015))
    P.append(K.box('pfascia', (X1 - X0 + 2 * e + 0.04, 0.06, 0.24), (0, PF - e - 0.02, PZ - 0.17), mc=K.TRIM,
                   bevel=0 if lod else 0.01))
    P.append(K.box('pbeam', (X1 - X0 + 0.1, 0.18, 0.26), (0, PF + 0.12, PZ - 0.32), mc=K.TRIM))
    for i, x in enumerate((X0 + 0.15, X1 - 0.15)):
        P += A3.turned_post(f'post{i}', (x, PF + 0.12), FLOOR, PZ - 0.45, r=0.08, lod=lod)
        if not lod:
            for k, fl in ((1, False), (-1, True)):
                if (i == 0 and k < 0) or (i == 1 and k > 0):
                    continue
                P += A3.bracket(f'brk{i}{k}', (x + k * 0.08, PF + 0.12, PZ - 0.45), 'front', size=0.42, flip=fl)
    P.append(K.box('pceil', (X1 - X0, Y0 - PF, 0.04), (0, (PF + Y0) / 2, PZ - 0.2), mc=K.TRIM, open=('+z',)))
    # front: tall window (feature) + door with transom
    fw = K.window('feat', (WIN_X, Y0, FLOOR + 0.25), 'front', w=1.05, h=2.5, upper=1, meeting=0.5, lod=lod)
    H.panes += [o for o in fw if o.name.endswith('_glass')]
    P += [o for o in fw if not o.name.endswith('_glass')]
    P += K.door('door', (DOOR_X, Y0, FLOOR), 'front', w=1.0, h=2.35, color='door.teal', lites=2, lod=lod)
    if not lod:
        P.append(K.box('transom', (1.0, 0.03, 0.4), (DOOR_X, Y0 - B.LIP - 0.01, FLOOR + 2.85), mc=B.GLASS, open=('+y',)))
        P.append(K.box('transomh', (1.4, 0.09, 0.12), (DOOR_X, Y0 - B.LIP - 0.04, FLOOR + 3.12), mc=K.TRIM, open=('+y',)))
    lamp_at = (0.35, Y0, FLOOR + 2.0)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (DOOR_X, PF + 0.03, PZ - 0.32), 'front', lod=lod)
    if not lod:
        P.append(K.box('mat', (0.9, 0.5, 0.025), (DOOR_X, Y0 - 0.4, FLOOR + 0.012), mc=B.WOOD, open=('-z',)))
    # long sides: tall windows; right side has a side door near the back
    for f, x in (('left', X0), ('right', X1)):
        for i, y in enumerate((4.3, 7.4, 10.4, 13.6)):
            if f == 'right' and i == 3:
                continue
            P += K.window(f'{f}{i}', (x, y, FLOOR + 0.55), f, w=0.85, h=2.0, upper=0, meeting=0.5, lod=lod)
    P += K.door('sdoor', (X1, 13.8, FLOOR), 'right', w=0.9, color='door.yellow', lites=1, lod=1)
    st2, _ = B.steps('sstep', X1 + 1.1, 13.8, FLOOR, 5, w=1.0, tread=0.27, axis='+x', lod=lod)
    P.append(K.box('sland', (1.1, 1.2, FLOOR), (X1 + 0.55, 13.8, FLOOR / 2), mc=B.CONCRETE, open=('-z',)))
    P += st2
    P += K.window('back0', (-1.0, Y1, FLOOR + 0.6), 'back', w=0.9, h=1.8, upper=0, meeting=0.5, lod=lod)
    P += K.window('back1', (1.3, Y1, FLOOR + 1.0), 'back', w=0.7, h=1.0, upper=0, meeting=0, lod=lod)
    P += B.meter('meter', (X0, 11.8, 0), 'left', lod=lod)
    P += B.shrub('shr0', (WIN_X, PF - 0.5, 0), r=0.55, rng=rng, flowers='flower.pink', lod=lod)
    P += K.planter('pot', (DOOR_X - 1.15, PF + 0.3, FLOOR), flowers='flower.red', rng=rng, lod=lod)

    if not lod:
        cb, cs = [], []
        CP = PLATE + 2.7
        cs += K.siding_bands('cb_walls', X0, X1, CY0, Y1, PLATE - 0.3, CP, board=0.2)
        cb += cs
        cb += K.corner_boards('cb_c', X0, X1, CY0, Y1, PLATE - 0.3, CP)
        cr = K.gable_roof('cb_roof', X0, X1, CY0, Y1, CP, CP + 0.14 + HW * 0.85, axis='Y', eave=0.4, rake=0.35, tails=0,
                          brackets=False, vent=True)
        cb += cr
        cs += [o for o in cr if '_gable_' in o.name]
        GC = B.Gable(X0, X1, CY0, Y1, CP, CP + 0.14 + HW * 0.85, 'Y', 0.4, 0.35)
        cb += B.courses('cb_crs', GC, step=0.7)
        cb += B.gable_gutters('cb_gut', GC, pipes=[(1, Y1 - 0.3)])
        for f, x in (('left', X0), ('right', X1)):
            for i, y in enumerate((12.0, 14.6)):
                cb += K.window(f'cb_{f}{i}', (x, y, PLATE + 0.6), f, w=0.8, h=1.4, upper=0, meeting=0.5, lod=1)
        cb += K.window('cb_front', (0, CY0, PLATE + 0.6), 'front', w=0.8, h=1.3, upper=0, meeting=0.5, lod=1)
        cb += K.window('cb_back', (0, Y1, PLATE + 0.6), 'back', w=0.8, h=1.3, upper=0, meeting=0.5, lod=1)
        H.var('camelback', cb, cs)
        sh = B.shutters('shF', (WIN_X, Y0, FLOOR + 0.25), 'front', 1.25, 2.55, louvres=True)
        for i, y in enumerate((4.3, 7.4)):
            sh += B.shutters(f'shL{i}', (X0, y, FLOOR + 0.55), 'left', 1.05, 2.05, louvres=False)
        H.var('shutters', sh)
        rl = []
        yr = PF + 0.12
        rl += B.A8.rail_run('rail0', (X0 + 0.25, yr), (DOOR_X - 0.95, yr), FLOOR, h=0.9, spacing=0.13)
        rl += B.A8.rail_run('rail1', (DOOR_X + 0.65, yr), (X1 - 0.25, yr), FLOOR, h=0.9, spacing=0.13)
        for k, x in enumerate((X0 + 0.15, X1 - 0.15)):
            rl += B.A8.rail_run(f'railS{k}', (x, yr + 0.15), (x, Y0 - 0.08), FLOOR, h=0.9, spacing=0.13)
        H.var('porch_rail', rl)
        H.var('ac', B.window_ac('wac', (X0, 7.4, FLOOR + 0.55), 'left'))
        fern = B.hanging_plant('fern0', X0 + 0.7, PF + 0.65, PZ - 0.22) + B.hanging_plant('fern1', X1 - 0.6, PF + 0.65, PZ - 0.22)
        H.var('ferns', fern)

    H.anchors = {
        'porch': (DOOR_X, 0.55, FLOOR - 2 * FLOOR / 5),
        'door': (DOOR_X, Y0, FLOOR),
        'window': (WIN_X, 1.6, 0.0),
        'mailbox': (3.4, -1.4, 0.0),
        'driveway': (5.0, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (-0.6, 1.9, FLOOR),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.coral', 'trim.white', 'roof.charcoal'))
