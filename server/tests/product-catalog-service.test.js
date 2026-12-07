import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('current product schema remains usable and metadata writes are blocked until their migration exists', async () => {
  process.env.NODE_ENV = 'test';
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-product-catalog-'));
  let dbModule;
  try {
    dbModule = await import('../db.js');
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath: path.join(directory, 'catalog.db'), seedDemoData: false });
    const db = dbModule.getDb();
    await db.prepare('INSERT INTO businesses (id,name,type,status,language) VALUES (?, ?, ?, ?, ?)')
      .run('catalog-business-a', 'Catalog A', 'retail', 'active', 'en');
    await db.prepare('INSERT INTO businesses (id,name,type,status,language) VALUES (?, ?, ?, ?, ?)')
      .run('catalog-business-b', 'Catalog B', 'retail', 'active', 'en');
    const service = await import('../businessService.js');
    assert.equal(await service.supportsProductEnhancements(), false);
    const product = await service.createProduct({ businessId: 'catalog-business-a', name: 'Synthetic Sample', category: 'accessories', price: 2500, currency: 'UZS', stock: 4, description: 'Catalog test item.' });
    assert.equal(product.business_id, 'catalog-business-a');
    assert.equal(product.price, 2500);
    assert.equal(product.stock, 4);
    assert.equal((await service.listProducts('catalog-business-a')).length, 1);
    assert.equal((await service.listProducts('catalog-business-b')).length, 0);
    await assert.rejects(service.createProduct({ businessId: 'catalog-business-a', name: 'Metadata Test', price: 500, discountedPrice: 450, specifications: 'Synthetic spec' }),
      (error) => error.code === 'PRODUCT_METADATA_MIGRATION_REQUIRED');
    await assert.rejects(service.updateProduct(product.id, { specifications: 'Synthetic spec' }),
      (error) => error.code === 'PRODUCT_METADATA_MIGRATION_REQUIRED');
  } finally {
    if (dbModule) await dbModule.closeDatabase();
    await fs.rm(directory, { recursive: true, force: true });
  }
});
