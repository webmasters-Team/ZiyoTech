import test from 'node:test';
import assert from 'node:assert/strict';
import { logSafeError, safeErrorDiagnostics } from '../safeErrorDiagnostics.js';

test('database diagnostics include schema identifiers and SQLSTATE but never error text or customer values', () => {
  const error = Object.assign(new Error('customer@example.test password=hunter2'), {
    code: '42703', severity: 'ERROR', schema: 'public', table: 'client_projects',
    column: 'draft_completion_percentage', constraint: 'safe_constraint',
  });
  const diagnostic = safeErrorDiagnostics(error, 'project_detail');
  assert.deepEqual(diagnostic, {
    operation: 'project_detail', errorType: 'Error', code: '42703', severity: 'ERROR',
    schema: 'public', table: 'client_projects', column: 'draft_completion_percentage', constraint: 'safe_constraint',
  });
  assert.equal(JSON.stringify(diagnostic).includes('customer@example.test'), false);
  assert.equal(JSON.stringify(diagnostic).includes('hunter2'), false);
  assert.equal('message' in diagnostic, false);
  assert.equal('stack' in diagnostic, false);
});

test('diagnostic logger emits a sanitized structured record', () => {
  const records = [];
  const logger = { error: (...args) => records.push(args) };
  logSafeError(logger, 'client_project_dashboard_failed', Object.assign(new Error('private query parameters'), { code: '08006' }), 'company_list');
  assert.deepEqual(records, [[
    '[server-diagnostic] client_project_dashboard_failed',
    { operation: 'company_list', errorType: 'Error', code: '08006' },
  ]]);
});
