"""Traces the CadenceIQ logo (CIQ-69) from the designer's render into vector paths.

  pip install potracer pillow numpy
  python3 scripts/brand_trace.py docs/handoff/landing/brand/wordmark.png > src/components/brandPaths.json

Each colour (navy, blue, pink) is traced on its own, at 3x for smooth curves, then split into
the mark (left of x=420) and the lettering. Run node scripts/brand_assets.cjs afterwards to
rebuild the SVG files and icons in public/.
"""
import json
import sys

import numpy as np
import potrace
from PIL import Image

S = 3          # upscale before tracing
SPLIT = 420    # x where the mark ends and the lettering starts (source pixels)


def trace(mask):
    # potracer traces dark pixels, so the shape goes in as False
    path = potrace.Bitmap(~mask).trace(turdsize=20, alphamax=1.0, opticurve=True, opttolerance=0.4)
    d = []
    for curve in path:
        s = curve.start_point
        d.append(f"M{s.x / S:.1f} {s.y / S:.1f}")
        for seg in curve.segments:
            e = seg.end_point
            if seg.is_corner:
                d.append(f"L{seg.c.x / S:.1f} {seg.c.y / S:.1f}L{e.x / S:.1f} {e.y / S:.1f}")
            else:
                d.append(f"C{seg.c1.x / S:.1f} {seg.c1.y / S:.1f} {seg.c2.x / S:.1f} {seg.c2.y / S:.1f} {e.x / S:.1f} {e.y / S:.1f}")
        d.append("Z")
    return "".join(d)


def main(src):
    im = Image.open(src).convert("RGBA")
    im = im.resize((im.width * S, im.height * S), Image.LANCZOS)
    a = np.asarray(im).astype(int)
    r, g, b, alpha = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    solid = alpha > 128
    colours = {
        "navy": solid & (r + g + b < 300),
        "blue": solid & (b > 180) & (r < 120) & (g > 100),
        "pink": solid & (r > 200) & (g < 120) & (b > 70) & (b < 180),
    }
    left = np.arange(a.shape[1])[None, :] < SPLIT * S
    out = {
        "markViewBox": "0 0 386 346",
        "wordmarkViewBox": "0 0 2006 349",
        "mark": {k: trace(m & left) for k, m in colours.items()},
        "lettering": {k: trace(m & ~left) for k, m in colours.items() if k != "pink"},
    }
    json.dump(out, sys.stdout, indent=1)


if __name__ == "__main__":
    main(sys.argv[1])
