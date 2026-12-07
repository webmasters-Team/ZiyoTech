import TelegramBot from 'node-telegram-bot-api';
const MESSAGE_DEDUPE_TTL_MS = 15000;
const recentMessageIds = new Map();
const pollingErrors = new WeakMap();

export async function getTelegramConnectionStatus({ bot, tokenConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN), businessId }) {
  if (!tokenConfigured) return { state: 'not_configured', reason: 'TELEGRAM_BOT_TOKEN is not configured on this backend.' };
  if (businessId && businessId !== 'demo-business') {
    return { state: 'not_configured', reason: 'The current Telegram bot is bound to demo-business; per-business bot connections are not configured.' };
  }
  if (!bot) return { state: 'disconnected', reason: 'The Telegram bot client did not initialize.' };
  if (typeof bot.isPolling === 'function' && !bot.isPolling()) {
    return { state: 'disconnected', reason: 'Telegram message polling is not running.' };
  }

  const recentPollingError = pollingErrors.get(bot);
  if (recentPollingError && Date.now() - recentPollingError.at < 60_000) {
    return recentPollingError.state;
  }

  let timeout;
  try {
    await Promise.race([
      bot.getMe(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(Object.assign(new Error('Telegram verification timed out.'), { code: 'ETIMEDOUT' })), 8000); }),
    ]);
    if (typeof bot.isPolling === 'function' && !bot.isPolling()) {
      return { state: 'disconnected', reason: 'Telegram API credentials are valid, but message polling is not running.' };
    }
    return { state: 'connected', reason: 'Telegram API verification succeeded and polling is active.' };
  } catch (error) {
    const statusCode = error?.response?.statusCode || error?.errorCode;
    if (statusCode === 401) return { state: 'disconnected', reason: 'Telegram rejected the configured bot credentials.' };
    return { state: 'unable_to_verify', reason: error?.code === 'ETIMEDOUT' ? 'Telegram verification timed out.' : 'The Telegram API could not be reached to verify this connection.' };
  } finally {
    clearTimeout(timeout);
  }
}

function isDuplicateTelegramMessage(msg) {
  const key = `${msg.chat.id}:${msg.message_id}`;
  const now = Date.now();
  const lastSeen = recentMessageIds.get(key);

  if (lastSeen && now - lastSeen < MESSAGE_DEDUPE_TTL_MS) {
    return true;
  }

  recentMessageIds.set(key, now);
  return false;
}

export function createTelegramBot({ onMessage }) {
  // Read configuration when the server initializes the integration, after its
  // environment-specific overrides have loaded. Capturing this at module load
  // can accidentally retain a production token in local development.
  const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  if (!TOKEN) {
    console.warn('TELEGRAM_BOT_TOKEN not set. Telegram bot is disabled.');
    return null;
  }

  const bot = new TelegramBot(TOKEN, { polling: true });
  bot.on('polling_error', (error) => {
    const statusCode = error?.response?.statusCode || error?.errorCode;
    const state = statusCode === 401 || statusCode === 409
      ? { state: 'disconnected', reason: statusCode === 409 ? 'Telegram polling is already active in another backend process.' : 'Telegram rejected the configured bot credentials.' }
      : { state: 'unable_to_verify', reason: 'Telegram message polling reported a connection error.' };
    pollingErrors.set(bot, { state, at: Date.now() });
  });

  bot.onText(/.*/, async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text || '';

    if (!text.trim() || isDuplicateTelegramMessage(msg)) {
      return;
    }

    try {
      const result = await onMessage({
        chatId,
        senderName: msg.from?.first_name || 'Customer',
        message: text,
        channel: 'telegram',
      });

      if (result?.reply) {
        await bot.sendMessage(chatId, result.reply, {
          parse_mode: 'HTML',
        });
      }
    } catch (error) {
      console.error('Telegram message processing or delivery failed.');
      try { await bot.sendMessage(chatId, 'I am temporarily unavailable. Please try again later.'); } catch { /* Do not expose upstream request details. */ }
    }
  });

  return bot;
}
