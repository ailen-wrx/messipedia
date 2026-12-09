"""Eastern Conference trophy: turn the reflected pitch (green) on the cup into silver, keep the engraving.
usage: silver.py <in.png> <out.png> [detail_gain]"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src = Image.open(sys.argv[1]).convert("RGBA"); gain = float(sys.argv[3]) if len(sys.argv) > 3 else 1.5
A = np.asarray(src).astype(np.float32) / 255; rgb, al = A[..., :3], A[..., 3]
H, W = al.shape
mx, mn = rgb.max(2), rgb.min(2); sat = (mx - mn) / (mx + 1e-6)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
hue = np.zeros_like(mx); d = mx - mn + 1e-6
hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
ss = lambda x, a, c: np.clip((x - a) / (c - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (c - a), 0, 1))
# how "pitch-coloured" a pixel is: yellow-green .. green hue, any real saturation
w = ss(hue, 38, 55) * (1 - ss(hue, 135, 160)) * ss(sat, 0.10, 0.28)
w = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
L = 0.299 * r + 0.587 * g + 0.114 * b
blur = lambda x, s: np.asarray(Image.fromarray(np.clip(x * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s))).astype(np.float32) / 255
# engraving = what is brighter / darker than its surroundings (weighted blur so the transparent outside does not leak in)
m = (al > 0.5).astype(np.float32); Ls = blur(L * m, 5) / np.maximum(blur(m, 5), 1e-3)
det = L - Ls; det = np.sign(det) * np.maximum(np.abs(det) - 0.012, 0)          # drop the grass speckle
# silver body: cylinder shading across the cup at each row + a little darker towards the bottom
u = np.zeros_like(L); v = np.zeros_like(L)
rows = np.nonzero(m.any(1))[0]
for y in rows:
    xs = np.nonzero(m[y])[0]; u[y] = np.clip((np.arange(W) - xs[0]) / max(1, xs[-1] - xs[0]), 0, 1)
v[rows] = ((rows - rows[0]) / max(1, rows[-1] - rows[0]))[:, None]
prof_x = [0.00, 0.06, 0.20, 0.32, 0.46, 0.60, 0.74, 0.86, 0.95, 1.00]
prof_y = [0.30, 0.46, 0.80, 0.93, 0.70, 0.58, 0.66, 0.82, 0.52, 0.34]
base = np.interp(u, prof_x, prof_y) * (1.0 - 0.16 * v)
base = blur(base, 1.2)
gray = np.clip(base + gain * det, 0, 1)
silver = np.stack([gray * 0.965, gray * 0.985, gray * 1.0], 2)                  # a touch cool, like polished silver
out = rgb * (1 - w[..., None]) + silver * w[..., None]
res = np.dstack([out, al]); Image.fromarray((np.clip(res, 0, 1) * 255 + 0.5).astype(np.uint8)).save(sys.argv[2])
print("pitch-coloured share of the trophy:", round(float((w * m).sum() / m.sum()), 3))
