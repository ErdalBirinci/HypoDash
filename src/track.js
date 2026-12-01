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

   Events, named for what the page can actually observe:

     view · challenge · start · gameover
     share:native                     the share sheet reported success
     share_open:x|facebook|instagram  the player left for a platform, or got the
                                      card to post it — not a confirmed post
     save:png                         a card was downloaded

   A cancelled share sheet, a failed share and a blocked pop-up emit nothing.
   The payload is the event name and the page path: no cookies, no identifiers,
   nothing about the player. */
window.HypoTrack = (function () {
  'use strict';

  var NAMES = /^(view|challenge|start|gameover|share:native|share_open:(x|facebook|instagram)|save:png)$/;

  function config() {
    var cfg = window.HYPO_TRACK;
    return cfg && cfg.enabled === true ? cfg : null;
  }

  /* one function that delivers a payload, or null when nothing is wired up */
  function channel(cfg) {
    if (!cfg) return null;
    if (typeof cfg.send === 'function') return cfg.send;
    if (typeof cfg.endpoint === 'string' && cfg.endpoint) {
      return function post(payload) {
        try {
          fetch(cfg.endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
            keepalive: true
          }).catch(function () {
            /* offline or blocked: counting must never break a run */
          });
        } catch (e) {
          /* fetch itself refused */
        }
      };
    }
    return null;
  }

  function event(name) {
    if (typeof name !== 'string' || !NAMES.test(name)) return false;

    var send = channel(config());
    if (!send) return false;

    try {
      send({ name: name, path: location.pathname });
    } catch (e) {
      return false;
    }
    return true;
  }

  return {
    event: event,
    enabled: function () {
      return !!channel(config());
    }
  };
})();
