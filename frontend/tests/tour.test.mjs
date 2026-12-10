import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STEPS, shouldAutoStart, stepLabel, placeBubble, spotlightPath, useSheet,
} from '../js/tour.js';

test('the tour has the four agreed steps in order', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['dimensions', 'interior', 'front', 'send']);
  for (const s of STEPS) {
    assert.ok(s.title && s.text, `${s.id} has a title and one sentence`);
    assert.ok(s.targets.length > 0, `${s.id} has a target`);
  }
});

test('shouldAutoStart: only a finished or dismissed tour stays closed', () => {
  assert.equal(shouldAutoStart(null), true);
  assert.equal(shouldAutoStart('done'), false);
  assert.equal(shouldAutoStart('hidden'), false);
  assert.equal(shouldAutoStart('something else'), true);
});

test('stepLabel reads "1 of 4"', () => {
  assert.equal(stepLabel(0, 4), '1 of 4');
  assert.equal(stepLabel(3, 4), '4 of 4');
});

test('useSheet switches to a bottom sheet on narrow screens', () => {
  assert.equal(useSheet(390), true);
  assert.equal(useSheet(639), true);
  assert.equal(useSheet(640), false);
});

const VIEW = { width: 1200, height: 800 };
const BUBBLE = { width: 300, height: 150 };

test('placeBubble puts the bubble below the target when there is room', () => {
  const p = placeBubble({ left: 100, top: 100, width: 200, height: 50 }, BUBBLE, VIEW);
  assert.equal(p.side, 'below');
  assert.ok(p.top >= 150);
  assert.ok(p.left >= 0 && p.left + BUBBLE.width <= VIEW.width);
});

test('placeBubble goes above when the target is near the bottom', () => {
  const p = placeBubble({ left: 100, top: 700, width: 200, height: 60 }, BUBBLE, VIEW);
  assert.equal(p.side, 'above');
  assert.ok(p.top + BUBBLE.height <= 700);
});

test('placeBubble goes beside a tall target and stays inside the viewport', () => {
  const p = placeBubble({ left: 850, top: 60, width: 330, height: 700 }, BUBBLE, VIEW);
  assert.equal(p.side, 'left');
  assert.ok(p.left + BUBBLE.width <= 850);
  assert.ok(p.top >= 0 && p.top + BUBBLE.height <= VIEW.height);
});

test('placeBubble clamps a target at the right edge into the viewport', () => {
  const p = placeBubble({ left: 1100, top: 10, width: 90, height: 40 }, BUBBLE, VIEW);
  assert.ok(p.left + BUBBLE.width <= VIEW.width - 8);
});

test('spotlightPath cuts one hole per target out of the full screen', () => {
  const d = spotlightPath([{ left: 10, top: 20, width: 100, height: 50 }, { left: 300, top: 40, width: 30, height: 30 }], VIEW, 6);
  assert.equal((d.match(/M/g) || []).length, 3);
  assert.match(d, /^M0 0H1200V800H0Z/);
  assert.match(d, /M4 14/);
});
