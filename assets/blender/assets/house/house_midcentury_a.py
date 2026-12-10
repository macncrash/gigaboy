"""house_midcentury_a — 1958 mid-century modern with a split-shed roof.

9.4 m wide main block + a 3.2 m flat-roofed garage on the right. Two thin,
low-slope shed roofs: the front one falls toward the street, the higher
rear one falls to the back, and the step between them is a ribbon of
clerestory windows facing the street. Deep 0.9 m overhangs with exposed
beam ends, board-and-batten walls, a stacked-stone feature wall with a slim
chimney on the left, a pierced breeze-block screen in front of the entry
court, and a floor-to-ceiling glass wall (breakable `window_pane`) right of
the door. Flush garage door, driveway on the right.

Variants: var_sunshade (aluminium louvre fins over the glass wall),
var_planter (long concrete planter with spiky plants), var_solar (tilted
panels on the rear roof), var_cooler (rooftop evaporative cooler),
var_satdish (on the garage fascia).
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import kit_house as K  # noqa: E402
import _b6a_kit as B  # noqa: E402

X0, X1, Y0, Y1 = -6.0, 3.4, 2.4, 10.0
YS = 6.1                              # clerestory step line
ZF0, ZF1 = 2.9, 3.4                   # front roof underside at the front wall / at the step
ZR0, ZR1 = 4.5, 3.6                   # rear roof underside at the step / at the back wall
GX0, GX1, GY0, GY1 = 3.4, 6.6, 1.6, 8.0
GZ = 2.8
FLOOR = 0.12
DOOR_X = -0.8
GLASS_X = 1.95
STONE = ('M_Brick', 'concrete.foundation')
OV = 0.9


def zf(y):
    return ZF0 + (ZF1 - ZF0) * (y - Y0) / (YS - Y0)


def zr(y):
    return ZR0 + (ZR1 - ZR0) * (y - YS) / (Y1 - YS)


def battens(name, a, b, z0, zt, face, step=0.42, lod=0):
    """Vertical battens over a plain wall from a to b (world x or y along
    the wall line); zt(t) = top height at parameter t."""
    if lod:
        return []
    p = []
    L = abs(b - a)
    n = max(1, int(L / step))
    for i in range(1, n):
        t = i / n
        s = a + (b - a) * t
        z1 = zt(s)
        at = {'front': (s, Y0, 0), 'left': (X0, s, 0), 'right': (X1, s, 0), 'back': (s, Y1, 0)}[face]
        F = K.frame(at, face)
        p.append(K.box(f'{name}{i}', (0.07, 0.04, z1 - z0), (0, -0.02, (z0 + z1) / 2), F, K.SIDING, open=('+y', '-z', '+z')))
    return p


def house(lod, rng=None):
    H = B.House()
    P = H.P
    # walls: plain ring up to the front roof line, infill polygons above
    P += K.siding_bands('walls', X0, X1, Y0, Y1, 0.0, ZF0, lod=1)
    side = [(Y0, ZF0 - 0.01), (Y1, ZF0 - 0.01), (Y1, ZR1), (YS, ZR0), (YS, ZF1)]
    for k, x in enumerate((X0 + 0.03, X1 - 0.03)):
        P.append(K.prism(f'infill{k}', side, 0.06, (x, 0, 0), mc=K.SIDING, axis='X'))
    P.append(K.box('backup', (X1 - X0, 0.06, ZR1 - ZF0 + 0.02), ((X0 + X1) / 2, Y1 - 0.03, (ZF0 + ZR1) / 2), mc=K.SIDING))
    P.append(K.box('cler', (X1 - X0, 0.06, ZR0 - ZF1 + 0.1), ((X0 + X1) / 2, YS, (ZF1 + ZR0) / 2), mc=K.SIDING))
    P += K.foundation('found', X0, X1, Y0, Y1, height=FLOOR + 0.05, out=0.03, lod=lod)
    P += battens('batL', Y0, Y1, FLOOR + 0.05, lambda s: zf(s) if s <= YS else zr(s), 'left', lod=lod)
    P += battens('batB', X0, X1, FLOOR + 0.05, lambda s: ZR1, 'back', lod=lod)
    # roofs: thin slabs with fascia, beam ends under the front overhang
    t = 0.2
    fr = [(Y0 - OV, zf(Y0 - OV)), (YS + 0.15, zf(YS + 0.15)), (YS + 0.15, zf(YS + 0.15) + t), (Y0 - OV, zf(Y0 - OV) + t)]
    P.append(K.prism('roofF', fr, X1 - X0 + 2 * 0.6, ((X0 + X1) / 2, 0, 0), mc=K.ROOF, axis='X', bevel=0 if lod else 0.015))
    rr = [(YS - 0.35, zr(YS - 0.35)), (Y1 + OV, zr(Y1 + OV)), (Y1 + OV, zr(Y1 + OV) + t), (YS - 0.35, zr(YS - 0.35) + t)]
    P.append(K.prism('roofR', rr, X1 - X0 + 2 * 0.6, ((X0 + X1) / 2, 0, 0), mc=K.ROOF, axis='X', bevel=0 if lod else 0.015))
    if not lod:
        ang_f = math.degrees(math.atan((ZF1 - ZF0) / (YS - Y0)))
        ang_r = math.degrees(math.atan((ZR1 - ZR0) / (Y1 - YS)))
        P.append(K.box('fasciaF', (X1 - X0 + 1.24, 0.06, 0.3), ((X0 + X1) / 2, Y0 - OV - 0.03, zf(Y0 - OV) + 0.08), mc=K.TRIM))
        P.append(K.box('fasciaR', (X1 - X0 + 1.24, 0.06, 0.3), ((X0 + X1) / 2, Y1 + OV + 0.03, zr(Y1 + OV) + 0.08), mc=K.TRIM))
        for k, x in enumerate((X0 - 0.62, X1 + 0.62)):
            yc = (Y0 - OV + YS + 0.15) / 2
            P.append(K.box(f'rakeF{k}', (0.06, YS + 0.15 - Y0 + OV, 0.3), (x, yc, zf(yc) + 0.08), mc=K.TRIM, rot=(ang_f, 0, 0)))
            yc = (YS - 0.35 + Y1 + OV) / 2
            P.append(K.box(f'rakeR{k}', (0.06, Y1 + OV - YS + 0.35, 0.3), (x, yc, zr(yc) + 0.08), mc=K.TRIM, rot=(ang_r, 0, 0)))
        for i in range(6):
            x = X0 + 0.5 + i * (X1 - X0 - 1.0) / 5
            yb = (Y0 - OV + 0.15 + Y0) / 2
            P.append(K.box(f'beam{i}', (0.14, OV + 0.25, 0.26), (x, yb - 0.1, zf(yb) - 0.13), mc=K.TRIM, rot=(ang_f, 0, 0),
                           open=('+y',)))
        P.append(K.box('gutR', (X1 - X0 + 1.2, 0.13, 0.12), ((X0 + X1) / 2, Y1 + OV + 0.1, zr(Y1 + OV) + 0.04), mc=K.TRIM,
                       bevel=0.015))
        P += B.wall_pipe('dpR', (X1 - 0.4, Y1, 0), zr(Y1) - 0.1, 'back')
        P.append(B.seg('dlR', (X1 - 0.4, Y1 + OV + 0.1, zr(Y1 + OV)), (X1 - 0.4, Y1 + B.LIP + 0.06, zr(Y1) - 0.3), 0.08, 0.08,
                       K.TRIM))
        # roof clutter: skylights, plumbing stacks, a vent cap
        for i, (x, y) in enumerate(((-2.2, 4.6), (0.6, 4.6))):
            P.append(K.box(f'sky{i}', (0.8, 0.8, 0.16), (x, y, zf(y) + 0.26), mc=K.TRIM, bevel=0.02, open=('-z',)))
            P.append(K.box(f'skyg{i}', (0.62, 0.62, 0.06), (x, y, zf(y) + 0.36), mc=B.GLASS, bevel=0.03))
        P += B.pipe_vent('stack0', 0.3, 8.6, zr(8.6) + 0.2, h=0.4)
        P += B.pipe_vent('stack1', 2.6, 4.0, zf(4.0) + 0.2, h=0.3)
        P.append(K.box('vcap', (0.5, 0.5, 0.25), (2.6, 9.2, zr(9.2) + 0.3), mc=B.STEEL, bevel=0.03, open=('-z',)))
        # rain chain at the front-left corner
        for i in range(8):
            P.append(K.box(f'chain{i}', (0.06, 0.06, 0.22), (X0 - 0.4, Y0 - OV + 0.15, zf(Y0 - OV) - 0.15 - i * 0.3),
                           mc=B.STEEL, rot=(0, 0, 45 * (i % 2))))
        P.append(K.cyl('chainbowl', 0.25, 0.12, (X0 - 0.4, Y0 - OV + 0.15, 0.06), mc=B.STONE, segs=8, r_top=0.3))
    # clerestory ribbon
    nwin = 6
    for i in range(nwin):
        x = X0 + 0.4 + (X1 - X0 - 0.8) * (i + 0.5) / nwin
        P += K.window(f'cl{i}', (x, YS - 0.03, ZF1 + 0.35), 'front', w=1.2, h=0.6, upper=0, meeting=0, lod=1)
    # stone feature wall + chimney on the front left
    P.append(K.box('stone', (2.5, 0.16, ZF0 - 0.05), (-4.75, Y0 - 0.08, (ZF0 - 0.05) / 2), mc=STONE,
                   bevel=0 if lod else 0.015, open=('+y', '-z')))
    if not lod:
        for i, z in enumerate((0.45, 0.95, 1.45, 1.95, 2.45)):
            P.append(K.box(f'course{i}', (2.5, 0.03, 0.03), (-4.75 + (0.2 if i % 2 else -0.2), Y0 - 0.17, z), mc=('M_Brick', 'concrete.curb'),
                           open=('+y',)))
    P.append(K.box('chim', (0.75, 0.6, 5.2 - 0.0), (-5.2, Y0 + 0.2, 2.6), mc=STONE, bevel=0 if lod else 0.02, open=('-z',)))
    if not lod:
        P.append(K.box('chimcap', (0.95, 0.8, 0.08), (-5.2, Y0 + 0.2, 5.24), mc=B.STEEL, bevel=0.01))
    P += K.window('slot', (-3.9, Y0 - 0.16, 0.5), 'front', w=0.35, h=2.0, upper=0, meeting=0, lod=1)
    # entry court: low pad, door with tall side lite
    P.append(K.box('pad', (3.2, Y0 - 0.4, FLOOR), (-1.3, (0.4 + Y0) / 2, FLOOR / 2), mc=B.PAVE, bevel=0 if lod else 0.01,
                   open=('+y', '-z')))
    P += K.door('door', (DOOR_X, Y0, FLOOR), 'front', w=1.05, h=2.3, color='door.yellow', lites=1, lod=lod)
    if not lod:
        P.append(K.box('dlite', (0.42, 0.03, 2.3), (DOOR_X - 0.88, Y0 - B.LIP - 0.01, FLOOR + 1.15), mc=B.GLASS, open=('+y',)))
        P.append(K.box('dlitef', (0.06, 0.05, 2.3), (DOOR_X - 1.12, Y0 - B.LIP - 0.02, FLOOR + 1.15), mc=B.INK, open=('+y',)))
    lamp_at = (DOOR_X + 0.85, Y0, FLOOR + 1.8)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('num', (-2.6, Y0 - 0.16, 1.7), 'front', lod=lod)
    # breeze-block screen on a low plinth
    sx0, sx1, sy, sh = -3.45, -1.75, 0.95, 2.0
    P.append(K.box('scr_plinth', (sx1 - sx0 + 0.1, 0.3, 0.2), ((sx0 + sx1) / 2, sy, 0.1), mc=B.PAVE, open=('-z',)))
    if lod:
        P.append(K.box('scr', (sx1 - sx0, 0.2, sh), ((sx0 + sx1) / 2, sy, 0.2 + sh / 2), mc=K.TRIM))
    else:
        cols, rows = 5, 6
        cw, rh = (sx1 - sx0) / cols, sh / rows
        for i in range(cols + 1):
            P.append(K.box(f'scr_v{i}', (0.06, 0.2, sh), (sx0 + i * cw, sy, 0.2 + sh / 2), mc=K.TRIM, open=('-z',)))
        for j in range(rows + 1):
            P.append(K.box(f'scr_h{j}', (sx1 - sx0, 0.2, 0.06), ((sx0 + sx1) / 2, sy, 0.2 + j * rh), mc=K.TRIM))
        for i in range(cols):
            for j in range(rows):
                P.append(K.box(f'scr_d{i}{j}', (cw * 0.55, 0.12, cw * 0.55), (sx0 + (i + 0.5) * cw, sy, 0.2 + (j + 0.5) * rh),
                               mc=K.TRIM, rot=(0, 45, 0)))
    # glass wall (feature) right of the door
    gp, gg = B.A9.flush_window('gw', (GLASS_X, Y0, FLOOR + 0.05), 'front', 2.5, ZF0 - FLOOR - 0.2, mullions=2, lod=lod)
    P += gp
    H.panes += gg
    # garage
    P += K.siding_bands('gwalls', GX0, GX1, GY0, GY1, 0.0, GZ, lod=1)
    P += B.A9.flat_roof('groof', GX0, GX1, GY0, GY1, GZ, over=0.3, thick=0.3, edge=K.TRIM, roof=K.ROOF, lod=lod)
    P += battens('batG', GY0, GY1, 0.05, lambda s: GZ, 'right', lod=lod)
    gw = 2.6
    P.append(K.box('gdoor', (gw, 0.06, 2.15), ((GX0 + GX1) / 2, GY0 - 0.02, 1.075), mc=K.TRIM, open=('+y', '-z')))
    if not lod:
        for j in range(1, 7):
            P.append(K.box(f'gg{j}', (gw, 0.02, 0.025), ((GX0 + GX1) / 2, GY0 - 0.06, j * 0.31), mc=B.INK, open=('+y',)))
        P.append(K.box('ghead', (gw + 0.2, 0.08, 0.12), ((GX0 + GX1) / 2, GY0 - 0.04, 2.21), mc=B.INK))
    P += K.window('gwin', (GX1, 5.0, 1.4), 'right', w=1.4, h=0.5, upper=0, meeting=0, lod=1)
    # sides + back
    P += K.window('winL', (X0, 7.6, 1.6), 'left', w=1.6, h=0.7, upper=0, meeting=0, lod=1)
    sp, sg = B.A9.flush_window('slide', (-2.4, Y1, FLOOR), 'back', 3.0, 2.2, mullions=1, lod=lod)
    P += sp + sg
    for i, x in enumerate((-5.0, 1.6)):
        P += K.window(f'winB{i}', (x, Y1, 1.6), 'back', w=1.4, h=0.75, upper=0, meeting=0, lod=1)
    P.append(K.box('patio', (5.0, 2.6, 0.1), (-2.4, Y1 + 1.3, 0.05), mc=B.PAVE, bevel=0 if lod else 0.01, open=('-z',)))
    P += B.meter('meter', (GX1, 7.2, 0), 'right', lod=lod)
    P += B.shrub('shr0', (0.4, Y0 - 0.5, 0), r=0.35, rng=rng, lod=lod)
    P += B.shrub('shr1', (-5.8, Y0 - 0.6, 0), r=0.5, rng=rng, lod=lod)

    if not lod:
        fins = []
        for i in range(6):
            fins.append(K.box(f'fin{i}', (0.06, 0.6, ZF0 - 0.35), (GLASS_X - 1.25 + i * 0.5, Y0 - 0.34, (ZF0 - 0.35) / 2 + 0.25),
                              mc=B.ALU, rot=(0, 0, 25)))
        fins.append(K.box('fin_top', (2.9, 0.12, 0.08), (GLASS_X, Y0 - 0.55, ZF0 - 0.06), mc=B.ALU))
        fins.append(K.box('fin_bot', (2.9, 0.12, 0.08), (GLASS_X, Y0 - 0.55, 0.22), mc=B.ALU))
        H.var('sunshade', fins)
        pl = [K.box('pl_box', (3.2, 0.5, 0.45), (-4.6, 0.75, 0.225), mc=B.PAVE, bevel=0.02, open=('-z',)),
              K.box('pl_soil', (3.05, 0.38, 0.04), (-4.6, 0.75, 0.45), mc=('M_Base', 'foliage.mulch'))]
        for i in range(7):
            x = -5.95 + i * 0.45
            h = 0.5 + 0.25 * ((i * 37) % 3)
            pl.append(K.cyl(f'pl_sp{i}', 0.13, h, (x, 0.75 + (0.06 if i % 2 else -0.06), 0.45 + h / 2),
                            mc=('M_Base', 'foliage.pine' if i % 2 else 'foliage.lime'), segs=5, r_top=0.01))
        H.var('planter', pl)
        H.var('solar', B.flat_solar('pv', -5.2, -0.2, 7.0, 9.6, zr(8.3) + 0.2, tilt=0, rows=2))
        cz = zr(7.4) + 0.2
        cool = [K.box('cool_stand', (1.0, 1.0, 0.3), (1.6, 7.4, cz - 0.05), mc=B.STEEL, open=('-z',)),
                K.box('cool_body', (0.95, 0.95, 0.8), (1.6, 7.4, cz + 0.5), mc=B.ALU, bevel=0.02),
                K.box('cool_louv', (0.8, 0.02, 0.55), (1.6, 7.4 - 0.49, cz + 0.5), mc=B.STEEL),
                K.box('cool_duct', (0.6, 0.6, 0.5), (1.6, 8.15, cz + 0.05), mc=B.ALU, open=('-z',))]
        H.var('cooler', cool)
        H.var('satdish', B.sat_dish('dish', (GX0 + 1.2, GY1 + 0.3, GZ + 0.1), 'back'))

    H.anchors = {
        'porch': (DOOR_X, 0.5, FLOOR),
        'door': (DOOR_X, Y0, FLOOR),
        'window': (GLASS_X, 1.8, 0.0),
        'mailbox': (-3.0, -1.4, 0.0),
        'driveway': (5.0, 0.0, 0.0),
        'porchlight': B.porchlight(lamp_at),
        'karen': (-1.6, 1.6, FLOOR),
    }
    return H


def build(ctx):
    B.build(ctx, house, paint=('siding.mint', 'trim.white', 'roof.charcoal'))
