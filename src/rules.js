/* Pure rules of HypoDash: glucose maths with no canvas, DOM or timing.

   Loaded in the browser before game.js, and required directly by the tests in
   tests/ under Node. Keep it dependency-free and free of side effects. */
var HypoRules = (function () {
  'use strict';

  var CARB_TOP = 8;

  /* the euglycemic band: forgiving at the start, tight at top speed */
  function safeBand(run) {
    var t = Math.min(1, (run * 4.4) / 190);
    return { lo: 28 + t * 17, hi: 76 - t * 11 };
  }

  /* fast carbs stop working: each one is worth less than the last, and a fresh
     run absorbs the first seconds of sugar gently before hitting full strength */
  function carbValue(carbs, run) {
    var base = CARB_TOP - Math.floor(carbs / 4);
    var warm = Math.min(1, 0.45 + (run / 10) * 0.55);
    var val = Math.max(3, Math.round(base * warm));
    /* the opening two carbs still pay most of their worth */
    return carbs < 2 ? Math.max(5, val) : val;
  }

  /* glucose lost per second: faster with speed, in a storm, and outside the band */
  function drainRate(speed, storm, outsideBand) {
    return (2.9 + (speed - 150) * 0.0075) * (storm ? 1.1 : 1) * (outsideBand ? 1.25 : 1);
  }

  /* how long a gate may be missing — the opening one gets an extra second of lead */
  function gateLead(gateSeen) {
    return gateSeen ? 3.1 : 4.1;
  }

  return {
    CARB_TOP: CARB_TOP,
    safeBand: safeBand,
    carbValue: carbValue,
    drainRate: drainRate,
    gateLead: gateLead
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HypoRules;
