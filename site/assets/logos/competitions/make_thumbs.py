"""Moved: the script now covers opponent crests too -> site/assets/logos/make_thumbs.py (this file only forwards)."""
import runpy
from pathlib import Path
runpy.run_path(str(Path(__file__).resolve().parents[1] / "make_thumbs.py"), run_name="__main__")
