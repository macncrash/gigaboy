"""shop_mixeduse_a — three-storey brick commercial block, two shops below
and flats above (two lots).

27.5 m wide, 12.7 m deep, dark red brick with pale stone dressings and a
deep bracketed cornice over a parapet. Two different shopfronts:
- left, a bakery: painted timber front (paint B) with a recessed centre
  door, stall risers, transom lights, a navy-and-white awning and a
  "BAKERY" fascia;
- right, a hardware store: an aluminium front with a red fascia ("TOOLS"),
  the door at its right end, a shutter housing, goods out on the pavement
  (a ladder, sacks on a pallet, a broom rack).
Between them the flats' own entrance (stone surround, fanlight, intercom).
Above each shop a two-storey canted bay; flat windows with stone lintels
elsewhere. Roof: stair bulkhead, AC unit, skylight, end chimneys. Back:
two yard doors, bins, downpipes. The end walls carry chimney breasts.

Variants: var_fire_escape (front, over the flats entrance), var_awning_b
(awning over the hardware store), var_sign_blade (bakery blade sign),
var_ac (window AC units), var_scaffold (scaffold on the back wall).

Building frame: origin at the centre of the first 15 m slot (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -6.5, 21.0
YF, YB = 0.8, 13.5
SF_H = 3.55
FL = (4.4, 7.4)
ROOF_Z = 10.4
PARA = 11.25
SILL = 0.8
S1 = (X0 + 0.35, 5.55)          # bakery front
S2 = (9.0, X1 - 0.35)           # hardware front
D1, D2 = -0.4, 18.8             # shop doors (delivery)
ENT = 7.27                      # flats entrance
BAYS = (-0.4, 13.9)
FLAT_X = (-4.6, 3.8, 7.27, 10.7, 17.6)

BRICK = ('M_Brick', 'masonry.chimney')
STONE = ('M_Base', 'concrete.sidewalk')
TRIM = ('M_Trim', 'trim.cream')
CORN = ('M_Siding', 'siding.cream')
ROOF = ('M_Roof', 'roof.charcoal')
ALU = ('M_Base', 'metal.aluminium')
RED = ('M_Base', 'door.red')
WHITE = ('M_Base', 'trim.white')


def building(lod, rng=None):
    P, panes, V = [], [[], []], {}
    bev = 0 if lod else 0.02
    rect = A.rect(X0, X1, YF, YB)
    P += A.walls('brick', rect, A.rows(0.0, PARA, step=0.95), mc=BRICK, lod=lod)
    P += A.ring_band('plinth', rect, 0.0, 0.35, out=0.05, mc=A.STONE, bottom=False, lod=lod)
    P += A.ring_band('belt', rect, FL[0] - 0.25, FL[0] + 0.02, out=0.09, mc=STONE, lod=lod)
    if not lod:
        P += A.ring_band('sillc', rect, FL[1] + SILL - 0.1, FL[1] + SILL - 0.02, out=0.05, mc=STONE, bevel=0)
    P += A.flat_roof('roof', X0, X1, YF, YB, ROOF_Z, parapet=PARA - ROOF_Z, wall=BRICK, coping=STONE, deck=ROOF, lod=lod)
    P += A.cornice('corn', X0, X1, YF, ROOF_Z - 0.6, proj=0.6, h=0.6, mc=CORN, frieze=BRICK, brackets=1.75, lod=lod)
    for i, x in enumerate((X0, X1)):
        P.append(A.box(f'cret{i}', (0.6, 1.4, 0.6), (x + (-0.3 if i == 0 else 0.3), YF + 0.7, ROOF_Z - 0.3), mc=CORN,
                       bevel=bev))
    # ---- shop 1: bakery, painted timber, recessed centre door, awning
    sf, _ = B.shopfront('sf1', S1[0], S1[1], YF, z0=0.0, h=SF_H, door=D1, door_w=1.0, recess=0.8, riser=0.55,
                        transom=0.5, frame=TRIM, mullions=2, panes=panes[0], pane_range=(-6.0, -1.5), lod=lod,
                        door_color='door.navy')
    P += sf
    P += B.fascia('fas1', S1[0] - 0.1, S1[1] + 0.1, YF, SF_H + 0.05, h=0.72, mc=TRIM, cap=CORN, text='BAKERY',
                  text_mc=('M_Base', 'door.navy'), lod=lod)
    P += B.awning('awn1', S1[0] + 0.2, S1[1] - 0.2, YF - 0.1, SF_H, proj=1.35, drop=0.75,
                  colors=('door.navy', 'cloth.white'), stripe=0.6, lod=lod)
    P.append(A.box('step1', (1.6, 0.55, 0.12), (D1, YF - 0.2, 0.06), mc=STONE, bevel=bev, open=('-z',)))
    if not lod:
        # cakes on a stand in the left window, bread baskets in the right
        P.append(A.box('cake0', (0.5, 0.04, 0.16), (-3.6, YF - 0.06, 1.25), mc=('M_Base', 'flower.pink'), open=('+y',)))
        P.append(A.box('cake1', (0.36, 0.04, 0.14), (-3.6, YF - 0.06, 1.4), mc=WHITE, open=('+y',)))
        P.append(A.box('cake2', (0.4, 0.04, 0.16), (-5.0, YF - 0.06, 1.25), mc=('M_Base', 'hazard.yellow'), open=('+y',)))
        P.append(A.box('bread', (1.6, 0.04, 0.22), (2.9, YF - 0.06, 1.2), mc=('M_Base', 'wood.natural'), open=('+y',)))
        P += K.lamp('lamp1', (D1 - 1.15, YF - 0.05, 2.7), 'front')
    # ---- shop 2: hardware, aluminium, red fascia, shutter housing, goods out
    sf, _ = B.shopfront('sf2', S2[0], S2[1], YF, z0=0.0, h=SF_H, door=D2, door_w=1.1, recess=0, riser=0.4,
                        transom=0.45, frame=ALU, riser_mc=('M_Base', 'metal.steel'), mullions=3, panes=panes[1],
                        pane_range=(10.0, 16.0), lod=lod, door_color='hazard.yellow')
    P += sf
    P.append(A.box('fas2', (S2[1] - S2[0] + 0.2, 0.28, 0.8), ((S2[0] + S2[1]) / 2, YF - 0.14, SF_H + 0.45), mc=RED,
                   bevel=bev, open=('+y',)))
    P += B.letters('fas2t', 'TOOLS', ((S2[0] + S2[1]) / 2 - 1.5, YF - 0.28, SF_H + 0.45), 'front', h=0.5,
                   mc=WHITE, lod=lod)
    P.append(A.box('step2', (1.8, 0.55, 0.12), (D2, YF - 0.2, 0.06), mc=STONE, bevel=bev, open=('-z',)))
    if not lod:
        # wrench + hammer silhouettes on the fascia
        P.append(A.box('ico0', (0.14, 0.04, 0.55), (S2[1] - 1.6, YF - 0.3, SF_H + 0.45), mc=WHITE, rot=(0, 35, 0)))
        P.append(A.box('ico1', (0.4, 0.04, 0.16), (S2[1] - 1.45, YF - 0.3, SF_H + 0.62), mc=WHITE, rot=(0, 35, 0)))
        P.append(A.box('ico2', (0.12, 0.04, 0.55), (S2[1] - 0.9, YF - 0.3, SF_H + 0.45), mc=WHITE, rot=(0, -30, 0)))
        P.append(A.box('ico3', (0.42, 0.04, 0.14), (S2[1] - 1.05, YF - 0.3, SF_H + 0.68), mc=WHITE, rot=(0, -30, 0)))
        P += B.poster('sale', (11.0, YF - 0.04, 2.3), 'front', 0.9, 0.5, ('M_Base', 'hazard.yellow'))
        P += B.poster('sale2', (15.2, YF - 0.04, 1.4), 'front', 0.5, 0.7, WHITE)
        # goods on the pavement: ladder, pallet of sacks, broom rack
        lx = 9.8
        for k in (-1, 1):
            P.append(A.box(f'lad{k}', (0.05, 0.06, 2.3), (lx + k * 0.22, YF - 0.45, 1.1), mc=A.WOOD, rot=(-12, 0, 0)))
        for r in range(6):
            P.append(A.box(f'rung{r}', (0.44, 0.04, 0.04), (lx, YF - 0.62 + r * 0.045, 0.3 + r * 0.36), mc=A.WOOD))
        P.append(A.box('pal', (1.0, 0.8, 0.14), (16.3, YF - 0.6, 0.07), mc=A.WOOD))
        for r, (dx, dz) in enumerate(((-0.25, 0.24), (0.25, 0.24), (0.0, 0.46))):
            P.append(A.box(f'sack{r}', (0.48, 0.7, 0.22), (16.3 + dx, YF - 0.6, dz), mc=('M_Base', 'cloth.khaki'),
                           ))
        P.append(A.box('rack', (0.9, 0.35, 0.08), (12.7, YF - 0.3, 0.85), mc=ALU))
        for r in range(5):
            P.append(A.box(f'brm{r}', (0.04, 0.04, 1.3), (12.35 + r * 0.18, YF - 0.3, 0.75), mc=A.WOOD))
            P.append(A.box(f'brh{r}', (0.12, 0.1, 0.22), (12.35 + r * 0.18, YF - 0.3, 0.1),
                           mc=('M_Base', ('hazard.yellow', 'cloth.red', 'cloth.teal')[r % 3])))
    # ---- flats entrance between the shops
    P.append(A.box('entp', (3.1, 0.12, SF_H + 1.2), (ENT, YF - 0.06, (SF_H + 1.2) / 2), mc=STONE, bevel=bev,
                   open=('+y', '-z')))
    P += A.door('edoor', (ENT, YF - 0.12, 0.3), 'front', w=1.1, h=2.4, color='foliage.pine', lod=lod)
    P.append(A.box('estep', (1.9, 0.6, 0.3), (ENT, YF - 0.42, 0.15), mc=STONE, bevel=bev, open=('-z',)))
    if not lod:
        P.append(K.prism('efan', [(-0.6, 0), (0.6, 0), (0.42, 0.42), (0, 0.6), (-0.42, 0.42)], 0.05,
                         (ENT, YF - 0.14, 2.78), mc=A.GLASS, axis='Y'))
        P.append(K.prism('efanf', [(-0.75, 0), (0.75, 0), (0.53, 0.53), (0, 0.75), (-0.53, 0.53)], 0.1,
                         (ENT, YF - 0.1, 2.72), mc=TRIM, axis='Y'))
        P += A.intercom('icom', (ENT + 0.85, YF - 0.12, 1.4), 'front')
        P += K.plaque('enum', (ENT, YF - 0.12, 3.9), 'front', digits=3)
    # ---- upper floors: two-storey canted bays over the shops, flat windows elsewhere
    for bi, bx in enumerate(BAYS):
        P += B.oriel(f'bay{bi}a', (bx, YF, FL[0] + 0.15), 'front', w=3.0, depth=0.7, h=1.6, knee=0.5, mc=TRIM,
                     panel=BRICK, roof=ROOF, corbel=0.5, cap='flat', lod=lod)
        P += B.oriel(f'bay{bi}b', (bx, YF, FL[1] + 0.15), 'front', w=3.0, depth=0.7, h=1.6, knee=0.5, mc=TRIM,
                     panel=BRICK, roof=ROOF, corbel=0.6, cap='hip', lod=lod)

    def win(name, at, face, w=1.0, h=1.6, key=True, cheap=False):
        if lod:
            return A.glass_lod(name + '_g', at, face, w, h)
        return A.apt_window(name, at, face, w, h, mc=TRIM, sill=STONE, lintel=STONE, key=key, cheap=cheap)
    for fi, fz in enumerate(FL):
        for i, x in enumerate(FLAT_X):
            P += win(f'uf{fi}{i}', (x, YF, fz + SILL), 'front', w=1.0 if x != ENT else 0.8)
    # ---- end walls: chimney breasts + a window per floor at the back
    for si, (x, face) in enumerate(((X0, 'left'), (X1, 'right'))):
        sx = x + (-0.3 if si == 0 else 0.3)
        P.append(A.box(f'cbr{si}', (0.6, 1.6, PARA + 1.4), (sx, 7.0, (PARA + 1.4) / 2), mc=BRICK, bevel=bev,
                       open=('-z',)))
        if not lod:
            P.append(A.box(f'ccr{si}', (0.74, 1.74, 0.12), (sx, 7.0, PARA + 1.46), mc=STONE))
            for k in (-1, 1):
                P.append(K.cyl(f'cpot{si}{k}', 0.1, 0.32, (sx, 7.0 + k * 0.4, PARA + 1.68), mc=A.TERRA, segs=6))
        for fi, fz in enumerate(FL):
            P += win(f'sw{si}{fi}', (x, 11.0, fz + SILL), face, w=0.9, h=1.4, key=False, cheap=True)
    # ---- back
    for fi, fz in enumerate(FL):
        for i, x in enumerate((-3.8, 1.5, 5.2, 9.4, 13.6, 18.2)):
            P += win(f'bw{fi}{i}', (x, YB, fz + SILL), 'back', w=1.0, h=1.4, key=False, cheap=True)
    for i, x in enumerate((-1.2, 16.0)):
        P += A.door(f'bdoor{i}', (x, YB, 0.0), 'back', w=1.0, h=2.15, color='metal.steel', lite=False, lod=lod)
        P += K.stoop(f'bst{i}', (x, YB, 0.0), 'back', w=1.4, d=0.9, h=0.15, rail=False, lod=lod)
    P += win('bwg0', (3.2, YB, 1.0), 'back', w=1.6, h=1.3, key=False, cheap=True)
    P += win('bwg1', (11.5, YB, 1.0), 'back', w=1.6, h=1.3, key=False, cheap=True)
    if not lod:
        P += B.bins('bins0', (-4.5, YB + 0.7, 0.0), n=2)
        P += B.bins('bins1', (19.0, YB + 0.7, 0.0), n=2, colors=('metal.steel', 'foliage.pine'))
        for k, x in enumerate((X0 + 0.3, 7.3, X1 - 0.3)):
            P += B.downpipe(f'dp{k}', x, YB, 0.0, ROOF_Z + 0.3, 'back')
    # ---- roof
    P += A.bulkhead('bulk', ENT - 1.3, ENT + 1.3, 6.5, 9.0, ROOF_Z, h=2.3, mc=BRICK, cap=STONE, door_face='back',
                    lod=lod)
    P += B.hvac('ac', (1.5, 9.5, ROOF_Z), w=1.6, d=1.1, h=0.95, lod=lod)
    P += B.roof_hatch('hatch', (15.5, 10.5, ROOF_Z), lod=lod)
    if not lod:
        P.append(A.box('sky', (2.4, 1.6, 0.3), (12.0, 6.2, ROOF_Z + 0.15), mc=STONE, bevel=0.015, open=('-z',)))
        P.append(K.prism('skyg', [(-1.1, 0), (1.1, 0), (0, 0.5)], 1.45, (12.0, 6.2, ROOF_Z + 0.3), mc=A.GLASS, axis='Y'))
        for i, (x, y) in enumerate(((-3.5, 4.0), (4.0, 11.5), (19.0, 4.5))):
            P += A.vent(f'vent{i}', (x, y, ROOF_Z))
        for i, y in enumerate((4.0, 8.0, 11.5)):
            P.append(A.box(f'seam{i}', (X1 - X0 - 0.8, 0.06, 0.03), ((X0 + X1) / 2, y, ROOF_Z + 0.015), mc=A.STONE))

    # ---- variants
    if not lod:
        V['var_fire_escape'] = A.fire_escape('fe', ENT - 2.0, ENT + 2.0, YF, [FL[0] + 0.1, FL[1] + 0.1], depth=1.05)
        V['var_awning_b'] = B.awning('awn2', S2[0] + 0.3, S2[1] - 0.3, YF - 0.1, SF_H - 0.02, proj=1.3, drop=0.7,
                                     colors=('cloth.red', 'cloth.white'), stripe=0.6)
        V['var_sign_blade'] = B.blade_sign('blade', (S1[0] + 0.1, YF - 0.05, FL[0] + 0.25), 'front', w=0.8, h=0.8,
                                           panel=('M_Base', 'door.navy'), icon='disc',
                                           icon_mc=('M_Base', 'hazard.yellow'))
        v = []
        for i, (x, fi) in enumerate(((FLAT_X[0], 1), (FLAT_X[3], 0), (FLAT_X[4], 1))):
            v += A.ac_unit(f'ac{i}', (x, YF, FL[fi] + SILL + 0.02), 'front')
        V['var_ac'] = v
        V['var_scaffold'] = B.xform(B.scaffold('scaf', 0.0, 10.0, 0.0, FL[1] + 1.8, depth=1.0, lift=2.2),
                                    (X1 - 1.0, YB, 0), 'back')
    return P, panes, V


def build(ctx):
    P0, panes, V = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes[0] + panes[1], list(V.values()))
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    p1 = A.pane_node(panes[0], 'window_pane')
    p2 = A.pane_node(panes[1], 'window_pane_2')
    P1, panes1, _ = building(1)
    K.bake_ao(P1 + panes1[0] + panes1[1], strength=0.5)
    lod1 = mesh.join(P1 + panes1[0] + panes1[1], 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} panes={mesh.tri_count(p1) + mesh.tri_count(p2)} '
          f'lod1={mesh.tri_count(lod1)} ' + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    for sfx, dx, wx, mx in (('', D1, -3.6, 3.0), ('_2', D2, 12.6, 15.0)):
        gb.anchor('porch' + sfx, (dx, 0.4, 0.12))
        gb.anchor('door' + sfx, (dx, YF + (0.8 if sfx == '' else 0.0), 0.0))
        gb.anchor('window' + sfx, (wx, 0.5, 0.0))
        gb.anchor('mailbox' + sfx, (mx, -1.4, 0.0))
    gb.anchor('porchlight', (D1 - 1.15, YF - 0.25, 2.7))
    gb.anchor('karen', (D1 + 0.6, 0.45, 0.12))
