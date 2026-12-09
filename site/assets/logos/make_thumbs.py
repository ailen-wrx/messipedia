"""Small copies of the competition logos and opponent crests for the page (user 2026-12-06: load what is needed to look
sharp, not the originals; some lockups are 1.5 MB of SVG and the page shows them 20-56 px high).

    .venv/bin/python -I site/assets/logos/make_thumbs.py [--all]

Every .svg / .png in competitions/, competitions/dark/, opponents/, opponents/dark/ -> thumb/<file name>.webp beside it,
drawn at about 4x the largest size the page uses, the file's own aspect ratio kept:
  competition emblems 96 px high, horizontal lockups (*_h.*) 120 px high, opponent crests 224 px on the longer side.
Only files that are new / newer than their thumb are redone. app.py (_lg) serves the thumb when it is not older than the
original AND smaller than it (a 600-byte SVG stays an SVG). Rerun after adding or replacing a logo or crest."""
import io, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
todo = []
for sub, kind in (("competitions", "comp"), ("competitions/dark", "comp"), ("opponents", "crest"), ("opponents/dark", "crest")):
    d = HERE / sub
    if not d.is_dir(): continue
    (d / "thumb").mkdir(exist_ok=True)
    for f in sorted(d.iterdir()):
        if f.suffix.lower() not in (".svg", ".png") or not f.is_file(): continue
        t = d / "thumb" / (f.name + ".webp")
        if "--all" in sys.argv or not t.exists() or t.stat().st_mtime < f.stat().st_mtime: todo.append((f, t, kind))
print(len(todo), "to draw")
page = HERE / "competitions" / "thumb" / "_page.html"; n0 = n1 = 0
if todo:
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 2600, "height": 400})
        for f, t, kind in todo:
            css = "max-width:224px;max-height:224px" if kind == "crest" else f"height:{120 if f.stem.endswith('_h') else 96}px"
            page.write_text(f'<body style="margin:0;background:transparent"><img src="{f.as_uri()}" style="{css};width:auto;display:block">')
            pg.goto(page.as_uri()); pg.wait_for_function("document.images[0].complete && document.images[0].naturalWidth > 0"); pg.wait_for_timeout(60)
            if kind == "crest":     # small bitmaps are not blown up; vector crests and big bitmaps fill the 224 box
                pg.evaluate("""() => { const i = document.images[0], k = 224 / Math.max(i.naturalWidth, i.naturalHeight);
                    const up = /\\.svg$/i.test(i.src) || k < 1; i.style.maxWidth = i.style.maxHeight = 'none';
                    i.style.width = Math.round(i.naturalWidth * (up ? k : 1)) + 'px'; i.style.height = Math.round(i.naturalHeight * (up ? k : 1)) + 'px'; }""")
                pg.wait_for_timeout(40)
            im = Image.open(io.BytesIO(pg.locator("img").screenshot(omit_background=True))).convert("RGBA")
            tmp = t.with_suffix(".tmp"); im.save(tmp, "WEBP", quality=92, method=6); tmp.replace(t)
            n0 += f.stat().st_size; n1 += t.stat().st_size
        b.close()
    print(f"{len(todo)} written: {n0 // 1024} KB of originals -> {n1 // 1024} KB")
