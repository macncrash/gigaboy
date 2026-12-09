"""house_victorian_a — Queen Anne showpiece.

Two storeys plus attic. A steep front-gabled block on the left (fish-scale
shingles, king-post truss and pendant in the gable, a two-storey canted bay
whose ground-floor glass is the breakable `window_pane`), a recessed hipped
section on the right with the front door, an octagonal corner turret with a
tall cone roof and finial, and a wraparound porch (turned posts, scroll
brackets, balusters) that runs across the front and down the right side
around the turret. Brick chimney through the hipped roof. No driveway.
"""
import os
import sys
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a3_kit as V  # noqa: E402

FLOOR, F2, PLATE = 0.51, 3.41, 6.3
# left block (front gable) and right block (hip)
GX0, GX1, GY0 = -4.6, -0.4, 1.9
RX1, RY0 = 2.6, 3.0
Y1 = 11.0
GRIDGE, RRIDGE = 10.0, 8.1
TURRET_C, TURRET_R = (RX1, RY0), 1.25
TURRET_TOP, TURRET_APEX = 7.6, 11.6
BAY_X, BAY_W, BAY_D = -2.5, 3.0, 0.62
DOOR_X = 0.45
PORCH_Y, PORCH_X = 0.7, 4.9      # porch deck front edge / side edge
POST_Y, POST_X = 0.85, 4.75      # post lines
BEAM_Z = FLOOR + 2.55
SILL1, SILL2 = FLOOR + 0.62, F2 + 0.7
ROOF_SLATE = ('M_Roof', 'roof.slate')


def footprint():
    return [(GX0, GY0), (GX1, GY0), (GX1, RY0), (RX1, RY0), (RX1, Y1), (GX0, Y1)]


def walls(lod):
    P, sid = [], []
    fp = footprint()
    s = V.siding_poly('walls', fp, 0.55, PLATE, board=0.28, lod=lod)
    P += s
    sid += s
    P += V.ring_poly('found', fp, 0.0, 0.58, 0.06, K.BRICK, bevel=0 if lod else 0.02, bottom=False)
    if not lod:
        P += V.ring_poly('belt', fp, F2 - 0.12, F2 + 0.06, 0.04, bevel=0.01)
        P += V.ring_poly('frieze', fp, PLATE - 0.32, PLATE, 0.035, bevel=0.01)
        P += V.ring_poly('water', fp, 0.55, 0.68, 0.05, bevel=0)
    P += V.corner_posts('corner', fp, 0.58, PLATE, idx=(0, 1, 4, 5), lod=lod)
    return P, sid


def roofs(lod):
    P, sid, fs = [], [], []
    g = K.gable_roof('groof', GX0, GX1, GY0, Y1, PLATE, GRIDGE, axis='Y', eave=0.42, rake=0.6, thick=0.14,
                     mc=ROOF_SLATE, ends=('lo', 'hi'), fill=False, tails=0, brackets=False, vent=False, lod=lod)
    P += g
    sid += [o for o in g if '_gable_' in o.name]
    P += K.hip_roof('rroof', GX1, RX1, RY0, Y1, PLATE, RRIDGE, eave=0.42, thick=0.12, mc=ROOF_SLATE, lod=lod)
    # front gable: fish-scale shingles, attic window, king-post truss, pendant
    cx, hw = (GX0 + GX1) / 2, (GX1 - GX0) / 2
    H = GRIDGE - 0.14 - PLATE
    F = K.frame((cx, GY0, 0), 'front')
    attic = (0.75, 0.95, PLATE + 0.55)                   # w, h, sill
    if not lod:
        top = lambda x: PLATE + H * (1 - abs(x) / hw) - 0.08   # noqa: E731
        fs += V.fishscale('scales', F, PLATE + 0.24, top, (-hw, hw), sw=0.36, rh=0.27, segs=3,
                          holes=[(-attic[0] / 2 - 0.16, attic[0] / 2 + 0.16, attic[2] - 0.3, attic[2] + attic[1] + 0.3)])
        P += fs
        P += [K.box('gbelt', (2 * hw + 0.1, 0.07, 0.12), (0, -K.LIP - 0.03, PLATE + 0.2), F, K.TRIM, bevel=0.01, open=('+y',))]
        # king-post truss under the apex + pendant
        zc = GRIDGE - 1.25
        wc = 2 * hw * (GRIDGE - 0.14 - zc) / H
        P += [K.box('collar', (wc, 0.1, 0.13), (0, -0.55, zc), F, K.TRIM, bevel=0.012),
              K.box('kingpost', (0.12, 0.1, GRIDGE - zc - 0.1), (0, -0.55, (GRIDGE + zc) / 2 - 0.05), F, K.TRIM, bevel=0.012),
              K.cyl('pendant', 0.08, 0.5, (0, -0.55, zc - 0.25), F, K.TRIM, segs=6, r_top=0.02, rot=(180, 0, 0))]
        for sd in (-1, 1):
            P.append(K.box(f'strut{sd}', (0.08, 0.08, 0.9), (sd * wc * 0.22, -0.55, zc + 0.36), F, K.TRIM,
                           rot=(0, sd * 50, 0)))
    P += K.window('attic', (cx, GY0, attic[2]), 'front', w=attic[0], h=attic[1], upper=0, meeting=0, lod=lod)
    # chimney through the hip roof
    cxm, cym = 1.4, 8.6
    P.append(K.box('chim', (0.7, 0.55, 4.6), (cxm, cym, 6.4 + 2.3), mc=K.BRICK, bevel=0 if lod else 0.02, open=('-z',)))
    if not lod:
        P += [K.box('chim_corbel', (0.84, 0.69, 0.14), (cxm, cym, 10.55), mc=K.BRICK, bevel=0.015),
              K.box('chim_crown', (0.9, 0.75, 0.08), (cxm, cym, 10.74), mc=K.CONCRETE, bevel=0.015)]
        for k in (-1, 1):
            P.append(K.box(f'chim_pot{k}', (0.2, 0.2, 0.3), (cxm + k * 0.17, cym, 10.9), mc=('M_Brick', 'roof.terracotta'),
                           bevel=0.012, open=('-z',)))
    return P, sid, fs


def turret(lod):
    P, sid = [], []
    pts = V.ngon(TURRET_C, TURRET_R, 8, 22.5)
    s = V.siding_poly('tur_walls', pts, 0.55, 6.3, board=0.33, lod=lod)
    P += s
    sid += s
    P += V.ring_poly('tur_found', pts, 0.0, 0.58, 0.06, K.BRICK, bevel=0 if lod else 0.02, bottom=False)
    # shingled top stage
    stage = V.siding_poly('tur_stage', pts, 6.3, TURRET_TOP, board=0.6, lip=0.0, lod=1)
    P += stage
    sid += stage
    fs = []
    for i in range(8):
        a, b = pts[i], pts[(i + 1) % 8]
        ang = V.face_angle(a, b)
        m = V.along(a, b, 0.5)
        ln = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
        outside = m[0] > RX1 + 0.05 or m[1] < RY0 - 0.05
        front_ish = abs(ang) < 50
        if not lod:
            F = K.frame((m[0], m[1], 0), ang)
            fs += V.fishscale(f'tur_fs{i}', F, 6.48, lambda x: TURRET_TOP - 0.05, (-ln / 2 - 0.02, ln / 2 + 0.02),
                              sw=ln / 2 + 0.02, rh=0.27, segs=3)
        if outside:
            for k, sill in enumerate((SILL1, SILL2)):
                if k == 0 and not front_ish:
                    continue
                P += V.window(f'tur_w{k}{i}', (m[0], m[1], sill), ang, w=0.52, h=1.5, lod=lod)
    P += fs
    if not lod:
        P += V.ring_poly('tur_belt', pts, F2 - 0.12, F2 + 0.06, 0.04, bevel=0)
        P += V.ring_poly('tur_frieze', pts, 6.1, 6.42, 0.05, bevel=0)
    P += V.ring_poly('tur_cornice', pts, TURRET_TOP - 0.06, TURRET_TOP + 0.12, 0.12, bevel=0)
    P += V.pyramid('tur_roof', pts, TURRET_TOP + 0.1, TURRET_APEX, overhang=0.32, thick=0.12, mc=ROOF_SLATE,
                   centre=TURRET_C, lod=lod)
    P += V.finial('tur_finial', (TURRET_C[0], TURRET_C[1], TURRET_APEX - 0.12), h=0.85, lod=lod)
    return P, sid, fs


def bay(lod):
    P, sid = [], []
    parts, panes = V.bay_stack('bay', BAY_X, GY0, BAY_W, BAY_D, 0.55, (SILL1, SILL2), 6.0, win=(1.55, 0.9),
                               panel=K.TRIM, lod=lod)
    sid += [o for o in parts if o.name.startswith('bay_wall')]
    P += parts
    pts = V.bay_outline(BAY_X, GY0, BAY_W, BAY_D)
    P += V.ring_poly('bay_found', pts, 0.0, 0.58, 0.06, K.BRICK, bevel=0 if lod else 0.02, bottom=False, closed=False)
    P += V.ring_poly('bay_cornice', pts, 5.75, 6.02, 0.07, bevel=0 if lod else 0.012, closed=False)
    if not lod:
        P += V.ring_poly('bay_water', pts, 0.55, 0.68, 0.05, bevel=0.01, closed=False)
        # brackets under the cornice at the two front corners
        for i, ang in ((1, -45), (2, 45)):
            P += V.cornice_brackets(f'bay_br{i}', pts[i], pts[i], 5.75, 1, ang, size=(0.12, 0.35))
    return P, sid, panes


def porch(lod):
    P = []
    bev = 0 if lod else 0.015
    # deck: L-shape = front run + side run, brick skirt + wood deck
    runs = [((GX1, PORCH_Y), (PORCH_X, RY0)), ((RX1, RY0), (PORCH_X, 6.5))]
    for i, ((x0, y0), (x1, y1)) in enumerate(runs):
        P.append(K.box(f'p_base{i}', (x1 - x0, y1 - y0, FLOOR - 0.06), ((x0 + x1) / 2, (y0 + y1) / 2, (FLOOR - 0.06) / 2),
                       mc=K.BRICK, bevel=bev, open=('-z',)))
        P.append(K.box(f'p_deck{i}', (x1 - x0 + 0.06, y1 - y0 + 0.06, 0.06), ((x0 + x1) / 2, (y0 + y1) / 2, FLOOR - 0.03),
                       mc=K.DECK, bevel=0 if lod else 0.012, open=('-z',)))
    # steps (two treads) down to the walk, flanked by cheek walls
    sw = 1.2
    for k, (ya, yb, z) in enumerate(((0.35, PORCH_Y, 0.34), (0.0, 0.35, 0.17))):
        P.append(K.box(f'p_step{k}', (sw, yb - ya + 0.02, z), (DOOR_X, (ya + yb) / 2, z / 2), mc=K.DECK if k == 0 else K.CONCRETE,
                       bevel=bev, open=('-z',)))
    if not lod:
        for k in (-1, 1):
            P.append(K.box(f'p_cheek{k}', (0.16, PORCH_Y, FLOOR - 0.02), (DOOR_X + k * (sw / 2 + 0.08), PORCH_Y / 2, (FLOOR - 0.02) / 2),
                           mc=K.BRICK, bevel=0.012, open=('-z',)))
        P.append(K.box('p_mat', (0.9, 0.5, 0.025), (DOOR_X, 2.3, FLOOR + 0.012), mc=('M_Base', 'wood.natural'), bevel=0.008,
                       open=('-z',)))
    # posts: front line then the side line
    front = [GX1 + 0.12, DOOR_X + sw / 2 + 0.15, 2.95, POST_X]
    side = [3.4, 6.35]
    posts = [(x, POST_Y) for x in front] + [(POST_X, y) for y in side]
    for i, at in enumerate(posts):
        P += V.turned_post(f'p_post{i}', at, FLOOR, BEAM_Z, lod=lod)
    # beams
    bh = 0.26
    P.append(K.box('p_beamF', (POST_X - GX1, 0.16, bh), ((GX1 + POST_X) / 2, POST_Y, BEAM_Z + bh / 2), mc=K.TRIM, bevel=bev))
    P.append(K.box('p_beamS', (0.16, 6.5 - POST_Y, bh), (POST_X, (POST_Y + 6.5) / 2, BEAM_Z + bh / 2), mc=K.TRIM, bevel=bev))
    # brackets at the post tops along the beams + spindle frieze
    if not lod:
        for i, (x, y) in enumerate(posts):
            if y == POST_Y:
                for fl in (False, True):
                    if (x <= front[0] and fl) or (x >= POST_X and not fl):
                        continue
                    P += V.bracket(f'p_br{i}{int(fl)}', (x + (-0.09 if fl else 0.09), y, BEAM_Z), 'front', size=0.42, flip=fl)
            if x == POST_X:
                for fl in (False, True):
                    if (y <= POST_Y and fl) or (y >= 6.3 and not fl):
                        continue
                    P += V.bracket(f'p_bs{i}{int(fl)}', (x, y + (-0.09 if fl else 0.09), BEAM_Z), 'right', size=0.42, flip=fl)
    # rails with balusters between posts (gap at the steps)
    rail_h = 0.82
    spans = []
    for a, b in zip(posts[:len(front)], posts[1:len(front)]):
        if a[0] < DOOR_X < b[0]:
            continue
        spans.append((a, b))
    spans += [((POST_X, POST_Y), posts[len(front)]), (posts[len(front)], posts[len(front) + 1])]
    spans.append(((front[0], POST_Y), (front[0], GY0)))      # short return against the gable block
    for r, (a, b) in enumerate(spans):
        ax, ay = a
        bx, by = b
        if ax == bx:
            ay, by = ay + 0.1, by - 0.1
        else:
            ax, bx = ax + 0.1, bx - 0.1
        ln = max(abs(bx - ax), abs(by - ay))
        alx = abs(bx - ax) > abs(by - ay)
        mx, my = (ax + bx) / 2, (ay + by) / 2
        P.append(K.box(f'p_rail{r}', (ln, 0.1, 0.07) if alx else (0.1, ln, 0.07), (mx, my, FLOOR + rail_h), mc=K.TRIM,
                       open=('-x', '+x') if alx else ('-y', '+y')))
        if lod:
            continue
        P.append(K.box(f'p_brail{r}', (ln, 0.07, 0.06) if alx else (0.07, ln, 0.06), (mx, my, FLOOR + 0.1), mc=K.TRIM))
        n = max(1, int(ln / 0.2))
        for i in range(n):
            t = (i + 0.5) / n
            P.append(K.cyl(f'p_bal{r}_{i}', 0.03, rail_h - 0.17, (ax + (bx - ax) * t, ay + (by - ay) * t, FLOOR + 0.13 + (rail_h - 0.17) / 2),
                           mc=K.TRIM, segs=4, open=('-z', '+z'), rot=(0, 0, 45)))
    # wraparound roof with a hip at the corner
    e = 0.3
    zl = BEAM_Z + bh + 0.06
    d = RY0 - (POST_Y - e)
    outer = [(GX1 - 0.1, POST_Y - e), (POST_X + e, POST_Y - e), (POST_X + e, 6.5 + e)]
    inner = [(GX1 - 0.1, RY0), (POST_X + e - d, RY0), (POST_X + e - d, 6.5 + e)]
    P += V.porch_roof('p_roof', outer, inner, zl, zl + d * 0.34, thick=0.12, mc=ROOF_SLATE, lod=lod)
    info = {'karen': (3.5, 1.35, FLOOR)}
    return P, info


def front_details(lod):
    P = []
    P += K.door('door', (DOOR_X, RY0, FLOOR), 'front', w=0.95, h=2.15, color='door.teal', lites=1, lod=lod)
    lamp_at = (1.25, RY0, FLOOR + 2.0)
    P += K.lamp('lamp', lamp_at, 'front', lod=lod)
    P += K.plaque('number', (DOOR_X, RY0, FLOOR + 2.55), 'front', lod=lod)
    for k, fl in ((1, 'flower.pink'),):
        P += K.planter(f'pot{k}', (DOOR_X + k * 0.68, 0.3, FLOOR - 0.02), flowers=fl, lod=lod)
    # upper front window over the door (right block)
    P += V.window('winF2', (DOOR_X, RY0, SILL2), 'front', w=0.85, h=1.5, mullion=True, lod=lod)
    return P, lamp_at


def side_back(lod):
    P = []
    # left side of the gable block: 3 + 3 windows
    for i, y in enumerate((3.4, 6.2, 9.0)):
        for k, sill in enumerate((SILL1, SILL2)):
            P += V.window(f'winL{k}{i}', (GX0, y, sill), 'left', w=0.85, h=1.5, mullion=i != 1, lod=lod)
    # right side of the hip block, past the porch
    for i, y in enumerate((7.6, 9.8)):
        for k, sill in enumerate((SILL1, SILL2)):
            if i == 0 and k == 0:
                continue
            P += V.window(f'winR{k}{i}', (RX1, y, sill), 'right', w=0.85, h=1.5, lod=lod)
    P += V.window('winR05', (RX1, 5.4, SILL2), 'right', w=0.85, h=1.5, lod=lod)
    # back
    P += K.door('backdoor', (1.1, Y1, FLOOR), 'back', w=0.9, color='door.red', lites=1, lod=lod)
    P += K.stoop('stoop', (1.1, Y1, 0), 'back', h=FLOOR, rail=False, lod=lod)
    for i, x in enumerate((-3.6, -1.5)):
        for k, sill in enumerate((SILL1, SILL2)):
            if i == 1 and k == 0:
                continue
            P += V.window(f'winB{k}{i}', (x, Y1, sill), 'back', w=0.85, h=1.5, lod=lod)
    P += V.window('winB12', (1.1, Y1, SILL2), 'back', w=0.85, h=1.5, lod=lod)
    # back gable vent
    if not lod:
        P += K._vent('bvent', K.frame(((GX0 + GX1) / 2, Y1, PLATE + 1.4), 'back'), 0.6, 0.45)
    return P


def house(lod, rng=None):
    P, sid, scales = [], [], []
    for fn in (walls,):
        p, s = fn(lod)
        P += p
        sid += s
    for fn in (roofs, turret):
        p, s, f = fn(lod)
        P += p
        sid += s
        scales += f
    p, s, panes = bay(lod)
    P += p
    sid += s
    p, info = porch(lod)
    P += p
    p, lamp_at = front_details(lod)
    P += p
    P += side_back(lod)
    return P, sid + scales, panes, info, lamp_at


def build(ctx):
    P0, sid0, panes, info, lamp_at = house(0, ctx.rng)
    V.report(P0)
    K.bake_ao(P0 + panes, siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane = mesh.join(panes, 'window_pane')
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c

    P1, sid1, panes1, _, _ = house(1)
    K.bake_ao(P1 + panes1, siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True

    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)}')

    gb.anchor('porch', (DOOR_X, 0.55, 0.34))
    gb.anchor('door', (DOOR_X, RY0, FLOOR))
    gb.anchor('window', (BAY_X, GY0 - BAY_D, 0.0))
    gb.anchor('mailbox', (3.4, -1.4, 0.0))
    gb.anchor('porchlight', (lamp_at[0], lamp_at[1] - K.LIP - 0.14, lamp_at[2]))
    gb.anchor('karen', info['karen'])
