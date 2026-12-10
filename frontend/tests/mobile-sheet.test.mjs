// Run with: node --test frontend/tests/mobile-sheet.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SNAPS, sheetHeights, snapSheet, nextSnap } from '../js/mobile/sheet.js';

const heights = sheetHeights(700);

test('the sheet has three snap points', () => {
  assert.deepEqual(SNAPS, ['peek', 'half', 'full']);
});

test('sheetHeights for a 700px area', () => {
  assert.deepEqual(heights, { peek: 88, half: 350, full: 676 });
});

test('a slow release snaps to the nearest point', () => {
  assert.equal(snapSheet({ height: 300, velocity: 0, heights }), 'half');
  assert.equal(snapSheet({ height: 120, velocity: 0, heights }), 'peek');
  assert.equal(snapSheet({ height: 690, velocity: 0, heights }), 'full');
});

test('a flick goes to the next point in the direction of motion', () => {
  assert.equal(snapSheet({ height: 200, velocity: 0.8, heights }), 'half');
  assert.equal(snapSheet({ height: 360, velocity: 0.8, heights }), 'full');
  assert.equal(snapSheet({ height: 300, velocity: -0.8, heights }), 'peek');
  assert.equal(snapSheet({ height: 690, velocity: 0.8, heights }), 'full');
  assert.equal(snapSheet({ height: 60, velocity: -0.8, heights }), 'peek');
});

test('nextSnap cycles peek, half, full and back', () => {
  assert.equal(nextSnap('peek'), 'half');
  assert.equal(nextSnap('half'), 'full');
  assert.equal(nextSnap('full'), 'peek');
});

test('publishedOffset: floating buttons never ride higher than the half snap', async () => {
  const { publishedOffset } = await import('../js/mobile/sheet.js');
  assert.equal(publishedOffset(88, heights), 88);
  assert.equal(publishedOffset(350, heights), 350);
  assert.equal(publishedOffset(676, heights), 350);
});
