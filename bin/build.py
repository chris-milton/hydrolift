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
# Another number for one that differs from the last by more than its number.
count, version = re.compile(r"(const Version = .*build: )(\d+)"), root / "js" / "version.js"
number = int(count.search(page)[2])
last = out.read_text(encoding="utf-8") if out.exists() else ""
if (was := count.search(last)) and count.sub(r"\1", last) != count.sub(r"\1", page):
    number = int(was[2]) + 1
numbered = lambda text: count.sub(rf"\g<1>{number}", text)
if (text := version.read_text(encoding="utf-8")) != numbered(text):
    version.write_text(numbered(text), encoding="utf-8", newline="\n")
out.write_text(numbered(page), encoding="utf-8", newline="\n")
print(f"{out.name}  build {number}, {out.stat().st_size / 1024:.0f} KB, {styles} stylesheets and {scripts} scripts")
