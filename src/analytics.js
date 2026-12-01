/* HypoDash — where the counter goes.

   GoatCounter: no cookies, no personal data, no consent banner, free for a
   site this size, and it takes one line to switch on. Until `SITE` is filled in
   nothing is loaded and no request leaves the page, so the site stays silent by
   default.

   To enable it: sign up at goatcounter.com (a code such as `hypodash` and an
   email, two minutes), then put the URL it gives you here:

     var SITE = 'https://hypodash.goatcounter.com/count';

   What shows up where: every page load is a pageview with its path, and the
   game's own beats arrive as events named after what happened
   (`hypo-start`, `hypo-gameover`, `hypo-share-native`, `hypo-share_open-x`,
   `hypo-save-png`, `hypo-challenge`). `view` is not sent as an event — the
   pageview already counted it. */
(function () {
  'use strict';

  /* a page may name a different collector before this file loads, which is how
     the wiring is tested against a local echo without touching this line */
  var SITE = window.HYPO_ANALYTICS_SITE || ''; /* e.g. 'https://hypodash.goatcounter.com/count' */

  if (!SITE) return;

  /* loopback counts too, so the wiring can be watched before publishing */
  window.goatcounter = { allow_local: true };

  var script = document.createElement('script');
  script.async = true;
  script.src = 'https://gc.zgo.at/count.js';
  script.setAttribute('data-goatcounter', SITE);
  document.head.appendChild(script);

  /* count() only exists once that script lands, so early events wait for it */
  var queue = [];

  function deliver(event) {
    window.goatcounter.count({
      path: 'hypo-' + event.name.replace(':', '-'),
      title: event.path,
      event: true,
      no_session: true
    });
  }

  var flush = setInterval(function () {
    if (!window.goatcounter || !window.goatcounter.count) return;
    clearInterval(flush);
    while (queue.length) deliver(queue.shift());
  }, 100);
  setTimeout(function () { clearInterval(flush); }, 15000);

  window.HYPO_TRACK = {
    enabled: true,
    send: function (event) {
      if (event.name === 'view') return; /* the pageview already counted it */
      if (window.goatcounter && window.goatcounter.count) deliver(event);
      else if (queue.length < 20) queue.push(event);
    }
  };
})();
