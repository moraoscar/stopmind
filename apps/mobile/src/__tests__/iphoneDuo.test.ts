import assert from 'node:assert/strict';
import test from 'node:test';
import { computeIphoneDuoRail } from '../utils/iphoneDuo';

test('activates right side rail on iPhone Duo unfolded landscape', () => {
  const res = computeIphoneDuoRail({
    platformOS: 'ios',
    isPad: false,
    width: 951,
    height: 669,
    insets: { top: 20, right: 86, bottom: 20, left: 0 },
    deviceModelHint: 'iPhone Duo',
  });

  assert.equal(res.isDuoRailActive, true);
  assert.equal(res.side, 'right');
  assert.equal(res.railWidth, 86);
  assert.ok(res.topClearance >= 190);
});

test('activates left side rail when iPhone Duo is rotated 180 degrees', () => {
  const res = computeIphoneDuoRail({
    platformOS: 'ios',
    isPad: false,
    width: 951,
    height: 669,
    insets: { top: 20, right: 0, bottom: 20, left: 86 },
    deviceModelHint: 'iPhone19,4',
  });

  assert.equal(res.isDuoRailActive, true);
  assert.equal(res.side, 'left');
  assert.equal(res.railWidth, 86);
});

test('stays inactive on folded iPhone Duo in portrait (no lateral rail)', () => {
  const res = computeIphoneDuoRail({
    platformOS: 'ios',
    isPad: false,
    width: 466,
    height: 678,
    insets: { top: 54, right: 0, bottom: 34, left: 0 },
    deviceModelHint: 'iPhone Duo',
  });

  assert.equal(res.isDuoRailActive, false);
  assert.equal(res.side, null);
});

test('stays inactive on regular iPhone (portrait and symmetric landscape)', () => {
  const portrait = computeIphoneDuoRail({
    platformOS: 'ios',
    isPad: false,
    width: 393,
    height: 852,
    insets: { top: 59, right: 0, bottom: 34, left: 0 },
    deviceModelHint: 'iPhone 17 Pro',
  });
  assert.equal(portrait.isDuoRailActive, false);

  const landscape = computeIphoneDuoRail({
    platformOS: 'ios',
    isPad: false,
    width: 852,
    height: 393,
    insets: { top: 0, right: 59, bottom: 21, left: 59 },
    deviceModelHint: 'iPhone 17 Pro',
  });
  assert.equal(landscape.isDuoRailActive, false);
});

test('stays inactive on Android and iPad', () => {
  const android = computeIphoneDuoRail({
    platformOS: 'android',
    isPad: false,
    width: 951,
    height: 669,
    insets: { top: 20, right: 86, bottom: 20, left: 0 },
    deviceModelHint: 'Pixel Fold',
  });
  assert.equal(android.isDuoRailActive, false);

  const ipad = computeIphoneDuoRail({
    platformOS: 'ios',
    isPad: true,
    width: 1024,
    height: 768,
    insets: { top: 20, right: 86, bottom: 20, left: 0 },
    deviceModelHint: 'iPad mini',
  });
  assert.equal(ipad.isDuoRailActive, false);
});
