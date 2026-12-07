import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('AI Sales Agent session failures use the app auth flow without forcing a page reload', async () => {
  const dashboard = await fs.readFile(new URL('../src/components/platform/AiSalesAgentDashboard.tsx', import.meta.url), 'utf8');
  const app = await fs.readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(dashboard, /dispatchEvent\(new Event\('ziyotech-admin-session-expired'\)\)/);
  assert.doesNotMatch(dashboard, /window\.location\.(?:href\s*=|reload\s*\()/);
  assert.match(app, /addEventListener\('ziyotech-admin-session-expired', onAdminSessionExpired\)/);
});
