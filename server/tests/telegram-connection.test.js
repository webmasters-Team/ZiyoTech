import test from 'node:test';
import assert from 'node:assert/strict';
import { getTelegramConnectionStatus } from '../telegramBot.js';

test('Telegram status is not configured without a backend token', async () => {
  const status = await getTelegramConnectionStatus({ tokenConfigured: false, bot: null });
  assert.equal(status.state, 'not_configured');
  assert.match(status.reason, /not configured/i);
});

test('Telegram status is not configured for businesses outside the existing bot binding', async () => {
  const status = await getTelegramConnectionStatus({ tokenConfigured: true, businessId: 'another-business', bot: { getMe() { throw new Error('must not call'); } } });
  assert.equal(status.state, 'not_configured');
  assert.match(status.reason, /demo-business/i);
});

test('Telegram status reports connected only after API verification with active polling', async () => {
  let verified = false;
  const status = await getTelegramConnectionStatus({ tokenConfigured: true, businessId: 'demo-business', bot: { isPolling: () => true, async getMe() { verified = true; return { username: 'test-bot' }; } } });
  assert.equal(verified, true);
  assert.equal(status.state, 'connected');
});

test('Telegram status distinguishes stopped polling, rejected credentials, and verification failures', async () => {
  const stopped = await getTelegramConnectionStatus({ tokenConfigured: true, businessId: 'demo-business', bot: { isPolling: () => false, getMe() { throw new Error('must not call'); } } });
  assert.equal(stopped.state, 'disconnected');

  const rejected = await getTelegramConnectionStatus({ tokenConfigured: true, businessId: 'demo-business', bot: { isPolling: () => true, async getMe() { throw Object.assign(new Error('private token omitted'), { response: { statusCode: 401 } }); } } });
  assert.equal(rejected.state, 'disconnected');
  assert.doesNotMatch(rejected.reason, /private token|private token omitted/i);

  const unavailable = await getTelegramConnectionStatus({ tokenConfigured: true, businessId: 'demo-business', bot: { isPolling: () => true, async getMe() { throw Object.assign(new Error('socket details omitted'), { code: 'ENOTFOUND' }); } } });
  assert.equal(unavailable.state, 'unable_to_verify');
  assert.doesNotMatch(unavailable.reason, /socket details/i);
});
