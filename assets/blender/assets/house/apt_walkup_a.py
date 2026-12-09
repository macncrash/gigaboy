"""apt_walkup_a — three-storey brick walk-up apartment block (two lots).

26 m wide, 10.6 m deep, flat roof behind a parapet with a bracketed cornice.
Two entrance pavilions (x = 1.5 and 13.5) step forward 0.5 m and rise to an
attic with a painted name panel; each has a stone stoop with iron rails, a
hung canopy, double door with transom, lanterns and an intercom. The ground
floor is banded stucco (paint A), the upper floors brick with stone sills
and lintels. A fire escape hangs on the centre bay; AC units and window
boxes break up the rows. Roof: stair bulkheads, a wooden water tank on a
steel stand, vents and chimney stacks.

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402

X0, X1 = -5.5, 20.5          # body
YF, YB = 2.0, 12.6           # front / back wall
YP = 1.5                     # pavilion front
PAV = ((-0.6, 3.6), (11.4, 15.6))
DOORS = (1.5, 13.5)
G = 0.45                     # ground floor level (3 risers)
FL = (G, G + 3.0, G + 6.0)   # floor levels
ROOF_Z = G + 9.0             # 9.45
PARA = ROOF_Z + 0.9          # parapet top
ATTIC = PARA + 0.75
BELT = (FL[1] - 0.15, FL[1])
SILL = 0.85
WIN_W, WIN_H = 1.1, 1.5
WING_X = (-4.15, -1.95, 17.05, 19.25)
MID_X = (4.85, 6.55, 8.45, 10.15)
FEATURE = (-1.95, 17.05)     # ground-floor windows that become window_pane(_2)
FE = (5.6, 9.4)              # fire escape span

SIDING = ('M_Siding', 'siding.barn')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.charcoal')


def footprint():
    """CCW outline with the two pavilion jogs on the front."""
    (a0, a1), (b0, b1) = PAV
    return [(X0, YF), (a0, YF), (a0, YP), (a1, YP), (a1, YF), (b0, YF), (b0, YP), (b1, YP), (b1, YF),
            (X1, YF), (X1, YB), (X0, YB)]


def front_y(x):
    return YP if any(a <= x <= b for a, b in PAV) else YF


def building(lod, rng=None):
    P, sid, panes = [], [], [[], []]
    fp = footprint()
    # ---- masses
    P += A.walls('brick', fp, A.rows(0.0, PARA), mc=A.BRICK, lod=lod)
    sid += A.banded('stucco', fp, 0.5, BELT[0], board=0.46, mc=SIDING, lod=lod)
    P += sid
    P += A.ring_band('plinth', fp, 0.0, 0.55, out=0.07, mc=A.STONE, bottom=False, lod=lod)
    P += A.ring_band('belt', fp, BELT[0], BELT[1] + 0.02, out=0.08, mc=A.STONE, bevel=0, lod=lod)
    if not lod:
        P += A.ring_band('sillc', fp, FL[2] + SILL - 0.08, FL[2] + SILL - 0.02, out=0.05, mc=A.STONE, bevel=0)
    P += A.flat_roof('roof', X0, X1, YF, YB, ROOF_Z, parapet=PARA - ROOF_Z, deck=ROOF, lod=lod)
    # cornice: wall runs between the pavilions, pavilions get their own
    runs = [(X0, PAV[0][0], YF), (PAV[0][0], PAV[0][1], YP), (PAV[0][1], PAV[1][0], YF),
            (PAV[1][0], PAV[1][1], YP), (PAV[1][1], X1, YF)]
    for i, (a, b, y) in enumerate(runs):
        P += A.cornice(f'corn{i}', a, b, y, ROOF_Z, proj=0.42, h=0.5, mc=TRIM, frieze=SIDING,
                       brackets=1.5, lod=lod)
    # side cornice returns (short, so the end of the front crown is closed)
    for i, x in enumerate((X0, X1)):
        P.append(A.box(f'cret{i}', (0.42, 1.2, 0.5), (x + (-0.21 if i == 0 else 0.21), YF + 0.6, ROOF_Z + 0.25),
                       mc=TRIM, bevel=0 if lod else 0.015))
    # pavilion attics with a painted name panel
    for i, (a, b) in enumerate(PAV):
        cx = (a + b) / 2
        P.append(A.box(f'attic{i}', (b - a, 1.0, ATTIC - PARA + 0.3), (cx, YP + 0.5, (ATTIC + PARA - 0.3) / 2), mc=A.BRICK,
                       bevel=0 if lod else 0.02, open=('-z',)))
        P.append(A.box(f'atcap{i}', (b - a + 0.2, 1.2, 0.14), (cx, YP + 0.5, ATTIC + 0.07), mc=A.STONE,
                       bevel=0 if lod else 0.02))
        P.append(A.box(f'atpan{i}', (b - a - 1.0, 0.06, 0.42), (cx, YP - 0.03, (ATTIC + PARA) / 2 + 0.05), mc=SIDING,
                       bevel=0 if lod else 0.01, open=('+y',)))
        if not lod:
            P.append(A.box(f'atpf{i}', (b - a - 0.8, 0.05, 0.56), (cx, YP - 0.012, (ATTIC + PARA) / 2 + 0.05), mc=TRIM,
                           open=('+y',)))
            # little pediment block on top
            P.append(K.prism(f'atped{i}', [(-0.9, 0), (0.9, 0), (0, 0.42)], 0.3, (cx, YP + 0.2, ATTIC + 0.14), mc=A.STONE,
                             axis='Y', bevel=0.01))

    # ---- front windows
    def win(name, x, y, z, face='front', w=WIN_W, h=WIN_H, key=False, pane=None, lip=0.0, **kw):
        at = (x, y, z)
        if lod:
            if pane is not None:
                panes[pane] += A.glass_lod(name + '_g', at, face, w, h)
                return []
            return A.glass_lod(name + '_g', at, face, w, h)
        return A.apt_window(name, at, face, w, h, mc=TRIM, key=key, lip=lip, cheap=face != 'front',
                            panes=panes[pane] if pane is not None else None, **kw)

    for fi, fz in enumerate(FL):
        z = fz + SILL
        for xi, x in enumerate(WING_X + MID_X):
            pane = FEATURE.index(x) if (fi == 0 and x in FEATURE) else None
            ww = 1.3 if fi == 0 and x in WING_X else WIN_W
            P += win(f'wf{fi}_{xi}', x, YF, z,
                     w=ww, key=fi > 0 and x in MID_X, lip=0.06 if fi == 0 else 0.0, pane=pane, mull=fi == 0 and x in WING_X)
        # pavilion windows (paired, upper floors) with a painted spandrel between floors
        for pi, (a, b) in enumerate(PAV):
            cx = (a + b) / 2
            if fi == 0:
                continue
            for k in (-1, 1):
                P += win(f'wp{fi}{pi}{k}', cx + k * 0.66, YP, z, w=0.85, h=1.6)
            if not lod:
                P.append(A.box(f'spand{fi}{pi}', (2.4, 0.05, 0.62), (cx, YP - 0.025, fz - 0.4 + (0.1 if fi == 1 else 0)),
                               mc=SIDING, open=('+y',)))
                P.append(A.box(f'spandf{fi}{pi}', (2.56, 0.04, 0.74), (cx, YP - 0.01, fz - 0.4 + (0.1 if fi == 1 else 0)),
                               mc=TRIM, open=('+y',)))
    # ---- entrances
    lamps = []
    karens = []
    for i, dx in enumerate(DOORS):
        P += A.stoop(f'stoop{i}', dx, 0.5, YP, G, w=2.1, n=3, tread=0.25, lod=lod)
        if lod:
            P.append(A.box(f'door{i}', (1.3, 0.06, 2.5), (dx, YP - 0.03, G + 1.25), mc=('M_Base', 'door.navy'),
                           open=('+y',)))
        else:
            # double door (two leaves) + transom + pilaster surround
            P += A.door(f'door{i}', (dx, YP - 0.05, G), 'front', w=1.28, h=2.15, color='door.navy', leaves=2)
            P.append(A.box(f'trans{i}', (1.3, 0.02, 0.36), (dx, YP - 0.06, G + 2.62), mc=A.GLASS, open=('+y',)))
            P.append(A.box(f'transbar{i}', (1.36, 0.06, 0.07), (dx, YP - 0.09, G + 2.42), mc=TRIM, open=('+y',)))
            for k in (-1, 1):
                P.append(A.box(f'pil{i}{k}', (0.26, 0.12, 2.5), (dx + k * 0.84, YP - 0.06, G + 1.25), mc=TRIM,
                               bevel=0.012, open=('+y', '-z')))
                P.append(A.box(f'pilb{i}{k}', (0.32, 0.16, 0.3), (dx + k * 0.84, YP - 0.08, G + 0.15), mc=A.STONE,
                               bevel=0.01, open=('+y', '-z')))
            P.append(A.box(f'ent{i}', (2.05, 0.16, 0.22), (dx, YP - 0.08, G + 2.92), mc=TRIM, bevel=0.012, open=('+y',)))
            P += A.intercom(f'icom{i}', (dx + 1.25, YP - 0.05, G + 1.35), 'front')
            P += K.plaque(f'num{i}', (dx, YP - 0.15, G + 2.92), 'front')
            lamp_at = (dx - 1.3, YP - 0.05, G + 2.15)
            P += K.lamp(f'lamp{i}', lamp_at, 'front')
            lamps.append(lamp_at)
        P += A.canopy(f'can{i}', dx, YP, G + 2.98, w=2.3, d=1.05, mc=TRIM, top=ROOF, lod=lod)
        karens.append((dx - 0.55, 1.05, G))
    # ---- fire escape on the middle bay
    P += A.fire_escape('fe', FE[0], FE[1], YF, [FL[1], FL[2]], depth=1.1, lod=lod)
    # ---- AC units and window boxes (front)
    if not lod:
        for x, fi in ((-4.15, 2), (19.25, 1), (10.15, 2), (4.85, 1)):
            P += A.ac_unit(f'ac{fi}{x:.0f}'.replace('-', 'm'), (x, YF, FL[fi] + SILL + 0.02), 'front')
        for x, fi, fl in ((-1.95, 1, 'flower.red'), (17.05, 2, 'flower.pink'), (-4.15, 1, 'flower.yellow'),
                          (19.25, 2, 'flower.white')):
            P += A.window_box(f'wbx{fi}{x:.0f}'.replace('-', 'm'), (x, YF - 0.1, FL[fi] + SILL - 0.08), 'front',
                              w=1.15, flowers=fl)
    # ---- hedges in the front yard strip
    for i, (a, b) in enumerate(((-5.3, -0.1), (3.0, 4.9), (10.1, 12.0), (15.1, 20.3))):
        P += A.hedge(f'hedge{i}', a, b, 0.35, 1.25, h=0.75, lod=lod)

    # ---- sides
    for si, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
        for fi, fz in enumerate(FL):
            for y in (4.2, 10.4):
                P += win(f'ws{si}{fi}_{int(y)}', x, y, fz + SILL, face=face, w=1.0, key=False,
                         lip=0.06 if fi == 0 else 0.0)
        # chimney breast up the side wall
        sx = x + (-0.3 if si == 0 else 0.3)
        P.append(A.box(f'cbreast{si}', (0.6, 1.4, PARA + 1.5), (sx, 7.3, (PARA + 1.5) / 2), mc=A.BRICK_D,
                       bevel=0 if lod else 0.02, open=('-z',)))
        if not lod:
            P.append(A.box(f'ccrown{si}', (0.74, 1.54, 0.12), (sx, 7.3, PARA + 1.56), mc=A.STONE))
            for k in (-1, 1):
                P.append(K.cyl(f'cpot{si}{k}', 0.1, 0.32, (sx, 7.3 + k * 0.35, PARA + 1.78), mc=A.TERRA, segs=6))
    # ---- back: windows on the same columns, stair windows at the half landings, two back doors
    for fi, fz in enumerate(FL):
        for xi, x in enumerate(WING_X + MID_X):
            P += win(f'wb{fi}_{xi}', x, YB, fz + SILL, face='back',
                     lip=0.06 if fi == 0 else 0.0, key=False)
    for i, dx in enumerate(DOORS):
        for fi in (0, 1, 2):
            P += win(f'wst{i}{fi}', dx, YB, FL[fi] + 1.75, face='back', w=0.9, h=1.0, key=False,
                     lip=0.06 if fi == 0 else 0.0)
        P += A.door(f'bdoor{i}', (dx, YB + 0.05, G), 'back', w=0.95, h=2.1, color='door.teal', lod=lod)
        P += K.stoop(f'bstoop{i}', (dx, YB, 0.0), 'back', w=1.4, d=1.0, h=G, rail=False, lod=lod)
    # ---- roof
    for i, dx in enumerate(DOORS):
        P += A.bulkhead(f'bulk{i}', dx - 1.3, dx + 1.3, 3.4, 5.6, ROOF_Z, h=2.3, door_face='back', lod=lod)
    P += A.water_tank('tank', (7.5, 8.6, ROOF_Z), r=1.2, h=2.1, legs=1.7, cap=ROOF, lod=lod)
    for i, (x, y) in enumerate(((3.2, 10.6), (11.8, 10.2), (-3.0, 6.0))):
        P += A.vent(f'vent{i}', (x, y, ROOF_Z), lod=lod)
    if not lod:
        # skylight hatch
        P.append(A.box('hatch', (1.2, 1.2, 0.4), (16.5, 9.5, ROOF_Z + 0.2), mc=A.ALU, open=('-z',)))
        P.append(A.box('hatchg', (0.9, 0.9, 0.05), (16.5, 9.5, ROOF_Z + 0.42), mc=A.GLASS_D, open=('-z',)))
    return P, sid, panes, lamps, karens


def build(ctx):
    P0, sid0, panes, lamps, karens = building(0, ctx.rng)
    A.tri_report(P0)
    K.bake_ao(P0 + panes[0] + panes[1], siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane1 = A.pane_node(panes[0], 'window_pane')
    pane2 = A.pane_node(panes[1], 'window_pane_2')

    P1, _, panes1, _, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(pane1) + mesh.tri_count(pane2)} '
          f'lod1={mesh.tri_count(lod1)}')

    for sfx, dx, wx, mx in (('', DOORS[0], FEATURE[0], 4.6), ('_2', DOORS[1], FEATURE[1], 10.6)):
        gb.anchor('porch' + sfx, (dx, 0.5, G))
        gb.anchor('door' + sfx, (dx, YP, G))
        gb.anchor('window' + sfx, (wx, YF - 0.6, 0.0))
        gb.anchor('mailbox' + sfx, (mx, -1.4, 0.0))
    la = lamps[0]
    gb.anchor('porchlight', (la[0], la[1] - K.LIP - 0.14, la[2]))
    gb.anchor('karen', karens[0])
