#!/usr/bin/env python3
"""Clears enclosed black holes in cut-out art: pictures cut from a black sheet keep the black inside closed shapes (between table legs,
between hanging pans). Every patch of near-black opaque pixels (at least MIN pixels) becomes transparent, with a soft edge.
  python3 scripts/clear_holes.py file.webp [...]      (rewrites the files; prints what it cleared)"""
import sys
import numpy as np
from collections import deque
from PIL import Image, ImageFilter

DARK, MIN = 42, 25

def clear(path):
    im = Image.open(path).convert('RGBA'); a = np.asarray(im).copy()
    H, W = a.shape[:2]
    dark = (a[..., 3] > 120) & (a[..., :3].max(2) < DARK)
    seen = np.zeros((H, W), bool); hole = np.zeros((H, W), bool); n = 0
    for y in range(H):
        for x in range(W):
            if not dark[y, x] or seen[y, x]: continue
            q = deque([(y, x)]); seen[y, x] = True; comp = []
            while q:
                cy, cx = q.popleft(); comp.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < H and 0 <= nx < W and dark[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; q.append((ny, nx))
            if len(comp) >= MIN:
                for cy, cx in comp: hole[cy, cx] = True
                n += len(comp)
    if not n: return 0
    m = Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    soft = np.asarray(m).astype(float) / 255
    a[..., 3] = (a[..., 3] * (1 - soft)).astype(np.uint8)
    Image.fromarray(a, 'RGBA').save(path, quality=92, method=6)
    return n

if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(p, clear(p))
