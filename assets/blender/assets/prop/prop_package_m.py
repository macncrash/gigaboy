"""prop_package_m — medium cardboard parcel: kraft box with crossed orange
GIG tape, a shipping label and "this way up" arrows. Origin on the ground."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402


def build(ctx):
    P = A.parcel(0.55, 0.55, 0.45, cross=True)
    A.report('package_m', P)
    A.ao(P, ground=True, dist=0.25, strength=0.5)
    mesh.join(P, 'lod0')
