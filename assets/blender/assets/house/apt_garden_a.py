"""apt_garden_a — two-storey 1960s garden apartment (two lots).

Long and low: two 11.5 m blocks under one shallow hip roof with 1.35 m
eaves, joined by an open breezeway (x 6..9) that holds a switchback stair
with floating treads and a front-gabled roof of its own. Ground floor in
buff brick with picture windows, patios behind low planter walls and
little concrete stoops (the two delivery targets: units B and C, either
side of the breezeway); the upper floor is lap siding (paint A) behind a
cantilevered balcony walkway with steel posts and pipe railings, doors and
ribbon windows along it.

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402

X0, X1 = -5.5, 20.5
BW = (6.0, 9.0)                       # breezeway
BLOCKS = ((X0, BW[0]), (BW[1], X1))
YF, YB = 1.8, 10.0
G = 0.3                               # ground floor (2 risers)
U = G + 2.8                           # upper floor / walkway deck
PLATE = U + 2.7                       # 5.8
RIDGE = PLATE + 1.05
WALK_Y = 0.5                          # walkway front edge
# unit doors (ground and upper share x); B and C are the delivery units
DOORS = (-0.6, 1.1, 13.9, 15.6)
PICT = (-3.0, 4.2, 10.8, 18.0)        # ground picture windows; 4.2 / 10.8 are window_pane(_2)
DELIVER = (1.1, 13.9)
POSTS = (-5.2, -1.6, 2.6, 5.85, 9.15, 12.4, 16.6, 20.2)

SIDING = ('M_Siding', 'siding.butter')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.charcoal')
BUFF = ('M_Brick', 'roof.terracotta')


def building(lod, rng=None):
    P, sid, panes = [], [], [[], []]
    # ---- blocks: brick ground floor, lap siding upstairs
    for bi, (a, b) in enumerate(BLOCKS):
        P += A.walls(f'brick{bi}', A.rect(a, b, YF, YB), A.rows(0.0, U, step=0.9), mc=BUFF, lod=lod)
        s = K.siding_bands(f'sid{bi}', a, b, YF, YB, U, PLATE, board=0.24, mc=SIDING, lod=lod)
        sid += s
        P += s
        P += A.ring_band(f'plinth{bi}', A.rect(a, b, YF, YB), 0.0, 0.3, out=0.05, mc=A.STONE, bottom=False, lod=lod)
        P += K.trim_ring(f'band{bi}', a, b, YF, YB, U - 0.12, U + 0.06, out=0.05, mc=TRIM, bevel=0 if lod else 0.012)
        P += K.corner_boards(f'cb{bi}', a, b, YF, YB, U + 0.06, PLATE, mc=TRIM, lod=lod)
    # ---- roof: one long low hip with wide eaves, plus a front gable over the breezeway
    P += K.hip_roof('roof', X0, X1, YF, YB, PLATE, RIDGE, eave=1.35, thick=0.16, mc=ROOF, trim=TRIM, lod=lod)
    gab = K.gable_roof('broof', BW[0] - 0.4, BW[1] + 0.4, 0.3, 5.9, PLATE + 0.05, RIDGE, axis='Y', eave=0.35,
                       rake=0.3, thick=0.14, mc=ROOF, trim=TRIM, siding=SIDING, ends=('lo',), tails=0, brackets=False,
                       vent=False, lod=lod)
    P += gab
    sid += [o for o in gab if '_gable_' in o.name]
    # the gable's posts (it reaches past the walkway)
    for k, x in enumerate((BW[0] - 0.25, BW[1] + 0.25)):
        P.append(A.box(f'gpost{k}', (0.16, 0.16, PLATE + 0.05), (x, 0.42, (PLATE + 0.05) / 2), mc=A.STEEL, open=('-z',)))
    # breezeway ceiling + back wall screens (it is open front and back)
    P.append(A.box('bceil', (BW[1] - BW[0], YB - YF, 0.12), ((BW[0] + BW[1]) / 2, (YF + YB) / 2, PLATE - 0.06), mc=TRIM,
                   open=('+z',)))
    P.append(A.box('bfloor', (BW[1] - BW[0], YB - YF + 0.6, 0.1), ((BW[0] + BW[1]) / 2, (YF + YB) / 2 - 0.3, 0.05),
                   mc=A.STONE_L, open=('-z',)))

    # ---- walkway: cantilevered deck along the whole front at U
    P.append(A.box('walk', (X1 - X0 + 0.2, YF - WALK_Y, 0.22), ((X0 + X1) / 2, (WALK_Y + YF) / 2, U - 0.11), mc=A.STONE_L,
                   bevel=0 if lod else 0.02, open=('+y',)))
    P.append(A.box('walkf', (X1 - X0 + 0.24, 0.08, 0.3), ((X0 + X1) / 2, WALK_Y - 0.03, U - 0.12), mc=TRIM,
                   bevel=0 if lod else 0.012))
    # landing over the breezeway, out to the stair top
    P.append(A.box('wland', (BW[1] - BW[0], 2.6 - YF + 0.05, 0.22), ((BW[0] + BW[1]) / 2, (YF + 2.6) / 2, U - 0.11),
                   mc=A.STONE_L, open=('-y', '+x', '-x')))
    for i, x in enumerate(POSTS):
        P.append(A.box(f'post{i}', (0.1, 0.1, U - 0.2), (x, WALK_Y + 0.12, (U - 0.2) / 2), mc=A.STEEL, open=('-z', '+z')))
        if not lod:
            P.append(A.box(f'pfoot{i}', (0.2, 0.2, 0.06), (x, WALK_Y + 0.12, 0.03), mc=A.STEEL, open=('-z',)))
    # pipe railing: posts every ~1.5 m, three horizontal rails (mid-century), trim cap
    ry = WALK_Y + 0.06
    P.append(A.box('rcap', (X1 - X0 + 0.1, 0.1, 0.06), ((X0 + X1) / 2, ry, U + 0.98), mc=TRIM, bevel=0 if lod else 0.01))
    if not lod:
        for k, z in enumerate((0.18, 0.45, 0.72)):
            P.append(A.box(f'rpipe{k}', (X1 - X0, 0.04, 0.04), ((X0 + X1) / 2, ry, U + z), mc=A.STEEL))
        n = 17
        for i in range(n + 1):
            x = X0 + 0.05 + i * (X1 - X0 - 0.1) / n
            P.append(A.box(f'rpost{i}', (0.05, 0.05, 0.95), (x, ry, U + 0.475), mc=A.STEEL, open=('-z', '+z')))
        for k, x in enumerate((X0 + 0.05, X1 - 0.05)):
            P += A.rail_run(f'rend{k}', (x, ry), (x, YF - 0.05), U, h=0.98, spacing=0.6, mc=A.STEEL, top=TRIM)

    # ---- switchback stair in the breezeway: up along the left half, back down the right half
    sx = (BW[0] + BW[1]) / 2
    mid = (U + 0.0) / 2
    P += A.stair_run('st1', sx - 0.72, 1.3, 2.9, 5.4, 0.2, mid, rail_side=(-1,), lod=lod)
    P.append(A.box('stland', (BW[1] - BW[0] - 0.1, 1.3, 0.16), (sx, 6.05, mid - 0.08), mc=A.STONE_L,
                   bevel=0 if lod else 0.015))
    for k in (-1, 1):
        P.append(A.box(f'stlp{k}', (0.1, 0.1, mid - 0.16), (sx + k * 1.35, 6.6, (mid - 0.16) / 2), mc=A.STEEL,
                       open=('-z', '+z')))
    P += A.stair_run('st2', sx + 0.72, 1.3, 5.4, 2.6, mid, U, rail_side=(1,), lod=lod)
    if not lod:
        P += A.rail_run('stlr', (BW[0] + 0.08, 6.65), (BW[1] - 0.08, 6.65), mid, h=0.95, spacing=0.5, mc=A.STEEL, top=TRIM)

    # ---- windows
    def win(name, x, y, z, face='front', w=1.2, h=1.3, pane=None, lip=0.0, mull=False, cheap=False, sill=TRIM):
        at = (x, y, z)
        if lod:
            if pane is not None:
                panes[pane] += A.glass_lod(name + '_g', at, face, w, h)
                return []
            return A.glass_lod(name + '_g', at, face, w, h)
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=sill, lintel=None, meeting=0, mull=mull, lip=lip,
                            frame_w=0.07, cheap=cheap, panes=panes[pane] if pane is not None else None)

    lamps = []
    for i, dx in enumerate(DOORS):
        deliver = dx in DELIVER
        # ground door + stoop
        P += A.door(f'gdoor{i}', (dx, YF, G), 'front', w=0.95, h=2.1, color=('door.teal', 'door.yellow',
                    'door.red', 'door.navy')[i], lite=True, lod=lod)
        P.append(A.box(f'stoop{i}', (1.6, YF - 0.35, G), (dx, (0.35 + YF) / 2, G / 2), mc=A.STONE,
                       bevel=0 if lod else 0.015, open=('+y', '-z')))
        P.append(A.box(f'step{i}', (1.3, 0.37, G / 2), (dx, 0.35 - 0.17, G / 4), mc=A.STONE,
                       bevel=0 if lod else 0.012, open=('+y', '-z')))
        if not lod:
            P.append(A.box(f'mat{i}', (0.8, 0.45, 0.02), (dx, 1.3, G + 0.01), mc=A.WOOD, open=('-z',)))
            lamp_at = (dx + (0.75 if i % 2 else -0.75), YF, G + 1.95)
            P += K.lamp(f'lamp{i}', lamp_at, 'front')
            if deliver:
                lamps.append(lamp_at)
                P += K.plaque(f'num{i}', (dx + (-0.75 if i % 2 else 0.75), YF, G + 1.7), 'front', digits=2)
        # upper door off the walkway + lamp
        P += A.door(f'udoor{i}', (dx, YF - K.LIP, U), 'front', w=0.95, h=2.05, color=('door.yellow', 'door.teal',
                    'door.navy', 'door.red')[i], lite=False, lod=lod)
    for i, x in enumerate(PICT):
        pane = (0 if x == 4.2 else 1) if x in (4.2, 10.8) else None
        P += win(f'pict{i}', x, YF, G + 0.6, w=2.3, h=1.7, pane=pane, mull=True)
        # ribbon window above it
        P += win(f'rib{i}', x, YF - K.LIP, U + 0.95, w=2.6, h=1.15, mull=True)
        # patio: slab and a low planter wall with shrubs
        if not lod:
            P.append(A.box(f'patio{i}', (2.9, YF - 0.3, 0.1), (x, (0.3 + YF) / 2, 0.05), mc=A.STONE_L, open=('-z', '+y')))
        P.append(A.box(f'pwall{i}', (2.9, 0.3, 0.55), (x, 0.32, 0.275), mc=BUFF, bevel=0 if lod else 0.015, open=('-z',)))
        if not lod:
            P.append(A.box(f'pcap{i}', (3.0, 0.38, 0.06), (x, 0.32, 0.58), mc=A.STONE, bevel=0.01))
            for k in (-1, 1):
                P += A.shrub(f'shr{i}{k}', (x + k * 0.8, 0.32, 0.55), r=0.32)
    # small high windows between the doors (kitchens / baths)
    for i, x in enumerate((-4.6, 2.55, 12.45, 19.6)):
        P += win(f'kit{i}', x, YF, G + 1.45, w=0.8, h=0.7)
        P += win(f'ukit{i}', x, YF - K.LIP, U + 1.45, w=0.8, h=0.7)
    # ---- sides
    for si, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
        for y in (4.0, 7.8):
            P += win(f'sg{si}{int(y)}', x, y, G + 0.9, face=face, w=1.2, cheap=True)
            P += win(f'su{si}{int(y)}', x, y, U + 0.95, face=face, w=1.2, lip=K.LIP, cheap=True)
    # ---- back: sliding doors to back patios + windows upstairs
    for i, x in enumerate((-3.0, 1.7, 4.2, 10.8, 13.3, 18.0)):
        P += win(f'bg{i}', x, YB, G + 0.75, face='back', w=1.4, h=1.3, cheap=True)
        P += win(f'bu{i}', x, YB + K.LIP, U + 0.95, face='back', w=1.4, h=1.15, cheap=True)
    for i, x in enumerate((-0.6, 15.6)):
        P += A.door(f'bdoor{i}', (x, YB, G), 'back', w=1.6, h=2.1, color='metal.aluminium', leaves=2, lod=lod)
        P.append(A.box(f'bpatio{i}', (3.2, 2.0, 0.1), (x, YB + 1.0, 0.05), mc=A.STONE_L, open=('-z', '-y')))
    # chimney stacks on the ridge at the unit party walls
    for i, x in enumerate((0.25, 14.75)):
        P += A.flue(f'flue{i}', x, 6.4, RIDGE - 0.6, w=0.9, d=0.7, h=1.6, mc=BUFF, lod=lod)
    # roof vents
    for i, (x, y) in enumerate(((0.5, 5.0), (14.5, 5.2))):
        P += A.vent(f'vent{i}', (x, y, RIDGE - 0.3), r=0.14, h=0.5, lod=lod)
    # front lawn shrubs at the ends of the building
    for i, x in enumerate((X0 - 0.4, X1 + 0.4)):
        P += A.shrub(f'ends{i}', (x, 1.2, 0.0), r=0.55, lod=lod)
    return P, sid, panes, lamps


def build(ctx):
    P0, sid0, panes, lamps = building(0, ctx.rng)
    A.tri_report(P0)
    K.bake_ao(P0 + panes[0] + panes[1], siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane1 = A.pane_node(panes[0], 'window_pane')
    pane2 = A.pane_node(panes[1], 'window_pane_2')

    P1, _, panes1, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(pane1) + mesh.tri_count(pane2)} '
          f'lod1={mesh.tri_count(lod1)}')

    for sfx, dx, wx, mx in (('', DELIVER[0], 4.2, -2.0), ('_2', DELIVER[1], 10.8, 17.0)):
        gb.anchor('porch' + sfx, (dx, 0.45, G))
        gb.anchor('door' + sfx, (dx, YF, G))
        gb.anchor('window' + sfx, (wx, 1.2, 0.0))
        gb.anchor('mailbox' + sfx, (mx, -1.4, 0.0))
    la = lamps[0]
    gb.anchor('porchlight', (la[0], la[1] - K.LIP - 0.14, la[2]))
    gb.anchor('karen', (DELIVER[0] + 0.45, 1.2, G))
