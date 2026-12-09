"""prop_package_s — small cardboard parcel left on porches and dropped in the
road: kraft box with orange GIG tape over the lid and down the faces, a
shipping label and "this way up" arrows. Origin on the ground."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402


def build(ctx):
    P = A.parcel(0.4, 0.4, 0.3)
    A.report('package_s', P)
    A.ao(P, ground=True, dist=0.2, strength=0.5)
    mesh.join(P, 'lod0')
