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

FILES = ["index.html", "game.html", "stats.html", "style.css", "landing.css", "favicon.svg", "og.jpg"]
DIRS = ["src"]

# Only this build ships the Worker, so only this build gets the counter
# endpoint. A static copy (GitHub Pages) keeps the source, which has no meta and
# therefore never posts.
COUNTER_META = '<meta name="hit-endpoint" content="/api/hit">\n'
COUNTER_PAGES = ["index.html", "game.html"]


def add_counter_endpoint(out):
    for name in COUNTER_PAGES:
        path = out / name
        html = path.read_text(encoding="utf-8")
        if COUNTER_META.strip() in html:
            continue
        path.write_text(html.replace("</head>", COUNTER_META + "</head>", 1), encoding="utf-8")


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for name in FILES:
        shutil.copy2(ROOT / name, OUT / name)
    for name in DIRS:
        shutil.copytree(ROOT / name, OUT / name)
    add_counter_endpoint(OUT)
    count = sum(1 for p in OUT.rglob("*") if p.is_file())
    print("built dist/ with %d files" % count)


if __name__ == "__main__":
    main()
