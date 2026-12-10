// Run with: node --test frontend/tests/mobile-stepnav.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_STEPS, currentStep, stepPlacement } from '../js/mobile/stepnav.js';

test('the four customer steps match the desktop navigation', () => {
  assert.deepEqual(CUSTOMER_STEPS.map((s) => s.n), [1, 2, 3, 4]);
  assert.deepEqual(CUSTOMER_STEPS.map((s) => s.href), ['index.html', 'configurator.html', 'interior.html', 'review.html']);
  assert.deepEqual(CUSTOMER_STEPS.map((s) => s.label), ['Start', '3D configurator', 'Interior layout', 'Review & request']);
});

test('currentStep maps each customer page to its step', () => {
  assert.equal(currentStep('/'), 1);
  assert.equal(currentStep('/index.html'), 1);
  assert.equal(currentStep('/configurator.html'), 2);
  assert.equal(currentStep('/ai-proposal.html'), 2);
  assert.equal(currentStep('/interior.html'), 3);
  assert.equal(currentStep('/review.html'), 4);
});

test('currentStep is null outside the step flow', () => {
  assert.equal(currentStep('/confirmation.html'), null);
  assert.equal(currentStep('/staff/requests.html'), null);
  assert.equal(currentStep('/accessibility.html'), null);
});

test('stepPlacement: top on the configurator, bottom elsewhere, none without a step', () => {
  assert.equal(stepPlacement('/configurator.html'), 'top');
  assert.equal(stepPlacement('/interior.html'), 'bottom');
  assert.equal(stepPlacement('/'), 'bottom');
  assert.equal(stepPlacement('/ai-proposal.html'), 'bottom');
  assert.equal(stepPlacement('/confirmation.html'), null);
});
