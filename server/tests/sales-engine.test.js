import test from 'node:test';
import assert from 'node:assert/strict';
import { createSalesAssistant } from '../salesEngine.js';

test('greetings and general questions with an empty catalog are routed to Gemini with business context', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const requests = [];
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async (request) => {
    requests.push(request);
    return { text: 'Hello! How can I help you today?' };
  } } } });
  try {
    const result = await assistant.handleMessage({
      businessId: 'business-1', business: { name: 'Business One' }, channel: 'telegram',
      customerName: 'Test customer', message: 'Hello, what can you tell me about your business?',
      catalog: [], settings: { company_description: 'Local design studio' },
      history: [{ role: 'customer', text: 'Hi' }, { role: 'assistant', text: 'Welcome!' }],
    });
    assert.equal(result.mode, 'ai');
    assert.equal(requests.length, 1);
    assert.match(requests[0].contents, /Local design studio/);
    assert.match(requests[0].contents, /No products are currently listed/);
    assert.match(requests[0].contents, /Customer: Hi/);
    assert.match(requests[0].contents, /Required response language: English/);
    assert.deepEqual(requests[0].config, { maxOutputTokens: 180, thinkingConfig: { thinkingLevel: 'low' } });
    assert.doesNotMatch(requests[0].contents, /Samsung Galaxy|Malditaia/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('Gemini receives precise business days, hours, contact data, services, and policy facts for the selected tenant', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  let prompt = '';
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async (request) => {
    prompt = request.contents;
    return { text: 'For contact details, use the configured phone number.' };
  } } } });
  const businessProfile = {
    productServicesDescription: 'Custom software development and support.',
    contactPhone: '+998 90 123 45 67',
    contactEmail: 'hello@example.test',
    contactAddress: '',
    contactWebsite: 'https://example.test/',
    contactTelegramUsername: 'ExampleSupport',
    contactInstagramUsername: '',
    weeklySchedule: {
      monday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
      tuesday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
      wednesday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
      thursday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
      friday: { status: 'open', opensAt: '09:00', closesAt: '18:00' },
      saturday: { status: 'unspecified', opensAt: '', closesAt: '' },
      sunday: { status: 'unspecified', opensAt: '', closesAt: '' },
    },
    timeZone: 'Asia/Tashkent', holidaySchedule: '', paymentMethods: 'Bank transfer',
    deliveryConditions: '', returnRefundPolicy: 'Custom work is non-refundable after delivery.', additionalInformation: '',
  };
  try {
    const result = await assistant.handleMessage({
      businessId: 'tenant-profile-a', customerName: 'Customer', channel: 'telegram',
      message: 'How can I contact your company?', catalog: [], business: { name: 'Tenant A', type: 'software services' },
      settings: { business_hours: '09:00-18:00', business_profile_json: JSON.stringify(businessProfile) }, history: [],
    });
    assert.equal(result.mode, 'ai');
    assert.match(prompt, /Saturday: not specified/);
    assert.match(prompt, /Sunday: not specified/);
    assert.match(prompt, /Monday: open 09:00-18:00/);
    assert.match(prompt, /Phone: \+998 90 123 45 67/);
    assert.match(prompt, /Email: hello@example\.test/);
    assert.match(prompt, /Products and services description: Custom software development and support\./);
    assert.match(prompt, /Payment methods: Bank transfer/);
    assert.match(prompt, /do not substitute working hours or unrelated facts/i);
    assert.match(prompt, /If there are no structured day entries, use only days explicitly named in the legacy schedule note/);
    assert.doesNotMatch(prompt, /Tenant B/);

    await assistant.handleMessage({
      businessId: 'tenant-profile-a', customerName: 'Customer', channel: 'telegram',
      message: 'Are you open on weekends?', catalog: [], business: { name: 'Tenant A' },
      settings: { business_hours: '09:00-18:00' }, history: [],
    });
    assert.match(prompt, /Working schedule: Structured day-by-day schedule: Monday: not specified/);
    assert.match(prompt, /legacy schedule note: 09:00-18:00 \(use only days explicitly named in the note\)/);
    assert.match(prompt, /Saturday: not specified/);
    assert.match(prompt, /Phone: not provided/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('multilingual and simultaneous business conversations retain language and tenant isolation', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const prompts = [];
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async (request) => {
    prompts.push(request.contents);
    return { text: 'Synthetic generated response.' };
  } } } });
  try {
    const [first, second] = await Promise.all([
      assistant.handleMessage({ businessId: 'tenant-a', business: { name: 'Tenant A' }, channel: 'telegram', customerName: 'A', message: '\u041f\u0440\u0438\u0432\u0435\u0442, \u0440\u0430\u0441\u0441\u043a\u0430\u0436\u0438\u0442\u0435 \u043e \u043c\u0430\u0433\u0430\u0437\u0438\u043d\u0435', catalog: [], settings: { company_description: 'Tenant A facts' }, history: [] }),
      assistant.handleMessage({ businessId: 'tenant-b', business: { name: 'Tenant B' }, channel: 'telegram', customerName: 'B', message: 'Salom, do you deliver?', catalog: [], settings: { company_description: 'Tenant B facts' }, history: [{ role: 'customer', text: 'Old message' }, { role: 'ai', text: 'Previous answer' }] }),
    ]);
    assert.equal(first.mode, 'ai');
    assert.equal(second.mode, 'ai');
    const russianPrompt = prompts.find((prompt) => prompt.includes('Customer name: A'));
    const uzbekPrompt = prompts.find((prompt) => prompt.includes('Customer name: B'));
    assert.match(russianPrompt, /Required response language: Russian/);
    assert.match(uzbekPrompt, /Required response language: Uzbek \(Latin script\)/);
    assert.match(russianPrompt, /Tenant A facts/);
    assert.doesNotMatch(russianPrompt, /Tenant B facts/);
    assert.match(uzbekPrompt, /Tenant B facts/);
    assert.doesNotMatch(uzbekPrompt, /Tenant A facts/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('temporary Gemini failures retry with bounded backoff and exact catalog questions remain deterministic', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  let calls = 0;
  const waits = [];
  const catalog = [{ id: 'p1', name: 'Blue Mug', category: 'home', price: 145000, currency: 'UZS', stock: 3, description: 'Ceramic' }];
  const assistant = createSalesAssistant({
    randomFn: () => 0.5,
    delayFn: async (ms) => waits.push(ms),
    aiClient: { models: { generateContent: async () => {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error('temporary service error'), { status: 503 });
      return { text: 'How can I help?' };
    } } },
  });
  try {
    const result = await assistant.handleMessage({
      businessId: 'business-1', business: { name: 'Business One' }, channel: 'telegram',
      customerName: 'Test', message: 'Hi there', catalog, settings: {}, history: [],
    });
    assert.equal(result.mode, 'ai');
    assert.equal(calls, 2);
    assert.deepEqual(waits, [150]);
    const deterministic = await assistant.handleMessage({
      businessId: 'business-1', business: { name: 'Business One' }, channel: 'telegram',
      customerName: 'Test', message: 'What is Blue Mug price?', catalog, settings: {}, history: [],
    });
    assert.equal(deterministic.mode, 'catalog');
    assert.match(deterministic.response, /145[\s,]000 UZS/);
    assert.equal(calls, 2);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('latest-message language detection handles Uzbek scripts, Russian, explicit requests, ambiguous turns, and switches', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const prompts = [];
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async (request) => {
    prompts.push(request.contents);
    return { text: 'Synthetic response.' };
  } } } });
  const history = [];
  const turns = [
    ['What are your working hours?', 'English', 'en'],
    ['Shanba va yakshanba kunlari ham ishlaysizmi?', 'Uzbek (Latin script)', 'uz'],
    ['\u041a\u0430\u043a\u0438\u0435 \u0443\u0441\u043b\u0443\u0433\u0438 \u0432\u044b \u043f\u0440\u0435\u0434\u043b\u0430\u0433\u0430\u0435\u0442\u0435?', 'Russian', 'ru'],
    ['\u0418\u0448 \u0432\u0430\u049b\u0442\u0438\u043d\u0433\u0438\u0437 \u049b\u0430\u043d\u0434\u0430\u0439?', 'Uzbek (Cyrillic script)', 'uz-Cyrl'],
    ['OK', 'Uzbek (Cyrillic script)', 'uz-Cyrl'],
    ['\u041a\u0430\u043a\u0438\u0435 \u0443\u0441\u043b\u0443\u0433\u0438 \u0432\u044b \u043f\u0440\u0435\u0434\u043b\u0430\u0433\u0430\u0435\u0442\u0435?', 'Russian', 'ru'],
    ['Thank you. How can I contact your company?', 'English', 'en'],
  ];
  try {
    for (const [message, expectedPromptLanguage, expectedCode] of turns) {
      const result = await assistant.handleMessage({
        businessId: 'language-switch-test', customerName: 'Synthetic', channel: 'telegram',
        message, catalog: [], business: { name: 'Synthetic Business' }, settings: {}, history,
      });
      assert.equal(result.mode, 'ai');
      assert.ok(prompts.at(-1).includes(`Required response language: ${expectedPromptLanguage}`), `language for message ${message}`);
      assert.equal(result.language, expectedCode);
      assert.match(prompts.at(-1), /Never infer that the business operates daily/);
      if (expectedCode === 'uz-Cyrl') {
        assert.match(prompts.at(-1), /Write the entire response in Uzbek using Cyrillic script/);
        assert.doesNotMatch(result.response.replace(/\b[A-Z]{2,5}\b/g, ''), /[A-Za-z]/, 'Cyrillic Uzbek responses should not retain stray Latin words');
      }
      history.push({ role: 'customer', text: message }, { role: 'ai', text: result.response });
    }
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('mixed Uzbek Cyrillic AI output is normalized to Cyrillic while preserving acronyms', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => ({ text: 'Биз учун yakshanba vaqti аниқ эмас. API.' }) } } });
  try {
    const result = await assistant.handleMessage({
      businessId: 'script-test', message: 'Иш вақтингиз қандай?', catalog: [],
      business: { name: 'Test business' }, settings: {}, history: [],
    });
    assert.equal(result.mode, 'ai');
    assert.match(result.response, /якшанба вақти/);
    assert.match(result.response, /API/);
    assert.doesNotMatch(result.response.replace(/\bAPI\b/g, ''), /[A-Za-z]/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('Uzbek Cyrillic output preserves configured contact identifiers, URLs, and business names exactly', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => ({ text: 'Телефон: +998 90 123 45 67, email: support@example.test, сайт https://example.test/; Telegram @ExampleSupport, Instagram @example.support. Example Studio. Address Example test address.' }) } } });
  try {
    const profile = {
      productServicesDescription: '', contactPhone: '+998 90 123 45 67', contactEmail: 'support@example.test', contactAddress: 'Example test address',
      contactWebsite: 'https://example.test/', contactTelegramUsername: 'ExampleSupport', contactInstagramUsername: 'example.support',
      weeklySchedule: {}, timeZone: '', holidaySchedule: '', paymentMethods: '', deliveryConditions: '', returnRefundPolicy: '', additionalInformation: '',
    };
    const result = await assistant.handleMessage({
      businessId: 'script-contact-test', customerName: 'Synthetic', channel: 'telegram',
      message: '\u0421\u0438\u0437 \u0431\u0438\u043b\u0430\u043d \u049b\u0430\u043d\u0434\u0430\u0439 \u0431\u043e\u0493\u043b\u0430\u043d\u0441\u0430\u043c \u0431\u045e\u043b\u0430\u0434\u0438?',
      catalog: [], business: { name: 'Example Studio' }, settings: { business_profile_json: JSON.stringify(profile) }, history: [],
    });
    assert.equal(result.language, 'uz-Cyrl');
    assert.equal(result.mode, 'ai');
    for (const exact of ['+998 90 123 45 67', 'support@example.test', 'https://example.test/', '@ExampleSupport', '@example.support', 'Example Studio', 'Example test address']) assert.ok(result.response.includes(exact), `preserves ${exact}`);
    const nonCyrillic = result.response.replaceAll('support@example.test', '').replaceAll('https://example.test/', '').replaceAll('@ExampleSupport', '').replaceAll('@example.support', '').replaceAll('Example Studio', '').replaceAll('Example test address', '').replace(/\+?\d[\d\s-]*/g, '').replace(/\b[A-Z]{2,5}\b/g, '');
    assert.doesNotMatch(nonCyrillic, /[A-Za-z]/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('quota and network fallbacks remain complete and localized in Uzbek Cyrillic', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const quotaAssistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => { throw new Error('quota exceeded'); } } } });
  const failedAssistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => { throw Object.assign(new Error('temporary network failure'), { status: 400 }); } } } });
  try {
    const message = '\u0418\u0448 \u0432\u0430\u049b\u0442\u0438\u043d\u0433\u0438\u0437 \u049b\u0430\u043d\u0434\u0430\u0439?';
    const input = { businessId: 'fallback-language-test', message, catalog: [], business: { name: 'Example' }, settings: {}, history: [] };
    const quota = await quotaAssistant.handleMessage(input);
    assert.equal(quota.mode, 'quota');
    assert.match(quota.response, /сўровлар лимити/);
    assert.doesNotMatch(quota.response, /Please|catalog|products|данных нет/i);
    const fallback = await failedAssistant.handleMessage(input);
    assert.equal(fallback.mode, 'fallback');
    assert.match(fallback.response, /Кечирасиз/);
    assert.doesNotMatch(fallback.response.replace(/\bAI\b/g, ''), /[A-Za-z]/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('deterministic catalog prices and temporary fallbacks preserve Uzbek language and script', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'isolated-test-key';
  const catalog = [{ id: 'p1', name: 'Blue Mug', category: 'home', price: 145000, currency: 'UZS', stock: 3 }];
  const assistant = createSalesAssistant({ aiClient: { models: { generateContent: async () => {
    throw Object.assign(new Error('unavailable'), { status: 403 });
  } } } });
  try {
    const uzbekPrice = await assistant.handleMessage({ businessId: 'language-test', message: 'Blue Mug narxi qancha?', catalog, business: { name: 'Business' }, settings: {}, history: [] });
    assert.equal(uzbekPrice.mode, 'catalog');
    assert.equal(uzbekPrice.language, 'uz');
    assert.match(uzbekPrice.response, /narxi/);
    assert.match(uzbekPrice.response, /145[\s,]000 UZS/);

    const cyrillicPrice = await assistant.handleMessage({ businessId: 'language-test', message: 'Blue Mug \u043d\u0430\u0440\u0445\u0438 \u049b\u0430\u043d\u0447\u0430?', catalog, business: { name: 'Business' }, settings: {}, history: [] });
    assert.equal(cyrillicPrice.mode, 'catalog');
    assert.equal(cyrillicPrice.language, 'uz-Cyrl');
    assert.match(cyrillicPrice.response, /\u043d\u0430\u0440\u0445\u0438/);

    const fallback = await assistant.handleMessage({ businessId: 'language-test', message: 'Shanba va yakshanba kunlari ham ishlaysizmi?', catalog: [], business: { name: 'Business' }, settings: {}, history: [] });
    assert.equal(fallback.mode, 'fallback');
    assert.equal(fallback.language, 'uz');
    assert.match(fallback.response, /AI yordamchimiz/);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
