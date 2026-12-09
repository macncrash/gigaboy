"""Spike S1: bevelled two-material prop with vertex-colour AO and anchors."""
import gb
from gb import mesh


def build(ctx):
    post = mesh.box('post', (0.1, 0.1, 1.0), (0, 0, 0.5), mat='M_Wood', color='wood.natural')
    body = mesh.box('body', (0.26, 0.5, 0.24), (0, 0, 1.1), mat='M_Trim', color='trim.navy')
    cap = mesh.cyl('cap', 0.13, 0.5, (0, 0, 1.22), mat='M_Trim', color='trim.navy', rot=(90, 0, 0), segs=12)
    for o in (post, body, cap):
        mesh.finalize(o, bevel=0.012)
    gb.ao.bake([post, body, cap])
    mesh.join([post, body, cap], 'lod0')
    flag = mesh.box('flag', (0.02, 0.16, 0.1), (0.15, -0.1, 1.2), mat='M_Base', color='hazard.red')
    mesh.finalize(flag, bevel=0.004)
    gb.anchor('slot', (0, -0.27, 1.10))
