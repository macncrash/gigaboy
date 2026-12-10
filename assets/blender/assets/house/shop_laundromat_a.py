"""shop_laundromat_a — single-storey 1960s laundromat (one lot).

12 m wide, 12 m deep, flat roof. The street front is one long aluminium
storefront (door at the left, the big right-hand bay is the breakable
window_pane) under a deep sign band with block lettering and soap-bubble
discs, set in a stepped false-front parapet with brick end piers. The
glass carries a frosted vinyl band and an OPEN sign. The +X side wall is
painted block with a wave mural, the -X side has a service door; the back
has a steel door, bins, a meter and downpipes. Roof: dryer exhaust stacks,
a package AC unit, a hatch.

Variants: var_sign_blade, var_bench (bench + laundry cart), var_shutters_closed
(roll shutter down over the left glass), var_vents (dryer hoods on the
side wall), var_hvac (second rooftop unit + duct).

Building frame: origin at the centre of the front lot line (STYLE.md).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a8_kit as A  # noqa: E402
import _b6c_kit as B  # noqa: E402

X0, X1 = -6.0, 6.0
YF, YB = 0.95, 12.8
G = 0.15                       # floor / front step height
SF_TOP = 3.5                   # top of the storefront
ROOF_Z = 4.3
PARA = 4.95
DOOR_X = -4.6
PANE = (0.6, 5.6)              # x range of the feature glass

WALL = ('M_Siding', 'siding.mint')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.charcoal')
BAND = ('M_Base', 'cloth.teal')
FRAME = ('M_Base', 'metal.aluminium')
PIER = ('M_Brick', 'masonry.brick')


def building(lod):
    P, panes, V = [], [], {}
    bev = 0 if lod else 0.02
    # ---- body: painted block walls, plinth, flat roof behind a parapet
    P += A.walls('wall', [(X1, YF), (X1, YB), (X0, YB), (X0, YF)], A.rows(0.0, PARA, step=0.9), mc=WALL,
                 closed=False, lod=lod)
    P += A.flat_roof('roof', X0, X1, YF, YB, ROOF_Z, parapet=PARA - ROOF_Z, wall=WALL, coping=TRIM, deck=ROOF, lod=lod)
    P += A.ring_band('plinth', [(X1, YF), (X1, YB), (X0, YB), (X0, YF)], 0.0, 0.3, out=0.04, mc=A.STONE,
                     closed=False, bottom=False, lod=lod)
    # ---- false front: stepped parapet slab over the storefront
    prof = [(X0 - 0.1, SF_TOP), (X1 + 0.1, SF_TOP), (X1 + 0.1, PARA + 0.1), (3.2, PARA + 0.1), (3.2, PARA + 0.75),
            (-3.2, PARA + 0.75), (-3.2, PARA + 0.1), (X0 - 0.1, PARA + 0.1)]
    P.append(K.prism('ffront', prof, 0.34, (0, YF + 0.03, 0), mc=WALL, axis='Y', bevel=bev))
    # coping along the stepped top
    for i, (a, b, z) in enumerate(((X0 - 0.15, -3.2, PARA + 0.1), (3.2, X1 + 0.15, PARA + 0.1),
                                   (-3.3, 3.3, PARA + 0.75))):
        P.append(A.box(f'cope{i}', (b - a, 0.5, 0.12), ((a + b) / 2, YF + 0.05, z + 0.06), mc=TRIM, bevel=bev))
    for k, x in enumerate((-3.2, 3.2)):
        P.append(A.box(f'copev{k}', (0.16, 0.5, 0.65), (x + (0.03 if k == 0 else -0.03), YF + 0.05, PARA + 0.42),
                       mc=TRIM, bevel=bev))
    # brick end piers, full height
    for k, x in enumerate((X0 + 0.25, X1 - 0.25)):
        P.append(A.box(f'pier{k}', (0.7, 0.3, PARA + 0.2), (x, YF - 0.1, (PARA + 0.2) / 2), mc=PIER, bevel=bev,
                       open=('+y', '-z')))
        if not lod:
            P.append(A.box(f'piercap{k}', (0.8, 0.4, 0.14), (x, YF - 0.1, PARA + 0.27), mc=TRIM, bevel=0.015))
            for z in (1.2, 2.4, 3.6):
                P.append(A.box(f'pierb{k}{z}', (0.74, 0.34, 0.06), (x, YF - 0.1, z), mc=A.STONE, open=('+y',)))
    # ---- sign band with lettering and bubbles
    P.append(A.box('band', (9.6, 0.16, 1.05), (0, YF - 0.2, SF_TOP + 0.62), mc=BAND, bevel=bev, open=('+y',)))
    if not lod:
        P.append(A.box('bandtrim', (9.8, 0.2, 0.08), (0, YF - 0.2, SF_TOP + 0.08), mc=TRIM, open=('+y',)))
        P.append(A.box('bandtop', (9.8, 0.22, 0.08), (0, YF - 0.2, SF_TOP + 1.18), mc=TRIM, open=('+y',)))
    P += B.letters('word', 'SUDZ', (-0.4, YF - 0.28, SF_TOP + 0.62), 'front', h=0.72, depth=0.06,
                   mc=('M_Base', 'trim.white'), lod=lod)
    if not lod:
        for i, (x, z, r) in enumerate(((2.6, 0.7, 0.2), (3.15, 0.45, 0.13), (3.4, 0.82, 0.1), (-3.4, 0.4, 0.16),
                                       (-3.0, 0.78, 0.11), (3.9, 0.55, 0.08))):
            P.append(K.cyl(f'bub{i}', r, 0.05, (x, YF - 0.3, SF_TOP + 0.08 + z), mc=('M_Base', 'trim.white'), segs=10,
                           rot=(90, 0, 0)))
    # ---- aluminium storefront
    sf, info = B.shopfront('sf', X0 + 0.6, X1 - 0.6, YF, z0=G, h=SF_TOP - G, door=DOOR_X, door_w=1.1, recess=0,
                           riser=0.35, transom=0.55, frame=FRAME, riser_mc=('M_Base', 'metal.steel'), mullions=3,
                           panes=panes, pane_range=PANE, lod=lod, door_color='cloth.teal')
    P += sf
    # front step / apron along the whole front
    P.append(A.box('apron', (X1 - X0 - 0.2, YF - 0.25, G), (0, (YF + 0.25) / 2, G / 2), mc=A.STONE_L, bevel=bev,
                   open=('-z',)))
    if not lod:
        # frosted vinyl band with bubbles on the left glass, OPEN sign, notices
        P.append(A.box('vinyl', (2.6, 0.02, 0.32), (-2.2, YF - 0.06, 1.25), mc=('M_Base', 'trim.white'), open=('+y',)))
        for i, x in enumerate((-3.2, -2.5, -1.8, -1.1)):
            P.append(K.cyl(f'vb{i}', 0.09, 0.02, (x, YF - 0.075, 1.25), mc=BAND, segs=8, rot=(90, 0, 0)))
        P += B.neon('open', (-1.6, YF - 0.05, 2.25), 'front', 'OPEN', h=0.2)
        P += B.poster('post0', (-0.4, YF - 0.04, 2.0), 'front', 0.42, 0.56, ('M_Base', 'hazard.yellow'))
        P += B.poster('post1', (-3.3, YF - 0.04, 1.75), 'front', 0.36, 0.5, ('M_Base', 'trim.white'))
        P += B.poster('hours', (DOOR_X + 0.32, YF - 0.13, 1.75), 'front', 0.24, 0.32, ('M_Base', 'trim.white'))
        lamp_at = (DOOR_X - 0.95, YF - 0.05, 2.6)
        P += K.lamp('lamp', lamp_at, 'front')
    # ---- +X side: wave mural on the painted block, high windows
    if not lod:
        # bubble mural on the painted block
        P.append(A.box('mural', (0.03, 7.6, 2.3), (X1 + 0.015, 6.6, 1.55), mc=BAND, open=('-x',)))
        P.append(A.box('murb', (0.04, 7.8, 0.1), (X1 + 0.02, 6.6, 2.75), mc=('M_Base', 'trim.white'), open=('-x',)))
        for i, (y, z, r) in enumerate(((3.6, 1.2, 0.55), (4.7, 2.0, 0.3), (5.5, 1.0, 0.22), (6.4, 1.7, 0.45),
                                       (7.6, 1.1, 0.3), (8.3, 2.1, 0.2), (9.2, 1.4, 0.5), (10.0, 2.2, 0.16))):
            P.append(K.cyl(f'mbub{i}', r, 0.03, (X1 + 0.035, y, z), mc=('M_Base', 'siding.sky' if i % 3 else 'trim.white'),
                           segs=12, rot=(0, 90, 0)))
    for i, y in enumerate((4.0, 8.0)):
        P += A.apt_window(f'sw{i}', (X1, y, 3.0), 'right', w=1.6, h=0.6, meeting=0, lintel=None, lod=lod, cheap=True)
    # ---- -X side: service door, windows, gas meter
    P += A.door('sdoor', (X0, 9.5, 0.0), 'left', w=0.95, h=2.1, color='door.teal', lite=False, lod=lod)
    P += K.stoop('sstoop', (X0, 9.5, 0.0), 'left', w=1.3, d=0.8, h=0.15, rail=False, lod=lod)
    for i, y in enumerate((3.5, 6.5)):
        P += A.apt_window(f'lw{i}', (X0, y, 3.0), 'left', w=1.6, h=0.6, meeting=0, lintel=None, lod=lod, cheap=True)
    P += B.meter_box('meter', (X0, 11.4, 1.3), 'left', lod=lod)
    # ---- back: steel door, bins, downpipes
    P += A.door('bdoor', (2.5, YB, 0.0), 'back', w=1.0, h=2.1, color='metal.steel', lite=False, lod=lod)
    P += K.stoop('bstoop', (2.5, YB, 0.0), 'back', w=1.4, d=0.9, h=0.15, rail=False, lod=lod)
    for i, x in enumerate((-2.5, 0.0)):
        P += A.apt_window(f'bw{i}', (x, YB, 2.9), 'back', w=1.4, h=0.7, meeting=0, lintel=None, lod=lod, cheap=True)
    if not lod:
        P += B.bins('bins', (-4.2, YB + 0.7, 0.0), n=3, colors=('foliage.pine', 'cloth.denim', 'metal.steel'))
        for k, x in enumerate((X0 + 0.3, X1 - 0.3)):
            P += B.downpipe(f'dp{k}', x, YB, 0.0, ROOF_Z + 0.3, 'back')
    # ---- roof: dryer exhaust stacks, AC unit, hatch
    for i, (x, y) in enumerate(((-4.0, 9.8), (-3.0, 9.8), (-2.0, 9.8), (-1.0, 9.8))):
        P.append(K.cyl(f'stack{i}', 0.17, 1.4, (x, y, ROOF_Z + 0.7), mc=FRAME, segs=8 if not lod else 6, open=('-z',)))
        if not lod:
            P.append(K.cyl(f'scap{i}', 0.3, 0.18, (x, y, ROOF_Z + 1.55), mc=FRAME, segs=8, r_top=0.08))
    P += B.hvac('ac', (1.8, 6.5, ROOF_Z), w=1.6, d=1.1, h=0.95, lod=lod)
    P += B.roof_hatch('hatch', (3.8, 10.5, ROOF_Z), lod=lod)
    if not lod:
        P += A.vent('vent0', (-4.5, 4.0, ROOF_Z))
        P += A.vent('vent1', (4.5, 3.2, ROOF_Z))
        # membrane seams and two skylights
        for i, y in enumerate((3.4, 6.0, 8.6, 11.2)):
            P.append(A.box(f'seam{i}', (X1 - X0 - 0.6, 0.06, 0.03), (0, y, ROOF_Z + 0.015), mc=A.STONE))
        for i, y in enumerate((4.6, 7.4)):
            P.append(A.box(f'sky{i}', (1.2, 1.6, 0.3), (-3.6 + 0.0, y, ROOF_Z + 0.15), mc=TRIM, bevel=0.015, open=('-z',)))
            P.append(K.prism(f'skyg{i}', [(-0.55, 0), (0.55, 0), (0, 0.35)], 1.45, (-3.6, y, ROOF_Z + 0.3), mc=A.GLASS,
                             axis='Y', bevel=0.01))

    # ---- variants (lod0 only)
    if not lod:
        V['var_sign_blade'] = B.blade_sign('blade', (X1 - 0.25, YF - 0.25, 3.25), 'front', w=0.85, h=0.85,
                                           panel=BAND, icon='shirt', icon_mc=('M_Base', 'trim.white'))
        v = B.bench('bench', (-1.2, YF - 0.12, G), 'front', w=1.6)
        # laundry cart: wire basket on a frame with castors
        cx, cy = 0.9, YF - 0.55
        v.append(A.box('cart_bk', (0.75, 0.5, 0.42), (cx, cy, G + 0.72), mc=('M_Base', 'metal.chrome'), open=('+z',)))
        for k, (dx, dy) in enumerate(((-0.33, -0.2), (0.33, -0.2), (-0.33, 0.2), (0.33, 0.2))):
            v.append(A.box(f'cart_l{k}', (0.03, 0.03, 0.52), (cx + dx, cy + dy, G + 0.3), mc=A.STEEL))
            v.append(K.cyl(f'cart_w{k}', 0.05, 0.04, (cx + dx, cy + dy, G + 0.05), mc=B.RUBBER, segs=6, rot=(0, 90, 0)))
        v.append(A.box('cart_rod', (0.04, 0.04, 0.9), (cx + 0.36, cy, G + 1.15), mc=A.STEEL))
        o = mesh.sphere('cart_wash', 0.3, (cx, cy, G + 0.95), mat='M_Base', color='cloth.white', segs=7, rings=4,
                        scale=(1.1, 0.75, 0.5))
        v.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        V['var_bench'] = v
        V['var_shutters_closed'] = B.roll_shutter('shut', DOOR_X + 0.85, -0.78, YF - 0.2, G + 0.02, SF_TOP - 0.05)
        v = []
        for i, (y, z) in enumerate(((3.0, 2.2), (4.2, 2.2), (5.4, 2.2), (6.6, 2.2))):
            v += B.wall_vent(f'dv{i}', (X1, y, z), 'right')
        v.append(A.box('lint', (0.05, 4.2, 0.04), (X1 + 0.02, 4.8, 1.85), mc=('M_Base', 'concrete.foundation')))
        V['var_vents'] = v
        v = B.hvac('ac2', (-1.6, 4.6, ROOF_Z), w=1.3, d=1.0, h=0.85)
        v.append(A.box('duct2', (0.35, 2.4, 0.35), (-2.45, 6.0, ROOF_Z + 0.3), mc=FRAME))
        V['var_hvac'] = v
    return P, panes, V


def build(ctx):
    P0, panes, V = building(0)
    lod0_v = list(V.values())
    B.bake(P0 + panes, lod0_v)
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

    gb.anchor('porch', (DOOR_X, 0.45, G))
    gb.anchor('door', (DOOR_X, YF, G))
    gb.anchor('window', (3.1, 0.5, 0.0))
    gb.anchor('mailbox', (-0.8, -1.4, 0.0))
    gb.anchor('porchlight', (DOOR_X - 0.95, YF - 0.2, 2.6))
    gb.anchor('karen', (DOOR_X + 1.0, 0.55, G))
