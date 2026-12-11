import crypto from 'node:crypto';
import { getDb, getDatabaseDialect } from './db.js';
import { parseBusinessProfile, validateBusinessProfile } from './businessProfile.js';

const db = getDb();

async function businessBotEnabledValue(value) {
  const enabled = typeof value === 'boolean' ? value : Number(value) === 1;
  let booleanColumn = false;
  if (getDatabaseDialect() === 'sqlite') {
    const columns = await db.prepare('PRAGMA table_info(businesses)').all();
    booleanColumn = /bool/i.test(columns.find((column) => column.name === 'bot_enabled')?.type || '');
  } else {
    const column = await db.prepare(`SELECT data_type FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'businesses' AND column_name = 'bot_enabled'`).get();
    booleanColumn = column?.data_type === 'boolean';
    if (!column) throw Object.assign(new Error('Business bot_enabled column is missing.'), { code: '42703' });
  }
  return booleanColumn ? enabled : enabled ? 1 : 0;
}

export async function getBusinessProfile(businessId) {
  return (await db.prepare('SELECT * FROM businesses WHERE id = ?').get(businessId)) || null;
}

export async function listBusinesses() {
  const profileAvailable = await supportsExtendedBusinessProfile();
  const profileColumn = profileAvailable ? ', s.business_profile_json' : '';
  const profileJoin = profileAvailable ? 'LEFT JOIN ai_settings s ON s.business_id = b.id' : '';
  const businesses = await db.prepare(`SELECT b.*${profileColumn},
    (SELECT COUNT(*) FROM products p WHERE p.business_id = b.id) AS products_count,
    (SELECT COUNT(*) FROM conversations c WHERE c.business_id = b.id) AS conversations_count,
    (SELECT COUNT(*) FROM leads l WHERE l.business_id = b.id) AS leads_count,
    (SELECT COUNT(*) FROM leads l WHERE l.business_id = b.id AND l.status IN ('new', 'contacted', 'qualified')) AS orders_requests_count
    FROM businesses b ${profileJoin} ORDER BY b.created_at DESC, b.name ASC`).all();
  return businesses.map((business) => {
    const profile = profileAvailable ? parseBusinessProfile(business.business_profile_json) : null;
    const { business_profile_json: _profileJson, ...record } = business;
    return { ...record, logo_url: profile?.logoUrl || null };
  });
}

export async function registerBusiness({ name, category, language, botEnabled, status = 'active', settings = {} }) {
  const id = crypto.randomUUID();
  const profileAvailable = settings.businessProfile === undefined ? false : await supportsExtendedBusinessProfile();
  if (settings.businessProfile !== undefined && !profileAvailable) {
    throw Object.assign(new Error('Business profile fields require migration 013_business_ai_profile.'), { code: 'BUSINESS_PROFILE_MIGRATION_REQUIRED' });
  }
  const businessProfile = profileAvailable ? JSON.stringify(validateBusinessProfile(settings.businessProfile)) : null;
  const storedBotEnabled = await businessBotEnabledValue(Boolean(botEnabled) && status === 'active');
  await db.transaction(async () => {
    await db.prepare(`INSERT INTO businesses (id, name, type, status, language, bot_enabled)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(id, name, category || 'general', status, language || 'uz', storedBotEnabled);
    const profileColumn = profileAvailable ? ', business_profile_json' : '';
    const profilePlaceholder = profileAvailable ? ', ?' : '';
    const values = [crypto.randomUUID(), id, settings.assistantName || 'ZiyoTech Sales Agent', settings.welcomeMessage || '',
        settings.companyDescription || '', settings.businessHours || '', settings.supportedLanguages || language || 'uz',
        settings.salesInstructions || '', settings.faq || '', settings.humanHandoff || ''];
    if (profileAvailable) values.push(businessProfile);
    await db.prepare(`INSERT INTO ai_settings (id, business_id, assistant_name, welcome_message, company_description, business_hours,
      supported_languages, sales_instructions, faq, human_handoff${profileColumn}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?${profilePlaceholder})`)
      .run(...values);
  })();
  return getBusinessProfile(id);
}

export async function updateBusinessProfile(businessId, updates, settings = {}) {
  const existing = await getBusinessProfile(businessId);
  if (!existing) return null;
  const nextBotEnabled = updates.botEnabled === undefined ? existing.bot_enabled : updates.botEnabled;
  const storedBotEnabled = await businessBotEnabledValue(nextBotEnabled);
  await db.transaction(async () => {
    await db.prepare(`UPDATE businesses SET name = ?, type = ?, status = ?, language = ?, bot_enabled = ? WHERE id = ?`)
      .run(updates.name ?? existing.name, updates.category ?? existing.type, updates.status ?? existing.status,
        updates.language ?? existing.language, storedBotEnabled, businessId);
    if (Object.keys(settings).length > 0) {
      const currentSettings = await getAiSettingsByBusiness(businessId) || {};
      await upsertAiSettings(businessId, {
        assistantName: settings.assistantName ?? currentSettings.assistant_name,
        welcomeMessage: settings.welcomeMessage ?? currentSettings.welcome_message,
        companyDescription: settings.companyDescription ?? currentSettings.company_description,
        businessHours: settings.businessHours ?? currentSettings.business_hours,
        supportedLanguages: settings.supportedLanguages ?? currentSettings.supported_languages,
        salesInstructions: settings.salesInstructions ?? currentSettings.sales_instructions,
        faq: settings.faq ?? currentSettings.faq,
        humanHandoff: settings.humanHandoff ?? currentSettings.human_handoff,
        ...(settings.businessProfile === undefined ? {} : { businessProfile: settings.businessProfile }),
      });
    }
  })();
  return getBusinessProfile(businessId);
}

export async function deleteBusiness(businessId) {
  return db.transaction(async () => {
    if (!await getBusinessProfile(businessId)) return false;
    // The original tenant tables have restrictive foreign keys. Remove all
    // business-owned records, deepest references first, atomically.
    await db.prepare('DELETE FROM conversation_messages WHERE business_id = ?').run(businessId);
    await db.prepare('DELETE FROM leads WHERE business_id = ?').run(businessId);
    await db.prepare('DELETE FROM products WHERE business_id = ?').run(businessId);
    await db.prepare('DELETE FROM conversations WHERE business_id = ?').run(businessId);
    await db.prepare('DELETE FROM ai_settings WHERE business_id = ?').run(businessId);
    // Migration 012 cascades these records, but explicit deletes also work
    // with databases created before the cascade constraint was installed.
    await db.prepare('DELETE FROM telegram_update_receipts WHERE business_id = ?').run(businessId);
    await db.prepare('DELETE FROM telegram_integrations WHERE business_id = ?').run(businessId);
    const result = await db.prepare('DELETE FROM businesses WHERE id = ?').run(businessId);
    if (result.changes !== 1) throw new Error('Business deletion did not remove exactly one record.');
    return true;
  })();
}

export async function listProducts(businessId) {
  return db.prepare('SELECT * FROM products WHERE business_id = ? ORDER BY price ASC').all(businessId);
}

export async function getProduct(productId) {
  return (await db.prepare('SELECT * FROM products WHERE id = ?').get(productId)) || null;
}

export async function createProduct(product) {
  if (typeof product.businessId !== 'string' || !product.businessId.trim()) throw new Error('A business ID is required to create a product.');
  const id = product.id || crypto.randomUUID();
  const price = Number(product.price || 0);
  const stock = Number(product.stock || 0);
  if (!Number.isSafeInteger(price) || price < 0) throw new Error('Product price must be a non-negative whole number.');
  if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('Product stock must be a non-negative whole number.');
  const hasEnhancements = await supportsProductEnhancements();
  if (!hasEnhancements && (product.discountedPrice !== undefined || product.specifications !== undefined)) {
    throw Object.assign(new Error('Discount and dedicated product specifications require migration 014_product_catalog_metadata.'), { code: 'PRODUCT_METADATA_MIGRATION_REQUIRED' });
  }
  const enhancement = hasEnhancements ? validateProductEnhancements({ price, discountedPrice: product.discountedPrice, specifications: product.specifications }) : null;
  const record = {
    id,
    businessId: product.businessId,
    name: product.name,
    category: product.category || 'general',
    price,
    currency: product.currency || 'UZS',
    stock,
    description: product.description || '',
  };
  if (hasEnhancements) {
    await db.prepare(`INSERT INTO products (id, business_id, name, category, price, currency, stock, description, discounted_price, specifications)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(record.id, record.businessId, record.name, record.category, record.price, record.currency, record.stock, record.description,
        enhancement.discountedPrice, enhancement.specifications);
  } else {
    await db.prepare(`INSERT INTO products (id, business_id, name, category, price, currency, stock, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(record.id, record.businessId, record.name, record.category, record.price, record.currency, record.stock, record.description);
  }
  return getProduct(record.id);
}

export async function updateProduct(productId, updates) {
  const existing = await getProduct(productId);
  if (!existing) return null;
  const hasEnhancements = await supportsProductEnhancements();
  if (!hasEnhancements && (updates.discountedPrice !== undefined || updates.discounted_price !== undefined || updates.specifications !== undefined)) {
    throw Object.assign(new Error('Discount and dedicated product specifications require migration 014_product_catalog_metadata.'), { code: 'PRODUCT_METADATA_MIGRATION_REQUIRED' });
  }
  const next = {
    ...existing,
    ...updates,
    price: Number(updates.price ?? existing.price),
    stock: Number(updates.stock ?? existing.stock),
  };
  if (!Number.isSafeInteger(next.price) || next.price < 0) throw new Error('Product price must be a non-negative whole number.');
  if (!Number.isSafeInteger(next.stock) || next.stock < 0) throw new Error('Product stock must be a non-negative whole number.');
  if (hasEnhancements) {
    const discountedPrice = Object.hasOwn(updates, 'discountedPrice') ? updates.discountedPrice
      : Object.hasOwn(updates, 'discounted_price') ? updates.discounted_price : existing.discounted_price ?? null;
    const enhancement = validateProductEnhancements({
      price: next.price,
      discountedPrice,
      specifications: updates.specifications ?? existing.specifications ?? '',
    });
    await db.prepare(`UPDATE products SET name = ?, category = ?, price = ?, currency = ?, stock = ?, description = ?,
      discounted_price = ?, specifications = ? WHERE id = ?`)
      .run(next.name, next.category, next.price, next.currency, next.stock, next.description, enhancement.discountedPrice, enhancement.specifications, productId);
  } else {
    await db.prepare(`UPDATE products SET name = ?, category = ?, price = ?, currency = ?, stock = ?, description = ? WHERE id = ?`)
      .run(next.name, next.category, next.price, next.currency, next.stock, next.description, productId);
  }
  return getProduct(productId);
}

export async function deleteProduct(productId) {
  const result = await db.prepare('DELETE FROM products WHERE id = ?').run(productId);
  return result.changes > 0;
}

export async function listLeads(businessId) {
  return db.prepare('SELECT * FROM leads WHERE business_id = ? ORDER BY created_at DESC').all(businessId);
}

export async function addLead(lead) {
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO leads (id, business_id, customer_name, phone, channel, source, status, note, interested_product, conversation_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, lead.businessId, lead.customerName || null, lead.phone || null, lead.channel || 'telegram', lead.source || 'telegram',
      lead.status || 'new', lead.note || null, lead.interestedProduct || null, lead.conversationId || null);
  return { id, ...lead, createdAt: new Date().toISOString() };
}

export async function updateLeadStatus(leadId, businessId, status) {
  const result = await db.prepare('UPDATE leads SET status = ? WHERE id = ? AND business_id = ?').run(status, leadId, businessId);
  return result.changes > 0;
}

export async function listConversations(businessId) {
  return db.prepare(`SELECT c.*,
    COALESCE((SELECT MAX(m.created_at) FROM conversation_messages m
      WHERE m.conversation_id = c.id AND m.business_id = c.business_id), c.created_at) AS last_activity
    FROM conversations c WHERE c.business_id = ? ORDER BY last_activity DESC`).all(businessId);
}

export async function getConversation(conversationId, businessId) {
  return (await db.prepare('SELECT * FROM conversations WHERE id = ? AND business_id = ?').get(conversationId, businessId)) || null;
}

export async function getConversationByChatId(chatId, businessId) {
  return (await db.prepare('SELECT * FROM conversations WHERE chat_id = ? AND business_id = ?').get(String(chatId), businessId)) || null;
}

export async function recordIncomingConversationMessage({ businessId, chatId, customerName, channel = 'telegram', text }) {
  const normalizedChatId = String(chatId);
  const existing = await getConversationByChatId(normalizedChatId, businessId);
  let conversation = existing;
  await db.transaction(async () => {
    if (!conversation) {
      const id = crypto.randomUUID();
      await db.prepare(`INSERT INTO conversations
        (id, business_id, customer_name, customer_identifier, channel, chat_id, last_message, status, ai_enabled)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 1)`)
        .run(id, businessId, customerName || 'Customer', normalizedChatId, channel, normalizedChatId, text);
      conversation = await getConversation(id, businessId);
    } else {
      // A new customer message resumes AI after lead follow-up. Human takeover
      // remains the explicit state that suppresses automated replies.
      const status = conversation.status === 'human_takeover' ? 'human_takeover' : 'active';
      const aiEnabled = status === 'active' ? 1 : 0;
      await db.prepare(`UPDATE conversations SET customer_name = COALESCE(?, customer_name), last_message = ?,
        status = ?, ai_enabled = ? WHERE id = ? AND business_id = ?`)
        .run(customerName || null, text, status, aiEnabled, conversation.id, businessId);
      conversation = await getConversation(conversation.id, businessId);
    }
    await addConversationMessage({ businessId, conversationId: conversation.id, role: 'customer', text });
  })();
  return { conversation, aiEnabled: Number(conversation?.ai_enabled) === 1 };
}

export async function addConversation(conversation) {
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO conversations (id, business_id, customer_name, channel, chat_id, last_message, status, customer_identifier, assigned_to, ai_enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, conversation.businessId, conversation.customerName || null, conversation.channel || 'telegram', conversation.chatId || null,
      conversation.lastMessage || null, conversation.status || 'active', conversation.customerIdentifier || null,
      conversation.assignedTo || null, conversation.aiEnabled ? 1 : 0);
  return { id, ...conversation, createdAt: new Date().toISOString() };
}

export async function updateConversationStatus(conversationId, businessId, status) {
  const allowedStatuses = new Set(['active', 'human_takeover', 'needs_follow_up', 'resolved']);
  if (!allowedStatuses.has(status)) return false;
  const aiEnabled = status === 'active' ? 1 : 0;
  const result = await db.prepare('UPDATE conversations SET status = ?, ai_enabled = ? WHERE id = ? AND business_id = ?')
    .run(status, aiEnabled, conversationId, businessId);
  return result.changes > 0;
}

export async function listConversationMessages(businessId, conversationId) {
  return db.prepare('SELECT * FROM conversation_messages WHERE business_id = ? AND conversation_id = ? ORDER BY created_at ASC').all(businessId, conversationId);
}

export async function listRecentConversationMessages(businessId, conversationId, limit = 8) {
  const safeLimit = Math.max(1, Math.min(20, Math.trunc(Number(limit) || 8)));
  return db.prepare(`SELECT * FROM (
    SELECT * FROM conversation_messages
    WHERE business_id = ? AND conversation_id = ? AND role IN ('customer', 'ai', 'human')
    ORDER BY created_at DESC LIMIT ?
  ) recent ORDER BY created_at ASC`).all(businessId, conversationId, safeLimit);
}

export async function addConversationMessage({ businessId, conversationId, role, text }) {
  if (!new Set(['customer', 'ai', 'human', 'internal_note', 'user']).has(role)) throw new Error('Unsupported conversation message role.');
  if (!await getConversation(conversationId, businessId)) throw new Error('Conversation not found.');
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await db.transaction(async () => {
    await db.prepare(`INSERT INTO conversation_messages (id, conversation_id, business_id, role, text, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(id, conversationId, businessId, role, text, createdAt);
    if (role !== 'internal_note') {
      await db.prepare('UPDATE conversations SET last_message = ? WHERE id = ? AND business_id = ?').run(text, conversationId, businessId);
    }
  })();
  return { id, conversationId, businessId, role, text, createdAt };
}

export async function getAiSettingsByBusiness(businessId) {
  return (await db.prepare('SELECT * FROM ai_settings WHERE business_id = ?').get(businessId)) || null;
}

export async function supportsProductEnhancements() {
  if (getDatabaseDialect() === 'sqlite') {
    const columns = new Set((await db.prepare('PRAGMA table_info(products)').all()).map((column) => column.name));
    return columns.has('discounted_price') && columns.has('specifications');
  }
  const columns = await db.prepare(`SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'products'
      AND column_name IN ('discounted_price', 'specifications')`).all();
  return new Set(columns.map((column) => column.column_name)).size === 2;
}

function validateProductEnhancements({ price, discountedPrice, specifications }) {
  const discount = discountedPrice === undefined || discountedPrice === null || discountedPrice === ''
    ? null : Number(discountedPrice);
  if (discount !== null && (!Number.isFinite(discount) || discount < 0 || discount > Number(price))) {
    throw new Error('Discounted price must be a non-negative amount no greater than the regular price.');
  }
  if (specifications !== undefined && (typeof specifications !== 'string' || specifications.length > 4000)) {
    throw new Error('Product specifications must be text of 4000 characters or fewer.');
  }
  return { discountedPrice: discount, specifications: String(specifications ?? '') };
}

export async function supportsExtendedBusinessProfile() {
  if (getDatabaseDialect() === 'sqlite') {
    const columns = await db.prepare('PRAGMA table_info(ai_settings)').all();
    return columns.some((column) => column.name === 'business_profile_json');
  }
  const column = await db.prepare(`SELECT 1 AS available FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'ai_settings' AND column_name = 'business_profile_json'`).get();
  return Boolean(column);
}

export async function upsertAiSettings(businessId, settings) {
  const existing = await getAiSettingsByBusiness(businessId);
  const hasExtendedProfile = await supportsExtendedBusinessProfile();
  if (settings.businessProfile !== undefined && !hasExtendedProfile) {
    throw Object.assign(new Error('Business contact, schedule, and policy fields require migration 013_business_ai_profile.'), { code: 'BUSINESS_PROFILE_MIGRATION_REQUIRED' });
  }
  const businessProfile = settings.businessProfile === undefined
    ? parseBusinessProfile(existing?.business_profile_json)
    : validateBusinessProfile(settings.businessProfile);
  const payload = {
    assistantName: settings.assistantName ?? existing?.assistant_name ?? 'ZiyoTech Sales Agent',
    welcomeMessage: settings.welcomeMessage ?? existing?.welcome_message ?? 'Salom! Sizga qanday yordam bera olaman?',
    companyDescription: settings.companyDescription ?? existing?.company_description ?? '',
    businessHours: settings.businessHours ?? existing?.business_hours ?? '',
    supportedLanguages: settings.supportedLanguages ?? existing?.supported_languages ?? 'uz,ru,en',
    salesInstructions: settings.salesInstructions ?? existing?.sales_instructions ?? 'Be helpful and friendly.',
    faq: settings.faq ?? existing?.faq ?? '',
    humanHandoff: settings.humanHandoff ?? existing?.human_handoff ?? 'Escalate complex or upset customer cases.',
    businessProfile: JSON.stringify(businessProfile),
  };
  if (existing) {
    const profileUpdate = hasExtendedProfile ? ', business_profile_json = ?' : '';
    const values = [payload.assistantName, payload.welcomeMessage, payload.companyDescription, payload.businessHours, payload.supportedLanguages,
      payload.salesInstructions, payload.faq, payload.humanHandoff];
    if (hasExtendedProfile) values.push(payload.businessProfile);
    values.push(businessId);
    await db.prepare(`UPDATE ai_settings SET assistant_name = ?, welcome_message = ?, company_description = ?, business_hours = ?,
      supported_languages = ?, sales_instructions = ?, faq = ?, human_handoff = ?${profileUpdate}, updated_at = CURRENT_TIMESTAMP WHERE business_id = ?`)
      .run(...values);
    return getAiSettingsByBusiness(businessId);
  }
  const id = crypto.randomUUID();
  const profileColumn = hasExtendedProfile ? ', business_profile_json' : '';
  const profilePlaceholder = hasExtendedProfile ? ', ?' : '';
  const values = [id, businessId, payload.assistantName, payload.welcomeMessage, payload.companyDescription, payload.businessHours,
    payload.supportedLanguages, payload.salesInstructions, payload.faq, payload.humanHandoff];
  if (hasExtendedProfile) values.push(payload.businessProfile);
  await db.prepare(`INSERT INTO ai_settings (id, business_id, assistant_name, welcome_message, company_description, business_hours,
    supported_languages, sales_instructions, faq, human_handoff${profileColumn}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?${profilePlaceholder})`)
    .run(...values);
  return getAiSettingsByBusiness(businessId);
}
