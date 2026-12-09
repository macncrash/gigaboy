"""proj_burrito — thrown burrito: crinkled foil wrap with a twisted closed
end, the other end open showing the toasted tortilla roll and the filling
(rice, beans, salsa, lettuce). Lies along X.

Origin at the centre of the object (it is thrown and tumbles).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

FOIL = ('M_Metal', 'metal.chrome')
TORT = ('M_Base', 'cloth.khaki')


def build(ctx):
    # foil over the back half (crinkled, ragged flared edge), tortilla roll
    # out of the front half, filling domed at the open end
    prof = [(0.03, -0.17), (0.058, -0.16), (0.074, -0.13), (0.078, -0.075), (0.079, -0.025),
            (0.087, 0.0), (0.071, 0.007), (0.076, 0.105), (0.066, 0.146), (0.0, 0.168)]
    b = A.lathe('burrito', prof, 8, FOIL, sharp=40.0, jitter=0.1, rng=ctx.rng, jitter_rows={0, 1, 2, 3, 4, 5},
                mats={6: TORT, 7: TORT, 8: ('M_Base', 'trim.cream')},
                cycle={8: ['trim.cream', 'hair.brown', 'trim.cream', 'hazard.red', 'trim.cream', 'foliage.lime', 'trim.cream', 'hair.brown']},
                M=A.rot(ry=90))
    P = [b]
    A.report('burrito', P)
    A.ao(P, dist=0.06, strength=0.4)
    o = mesh.join(P, 'lod0')
    A.recentre(o)
