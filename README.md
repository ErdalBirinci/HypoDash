# HypoDash

A browser reflex game about blood glucose, plus a landing page for it. Plain
HTML, CSS and JavaScript — no dependencies and no bundler; the pages are
shipped exactly as written. Deploying does need one step, the copy into
`dist/` made by `build.py` (see [Deploying](#deploying)).

## Which file is which

- **`index.html`** — the landing page, and the front door of the deployed site.
  Embeds the game in a demo frame on wide screens; on phones it shows a poster
  and a full-screen link instead.
- **`game.html`** — the game. Press Enter (or tap) to start.
- `src/rules.js` — the glucose rules (band, carb curve, drain, gate timing) as
  pure functions, shared by the game and the tests.
- `src/font.js`, `src/audio.js`, `src/game.js` — pixel font, Web Audio synth,
  and the game loop itself.
- `style.css` — the game's dark maroon palette. `landing.css` — the landing
  page's warm paper palette.
- `favicon.svg`, `og.jpg` — icon and link-preview image.
- `tests/rules.test.js` — Node tests for the rules.
- `serve.py`, `build.py`, `worker.js`, `deploy.manifest.json` — local server,
  deploy copy step, and hosting entrypoint (see below).

`game.html` and `index.html` are the two pages; everything else is support.

## Running it locally

```
python serve.py            # http://127.0.0.1:8123/
python serve.py 9000       # or any other port
```

Then open <http://127.0.0.1:8123/> for the landing page, or
<http://127.0.0.1:8123/game.html> for the game. Ctrl+C stops the server. A
taken port, or an argument that is not a usable port number, is reported in one
line instead of a traceback.

`game.html?embed=1` hides the game page's own caption, key hints and pause /
mute buttons, so the landing page's frame does not repeat them.

## Tests

```
node --test tests/rules.test.js
```

Covers the euglycemic band, the carb curve (including its floor and the softer
opening), drain under speed, storms and being outside the band, and the extra
lead the first gate gets.

## Deploying

Deployment is the one task that is not just opening files in a browser: the
host uploads a folder of finished files, so `build.py` copies the public ones
into `dist/` first.

```
python build.py            # required before every deploy
```

The host serves `index.html` as `/` and drops the `.html` extension from the
rest, so the live site is `/` (landing), `/game` (game) and `/api/*` (counter).
`dist/` is generated and ignored by git; `deploy.manifest.json` uploads that
folder plus `worker.js`, which serves the assets and a cookieless daily page
counter (`POST /api/hit`, totals at `GET /api/stats`). `build.py` also injects the
counter's endpoint meta tag into `dist/`, so a plain static copy of the same
pages — GitHub Pages, or the local server — never calls an endpoint that does
not exist there. Without a database binding the endpoints stay quiet and the
site works as static files.

## Why not `python -m http.server`?

`http.server` sends no `Cache-Control` header, so the browser is free to keep
`style.css` and the scripts in its cache and reuse them without asking the
server. Edit `style.css`, reload, and the old copy is still in charge — even a
brand-new tab can show it, which looks exactly like an edit that did not save.

`serve.py` sends `Cache-Control: no-store` on every response, so each reload
fetches the current file and edits always show up. That is a development
convenience only; the deployed site is served with normal cache headers.
