"""bldg_church_a — small neighbourhood church with a short steeple, the
street's landmark (two lots).

A grey-stone nave, gable end to the street, under a steep slate roof
(paint C): a pointed-arch portal with double doors up three wide steps,
a rose window of coloured glass in the gable, lancet windows between
stepped buttresses down both sides, a lower apse at the back. A square
tower at the front-east corner with corner buttresses, a clock, louvred
belfry openings, corner pinnacles and a short octagonal spire with a
cross. West of the nave a single-storey parish office (stucco, paint A)
with its own gabled porch and steps to the lot line: the only delivery
door (slot 1). A low stone wall with a gap for the path, a notice board
on posts and a lamp in the front lawn.

Variants: var_scaffold (tower under repair), var_banner (fabric banner on
the tower), var_benches (two benches and a bike rack in the lawn),
var_lamps (lamp posts along the path), var_ac (office window unit and
a condenser).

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

NX0, NX1 = 1.0, 14.0             # nave
NYF, NYB = 3.5, 16.0
EAVE, RIDGE = 7.0, 13.0
TX0, TX1, TY0, TY1 = 14.0, 18.6, 2.2, 6.8   # tower
TBODY, TBELL, TCAP = 12.4, 15.0, 15.35
SPIRE = 21.5
OX0, OX1, OYF, OYB = -6.0, 1.0, 1.7, 10.5  # office
OEAVE, ORIDGE = 3.3, 6.0
ODX = -3.3                        # office door (delivery)
PX = (NX0 + NX1) / 2              # portal
LANCET_Y = (6.0, 8.8, 11.6, 14.2)

STONE = ('M_Brick', 'concrete.foundation')
STONE_L = ('M_Base', 'concrete.sidewalk')
STUCCO = ('M_Siding', 'siding.cream')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.slate')
GLASS = A.GLASS
STAINED = ('flower.purple', 'cloth.teal', 'flower.red', 'hazard.yellow', 'cloth.denim', 'flower.pink')


def lancet(name, at, face, w=0.9, h=2.6, glass_c='glass.day', surround=STONE_L, lod=0):
    """Pointed-arch window: stone surround + glass, `at` = wall point under
    the glass centre at sill height."""
    M = K.frame(at, face)

    def prof(hw, hh):
        hs = hh - hw * 1.4
        r = [(hw, hs), (hw * 0.78, hs + (hh - hs) * 0.5), (hw * 0.42, hs + (hh - hs) * 0.83)]
        return [(-hw, 0), (hw, 0)] + r + [(0, hh)] + [(-x, z) for x, z in reversed(r)]
    if lod:
        hw, hh = w / 2, h
        return [K.prism(f'{name}_g', [(-hw, 0), (hw, 0), (hw, hh - hw * 1.4), (0, hh), (-hw, hh - hw * 1.4)], 0.06,
                        (0, -0.04, 0), M, ('M_Glass', glass_c), axis='Y')]
    p = []
    o = K.prism(f'{name}_sur', prof(w / 2 + 0.16, h + 0.16), 0.12, (0, -0.06, -0.08), M, surround, axis='Y',
                bevel=0 if lod else 0.012)
    p.append(o)
    p.append(K.prism(f'{name}_g', prof(w / 2, h), 0.04, (0, -0.13, 0), M, ('M_Glass', glass_c), axis='Y'))
    if not lod:
        p.append(A.box(f'{name}_sill', (w + 0.5, 0.25, 0.1), (0, -0.12, -0.08), M, surround))
        p.append(A.box(f'{name}_mul', (0.05, 0.04, h - 0.3), (0, -0.16, (h - 0.3) / 2), M, STONE_L))
    return p


def building(lod, rng=None):
    P, panes, V = [], [], {}
    bev = 0 if lod else 0.02
    # ---------------- nave
    rect = A.rect(NX0, NX1, NYF, NYB)
    P += A.walls('nave', rect, A.rows(0.0, EAVE, step=1.0), mc=STONE, lod=lod)
    P += A.ring_band('nplinth', rect, 0.0, 0.6, out=0.1, mc=STONE_L, bottom=False, lod=lod)
    P += K.gable_roof('nroof', NX0, NX1, NYF, NYB, EAVE, RIDGE, axis='Y', eave=0.45, rake=0.35, thick=0.2, mc=ROOF,
                      trim=STONE_L, siding=STONE, ends=('lo', 'hi'), fill=False, tails=0, brackets=False, vent=False,
                      lod=lod)
    hw = (NX1 - NX0) / 2
    for k, y in enumerate((NYF + 0.05, NYB - 0.05)):
        P.append(K.prism(f'ngab{k}', [(NX0, EAVE), (NX1, EAVE), (PX, RIDGE - 0.25)], 0.1, (0, y, 0), mc=STONE, axis='Y'))
    # gable coping + cross finial on the front gable
    if not lod:
        for s in (-1, 1):
            L = math.hypot(hw + 0.3, RIDGE - EAVE)
            ang = math.degrees(math.atan2(RIDGE - EAVE, hw + 0.3))
            P.append(A.box(f'ncope{s}', (L, 0.5, 0.25), (PX + s * (hw + 0.3) / 2, NYF - 0.15, (EAVE + RIDGE) / 2 + 0.1),
                           mc=STONE_L, rot=(0, s * ang, 0)))
        P.append(A.box('nfx', (0.12, 0.12, 0.9), (PX, NYF - 0.1, RIDGE + 0.55), mc=STONE_L))
        P.append(A.box('nfy', (0.5, 0.12, 0.12), (PX, NYF - 0.1, RIDGE + 0.7), mc=STONE_L))
    # buttresses + lancets along both sides
    for side, (x, face) in enumerate(((NX0, 'left'), (NX1, 'right'))):
        for i, y in enumerate((NYF + 0.3, 7.4, 10.2, 13.0, NYB - 0.3)):
            if side == 0 and y < OYB + 0.2:
                continue
            sx = x + (-0.35 if side == 0 else 0.35)
            P.append(A.box(f'bt{side}{i}', (0.7, 0.6, 4.2), (sx, y, 2.1), mc=STONE, bevel=bev, open=('-z',)))
            if not lod:
                P.append(K.prism(f'btc{side}{i}', [(0, 0), (0.7 if side else -0.7, 0), (0, 1.2)], 0.6, (x, y, 4.2),
                                 mc=STONE, axis='Y'))
        for i, y in enumerate(LANCET_Y):
            if side == 0 and y < OYB:
                P += lancet(f'ln{side}{i}', (x, y, EAVE - 3.6), face, w=0.8, h=1.8, glass_c=STAINED[i % 6], lod=lod)
                continue
            P += lancet(f'ln{side}{i}', (x, y, 1.9), face, w=0.95, h=3.6, glass_c=STAINED[(i + side) % 6], lod=lod)
    # front: portal, rose window, steps
    P.append(A.box('stp0', (4.6, 1.2, 0.18), (PX, NYF - 0.6, 0.09), mc=STONE_L, bevel=bev, open=('-z',)))
    P.append(A.box('stp1', (4.0, 0.85, 0.36), (PX, NYF - 0.43, 0.18), mc=STONE_L, bevel=bev, open=('-z',)))
    P.append(A.box('stp2', (3.4, 0.5, 0.54), (PX, NYF - 0.25, 0.27), mc=STONE_L, bevel=bev, open=('-z',)))
    M = K.frame((PX, NYF, 0.54), 'front')
    prof = [(-1.6, 0), (1.6, 0), (1.6, 3.0)]
    for i in range(1, 8):
        a = math.radians(180 * i / 8)
        prof.append((1.6 * math.cos(a), 3.0 + 1.9 * math.sin(a)))
    prof.append((-1.6, 3.0))
    P.append(K.prism('portal', prof, 0.4, (0, -0.2, 0), M, STONE_L, axis='Y', bevel=bev))
    dprof = [(-0.95, 0), (0.95, 0), (0.95, 2.6)]
    for i in range(1, 6):
        a = math.radians(180 * i / 6)
        dprof.append((0.95 * math.cos(a), 2.6 + 1.05 * math.sin(a)))
    dprof.append((-0.95, 2.6))
    P.append(K.prism('pdoor', dprof, 0.06, (0, -0.42, 0.0), M, ('M_Base', 'door.red'), axis='Y'))
    if not lod:
        P.append(A.box('pdm', (0.06, 0.04, 3.5), (0, -0.46, 1.75), M, ('M_Base', 'metal.steel')))
        for k in (-1, 1):
            P.append(A.box(f'pdh{k}', (0.06, 0.06, 0.4), (k * 0.15, -0.48, 1.1), M, ('M_Base', 'metal.steel')))
            for j in range(3):
                P.append(A.box(f'pdb{k}{j}', (0.7, 0.03, 0.05), (k * 0.5, -0.46, 0.6 + j * 1.0), M, ('M_Base', 'metal.steel')))
    # rose window
    rz = EAVE + 1.6
    P.append(K.cyl('rose', 1.45, 0.3, (PX, NYF - 0.1, rz), mc=STONE_L, segs=16 if not lod else 10, rot=(90, 0, 0),
                   bevel=bev))
    P.append(K.cyl('roseg', 1.22, 0.06, (PX, NYF - 0.26, rz), mc=('M_Glass', 'glass.dark'), segs=16 if not lod else 10,
                   rot=(90, 0, 0)))
    if not lod:
        for i in range(6):
            a = math.radians(i * 60 + 30)
            P.append(K.cyl(f'rp{i}', 0.34, 0.04, (PX + math.cos(a) * 0.72, NYF - 0.29, rz + math.sin(a) * 0.72),
                           mc=('M_Glass', STAINED[i]), segs=8, rot=(90, 0, 0)))
        P.append(K.cyl('rc', 0.3, 0.05, (PX, NYF - 0.3, rz), mc=('M_Glass', 'hazard.yellow'), segs=8, rot=(90, 0, 0)))
    # apse at the back: three-sided, lower roof
    ax0, ax1 = PX - 3.2, PX + 3.2
    apts = [(ax1, NYB), (ax1, NYB + 1.4), (PX + 1.6, NYB + 3.0), (PX - 1.6, NYB + 3.0), (ax0, NYB + 1.4), (ax0, NYB)]
    P += A.walls('apse', apts, A.rows(0.0, 5.0, step=1.2), mc=STONE, closed=False, lod=lod)
    top = [(x, y, 5.0) for x, y in A.offset(apts, 0.35, closed=False)]
    apex = (PX, NYB + 0.2, 7.4)
    v = top + [apex]
    f = [(i, i + 1, len(top)) for i in range(len(top) - 1)]
    P.append(K.poly('apser', v, f, mc=ROOF, bevel=0 if lod else 0.015, fix_normals=True))
    for i, (x, y) in enumerate(((PX + 2.4, NYB + 2.2), (PX - 2.4, NYB + 2.2))):
        P += lancet(f'al{i}', (x, y, 1.6), 135 if i == 0 else 225, w=0.7, h=2.4, glass_c=STAINED[i + 2], lod=lod)
    P += A.door('vdoor', (NX1, 15.0, 0.0), 'right', w=0.95, h=2.1, color='door.red', lite=False, lod=lod)
    # ---------------- tower
    trect = A.rect(TX0, TX1, TY0, TY1)
    P += A.walls('tower', trect, A.rows(0.0, TBELL, step=1.2), mc=STONE, lod=lod)
    P += A.ring_band('tplinth', trect, 0.0, 0.6, out=0.1, mc=STONE_L, bottom=False, lod=lod)
    P += A.ring_band('tband', trect, TBODY - 0.2, TBODY + 0.05, out=0.12, mc=STONE_L, lod=lod)
    P += A.ring_band('tcap', trect, TBELL, TCAP, out=0.18, mc=STONE_L, lod=lod)
    P.append(A.box('tdeck', (TX1 - TX0, TY1 - TY0, 0.1), ((TX0 + TX1) / 2, (TY0 + TY1) / 2, TCAP - 0.05), mc=ROOF))
    tcx, tcy = (TX0 + TX1) / 2, (TY0 + TY1) / 2
    for i, (cx, cy) in enumerate(((TX0, TY0), (TX1, TY0), (TX1, TY1), (TX0, TY1))):
        if i == 3:
            continue
        sx, sy = (-1 if cx == TX0 else 1), (-1 if cy == TY0 else 1)
        P.append(A.box(f'tbx{i}', (0.55, 0.55, 8.0), (cx + sx * 0.2, cy + sy * 0.2, 4.0), mc=STONE, bevel=bev, open=('-z',)))
        P.append(K.cyl(f'tpin{i}', 0.32, 1.4, (cx, cy, TCAP + 0.7), mc=ROOF, segs=4, r_top=0.02, rot=(0, 0, 45)))
    P.append(K.cyl('tpin3', 0.32, 1.4, (TX0, TY1, TCAP + 0.7), mc=ROOF, segs=4, r_top=0.02, rot=(0, 0, 45)))
    # belfry openings on all four faces (louvred)
    for k, (at, face) in enumerate((((tcx, TY0, TBODY + 0.4), 'front'), ((tcx, TY1, TBODY + 0.4), 'back'),
                                    ((TX0, tcy, TBODY + 0.4), 'left'), ((TX1, tcy, TBODY + 0.4), 'right'))):
        P += lancet(f'bl{k}', at, face, w=1.3, h=2.0, glass_c='glass.dark', lod=lod)
        if not lod:
            Mb = K.frame(at, face)
            for j in range(4):
                P.append(A.box(f'blv{k}{j}', (1.2, 0.05, 0.08), (0, -0.2, 0.3 + j * 0.38), Mb, ('M_Base', 'wood.deck'),
                               rot=(30, 0, 0)))
    # clock on the street face
    P.append(K.cyl('clock', 0.75, 0.12, (tcx, TY0 - 0.06, 10.4), mc=STONE_L, segs=14 if not lod else 8, rot=(90, 0, 0)))
    if not lod:
        P.append(K.cyl('clockf', 0.62, 0.05, (tcx, TY0 - 0.13, 10.4), mc=('M_Base', 'trim.cream'), segs=14, rot=(90, 0, 0)))
        P.append(A.box('ch0', (0.06, 0.03, 0.5), (tcx, TY0 - 0.17, 10.6), mc=A.INK))
        P.append(A.box('ch1', (0.36, 0.03, 0.06), (tcx + 0.15, TY0 - 0.17, 10.4), mc=A.INK))
    # tower door + small windows
    P += A.door('tdoor', (tcx, TY0, 0.15), 'front', w=1.0, h=2.3, color='door.red', lite=False, lod=lod)
    P.append(A.box('tstep', (1.6, 0.5, 0.15), (tcx, TY0 - 0.25, 0.075), mc=STONE_L, open=('-z',)))
    for k, z in enumerate((4.2, 7.2)):
        P += lancet(f'tw{k}', (tcx, TY0, z), 'front', w=0.5, h=1.2, lod=lod)
    # spire + cross
    P.append(K.cyl('spire', 2.0, SPIRE - TCAP, (tcx, tcy, TCAP + (SPIRE - TCAP) / 2), mc=ROOF, segs=8, r_top=0.06,
                   rot=(0, 0, 22.5), bevel=0 if lod else 0.015))
    P.append(A.box('crx', (0.1, 0.1, 1.3), (tcx, tcy, SPIRE + 0.6), mc=('M_Base', 'hazard.yellow')))
    P.append(A.box('cry', (0.6, 0.1, 0.1), (tcx, tcy, SPIRE + 0.85), mc=('M_Base', 'hazard.yellow')))
    # ---------------- office (stucco, gable to the street, porch)
    orect = A.rect(OX0, OX1, OYF, OYB)
    P += A.walls('off', orect, A.rows(0.0, OEAVE, step=0.9), mc=STUCCO, lod=lod)
    P += A.ring_band('oplinth', orect, 0.0, 0.35, out=0.05, mc=STONE_L, bottom=False, lod=lod)
    P += K.gable_roof('oroof', OX0, OX1, OYF, OYB, OEAVE, ORIDGE, axis='Y', eave=0.4, rake=0.3, thick=0.16, mc=ROOF,
                      trim=TRIM, siding=STUCCO, ends=('lo', 'hi'), fill=False, tails=0, brackets=False, vent=False,
                      lod=lod)
    for k, y in enumerate((OYF + 0.05, OYB - 0.05)):
        P.append(K.prism(f'ogab{k}', [(OX0, OEAVE), (OX1, OEAVE), ((OX0 + OX1) / 2, ORIDGE - 0.2)], 0.1, (0, y, 0),
                         mc=STUCCO, axis='Y'))
    P += A.door('odoor', (ODX, OYF, 0.3), 'front', w=1.0, h=2.2, color='door.navy', lod=lod)
    P.append(A.box('oporch', (2.2, OYF - 0.65, 0.3), (ODX, (OYF + 0.65) / 2, 0.15), mc=STONE_L, bevel=bev, open=('-z',)))
    P.append(A.box('ostep', (1.6, 0.35, 0.15), (ODX, 0.475, 0.075), mc=STONE_L, bevel=bev, open=('-z',)))
    P += K.gable_roof('oproof', ODX - 1.05, ODX + 1.05, 0.75, OYF, 2.75, 3.6, axis='Y', eave=0.15, rake=0.2, thick=0.12,
                      mc=ROOF, trim=TRIM, siding=STUCCO, ends=('lo',), fill=True, tails=0, brackets=False, vent=False,
                      lod=lod)
    for k in (-1, 1):
        P.append(A.box(f'opost{k}', (0.14, 0.14, 2.45), (ODX + k * 0.9, 0.9, 0.3 + 1.225), mc=TRIM, bevel=0.01 if not lod else 0))
    P += A.apt_window('ow0', (-0.4, OYF, 0.95), 'front', 1.5, 1.4, mc=TRIM, sill=STONE_L, lintel=None, meeting=0,
                      mull=True, panes=panes, lod=lod) if not lod else []
    if lod:
        panes += A.glass_lod('ow0_g', (-0.4, OYF, 0.95), 'front', 1.5, 1.4)
    for k, y in enumerate((4.5, 8.0)):
        P += A.apt_window(f'ows{k}', (OX0, y, 1.0), 'left', 1.1, 1.3, mc=TRIM, sill=STONE_L, lintel=None, meeting=0.5,
                          cheap=True, lod=lod)
    P += A.apt_window('owb', (-2.5, OYB, 1.0), 'back', 1.1, 1.3, mc=TRIM, sill=STONE_L, lintel=None, cheap=True, lod=lod)
    if not lod:
        P += K.lamp('olamp', (ODX + 0.75, OYF - 0.02, 2.2), 'front')
        P += K.plaque('onum', (ODX - 0.85, OYF - 0.02, 1.7), 'front', digits=3)
        P += A.mailslots('oslot', (ODX - 0.85, OYF, 1.0), 'front', n=1)
        P += K.planter('opot', (ODX + 0.85, 1.1, 0.3), flowers='flower.white', rng=rng)
        P += B.bins('obins', (OX0 + 0.8, OYB + 0.7, 0.0), n=2, colors=('foliage.pine', 'cloth.denim'))
    # ---------------- grounds: wall with a gap, notice board, lamp
    for k, (a, b) in enumerate(((NX0 + 0.3, PX - 1.2), (PX + 1.2, 20.6))):
        P.append(A.box(f'gw{k}', (b - a, 0.4, 0.55), ((a + b) / 2, 0.35, 0.275), mc=STONE, bevel=bev, open=('-z',)))
        P.append(A.box(f'gwc{k}', (b - a + 0.1, 0.5, 0.1), ((a + b) / 2, 0.35, 0.6), mc=STONE_L))
    P.append(A.box('path', (2.2, NYF - 0.6, 0.03), (PX, (NYF + 0.6) / 2 - 0.3, 0.015), mc=STONE_L, open=('-z',)))
    nbx = PX + 3.2
    for k in (-1, 1):
        P.append(A.box(f'nbp{k}', (0.12, 0.12, 2.0), (nbx + k * 0.85, 1.4, 1.0), mc=('M_Base', 'wood.natural')))
    P.append(A.box('nbb', (1.8, 0.12, 1.1), (nbx, 1.4, 1.35), mc=('M_Base', 'door.navy'), bevel=bev))
    P.append(K.prism('nbr', [(-1.1, 0), (1.1, 0), (0, 0.4)], 0.3, (nbx, 1.4, 1.9), mc=ROOF, axis='Y'))
    if not lod:
        for j, (w, c) in enumerate(((1.2, 'trim.white'), (0.9, 'trim.white'), (1.0, 'hazard.yellow'), (0.6, 'trim.white'))):
            P.append(A.box(f'nbt{j}', (w, 0.02, 0.08), (nbx, 1.33, 1.7 - j * 0.2), mc=('M_Base', c)))
        P.append(K.cyl('lp', 0.06, 3.0, (PX - 2.0, 1.2, 1.5), mc=A.STEEL, segs=6))
        P.append(A.box('lpg', (0.28, 0.28, 0.4), (PX - 2.0, 1.2, 3.15), mc=('M_Glass', 'glass.lit'), bevel=0.02))
        P.append(K.cyl('lpc', 0.25, 0.15, (PX - 2.0, 1.2, 3.42), mc=A.STEEL, segs=4, r_top=0.04, rot=(0, 0, 45)))
        o = mesh.sphere('shrub0', 0.7, (NX0 + 1.4, 2.2, 0.5), mat='M_Base', color='foliage.hedge', segs=7, rings=4,
                        scale=(1, 0.8, 0.75))
        P.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        o = mesh.sphere('shrub1', 0.6, (TX1 + 1.0, 2.0, 0.45), mat='M_Base', color='foliage.hedge', segs=7, rings=4,
                        scale=(1, 0.9, 0.75))
        P.append(mesh.finalize(o, bevel=0, sharp_deg=180))

    # ---------------- variants
    if not lod:
        V['var_scaffold'] = B.xform(B.scaffold('scaf', -0.4, TX1 - TX0 + 0.4, 0.0, TBODY - 0.4, depth=1.0, lift=2.4),
                                    (TX1, TY0, 0), 'right')
        v = [A.box('ban', (1.5, 0.04, 3.2), (tcx, TY0 - 0.12, 6.0), mc=('M_Base', 'cloth.purple')),
             A.box('banr', (1.8, 0.08, 0.08), (tcx, TY0 - 0.15, 7.65), mc=('M_Base', 'wood.natural')),
             A.box('banb', (1.5, 0.05, 0.25), (tcx, TY0 - 0.14, 4.5), mc=('M_Base', 'hazard.yellow')),
             A.box('banx', (0.18, 0.05, 1.2), (tcx, TY0 - 0.15, 6.3), mc=('M_Base', 'trim.white')),
             A.box('bany', (0.7, 0.05, 0.18), (tcx, TY0 - 0.15, 6.55), mc=('M_Base', 'trim.white'))]
        V['var_banner'] = v
        v = B.bench('bn0', (NX0 + 3.0, 2.6, 0.0), 'front', w=1.6)
        v += B.bench('bn1', (PX + 5.4, 2.6, 0.0), 'front', w=1.6)
        for k in range(3):
            v.append(A.box(f'rk{k}', (0.05, 0.6, 0.6), (TX1 + 0.7 + k * 0.5, 1.8, 0.3), mc=A.STEEL, open=('-z',)))
        V['var_benches'] = v
        v = []
        if True:
            for s in (-1, 1):
                x = PX + s * 1.5
                v.append(K.cyl(f'vlp{s}', 0.05, 2.4, (x, 2.6, 1.2), mc=A.STEEL, segs=6))
                v.append(A.box(f'vlg{s}', (0.24, 0.24, 0.32), (x, 2.6, 2.55), mc=('M_Glass', 'glass.lit'), bevel=0.02))
                v.append(K.cyl(f'vlc{s}', 0.22, 0.12, (x, 2.6, 2.78), mc=A.STEEL, segs=4, r_top=0.04, rot=(0, 0, 45)))
        V['var_lamps'] = v
        v = A.ac_unit('vac', (OX0, 8.0, 1.02), 'left')
        v.append(A.box('cond', (0.9, 0.5, 0.8), (OX0 - 0.6, 6.0, 0.4), mc=A.ALU, bevel=0.02))
        v.append(K.cyl('condf', 0.3, 0.04, (OX0 - 0.6, 6.0, 0.82), mc=A.INK, segs=10))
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
    gb.anchor('porch', (ODX, 0.45, 0.15))
    gb.anchor('door', (ODX, OYF, 0.3))
    gb.anchor('window', (-0.4, 1.2, 0.0))
    gb.anchor('mailbox', (-5.4, -1.4, 0.0))
    gb.anchor('porchlight', (ODX + 0.75, OYF - 0.2, 2.2))
    gb.anchor('karen', (ODX + 0.6, 1.0, 0.3))
