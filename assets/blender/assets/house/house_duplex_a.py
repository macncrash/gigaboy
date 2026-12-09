"""house_duplex_a — two-family side-by-side duplex (one lot).

Two-storey lap-sided box (9 x 8 m) under a side-gabled roof, with mirrored
two-storey canted bays at both front corners, each crowned by its own front
gable with corner brackets. A shared hipped porch in the middle holds the
two front doors side by side (deliver to the left one), a lantern and a
pair of wall mailboxes between them. Shared driveway on the right (side
door + stoop on that wall), a chimney on the left wall, two back doors.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402

X0, X1, YF, YB = -5.5, 3.5, 2.6, 10.6
G = 0.5
F2 = G + 2.8                     # upper floor
PLATE, RIDGE = 5.9, 8.0
DOORS = (-2.0, 0.0)
BAYS = (-4.25, 2.25)
BAY_W, BAY_D = 2.2, 0.6
SIDING = ('M_Siding', 'siding.mustard')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.slate')
CHIM_Y = 6.6


def house(lod, rng=None):
    P, sid, panes = [], [], []
    s = K.siding_bands('walls', X0, X1, YF, YB, G - 0.08, PLATE, mc=SIDING, lod=lod)
    sid += s
    P += s
    P += K.foundation('found', X0, X1, YF, YB, height=G, lod=lod)
    if not lod:
        P += K.trim_ring('water', X0, X1, YF, YB, G - 0.1, G + 0.04, out=0.045)
        P += K.trim_ring('belt', X0, X1, YF, YB, F2 - 0.16, F2 + 0.02, out=0.05)
    P += K.corner_boards('corner', X0, X1, YF, YB, G + 0.04, PLATE, lod=lod)
    roof = K.gable_roof('roof', X0, X1, YF, YB, PLATE, RIDGE, axis='X', eave=0.5, rake=0.4, tails=0, brackets=False, vent=False,
                        mc=ROOF, trim=TRIM, siding=SIDING, skip=(), lod=lod)
    P += roof
    sid += [o for o in roof if '_gable_' in o.name]

    # ---- mirrored two-storey canted bays with front gables
    for bi, bx in enumerate(BAYS):
        fw = BAY_W - 2 * BAY_D
        pts = [(bx - BAY_W / 2, YF), (bx - fw / 2, YF - BAY_D), (bx + fw / 2, YF - BAY_D), (bx + BAY_W / 2, YF)]
        if lod:
            bw = A.walls(f'bay{bi}', pts, [0.0, PLATE], mc=SIDING, closed=False, lod=1)
        else:
            bw = A.banded(f'bay{bi}', pts, G - 0.08, PLATE, board=0.4, lip=K.LIP, base_out=0.0, mc=SIDING, closed=False)
            P += A.ring_band(f'bayf{bi}', pts, 0.0, G, out=0.05, mc=K.CONCRETE, closed=False, bottom=False)
            P += A.ring_band(f'bayb{bi}', pts, F2 - 0.16, F2 + 0.02, out=0.05, mc=TRIM, closed=False)
        sid += bw
        P += bw
        # ceiling slab closing the cut corners under the gable
        P.append(A.box(f'bceil{bi}', (BAY_W + 0.1, BAY_D + 0.05, 0.22), (bx, YF - BAY_D / 2, PLATE - 0.11), mc=TRIM))
        g = K.gable_roof(f'fg{bi}', bx - BAY_W / 2, bx + BAY_W / 2, YF - BAY_D, YF + 4.0, PLATE, RIDGE - 0.35,
                         axis='Y', eave=0.15, rake=0.35, ends=('lo',), tails=0, brackets=False, vent=False, mc=ROOF,
                         trim=TRIM, siding=SIDING, lod=lod)
        P += g
        sid += [o for o in g if '_gable_' in o.name]
        if not lod:
            # corner brackets under the gable where the bay is cut away
            for k in (-1, 1):
                P.append(K.prism(f'bbr{bi}{k}', [(0, PLATE - 0.22), (0, PLATE - 0.75), (-BAY_D + 0.05, PLATE - 0.22)],
                                 0.1, (bx + k * (BAY_W / 2 - 0.05), YF, 0), mc=TRIM, axis='X'))
        # windows on the bay faces, both floors (ground front face = breakable pane on the right bay)
        for fi, z in enumerate((G + 0.55, F2 + 0.75)):
            h = 1.55 if fi == 0 else 1.4
            fa = (bx, YF - BAY_D - K.LIP + 0.0, z)
            if fi == 0 and bi == 1:
                if lod:
                    panes += A.glass_lod('bpane', fa, 'front', fw - 0.3, h)
                else:
                    pw = K.window(f'bw{bi}{fi}', fa, 'front', w=fw - 0.3, h=h, upper=2)
                    panes += [o for o in pw if o.name.endswith('_glass')]
                    P += [o for o in pw if not o.name.endswith('_glass')]
            else:
                P += K.window(f'bw{bi}{fi}', fa, 'front', w=fw - 0.3, h=h, upper=2, lod=lod)
            for k in (-1, 1):
                mx, my = bx + k * (fw / 2 + BAY_D / 2), YF - BAY_D / 2
                P += K.window(f'bs{bi}{fi}{k}', (mx, my, z), k * 45.0, w=BAY_D * 1.414 - 0.32, h=h, upper=1, lod=lod)

    # ---- shared porch, two doors
    porch, info = K.porch('porch', -2.95, 0.95, y_front=0.35, y_wall=YF, deck_z=G, step_x=-1.0, step_w=2.6,
                          beam_z=2.6, roof='hip', lod=lod)
    P += porch
    for i, (dx, col) in enumerate(zip(DOORS, ('door.red', 'door.teal'))):
        P += K.door(f'door{i}', (dx, YF, G), 'front', w=0.9, color=col, lod=lod)
        P += K.plaque(f'num{i}', (dx, YF, G + 2.55), 'front', digits=3, lod=lod)
    lamp_at = (-1.0, YF, G + 2.0)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    if not lod:
        for k in (-1, 1):
            P += A.mailslots(f'mbox{k}', (-1.0 + k * 0.28, YF - K.LIP, G + 1.15), 'front', n=1)
    # upper floor windows over the doors
    for i, dx in enumerate(DOORS):
        P += K.window(f'uw{i}', (dx, YF, F2 + 0.75), 'front', w=0.85, h=1.4, lod=lod)

    # ---- left side: chimney between two windows a floor
    P += K.chimney('chimney', (X0, CHIM_Y, 0), 'left', top=RIDGE + 0.6, lod=lod)
    for fi, z in enumerate((G + 0.55, F2 + 0.75)):
        for i, y in enumerate((4.2, 9.0)):
            P += K.window(f'wl{fi}{i}', (X0, y, z), 'left', w=0.9, h=1.35, upper=1, lod=lod)
    # ---- right side (driveway): side door + stoop, windows
    P += K.door('sdoor', (X1, 7.4, G), 'right', w=0.9, color='door.navy', lites=1, lod=lod)
    P += K.stoop('sstoop', (X1, 7.4, 0.0), 'right', w=1.3, d=0.9, h=G, lod=lod)
    for fi, z in enumerate((G + 0.55, F2 + 0.75)):
        for i, y in enumerate((4.2, 9.4)):
            P += K.window(f'wr{fi}{i}', (X1, y, z), 'right', w=0.9, h=1.35, upper=1, lod=lod)
    # ---- back: two doors + stoops, four windows up, two down
    for i, dx in enumerate((-3.2, 1.2)):
        P += K.door(f'bdoor{i}', (dx, YB, G), 'back', w=0.9, color=('door.red', 'door.teal')[i], lites=1, lod=lod)
        P += K.stoop(f'bstoop{i}', (dx, YB, 0.0), 'back', w=1.3, d=0.9, h=G, rail=False, lod=lod)
    for i, x in enumerate((-4.6, -1.0, 2.6)):
        P += K.window(f'wbg{i}', (x, YB, G + 0.55), 'back', w=0.9 if i != 1 else 1.4, h=1.35, upper=1, lod=lod)
    for i, x in enumerate((-4.0, -1.0, 2.0)):
        P += K.window(f'wbu{i}', (x, YB, F2 + 0.75), 'back', w=0.9, h=1.3, upper=1, lod=lod)
    return P, sid, panes, info, lamp_at


def build(ctx):
    P0, sid0, panes, info, lamp_at = house(0, ctx.rng)
    A.tri_report(P0)
    K.bake_ao(P0 + panes, siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane = A.pane_node(panes, 'window_pane')

    P1, _, panes1, _, _ = house(1)
    K.bake_ao(P1 + panes1, siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)}')

    gb.anchor('porch', (DOORS[0], 0.4, G))
    gb.anchor('door', (DOORS[0], YF, G))
    gb.anchor('window', (BAYS[1], 1.4, 0.0))
    gb.anchor('mailbox', (-4.6, -1.4, 0.0))
    gb.anchor('driveway', (5.2, 0.0, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', (DOORS[1] + 0.5, 1.4, G))
