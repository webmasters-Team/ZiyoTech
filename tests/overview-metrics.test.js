import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePercentChange,
  calculateUniqueContactCounts,
  classifyConversationHandling,
  countCalendarDays,
} from '../src/lib/overviewMetrics.js';

test('unique contacts deduplicate linked leads and count first acquisition in the selected period', () => {
  const conversations = [
    { id: 'c1', business_id: 'b1', customer_identifier: '+99890', created_at: '2026-12-01T08:00:00Z' },
    { id: 'c2', business_id: 'b1', customer_identifier: '+99890', created_at: '2026-12-04T08:00:00Z' },
    { id: 'c3', business_id: 'b1', created_at: '2026-12-04T09:00:00Z' },
  ];
  const leads = [
    { id: 'l1', business_id: 'b1', conversation_id: 'c2', phone: '+99890', created_at: '2026-12-04T08:01:00Z' },
    { id: 'l2', business_id: 'b1', phone: ' +99891 ', created_at: '2026-12-03T12:00:00Z' },
  ];

  assert.deepEqual(calculateUniqueContactCounts(conversations, leads, '2026-12-03', '2026-12-05'), {
    activeContacts: 2,
    newlyAcquired: 1,
  });
});

test('unique contacts exclude records without stable identity or valid dates', () => {
  assert.deepEqual(calculateUniqueContactCounts([
    { id: 'c1', business_id: 'b1', customer_name: 'Name only', created_at: '2026-12-04T09:00:00Z' },
    { id: 'c2', business_id: 'b1', customer_identifier: 'valid', created_at: 'not-a-date' },
  ], [], '2026-12-01', '2026-12-31'), { activeContacts: 0, newlyAcquired: 0 });
});

test('conversation handling categories are mutually exclusive and sum to the total', () => {
  const categories = classifyConversationHandling([
    { status: 'human_takeover', ai_enabled: 1 },
    { status: 'active', ai_enabled: 1 },
    { status: 'resolved', ai_enabled: 0 },
  ]);
  assert.deepEqual(categories, { humanTakeover: 1, aiEnabled: 1, other: 1, total: 3 });
  assert.equal(categories.humanTakeover + categories.aiEnabled + categories.other, categories.total);
});

test('period change is unavailable with no positive comparison denominator', () => {
  assert.equal(calculatePercentChange(4, 0), null);
  assert.equal(calculatePercentChange(4, Number.NaN), null);
  assert.equal(calculatePercentChange(15, 10), 50);
  assert.equal(calculatePercentChange(8, 10), -20);
});

test('calendar ranges include each selected date exactly once', () => {
  assert.equal(countCalendarDays('2026-12-01', '2026-12-07'), 7);
  assert.equal(countCalendarDays('2026-12-07', '2026-12-07'), 1);
  assert.equal(countCalendarDays('2026-12-08', '2026-12-07'), null);
});
