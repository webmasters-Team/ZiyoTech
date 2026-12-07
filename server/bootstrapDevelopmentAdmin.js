import dotenv from 'dotenv';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import crypto from 'node:crypto';
import { loadEnvironment } from './loadEnvironment.js';
import { assertNonProductionDatabaseTarget } from './databaseTargetGuard.js';
import { closeDatabase, initializeDatabase, getDb } from './db.js';
import { hashAdminPassword, saveAdminCredential } from './adminAuthService.js';

loadEnvironment();
assertNonProductionDatabaseTarget();

async function ask(label) {
  const prompt = readline.createInterface({ input: stdin, output: stdout });
  try { return await prompt.question(label); } finally { prompt.close(); }
}

async function hiddenPrompt(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    throw new Error('Run this command in an interactive terminal so the password remains hidden.');
  }
  stdout.write(label);
  let value = '';
  return await new Promise((resolve, reject) => {
    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };
    const onData = (chunk) => {
      for (const key of String(chunk)) {
        if (key === '\u0003') { cleanup(); reject(new Error('Setup cancelled.')); return; }
        if (key === '\r' || key === '\n') { cleanup(); resolve(value); return; }
        if (key === '\u007f' || key === '\b') value = value.slice(0, -1);
        else if (key !== '\u001b' && key >= ' ') value += key;
      }
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

const args = process.argv.slice(2);
const value = (name) => {
  const prefix = `--${name}=`;
  return args.find((item) => item.startsWith(prefix))?.slice(prefix.length) || '';
};

const email = value('email');
const name = value('name') || 'Development Administrator';
const username = value('username');
let accountId = value('account-id') || '';

try {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Usage: npm run setup:development-admin -- --email=<dev-admin@example.test> --username=<AdminID>');
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(username)) throw new Error('Admin ID must be 3–80 characters using letters, numbers, dot, underscore, or hyphen.');

  await initializeDatabase({ seedDemoData: false });
  const db = getDb();
  const existing = await db.prepare('SELECT id FROM user_accounts WHERE LOWER(email) = LOWER(?)').get(email);
  if (existing) {
    accountId = existing.id;
  } else {
    accountId = crypto.randomUUID();
  }

  const password = await hiddenPrompt('Development administrator password (minimum 14 characters): ');
  const confirmation = await hiddenPrompt('Confirm development administrator password: ');
  if (password.length < 14) throw new Error('Choose a password with at least 14 characters. No database changes were made.');
  if (password !== confirmation) throw new Error('Passwords did not match. No database changes were made.');
  if (password.toLowerCase() === username.toLowerCase()) throw new Error('The password must differ from the Admin ID. No database changes were made.');

  await db.transaction(async () => {
    await db.prepare(`INSERT INTO user_accounts (id,email,full_name,auth_provider,email_verified,account_status,role)
      VALUES (?, ?, ?, 'local', 1, 'ACTIVE', 'admin')
      ON CONFLICT (id) DO UPDATE SET email=EXCLUDED.email, full_name=EXCLUDED.full_name,
      auth_provider='local', email_verified=1, account_status='ACTIVE', role='admin'`)
      .run(accountId, email, name);
  })();

  const { passwordSalt, passwordHash } = await hashAdminPassword(password);
  await saveAdminCredential({ accountId, username, passwordSalt, passwordHash, replace: true });
  console.log('Development administrator provisioned. No password or credential secret was displayed or stored in environment files.');
} finally {
  await closeDatabase();
}
