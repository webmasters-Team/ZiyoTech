import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureGeminiApiBypassesProxy, ensureTelegramApiBypassesProxy } from '../telegramNetworkConfig.js';

test('Telegram API bypasses a configured proxy while preserving existing exclusions', () => {
  const environment = { NO_PROXY: 'localhost,.internal', no_proxy: '127.0.0.1' };
  const result = ensureTelegramApiBypassesProxy(environment);
  assert.deepEqual(result.split(','), ['localhost', '.internal', '127.0.0.1', 'api.telegram.org']);
  assert.equal(environment.NO_PROXY, environment.no_proxy);
  assert.equal(ensureTelegramApiBypassesProxy(environment), result, 'configuration is idempotent');
});

test('Gemini API bypasses an invalid proxy while preserving configured exclusions', () => {
  const environment = { NO_PROXY: 'localhost,.internal', no_proxy: '127.0.0.1' };
  const result = ensureGeminiApiBypassesProxy(environment);
  assert.deepEqual(result.split(','), ['localhost', '.internal', '127.0.0.1', 'generativelanguage.googleapis.com']);
  assert.equal(environment.NO_PROXY, environment.no_proxy);
  assert.equal(ensureGeminiApiBypassesProxy(environment), result, 'configuration is idempotent');
});
