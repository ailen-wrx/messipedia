"""CWC 2025: pure emblem + the ring letters straightened (lossless, from club-world-cup/cwc-2025.svg). Writes candidate SVGs to OUT."""
import re, math, sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent)); from splitpath import split
SRC = Path(sys.argv[1]); OUT = Path(sys.argv[2]); OUT.mkdir(exist_ok=True)
LF = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0; WF = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0; SUF = sys.argv[5] if len(sys.argv) > 5 else ""
s = SRC.read_text(); d = re.search(r' d="([^"]+)"', s).group(1); grad = re.search(r'<linearGradient.*?</linearGradient>', s, re.S).group(0)
subs = split(d)
def bb(pts): xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; return min(xs), min(ys), max(xs), max(ys)
B = [bb(p) for _, p in subs]
EMB = [9, 10, 20]; TM = [23, 24]; FIFA = [29, 28, 27, 25]; FIFA_HOLES = {25: [26]}
RING = [21, 18, 17, 12, 7, 5, 1, 0, 3, 8, 11, 15, 19, 22]          # C L U B W O R L D C U P 2 5 (reading order)
holes = {}
for h in range(len(subs)):
    if h in EMB + TM + FIFA + RING or h == 26: continue
    hb = B[h]; o = next(o for o in RING if B[o][0] <= hb[0] and B[o][1] <= hb[1] and B[o][2] >= hb[2] and B[o][3] >= hb[3]); holes.setdefault(o, []).append(h)
holes.update(FIFA_HOLES)
cen = {o: ((B[o][0] + B[o][2]) / 2, (B[o][1] + B[o][3]) / 2) for o in RING}
# circle through the glyph centres (algebraic least squares)
import numpy as np
P = np.array([cen[o] for o in RING]); A = np.c_[2 * P, np.ones(len(P))]; bvec = (P ** 2).sum(1)
cx, cy, c = np.linalg.lstsq(A, bvec, rcond=None)[0]; R = math.sqrt(c + cx * cx + cy * cy)
def ang(o):
    a = math.degrees(math.atan2(cen[o][1] - cy, cen[o][0] - cx)); return a + 360 if a < -90 else a
th = {o: ang(o) for o in RING}
print('circle centre %.2f %.2f  R %.2f' % (cx, cy, R), ' angles', [round(th[o], 1) for o in RING])
def rot(pt, a):
    a = math.radians(a); x, y = pt[0] - cx, pt[1] - cy; return (cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a))
# straightened glyph: rotate to 12 o'clock, then move along x by the arc length (at the centre radius) from the first glyph
glyph = {}
for o in RING:
    phi = 90 - th[o]; sx = R * math.radians(th[RING[0]] - th[o])
    pts = [rot(p, phi) for k in [o] + holes.get(o, []) for p in subs[k][1]]
    b = bb(pts); glyph[o] = dict(tf=f'translate({sx:.4f} 0) rotate({phi:.4f} {cx:.4f} {cy:.4f})', bb=(b[0] + sx, b[1], b[2] + sx, b[3]),
                                 d=' '.join(subs[k][0] for k in [o] + holes.get(o, [])))
cap = np.median([g['bb'][3] - g['bb'][1] for g in glyph.values()]); base = np.median([g['bb'][1] for g in glyph.values()])
gaps = [glyph[RING[i + 1]]['bb'][0] - glyph[RING[i]]['bb'][2] for i in range(len(RING) - 1)]
print('cap %.2f  gaps' % cap, [round(g, 2) for g in gaps])
WORDS = [RING[0:4], RING[4:9], RING[9:12], RING[12:14]]               # CLUB / WORLD / CUP / 25
wgap = np.median([gaps[3], gaps[8], gaps[11]]) * WF
fifa = {o: dict(d=' '.join(subs[k][0] for k in [o] + holes.get(o, [])), bb=bb([p for k in [o] + holes.get(o, []) for p in subs[k][1]])) for o in FIFA}
fcap = max(f['bb'][3] for f in fifa.values()) - min(f['bb'][1] for f in fifa.values()); fk = cap / fcap
def line(items, x0, y0):
    """items: list of words; each word = list of ('ring', o) / ('fifa', o). Returns svg parts, width (path units, y up; y0 = baseline)."""
    parts = []; x = x0
    for wi, w in enumerate(items):
        if wi: x += wgap
        prev = None
        for kind, o in w:
            if kind == 'ring':
                g = glyph[o]
                if prev is not None: x += (g['bb'][0] - prev) * LF if prev_kind == 'ring' else gaps[0] * LF
                dx = x - g['bb'][0]; parts.append(f'<path transform="translate({dx:.4f} {y0 - base:.4f}) {g["tf"]}" d="{g["d"]}"/>')
                x += g['bb'][2] - g['bb'][0]; prev = g['bb'][2]; prev_kind = 'ring'
            else:
                f = fifa[o]; fy0 = min(ff['bb'][1] for ff in fifa.values())
                if prev is not None: x += (f['bb'][0] - prev) * fk if prev_kind == 'fifa' else gaps[0] * LF
                parts.append(f'<path transform="translate({x:.4f} {y0:.4f}) scale({fk:.5f}) translate({-f["bb"][0]:.4f} {-fy0:.4f})" d="{f["d"]}"/>')
                x += (f['bb'][2] - f['bb'][0]) * fk; prev = f['bb'][2]; prev_kind = 'fifa'
    return parts, x - x0
emb_pts = [p for k in EMB for p in subs[k][1]]; eb = bb(emb_pts)
def write(name, lines_spec, text_rgb, dark):
    lead = cap * 1.32
    rows = []; W = 0
    ws = [line(spec, 0, 0)[1] for spec in lines_spec]; W = max(ws)       # lines centred on the widest one (user 2026-12-08)
    for li, spec in enumerate(lines_spec):
        parts, w = line(spec, (W - ws[li]) / 2, -li * lead); rows += parts
    TH = cap + lead * (len(lines_spec) - 1); ty0 = -(len(lines_spec) - 1) * lead     # text block: y from ty0 (bottom) to cap (top) in path units
    EH = 1.2 * TH; k = EH / (eb[3] - eb[1]); EW = (eb[2] - eb[0]) * k; GAP = 0.32 * TH
    # final svg units = path units, y flipped; canvas: emblem at x 0, text at EW + GAP; heights centred
    Htot = EH; ty_top = (Htot - TH) / 2
    fill_e = 'url(#gradient)' if dark else text_rgb
    emb = f'<g transform="translate(0 {Htot:.4f}) scale({k:.5f} {-k:.5f}) translate({-eb[0]:.4f} {-eb[1]:.4f})" fill="{fill_e}"><path d="{" ".join(subs[i][0] for i in EMB)}"/></g>'
    # gradient is userSpaceOnUse in path coords -> it stays correct inside that transformed group
    txt = f'<g transform="translate({EW + GAP:.4f} {ty_top + cap:.4f}) scale(1 -1)" fill="{text_rgb}">{"".join(rows)}</g>'
    Wtot = EW + GAP + W; S = 57.6 / Htot
    svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wtot*S:.2f} {Htot*S:.2f}" width="{Wtot*S:.2f}" height="{Htot*S:.2f}">'
           f'<defs>{grad}</defs><g transform="scale({S:.5f})">{emb}{txt}</g></svg>\n')
    (OUT / name).write_text(svg); return svg
def write_icon(name, fill, dark):
    w, h = eb[2] - eb[0], eb[3] - eb[1]
    svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.3f} {h:.3f}" width="{w:.3f}" height="{h:.3f}">'
           f'<defs>{grad}</defs><g transform="translate(0 {h:.4f}) scale(1 -1) translate({-eb[0]:.4f} {-eb[1]:.4f})" fill="{"url(#gradient)" if dark else fill}"><path d="{" ".join(subs[i][0] for i in EMB)}"/></g></svg>\n')
    (OUT / name).write_text(svg)
R_ = lambda ids: [('ring', o) for o in ids]
F_ = [('fifa', o) for o in FIFA]
specB = [[R_(WORDS[0]), R_(WORDS[1])], [R_(WORDS[2]), R_(WORDS[3])]]
specC = [[F_, R_(WORDS[0])], [R_(WORDS[1]), R_(WORDS[2]), R_(WORDS[3])]]
for tag, spec in (('B', specB), ('C', specC)):
    write(f'h_{tag}{SUF}_light.svg', spec, '#aa8600', False); write(f'h_{tag}{SUF}_dark.svg', spec, '#f3c460', True)
write_icon('icon_light.svg', '#aa8600', False); write_icon('icon_dark.svg', None, True)
print('written', sorted(p.name for p in OUT.glob('*.svg')))
