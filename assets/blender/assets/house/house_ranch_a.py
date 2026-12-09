"""house_ranch_a — 1960s ranch.

12 m wide, 7.5 m deep, one long low hip roof with deep boxed eaves. Brick
wainscot all round, wide lap siding above. From left to right (seen from the
street): attached garage with a panelled sectional door (driveway on the
left), a big picture window over a brick planter (breakable `window_pane`),
the front door on a small stoop with a flat canopy on wrought-iron posts at
the right-hand third, and a bedroom slider with shutters. Wide brick chimney
and roof vents break the roof.
"""
import os
import sys
from mathutils import Matrix, Vector
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a2_parts as P  # noqa: E402

X0, X1, Y0, Y1 = -6.0, 6.0, 2.0, 9.5
PLATE, RIDGE, EAVE = 2.9, 4.6, 0.8
FLOOR = 0.34
WAIN = 1.0
GX, GW, GH = -4.2, 2.7, 2.15         # garage door centre / size
GARAGE_X = -2.4                      # garage / house split
PX, PW = 0.1, 2.7                    # picture window
DX = 3.0                             # front door
STOOP_FRONT = 0.5


def roof_top(y):
    hy = (Y1 - Y0) / 2
    s = (RIDGE - 0.12 - PLATE) / hy
    return RIDGE - s * abs(y - (Y0 + Y1) / 2)


def house(lod, rng=None):
    P_, siding = [], []
    # walls: plain band behind the brick, lap siding above
    P_ += K.siding_bands('wallbase', X0, X1, Y0, Y1, 0.0, WAIN + 0.05, lod=1)
    siding += K.siding_bands('walls', X0, X1, Y0, Y1, WAIN, PLATE, board=0.3, lod=lod)
    P_ += siding
    P_ += P.wainscot('wain', X0, X1, Y0, Y1, WAIN,
                     gaps=[('front', GX - GW / 2 - 0.14, GX + GW / 2 + 0.14), ('front', DX - 0.6, DX + 0.6),
                           ('back', 1.5 - 0.55, 1.5 + 0.55)], lod=lod)
    P_ += K.corner_boards('corner', X0, X1, Y0, Y1, WAIN + 0.07, PLATE, lod=lod)
    if not lod:
        # trim post between garage and living wing
        P_.append(K.box('split', (0.16, 0.06, PLATE - WAIN - 0.07), (GARAGE_X, Y0 - K.LIP - 0.03, (PLATE + WAIN + 0.07) / 2),
                        bevel=0.01, open=('+y',)))

    # roof: one long low hip with deep boxed eaves, ridge cap, chimney, vents
    P_ += K.hip_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, eave=EAVE, lod=lod)
    # low front cross-gable over the picture-window wing
    xg = K.gable_roof('xgable', PX - 1.75, PX + 1.75, Y0, Y0 + 3.3, PLATE, 4.4, axis='Y', eave=0.45, rake=0.55,
                      ends=('lo',), tails=0, brackets=False, vent=True, lod=lod)
    P_ += xg
    siding += [o for o in xg if '_gable_' in o.name]
    hy = (Y1 - Y0) / 2
    rx =(X1 - X0) / 2 - hy
    if not lod:
        P_.append(K.box('roof_ridge', (2 * rx + 0.1, 0.16, 0.16), (0, (Y0 + Y1) / 2, RIDGE - 0.05), mc=K.ROOF,
                        rot=(45, 0, 0), bevel=0.015))
        for i, x in enumerate((-3.0, 2.4)):
            yv = Y0 + 1.6
            P_.append(K.box(f'roofvent{i}', (0.45, 0.45, 0.22), (x, yv, roof_top(yv) + 0.06), mc=('M_Base', 'metal.steel'),
                            bevel=0.03, open=('-z',)))
    ych = (Y0 + Y1) / 2 + 0.9
    zr = roof_top(ych + 0.35)
    P_.append(K.box('chimney_stack', (1.3, 0.7, 5.15 - (zr - 0.5)), (-1.5, ych, (5.15 + zr - 0.5) / 2), mc=K.BRICK,
                    bevel=0 if lod else 0.02, open=('-z',)))
    if not lod:
        P_.append(K.box('chimney_band', (1.4, 0.8, 0.1), (-1.5, ych, 4.85), mc=K.BRICK, bevel=0.015))
        P_.append(K.box('chimney_crown', (1.42, 0.82, 0.08), (-1.5, ych, 5.19), mc=K.CONCRETE, bevel=0.02))
        for k, x in enumerate((-1.8, -1.2)):
            P_.append(K.box(f'chimney_flue{k}', (0.24, 0.24, 0.2), (x, ych, 5.33), mc=('M_Brick', 'roof.terracotta'),
                            bevel=0.015, open=('-z',)))

    # garage
    P_ += P.garage_door('garage', (GX, Y0, 0.0), 'front', w=GW, h=GH, lod=lod)
    P_ += K.lamp('glamp', (GARAGE_X - 0.25, Y0, 2.0), 'front', lod=lod)
    P_ += K.window('winGL', (X0, 5.8, 1.3), 'left', w=0.8, h=0.8, meeting=0, lod=lod)
    P_ += K.door('gdoor', (X0, 8.0, 0.0), 'left', w=0.85, color='door.navy', lites=1, lod=lod)

    # picture window over a brick planter
    pw, panes = P.picture_window('picture', (PX, Y0, 1.1), 'front', w=PW, h=1.45, side=0.55, lod=lod)
    P_ += pw
    px0, px1 = PX - PW / 2 - 0.15, PX + PW / 2 + 0.15
    P_.append(K.box('planter_wall', (px1 - px0, 0.6, 0.5), ((px0 + px1) / 2, Y0 - 0.37, 0.25), mc=K.BRICK,
                    bevel=0 if lod else 0.015, open=('+y', '-z')))
    if not lod:
        P_.append(K.box('planter_cap', (px1 - px0 + 0.06, 0.66, 0.06), ((px0 + px1) / 2, Y0 - 0.37, 0.53), mc=K.CONCRETE,
                        bevel=0.012, open=('-z',)))
    for i, x in enumerate((px0 + 0.55, (px0 + px1) / 2, px1 - 0.55)):
        P_ += P.shrub(f'planter_sh{i}', (x, Y0 - 0.38, 0.45), r=0.34, rng=rng,
                      flowers=('flower.pink', 'flower.yellow', 'flower.white')[i] if i != 1 else 'flower.red', lod=lod)

    # front door on a stoop with an iron-post canopy
    P_ += K.door('door', (DX, Y0, FLOOR), 'front', color='door.yellow', lites=3, lod=lod)
    lamp_at = (DX - 0.8, Y0, 2.05)
    P_ += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P_ += K.plaque('number', (DX + 0.85, Y0, 1.75), 'front', lod=lod)
    sw = 1.8
    P_.append(K.box('stoop_land', (sw, Y0 - STOOP_FRONT, FLOOR), (DX, (STOOP_FRONT + Y0) / 2, FLOOR / 2), mc=K.CONCRETE,
                    bevel=0 if lod else 0.02, open=('+y', '-z')))
    P_.append(K.box('stoop_step', (sw - 0.3, 0.32, FLOOR / 2), (DX, STOOP_FRONT - 0.15, FLOOR / 4), mc=K.CONCRETE,
                    bevel=0 if lod else 0.015, open=('+y', '-z')))
    if not lod:
        P_.append(K.box('stoop_mat', (0.85, 0.5, 0.025), (DX, Y0 - 0.45, FLOOR + 0.012), mc=('M_Base', 'wood.natural'),
                        bevel=0.008, open=('-z',)))
    # canopy: low flat roof on two iron posts
    cy0, cy1 = STOOP_FRONT - 0.05, Y0 - EAVE + 0.1
    cz = 2.42
    P_.append(K.box('canopy_roof', (sw + 0.5, cy1 - cy0 + 0.15, 0.12), (DX, (cy0 + cy1) / 2 + 0.07, cz), mc=K.ROOF,
                    bevel=0 if lod else 0.02))
    if not lod:
        P_ += K.trim_ring('canopy_fascia', DX - sw / 2 - 0.25, DX + sw / 2 + 0.25, cy0, cy1 + 0.15, cz - 0.12, cz - 0.02,
                          out=0.02)
    for sd in (-1, 1):
        x = DX + sd * (sw / 2 - 0.12)
        P_.append(K.box(f'canopy_post{sd}', (0.07, 0.07, cz - 0.06 - FLOOR), (x, STOOP_FRONT + 0.12, (cz - 0.06 + FLOOR) / 2),
                        mc=P.IRON, open=('-z', '+z')))
        if lod:
            continue
        # wrought-iron rail along the stoop side with scroll pickets
        y0r, y1r = STOOP_FRONT + 0.12, Y0 - 0.1
        P_.append(K.box(f'rail_top{sd}', (0.05, y1r - y0r, 0.05), (x, (y0r + y1r) / 2, FLOOR + 0.85), mc=P.IRON))
        P_.append(K.box(f'rail_bot{sd}', (0.04, y1r - y0r, 0.04), (x, (y0r + y1r) / 2, FLOOR + 0.1), mc=P.IRON))
        n = 6
        for i in range(n):
            y = y0r + (y1r - y0r) * (i + 0.5) / n
            P_.append(K.box(f'rail_pk{sd}_{i}', (0.025, 0.025, 0.73), (x, y, FLOOR + 0.475), mc=P.IRON, open=('-z', '+z')))
        P_.append(K.cyl(f'rail_scroll{sd}', 0.16, 0.03, (x, (y0r + y1r) / 2, FLOOR + 0.48), mc=P.IRON, segs=8,
                        rot=(0, 90, 0)))
        P_.append(K.box(f'post_scroll{sd}', (0.04, 0.3, 0.3), (x, STOOP_FRONT + 0.3, cz - 0.3), mc=P.IRON, rot=(45, 0, 0)))

    # bedroom slider with shutters
    P_ += K.window('winF', (4.95, Y0, 1.35), 'front', w=1.3, h=1.0, upper=0, meeting=0.5, lod=lod)
    P_ += P.shutters('shut', (4.95, Y0, 1.35), 'front', 1.5, 1.0, lod=lod)
    P_ += P.shrub('shrubR', (5.4, Y0 - 0.55, 0.0), r=0.45, rng=rng, lod=lod)
    P_ += P.shrub('shrubG', (-2.0, Y0 - 0.5, 0.0), r=0.36, rng=rng, lod=lod)

    # right side, back
    for i, y in enumerate((3.8, 7.6)):
        P_ += K.window(f'winR{i}', (X1, y, 1.35), 'right', w=1.2, h=1.0, upper=0, meeting=0.5, lod=lod)
    P_ += K.door('backdoor', (1.5, Y1, FLOOR), 'back', w=0.9, color='door.teal', lites=1, lod=lod)
    P_ += K.stoop('stoop', (1.5, Y1, 0), 'back', rail=False, lod=lod)
    for i, (x, w, sill, h) in enumerate(((-4.2, 0.8, 1.4, 0.7), (-0.6, 1.6, 1.1, 1.3), (3.6, 1.2, 1.35, 1.0),
                                         (5.1, 0.6, 1.55, 0.6))):
        P_ += K.window(f'winB{i}', (x, Y1, sill), 'back', w=w, h=h, upper=0, meeting=0.5 if i != 1 else 0, lod=lod)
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

    gb.anchor('porch', (DX, STOOP_FRONT + 0.05, FLOOR))
    gb.anchor('door', (DX, Y0, FLOOR))
    gb.anchor('window', (PX, 1.0, 0.0))
    gb.anchor('mailbox', (-2.0, -1.4, 0.0))
    gb.anchor('driveway', (GX, 0.0, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', (DX + 0.45, 1.3, FLOOR))
