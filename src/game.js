/* HypoDash — Glucose Flow Reflex
   A retro pixel endless runner inside the bloodstream.
   60 FPS fixed-step simulation, HTML5 Canvas, Web Audio. */
(function () {
  'use strict';

  /* ───────────────────────────── constants ───────────────────────────── */

  var W = 480;
  var H = 270;
  var FIELD_TOP = 46;
  var FIELD_BOTTOM = 256;
  var LANES = [92, 149, 206];
  var PLAYER_X = 98;
  var PLAYER_W = 30;
  var PLAYER_H = 16;
  var HIT_W = 20;
  var HIT_H = 12;
  var STEP = 1 / 60;
  var BEST_KEY = 'hypodash.best'; /* legacy score-only key, read once to seed the new store */
  var PB_KEY = 'hypodash.pbs';
  var TAUGHT_KEY = 'hypodash.taught'; /* the first run teaches once, then stops */

  var C = {
    white: '#f7f2ff',
    dim: '#c39ab1',
    faint: '#81576d',
    amber: '#ffc14d',
    amberLite: '#ffe9b0',
    amberDeep: '#c07a14',
    cyan: '#39f5d0',
    cyanDim: '#0f6f68',
    red: '#ff4d6d',
    redDeep: '#7a0f28',
    green: '#3ddc84',
    orange: '#ff9f43',
    cell: '#a7274a',
    wallLit: '#8f2547'
  };

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  /* The world keeps its own coordinates — x along the stream, y across the
     lanes — and the portrait view turns the canvas a quarter turn instead:
     a phone held upright gets the full height of the screen to play in. */
  var PORTRAIT = false;
  var VW = W;
  var VH = H;

  /* a share card links to game.html?s=<score>, and that number is the score to
     beat; without it the game is just a run against your own best */
  var TARGET = (function () {
    var raw = 0;
    try {
      raw = parseInt(new URLSearchParams(location.search).get('s') || '0', 10);
    } catch (e) {
      raw = 0;
    }
    return raw > 0 ? raw : 0;
  })();

  /* ───────────────────────────── helpers ───────────────────────────── */

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function pad(n, len) {
    var s = String(Math.max(0, Math.floor(n)));
    while (s.length < len) s = '0' + s;
    return s;
  }
  function txt(s, x, y, o) { window.HypoFont.draw(ctx, s, x, y, o); }

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  var spanCache = new Map();
  function circleSpans(r) {
    var hit = spanCache.get(r);
    if (hit) return hit;
    var spans = [];
    for (var y = -r; y <= r; y++) {
      spans.push(Math.floor(Math.sqrt(Math.max(0, r * r - y * y)) + 0.5));
    }
    spanCache.set(r, spans);
    return spans;
  }

  function pxCircle(cx, cy, r, color) {
    if (r < 1) return;
    var rr = Math.round(r);
    var spans = circleSpans(rr);
    ctx.fillStyle = color;
    var baseX = Math.round(cx);
    var baseY = Math.round(cy);
    for (var i = 0; i < spans.length; i++) {
      var w = spans[i];
      if (w <= 0) continue;
      ctx.fillRect(baseX - w, baseY + i - rr, w * 2, 1);
    }
  }

  function pxDonut(cx, cy, r, ri, color) {
    var rr = Math.round(r);
    var ir = Math.round(ri);
    var spans = circleSpans(rr);
    var ispans = circleSpans(ir);
    ctx.fillStyle = color;
    var baseX = Math.round(cx);
    var baseY = Math.round(cy);
    for (var i = 0; i < spans.length; i++) {
      var w = spans[i];
      if (w <= 0) continue;
      var j = i - (rr - ir);
      var iw = j >= 0 && j < ispans.length ? ispans[j] : 0;
      var outerLeft = baseX - w;
      var outerRight = baseX + w;
      if (iw > 0) {
        ctx.fillRect(outerLeft, baseY + i - rr, w - iw, 1);
        ctx.fillRect(baseX + iw, baseY + i - rr, w - iw, 1);
      } else {
        ctx.fillRect(outerLeft, baseY + i - rr, w * 2, 1);
      }
    }
  }

  function pillPath(cx, cy, w, h) {
    var r = h / 2;
    var x0 = cx - w / 2;
    var x1 = cx + w / 2;
    var y0 = cy - h / 2;
    var y1 = cy + h / 2;
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x1 - r, y0);
    ctx.arc(x1 - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x0 + r, y1);
    ctx.arc(x0 + r, y0 + r, r, Math.PI / 2, -Math.PI / 2);
    ctx.closePath();
  }

  /* ───────────────────────────── state ───────────────────────────── */

  /* the first run is the only one that teaches; after that the title screen's
     three lines are the reminder */
  function wasTaught() {
    try {
      return localStorage.getItem(TAUGHT_KEY) === '1';
    } catch (e) {
      return true; /* storage blocked: do not teach on every run */
    }
  }

  function markTaught() {
    try {
      localStorage.setItem(TAUGHT_KEY, '1');
    } catch (e) {
      /* storage blocked */
    }
  }

  function loadPbs() {
    var p = { score: 0, combo: 0, gates: 0, distance: 0 };
    try {
      var raw = JSON.parse(localStorage.getItem(PB_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        p.score = Math.max(0, Math.floor(raw.score) || 0);
        p.combo = Math.max(0, Math.floor(raw.combo) || 0);
        p.gates = Math.max(0, Math.floor(raw.gates) || 0);
        p.distance = Math.max(0, Math.floor(raw.distance) || 0);
      }
      var legacy = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
      if (legacy > p.score) p.score = legacy;
    } catch (e) { /* storage blocked */ }
    return p;
  }

  var G = {
    mode: 'title',
    time: 0,
    run: 0,
    scroll: 0,
    speed: 152,
    score: 0,
    pbs: loadPbs(),
    glucose: 60,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    carbs: 0,
    lastCarb: 0,
    gatesPassed: 0,
    distance: 0,
    storm: { active: false, timeLeft: 0, nextIn: 15, count: 0 },
    shake: 0,
    flash: 0,
    hitstop: 0,
    speedPenalty: 1,
    player: { lane: 1, y: LANES[1], tilt: 0, invuln: 0 },
    ents: [],
    parts: [],
    floats: [],
    spawnTimer: 2,
    sinceGate: 0,
    lesson: 0,
    banner: null,
    trend: 0,
    hist: [],
    gateSeen: false,
    alarm: 0,
    lastInten: -1,
    over: { t: 0, cause: '', sub: '', rows: [] },
    trailTimer: 0,
    hint: '',
    steered: false
  };

  /* background decoration */
  var bgCells = [];
  var bgDust = [];
  var bgStreaks = [];
  (function buildBg() {
    var i;
    for (i = 0; i < 15; i++) {
      bgCells.push({
        x0: rand(0, 640),
        y: rand(FIELD_TOP + 14, FIELD_BOTTOM - 14),
        r: 3 + Math.floor(rand(0, 6)),
        par: rand(0.16, 0.5),
        ph: rand(0, 6.28),
        sp: rand(0.5, 1.3)
      });
    }
    for (i = 0; i < 34; i++) {
      bgDust.push({
        x0: rand(0, 640),
        y: rand(FIELD_TOP + 2, FIELD_BOTTOM - 2),
        par: rand(1.1, 2.0),
        s: rand(0, 1) < 0.35 ? 2 : 1,
        c: rand(0, 1) < 0.55 ? '#ff6b8a' : '#ffd166'
      });
    }
    for (i = 0; i < 9; i++) {
      bgStreaks.push({ x0: rand(0, 700), y: rand(FIELD_TOP, FIELD_BOTTOM), par: rand(1.4, 2.6), len: rand(18, 70) });
    }
  })();

  var bgGrad = ctx.createLinearGradient(0, FIELD_TOP, 0, FIELD_BOTTOM);
  bgGrad.addColorStop(0, '#4a0b24');
  bgGrad.addColorStop(0.45, '#651135');
  bgGrad.addColorStop(1, '#2b0620');

  var shadeTop = ctx.createLinearGradient(0, FIELD_TOP, 0, FIELD_TOP + 26);
  shadeTop.addColorStop(0, 'rgba(0,0,0,0.5)');
  shadeTop.addColorStop(1, 'rgba(0,0,0,0)');

  var shadeBottom = ctx.createLinearGradient(0, FIELD_BOTTOM - 26, 0, FIELD_BOTTOM);
  shadeBottom.addColorStop(0, 'rgba(0,0,0,0)');
  shadeBottom.addColorStop(1, 'rgba(0,0,0,0.5)');

  /* ───────────────────────────── flow ───────────────────────────── */

  function startGame() {
    G.mode = 'playing';
    G.run = 0;
    G.scroll = 0;
    G.speed = 152;
    G.score = 0;
    G.glucose = 60;
    G.combo = 0;
    G.comboTimer = 0;
    G.maxCombo = 0;
    G.carbs = 0;
    G.lastCarb = 0;
    G.gatesPassed = 0;
    G.distance = 0;
    G.storm = { active: false, timeLeft: 0, nextIn: 15, count: 0 };
    G.shake = 0;
    G.flash = 0;
    G.hitstop = 0;
    G.speedPenalty = 1;
    G.player = { lane: 1, y: LANES[1], tilt: 0, invuln: 0 };
    G.ents.length = 0;
    G.parts.length = 0;
    G.floats.length = 0;
    G.spawnTimer = 1.6;
    G.sinceGate = 0;
    /* a first-time player gets ten seconds of the band explained while they
       play, not a wall of text on the title screen */
    G.lesson = wasTaught() ? 0 : 10;
    G.banner = null;
    G.trend = 0;
    G.hist.length = 0;
    G.gateSeen = false;
    G.alarm = 0;
    G.lastInten = -1;
    G.trailTimer = 0;
    G.hint = '';
    G.steered = false;
    G.over = { t: 0, cause: '', sub: '', rows: [] };

    window.HypoAudio.init();
    window.HypoAudio.sfx.start();
    window.HypoAudio.setMusic('play');
    window.HypoAudio.setIntensity(0.35);
    announce('Run started. Glucose sixty percent.');
    document.dispatchEvent(new CustomEvent('hypodash:start'));
  }

  function toTitle() {
    G.mode = 'title';
    G.ents.length = 0;
    G.parts.length = 0;
    G.floats.length = 0;
    G.banner = null;
    window.HypoAudio.setMusic('menu');
    announce('Title screen. Press Enter to start.');
  }

  /* a canvas cannot be read out, so state changes are mirrored into a polite
     live region for screen readers */
  var statusEl = document.getElementById('a11y-status');

  function announce(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function pauseGame(on) {
    if (on && G.mode === 'playing') {
      G.mode = 'paused';
      window.HypoAudio.setMusic('menu');
      announce('Paused.');
    } else if (!on && G.mode === 'paused') {
      G.mode = 'playing';
      window.HypoAudio.setMusic('play');
      announce('Resumed.');
    }
  }

  function gameOver(cause) {
    if (G.mode === 'gameover') return;
    G.mode = 'gameover';
    G.over = {
      t: 0,
      cause: cause,
      sub: cause === 'HYPOGLYCEMIA' ? 'BLOOD GLUCOSE DEPLETED' : 'INSULIN OVERLOAD',
      rows: []
    };
    announce(cause === 'HYPOGLYCEMIA'
      ? 'Hypoglycemia. Blood glucose depleted.'
      : 'Hyperglycemia. Insulin overload.');
    document.dispatchEvent(new CustomEvent('hypodash:gameover'));
    G.shake = 14;
    G.flash = 0.65;
    burst(PLAYER_X, G.player.y, 26, C.amber);
    burst(PLAYER_X, G.player.y, 14, C.red);

    /* personal bests, plus what this run added or lost against them */
    var prev = { score: G.pbs.score, distance: G.pbs.distance, gates: G.pbs.gates, combo: G.pbs.combo };
    var cur = { score: Math.floor(G.score), distance: Math.floor(G.distance), gates: G.gatesPassed, combo: G.maxCombo };
    G.pbs.score = Math.max(G.pbs.score, cur.score);
    G.pbs.distance = Math.max(G.pbs.distance, cur.distance);
    G.pbs.gates = Math.max(G.pbs.gates, cur.gates);
    G.pbs.combo = Math.max(G.pbs.combo, cur.combo);
    try { localStorage.setItem(PB_KEY, JSON.stringify(G.pbs)); } catch (e) { /* storage blocked */ }

    G.over.rows = [
      { label: 'SCORE', value: pad(cur.score, 6), delta: cur.score - prev.score },
      { label: 'BEST', value: pad(G.pbs.score, 6), delta: 0 },
      { label: 'DISTANCE', value: cur.distance + ' M', delta: cur.distance - prev.distance },
      { label: 'CARBS', value: String(G.carbs), delta: 0 },
      { label: 'GATES', value: String(cur.gates), delta: cur.gates - prev.gates },
      { label: 'MAX COMBO', value: 'x' + cur.combo, delta: cur.combo - prev.combo }
    ];

    /* arrived from a card: how far this run was from the score it promised */
    if (TARGET) {
      G.over.rows.push({ label: 'TARGET', value: pad(TARGET, 6), delta: cur.score - TARGET });
    }

    if (G.lesson > 0) markTaught();

    window.HypoAudio.sfx.gameover();
    window.HypoAudio.setMusic('menu');
  }

  /* ───────────────────────────── input ───────────────────────────── */

  var BLOCK_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyP', 'KeyM', 'Escape'];

  function move(dir) {
    var p = G.player;
    var next = clamp(p.lane + dir, 0, 2);
    if (next !== p.lane) {
      p.lane = next;
      window.HypoAudio.sfx.move();
    }
  }

  function onKey(code) {
    if (code === 'KeyM') {
      window.HypoAudio.toggleMuted();
      return;
    }
    if (G.mode === 'title') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyW' || code === 'NumpadEnter') startGame();
      return;
    }
    if (G.mode === 'playing') {
      if (code === 'ArrowUp' || code === 'KeyW') move(-1);
      else if (code === 'ArrowDown' || code === 'KeyS') move(1);
      else if (code === 'KeyP' || code === 'Escape') pauseGame(true);
      return;
    }
    if (G.mode === 'paused') {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') pauseGame(false);
      return;
    }
    if (G.mode === 'gameover') {
      if (G.over.t > 0.55 && (code === 'Enter' || code === 'Space' || code === 'NumpadEnter')) startGame();
      else if (code === 'Escape') toTitle();
    }
  }

  window.addEventListener('keydown', function (e) {
    if (BLOCK_KEYS.indexOf(e.code) !== -1) e.preventDefault();
    if (e.repeat) return;
    window.HypoAudio.init();
    onKey(e.code);
  }, { passive: false });

  var dragging = false;

  function canvasPos(ev) {
    var r = canvas.getBoundingClientRect();
    var lx = (ev.clientX - r.left) * (VW / (r.width || 1));
    var ly = (ev.clientY - r.top) * (VH / (r.height || 1));
    /* portrait: the stream runs down the screen, so local x is the lane */
    return PORTRAIT ? { x: ly, y: lx } : { x: lx, y: ly };
  }

  function laneFromY(y) {
    var best = 0;
    var bd = 1e9;
    for (var i = 0; i < LANES.length; i++) {
      var d = Math.abs(y - LANES[i]);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    ev.preventDefault();
    window.HypoAudio.init();
    var pos = canvasPos(ev);
    if (G.mode === 'title') { startGame(); return; }
    if (G.mode === 'gameover') {
      if (G.over.t > 0.55) startGame();
      return;
    }
    if (G.mode === 'paused') { pauseGame(false); return; }
    if (G.mode === 'playing') {
      dragging = true;
      moveToLane(laneFromY(pos.y));
      try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* ignore */ }
    }
  });

  canvas.addEventListener('pointermove', function (ev) {
    if (!dragging || G.mode !== 'playing') return;
    moveToLane(laneFromY(canvasPos(ev).y));
  });

  function moveToLane(lane) {
    if (lane !== G.player.lane) {
      G.player.lane = lane;
      G.steered = true;
      window.HypoAudio.sfx.move();
    }
  }

  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) {
    canvas.addEventListener(t, function () { dragging = false; });
  });

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && G.mode === 'playing') pauseGame(true);
  });

  /* ───────────────────────────── update ───────────────────────────── */

  function update(dt) {
    G.time += dt;
    G.shake = Math.max(0, G.shake - dt * 30);
    G.flash = Math.max(0, G.flash - dt * 2.6);
    if (G.banner) {
      G.banner.t -= dt;
      if (G.banner.t <= 0) G.banner = null;
    }

    if (G.mode === 'title') {
      G.scroll += 48 * dt;
      updateParticles(dt);
      updateFloats(dt);
      return;
    }
    if (G.mode === 'playing') {
      updatePlay(dt);
      updateParticles(dt);
      updateFloats(dt);
      return;
    }
    if (G.mode === 'gameover') {
      G.over.t += dt;
      updateParticles(dt);
      updateFloats(dt);
    }
  }

  function updatePlay(dt) {
    G.run += dt;
    if (G.lesson > 0) G.lesson = Math.max(0, G.lesson - dt);
    G.hitstop = Math.max(0, G.hitstop - dt);
    var frozen = G.hitstop > 0;

    updateStorm(dt);

    var base = 152 + Math.min(190, G.run * 4.4);
    G.speedPenalty = Math.min(1, G.speedPenalty + dt * 0.75);
    G.speed = base * (G.storm.active ? 1.2 : 1) * G.speedPenalty;

    var dx = frozen ? 0 : G.speed * dt;
    G.scroll += dx;
    G.distance = G.scroll / 24;
    G.score += dx * 0.05;

    var p = G.player;
    var prevY = p.y;
    p.y = lerp(p.y, LANES[p.lane], Math.min(1, dt * 15));
    p.tilt = clamp(((p.y - prevY) / dt) * 0.0011, -0.3, 0.3);
    if (p.invuln > 0) p.invuln -= dt;

    G.trailTimer -= dt;
    if (G.trailTimer <= 0 && !frozen) {
      G.trailTimer = 0.03;
      spawnTrail();
    }

    var band = safeBand();
    var strays = G.glucose < band.lo || G.glucose > band.hi;
    var drain = HypoRules.drainRate(G.speed, G.storm.active, strays);
    if (G.run < 4) drain *= 0.6;
    addGlucose(-drain * dt);

    if (G.combo > 0) {
      G.comboTimer -= dt;
      if (G.comboTimer <= 0) G.combo = 0;
    }

    if (!frozen) spawnLogic(dt);
    updateEntities(dt, dx);
    updateTrend(dt);

    var danger = G.glucose < 22 || G.glucose > 84;
    if (danger) {
      G.alarm -= dt;
      if (G.alarm <= 0) {
        G.alarm = 0.6;
        window.HypoAudio.sfx.warn(G.glucose < 22);
      }
    } else {
      G.alarm = 0;
    }

    var inten = clamp(0.3 + G.run * 0.004 + (G.storm.active ? 0.4 : 0), 0, 1);
    var bucket = Math.round(inten * 4);
    if (bucket !== G.lastInten) {
      G.lastInten = bucket;
      window.HypoAudio.setIntensity(inten);
    }

    /* in portrait a drag is the whole control scheme, so its hint waits until
       one has actually happened instead of counting down from the start */
    if (G.lesson > 0) {
      /* the first line of the lesson sits where the hint would */
      G.hint = G.lesson > 6 ? '' : PORTRAIT ? 'DRAG LEFT / RIGHT TO STEER' : 'UP / DOWN TO CHANGE LANE';
    } else if (G.run < 5 || (PORTRAIT && !G.steered && G.run < 9)) {
      G.hint = PORTRAIT ? 'DRAG LEFT / RIGHT TO STEER' : 'UP / DOWN TO CHANGE LANE';
    } else if (G.gateSeen && G.run < 13) {
      G.hint = 'THREAD THE INSULIN GATE GAP';
    } else {
      G.hint = '';
    }

    if (G.glucose <= 0) gameOver('HYPOGLYCEMIA');
    else if (G.glucose >= 100) gameOver('HYPERGLYCEMIA');
  }

  function updateStorm(dt) {
    var s = G.storm;
    if (s.active) {
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) {
        s.active = false;
        s.nextIn = Math.max(8, 20 - G.run * 0.05) + rand(0, 5);
        G.banner = { text: 'STORM CLEARED', sub: 'GLUCOSE STABLE', t: 2, max: 2, color: C.cyan };
        window.HypoAudio.sfx.perfect();
        window.HypoAudio.setIntensity(0.5);
      }
      return;
    }
    s.nextIn -= dt;
    if (s.nextIn <= 0 && G.run > 8) {
      s.active = true;
      s.timeLeft = 7 + Math.min(4, G.run * 0.02);
      s.count++;
      G.banner = { text: 'GLUCOSE STORM', sub: 'FIND THE INSULIN GATES', t: 2.4, max: 2.4, color: C.red };
      G.shake = 8;
      window.HypoAudio.sfx.storm();
      window.HypoAudio.setIntensity(1);
    }
  }

  function updateTrend(dt) {
    G.hist.push({ t: G.run, v: G.glucose });
    while (G.hist.length > 1 && G.run - G.hist[0].t > 0.5) G.hist.shift();
    var first = G.hist[0];
    var span = Math.max(0.12, G.run - first.t);
    var rate = (G.glucose - first.v) / span;
    G.trend = clamp(rate / 6, -1, 1);
  }

  function addGlucose(v) {
    G.glucose = clamp(G.glucose + v, 0, 100);
  }

  /* the euglycemic band and the carb curve live in rules.js, so the tests can
     exercise them without a canvas */
  function safeBand() {
    return HypoRules.safeBand(G.run);
  }

  var CARB_TOP = HypoRules.CARB_TOP;
  function carbValue() {
    return HypoRules.carbValue(G.carbs, G.run);
  }

  function scoreMult() {
    return 1 + Math.min(4, Math.floor(G.combo / 5) * 0.5);
  }

  /* ───────────────────────────── spawning ───────────────────────────── */

  function spawnLogic(dt) {
    G.sinceGate += dt;
    G.spawnTimer -= dt;
    if (G.spawnTimer > 0) return;

    G.spawnTimer = G.storm.active ? rand(0.36, 0.54) : rand(0.6, 0.9);

    var orbChance = G.storm.active ? 0.42 : 0.6;
    if (G.glucose < 30) orbChance += 0.22;
    if (G.glucose > 78) orbChance -= 0.22;

    var minGateGap = G.storm.active ? 0.62 : 0.9;
    /* the opening gate gets an extra second of lead so the first read is fair */
    var forceGate = G.sinceGate > HypoRules.gateLead(G.gateSeen);

    if (forceGate || (G.sinceGate > minGateGap && Math.random() > orbChance)) spawnGate();
    else spawnOrbs();
  }

  function spawnOrbs() {
    var lane, i, dir, gap;
    if (Math.random() < 0.3) {
      lane = Math.floor(rand(0, 3));
      dir = Math.random() < 0.5 ? 1 : -1;
      gap = Math.max(26, G.speed * 0.16);
      for (i = 0; i < 3; i++) {
        G.ents.push(makeOrb(W + 40 + i * gap, LANES[clamp(lane + dir * i, 0, 2)] + rand(-4, 4)));
      }
    } else {
      lane = Math.floor(rand(0, 3));
      G.ents.push(makeOrb(W + 40, LANES[lane] + rand(-5, 5)));
    }
  }

  function makeOrb(x, y) {
    return { type: 'orb', x: x, y: y, r: 7, seed: Math.random(), dead: false };
  }

  function spawnGate() {
    var first = !G.gateSeen;
    G.sinceGate = 0;
    G.gateSeen = true;
    G.ents.push({
      type: 'gate',
      x: W + 40,
      w: 20,
      gapLane: Math.floor(rand(0, 3)),
      /* the very first gate of the first run is wider: an easy thread to learn on */
      gapH: (first && G.lesson > 0 ? 64 : 50) - Math.min(12, G.run * 0.06),
      passed: false,
      crashed: false,
      seed: Math.random()
    });
  }

  function gateBlocks(e) {
    var cy = LANES[e.gapLane];
    var gTop = cy - e.gapH / 2;
    var gBot = cy + e.gapH / 2;
    return [
      { x: e.x, y: FIELD_TOP, w: e.w, h: gTop - FIELD_TOP },
      { x: e.x, y: gBot, w: e.w, h: FIELD_BOTTOM - gBot }
    ];
  }

  function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function updateEntities(dt, dx) {
    var left = PLAYER_X - HIT_W / 2;
    var top = G.player.y - HIT_H / 2;

    for (var i = G.ents.length - 1; i >= 0; i--) {
      var e = G.ents[i];
      e.x -= dx;

      if (e.type === 'orb') {
        if (!e.dead) {
          var bob = Math.sin(G.time * 5 + e.seed * 9) * 2;
          var d = Math.hypot(e.x - PLAYER_X, e.y + bob - G.player.y);
          if (d < 17) collect(e);
        }
      } else if (e.type === 'gate') {
        if (!e.passed && !e.crashed && e.x + e.w < left) {
          e.passed = true;
          passGate(e);
        }
        if (!e.crashed && G.player.invuln <= 0) {
          var blocks = gateBlocks(e);
          for (var b = 0; b < blocks.length; b++) {
            var blk = blocks[b];
            if (blk.h > 0 && overlap(left, top, HIT_W, HIT_H, blk.x, blk.y, blk.w, blk.h)) {
              crash(e);
              break;
            }
          }
        }
      }

      if (e.dead || e.x < -80) G.ents.splice(i, 1);
    }
  }

  function collect(e) {
    e.dead = true;
    var val = carbValue();
    G.carbs++;
    G.combo++;
    G.comboTimer = 2.4;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    var gain = Math.round(25 * scoreMult());
    G.score += gain;
    addGlucose(val);
    addFloat(e.x, e.y - 8, '+' + gain, C.amberLite);
    /* one float per pickup is enough: the second only earns its place when the
       sugar has actually weakened, not while the opening ramp is still warming */
    if (val < G.lastCarb) addFloat(e.x, e.y - 19, 'GLU +' + val, C.dim);
    G.lastCarb = val;
    burst(e.x, e.y, 8, C.amber);
    G.flash = Math.max(G.flash, 0.08);
    window.HypoAudio.sfx.pickup(G.combo);
  }

  function passGate(e) {
    var cy = LANES[e.gapLane];
    var perfect = Math.abs(G.player.y - cy) < 8;
    G.gatesPassed++;
    G.combo += perfect ? 2 : 1;
    G.comboTimer = 2.4;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    var gain = Math.round((perfect ? 120 : 60) * scoreMult());
    G.score += gain;
    /* gates pull glucose back down toward the safe band, never below it */
    var coolBase = perfect ? 3 : 4;
    var cool = G.glucose > 60 ? Math.min(coolBase, (G.glucose - 60) * 0.25) : 0;
    addGlucose(-cool);
    addFloat(e.x + e.w / 2, cy - 18, cool >= 1 ? '-' + Math.round(cool) : 'STABLE', C.cyan);
    if (perfect) addFloat(e.x + e.w / 2, cy - 30, 'PERFECT +' + gain, C.amberLite);
    burst(e.x + e.w / 2, cy, 7, C.cyan);
    if (perfect) window.HypoAudio.sfx.perfect();
    else window.HypoAudio.sfx.gate();
  }

  function crash(e) {
    e.crashed = true;
    e.passed = true;
    var p = G.player;
    p.invuln = 1.2;
    G.combo = 0;
    G.speedPenalty = 0.55;
    addGlucose(-14);
    G.shake = 10;
    G.flash = 0.42;
    G.hitstop = 0.08;
    G.score = Math.max(0, G.score - 40);
    addFloat(PLAYER_X + 6, p.y - 16, '-14', C.red);
    burst(PLAYER_X, p.y, 16, C.red);
    window.HypoAudio.sfx.crash();
  }

  /* ───────────────────────────── particles ───────────────────────────── */

  function burst(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      if (G.parts.length > 300) break;
      var a = rand(0, Math.PI * 2);
      var sp = rand(30, 170);
      G.parts.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp - 40,
        vy: Math.sin(a) * sp,
        life: rand(0.25, 0.6),
        max: 0.6,
        size: rand(0, 1) < 0.4 ? 2 : 1,
        color: color
      });
    }
  }

  function spawnTrail() {
    if (G.parts.length > 300) return;
    var p = G.player;
    G.parts.push({
      x: PLAYER_X - 17,
      y: p.y + rand(-3, 3),
      vx: -rand(70, 170),
      vy: rand(-14, 14),
      life: 0.32,
      max: 0.32,
      size: 2,
      color: Math.random() < 0.45 ? C.amberLite : C.orange
    });
  }

  function updateParticles(dt) {
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) G.parts.splice(i, 1);
    }
  }

  function addFloat(x, y, text, color) {
    G.floats.push({ x: x, y: y, text: text, color: color, life: 0.9, max: 0.9 });
  }

  function updateFloats(dt) {
    for (var i = G.floats.length - 1; i >= 0; i--) {
      var f = G.floats[i];
      f.y -= 26 * dt;
      f.life -= dt;
      if (f.life <= 0) G.floats.splice(i, 1);
    }
  }

  /* ───────────────────────────── drawing ───────────────────────────── */

  function wrap(x0, par) {
    var span = W + 200;
    var x = (x0 - G.scroll * par) % span;
    if (x < 0) x += span;
    return x - 100;
  }

  function drawWalls() {
    var x, w, edge, i;

    px(0, 36, W, FIELD_TOP - 36, '#26061a');
    for (i = 0; i < 2; i++) {
      px(0, 36 + i * 4, W, 1, 'rgba(0,0,0,0.35)');
    }
    for (x = 0; x < W; x += 3) {
      w = Math.sin((x + G.scroll * 0.42) * 0.019) * 2.6 + Math.sin((x - G.scroll * 0.2) * 0.047) * 1.1;
      edge = FIELD_TOP - 6 + w;
      px(x, edge, 3, FIELD_TOP - edge, '#3f0f27');
      px(x, edge, 3, 2, C.wallLit);
      px(x, edge - 1, 3, 1, '#ff86aa');
    }

    px(0, FIELD_BOTTOM, W, H - FIELD_BOTTOM, '#26061a');
    for (x = 0; x < W; x += 3) {
      w = Math.sin((x + G.scroll * 0.38) * 0.021) * 2.6 + Math.sin((x - G.scroll * 0.24) * 0.05) * 1.1;
      edge = FIELD_BOTTOM + 6 + w;
      px(x, FIELD_BOTTOM, 3, edge - FIELD_BOTTOM, '#3f0f27');
      px(x, edge - 2, 3, 2, C.wallLit);
      px(x, edge, 3, 1, '#ff86aa');
    }
  }

  function drawBackground() {
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, FIELD_BOTTOM);

    var i, x, d, c;

    ctx.globalAlpha = 0.45;
    for (i = 0; i < bgDust.length; i++) {
      d = bgDust[i];
      x = wrap(d.x0, d.par);
      px(x, d.y, d.s * 3, d.s, d.c);
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < bgCells.length; i++) {
      c = bgCells[i];
      x = wrap(c.x0, c.par);
      var y = c.y + Math.sin(G.time * c.sp + c.ph) * 3;
      pxDonut(x, y, c.r, Math.max(1, c.r - 3), C.cell);
      px(x - c.r + 1, y - c.r + 2, 2, 1, '#ff9db3');
    }

    var storm = G.storm.active;
    ctx.globalAlpha = storm ? 0.55 : 0.14;
    for (i = 0; i < bgStreaks.length; i++) {
      var s = bgStreaks[i];
      x = wrap(s.x0, s.par);
      px(x, s.y, storm ? s.len * 1.6 : s.len, 1, storm ? '#ff8fb0' : '#ff9a3c');
    }
    ctx.globalAlpha = 1;

    drawWalls();

    ctx.fillStyle = shadeTop;
    ctx.fillRect(0, FIELD_TOP, W, 26);
    ctx.fillStyle = shadeBottom;
    ctx.fillRect(0, FIELD_BOTTOM - 26, W, 26);
  }

  function tri(cx, cy, dir, color) {
    for (var i = 0; i < 4; i++) {
      var w = 7 - i * 2;
      px(cx - w / 2, dir > 0 ? cy + i : cy - i, w, 1, color);
    }
  }

  function drawGate(e) {
    var blocks = gateBlocks(e);
    var cy = LANES[e.gapLane];
    var gTop = cy - e.gapH / 2;
    var gBot = cy + e.gapH / 2;
    var off = (G.scroll * 0.9) % 12;

    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.h <= 2) continue;

      px(b.x, b.y, b.w, b.h, '#052a29');
      px(b.x + 1, b.y, b.w - 2, b.h, '#0c5450');

      /* moving energy bands inside the wall */
      for (var y = b.y + off; y < b.y + b.h; y += 12) {
        px(b.x + 3, y, b.w - 6, 3, 'rgba(57,245,208,0.22)');
      }

      /* bright rails so the barrier reads as solid, not scaffolding */
      px(b.x, b.y, 3, b.h, '#2bd6b8');
      px(b.x + b.w - 3, b.y, 3, b.h, '#14897e');
      px(b.x, b.y, 1, b.h, '#a9fff0');

      /* thick glowing lip on the side that faces the opening */
      var mouthY = b.y <= FIELD_TOP + 1 ? b.y + b.h - 4 : b.y;
      px(b.x, mouthY, b.w, 4, C.cyan);
      px(b.x, mouthY + 1, b.w, 2, '#e6fffa');
    }

    /* the opening must read as empty space, not another wall segment */
    var pulse = 0.55 + Math.sin(G.time * 7 + e.seed * 9) * 0.25;
    ctx.globalAlpha = 0.45 * pulse;
    px(e.x, gTop - 2, e.w, 2, C.cyan);
    px(e.x, gBot, e.w, 2, C.cyan);
    ctx.globalAlpha = 0.09;
    px(e.x + e.w / 2 - 1, gTop, 2, e.gapH, C.cyan);
    ctx.globalAlpha = 1;
    px(e.x, gTop, 2, 7, C.cyan);
    px(e.x + e.w - 2, gTop, 2, 7, C.cyan);
    px(e.x, gBot - 7, 2, 7, C.cyan);
    px(e.x + e.w - 2, gBot - 7, 2, 7, C.cyan);

    tri(e.x + e.w / 2, gTop - 9, 1, C.cyan);
    tri(e.x + e.w / 2, gBot + 9, -1, C.cyan);
  }

  /* p is how much sugar is left in the orb (0..1): it sets the brightness, the
     halo and how much of the shell is filled, so a weak orb reads at a glance */
  function drawOrbAt(x, y, r, p) {
    var alpha = 0.45 + 0.55 * p;
    var fill = 0.5 + 0.5 * p;
    var pulse = 0.5 + Math.sin(G.time * 6 + x * 0.1) * 0.5;
    var boost = G.glucose < 30 ? 0.1 : 0;
    ctx.globalAlpha = (0.12 + pulse * 0.1 + boost) * alpha;
    pxCircle(x, y, r + 2 + 3 * alpha, C.orange);
    ctx.globalAlpha = alpha;
    pxCircle(x, y, r, C.amberDeep);
    pxCircle(x, y - 1, Math.round(r * fill), C.amber);
    pxCircle(x - 1, y - 2, Math.round((r - 2) * fill), C.amberLite);
    /* the glint is what makes an orb look potent, so a weakened one loses it */
    if (p >= 0.75) px(x - 1, y - 4, 2, 2, '#fffdf2');
    ctx.globalAlpha = 1;
  }

  function drawEnts() {
    var potency = carbValue() / CARB_TOP;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, FIELD_TOP, W, FIELD_BOTTOM - FIELD_TOP);
    ctx.clip();
    for (var i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      if (e.type === 'gate') drawGate(e);
      else drawOrbAt(e.x, e.y + Math.sin(G.time * 5 + e.seed * 9) * 2, e.r, potency);
    }
    ctx.restore();
  }

  function drawCapsule(cx, cy, hurt) {
    var w = PLAYER_W;
    var h = PLAYER_H;

    ctx.globalAlpha = hurt ? 0.3 : 0.18;
    pxCircle(cx, cy, 16, hurt ? C.red : C.orange);
    ctx.globalAlpha = 1;

    pillPath(cx, cy, w + 2, h + 2);
    ctx.fillStyle = '#2b0f02';
    ctx.fill();

    var g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
    g.addColorStop(0, hurt ? '#ffb3bf' : '#ffeab4');
    g.addColorStop(0.45, hurt ? '#ff4d6d' : C.amber);
    g.addColorStop(1, hurt ? '#b31130' : '#d07f1e');

    ctx.save();
    pillPath(cx, cy, w, h);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    px(cx - 4, cy - h / 2, 4, h, C.cyan);
    px(cx - 4, cy - h / 2, 1, h, '#bffff2');
    px(cx - 1, cy - h / 2, 1, h, C.cyanDim);
    px(cx + 3, cy - 4, 8, 8, '#2a1206');
    px(cx + 4, cy - 3, 6, 6, C.cyan);
    px(cx + 5, cy - 2, 3, 3, '#eafffb');
    px(cx - w / 2 + 4, cy - h / 2 + 1, w - 10, 2, 'rgba(255,255,255,0.5)');

    ctx.restore();
  }

  function drawPlayer() {
    var p = G.player;
    if (p.invuln > 0 && Math.floor(G.time * 14) % 2 === 0) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, FIELD_TOP, W, FIELD_BOTTOM - FIELD_TOP);
    ctx.clip();
    ctx.translate(PLAYER_X, p.y);

    for (var i = 0; i < 3; i++) {
      var off = 4 + i * 7 + ((G.scroll * 0.6 + i * 13) % 12);
      var yy = -4 + i * 4 + Math.sin(G.time * 9 + i) * 1.5;
      ctx.globalAlpha = 0.45 - i * 0.11;
      px(-18 - off, yy, 10 + i * 4, 1, i === 0 ? C.amberLite : C.orange);
    }
    ctx.globalAlpha = 1;

    ctx.rotate(p.tilt * 0.55);

    var fl = 4 + Math.sin(G.time * 40) * 2 + Math.random() * 2;
    px(-18 - fl, -2, fl, 4, '#ff7b2e');
    px(-16 - fl, -1, fl, 2, C.amber);
    px(-15 - fl * 0.5, -1, 3, 2, '#fffbe8');

    drawCapsule(0, 0, p.invuln > 0);
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      px(p.x, p.y, p.size, p.size, p.color);
    }
    ctx.globalAlpha = 1;
  }

  /* drawn outside the world transform, so the numbers stay upright */
  function drawFloats() {
    for (var i = 0; i < G.floats.length; i++) {
      var f = G.floats[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, (f.life / f.max) * 1.7));
      if (PORTRAIT) txt(f.text, f.y, f.x, { color: f.color, align: 'center', shadow: '#12030c' });
      else txt(f.text, f.x, f.y, { color: f.color, align: 'center', shadow: '#12030c' });
    }
    ctx.globalAlpha = 1;
  }

  function drawOverlayFx() {
    if (G.storm.active) {
      var sp = 0.09 + Math.sin(G.time * 6) * 0.035;
      ctx.fillStyle = 'rgba(255,46,99,' + sp.toFixed(3) + ')';
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }
    if (G.mode === 'playing') {
      var band = safeBand();
      var low = G.glucose < band.lo;
      var high = G.glucose > band.hi;
      if (low || high) {
        var a = 0.05 + (0.5 + Math.sin(G.time * 8) * 0.5) * 0.09;
        ctx.fillStyle = low ? 'rgba(255,30,70,' + a.toFixed(3) + ')' : 'rgba(255,160,40,' + a.toFixed(3) + ')';
        ctx.fillRect(-30, -30, W + 60, H + 60);
      }
    }
    if (G.flash > 0.01) {
      ctx.globalAlpha = Math.min(0.42, G.flash);
      ctx.fillStyle = '#ffd9a0';
      ctx.fillRect(-30, -30, W + 60, H + 60);
      ctx.globalAlpha = 1;
    }
  }

  /* ───────────────────────────── HUD ───────────────────────────── */

  function statusInfo() {
    var g = G.glucose;
    var b = safeBand();
    if (g < 22) return { label: 'HYPOGLYCEMIA', color: C.red };
    if (g > 84) return { label: 'HYPERGLYCEMIA', color: C.orange };
    if (g < b.lo) return { label: 'LOW GLUCOSE', color: C.orange };
    if (g > b.hi) return { label: 'HIGH GLUCOSE', color: C.amber };
    return { label: 'EUGLYCEMIA', color: C.green };
  }

  function drawTrendArrow(x, y, v) {
    var dir = v < -0.28 ? -1 : v > 0.28 ? 1 : 0;
    var col = dir < 0 ? '#ff8a5c' : dir > 0 ? C.amber : C.green;
    if (dir === 0) {
      px(x + 1, y + 3, 6, 2, col);
      return;
    }
    for (var i = 0; i < 3; i++) {
      var w = 3 + i * 2;
      px(x + 3 - w / 2, dir > 0 ? y + i : y + 6 - i, w, 1, col);
    }
    px(x + 3, dir > 0 ? y + 3 : y, 1, 4, col);
  }

  function drawHUD() {
    if (PORTRAIT) return drawHUDPortrait();
    ctx.fillStyle = 'rgba(9,2,11,0.95)';
    ctx.fillRect(0, 0, W, 36);
    px(0, 0, W, 1, 'rgba(255,77,109,0.2)');
    px(0, 35, W, 1, 'rgba(255,77,109,0.32)');

    txt('SCORE', 8, 3, { color: C.dim });
    txt(pad(G.score, 6), 8, 12, { scale: 2, color: C.white });

    var bx = 176;
    var by = 12;
    var bw = 150;
    var bh = 9;
    var frac = G.glucose / 100;
    var info = statusInfo();

    txt('GLUCOSE', bx + bw / 2, 3, { color: C.dim, align: 'center' });
    drawTrendArrow(bx - 14, 12, G.trend);

    var band = safeBand();
    var bandL = bw * (band.lo / 100);
    var bandR = bw * (band.hi / 100);
    px(bx - 1, by - 1, bw + 2, bh + 2, '#000000');
    px(bx, by, bw, bh, '#1a0713');
    px(bx, by, bandL, bh, '#3a0a18');
    px(bx + bandR, by, bw - bandR, bh, '#3a0a18');
    px(bx + bandL, by, bandR - bandL, bh, '#123a2c');

    ctx.globalAlpha = G.glucose < 22 || G.glucose > 84 ? 0.65 + Math.sin(G.time * 12) * 0.35 : 1;
    px(bx, by, bw * frac, bh, info.color);
    ctx.globalAlpha = 1;

    for (var i = 1; i < 4; i++) px(bx + (bw / 4) * i, by, 1, bh, 'rgba(0,0,0,0.32)');

    /* the band narrows over a run, so its edges have to read above the fill */
    px(bx + bandL, by - 2, 1, bh + 4, 'rgba(150,255,225,0.55)');
    px(bx + bandR, by - 2, 1, bh + 4, 'rgba(150,255,225,0.55)');

    var mx = bx + bw * frac;
    px(mx - 1, by - 2, 3, bh + 4, C.white);
    px(mx, by - 1, 1, bh + 2, '#0a0207');

    txt(Math.round(G.glucose) + '%', bx + bw + 9, by, { color: C.dim });

    txt('BEST', W - 8, 3, { color: C.dim, align: 'right' });
    txt(pad(G.pbs.score, 6), W - 8, 12, { color: C.faint, align: 'right' });

    txt(info.label, W / 2, 26, { color: info.color, align: 'center' });

    if (G.combo > 1) {
      txt('x' + scoreMult().toFixed(1), W - 8, 26, { color: C.amber, align: 'right' });
    }
    if (G.storm.active) {
      txt('STORM ' + Math.ceil(G.storm.timeLeft) + 'S', 8, 26, { color: C.red });
    }
  }

  function drawBanner() {
    if (!G.banner) return;
    var b = G.banner;
    var a = Math.min(1, b.t * 1.6, (b.max - b.t) * 3);
    ctx.globalAlpha = Math.max(0, a);
    if (PORTRAIT) {
      txt(b.text, VW / 2, 70, { scale: 2, color: b.color, align: 'center', shadow: '#12030c' });
      txt(b.sub, VW / 2, 88, { color: C.white, align: 'center', shadow: '#12030c' });
      ctx.globalAlpha = 1;
      return;
    }
    txt(b.text, W / 2, 52, { scale: 2, color: b.color, align: 'center', shadow: '#12030c' });
    txt(b.sub, W / 2, 70, { color: C.white, align: 'center', shadow: '#12030c' });
    ctx.globalAlpha = 1;
  }

  /* the first ten seconds of the first run: what the band is, then what moves
     it. Drawn over the empty opening of the field, never over a gate. */
  function drawLesson() {
    if (G.lesson <= 0 || G.mode !== 'playing') return;
    var x = VW / 2;
    /* upright, the player sits right under the HUD, so the lesson drops into
       the empty middle of the field instead of on top of the car */
    var y = PORTRAIT ? 150 : 58;
    if (G.lesson > 6) {
      txt('STAY INSIDE THE GREEN BAND', x, y, { color: C.white, align: 'center', shadow: '#12030c' });
      /* upright the field is barely wider than the sentence, so it says the
         same thing in fewer words instead of running into the edges */
      txt(PORTRAIT ? 'EITHER END ENDS THE RUN' : 'BOTH ENDS OF THE BAR END THE RUN', x, y + 12,
        { color: C.dim, align: 'center', shadow: '#12030c' });
    } else if (!G.gateSeen) {
      txt('AMBER ORBS RAISE GLUCOSE', x, y, { color: C.amberLite, align: 'center', shadow: '#12030c' });
      txt('TEAL GATES COOL IT DOWN', x, y + 12, { color: C.cyan, align: 'center', shadow: '#12030c' });
    }
  }

  function drawHint() {
    if (!G.hint || G.mode !== 'playing') return;
    ctx.globalAlpha = 0.8;
    txt(G.hint, VW / 2, PORTRAIT ? VH - 18 : 240, { color: C.white, align: 'center', shadow: '#12030c' });
    ctx.globalAlpha = 1;
  }

  /* ───────────────────────────── screens ───────────────────────────── */

  function drawTitleUI() {
    if (PORTRAIT) return drawTitlePortrait();
    ctx.fillStyle = 'rgba(6,1,8,0.36)';
    ctx.fillRect(0, 0, W, H);

    txt('HYPODASH', W / 2 + 3, 55, { scale: 4, color: '#3d0413', align: 'center' });
    txt('HYPODASH', W / 2, 52, { scale: 4, color: '#ff8ba0', align: 'center' });
    txt('HYPODASH', W / 2, 50, { scale: 4, color: C.red, align: 'center' });

    txt('GLUCOSE FLOW REFLEX', W / 2, 90, { color: C.cyan, align: 'center' });

    drawEcg(106);

    drawOrbAt(126, 121, 6, 1);
    txt('FAST CARBS', 142, 118, { color: C.amberLite });
    txt('RAISE GLUCOSE', 254, 118, { color: C.faint });

    var gy = 137;
    px(120, gy - 7, 12, 6, C.cyanDim);
    px(120, gy + 1, 12, 6, C.cyanDim);
    px(120, gy - 7, 2, 6, C.cyan);
    px(130, gy - 7, 2, 6, C.cyan);
    px(120, gy + 1, 2, 6, C.cyan);
    px(130, gy + 1, 2, 6, C.cyan);
    txt('INSULIN GATES', 142, 134, { color: C.cyan });
    txt('COOL GLUCOSE', 254, 134, { color: C.faint });

    txt('KEEP THE BAR IN THE GREEN ZONE', W / 2, 152, { color: C.dim, align: 'center' });

    if (Math.sin(G.time * 4) > -0.35) {
      txt('PRESS ENTER TO START', W / 2, 170, { scale: 2, color: C.white, align: 'center', shadow: '#000000' });
    }
    txt('OR TAP / CLICK', W / 2, 188, { color: C.faint, align: 'center' });

    txt('ARROWS / WASD  MOVE    P  PAUSE    M  MUTE', W / 2, 206, { color: C.dim, align: 'center' });
    txt('BEST ' + pad(G.pbs.score, 6), W / 2, 224, { color: C.amber, align: 'center' });
    if (TARGET) {
      txt('TARGET ' + pad(TARGET, 6) + '  ·  BEAT IT', W / 2, 240, { color: C.cyan, align: 'center' });
    } else {
      txt('60 FPS  ·  WEB AUDIO SYNTH', W / 2, 240, { color: '#7a4d66', align: 'center' });
    }
  }

  function drawEcg(y) {
    var t = G.time * 120;
    for (var x = 60; x < W - 60; x += 3) {
      var phase = ((x + t) % 150) / 150;
      var h = 0;
      if (phase > 0.44 && phase < 0.5) h = -6 * ((phase - 0.44) / 0.06);
      else if (phase >= 0.5 && phase < 0.56) h = 6 * (1 - (phase - 0.5) / 0.06);
      else if (phase >= 0.62 && phase < 0.68) h = 3;
      ctx.globalAlpha = 0.35;
      px(x, y + h, 2, 1, C.red);
    }
    ctx.globalAlpha = 1;
  }

  function drawPause() {
    if (PORTRAIT) return drawPausePortrait();
    ctx.fillStyle = 'rgba(6,1,8,0.72)';
    ctx.fillRect(0, 0, W, H);
    txt('PAUSED', W / 2, 106, { scale: 3, color: C.white, align: 'center', shadow: '#000000' });
    txt('PRESS P TO RESUME', W / 2, 140, { color: C.dim, align: 'center' });
    txt('M  MUTE   ·   ESC  RESUME', W / 2, 156, { color: C.faint, align: 'center' });
  }

  function panel(x, y, w, h) {
    px(x, y, w, h, 'rgba(10,2,12,0.94)');
    px(x, y, w, 2, C.redDeep);
    px(x, y + h - 2, w, 2, C.redDeep);
    px(x, y, 2, h, C.redDeep);
    px(x + w - 2, y, 2, h, C.redDeep);
    px(x + 2, y + 2, w - 4, 1, 'rgba(255,77,109,0.28)');
  }

  function statRow(label, value, y, delta) {
    txt(label, 105, y, { color: C.faint });
    txt(value, 336, y, { color: C.white, align: 'right' });
    if (delta) {
      var up = delta > 0;
      txt((up ? '+' : '-') + Math.abs(delta), 382, y, { color: up ? C.green : C.dim, align: 'right' });
    }
  }

  function drawGameOver() {
    if (PORTRAIT) return drawGameOverPortrait();
    var a = clamp((G.over.t - 0.15) / 0.35, 0, 1);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(6,1,8,0.8)';
    ctx.fillRect(0, 0, W, H);

    panel(85, 46, 310, 172);

    var danger = G.over.cause === 'HYPOGLYCEMIA' ? C.red : C.orange;
    txt(G.over.cause, W / 2, 58, { scale: 2, color: danger, align: 'center', shadow: '#000000' });
    txt(G.over.sub, W / 2, 80, { color: C.faint, align: 'center' });
    px(105, 92, 270, 1, 'rgba(255,77,109,0.22)');

    var rows = G.over.rows || [];
    /* the optional TARGET row must not push the prompt off the panel */
    var gap = rows.length > 6 ? 10 : 12;
    for (var i = 0; i < rows.length; i++) statRow(rows[i].label, rows[i].value, 100 + i * gap, rows[i].delta);

    if (G.over.t > 0.55) {
      if (Math.sin(G.time * 4) > -0.3) {
        txt('PRESS ENTER TO RETRY', W / 2, 181, { scale: 2, color: C.white, align: 'center', shadow: '#000000' });
      }
      txt('ESC  TITLE', W / 2, 203, { color: C.faint, align: 'center' });
    }
    ctx.globalAlpha = 1;
  }

  /* ──────────────────────── portrait screens ────────────────────────
     Same pieces, laid out for a tall 270x480 canvas: the landscape screens
     stay exactly as they were, so only a phone held upright sees these.   */

  function drawHUDPortrait() {
    var info = statusInfo();
    var band = safeBand();
    var bx = 24;
    var by = 27;
    var bw = 192;
    var bh = 9;
    var bandL = bw * (band.lo / 100);
    var bandR = bw * (band.hi / 100);
    var frac = G.glucose / 100;
    var mx = bx + bw * frac;
    var i;

    ctx.fillStyle = 'rgba(9,2,11,0.95)';
    ctx.fillRect(0, 0, VW, 46);
    px(0, 0, VW, 1, 'rgba(255,77,109,0.2)');
    px(0, 45, VW, 1, 'rgba(255,77,109,0.32)');

    txt('SCORE', 6, 4, { color: C.dim });
    txt(pad(G.score, 6), 6, 12, { scale: 2, color: C.white });
    txt('BEST', VW - 6, 4, { color: C.dim, align: 'right' });
    txt(pad(G.pbs.score, 6), VW - 6, 12, { color: C.faint, align: 'right' });

    drawTrendArrow(6, 26, G.trend);

    px(bx - 1, by - 1, bw + 2, bh + 2, '#000000');
    px(bx, by, bw, bh, '#1a0713');
    px(bx, by, bandL, bh, '#3a0a18');
    px(bx + bandR, by, bw - bandR, bh, '#3a0a18');
    px(bx + bandL, by, bandR - bandL, bh, '#123a2c');

    ctx.globalAlpha = G.glucose < 22 || G.glucose > 84 ? 0.65 + Math.sin(G.time * 12) * 0.35 : 1;
    px(bx, by, bw * frac, bh, info.color);
    ctx.globalAlpha = 1;

    for (i = 1; i < 4; i++) px(bx + (bw / 4) * i, by, 1, bh, 'rgba(0,0,0,0.32)');
    px(bx + bandL, by - 2, 1, bh + 4, 'rgba(150,255,225,0.55)');
    px(bx + bandR, by - 2, 1, bh + 4, 'rgba(150,255,225,0.55)');

    px(mx - 1, by - 2, 3, bh + 4, C.white);
    px(mx, by - 1, 1, bh + 2, '#0a0207');

    txt(Math.round(G.glucose) + '%', bx + bw + 6, by, { color: C.dim });

    txt(info.label, VW / 2, 38, { color: info.color, align: 'center' });
    if (G.combo > 1) txt('x' + scoreMult().toFixed(1), VW - 6, 38, { color: C.amber, align: 'right' });
    if (G.storm.active) txt('STORM ' + Math.ceil(G.storm.timeLeft) + 'S', 6, 38, { color: C.red });
  }

  function drawTitlePortrait() {
    var gy = 214;

    ctx.fillStyle = 'rgba(6,1,8,0.36)';
    ctx.fillRect(0, 0, VW, VH);

    txt('HYPODASH', VW / 2 + 2, 98, { scale: 3, color: '#3d0413', align: 'center' });
    txt('HYPODASH', VW / 2, 96, { scale: 3, color: C.red, align: 'center' });
    txt('GLUCOSE FLOW REFLEX', VW / 2, 132, { color: C.cyan, align: 'center' });

    drawEcgPortrait(158);

    drawOrbAt(34, 190, 6, 1);
    txt('FAST CARBS', 46, 187, { color: C.amberLite });
    txt('RAISE GLUCOSE', 148, 187, { color: C.faint });

    px(30, gy - 5, 10, 5, C.cyanDim);
    px(30, gy + 1, 10, 5, C.cyanDim);
    px(30, gy - 5, 2, 5, C.cyan);
    px(38, gy - 5, 2, 5, C.cyan);
    px(30, gy + 1, 2, 5, C.cyan);
    px(38, gy + 1, 2, 5, C.cyan);
    txt('INSULIN GATES', 46, 211, { color: C.cyan });
    txt('COOL GLUCOSE', 148, 211, { color: C.faint });

    txt('KEEP THE BAR IN THE GREEN ZONE', VW / 2, 246, { color: C.dim, align: 'center' });

    if (Math.sin(G.time * 4) > -0.35) {
      txt('TAP TO START', VW / 2, 304, { scale: 2, color: C.white, align: 'center', shadow: '#000000' });
    }
    txt('DRAG LEFT / RIGHT TO STEER', VW / 2, 330, { color: C.faint, align: 'center' });
    txt('BEST ' + pad(G.pbs.score, 6), VW / 2, 360, { color: C.amber, align: 'center' });
    if (TARGET) {
      txt('TARGET ' + pad(TARGET, 6) + '  ·  BEAT IT', VW / 2, 386, { color: C.cyan, align: 'center' });
    }
    txt('60 FPS  ·  WEB AUDIO SYNTH', VW / 2, 408, { color: '#7a4d66', align: 'center' });
  }

  function drawEcgPortrait(y) {
    var t = G.time * 120;
    for (var x = 24; x < VW - 24; x += 3) {
      var phase = ((x + t) % 120) / 120;
      var h = 0;
      if (phase > 0.44 && phase < 0.5) h = -6 * ((phase - 0.44) / 0.06);
      else if (phase >= 0.5 && phase < 0.56) h = 6 * (1 - (phase - 0.5) / 0.06);
      else if (phase >= 0.62 && phase < 0.68) h = 3;
      ctx.globalAlpha = 0.35;
      px(x, y + h, 2, 1, C.red);
    }
    ctx.globalAlpha = 1;
  }

  function drawPausePortrait() {
    ctx.fillStyle = 'rgba(6,1,8,0.72)';
    ctx.fillRect(0, 0, VW, VH);
    txt('PAUSED', VW / 2, 196, { scale: 3, color: C.white, align: 'center', shadow: '#000000' });
    txt('TAP TO RESUME', VW / 2, 236, { color: C.dim, align: 'center' });
    txt('P  RESUME   ·   M  MUTE', VW / 2, 254, { color: C.faint, align: 'center' });
  }

  function drawGameOverPortrait() {
    var a = clamp((G.over.t - 0.15) / 0.35, 0, 1);
    if (a <= 0) return;

    var danger = G.over.cause === 'HYPOGLYCEMIA' ? C.red : C.orange;
    var rows = G.over.rows || [];
    var i, r, y, up;

    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(6,1,8,0.8)';
    ctx.fillRect(0, 0, VW, VH);

    panel(12, 46, VW - 24, 192);

    txt(G.over.cause, VW / 2, 58, { scale: 2, color: danger, align: 'center', shadow: '#000000' });
    txt(G.over.sub, VW / 2, 80, { color: C.faint, align: 'center' });
    px(28, 92, VW - 56, 1, 'rgba(255,77,109,0.22)');

    var gap = rows.length > 6 ? 11 : 13;
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      y = 100 + i * gap;
      txt(r.label, 28, y, { color: C.faint });
      txt(r.value, VW - 62, y, { color: C.white, align: 'right' });
      if (r.delta) {
        up = r.delta > 0;
        txt((up ? '+' : '-') + Math.abs(r.delta), VW - 28, y, {
          color: up ? C.green : C.dim,
          align: 'right'
        });
      }
    }

    if (G.over.t > 0.55) {
      if (Math.sin(G.time * 4) > -0.3) {
        txt('TAP TO RETRY', VW / 2, 190, { scale: 2, color: C.white, align: 'center', shadow: '#000000' });
      }
      /* no Esc key on a phone: point at the card instead */
      txt('SHARE THIS RUN', VW / 2, 212, { color: C.faint, align: 'center' });
    }
    ctx.globalAlpha = 1;
  }

  /* ───────────────────────────── frame ───────────────────────────── */

  var REDUCED_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function render() {
    var sh = REDUCED_MOTION ? 0 : G.shake;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#06010a';
    ctx.fillRect(0, 0, VW, VH);
    /* transpose the world: along the stream becomes down the screen, and the
       lanes become columns, with every sprite still drawn upright */
    if (PORTRAIT) ctx.transform(0, 1, 1, 0, 0, 0);
    if (sh > 0.3) ctx.translate(Math.round(rand(-sh, sh) * 0.6), Math.round(rand(-sh, sh) * 0.6));

    drawBackground();

    if (G.mode !== 'title') {
      drawEnts();
      if (G.mode !== 'gameover') drawPlayer();
      drawParticles();
    }

    drawOverlayFx();
    ctx.restore();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (G.mode !== 'title') drawFloats();
    ctx.restore();

    if (G.mode === 'title') {
      drawTitleUI();
    } else {
      drawHUD();
      drawBanner();
      drawHint();
      drawLesson();
      if (G.mode === 'paused') drawPause();
      if (G.mode === 'gameover') drawGameOver();
    }
  }

  var last = 0;
  var acc = 0;

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.2) dt = 0.2;
    acc += dt;
    var steps = 0;
    while (acc >= STEP && steps < 5) {
      update(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 5) acc = 0;
    render();
  }

  /* ───────────────────────────── layout ───────────────────────────── */

  function chooseView() {
    var portrait = false;
    if (window.matchMedia) portrait = window.matchMedia('(orientation: portrait)').matches;
    portrait = portrait && window.innerWidth <= 820;
    if (portrait !== PORTRAIT) {
      PORTRAIT = portrait;
      VW = PORTRAIT ? H : W;
      VH = PORTRAIT ? W : H;
      canvas.width = VW;
      canvas.height = VH;
      ctx.imageSmoothingEnabled = false;
      document.body.classList.toggle('is-portrait', PORTRAIT);
    }
    describeCanvas();
  }

  /* the control scheme changes with the layout, so the label has to follow */
  function describeCanvas() {
    canvas.setAttribute('aria-label', PORTRAIT
      ? 'HypoDash game screen. Drag left and right to change lane, tap to start, pause or retry.'
      : 'HypoDash game screen. Arrow keys or W and S change lane, P pauses, M mutes.');
  }

  function fit() {
    chooseView();
    var small = window.innerWidth < 720;
    var pad = small ? 8 : 18;
    var availW = window.innerWidth - pad * 2;
    var availH = window.innerHeight - (small ? 62 : 66);
    var scale = Math.min(availW / VW, availH / VH);
    if (scale >= 2) scale = Math.floor(scale);
    scale = Math.max(0.5, scale);
    canvas.style.width = Math.round(VW * scale) + 'px';
    canvas.style.height = Math.round(VH * scale) + 'px';
  }

  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();

  /* debug hook for automated smoke tests */
  window.HypoDash = {
    state: G,
    view: function () { return { portrait: PORTRAIT, w: VW, h: VH }; },
    start: startGame,
    pause: pauseGame,
    toTitle: toTitle,
    band: safeBand,
    carbValue: carbValue,
    tick: function (n, stepFn) {
      for (var i = 0; i < n; i++) {
        if (stepFn) stepFn(G, i);
        update(STEP);
      }
      render();
    }
  };

  /* paint one frame immediately so the canvas is never blank while rAF is throttled */
  render();
  requestAnimationFrame(frame);
})();
