/* HypoDash — a counting hook, off by default.

   Nothing leaves the page unless the page itself turns it on, so a plain copy
   of the site makes no requests and needs no server. To enable it, define
   `window.HYPO_TRACK` before this file loads (or any time before the first
   event):

     <script>
       window.HYPO_TRACK = {
         enabled: true,
         endpoint: 'https://your-collector.example/hypodash'   // JSON POST
       };
     </script>

   …or hand the event to whatever provider you already use:

     window.HYPO_TRACK = {
       enabled: true,
       send: function (e) { myProvider('event', { name: e.name, path: e.path }); }
     };

   Events: view, challenge, start, gameover, share:<native|x|facebook|
   instagram|save>. The payload is the event name and the page path — no
   cookies, no identifiers, nothing about the player. */
window.HypoTrack = (function () {
  'use strict';

  var NAMES = /^(view|challenge|start|gameover|share(:[a-z]+)?)$/;

  function config() {
    var cfg = window.HYPO_TRACK;
    return cfg && cfg.enabled === true ? cfg : null;
  }

  function postJson(endpoint, payload) {
    try {
      fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      });
    } catch (e) {
      /* offline, or blocked by the browser: counting must never break a run */
    }
  }

  function event(name) {
    var cfg = config();
    if (!cfg || typeof name !== 'string' || !NAMES.test(name)) return false;

    var payload = { name: name, path: location.pathname };

    if (typeof cfg.send === 'function') {
      try {
        cfg.send(payload);
      } catch (e) {
        return false;
      }
      return true;
    }

    if (typeof cfg.endpoint === 'string' && cfg.endpoint) {
      postJson(cfg.endpoint, payload);
      return true;
    }

    return false;
  }

  return {
    event: event,
    enabled: function () {
      var cfg = config();
      return !!cfg && (typeof cfg.send === 'function' || !!cfg.endpoint);
    }
  };
})();
