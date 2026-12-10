"""bldg_garage_a — neighbourhood auto-repair garage (one lot).

A two-bay workshop of painted block (paint A) set back behind a concrete
forecourt with oil stains, a drain and a stack of tyres, and a flat-roofed
office that steps forward to the street on the west (the delivery door,
on a step at the lot line, beside a glazed office front with an OPEN sign
and a vending machine). Two roll-up doors under a "REPAIR" fascia: the
left one is the separate node `door_roll` (pivot at the head of the
opening: scale it toward the pivot or lift it to open; the bay behind is
a dark interior), the right one is fixed half-open. A raised parapet
carries "AUTO" in big block letters. Sides and back are finished
(windows, a side door, a dumpster, a scrap engine, downpipes); the roof
has a vent stack, an extractor and a hatch.

Variants: var_car_blocks (an old car on blocks on the forecourt, a wheel
off), var_sign_pole (tall pole sign at the corner), var_tyres_b (tyre
rack and more stacks), var_drums (oil drums and a jack), var_ac.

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

OX0, OX1, OYF, OYB = -6.4, -1.4, 1.0, 9.0      # office
OH, OPARA = 3.6, 4.15
BX0, BX1, BYF, BYB = -1.4, 6.6, 6.0, 15.0      # workshop
BH, BPARA = 5.4, 6.0
DA, DB, DW, DH = 0.85, 4.6, 3.3, 3.6           # roll-up doors (centres, width, height)
ODX = -5.6                                     # office door (delivery)
G = 0.15

WALL = ('M_Siding', 'siding.butter')
TRIM = ('M_Trim', 'trim.navy')
ROOF = ('M_Roof', 'roof.charcoal')
CONC = ('M_Base', 'concrete.driveway')
STONE = ('M_Base', 'concrete.sidewalk')
ALU = A.ALU
STEEL = A.STEEL
INK = A.INK
RED = ('M_Base', 'hazard.red')
WHITE = ('M_Base', 'trim.white')


def _keep(parts):
    """Drop the shutter housing/guides (the garage has its own)."""
    import bpy
    out = []
    for o in parts:
        if '_hous' in o.name or '_guide' in o.name:
            bpy.data.objects.remove(o, do_unlink=True)
        else:
            out.append(o)
    return out


def building(lod, rng=None):
    P, panes, V = [], [], {}
    bev = 0 if lod else 0.02
    # ---------------- workshop: walls on three sides, front built round the doors
    P += A.walls('bw', [(BX1, BYF), (BX1, BYB), (BX0, BYB), (BX0, OYB)], A.rows(0.0, BPARA, step=0.9), mc=WALL,
                 closed=False, lod=lod)
    P += A.walls('bw2', [(BX0, OYB), (BX0, BYF)], [OPARA - 0.05, BPARA], mc=WALL, closed=False, lod=lod)
    P += A.flat_roof('broof', BX0, BX1, BYF, BYB, BH, parapet=BPARA - BH, wall=WALL, coping=TRIM, deck=ROOF, lod=lod)
    for k, (a, b) in enumerate(((BX0, DA - DW / 2), (DA + DW / 2, DB - DW / 2), (DB + DW / 2, BX1))):
        P.append(A.box(f'pier{k}', (b - a, 0.3, DH), ((a + b) / 2, BYF + 0.15, DH / 2), mc=WALL, bevel=bev, open=('-z',)))
    P.append(A.box('header', (BX1 - BX0, 0.3, BPARA - DH), ((BX0 + BX1) / 2, BYF + 0.15, (BPARA + DH) / 2), mc=WALL,
                   bevel=bev))
    P.append(A.box('interior', (BX1 - BX0 - 0.4, 3.0, DH), ((BX0 + BX1) / 2, BYF + 1.8, DH / 2), mc=INK, open=('-y', '-z')))
    P.append(A.box('ifloor', (BX1 - BX0 - 0.4, 3.0, 0.02), ((BX0 + BX1) / 2, BYF + 1.8, 0.01), mc=('M_Base', 'asphalt.base')))
    # raised parapet panel with "AUTO", fascia with "REPAIR"
    px = (BX0 + BX1) / 2
    P.append(A.box('ppan', (5.2, 0.3, 1.35), (px, BYF + 0.15, BPARA + 0.6), mc=WALL, bevel=bev, open=('-z',)))
    P.append(A.box('ppcap', (5.4, 0.42, 0.12), (px, BYF + 0.15, BPARA + 1.33), mc=TRIM, bevel=bev))
    P += B.letters('auto', 'AUTO', (px, BYF - 0.02, BPARA + 0.62), 'front', h=0.95, depth=0.08, mc=RED, lod=lod)
    P.append(A.box('fas', (BX1 - BX0 + 0.1, 0.22, 0.85), (px, BYF - 0.1, DH + 0.75), mc=TRIM, bevel=bev, open=('+y',)))
    P += B.letters('rep', 'REPAIR', (px, BYF - 0.22, DH + 0.75), 'front', h=0.48, mc=('M_Base', 'hazard.yellow'), lod=lod)
    # roll-up door housings; the right door fixed half open
    for k, x in enumerate((DA, DB)):
        P.append(A.box(f'hous{k}', (DW + 0.2, 0.36, 0.34), (x, BYF - 0.18, DH + 0.17 - 0.34), mc=ALU, bevel=bev,
                       open=('+y',)))
        for s in (-1, 1):
            P.append(A.box(f'guide{k}{s}', (0.08, 0.12, DH), (x + s * (DW / 2 + 0.02), BYF - 0.06, DH / 2), mc=STEEL,
                           open=('+y', '-z')))
    sh = B.roll_shutter('doorB', DB - DW / 2 + 0.02, DB + DW / 2 - 0.02, BYF - 0.04, 1.65, DH - 0.34, mc=ALU, lod=lod)
    P += _keep(sh)
    door = _keep(B.roll_shutter('doorA', DA - DW / 2 + 0.02, DA + DW / 2 - 0.02, BYF - 0.04, 0.0, DH - 0.34, mc=ALU,
                                lod=lod))
    if not lod:
        door.append(A.box('doorA_win', (DW - 0.6, 0.03, 0.35), (DA, BYF - 0.13, 2.1), mc=A.GLASS))
        door.append(A.box('doorA_hdl', (0.3, 0.06, 0.06), (DA, BYF - 0.14, 0.35), mc=STEEL))
    # ---------------- forecourt
    P.append(A.box('court', (BX1 - BX0 + 0.3, BYF - 0.05, 0.04), ((BX0 + BX1) / 2 + 0.15, (BYF + 0.05) / 2, 0.02), mc=CONC,
                   open=('-z',)))
    if not lod:
        for k, (x, y, r) in enumerate(((1.0, 4.4, 0.5), (4.4, 3.4, 0.38), (0.2, 2.0, 0.28))):
            P.append(K.cyl(f'oil{k}', r, 0.01, (x, y, 0.045), mc=('M_Base', 'asphalt.patch'), segs=8))
        P.append(A.box('drain', (0.5, 2.5, 0.01), (2.7, 3.2, 0.045), mc=STEEL))
        P += B.tyre_stack('tyres', (6.05, 5.1, 0.04), n=5)
        P += B.tyre_stack('tyres2', (6.15, 4.3, 0.04), n=3)
        # air / water post
        P.append(A.box('air', (0.35, 0.3, 1.3), (-0.95, 4.6, 0.69), mc=RED, bevel=0.02))
        P.append(A.box('airh', (0.25, 0.04, 0.25), (-0.95, 4.44, 1.1), mc=WHITE))
        P.append(K.cyl('airc', 0.18, 0.06, (-0.73, 4.6, 0.9), mc=B.RUBBER, segs=8, rot=(0, 90, 0)))
    # ---------------- office
    orect = A.rect(OX0, OX1, OYF, OYB)
    P += A.walls('ow', [(OX1, OYF), (OX1, OYB), (OX0, OYB), (OX0, OYF)], A.rows(0.0, OPARA, step=0.9), mc=WALL,
                 closed=False, lod=lod)
    P += A.flat_roof('oroof', OX0, OX1, OYF, OYB, OH, parapet=OPARA - OH, wall=WALL, coping=TRIM, deck=ROOF, lod=lod)
    P.append(A.box('ofront', (OX1 - OX0, 0.25, OPARA - 3.0), ((OX0 + OX1) / 2, OYF + 0.1, (OPARA + 3.0) / 2), mc=WALL,
                   bevel=bev))
    sf, _ = B.shopfront('osf', OX0 + 0.25, OX1 - 0.2, OYF, z0=G, h=3.0 - G, door=ODX, door_w=0.95, recess=0, riser=0.5,
                        transom=0.4, frame=TRIM, riser_mc=WALL, mullions=2, panes=panes, pane_range=(-4.0, -1.5), lod=lod,
                        door_color='hazard.yellow')
    P += sf
    P.append(A.box('ostep', (1.5, OYF - 0.3, G), (ODX, (OYF + 0.3) / 2, G / 2), mc=STONE, bevel=bev, open=('-z',)))
    P.append(A.box('ocan', (OX1 - OX0 + 0.3, 1.1, 0.25), ((OX0 + OX1) / 2, OYF - 0.55, 3.12), mc=TRIM, bevel=bev,
                   open=('+y',)))
    if not lod:
        P += B.neon('open', (-2.6, OYF - 0.05, 2.3), 'front', 'OPEN', h=0.2)
        P += B.poster('p0', (-3.7, OYF - 0.04, 1.9), 'front', 0.5, 0.65, ('M_Base', 'hazard.yellow'))
        P += B.poster('p1', (-2.3, OYF - 0.04, 1.35), 'front', 0.6, 0.4, WHITE)
        P += K.lamp('olamp', (ODX - 0.6, OYF - 0.02, 2.5), 'front', mc=STEEL)
        # vending machine against the office side
        P.append(A.box('vend', (0.8, 0.75, 1.85), (OX1 + 0.4, 2.3, 0.925), mc=RED, bevel=0.03))
        P.append(A.box('vendg', (0.03, 0.45, 1.1), (OX1 + 0.815, 2.2, 1.15), mc=A.GLASS))
        P.append(A.box('vendp', (0.03, 0.2, 0.5), (OX1 + 0.815, 2.55, 1.2), mc=ALU))
        P += A.mailslots('oms', (ODX + 0.75, OYF, 1.0), 'front', n=1)
    for k, y in enumerate((4.0, 7.0)):
        P += A.apt_window(f'osw{k}', (OX0, y, 1.0), 'left', 1.2, 1.2, mc=TRIM, sill=STONE, lintel=None, meeting=0,
                          cheap=True, lod=lod)
    # ---------------- sides, back, roof
    for k, y in enumerate((8.5, 11.5, 14.0)):
        P += A.apt_window(f'bsw{k}', (BX1, y, 3.4), 'right', 1.6, 0.7, mc=TRIM, sill=STONE, lintel=None, meeting=0,
                          cheap=True, lod=lod)
        P += A.apt_window(f'bsl{k}', (BX0, y + 1.0, 3.4), 'left', 1.4, 0.7, mc=TRIM, sill=STONE, lintel=None, meeting=0,
                          cheap=True, lod=lod) if k else []
    P += A.door('sdoor', (BX1, 13.0, 0.0), 'right', w=0.95, h=2.1, color='metal.steel', lite=False, lod=lod)
    P += A.door('bdoor', (2.6, BYB, 0.0), 'back', w=1.0, h=2.1, color='metal.steel', lite=False, lod=lod)
    for k, x in enumerate((0.0, 5.0)):
        P += A.apt_window(f'bbw{k}', (x, BYB, 3.3), 'back', 1.6, 0.8, mc=TRIM, sill=STONE, lintel=None, meeting=0,
                          cheap=True, lod=lod)
    if not lod:
        # dumpster, scrap engine block, downpipes, meter
        P.append(A.box('dump', (1.9, 1.2, 1.2), (-0.2, BYB + 0.9, 0.62), mc=('M_Base', 'foliage.pine'), bevel=0.04))
        P.append(K.prism('dumpl', [(-0.6, 0), (0.6, 0), (0.6, 0.08), (-0.6, 0.2)], 1.95, (-0.2, BYB + 0.9, 1.22),
                         mc=('M_Base', 'foliage.pine'), axis='X'))
        P.append(A.box('eng', (0.8, 0.6, 0.55), (4.6, BYB + 0.8, 0.3), mc=STEEL, bevel=0.03))
        P.append(A.box('engh', (0.5, 0.45, 0.25), (4.6, BYB + 0.8, 0.68), mc=('M_Base', 'hazard.red')))
        P.append(A.box('pal', (1.1, 0.9, 0.14), (5.6, BYB + 1.0, 0.07), mc=A.WOOD))
        for k, x in enumerate((BX0 + 0.25, BX1 - 0.25)):
            P += B.downpipe(f'dp{k}', x, BYB, 0.0, BH + 0.2, 'back')
        P += B.meter_box('meter', (BX1, 9.5, 1.3), 'right')
        # roof: vent stack, extractor, hatch
        P.append(K.cyl('stack', 0.2, 1.6, (4.8, 12.5, BH + 0.8), mc=ALU, segs=8))
        P.append(K.cyl('stackc', 0.34, 0.2, (4.8, 12.5, BH + 1.7), mc=ALU, segs=8, r_top=0.08))
        P.append(A.box('extr', (1.0, 1.0, 0.6), (0.5, 11.5, BH + 0.3), mc=ALU, bevel=0.02))
        P.append(K.cyl('extrf', 0.36, 0.05, (0.5, 11.5, BH + 0.62), mc=INK, segs=10))
        P += B.roof_hatch('hatch', (2.8, 13.5, BH))
        P += A.vent('ovent', (-4.0, 6.0, OH))

    # ---------------- variants
    if not lod:
        # old car on blocks: boxy sedan body, cabin, three wheels, one corner on blocks
        cx, cy = 2.9, 3.0
        v = [A.box('cbody', (1.75, 4.1, 0.65), (cx, cy, 0.78), mc=('M_Base', 'paint.sedan'), bevel=0.06),
             A.box('ccab', (1.55, 2.0, 0.55), (cx, cy + 0.25, 1.36), mc=('M_Base', 'paint.sedan'), bevel=0.05),
             A.box('cglass', (1.5, 2.02, 0.36), (cx, cy + 0.25, 1.38), mc=('M_Glass', 'glass.dark')),
             A.box('cbmpf', (1.8, 0.14, 0.18), (cx, cy - 2.1, 0.58), mc=('M_Base', 'metal.chrome')),
             A.box('cbmpr', (1.8, 0.14, 0.18), (cx, cy + 2.1, 0.58), mc=('M_Base', 'metal.chrome')),
             A.box('chood', (1.6, 0.9, 0.04), (cx, cy - 1.75, 1.13), mc=('M_Base', 'cloth.red'), rot=(-35, 0, 0))]
        for k, (dx, dy) in enumerate(((-0.82, -1.3), (0.82, -1.3), (-0.82, 1.35))):
            v.append(K.cyl(f'cw{k}', 0.34, 0.24, (cx + dx, cy + dy, 0.38), mc=B.RUBBER, segs=10, rot=(0, 90, 0)))
            v.append(K.cyl(f'ch{k}', 0.18, 0.26, (cx + dx, cy + dy, 0.38), mc=ALU, segs=8, rot=(0, 90, 0)))
        for k in range(2):
            v.append(A.box(f'blk{k}', (0.4, 0.2, 0.2), (cx + 0.75, cy + 1.35, 0.14 + k * 0.2), mc=STONE))
        v.append(K.cyl('cwoff', 0.34, 0.24, (cx + 1.5, cy + 2.2, 0.16), mc=B.RUBBER, segs=10))
        v.append(A.box('cjack', (0.25, 0.6, 0.15), (cx - 1.2, cy - 0.5, 0.1), mc=RED))
        V['var_car_blocks'] = v
        v = [K.cyl('pole', 0.11, 6.2, (6.4, 0.6, 3.1), mc=STEEL, segs=8),
             A.box('psign', (0.35, 2.3, 1.3), (6.4, 0.6, 6.6), mc=WHITE, bevel=0.04),
             A.box('pband', (0.37, 2.32, 0.35), (6.4, 0.6, 6.15), mc=RED)]
        for s in (-1, 1):
            for o in B.letters(f'pst{s}', 'TIRES', (0, 0, 0), 0, h=0.42, depth=0.03, mc=('M_Base', 'cloth.denim')):
                o.data.transform(K.frame((6.4 + s * 0.18, 0.6, 6.85), 90 if s > 0 else -90))
                v.append(o)
        V['var_sign_pole'] = v
        v = [A.box('rack', (0.5, 2.4, 1.6), (BX1 + 0.35, 4.0, 0.8), mc=STEEL, open=('-z',)) if False else
             A.box('rackb', (0.06, 2.4, 0.06), (BX1 + 0.55, 4.6, 1.5), mc=STEEL)]
        for k, y in enumerate((3.4, 5.8)):
            v.append(A.box(f'rpost{k}', (0.06, 0.06, 1.6), (BX1 + 0.55, y, 0.8), mc=STEEL))
        for k in range(5):
            v.append(K.cyl(f'rt{k}', 0.34, 0.2, (BX1 + 0.45, 3.65 + k * 0.45, 1.25), mc=B.RUBBER, segs=10, rot=(90, 0, 0)))
        v += B.tyre_stack('tyres3', (-0.85, 3.4, 0.04), n=4)
        V['var_tyres_b'] = v
        v = []
        for k, (x, y, c) in enumerate(((-0.8, 5.5, 'cloth.denim'), (-0.2, 5.6, 'hazard.red'), (-0.5, 5.0, 'cloth.denim'))):
            v.append(K.cyl(f'drum{k}', 0.29, 0.88, (x, y, 0.48), mc=('M_Base', c), segs=10))
            v.append(K.cyl(f'drumr{k}', 0.3, 0.05, (x, y, 0.62), mc=STEEL, segs=10))
        v.append(A.box('jbody', (0.3, 1.1, 0.14), (2.0, 5.2, 0.12), mc=RED))
        v.append(A.box('jhan', (0.04, 0.04, 1.0), (2.0, 5.85, 0.45), mc=STEEL, rot=(-40, 0, 0)))
        V['var_drums'] = v
        v = A.ac_unit('ac0', (OX0, 7.0, 1.02), 'left')
        v += B.hvac('ac1', (-4.0, 3.5, OH), w=1.1, d=0.8, h=0.7)
        V['var_ac'] = v
    return P, panes, V, door


def build(ctx):
    P0, panes, V, door = building(0, ctx.rng)
    A.tri_report(P0)
    B.bake(P0 + panes, list(V.values()) + [door])
    lod0 = mesh.join(P0, 'lod0')
    for name, parts in V.items():
        B.var_node(parts, name, lod0)
    roll = B.pivot_node(door, 'door_roll', (DA, BYF - 0.04, DH - 0.34), parent=None)
    roll.parent = lod0
    pane = A.pane_node(panes, 'window_pane')
    P1, panes1, _, door1 = building(1)
    K.bake_ao(P1 + panes1 + door1, strength=0.5)
    lod1 = mesh.join(P1 + panes1 + door1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)} '
          + ' '.join(f'{c.name}={mesh.tri_count(c)}' for c in lod0.children))
    gb.anchor('porch', (ODX, 0.5, G))
    gb.anchor('door', (ODX, OYF, G))
    gb.anchor('window', (-2.6, 0.6, 0.0))
    gb.anchor('mailbox', (-3.6, -1.4, 0.0))
    gb.anchor('driveway', ((DA + DB) / 2, 0.0, 0.0))
    gb.anchor('porchlight', (ODX - 0.6, OYF - 0.2, 2.5))
    gb.anchor('karen', (ODX + 0.7, 0.6, G))
