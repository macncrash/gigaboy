"""house_foursquare_a — American foursquare.

A plain two-storey 8 x 8 m cube under a low pyramid hip roof with deep boxed
eaves and a centred hipped front dormer; a full-width single-storey porch
with a hipped roof on square columns over a siding-clad knee wall; centre
door between two wide windows (the right one is the breakable
`window_pane`), symmetrical upper windows. Side door + stoop onto the
driveway on the left (viewer's left, -X). Solid where the Victorians are
fancy.
"""
import os
import sys
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a3_kit as V  # noqa: E402

CX = 0.7
X0, X1, Y0, Y1 = CX - 4.0, CX + 4.0, 2.7, 10.7
FLOOR, F2, PLATE = 0.6, 3.5, 6.2
APEX = 8.45
EAVE = 0.7
SILL1, SILL2 = FLOOR + 0.62, F2 + 0.85
WIN_DX = 2.7
PORCH_Y = 0.6                  # deck front edge
COL_Y = PORCH_Y + 0.2
DECK = FLOOR
BEAM_Z = FLOOR + 2.55
DRIVE_X = -5.6
ROOF = ('M_Roof', 'roof.moss')


def body(lod):
    P, sid = [], []
    fp = [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)]
    lo = V.siding_poly('walls1', fp, 0.62, F2, board=0.22, lod=lod)
    hi = V.siding_poly('walls2', fp, F2, PLATE, board=0.3, lod=lod)    # wider boards upstairs
    P += lo + hi
    sid += lo + hi
    P += V.ring_poly('found', fp, 0.0, 0.64, 0.06, K.CONCRETE, bevel=0 if lod else 0.02, bottom=False)
    P += V.corner_posts('corner', fp, 0.64, PLATE, w=0.18, lod=lod)
    P += V.ring_poly('belt', fp, F2 - 0.1, F2 + 0.14, 0.05, bevel=0 if lod else 0.01)
    if not lod:
        P += V.ring_poly('water', fp, 0.62, 0.76, 0.05, bevel=0)
        P += V.ring_poly('frieze', fp, PLATE - 0.3, PLATE, 0.035, bevel=0)
    # roof
    P += V.pyramid('roof', fp, PLATE, APEX, overhang=EAVE, thick=0.16, mc=ROOF, lod=lod)
    sl = (APEX - PLATE - 0.16) / 4.0
    zo = PLATE + 0.16 - sl * EAVE
    P += V.hip_caps('hipcap', [(x, y, zo + 0.02) for x, y in V.offset(fp, EAVE - 0.02)], (CX, (Y0 + Y1) / 2, APEX + 0.03),
                    mc=ROOF, lod=lod)
    # hipped dormer, centred on the front slope
    s = (APEX - PLATE - 0.16) / 4.0
    dy0 = Y0 + 0.95
    zf = PLATE + 0.16 + s * (dy0 - Y0)               # roof surface at the dormer front
    dw, dd = 2.7, 2.4
    dz1 = zf + 1.2
    bev = 0 if lod else 0.012
    d = [K.box('dorm', (dw, dd, dz1 - zf + 0.3), (CX, dy0 + dd / 2, (zf - 0.3 + dz1) / 2), mc=K.SIDING, bevel=bev, open=('-z',))]
    sid += d
    P += d
    P += K.hip_roof('dorm_roof', CX - dw / 2, CX + dw / 2, dy0, dy0 + dd, dz1, dz1 + 0.75, eave=0.4, thick=0.1, mc=ROOF, lod=lod)
    for k in (-1, 1):
        P += V.window(f'dorm_w{k}', (CX + k * 0.55, dy0, zf + 0.16), 'front', w=0.78, h=0.82, meeting=0, hood=False, lod=lod)
    if not lod:
        P.append(K.box('dorm_mull', (0.14, 0.06, 0.9), (CX, dy0 - K.LIP - 0.03, zf + 0.58), mc=K.TRIM, open=('+y',)))
    # chimney through the right rear slope
    chx, chy = X1 - 1.6, Y1 - 2.4
    P.append(K.box('chim', (0.75, 0.6, 2.8), (chx, chy, PLATE + 1.4 + 0.35), mc=K.BRICK, bevel=bev, open=('-z',)))
    if not lod:
        P.append(K.box('chim_cap', (0.89, 0.74, 0.12), (chx, chy, PLATE + 3.2), mc=K.CONCRETE, bevel=0.015))
        P.append(K.box('chim_band', (0.83, 0.68, 0.1), (chx, chy, PLATE + 2.9), mc=K.BRICK, bevel=0.012))
    return P, sid


def porch(lod):
    P, sid = [], []
    x0, x1 = X0 - 0.2, X1 + 0.2
    bev = 0 if lod else 0.015
    P.append(K.box('p_base', (x1 - x0, Y0 - PORCH_Y, DECK - 0.07), ((x0 + x1) / 2, (PORCH_Y + Y0) / 2, (DECK - 0.07) / 2),
                   mc=K.CONCRETE, bevel=bev, open=('-z', '+y')))
    P.append(K.box('p_deck', (x1 - x0 + 0.06, Y0 - PORCH_Y + 0.04, 0.07), ((x0 + x1) / 2, (PORCH_Y + Y0) / 2 - 0.02, DECK - 0.035),
                   mc=K.DECK, bevel=0 if lod else 0.012, open=('+y',)))
    # steps: two treads down to the walk
    sw = 1.7
    for k, (ya, yb, z) in enumerate(((0.3, PORCH_Y, 0.4), (0.0, 0.3, 0.2))):
        P.append(K.box(f'p_step{k}', (sw, yb - ya + 0.02, z), (CX, (ya + yb) / 2, z / 2), mc=K.CONCRETE, bevel=bev, open=('-z',)))
    if not lod:
        for k in (-1, 1):
            P.append(K.box(f'p_cheek{k}', (0.22, PORCH_Y, DECK + 0.02), (CX + k * (sw / 2 + 0.11), PORCH_Y / 2, (DECK + 0.02) / 2),
                           mc=K.CONCRETE, bevel=0.012, open=('-z',)))
        P.append(K.box('p_mat', (0.95, 0.55, 0.025), (CX, Y0 - 0.5, DECK + 0.012), mc=('M_Base', 'wood.natural'), bevel=0.008,
                       open=('-z',)))
    # square columns: corners + flanking the steps
    cw = 0.34
    cols = [x0 + cw / 2 + 0.05, CX - sw / 2 - 0.35, CX + sw / 2 + 0.35, x1 - cw / 2 - 0.05]
    for i, x in enumerate(cols):
        P.append(K.box(f'p_col{i}', (cw, cw, BEAM_Z - DECK), (x, COL_Y, (DECK + BEAM_Z) / 2), mc=K.TRIM, bevel=bev,
                       open=('-z', '+z')))
        if not lod:
            P.append(K.box(f'p_plinth{i}', (cw + 0.1, cw + 0.1, 0.3), (x, COL_Y, DECK + 0.15), mc=K.TRIM, bevel=0.012, open=('-z',)))
            P.append(K.box(f'p_capital{i}', (cw + 0.12, cw + 0.12, 0.14), (x, COL_Y, BEAM_Z - 0.07), mc=K.TRIM, bevel=0.012))
    # side columns back by the wall
    for i, x in enumerate((cols[0], cols[-1])):
        P.append(K.box(f'p_pil{i}', (cw, 0.14, BEAM_Z - DECK), (x, Y0 - 0.07 - K.LIP, (DECK + BEAM_Z) / 2), mc=K.TRIM,
                       open=('-z', '+z', '+y')))
    # beam / frieze all round
    bh = 0.36
    P.append(K.box('p_beamF', (x1 - x0, 0.26, bh), ((x0 + x1) / 2, COL_Y, BEAM_Z + bh / 2), mc=K.TRIM, bevel=bev))
    for k, x in enumerate((cols[0], cols[-1])):
        P.append(K.box(f'p_beamS{k}', (0.24, Y0 - COL_Y, bh), (x, (COL_Y + Y0) / 2, BEAM_Z + bh / 2), mc=K.TRIM, bevel=bev,
                       open=('+y',)))
    # knee walls (siding) with a trim cap between the columns, open at the steps
    kh = 0.78
    runs = [((cols[0], COL_Y), (cols[1], COL_Y)), ((cols[2], COL_Y), (cols[3], COL_Y)),
            ((cols[0], COL_Y), (cols[0], Y0)), ((cols[-1], COL_Y), (cols[-1], Y0))]
    for r, ((ax, ay), (bx, by)) in enumerate(runs):
        alx = ay == by
        ln = (bx - ax - cw) if alx else (by - ay - cw / 2)
        mx, my = ((ax + bx) / 2, ay) if alx else (ax, (ay + by) / 2 + cw / 4)
        kw = K.box(f'p_knee{r}', (ln, 0.2, kh) if alx else (0.2, ln, kh), (mx, my, DECK + kh / 2), mc=K.SIDING, bevel=bev,
                   open=('-z', '+z'))
        P.append(kw)
        sid.append(kw)
        P.append(K.box(f'p_kcap{r}', (ln + 0.04, 0.3, 0.07) if alx else (0.3, ln + 0.04, 0.07), (mx, my, DECK + kh + 0.035),
                       mc=K.TRIM, bevel=0 if lod else 0.01))
    # hipped porch roof
    e = 0.38
    zl = BEAM_Z + bh + 0.04
    oy = COL_Y - e
    D = Y0 - oy
    outer = [(x0 - e, Y0), (x0 - e, oy), (x1 + e, oy), (x1 + e, Y0)]
    IL, IR = (x0 - e + D, Y0), (x1 + e - D, Y0)
    P += V.porch_roof('p_roof', outer, [IL, IL, IR, IR], zl, zl + D * 0.3, thick=0.13, mc=ROOF, lod=lod)
    return P, sid


def openings(lod):
    P, panes = [], []
    # front door with sidelights, lamp, number
    P += K.door('door', (CX, Y0, FLOOR), 'front', w=1.0, h=2.15, color='door.red', lites=3, lod=lod)
    for k in (-1, 1):
        P += V.window(f'side{k}', (CX + k * 0.82, Y0, FLOOR + 0.55), 'front', w=0.28, h=1.5, meeting=0, hood=False, lod=lod)
    lamp_at = (CX + 1.25, Y0, FLOOR + 1.9)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('number', (CX - 1.3, Y0, FLOOR + 1.9), 'front', lod=lod)
    # ground floor: two wide windows (transom over a picture sash); the right one breaks
    for k in (-1, 1):
        x = CX + k * WIN_DX
        parts = V.window(f'win1{k}', (x, Y0, SILL1), 'front', w=1.55, h=1.55, meeting=0.72, mullion=False, lod=lod)
        if k > 0:
            panes += [o for o in parts if o.name.endswith('_glass')]
            parts = [o for o in parts if not o.name.endswith('_glass')]
        P += parts
    # upstairs: two windows + small centre window
    for k in (-1, 1):
        P += V.window(f'win2{k}', (CX + k * WIN_DX, Y0, SILL2), 'front', w=1.0, h=1.45, mullion=True, lod=lod)
    P += V.window('win2c', (CX, Y0, SILL2 + 0.3), 'front', w=0.6, h=0.9, meeting=0, lod=lod)
    # sides: two up, two down (left gets the side door instead of the back window)
    for face, x in (('left', X0), ('right', X1)):
        for i, y in enumerate((4.5, 8.7)):
            for k, sill in enumerate((SILL1, SILL2)):
                if face == 'left' and i == 1 and k == 0:
                    continue
                if face == 'right' and k == 0:
                    continue
                P += V.window(f'win{face[0]}{k}{i}', (x, y, sill), face, w=0.95, h=1.45, mullion=k == 0, lod=lod)
    bay, bglass = K.bay_window('sbay', (X1, 6.6, 0.0), 'right', w=2.3, depth=0.55, sill=SILL1, h=1.45, roof_mc=ROOF, lod=lod)
    P += bay + bglass
    P += K.door('sdoor', (X0, 8.7, FLOOR), 'left', w=0.9, color='door.yellow', lites=1, lod=lod)
    P += K.stoop('sstoop', (X0, 8.7, 0), 'left', w=1.3, d=0.6, h=FLOOR, lod=lod)
    # back
    for i, x in enumerate((CX - 2.2, CX + 2.2)):
        for k, sill in enumerate((SILL1, SILL2)):
            P += V.window(f'winB{k}{i}', (x, Y1, sill), 'back', w=0.95, h=1.45, lod=lod)
    P += V.window('winBc', (CX, Y1, SILL1 + 0.5), 'back', w=0.7, h=0.8, meeting=0, lod=lod)
    return P, panes, lamp_at


def house(lod):
    P, sid = body(lod)
    p, s = porch(lod)
    P += p
    sid += s
    p, panes, lamp_at = openings(lod)
    P += p
    return P, sid, panes, lamp_at


def build(ctx):
    P0, sid0, panes, lamp_at = house(0)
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

    gb.anchor('porch', (CX, 0.55, DECK))
    gb.anchor('door', (CX, Y0, FLOOR))
    gb.anchor('window', (CX + WIN_DX, 2.5, 0.0))
    gb.anchor('mailbox', (CX + 1.9, -1.4, 0.0))
    gb.anchor('driveway', (DRIVE_X, 0.0, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', (CX + 2.6, 1.7, DECK))
