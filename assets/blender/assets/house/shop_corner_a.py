"""shop_corner_a — two-storey brick corner store with a flat above (one lot).

12.4 m wide, 12.4 m deep. The +X front corner is chamfered the full
height: the shop door sits in the chamfer at the top of two stone steps
that spread out to the lot line (the delivery target), with a small
fascia, a lantern and a raised parapet with a pediment and ball finial
above. A painted-timber shopfront with a striped awning and a trestle of
produce crates runs along the front; a second shopfront with its own
fascia wraps the +X side (built for a cross street). The flat above has
its own panelled street door at the far left. Upper floor: stone-dressed
windows, a bracketed cornice, a parapet. The -X party wall carries a faded
ghost sign; the back has a yard door, bins and downpipes; the roof has
chimney stacks, a hatch and vents.

Place it with its +X side on a cross street (mirror the model for a
left-hand corner).

Variants: var_awning_b (side awning), var_sign_blade (corner blade sign),
var_ac (window units upstairs), var_crates_b (flower buckets and more
crates on the side), var_satdish (dish + aerial on the roof).

Building frame: origin at the centre of the front lot line (STYLE.md).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -6.2, 6.2
YF, YB = 0.75, 13.0
CH = 2.2                         # chamfer leg
G = 0.3                          # shop floor (two risers at the corner)
SF_H = 3.4                       # shopfront height (from the ground)
FL1 = 4.35                       # upper floor
ROOF_Z = 7.3
PARA = 8.05
SILL = 0.85
FP = [(X0, YF), (X1 - CH, YF), (X1, YF + CH), (X1, YB), (X0, YB)]
CDX, CDY = X1 - CH / 2, YF + CH / 2          # chamfer centre (door)
FLAT_DOOR = X0 + 1.15
SF = (X0 + 2.3, X1 - CH - 0.25)               # front shopfront span
SIDE_SF = (YF + CH + 0.25, YF + CH + 5.7)     # side shopfront span (world y)
UPPER_X = (-4.75, -1.65, 1.45)
SIDE_Y = (4.6, 7.6, 10.6)

BRICK = ('M_Brick', 'masonry.brick')
TRIM = ('M_Trim', 'trim.forest')             # shopfront + window frames (paint B)
CORN = ('M_Siding', 'siding.cream')          # cornice, sills band (paint A)
ROOF = ('M_Roof', 'roof.charcoal')
CREAM = ('M_Base', 'trim.cream')
AWN = ('foliage.oak', 'cloth.white')


def building(lod, rng=None):
    P, panes, V = [], [], {}
    bev = 0 if lod else 0.02
    # ---- masses
    P += A.walls('brick', FP, A.rows(0.0, PARA, step=0.85), mc=BRICK, lod=lod)
    P += A.ring_band('plinth', FP, 0.0, 0.42, out=0.06, mc=A.STONE, bottom=False, lod=lod)
    P += A.ring_band('belt', FP, FL1 - 0.2, FL1 + 0.02, out=0.09, mc=CORN, lod=lod)
    if not lod:
        P += A.ring_band('sillc', FP, FL1 + SILL - 0.1, FL1 + SILL - 0.02, out=0.05, mc=A.STONE, bevel=0)
    P += B.flat_roof_poly('roof', FP, ROOF_Z, parapet=PARA - ROOF_Z, wall=BRICK, coping=A.STONE, deck=ROOF, lod=lod)
    # cornice: front, chamfer, side (built in a local wall frame and moved)
    runs = [((X0, YF), (X1 - CH, YF)), ((X1 - CH, YF), (X1, YF + CH)), ((X1, YF + CH), (X1, YB))]
    for i, (a, b) in enumerate(runs):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        P += B.xform(A.cornice(f'corn{i}', 0.0, L, 0.0, ROOF_Z - 0.55, proj=0.4, h=0.5, mc=CORN, frieze=BRICK,
                               brackets=1.7, lod=lod), (a[0], a[1], 0), ang)
    # raised corner parapet with a pediment and ball finial
    M = K.frame((CDX, CDY, 0), 45)
    cl = CH * math.sqrt(2)
    P.append(A.box('cpar', (cl + 0.3, 0.4, 1.1), (0, 0.2, PARA + 0.45), M, BRICK, bevel=bev, open=('-z',)))
    P.append(K.prism('cped', [(-cl / 2 - 0.25, 0), (cl / 2 + 0.25, 0), (0, 0.75)], 0.56, (0, 0.2, PARA + 1.0), M,
                     CORN, axis='Y', bevel=bev))
    P.append(A.box('cpan', (cl - 0.5, 0.06, 0.6), (0, -0.03, PARA + 0.45), M, CORN, open=('+y',)))
    if not lod:
        P.append(K.cyl('cball', 0.2, 0.3, (0, 0.2, PARA + 1.9), M, CORN, segs=8))
        P.append(A.box('cbase', (0.3, 0.3, 0.16), (0, 0.2, PARA + 1.68), M, CORN))
    # ---- front shopfront
    sf, _ = B.shopfront('sf', SF[0], SF[1], YF, z0=0.0, h=SF_H, door=None, riser=0.6, transom=0.5, frame=TRIM,
                        mullions=2, panes=panes, pane_range=(-2.6, -1.4), lod=lod)
    P += sf
    P += B.fascia('fas', SF[0] - 0.15, SF[1] + 0.15, YF, SF_H + 0.05, h=0.72, mc=TRIM, cap=CORN, text='MARKET',
                  text_mc=CREAM, lod=lod)
    P += B.awning('awn', SF[0] + 0.1, SF[1] - 0.1, YF - 0.1, SF_H - 0.02, proj=1.45, drop=0.8, colors=AWN, lod=lod)
    P += B.crate_stand('crates', SF[0] + 0.5, SF[1] - 0.6, YF - 0.05, lod=lod)
    # ---- side shopfront (+X), built in the wall frame of the side
    sfs, _ = B.shopfront('sfs', 0.0, SIDE_SF[1] - SIDE_SF[0], 0.0, z0=0.0, h=SF_H, door=None, riser=0.6,
                         transom=0.5, frame=TRIM, mullions=2, lod=lod)
    P += B.xform(sfs, (X1, SIDE_SF[0], 0), 'right')
    P += B.xform(B.fascia('fass', -0.15, SIDE_SF[1] - SIDE_SF[0] + 0.15, 0.0, SF_H + 0.05, h=0.72, mc=TRIM, cap=CORN,
                          text='FRESH', text_mc=CREAM, lod=lod), (X1, SIDE_SF[0], 0), 'right')
    # ---- the corner: steps, door, transom, mini fascia, lantern
    step_pts = [(X1 - CH - 0.45, 0.25), (X1 + 0.5, 0.25), (X1 + 0.5, YF + CH + 0.45)]
    for k, (z0, z1, grow) in enumerate(((0.0, G / 2, 0.0), (G / 2, G, -0.35))):
        pts = [(X1 - CH + grow * 0.0 - 0.45 - grow, 0.25 - grow * 0.0 + (0.0 if k == 0 else 0.3)),
               (X1 + 0.5 + (0 if k == 0 else -0.3), 0.25 + (0.0 if k == 0 else 0.3)),
               (X1 + 0.5 + (0 if k == 0 else -0.3), YF + CH + 0.45 + (0 if k == 0 else -0.3)),
               (X1, YF + CH + 0.45 + (0 if k == 0 else -0.3)), (X1, YF + CH), (X1 - CH, YF),
               (X1 - CH - 0.45 + (0 if k == 0 else 0.3), YF)]
        v = [(x, y, z1) for x, y in pts] + [(x, y, z0) for x, y in pts]
        n = len(pts)
        f = [tuple(reversed(range(n)))]
        for i in range(n):
            j = (i + 1) % n
            f.append((i, n + i, n + j, j))
        P.append(K.poly(f'cstep{k}', v, f, mc=A.STONE_L, bevel=bev, fix_normals=True))
    Mc = K.frame((CDX, CDY, G), 45)
    P += B.shop_door('cdoor', (CDX, CDY, G), 45, w=1.05, h=2.3, mc=TRIM, color='door.red', lod=lod)
    for k in (-1, 1):
        P.append(A.box(f'cpil{k}', (0.3, 0.22, SF_H - G), (k * (cl / 2 - 0.15), -0.11, (SF_H - G) / 2), Mc, TRIM,
                       bevel=bev, open=('+y', '-z')))
        if not lod:
            P.append(A.box(f'cside{k}', (cl / 2 - 0.85, 0.03, 1.7), (k * (cl / 4 + 0.38), -0.02, 0.6 + 0.85 + 0.25), Mc,
                           A.GLASS, open=('+y',)))
            P.append(A.box(f'csr{k}', (cl / 2 - 0.85, 0.12, 0.85), (k * (cl / 4 + 0.38), -0.06, 0.6 - 0.15 + 0.0), Mc,
                           TRIM, open=('+y', '-z')))
    P.append(A.box('ctg', (cl - 0.6, 0.03, SF_H - G - 2.45), (0, -0.02, 2.3 + (SF_H - G - 2.3) / 2), Mc, A.GLASS,
                   open=('+y',)))
    P.append(A.box('ctbar', (cl - 0.6, 0.12, 0.1), (0, -0.06, 2.35), Mc, TRIM, open=('+y',)))
    P += B.xform(B.fascia('fasc', -cl / 2 - 0.05, cl / 2 + 0.05, 0.0, SF_H + 0.05, h=0.72, mc=TRIM, cap=CORN,
                          brackets=False, lod=lod), (CDX, CDY, 0), 45)
    if not lod:
        P += K.lamp('lamp', (X1 - CH - 0.35, YF, 2.65), 'front')
        P += A.mailslots('mslot', (FLAT_DOOR + 0.75, YF, 1.05), 'front', n=2)
    # ---- flat door (front, far left) with transom and a step
    P += A.door('fdoor', (FLAT_DOOR, YF, 0.15), 'front', w=0.95, h=2.2, color='door.navy', lod=lod)
    P.append(A.box('fstep', (1.4, 0.45, 0.15), (FLAT_DOOR, YF - 0.22, 0.075), mc=A.STONE_L, bevel=bev, open=('-z',)))
    if not lod:
        P.append(A.box('ftrans', (0.95, 0.02, 0.4), (FLAT_DOOR, YF - 0.02, 2.75), mc=A.GLASS, open=('+y',)))
        P.append(A.box('fhood', (1.35, 0.3, 0.14), (FLAT_DOOR, YF - 0.15, 3.1), mc=CORN, bevel=0.015, open=('+y',)))
        P += K.plaque('fnum', (FLAT_DOOR, YF - 0.06, 3.35), 'front', digits=2)
    # ---- upper-floor windows
    def win(name, at, face, w=1.0, h=1.55, key=True, cheap=False):
        if lod:
            return A.glass_lod(name + '_g', at, face, w, h)
        return A.apt_window(name, at, face, w, h, mc=TRIM, key=key, cheap=cheap, lintel=A.STONE)
    for i, x in enumerate(UPPER_X):
        P += win(f'uf{i}', (x, YF, FL1 + SILL), 'front')
    P += win('uc', (CDX, CDY, FL1 + SILL), 45, w=0.95)
    for i, y in enumerate(SIDE_Y):
        P += win(f'us{i}', (X1, y, FL1 + SILL), 'right')
    P += win('sg', (X1, 11.2, 1.0), 'right', w=0.9, h=1.3, key=False)
    if not lod:
        P += A.window_box('wbx0', (UPPER_X[0], YF - 0.1, FL1 + SILL - 0.08), 'front', w=1.1, flowers='flower.red')
        P += A.window_box('wbx1', (X1, SIDE_Y[2], FL1 + SILL - 0.08), 'right', w=1.1, flowers='flower.yellow')
    # ---- -X party wall: ghost sign, a high window
    if not lod:
        P.append(A.box('ghost', (0.03, 7.0, 2.2), (X0 - 0.015, 6.8, FL1 + 1.6), mc=('M_Base', 'siding.cream'),
                       open=('+x',)))
        for o in B.letters('ghostt', 'SODA', (0, 0, 0), 0, h=1.1, depth=0.03, mc=('M_Base', 'masonry.chimney')):
            o.data.transform(K.frame((X0 - 0.03, 6.8, FL1 + 1.6), -90))
            P.append(o)
        P.append(A.box('ghostb', (0.03, 6.4, 0.12), (X0 - 0.03, 6.8, FL1 + 0.85), mc=('M_Base', 'masonry.chimney'),
                       open=('+x',)))
    P += win('lw', (X0, 10.8, FL1 + SILL), 'left', w=0.9, h=1.3, key=False, cheap=True)
    # ---- back: yard door, windows, bins, downpipes
    P += A.door('bdoor', (-2.5, YB, 0.0), 'back', w=0.95, h=2.1, color='door.teal', lite=False, lod=lod)
    P += K.stoop('bstoop', (-2.5, YB, 0.0), 'back', w=1.3, d=0.9, h=0.15, rail=False, lod=lod)
    for i, x in enumerate((-4.6, 0.6, 3.6)):
        P += win(f'bw{i}', (x, YB, FL1 + SILL), 'back', key=False, cheap=True)
    P += win('bwg', (1.8, YB, 1.1), 'back', w=1.4, h=1.2, key=False, cheap=True)
    if not lod:
        P += B.bins('bins', (4.4, YB + 0.7, 0.0), n=2)
        P += B.downpipe('dp0', X0 + 0.25, YB, 0.0, ROOF_Z + 0.2, 'back')
        P += B.downpipe('dp1', X1 - 0.25, YB, 0.0, ROOF_Z + 0.2, 'back')
    # ---- roof
    for i, (x, y) in enumerate(((X0 + 0.5, 7.0), (X0 + 0.5, 11.5))):
        P += A.flue(f'flue{i}', x, y, ROOF_Z, w=0.7, d=1.0, h=PARA - ROOF_Z + 0.9, lod=lod)
    P += B.roof_hatch('hatch', (-1.0, 10.0, ROOF_Z), lod=lod)
    if not lod:
        P += A.vent('vent0', (2.5, 11.0, ROOF_Z))
        P += A.vent('vent1', (-3.0, 4.0, ROOF_Z))
        P += B.hvac('ac', (2.2, 6.2, ROOF_Z), w=1.2, d=0.9, h=0.8)
        for i, y in enumerate((5.0, 9.0)):
            P.append(A.box(f'seam{i}', (X1 - X0 - 1.0, 0.06, 0.03), (-0.3, y, ROOF_Z + 0.015), mc=A.STONE))

    # ---- variants
    if not lod:
        V['var_awning_b'] = B.xform(B.awning('awnb', 0.15, SIDE_SF[1] - SIDE_SF[0] - 0.15, -0.1, SF_H - 0.02, proj=1.3,
                                             drop=0.75, colors=('door.red', 'cloth.white')), (X1, SIDE_SF[0], 0), 'right')
        V['var_sign_blade'] = B.blade_sign('blade', (X1 - CH - 0.1, YF - 0.05, FL1 + 0.35), 'front', w=0.8, h=0.8,
                                           panel=('M_Base', 'foliage.oak'), icon='disc',
                                           icon_mc=('M_Base', 'flower.red'))
        v = []
        for i, (at, face) in enumerate((((UPPER_X[2], YF, FL1 + SILL + 0.02), 'front'),
                                        ((X1, SIDE_Y[0], FL1 + SILL + 0.02), 'right'))):
            v += A.ac_unit(f'ac{i}', at, face)
        V['var_ac'] = v
        # flower buckets + crates on the side pavement
        v = []
        for i in range(4):
            y = SIDE_SF[0] + 0.7 + i * 0.55
            v.append(K.cyl(f'bk{i}', 0.17, 0.4, (X1 + 0.45, y, 0.2), mc=('M_Base', 'metal.aluminium'), segs=8,
                           r_top=0.2, open=('-z',)))
            o = mesh.sphere(f'bf{i}', 0.25, (X1 + 0.45, y, 0.55), mat='M_Base',
                            color=('flower.pink', 'flower.yellow', 'flower.white', 'flower.purple')[i], segs=6, rings=3,
                            scale=(1, 1, 0.8))
            v.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        for i in range(2):
            y = SIDE_SF[0] + 3.3 + i * 0.66
            v.append(A.box(f'sc{i}', (0.42, 0.6, 0.32), (X1 + 0.4, y, 0.16 + 0.0), mc=A.WOOD, bevel=0.01))
            v.append(A.box(f'sc2{i}', (0.42, 0.6, 0.32), (X1 + 0.4, y + 0.05, 0.48), mc=A.WOOD, bevel=0.01))
            o = mesh.sphere(f'scp{i}', 0.5, (X1 + 0.4, y + 0.05, 0.66), mat='M_Base',
                            color=('hazard.orange', 'foliage.lime')[i], segs=6, rings=3, scale=(0.36, 0.5, 0.12))
            v.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        V['var_crates_b'] = v
        v = B.sat_dish('dish', (X0 + 0.4, 3.0, PARA + 0.12), face=200)
        v += B.antenna('aer', (X0 + 0.5, 9.0, ROOF_Z + 0.9 + PARA - ROOF_Z), h=1.8)
        V['var_satdish'] = v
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
    gb.anchor('porch', (X1 - 1.4, 0.45, G / 2))
    gb.anchor('door', (CDX, CDY, G))
    gb.anchor('window', (-1.95, 0.5, 0.0))
    gb.anchor('mailbox', (-3.6, -1.4, 0.0))
    gb.anchor('porchlight', (X1 - CH - 0.35, YF - 0.2, 2.65))
    gb.anchor('karen', (X1 - 0.3, 0.6, G / 2))
