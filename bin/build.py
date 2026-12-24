"""Puts the page together as one file, elevator-sim.html, which opens from disk
with nothing beside it. Run it again after changing index.html, css, js or
doors.
"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
if not (root / "doors" / "js").is_dir():
    sys.exit("doors is empty: run git submodule update --init first")
page = (root / "index.html").read_text(encoding="utf-8")


def inline(tag, name):
    text = (root / name).read_text(encoding="utf-8")
    # The file would end early at a closing tag inside it.
    if re.search(rf"</{tag}|<!--", text, re.I):
        sys.exit(f"{name} has a closing {tag} tag or a comment mark in it")
    return f"<{tag}>\n{text.rstrip()}\n</{tag}>"


page, styles = re.subn(r'<link rel="stylesheet" href="([^"]+)">', lambda m: inline("style", m[1]), page)
page, scripts = re.subn(r'<script src="([^"]+)"></script>', lambda m: inline("script", m[1]), page)
if not styles or not scripts:
    sys.exit("index.html was not as expected")

out = root / "elevator-sim.html"
out.write_text(page, encoding="utf-8", newline="\n")
print(f"{out.name}  {out.stat().st_size / 1024:.0f} KB, {styles} stylesheets and {scripts} scripts")
