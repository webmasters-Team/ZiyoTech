import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import Database from 'better-sqlite3';

process.env.NODE_ENV = 'test';

async function unusedPort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

const cookieHeader = (response) => (response.headers.getSetCookie?.() || []).map((value) => value.split(';', 1)[0]).join('; ');

async function startServer(serverPath, sqlitePath, cwd, port) {
  const env = { ...process.env, NODE_ENV: 'test', SQLITE_PATH: sqlitePath, PORT: String(port), HOST: '127.0.0.1', AUTH_ALLOWED_ORIGINS: 'https://www.ziyotech.net', ZIYOTECH_SKIP_ANALYTICS_MAINTENANCE: '1' };
  delete env.DATABASE_URL;
  delete env.TELEGRAM_BOT_TOKEN;
  const child = spawn(process.execPath, [serverPath], { cwd, env, stdio: 'ignore', windowsHide: true });
  const baseUrl = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw new Error('Isolated Inbox API server exited before becoming ready.');
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(250) });
      if (response.ok) { ready = true; break; }
    } catch { /* Retry isolated startup. */ }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(ready, true);
  return { child, baseUrl };
}

test('authenticated Inbox API lists AI businesses and reports Telegram configuration without cross-domain conversion', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-inbox-api-'));
  const sqlitePath = path.join(directory, 'isolated.db');
  const serverPath = path.resolve('server/index.js');
  const previousDatabaseUrl = process.env.DATABASE_URL;
  let child;
  try {
    delete process.env.DATABASE_URL;
    const dbModule = await import('../db.js');
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath, seedDemoData: false });
    const db = dbModule.getDb();
    await db.prepare(`INSERT INTO user_accounts (id, email, full_name, auth_provider, email_verified, role) VALUES (?, ?, ?, ?, ?, ?)`)
      .run('inbox-test-admin', 'inbox-admin@example.test', 'Inbox Test Admin', 'password', 1, 'admin');
    const auth = await import('../adminAuthService.js');
    const credentials = await auth.hashAdminPassword('isolated-inbox-test-password');
    await auth.saveAdminCredential({ accountId: 'inbox-test-admin', username: 'InboxTestAdmin', ...credentials });
    await db.prepare(`INSERT INTO user_accounts (id, email, full_name, auth_provider, email_verified, role) VALUES (?, ?, ?, ?, ?, ?)`)
      .run('csrf-test-user', 'csrf-user@example.test', 'CSRF Test User', 'password', 1, 'user');
    const accountService = await import('../userAccountService.js');
    const regularSession = await accountService.createUserSession('csrf-test-user', Math.floor(Date.now() / 1000));
    await dbModule.closeDatabase();

    const port = await unusedPort();
    const started = await startServer(serverPath, sqlitePath, directory, port);
    child = started.child;
    const { baseUrl } = started;

    assert.equal((await fetch(`${baseUrl}/api/businesses`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/catalog?businessId=demo-business`)).status, 401, 'catalog queries require an authenticated administrator');
    assert.equal((await fetch(`${baseUrl}/api/demo?businessId=demo-business`)).status, 401, 'business demo data is not public');
    assert.equal((await fetch(`${baseUrl}/api/leads?businessId=demo-business`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/conversations?businessId=demo-business`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/businesses/onboard`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Unauthorized' }) })).status, 401,
      'legacy onboarding cannot create a company without administrator authentication');
    assert.equal((await fetch(`${baseUrl}/api/integrations/telegram/status`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/status`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/connect`, { method: 'POST' })).status, 401);
    const login = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'InboxTestAdmin', password: 'isolated-inbox-test-password' }),
    });
    assert.equal(login.status, 200);
    const cookies = cookieHeader(login);
    const headers = { Cookie: cookies };

    const adminSessionResponse = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { ...headers, Origin: 'https://www.ziyotech.net' },
    });
    assert.equal(adminSessionResponse.status, 200);
    assert.equal(adminSessionResponse.headers.get('access-control-allow-origin'), 'https://www.ziyotech.net');
    assert.equal(adminSessionResponse.headers.get('access-control-allow-credentials'), 'true');
    assert.match(adminSessionResponse.headers.get('cache-control') || '', /private.*no-store/);
    const adminSession = await adminSessionResponse.json();
    const loginPayload = await login.clone().json();
    assert.equal(typeof adminSession.csrfToken, 'string');
    assert.equal(adminSession.csrfToken, loginPayload.csrfToken);

    const preflight = await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/connect`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://www.ziyotech.net',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-csrf-token',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://www.ziyotech.net');
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
    assert.match(preflight.headers.get('access-control-allow-headers') || '', /x-csrf-token/i);

    const missingCsrf = await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/connect`, {
      method: 'POST', headers: { ...headers, Origin: 'https://www.ziyotech.net', 'Content-Type': 'application/json' }, body: JSON.stringify({}),
    });
    assert.equal(missingCsrf.status, 403);
    const incorrectCsrf = await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/connect`, {
      method: 'POST', headers: { ...headers, Origin: 'https://www.ziyotech.net', 'Content-Type': 'application/json', 'X-CSRF-Token': '0'.repeat(64) }, body: JSON.stringify({}),
    });
    assert.equal(incorrectCsrf.status, 403);
    const validCsrf = await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/connect`, {
      method: 'POST', headers: { ...headers, Origin: 'https://www.ziyotech.net', 'Content-Type': 'application/json', 'X-CSRF-Token': adminSession.csrfToken }, body: JSON.stringify({}),
    });
    assert.equal(validCsrf.status, 400, 'a valid admin CSRF token passes the security middleware and reaches request validation');

    const regularCookies = `ziyotech_session=${regularSession.token}; ziyo_csrf=${regularSession.csrfToken}`;
    const regularMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: regularCookies, Origin: 'https://www.ziyotech.net' },
    });
    assert.equal(regularMe.status, 200);
    assert.match(regularMe.headers.get('cache-control') || '', /private.*no-store/);
    const regularMePayload = await regularMe.json();
    assert.equal(regularMePayload.csrfToken, regularSession.csrfToken);
    assert.notEqual(regularMePayload.csrfToken, adminSession.csrfToken, 'regular and admin CSRF tokens stay session-specific');
    assert.equal((await fetch(`${baseUrl}/api/admin/session`, { headers: { Cookie: regularCookies } })).status, 403,
      'a regular account cannot use the admin session endpoint');
    assert.equal((await fetch(`${baseUrl}/api/businesses/demo-business/integrations/telegram/connect`, {
      method: 'POST', headers: { Cookie: regularCookies, 'Content-Type': 'application/json', 'X-CSRF-Token': regularSession.csrfToken }, body: JSON.stringify({}),
    })).status, 403, 'a regular user CSRF token cannot authorize the admin Telegram endpoint');
    assert.equal((await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PATCH', headers: { Cookie: regularCookies, 'Content-Type': 'application/json', 'X-CSRF-Token': regularSession.csrfToken }, body: JSON.stringify({ displayName: 'CSRF User Updated' }),
    })).status, 200, 'the regular user can perform a CSRF-protected operation with its own session token');

    const seededTestList = await fetch(`${baseUrl}/api/businesses`, { headers });
    assert.equal(seededTestList.status, 200);
    assert.deepEqual((await seededTestList.json()).map((item) => item.id), ['demo-business'], 'the isolated SQLite runtime seeds only its synthetic demo tenant');

    const csrfCookie = cookies.split('; ').find((item) => item.startsWith('ziyo_admin_csrf='));
    assert.ok(csrfCookie);
    const adminWriteHeaders = { ...headers, 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrfCookie.slice(csrfCookie.indexOf('=') + 1)) };
    assert.equal((await fetch(`${baseUrl}/api/catalog` , { headers })).status, 400, 'catalog requests must identify a business explicitly');
    assert.equal((await fetch(`${baseUrl}/api/demo`, { headers })).status, 400, 'business demo views require a selected business ID');
    assert.equal((await fetch(`${baseUrl}/api/leads`, { headers })).status, 400, 'lead listing must identify its business');
    assert.equal((await fetch(`${baseUrl}/api/conversations`, { headers })).status, 400, 'conversation listing must identify its business');
    assert.equal((await fetch(`${baseUrl}/api/products`, { method: 'POST', headers: adminWriteHeaders, body: JSON.stringify({ name: 'No tenant' }) })).status, 400,
      'product creation cannot silently target the legacy demo business');
    const forbiddenRegistration = await fetch(`${baseUrl}/api/businesses`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Must not register' }),
    });
    assert.equal(forbiddenRegistration.status, 401);
    const registration = await fetch(`${baseUrl}/api/businesses`, {
      method: 'POST', headers: adminWriteHeaders,
      body: JSON.stringify({ name: 'Synthetic Inbox API Business', category: 'test', description: 'Temporary test business', businessHours: 'Weekdays 09:00–18:00', language: 'en', supportedLanguages: ['en', 'ru'], assistantName: 'Inbox Test Agent', botEnabled: true, businessProfile: { logoUrl: 'https://assets.example.test/new-business.png', contactPhone: '+998 90 123 45 67' } }),
    });
    assert.equal(registration.status, 201);
    const business = (await registration.json()).business;
    const telegramStatus = await fetch(`${baseUrl}/api/businesses/${business.id}/integrations/telegram/status`, { headers });
    assert.equal(telegramStatus.status, 200);
    const telegramStatusData = await telegramStatus.json();
    assert.equal(telegramStatusData.status, 'not_configured');
    assert.equal(telegramStatusData.configured, false);
    assert.equal(telegramStatusData.readiness.businessAssociated, false);

    const populatedList = await fetch(`${baseUrl}/api/businesses`, { headers });
    assert.equal(populatedList.status, 200);
    const listedBusinesses = await populatedList.json();
    assert.equal(listedBusinesses.length, 2);
    assert.ok(listedBusinesses.some((item) => item.id === business.id));
    assert.ok(listedBusinesses.some((item) => item.id === 'demo-business'));
    assert.equal(listedBusinesses.find((item) => item.id === business.id).products_count, 0);
    assert.equal(listedBusinesses.find((item) => item.id === business.id).logo_url, 'https://assets.example.test/new-business.png');
    assert.equal((await fetch(`${baseUrl}/api/catalog?businessId=${business.id}`, { headers })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/catalog?businessId=another-tenant`, { headers })).status, 404);
    const onboard = await fetch(`${baseUrl}/api/businesses/onboard`, {
      method: 'POST', headers: adminWriteHeaders, body: JSON.stringify({ name: 'Synthetic Legacy Onboarding', type: 'services', language: 'en', botEnabled: false }),
    });
    assert.equal(onboard.status, 201);
    const onboardedBusiness = (await onboard.json()).business;
    assert.ok(onboardedBusiness?.id);
    const inactiveRegistration = await fetch(`${baseUrl}/api/businesses`, {
      method: 'POST', headers: adminWriteHeaders, body: JSON.stringify({ name: 'Synthetic Inactive Company', category: 'services', status: 'inactive', botEnabled: true }),
    });
    assert.equal(inactiveRegistration.status, 201);
    const inactiveCompany = (await inactiveRegistration.json()).business;
    assert.equal(inactiveCompany.status, 'inactive');
    assert.equal(inactiveCompany.bot_enabled, 0, 'inactive companies cannot start with an enabled agent');

    const conversations = await fetch(`${baseUrl}/api/businesses/${business.id}/conversations`, { headers });
    assert.equal(conversations.status, 200);
    assert.deepEqual((await conversations.json()).conversations, []);
    const overviewResponse = await fetch(`${baseUrl}/api/businesses/${business.id}/overview`, { headers });
    assert.equal(overviewResponse.status, 200);
    const emptyOverview = await overviewResponse.json();
    assert.equal(emptyOverview.metrics.totalCustomerConversations, 0);
    assert.equal(emptyOverview.metrics.leadsCollected, 0);
    assert.deepEqual(emptyOverview.trend.map((day) => day.value), [0, 0, 0, 0, 0, 0, 0], 'new-company charts use real empty values rather than fabricated minimums');
    const businessSettings = await fetch(`${baseUrl}/api/businesses/${business.id}/ai-settings`, { headers });
    const businessSettingsData = await businessSettings.json();
    assert.equal(businessSettingsData.settings.company_description, 'Temporary test business');
    assert.equal(businessSettingsData.businessProfileAvailable, true);
    assert.equal(businessSettingsData.settings.business_profile.contactPhone, '+998 90 123 45 67', 'new business profile details persist with registration');
    const updatedBusinessProfile = {
      logoUrl: 'https://assets.example.test/logo.png',
      productServicesDescription: 'Synthetic tenant-specific services.',
      contactPhone: '+998 90 123 45 67', contactEmail: 'support@example.test', contactAddress: 'Synthetic address',
      contactWebsite: 'https://example.test/', contactTelegramUsername: 'ExampleSupport', contactInstagramUsername: 'example.support',
      weeklySchedule: {
        monday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
        tuesday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
        wednesday: { status: 'closed', opensAt: '', closesAt: '' },
        thursday: { status: 'unspecified', opensAt: '', closesAt: '' },
        friday: { status: 'unspecified', opensAt: '', closesAt: '' },
        saturday: { status: 'unspecified', opensAt: '', closesAt: '' },
        sunday: { status: 'unspecified', opensAt: '', closesAt: '' },
      },
      timeZone: 'Asia/Tashkent', holidaySchedule: 'Public holidays: check before visiting.',
      paymentMethods: 'Bank transfer', deliveryConditions: 'Digital delivery.',
      returnRefundPolicy: 'Contact support for refund review.', additionalInformation: 'Synthetic information only.',
    };
    const invalidProfileSave = await fetch(`${baseUrl}/api/businesses/${business.id}/ai-settings`, {
      method: 'PUT', headers: adminWriteHeaders,
      body: JSON.stringify({ businessProfile: { ...updatedBusinessProfile, contactEmail: 'not-an-email' } }),
    });
    assert.equal(invalidProfileSave.status, 400);
    const profileSave = await fetch(`${baseUrl}/api/businesses/${business.id}/ai-settings`, {
      method: 'PUT', headers: adminWriteHeaders,
      body: JSON.stringify({ businessName: 'Settings Updated Business', businessCategory: 'software', companyDescription: 'Settings profile description.', businessProfile: updatedBusinessProfile }),
    });
    assert.equal(profileSave.status, 200);
    const profileSaveData = await profileSave.json();
    assert.equal(profileSaveData.business.name, 'Settings Updated Business');
    assert.equal(profileSaveData.business.type, 'software');
    assert.equal(profileSaveData.settings.company_description, 'Settings profile description.');
    assert.equal(JSON.parse(profileSaveData.settings.business_profile_json).contactPhone, '+998 90 123 45 67');
    const profileReload = await fetch(`${baseUrl}/api/businesses/${business.id}/ai-settings`, { headers });
    const profileReloadData = await profileReload.json();
    assert.deepEqual(profileReloadData.settings.business_profile, updatedBusinessProfile);
    assert.equal(profileReloadData.settings.business_profile.weeklySchedule.monday.status, 'open');
    assert.equal(profileReloadData.settings.business_profile.weeklySchedule.saturday.status, 'unspecified');
    const editResponse = await fetch(`${baseUrl}/api/businesses/${business.id}`, {
      method: 'PATCH', headers: adminWriteHeaders,
      body: JSON.stringify({ name: 'Edited Inbox API Business', category: 'services', status: 'inactive', language: 'ru', supportedLanguages: ['uz', 'ru'], description: 'Edited description' }),
    });
    assert.equal(editResponse.status, 200);
    assert.equal((await editResponse.json()).business.name, 'Edited Inbox API Business');
    const inactiveConnection = await fetch(`${baseUrl}/api/integrations/telegram/status?businessId=${business.id}`, { headers });
    const inactiveConnectionData = await inactiveConnection.json();
    assert.equal(inactiveConnectionData.state, 'disconnected');
    assert.match(inactiveConnectionData.reason, /inactive/i);

    const reactivateResponse = await fetch(`${baseUrl}/api/businesses/${business.id}`, {
      method: 'PATCH', headers: adminWriteHeaders, body: JSON.stringify({ status: 'active', botEnabled: false }),
    });
    assert.equal(reactivateResponse.status, 200);
    assert.equal((await reactivateResponse.json()).business.status, 'active');

    const secondRegistration = await fetch(`${baseUrl}/api/businesses`, {
      method: 'POST', headers: adminWriteHeaders, body: JSON.stringify({ name: 'Synthetic Second Business', category: 'retail', description: 'Independent data fixture' }),
    });
    assert.equal(secondRegistration.status, 201);
    const secondBusiness = (await secondRegistration.json()).business;
    const secondBusinessSettings = await fetch(`${baseUrl}/api/businesses/${secondBusiness.id}/ai-settings`, { headers });
    assert.equal(secondBusinessSettings.status, 200);
    assert.equal((await secondBusinessSettings.json()).settings.business_profile.contactPhone, '');
    const createProduct = await fetch(`${baseUrl}/api/businesses/${business.id}/products`, {
      method: 'POST', headers: adminWriteHeaders,
      body: JSON.stringify({ name: 'Synthetic Scoped Product', category: 'test', price: 100 }),
    });
    assert.equal(createProduct.status, 201);
    const scopedProducts = await fetch(`${baseUrl}/api/businesses/${secondBusiness.id}/products`, { headers });
    assert.equal(scopedProducts.status, 200);
    assert.deepEqual(await scopedProducts.json(), [], 'products created for one business must not leak into another business workspace');
    const refreshedBusinessList = await fetch(`${baseUrl}/api/businesses`, { headers });
    const refreshedBusinesses = await refreshedBusinessList.json();
    assert.equal(refreshedBusinessList.status, 200);
    assert.equal(refreshedBusinesses.find((item) => item.id === business.id).products_count, 1);
    assert.equal(refreshedBusinesses.find((item) => item.id === secondBusiness.id).products_count, 0);
    const integrationDb = new Database(sqlitePath);
    integrationDb.pragma('foreign_keys = ON');
    integrationDb.pragma('busy_timeout = 5000');
    integrationDb.prepare(`INSERT INTO conversations (id, business_id, customer_name, customer_identifier, channel, chat_id, last_message)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run('synthetic-delete-conversation', business.id, 'Synthetic Customer', 'synthetic-customer', 'telegram', 'synthetic-chat', 'Synthetic message');
    integrationDb.prepare(`INSERT INTO conversation_messages (id, conversation_id, business_id, role, text)
      VALUES (?, ?, ?, ?, ?)`)
      .run('synthetic-delete-message', 'synthetic-delete-conversation', business.id, 'customer', 'Synthetic message');
    integrationDb.prepare(`INSERT INTO leads (id, business_id, customer_name, channel, source, conversation_id)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run('synthetic-delete-lead', business.id, 'Synthetic Customer', 'telegram', 'test', 'synthetic-delete-conversation');
    integrationDb.prepare(`INSERT INTO telegram_integrations
      (business_id, bot_id, bot_name, bot_username, token_ciphertext, token_iv, token_auth_tag, connection_status, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 1)`)
      .run(business.id, 'synthetic-archive-bot-id', 'Synthetic Archive Bot', 'synthetic_archive_bot', 'not-a-real-token', 'synthetic-iv', 'synthetic-tag');
    integrationDb.close();

    const forbiddenDelete = await fetch(`${baseUrl}/api/businesses/${business.id}`, {
      method: 'DELETE', headers: { ...headers, 'Content-Type': 'application/json' },
    });
    assert.equal(forbiddenDelete.status, 403, 'permanent business deletion requires the administrator CSRF token');
    const regularDelete = await fetch(`${baseUrl}/api/businesses/${business.id}`, {
      method: 'DELETE', headers: { Cookie: regularCookies, 'Content-Type': 'application/json', 'X-CSRF-Token': regularSession.csrfToken },
    });
    assert.equal(regularDelete.status, 403, 'non-admin sessions cannot delete AI businesses');
    const deleteResponse = await fetch(`${baseUrl}/api/businesses/${business.id}`, { method: 'DELETE', headers: adminWriteHeaders });
    assert.equal(deleteResponse.status, 200);
    assert.equal((await deleteResponse.json()).deleted, true);
    const refreshedAfterDelete = await fetch(`${baseUrl}/api/businesses`, { headers });
    assert.ok(!(await refreshedAfterDelete.json()).some((item) => item.id === business.id), 'deleted business disappears from the active company list');
    assert.equal((await fetch(`${baseUrl}/api/businesses/${business.id}/products`, { headers })).status, 404);
    const integrationCheckDb = new Database(sqlitePath);
    integrationCheckDb.pragma('foreign_keys = ON');
    for (const table of ['businesses', 'products', 'conversations', 'conversation_messages', 'leads', 'ai_settings', 'telegram_integrations', 'telegram_update_receipts']) {
      assert.equal(integrationCheckDb.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE ${table === 'businesses' ? 'id' : 'business_id'} = ?`).get(business.id).count, 0,
        `deleting a business removes its associated ${table} records`);
    }
    integrationCheckDb.close();

    const failureSetupDb = new Database(sqlitePath);
    failureSetupDb.exec(`CREATE TRIGGER synthetic_delete_failure BEFORE DELETE ON businesses
      WHEN OLD.id = '${secondBusiness.id}'
      BEGIN SELECT RAISE(ABORT, 'synthetic delete failure'); END`);
    failureSetupDb.close();
    const failedDelete = await fetch(`${baseUrl}/api/businesses/${secondBusiness.id}`, { method: 'DELETE', headers: adminWriteHeaders });
    assert.equal(failedDelete.status, 500);
    assert.equal((await failedDelete.json()).code, 'SQLITE_CONSTRAINT_TRIGGER', 'database failures return an error instead of a false deletion success');
    const failureCleanupDb = new Database(sqlitePath);
    failureCleanupDb.exec('DROP TRIGGER synthetic_delete_failure');
    failureCleanupDb.close();
    const deleteWithoutTelegram = await fetch(`${baseUrl}/api/businesses/${secondBusiness.id}`, { method: 'DELETE', headers: adminWriteHeaders });
    assert.equal(deleteWithoutTelegram.status, 200, 'companies without Telegram integrations delete successfully');
    assert.equal((await deleteWithoutTelegram.json()).deleted, true);
    const secondBusinessAfterDelete = new Database(sqlitePath);
    assert.equal(secondBusinessAfterDelete.prepare('SELECT COUNT(*) AS count FROM businesses WHERE id = ?').get(secondBusiness.id).count, 0);
    secondBusinessAfterDelete.close();

    const invalidBusiness = await fetch(`${baseUrl}/api/integrations/telegram/status?businessId=missing-business`, { headers });
    assert.equal(invalidBusiness.status, 404);

    const logout = await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST', headers: { ...headers, 'X-CSRF-Token': adminSession.csrfToken },
    });
    assert.equal(logout.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/admin/session`, { headers })).status, 401);
    const loginAgain = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'InboxTestAdmin', password: 'isolated-inbox-test-password' }),
    });
    assert.equal(loginAgain.status, 200);
    const reloginPayload = await loginAgain.json();
    assert.equal(typeof reloginPayload.csrfToken, 'string');
    assert.notEqual(reloginPayload.csrfToken, adminSession.csrfToken, 'a subsequent login receives a fresh session-bound CSRF token');
  } finally {
    if (child && child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await exited;
    }
    const dbModule = await import('../db.js');
    await dbModule.closeDatabase();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
