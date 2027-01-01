"""Puts the page together as one file, elevator-sim.html, which opens from disk
with nothing beside it. Run it again after changing index.html, css, js, doors
or core.
"""
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
if not (root / "core" / "bin").is_dir():
    sys.exit("core is empty: run git submodule update --init first")
sys.path.insert(0, str(root / "core" / "bin"))
from onefile import build

build(root, "elevator-sim.html", parts=("core", "doors"))
