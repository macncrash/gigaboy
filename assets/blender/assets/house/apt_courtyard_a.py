"""apt_courtyard_a — two-storey Spanish-revival stucco courtyard apartments
(two lots).

A U of stucco (paint A) around a court that opens to the street: two
6 m wings whose street ends carry curved mission parapets, clay-tile pent
roofs over the upper windows and iron balconets, and a 27.5 m back range.
Each wing's street end has a ground-floor door on a small tiled stoop (the
two delivery targets). The court is closed to the street by a low wall
with an arched gateway; inside, a tiled fountain, a palm, two open stairs
with steel stringers up to a covered timber gallery that serves the upper
flats of the back range, doors and windows all round. Flat roofs behind
parapets carry AC units, vents and stucco chimneys. The back has windows,
two back doors, meters and bins.

Variants: var_awnings (canvas awnings on the court windows), var_ac
(window and roof AC units), var_planters (pots along the gallery and the
court), var_laundry (washing line in the court), var_satdish.

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -6.5, 21.0
W0, W1 = -0.5, 15.0             # court between the wings
YF, YC, YB = 1.6, 9.0, 15.0     # wing fronts, back-range court face, back
G = 0.15
FL1 = 3.05
EAVE = 5.85
PARA = 6.35
GAL = 1.45                       # gallery depth
DOORS = (-4.75, 19.25)           # street doors (delivery)
FEATURE = (-1.95, 16.45)
CX = (W0 + W1) / 2

WALL = ('M_Siding', 'siding.cream')
TRIM = ('M_Trim', 'trim.forest')
ROOF = ('M_Roof', 'roof.terracotta')
TILE = ('M_Brick', 'roof.terracotta')
TILE_D = ('M_Brick', 'masonry.chimney')
WOOD = ('M_Base', 'wood.deck')
PAVE = ('M_Base', 'concrete.driveway')
STEEL = A.STEEL


def fp():
    return [(X0, YF), (W0, YF), (W0, YC), (W1, YC), (W1, YF), (X1, YF), (X1, YB), (X0, YB)]


def building(lod, rng=None):
    P, panes, V = [], [[], []], {}
    bev = 0 if lod else 0.02
    pts = fp()
    P += A.walls('wall', pts, A.rows(0.0, PARA, step=0.85), mc=WALL, lod=lod)
    P += A.ring_band('plinth', pts, 0.0, 0.3, out=0.05, mc=TILE_D, bottom=False, lod=lod)
    P += B.flat_roof_poly('roof', pts, EAVE, parapet=PARA - EAVE, t=0.25, wall=WALL, coping=WALL, deck=ROOF, out=0.05,
                          lod=lod)
    # mission parapets on the wing street ends
    for wi, (a, b) in enumerate(((X0, W0), (W1, X1))):
        xc = (a + b) / 2
        prof = [(a - 0.05, EAVE), (b + 0.05, EAVE), (b + 0.05, PARA + 0.1), (b - 0.8, PARA + 0.1), (b - 1.25, PARA + 0.6),
                (xc + 0.75, PARA + 0.7), (xc + 0.6, PARA + 1.25), (xc - 0.6, PARA + 1.25), (xc - 0.75, PARA + 0.7),
                (a + 1.25, PARA + 0.6), (a + 0.8, PARA + 0.1), (a - 0.05, PARA + 0.1)]
        P.append(K.prism(f'mpar{wi}', prof, 0.3, (0, YF + 0.1, 0), mc=WALL, axis='Y', bevel=bev))
        P.append(A.box(f'mcap{wi}', (1.3, 0.42, 0.1), (xc, YF + 0.1, PARA + 1.3), mc=TILE, bevel=bev))
        if not lod:
            # little vent: three tile pipes in the gable
            for k in (-1, 0, 1):
                P.append(K.cyl(f'mv{wi}{k}', 0.07, 0.32, (xc + k * 0.2, YF - 0.06, PARA + 0.75), mc=TILE, segs=6,
                               rot=(90, 0, 0)))
    # ---- street ends: door + stoop, feature window, upper windows with tile hoods and balconets

    def win(name, at, face, w=1.0, h=1.45, pane=None, cheap=False):
        if lod:
            if cheap:
                return []
            g = A.glass_lod(name + '_g', at, face, w, h)
            if pane is not None:
                panes[pane] += g
                return []
            return g
        if cheap:
            M = K.frame(at, face)
            return [A.box(name + '_case', (w + 0.16, 0.03, h + 0.16), (0, 0.0, h / 2), M, TRIM, open=('+y', '-z')),
                    A.box(name + '_g', (w, 0.03, h), (0, -0.03, h / 2), M, A.GLASS,
                          open=('+y', '-x', '+x', '-z', '+z'))]
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=TILE, lintel=None, meeting=0, mull=True,
                            panes=panes[pane] if pane is not None else None)

    def hood(name, x, y, z, w, face='front'):
        prof = [(0.0, z + 0.32), (-0.55, z), (-0.55, z - 0.08), (0.0, z + 0.22)]
        o = K.prism(name, prof, w, (0, 0, 0), mc=TILE, axis='X', bevel=0 if lod else 0.012)
        o.data.transform(K.frame((x, y, 0), face))
        return [o]

    lamps, karens = [], []
    for wi, (a, b) in enumerate(((X0, W0), (W1, X1))):
        dx, fx = DOORS[wi], FEATURE[wi]
        P += A.door(f'door{wi}', (dx, YF, 0.3), 'front', w=1.0, h=2.2, color=('door.teal', 'door.red')[wi], lod=lod)
        # tiled stoop reaching the lot line
        P.append(A.box(f'stoop{wi}', (1.8, YF - 0.65, 0.3), (dx, (YF + 0.65) / 2, 0.15), mc=TILE, bevel=bev,
                       open=('-z',)))
        P.append(A.box(f'step{wi}', (1.4, 0.35, 0.15), (dx, 0.475, 0.075), mc=TILE, bevel=bev, open=('-z',)))
        P += hood(f'dhood{wi}', dx, YF, 2.75, 1.7)
        if not lod:
            for k in (-1, 1):
                P.append(A.box(f'dbr{wi}{k}', (0.1, 0.45, 0.3), (dx + k * 0.75, YF - 0.22, 2.6), mc=WOOD))
            la = (dx + 0.85 * (1 if wi == 0 else -1), YF, 2.1)
            P += K.lamp(f'lamp{wi}', la, 'front', mc=('M_Base', 'metal.steel'))
            lamps.append(la)
            P += K.plaque(f'num{wi}', (dx, YF - 0.02, 3.2), 'front', digits=4)
            P += K.planter(f'pot{wi}', (dx + 0.7 * (-1 if wi == 0 else 1), 1.0, 0.3), flowers='flower.red', rng=rng)
        karens.append((dx + (0.55 if wi == 0 else -0.55), 1.1, 0.3))
        P += win(f'fw{wi}', (fx, YF, 0.95), 'front', w=1.6, h=1.5, pane=wi)
        # upper: a pair of windows with a balconet on the door side, a single one over the feature window
        for k, (x, w) in enumerate(((dx, 1.1), (fx, 1.3))):
            P += win(f'uw{wi}{k}', (x, YF, FL1 + 0.75), 'front', w=w, h=1.5)
            P += hood(f'uh{wi}{k}', x, YF, FL1 + 2.45, w + 0.7)
        P += A.rail_run(f'bal{wi}', (dx - 0.75, YF - 0.45), (dx + 0.75, YF - 0.45), FL1 + 0.15, h=0.8, spacing=0.15,
                        lod=lod)
        P.append(A.box(f'balf{wi}', (1.7, 0.5, 0.12), (dx, YF - 0.25, FL1 + 0.09), mc=TILE, bevel=bev))
    # ---- court: low wall with an arched gate, paving, fountain, palm, stairs, gallery
    P.append(A.box('cpave', (W1 - W0, YC - 0.5, 0.04), (CX, (YC + 0.5) / 2, 0.02), mc=PAVE, open=('-z',)))
    for k, (a, b) in enumerate(((W0, CX - 1.45), (CX + 1.45, W1))):
        P.append(A.box(f'lwall{k}', (b - a, 0.3, 1.1), ((a + b) / 2, 0.5, 0.55), mc=WALL, bevel=bev, open=('-z',)))
        P.append(A.box(f'lcap{k}', (b - a, 0.38, 0.08), ((a + b) / 2, 0.5, 1.14), mc=TILE))
    arch = [(-1.45, 0), (-0.85, 0), (-0.85, 2.0)]
    for i in range(1, 8):
        t = math.pi - i * math.pi / 8
        arch.append((0.85 * math.cos(t), 2.0 + 0.85 * math.sin(t)))
    arch += [(0.85, 2.0), (0.85, 0), (1.45, 0), (1.45, 3.15), (0.3, 3.15), (0.0, 3.45), (-0.3, 3.15), (-1.45, 3.15)]
    P.append(K.prism('arch', arch, 0.4, (CX, 0.5, 0), mc=WALL, axis='Y', bevel=bev))
    P.append(A.box('archcap', (3.1, 0.5, 0.1), (CX, 0.5, 3.2), mc=TILE, bevel=bev))
    if not lod:
        P += A.rail_run('gate', (CX - 0.82, 0.5), (CX + 0.82, 0.5), 0.0, h=1.7, spacing=0.14)
        # fountain
        P.append(K.cyl('fbasin', 1.25, 0.5, (CX, 4.6, 0.25), mc=TILE, segs=12, bevel=0.02, open=('-z',)))
        P.append(K.cyl('fwater', 1.08, 0.04, (CX, 4.6, 0.46), mc=('M_Glass', 'glass.day'), segs=12))
        P.append(K.cyl('fped', 0.18, 0.9, (CX, 4.6, 0.9), mc=WALL, segs=8))
        P.append(K.cyl('fbowl', 0.55, 0.2, (CX, 4.6, 1.38), mc=TILE, segs=10, r_top=0.6))
        P.append(K.cyl('fbw', 0.48, 0.03, (CX, 4.6, 1.49), mc=('M_Glass', 'glass.day'), segs=10))
        # palm in the corner
        px, py = W1 - 1.4, YC - 2.6
        P.append(A.box('ppit', (1.2, 1.2, 0.2), (px, py, 0.1), mc=TILE, open=('-z',)))
        for i in range(4):
            P.append(K.cyl(f'ptr{i}', 0.17 - i * 0.015, 1.35, (px + i * 0.08, py, 0.2 + 0.675 + i * 1.3),
                           mc=('M_Base', 'foliage.bark'), segs=6, r_top=0.15 - i * 0.015, open=('-z',)))
        top = (px + 0.35, py, 5.55)
        for i in range(7):
            a = math.radians(i * 360 / 7 + 10)
            o = A.box(f'pfr{i}', (1.7, 0.42, 0.05), (0.85, 0, 0), mc=('M_Base', 'foliage.oak'))
            o.data.transform(K.frame(top, 0) @ K.frame((0, 0, 0), math.degrees(a)) @
                             __import__('mathutils').Matrix.Rotation(math.radians(28 + (i % 2) * 14), 4, 'Y'))
            P.append(o)
        o = mesh.sphere('pcrown', 0.32, top, mat='M_Base', color='foliage.bark', segs=6, rings=3)
        P.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    # gallery along the back range court face
    gy = YC - GAL
    P.append(A.box('gdeck', (W1 - W0, GAL, 0.16), (CX, YC - GAL / 2, FL1 - 0.08), mc=WOOD, bevel=bev))
    for i in range(7):
        x = W0 + 0.15 + i * (W1 - W0 - 0.3) / 6
        P.append(A.box(f'gpost{i}', (0.16, 0.16, EAVE - 0.2), (x, gy + 0.1, (EAVE - 0.2) / 2), mc=WOOD, open=('-z',)))
        if not lod:
            P.append(A.box(f'gcorb{i}', (0.14, 0.5, 0.2), (x, gy + 0.32, FL1 - 0.25), mc=WOOD))
    P.append(A.box('gbeam', (W1 - W0, 0.2, 0.24), (CX, gy + 0.1, EAVE - 0.3), mc=WOOD))
    P.append(K.prism('groof', [(YC + 0.05, EAVE + 0.32), (gy - 0.35, EAVE - 0.18), (gy - 0.35, EAVE - 0.3),
                               (YC + 0.05, EAVE + 0.2)], W1 - W0 + 0.2, (CX, 0, 0), mc=TILE, axis='X', bevel=bev))
    P += A.rail_run('grail', (W0 + 1.6, gy + 0.08), (W1 - 1.6, gy + 0.08), FL1, h=0.95, spacing=0.4, mc=WOOD, lod=lod)
    # two open stairs up to the gallery ends, along the wing walls
    P += A.stair_run('stairL', W0 + 0.7, 1.1, 2.6, gy + 0.05, 0.16, FL1, mc=STEEL, tread=WOOD, rail=STEEL,
                     rail_side=(1,), lod=lod)
    P += A.stair_run('stairR', W1 - 0.7, 1.1, 2.6, gy + 0.05, 0.16, FL1, mc=STEEL, tread=WOOD, rail=STEEL,
                     rail_side=(-1,), lod=lod)
    # doors + windows on the back range court face (ground and gallery)
    for i, x in enumerate((1.8, 6.0, 8.5, 12.7)):
        for fi, z in enumerate((G, FL1)):
            P += A.door(f'cd{fi}{i}', (x, YC, z), 'front', w=0.95, h=2.1,
                        color=('door.teal', 'door.navy', 'door.yellow', 'door.red')[(i + fi) % 4], lod=lod)
    for i, x in enumerate((3.9, 10.6)):
        for fi, z in enumerate((G + 0.8, FL1 + 0.75)):
            P += win(f'cw{fi}{i}', (x, YC, z), 'front', w=1.3, h=1.35)
    # wing court walls: windows
    for k, (x, face) in enumerate(((W0, 'right'), (W1, 'left'))):
        for fi, z in enumerate((G + 0.8, FL1 + 0.75)):
            for j, y in enumerate((3.4, 6.2)):
                P += win(f'ww{k}{fi}{j}', (x, y, z), face, w=1.1, h=1.35, cheap=fi == 1)
    # ---- outer sides and back
    for si, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
        for fi, z in enumerate((G + 0.8, FL1 + 0.75)):
            for j, y in enumerate((5.0, 11.5)):
                P += win(f'sw{si}{fi}{j}', (x, y, z), face, w=1.1, h=1.3, cheap=True)
    for fi, z in enumerate((G + 0.8, FL1 + 0.75)):
        for i, x in enumerate((-4.0, 1.0, 5.5, 9.5, 14.0, 18.5)):
            P += win(f'bw{fi}{i}', (x, YB, z), 'back', w=1.2, h=1.3, cheap=True)
    for i, x in enumerate((3.2, 11.8)):
        P += A.door(f'bd{i}', (x, YB, 0.0), 'back', w=0.95, h=2.1, color='door.teal', lite=False, lod=lod)
        P += K.stoop(f'bst{i}', (x, YB, 0.0), 'back', w=1.3, d=0.8, h=0.15, rail=False, lod=lod)
    if not lod:
        P += B.bins('bins', (7.4, YB + 0.7, 0.0), n=3, colors=('foliage.pine', 'cloth.denim', 'metal.steel'))
        P += B.meter_box('met0', (X1, 13.5, 1.3), 'right')
        P += B.meter_box('met1', (X1, 14.1, 1.3), 'right')
    # ---- roof
    for i, (x, y) in enumerate(((X0 + 1.4, 12.0), (CX, 13.8), (X1 - 1.6, 12.0))):
        P.append(A.box(f'chim{i}', (0.8, 0.8, 1.6), (x, y, PARA + 0.3), mc=WALL, bevel=bev, open=('-z',)))
        if not lod:
            P.append(K.prism(f'chimc{i}', [(-0.5, 0), (0.5, 0), (0, 0.35)], 1.0, (x, y, PARA + 1.1), mc=TILE, axis='Y'))
    if not lod:
        for i, (x, y) in enumerate(((-3.5, 8.0), (4.0, 12.0), (18.0, 8.0))):
            P += A.vent(f'vent{i}', (x, y, EAVE))
        P += B.hvac('hv', (10.5, 12.2, EAVE), w=1.2, d=0.9, h=0.8)

    # ---- variants
    if not lod:
        v = []
        cols = ('cloth.teal', 'cloth.white')
        for i, x in enumerate((3.9, 10.6)):
            v += B.awning(f'aw{i}', x - 0.85, x + 0.85, YC - 0.02, G + 0.8 + 1.65, proj=0.75, drop=0.55, valance=0.2,
                          stripe=0.34, colors=cols, cheeks=False)
        for wi, (x, face) in enumerate(((W0, 'right'), (W1, 'left'))):
            for j, y in enumerate((3.4, 6.2)):
                v += B.xform(B.awning(f'awc{wi}{j}', -0.75, 0.75, 0.0, G + 0.8 + 1.6, proj=0.7, drop=0.5, valance=0.2,
                                      stripe=0.38, colors=('door.red', 'cloth.white'), cheeks=False), (x, y, 0), face)
        V['var_awnings'] = v
        v = A.ac_unit('ac0', (FEATURE[0], YF, FL1 + 0.77), 'front')
        v += A.ac_unit('ac1', (X1, 11.5, FL1 + 0.77), 'right')
        v += B.hvac('hv2', (-3.0, 11.0, EAVE), w=1.1, d=0.8, h=0.75)
        V['var_ac'] = v
        v = []
        for i, x in enumerate((W0 + 2.4, 4.0, 10.0, W1 - 2.4)):
            v += K.planter(f'gp{i}', (x, gy + 0.35, FL1), r=0.2, flowers=('flower.pink', 'flower.yellow', 'flower.red',
                                                                          'flower.white')[i], rng=rng)
        for i, (x, y) in enumerate(((W0 + 2.2, 1.3), (W1 - 2.0, 1.3), (CX - 2.2, 6.6), (CX + 2.6, 6.8))):
            v.append(K.cyl(f'cpot{i}', 0.32, 0.55, (x, y, 0.3), mc=TILE, segs=8, r_top=0.4, open=('-z',)))
            o = mesh.sphere(f'cpl{i}', 0.45, (x, y, 0.85), mat='M_Base', color=('foliage.lime', 'foliage.hedge')[i % 2],
                            segs=7, rings=4, scale=(1, 1, 1.2))
            v.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        V['var_planters'] = v
        v = []
        for k, x in enumerate((CX - 3.0, CX + 3.6)):
            v.append(A.box(f'lp{k}', (0.06, 0.06, 1.9), (x, 2.3, 0.95), mc=STEEL))
        v.append(A.box('lline', (6.6, 0.02, 0.02), (CX + 0.3, 2.3, 1.85), mc=('M_Base', 'trim.white')))
        cols = ('cloth.white', 'cloth.pink', 'cloth.denim', 'cloth.yellow', 'cloth.white', 'cloth.red')
        for k in range(6):
            hh = 0.45 + 0.2 * (k % 3)
            v.append(A.box(f'lw{k}', (0.5, 0.03, hh), (CX - 2.3 + k * 1.05, 2.3, 1.84 - hh / 2), mc=('M_Base', cols[k])))
        V['var_laundry'] = v
        v = B.sat_dish('dish0', (X0 + 0.6, YF + 1.5, PARA + 0.12), face=200)
        v += B.sat_dish('dish1', (X1 - 0.5, 9.0, PARA + 0.12), face=110)
        V['var_satdish'] = v
    return P, panes, V, lamps, karens


def build(ctx):
    P0, panes, V, lamps, karens = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes[0] + panes[1], list(V.values()))
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    p1 = A.pane_node(panes[0], 'window_pane')
    p2 = A.pane_node(panes[1], 'window_pane_2')
    P1, panes1, _, _, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(p1) + mesh.tri_count(p2)} '
          f'lod1={mesh.tri_count(lod1)} ' + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    for sfx, dx, wx, mx in (('', DOORS[0], FEATURE[0], 1.5), ('_2', DOORS[1], FEATURE[1], 13.5)):
        gb.anchor('porch' + sfx, (dx, 0.45, 0.15))
        gb.anchor('door' + sfx, (dx, YF, 0.3))
        gb.anchor('window' + sfx, (wx, 1.0, 0.0))
        gb.anchor('mailbox' + sfx, (mx, -1.4, 0.0))
    la = lamps[0]
    gb.anchor('porchlight', (la[0], la[1] - K.LIP - 0.14, la[2]))
    gb.anchor('karen', karens[0])
