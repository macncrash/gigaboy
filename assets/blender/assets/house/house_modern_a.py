"""house_modern_a — a contemporary two-volume box. No pitched roof anywhere.

A smooth one-storey volume (7.2 x 7.5, flat roof with a parapet) and an
offset upper volume clad in vertical wood boards inside a white frame
(8.6 x 6.4) that cantilevers 4.4 m over an open carport on the right. A
floor-to-ceiling glass wall (the breakable `window_pane`) on the left, a
recessed entry with an accent-painted reveal under a thin flat canopy, one
long concrete step brought forward to the lot line, a low planter wall with
grasses, solar panels on the upper roof.

Paint A = the entry reveal accent, B = the smooth volumes and frame (white by
default), C = the flat roof membranes.
"""
import os
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a9_kit as A  # noqa: E402

ACCENT = ('M_Siding', 'siding.sky')
BODY = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.charcoal')
CLAD = ('M_Wood', 'wood.natural')
BATTEN = ('M_Wood', 'wood.deck')
CONC = ('M_Base', 'concrete.sidewalk')
DARKC = ('M_Base', 'concrete.foundation')
INK = A.INK

AX0, AX1, AY0, AY1, AH = -6.0, 1.2, 3.0, 10.5, 3.2          # ground volume
BX0, BX1, BY0, BY1, BZ0, BZ1 = -3.0, 5.6, 2.2, 8.6, 3.2, 6.3   # upper volume
GX0, GX1 = -5.75, -2.45                                       # glass wall
RX0, RX1, RY = -1.7, 0.5, 4.2                                 # entry recess
STEP_Z = 0.16
DOOR_X = (RX0 + RX1) / 2
T = 0.25                                                      # wall thickness


def wbox(name, x0, x1, y0, y1, z0, z1, mc, bev=0.0, open=()):
    return K.box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), mc=mc, bevel=bev, open=open)


def battens(name, face, u0, u1, fixed, z0, z1, skip, spacing=0.3, lod=0):
    """Vertical boards on a face of the upper volume. face: 'front' (y =
    fixed, u = x), 'back', 'left' (x = fixed, u = y), 'right'."""
    if lod:
        return []
    p = []
    n = int((u1 - u0) / spacing)
    for i in range(n + 1):
        u = u0 + 0.12 + i * (u1 - u0 - 0.24) / n
        if any(a - 0.12 <= u <= b + 0.12 for a, b in skip):
            continue
        zc, h = (z0 + z1) / 2, z1 - z0
        if face in ('front', 'back'):
            sy = -1 if face == 'front' else 1
            p.append(K.box(f'{name}{i}', (0.07, 0.05, h), (u, fixed + sy * 0.025, zc), mc=BATTEN,
                           open=('+y' if sy < 0 else '-y', '+z', '-z')))
        else:
            sx = -1 if face == 'left' else 1
            p.append(K.box(f'{name}{i}', (0.05, 0.07, h), (fixed + sx * 0.025, u, zc), mc=BATTEN,
                           open=('+x' if sx < 0 else '-x', '+z', '-z')))
    return p


def house(lod, rng=None):
    P, siding, panes = [], [], []
    bev = 0 if lod else 0.02

    # ---- ground volume: walls as solid pieces so the front can open up
    P.append(wbox('aL', AX0, AX0 + T, AY0, AY1, 0, AH, BODY, bev, open=('-z', '+z')))
    P.append(wbox('aB', AX0, AX1, AY1 - T, AY1, 0, AH, BODY, bev, open=('-z', '+z')))
    P.append(wbox('aR', AX1 - T, AX1, AY0, AY1, 0, AH, BODY, bev, open=('-z', '+z')))
    P.append(wbox('aP1', AX0, GX0, AY0, AY0 + T, 0, AH, BODY, bev, open=('-z', '+z')))
    P.append(wbox('aP2', GX1, RX0, AY0, AY0 + T, 0, AH, BODY, bev, open=('-z', '+z')))
    P.append(wbox('aP3', RX1, AX1, AY0, AY0 + T, 0, AH, BODY, bev, open=('-z', '+z')))
    P.append(wbox('aGh', GX0, GX1, AY0, AY0 + T, 2.9, AH, BODY, bev, open=('+z',)))
    P.append(wbox('aGs', GX0, GX1, AY0, AY0 + T, 0, 0.2, DARKC, bev, open=('-z',)))
    P.append(wbox('aRh', RX0, RX1, AY0, AY0 + T, 2.6, AH, BODY, bev, open=('+z',)))
    # plinth shadow line all round
    if not lod:
        P += K.trim_ring('aplinth', AX0, AX1, AY0, AY1, 0.0, 0.14, out=0.015, mc=DARKC, bevel=0, bottom=False)
    # glass wall (feature window)
    fr, gl = A.flush_window('gwall', ((GX0 + GX1) / 2, AY0 + 0.02, 0.2), 'front', GX1 - GX0 - 0.14, 2.62, mullions=3,
                            transom=2.1, lod=lod)
    P += fr
    panes += gl
    # recess: accent reveal, ceiling, door with a glass sidelight
    P.append(wbox('rL', RX0, RX0 + 0.12, AY0 + T, RY, 0, 2.6, ACCENT, open=('-z', '+z')))
    P.append(wbox('rR', RX1 - 0.12, RX1, AY0 + T, RY, 0, 2.6, ACCENT, open=('-z', '+z')))
    P.append(wbox('rB', RX0, RX1, RY, RY + 0.12, 0, 2.6, ACCENT, open=('-z', '+z', '+y')))
    P.append(wbox('rC', RX0, RX1, AY0, RY, 2.55, 2.62, BODY, open=('+z',)))
    dw, dh = 1.0, 2.3
    dx = DOOR_X - 0.35
    P.append(K.box('door', (dw, 0.06, dh), (dx, RY - 0.03, STEP_Z + dh / 2), mc=INK, bevel=bev, open=('+y',)))
    if not lod:
        P.append(K.box('door_bar', (0.05, 0.08, 1.2), (dx + dw / 2 - 0.15, RY - 0.1, STEP_Z + 1.05), mc=A.STEEL, bevel=0.01))
        for k in (-1, 1):
            P.append(K.box(f'door_bb{k}', (0.03, 0.06, 0.03), (dx + dw / 2 - 0.15, RY - 0.05, STEP_Z + 1.05 + k * 0.5), mc=A.STEEL))
    P.append(K.box('sidelite', (0.5, 0.03, dh), (dx + dw / 2 + 0.33, RY - 0.02, STEP_Z + dh / 2), mc=A.GLASS, open=('+y',)))
    P.append(K.box('sidelite_f', (0.06, 0.08, dh), (dx + dw / 2 + 0.05, RY - 0.04, STEP_Z + dh / 2), mc=INK, open=('+y',)))
    lamp_at = (RX0 + 0.06, AY0 + 0.9, 2.0)
    if not lod:
        # slim wall sconce on the reveal (faces into the recess)
        P.append(K.box('sconce', (0.08, 0.12, 0.42), (RX0 + 0.16, AY0 + 0.9, 2.0), mc=INK, bevel=0.01))
        P.append(K.box('sconce_g', (0.04, 0.08, 0.32), (RX0 + 0.21, AY0 + 0.9, 2.0), mc=('M_Glass', 'glass.lit')))
        # big house number on the pier
        for i in range(3):
            P.append(K.box(f'num{i}', (0.05 if i == 0 else 0.14, 0.03, 0.3), (GX1 + 0.2 + i * 0.2, AY0 - 0.015, 2.3),
                           mc=INK, open=('+y',)))
    # thin flat canopy blade over the entry
    P.append(wbox('canopy', RX0 - 0.45, RX1 + 0.45, 1.1, AY0, 2.62, 2.74, BODY, bev, open=('+y',)))

    # ---- the long step: one concrete slab from the door to the lot line
    P.append(wbox('step', DOOR_X - 1.3, DOOR_X + 1.3, 0.1, RY, 0.04, STEP_Z, CONC, bev, open=('-z', '+y')))
    P.append(wbox('step_sh', DOOR_X - 1.22, DOOR_X + 1.22, 0.18, RY, 0.0, 0.05, INK, open=('-z', '+y', '+z')))

    # ---- ground roof: deck + parapet
    P += A.flat_roof('aroof', AX0, AX1, AY0, AY1, AH, edge=BODY, roof=ROOF, parapet=0.4, lod=lod)

    # ---- upper volume: white frame (floor band + roof slab), wood box between
    P.append(wbox('bFloor', BX0, BX1, BY0, BY1, BZ0, BZ0 + 0.32, BODY, bev))
    P.append(wbox('bRoof', BX0 - 0.12, BX1 + 0.12, BY0 - 0.12, BY1 + 0.12, BZ1 - 0.3, BZ1, BODY, bev, open=('+z',)))
    P.append(wbox('bDeck', BX0 - 0.02, BX1 + 0.02, BY0 - 0.02, BY1 + 0.02, BZ1 - 0.01, BZ1 + 0.03, ROOF, open=('-z',)))
    P += A.plain_walls('bWalls', BX0 + 0.05, BX1 - 0.05, BY0 + 0.05, BY1 - 0.05, BZ0 + 0.32, BZ1 - 0.3, CLAD)
    # windows (dark frames) + the battens that dodge them
    wz0 = BZ0 + 0.32
    wins = {'front': [], 'back': [], 'left': [], 'right': []}

    def win(name, face, u, w, sill, h, mull=0):
        if face == 'front':
            at = (u, BY0 + 0.05, sill)
        elif face == 'back':
            at = (u, BY1 - 0.05, sill)
        elif face == 'left':
            at = (BX0 + 0.05, u, sill)
        else:
            at = (BX1 - 0.05, u, sill)
        fr, gl = A.flush_window(name, at, face, w, h, mullions=mull, lod=lod)
        wins[face].append((u - w / 2, u + w / 2))
        return fr + gl

    P += win('wf0', 'front', -0.85, 3.4, 4.0, 1.25, 2)
    P += win('wf1', 'front', 3.7, 2.4, 3.85, 1.85, 1)
    P += win('wr0', 'right', 4.2, 0.6, 3.75, 2.0)
    P += win('wr1', 'right', 6.8, 0.6, 3.75, 2.0)
    P += win('wl0', 'left', 5.4, 1.6, 4.0, 1.3, 1)
    P += win('wb0', 'back', -1.0, 2.2, 4.0, 1.3, 1)
    P += win('wb1', 'back', 3.2, 1.2, 4.0, 1.3)
    # 'back'/'left' faces run with u reversed in the viewer's frame; skips are world coordinates
    P += battens('btF', 'front', BX0 + 0.05, BX1 - 0.05, BY0 + 0.05, wz0, BZ1 - 0.3, wins['front'], lod=lod)
    P += battens('btB', 'back', BX0 + 0.05, BX1 - 0.05, BY1 - 0.05, wz0, BZ1 - 0.3, wins['back'], lod=lod)
    P += battens('btL', 'left', BY0 + 0.05, BY1 - 0.05, BX0 + 0.05, wz0, BZ1 - 0.3, wins['left'], lod=lod)
    P += battens('btR', 'right', BY0 + 0.05, BY1 - 0.05, BX1 - 0.05, wz0, BZ1 - 0.3, wins['right'], lod=lod)

    # ---- carport under the cantilever: slab, back store wall with a door
    P.append(wbox('cport', AX1, BX1, BY0, BY1, 0.0, 0.05, CONC, open=('-z',)))
    P.append(wbox('store', AX1, BX1, BY1 - 0.9, BY1, 0.0, BZ0, BODY, bev, open=('-z', '+z')))
    P.append(K.box('sdoor', (0.9, 0.05, 2.1), (3.6, BY1 - 0.92, 1.1), mc=INK, open=('+y',)))
    # horizontal-slat privacy screen closing the back half of the carport side
    P.append(wbox('scrpost0', BX1 - 0.18, BX1 - 0.06, 5.3, 5.42, 0.0, BZ0, A.STEEL, open=('-z', '+z')))
    for i in range(12 if not lod else 0):
        z = 0.25 + i * 0.24
        P.append(wbox(f'slat{i}', BX1 - 0.16, BX1 - 0.08, 5.42, BY1 - 0.9, z, z + 0.14, BATTEN, open=('-x',)))
    if lod:
        P.append(wbox('screen', BX1 - 0.16, BX1 - 0.08, 5.42, BY1 - 0.9, 0.25, 2.97, BATTEN, open=('-x',)))
    # side door from the carport into the house
    P.append(K.box('kdoor', (0.05, 0.9, 2.1), (AX1 + 0.02, 6.2, 1.1), mc=INK, open=('-x',)))
    if not lod:
        P.append(K.box('kdoor_l', (0.12, 0.2, 0.2), (AX1 + 0.08, 5.5, 2.35), mc=('M_Glass', 'glass.lit'), bevel=0.01))

    # ---- ground volume: other windows + a wide slider at the back
    for i, y in enumerate((5.0, 8.2)):
        fr, gl = A.flush_window(f'gl{i}', (AX0, y, 0.5), 'left', 0.5, 2.2, lod=lod)
        P += fr + gl
    fr, gl = A.flush_window('gb0', (-3.4, AY1, 0.12), 'back', 3.0, 2.35, mullions=1, lod=lod)
    P += fr + gl
    fr, gl = A.flush_window('gb1', (-0.2, AY1, 1.0), 'back', 1.2, 1.2, lod=lod)
    P += fr + gl
    fr, gl = A.flush_window('gr0', (AX1, 4.0, 1.0), 'right', 0.5, 1.4, lod=lod)
    P += fr + gl

    # ---- solar panels on the upper roof
    for r in range(2):
        for c in range(3):
            x = -1.6 + c * 1.15
            y = 4.4 + r * 1.9
            P.append(K.box(f'pv{r}{c}', (1.05, 1.7, 0.06), (x, y, BZ1 + 0.2), mc=('M_Glass', 'glass.dark'),
                           bevel=0 if lod else 0.01, rot=(-12, 0, 0)))
            if not lod:
                P.append(K.box(f'pvleg{r}{c}', (0.6, 0.06, 0.3), (x, y + 0.6, BZ1 + 0.15), mc=A.STEEL, open=('-z',)))

    # ---- low planter wall with grasses
    PX0, PX1, PY0, PY1 = -5.9, -2.2, 0.85, 1.45
    P.append(wbox('planter', PX0, PX1, PY0, PY1, 0, 0.6, BODY, bev, open=('-z',)))
    P.append(wbox('soil', PX0 + 0.08, PX1 - 0.08, PY0 + 0.08, PY1 - 0.08, 0.55, 0.62, ('M_Base', 'foliage.mulch'), open=('-z',)))
    if not lod:
        for i in range(7):
            x = PX0 + 0.35 + i * (PX1 - PX0 - 0.7) / 6
            h = 0.55 + 0.25 * ((i * 37) % 5) / 4
            col = 'foliage.lime' if i % 2 else 'foliage.pine'
            o = mesh.cyl(f'grass{i}', 0.24, h, (x, (PY0 + PY1) / 2, 0.6 + h / 2), mat='M_Base', color=col, segs=5,
                         radius_top=0.02)
            P.append(mesh.finalize(o, bevel=0, sharp_deg=60))
    for i, (x, y, r) in enumerate(((AX0 + 0.5, 2.4, 0.45), (-2.6, 2.4, 0.35), (AX1 - 0.3, 2.5, 0.3))):
        P += A.shrub(f'shrub{i}', (x, y, 0), r=r, lod=lod)

    info = {'porch': (DOOR_X, 0.45, STEP_Z), 'door': (dx, RY - 0.06, STEP_Z), 'karen': (DOOR_X + 0.6, 1.8, STEP_Z),
            'lamp': lamp_at, 'window': ((GX0 + GX1) / 2, 2.0, 0.0)}
    return P, siding, panes, info


def build(ctx):
    A.prime('siding.sky', 'trim.white', 'roof.charcoal')
    info = A.finish(house, ctx.rng)
    gb.anchor('porch', info['porch'])
    gb.anchor('door', info['door'])
    gb.anchor('window', info['window'])
    gb.anchor('mailbox', (-3.4, -1.4, 0.0))
    gb.anchor('driveway', (3.4, 0.0, 0.0))
    gb.anchor('porchlight', (RX0 + 0.25, AY0 + 0.9, 2.0))
    gb.anchor('karen', info['karen'])
