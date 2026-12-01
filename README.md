# HypoDash

A browser reflex game about blood glucose, plus a landing page for it. Plain
HTML, CSS and JavaScript — no dependencies, no bundler and no server: the
repository root is the site, exactly as written.

## Which file is which

- **`index.html`** — the landing page, and the front door of the published site.
  Embeds the game in a demo frame on wide screens; on phones it shows a poster
  and a full-screen link instead.
- **`game.html`** — the game. Press Enter (or tap) to start.
- `src/rules.js` — the glucose rules (band, carb curve, drain, gate timing) as
  pure functions, shared by the game and the tests.
- `src/font.js`, `src/audio.js`, `src/game.js` — pixel font, Web Audio synth,
  and the game loop itself.
- `src/share.js` — draws a finished run as a 1080×1350 score card and hands it
  to the browser (see [Sharing a score](#sharing-a-score)).
- `src/track.js` — the counting hook: silent until a page configures it (see
  [Tracking](#tracking-off-by-default)).
- `style.css` — the game's dark maroon palette. `landing.css` — the landing
  page's warm paper palette.
- `favicon.svg`, `og.jpg` — icon and link-preview image.
- `tests/rules.test.js` — Node tests for the rules.
- `serve.py` — the local development server (see below).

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

## Sharing a score

When a run ends (and from the Share button under the screen) the game offers the
score as an image. The card is drawn locally on a canvas by `src/share.js` — a
1080×1350 PNG with the wordmark, the score, how the run ended, and survived /
carbs / gates / best — so nothing about the player leaves the page.

- **Share image** uses the Web Share API with the PNG attached. On a phone that
  is the sheet Instagram, X and Facebook appear in; it is the only route to
  Instagram, which has no web upload.
- **X** and **Facebook** open their web intents with a caption and a link to
  `index.html?s=<score>`. Those intents cannot attach a file, so the picture in
  the post is the link's `og.jpg` preview; the card is available through Save
  PNG and the native sheet.
- **Save PNG** downloads the card; the panel then says to post it wherever.

The panel never appears inside the landing page's `?embed=1` frame, and any new
run closes it. Browsers without file sharing fall back to Save PNG.

A card's link carries the score as `?s=<score>`. Opened, it turns the landing
page into a single entry: the headline states the score, the nav links and the
long sections drop away, and one **Beat N** button starts a run.

## On a phone

There is no “rotate your device” prompt. A portrait viewport gets its own
layout: the canvas becomes 270×480, the stream runs down the screen instead of
across it, and the lanes become columns, so the game fills the height of the
phone instead of sitting in a 16:9 strip. Horizontal drags steer; the HUD,
title, pause and game-over screens have portrait layouts of their own. Rotate
the phone and the landscape view comes back unchanged.

## Publishing

Publishing is a push. GitHub Pages serves the repository root from `master`,
so the live site is <https://erdalbirinci.github.io/HypoDash/> and the game is
<https://erdalbirinci.github.io/HypoDash/game.html>. There is no build step and
nothing to assemble: what is in the repo is what is served, with `.html` part of
the URL.

There is also no backend. Pages, counters, funnels and a score API used to run
behind the site; none of it ships any more, so nothing on any page makes a
request to an endpoint that would not answer. The only network calls left are
the share intents a player asks for explicitly.

## Tracking (off by default)

The game has a hook for the few numbers worth keeping, and it does nothing
until a page names a destination. A plain copy of the site therefore makes no
requests and needs no server.

The event names say what the page can actually observe:

| Event | Means |
| --- | --- |
| `view` | the page loaded |
| `challenge` | it loaded from a shared card (`?s=`) |
| `start` | a run began |
| `gameover` | a run ended |
| `share:native` | the share sheet reported success |
| `share_open:x`, `share_open:facebook`, `share_open:instagram` | the player left for that platform, or got the card to post it — an opening, not a confirmed post |
| `save:png` | a card was downloaded |

A cancelled share sheet, a failed share or a blocked pop-up emits nothing, so
the share numbers never count a click that went nowhere.

The site uses **GoatCounter**: no cookies, no personal data, no consent banner,
and a free hosted dashboard for a site this size. Switching it on is one line in
`src/analytics.js` — the URL the GoatCounter sign-up gives you:

```js
var SITE = 'https://hypodash.goatcounter.com/count';
```

Until that line has a URL nothing is loaded and no request is made.

What you get: every page load is a pageview with its path, and the game's own
beats arrive as events — `hypo-start`, `hypo-gameover`, `hypo-challenge`,
`hypo-share-native`, `hypo-share_open-x`, `hypo-save-png` and so on. `view` is
not sent as an event, because the pageview already counted it.

`src/track.js` is still provider-agnostic: it hands `{ name, path }` to whatever
`window.HYPO_TRACK` names, so a different collector means rewriting the small
`send` in `src/analytics.js` and nothing else. Each event carries the name and
the page path — no cookies, no identifiers, no storage. `HypoTrack.enabled()`
says whether anything is wired up, and an unknown event name is dropped rather
than sent.

## Why not `python -m http.server`?

`http.server` sends no `Cache-Control` header, so the browser is free to keep
`style.css` and the scripts in its cache and reuse them without asking the
server. Edit `style.css`, reload, and the old copy is still in charge — even a
brand-new tab can show it, which looks exactly like an edit that did not save.

`serve.py` sends `Cache-Control: no-store` on every response, so each reload
fetches the current file and edits always show up. That is a development
convenience only; the published site is served with normal cache headers.
