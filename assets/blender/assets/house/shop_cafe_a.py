"""shop_cafe_a — corner-of-the-block café with a flat above (one lot).

10 m wide, stucco (paint A) with stone quoins, set 2.4 m back behind a
paved terrace that reaches the lot line. Ground floor: a long painted
shopfront (paint B) of tall display lights with the recessed door at the
right end; striped red-and-white awning; "CAFE" fascia; two bistro tables
and a bench on the terrace; tubs of shrubs either side of the entrance
gap (the delivery target is the paving in that gap). First floor: a
canted oriel in the middle, a window either side; a bracketed cornice;
then a slate mansard (paint C) with two gabled dormers and a chimney.
A side door leads to the flat; a single-storey kitchen at the back has an
extractor, a back door and bins.

Variants: var_sign_blade (cup sign), var_shutters (open louvred shutters),
var_planters (window boxes + a bay tree by the door), var_chalkboard
(A-board + wall menu), var_ac (AC units + dish).

Building frame: origin at the centre of the front lot line (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -5.0, 5.0
YF, YB = 2.4, 12.2
G = 0.06                    # terrace / café floor
SF_H = 3.6
FL1 = 4.55
ROOF_Z = 7.8
MANS_Z = ROOF_Z + 0.5
DOOR_X = 3.75
PANE = (-1.5, 1.5)
UP_X = (-3.45, 3.45)
KX = (-3.4, 3.0)            # kitchen extension
KD = 3.2

WALL = ('M_Siding', 'siding.butter')
TRIM = ('M_Trim', 'trim.navy')
ROOF = ('M_Roof', 'roof.slate')
QUOIN = ('M_Base', 'concrete.sidewalk')
CREAM = ('M_Base', 'trim.cream')
WHITE = ('M_Base', 'trim.white')


def building(lod, rng=None):
    P, panes, sid, V = [], [], [], {}
    bev = 0 if lod else 0.02
    rect = A.rect(X0, X1, YF, YB)
    w = A.walls('wall', rect, A.rows(0.0, ROOF_Z, step=0.9), mc=WALL, lod=lod)
    P += w
    P += A.ring_band('plinth', rect, 0.0, 0.35, out=0.05, mc=A.STONE, bottom=False, lod=lod)
    P += A.ring_band('belt', rect, FL1 - 0.22, FL1 + 0.02, out=0.08, mc=CREAM, lod=lod)
    # stone quoins on the four corners
    if not lod:
        for ci, (cx, cy, sx, sy) in enumerate(((X0, YF, -1, -1), (X1, YF, 1, -1), (X1, YB, 1, 1), (X0, YB, -1, 1))):
            z = FL1 + 0.1
            k = 0
            while z < ROOF_Z - 0.4:
                lx = 0.55 if k % 2 == 0 else 0.35
                ly = 0.35 if k % 2 == 0 else 0.55
                P.append(A.box(f'q{ci}{k}', (lx, ly, 0.3), (cx - sx * (lx / 2 - 0.04), cy - sy * (ly / 2 - 0.04), z + 0.15),
                               mc=QUOIN, open=('+x' if sx < 0 else '-x', '+y' if sy < 0 else '-y')))
                z += 0.36
                k += 1
    # cornice: front + both sides
    P += A.cornice('corn', X0, X1, YF, ROOF_Z - 0.5, proj=0.45, h=0.5, mc=CREAM, frieze=WALL, brackets=1.4, lod=lod)
    for k, (a, b, face, x) in enumerate(((YF, YB, 'left', X0), (YF, YB, 'right', X1))):
        if face == 'right':
            parts = A.cornice(f'cs{k}', 0.0, YB - YF, 0.0, ROOF_Z - 0.5, proj=0.45, h=0.5, mc=CREAM, frieze=WALL,
                              brackets=0, lod=lod)
            P += B.xform(parts, (X1, YF, 0), 'right')
        else:
            parts = A.cornice(f'cs{k}', 0.0, YB - YF, 0.0, ROOF_Z - 0.5, proj=0.45, h=0.5, mc=CREAM, frieze=WALL,
                              brackets=0, lod=lod)
            P += B.xform(parts, (X0, YB, 0), 'left')
    P.append(A.box('rdeck', (X1 - X0, YB - YF, 0.1), (0, (YF + YB) / 2, ROOF_Z - 0.05), mc=ROOF, open=('-z',)))
    P += B.mansard('mans', X0, X1, YF, YB, ROOF_Z, h=MANS_Z - ROOF_Z + 1.9, inset=1.05, eave=0.4, mc=ROOF,
                   curb=CREAM, lod=lod)
    for i, x in enumerate((-2.4, 2.4)):
        P += K.dormer(f'dorm{i}', (x, YF - 0.2, ROOF_Z + 0.3), 'front', w=1.5, h=1.55, depth=1.6, pitch=0.7,
                      roof_mc=ROOF, mc=CREAM, siding=WALL, win=(0.85, 1.05), lod=lod)
    P += A.flue('flue', X1 - 1.6, 9.2, MANS_Z + 1.9 - 0.4, w=0.8, d=0.6, h=1.4, lod=lod)
    if not lod:
        P += B.roof_hatch('hatch', (-1.2, 8.8, MANS_Z + 1.9), s=0.9)
        P.append(A.box('sky', (1.4, 1.0, 0.25), (1.3, 6.0, MANS_Z + 1.9 + 0.12), mc=CREAM, bevel=0.012, open=('-z',)))
        P.append(A.box('skyg', (1.2, 0.8, 0.06), (1.3, 6.0, MANS_Z + 1.9 + 0.26), mc=A.GLASS))
    P += A.flue('flue2', X0 + 1.6, 6.0, MANS_Z + 1.9 - 0.4, w=0.6, d=0.6, h=1.1, lod=lod)
    # ---- shopfront, fascia, awning
    sf, info = B.shopfront('sf', X0 + 0.3, X1 - 0.3, YF, z0=G, h=SF_H, door=DOOR_X, door_w=1.0, recess=0.75,
                           riser=0.55, transom=0.55, frame=TRIM, mullions=3, panes=panes, pane_range=PANE, lod=lod,
                           step=('M_Base', 'concrete.sidewalk'), door_color='door.yellow')
    P += sf
    P += B.fascia('fas', X0 + 0.15, X1 - 0.15, YF, SF_H + G + 0.05, h=0.68, mc=TRIM, cap=CREAM, text='CAFE',
                  text_mc=('M_Base', 'hazard.yellow'), text_h=0.42, lod=lod)
    P += B.awning('awn', X0 + 0.35, X1 - 0.35, YF - 0.1, SF_H + G - 0.05, proj=1.9, drop=0.85, valance=0.32,
                  stripe=0.45, colors=('cloth.red', 'cloth.white'), lod=lod)
    if not lod:
        P += K.lamp('lamp', (DOOR_X - 0.85, YF, 2.55), 'front')
        P += B.poster('menu', (DOOR_X - 1.15, YF - 0.04, 1.6), 'front', 0.4, 0.55, WHITE)
        P += B.neon('open', (-3.8, YF - 0.05, 2.5), 'front', 'OPEN', h=0.18, mc=('M_Emit', 'emit.lamp'))
    # ---- terrace: paving, kerb, tubs flanking the entrance gap, tables, bench
    P.append(A.box('terr', (X1 - X0 + 0.6, YF - 0.1, G), (0, (YF + 0.1) / 2, G / 2), mc=('M_Base', 'concrete.sidewalk'),
                   bevel=bev, open=('-z',)))
    if not lod:
        for i, y in enumerate((0.9, 1.7)):
            P.append(A.box(f'tj{i}', (X1 - X0 + 0.5, 0.03, 0.01), (0, y, G + 0.005), mc=('M_Base', 'concrete.curb')))
    for i, x in enumerate((DOOR_X - 1.35, DOOR_X + 1.2)):
        P.append(A.box(f'tub{i}', (0.7, 0.7, 0.55), (x, 0.55, G + 0.275), mc=('M_Base', 'wood.deck'), bevel=bev,
                       open=('-z',)))
        P += A.shrub(f'tsh{i}', (x, 0.55, G + 0.45), r=0.42, lod=lod)
    for i, x in enumerate((-3.4, -0.9)):
        P += B.bistro_set(f'bis{i}', (x, 1.15, G), rot=15 * i, chairs=2, top=WHITE, lod=lod)
    P += B.bench('bench', (1.55, YF - 0.2, G), 'front', w=1.5, lod=lod)
    # ---- first floor: oriel + two windows
    P += B.oriel('ori', (0.0, YF, FL1 + 0.5), 'front', w=2.6, depth=0.62, h=1.35, knee=0.45, mc=CREAM, panel=TRIM,
                 roof=ROOF, corbel=0.45, cap='flat', lod=lod)

    def win(name, at, face, w=1.0, h=1.7, cheap=False, lintel=CREAM):
        if lod:
            return A.glass_lod(name + '_g', at, face, w, h)
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=CREAM, lintel=lintel, cheap=cheap, key=True)
    for i, x in enumerate(UP_X):
        P += win(f'uw{i}', (x, YF, FL1 + 0.75), 'front')
    # ---- sides
    P += A.door('sdoor', (X0, 4.2, 0.15), 'left', w=0.95, h=2.2, color='door.red', lod=lod)
    P += K.stoop('sst', (X0, 4.2, 0.0), 'left', w=1.3, d=0.8, h=0.15, rail=False, lod=lod)
    if not lod:
        P += K.lamp('slamp', (X0, 3.4, 2.3), 'left')
        P += A.mailslots('smail', (X0, 5.0, 1.0), 'left', n=2)
    for i, y in enumerate((7.0, 10.2)):
        P += win(f'lw{i}', (X0, y, FL1 + 0.75), 'left', cheap=True)
        P += win(f'rw{i}', (X1, y, FL1 + 0.75), 'right', cheap=True)
    P += win('rwg', (X1, 8.5, 1.0), 'right', w=1.2, h=1.5, cheap=True)
    # ---- back: kitchen extension + upper windows
    for i, x in enumerate((-2.8, 2.8)):
        P += win(f'bw{i}', (x, YB, FL1 + 0.75), 'back', cheap=True)
    kr = A.rect(KX[0], KX[1], YB - 0.05, YB + KD)
    P += A.walls('kit', kr, A.rows(0.0, 3.2, step=1.0), mc=WALL, lod=lod)
    P.append(K.prism('kroof', [(YB - 0.1, 3.55), (YB + KD + 0.35, 3.0), (YB + KD + 0.35, 2.86), (YB - 0.1, 3.4)],
                     KX[1] - KX[0] + 0.5, ((KX[0] + KX[1]) / 2, 0, 0), mc=ROOF, axis='X', bevel=bev))
    P += A.door('kdoor', (1.6, YB + KD, 0.0), 'back', w=0.95, h=2.1, color='metal.steel', lite=False, lod=lod)
    P += win('kwin', (-1.3, YB + KD, 1.1), 'back', w=1.3, h=1.0, cheap=True, lintel=None)
    if not lod:
        P.append(A.box('kfan', (0.6, 0.35, 0.6), (KX[1] + 0.17, YB + 1.6, 2.3), mc=A.ALU, bevel=0.015))
        P.append(K.cyl('kfanc', 0.22, 0.04, (KX[1] + 0.36, YB + 1.6, 2.3), mc=A.INK, segs=10, rot=(0, 90, 0)))
        P += B.bins('bins', (3.9, YB + KD - 0.4, 0.0), n=2, colors=('foliage.pine', 'metal.steel'))
        P += B.downpipe('dp', X0 + 0.25, YB, 0.0, ROOF_Z, 'back')

    # ---- variants
    if not lod:
        V['var_sign_blade'] = B.blade_sign('blade', (X0 + 0.35, YF - 0.05, FL1 - 0.05), 'front', w=0.75, h=0.75,
                                           panel=('M_Base', 'door.navy'), icon='cup', icon_mc=WHITE)
        v = []
        for i, x in enumerate(UP_X):
            for k in (-1, 1):
                sx = x + k * 0.86
                v.append(A.box(f'sh{i}{k}', (0.5, 0.05, 1.78), (sx, YF - 0.06, FL1 + 0.75 + 0.85), mc=('M_Base', 'foliage.pine'),
                               bevel=0.012))
                for j in range(5):
                    v.append(A.box(f'shl{i}{k}{j}', (0.42, 0.02, 0.05), (sx, YF - 0.095, FL1 + 1.0 + j * 0.3),
                                   mc=('M_Base', 'foliage.hedge')))
        V['var_shutters'] = v
        v = []
        for i, x in enumerate(UP_X):
            v += A.window_box(f'wbx{i}', (x, YF - 0.1, FL1 + 0.67), 'front', w=1.15,
                              flowers=('flower.red', 'flower.pink')[i])
        v.append(K.cyl('baytub', 0.3, 0.5, (DOOR_X + 0.0, 1.45, G + 0.25), mc=('M_Base', 'concrete.foundation'), segs=8,
                       open=('-z',)))
        v.append(K.cyl('baystem', 0.04, 1.0, (DOOR_X + 0.0, 1.45, G + 0.95), mc=A.WOOD, segs=5))
        o = mesh.sphere('bayball', 0.42, (DOOR_X + 0.0, 1.45, G + 1.75), mat='M_Base', color='foliage.hedge', segs=8,
                        rings=5)
        v.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        V['var_planters'] = v
        v = []
        # A-board on the terrace + a framed menu on the pier
        ax, ay = -2.15, 0.45
        for k in (-1, 1):
            v.append(A.box(f'ab{k}', (0.6, 0.04, 0.9), (ax, ay + k * 0.14, G + 0.45), mc=A.INK, rot=(k * 10, 0, 0)))
            v.append(A.box(f'abf{k}', (0.66, 0.05, 0.06), (ax, ay + k * 0.15, G + 0.88), mc=A.WOOD, rot=(k * 10, 0, 0)))
            for j, (wdt, c) in enumerate(((0.4, 'trim.white'), (0.3, 'hazard.yellow'), (0.36, 'flower.pink'))):
                v.append(A.box(f'abt{k}{j}', (wdt, 0.02, 0.05), (ax, ay + k * 0.17, G + 0.68 - j * 0.14),
                               mc=('M_Base', c), rot=(k * 10, 0, 0)))
        v.append(A.box('wmenu', (0.62, 0.05, 0.85), (X0 + 0.15, YF - 0.25, 1.75), mc=A.INK, bevel=0.01))
        v.append(A.box('wmenuf', (0.7, 0.04, 0.93), (X0 + 0.15, YF - 0.21, 1.75), mc=A.WOOD))
        V['var_chalkboard'] = v
        v = A.ac_unit('ac0', (X1, 10.2, FL1 + 0.77), 'right')
        v += A.ac_unit('ac1', (-2.8, YB, FL1 + 0.77), 'back')
        v += B.sat_dish('dish', (X0 + 1.2, YB - 1.3, MANS_Z + 1.9), face=200)
        V['var_ac'] = v
    return P, panes, V


def build(ctx):
    P0, panes, V = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes, list(V.values()))
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    pane = A.pane_node(panes, 'window_pane')
    P1, panes1, _ = building(1)
    K.bake_ao(P1 + panes1, strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)} '
          + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    gb.anchor('porch', (DOOR_X, 0.4, G))
    gb.anchor('door', (DOOR_X, YF + 0.75, G))
    gb.anchor('window', (0.0, 1.9, 0.0))
    gb.anchor('mailbox', (-1.5, -1.4, 0.0))
    gb.anchor('porchlight', (DOOR_X - 0.85, YF - 0.2, 2.55))
    gb.anchor('karen', (DOOR_X - 0.6, 1.1, G))
