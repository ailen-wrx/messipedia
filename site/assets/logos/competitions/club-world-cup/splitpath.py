"""Split one SVG path (relative m/l/c/h/v/z) into absolute subpaths: [(d_abs, points)]."""
import re, math
TOK = re.compile(r'[mlchvzMLCHVZ]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?')
def split(d):
    toks = TOK.findall(d); i = 0; cx = cy = 0.0; sx = sy = 0.0; subs = []; cur = None; cmd = None
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        t = toks[i]
        if t.isalpha(): cmd = t; i += 1
        if cmd in 'zZ':
            cur[0].append('Z'); cx, cy = sx, sy; cmd = None; continue
        rel = cmd.islower(); c = cmd.lower()
        if c == 'm':
            x, y = num(), num(); x, y = (cx + x, cy + y) if rel else (x, y)
            cur = (['M %.4f %.4f' % (x, y)], [(x, y)]); subs.append(cur); cx, cy = sx, sy = x, y
            cmd = 'l' if rel else 'L'
        elif c == 'l':
            x, y = num(), num(); x, y = (cx + x, cy + y) if rel else (x, y)
            cur[0].append('L %.4f %.4f' % (x, y)); cur[1].append((x, y)); cx, cy = x, y
        elif c == 'h':
            x = num(); x = cx + x if rel else x; cur[0].append('L %.4f %.4f' % (x, cy)); cur[1].append((x, cy)); cx = x
        elif c == 'v':
            y = num(); y = cy + y if rel else y; cur[0].append('L %.4f %.4f' % (cx, y)); cur[1].append((cx, y)); cy = y
        elif c == 'c':
            p = [num() for _ in range(6)]
            if rel: p = [p[0]+cx, p[1]+cy, p[2]+cx, p[3]+cy, p[4]+cx, p[5]+cy]
            cur[0].append('C %.4f %.4f %.4f %.4f %.4f %.4f' % tuple(p)); cur[1].extend([(p[0], p[1]), (p[2], p[3]), (p[4], p[5])]); cx, cy = p[4], p[5]
    return [(' '.join(a), pts) for a, pts in subs]
