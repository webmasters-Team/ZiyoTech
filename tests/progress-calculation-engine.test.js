import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAutomaticStageProgress,
  calculateOverallProjectProgress,
  calculateStageProgress,
  calculateWeightedProgress,
  validateProgressMode,
  validateProgressPercentage,
  validateStageWeight,
} from '../server/progressCalculation.js';

test('manual progress percentages and weights are validated', () => {
  assert.equal(validateProgressPercentage(42.25), 42.3);
  assert.equal(validateStageWeight(30), 30);
  assert.equal(validateProgressMode('manual'), 'manual');
  assert.equal(validateProgressMode('automatic'), 'automatic');
  assert.throws(() => validateProgressPercentage(-1), /between 0 and 100/);
  assert.throws(() => validateProgressPercentage(101), /between 0 and 100/);
  assert.throws(() => validateStageWeight(-1), /between 0 and 100/);
  assert.throws(() => validateStageWeight(101), /between 0 and 100/);
});

test('automatic stage progress uses completed and reopened task percentages', () => {
  const tasks = [
    { weight: 3, status: 'completed', completionPercentage: 100 },
    { weight: 1, status: 'in_progress', completionPercentage: 50 },
  ];
  assert.equal(calculateAutomaticStageProgress(tasks), 87.5);

  tasks[0].status = 'in_progress';
  tasks[0].completionPercentage = 25;
  assert.equal(calculateAutomaticStageProgress(tasks), 31.3);
});

test('manual mode is not overwritten by automatic task data', () => {
  const stage = { progressMode: 'manual', completionPercentage: 63 };
  assert.equal(calculateStageProgress(stage, [{ weight: 1, status: 'completed', completionPercentage: 100 }]), 63);
});

test('automatic mode calculates from tasks and handles empty stages', () => {
  assert.equal(calculateStageProgress({ progressMode: 'automatic' }, [], []), 0);
  assert.equal(calculateAutomaticStageProgress([], [
    { weight: 25, completionPercentage: 100 },
    { weight: 75, completionPercentage: 0 },
  ]), 25);
});

test('weighted overall project progress rounds safely', () => {
  const stages = [
    { weight: 30, completionPercentage: 100 },
    { weight: 70, completionPercentage: 50 },
  ];
  assert.equal(calculateOverallProjectProgress(stages), 65);
  assert.equal(calculateOverallProjectProgress([]), 0);
  assert.equal(calculateOverallProjectProgress([
    { weight: 0, completionPercentage: 100 },
    { weight: 0, completionPercentage: 50 },
  ]), 0);
});

test('invalid item values are excluded and weighted helper is safe', () => {
  assert.equal(calculateWeightedProgress([
    { weight: 1, completionPercentage: 100 },
    { weight: -5, completionPercentage: 100 },
    { weight: 1, completionPercentage: 200 },
  ]), 100);
  assert.equal(calculateWeightedProgress(null), 0);
});
