"""house_colonial_a — two-storey centre-hall Colonial.

Side-gabled main block (10.3 x 7.5, ridge 8.6), strictly symmetrical
five-bay front with panelled shutters, centre six-panel door under a small
columned portico with a pediment, end chimneys, and a one-storey flat-roofed
sunroom wing with a balustrade on the right. The delivery target is the top
of two steps at the lot line, joined to the portico by a short raised brick
walk between low cheek walls. The sunroom's front windows are the breakable
`window_pane`. Paint A = siding, B = shutters, C = roof; casings, cornice
and columns are fixed white.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_house as K  # noqa: E402
import _a9_kit as A  # noqa: E402

SIDING = ('M_Siding', 'siding.cream')
SHUT = ('M_Trim', 'trim.navy')
ROOF = ('M_Roof', 'roof.charcoal')
W = A.WHITE

CX = -1.2                         # centre line of the main block (door)
X0, X1, Y0, Y1 = CX - 5.15, CX + 5.15, 2.8, 10.3
FLOOR, F2, PLATE, RIDGE = 0.5, 3.4, 6.2, 8.6
BAYS = (-3.85, -2.05, 0.0, 2.05, 3.85)
SILL1, H1 = 1.25, 1.55
SILL2, H2 = 4.25, 1.35
# sunroom wing (right)
SX0, SX1, SY0, SY1, SPLATE = X1, 6.65, 4.0, 8.8, 3.3
CHIM_Y = 6.55
# portico + walk
PX = 1.1                          # portico half-width
PY0 = 1.6                         # portico deck front
STEP_W = 1.5


def window_with_shutters(name, x, y, face, sill, h, lod):
    p = A.sash_window(name, (x, y, sill), face, 0.9, h, mc=W, lod=lod)
    for sd in (-1, 1):
        p += A.shutter(f'{name}_sh{sd}', (x + sd * 0.73, y, sill - 0.06), face, 0.4, h + 0.14, mc=SHUT, lod=lod)
    return p


def house(lod, rng=None):
    P, siding, panes = [], [], []
    # ---- main block
    siding += K.siding_bands('walls', X0, X1, Y0, Y1, FLOOR + 0.12, PLATE, board=0.24, mc=SIDING, lod=lod)
    P += siding
    P += K.foundation('found', X0, X1, Y0, Y1, height=FLOOR, lod=lod)
    if not lod:
        P += K.trim_ring('watertable', X0, X1, Y0, Y1, FLOOR, FLOOR + 0.14, out=0.045, mc=W)
        P += K.trim_ring('frieze', X0, X1, Y0, Y1, PLATE - 0.3, PLATE, out=0.05, mc=W)
        P += K.trim_ring('belt', X0, X1, Y0, Y1, F2 - 0.1, F2 + 0.04, out=0.035, mc=W)
    P += K.corner_boards('corner', X0, X1, Y0, Y1, FLOOR + 0.12, PLATE - (0.3 if not lod else 0), w=0.2, mc=W, lod=lod)
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='X', eave=0.38, rake=0.2, thick=0.16,
                        mc=ROOF, trim=W, siding=SIDING, brackets=False, tails=0, vent=False, lod=lod)
    P += roof
    siding += [o for o in roof if '_gable_' in o.name]
    # end chimneys (the right one rises through the sunroom roof)
    for nm, x, face in (('chimL', X0, 'left'), ('chimR', X1, 'right')):
        P += K.chimney(nm, (x, CHIM_Y, 0), face, w=1.35, d=0.55, top=9.35, shoulder=4.5, stack_w=0.95, lod=lod)

    # ---- front: five bays, door in the middle
    for i, dx in enumerate(BAYS):
        x = CX + dx
        P += window_with_shutters(f'w2_{i}', x, Y0, 'front', SILL2, H2, lod)
        if dx:
            P += window_with_shutters(f'w1_{i}', x, Y0, 'front', SILL1, H1, lod)
    P += A.panel_door('door', (CX, Y0 - 0.03, FLOOR), 'front', color='door.red', mc=W, lod=lod)
    lamp_at = (CX + 0.82, Y0, 2.25)
    P += K.lamp('lamp', lamp_at, 'front', mc=W, lod=lod)

    # ---- portico: brick deck, two Tuscan columns, entablature, pediment
    bev = 0 if lod else 0.02
    P.append(K.box('por_base', (2 * PX, Y0 - PY0, FLOOR - 0.06), (CX, (PY0 + Y0) / 2, (FLOOR - 0.06) / 2), mc=A.BRICK,
                   bevel=bev, open=('+y', '-z')))
    P.append(K.box('por_deck', (2 * PX + 0.08, Y0 - PY0 + 0.04, 0.07), (CX, (PY0 + Y0) / 2 - 0.02, FLOOR - 0.035),
                   mc=A.CONCRETE, bevel=0 if lod else 0.012, open=('+y', '-z')))
    yc = PY0 + 0.22
    ct = 2.98
    for k in (-1, 1):
        x = CX + k * (PX - 0.2)
        P.append(K.cyl(f'por_col{k}', 0.13, ct - FLOOR - 0.2, (x, yc, (FLOOR + 0.1 + ct - 0.1) / 2), mc=W, segs=8 if not lod else 6,
                       r_top=0.11, bevel=0, open=('-z', '+z')))
        P.append(K.box(f'por_plinth{k}', (0.34, 0.34, 0.1), (x, yc, FLOOR + 0.05), mc=W, open=('-z',)))
        P.append(K.box(f'por_cap{k}', (0.32, 0.32, 0.1), (x, yc, ct - 0.05), mc=W, open=('+z',)))
        if not lod:
            P.append(K.box(f'por_pil{k}', (0.24, 0.08, ct - FLOOR), (x, Y0 - K.LIP - 0.04, (ct + FLOOR) / 2), mc=W,
                           bevel=0.01, open=('+y', '-z')))
    eb = 0.3
    P.append(K.box('por_beam', (2 * PX + 0.04, 0.3, eb), (CX, yc, ct + eb / 2), mc=W, bevel=bev))
    for k in (-1, 1):
        P.append(K.box(f'por_side{k}', (0.24, Y0 - yc, eb), (CX + k * (PX - 0.2), (yc + Y0) / 2, ct + eb / 2), mc=W,
                       bevel=bev, open=('+y',)))
    if not lod:
        P.append(K.box('por_ceil', (2 * PX - 0.2, Y0 - yc, 0.03), (CX, (yc + Y0) / 2, ct + eb - 0.03), mc=W, open=('+z',)))
    ped = K.gable_roof('ped', CX - PX, CX + PX, PY0 - 0.02, Y0, ct + eb, ct + eb + 0.14 + PX * 0.5, axis='Y', eave=0.14,
                       rake=0.12, thick=0.12, mc=ROOF, trim=W, siding=W, ends=('lo',), brackets=False, tails=0,
                       vent=False, lod=lod)
    P += ped
    P += K.plaque('number', (CX, yc - 0.15 + K.LIP, ct + eb / 2), 'front', mc=W, lod=lod)

    # ---- raised brick walk + two steps at the lot line (the delivery target)
    WALK_Z = 0.34
    P.append(K.box('step1', (STEP_W, 0.3, WALK_Z / 2), (CX, 0.15, WALK_Z / 4), mc=A.CONCRETE, bevel=bev, open=('-z', '+y')))
    P.append(K.box('walk', (STEP_W, PY0 - 0.3, WALK_Z), (CX, (0.3 + PY0) / 2, WALK_Z / 2), mc=A.BRICK, bevel=bev,
                   open=('-z', '+y')))
    if not lod:
        P.append(K.box('walk_nose', (STEP_W + 0.04, 0.08, 0.05), (CX, 0.33, WALK_Z - 0.02), mc=A.CONCRETE, bevel=0.01,
                       open=('-z',)))
    for k in (-1, 1):
        x = CX + k * (STEP_W / 2 + 0.12)
        P.append(K.box(f'cheek{k}', (0.24, PY0 - 0.02, 0.62), (x, (PY0 - 0.02) / 2, 0.31), mc=A.BRICK, bevel=bev, open=('-z',)))
        if not lod:
            P.append(K.box(f'cheekcap{k}', (0.32, PY0 + 0.06, 0.06), (x, (PY0 - 0.02) / 2, 0.65), mc=A.CONCRETE))
        P += A.urn(f'urn{k}', (x, 0.2, 0.68), lod=lod)

    # ---- sunroom wing: windows all round, flat roof with a balustrade
    sw = K.siding_bands('sun_walls', SX0, SX1, SY0, SY1, FLOOR + 0.12, SPLATE, mc=SIDING, lod=lod)
    siding += sw
    P += sw
    P += K.foundation('sun_found', SX0, SX1, SY0, SY1, height=FLOOR, lod=lod)
    P += K.corner_boards('sun_corner', SX0, SX1, SY0, SY1, FLOOR + 0.12, SPLATE, w=0.18, mc=W, lod=lod)
    P += A.flat_roof('sun_roof', SX0, SX1, SY0, SY1, SPLATE, over=0.16, thick=0.3, edge=W, roof=ROOF, lod=lod)
    P += A.balustrade('sun_rail', SX0 + 0.05, SX1 - 0.05, SY0 + 0.05, SY1 - 0.05, SPLATE + 0.34, h=0.72,
                      edges=(True, True, True, False), mc=W, lod=lod)
    fx = (SX0 + SX1) / 2
    for i, dx in enumerate((-0.78, 0.0, 0.78)):
        win = K.window(f'sunF{i}', (fx + dx, SY0, 1.0), 'front', w=0.6, h=1.85, upper=1, meeting=0.72, mc=W, lod=lod)
        P += A.split_glass(win, panes)
    for i, y in enumerate((4.75, 5.85, 6.95, 8.05)):
        P += K.window(f'sunR{i}', (SX1, y, 1.0), 'right', w=0.75, h=1.85, upper=0, meeting=0.72, mc=W, lod=lod)
    for i, dx in enumerate((-0.6, 0.6)):
        P += A.simple_window(f'sunB{i}', (fx + dx, SY1, 1.0), 'back', w=0.75, h=1.85, mc=W, lod=lod)

    # ---- left side: windows flanking the chimney on both floors
    for i, y in enumerate((CHIM_Y - 1.75, CHIM_Y + 1.75)):
        P += A.sash_window(f'wL1_{i}', (X0, y, SILL1), 'left', 0.9, H1, mc=W, six=False, lod=lod)
        P += A.sash_window(f'wL2_{i}', (X0, y, SILL2), 'left', 0.9, H2, mc=W, six=False, lod=lod)
        P += A.sash_window(f'wR2_{i}', (X1, y, SILL2), 'right', 0.9, H2, mc=W, six=False, lod=lod)
    # ---- back: five upper windows, three lower + kitchen window + back door
    for i, dx in enumerate(BAYS):
        P += A.simple_window(f'wB2_{i}', (CX + dx, Y1, SILL2), 'back', 0.9, H2, mc=W, lod=lod)
    for i, dx in enumerate((-3.85, -2.05, 3.85)):
        P += A.simple_window(f'wB1_{i}', (CX + dx, Y1, SILL1), 'back', 0.9, H1, mc=W, lod=lod)
    P += A.simple_window('wBk', (CX, Y1, 1.6), 'back', 0.8, 1.1, mc=W, lod=lod)
    P += K.door('backdoor', (CX + 2.05, Y1, FLOOR), 'back', w=0.9, color='door.navy', lites=1, mc=W, lod=lod)
    P += K.stoop('stoop', (CX + 2.05, Y1, 0), 'back', h=FLOOR, rail=False, mc=W, lod=lod)

    # ---- planting
    for i, (x, y, r) in enumerate(((CX - 2.95, Y0 - 0.45, 0.42), (CX - 4.75, Y0 - 0.45, 0.48), (CX + 2.95, Y0 - 0.45, 0.42),
                                   (SX0 + 0.55, SY0 - 0.5, 0.45), (SX1 - 0.45, SY0 - 0.5, 0.4), (CX - 1.5, Y0 - 0.5, 0.36))):
        P += A.shrub(f'shrub{i}', (x, y, 0), r=r, lod=lod)

    info = {'porch': (CX, 0.45, WALK_Z), 'door': (CX, Y0, FLOOR), 'karen': (CX + 0.55, PY0 + 0.55, FLOOR),
            'lamp': lamp_at, 'window': (fx, 2.0, 0.0)}
    return P, siding, panes, info


def build(ctx):
    A.prime('siding.cream', 'trim.navy', 'roof.charcoal')
    info = A.finish(house, ctx.rng)
    gb.anchor('porch', info['porch'])
    gb.anchor('door', info['door'])
    gb.anchor('window', info['window'])
    gb.anchor('mailbox', (CX - 2.9, -1.4, 0.0))
    lx, ly, lz = info['lamp']
    gb.anchor('porchlight', (lx, ly - K.LIP - 0.14, lz))
    gb.anchor('karen', info['karen'])
