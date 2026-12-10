"""apt_brick_b — four-storey pre-war courtyard apartment block (two lots).

27.5 m wide, 14.8 m deep, a U of buff brick around an entrance court
that opens to the street. Each wing has its own street entrance (the two
delivery targets): a stone stoop with iron rails up to a raised ground
floor, a double door with a transom and a hung canopy. Rusticated stucco
ground storey (paint A), buff brick above with stone sills and lintels,
a bracketed cornice and a parapet. The court has an iron fence with a
gate between stone piers and lanterns, paving, a tree in a raised bed,
benches and the main door under a canopy at the back. A fire escape
climbs the west wing's court wall. Roof: wooden water tank on a steel
stand, two stair bulkheads, vents and chimney stacks.

Variants: var_fire_escape_b (east wing court wall), var_ac (window units),
var_satdish (dishes on the parapet), var_laundry (washing lines across
the court), var_scaffold (scaffold on the back of the court).

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -6.5, 21.0
CW0, CW1 = 3.0, 11.5              # court between the wings
YF, YC, YB = 1.2, 7.4, 16.0       # wing fronts, court back wall, back
G = 0.6                           # raised ground floor
FL = (G, G + 2.9, G + 5.8, G + 8.7)
ROOF_Z = G + 11.6
PARA = ROOF_Z + 0.85
SILL = 0.8
DOORS = (-1.75, 16.25)
COLS = ((-4.9, -1.75, 1.4), (13.1, 16.25, 19.4))
FEATURE = (-4.9, 19.4)
CX = (CW0 + CW1) / 2

BRICK = ('M_Brick', 'roof.terracotta')
BRICK_D = ('M_Brick', 'masonry.brick')
STUCCO = ('M_Siding', 'siding.cream')
TRIM = ('M_Trim', 'trim.forest')
STONE = ('M_Base', 'concrete.sidewalk')
ROOF = ('M_Roof', 'roof.charcoal')
PAVE = ('M_Base', 'concrete.driveway')


def fp():
    return [(X0, YF), (CW0, YF), (CW0, YC), (CW1, YC), (CW1, YF), (X1, YF), (X1, YB), (X0, YB)]


def building(lod, rng=None):
    P, sid, panes, V = [], [], [[], []], {}
    bev = 0 if lod else 0.02
    pts = fp()
    P += A.walls('brick', pts, A.rows(FL[1] - 0.2, PARA, step=1.0), mc=BRICK, lod=lod)
    s = A.banded('stucco', pts, 0.0, FL[1] - 0.2, board=0.62, mc=STUCCO, lod=lod)
    sid += s
    P += s
    P += A.ring_band('plinth', pts, 0.0, 0.5, out=0.08, mc=A.STONE, bottom=False, lod=lod)
    P += A.ring_band('belt', pts, FL[1] - 0.24, FL[1] - 0.04, out=0.09, mc=STONE, lod=lod)
    if not lod:
        P += A.ring_band('band3', pts, FL[3] - 0.12, FL[3] - 0.02, out=0.05, mc=STONE, bevel=0)
    P += B.flat_roof_poly('roof', pts, ROOF_Z, parapet=PARA - ROOF_Z, wall=BRICK, coping=STONE, deck=ROOF, lod=lod)
    # cornice on the street faces and round the court
    runs = (((X0, YF), (CW0, YF), 0), ((CW1, YF), (X1, YF), 0), ((CW0, YF), (CW0, YC), 90), ((CW0, YC), (CW1, YC), 0),
            ((CW1, YC), (CW1, YF), -90))
    for i, (a, b, ang) in enumerate(runs):
        L = abs(b[0] - a[0]) + abs(b[1] - a[1])
        P += B.xform(A.cornice(f'corn{i}', 0.0, L, 0.0, ROOF_Z - 0.55, proj=0.45, h=0.55, mc=TRIM, frieze=BRICK,
                               brackets=2.4 if i < 2 else 0, lod=lod), (a[0], a[1], 0), ang)

    def win(name, at, face, w=1.05, h=1.55, pane=None, key=False, cheap=False, lintel=STONE):
        if lod:
            if cheap:
                return []
            g = A.glass_lod(name + '_g', at, face, w, h)
            if pane is not None:
                panes[pane] += g
                return []
            return g
        lip = 0.07 if at[2] < FL[1] else 0.0
        if cheap:
            M = K.frame(at, face)
            return [A.box(name + '_case', (w + 0.16, 0.03, h + 0.16), (0, -lip, h / 2), M, TRIM, open=('+y', '-z')),
                    A.box(name + '_g', (w, 0.03, h), (0, -0.03 - lip, h / 2), M, A.GLASS,
                          open=('+y', '-x', '+x', '-z', '+z'))]
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=STONE, lintel=lintel, key=key, cheap=cheap, lip=lip,
                            meeting=0, panes=panes[pane] if pane is not None else None)

    # ---- wing fronts: windows + entrances
    lamps, karens = [], []
    for wi, cols in enumerate(COLS):
        for fi, fz in enumerate(FL):
            for ci, x in enumerate(cols):
                if fi == 0 and ci == 1:
                    continue
                pane = wi if (fi == 0 and x == FEATURE[wi]) else None
                P += win(f'wf{wi}{fi}{ci}', (x, YF, fz + SILL), 'front', w=1.25 if fi == 0 else 1.05, pane=pane,
                         lintel=None if fi == 0 else STONE)
        dx = DOORS[wi]
        P += A.stoop(f'stoop{wi}', dx, 0.75, YF, G, w=1.9, n=3, tread=0.28, cheek=STONE, lod=lod)
        if lod:
            P.append(A.box(f'door{wi}', (1.3, 0.06, 2.4), (dx, YF - 0.03, G + 1.2), mc=('M_Base', 'door.navy'),
                           open=('+y',)))
        else:
            P += A.door(f'door{wi}', (dx, YF - 0.05, G), 'front', w=1.3, h=2.3, color='door.red' if wi else 'door.navy',
                        leaves=2)
            P.append(A.box(f'trans{wi}', (1.3, 0.02, 0.4), (dx, YF - 0.06, G + 2.6), mc=A.GLASS, open=('+y',)))
            for k in (-1, 1):
                P.append(A.box(f'pil{wi}{k}', (0.3, 0.14, 2.9), (dx + k * 0.86, YF - 0.07, G + 1.45), mc=STONE,
                               bevel=0.012, open=('+y', '-z')))
            P += A.intercom(f'icom{wi}', (dx + 1.3, YF - 0.05, G + 1.35), 'front')
            P += K.plaque(f'num{wi}', (dx, YF - 0.14, G + 2.95), 'front')
            la = (dx - 1.3, YF - 0.05, G + 2.1)
            P += K.lamp(f'lamp{wi}', la, 'front')
            lamps.append(la)
        P += A.canopy(f'can{wi}', dx, YF, G + 3.0, w=2.4, d=1.0, mc=TRIM, top=ROOF, lod=lod)
        karens.append((dx + 0.6, 1.0, G))
        # areaway hedges either side of the stoop
        for k, (a, b) in enumerate(((cols[0] - 1.4, dx - 1.3), (dx + 1.3, cols[2] + 1.4))):
            P += A.hedge(f'hedge{wi}{k}', a, b, 0.3, YF - 0.05, h=0.7, lod=lod)
    # ---- court: walls' windows, main door, fence + gate, paving, tree, benches
    for fi, fz in enumerate(FL):
        for k, y in enumerate((3.0, 5.6)):
            P += win(f'cw{fi}{k}', (CW0, y, fz + SILL), 'right', cheap=True, key=False)
            P += win(f'ce{fi}{k}', (CW1, y, fz + SILL), 'left', cheap=True, key=False)
        for k, x in enumerate((5.0, 9.5)):
            P += win(f'cb{fi}{k}', (x, YC, fz + SILL), 'front', cheap=True)
    P += A.door('cdoor', (CX, YC - 0.05, 0.3), 'front', w=1.3, h=2.3, color='foliage.pine', leaves=2, lod=lod)
    P.append(A.box('cstep', (2.0, 0.6, 0.3), (CX, YC - 0.3, 0.15), mc=STONE, bevel=bev, open=('-z',)))
    P += A.canopy('ccan', CX, YC, 3.0, w=2.4, d=1.1, mc=TRIM, top=ROOF, lod=lod)
    P.append(A.box('cpave', (CW1 - CW0, YC - 0.2, 0.04), (CX, (YC + 0.2) / 2, 0.02), mc=PAVE, open=('-z',)))
    # fence and gate between stone piers at the front of the court
    for k, x in enumerate((CW0 + 0.3, CX - 1.0, CX + 1.0, CW1 - 0.3)):
        P.append(A.box(f'gp{k}', (0.5, 0.5, 1.5 if k in (1, 2) else 1.1), (x, 0.45, (1.5 if k in (1, 2) else 1.1) / 2),
                       mc=STONE, bevel=bev, open=('-z',)))
        if not lod and k in (1, 2):
            P.append(A.box(f'gpc{k}', (0.62, 0.62, 0.12), (x, 0.45, 1.56), mc=STONE))
            P.append(K.cyl(f'gpl{k}', 0.14, 0.4, (x, 0.45, 1.82), mc=('M_Glass', 'glass.lit'), segs=6))
            P.append(K.cyl(f'gplc{k}', 0.2, 0.12, (x, 0.45, 2.08), mc=A.STEEL, segs=6, r_top=0.05))
    P += A.rail_run('fenceL', (CW0 + 0.55, 0.45), (CX - 1.25, 0.45), 0.0, h=1.0, spacing=0.34, lod=lod)
    P += A.rail_run('fenceR', (CX + 1.25, 0.45), (CW1 - 0.55, 0.45), 0.0, h=1.0, spacing=0.34, lod=lod)
    P += A.rail_run('gate', (CX - 0.75, 0.45), (CX + 0.75, 0.45), 0.0, h=1.25, spacing=0.15, lod=lod)
    # raised bed with a tree, benches
    P.append(A.box('bed', (2.4, 2.4, 0.45), (CX, 3.9, 0.225), mc=STONE, bevel=bev, open=('-z',)))
    P.append(A.box('soil', (2.2, 2.2, 0.04), (CX, 3.9, 0.45), mc=('M_Base', 'foliage.mulch'), open=('-z',)))
    P.append(K.cyl('trunk', 0.15, 3.2, (CX, 3.9, 2.0), mc=('M_Base', 'foliage.bark'), segs=6, open=('-z',)))
    for k, (dx, dy, dz, r) in enumerate(((0.0, 0.0, 4.0, 1.5), (0.6, -0.4, 4.8, 1.0), (-0.7, 0.5, 4.6, 0.9))):
        o = mesh.sphere(f'crown{k}', r, (CX + dx, 3.9 + dy, dz), mat='M_Base', color=('foliage.maple', 'foliage.oak',
                        'foliage.lime')[k], segs=7 if not lod else 5, rings=4 if not lod else 3, scale=(1, 1, 0.85))
        P.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    if not lod:
        P += B.bench('bench0', (CW1 - 0.15, 3.9, 0.04), 'left', w=1.6)
    # ---- sides and back
    for si, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
        for fi, fz in enumerate(FL):
            for y in (10.0,):
                P += win(f'sw{si}{fi}{int(y)}', (x, y, fz + SILL), face, w=1.0, cheap=True, key=False)
    for fi, fz in enumerate(FL):
        for i, x in enumerate((-3.5, 1.5, 7.25, 13.0, 18.0)):
            if fi == 0 and i == 2:
                continue
            P += win(f'bw{fi}{i}', (x, YB, fz + SILL), 'back', w=1.0, cheap=True, key=False)
    P += A.door('bdoor', (7.25, YB, 0.0), 'back', w=1.0, h=2.15, color='metal.steel', lite=False, lod=lod)
    P += K.stoop('bst', (7.25, YB, 0.0), 'back', w=1.5, d=0.9, h=0.2, rail=False, lod=lod)
    if not lod:
        P += B.bins('bins', (4.6, YB + 0.7, 0.0), n=3, colors=('foliage.pine', 'cloth.denim', 'metal.steel'))
        for k, x in enumerate((X0 + 0.3, X1 - 0.3)):
            P += B.downpipe(f'dp{k}', x, YB, 0.0, ROOF_Z + 0.4, 'back')
    # ---- fire escape on the west wing's court wall
    P += B.xform(B.fire_escape('fe', 0.6, 4.6, [FL[1] + 0.05, FL[2] + 0.05, FL[3] + 0.05], depth=1.0, lod=lod),
                 (CW0, 1.0, 0), 'right')
    # ---- roof: water tank, bulkheads, chimneys, vents
    P += A.water_tank('tank', (CX + 4.5, 12.2, ROOF_Z), r=1.25, h=2.2, legs=1.8, cap=ROOF, lod=lod)
    for i, dx in enumerate(DOORS):
        P += A.bulkhead(f'bulk{i}', dx - 1.2, dx + 1.2, 4.0, 6.4, ROOF_Z, h=2.3, mc=BRICK_D, cap=STONE,
                        door_face='right' if i == 0 else 'left', lod=lod)
    for i, (x, y) in enumerate(((X0 + 0.5, 11.0), (X1 - 0.5, 11.0), (CX - 3.0, 14.5))):
        P += A.flue(f'flue{i}', x, y, ROOF_Z, w=0.9, d=1.0, h=PARA - ROOF_Z + 1.1, lod=lod)
    if not lod:
        for i, (x, y) in enumerate(((-3.5, 9.0), (19.0, 14.0))):
            P += A.vent(f'vent{i}', (x, y, ROOF_Z))
        P += B.roof_hatch('hatch', (CX - 4.0, 10.0, ROOF_Z))
        for i, y in enumerate((4.5, 9.5, 13.5)):
            P.append(A.box(f'seam{i}', (X1 - X0 - 0.8, 0.06, 0.03), ((X0 + X1) / 2, y, ROOF_Z + 0.015), mc=A.STONE))

    # ---- variants
    if not lod:
        V['var_fire_escape_b'] = B.xform(B.fire_escape('feb', 0.6, 4.6, [FL[1] + 0.05, FL[2] + 0.05, FL[3] + 0.05],
                                                       depth=1.0), (CW1, 5.6, 0), 'left')
        v = []
        for i, (x, fi) in enumerate(((COLS[0][0], 2), (COLS[0][2], 1), (COLS[1][0], 3), (COLS[1][2], 2), (9.5, 1))):
            y = YC if x == 9.5 else YF
            v += A.ac_unit(f'ac{i}', (x, y, FL[fi] + SILL + 0.02), 'front')
        V['var_ac'] = v
        v = B.sat_dish('dish0', (X0 + 2.0, YF + 0.15, PARA + 0.12), face=195)
        v += B.sat_dish('dish1', (X1 - 3.0, YF + 0.15, PARA + 0.12), face=170)
        v += B.antenna('aer', (CX + 1.0, 14.0, ROOF_Z), h=2.2)
        V['var_satdish'] = v
        v = []
        cols = ('cloth.white', 'cloth.red', 'cloth.denim', 'cloth.yellow', 'cloth.pink', 'cloth.teal', 'cloth.white')
        for li, (y, z) in enumerate(((2.4, FL[1] + 1.4), (4.6, FL[2] + 1.3))):
            v.append(A.box(f'line{li}', (CW1 - CW0, 0.02, 0.02), (CX, y, z), mc=('M_Base', 'trim.white')))
            n = 7
            for k in range(n):
                x = CW0 + 1.0 + k * (CW1 - CW0 - 2.0) / (n - 1)
                if (k + li) % 3 == 2:
                    continue
                hh = 0.5 + 0.25 * ((k * 3 + li) % 3)
                v.append(A.box(f'wash{li}{k}', (0.45 + 0.15 * (k % 2), 0.03, hh), (x, y, z - hh / 2 - 0.01),
                               mc=('M_Base', cols[(k + li * 2) % len(cols)])))
        V['var_laundry'] = v
        V['var_scaffold'] = B.scaffold('scaf', CW0 + 0.4, CW1 - 0.4, YC, FL[3] + 0.2, depth=1.0, lift=3.2)
    return P, sid, panes, V, lamps, karens


def build(ctx):
    P0, sid0, panes, V, lamps, karens = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes[0] + panes[1], list(V.values()), siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    p1 = A.pane_node(panes[0], 'window_pane')
    p2 = A.pane_node(panes[1], 'window_pane_2')
    P1, _, panes1, _, _, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(p1) + mesh.tri_count(p2)} '
          f'lod1={mesh.tri_count(lod1)} ' + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    for sfx, dx, wx, mx in (('', DOORS[0], FEATURE[0], 1.4), ('_2', DOORS[1], FEATURE[1], 12.6)):
        gb.anchor('porch' + sfx, (dx, 0.33, G / 3))
        gb.anchor('door' + sfx, (dx, YF, G))
        gb.anchor('window' + sfx, (wx, 0.6, 0.0))
        gb.anchor('mailbox' + sfx, (mx, -1.4, 0.0))
    la = lamps[0]
    gb.anchor('porchlight', (la[0], la[1] - K.LIP - 0.14, la[2]))
    gb.anchor('karen', karens[0])
