/* HypoDash — Web Audio chiptune engine: procedural music loop + retro SFX. */
window.HypoAudio = (function () {
  'use strict';

  var ac = null;
  var master = null;
  var musicBus = null;
  var sfxBus = null;
  var noiseBuf = null;
  var muted = false;
  var musicOn = false;
  var scheduler = null;
  var nextStepTime = 0;
  var stepIndex = 0;
  var intensity = 0.4;

  var ROOTS = [45, 41, 48, 43]; /* A2  F2  C3  G2 */
  var ARP = [0, 7, 12, 15, 19, 15, 12, 7];

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function makeNoise() {
    var len = Math.floor(ac.sampleRate * 1.2);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function bpm() { return 112 + intensity * 44; }

  /* ------------------------------ instruments ----------------------------- */

  function kick(t, vol) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g);
    g.connect(musicBus);
    o.start(t);
    o.stop(t + 0.17);
  }

  function bass(f, t, dur) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    var fl = ac.createBiquadFilter();
    o.type = 'square';
    o.frequency.value = f;
    fl.type = 'lowpass';
    fl.frequency.value = 520;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(fl);
    fl.connect(musicBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function lead(f, t, dur) {
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = 'triangle';
    o.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(musicBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function hat(t, vol) {
    var s = ac.createBufferSource();
    var g = ac.createGain();
    var f = ac.createBiquadFilter();
    s.buffer = noiseBuf;
    f.type = 'highpass';
    f.frequency.value = 6500;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f);
    f.connect(g);
    g.connect(musicBus);
    s.start(t);
    s.stop(t + 0.05);
  }

  function playStep(s, t) {
    var bar = (s >> 4) & 3;
    var root = ROOTS[bar];
    var i = s & 15;

    if (i === 0 || i === 8) kick(t, i === 0 ? 0.24 : 0.16);
    if (intensity > 0.3 && i % 2 === 1) hat(t, 0.05);
    if (i % 2 === 0) bass(mtof(root - 12 + (i % 8 === 0 ? 0 : 7)), t, 0.16);
    if (intensity > 0.05 && i % 2 === 0) {
      lead(mtof(root + 12 + ARP[(s + ((s >> 2) & 1)) % ARP.length]), t, 0.1);
    }
  }

  function schedule() {
    if (!ac || !musicOn || ac.state !== 'running') return;
    var spb = 60 / bpm() / 4;
    if (nextStepTime < ac.currentTime) nextStepTime = ac.currentTime + 0.03;
    while (nextStepTime < ac.currentTime + 0.12) {
      playStep(stepIndex, nextStepTime);
      stepIndex = (stepIndex + 1) % 64;
      nextStepTime += spb;
    }
  }

  /* --------------------------------- setup -------------------------------- */

  function init() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ac = new AC();
    } catch (e) {
      return;
    }
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.9;
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 20;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    master.connect(comp);
    comp.connect(ac.destination);

    musicBus = ac.createGain();
    musicBus.gain.value = 0.0001;
    musicBus.connect(master);

    sfxBus = ac.createGain();
    sfxBus.gain.value = 0.5;
    sfxBus.connect(master);

    noiseBuf = makeNoise();
    nextStepTime = ac.currentTime + 0.15;
    if (!scheduler) scheduler = setInterval(schedule, 25);
  }

  function setMusic(mode) {
    musicOn = mode !== 'off';
    if (!ac) return;
    var target = mode === 'play' ? 0.24 : mode === 'menu' ? 0.12 : 0.0001;
    var now = ac.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(target, now, 0.25);
  }

  function setIntensity(v) { intensity = clamp01(v); }

  /* ---------------------------------- sfx --------------------------------- */

  function tone(opt) {
    if (!ac || muted) return;
    var t0 = ac.currentTime + (opt.delay || 0);
    var dur = opt.dur || 0.12;
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = opt.type || 'square';
    o.frequency.setValueAtTime(opt.f, t0);
    if (opt.f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.f2), t0 + dur);
    var vol = opt.vol == null ? 0.2 : opt.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    if (opt.filter) {
      var fl = ac.createBiquadFilter();
      fl.type = opt.filter;
      fl.frequency.value = opt.fc || 1800;
      g.connect(fl);
      fl.connect(sfxBus);
    } else {
      g.connect(sfxBus);
    }
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function noise(dur, vol, fc, type, delay) {
    if (!ac || muted) return;
    var t0 = ac.currentTime + (delay || 0);
    var src = ac.createBufferSource();
    var g = ac.createGain();
    var f = ac.createBiquadFilter();
    src.buffer = noiseBuf;
    f.type = type || 'lowpass';
    f.frequency.value = fc || 1200;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  var sfx = {
    pickup: function (combo) {
      var step = Math.min(8, Math.floor((combo || 1) / 2));
      var base = 660 * Math.pow(2, step / 24);
      tone({ f: base, f2: base * 1.5, dur: 0.08, type: 'square', vol: 0.15 });
      tone({ f: base * 2, dur: 0.06, type: 'triangle', vol: 0.09, delay: 0.045 });
    },
    gate: function () {
      tone({ f: 520, f2: 240, dur: 0.16, type: 'sawtooth', vol: 0.11, filter: 'lowpass', fc: 1600 });
      noise(0.1, 0.1, 900, 'bandpass');
    },
    perfect: function () {
      [880, 1174, 1568].forEach(function (f, i) {
        tone({ f: f, dur: 0.07, type: 'triangle', vol: 0.12, delay: i * 0.05 });
      });
    },
    crash: function () {
      noise(0.32, 0.42, 700, 'lowpass');
      tone({ f: 180, f2: 44, dur: 0.34, type: 'sawtooth', vol: 0.24, filter: 'lowpass', fc: 900 });
    },
    warn: function (low) {
      tone({
        f: low ? 300 : 430,
        f2: low ? 200 : 310,
        dur: 0.16,
        type: 'square',
        vol: 0.08,
        filter: 'lowpass',
        fc: 1200
      });
    },
    storm: function () {
      tone({ f: 90, f2: 380, dur: 0.7, type: 'sawtooth', vol: 0.14, filter: 'lowpass', fc: 1400 });
      noise(0.7, 0.16, 500, 'highpass');
    },
    gameover: function () {
      [523, 440, 349, 262, 196].forEach(function (f, i) {
        tone({ f: f, dur: 0.22, type: 'square', vol: 0.14, delay: i * 0.13 });
      });
      noise(0.6, 0.14, 300, 'lowpass', 0.3);
    },
    start: function () {
      [392, 523, 659, 784].forEach(function (f, i) {
        tone({ f: f, dur: 0.1, type: 'square', vol: 0.13, delay: i * 0.06 });
      });
    },
    move: function () {
      tone({ f: 440, dur: 0.03, type: 'square', vol: 0.045 });
    }
  };

  function toggle() {
    muted = !muted;
    if (master && ac) master.gain.setTargetAtTime(muted ? 0 : 0.9, ac.currentTime, 0.05);
    return muted;
  }

  return {
    init: init,
    sfx: sfx,
    setMusic: setMusic,
    setIntensity: setIntensity,
    toggleMuted: toggle,
    isMuted: function () { return muted; }
  };
})();
