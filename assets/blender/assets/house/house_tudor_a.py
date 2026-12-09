"""house_tudor_a — 1920s Tudor revival, one and a half storeys.

Steep side-gabled main block (8.6 x 7.2, ridge 9.0) with a big front cross
gable whose right slope sweeps long and low over a round-arched brick
entry. Light stucco with dark half-timbering in the gables, a brick plinth,
a massive brick chimney on the front gable face with two terracotta pots,
grouped leaded casements with diamond quarries (the three-light group left
of the chimney is the breakable `window_pane`), a back dormer, and the
driveway on the right. Paint A = stucco, B = casements/barge boards, C = roof.
"""
import math
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import kit_house as K  # noqa: E402
import _a9_kit as A  # noqa: E402

STUCCO = ('M_Siding', 'siding.cream')
TRIM = ('M_Trim', 'trim.forest')
ROOF = ('M_Roof', 'roof.brown')
BRICK = A.BRICK
TIMBER = A.TIMBER

# main block
X0, X1, Y0, Y1 = -5.6, 3.0, 3.2, 10.4
PLATE, RIDGE = 3.3, 8.6
FLOOR = 0.3
# front cross gable (asymmetric)
WX0, WX1, WY = -5.2, 1.0, 1.4      # wing walls and front face
WAPX, WAPZ = -3.3, 8.3             # apex (roof top)
THK = 0.18
SL = (WAPZ - THK - 3.2) / (WAPX - WX0)     # left slope (eave underside 3.2 at the wall)
KINK = (-0.4, 4.4)                 # right slope bends here (roof top)
REND = (1.7, 2.55)                 # end of the sweep (roof top)
DOOR_X = 0.0
CHIM_X = -1.65
WIN_X = -3.6


def roof_top(x):
    """Top of the cross-gable roof at x."""
    if x <= WAPX:
        return WAPZ - SL * (WAPX - x)
    if x <= KINK[0]:
        return WAPZ + (KINK[1] - WAPZ) * (x - WAPX) / (KINK[0] - WAPX)
    return KINK[1] + (REND[1] - KINK[1]) * (x - KINK[0]) / (REND[0] - KINK[0])


def zu(x):
    """Underside of the cross-gable roof (top of the front wall) at x."""
    return roof_top(x) - THK - 0.02


def barge(name, pts, y, lod):
    """Barge boards following the roof outline pts [(x, z_top)...]."""
    p = []
    M = K.frame((0, y, 0), 'front')
    for k in range(len(pts) - 1):
        (ax, az), (bx, bz) = pts[k], pts[k + 1]
        ln = math.hypot(bx - ax, bz - az)
        nx, nz = -(bz - az) / ln, (bx - ax) / ln
        if nz < 0:
            nx, nz = -nx, -nz
        a = (ax - nx * 0.11, az - nz * 0.11)
        b = (bx - nx * 0.11, bz - nz * 0.11)
        p.append(A.beam(f'{name}{k}', a, b, M, TRIM, w=0.28, d=0.07, y=0.0, open=()))
    return p


def house(lod, rng=None):
    P, siding, panes = [], [], []
    bev = 0 if lod else 0.02
    # ---- main block: stucco walls on a brick plinth
    walls = A.plain_walls('walls', X0, X1, Y0, Y1, 0.0, PLATE, STUCCO)
    P += walls
    P += K.trim_ring('plinth', X0, X1, Y0, Y1, 0.0, 0.62, out=0.05, mc=BRICK, bevel=0 if lod else 0.015, bottom=False)
    roof = K.gable_roof('roof', X0, X1, Y0, Y1, PLATE, RIDGE, axis='X', eave=0.3, rake=0.28, thick=0.18,
                        mc=ROOF, trim=TRIM, siding=STUCCO, fill=False, brackets=False, tails=0, vent=False, lod=lod)
    P += roof
    # half-timbered side gables
    hw = (Y1 - Y0) / 2
    gs = (RIDGE - 0.18 - PLATE) / hw
    for end, x, face in (('L', X0, 'left'), ('R', X1, 'right')):
        M = K.frame((x, (Y0 + Y1) / 2, 0), face)
        P += A.timbers(f'tg{end}', M, lambda u: RIDGE - 0.18 - gs * abs(u), -hw + 0.1, hw - 0.1, PLATE - 0.1,
                       spacing=0.6, girts=(5.6,), braces=((-1.6, PLATE, -0.6, 5.6), (1.6, PLATE, 0.6, 5.6)), lod=lod)
        # corner posts
        for sd in (-1, 1):
            P.append(A.beam(f'tc{end}{sd}', (sd * (hw - 0.08), 0.62), (sd * (hw - 0.08), PLATE), M, TIMBER, w=0.16,
                            y=-K.LIP - 0.02, open=('+y', '-z')))
    for end, x, face in (('L', X0, 'left'), ('R', X1, 'right')):
        pw, pg = A.lattice_window(f'wg{end}', (x, (Y0 + Y1) / 2, 6.1), face, w=0.42, h=0.85, n=2, mc=TRIM, lod=lod)
        P += pw + pg

    # ---- front cross gable: one stucco volume with the asymmetric profile
    prof = [(WX0, 0.0), (WX1, 0.0)]
    xs = [WX1, KINK[0], WAPX, WX0]
    prof += [(x, zu(x)) for x in xs]
    # prism profile must be CCW in XZ: bottom left -> bottom right -> up the right -> apex -> down the left
    P.append(K.prism('wing', prof, Y0 - WY + 0.1, (0, (WY + Y0 + 0.1) / 2, 0), mc=STUCCO, axis='Y'))
    P += K.trim_ring('wplinth', WX0, WX1, WY, Y0 - 0.05, 0.0, 0.62, out=0.05, mc=BRICK, bevel=0 if lod else 0.015,
                     bottom=False)
    # roof: steep left slope, long right slope with a kicked sweep
    ry0, ry1 = WY - 0.32, 6.4
    ov = 0.3
    xl = WX0 - ov
    pts = [(xl, roof_top(xl)), (WAPX, WAPZ), KINK, REND]
    P += A.shed_gable('wroof', xl, KINK[0], WAPX, roof_top(xl), KINK[1], WAPZ, ry0, ry1, thick=THK, mc=ROOF, lod=lod)
    # the low sweep stops where it dives under the main roof
    P += A.shed_gable('wsweep', KINK[0], REND[0], KINK[0], KINK[1], REND[1], KINK[1], ry0, Y0 + 0.62, thick=THK,
                      mc=ROOF, lod=lod)
    if not lod:
        P += barge('wbarge', pts, ry0 - 0.035, lod)
        P.append(K.box('wridge', (0.16, ry1 - ry0, 0.16), (WAPX, (ry0 + ry1) / 2, WAPZ - 0.05), mc=ROOF, bevel=0.02,
                       rot=(0, 45, 0)))
    # half-timbering on the front gable face
    Mf = K.frame((0, WY, 0), 'front')
    P += A.timbers('tf', Mf, zu, WX0 + 0.08, WX1 - 0.08, 3.0, spacing=0.5, girts=(5.3,),
                   braces=((WAPX - 1.25, 3.0, WAPX - 0.45, 5.3), (WAPX + 1.25, 3.0, WAPX + 0.45, 5.3)), lod=lod)
    for i, x in enumerate((WX0 + 0.08, WX1 - 0.08)):
        P.append(A.beam(f'tfc{i}', (x, 0.62), (x, 3.0), Mf, TIMBER, w=0.16, y=-K.LIP - 0.02, open=('+y', '-z')))
    # big leaded window (feature, breakable) + gable window
    pw, pg = A.lattice_window('wfeat', (WIN_X, WY, 1.0), 'front', w=0.52, h=1.4, n=3, mc=TRIM, lod=lod)
    P += pw
    panes += pg
    pw, pg = A.lattice_window('wgable', (WAPX, WY, 3.6), 'front', w=0.45, h=1.1, n=2, mc=TRIM, lod=lod)
    P += pw + pg
    # massive front chimney with pots
    ctop = 9.1
    P += K.chimney('chim', (CHIM_X, WY, 0), 'front', w=1.45, d=0.75, top=ctop, shoulder=2.5, stack_w=1.1, lod=lod)
    for k, dx in enumerate((-0.22, 0.22)):
        P += A.chimney_pot(f'cpot{k}', (CHIM_X + dx, WY - 0.75 / 2 + 0.02, ctop + 0.09 + (0.22 if not lod else 0)), lod=lod)

    # ---- arched entry + brick landing (delivery target) + step
    P += A.arched_door('door', (DOOR_X, WY - 0.06, FLOOR), 'front', w=1.0, spring=1.75, lod=lod)
    lamp_at = (DOOR_X + 0.85, WY, 2.0)
    P += K.lamp('lamp', lamp_at, 'front', mc=TRIM, lod=lod)
    LY0 = 0.3
    P.append(K.box('land', (1.8, WY - LY0, FLOOR), (DOOR_X, (LY0 + WY) / 2, FLOOR / 2), mc=BRICK, bevel=bev, open=('-z', '+y')))
    if not lod:
        P.append(K.box('land_cap', (1.88, WY - LY0 + 0.04, 0.05), (DOOR_X, (LY0 + WY) / 2 - 0.02, FLOOR - 0.02), mc=A.CONCRETE,
                       bevel=0.01, open=('-z', '+y')))
    P.append(K.box('step', (1.3, 0.3, FLOOR / 2), (DOOR_X, LY0 - 0.15, FLOOR / 4), mc=A.CONCRETE, bevel=bev, open=('-z', '+y')))
    P += K.planter('pot', (DOOR_X + 0.75, 0.55, FLOOR), flowers='flower.red', rng=rng, lod=lod)
    P += K.plaque('number', (DOOR_X - 0.75, WY, 1.6), 'front', mc=TRIM, lod=lod)

    # ---- main block front, right of the wing
    pw, pg = A.lattice_window('wfr', (2.0, Y0, 1.0), 'front', w=0.45, h=1.25, n=2, mc=TRIM, lod=lod)
    P += pw + pg
    # sides
    for i, y in enumerate((4.6, 8.8)):
        pw, pg = A.lattice_window(f'wl{i}', (X0, y, 1.0), 'left', w=0.45, h=1.25, n=2, mc=TRIM, lod=lod)
        P += pw + pg
    for i, y in enumerate((4.8, 8.6)):
        pw, pg = A.lattice_window(f'wr{i}', (X1, y, 1.0), 'right', w=0.45, h=1.25, n=2 if i else 1, mc=TRIM, lod=lod)
        P += pw + pg
    P += A.timbers('tfl', K.frame((WX0, (WY + Y0) / 2, 0), 'left'), lambda u: 3.0, -(Y0 - WY) / 2 + 0.1, (Y0 - WY) / 2 - 0.1,
                   2.9, spacing=10, lod=lod)
    # ---- back: door + stoop, windows, a gabled dormer
    P += K.door('backdoor', (1.4, Y1, FLOOR), 'back', w=0.9, color='door.teal', lites=1, mc=TRIM, lod=lod)
    P += K.stoop('stoop', (1.4, Y1, 0), 'back', h=FLOOR, rail=False, mc=TRIM, lod=lod)
    for i, x in enumerate((-4.0, -1.4)):
        pw, pg = A.lattice_window(f'wb{i}', (x, Y1, 1.0), 'back', w=0.45, h=1.25, n=2, mc=TRIM, lod=lod)
        P += pw + pg
    dz = PLATE + gs * 1.6
    P += K.dormer('dorm', (-2.0, Y1 - 1.6, dz), 'back', w=2.0, h=1.3, depth=2.2, pitch=1.3, roof_mc=ROOF, mc=TRIM,
                  siding=STUCCO, win=(1.2, 0.8), lod=lod)
    P += K.dormer('fdorm', (2.0, Y0 + 0.9, PLATE + gs * 0.9), 'front', w=1.3, h=1.25, depth=2.0, pitch=1.5, roof_mc=ROOF,
                  mc=TRIM, siding=STUCCO, win=(0.8, 0.75), lod=lod)

    # ---- planting by the entry and under the feature window
    for i, (x, y, r) in enumerate(((WX0 + 0.5, WY - 0.5, 0.45), (WIN_X + 0.2, WY - 0.45, 0.38), (2.4, Y0 - 0.5, 0.42),
                                   (X1 - 0.3, Y0 - 0.4, 0.36))):
        P += A.shrub(f'shrub{i}', (x, y, 0), r=r, lod=lod)

    info = {'porch': (DOOR_X, 0.5, FLOOR), 'door': (DOOR_X, WY, FLOOR), 'karen': (DOOR_X - 0.55, 0.85, FLOOR),
            'lamp': lamp_at, 'window': (WIN_X, 0.9, 0.0)}
    return P, siding, panes, info


def build(ctx):
    A.prime('siding.cream', 'trim.forest', 'roof.brown')
    info = A.finish(house, ctx.rng)
    gb.anchor('porch', info['porch'])
    gb.anchor('door', info['door'])
    gb.anchor('window', info['window'])
    gb.anchor('mailbox', (2.6, -1.4, 0.0))
    gb.anchor('driveway', (5.0, 0.0, 0.0))
    lx, ly, lz = info['lamp']
    gb.anchor('porchlight', (lx, ly - K.LIP - 0.14, lz))
    gb.anchor('karen', info['karen'])
