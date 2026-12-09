"""Small copies of the trophy pictures for the page -> thumb/<stem>.webp (longest side 320 px).
The originals are up to 1000 x 1600 px / 2.4 MB while the page shows them 46-74 px high; decoding the big ones while the
honours tab scrolls made the trophies flicker (user 2026-12-06). site/app.py serves the thumb when it is not older than
its original, so re-run after adding or replacing a trophy picture:

    .venv/bin/python -I site/assets/img/trophies/make_thumbs.py
"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE / "thumb"; OUT.mkdir(exist_ok=True)
n = 0
for f in sorted(HERE.iterdir()):
    if f.suffix.lower() not in (".png", ".webp") or f.stem.endswith("_raw"):
        continue
    o = OUT / (f.stem + ".webp")
    if o.exists() and o.stat().st_mtime >= f.stat().st_mtime:
        continue
    im = Image.open(f).convert("RGBA"); im.thumbnail((320, 320), Image.LANCZOS)
    im.save(o, "WEBP", quality=92, method=6); n += 1
    print(f"{f.name}: {f.stat().st_size // 1024} KB -> {o.stat().st_size // 1024} KB {im.size}")
print(n, "written; total", sum(x.stat().st_size for x in OUT.glob("*.webp")) // 1024, "KB")
