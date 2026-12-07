import test from 'node:test';
import assert from 'node:assert/strict';
import { createSalesAssistant } from '../salesEngine.js';

test('product video requests are detected across supported customer languages and remain catalog scoped', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-product-video-test-key';
  let geminiCalls = 0;
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => { geminiCalls += 1; return { text: 'I can show a video for the listed product.' }; } } } });
  const catalog = [{ id: 'video-product-a', business_id: 'business-a', name: 'Synthetic Lamp', category: 'home', price: 42000, currency: 'UZS', stock: 2, description: 'Synthetic test product.' }];
  const cases = [
    ['Can you send me a video of this product?', 'en'],
    ['Mahsulot videosini yubora olasizmi?', 'uz'],
    ['Маҳсулот видеосини юбороласизми?', 'uz-Cyrl'],
    ['Можете отправить видео товара?', 'ru'],
  ];
  try {
    for (const [message, language] of cases) {
      const result = await assistant.handleMessage({ businessId: 'business-a', business: { name: 'Business A' }, channel: 'telegram',
        customerName: 'Synthetic', message, catalog, settings: {}, history: [] });
      assert.equal(result.productVideoRequested, true, `${language} video intent`);
      assert.equal(result.language, language);
      assert.deepEqual(result.products.map((product) => product.id), ['video-product-a']);
    }
    const otherBusiness = await assistant.handleMessage({ businessId: 'business-b', business: { name: 'Business B' }, channel: 'telegram',
      customerName: 'Synthetic', message: 'Send me a product video', catalog: [], settings: {}, history: [] });
    assert.equal(otherBusiness.productVideoRequested, true);
    assert.deepEqual(otherBusiness.products, []);
    assert.equal(geminiCalls, 0, 'explicit product media requests must not be intercepted by Gemini text responses');
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
