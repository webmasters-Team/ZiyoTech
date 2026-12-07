import test from 'node:test';
import assert from 'node:assert/strict';
import { createSalesAssistant } from '../salesEngine.js';

test('photo requests in supported languages expose only the selected business catalog products', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-product-photo-test-key';
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => ({ text: 'I can show you the products listed for this business.' }) } } });
  const catalog = [{ id: 'product-a', business_id: 'business-a', name: 'Synthetic Lamp', category: 'home', price: 42000, currency: 'UZS', stock: 2, description: 'Synthetic test product.' }];
  const cases = [
    ['Can you show me pictures?', 'en'],
    ['Mahsulotlarning rasmlarini yubora olasizmi?', 'uz'],
    ['Маҳсулот расмларини кўрсата оласизми?', 'uz-Cyrl'],
    ['Можете отправить фотографии товара?', 'ru'],
  ];
  try {
    for (const [message, language] of cases) {
      const result = await assistant.handleMessage({ businessId: 'business-a', business: { name: 'Business A' }, channel: 'telegram',
        customerName: 'Synthetic', message, catalog, settings: {}, history: [] });
      assert.equal(result.productPhotoRequested, true, `${language} photo intent`);
      assert.equal(result.language, language);
      assert.deepEqual(result.products.map((product) => product.id), ['product-a']);
    }
    const otherBusiness = await assistant.handleMessage({ businessId: 'business-b', business: { name: 'Business B' }, channel: 'telegram',
      customerName: 'Synthetic', message: 'Show product pictures', catalog: [], settings: {}, history: [] });
    assert.equal(otherBusiness.productPhotoRequested, true);
    assert.deepEqual(otherBusiness.products, []);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('iPhone photo requests normalize plural categories, select the named product, use recent context, and bypass Gemini', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-product-photo-test-key';
  let geminiCalls = 0;
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => { geminiCalls += 1; return { text: 'Gemini must not replace media handling.' }; } } } });
  const catalog = [
    { id: 'iphone-16-pro-max', business_id: 'business-a', name: 'Apple iPhone 16 Pro Max 256GB', category: 'Smartphones', price: 16500000, currency: 'UZS', stock: 15, description: 'Desert Titanium' },
    { id: 'samsung-s24', business_id: 'business-a', name: 'Samsung Galaxy S24 Ultra', category: 'Smartphones', price: 14000000, currency: 'UZS', stock: 5, description: 'Synthetic comparison item' },
  ];
  const base = { businessId: 'business-a', business: { name: 'Business A' }, channel: 'telegram', customerName: 'Synthetic', catalog, settings: {} };
  try {
    const exact = await assistant.handleMessage({ ...base, message: 'iPhone 16 Pro Max rasmini yuboring.', history: [] });
    assert.equal(exact.productPhotoRequested, true);
    assert.deepEqual(exact.products.map((product) => product.id), ['iphone-16-pro-max']);
    assert.equal(exact.mode, 'catalog');
    for (const message of ['iPhone 16 Pro Max расмини юборинг.', 'Покажите iPhone 16 Pro Max.']) {
      const localized = await assistant.handleMessage({ ...base, message, history: [] });
      assert.equal(localized.productPhotoRequested, true, `${message} photo intent`);
      assert.deepEqual(localized.products.map((product) => product.id), ['iphone-16-pro-max']);
    }

    const followup = await assistant.handleMessage({ ...base, message: 'Rasmini yuboring.', history: [
      { role: 'customer', text: 'iPhone 16 Pro Max haqida ma’lumot bering.' },
      { role: 'ai', text: 'Apple iPhone 16 Pro Max 256GB — 16,500,000 UZS.' },
    ] });
    assert.deepEqual(followup.products.map((product) => product.id), ['iphone-16-pro-max']);

    for (const message of ['Qanday mahsulotlaringiz bor?', 'Қандай маҳсулотларингиз бор?', 'Какие товары у вас есть?', 'What products do you have?']) {
      const listing = await assistant.handleMessage({ ...base, message, history: [] });
      assert.equal(listing.productPhotoRequested, true, `${message} catalog browse should trigger product presentations`);
      assert.ok(listing.products.length > 0);
    }
    for (const message of [
      'Sotuvda nima lar bor?',
      'iPhone 16 Pro Max rasmini yuboring',
      'Can you send me the image of the products?',
    ]) {
      const liveRegression = await assistant.handleMessage({ ...base, message, history: [] });
      assert.equal(liveRegression.productPhotoRequested, true, `${message} must be routed to product media delivery`);
      assert.ok(liveRegression.products.length > 0, `${message} must select products for delivery`);
    }
    assert.equal(geminiCalls, 0, 'explicit photo/catalog media requests must not be delegated to text-only generation');
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
