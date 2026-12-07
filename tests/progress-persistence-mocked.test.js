import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAutomaticStageProgress,
  calculateOverallProjectProgress,
  validateProgressPercentage,
  validateStageWeight,
} from '../server/progressCalculation.js';

function persistStage(state, update) {
  validateProgressPercentage(update.completionPercentage, 'Stage completion');
  validateStageWeight(update.weight);
  if (!['manual', 'automatic'].includes(update.progressMode)) throw new Error('Invalid progress mode');
  const next = { ...state, ...update, progressVersion: (state.progressVersion || 0) + 1 };
  if (update.progressMode === 'manual') next.completionPercentage = update.completionPercentage;
  else next.completionPercentage = calculateAutomaticStageProgress(update.tasks || [], update.milestones || []);
  next.draftCompletionPercentage = next.completionPercentage;
  return next;
}

function publishStage(state, actorId) {
  return {
    ...state,
    publishedCompletionPercentage: state.completionPercentage,
    publishedBy: actorId,
    published: true,
  };
}

function clientView(stage, companyId, projectCompanyId) {
  if (companyId !== projectCompanyId) return null;
  return {
    completionPercentage: stage.published ? stage.publishedCompletionPercentage : 0,
    draftVisible: false,
  };
}

function updateTaskTransaction(state, taskUpdate) {
  if (!state.projectId || state.projectId !== taskUpdate.projectId) throw new Error('Transaction project mismatch');
  validateProgressPercentage(taskUpdate.completionPercentage, 'Task completion');
  const previous = state.task || null;
  const nextTask = {
    ...previous,
    ...taskUpdate,
    status: taskUpdate.status,
    completionPercentage: taskUpdate.status === 'completed' ? 100 : taskUpdate.completionPercentage,
  };
  if (taskUpdate.status === 'reopened') nextTask.status = 'in_progress';
  return { ...state, task: nextTask, progressVersion: (state.progressVersion || 0) + 1 };
}

test('mocked manual and automatic stage persistence', () => {
  const manual = persistStage({ progressVersion: 0 }, { completionPercentage: 38, weight: 40, progressMode: 'manual', tasks: [] });
  assert.equal(manual.completionPercentage, 38);
  assert.equal(manual.progressVersion, 1);

  const automatic = persistStage({ progressVersion: 1 }, { completionPercentage: 0, weight: 60, progressMode: 'automatic', tasks: [{ weight: 1, status: 'completed', completionPercentage: 100 }, { weight: 3, status: 'in_progress', completionPercentage: 20 }] });
  assert.equal(automatic.completionPercentage, 40);
});

test('mocked reopen and completed task persistence', () => {
  let state = updateTaskTransaction({ projectId: 'project-a', progressVersion: 2 }, { projectId: 'project-a', status: 'completed', completionPercentage: 100 });
  assert.equal(state.task.completionPercentage, 100);
  state = updateTaskTransaction(state, { projectId: 'project-a', status: 'reopened', completionPercentage: 25 });
  assert.equal(state.task.status, 'in_progress');
  assert.equal(state.task.completionPercentage, 25);
});

test('mocked weighted overall progress and empty stages', () => {
  assert.equal(calculateOverallProjectProgress([{ weight: 30, completionPercentage: 100 }, { weight: 70, completionPercentage: 50 }]), 65);
  assert.equal(calculateOverallProjectProgress([]), 0);
});

test('mocked invalid inputs and transaction mismatch', () => {
  assert.throws(() => persistStage({}, { completionPercentage: 101, weight: 10, progressMode: 'manual' }), /Stage completion/);
  assert.throws(() => persistStage({}, { completionPercentage: 20, weight: 101, progressMode: 'manual' }), /Stage weight/);
  assert.throws(() => persistStage({}, { completionPercentage: 20, weight: 10, progressMode: 'other' }), /Invalid progress mode/);
  assert.throws(() => updateTaskTransaction({ projectId: 'project-a' }, { projectId: 'project-b', status: 'completed', completionPercentage: 100 }), /Transaction project mismatch/);
});

test('mocked authorization and draft privacy', () => {
  const draft = persistStage({}, { completionPercentage: 72, weight: 100, progressMode: 'manual' });
  assert.equal(clientView(draft, 'company-a', 'company-b'), null);
  assert.equal(clientView(draft, 'company-a', 'company-a').draftVisible, false);

  const published = publishStage(draft, 'admin-a');
  assert.equal(published.publishedCompletionPercentage, 72);
  assert.equal(clientView(published, 'company-a', 'company-a').completionPercentage, 72);
});

test('mocked transaction failure leaves state unchanged', () => {
  const state = { projectId: 'project-a', progressVersion: 4, task: { status: 'in_progress', completionPercentage: 20 } };
  let thrown;
  try {
    updateTaskTransaction(state, { projectId: 'project-b', status: 'completed', completionPercentage: 100 });
  } catch (error) {
    thrown = error;
  }
  assert.equal(thrown?.message, 'Transaction project mismatch');
  assert.equal(state.progressVersion, 4);
  assert.equal(state.task.completionPercentage, 20);
});
