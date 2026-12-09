"""house_splitlevel_a — a 1970s split-level, 12.6 m wide.

A one-storey living wing on the left (floor half a level up, brick veneer
to the window sills, low side-gabled roof, ridge 5.2) and a two-storey
bedroom wing on the right (brick lower level with the garage door, lap
siding upstairs with a garrison overhang, low front-gabled roof, ridge 6.6).
The entry sits at the junction: a landing reached by a short flight of
steps with wrought-iron rails, the bottom tread at the lot line is the
delivery target. A wide three-part picture window (the breakable
`window_pane`) over a brick planter, a slim end chimney, driveway on the
right into the garage. Paint A = siding, B = trim/garage door, C = roof.
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_house as K  # noqa: E402
import _a9_kit as A  # noqa: E402

SIDING = ('M_Siding', 'siding.sage')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.moss')
BRICK = A.BRICK
INK = A.INK

# one-storey wing (left), floor half a level up
LX0, LX1, LY0, LY1 = -6.2, 0.35, 2.6, 10.0
LFLOOR, LPLATE, LRIDGE = 1.3, 3.9, 5.2
# two-storey wing (right)
RX0, RX1, RY0, RY1 = 0.35, 6.4, 3.4, 11.0
OVER = 0.3                      # garrison overhang of the upper floor
UFLOOR, RPLATE, RRIDGE = 2.7, 5.4, 6.6
# entry
DOOR_X = -0.45
LAND_Z = 0.72
LAND_Y0 = 1.2
GAR_X = 3.4
PIC_X = -3.7


def slider(name, at, face, w, h, lod):
    """70s horizontal slider: K picture window + a centre mullion."""
    p = K.window(name, at, face, w, h, upper=0, meeting=0, mc=TRIM, lod=lod)
    if not lod:
        F = K.frame(at, face)
        p.append(K.box(f'{name}_mull', (0.06, 0.05, h), (0, -K.LIP - 0.03, h / 2), F, TRIM, open=('+y', '+z', '-z')))
    return p


def rail(name, pts, lod):
    """Wrought-iron rail along a side of the steps: pts = [(y, z_floor)...]
    at fixed x; top rail 0.85 above the treads, posts and pickets."""
    x = pts[0][0]
    p = []
    hr = 0.85
    for k in range(len(pts) - 1):
        (_, ya, za), (_, yb, zb) = pts[k], pts[k + 1]
        ln = math.hypot(yb - ya, zb - za)
        ang = math.degrees(math.atan2(zb - za, yb - ya))
        p.append(K.box(f'{name}_top{k}', (0.045, ln + 0.04, 0.045), (x, (ya + yb) / 2, (za + zb) / 2 + hr), mc=INK, rot=(ang, 0, 0)))
        if lod:
            continue
        n = max(1, int(ln / 0.14))
        for i in range(1, n):
            t = i / n
            y, z = ya + (yb - ya) * t, za + (zb - za) * t
            p.append(K.box(f'{name}_pk{k}_{i}', (0.022, 0.022, hr - 0.06), (x, y, z + (hr - 0.06) / 2), mc=INK, open=('-z', '+z')))
    for k, (_, y, z) in enumerate(pts):
        p.append(K.box(f'{name}_post{k}', (0.06, 0.06, hr + 0.03), (x, y, z + (hr + 0.03) / 2), mc=INK, open=('-z',)))
    return p


def house(lod, rng=None):
    P, siding, panes = [], [], []
    bev = 0 if lod else 0.02

    # ---- one-storey wing: brick veneer up to the sills, lap siding above
    s = K.siding_bands('lwalls', LX0, LX1, LY0, LY1, 1.55, LPLATE, board=0.22, mc=SIDING, lod=lod)
    siding += s
    P += s
    P += K.trim_ring('lbrick', LX0, LX1, LY0, LY1, 0.0, 1.55, out=0.05, mc=BRICK, bevel=0 if lod else 0.015, bottom=False)
    if not lod:
        P += K.trim_ring('lsill', LX0, LX1, LY0, LY1, 1.53, 1.62, out=0.08, mc=TRIM, bevel=0.01)
    P += K.corner_boards('lcorner', LX0, LX1, LY0, LY1, 1.62, LPLATE, mc=TRIM, lod=lod)
    roof = K.gable_roof('lroof', LX0, LX1, LY0, LY1, LPLATE, LRIDGE, axis='X', eave=0.65, rake=0.4, thick=0.16, mc=ROOF,
                        trim=TRIM, siding=SIDING, ends=('lo',), brackets=False, tails=0, vent=True, lod=lod)
    P += roof
    siding += [o for o in roof if '_gable_' in o.name]
    if not lod:
        P += K.trim_ring('lfascia', LX0, LX1, LY0, LY1, LPLATE - 0.22, LPLATE, out=0.04, mc=TRIM, bevel=0.01)

    # ---- two-storey wing: brick lower level (garage), overhanging upper floor
    P += K.trim_ring('rbrick', RX0, RX1, RY0, RY1, 0.0, UFLOOR - 0.08, out=0.03, mc=BRICK, bevel=0 if lod else 0.015,
                     bottom=False)
    s = K.siding_bands('rwalls', RX0, RX1, RY0 - OVER, RY1, UFLOOR, RPLATE, board=0.22, mc=SIDING, lod=lod)
    siding += s
    P += s
    P.append(K.box('rover', (RX1 - RX0, OVER + 0.02, 0.14), ((RX0 + RX1) / 2, RY0 - OVER / 2 + 0.01, UFLOOR - 0.07), mc=TRIM,
                   bevel=bev, open=('+y',)))
    if not lod:
        P.append(K.box('rbelt', (RX1 - RX0 + 0.08, 0.08, 0.16), ((RX0 + RX1) / 2, RY0 - OVER - 0.04, UFLOOR + 0.05), mc=TRIM,
                       bevel=0.01))
        P += K.trim_ring('rfascia', RX0, RX1, RY0 - OVER, RY1, RPLATE - 0.22, RPLATE, out=0.04, mc=TRIM, bevel=0.01)
    P += K.corner_boards('rcorner', RX0, RX1, RY0 - OVER, RY1, UFLOOR + 0.13, RPLATE, mc=TRIM, lod=lod)
    roof = K.gable_roof('rroof', RX0, RX1, RY0 - OVER, RY1, RPLATE, RRIDGE, axis='Y', eave=0.55, rake=0.55, thick=0.16,
                        mc=ROOF, trim=TRIM, siding=SIDING, brackets=False, tails=0, vent=True, lod=lod)
    P += roof
    siding += [o for o in roof if '_gable_' in o.name]

    # ---- front: garage, upper sliders, picture window, entry
    P += A.garage_door('gdoor', (GAR_X, RY0 - 0.06, 0.0), 'front', w=2.9, h=2.15, mc=TRIM, lod=lod)
    lamp_g = (GAR_X + 2.05, RY0 - 0.04, 1.9)
    P += K.lamp('glamp', lamp_g, 'front', mc=TRIM, lod=lod)
    for i, x in enumerate((1.9, 4.9)):
        P += slider(f'wu{i}', (x, RY0 - OVER, 3.55), 'front', 1.4, 1.1, lod)
    # picture window: three-part, over a brick planter
    pic = K.window('pic', (PIC_X, LY0, 1.9), 'front', w=3.0, h=1.45, upper=0, meeting=0, mc=TRIM, lod=lod)
    P += A.split_glass(pic, panes)
    if not lod:
        F = K.frame((PIC_X, LY0, 1.9), 'front')
        for k in (-1, 1):
            P.append(K.box(f'pic_mull{k}', (0.09, 0.06, 1.45), (k * 0.75, -K.LIP - 0.03, 0.725), F, TRIM, open=('+y', '+z', '-z')))
    P.append(K.box('bed', (3.6, 0.7, 0.45), (PIC_X, LY0 - 0.36, 0.225), mc=BRICK, bevel=bev, open=('-z', '+y')))
    if not lod:
        P.append(K.box('bed_soil', (3.44, 0.56, 0.05), (PIC_X, LY0 - 0.36, 0.43), mc=('M_Base', 'foliage.mulch'), open=('-z',)))
        for i, x in enumerate((-1.25, -0.4, 0.45, 1.3)):
            P += A.shrub(f'bedshrub{i}', (PIC_X + x, LY0 - 0.36, 0.42), r=0.3, squash=0.75, lod=lod)
    # entry door with a sidelight, lamp, number
    P += K.door('door', (DOOR_X, LY0 - 0.06, LAND_Z), 'front', w=0.95, color='door.yellow', lites=3, mc=TRIM, lod=lod)
    if not lod:
        F = K.frame((DOOR_X + 0.78, LY0 - 0.06, LAND_Z), 'front')
        P.append(K.box('side_g', (0.32, 0.02, 1.9), (0, -K.LIP - 0.01, 1.05), F, A.GLASS, open=('+y',)))
        P.append(K.box('side_f', (0.46, 0.05, 2.05), (0, -K.LIP + 0.005, 1.02), F, TRIM, open=('+y',)))
    lamp_at = (DOOR_X - 0.72, LY0, LAND_Z + 1.65)
    P += K.lamp('lamp', lamp_at, 'front', mc=TRIM, lod=lod)
    P += K.plaque('number', (RX0 + 0.55, RY0 - 0.04, 1.9), 'front', mc=TRIM, lod=lod)

    # ---- landing + steps (delivery target: bottom tread at the lot line)
    lw = 1.7
    P.append(K.box('land', (lw, LY0 - LAND_Y0, LAND_Z), (DOOR_X, (LAND_Y0 + LY0) / 2, LAND_Z / 2), mc=A.CONCRETE, bevel=bev,
                   open=('-z', '+y')))
    rz = LAND_Z / 4
    for i in range(3):
        y1 = LAND_Y0 - i * 0.3
        P.append(K.box(f'tread{i}', (lw - 0.2, 0.32, rz * (3 - i)), (DOOR_X, y1 - 0.15, rz * (3 - i) / 2), mc=A.CONCRETE,
                       bevel=bev, open=('-z', '+y')))
    P.append(K.box('walkpad', (lw - 0.2, 0.32, 0.04), (DOOR_X, 0.15, 0.02), mc=A.CONCRETE, open=('-z',)))
    for k in (-1, 1):
        x = DOOR_X + k * (lw / 2 - 0.06)
        P += rail(f'rail{k}', [(x, 0.32, rz), (x, LAND_Y0 - 0.05, LAND_Z), (x, LY0 - 0.12, LAND_Z)], lod)

    # ---- chimney on the left gable end
    P += K.chimney('chim', (LX0, 6.3, 0), 'left', w=0.95, d=0.5, top=6.0, shoulder=2.6, stack_w=0.62, lod=lod)
    for i, y in enumerate((4.0, 8.6)):
        P += slider(f'wl{i}', (LX0, y, 2.0), 'left', 1.1, 1.2, lod)

    # ---- right side (driveway): one window per floor
    P += slider('wr0', (RX1, 8.0, 1.0), 'right', 1.0, 1.0, lod)
    for i, y in enumerate((5.0, 8.6)):
        P += slider(f'wr{i + 1}', (RX1, y, 3.55), 'right', 1.2, 1.1, lod)
    # ---- back
    for i, x in enumerate((-4.8, -1.6)):
        P += slider(f'wb{i}', (x, LY1, 2.0), 'back', 1.4, 1.2, lod)
    for i, x in enumerate((1.9, 4.9)):
        P += slider(f'wbu{i}', (x, RY1, 3.55), 'back', 1.2, 1.1, lod)
    P += K.door('backdoor', (4.6, RY1, 0.15), 'back', w=0.9, color='door.navy', lites=1, mc=TRIM, lod=lod)
    P += K.stoop('stoop', (4.6, RY1, 0), 'back', h=0.15, rail=False, mc=TRIM, lod=lod)
    P += slider('wbg', (2.0, RY1, 1.1), 'back', 1.0, 0.9, lod)

    # ---- planting
    for i, (x, y, r) in enumerate(((LX0 + 0.5, LY0 - 0.5, 0.5), (RX1 - 0.35, RY0 - 0.45, 0.4), (DOOR_X - 1.4, LY0 - 0.6, 0.4))):
        P += A.shrub(f'shrub{i}', (x, y, 0), r=r, lod=lod)

    info = {'porch': (DOOR_X, 0.45, rz), 'door': (DOOR_X, LY0, LAND_Z), 'karen': (DOOR_X + 0.3, 1.9, LAND_Z),
            'lamp': lamp_at, 'window': (PIC_X, 1.6, 0.0)}
    return P, siding, panes, info


def build(ctx):
    A.prime('siding.sage', 'trim.white', 'roof.moss')
    info = A.finish(house, ctx.rng)
    gb.anchor('porch', info['porch'])
    gb.anchor('door', info['door'])
    gb.anchor('window', info['window'])
    gb.anchor('mailbox', (-2.4, -1.4, 0.0))
    gb.anchor('driveway', (GAR_X, 0.0, 0.0))
    lx, ly, lz = info['lamp']
    gb.anchor('porchlight', (lx, ly - K.LIP - 0.14, lz))
    gb.anchor('karen', info['karen'])
