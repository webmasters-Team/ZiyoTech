import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

test('business Telegram delivery sends product photos and routes localized inline actions to the bound business', async () => {
  process.env.NODE_ENV = 'test';
  process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 17).toString('base64');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-product-telegram-'));
  let dbModule;
  try {
    dbModule = await import('../db.js');
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath: path.join(directory, 'product-telegram.db'), seedDemoData: false });
    const db = dbModule.getDb();
    await db.prepare('INSERT INTO businesses (id,name,type,status,language,bot_enabled) VALUES (?, ?, ?, ?, ?, ?)')
      .run('product-business-a', 'Product Business A', 'retail', 'active', 'uz', 1);
    const { createBusinessTelegramManager } = await import('../businessTelegramManager.js');
    const photos = []; const videos = []; const messages = []; const callbackAnswers = []; const callbacks = []; const botInstances = []; const persistedFallbacks = [];
    const imageBytes = Buffer.from('synthetic-image-bytes');
    const botFactory = () => {
      const bot = new EventEmitter();
      bot.startPolling = () => { bot.polling = true; return new Promise(() => {}); };
      bot.stopPolling = async () => { bot.polling = false; };
      bot.isPolling = () => Boolean(bot.polling);
      bot.getUpdates = async () => [];
      bot.sendMessage = async (chatId, text) => { messages.push({ chatId: String(chatId), text }); return { message_id: messages.length }; };
      bot.sendPhoto = async (chatId, photo, options, fileOptions) => { photos.push({ chatId: String(chatId), photo, options, fileOptions }); return { message_id: photos.length }; };
      bot.sendVideo = async (chatId, video, options, fileOptions) => { videos.push({ chatId: String(chatId), video, options, fileOptions }); return { message_id: videos.length }; };
      bot.answerCallbackQuery = async (id, options) => { callbackAnswers.push({ id, options }); };
      bot.processUpdate = () => {};
      botInstances.push(bot);
      return bot;
    };
    const fetcher = async (url) => {
      const token = url.match(/\/bot([^/]+)\//)?.[1];
      if (url.endsWith('/getMe')) return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 81001, first_name: 'Catalog Bot', username: 'catalog_bot' } }) };
      return { ok: true, status: 200, json: async () => ({ ok: true, result: true }) };
    };
    const manager = createBusinessTelegramManager({
      fetcher, botFactory, production: false,
      onMessage: async () => ({ reply: 'Here is the product photo and video.', customerMessagePersisted: true, aiMode: 'test', onDelivered: async ({ mediaFallbacks = [] } = {}) => persistedFallbacks.push(...mediaFallbacks),
        productPhotos: [{ bytes: imageBytes, fileName: 'product-a.jpg', mimeType: 'image/jpeg', fallbackText: 'Photo delivery failed; product information is shown above.', caption: 'Synthetic product · 42,000 UZS',
          inlineKeyboard: [[{ text: 'Буюртма', callback_data: 'zpv1|order|uz-Cyrl|product-a' }, { text: 'Менежер', callback_data: 'zpv1|manager|uz-Cyrl|product-a' }]] }],
        productVideos: [{ bytes: Buffer.from('0000ftypisom0000'), fileName: 'product-a.mp4', mimeType: 'video/mp4', caption: 'Synthetic product demo · 42,000 UZS',
          inlineKeyboard: [[{ text: 'Details', callback_data: 'zpv1|details|en|product-a' }]] }] }),
      onProductCallback: async (input) => { callbacks.push(input); return { reply: `${input.businessId}:${input.action}:${input.productId}`, answerText: 'Буюртма қабул қилинди.', code: input.action }; },
    });
    await manager.connect('product-business-a', '123456:AAAAAAAAAAAAAAAAAAAAAAAAAA');
    await manager.activate('product-business-a', await db.prepare('SELECT * FROM businesses WHERE id = ?').get('product-business-a'));
    const runtime = botInstances[0];
    assert.ok(runtime, 'polling bot was created');
    const incoming = { update_id: 501, message: { message_id: 8, chat: { id: 7123 }, from: { first_name: 'Customer' }, text: 'Show pictures' } };
    assert.deepEqual(await manager.processUpdate('product-business-a', incoming, runtime), { processed: true, replied: true });
    assert.equal(photos.length, 1);
    assert.deepEqual(photos[0].photo, imageBytes);
    assert.equal(photos[0].options.caption, 'Synthetic product · 42,000 UZS');
    assert.equal(photos[0].options.reply_markup.inline_keyboard[0][0].callback_data, 'zpv1|order|uz-Cyrl|product-a');
    assert.equal(videos.length, 1);
    assert.equal(videos[0].video.toString(), '0000ftypisom0000');
    assert.equal(videos[0].options.caption, 'Synthetic product demo · 42,000 UZS');
    assert.equal(videos[0].options.supports_streaming, true);
    assert.equal(videos[0].options.reply_markup.inline_keyboard[0][0].callback_data, 'zpv1|details|en|product-a');
    const callback = { update_id: 502, callback_query: { id: 'callback-1', data: 'zpv1|order|uz-Cyrl|product-a', from: { first_name: 'Customer' }, message: { chat: { id: 7123 } } } };
    assert.deepEqual(await manager.processUpdate('product-business-a', callback, runtime), { processed: true, replied: true });
    assert.deepEqual(callbacks, [{ businessId: 'product-business-a', chatId: '7123', customerName: 'Customer', action: 'order', language: 'uz-Cyrl', productId: 'product-a' }]);
    assert.deepEqual(messages.map((message) => message.text), ['Here is the product photo and video.', 'product-business-a:order:product-a']);
    assert.equal(callbackAnswers[0].options.text, 'Буюртма қабул қилинди.');
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM telegram_update_receipts WHERE business_id = ?').get('product-business-a')).n, 2);
    runtime.sendPhoto = async () => { throw Object.assign(new Error('synthetic Telegram failure'), { telegramStatus: 400 }); };
    const failedPhoto = { update_id: 503, message: { message_id: 9, chat: { id: 7123 }, from: { first_name: 'Customer' }, text: 'Show the photo' } };
    assert.deepEqual(await manager.processUpdate('product-business-a', failedPhoto, runtime), { processed: true, replied: true });
    assert.equal(messages.at(-1).text, 'Photo delivery failed; product information is shown above.');
    assert.deepEqual(persistedFallbacks, ['Photo delivery failed; product information is shown above.']);
    await manager.deactivate('product-business-a');
  } finally {
    if (dbModule) await dbModule.closeDatabase();
    await fs.rm(directory, { recursive: true, force: true });
  }
});
