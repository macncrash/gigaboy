"""Single palette source shared with the JS runtime (assets/art/palette.json)."""
import json
import os

_PATH = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'art', 'palette.json'))
_flat = None


def _load():
    global _flat
    if _flat is None:
        with open(_PATH, encoding='utf-8') as f:
            raw = json.load(f)
        _flat = {}

        def walk(prefix, node):
            if isinstance(node, str):
                _flat[prefix] = node
            else:
                for k in sorted(node):
                    walk(f'{prefix}.{k}' if prefix else k, node[k])

        walk('', raw)
    return _flat


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_srgb(key):
    flat = _load()
    if key not in flat:
        raise KeyError(f'gb.pal: unknown palette key "{key}". Known: {", ".join(sorted(flat))}')
    return flat[key]


def pal(key):
    """Palette key -> linear (r, g, b). Raises on unknown keys."""
    h = hex_srgb(key).lstrip('#')
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def keys():
    return sorted(_load())
