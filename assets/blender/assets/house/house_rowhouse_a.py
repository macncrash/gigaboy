"""house_rowhouse_a — a block of four attached three-storey townhouses
(two lots, 4 x 6.5 m).

Every unit sits on a rusticated stone garden storey with a tall stone stoop
up to the parlour floor. Units alternate: 1 and 3 have a full-height canted
bay beside the door, 2 and 4 are flat fronts with three windows a floor.
Cornices step at slightly different heights; party walls carry chimney
stacks above the roofs. Paint A/B recolour the whole block, so the units
are told apart by baked materials too: red brick, painted brick (paint A),
brownstone and pale stucco, each with its own door colour. Deliveries go
to the stoops of the first and third unit (their bottom treads reach the
lot line). Units 1 and 3 have iron areaway railings, 2 and 4 a hedge.

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402

X0, UW = -5.5, 6.5
YF, YB = 2.6, 12.4
G = 1.05                                  # parlour floor (6 risers)
STOREY = 2.9
FLOORS = (G, G + STOREY, G + 2 * STOREY)
SILL = 0.75
SIDING = ('M_Siding', 'siding.coral')
TRIM = ('M_Trim', 'trim.cream')
ROOF = ('M_Roof', 'roof.slate')

# per unit: wall material, bay?, door side (-1 left / +1 right of the unit), cornice z, door colour, cornice material
UNITS = (
    dict(wall=('M_Brick', 'masonry.brick'), bay=True, door=-1, corn=9.75, door_c='door.red', corn_mc=TRIM),
    dict(wall=SIDING, bay=False, door=1, corn=9.45, door_c='door.navy', corn_mc=TRIM),
    dict(wall=('M_Brick', 'foliage.bark'), bay=True, door=-1, corn=10.0, door_c='door.teal', corn_mc=('M_Base', 'metal.steel')),
    dict(wall=('M_Base', 'siding.cream'), bay=False, door=1, corn=9.6, door_c='door.yellow', corn_mc=TRIM),
)


def ux(i):
    return X0 + i * UW, X0 + (i + 1) * UW


def door_x(i):
    a, b = ux(i)
    return a + 1.3 if UNITS[i]['door'] < 0 else b - 1.3


def bay_x(i):
    a, b = ux(i)
    return a + 4.4 if UNITS[i]['door'] < 0 else a + 2.1


def building(lod, rng=None):
    P, panes = [], [[], []]

    def win(name, at, face, w, h, pane=None, key=False, lintel=A.STONE, cheap=False, meeting=0.55, sill=A.STONE):
        if lod:
            g = A.glass_lod(name + '_g', at, face, w, h)
            if pane is not None:
                panes[pane] += g
                return []
            return g
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=sill, lintel=lintel, key=key, cheap=cheap,
                            meeting=meeting, panes=panes[pane] if pane is not None else None)

    lamps, karen = [], None
    for i, u in enumerate(UNITS):
        a, b = ux(i)
        top = u['corn'] + 0.75                 # parapet top
        wall = u['wall']
        P += A.walls(f'w{i}', A.rect(a, b, YF, YB), A.rows(G, top, step=0.9, dense=(0.9,)), mc=wall, lod=lod)
        # rusticated stone garden storey (front only, the sides/back are plain stone)
        P += A.banded(f'base{i}', [(a, YF), (b, YF)], 0.0, G, board=0.35, lip=0.025, base_out=0.02, mc=A.STONE,
                      closed=False, lod=lod)
        P += A.walls(f'baseb{i}', [(b, YF), (b, YB), (a, YB), (a, YF)], [0.0, G], mc=A.STONE, closed=False, lod=1)
        P += A.band(f'water{i}', a, b, YF, G - 0.12, G + 0.04, out=0.09, mc=A.STONE, ends=False, lod=lod)
        P += A.flat_roof(f'roof{i}', a, b, YF, YB, u['corn'] + 0.05, parapet=0.7, deck=ROOF, lod=lod)
        dx = door_x(i)
        # cornice: split around the bay
        if u['bay']:
            bx = bay_x(i)
            runs = [(a, bx - 1.45), (bx + 1.45, b)] if u['door'] < 0 else [(a, bx - 1.45), (bx + 1.45, b)]
        else:
            runs = [(a, b)]
        for k, (r0, r1) in enumerate(runs):
            if r1 - r0 > 0.2:
                P += A.cornice(f'corn{i}{k}', r0, r1, YF, u['corn'], proj=0.45, h=0.45, mc=u['corn_mc'],
                               frieze=wall, brackets=0.85, lod=lod)
        # ---- stoop up to the parlour door
        P += A.stoop(f'stoop{i}', dx, 1.6, YF, G, w=1.5, n=6, tread=0.28, mc=A.STONE, cheek=A.STONE, rail=A.STEEL,
                     lod=lod)
        P += A.door(f'door{i}', (dx, YF, G), 'front', w=1.0, h=2.25, color=u['door_c'], lod=lod)
        if not lod:
            P.append(A.box(f'trans{i}', (1.0, 0.02, 0.4), (dx, YF - 0.02, G + 2.55), mc=A.GLASS, open=('+y',)))
            # bracketed door hood
            P.append(A.box(f'hood{i}', (1.7, 0.45, 0.16), (dx, YF - 0.225, G + 2.95), mc=TRIM, bevel=0.015, open=('+y',)))
            for k in (-1, 1):
                P.append(K.prism(f'hbr{i}{k}', [(YF, G + 2.87), (YF - 0.42, G + 2.87), (YF, G + 2.35)], 0.12,
                                 (dx + k * 0.72, 0, 0), mc=TRIM, axis='X'))
                P.append(A.box(f'dcase{i}{k}', (0.14, 0.06, 2.75), (dx + k * 0.6, YF - 0.03, G + 1.375), mc=TRIM,
                               open=('+y', '-z')))
            lamp_at = (dx - u['door'] * 0.9, YF, G + 1.95)
            P += K.lamp(f'lamp{i}', lamp_at, 'front')
            lamps.append(lamp_at)
            P += K.plaque(f'num{i}', (dx, YF - 0.45, G + 2.75), 'front', digits=3)
            if u['bay']:
                P += K.planter(f'pot{i}', (dx - u['door'] * 0.55, 1.95, G), flowers=('flower.pink', 'flower.yellow',
                               'flower.purple', 'flower.red')[i], rng=rng)
        if i == 0:
            karen = (dx + 0.35, 2.1, G)
        # ---- garden level: two small windows (one under the stoop side, one beside)
        gx = [bay_x(i)] if u['bay'] else [a + 1.6 if u['door'] > 0 else b - 1.6, (a + b) / 2 - u['door'] * 0.3]
        for k, x in enumerate(gx):
            if not u['bay']:
                P += win(f'gw{i}{k}', (x, YF - 0.02, 0.3), 'front', 0.9, 0.55, lintel=None, meeting=0, sill=None)
        # garden door under the stoop
        if not lod:
            P.append(A.box(f'gdoor{i}', (0.8, 0.04, 0.95), (dx, 1.58, 0.475), mc=('M_Base', 'glass.dark'), open=('+y',)))
        # ---- upper windows
        if u['bay']:
            P += tall_bay(f'bay{i}', bay_x(i), YF, 2.8, 0.85, u['corn'] - 0.02, wall, win, i, lod)
            # one window over the door on the upper floors
            for fi, fz in enumerate(FLOORS[1:]):
                P += win(f'wd{i}{fi}', (dx, YF, fz + SILL), 'front', 0.95, 1.6, key=wall[0] == 'M_Brick')
        else:
            xs = (a + 1.3, (a + b) / 2, b - 1.3)
            for fi, fz in enumerate(FLOORS):
                for k, x in enumerate(xs):
                    if fi == 0 and abs(x - dx) < 0.5:
                        continue
                    h = 2.0 if fi == 0 else (1.6 if fi == 1 else 1.4)
                    P += win(f'wf{i}{fi}{k}', (x, YF, fz + (0.5 if fi == 0 else SILL)), 'front', 1.0, h,
                             key=wall[0] == 'M_Base', lintel=A.STONE if wall[0] != 'M_Siding' else TRIM)
        # ---- front yard: areaway railing (bay units) or hedge (flat units)
        lo, hi = (dx + 1.05, b - 0.05) if u['door'] < 0 else (a + 0.05, dx - 1.05)
        if u['bay']:
            P += A.rail_run(f'area{i}', (lo, 0.3), (hi, 0.3), 0.0, h=0.95, spacing=0.3, mc=A.STEEL, lod=lod)
            P += A.rail_run(f'areas{i}', (hi if u['door'] < 0 else lo, 0.3), (hi if u['door'] < 0 else lo, YF - 0.6), 0.0,
                            h=0.95, spacing=0.5, mc=A.STEEL, posts=False, lod=lod)
            if not lod:
                P += A.shrub(f'ash{i}', ((lo + hi) / 2 - 1.2, 0.9, 0.0), r=0.4)
        else:
            P += A.hedge(f'hedge{i}', lo, hi, 0.3, 1.25, h=0.8, lod=lod)
        # ---- back: two windows a floor, garden door, small back stoop
        for fi, fz in enumerate(FLOORS):
            for k, x in enumerate((a + 1.6, b - 1.6)):
                P += win(f'bw{i}{fi}{k}', (x, YB, fz + SILL), 'back', 1.0, 1.4, cheap=True)
        P += A.door(f'bdoor{i}', (a + UW / 2, YB, 0.0), 'back', w=0.9, h=2.0, color=u['door_c'], lite=False, lod=lod)
        # ---- party-wall / end chimneys
        if True:
            cx = b if i < 3 else b - 0.35
            ch = max(u['corn'], UNITS[min(i + 1, 3)]['corn']) + 0.75 + 1.2
            P += A.flue(f'flue{i}', cx, 8.2, u['corn'] + 0.05, w=0.7 if i < 3 else 0.6, d=1.0, h=ch - u['corn'], lod=lod)
    # ---- ends: side windows on the end units
    for si, (x, face) in enumerate(((X0, 'left'), (X0 + 4 * UW, 'right'))):
        for fi, fz in enumerate(FLOORS):
            P += win(f'sw{si}{fi}', (x, 5.0, fz + SILL), face, 0.9, 1.3, cheap=True)
    return P, panes, lamps, karen


def tall_bay(name, x, y_wall, w, d, z_top, wall, win, unit, lod):
    """Canted bay running from the ground to under the cornice with a window
    on each face per floor and its own cornice cap."""
    fw = w - 2 * d
    pts = [(x - w / 2, y_wall), (x - fw / 2, y_wall - d), (x + fw / 2, y_wall - d), (x + w / 2, y_wall)]
    p = []
    p += A.walls(f'{name}_w', pts, A.rows(G, z_top, step=0.95, dense=()), mc=wall, closed=False, lod=lod)
    p += A.banded(f'{name}_base', pts, 0.0, G, board=0.35, lip=0.025, base_out=0.02, mc=A.STONE, closed=False, lod=lod)
    p += A.ring_band(f'{name}_water', pts, G - 0.12, G + 0.04, out=0.09, mc=A.STONE, closed=False, lod=lod)
    # cap: cornice crown following the bay outline
    o = A.offset(pts, 0.42, closed=False)
    v = [(px, py, z_top) for px, py in pts] + [(px, py, z_top) for px, py in o] + \
        [(px, py, z_top + 0.45) for px, py in o] + [(px, py, z_top + 0.45) for px, py in pts]
    n = 4
    f = []
    for k in range(3):
        f.append((k, k + 1, n + k + 1, n + k))                       # soffit (faces down)
        f.append((n + k, n + k + 1, 2 * n + k + 1, 2 * n + k))       # front
        f.append((2 * n + k, 2 * n + k + 1, 3 * n + k + 1, 3 * n + k))   # top
    f.append((0, n, 2 * n, 3 * n))
    f.append((3, 3 * n + 3, 2 * n + 3, n + 3))
    p.append(K.poly(f'{name}_cap', v, f, mc=UNITS[unit]['corn_mc'], bevel=0 if lod else 0.012, fix_normals=True))
    if not lod:
        fr = A.offset(pts, 0.05, closed=False)
        v = [(px, py, z_top - 0.4) for px, py in fr] + [(px, py, z_top) for px, py in fr]
        f = [(k, k + 1, 4 + k + 1, 4 + k) for k in range(3)]
        p.append(K.poly(f'{name}_frieze', v, f, mc=TRIM))
    # windows: front face + two canted faces per floor
    for fi, fz in enumerate(FLOORS):
        h = 2.0 if fi == 0 else (1.6 if fi == 1 else 1.4)
        z = fz + (0.5 if fi == 0 else SILL)
        pane = (0 if unit == 0 else 1) if fi == 0 else None
        p += win(f'{name}_f{fi}', (x, y_wall - d, z), 'front', fw - 0.35, h, pane=pane, lintel=A.STONE)
        for k in (-1, 1):
            mx = x + k * (fw / 2 + d / 2)
            my = y_wall - d / 2
            p += win(f'{name}_s{fi}{k}', (mx, my, z), k * 45.0, d * 1.414 - 0.4, h, lintel=A.STONE)
    # garden window in the bay base
    p += win(f'{name}_g', (x, y_wall - d - 0.02, 0.3), 'front', fw - 0.3, 0.55, lintel=None, meeting=0, sill=None)
    return p


def build(ctx):
    P0, panes, lamps, karen = building(0, ctx.rng)
    A.tri_report(P0)
    K.bake_ao(P0 + panes[0] + panes[1])
    lod0 = mesh.join(P0, 'lod0')
    pane1 = A.pane_node(panes[0], 'window_pane')
    pane2 = A.pane_node(panes[1], 'window_pane_2')

    P1, panes1, _, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(pane1) + mesh.tri_count(pane2)} '
          f'lod1={mesh.tri_count(lod1)}')

    for sfx, i, mx in (('', 0, -1.6), ('_2', 2, 12.0)):
        dx = door_x(i)
        gb.anchor('porch' + sfx, (dx, 0.35, G / 6))
        gb.anchor('door' + sfx, (dx, YF, G))
        gb.anchor('window' + sfx, (bay_x(i), 1.4, 0.0))
        gb.anchor('mailbox' + sfx, (mx, -1.4, 0.0))
    la = lamps[0]
    gb.anchor('porchlight', (la[0], la[1] - K.LIP - 0.14, la[2]))
    gb.anchor('karen', karen)
