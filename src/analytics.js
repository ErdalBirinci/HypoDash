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
   pageview already counted it.

   The counter script is written while the page is still parsing, so by the time
   `src/track.js` runs `count()` is already there. */
(function () {
  'use strict';

  var SITE = ''; /* e.g. 'https://hypodash.goatcounter.com/count' */

  if (!SITE) return;

  /* a parser-blocking tag: the page counts from its first paint, and every
     event after it has count() ready without a queue */
  if (document.readyState !== 'loading') return;
  document.write(
    '<script src="https://gc.zgo.at/count.js" data-goatcounter="' + SITE + '"' +
      ' data-goatcounter-settings=\'{"allow_local":true}\'><\/script>'
  );

  window.HYPO_TRACK = {
    enabled: true,
    send: function (event) {
      if (event.name === 'view') return; /* the pageview already counted it */
      window.goatcounter.count({
        path: 'hypo-' + event.name.replace(':', '-'),
        title: event.path,
        event: true,
        no_session: true
      });
    }
  };
})();
