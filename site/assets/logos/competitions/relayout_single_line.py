"""Single-line lockups: emblem height = E (same as multi-line lockups), text block height = r*E, centred; gap = g*E.
   relayout.py <in.svg> <out.svg> E r g"""
import re, sys
src, dst, E, r, g = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:6])
s = open(src).read()
# top-level children of the root <svg>: track nesting of <svg ...> / </svg>
root = re.search(r'<svg\b[^>]*>', s); depth = 0; kids = []
for t in re.finditer(r'<svg\b[^>]*?(/?)>|</svg>', s[root.end():]):
    if t.group(0).startswith('</'): depth -= 1; continue
    if depth == 0: kids.append((root.end() + t.start(), root.end() + t.end(), t.group(0)))
    if not t.group(1): depth += 1
    if depth < 0: break
assert len(kids) == 2, (src, len(kids))
A = lambda tag, k: float(re.search(r'\b' + k + r'="([-\d.]+)"', tag).group(1))
(e0, e1, et), (t0, t1, tt) = kids
ew, eh, tw, th = A(et, 'width'), A(et, 'height'), A(tt, 'width'), A(tt, 'height')
EW = ew * E / eh; T = r * E; TW = tw * T / th; X = EW + g * E; W = X + TW
def put(tag, x, y, w, h):
    for k, v in (('x', x), ('y', y), ('width', w), ('height', h)): tag = re.sub(r'\b' + k + r'="[-\d.]+"', f'{k}="{v:.2f}"', tag, count=1)
    return tag
out = s[:e0] + put(et, 0, 0, EW, E) + s[e1:t0] + put(tt, X, (E - T) / 2, TW, T) + s[t1:]
rt = root.group(0); nrt = re.sub(r'viewBox="[^"]*"', f'viewBox="0 0 {W:.2f} {E:.2f}"', rt); nrt = re.sub(r'\bwidth="[-\d.]+"', f'width="{W:.2f}"', nrt, count=1); nrt = re.sub(r'\bheight="[-\d.]+"', f'height="{E:.2f}"', nrt, count=1)
out = out.replace(rt, nrt, 1); open(dst, 'w').write(out)
print(f'{src}: text {th:.1f} -> {T:.1f}, emblem {eh:.1f} -> {E:.1f}, h_scale {E/100:.4f}')
