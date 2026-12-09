"""CLI entry: build one asset -> raw GLB (+ previews).

  blender -b --factory-startup -noaudio --python-exit-code 1 \
    --python assets/blender/run.py -- --asset <name> --out <file.glb> [--preview <dir>]
"""
import argparse
import glob
import importlib.util
import os
import sys

sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'lib'))
import gb  # noqa: E402


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--asset', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--preview')
    ap.add_argument('--size', type=int, default=512)
    a = ap.parse_args(argv)
    hits = glob.glob(os.path.join(HERE, 'assets', '*', a.asset + '.py'))
    if len(hits) != 1:
        raise SystemExit(f'expected exactly one script for "{a.asset}", found {hits}')
    spec = importlib.util.spec_from_file_location(a.asset, hits[0])
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    ctx = gb.begin(a.asset)
    mod.build(ctx)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    gb.export.glb(ctx, a.out, kind=getattr(mod, 'KIND', 'static'))
    tris = sum(gb.mesh.tri_count(o) for o in ctx.objects if o.type == 'MESH')
    print(f'GB_RESULT asset={a.asset} tris={tris} out={a.out}')
    if a.preview:
        gb.preview.render(ctx, a.preview, size=a.size)


main()
