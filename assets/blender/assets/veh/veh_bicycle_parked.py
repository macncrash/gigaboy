"""veh_bicycle_parked — a commuter bike on its kickstand, 1.75 x 0.6 x 1.1 m.

Diamond frame in paint slot A (M_CarPaint), swept-back bars with grips, a
black saddle, chrome fenders, a wicker basket (a bag and flowers in it) on the front with a bell on
the bars, chainring and pedals, and a kickstand on the +X side. Leans
nowhere; parked against a fence, outside a porch or at the corner shop.
Wheels are rigid nodes `wheel_front` / `wheel_rear` spinning about local X.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'prop'))
from gb import mesh, kit_vehicle as kv  # noqa: E402
import _b6d_bike as bk  # noqa: E402
import _b6d_kit as b  # noqa: E402
import _b6d_car as C  # noqa: E402

PAINT = 'door.red'
FRAME = ('M_CarPaint', PAINT)
WIRE = ('M_Base', 'metal.chrome')
WICKER = ('M_Base', 'wood.natural')


def build(ctx):
    F, W = bk.bike('bike', FRAME, wheels=True, stand=True, fenders=True, segs=16)
    # wire basket on a little rack over the front wheel + a bell
    by, bz = -0.58, 0.88
    F.append(b.bx('basket_floor', (0.3, 0.24, 0.015), (0, by, bz), WICKER, bevel=0))
    for sx in (1, -1):
        F.append(b.bx(f'basket_side{sx}', (0.012, 0.24, 0.2), (sx * 0.15, by, bz + 0.1), WICKER, bevel=0))
    for sy in (1, -1):
        F.append(b.bx(f'basket_end{sy}', (0.3, 0.012, 0.2), (0, by + sy * 0.12, bz + 0.1), WICKER, bevel=0))
    F.append(b.bx('basket_rim', (0.32, 0.26, 0.02), (0, by, bz + 0.2), ('M_Base', 'foliage.bark'), bevel=0))
    F.append(b.bx('bag', (0.22, 0.17, 0.1), (0.0, by, bz + 0.16), ('M_Base', 'cloth.denim'), bevel=0.01))
    F.append(b.lump(ctx, 'flowers', (0.06, by + 0.02, bz + 0.26), 0.08, color='flower.yellow', segs=5, rings=3))
    F.append(b.tube('basket_stay', [(0, by + 0.1, bz), (0, -0.53, 0.45)], 0.008, WIRE, n=3))
    F.append(b.cy('bell', 0.025, 0.02, (0.12, -0.36, 1.01), WIRE, segs=6))
    C.finish(F, collider=((0, 0, 0.55), (0.3, 0.88, 0.55)))
    for name, parts, y in (('wheel_front', W['front'], bk.AX_F), ('wheel_rear', W['rear'], bk.AX_R)):
        b.k.stable_normals(parts)
        C.gb.ao.bake(parts, ground=False, dist=0.2, strength=0.4)
        kv.join(parts, name, pivot=(0, y, bk.R))
