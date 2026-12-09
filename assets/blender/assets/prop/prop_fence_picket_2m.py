"""prop_fence_picket_2m — one 2.0 m run of white picket fence.

Runs along X, origin at the centre of the run on the ground, pickets face
-Y (the street) with the rails behind them. One post at the run's -X end
(x = -1.0), so runs tile end to end: the next run's post closes this one.
"""
import gb
from gb import mesh, kit_house as K

H = 0.9           # picket tip height
N = 13            # pickets per run
WHITE = ('M_Wood', 'wood.fence')


def build(ctx):
    P = []
    w, t = 0.075, 0.022
    x0, x1 = -0.89, 0.915
    prof = [(-w / 2, 0.05), (w / 2, 0.05), (w / 2, H - 0.075), (0, H), (-w / 2, H - 0.075)]
    for i in range(N):
        x = x0 + (x1 - x0) * i / (N - 1)
        o = mesh.prism(f'picket{i}', [(u + x, v) for u, v in prof], t, (0, -0.012, 0), *WHITE, axis='Y')
        K._drop(o, ('-z',))            # bottoms are never seen
        P.append(K._place(o, K.I4, 0.0))
    for i, z in enumerate((0.24, 0.68)):
        P.append(K.box(f'rail{i}', (2.0, 0.035, 0.075), (0.0, 0.0175, z), mc=WHITE, open=('-x', '+x')))
    P.append(K.box('post', (0.1, 0.1, H + 0.02), (-1.0, 0.01, (H + 0.02) / 2), mc=WHITE, bevel=0.01, open=('-z',)))
    P.append(K.cyl('cap', 0.095, 0.08, (-1.0, 0.01, H + 0.055), mc=WHITE, segs=4, r_top=0.0, rot=(0, 0, 45),
                   bevel=0.0, open=('-z',)))
    gb.ao.bake(P, rays=48, dist=0.35, strength=0.45)
    mesh.join(P, 'lod0')
