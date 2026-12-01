const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../src/rules.js');

test('the band starts forgiving and narrows with the run', () => {
  assert.deepEqual(rules.safeBand(0), { lo: 28, hi: 76 });

  const late = rules.safeBand(30);
  assert.ok(late.lo > 28, 'the floor rises');
  assert.ok(late.hi < 76, 'the ceiling drops');
  assert.ok(late.lo < late.hi, 'the band never inverts');
});

test('the band stops narrowing at full speed', () => {
  // run * 4.4 / 190 reaches 1 at about 43.2 seconds
  assert.deepEqual(rules.safeBand(50), { lo: 45, hi: 65 });
  assert.deepEqual(rules.safeBand(50), rules.safeBand(600));
});

test('carb value falls in steps and bottoms out', () => {
  assert.equal(rules.carbValue(0, 30), 8, 'first carbs pay full value');
  assert.equal(rules.carbValue(4, 30), 7, 'every fourth carb is worth less');
  assert.equal(rules.carbValue(16, 30), 4);
  assert.equal(rules.carbValue(20, 30), 3);
  assert.equal(rules.carbValue(200, 30), 3, 'never below the floor');
});

test('carb value never rises as more carbs are eaten', () => {
  let previous = rules.carbValue(0, 30);
  for (let carbs = 1; carbs <= 80; carbs++) {
    const value = rules.carbValue(carbs, 30);
    assert.ok(value <= previous, `carb ${carbs} is worth ${value}, more than the one before`);
    previous = value;
  }
});

test('the opening carbs are softened, not refunded in full', () => {
  assert.equal(rules.carbValue(0, 0), 5, 'a cold start still pays enough to survive');
  assert.equal(rules.carbValue(1, 0), 5);
  assert.ok(rules.carbValue(2, 0) < rules.carbValue(2, 30), 'warm-up still matters');
  assert.equal(rules.carbValue(0, 10), 8, 'by ten seconds the curve is at full strength');
});

test('drain grows with speed and multiplies in storms and outside the band', () => {
  const base = rules.drainRate(150, false, false);
  assert.ok(Math.abs(base - 2.9) < 1e-9);

  const fast = rules.drainRate(220, false, false);
  assert.ok(fast > base, 'speed costs glucose');

  const storm = rules.drainRate(150, true, false);
  assert.ok(Math.abs(storm - base * 1.1) < 1e-9);

  const outside = rules.drainRate(150, false, true);
  assert.ok(Math.abs(outside - base * 1.25) < 1e-9);

  const both = rules.drainRate(220, true, true);
  assert.ok(Math.abs(both - rules.drainRate(220, false, false) * 1.1 * 1.25) < 1e-9);
});

test('the opening gate gets an extra second of lead', () => {
  assert.equal(rules.gateLead(false), 4.1);
  assert.equal(rules.gateLead(true), 3.1);
});

test('CARB_TOP stays the top of the carb curve', () => {
  assert.equal(rules.CARB_TOP, 8);
  assert.equal(rules.carbValue(0, 60), rules.CARB_TOP);
});
