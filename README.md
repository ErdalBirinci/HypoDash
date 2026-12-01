# HypoDash

![The HypoDash title screen](screenshots/title.png)

A browser reflex game about blood glucose, plus a landing page for it. Plain
HTML, CSS and JavaScript — no dependencies, no bundler and no server: the
repository root is the site, exactly as written.

You drive a small capsule down a bloodstream in three lanes. Amber orbs are
fast carbs and raise your glucose; teal gates are insulin and cool you down.
Both ends of the meter are lethal, so the game is neither "eat everything" nor
"dodge everything": it is holding one number inside a green band while the
scene speeds up around you. A run lasts a minute or two.

- Play: <https://erdalbirinci.github.io/HypoDash/>
- The game alone: <https://erdalbirinci.github.io/HypoDash/game.html>

## A run, from the inside

![Gameplay: orbs, an insulin gate and the glucose bar](screenshots/play.png)

The screen is a cross-section of a vessel: three lanes, a constantly scrolling
wall, and the capsule near the left edge so you can read what is coming. The game loop is a fixed 60 Hz simulation on a 480×270 canvas drawn with
a 5×7 bitmap font and flat colours, so the pixels stay pixels at any size.

The top bar is the whole game state at a glance:

- **Glucose bar** — the current value, with the euglycemic band drawn on it as
  the green stretch, and a small trend arrow that says where the next second is
  heading.
- **Status word** — `EUGLYCEMIA`, `LOW GLUCOSE`, `HIGH GLUCOSE`, then
  `HYPOGLYCEMIA` or `HYPERGLYCEMIA` when it is nearly over.
- **Score on the left, best on the right**, and the combo multiplier under
  the best.

### Fast carbs

Amber orbs are worth 8 glucose each at the start, one less for every four you
have eaten, and never less than 3. They also weaken while a run is young: the
first seconds absorb sugar gently, at 45% strength rising to full over ten
seconds, so the opening can never be a sugar rush. The first two orbs of a run
are floored at 5. A weakened orb is drawn smaller and loses its glint, so a lane
is priced before you commit to it.

Collecting one adds 25 points times the combo multiplier, and the `GLU +n` float
only appears once an orb is worth less than the one before it.

### Insulin gates

Teal barriers with a single gap. Thread the gap and you cool down; hit either
side and you lose 14 glucose, lose the combo, lose 40 points, and the stream
slows for a moment while the capsule blinks.

Cooling is deliberately modest: nothing happens below 60%, above it you lose at
most four points, and never below 60% either. Threading the dead centre of a gate
is a **perfect** — 120 points instead of 60, and two combo instead of one.

Gates arrive at least 3.1 seconds apart, and the first one of a run gets 4.1, so
the opening read is never a reaction test. The very first gate of the very first
run is also wider (64 pixels of gap instead of 50).

### The band

Euglycemia starts at 28–76% and narrows to 45–65% by about forty seconds, as the
stream reaches top speed. Outside it, glucose drains a quarter faster — the band
is not decoration, it is the difficulty curve.

Base drain is 2.9 per second, rising with speed, ×1.1 in a storm, ×1.25 outside
the band. For the first four seconds it is 60% of that, so a new run cannot die
of arithmetic before it starts.

### Storms

Every 15–25 seconds a storm rolls in: spawns tighten from 0.6–0.9 s apart to
0.36–0.54 s, the stream runs 20% faster, and drain goes up. It lasts 7–11
seconds and both its arrival and its passing are announced on screen. Nothing in
the game arrives without a warning.

### Scoring and combo

| What | Points |
| --- | --- |
| Distance | 0.05 per pixel travelled (the game's own clock) |
| Orb | 25 × multiplier |
| Gate threaded | 60 × multiplier |
| Perfect gate | 120 × multiplier |

The multiplier is 1 + 0.5 for every five combo, capped at ×5. Combo rises by one
per orb and per gate (two for a perfect), resets when you hit a wall, and expires
after 2.4 seconds without a pickup. `MAX COMBO` on the game-over screen is the
highest it reached.

## The two ways to lose

![Game over: hypoglycemia](screenshots/over.png)

The run ends at 0% or at 100%, and the game names which one it was:
`HYPOGLYCEMIA / BLOOD GLUCOSE DEPLETED` or `HYPERGLYCEMIA / INSULIN OVERLOAD`.
Orbs are the only thing that refills you and gates are the only thing that cools
you, so both endings are the same mistake in opposite directions — eating too
much, or too little — and both are usually visible a second before they happen,
in the bar and in the trend arrow.

The panel then lists the run — score, distance, carbs, gates threaded, max combo
— and sets the score, distance, gates and combo against your personal bests,
stored on your device in `localStorage`, with a green or red delta next to each. `Enter` runs again, `Esc` goes back to the
title.

## The first ten seconds

![The first run's micro-lesson](screenshots/lesson.png)

A first run teaches instead of briefing. For its first ten seconds the game
prints two short lines over the field — `STAY INSIDE THE GREEN BAND` / `BOTH
ENDS OF THE BAR END THE RUN`, then `AMBER ORBS RAISE GLUCOSE` / `TEAL GATES COOL
IT DOWN` once the first gate is on screen — and suppresses the ordinary hint
line so there is only one thing to read at a time.

It happens once: the flag `hypodash.taught` is written on the first death, and
every run after that starts straight into the game. If storage is blocked the
lesson simply does not repeat; nothing else depends on the flag. Upright, the
same lines are drawn in the empty middle of the field, away from the capsule,
and the second line is shortened to fit the narrower width.

## Controls

| Keys | Does |
| --- | --- |
| `↑` `↓` or `W` `S` | change lane |
| `P` or `Esc` | pause |
| `M` | mute |
| `Enter` / `Space` | start, retry, resume |
| Tap, or drag left and right | the same on a touch screen |

Pausing on purpose and losing the tab do the same thing: the game pauses itself
when the page is hidden and waits for a key or a tap.

## On a phone

![The portrait layout](screenshots/portrait.png)

There is no “rotate your device” prompt. A portrait viewport gets its own
layout: the canvas becomes 270×480, the stream runs down the screen instead of
across it, and the lanes become columns, so the game fills the height of the
phone instead of sitting in a 16:9 strip. Horizontal drags steer; the HUD,
title, pause and game-over screens have portrait layouts of their own. Rotate the
phone and the landscape view comes back unchanged.

## The landing page

![The landing page](screenshots/landing.png)

`index.html` is the front door: a hero, the three rules of the loop, the two
endings, the controls, three design notes, and the game itself in a demo frame
on wide screens — on phones a poster takes the frame's place and the game is
never downloaded in the background. Its palette is warm paper rather than the
game's maroon.

## Sharing a score

<img src="screenshots/share-card.png" width="360" alt="The 1080×1350 share card">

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
long sections drop away, and one **Beat N** button starts a run. The game takes
the same parameter, so the run that opens knows the number to beat.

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
- `screenshots/` — the images in this README, captured from the game itself.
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

Until that line has a URL nothing is loaded and no request is made. When it does,
the counter script is written while the page is still parsing, so `src/track.js`
has `count()` ready from its first line and events go out the moment they
happen — no queue, no timer, no delay.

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
