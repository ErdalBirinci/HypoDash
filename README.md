# HypoDash

A browser reflex game about blood glucose, plus a landing page for it. Plain
HTML, CSS and JavaScript — no build step, no dependencies.

## Which file is which

- **`index.html`** — the game. Press Enter (or tap the screen) to start.
- **`landing.html`** — the landing page. It embeds the game in a live demo frame
  and links to `index.html` to play full screen.
- `landing.css` — styles for the landing page. `style.css` and `src/` — the
  game's styles, pixel font, Web Audio synth and game loop.
- `serve.py` — local static server, described below.

## Running it locally

```
python serve.py            # http://127.0.0.1:8123/
python serve.py 9000       # or any other port
```

Then open <http://127.0.0.1:8123/landing.html> or
<http://127.0.0.1:8123/index.html>. Ctrl+C stops the server. If the port is
taken, or the argument is not a usable port number, it says so in one line
instead of printing a traceback.

## Why not `python -m http.server`?

`http.server` sends no `Cache-Control` header, so the browser is free to keep
`style.css` and the scripts in its cache and reuse them without asking the
server. Edit `style.css`, reload, and the old copy is still in charge — even a
brand-new tab can show it, which looks exactly like an edit that did not save.

`serve.py` sends `Cache-Control: no-store` on every response, so each reload
fetches the current file and edits always show up. That is a development
convenience only; a public host should serve these files with normal cache
headers.
