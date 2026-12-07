import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

process.env.NODE_ENV = 'test';
process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');

test('business Telegram credentials, lifecycle, deduplication, routing, and restart use isolated records', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-business-telegram-'));
  const sqlitePath = path.join(directory, 'telegram-test.db');
  let dbModule;
  try {
    dbModule = await import('../db.js');
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath, seedDemoData: false });
    const db = dbModule.getDb();
    await db.prepare(`INSERT INTO businesses (id, name, type, status, language, bot_enabled) VALUES (?, ?, ?, ?, ?, ?)`)
      .run('tg-business-a', 'Telegram A', 'retail', 'active', 'en', 1);
    await db.prepare(`INSERT INTO businesses (id, name, type, status, language, bot_enabled) VALUES (?, ?, ?, ?, ?, ?)`)
      .run('tg-business-b', 'Telegram B', 'services', 'active', 'ru', 1);

    const service = await import('../telegramIntegrationService.js');
    const tokenA = '123456:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const tokenB = '654321:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
    const key = Buffer.alloc(32, 9);
    const encrypted = service.encryptTelegramToken(tokenA, key);
    assert.equal(service.decryptTelegramToken({ token_ciphertext: encrypted.ciphertext, token_iv: encrypted.iv, token_auth_tag: encrypted.authTag }, key), tokenA);
    assert.equal(JSON.stringify(encrypted).includes(tokenA), false, 'ciphertext must not contain the token');
    assert.throws(() => service.decryptTelegramToken({ token_ciphertext: encrypted.ciphertext, token_iv: encrypted.iv, token_auth_tag: Buffer.alloc(16).toString('base64') }, key));
    const configuredEncryptionKey = process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
    delete process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
    assert.throws(() => service.encryptTelegramToken(tokenA), /TELEGRAM_TOKEN_ENCRYPTION_KEY/);
    process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY = configuredEncryptionKey;

    const outgoing = [];
    const botInstances = [];
    let activePollers = 0;
    let maximumActivePollers = 0;
    const botFactory = () => {
      const bot = new EventEmitter();
      bot.polling = false;
      bot.on = bot.on.bind(bot);
      bot.startPolling = () => { bot.polling = true; activePollers += 1; maximumActivePollers = Math.max(maximumActivePollers, activePollers); return new Promise(() => {}); };
      bot.stopPolling = async (options) => { bot.stopPollingOptions = options; if (bot.polling) activePollers -= 1; bot.polling = false; };
      bot.isPolling = () => bot.polling;
      bot.getUpdates = async () => [];
      bot.sendMessage = async (chatId, text) => { outgoing.push({ chatId, text }); };
      bot.processUpdate = (update) => { if (update?.message) bot.emit('message', update.message); };
      botInstances.push(bot);
      return bot;
    };
    const mockFetch = async (url, options = {}) => {
      const token = url.match(/\/bot([^/]+)\//)?.[1];
      if (url.endsWith('/getMe')) {
        const bot = token === tokenA ? { id: 900001, first_name: 'Sales A', username: 'sales_a_bot' } : { id: 900002, first_name: 'Sales B', username: 'sales_b_bot' };
        return { ok: true, status: 200, json: async () => ({ ok: true, result: bot }) };
      }
      const body = options.body ? JSON.parse(options.body) : {};
      return { ok: true, status: 200, json: async () => ({ ok: true, result: { url: body.url || '', message_id: 1 } }) };
    };
    const { createBusinessTelegramManager } = await import('../businessTelegramManager.js');
    const businessData = await import('../businessService.js');
    const manager = createBusinessTelegramManager({
      fetcher: mockFetch, botFactory, production: false,
      onMessage: async ({ businessId, chatId, senderName, message }) => {
        const received = await businessData.recordIncomingConversationMessage({ businessId, chatId, customerName: senderName, text: message, channel: 'telegram' });
        return {
          reply: `${businessId}:${message}`,
          customerMessagePersisted: true,
          aiMode: 'test',
          beforeSend: async () => {
            const current = await businessData.getConversation(received.conversation.id, businessId);
            const integration = await service.getTelegramIntegration(businessId);
            return current?.status === 'active' && Number(current.ai_enabled) === 1 && Boolean(integration?.is_active);
          },
          onDelivered: async () => businessData.addConversationMessage({ businessId, conversationId: received.conversation.id, role: 'ai', text: `${businessId}:${message}` }),
        };
      },
    });

    const first = await manager.connect('tg-business-a', tokenA);
    assert.equal(first.status, 'connected');
    assert.equal(first.botId, '900001');
    assert.equal(JSON.stringify(first).includes(tokenA), false);
    await assert.rejects(manager.connect('tg-business-b', tokenA), /already connected to another business/);
    const second = await manager.connect('tg-business-b', tokenB);
    assert.equal(second.botId, '900002');
    assert.equal((await service.getTelegramIntegration('tg-business-a')).bot_username, 'sales_a_bot');
    assert.equal((await service.getTelegramIntegration('tg-business-b')).bot_username, 'sales_b_bot');
    assert.equal((await service.getDecryptedTelegramToken('tg-business-a')), tokenA);
    const storedCredential = await db.prepare('SELECT token_ciphertext, token_iv, token_auth_tag FROM telegram_integrations WHERE business_id = ?').get('tg-business-a');
    assert.ok(storedCredential.token_ciphertext && storedCredential.token_iv && storedCredential.token_auth_tag);
    assert.equal(storedCredential.token_ciphertext.includes(tokenA), false, 'the database must store ciphertext, never a plaintext bot token');

    const businessA = await db.prepare('SELECT * FROM businesses WHERE id = ?').get('tg-business-a');
    const concurrentActivations = await Promise.all([
      manager.activate('tg-business-a', businessA),
      manager.activate('tg-business-a', businessA),
    ]);
    assert.deepEqual(concurrentActivations.map((result) => result.status), ['active', 'active']);
    assert.equal(maximumActivePollers, 1, 'concurrent activation must never run two pollers for one business');
    const activeBot = botInstances.at(-1);
    assert.equal((await manager.getStatus('tg-business-a')).status, 'active');
    assert.equal((await manager.getStatus('tg-business-a')).runtimeStatus, 'starting', 'a requested poll is not operational until Telegram returns a successful poll response');
    await activeBot.getUpdates({ timeout: 10 });
    assert.equal((await manager.getStatus('tg-business-a')).runtimeStatus, 'operational');
    activeBot.emit('polling_error', Object.assign(new Error('EFATAL: ETIMEDOUT https://api.telegram.org/bot[redacted]/getUpdates'), { code: 'EFATAL' }));
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal((await manager.getStatus('tg-business-a')).runtimeStatus, 'reconnecting');
    assert.equal(activeBot.isPolling(), true, 'transient transport errors must leave the library poller running for its retry cycle');
    assert.equal(Boolean((await service.getTelegramIntegration('tg-business-a')).is_active), true, 'transient transport errors must not deactivate the saved integration');
    assert.equal(activeBot.stopPollingOptions, undefined, 'a transient transport error must not stop polling');
    const update = { update_id: 101, message: { message_id: 50, chat: { id: 7788 }, from: { first_name: 'Customer' }, text: 'Hi' } };
    assert.deepEqual(await activeBot.processUpdate(update), { processed: true, replied: true });
    assert.deepEqual(await activeBot.processUpdate(update), { duplicate: true });
    assert.equal((await db.prepare('SELECT update_id FROM telegram_update_receipts WHERE business_id = ? AND update_id = ?').get('tg-business-a', '101')).update_id, '101');
    assert.deepEqual(outgoing, [{ chatId: 7788, text: 'tg-business-a:Hi' }]);
    assert.ok((await service.getTelegramIntegration('tg-business-a')).last_received_at);
    assert.ok((await service.getTelegramIntegration('tg-business-a')).last_sent_at);
    const businessAConversations = await businessData.listConversations('tg-business-a');
    assert.equal(businessAConversations.length, 1);
    assert.equal((await businessData.listConversations('tg-business-b')).length, 0, 'Telegram conversation data must remain isolated by business');
    assert.deepEqual((await businessData.listConversationMessages('tg-business-a', businessAConversations[0].id)).map((message) => message.role), ['customer', 'ai']);
    await db.exec(`CREATE TRIGGER fail_telegram_receipt_insert BEFORE INSERT ON telegram_update_receipts BEGIN SELECT RAISE(ABORT, 'synthetic receipt storage failure'); END;`);
    const retryableUpdate = { update_id: 103, message: { message_id: 52, chat: { id: 7788 }, from: { first_name: 'Customer' }, text: 'Are you open?' } };
    assert.deepEqual(await activeBot.processUpdate(retryableUpdate), { processed: false }, 'a receipt storage error must be handled without crashing the polling process');
    await db.exec('DROP TRIGGER fail_telegram_receipt_insert');
    assert.deepEqual(await activeBot.processUpdate(retryableUpdate), { processed: true, replied: true }, 'the same update can be retried when the receipt write recovers');
    assert.equal(outgoing.length, 2);
    const { deriveTelegramWebhookSecret, matchesTelegramWebhookSecret } = service;
    const webhookSecret = deriveTelegramWebhookSecret('tg-business-a');
    assert.equal(matchesTelegramWebhookSecret('tg-business-a', webhookSecret), true);
    assert.equal(matchesTelegramWebhookSecret('tg-business-b', webhookSecret), false);
    const takeoverManager = createBusinessTelegramManager({
      fetcher: mockFetch, botFactory, production: false,
      onMessage: async () => ({ reply: 'must not send', beforeSend: async () => false }),
    });
    const takeoverUpdate = { update_id: 102, message: { message_id: 51, chat: { id: 7788 }, text: 'Agent please' } };
    assert.deepEqual(await takeoverManager.processUpdate('tg-business-a', takeoverUpdate), { processed: true, replied: false });
    assert.equal(outgoing.length, 2, 'a human takeover gate must prevent an AI reply');

    await dbModule.closeDatabase();
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath, seedDemoData: false });
    for (const bot of botInstances) {
      if (bot.polling) { bot.polling = false; activePollers -= 1; }
    }
    const restartedManager = createBusinessTelegramManager({ fetcher: mockFetch, botFactory, production: false, onMessage: async () => ({ reply: null }) });
    await restartedManager.restoreActiveConnections(async (id) => dbModule.getDb().prepare('SELECT * FROM businesses WHERE id = ?').get(id));
    assert.equal((await restartedManager.getStatus('tg-business-a')).status, 'active');
    const restoredBot = botInstances.at(-1);
    restoredBot.emit('polling_error', Object.assign(new Error('synthetic polling conflict'), { response: { statusCode: 409 } }));
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal((await restartedManager.getStatus('tg-business-a')).runtimeStatus, 'failed');
    assert.equal(restoredBot.stopPollingOptions, undefined, 'a 409 must use graceful stop so the Telegram client does not schedule another poll');
    assert.equal(restoredBot.isPolling(), false, 'a conflicted poller must stop instead of retrying indefinitely');
    await restartedManager.deactivate('tg-business-a');
    assert.equal((await restartedManager.getStatus('tg-business-a')).status, 'inactive');
    await restartedManager.disconnect('tg-business-a');
    assert.equal((await restartedManager.getStatus('tg-business-a')).status, 'not_configured');

    const migration = await fs.readFile(new URL('../migrations/012_business_telegram.sqlite.sql', import.meta.url), 'utf8');
    await dbModule.getDb().exec(migration);
  } finally {
    if (dbModule) await dbModule.closeDatabase();
    await fs.rm(directory, { recursive: true, force: true });
  }
});

 test('Telegram token verification uses getMe and returns sanitized failures', async () => {
  const { verifyTelegramToken } = await import('../telegramIntegrationService.js');
  let calls = 0;
  const valid = await verifyTelegramToken('123456:CCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', async (url) => {
    calls += 1;
    assert.match(url, /\/getMe$/);
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 42, first_name: 'Bot C', username: 'bot_c' } }) };
  });
  assert.equal(calls, 1);
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.bot, { id: '42', name: 'Bot C', username: 'bot_c' });
  const invalidFormat = await verifyTelegramToken('bad-token', async () => { throw new Error('Network should not be called.'); });
  assert.equal(invalidFormat.ok, false);
  assert.match(invalidFormat.reason, /format is invalid/i);
  const rejected = await verifyTelegramToken('123456:DDDDDDDDDDDDDDDDDDDDDDDDDDDDDD', async () => ({ ok: false, status: 401, json: async () => ({ ok: false, description: 'sensitive upstream detail' }) }));
  assert.equal(rejected.ok, false);
  assert.match(rejected.reason, /rejected/i);
  assert.equal(rejected.reason.includes('sensitive upstream detail'), false);
  const telegramNotFound = await verifyTelegramToken('123456:EEEEEEEEEEEEEEEEEEEEEEEEEEEEEE', async () => ({ ok: false, status: 404, json: async () => ({ ok: false, error_code: 404, description: 'sensitive URL and upstream detail' }) }));
  assert.match(telegramNotFound.reason, /rejected.*BotFather/i);
  assert.equal(telegramNotFound.reason.includes('sensitive URL'), false);
  const rateLimited = await verifyTelegramToken('123456:FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF', async () => ({ ok: false, status: 429, json: async () => ({ ok: false, error_code: 429 }) }));
  assert.match(rateLimited.reason, /rate limited/i);
  const unavailable = await verifyTelegramToken('123456:GGGGGGGGGGGGGGGGGGGGGGGGGGGGGG', async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) }));
  assert.match(unavailable.reason, /temporarily unavailable/i);
  const network = await verifyTelegramToken('123456:HHHHHHHHHHHHHHHHHHHHHHHHHHHHHH', async () => { throw Object.assign(new Error('https://api.telegram.org/bot/SECRET/getMe'), { cause: { code: 'ENOTFOUND' } }); });
  assert.match(network.reason, /DNS.*firewall/i);
  assert.equal(network.reason.includes('SECRET'), false);
  const timeout = await verifyTelegramToken('123456:IIIIIIIIIIIIIIIIIIIIIIIIIIIIII', async () => { throw Object.assign(new Error('secret request path'), { name: 'TimeoutError' }); });
  assert.match(timeout.reason, /timed out/i);
});

test('business Telegram connection records the failing stage without changing data on storage failure', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-business-telegram-failure-'));
  let dbModule;
  try {
    const sqlitePath = path.join(directory, 'telegram-failure-test.db');
    dbModule = await import('../db.js');
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath, seedDemoData: false });
    const db = dbModule.getDb();
    await db.prepare('INSERT INTO businesses (id, name, type, status, language) VALUES (?, ?, ?, ?, ?)')
      .run('tg-storage-failure', 'Synthetic Failure Business', 'test', 'active', 'en');
    await db.exec(`CREATE TRIGGER reject_telegram_credential_insert BEFORE INSERT ON telegram_integrations BEGIN SELECT RAISE(ABORT, 'synthetic storage failure'); END;`);
    const { createBusinessTelegramManager } = await import('../businessTelegramManager.js');
    const manager = createBusinessTelegramManager({
      fetcher: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, result: { id: 900009, first_name: 'Failure Bot', username: 'failure_bot' } }) }),
      production: false,
    });
    await assert.rejects(manager.connect('tg-storage-failure', '123456:JJJJJJJJJJJJJJJJJJJJJJJJJJJJJJ'), (error) => {
      assert.equal(error.telegramStage, 'database_storage');
      assert.match(error.message, /synthetic storage failure/i);
      return true;
    });
    assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM telegram_integrations').get()).count, 0);
  } finally {
    if (dbModule) await dbModule.closeDatabase();
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('sales replies use only the selected business catalog and report an empty catalog honestly', async () => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-placeholder';
  try {
    const { createSalesAssistant } = await import('../salesEngine.js');
    const prompts = [];
    const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async (request) => {
      prompts.push(request.contents);
      return { text: 'Hello! I can help with the products listed by this business.' };
    } } } });
    const catalog = [{ id: 'a1', name: 'Blue Ceramic Mug', category: 'home', price: 145000, currency: 'UZS', stock: 3, description: 'Handmade ceramic cup' }];
    const reply = await assistant.handleMessage({
      businessId: 'tg-business-a', business: { name: 'Business A', language: 'en' }, channel: 'telegram',
      customerName: 'Customer', message: 'hello', catalog,
      settings: { company_description: 'Business A description', supported_languages: 'en' }, history: [],
    });
    assert.equal(reply.mode, 'ai', 'greetings should reach Gemini');
    assert.match(reply.response, /Hello/);
    assert.match(prompts[0], /Blue Ceramic Mug/);
    assert.match(prompts[0], /145[\s,]000 UZS/);
    assert.doesNotMatch(reply.response, /Samsung Galaxy|Malditaia/);
    const emptyReply = await assistant.handleMessage({
      businessId: 'tg-business-b', business: { name: 'Business B', language: 'en' }, channel: 'telegram',
      customerName: 'Customer', message: 'hello', catalog: [], settings: {}, history: [],
    });
    assert.equal(emptyReply.mode, 'ai', 'an empty catalog must not intercept general conversation');
    assert.match(prompts[1], /No products are currently listed/);
    assert.match(prompts[1], /Answer the customer's latest question directly/);
    assert.doesNotMatch(emptyReply.response, /Samsung Galaxy|Malditaia/);
  } finally {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
  }
});


