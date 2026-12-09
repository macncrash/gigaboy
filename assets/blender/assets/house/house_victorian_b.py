"""house_victorian_b — narrow "painted lady" (Second Empire row-house type).

5.6 m wide, 11 m deep, three storeys over a raised brick basement: two
storeys of lap siding with a stacked two-storey canted bay on the left (its
ground-floor glass is the breakable `window_pane`), a deep bracketed cornice,
and a steep bell-flared mansard third storey with pedimented dormers. The
front door sits high on the right, reached by a tall side-running stoop with
iron-look railings; the landing is the delivery target. Three-colour scheme:
paint A body, paint B trim, paint C mansard + accent panels. No driveway.
"""
import os
import sys
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a3_kit as V  # noqa: E402

X0, X1, Y0, Y1 = -2.8, 2.8, 1.6, 12.6
BASE, FLOOR, F2, PLATE = 1.15, 1.2, 4.1, 7.0
MAN0, MAN1 = 7.28, 9.6               # mansard foot / curb
BAY_X, BAY_W, BAY_D = -1.3, 2.5, 0.65
DOOR_X = 1.5
LAND = (0.8, 2.45, 0.42)             # landing x0, x1, front y
STEP_X1 = 4.3                        # foot of the stoop
SILL1, SILL2 = FLOOR + 0.55, F2 + 0.6
WIN_H = 1.75
ACCENT = ('M_Roof', 'roof.charcoal')   # paint C: mansard + accent panels


def body(lod):
    P, sid = [], []
    fp = [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)]
    s = V.siding_poly('walls', fp, BASE, PLATE, board=0.24, lod=lod)
    P += s
    sid += s
    P += V.ring_poly('base', fp, 0.0, BASE + 0.03, 0.07, K.BRICK, bevel=0 if lod else 0.02, bottom=False)
    P += V.corner_posts('corner', fp, BASE, PLATE - 0.4, w=0.16, lod=lod)
    if not lod:
        P += V.ring_poly('water', fp, BASE, BASE + 0.14, 0.05, bevel=0)
        P += V.ring_poly('belt', fp, F2 - 0.2, F2 + 0.08, 0.045, bevel=0.01)
        # basement: dark vent grilles front + sides
        for i, (at, face) in enumerate((((0.3, Y0, 0.55), 'front'), ((X0, 4.5, 0.55), 'left'), ((X0, 9.5, 0.55), 'left'),
                                         ((X1, 4.5, 0.55), 'right'), ((X1, 9.5, 0.55), 'right'))):
            F = K.frame(at, face)
            P.append(K.box(f'vent{i}', (0.7, 0.04, 0.3), (0, -0.08, 0), F, ('M_Base', 'glass.dark'), open=('+y',)))
            P.append(K.box(f'ventc{i}', (0.86, 0.03, 0.44), (0, -0.06, 0), F, K.CONCRETE, open=('+y',)))
    return P, sid


def cornice(lod):
    """Deep bracketed cornice at the plate, wrapping the bay front."""
    P = []
    bay = V.bay_outline(BAY_X, Y0, BAY_W, BAY_D)
    # plan of the cornice line: body front with the bay bump, then the sides
    line = [(X0, Y0), bay[0], bay[1], bay[2], bay[3], (X1, Y0), (X1, Y1), (X0, Y1)]
    # remove duplicate points
    pl = []
    for q in line:
        if not pl or abs(pl[-1][0] - q[0]) + abs(pl[-1][1] - q[1]) > 1e-4:
            pl.append(q)
    P += V.ring_poly('frieze', pl, PLATE - 0.55, PLATE - 0.05, 0.03, ACCENT, bevel=0, closed=True, bottom=True)
    P += V.ring_poly('fband', pl, PLATE - 0.62, PLATE - 0.5, 0.07, bevel=0)
    P += V.ring_poly('crown', pl, PLATE - 0.05, PLATE + 0.22, 0.42, bevel=0 if lod else 0.015)
    # flat tin deck over the bay top, level with the crown
    bpts = [bay[0], bay[1], bay[2], bay[3], (bay[3][0], Y0 + 0.3), (bay[0][0], Y0 + 0.3)]
    P.append(K.prism('bay_deck', bpts, 0.08, (0, 0, PLATE + 0.26), mc=ACCENT, axis='Z'))
    if not lod:
        P += V.ring_poly('crown2', pl, PLATE + 0.22, PLATE + 0.3, 0.3, bevel=0, bottom=False)
        # brackets: front runs + bay faces + first part of each side
        runs = [((X0, Y0), bay[0], 1), (bay[0], bay[1], 1), (bay[1], bay[2], 2), (bay[2], bay[3], 1), (bay[3], (X1, Y0), 3)]
        for i, (a, b, n) in enumerate(runs):
            # pairs at the ends of each run look best: place at the run ends
            P += V.cornice_brackets(f'brk{i}', a, b, PLATE - 0.05, n, V.face_angle(a, b), size=(0.36, 0.62), thick=0.12)
        for i, (a, b) in enumerate((((X1, Y0), (X1, Y1)), ((X0, Y1), (X0, Y0)))):
            P += V.cornice_brackets(f'brs{i}', a, b, PLATE - 0.05, 4, V.face_angle(a, b), size=(0.36, 0.62), thick=0.12)
        for i, q in enumerate(((X0, Y0), (X1, Y0))):
            P += V.cornice_brackets(f'brc{i}', q, q, PLATE - 0.05, 1, 0, size=(0.36, 0.62), thick=0.14)
    return P


def mansard(lod):
    P = []
    fp = [(X0 - 0.02, Y0 + 0.05), (X1 + 0.02, Y0 + 0.05), (X1 + 0.02, Y1), (X0 - 0.02, Y1)]
    P += V.mansard('mansard', fp, MAN0, MAN1, inset=0.75, overhang=0.1, flare=0.4, mc=ACCENT, top_rise=0.3, lod=lod)
    # dormers: two front, two each side
    slope_in = (0.75 + 0.1) / (MAN1 - MAN0)
    dormers = [((BAY_X, Y0), 'front'), ((DOOR_X, Y0), 'front'),
               ((X0, 5.0), 'left'), ((X0, 9.0), 'left'), ((X1, 5.0), 'right'), ((X1, 9.0), 'right'),
               ((-1.2, Y1), 'back'), ((1.2, Y1), 'back')]
    for i, ((x, y), face) in enumerate(dormers):
        ang = K.FACES[face]
        F = K.frame((x, y, 0), ang)
        w, z0, z1 = 1.15, MAN0 + 0.05, MAN0 + 1.9
        yf = -0.12                            # dormer face just ahead of the wall line
        d = 1.3
        bev = 0 if lod else 0.012
        P.append(K.box(f'dorm{i}', (w, d, z1 - z0), (0, yf + d / 2, (z0 + z1) / 2), F, K.SIDING, bevel=bev, open=('-z', '+y')))
        # pediment roof (trim) over the dormer
        P.append(K.prism(f'dorm{i}_ped', [(-w / 2 - 0.14, 0), (w / 2 + 0.14, 0), (0, 0.42)], d + 0.12,
                         (0, yf + d / 2 - 0.08, z1), F, K.TRIM, bevel=bev, axis='Y'))
        if not lod:
            P.append(K.box(f'dorm{i}_ent', (w + 0.2, 0.18, 0.12), (0, yf - 0.02, z1 - 0.04), F, K.TRIM, bevel=0.01))
        win = V.window(f'dorm{i}_w', tuple(F @ Vector((0, yf, z0 + 0.3))), ang, w=0.68, h=1.15, hood=False, lod=lod)
        P += win
    del slope_in
    # two chimneys on the party walls
    for i, x in enumerate((X0 + 0.45, X1 - 0.45)):
        y = 7.6 + i * 1.6
        P.append(K.box(f'chim{i}', (0.6, 0.9, 2.2), (x, y, MAN1 + 0.2), mc=K.BRICK, bevel=0 if lod else 0.02, open=('-z',)))
        if not lod:
            P.append(K.box(f'chim{i}_cap', (0.72, 1.02, 0.12), (x, y, MAN1 + 1.26), mc=K.CONCRETE, bevel=0.015))
    return P


def bay(lod):
    parts, panes = V.bay_stack('bay', BAY_X, Y0, BAY_W, BAY_D, BASE, (SILL1, SILL2), PLATE - 0.55, win=(WIN_H, 0.9),
                               panel=ACCENT, lod=lod)
    sid = [o for o in parts if o.name.startswith('bay_wall')]
    pts = V.bay_outline(BAY_X, Y0, BAY_W, BAY_D)
    parts += V.ring_poly('bay_base', pts, 0.0, BASE + 0.03, 0.07, K.BRICK, bevel=0 if lod else 0.02, bottom=False, closed=False)
    if not lod:
        parts += V.ring_poly('bay_water', pts, BASE, BASE + 0.14, 0.05, bevel=0, closed=False)
        parts += V.ring_poly('bay_belt', pts, F2 - 0.2, F2 + 0.08, 0.045, bevel=0.01, closed=False)
    return parts, sid, panes


def stoop(lod):
    """Landing at the door + straight flight down to +X, brick under,
    iron-look railings."""
    P = []
    lx0, lx1, ly = LAND
    bev = 0 if lod else 0.015
    P.append(K.box('land_base', (lx1 - lx0, Y0 - ly, FLOOR - 0.08), ((lx0 + lx1) / 2, (ly + Y0) / 2, (FLOOR - 0.08) / 2),
                   mc=K.BRICK, bevel=bev, open=('-z', '+y')))
    P.append(K.box('land_top', (lx1 - lx0 + 0.08, Y0 - ly + 0.06, 0.08), ((lx0 + lx1) / 2, (ly + Y0) / 2 - 0.03, FLOOR - 0.04),
                   mc=K.CONCRETE, bevel=bev, open=('+y',)))
    n = 7
    rise = FLOOR / n
    run = (STEP_X1 - lx1) / (n - 1)
    sy0, sy1 = ly, ly + 1.15
    for i in range(n - 1):
        z = FLOOR - rise * (i + 1)
        x0 = lx1 + i * run
        P.append(K.box(f'step{i}', (run + 0.02, sy1 - sy0, z), (x0 + run / 2, (sy0 + sy1) / 2, z / 2), mc=K.CONCRETE,
                       bevel=0 if lod else 0.008, open=('-z',)))
    # iron rails
    zt = FLOOR
    P += V.iron_rail('rail_lf', (lx0 + 0.04, ly + 0.04), (lx1, ly + 0.04), zt, h=0.95, spacing=0.17, lod=lod)
    P += V.iron_rail('rail_ll', (lx0 + 0.04, Y0 - 0.03), (lx0 + 0.04, ly + 0.04), zt, h=0.95, newels=False, lod=lod)
    for k, y in enumerate((sy0 + 0.04, sy1 - 0.04)):
        P += V.iron_rail(f'rail_s{k}', (lx1, y), (STEP_X1 - 0.1, y), zt, z1=rise, h=0.95, newels=k == 0, lod=lod)
    if not lod:
        P += K.planter('pot', (lx0 + 0.3, Y0 - 0.32, FLOOR), flowers='flower.red')
    return P


def front(lod):
    P = []
    P += K.door('door', (DOOR_X, Y0, FLOOR), 'front', w=1.0, h=2.25, color='door.navy', lites=2, lod=lod)
    tz = FLOOR + 2.25 + 0.3
    P += V.window('transom', (DOOR_X, Y0, tz), 'front', w=1.0, h=0.38, meeting=0, hood=False, lod=lod)
    # bracketed door hood
    hz = tz + 0.55
    P.append(K.box('hood', (1.7, 0.6, 0.14), (DOOR_X, Y0 - 0.3, hz), mc=K.TRIM, bevel=0 if lod else 0.015))
    if not lod:
        P.append(K.box('hood_cap', (1.8, 0.7, 0.07), (DOOR_X, Y0 - 0.33, hz + 0.1), mc=ACCENT, bevel=0.01))
        for k in (-1, 1):
            P += V.cornice_brackets(f'hood_br{k}', (DOOR_X + k * 0.72, Y0), (DOOR_X + k * 0.72, Y0), hz - 0.07, 1, 0,
                                    size=(0.5, 0.55), thick=0.1)
    lamp_at = (DOOR_X - 0.78, Y0, FLOOR + 1.95)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    # second floor over the door
    P += V.window('winF2', (DOOR_X, Y0, SILL2), 'front', w=0.85, h=WIN_H, mullion=True, lod=lod)
    if not lod:
        P.append(K.box('winF2_ped', (1.25, 0.12, 0.1), (DOOR_X, Y0 - 0.08, SILL2 + WIN_H + 0.28), mc=K.TRIM, bevel=0.01))
    return P, lamp_at


def sides(lod):
    P = []
    for face, x in (('left', X0), ('right', X1)):
        for i, y in enumerate((4.2, 8.0, 11.0)):
            for k, sill in enumerate((SILL1, SILL2)):
                if i == 2 and k == 0:
                    continue
                P += V.window(f'win{face[0]}{k}{i}', (x, y, sill), face, w=0.8, h=WIN_H - 0.15, lod=lod)
    for i, x in enumerate((-1.4, 1.3)):
        P += V.window(f'winB{i}', (x, Y1, SILL2), 'back', w=0.85, h=WIN_H - 0.15, lod=lod)
    P += V.window('winB2', (-1.4, Y1, SILL1), 'back', w=0.85, h=WIN_H - 0.15, lod=lod)
    # garden door at basement level + small landing
    P += K.door('bdoor', (1.3, Y1, 0.17), 'back', w=0.9, h=2.0, color='door.teal', lites=1, lod=lod)
    P.append(K.box('bstep', (1.3, 0.5, 0.17), (1.3, Y1 + 0.25, 0.085), mc=K.CONCRETE, bevel=0 if lod else 0.012,
                   open=('-z', '-y')))
    return P


def house(lod, rng=None):
    P, sid = body(lod)
    p, s, panes = bay(lod)
    P += p
    sid += s
    P += cornice(lod)
    P += mansard(lod)
    P += stoop(lod)
    p, lamp_at = front(lod)
    P += p
    P += sides(lod)
    return P, sid, panes, lamp_at


def build(ctx):
    P0, sid0, panes, lamp_at = house(0, ctx.rng)
    V.report(P0)
    K.bake_ao(P0 + panes, siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane = mesh.join(panes, 'window_pane')
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c

    P1, _, panes1, _ = house(1)
    K.bake_ao(P1 + panes1, siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)}')

    gb.anchor('porch', (DOOR_X, 0.6, FLOOR))
    gb.anchor('door', (DOOR_X, Y0, FLOOR))
    gb.anchor('window', (BAY_X, Y0 - BAY_D, 0.0))
    gb.anchor('mailbox', (-1.9, -1.4, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', (1.0 + 0.95, 0.85, FLOOR))
