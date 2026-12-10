"""house_rowhouse_c — one narrow Federal-style townhouse (one lot).

7 m wide, 10.6 m deep, painted brick (paint A) with white trim (paint B),
three storeys over a garden level, a steep side-gabled slate roof (paint
C) with two dormers and tall end chimneys. A high stoop of eight risers
climbs to the parlour door (fanlight, sidelights, a hood on brackets);
its upper flight and landing are carried on sloped stone cheeks so the
garden-level door (behind an iron gate) sits in the shadow under the
stoop. The delivery target is the bottom tread at the lot line. Iron
areaway rail, grilles on the garden windows, a French window with an iron
balconet on the second floor. Both side walls are finished (windows,
chimney breasts, a side gate); the back has a two-storey rear wing with a
deck and a garden door.

Variants: var_window_boxes, var_ac, var_shutters (open louvred shutters),
var_bins (bins and a bike in the areaway), var_satdish.

Building frame: origin at the centre of the front lot line (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -3.6, 3.4
YF, YB = 3.2, 13.8
G = 2.2                     # parlour floor
ST = 2.9
FL = (G, G + ST, G + 2 * ST)
EAVE = G + 3 * ST - 0.15    # 10.75
RIDGE = EAVE + 2.9
DX = -2.05                  # door
COLS = (DX, 0.3, 2.35)
SILL = 0.8

WALL = ('M_Siding', 'siding.sky')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.slate')
BRICK = ('M_Brick', 'masonry.brick')
STONE = ('M_Base', 'concrete.sidewalk')
IRON = A.STEEL


def building(lod, rng=None):
    P, panes, V = [], [], {}
    bev = 0 if lod else 0.02

    def win(name, at, face, w=1.0, h=1.65, pane=False, cheap=False, lintel=TRIM, sill=STONE, meeting=0.55, lip=0.0):
        if lod:
            if cheap:
                return []
            g = A.glass_lod(name + '_g', at, face, w, h)
            if pane:
                panes.extend(g)
                return []
            return g
        if cheap:
            M = K.frame(at, face)
            return [A.box(name + '_case', (w + 0.16, 0.03, h + 0.16), (0, -lip, h / 2), M, TRIM, open=('+y', '-z')),
                    A.box(name + '_g', (w, 0.03, h), (0, -0.03 - lip, h / 2), M, A.GLASS,
                          open=('+y', '-x', '+x', '-z', '+z'))]
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=sill, lintel=lintel, key=True, meeting=meeting, lip=lip,
                            panes=panes if pane else None)

    rect = A.rect(X0, X1, YF, YB)
    P += A.walls('wall', rect, A.rows(G - 0.2, EAVE, step=0.95, dense=(0.5,)), mc=WALL, lod=lod)
    P += A.banded('base', [(X0, YF), (X1, YF)], 0.0, G - 0.2, board=0.42, mc=STONE, closed=False, lod=lod)
    P += A.walls('baseb', [(X1, YF), (X1, YB), (X0, YB), (X0, YF)], [0.0, G - 0.2], mc=STONE, closed=False, lod=1)
    P += A.ring_band('water', rect, G - 0.3, G - 0.12, out=0.08, mc=STONE, lod=lod)
    P += A.ring_band('frieze', rect, EAVE - 0.32, EAVE, out=0.05, mc=TRIM, lod=lod)
    # side-gabled roof with two dormers, end chimneys
    P += K.gable_roof('roof', X0, X1, YF, YB, EAVE, RIDGE, axis='X', eave=0.45, rake=0.12, thick=0.15, mc=ROOF,
                      trim=TRIM, siding=WALL, ends=('lo', 'hi'), fill=False, tails=0, brackets=False, vent=False, lod=lod)
    for k, x in enumerate((X0, X1)):
        tri = [(YF, EAVE), (YB, EAVE), ((YF + YB) / 2, RIDGE - 0.18)]
        P.append(K.prism(f'gab{k}', tri, 0.1, (x + (0.05 if k == 0 else -0.05), 0, 0), mc=WALL, axis='X'))
    for i, x in enumerate((-1.6, 1.6)):
        P += K.dormer(f'dorm{i}', (x, YF + 1.15, EAVE + 0.55), 'front', w=1.3, h=1.4, depth=1.8, pitch=0.9,
                      roof_mc=ROOF, mc=TRIM, siding=WALL, win=(0.75, 0.95), lod=lod)
    for k, x in enumerate((X0 - 0.25, X1 + 0.25)):
        P.append(A.box(f'cbr{k}', (0.5, 1.6, RIDGE + 1.5), (x, (YF + YB) / 2 + 1.4, (RIDGE + 1.5) / 2), mc=BRICK,
                       bevel=bev, open=('-z',)))
        if not lod:
            P.append(A.box(f'ccap{k}', (0.62, 1.72, 0.12), (x + (0.0), (YF + YB) / 2 + 1.4, RIDGE + 1.56), mc=STONE))
            for j in (-1, 1):
                P.append(K.cyl(f'cpot{k}{j}', 0.09, 0.3, (x, (YF + YB) / 2 + 1.4 + j * 0.42, RIDGE + 1.77), mc=A.TERRA,
                               segs=6))
    # ---- stoop with the garden door beneath
    st, toe = B.high_stoop('stoop', DX, 2.25, YF, G, w=1.55, n=8, tread=0.26, solid=0.85, mc=STONE, lod=lod)
    P += st
    P += A.door('door', (DX, YF, G), 'front', w=1.0, h=2.4, color='door.yellow', lod=lod)
    P += A.door('gdoor', (DX, YF, 0.0), 'front', w=0.9, h=1.8, color='foliage.pine', lite=False, lod=lod)
    if not lod:
        # fanlight + sidelights + hood on brackets
        P.append(K.prism('fan', [(-0.5, 0), (0.5, 0), (0.35, 0.3), (0, 0.42), (-0.35, 0.3)], 0.03, (DX, YF - 0.03, G + 2.45),
                         mc=A.GLASS, axis='Y'))
        for k in (-1, 1):
            P.append(A.box(f'side{k}', (0.24, 0.03, 1.7), (DX + k * 0.66, YF - 0.03, G + 1.25), mc=A.GLASS, open=('+y',)))
            P.append(A.box(f'sidef{k}', (0.1, 0.07, 2.9), (DX + k * 0.83, YF - 0.04, G + 1.45), mc=TRIM, open=('+y', '-z')))
            P.append(K.prism(f'hbr{k}', [(YF, G + 3.0), (YF - 0.45, G + 3.0), (YF, G + 2.55)], 0.1, (DX + k * 0.8, 0, 0),
                             mc=TRIM, axis='X'))
        P.append(A.box('hood', (1.9, 0.52, 0.14), (DX, YF - 0.26, G + 3.07), mc=TRIM, bevel=0.015, open=('+y',)))
        P += K.lamp('lamp', (DX + 0.95, YF - 0.02, G + 1.9), 'front', mc=('M_Base', 'metal.steel'))
        P += K.plaque('num', (DX - 0.95, YF - 0.02, G + 1.7), 'front', digits=2)
        # garden gate under the stoop
        P += A.rail_run('ggate', (DX - 0.5, 2.25), (DX + 0.5, 2.25), 0.0, h=1.4, spacing=0.12)
    # areaway rail along the front
    P += A.rail_run('area', (DX + 1.05, 0.3), (X1 + 0.2, 0.3), 0.0, h=1.0, spacing=0.26, lod=lod)
    P += A.rail_run('areas', (X1 + 0.2, 0.3), (X1 + 0.2, YF - 0.1), 0.0, h=1.0, spacing=0.4, posts=False, lod=lod)
    P += A.rail_run('arear', (X0 - 0.2, 0.3), (DX - 1.05, 0.3), 0.0, h=1.0, spacing=0.26, lod=lod)
    # ---- windows: parlour (tall, feature), upper floors, garden level with grilles
    for fi, fz in enumerate(FL):
        for ci, x in enumerate(COLS):
            if fi == 0 and ci == 0:
                continue
            h = 2.2 if fi == 0 else (2.25 if (fi == 1 and ci == 1) else 1.55)
            z = fz + (0.35 if fi == 0 else (0.1 if (fi == 1 and ci == 1) else SILL))
            P += win(f'w{fi}{ci}', (x, YF, z), 'front', w=1.0, h=h, pane=(fi == 0 and ci == 2))
    # French window balconet
    P.append(A.box('balf', (1.5, 0.45, 0.1), (COLS[1], YF - 0.22, FL[1] + 0.05), mc=STONE, bevel=bev))
    P += A.rail_run('bal', (COLS[1] - 0.72, YF - 0.42), (COLS[1] + 0.72, YF - 0.42), FL[1] + 0.1, h=0.85, spacing=0.12,
                    lod=lod)
    for ci, x in enumerate(COLS[1:]):
        P += win(f'gw{ci}', (x, YF, 0.35), 'front', w=1.0, h=1.15, lintel=None, sill=None, meeting=0, lip=0.06)
        if not lod:
            for j in range(5):
                P.append(A.box(f'gr{ci}{j}', (0.03, 0.04, 1.2), (x - 0.4 + j * 0.2, YF - 0.12, 0.93), mc=IRON))
            P.append(A.box(f'grh{ci}', (1.0, 0.04, 0.04), (x, YF - 0.12, 1.45), mc=IRON))
    # ---- sides: windows + side gate
    for k, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
        for fi, fz in enumerate(FL):
            P += win(f'sw{k}{fi}', (x, 5.0, fz + SILL), face, w=0.9, h=1.4, cheap=True)
    P += A.rail_run('sgate', (X1 + 0.1, 3.6), (X1 + 1.4, 3.6), 0.0, h=1.6, spacing=0.14, lod=lod)
    P.append(A.box('sgp', (0.2, 0.2, 1.7), (X1 + 1.5, 3.6, 0.85), mc=STONE, bevel=bev, open=('-z',)))
    # ---- back: two-storey rear wing + deck
    wx0, wx1, wy1 = -0.4, X1, YB + 3.2
    P += A.walls('wing', A.rect(wx0, wx1, YB - 0.05, wy1), A.rows(0.0, G + ST - 0.2, step=1.0), mc=WALL, lod=lod)
    P += A.flat_roof('wingr', wx0, wx1, YB - 0.05, wy1, G + ST - 0.6, parapet=0.4, wall=WALL, coping=STONE, deck=ROOF,
                     lod=lod)
    P += win('wgw0', (1.5, wy1, 1.0), 'back', w=1.4, h=1.3, cheap=True)
    P += win('wgw1', (1.5, wy1, G + 0.8), 'back', w=1.2, h=1.4, cheap=True)
    P += win('wgw2', (wx1, YB + 1.6, G + 0.8), 'right', w=1.0, h=1.4, cheap=True)
    for fi, fz in enumerate(FL):
        P += win(f'bw{fi}', (-2.0, YB, fz + SILL), 'back', w=1.0, h=1.5, cheap=True)
    P += A.door('bdoor', (-2.0, YB, 0.0), 'back', w=0.9, h=2.0, color='door.teal', lite=False, lod=lod)
    P.append(A.box('deck', (3.0, 2.6, 0.3), (-2.0, YB + 1.3, 0.15), mc=('M_Base', 'wood.deck'), bevel=bev, open=('-z',)))
    if not lod:
        P += B.downpipe('dp', X0 + 0.2, YB, 0.0, EAVE, 'back')
        P += K.planter('bpot', (-3.0, YB + 2.0, 0.3), flowers='flower.red', rng=rng)
        P += B.meter_box('meter', (X1, 12.5, 1.2), 'right')

    # ---- variants
    if not lod:
        v = []
        for i, (x, fz, fl) in enumerate(((COLS[2], FL[0] + 0.35, 'flower.red'), (COLS[2], FL[1] + SILL, 'flower.pink'),
                                         (COLS[0], FL[2] + SILL, 'flower.yellow'))):
            v += A.window_box(f'wbx{i}', (x, YF - 0.1, fz - 0.08), 'front', w=1.15, flowers=fl)
        V['var_window_boxes'] = v
        v = A.ac_unit('ac0', (COLS[2], YF, FL[2] + SILL + 0.02), 'front')
        v += A.ac_unit('ac1', (X0, 5.0, FL[1] + SILL + 0.02), 'left')
        V['var_ac'] = v
        v = []
        for fi, fz in enumerate(FL[1:]):
            for ci, x in enumerate(COLS):
                if fi == 0 and ci == 1:
                    continue
                for k in (-1, 1):
                    sx = x + k * 0.82
                    z0 = fz + SILL
                    v.append(A.box(f'sh{fi}{ci}{k}', (0.5, 0.05, 1.6), (sx, YF - 0.06, z0 + 0.8), mc=('M_Base', 'trim.forest'),
                                   bevel=0.01))
                    for j in range(4):
                        v.append(A.box(f'shl{fi}{ci}{k}{j}', (0.42, 0.02, 0.04), (sx, YF - 0.095, z0 + 0.25 + j * 0.38),
                                       mc=('M_Base', 'foliage.pine')))
        V['var_shutters'] = v
        v = B.bins('vbins', (1.3, 1.6, 0.0), n=2, colors=('foliage.pine', 'cloth.denim'))
        # a bike leaning on the area rail
        bx = 2.6
        for k, y in enumerate((0.45, 1.5)):
            v.append(K.cyl(f'bw{k}', 0.33, 0.04, (bx, y, 0.34), mc=B.RUBBER, segs=12, rot=(0, 90, 0)))
        v.append(A.box('bfr', (0.04, 1.0, 0.04), (bx, 0.97, 0.58), mc=('M_Base', 'cloth.red'), rot=(12, 0, 0)))
        v.append(A.box('bfr2', (0.04, 0.04, 0.55), (bx, 1.2, 0.55), mc=('M_Base', 'cloth.red'), rot=(-20, 0, 0)))
        v.append(A.box('bseat', (0.1, 0.24, 0.05), (bx, 1.28, 0.86), mc=A.INK))
        v.append(A.box('bbar', (0.5, 0.04, 0.04), (bx, 0.6, 0.95), mc=IRON))
        V['var_bins'] = v
        v = B.sat_dish('dish', (X1 + 0.25, 10.5, RIDGE + 0.4), face=150)
        V['var_satdish'] = v
    return P, panes, V, toe


def build(ctx):
    P0, panes, V, toe = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes, list(V.values()))
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    pane = A.pane_node(panes, 'window_pane')
    P1, panes1, _, _ = building(1)
    K.bake_ao(P1 + panes1, strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)} '
          + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    gb.anchor('porch', (DX, toe + 0.13, G / 8))
    gb.anchor('door', (DX, YF, G))
    gb.anchor('window', (COLS[2], 1.6, 0.0))
    gb.anchor('mailbox', (0.6, -1.4, 0.0))
    gb.anchor('porchlight', (DX + 0.95, YF - 0.2, G + 1.9))
    gb.anchor('karen', (DX + 0.35, 2.7, G))
