"""house_craftsman_a — golden-sample Craftsman bungalow.

Front-gabled body (7.0 x 8.5, ridge 5.5) with a front-gabled porch on brick
piers and tapered columns (left), a canted bay window (right, breakable
`window_pane`), exterior brick chimney on the left side, back door + stoop.
Built almost entirely from gb.kit_house; see that module for the pieces.
"""
from mathutils import Matrix, Vector
import gb
from gb import mesh, kit_house as K

# footprint (house faces -Y; origin = centre of the front lot line)
X0, X1, Y0, Y1 = -3.5, 3.5, 2.0, 10.5
PLATE, RIDGE = 3.3, 5.5
FLOOR = 0.34
SILL, WIN_H = 0.95, 1.5
DOOR_X = -1.6
BAY_X = 1.6
CHIMNEY_Y = 6.3


def house(lod, rng=None):
    P, siding = [], []
    siding += K.siding_bands('walls', X0, X1, Y0, Y1, 0.42, PLATE, lod=lod)
    P += siding
    P += K.foundation('found', X0, X1, Y0, Y1, lod=lod)
    if not lod:
        P += K.trim_ring('watertable', X0, X1, Y0, Y1, 0.4, 0.54, out=0.045)
    P += K.corner_boards('corner', X0, X1, Y0, Y1, 0.54, PLATE, lod=lod)
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='Y', eave=0.6, rake=0.45,
                        skip=[(CHIMNEY_Y - 0.5, CHIMNEY_Y + 0.5, -1)], lod=lod)
    P += roof
    siding += [o for o in roof if '_gable_' in o.name]

    # front: porch (left), door, lamp, bay window (right)
    porch, info = K.porch('porch', -3.6, 0.1, y_front=0.3, y_wall=Y0, deck_z=FLOOR, step_x=DOOR_X, step_w=1.5,
                          beam_z=2.55, roof='gable', lod=lod)
    P += porch
    siding += [o for o in porch if '_gable_' in o.name]
    for k, fl in ((-1, 'cloth.pink'), (1, 'hazard.yellow')):
        P += K.planter(f'pot{k}', (DOOR_X + k * 0.85, 0.15, FLOOR), flowers=fl, rng=rng, lod=lod)
    P += K.door('door', (DOOR_X, Y0, FLOOR), 'front', lod=lod)
    lamp_at = (DOOR_X + 0.85, Y0, 2.05)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('number', (DOOR_X, info['column_y'] - 0.11 + K.LIP, 2.7), 'front', lod=lod)
    bay, panes = K.bay_window('bay', (BAY_X, Y0, 0.0), 'front', w=2.3, depth=0.55, sill=SILL, h=1.45, lod=lod)
    P += bay
    siding += [o for o in bay if o.name.startswith('bay_knee') or o.name.startswith('bay_base')]

    # left side: chimney flanked by small high windows, plus two windows
    P += K.chimney('chimney', (X0, CHIMNEY_Y, 0), 'left', top=5.35, lod=lod)
    for i, y in enumerate((3.4, 9.0)):
        P += K.window(f'winL{i}', (X0, y, SILL), 'left', lod=lod)
    for i, y in enumerate((CHIMNEY_Y - 1.15, CHIMNEY_Y + 1.15)):
        P += K.window(f'winLs{i}', (X0, y, 1.75), 'left', w=0.6, h=0.65, meeting=0, lod=lod)
    # right side: three windows (driveway side)
    for i, y in enumerate((3.6, 6.0, 8.8)):
        P += K.window(f'winR{i}', (X1, y, SILL), 'right', w=0.9 if i != 1 else 1.3, lod=lod)
    # back: door + stoop, two windows
    P += K.door('backdoor', (1.8, Y1, FLOOR), 'back', w=0.9, color='door.teal', lites=1, lod=lod)
    P += K.stoop('stoop', (1.8, Y1, 0), 'back', rail=False, lod=lod)
    P += K.window('winB0', (-1.9, Y1, SILL), 'back', w=1.2, lod=lod)
    P += K.window('winB1', (0.1, Y1, 1.25), 'back', w=0.8, h=0.9, upper=2, lod=lod)
    return P, siding, panes, info, lamp_at


def build(ctx):
    P0, sid0, panes, info, lamp_at = house(0, ctx.rng)
    K.bake_ao(P0 + panes, siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane = mesh.join(panes, 'window_pane')
    # pivot at the centre of the glass
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c

    P1, sid1, panes1, _, _ = house(1)
    K.bake_ao(P1 + panes1, siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True          # previews show lod0 only

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)}')

    gb.anchor('porch', (DOOR_X, 0.3, FLOOR))
    gb.anchor('door', (DOOR_X, Y0, FLOOR))
    gb.anchor('window', (BAY_X, 1.3, 0.0))
    gb.anchor('mailbox', (3.6, -1.4, 0.0))
    gb.anchor('driveway', (3.7, 0.0, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', info['karen'])
