"""house_craftsman_b — long, low side-gabled Craftsman bungalow.

9.6 m wide body set 3.2 m back, ridge parallel to the street. The main roof
sweeps down over a full-width porch on four brick-pier columns; a wide shed
dormer with a ribbon of windows breaks the front slope. Centre door, mulled
pair of windows (left) and a triple picture window (right, breakable
`window_pane`), exterior chimney on the right gable, driveway on the left,
small gabled dormer + back door on the rear.
"""
import os
import sys
from mathutils import Matrix, Vector
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a2_parts as P  # noqa: E402

# footprint: off-centre in the slot so the driveway fits on the left
X0, X1, Y0, Y1 = -3.5, 6.1, 3.2, 10.2
PLATE, RIDGE = 2.95, 6.1
FLOOR = 0.34
SILL = 0.95
DOOR_X = 1.3
WIN_L, WIN_R = -1.71, 4.31
PORCH_FRONT = 0.5
CHIMNEY_Y = 6.7
DRIVE_X = -5.6


def roof_z(y, y0, y1):
    """Top of the main roof slab at y (front/back slopes)."""
    yr = (y0 + y1) / 2
    s = (RIDGE - 0.14 - PLATE) / ((y1 - y0) / 2)
    return RIDGE - s * abs(y - yr), s


def house(lod, rng=None):
    P_, siding = [], []
    siding += K.siding_bands('walls', X0, X1, Y0, Y1, 0.42, PLATE, board=0.26, lod=lod)
    P_ += siding
    P_ += K.foundation('found', X0, X1, Y0, Y1, lod=lod)
    if not lod:
        P_ += K.trim_ring('watertable', X0, X1, Y0, Y1, 0.4, 0.54, out=0.045)
    P_ += K.corner_boards('corner', X0, X1, Y0, Y1, 0.54, PLATE, lod=lod)

    # full-width porch under the main roof (no porch roof of its own)
    porch, info = K.porch('porch', X0, X1, y_front=PORCH_FRONT, y_wall=Y0, deck_z=FLOOR, step_x=DOOR_X, step_w=1.6,
                          columns=4, beam_z=PLATE - 0.3, roof=None, lod=lod)
    P_ += porch
    yc = info['column_y']
    ry0 = yc - 0.11
    # side beams carry the gable ends over the open porch
    for k, x in ((0, X0 + 0.16), (1, X1 - 0.16)):
        P_.append(K.box(f'porch_gbeam{k}', (0.36, Y0 - ry0, 0.32), (x, (ry0 + Y0) / 2, PLATE - 0.15),
                        mc=K.TRIM, bevel=0 if lod else 0.015, open=('+y',)))
    if not lod:
        # porch ceiling (beadboard plane under the roof slab)
        zc, _ = roof_z(ry0, ry0, Y1)
        P_.append(K.box('porch_ceiling', (X1 - X0, Y0 - ry0, 0.04), ((X0 + X1) / 2, (ry0 + Y0) / 2, PLATE + 0.02),
                        mc=K.TRIM, open=('+z',)))

    roof = K.gable_roof('roof', X0, X1, ry0, Y1, PLATE, RIDGE, axis='X', eave=0.5, rake=0.45, tails=0.95, lod=lod)
    P_ += roof
    siding += [o for o in roof if '_gable_' in o.name]

    # wide shed dormer on the front slope, centred on the door
    yd = Y0 + 0.1
    zr, s = roof_z(yd, ry0, Y1)
    yb = (ry0 + Y1) / 2 - 0.15
    zb = roof_z(yb, ry0, Y1)[0] - 0.06
    P_ += P.shed_dormer('dormer', DOOR_X - 2.3, DOOR_X + 2.3, yd, yb, zr - 0.5, zb - 0.22, zb, windows=3,
                        win_w=1.0, win_h=0.6, win_z=zr + 0.12, lod=lod)
    siding += [o for o in P_ if o.name == 'dormer_body']

    # small gabled dormer on the back slope
    ydb = Y1 - 1.9
    P_ += K.dormer('bdormer', (-0.6, ydb, roof_z(ydb, ry0, Y1)[0] - 0.12), 'back', w=1.5, h=1.0, depth=1.5,
                   win=(0.8, 0.6), lod=lod)

    # front: door, lamp, number, windows, planters
    P_ += K.door('door', (DOOR_X, Y0, FLOOR), 'front', color='door.red', lod=lod)
    lamp_at = (DOOR_X + 0.85, Y0, 2.05)
    P_ += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P_ += K.plaque('number', (DOOR_X, yc - 0.11 + K.LIP, PLATE - 0.15), 'front', lod=lod)
    for k, fl in ((-1, 'flower.red'), (1, 'flower.yellow')):
        P_ += K.planter(f'pot{k}', (DOOR_X + k * 0.9, PORCH_FRONT - 0.15, FLOOR), flowers=fl, rng=rng, lod=lod)
    for i, x in enumerate((WIN_L - 0.53, WIN_L + 0.53)):
        P_ += K.window(f'winF{i}', (x, Y0, SILL), 'front', w=0.86, lod=lod)
    pw, panes = P.picture_window('feature', (WIN_R, Y0, SILL), 'front', w=2.3, h=1.45, side=0.5, lod=lod)
    P_ += pw

    # right gable: chimney flanked by high windows, two windows
    P_ += K.chimney('chimney', (X1, CHIMNEY_Y, 0), 'right', top=RIDGE + 0.45, lod=lod)
    for i, y in enumerate((CHIMNEY_Y - 1.15, CHIMNEY_Y + 1.15)):
        P_ += K.window(f'winRs{i}', (X1, y, 1.75), 'right', w=0.6, h=0.65, meeting=0, lod=lod)
    for i, y in enumerate((4.2, 9.2)):
        P_ += K.window(f'winR{i}', (X1, y, SILL), 'right', w=0.9, lod=lod)
    # left gable (driveway side): three windows
    for i, y in enumerate((4.5, 7.0, 9.3)):
        P_ += K.window(f'winL{i}', (X0, y, SILL), 'left', w=1.0 if i != 2 else 0.8, lod=lod)
    # back: door + stoop, windows
    P_ += K.door('backdoor', (3.9, Y1, FLOOR), 'back', w=0.9, color='door.teal', lites=1, lod=lod)
    P_ += K.stoop('stoop', (3.9, Y1, 0), 'back', lod=lod)
    for i, (x, w) in enumerate(((-2.2, 1.2), (0.6, 0.9), (5.3, 0.8))):
        P_ += K.window(f'winB{i}', (x, Y1, SILL if i != 2 else 1.3), 'back', w=w, h=1.5 if i != 2 else 0.9, lod=lod)
    if not lod:
        # plumbing vent on the back slope
        yv = Y1 - 1.2
        P_.append(K.cyl('ventpipe', 0.06, 0.6, (3.2, yv, roof_z(yv, ry0, Y1)[0] + 0.1), mc=('M_Base', 'metal.steel'),
                        segs=6, open=('-z',)))
    return P_, siding, panes, info, lamp_at


def build(ctx):
    P0, sid0, panes, info, lamp_at = house(0, ctx.rng)
    P.report(P0)
    K.bake_ao(P0 + panes, siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane = mesh.join(panes, 'window_pane')
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c

    P1, _, panes1, _, _ = house(1)
    K.bake_ao(P1 + panes1, siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)}')

    gb.anchor('porch', info['mat'])
    gb.anchor('door', (DOOR_X, Y0, FLOOR))
    gb.anchor('window', (WIN_R, 2.5, 0.0))
    gb.anchor('mailbox', (-3.3, -1.4, 0.0))
    gb.anchor('driveway', (DRIVE_X, 0.0, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', info['karen'])
