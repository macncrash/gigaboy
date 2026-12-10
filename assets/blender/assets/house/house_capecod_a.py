"""house_capecod_a — 1940s Cape Cod, one and a half storeys.

9 m wide, 7.8 m deep, low 2.9 m eaves under a steep (12:12) side-gable roof
with tight rakes and boxed eaves; upstairs lives in the roof (windows in both
gable ends). Centre door under a pedimented portico on two columns, paired
windows either side (left pair = breakable `window_pane`), back door + stoop,
driveway on the left.

Variants: var_dormers (two front gable dormers), var_rear_dormer (wide shed
dormer on the back slope), var_shutters (panelled, roof colour),
var_sunroom (glassy shed-roof sunroom on the right end), var_chimney
(centre ridge chimney).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402

X0, X1, Y0, Y1 = -4.0, 5.0, 2.2, 10.0
CX = (X0 + X1) / 2
FLOOR = 0.45
PLATE = FLOOR + 2.45
HW = (Y1 - Y0) / 2
RIDGE = PLATE + 0.14 + HW * 1.0
EAVE, RAKE = 0.38, 0.28
PAIRS = (-2.2, 3.2)


def pair(name, x, z, face='front', y=Y0, lod=0):
    """Two double-hung sashes sharing a mullion (6-over-6)."""
    p = []
    for k in (-1, 1):
        p += B.A9.sash_window(f'{name}{k}', (x + k * 0.5, y, z), face, w=0.8, h=1.35, lod=lod)
    return p


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    S += K.siding_bands('walls', X0, X1, Y0, Y1, FLOOR - 0.05, PLATE, board=0.17, lod=lod)
    P += S
    P += K.foundation('found', X0, X1, Y0, Y1, height=FLOOR, lod=lod)
    P += K.corner_boards('corner', X0, X1, Y0, Y1, FLOOR, PLATE, w=0.17, lod=lod)
    if not lod:
        P += K.trim_ring('frieze', X0, X1, Y0, Y1, PLATE - 0.22, PLATE, out=0.03)
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='X', eave=EAVE, rake=RAKE, tails=0, brackets=False,
                        vent=True, lod=lod)
    P += roof
    S += [o for o in roof if '_gable_' in o.name]
    G = B.Gable(X0, X1, Y0, Y1, PLATE, RIDGE, 'X', EAVE, RAKE)
    P += B.gable_gutters('gut', G, pipes=[(1, X0 + 0.15), (1, X1 - 0.15), (-1, X0 + 0.15)], lod=lod)
    P += B.courses('crs', G, step=0.62, lod=lod)
    P += B.pipe_vent('stack', 3.4, 7.6, G.ztop(7.6 - (Y0 + Y1) / 2), lod=lod)

    # portico + stoop on the centre line
    P.append(K.box('land', (2.3, Y0 - 0.75, FLOOR), (CX, (0.75 + Y0) / 2, FLOOR / 2), mc=B.CONCRETE, bevel=0 if lod else 0.015,
                   open=('+y', '-z')))
    st, _ = B.steps('step', CX, 0.75, FLOOR, 2, w=1.9, lod=lod)
    P += st
    for k in (-1, 1):
        P.append(K.cyl(f'col{k}', 0.11, 2.15, (CX + k * 0.92, 0.95, FLOOR + 1.075), mc=K.TRIM, segs=8 if not lod else 6,
                       open=('-z', '+z')))
        if not lod:
            P.append(K.box(f'colb{k}', (0.3, 0.3, 0.1), (CX + k * 0.92, 0.95, FLOOR + 0.05), mc=K.TRIM, bevel=0.01))
            P.append(K.box(f'colc{k}', (0.3, 0.3, 0.1), (CX + k * 0.92, 0.95, FLOOR + 2.1), mc=K.TRIM, bevel=0.01))
    P.append(K.box('pentab', (2.2, Y0 - 0.8, 0.26), (CX, (0.8 + Y0) / 2, FLOOR + 2.28), mc=K.TRIM, bevel=0 if lod else 0.015))
    pr = K.gable_roof('port', CX - 1.05, CX + 1.05, 0.8, Y0 + 0.1, FLOOR + 2.41, FLOOR + 3.25, axis='Y', eave=0.12, rake=0.12,
                      thick=0.1, ends=('lo',), tails=0, brackets=False, vent=False, lod=lod)
    P += pr
    S += [o for o in pr if '_gable_' in o.name]
    P += K.door('door', (CX, Y0, FLOOR), 'front', color='door.navy', lites=1, lod=lod)
    if not lod:
        for k in (-1, 1):
            P.append(K.box(f'slite{k}', (0.28, 0.03, 1.6), (CX + k * 0.78, Y0 - B.LIP - 0.01, FLOOR + 1.0), mc=B.GLASS,
                           open=('+y',)))
    lamp_at = (CX + 1.25, Y0, FLOOR + 1.7)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (CX, 0.8 + B.LIP - 0.02, FLOOR + 2.28), 'front', lod=lod)
    P.append(K.box('mat', (0.9, 0.5, 0.025), (CX, Y0 - 0.4, FLOOR + 0.012), mc=B.WOOD, open=('-z',)))
    P += K.planter('pot', (CX + 1.35, 0.45, 0.0), flowers='flower.pink', rng=rng, lod=lod)

    # front pairs: the left one is the feature window
    wz = FLOOR + 0.8
    fl = pair('featL', PAIRS[0], wz, lod=lod)
    H.panes += [o for o in fl if o.name.endswith('_glass')]
    P += [o for o in fl if not o.name.endswith('_glass')]
    P += pair('featR', PAIRS[1], wz, lod=lod)
    # gable ends: two upstairs windows + two downstairs each side
    for f, x in (('left', X0), ('right', X1)):
        for i, y in enumerate((4.6, 7.6)):
            P += K.window(f'up{f}{i}', (x, y, PLATE + 0.55), f, w=0.75, h=1.15, upper=0, meeting=0.5, lod=lod)
        for i, y in enumerate((3.6, 8.6)):
            P += B.A9.sash_window(f'dn{f}{i}', (x, y, wz), f, w=0.8, h=1.35, six=False, lod=lod)
    # back
    P += K.door('bdoor', (2.8, Y1, FLOOR), 'back', w=0.9, color='door.red', lites=1, lod=lod)
    P += K.stoop('bstoop', (2.8, Y1, 0), 'back', h=FLOOR, lod=lod)
    P += B.A9.sash_window('bk0', (0.6, Y1, FLOOR + 1.05), 'back', w=1.0, h=1.1, six=False, lod=lod)
    P += K.window('bk1', (-2.4, Y1, wz), 'back', w=1.6, h=1.35, upper=0, meeting=0.5, lod=lod)
    P += B.meter('meter', (X1, 9.0, 0), 'right', lod=lod)
    P += B.hose_reel('hose', (X0, 9.2, 0), 'left', lod=lod)
    P += B.shrub('shr0', (PAIRS[0], Y0 - 0.5, 0), r=0.42, rng=rng, lod=lod)
    P += B.shrub('shr1', (PAIRS[1], Y0 - 0.5, 0), r=0.42, rng=rng, lod=lod)
    P += B.shrub('shr2', (X0 + 0.3, Y0 - 0.45, 0), r=0.55, rng=rng, lod=lod)

    if not lod:
        # dormers: front gable dormers above the pairs
        dm = []
        for i, x in enumerate(PAIRS):
            u = (Y0 + Y1) / 2 - 3.1
            dm += K.dormer(f'dorm{i}', (x, 3.1, G.ztop(u) - 0.05), 'front', w=1.45, h=1.25, depth=1.9, pitch=0.95,
                           win=(0.75, 0.85))
        H.var('dormers', dm, [o for o in dm if '_gable_' in o.name or o.name.endswith('_body')])
        # rear shed dormer
        rd, rs = [], []
        dx0, dx1 = -2.8, 3.6
        yf = 8.6                               # dormer face (back)
        zl = G.ztop(yf - (Y0 + Y1) / 2) - 0.1
        zf = PLATE + 3.1
        prof = [(yf, zl), (yf, zf), (5.9, RIDGE - 0.35), (5.9, zl)]
        body = K.prism('rd_body', [(v, w) for v, w in prof][::-1], dx1 - dx0, ((dx0 + dx1) / 2, 0, 0), mc=K.SIDING, axis='X')
        rd.append(body)
        rprof = [(yf + 0.3, zf - 0.08), (5.8, RIDGE - 0.22), (5.8, RIDGE - 0.1), (yf + 0.3, zf + 0.04)]
        rd.append(K.prism('rd_roof', rprof[::-1], dx1 - dx0 + 0.3, ((dx0 + dx1) / 2, 0, 0), mc=K.ROOF, axis='X', bevel=0.015))
        rd.append(K.box('rd_fascia', (dx1 - dx0 + 0.34, 0.05, 0.18), ((dx0 + dx1) / 2, yf + 0.33, zf - 0.04), mc=K.TRIM))
        for k, x in enumerate((dx0, dx1)):
            rd.append(K.box(f'rd_cb{k}', (0.12, 0.1, zf - zl), (x, yf + 0.03, (zf + zl) / 2), mc=K.TRIM, open=('-z',)))
        for i, x in enumerate((-1.6, 0.4, 2.4)):
            rd += K.window(f'rd_w{i}', (x, yf, zl + 0.55), 'back', w=0.8, h=0.85, upper=0, meeting=0, lod=1)
        H.var('rear_dormer', rd)
        sh = []
        for i, x in enumerate(PAIRS):
            sh += B.shutters(f'sh{i}', (x, Y0, wz), 'front', 1.98, 1.42, louvres=False)
        H.var('shutters', sh)
        # sunroom on the right end
        sr, ss = [], []
        sx0, sx1, sy0, sy1 = X1 - 0.05, X1 + 1.55, 4.0, 8.2
        sr += K.foundation('sr_found', sx0, sx1, sy0, sy1, height=FLOOR, mc=B.BRICK)
        ss += K.siding_bands('sr_knee', sx0, sx1, sy0, sy1, FLOOR - 0.05, FLOOR + 0.75, board=0.17)
        sr += ss
        sr.append(K.box('sr_glass', (sx1 - sx0 - 0.04, sy1 - sy0 - 0.04, 1.5), ((sx0 + sx1) / 2, (sy0 + sy1) / 2, FLOOR + 1.5),
                        mc=B.GLASS, open=('-z', '+z')))
        for k, (x, y) in enumerate(((sx1, sy0), (sx1, sy1))):
            sr.append(K.box(f'sr_post{k}', (0.14, 0.14, 1.6), (x - 0.06, y - 0.06 if k else y + 0.06, FLOOR + 1.5), mc=K.TRIM))
        for k, y in enumerate((5.05, 6.1, 7.15)):
            sr.append(K.box(f'sr_mul{k}', (0.06, 0.1, 1.5), (sx1 + 0.0, y, FLOOR + 1.5), mc=K.TRIM, open=('-z', '+z')))
        for k, x in enumerate((sx0 + 0.9,)):
            for y in (sy0, sy1):
                sr.append(K.box(f'sr_m{k}{y}', (0.08, 0.08, 1.5), (x, y, FLOOR + 1.5), mc=K.TRIM, open=('-z', '+z')))
        sr += K.trim_ring('sr_sill', sx0, sx1, sy0, sy1, FLOOR + 0.72, FLOOR + 0.78, out=0.04)
        sr += K.trim_ring('sr_head', sx0, sx1, sy0, sy1, FLOOR + 2.22, FLOOR + 2.42, out=0.04)
        zr = FLOOR + 2.42
        prof = [(sx0 - 0.05, zr + 0.55), (sx1 + 0.18, zr + 0.06), (sx1 + 0.18, zr - 0.06), (sx0 - 0.05, zr + 0.43)]
        sr.append(K.prism('sr_roof', prof, sy1 - sy0 + 0.5, (0, (sy0 + sy1) / 2, 0), mc=K.ROOF, axis='Y', bevel=0.02))
        sr.append(K.box('sr_gut', (0.13, sy1 - sy0 + 0.5, 0.12), (sx1 + 0.24, (sy0 + sy1) / 2, zr - 0.02), mc=K.TRIM, bevel=0.02))
        H.var('sunroom', sr, ss)
        H.var('chimney', B.ridge_chimney('chim', X0 + 0.6, (Y0 + Y1) / 2, RIDGE - 0.6, RIDGE + 0.85, w=0.95, d=0.62))

    H.anchors = {
        'porch': (CX, 0.58, FLOOR / 2),
        'door': (CX, Y0, FLOOR),
        'window': (PAIRS[0], 1.8, 0.0),
        'mailbox': (-3.4, -1.4, 0.0),
        'driveway': (-5.6, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (CX + 0.7, 1.4, FLOOR),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.cream', 'trim.navy', 'roof.charcoal'))
