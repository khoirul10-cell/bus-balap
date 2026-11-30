import assert from 'node:assert/strict';
import test from 'node:test';
import { getSimQualitySettings, isLowMemoryDevice } from './devicePerf.ts';

test('isLowMemoryDevice detects 2 GB RAM devices automatically', () => {
  assert.equal(isLowMemoryDevice({ deviceMemoryGb: 2, hardwareConcurrency: 8 }), true);
  assert.equal(isLowMemoryDevice({ deviceMemoryGb: 1.5, hardwareConcurrency: 4 }), true);
  assert.equal(isLowMemoryDevice({ deviceMemoryGb: 4, hardwareConcurrency: 8 }), false);
});

test('isLowMemoryDevice detects budget 4-core mobile phones when deviceMemory is hidden', () => {
  assert.equal(
    isLowMemoryDevice({
      userAgent: 'Mozilla/5.0 (Linux; Android 11; Redmi 9A) AppleWebKit/537.36 Mobile Safari/537.36',
      hardwareConcurrency: 4,
    }),
    true,
  );
  assert.equal(
    isLowMemoryDevice({
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/124.0.0.0 Safari/537.36',
      hardwareConcurrency: 4,
    }),
    false,
  );
});

test('queryLowMem explicitly overrides device detection', () => {
  assert.equal(isLowMemoryDevice({ deviceMemoryGb: 8, queryLowMem: true }), true);
  assert.equal(isLowMemoryDevice({ deviceMemoryGb: 1, queryLowMem: false }), false);
});

test('getSimQualitySettings caps pixel ratio, shadows, and texture size for 2 GB RAM mode', () => {
  const low = getSimQualitySettings({ lowMemMode: true, isSoftwareGl: false });
  assert.equal(low.pixelRatioCap, 1);
  assert.equal(low.enableShadows, false);
  assert.equal(low.enableTransmission, false);
  assert.equal(low.lowResTextures, true);
  assert.equal(low.maxAnisotropyCap, 1);
  assert.equal(low.targetFrameMs, 33);

  const high = getSimQualitySettings({ lowMemMode: false, isSoftwareGl: false });
  assert.equal(high.pixelRatioCap, 2);
  assert.equal(high.enableShadows, true);
  assert.equal(high.enableTransmission, true);
  assert.equal(high.lowResTextures, false);
  assert.equal(high.targetFrameMs, 0);
});
