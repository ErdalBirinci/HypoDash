/* HypoDash — share card.

   Draws a finished run as a 1080x1350 PNG (the portrait size Instagram, X and
   Facebook all crop nicely). Nothing is uploaded from here: the image is handed
   to the browser's share sheet, saved to disk, or attached through the web
   intents, which is all a static page is allowed to do. */
window.HypoShare = (function () {
  'use strict';

  var W = 1080;
  var H = 1350;
  var SERIF = 'Georgia, "Times New Roman", serif';

  function siteUrl() {
    return location.origin + location.pathname.replace(/[^/]*$/, '');
  }

  function score(state) {
    return Math.max(0, Math.floor(state.score || 0));
  }

  function seconds(state) {
    return Math.max(0, Math.floor(state.run || 0));
  }

  /* the landing page reads ?s= and turns it into a challenge line */
  function link(state) {
    return siteUrl() + 'index.html?s=' + score(state);
  }

  function text(state) {
    return (
      'I survived ' + seconds(state) + ' seconds in HypoDash with ' +
      score(state) + ' points. Both ends of the meter are lethal — can you hold the band?'
    );
  }

  function filename(state) {
    return 'hypodash-' + score(state) + '.png';
  }

  function causeWord(state) {
    return state.over && state.over.cause === 'HYPOGLYCEMIA' ? 'HYPOGLYCEMIA' : 'HYPERGLYCEMIA';
  }

  function causeColour(state) {
    return state.over && state.over.cause === 'HYPOGLYCEMIA' ? '#ff4d6d' : '#ffa62b';
  }

  function drawBackground(c) {
    var bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#20070f');
    bg.addColorStop(0.55, '#3a0a22');
    bg.addColorStop(1, '#16040c');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    var glow = c.createRadialGradient(W / 2, H * 0.35, 60, W / 2, H * 0.35, W * 0.85);
    glow.addColorStop(0, 'rgba(255, 77, 109, 0.22)');
    glow.addColorStop(1, 'rgba(255, 77, 109, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);

    c.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (var y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);

    c.strokeStyle = 'rgba(255, 176, 196, 0.18)';
    c.lineWidth = 3;
    c.strokeRect(36, 36, W - 72, H - 72);
  }

  function centred(c, label, y, scale, colour, shadow) {
    window.HypoFont.draw(c, label, W / 2, y, {
      scale: scale,
      color: colour,
      align: 'center',
      shadow: shadow
    });
  }

  function card(state) {
    var cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    var c = cv.getContext('2d');

    drawBackground(c);

    centred(c, 'HYPODASH', 120, 14, '#ffe1ec', '#12040f');
    centred(c, 'GLUCOSE FLOW REFLEX', 250, 3, 'rgba(255, 224, 236, 0.6)');

    centred(c, 'SCORE', 400, 4, 'rgba(255, 176, 196, 0.7)');
    /* a two-line safe fit: a six-digit score at scale 30 is 1080 wide exactly */
    var value = String(score(state));
    var digits = Math.max(1, value.length);
    var scale = Math.min(30, Math.floor((W - 160) / (digits * 6)));
    centred(c, value, 470, scale, '#ffffff', '#12040f');

    c.fillStyle = 'rgba(255, 176, 196, 0.25)';
    c.fillRect(120, 780, W - 240, 2);

    centred(c, causeWord(state), 830, 5, causeColour(state), '#12040f');
    centred(c, 'RUN OVER', 900, 3, 'rgba(255, 224, 236, 0.55)');

    var rows = [
      ['SURVIVED', seconds(state) + ' S'],
      ['CARBS', String(state.carbs || 0)],
      ['GATES', String(state.gatesPassed || 0)],
      ['BEST', String(Math.max(state.pbs ? state.pbs.score : 0, score(state)))]
    ];
    var y = 960;
    for (var i = 0; i < rows.length; i++) {
      window.HypoFont.draw(c, rows[i][0], 200, y, { scale: 4, color: 'rgba(255, 176, 196, 0.65)' });
      window.HypoFont.draw(c, rows[i][1], W - 200, y, {
        scale: 4,
        color: '#ffffff',
        align: 'right'
      });
      y += 74;
    }

    c.fillStyle = 'rgba(255, 176, 196, 0.25)';
    c.fillRect(120, 1230, W - 240, 2);
    centred(c, location.host.toUpperCase(), 1266, 3, 'rgba(255, 224, 236, 0.55)');

    return cv;
  }

  function blob(state) {
    return new Promise(function (resolve, reject) {
      card(state).toBlob(function (b) {
        if (b) resolve(b);
        else reject(new Error('could not encode the card'));
      }, 'image/png');
    });
  }

  function dataUrl(state) {
    return card(state).toDataURL('image/png');
  }

  function file(state) {
    return blob(state).then(function (b) {
      return new File([b], filename(state), { type: 'image/png' });
    });
  }

  function canShareImage(image) {
    try {
      return !!(navigator.canShare && navigator.canShare({ files: [image] }));
    } catch (e) {
      return false;
    }
  }

  /* the native sheet is the only route to Instagram, and the nicest one for
     X and Facebook on phones; resolves to a short status string */
  function shareImage(state) {
    return file(state).then(function (image) {
      if (!navigator.share || !canShareImage(image)) return 'unsupported';
      return navigator
        .share({ files: [image], text: text(state), url: link(state) })
        .then(function () {
          return 'shared';
        })
        .catch(function (err) {
          return err && err.name === 'AbortError' ? 'cancelled' : 'failed';
        });
    });
  }

  function save(state) {
    return blob(state).then(function (b) {
      var url = URL.createObjectURL(b);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename(state);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 5000);
      return 'saved';
    });
  }

  return {
    W: W,
    H: H,
    card: card,
    dataUrl: dataUrl,
    text: text,
    link: link,
    filename: filename,
    shareImage: shareImage,
    save: save,
    canShareImage: canShareImage
  };
})();
