import TelegramBot from 'node-telegram-bot-api';
import {
  assertTelegramTokenEncryptionConfigured, claimTelegramUpdate, deriveTelegramWebhookSecret, disconnectTelegramIntegration,
  getDecryptedTelegramToken, getTelegramIntegration, markTelegramIntegrationConnectionFailure,
  listTelegramIntegrations, markTelegramIntegrationEvent, recordTelegramIntegrationError, saveTelegramIntegration, telegramIntegrationResponse,
  updateTelegramIntegrationState, verifyTelegramToken,
} from './telegramIntegrationService.js';

const API_BASE = 'https://api.telegram.org/bot';
const POLL_BASE_INTERVAL_MS = 2000;
const POLL_MAX_INTERVAL_MS = 60000;
const POLL_OPERATIONAL_STALE_MS = 45000;
const POLL_FAILURES_BEFORE_FAILED = 5;
const POLL_ERROR_LOG_INTERVAL_MS = 60000;

function safeTelegramErrorCode(error) {
  const status = Number(error?.telegramStatus || error?.response?.statusCode || error?.errorCode);
  if (Number.isInteger(status) && status >= 100 && status <= 599) return status;
  const messageCode = String(error?.message || '').match(/\b(ETIMEDOUT|ESOCKETTIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ECONNABORTED|EHOSTUNREACH|ENETUNREACH|CERT_HAS_EXPIRED|UNABLE_TO_VERIFY_LEAF_SIGNATURE)\b/i)?.[1];
  if (messageCode) return messageCode.toUpperCase();
  const code = String(error?.code || error?.cause?.code || '');
  return /^[A-Za-z0-9_-]{1,32}$/.test(code) ? code : 'unclassified';
}

function pollingErrorDetails(error) {
  const status = Number(error?.telegramStatus || error?.response?.statusCode || error?.errorCode) || null;
  const code = safeTelegramErrorCode(error);
  if (status === 409) return { status, code, terminal: true, message: 'Telegram reports another consumer is polling this bot (HTTP 409).' };
  if (status === 401) return { status, code, terminal: true, message: 'Telegram rejected the saved bot token (HTTP 401).' };
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') return { status, code, terminal: false, message: 'Telegram polling timed out; the poller will retry automatically.' };
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return { status, code, terminal: false, message: 'Telegram DNS lookup failed; the poller will retry automatically.' };
  if (code === 'ECONNRESET' || code === 'ECONNREFUSED' || code === 'ECONNABORTED' || code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return { status, code, terminal: false, message: 'The network connection to Telegram failed; the poller will retry automatically.' };
  if (status && status >= 500) return { status, code, terminal: false, message: `Telegram returned HTTP ${status}; the poller will retry automatically.` };
  return { status, code, terminal: false, message: 'Telegram polling encountered a request error; the poller will retry automatically.' };
}

function logTelegramDiagnostic(event, details = {}) {
  const name = ['Error', 'TypeError', 'TimeoutError', 'AbortError', 'FetchError'].includes(details.name) ? details.name : undefined;
  const businessId = typeof details.businessId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(details.businessId) ? details.businessId : undefined;
  const record = { event, ...(details.stage ? { stage: details.stage } : {}), ...(businessId ? { businessId } : {}), ...(details.code !== undefined ? { code: details.code } : {}), ...(name ? { name } : {}) };
  const method = details.level === 'error' ? 'error' : 'info';
  console[method]('[telegram-business-runtime]', record);
}

async function retryRateLimitedDelivery(deliver) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try { return await deliver(); } catch (error) {
      const status = error?.response?.statusCode || error?.response?.status || error?.errorCode;
      const retryAfter = Number(error?.response?.body?.parameters?.retry_after || error?.response?.data?.parameters?.retry_after) || 0;
      if (Number(status) !== 429 || retryAfter <= 0 || retryAfter > 30 || attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
    }
  }
}

async function telegramRequest(fetcher, token, method, body) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetcher(`${API_BASE}${token}/${method}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json();
    if (response.ok && payload?.ok === true) return payload.result;
    const retryAfter = Number(payload?.parameters?.retry_after) || 0;
    if (response.status === 429 && retryAfter > 0 && retryAfter <= 30 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
      continue;
    }
    const error = new Error(response.status === 401 ? 'Telegram rejected the configured bot credentials.' : response.status === 429 ? 'Telegram rate limit was reached.' : 'Telegram could not complete the requested operation.');
    error.telegramStatus = response.status;
    error.retryAfter = retryAfter;
    throw error;
  }
  throw new Error('Telegram could not complete the requested operation.');
}

export function createBusinessTelegramManager({
  onMessage,
  onProductCallback,
  fetcher = globalThis.fetch,
  botFactory = (token) => new TelegramBot(token, { polling: { autoStart: false, interval: 2000, params: { allowed_updates: ['message', 'callback_query'], timeout: 10 } } }),
  production = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.NODE_ENV === 'production'),
} = {}) {
  const bots = new Map();
  const businessTransitions = new Map();
  const pollHealth = new Map();
  const activationRetries = new Map();

  function isRetryableTelegramOperation(error) {
    if (error?.retryable === true) return true;
    const status = Number(error?.telegramStatus || error?.response?.statusCode || error?.errorCode);
    return status === 429 || status >= 500 || ['ETIMEDOUT', 'ESOCKETTIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET', 'ECONNREFUSED', 'ECONNABORTED', 'EHOSTUNREACH', 'ENETUNREACH'].includes(safeTelegramErrorCode(error));
  }

  function scheduleActivationRetry(businessId, business, attempt = 1) {
    if (activationRetries.has(businessId)) return;
    const delayMs = Math.min(POLL_MAX_INTERVAL_MS, POLL_BASE_INTERVAL_MS * (2 ** Math.min(attempt - 1, 10)));
    const runtime = pollHealth.get(businessId) || { status: 'reconnecting', consecutiveFailures: 0, lastSuccessAt: null };
    runtime.status = 'reconnecting';
    runtime.nextRetryAt = Date.now() + delayMs;
    pollHealth.set(businessId, runtime);
    const timer = setTimeout(async () => {
      activationRetries.delete(businessId);
      try {
        const integration = await getTelegramIntegration(businessId);
        if (!integration?.is_active || bots.has(businessId)) return;
        await activate(businessId, business);
      } catch (error) {
        if (isRetryableTelegramOperation(error)) scheduleActivationRetry(businessId, business, attempt + 1);
        else {
          const details = pollingErrorDetails(error);
          pollHealth.set(businessId, { status: 'failed', consecutiveFailures: attempt, lastSuccessAt: null, lastError: details.message, lastErrorCode: details.code });
          await markTelegramIntegrationConnectionFailure(businessId, details.message).catch(() => {});
        }
      }
    }, delayMs);
    timer.unref?.();
    activationRetries.set(businessId, timer);
    logTelegramDiagnostic('activation_retry_scheduled', { stage: 'startup', businessId, code: `attempt_${attempt}_delay_${delayMs}` });
  }

  function setPollFailure(businessId, bot, error) {
    const state = pollHealth.get(businessId) || { status: 'starting', consecutiveFailures: 0, lastSuccessAt: null, lastLogAt: 0 };
    const details = pollingErrorDetails(error);
    state.consecutiveFailures += 1;
    state.status = details.terminal || state.consecutiveFailures >= POLL_FAILURES_BEFORE_FAILED ? 'failed' : 'reconnecting';
    state.lastError = details.message;
    state.lastErrorCode = details.code;
    state.lastFailureAt = Date.now();
    state.retryIntervalMs = Math.min(POLL_MAX_INTERVAL_MS, POLL_BASE_INTERVAL_MS * (2 ** Math.min(state.consecutiveFailures - 1, 10)));
    if (bot?._polling?.options) bot._polling.options.interval = state.retryIntervalMs;
    const shouldLog = state.consecutiveFailures === 1 || Date.now() - state.lastLogAt >= POLL_ERROR_LOG_INTERVAL_MS || details.terminal;
    if (shouldLog) {
      logTelegramDiagnostic('polling_error', { level: 'error', stage: details.status === 409 ? 'polling_conflict' : 'polling', code: details.code, name: error?.name });
      state.lastLogAt = Date.now();
    }
    pollHealth.set(businessId, state);
    return { ...details, runtime: state };
  }

  function pollRuntimeResponse(integration, state, reason) {
    return {
      ...telegramIntegrationResponse(integration),
      runtimeStatus: state?.status || 'starting',
      lastSuccessfulPollAt: state?.lastSuccessAt ? new Date(state.lastSuccessAt).toISOString() : null,
      consecutivePollingFailures: state?.consecutiveFailures || 0,
      nextPollingRetryAt: state?.nextRetryAt ? new Date(state.nextRetryAt).toISOString() : null,
      reason: reason || state?.lastError || integration?.last_error || null,
    };
  }

  async function withBusinessTransition(businessId, operation) {
    const previous = businessTransitions.get(businessId) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const queued = previous.catch(() => {}).then(() => gate);
    businessTransitions.set(businessId, queued);
    await previous.catch(() => {});
    try {
      return await operation();
    } finally {
      release();
      if (businessTransitions.get(businessId) === queued) businessTransitions.delete(businessId);
    }
  }

  async function sendMessage(businessId, chatId, text, suppliedBot) {
    const integration = await getTelegramIntegration(businessId);
    if (!integration?.is_active) throw new Error('Telegram bot is inactive for this business.');
    const bot = suppliedBot || bots.get(businessId);
    if (bot) await retryRateLimitedDelivery(() => bot.sendMessage(chatId, text));
    else {
      const token = await getDecryptedTelegramToken(businessId);
      if (!token) throw new Error('Telegram bot credentials are unavailable.');
      await telegramRequest(fetcher, token, 'sendMessage', { chat_id: chatId, text });
    }
    await markTelegramIntegrationEvent(businessId, 'sent');
  }

  async function sendProductPhoto(businessId, chatId, photo, suppliedBot) {
    const integration = await getTelegramIntegration(businessId);
    if (!integration?.is_active) throw new Error('Telegram bot is inactive for this business.');
    const bot = suppliedBot || bots.get(businessId);
    if (bot) {
      await retryRateLimitedDelivery(() => bot.sendPhoto(chatId, photo.bytes, {
        caption: photo.caption,
        reply_markup: { inline_keyboard: photo.inlineKeyboard },
      }, { filename: photo.fileName, contentType: photo.mimeType }));
    } else {
      const token = await getDecryptedTelegramToken(businessId);
      if (!token) throw new Error('Telegram bot credentials are unavailable.');
      let delivered = false;
      for (let attempt = 0; attempt < 3 && !delivered; attempt += 1) {
        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append('caption', photo.caption);
        form.append('reply_markup', JSON.stringify({ inline_keyboard: photo.inlineKeyboard }));
        form.append('photo', new Blob([photo.bytes], { type: photo.mimeType }), photo.fileName);
        const response = await fetcher(`${API_BASE}${token}/sendPhoto`, { method: 'POST', body: form, signal: AbortSignal.timeout(12000) });
        const payload = await response.json();
        if (response.ok && payload?.ok === true) delivered = true;
        else {
          const retryAfter = Number(payload?.parameters?.retry_after) || 0;
          if (response.status === 429 && retryAfter > 0 && retryAfter <= 30 && attempt < 2) await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
          else throw Object.assign(new Error('Telegram could not deliver the product image.'), { telegramStatus: response.status });
        }
      }
      if (!delivered) throw new Error('Telegram could not deliver the product image.');
    }
    await markTelegramIntegrationEvent(businessId, 'sent');
  }

  async function sendProductVideo(businessId, chatId, video, suppliedBot) {
    const integration = await getTelegramIntegration(businessId);
    if (!integration?.is_active) throw new Error('Telegram bot is inactive for this business.');
    if (video?.mimeType !== 'video/mp4' || !(video.bytes instanceof Buffer) || video.bytes.length > 8 * 1024 * 1024) {
      throw new Error('Product video is not a supported MP4 file.');
    }
    const bot = suppliedBot || bots.get(businessId);
    if (bot) {
      await retryRateLimitedDelivery(() => bot.sendVideo(chatId, video.bytes, {
        caption: video.caption,
        supports_streaming: true,
        reply_markup: { inline_keyboard: video.inlineKeyboard },
      }, { filename: video.fileName, contentType: video.mimeType }));
    } else {
      const token = await getDecryptedTelegramToken(businessId);
      if (!token) throw new Error('Telegram bot credentials are unavailable.');
      let delivered = false;
      for (let attempt = 0; attempt < 3 && !delivered; attempt += 1) {
        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append('caption', video.caption);
        form.append('supports_streaming', 'true');
        form.append('reply_markup', JSON.stringify({ inline_keyboard: video.inlineKeyboard }));
        form.append('video', new Blob([video.bytes], { type: video.mimeType }), video.fileName);
        const response = await fetcher(`${API_BASE}${token}/sendVideo`, { method: 'POST', body: form, signal: AbortSignal.timeout(20000) });
        const payload = await response.json();
        if (response.ok && payload?.ok === true) delivered = true;
        else {
          const retryAfter = Number(payload?.parameters?.retry_after) || 0;
          if (response.status === 429 && retryAfter > 0 && retryAfter <= 30 && attempt < 2) await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
          else throw Object.assign(new Error('Telegram could not deliver the product video.'), { telegramStatus: response.status });
        }
      }
      if (!delivered) throw new Error('Telegram could not deliver the product video.');
    }
    await markTelegramIntegrationEvent(businessId, 'sent');
  }

  async function answerProductCallback(businessId, callbackId, text, suppliedBot) {
    const bot = suppliedBot || bots.get(businessId);
    if (bot?.answerCallbackQuery) return bot.answerCallbackQuery(callbackId, { text });
    const token = await getDecryptedTelegramToken(businessId);
    if (token) await telegramRequest(fetcher, token, 'answerCallbackQuery', { callback_query_id: callbackId, text });
  }

  async function processUpdate(businessId, update, suppliedBot) {
    let stage = 'integration_check';
    try {
      const activeIntegration = await getTelegramIntegration(businessId);
      if (!activeIntegration?.is_active) return { ignored: true };
      stage = 'message_validation';
      const callback = update?.callback_query;
      const message = update?.message;
      const isProductCallback = Boolean(callback && /^zpv1\|(details|order|manager)\|(uz|uz-Cyrl|ru|en)\|[A-Za-z0-9_-]{1,40}$/.test(callback.data || ''));
      if (isProductCallback) {
        if (!callback.id || !callback.message?.chat?.id) return { ignored: true };
      } else if (!message || !message.chat?.id || !Number.isSafeInteger(message.message_id) || typeof message.text !== 'string' || !message.text.trim()) return { ignored: true };
      const updateId = update?.update_id;
      if (!Number.isSafeInteger(updateId) || updateId < 0) {
        logTelegramDiagnostic('update_ignored', { stage: 'message_validation', code: 'missing_update_id' });
        return { ignored: true };
      }
      stage = 'deduplicate_update';
      if (!await claimTelegramUpdate(businessId, updateId)) {
        logTelegramDiagnostic('update_ignored', { stage: 'deduplicate_update', businessId, code: 'duplicate' });
        return { duplicate: true };
      }
      logTelegramDiagnostic('update_claimed', { stage: 'deduplicate_update', businessId, code: 'unique' });
      if (isProductCallback) {
        stage = 'product_callback';
        const parsed = callback.data.split('|');
        const outcome = await onProductCallback?.({ businessId, chatId: String(callback.message.chat.id), customerName: callback.from?.first_name || 'Customer', action: parsed[1], language: parsed[2], productId: parsed[3] });
        if (outcome?.reply) await sendMessage(businessId, callback.message.chat.id, outcome.reply, suppliedBot);
        try { await answerProductCallback(businessId, callback.id, outcome?.answerText || '', suppliedBot); }
        catch { /* Sending the chat response is the user-facing action; callback acknowledgement is best effort. */ }
        logTelegramDiagnostic('product_callback_processed', { stage: 'product_callback', businessId, code: outcome?.code || 'handled' });
        return { processed: true, replied: Boolean(outcome?.reply) };
      }
      stage = 'business_ai_processing';
      const result = await onMessage({ businessId, chatId: String(message.chat.id), senderName: message.from?.first_name || 'Customer', username: message.from?.username || '', message: message.text, update });
      if (result?.customerMessagePersisted) {
        stage = 'record_received';
        await markTelegramIntegrationEvent(businessId, 'received');
        logTelegramDiagnostic('received_timestamp_updated', { stage: 'integration_status', businessId, code: 'ok' });
      }
      if (result?.reply) {
        stage = 'send_gate';
        if (typeof result.beforeSend === 'function' && !await result.beforeSend()) {
          logTelegramDiagnostic('reply_suppressed', { stage: 'send_gate', code: 'business_or_human_takeover_gate' });
          return { processed: true, replied: false };
        }
        stage = 'telegram_delivery';
        await sendMessage(businessId, message.chat.id, result.reply, suppliedBot);
        const mediaFallbacks = [];
        for (const photo of result.productPhotos || []) {
          try {
            await sendProductPhoto(businessId, message.chat.id, photo, suppliedBot);
            logTelegramDiagnostic('product_photo_delivered', { stage: 'telegram_delivery', businessId, code: 'ok' });
          } catch (photoError) {
            logTelegramDiagnostic('product_photo_failed', { level: 'error', stage: 'telegram_delivery', businessId, code: safeTelegramErrorCode(photoError), name: photoError?.name });
            if (photo.fallbackText) {
              try {
                await sendMessage(businessId, message.chat.id, photo.fallbackText, suppliedBot);
                mediaFallbacks.push(photo.fallbackText);
                logTelegramDiagnostic('product_photo_text_fallback_sent', { stage: 'telegram_delivery', businessId, code: 'ok' });
              } catch (fallbackError) {
                logTelegramDiagnostic('product_photo_text_fallback_failed', { level: 'error', stage: 'telegram_delivery', businessId, code: safeTelegramErrorCode(fallbackError), name: fallbackError?.name });
              }
            }
          }
        }
        for (const video of result.productVideos || []) {
          try {
            await sendProductVideo(businessId, message.chat.id, video, suppliedBot);
            logTelegramDiagnostic('product_video_delivered', { stage: 'telegram_delivery', businessId, code: 'ok' });
          } catch (videoError) {
            logTelegramDiagnostic('product_video_failed', { level: 'error', stage: 'telegram_delivery', businessId, code: safeTelegramErrorCode(videoError), name: videoError?.name });
            try {
              await sendMessage(businessId, message.chat.id, video.fallbackText || video.caption || 'Product video delivery failed; please contact the business manager.', suppliedBot);
              logTelegramDiagnostic('product_video_text_fallback_sent', { stage: 'telegram_delivery', businessId, code: 'ok' });
            } catch (fallbackError) {
              logTelegramDiagnostic('product_video_text_fallback_failed', { level: 'error', stage: 'telegram_delivery', businessId, code: safeTelegramErrorCode(fallbackError), name: fallbackError?.name });
            }
          }
        }
        logTelegramDiagnostic('reply_delivered', { stage: 'telegram_delivery', code: 'ok' });
        stage = 'persist_outgoing_message';
        if (typeof result.onDelivered === 'function') await result.onDelivered({ mediaFallbacks });
        logTelegramDiagnostic('outgoing_message_persisted', { stage: 'persist_outgoing_message', code: 'ok' });
      }
      const resultCode = result?.aiMode ? `reply_${result.aiMode}` : result?.reply ? 'reply_generated' : result?.suppressionReason ? `suppressed_${result.suppressionReason}` : 'no_reply';
      logTelegramDiagnostic('update_processed', { stage: 'business_ai_processing', businessId, code: resultCode });
      return { processed: true, replied: Boolean(result?.reply) };
    } catch (error) {
      // Never log message contents or Telegram URLs, which include bot credentials.
      logTelegramDiagnostic('update_failed', { level: 'error', stage, code: safeTelegramErrorCode(error), name: error?.name });
      // The receipt prevents duplicate replies if delivery may have succeeded
      // before a later persistence step failed.
      await recordTelegramIntegrationError(businessId, `Telegram update processing failed at ${stage} (${safeTelegramErrorCode(error)}).`).catch(() => {});
      return { processed: false };
    }
  }

  async function stopBusinessBot(businessId) {
    const bot = bots.get(businessId);
    if (!bot) return;
    bots.delete(businessId);
    // The library's cancel mode aborts the current request but still schedules
    // its recursive polling loop after an error. Graceful stop sets its abort
    // flag so a 409 conflict cannot create an endless stream of new polls.
    try { await bot.stopPolling(); } catch { /* The polling loop may already be stopped. */ }
    logTelegramDiagnostic('polling_stopped', { stage: 'polling', code: 'ok' });
  }

  async function connect(businessId, token, { legacyBotId, preserveActive = false } = {}) {
    let stage = 'encryption_configuration';
    try {
      assertTelegramTokenEncryptionConfigured();
      stage = 'telegram_verification';
      const verification = await verifyTelegramToken(token, fetcher);
      if (!verification.ok) throw Object.assign(new Error(verification.reason), { code: 'TELEGRAM_VERIFY_FAILED' });
      stage = 'business_identity_check';
      if (legacyBotId && verification.bot.id === String(legacyBotId)) {
        throw Object.assign(new Error('This bot is already reserved for the legacy demo-business integration. Use a different bot token.'), { code: 'BOT_ALREADY_ASSIGNED' });
      }
      stage = 'existing_connection_check';
      const existing = await getTelegramIntegration(businessId);
      if (existing?.is_active && preserveActive && existing.bot_id === verification.bot.id) {
        stage = 'database_storage';
        await stopBusinessBot(businessId);
        await saveTelegramIntegration({ businessId, token, bot: verification.bot });
        stage = 'bot_activation';
        return activate(businessId, { status: 'active' });
      }
      if (existing?.is_active) {
        stage = 'existing_connection_deactivation';
        await deactivate(businessId);
      }
      stage = 'database_storage';
      await saveTelegramIntegration({ businessId, token, bot: verification.bot });
      return telegramIntegrationResponse(await getTelegramIntegration(businessId));
    } catch (error) {
      if (error && typeof error === 'object') error.telegramStage = stage;
      throw error;
    }
  }

  async function testConnection(businessId) {
    const token = await getDecryptedTelegramToken(businessId);
    if (!token) return { ok: false, reason: 'No Telegram bot is connected to this business.' };
    const verification = await verifyTelegramToken(token, fetcher);
    if (!verification.ok && verification.retryable) return verification;
    if (!verification.ok) {
      await stopBusinessBot(businessId);
      await markTelegramIntegrationConnectionFailure(businessId, verification.reason);
      return verification;
    }
    const integration = await getTelegramIntegration(businessId);
    await updateTelegramIntegrationState(businessId, {
      isActive: Boolean(integration?.is_active),
      status: integration?.is_active ? 'active' : 'connected',
      error: null,
      verified: true,
    });
    return { ok: true, bot: verification.bot, status: integration?.is_active ? 'active' : 'connected' };
  }

  async function getStatus(businessId) {
    const integration = await getTelegramIntegration(businessId);
    if (!integration) return telegramIntegrationResponse(null);
    const token = await getDecryptedTelegramToken(businessId);
    const verification = await verifyTelegramToken(token, fetcher);
    if (!verification.ok && verification.retryable) {
      const state = pollHealth.get(businessId) || { status: 'reconnecting', consecutiveFailures: 0, lastSuccessAt: null };
      state.status = 'reconnecting';
      state.lastError = verification.reason;
      state.lastErrorCode = verification.failureCode;
      pollHealth.set(businessId, state);
      return pollRuntimeResponse(integration, state, verification.reason);
    }
    if (!verification.ok || verification.bot.id !== String(integration.bot_id)) {
      await stopBusinessBot(businessId);
      await markTelegramIntegrationConnectionFailure(businessId, verification.reason || 'The Telegram identity no longer matches this business.');
      return telegramIntegrationResponse(await getTelegramIntegration(businessId));
    }
    if (integration.is_active) {
      if (production) {
        try {
          const info = await telegramRequest(fetcher, token, 'getWebhookInfo');
          const expectedUrl = process.env.PUBLIC_API_URL ? `${process.env.PUBLIC_API_URL.replace(/\/$/, '')}/api/integrations/telegram/webhook/${encodeURIComponent(businessId)}` : '';
          if (!expectedUrl || info.url !== expectedUrl) throw new Error('The Telegram webhook is not active for this service.');
        } catch {
          await markTelegramIntegrationConnectionFailure(businessId, 'The Telegram webhook is not active for this service.');
          return pollRuntimeResponse(await getTelegramIntegration(businessId), { status: 'failed' }, 'The Telegram webhook is not active for this service.');
        }
        const activeIntegration = await getTelegramIntegration(businessId);
        await updateTelegramIntegrationState(businessId, { isActive: true, status: 'active', error: null, verified: true });
        return pollRuntimeResponse(await getTelegramIntegration(businessId), { status: 'operational', lastSuccessAt: Date.now() }, activeIntegration?.last_error);
      } else {
        const bot = bots.get(businessId);
        if (!bot || (typeof bot.isPolling === 'function' && !bot.isPolling())) {
        if (activationRetries.has(businessId)) {
          const retryingState = pollHealth.get(businessId) || { status: 'reconnecting', consecutiveFailures: 0, lastSuccessAt: null };
          retryingState.status = 'reconnecting';
          pollHealth.set(businessId, retryingState);
          return pollRuntimeResponse(integration, retryingState);
        }
          await markTelegramIntegrationConnectionFailure(businessId, 'Telegram message polling is not running.');
          pollHealth.set(businessId, { status: 'failed', consecutiveFailures: 0, lastSuccessAt: null, lastError: 'Telegram message polling is not running.' });
          return pollRuntimeResponse(await getTelegramIntegration(businessId), pollHealth.get(businessId));
        }
      }
      const bot = bots.get(businessId);
      const state = pollHealth.get(businessId) || { status: 'starting', consecutiveFailures: 0, lastSuccessAt: null };
      if (state.status === 'operational' && (!state.lastSuccessAt || Date.now() - state.lastSuccessAt > POLL_OPERATIONAL_STALE_MS)) {
        state.status = 'reconnecting';
        state.lastError = 'No successful Telegram polling response has arrived recently; polling will retry automatically.';
        pollHealth.set(businessId, state);
      }
      if (state.status === 'operational') {
        await updateTelegramIntegrationState(businessId, { isActive: true, status: 'active', error: null, verified: true });
      }
      return pollRuntimeResponse(await getTelegramIntegration(businessId), state);
    }
    const restoredStatus = integration.connection_status === 'inactive' ? 'inactive' : 'connected';
    await updateTelegramIntegrationState(businessId, { isActive: false, status: restoredStatus, error: null, verified: true });
    const stoppedState = pollHealth.get(businessId);
    return pollRuntimeResponse(await getTelegramIntegration(businessId), stoppedState?.status === 'failed' ? stoppedState : { status: 'verified', lastSuccessAt: null });
  }

  async function activate(businessId, business) {
    return withBusinessTransition(businessId, () => activateBusiness(businessId, business));
  }

  async function activateBusiness(businessId, business) {
    const integration = await getTelegramIntegration(businessId);
    if (!integration) throw Object.assign(new Error('Connect and verify a Telegram bot before activating it.'), { code: 'NOT_CONFIGURED' });
    if (!business || business.status !== 'active') throw Object.assign(new Error('Activate this business before activating its Telegram bot.'), { code: 'BUSINESS_INACTIVE' });
    const token = await getDecryptedTelegramToken(businessId);
    const verified = await verifyTelegramToken(token, fetcher);
    if (!verified.ok || verified.bot.id !== String(integration.bot_id)) {
      const message = verified.reason || 'The verified Telegram bot no longer matches this business.';
      if (!verified.retryable) await markTelegramIntegrationConnectionFailure(businessId, message);
      throw Object.assign(new Error(message), { code: verified.failureCode || 'TELEGRAM_VERIFY_FAILED', retryable: Boolean(verified.retryable) });
    }

    await stopBusinessBot(businessId);
    if (production) {
      const publicUrl = process.env.PUBLIC_API_URL;
      if (!publicUrl || !/^https:\/\//i.test(publicUrl)) throw Object.assign(new Error('A public HTTPS PUBLIC_API_URL is required for Telegram webhooks.'), { code: 'WEBHOOK_URL_REQUIRED' });
      const webhookUrl = `${publicUrl.replace(/\/$/, '')}/api/integrations/telegram/webhook/${encodeURIComponent(businessId)}`;
      await telegramRequest(fetcher, token, 'deleteWebhook', { drop_pending_updates: false });
      await telegramRequest(fetcher, token, 'setWebhook', { url: webhookUrl, secret_token: deriveTelegramWebhookSecret(businessId), allowed_updates: ['message', 'callback_query'] });
    } else {
      await telegramRequest(fetcher, token, 'deleteWebhook', { drop_pending_updates: false });
      const bot = botFactory(token);
      const runtime = { status: 'starting', consecutiveFailures: 0, lastSuccessAt: null, lastLogAt: 0, retryIntervalMs: POLL_BASE_INTERVAL_MS };
      pollHealth.set(businessId, runtime);
      if (typeof bot.getUpdates === 'function') {
        const getUpdates = bot.getUpdates.bind(bot);
        bot.getUpdates = (...args) => {
          const result = getUpdates(...args);
          return Promise.resolve(result).then((updates) => {
            if (bots.get(businessId) === bot) {
              const recovered = runtime.status !== 'operational';
              runtime.status = 'operational';
              runtime.lastSuccessAt = Date.now();
              runtime.lastError = null;
              runtime.lastErrorCode = null;
              runtime.consecutiveFailures = 0;
              runtime.retryIntervalMs = POLL_BASE_INTERVAL_MS;
              runtime.nextRetryAt = null;
              if (bot._polling?.options) bot._polling.options.interval = POLL_BASE_INTERVAL_MS;
              if (recovered || Date.now() - (runtime.lastPollLogAt || 0) >= POLL_ERROR_LOG_INTERVAL_MS) {
                logTelegramDiagnostic('poll_response', { stage: 'telegram_poll', businessId, code: `successful_${Array.isArray(updates) ? updates.length : 0}_updates` });
                runtime.lastPollLogAt = Date.now();
              }
            }
            return updates;
          });
        };
      }
      const originalProcessUpdate = typeof bot.processUpdate === 'function' ? bot.processUpdate.bind(bot) : () => {};
      bot.processUpdate = (update) => {
        const processing = processUpdate(businessId, update, bot);
        originalProcessUpdate(update);
        return processing;
      };
      bot.on('polling_error', (error) => {
        if (bots.get(businessId) !== bot) return;
        const details = pollingErrorDetails(error);
        bot.lastPollingError = details;
        const failure = setPollFailure(businessId, bot, error);
        failure.runtime.nextRetryAt = Date.now() + failure.runtime.retryIntervalMs;
        if (details.terminal) {
          failure.runtime.status = 'failed';
          void markTelegramIntegrationConnectionFailure(businessId, details.message).catch(() => {});
          void stopBusinessBot(businessId);
          return;
        }
        // node-telegram-bot-api schedules its next request after a polling_error.
        // Keep the bot active so temporary network/API failures can recover.
        if (failure.runtime.consecutiveFailures === 1 || failure.runtime.lastRecordedAt == null || Date.now() - failure.runtime.lastRecordedAt >= POLL_ERROR_LOG_INTERVAL_MS) {
          failure.runtime.lastRecordedAt = Date.now();
          void recordTelegramIntegrationError(businessId, details.message).catch(() => {});
        }
      });
      bots.set(businessId, bot);
      try {
        // startPolling() resolves after the first long-poll request completes;
        // do not block activation on that network round-trip. isPolling() is
        // set synchronously when the library creates its polling request.
        const startup = bot.startPolling({ restart: false });
        if (startup && typeof startup.catch === 'function') {
          void startup.catch((error) => {
            if (bots.get(businessId) !== bot) return;
            const details = pollingErrorDetails(error);
            bot.lastPollingError = details;
            setPollFailure(businessId, bot, error);
            if (details.terminal) {
              const state = pollHealth.get(businessId);
              if (state) state.status = 'failed';
              void markTelegramIntegrationConnectionFailure(businessId, details.message).catch(() => {});
              void stopBusinessBot(businessId);
            } else {
              void recordTelegramIntegrationError(businessId, details.message).catch(() => {});
            }
          });
        }
        if (typeof bot.isPolling === 'function' && !bot.isPolling()) {
          const details = bot.lastPollingError || { code: 'POLLING_NOT_STARTED', message: 'Telegram did not create a polling request.' };
          throw Object.assign(new Error(details.message), { code: details.status === 409 ? 'POLLING_CONFLICT' : details.code || 'POLLING_NOT_STARTED' });
        }
      } catch (error) {
        await stopBusinessBot(businessId);
        const details = pollingErrorDetails(error);
        if (details.terminal) {
          await markTelegramIntegrationConnectionFailure(businessId, details.message).catch(() => {});
        }
        logTelegramDiagnostic('polling_start_failed', { level: 'error', stage: details.status === 409 ? 'polling_conflict' : 'polling_start', code: details.code, name: error?.name });
        throw Object.assign(new Error(details.message), {
          code: details.status === 409 ? 'POLLING_CONFLICT' : details.status === 401 ? 'TELEGRAM_AUTH_REJECTED' : details.code || 'POLLING_START_FAILED',
        });
      }
        logTelegramDiagnostic('polling_started', { stage: 'polling', businessId, code: 'message_updates_enabled' });
    }
    await updateTelegramIntegrationState(businessId, { isActive: true, status: 'active', error: null });
    return production
      ? pollRuntimeResponse(await getTelegramIntegration(businessId), { status: 'starting' })
      : pollRuntimeResponse(await getTelegramIntegration(businessId), pollHealth.get(businessId));
  }

  async function deactivate(businessId) {
    return withBusinessTransition(businessId, () => deactivateBusiness(businessId));
  }

  async function deactivateBusiness(businessId) {
    const integration = await getTelegramIntegration(businessId);
    if (!integration) return telegramIntegrationResponse(null);
    await stopBusinessBot(businessId);
    if (production) {
      try {
        const token = await getDecryptedTelegramToken(businessId);
        await telegramRequest(fetcher, token, 'deleteWebhook', { drop_pending_updates: false });
      } catch { /* The saved state remains inactive even when Telegram cannot be reached. */ }
    }
    await updateTelegramIntegrationState(businessId, { isActive: false, status: 'inactive', error: null });
    pollHealth.set(businessId, { status: 'verified', consecutiveFailures: 0, lastSuccessAt: null });
    return telegramIntegrationResponse(await getTelegramIntegration(businessId));
  }

  async function disconnect(businessId) {
    return withBusinessTransition(businessId, async () => {
      await deactivateBusiness(businessId);
      await disconnectTelegramIntegration(businessId);
      pollHealth.delete(businessId);
      return telegramIntegrationResponse(null);
    });
  }

  async function restoreActiveConnections(getBusiness) {
    const integrations = await listTelegramIntegrations();
    const active = integrations.filter((integration) => integration.is_active);
    logTelegramDiagnostic('restore_started', { stage: 'startup', code: `active_connections_${active.length}` });
    let restored = 0;
    let failed = 0;
    for (const integration of integrations) {
      if (!integration.is_active) continue;
      const business = await getBusiness(integration.business_id);
      if (!business || business.status !== 'active') {
        await deactivate(integration.business_id);
        continue;
      }
      try {
        await activate(integration.business_id, business);
        restored += 1;
      } catch (error) {
        failed += 1;
        const status = Number(error?.telegramStatus || error?.response?.statusCode || error?.errorCode);
        const reason = status === 409
          ? 'Telegram polling conflict (HTTP 409): another update consumer is using this bot.'
          : status === 401
            ? 'Telegram rejected the bot token during startup restoration.'
            : 'Telegram bot could not be restored during backend startup.';
        logTelegramDiagnostic('restore_failed', { level: 'error', stage: 'startup', code: safeTelegramErrorCode(error), name: error?.name });
        if (isRetryableTelegramOperation(error)) {
          await recordTelegramIntegrationError(integration.business_id, 'Telegram connection is temporarily unavailable; startup will retry automatically.').catch(() => {});
          scheduleActivationRetry(integration.business_id, business);
        } else {
          pollHealth.set(integration.business_id, { status: 'failed', consecutiveFailures: 0, lastSuccessAt: null, lastError: reason });
          await markTelegramIntegrationConnectionFailure(integration.business_id, reason).catch(() => {});
        }
      }
    }
    logTelegramDiagnostic('restore_complete', { stage: 'startup', code: `restored_${restored}_failed_${failed}` });
  }

  return {
    connect, testConnection, getStatus, activate, deactivate, disconnect, sendMessage, processUpdate,
    stopBusinessBot, restoreActiveConnections,
    async verifyToken(token) { return verifyTelegramToken(token, fetcher); },
  };
}
