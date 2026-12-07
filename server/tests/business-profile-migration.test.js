import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import Database from 'better-sqlite3';

test('business profile migration adds one defaulted column and preserves existing settings', async () => {
  const database = new Database(':memory:');
  try {
    database.exec(`CREATE TABLE ai_settings (
      id TEXT PRIMARY KEY, business_id TEXT NOT NULL, company_description TEXT
    )`);
    database.prepare('INSERT INTO ai_settings (id, business_id, company_description) VALUES (?, ?, ?)')
      .run('existing-settings', 'existing-business', 'Existing business description');
    const migration = await fs.readFile(new URL('../migrations/013_business_ai_profile.sqlite.sql', import.meta.url), 'utf8');
    database.exec(migration);
    const row = database.prepare('SELECT * FROM ai_settings WHERE business_id = ?').get('existing-business');
    assert.equal(row.company_description, 'Existing business description');
    assert.equal(row.business_profile_json, '{}');
    assert.equal(database.prepare('PRAGMA table_info(ai_settings)').all().filter((column) => column.name === 'business_profile_json').length, 1);
  } finally {
    database.close();
  }
});
