"""Assemble the static site into dist/ for deployment.

    python build.py

It is a copy, not a build: the files in dist/ are exactly the files serve.py
serves, minus the ones that are only useful in the repo (serve.py itself,
tests, README, the deploy manifest). dist/ is generated and ignored by git.
"""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "dist"

FILES = ["index.html", "game.html", "style.css", "landing.css", "favicon.svg", "og.jpg"]
DIRS = ["src"]


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for name in FILES:
        shutil.copy2(ROOT / name, OUT / name)
    for name in DIRS:
        shutil.copytree(ROOT / name, OUT / name)
    count = sum(1 for p in OUT.rglob("*") if p.is_file())
    print("built dist/ with %d files" % count)


if __name__ == "__main__":
    main()
