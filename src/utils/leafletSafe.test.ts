import test from 'node:test';
import assert from 'node:assert/strict';
import { isFiniteLatLng, safeFlyTo, safeFlyToBounds, type SafeMapLike } from './leafletSafe';

test('isFiniteLatLng validates geographic coordinate boundaries strictly', () => {
  assert.equal(isFiniteLatLng(10.7769, 106.7009), true);
  assert.equal(isFiniteLatLng(NaN, 106.7), false);
  assert.equal(isFiniteLatLng(10.7, Infinity), false);
  assert.equal(isFiniteLatLng(95, 106.7), false);
  assert.equal(isFiniteLatLng(10.7, 190), false);
  assert.equal(isFiniteLatLng(undefined, 106.7), false);
});

test('safeFlyTo falls back to non-animated setView when map size is 0x0 (hidden mobile tab)', () => {
  let flyCalled = false;
  let setViewArgs: unknown[] | null = null;
  let invalidateCalled = false;

  const zeroSizedMap: SafeMapLike = {
    getSize: () => ({ x: 0, y: 0 }),
    invalidateSize: () => {
      invalidateCalled = true;
    },
    flyTo: () => {
      flyCalled = true;
      throw new Error('Invalid LatLng object: (NaN, NaN)');
    },
    setView: (latlng, zoom, opts) => {
      setViewArgs = [latlng, zoom, opts];
    },
  };

  const result = safeFlyTo(zeroSizedMap, 10.7769, 106.7009, 8);
  assert.equal(result, 'setView');
  assert.equal(invalidateCalled, true);
  assert.equal(flyCalled, false);
  assert.deepEqual(setViewArgs, [[10.7769, 106.7009], 8, { animate: false }]);
});

test('safeFlyTo catches unexpected flyTo exceptions and gracefully recovers with setView', () => {
  let setViewCalled = false;
  const throwingMap: SafeMapLike = {
    getSize: () => ({ x: 390, y: 480 }),
    invalidateSize: () => {},
    flyTo: () => {
      throw new Error('Leaflet internal animation error');
    },
    setView: () => {
      setViewCalled = true;
    },
  };

  const result = safeFlyTo(throwingMap, 18.6796, 105.6813, 8);
  assert.equal(result, 'setView');
  assert.equal(setViewCalled, true);
});

test('safeFlyTo uses smooth flyTo when map container is visibly sized', () => {
  let flyArgs: unknown[] | null = null;
  const visibleMap: SafeMapLike = {
    getSize: () => ({ x: 720, y: 640 }),
    invalidateSize: () => {},
    flyTo: (latlng, zoom) => {
      flyArgs = [latlng, zoom];
    },
    setView: () => {},
  };

  const result = safeFlyTo(visibleMap, 21.0285, 105.8542, 9);
  assert.equal(result, 'fly');
  assert.deepEqual(flyArgs, [[21.0285, 105.8542], 9]);
});

test('safeFlyToBounds safely unpacks zero-size containers and degenerate identical points', () => {
  let setViewCount = 0;
  let flyToCount = 0;

  const hiddenMap: SafeMapLike = {
    getSize: () => ({ x: 0, y: 0 }),
    invalidateSize: () => {},
    flyTo: () => {
      throw new Error('must not flyTo when hidden');
    },
    setView: () => {
      setViewCount += 1;
    },
    fitBounds: () => {
      setViewCount += 1;
    },
  };

  const resHidden = safeFlyToBounds(hiddenMap, [
    [10.77, 106.7],
    [10.34, 107.08],
  ]);
  assert.equal(resHidden, 'setView');
  assert.equal(setViewCount, 1);

  const visibleMap: SafeMapLike = {
    getSize: () => ({ x: 400, y: 500 }),
    invalidateSize: () => {},
    flyTo: () => {
      flyToCount += 1;
    },
    setView: () => {},
  };
  // Identical coordinates should not divide by zero in bounds padding
  const resDegenerate = safeFlyToBounds(visibleMap, [
    [10.7769, 106.7009],
    [10.7769, 106.7009],
  ]);
  assert.equal(resDegenerate, 'flyBounds');
  assert.equal(flyToCount, 1);
});
