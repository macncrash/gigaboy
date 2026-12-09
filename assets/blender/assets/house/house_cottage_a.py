"""house_cottage_a — tiny storybook cottage.

6.4 x 6 m stucco box with a steep side-gabled roof, crossed by a steeper
front entry gable whose right eave sweeps out and down in a curve. Arched
plank door in the entry (near the centre) on a stone stoop, tall fieldstone
chimney on the front (left), round-top window (right, breakable
`window_pane`) with a flower box, shingled gable ends, rear gabled dormer.
No driveway.
"""
import os
import sys
from mathutils import Matrix, Vector
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a2_parts as P  # noqa: E402

X0, X1, Y0, Y1 = -3.2, 3.2, 2.4, 8.4
PLATE, RIDGE = 2.45, 5.1
FLOOR = 0.3
XC, HW, YE = -0.3, 1.15, 1.4          # entry gable centre, half width, front wall
PITCH = 1.45
WIN_X = 2.4
STOOP_FRONT = 0.5
STONE = ('M_Brick', 'concrete.foundation')


def roof_top(y):
    s = (RIDGE - 0.14 - PLATE) / ((Y1 - Y0) / 2)
    return RIDGE - s * abs(y - (Y0 + Y1) / 2)


def house(lod, rng=None):
    P_, siding = [], []
    # stucco walls on a stone plinth
    P_ += K.siding_bands('walls', X0, X1, Y0, Y1, 0.4, PLATE, lod=1)
    P_ += K.foundation('found', X0, X1, Y0, Y1, height=0.45, out=0.06, mc=STONE, lod=lod)
    P_ += K.corner_boards('corner', X0, X1, Y0, Y1, 0.45, PLATE, w=0.1, out=0.03, lod=lod)

    # main roof: steep side gable, shingled gable ends
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='X', eave=0.35, rake=0.3, tails=0,
                        brackets=False, vent=True, lod=lod)
    P_ += roof
    siding += [o for o in roof if '_gable_' in o.name]

    # entry vestibule + swept cross-gable
    sweep, za, _ = P.swept_gable('entry', XC, HW, YE - 0.35, Y0 + 2.2, PLATE, PITCH, sweep=0.9, drop=0.6, lod=lod)
    P_ += sweep
    prof = [(XC - HW, 0.0), (XC + HW, 0.0), (XC + HW, PLATE), (XC, za - 0.17), (XC - HW, PLATE)]
    P_.append(K.prism('entry_wall', prof, Y0 + 0.3 - YE, (0, (YE + Y0 + 0.3) / 2, 0), mc=K.SIDING, axis='Y',
                      bevel=0 if lod else 0.02))
    P_.append(K.box('entry_plinth', (2 * HW + 0.12, Y0 - YE + 0.06, 0.45), (XC, (YE + Y0) / 2 - 0.03, 0.225), mc=STONE,
                    bevel=0 if lod else 0.02, open=('-z', '+y')))
    P_ += P.arched_door('door', (XC, YE, FLOOR), 'front', w=0.95, h=2.0, color='door.teal', lod=lod)
    lamp_at = (XC + 0.85, YE, 1.8)
    P_ += K.lamp('lamp', lamp_at, 'front', lod=lod)
    if not lod:
        # small round vent high in the entry gable
        P_.append(K.cyl('entry_oculus', 0.17, 0.05, (XC, YE - K.LIP - 0.02, PLATE + 0.75), mc=K.TRIM, segs=10,
                        rot=(90, 0, 0), bevel=0.01))
        P_.append(K.cyl('entry_oculusg', 0.11, 0.05, (XC, YE - K.LIP - 0.035, PLATE + 0.75), mc=('M_Base', 'glass.dark'),
                        segs=10, rot=(90, 0, 0)))
    # stone stoop
    P_.append(K.box('stoop_land', (1.7, YE - STOOP_FRONT, FLOOR), (XC, (STOOP_FRONT + YE) / 2, FLOOR / 2), mc=STONE,
                    bevel=0 if lod else 0.03, open=('+y', '-z')))
    P_.append(K.box('stoop_step', (1.3, 0.32, FLOOR / 2), (XC, STOOP_FRONT - 0.15, FLOOR / 4), mc=('M_Brick', 'concrete.curb'),
                    bevel=0 if lod else 0.025, open=('+y', '-z')))
    if not lod:
        P_.append(K.box('stoop_mat', (0.8, 0.45, 0.025), (XC, YE - 0.32, FLOOR + 0.012), mc=('M_Base', 'wood.natural'),
                        bevel=0.008, open=('-z',)))
    for k, fl in ((-1, 'flower.pink'), (1, 'flower.purple')):
        P_ += K.planter(f'pot{k}', (XC + k * 0.66, STOOP_FRONT + 0.25, FLOOR), r=0.14, h=0.24, flowers=fl, rng=rng, lod=lod)

    # front: stone chimney (left), round-top window + flower box (right)
    P_ += P.stone_chimney('chimney', (-2.3, Y0, 0), 'front', w=1.0, d=0.6, top=5.45, shoulder=1.9, stack_w=0.62,
                          rng=rng, lod=lod)
    aw, panes = P.arched_window('roundwin', (WIN_X, Y0, 0.85), 'front', w=0.85, h=1.3, lod=lod)
    P_ += aw
    P_ += P.flower_box('fbox', (WIN_X, Y0, 0.77), 'front', w=1.05, flowers='flower.red', rng=rng, lod=lod)
    P_ += P.shrub('shrub', (1.25, Y0 - 0.45, 0.0), r=0.38, rng=rng, flowers='flower.white', lod=lod)

    # sides: windows with flower boxes
    for i, (y, side, x) in enumerate(((4.1, 'left', X0), (6.9, 'left', X0), (5.4, 'right', X1))):
        P_ += K.window(f'winS{i}', (x, y, 1.0), side, w=0.8, h=1.1, upper=1, meeting=0.55, lod=lod)
        P_ += P.flower_box(f'sbox{i}', (x, y, 0.92), side, w=0.95, flowers=('flower.yellow', 'flower.pink', 'flower.purple')[i],
                           rng=rng, lod=lod)
    # back: door + stoop, window, gabled dormer
    P_ += K.door('backdoor', (1.7, Y1, FLOOR), 'back', w=0.85, h=1.9, color='door.red', lites=1, lod=lod)
    P_ += K.stoop('bstoop', (1.7, Y1, 0), 'back', w=1.2, d=0.8, h=FLOOR, rail=False, lod=lod)
    P_ += K.window('winB', (-1.4, Y1, 1.0), 'back', w=1.0, h=1.1, upper=2, meeting=0.55, lod=lod)
    P_ += P.flower_box('bbox', (-1.4, Y1, 0.92), 'back', w=1.15, flowers='flower.yellow', rng=rng, lod=lod)
    yd = Y1 - 1.3
    P_ += K.dormer('bdormer', (-0.6, yd, roof_top(yd) - 0.1), 'back', w=1.4, h=0.95, depth=1.5, pitch=1.1,
                   win=(0.7, 0.55), lod=lod)
    return P_, siding, panes, lamp_at


def build(ctx):
    P0, sid0, panes, lamp_at = house(0, ctx.rng)
    P.report(P0)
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

    gb.anchor('porch', (XC, STOOP_FRONT + 0.05, FLOOR))
    gb.anchor('door', (XC, YE, FLOOR))
    gb.anchor('window', (WIN_X, 1.4, 0.0))
    gb.anchor('mailbox', (2.3, -1.4, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', (XC + 0.5, 1.0, FLOOR))
