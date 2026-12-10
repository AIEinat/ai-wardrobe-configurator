// Run with: node --test frontend/tests/mobile-layout.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutFor, renderQuality, shouldDowngrade, assistantMode } from '../js/mobile/layout.js';

test('layoutFor: phones in portrait', () => {
  assert.equal(layoutFor({ width: 360, height: 780 }), 'phone-portrait');
  assert.equal(layoutFor({ width: 390, height: 844 }), 'phone-portrait');
  assert.equal(layoutFor({ width: 767, height: 1024 }), 'phone-portrait');
});

test('layoutFor: short and wide is phone-landscape', () => {
  assert.equal(layoutFor({ width: 844, height: 390 }), 'phone-landscape');
  assert.equal(layoutFor({ width: 640, height: 360 }), 'phone-landscape');
});

test('layoutFor: tablets and desktops stay desktop', () => {
  assert.equal(layoutFor({ width: 768, height: 1024 }), 'desktop');
  assert.equal(layoutFor({ width: 1366, height: 768 }), 'desktop');
});

test('renderQuality: desktop is unchanged from today', () => {
  assert.deepEqual(renderQuality({ layout: 'desktop', devicePixelRatio: 3 }), { pixelRatio: 2, shadows: true, antialias: true });
});

test('renderQuality: phones cap pixel ratio at 1.5 and skip antialias on dense screens', () => {
  const q = renderQuality({ layout: 'phone-portrait', devicePixelRatio: 3, cores: 8, memoryGb: 8 });
  assert.deepEqual(q, { pixelRatio: 1.5, shadows: true, antialias: false });
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 1 }).antialias, true);
});

test('renderQuality: weak or unknown phones drop shadows', () => {
  assert.equal(renderQuality({ layout: 'phone-landscape', devicePixelRatio: 2, cores: 4, memoryGb: 8 }).shadows, false);
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 2, cores: 8, memoryGb: 3 }).shadows, false);
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 2 }).shadows, false);
  assert.equal(renderQuality({ layout: 'phone-portrait', devicePixelRatio: 2, cores: 6 }).shadows, true);
});

test('shouldDowngrade: needs 60 samples and a median over 40 ms', () => {
  assert.equal(shouldDowngrade(Array(59).fill(100)), false);
  assert.equal(shouldDowngrade(Array(60).fill(41)), true);
  assert.equal(shouldDowngrade([...Array(31).fill(16), ...Array(29).fill(200)]), false);
});

test('assistantMode: panel on desktop, floating button on phones', () => {
  assert.equal(assistantMode('desktop'), 'panel');
  assert.equal(assistantMode('phone-portrait'), 'fab');
  assert.equal(assistantMode('phone-landscape'), 'fab');
});

test('stableLayout: an on-screen keyboard (height shrinks while typing) does not switch layouts', async () => {
  const { stableLayout } = await import('../js/mobile/layout.js');
  const prev = { layout: 'phone-portrait', width: 360, height: 640 };
  assert.equal(stableLayout(prev, { width: 360, height: 340 }, { editing: true }), 'phone-portrait');
  assert.equal(stableLayout(prev, { width: 360, height: 340 }, { editing: false }), 'phone-landscape');
  assert.equal(stableLayout(prev, { width: 640, height: 360 }, { editing: true }), 'phone-landscape');
  assert.equal(stableLayout(null, { width: 360, height: 340 }, { editing: true }), 'phone-landscape');
});
