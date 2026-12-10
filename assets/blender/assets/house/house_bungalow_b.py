"""house_bungalow_b — hip-roof "airplane" bungalow with a side entry.

9.8 m wide, 8.6 m deep, one storey on a 0.5 m brick foundation under a
broad hip roof with deep (0.75 m) eaves; a small "airplane" cabin with a
ribbon of windows rides on top of the roof. The entry is carved out of the
front-right corner: an inset porch under the main roof on one brick pier and
a tapered column, the door on its inner SIDE wall facing the drive-side,
steps coming forward to the walk. Wide tripartite window (breakable
`window_pane`) left of centre; driveway on the left.

Variants: var_shutters, var_awning (over the feature window), var_chimney
(brick stack through the back slope), var_ac (condenser + line set),
var_boxes (window boxes under the front windows).
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402
import _a3_kit as A3  # noqa: E402

X0, X1, Y0, Y1 = -4.2, 5.6, 1.0, 9.6
PX, PY = 3.4, 3.4            # inset porch: x PX..X1, y Y0..PY
FLOOR = 0.5
PLATE = FLOOR + 2.7
EAVE = 0.75
CX0, CX1, CY0, CY1 = -1.1, 2.5, 3.7, 6.9      # airplane cabin
CPLATE = 6.5
STEP_X = 4.5
WIN_X = -1.4


def house(lod, rng=None):
    H = B.House()
    P, S = H.P, H.S
    pts = [(X0, Y0), (PX, Y0), (PX, PY), (X1, PY), (X1, Y1), (X0, Y1)]
    S += A3.siding_poly('walls', pts, FLOOR - 0.05, PLATE, board=0.2, lod=lod)
    P += S
    P += A3.ring_poly('found', pts, 0.0, FLOOR, out=0.06, mc=B.BRICK, bevel=0 if lod else 0.015, bottom=False)
    if not lod:
        P += A3.ring_poly('belt', pts, FLOOR - 0.05, FLOOR + 0.1, out=0.05, bottom=True)
    P += A3.corner_posts('corner', pts, FLOOR + 0.1, PLATE - 0.4, idx=[0, 2, 4, 5], lod=lod)
    R = B.Hip(X0, X1, Y0, Y1, PLATE, PLATE + 0.12 + 4.3 * 0.5, eave=EAVE)
    P += K.hip_roof('roof', X0, X1, Y0, Y1, PLATE, R.ridge_z, eave=EAVE, lod=lod)
    P += R.caps('cap', lod=lod)
    P += B.hip_courses('crs', R, step=0.85, lod=lod)
    e = EAVE
    P += R.gutters('gut', pipes=[(X0 - e - 0.07, Y0 + 0.3, X0 - 0.06 - B.LIP, Y0 + 0.3),
                                 (X0 - e - 0.07, Y1 - 0.3, X0 - 0.06 - B.LIP, Y1 - 0.3),
                                 (X1 + e + 0.07, Y1 - 0.3, X1 + 0.06 + B.LIP, Y1 - 0.3),
                                 (X1 + e + 0.07, PY + 0.3, X1 + 0.06 + B.LIP, PY + 0.3)], lod=lod)
    P += B.pipe_vent('stack', 3.6, 7.6, R.z(3.6, 7.6), lod=lod)
    if not lod:
        P.append(K.box('tvent', (0.46, 0.46, 0.2), (-2.6, 2.4, R.z(-2.6, 2.4) + 0.05), mc=B.STEEL, bevel=0.03, open=('-z',)))

    # airplane cabin
    cs = K.siding_bands('cab', CX0, CX1, CY0, CY1, PLATE + 1.0, CPLATE, board=0.2, lod=lod)
    S += cs
    P += cs
    P += K.corner_boards('cabc', CX0, CX1, CY0, CY1, PLATE + 1.2, CPLATE - 0.3, lod=lod)
    C = B.Hip(CX0, CX1, CY0, CY1, CPLATE, CPLATE + 0.1 + 1.6 * 0.5, eave=0.5, thick=0.1)
    P += K.hip_roof('croof', CX0, CX1, CY0, CY1, CPLATE, C.ridge_z, eave=0.5, thick=0.1, lod=lod)
    P += C.caps('ccap', w=0.12, lod=lod)
    for i, x in enumerate((-0.25, 0.7, 1.65)):
        P += K.window(f'cabF{i}', (x, CY0, 5.1), 'front', w=0.78, h=0.75, upper=0, meeting=0, lod=lod)
    for f, x in (('left', CX0), ('right', CX1)):
        for i, y in enumerate((4.6, 6.0)):
            P += K.window(f'cab{f}{i}', (x, y, 5.6), f, w=0.6, h=0.55, upper=0, meeting=0, lod=lod)
    P += K.window('cabB', (0.7, CY1, 5.25), 'back', w=1.2, h=0.6, upper=0, meeting=0, lod=lod)

    # inset porch
    P.append(K.box('pbase', (X1 - PX, PY - Y0, FLOOR - 0.06), ((PX + X1) / 2, (Y0 + PY) / 2, (FLOOR - 0.06) / 2),
                   mc=B.BRICK, bevel=0 if lod else 0.015, open=('-z',)))
    P.append(K.box('pdeck', (X1 - PX + 0.06, PY - Y0 + 0.03, 0.06), ((PX + X1) / 2, (Y0 + PY) / 2 - 0.015, FLOOR - 0.03),
                   mc=B.STONE, bevel=0 if lod else 0.012, open=('-z',)))
    st, _ = B.steps('step', STEP_X, Y0, FLOOR, 3, w=1.5, lod=lod)
    P += st
    px, py = X1 - 0.27, Y0 + 0.27
    P.append(K.box('pier', (0.52, 0.52, FLOOR + 0.85), (px, py, (FLOOR + 0.85) / 2), mc=B.BRICK, bevel=0 if lod else 0.02,
                   open=('-z',)))
    if not lod:
        P.append(K.box('piercap', (0.6, 0.6, 0.07), (px, py, FLOOR + 0.885), mc=B.CONCRETE, bevel=0.015))
    zc = FLOOR + 0.92
    P.append(K.cyl('col', 0.27, R.zt - R.thick - zc, (px, py, (zc + R.zt - R.thick) / 2), mc=K.TRIM, segs=4,
                   r_top=0.18, rot=(0, 0, 45), bevel=0 if lod else 0.015, open=('-z', '+z')))
    # side door on the porch's inner wall, facing +X
    P += K.door('door', (PX, 2.45, FLOOR), 'right', color='door.red', lites=3, lod=lod)
    lamp_at = (PX, 1.55, FLOOR + 1.65)
    P += K.lamp('lamp', lamp_at, 'right', lod=lod)
    P += K.window('pwin', (4.6, PY, FLOOR + 0.95), 'front', w=0.7, h=0.9, upper=0, meeting=0, lod=lod)
    P += K.plaque('num', (4.55, PY, FLOOR + 2.0), 'front', lod=lod)
    P.append(K.box('mat', (0.5, 0.85, 0.025), (PX + 0.32, 2.45, FLOOR + 0.012), mc=B.WOOD, open=('-z',)))
    P += K.planter('pot', (X1 - 0.35, PY - 0.45, FLOOR), flowers='flower.yellow', rng=rng, lod=lod)

    # front wall
    wz = FLOOR + 0.8
    win = K.window('feat', (WIN_X, Y0, wz), 'front', w=1.35, h=1.25, upper=4, meeting=0.6, lod=lod)
    H.panes += [o for o in win if o.name.endswith('_glass')]
    P += [o for o in win if not o.name.endswith('_glass')]
    for k in (-1, 1):
        P += K.window(f'fside{k}', (WIN_X + k * 1.05, Y0, wz), 'front', w=0.52, h=1.25, upper=1, lod=lod)
    for i, x in enumerate((-3.45, 1.85)):
        P += K.window(f'winF{i}', (x, Y0, wz), 'front', w=0.85, h=1.25, upper=2, lod=lod)
    # sides + back
    for i, y in enumerate((2.6, 5.4, 8.3)):
        P += K.window(f'winL{i}', (X0, y, wz), 'left', w=0.85, h=1.25, upper=2, lod=lod)
    for i, y in enumerate((5.0, 7.9)):
        P += K.window(f'winR{i}', (X1, y, wz), 'right', w=0.85, h=1.25, upper=2, lod=lod)
    P += B.meter('meter', (X1, 6.4, 0), 'right', lod=lod)
    P += K.door('bdoor', (-2.4, Y1, FLOOR), 'back', w=0.9, color='door.yellow', lites=1, lod=lod)
    P += K.stoop('bstoop', (-2.4, Y1, 0), 'back', h=FLOOR, lod=lod)
    P += K.window('winB0', (0.2, Y1, FLOOR + 1.0), 'back', w=1.3, h=1.0, upper=0, meeting=0.5, lod=lod)
    P += K.window('winB1', (3.3, Y1, wz), 'back', w=0.85, h=1.25, upper=2, lod=lod)
    P += B.hose_reel('hose', (X0, 7.0, 0), 'left', lod=lod)
    if not lod:
        for i, (x, y, f) in enumerate(((0.3, Y0, 'front'), (X0, 4.0, 'left'), (X1, 8.8, 'right'))):
            F = K.frame((x, y, 0.25), f)
            P.append(K.box(f'fvent{i}', (0.42, 0.04, 0.18), (0, -0.07, 0), F, B.INK, open=('+y',)))
    P += B.shrub('shr0', (-3.0, Y0 - 0.5, 0), r=0.45, rng=rng, lod=lod)
    P += B.shrub('shr1', (0.6, Y0 - 0.5, 0), r=0.5, rng=rng, flowers='flower.pink', lod=lod)

    if not lod:
        sh = []
        for i, x in enumerate((-3.45, 1.85)):
            sh += B.shutters(f'shF{i}', (x, Y0, wz), 'front', 1.05, 1.3)
        for i, y in enumerate((2.6, 5.4)):
            sh += B.shutters(f'shL{i}', (X0, y, wz), 'left', 1.05, 1.3)
        H.var('shutters', sh)
        H.var('awning', B.awning('awn', (WIN_X, Y0, R.zt - R.thick - 0.1), 'front', 2.9, depth=0.7, drop=0.55,
                                 stripes=('cloth.red', 'cloth.white'), n=7))
        ycz = 8.1
        H.var('chimney', B.ridge_chimney('chim', -2.4, ycz, R.z(-2.4, ycz) - 0.4, R.ridge_z + 0.7, w=0.8, d=0.55))
        H.var('ac', B.condenser('ac', (X1, 8.6, 0), 'right'))
        bx = []
        for i, x in enumerate((-3.45, 1.85)):
            bx += B.A8.window_box(f'wb{i}', (x, Y0, wz - 0.12), 'front', w=1.0,
                                  flowers=('flower.red', 'flower.yellow')[i])
        H.var('boxes', bx)

    H.anchors = {
        'porch': (STEP_X, 0.58, FLOOR / 3),
        'door': (PX, 2.45, FLOOR),
        'window': (WIN_X, 0.6, 0.0),
        'mailbox': (-3.3, -1.4, 0.0),
        'driveway': (-5.6, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at, 'right'),
        'karen': (4.9, 2.3, FLOOR),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.cream', 'trim.forest', 'roof.moss'))
