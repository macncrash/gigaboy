"""house_rowhouse_b — three attached townhouses built at different times
(two lots). Not one facade stamped three times: each has its own width,
setback, height, material, cornice, roof and stoop.

- West, 9 m: an Italianate brownstone. Garden level half sunk behind an
  iron areaway rail, a tall straight stoop of seven risers to the parlour
  floor (delivery target 1), three storeys with pedimented stone window
  hoods, a deep bracketed cornice, then a slate mansard (paint C) with
  two dormers.
- Middle, 7.5 m, set further forward: a plain two-storey painted-brick
  house (paint A) with a columned portico on two steps, a flat bay window
  and a simple dentil cornice under a low parapet.
- East, 11 m: a red-brick Queen Anne with a steep street-facing gable
  (barge boards, attic window), a two-storey canted bay on a stone base
  and a side-running stoop parallel to the street up to a door at the
  east end (delivery target 2, the bottom tread reaches the lot line).
Party walls rising above the low middle house carry chimney breasts; the
ends and backs are finished (windows, back doors, downpipes, bins).

Variants: var_scaffold (on the brownstone, under repair), var_window_boxes,
var_ac, var_satdish, var_roof_deck (deck, rail and parasol on the middle
house's flat roof).

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

# west (brownstone)
U1 = dict(x0=-6.6, x1=2.4, yf=2.8, yb=13.0, g=1.5)
# middle (painted brick)
U2 = dict(x0=2.4, x1=9.9, yf=2.1, yb=12.0, g=0.45)
# east (Queen Anne)
U3 = dict(x0=9.9, x1=21.0, yf=2.4, yb=13.6, g=1.2)
ST = 2.9
D1 = -4.85
D2X = 4.3
D3 = 19.6
STONE = ('M_Base', 'concrete.sidewalk')
BROWN = ('M_Brick', 'foliage.bark')
PAINT = ('M_Siding', 'siding.sage')
RED = ('M_Brick', 'masonry.brick')
SHINGLE = ('M_Base', 'siding.butter')
TRIM = ('M_Trim', 'trim.cream')
ROOF = ('M_Roof', 'roof.slate')
IRON = A.STEEL
SILL = 0.8


def building(lod, rng=None):
    P, panes, V, lamps = [], [[], []], {}, []
    bev = 0 if lod else 0.02

    def win(name, at, face, w=1.0, h=1.6, pane=None, mc=TRIM, lintel=STONE, key=False, cheap=False, lip=0.0, sill=STONE):
        if lod:
            if cheap:
                return []
            g = A.glass_lod(name + '_g', at, face, w, h)
            if pane is not None:
                panes[pane] += g
                return []
            return g
        if cheap:
            M = K.frame(at, face)
            return [A.box(name + '_case', (w + 0.16, 0.03, h + 0.16), (0, -lip, h / 2), M, mc, open=('+y', '-z')),
                    A.box(name + '_g', (w, 0.03, h), (0, -0.03 - lip, h / 2), M, A.GLASS,
                          open=('+y', '-x', '+x', '-z', '+z'))]
        return A.apt_window(name, at, face, w, h, mc=mc, sill=sill, lintel=lintel, key=key, lip=lip, meeting=0.55,
                            panes=panes[pane] if pane is not None else None)

    # ================= west: brownstone =================
    u = U1
    x0, x1, yf, yb, g = u['x0'], u['x1'], u['yf'], u['yb'], u['g']
    top1 = g + 3 * ST                                   # 10.2 cornice line
    P += A.walls('w1', A.rect(x0, x1, yf, yb), A.rows(g, top1 + 0.1, step=1.0, dense=(0.6,)), mc=BROWN, lod=lod)
    P += A.banded('w1base', [(x0, yf), (x1, yf)], 0.0, g, board=0.38, mc=STONE, closed=False, lod=lod)
    P += A.walls('w1baseb', [(x1, yf), (x1, yb), (x0, yb), (x0, yf)], [0.0, g], mc=STONE, closed=False, lod=1)
    P += A.band('w1water', x0, x1, yf, g - 0.12, g + 0.05, out=0.1, mc=STONE, ends=False, lod=lod)
    P += A.cornice('c1', x0, x1, yf, top1 - 0.55, proj=0.6, h=0.62, mc=TRIM, frieze=BROWN, brackets=1.05, lod=lod)
    P.append(A.box('c1d', (x1 - x0, yb - yf, 0.1), ((x0 + x1) / 2, (yf + yb) / 2, top1 + 0.02), mc=ROOF, open=('-z',)))
    P += B.mansard('m1', x0, x1, yf, yb, top1 + 0.07, h=2.4, inset=0.95, eave=0.1, mc=ROOF, curb=TRIM, lod=lod)
    for i, x in enumerate((D1 + 0.2, -0.2)):
        P += K.dormer(f'd1{i}', (x, yf - 0.05, top1 + 0.3), 'front', w=1.4, h=1.6, depth=1.6, pitch=0.8, roof_mc=ROOF,
                      mc=TRIM, siding=ROOF, win=(0.8, 1.1), lod=lod)
    # stoop: seven risers, iron rails; garden door under it
    P += A.stoop('s1', D1, 2.1, yf, g, w=1.6, n=7, tread=0.28, mc=STONE, cheek=STONE, rail=IRON, lod=lod)
    P += A.door('dr1', (D1, yf, g), 'front', w=1.05, h=2.45, color='door.red', lod=lod)
    if not lod:
        P.append(A.box('dr1t', (1.05, 0.02, 0.4), (D1, yf - 0.03, g + 2.75), mc=A.GLASS, open=('+y',)))
        P.append(K.prism('dr1ped', [(-0.95, 0), (0.95, 0), (0, 0.42)], 0.32, (D1, yf - 0.16, g + 3.05), mc=STONE,
                         axis='Y', bevel=0.012))
        for k in (-1, 1):
            P.append(A.box(f'dr1c{k}', (0.24, 0.3, 3.0), (D1 + k * 0.78, yf - 0.15, g + 1.5), mc=STONE, bevel=0.012,
                           open=('+y', '-z')))
        P.append(A.box('gdoor1', (0.85, 0.04, 1.2), (D1, 2.05, 0.6), mc=('M_Base', 'glass.dark'), open=('+y',)))
        la = (D1 + 1.05, yf - 0.02, g + 1.95)
        P += K.lamp('lamp1', la, 'front')
        lamps.append(la)
        P += K.plaque('n1', (D1 - 0.75, yf - 0.32, g + 1.6), 'front', digits=3)
    # areaway rail + bins in the areaway
    P += A.rail_run('ar1', (D1 + 1.05, 0.3), (x1 - 0.1, 0.3), 0.0, h=1.0, spacing=0.28, lod=lod)
    P += A.rail_run('ar1b', (x0 + 0.1, 0.3), (D1 - 1.05, 0.3), 0.0, h=1.0, spacing=0.28, lod=lod)
    if not lod:
        P += B.bins('bins1', (-1.8, 1.6, 0.0), n=2, colors=('metal.steel', 'foliage.pine'))
    cols1 = (D1, -1.95, 0.9)
    for fi in range(3):
        z = g + fi * ST + (0.45 if fi == 0 else SILL)
        for ci, x in enumerate(cols1):
            if fi == 0 and ci == 0:
                continue
            h = 2.15 if fi == 0 else 1.65
            pane = 0 if (fi == 0 and ci == 2) else None
            P += win(f'w1{fi}{ci}', (x, yf, z), 'front', w=1.05, h=h, pane=pane, key=True)
            if not lod:
                P.append(K.prism(f'w1p{fi}{ci}', [(-0.75, 0), (0.75, 0), (0, 0.3)], 0.2, (x, yf - 0.1, z + h + 0.32),
                                 mc=STONE, axis='Y'))
    for ci, x in enumerate(cols1[1:]):
        P += win(f'w1g{ci}', (x, yf, 0.3), 'front', w=1.0, h=0.75, lintel=None, sill=None, lip=0.06)
    # end wall: windows + chimney breast; back
    for fi in range(3):
        P += win(f'w1s{fi}', (x0, 10.6, g + fi * ST + SILL), 'left', w=0.9, h=1.4, cheap=True)
        for ci, x in enumerate((-4.6, -0.2)):
            P += win(f'w1b{fi}{ci}', (x, yb, g + fi * ST + SILL), 'back', w=1.0, h=1.5, cheap=True)
    P += A.door('bd1', (-2.4, yb, 0.0), 'back', w=0.9, h=2.0, color='door.red', lite=False, lod=lod)
    P += A.flue('f1', x0 + 0.4, 7.5, top1 + 2.4, w=0.7, d=1.2, h=1.2, lod=lod)
    P += A.flue('f1b', x1 - 0.3, 6.0, top1 + 2.4, w=0.6, d=1.4, h=1.0, lod=lod)

    # ================= middle: painted brick, portico =================
    u = U2
    x0, x1, yf, yb, g = u['x0'], u['x1'], u['yf'], u['yb'], u['g']
    top2 = g + 2 * ST + 0.3                             # 6.55
    P += A.walls('w2', A.rect(x0, x1, yf, yb), A.rows(0.0, top2 + 0.75, step=0.9), mc=PAINT, lod=lod)
    P += A.ring_band('w2pl', [(x0, yf), (x1, yf)], 0.0, 0.45, out=0.05, mc=STONE, closed=False, bottom=False, lod=lod)
    P += A.flat_roof('r2', x0, x1, yf, yb, top2, parapet=0.75, wall=PAINT, coping=STONE, deck=ROOF, lod=lod)
    P += A.cornice('c2', x0, x1, yf, top2 - 0.38, proj=0.3, h=0.38, mc=TRIM, frieze=PAINT, brackets=0, lod=lod)
    if not lod:
        for i in range(int((x1 - x0) / 0.3)):
            P.append(A.box(f'dent{i}', (0.12, 0.1, 0.12), (x0 + 0.2 + i * 0.3, yf - 0.05, top2 - 0.46), mc=TRIM,
                           open=('+y',)))
    # portico: two columns, entablature, two steps
    P.append(A.box('pt2', (2.0, 1.1, g), (D2X, yf - 0.55, g / 2), mc=STONE, bevel=bev, open=('-z',)))
    P.append(A.box('pt2s', (2.0, 0.45, g / 2 + 0.01), (D2X, yf - 1.32, g / 4), mc=STONE, bevel=bev, open=('-z',)))
    for k in (-1, 1):
        P.append(K.cyl(f'pc2{k}', 0.13, 2.55, (D2X + k * 0.82, yf - 0.95, g + 1.275), mc=TRIM, segs=8 if not lod else 6))
    P.append(A.box('pe2', (2.1, 1.15, 0.38), (D2X, yf - 0.57, g + 2.74), mc=TRIM, bevel=bev, open=('+y',)))
    P.append(A.box('pe2c', (2.25, 1.25, 0.1), (D2X, yf - 0.6, g + 2.98), mc=STONE, bevel=bev))
    P += A.door('dr2', (D2X, yf, g), 'front', w=0.95, h=2.25, color='door.navy', lod=lod)
    if not lod:
        P.append(A.box('dr2t', (0.95, 0.02, 0.3), (D2X, yf - 0.03, g + 2.45), mc=A.GLASS, open=('+y',)))
    # flat bay window on the ground floor
    bx0, bx1 = 6.2, 9.0
    P.append(A.box('bay2', (bx1 - bx0, 0.55, 0.75), ((bx0 + bx1) / 2, yf - 0.275, 0.375), mc=PAINT, bevel=bev,
                   open=('+y', '-z')))
    P.append(A.box('bay2r', (bx1 - bx0 + 0.2, 0.7, 0.16), ((bx0 + bx1) / 2, yf - 0.33, 2.55), mc=ROOF, bevel=bev,
                   open=('+y',)))
    P.append(A.box('bay2g', (bx1 - bx0 - 0.1, 0.03, 1.7), ((bx0 + bx1) / 2, yf - 0.55, 1.65), mc=A.GLASS, open=('+y',)))
    if not lod:
        for k, x in enumerate((bx0 + 0.04, (bx0 + bx1) / 2 - 0.45, (bx0 + bx1) / 2 + 0.45, bx1 - 0.04)):
            P.append(A.box(f'bay2m{k}', (0.09, 0.06, 1.75), (x, yf - 0.57, 1.65), mc=TRIM, open=('+y', '-z', '+z')))
        P.append(A.box('bay2s', (bx1 - bx0 + 0.1, 0.62, 0.06), ((bx0 + bx1) / 2, yf - 0.3, 0.78), mc=TRIM, open=('+y',)))
    for ci, x in enumerate((D2X, 7.6)):
        P += win(f'w2u{ci}', (x, yf, g + ST + SILL), 'front', w=1.1, h=1.5, lintel=TRIM, sill=TRIM)
    for fi in range(2):
        for ci, x in enumerate((4.2, 8.0)):
            P += win(f'w2b{fi}{ci}', (x, yb, g + fi * ST + SILL), 'back', w=1.0, h=1.4, cheap=True)
    P += A.door('bd2', (6.1, yb, 0.0), 'back', w=0.9, h=2.0, color='door.navy', lite=False, lod=lod)
    P += A.hedge('h2', x0 + 0.1, D2X - 1.2, 0.3, 1.3, h=0.75, lod=lod)

    # ================= east: Queen Anne, front gable, side stoop =================
    u = U3
    x0, x1, yf, yb, g = u['x0'], u['x1'], u['yf'], u['yb'], u['g']
    eave3 = g + 3 * ST - 0.2                            # 9.7
    P += A.walls('w3', A.rect(x0, x1, yf, yb), A.rows(g, eave3, step=1.0, dense=(0.6,)), mc=RED, lod=lod)
    P += A.walls('w3b', A.rect(x0, x1, yf, yb), [0.0, g], mc=STONE, lod=1)
    P += A.ring_band('w3wt', A.rect(x0, x1, yf, yb), g - 0.1, g + 0.06, out=0.08, mc=STONE, lod=lod)
    if not lod:
        P += A.ring_band('w3belt', A.rect(x0, x1, yf, yb), g + 2 * ST - 0.14, g + 2 * ST - 0.04, out=0.05, mc=STONE,
                         bevel=0)
    gr = K.gable_roof('g3', x0, x1, yf, yb, eave3, eave3 + 3.6, axis='Y', eave=0.35, rake=0.45, thick=0.16, mc=ROOF,
                      trim=TRIM, siding=RED, ends=('lo', 'hi'), fill=False, tails=0, brackets=False, vent=False, lod=lod)
    P += gr
    # gable infill (paint A shingles) + attic window
    hw = (x1 - x0) / 2
    xc = (x0 + x1) / 2
    for k, (y, face) in enumerate(((yf, 'front'), (yb, 'back'))):
        tri = [(x0, eave3), (x1, eave3), (xc, eave3 + 3.6 - 0.2)]
        o = K.prism(f'g3f{k}', tri, 0.1, (0, y + (0.05 if k == 0 else -0.05), 0), mc=RED if k else SHINGLE, axis='Y')
        P.append(o)
    P += win('w3a', (xc, yf - 0.05, eave3 + 0.6), 'front', w=1.3, h=1.3, lintel=TRIM)
    P += win('w3ab', (xc, yb + 0.05, eave3 + 0.6), 'back', w=1.0, h=1.0, cheap=True)
    P.append(A.box('g3band', (x1 - x0 + 0.1, 0.2, 0.22), (xc, yf - 0.1, eave3 + 0.05), mc=TRIM, bevel=bev, open=('+y',)))
    # two-storey canted bay on a stone base
    bx, bw, bd = 13.6, 3.0, 0.75
    fw = bw - 2 * bd
    pts = [(bx - bw / 2, yf), (bx - fw / 2, yf - bd), (bx + fw / 2, yf - bd), (bx + bw / 2, yf)]
    P += A.walls('b3base', pts, [0.0, g], mc=STONE, closed=False, lod=lod)
    P += B.oriel('b3a', (bx, yf, g), 'front', w=bw, depth=bd, h=1.9, knee=0.45, mc=TRIM, panel=RED, roof=ROOF,
                 corbel=0.02, cap='flat', panes=panes[1], lod=lod)
    P += B.oriel('b3b', (bx, yf, g + ST), 'front', w=bw, depth=bd, h=1.6, knee=0.55, mc=TRIM, panel=RED, roof=ROOF,
                 corbel=0.2, cap='hip', lod=lod)
    for fi in range(3):
        z = g + fi * ST + SILL
        for ci, x in enumerate((17.0, D3)):
            if fi == 0 and ci == 1:
                continue
            P += win(f'w3{fi}{ci}', (x, yf, z), 'front', w=1.0, h=1.6, lintel=TRIM, key=False)
    for ci, x in enumerate((bx, 17.0)):
        P += win(f'w3g{ci}', (x, yf - (bd if ci == 0 else 0), 0.3), 'front', w=0.9, h=0.6, lintel=None, sill=None)
    # door + side-running stoop
    P += A.door('dr3', (D3, yf, g), 'front', w=1.0, h=2.3, color='door.teal', lod=lod)
    P += A.canopy('can3', D3, yf, g + 2.55, w=1.7, d=0.9, mc=TRIM, top=ROOF, lod=lod)
    land = (D3 - 0.85, D3 + 0.85, 0.5, yf)
    P.append(A.box('s3l', (land[1] - land[0], land[3] - land[2], g), ((land[0] + land[1]) / 2, (land[2] + land[3]) / 2,
                                                                       g / 2), mc=STONE, bevel=bev, open=('-z',)))
    n, tr = 5, 0.3
    rh = g / n
    sy0, sy1 = 0.5, 1.75
    for i in range(1, n):
        zt = g - i * rh
        x_hi = land[0] - (i - 1) * tr
        P.append(A.box(f's3s{i}', (tr + 0.02, sy1 - sy0, zt), (x_hi - tr / 2, (sy0 + sy1) / 2, zt / 2), mc=STONE,
                       open=('-z',)))
    toe = land[0] - (n - 1) * tr
    # cheek wall on the street side with a sloped iron rail
    prof = [(toe, 0.0), (land[1], 0.0), (land[1], g + 0.3), (land[0], g + 0.3), (toe, 0.3)]
    P.append(K.prism('s3ch', prof, 0.2, (0, 0.4, 0), mc=STONE, axis='Y', bevel=bev))
    if not lod:
        a, b = (toe + 0.1, 0.3 + 0.85), (land[0], g + 0.3 + 0.85)
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        P.append(A.box('s3hr', (L, 0.05, 0.05), ((a[0] + b[0]) / 2, 0.4, (a[1] + b[1]) / 2), mc=IRON, rot=(0, -ang, 0)))
        P.append(A.box('s3lr', (land[1] - land[0], 0.05, 0.05), ((land[0] + land[1]) / 2, 0.4, g + 1.15), mc=IRON))
        for k, x in enumerate((toe + 0.1, land[0], land[1] - 0.05)):
            zb = 0.3 if k == 0 else g + 0.3
            P.append(A.box(f's3p{k}', (0.05, 0.05, 0.85), (x, 0.4, zb + 0.425), mc=IRON))
        la = (D3 - 0.8, yf - 0.02, g + 1.95)
        P += K.lamp('lamp3', la, 'front')
        P += K.plaque('n3', (D3 + 0.85, yf - 0.02, g + 1.6), 'front', digits=3)
        P += K.planter('pot3', (D3 + 0.55, 0.9, g), flowers='flower.purple', rng=rng)
    P += A.hedge('h3', x0 + 0.1, bx - bw / 2 - 0.2, 0.3, yf - 0.1, h=0.7, lod=lod)
    # end wall + back
    for fi in range(3):
        P += win(f'w3s{fi}', (x1, 6.5, g + fi * ST + SILL), 'right', w=0.9, h=1.4, cheap=True)
        P += win(f'w3s2{fi}', (x1, 11.0, g + fi * ST + SILL), 'right', w=0.9, h=1.4, cheap=True)
        for ci, x in enumerate((12.5, 15.5, 18.5)):
            P += win(f'w3b{fi}{ci}', (x, yb, g + fi * ST + SILL), 'back', w=1.0, h=1.5, cheap=True)
    P += A.door('bd3', (17.0, yb, 0.0), 'back', w=0.9, h=2.0, color='door.teal', lite=False, lod=lod)
    P += A.flue('f3', x0 + 0.35, 9.0, eave3, w=0.7, d=1.1, h=3.4, lod=lod)
    if not lod:
        P += B.bins('bins3', (19.5, yb + 0.7, 0.0), n=2)
        for k, x in enumerate((-6.3, 9.6, 20.7)):
            P += B.downpipe(f'dp{k}', x, 13.6 if k == 2 else (13.0 if k == 0 else 12.0), 0.0, 6.5, 'back')

    # ================= variants =================
    if not lod:
        V['var_scaffold'] = B.scaffold('scaf', -3.6, 2.2, U1['yf'], U1['g'] + 3 * ST - 0.6, depth=0.95, lift=2.6)
        v = []
        for i, (x, y, z, fl) in enumerate(((D2X, U2['yf'], U2['g'] + ST + SILL - 0.08, 'flower.red'),
                                           (7.6, U2['yf'], U2['g'] + ST + SILL - 0.08, 'flower.yellow'),
                                           (17.0, U3['yf'], U3['g'] + ST + SILL - 0.08, 'flower.pink'),
                                           (-1.95, U1['yf'], U1['g'] + ST + SILL - 0.08, 'flower.white'))):
            v += A.window_box(f'wbx{i}', (x, y - 0.1, z), 'front', w=1.15, flowers=fl)
        V['var_window_boxes'] = v
        v = A.ac_unit('ac0', (0.9, U1['yf'], U1['g'] + 2 * ST + SILL + 0.02), 'front')
        v += A.ac_unit('ac1', (17.0, U3['yf'], U3['g'] + 2 * ST + SILL + 0.02), 'front')
        v += A.ac_unit('ac2', (4.2, U2['yb'], U2['g'] + ST + SILL + 0.02), 'back')
        V['var_ac'] = v
        v = B.sat_dish('dish0', (9.6, U2['yf'] + 1.0, top2 + 0.87), face=190)
        v += B.antenna('aer', (xc + 1.0, 10.5, eave3 + 2.6), h=1.4)
        V['var_satdish'] = v
        # roof deck on the middle house
        v = [A.box('rd', (4.6, 4.2, 0.12), (6.6, 7.0, top2 + 0.06), mc=('M_Base', 'wood.deck'))]
        v += A.rail_run('rdr', (4.3, 4.9), (8.9, 4.9), top2 + 0.12, h=0.9, spacing=0.45, mc=IRON)
        v += B.parasol('rdp', (7.4, 7.2, top2 + 0.12), colors=('cloth.yellow', 'cloth.white'), r=1.0, h=2.1)
        for k, x in enumerate((5.4, 6.4)):
            v.append(A.box(f'rdc{k}', (0.55, 0.9, 0.12), (x, 7.6, top2 + 0.4), mc=('M_Base', 'cloth.teal'), rot=(12, 0, 0)))
            v.append(A.box(f'rdcl{k}', (0.5, 0.8, 0.3), (x, 7.6, top2 + 0.27), mc=IRON, open=('+z', '-z')))
        o = mesh.sphere('rdplant', 0.4, (8.4, 8.6, top2 + 0.5), mat='M_Base', color='foliage.lime', segs=7, rings=4)
        v.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        v.append(K.cyl('rdpot', 0.3, 0.4, (8.4, 8.6, top2 + 0.32), mc=A.TERRA, segs=8))
        V['var_roof_deck'] = v
    return P, panes, V, lamps


def build(ctx):
    P0, panes, V, lamps = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes[0] + panes[1], list(V.values()))
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    p1 = A.pane_node(panes[0], 'window_pane')
    p2 = A.pane_node(panes[1], 'window_pane_2')
    P1, panes1, _, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(p1) + mesh.tri_count(p2)} '
          f'lod1={mesh.tri_count(lod1)} ' + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    toe3 = D3 - 0.85 - 4 * 0.3
    gb.anchor('porch', (D1, 0.5, U1['g'] / 7))
    gb.anchor('door', (D1, U1['yf'], U1['g']))
    gb.anchor('window', (0.9, 1.6, 0.0))
    gb.anchor('mailbox', (-1.2, -1.4, 0.0))
    gb.anchor('porch_2', (toe3 + 0.15, 0.55, U3['g'] / 5))
    gb.anchor('door_2', (D3, U3['yf'], U3['g']))
    gb.anchor('window_2', (13.6, 1.5, 0.0))
    gb.anchor('mailbox_2', (15.5, -1.4, 0.0))
    la = lamps[0]
    gb.anchor('porchlight', (la[0], la[1] - K.LIP - 0.14, la[2]))
    gb.anchor('karen', (D1 + 0.35, 2.2, U1['g']))
