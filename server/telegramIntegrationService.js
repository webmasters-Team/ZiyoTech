import crypto from 'node:crypto';
import { getDb, isUniqueConstraintError } from './db.js';

const db = getDb();
const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';
const TOKEN_PATTERN = /^\d{5,}:[A-Za-z0-9_-]{20,}$/;

function encryptionKey() {
  const configured = process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY || '';
  let key;
  if (/^[a-f0-9]{64}$/i.test(configured)) key = Buffer.from(configured, 'hex');
  else {
    try { key = Buffer.from(configured, 'base64'); } catch { key = Buffer.alloc(0); }
  }
  if (key.length !== 32) throw new Error('Telegram token encryption is not configured. Set TELEGRAM_TOKEN_ENCRYPTION_KEY to a 32-byte base64 or 64-character hex key.');
  return key;
}

export function assertTelegramTokenEncryptionConfigured() {
  encryptionKey();
}

export function encryptTelegramToken(token, key = encryptionKey()) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return { ciphertext: ciphertext.toString('base64'), iv: iv.toString('base64'), authTag: cipher.getAuthTag().toString('base64') };
}

export function decryptTelegramToken(record, key = encryptionKey()) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(record.token_iv, 'base64'));
  decipher.setAuthTag(Buffer.from(record.token_auth_tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(record.token_ciphertext, 'base64')), decipher.final()]).toString('utf8');
}

export async function verifyTelegramToken(token, fetcher = globalThis.fetch) {
  if (typeof token !== 'string' || token.length > 128 || !TOKEN_PATTERN.test(token)) {
    return { ok: false, reason: 'The token format is invalid. Copy the complete token from BotFather.' };
  }
  try {
    const response = await fetcher(`${TELEGRAM_API_BASE}${token}/getMe`, { signal: AbortSignal.timeout(10000) });
    const payload = await response.json();
    if (!response.ok || payload?.ok !== true || !payload.result?.id || !payload.result?.username) {
      const status = Number(payload?.error_code) || response.status;
      if (status === 401 || status === 404) return { ok: false, failureCode: status, retryable: false, reason: 'Telegram rejected this bot token. Recheck the token with BotFather.' };
      if (status === 429) return { ok: false, failureCode: status, retryable: true, reason: 'Telegram rate limited verification. Wait briefly and try again.' };
      if (status >= 500) return { ok: false, failureCode: status, retryable: true, reason: 'Telegram Bot API is temporarily unavailable. Try again shortly.' };
      return { ok: false, failureCode: status, retryable: false, reason: 'Telegram did not accept the verification request. Check the token and try again.' };
    }
    return { ok: true, bot: { id: String(payload.result.id), name: String(payload.result.first_name || payload.result.username).slice(0, 128), username: String(payload.result.username).replace(/^@/, '').slice(0, 64) } };
  } catch (error) {
    const causeCode = String(error?.cause?.code || error?.code || '');
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || causeCode === 'ETIMEDOUT') {
      return { ok: false, failureCode: causeCode || 'ETIMEDOUT', retryable: true, reason: 'Telegram verification timed out. Check the connection and try again.' };
    }
    if (['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'].includes(causeCode)) {
      return { ok: false, failureCode: causeCode, retryable: true, reason: 'A network or TLS connection to Telegram failed. Check DNS, firewall, proxy, and certificate settings.' };
    }
    return { ok: false, failureCode: 'unclassified', retryable: true, reason: 'The Telegram Bot API could not be reached. Check outbound HTTPS connectivity and try again.' };
  }
}

const PUBLIC_COLUMNS = `business_id, bot_id, bot_name, bot_username, connection_status, is_active,
  last_verified_at, last_received_at, last_sent_at, last_error, created_at, updated_at`;

export async function getTelegramIntegration(businessId) {
  const row = await db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM telegram_integrations WHERE business_id = ?`).get(businessId);
  return row || null;
}

export async function listTelegramIntegrations() {
  return db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM telegram_integrations ORDER BY created_at ASC`).all();
}

export async function getTelegramIntegrationByBotId(botId) {
  return (await db.prepare('SELECT business_id FROM telegram_integrations WHERE bot_id = ?').get(String(botId))) || null;
}

async function getStoredIntegration(businessId) {
  return (await db.prepare('SELECT * FROM telegram_integrations WHERE business_id = ?').get(businessId)) || null;
}

export async function saveTelegramIntegration({ businessId, token, bot }) {
  const encrypted = encryptTelegramToken(token);
  try {
    await db.transaction(async () => {
      await db.prepare(`INSERT INTO telegram_integrations
        (business_id, bot_id, bot_name, bot_username, token_ciphertext, token_iv, token_auth_tag,
         connection_status, is_active, last_verified_at, last_error)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'connected', ?, CURRENT_TIMESTAMP, NULL)
        ON CONFLICT (business_id) DO UPDATE SET bot_id = excluded.bot_id, bot_name = excluded.bot_name,
          bot_username = excluded.bot_username, token_ciphertext = excluded.token_ciphertext,
          token_iv = excluded.token_iv, token_auth_tag = excluded.token_auth_tag,
          connection_status = 'connected', is_active = excluded.is_active, last_verified_at = CURRENT_TIMESTAMP,
          last_error = NULL, updated_at = CURRENT_TIMESTAMP`)
        .run(businessId, bot.id, bot.name, bot.username, encrypted.ciphertext, encrypted.iv, encrypted.authTag, false);
    })();
  } catch (error) {
    if (isUniqueConstraintError(error)) throw Object.assign(new Error('This Telegram bot is already connected to another business.'), { code: 'BOT_ALREADY_ASSIGNED' });
    throw error;
  }
  return getTelegramIntegration(businessId);
}

export async function getDecryptedTelegramToken(businessId) {
  const row = await getStoredIntegration(businessId);
  return row ? decryptTelegramToken(row) : null;
}

export async function updateTelegramIntegrationState(businessId, { isActive, status, error = null, verified = false }) {
  await db.prepare(`UPDATE telegram_integrations SET is_active = ?, connection_status = ?, last_error = ?,
    last_verified_at = CASE WHEN ? THEN CURRENT_TIMESTAMP ELSE last_verified_at END,
    updated_at = CURRENT_TIMESTAMP WHERE business_id = ?`)
    .run(Boolean(isActive), status, error, Boolean(verified), businessId);
  return getTelegramIntegration(businessId);
}

export async function markTelegramIntegrationEvent(businessId, event) {
  const column = event === 'received' ? 'last_received_at' : 'last_sent_at';
  if (!['last_received_at', 'last_sent_at'].includes(column)) throw new Error('Unsupported Telegram event.');
  await db.prepare(`UPDATE telegram_integrations SET ${column} = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE business_id = ?`).run(businessId);
}

export async function disconnectTelegramIntegration(businessId) {
  await db.prepare('DELETE FROM telegram_integrations WHERE business_id = ?').run(businessId);
}

export async function claimTelegramUpdate(businessId, updateId) {
  const result = await db.prepare(`INSERT INTO telegram_update_receipts (business_id, update_id, received_at)
    VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT (business_id, update_id) DO NOTHING`).run(businessId, String(updateId));
  return result.changes === 1;
}

export function telegramIntegrationResponse(integration) {
  if (!integration) return {
    configured: false, status: 'not_configured', botName: null, botUsername: null, botId: null,
    isActive: false, lastVerifiedAt: null, lastReceivedAt: null, lastSentAt: null, reason: 'No Telegram bot is connected to this business.',
  };
  return {
    configured: true,
    status: integration.connection_status || (integration.is_active ? 'active' : 'inactive'),
    botName: integration.bot_name,
    botUsername: integration.bot_username,
    botId: integration.bot_id,
    isActive: Boolean(integration.is_active),
    lastVerifiedAt: integration.last_verified_at,
    lastReceivedAt: integration.last_received_at,
    lastSentAt: integration.last_sent_at,
    reason: integration.last_error || null,
  };
}

export function deriveTelegramWebhookSecret(businessId, key = encryptionKey()) {
  return crypto.createHmac('sha256', key).update(`ziyotech:telegram:webhook:${businessId}`).digest('base64url');
}

export function matchesTelegramWebhookSecret(businessId, provided) {
  if (typeof provided !== 'string' || provided.length > 256) return false;
  const expected = Buffer.from(deriveTelegramWebhookSecret(businessId));
  const candidate = Buffer.from(provided);
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate);
}

export async function markTelegramIntegrationConnectionFailure(businessId, message) {
  const safe = String(message || 'Telegram connection failed.').slice(0, 300);
  await updateTelegramIntegrationState(businessId, { isActive: false, status: 'connection_failed', error: safe });
}

export async function recordTelegramIntegrationError(businessId, message) {
  const safe = String(message || 'Telegram message processing failed.').slice(0, 300);
  await db.prepare('UPDATE telegram_integrations SET last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE business_id = ?').run(safe, businessId);
}

