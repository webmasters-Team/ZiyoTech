import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';

test('recent conversation query returns only the latest bounded customer context in chronological order', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-recent-history-'));
  const sqlitePath = path.join(directory, 'isolated.db');
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const database = await import('../db.js');
  await database.initializeDatabase({ forceSqlite: true, sqlitePath, seedDemoData: false });
  try {
    const db = database.getDb();
    await db.prepare('INSERT INTO businesses (id, name) VALUES (?, ?)').run('recent-history-business', 'Synthetic Business');
    const business = await import('../businessService.js');
    const conversation = await business.addConversation({ businessId: 'recent-history-business', customerName: 'Synthetic' });
    for (let index = 0; index < 10; index += 1) {
      const message = await business.addConversationMessage({
        businessId: 'recent-history-business', conversationId: conversation.id, role: 'customer', text: `turn-${index}`,
      });
      await db.prepare('UPDATE conversation_messages SET created_at = ? WHERE id = ?').run(`2026-01-01T00:00:${String(index).padStart(2, '0')}.000Z`, message.id);
    }
    const note = await business.addConversationMessage({
      businessId: 'recent-history-business', conversationId: conversation.id, role: 'internal_note', text: 'private note',
    });
    await db.prepare('UPDATE conversation_messages SET created_at = ? WHERE id = ?').run('2026-01-01T00:01:00.000Z', note.id);

    const recent = await business.listRecentConversationMessages('recent-history-business', conversation.id, 8);
    assert.equal(recent.length, 8);
    assert.equal(recent[0].text, 'turn-2');
    assert.equal(recent.at(-1).text, 'turn-9');
    assert.ok(recent.every((entry) => entry.business_id === 'recent-history-business' && entry.role === 'customer'));
    assert.equal((await business.listRecentConversationMessages('other-business', conversation.id)).length, 0);
  } finally {
    await database.closeDatabase();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
