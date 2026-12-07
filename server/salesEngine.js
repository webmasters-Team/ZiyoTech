import { GoogleGenAI } from '@google/genai';

import { formatBusinessFacts } from './businessProfile.js';
import { parseBusinessProfile } from './businessProfile.js';

const DEMO_PRODUCTS = [
  { id: 'phone-1', name: 'Samsung Galaxy A35', category: 'smartphone', price: 3300000, currency: 'UZS', stock: 12, description: 'Balanced smartphone with strong camera and battery' },
  { id: 'phone-2', name: 'Tecno Camon 30', category: 'smartphone', price: 2750000, currency: 'UZS', stock: 9, description: 'Camera-focused smartphone with premium photo results' },
  { id: 'phone-3', name: 'Realme C75', category: 'smartphone', price: 2100000, currency: 'UZS', stock: 18, description: 'Affordable everyday smartphone with solid performance' },
  { id: 'watch-1', name: 'Xiaomi Smart Watch', category: 'wearable', price: 980000, currency: 'UZS', stock: 22, description: 'Smart watch for fitness and notifications' },
  { id: 'earbuds-1', name: 'Noise Buds X', category: 'audio', price: 640000, currency: 'UZS', stock: 27, description: 'Wireless earbuds with rich sound and long battery life' },
];

const GEMINI_API_TIMEOUT_MS = 30000;
const GEMINI_FETCH_TIMEOUT_MS = 4500;
const GEMINI_MAX_RETRIES = 1;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_RETRY_BUDGET_MS = 1000;

function formatMoney(amount, currency = 'UZS') {
  return `${new Intl.NumberFormat('uz-UZ').format(amount)} ${currency}`;
}

function formatCatalogPrice(product) {
  return product.discounted_price === null || product.discounted_price === undefined
    ? formatMoney(product.price, product.currency)
    : `${formatMoney(product.discounted_price, product.currency)} (discounted; regular ${formatMoney(product.price, product.currency)})`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createFastGeminiFetch(timeoutMs = GEMINI_FETCH_TIMEOUT_MS) {
  return (input, init = {}) => {
    const requestSignal = init.signal || (input instanceof Request ? input.signal : undefined);
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    return globalThis.fetch(input, { ...init, signal });
  };
}

const LANGUAGE_NAMES = {
  en: 'English', uz: 'Uzbek (Latin script)', 'uz-Cyrl': 'Uzbek (Cyrillic script)',
  ru: 'Russian', tr: 'Turkish', es: 'Spanish', fr: 'French', de: 'German',
  ar: 'Arabic', hi: 'Hindi', zh: 'Chinese', ja: 'Japanese', ko: 'Korean',
};

function normalizeLanguageText(value = '') {
  return String(value).toLocaleLowerCase().replace(/[ʻʼ‘’`´]/g, "'").normalize('NFC');
}

function explicitLanguageRequest(text) {
  const patterns = [
    ['uz-Cyrl', /(?:узбекча|ўзбек тилида|ўзбекчада|узбек тилида|o'zbek(?:cha)?\s+(?:tilida|javob)|in uzbek(?:ian)?(?:\s+cyrillic)?)/i],
    ['uz', /(?:o'zbek(?:cha)?|uzbek(?:ian)?)(?:\s+(?:tilida|language|please))?|(?:answer|reply|respond|speak|write)\s+(?:to me\s+)?in uzbek/i],
    ['ru', /(?:по-русски|на русском(?: языке)?|рус тилида|rus\s+tilida|in russian|answer in russian)/i],
    ['en', /(?:по-английски|на английском(?: языке)?|ingliz\s+tilida|in english|answer in english)/i],
    ['tr', /(?:по-турецки|на турецком|türkçe(?: konuş)?|in turkish)/i],
    ['es', /(?:en español|in spanish|по-испански)/i],
    ['fr', /(?:en français|in french|по-французски)/i],
    ['de', /(?:auf deutsch|in german|по-немецки)/i],
    ['ar', /(?:بالعربية|in arabic)/i],
    ['hi', /(?:हिन्दी में|in hindi)/i],
    ['zh', /(?:用中文|in chinese)/i],
    ['ja', /(?:日本語で|in japanese)/i],
    ['ko', /(?:한국어로|in korean)/i],
  ];
  return patterns.find(([, pattern]) => pattern.test(text))?.[0] || null;
}

function detectMessageLanguage(message = '') {
  const text = normalizeLanguageText(message).trim();
  if (!text) return null;

  const explicit = explicitLanguageRequest(text);
  if (explicit) return explicit;

  const uzbekCyrillicWords = /(?:^|\s)(?:иш|вақт|вақти|вақтингиз|қандай|қанча|ҳам|кун|кунлари|шанба|якшанба|ишлайсизми|ишлайсиз|бўладими|бўлса|йўқ|ҳа|нарх|нархи|маҳсулот|расм|сурат|кўрсат|юбор)\p{L}*(?:\s|$|[?!.,])|(?:^|\s)(?:хизмат|хизматлар|раҳмат|рахмат|салом|илтимос|яхши|сиз|билан|боғлансам)(?:\s|$|[?!.,])/u;
  if (/[ўқғҳ]/u.test(text) || uzbekCyrillicWords.test(text)) return 'uz-Cyrl';

  const uzbekLatinWords = /(?:^|\s)(?:mahsulot|rasm|surat|yubor|ko['’]?rsat)\p{L}*(?:\s|$|[?!.,])|(?:^|\s)(?:salom|assalomu|alaykum|qanday|qancha|shanba|yakshanba|kunlari|ham|ishlaysizmi|ishlaysiz|ishlash|ishlaymiz|vaqt|vaqtingiz|narx|narxi|xizmat|xizmatlar|rahmat|siz|bilan|bog'lansam|bo'ladimi|bo'lsa|yo'q|ha|qayerda|qachon|iltimos|yordam)(?:\s|$|[?!.,])/u;
  if (/\b(?:o'[a-z]+|g'[a-z]+)\b/u.test(text) || uzbekLatinWords.test(text)) return 'uz';

  if (/[\u3040-\u30ff]/u.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/u.test(text)) return 'ko';
  if (/[\u4e00-\u9fff]/u.test(text)) return 'zh';
  if (/[\u0600-\u06ff]/u.test(text)) return 'ar';
  if (/[\u0900-\u097f]/u.test(text)) return 'hi';

  const words = text.match(/[\p{L}]+/gu) || [];
  const has = (terms) => terms.some((term) => words.includes(term));
  if (has(['спасибо', 'здравствуйте', 'привет', 'какие', 'услуги', 'предлагаете', 'работаете', 'график', 'можно', 'сколько', 'цена', 'компания'])) return 'ru';
  if (has(['hello', 'hi', 'the', 'what', 'are', 'your', 'how', 'can', 'you', 'thank', 'thanks', 'please', 'company', 'contact', 'hours', 'do', 'does', 'is'])) return 'en';
  if (has(['merhaba', 'nasıl', 'hangi', 'teşekkür', 'mısınız', 'misiniz', 'çalışıyor', 'şirket'])) return 'tr';
  if (has(['hola', 'gracias', 'cómo', 'qué', 'horario', 'empresa', 'contactar'])) return 'es';
  if (has(['bonjour', 'merci', 'comment', 'quels', 'horaires', 'entreprise'])) return 'fr';
  if (has(['hallo', 'danke', 'wie', 'welche', 'öffnungszeiten', 'unternehmen'])) return 'de';
  if (/\p{Script=Cyrillic}/u.test(text)) return 'ru';
  return null;
}

function detectCustomerLanguage(message = '', history = []) {
  const current = detectMessageLanguage(message);
  if (current) return current;
  for (const entry of [...(history || [])].reverse()) {
    if (entry.role !== 'customer') continue;
    const previous = detectMessageLanguage(entry.text || '');
    if (previous) return previous;
  }
  return 'en';
}

function isUzbek(language) {
  return language === 'uz' || language === 'uz-Cyrl';
}

function isSupportedDeterministicLanguage(language) {
  return isUzbek(language) || language === 'ru' || language === 'en';
}

function transliterateUzbekLatinWord(word) {
  if (/^[A-Z]{2,5}$/.test(word)) return word;
  const capitalized = /^[A-Z]/.test(word);
  let value = word.toLowerCase().replace(/[ʻʼ‘’`´]/g, "'");
  const replacements = [
    [/o'/g, 'ў'], [/g'/g, 'ғ'], [/sh/g, 'ш'], [/ch/g, 'ч'], [/ng/g, 'нг'],
    [/yo/g, 'ё'], [/yu/g, 'ю'], [/ya/g, 'я'], [/ye/g, 'е'],
  ];
  for (const [pattern, replacement] of replacements) value = value.replace(pattern, replacement);
  value = value.replace(/[a-z']/g, (letter) => ({
    a: 'а', b: 'б', c: 'ц', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и',
    j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р',
    s: 'с', t: 'т', u: 'у', v: 'в', w: 'ў', x: 'х', y: 'й', z: 'з', "'": '',
  })[letter] || letter);
  return capitalized ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : value;
}

function normalizeUzbekCyrillicScript(text = '', protectedTerms = []) {
  const placeholders = [];
  let value = String(text).replace(/https?:\/\/[^\s<>()]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|@[A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?/gi, (term) => {
    const marker = `\uE000${placeholders.length}\uE001`;
    placeholders.push(term);
    return marker;
  });
  for (const term of [...new Set(protectedTerms.filter((item) => typeof item === 'string' && item.trim()))].sort((left, right) => right.length - left.length)) {
    const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    value = value.replace(new RegExp(escapedTerm, 'gi'), () => {
      const marker = `\uE000${placeholders.length}\uE001`;
      placeholders.push(term);
      return marker;
    });
  }
  value = value.replace(/[A-Za-zʻʼ‘’`´']+/g, transliterateUzbekLatinWord);
  return value.replace(/\uE000(\d+)\uE001/g, (_match, index) => placeholders[Number(index)] || '');
}

function localizeCatalogStock(product, language) {
  if (isUzbek(language)) {
    if (language === 'uz-Cyrl') return Number(product.stock) > 0 ? `омборда ${product.stock} дона` : 'ҳозирча мавжуд эмас';
    return Number(product.stock) > 0 ? `mavjud: ${product.stock} dona` : 'hozircha mavjud emas';
  }
  if (language === 'ru') return Number(product.stock) > 0 ? `в наличии: ${product.stock} шт.` : 'сейчас нет в наличии';
  return Number(product.stock) > 0 ? `${product.stock} in stock` : 'out of stock';
}

function extractRetryAfterHint(error) {
  const message = `${error?.message || ''} ${error?.details?.message || ''}`.trim();
  const match = message.match(/retry in\s+([0-9hmsd. ]+)/i);
  if (match) return match[1].trim();

  const header = error?.retryAfter || error?.details?.retryAfter;
  if (header) return String(header);

  return null;
}

function isQuotaExceededError(error) {
  const message = `${error?.message || ''} ${error?.toString?.() || ''}`.toLowerCase();
  return /quota.{0,32}(exceeded|exhausted)|exceeded.{0,32}quota|daily limit|free tier.{0,32}(limit|exhausted)|resource[_ ]has[_ ]been[_ ]exhausted/i.test(message);
}

function buildTemporaryUnavailableMessage({ language, productList }) {
  const messages = {
    uz: `Salom! AI yordamchimiz hozir vaqtincha javob bera olmayapti. Iltimos, birozdan keyin qayta urinib ko'ring. Hozirda katalogda quyidagi mahsulotlar bor:\n\n${productList}`,
    'uz-Cyrl': `Ассалому алайкум! AI ёрдамчимиз вақтинча жавоб бера олмаяпти. Илтимос, бироздан кейин қайта уриниб кўринг. Ҳозир каталогимизда қуйидаги маҳсулотлар бор:\n\n${productList}`,
    ru: `Здравствуйте! Наш ИИ-помощник временно недоступен. Пожалуйста, попробуйте немного позже. Сейчас в каталоге указаны такие товары:\n\n${productList}`,
    en: `Our AI assistant is temporarily unavailable. Please try again shortly. These are the products currently listed:\n\n${productList}`,
  };

  return messages[language] || messages.en;
}

function buildQuotaExceededMessage(language, retryAfterHint) {
  const retryText = {
    uz: retryAfterHint ? ` ${retryAfterHint} dan keyin qayta urinib ko'ring.` : " Birozdan keyin qayta urinib ko'ring.",
    'uz-Cyrl': retryAfterHint ? ` ${retryAfterHint} дан кейин қайта уриниб кўринг.` : ' Бироздан кейин қайта уриниб кўринг.',
    ru: retryAfterHint ? ` Повторите попытку через ${retryAfterHint}.` : ' Попробуйте немного позже.',
    en: retryAfterHint ? ` Please try again after ${retryAfterHint}.` : ' Please try again shortly.',
  }[language] || ' Please try again shortly.';

  const messages = {
    uz: `AI yordamchimiz so'rovlar limiti vaqtincha tugadi.${retryText}`,
    'uz-Cyrl': `AI ёрдамчимиз сўровлар лимити вақтинча тугади.${retryText}`,
    ru: `Лимит запросов AI-помощника временно исчерпан.${retryText}`,
    en: `The AI assistant has temporarily reached its request limit.${retryText}`,
  };

  return messages[language] || messages.en;
}

function isRetryableGeminiError(error) {
  const status = Number(error?.status || error?.code || error?.details?.status || 0);
  const message = `${error?.message || ''} ${error?.toString?.() || ''}`.toLowerCase();
  if ([400, 401, 403, 404, 422].includes(status)) return false;
  return !isQuotaExceededError(error) && ([408, 429, 500, 502, 503, 504].includes(status)
    || error?.timeout === true
    || /timeout|aborted/i.test(`${error?.name || ''} ${error?.cause?.name || ''}`)
    || ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNREFUSED'].includes(String(error?.code || ''))
    || message.includes('unavailable') || message.includes('overloaded') || message.includes('rate limit'));
}

function logGeminiError({ stage, error, model, attempt, elapsedMs, retryable }) {
  const rawStatus = Number(error?.status || error?.details?.status || 0);
  const status = rawStatus >= 100 && rawStatus <= 599 ? rawStatus : undefined;
  const code = /^[A-Za-z0-9_-]{1,32}$/.test(String(error?.code || '')) ? String(error.code) : undefined;
  const name = ['Error', 'TypeError', 'TimeoutError', 'AbortError', 'FetchError'].includes(error?.name) ? error.name : 'Error';
  console.warn('[Gemini]', JSON.stringify({
    stage,
    model,
    attempt,
    elapsedMs,
    retryable,
    status,
    code,
    name,
  }));
}

function normalizeProductCategory(category) {
  const normalized = normalizeLanguageText(category).trim().replace(/\s+/g, ' ');
  const singular = normalized.endsWith('s') ? normalized.slice(0, -1) : normalized;
  return ({ phone: 'smartphone', mobile: 'smartphone', cellphone: 'smartphone' })[singular] || singular;
}

function productNameMentioned(product, searchText) {
  const tokens = String(product.name || '').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const distinctiveTokens = [...new Set(tokens.filter((token) => token.length >= 3 || /\d/.test(token)))];
  const matched = distinctiveTokens.filter((token) => searchText.includes(token));
  if (matched.length >= 2) return true;
  return matched.some((token) => /\d/.test(token))
    && matched.some((token) => !/\d/.test(token) && token.length >= 4);
}

function findRelevantProducts(products, userMessage, history = []) {
  const currentText = normalizeLanguageText(userMessage);
  const recentContext = (history || []).slice(-2).map((entry) => String(entry.text || '')).join(' ');
  const text = normalizeLanguageText(`${userMessage} ${recentContext}`);
  const budgetMatch = currentText.match(/(\d{1,3}(?:\s?\d{3})*)\s*(?:so['â€™]m|sum|uzs|summa)/i);
  const budgetValue = budgetMatch ? Number(budgetMatch[1].replace(/\s+/g, '')) : null;

  const categoryHints = {
    smartphone: ['telefon', 'phone', 'smartphone', 'smartfon', 'model'],
    wearable: ['watch', 'soat', 'smart watch'],
    audio: ['earbuds', 'quloqchin', 'earphone', 'headphones'],
  };

  let preferredCategory = null;
  for (const [category, hints] of Object.entries(categoryHints)) {
    if (hints.some((hint) => text.includes(hint))) {
      preferredCategory = category;
      break;
    }
  }

  const catalog = products || [];
  const namedProducts = catalog.filter((product) => productNameMentioned(product, text));
  const candidates = namedProducts.length ? namedProducts : catalog;
  let filtered = candidates.filter((product) => {
    if (!namedProducts.length && preferredCategory && normalizeProductCategory(product.category) !== normalizeProductCategory(preferredCategory)) return false;
    if (budgetValue && product.price > budgetValue) return false;
    return true;
  });

  return filtered.slice(0, 3);
}

function buildCatalogReply({ message, contextText = '', catalog, language, productList }) {
  const text = normalizeLanguageText(`${message || ''} ${contextText}`);
  const productMatches = (catalog || []).filter((product) => productNameMentioned(product, text));

  if (!isSupportedDeterministicLanguage(language)) return null;
  const wantsCatalog = /(catalog|catalogue|mahsulotlar|маҳсулотлар|маҳсулот|товар|каталог|products?|product list|what do you sell|what are you selling|qanday mahsulot|қандай маҳсулот|какие товары)/iu.test(message || '');
  const asksPrice = /(narx|narxi|нарх|нархи|price|cost|qiymat|қиймат|стоимость|цена|сколько|қанча|qanch|how much)/iu.test(message || '');
  const asksStock = /(bor|бор|mavjud|мавжуд|qoldiq|қолдиқ|остаток|есть|available|stock|in stock|sold)/iu.test(message || '');
  if (wantsCatalog && productList) {
    const messages = {
      uz: `Katalogda quyidagi mahsulotlar ko'rsatilgan (har birining holati quyida):\n\n${productList}`,
      'uz-Cyrl': `Каталогда қуйидаги маҳсулотлар кўрсатилган (ҳолати ҳар бири ёнида):\n\n${productList}`,
      ru: `В каталоге указаны следующие товары (статус каждого приведён рядом):\n\n${productList}`,
      en: `These products are listed in the catalog (see each item's availability below):\n\n${productList}`,
    };
    return messages[language] || messages.en;
  }

  if (asksPrice || asksStock) {
    if (productMatches.length) {
      const product = productMatches[0];
      const discounted = product.discounted_price !== null && product.discounted_price !== undefined;
      const price = discounted ? product.discounted_price : product.price;
      const messages = {
        uz: `${product.name} narxi ${formatMoney(price, product.currency)}${discounted ? ` (chegirmadagi narx; odatdagi narx ${formatMoney(product.price, product.currency)})` : ''}. ${product.stock > 0 ? `Qoldiq: ${product.stock} dona.` : 'Hozirda mavjud emas.'}`,
        'uz-Cyrl': `${product.name} нархи ${formatMoney(price, product.currency)}${discounted ? ` (чегирма нархи; одатда ${formatMoney(product.price, product.currency)})` : ''}. ${product.stock > 0 ? `Қолдиқ: ${product.stock} дона.` : 'Ҳозирда мавжуд эмас.'}`,
        ru: `${product.name} стоит ${formatMoney(price, product.currency)}${discounted ? ` (цена со скидкой; обычная цена ${formatMoney(product.price, product.currency)})` : ''}. ${product.stock > 0 ? `В наличии: ${product.stock} шт.` : 'Сейчас нет в наличии.'}`,
        en: `${product.name} costs ${formatMoney(price, product.currency)}${discounted ? ` (discounted; regular price ${formatMoney(product.price, product.currency)})` : ''}. ${product.stock > 0 ? `In stock: ${product.stock} units.` : 'Currently out of stock.'}`,
      };
      return messages[language] || messages.en;
    }

    if (!productList) return null;
    const captions = {
      uz: `Mahsulotlar narxi va mavjudligi:\n\n${productList}`,
      'uz-Cyrl': `Маҳсулотлар нархи ва мавжудлиги:\n\n${productList}`,
      ru: `Цены и наличие товаров:\n\n${productList}`,
      en: `Product prices and availability:\n\n${productList}`,
    };
    return captions[language] || null;
  }

  return null;
}

export function createSalesAssistant({ aiClient, delayFn = delay, randomFn = Math.random, fetchTimeoutMs = GEMINI_FETCH_TIMEOUT_MS } = {}) {
  const ai = aiClient || new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || '',
    httpOptions: {
      timeout: GEMINI_API_TIMEOUT_MS,
      retryOptions: { attempts: 1 },
      fetch: createFastGeminiFetch(fetchTimeoutMs),
    },
  });

  const getBusinessContext = (businessId = 'demo-business', business = {}, channel = 'telegram') => ({
    name: business.name || (businessId === 'demo-business' ? 'Malditaia' : businessId),
    language: business.language || ['uz', 'ru', 'en'],
    channels: [channel],
    salesGoal: 'Recommend real catalog products, answer pricing questions accurately, and collect leads',
  });

  const getCatalog = () => DEMO_PRODUCTS;

  async function generateWithRetry({ model, systemPrompt, prompt, config }) {
    let lastError;

    for (let attempt = 0; attempt <= GEMINI_MAX_RETRIES; attempt += 1) {
      const startedAt = Date.now();
      try {
        const result = await ai.models.generateContent({
          model,
          contents: `${systemPrompt}\n\n${prompt}`,
          config,
        });

        const elapsedMs = Date.now() - startedAt;
        console.info('[Gemini] response ok', JSON.stringify({ model, attempt: attempt + 1, elapsedMs }));
        return result;
      } catch (error) {
        const elapsedMs = Date.now() - startedAt;
        lastError = error;

        if (isQuotaExceededError(error)) {
          throw Object.assign(error, { quotaExceeded: true, retryAfter: extractRetryAfterHint(error) });
        }

        const retryable = isRetryableGeminiError(error) || error?.timeout === true;

        logGeminiError({
          stage: 'generateContent',
          error,
          model,
          attempt: attempt + 1,
          elapsedMs,
          retryable,
        });

        if (!retryable || attempt >= GEMINI_MAX_RETRIES || elapsedMs >= GEMINI_RETRY_BUDGET_MS) {
          throw error;
        }

        const backoffMs = Math.min(400, Math.round((150 * (2 ** attempt)) * (0.8 + (randomFn() * 0.4))));
        console.warn('[Gemini] retrying request', JSON.stringify({ model, attempt: attempt + 1, backoffMs }));
        await delayFn(backoffMs);
      }
    }

    throw lastError;
  }

  async function handleMessage({ businessId, customerName, channel, message, catalog = [], business = {}, settings = {}, history = [] }) {
    const customerLanguage = detectCustomerLanguage(message, history);
    const productCatalogRequested = /(what products(?: do you have| are available)?|what do you sell|what(?:'s| is) for sale|product list|sotuvda\s+nima\s*lar?\s+bor|nimalar\s+bor|сотувда\s+нима\s*лар?\s+бор|нималар\s+бор|qanday mahsulot|қандай маҳсулот|какие товары|каталог)/iu.test(message || '');
    const productPhotoRequested = productCatalogRequested || /(photo|photos|picture|pictures|image|images|show me|send me|rasm|rasmlar|surat|suratlar|ko['’]?rsat|расм|сурат|кўрсат|покаж|фото|фотограф|картинк|изображени)/iu.test(message || '');
    const productVideoRequested = /(video|videos|clip|demo|demonstration|videoni|videosini|videolar|видео|ролик|демонстраци|намойиш|видеосини)/iu.test(message || '');
    const businessProfile = parseBusinessProfile(settings.business_profile_json ?? settings.businessProfile);
    const relevantProducts = findRelevantProducts(catalog, message, history);
    const productList = relevantProducts
      .map((product) => `${product.name} — ${formatCatalogPrice(product)} (${localizeCatalogStock(product, customerLanguage)}; ${product.description || 'no additional description'})`)
      .join('\n');

    const quickCatalogReply = buildCatalogReply({
      message,
      contextText: (history || []).slice(-2).map((entry) => entry.text || '').join(' '),
      catalog: relevantProducts.length ? relevantProducts : catalog,
      language: customerLanguage,
      productList,
    });

    if (quickCatalogReply) {
      return {
        success: true,
        mode: 'catalog',
        language: customerLanguage,
        business: getBusinessContext(businessId, business, channel),
        response: quickCatalogReply,
        products: relevantProducts,
        productPhotoRequested,
        productVideoRequested,
        leadRequired: false,
      };
    }

    if (productPhotoRequested || productVideoRequested) {
      const mediaResponse = relevantProducts.length
        ? ({
          uz: productVideoRequested ? 'Tanlangan mahsulot uchun yuklangan videoni tekshirib, mavjud bo‘lsa yuboraman.' : 'Mana mos mahsulot. Yuklangan rasmini yuboryapman.',
          'uz-Cyrl': productVideoRequested ? 'Танланган маҳсулот учун юкланган видеони текшириб, мавжуд бўлса юбораман.' : 'Мана мос маҳсулот. Юкланган расмини юборяпман.',
          ru: productVideoRequested ? 'Проверю, загружено ли видео этого товара, и отправлю его, если оно есть.' : 'Нашёл подходящий товар. Отправляю его загруженное фото.',
          en: productVideoRequested ? 'I’ll check for an uploaded video of this product and send it if available.' : 'I found the matching product and am sending its uploaded photo.',
        }[customerLanguage] || (productVideoRequested ? 'I’ll check for an uploaded product video.' : 'I’m sending the uploaded product photo.'))
        : catalog.length
          ? ({ uz: 'Qaysi mahsulotni nazarda tutyapsiz? Nomini yozing, yuklangan rasm yoki videosini tekshiraman.', 'uz-Cyrl': 'Қайси маҳсулотни назарда тутяпсиз? Номини ёзинг, юкланган расм ёки видеосини текшираман.', ru: 'Уточните, пожалуйста, какой именно товар вас интересует, и я проверю его фото или видео.', en: 'Which product do you mean? Tell me its name and I’ll check its uploaded photo or video.' }[customerLanguage] || 'Please specify the product so I can check its uploaded media.')
          : ({ uz: 'Hozir bu biznes katalogida mahsulotlar ko‘rsatilmagan.', 'uz-Cyrl': 'Ҳозир бу бизнес каталогига маҳсулотлар киритилмаган.', ru: 'В каталоге этого бизнеса пока нет товаров.', en: 'There are no products listed in this business catalog yet.' }[customerLanguage] || 'There are no products listed in this business catalog yet.');
      return {
        success: true,
        mode: 'catalog',
        language: customerLanguage,
        business: getBusinessContext(businessId, business, channel),
        response: mediaResponse,
        products: relevantProducts,
        productPhotoRequested,
        productVideoRequested,
        leadRequired: false,
      };
    }

    const businessName = business.name || (businessId === 'demo-business' ? 'Malditaia' : 'this business');
    const businessKnowledge = [
      formatBusinessFacts({ business, settings, profile: businessProfile }),
      `Supported languages: ${settings.supported_languages || settings.supportedLanguages || business.language || 'Not provided.'}`,
      `Human handover instructions: ${settings.human_handoff || settings.humanHandoff || 'Do not claim a human has been contacted unless that happened.'}`,
    ].join('\n');
    const recentHistory = (history || []).slice(-4).map((entry) => `${entry.role === 'customer' ? 'Customer' : 'Assistant'}: ${entry.text}`).join('\n');
    const catalogText = (catalog || []).slice(0, 30).map((product) => `${product.name} — ${formatCatalogPrice(product)} (${localizeCatalogStock(product, customerLanguage)}; ${product.description || 'no additional description'})`).join('\n');
    const languageName = LANGUAGE_NAMES[customerLanguage] || customerLanguage;
    const scriptRule = customerLanguage === 'uz-Cyrl'
      ? 'Write the entire response in Uzbek using Cyrillic script. Do not transliterate Uzbek into Latin script.'
      : customerLanguage === 'uz'
        ? 'Write Uzbek in Latin script.'
        : '';
    const systemPrompt = `You are ${businessName}'s professional sales assistant. Answer the customer's latest question directly, naturally, concisely, and professionally in ${languageName}. ${scriptRule} This language directive is determined from the latest customer message and takes priority over older assistant replies. If the customer switches language, switch immediately; follow any explicit language request. Use earlier customer messages only to infer language for a very short ambiguous turn. Avoid repeated greetings, repeating the customer's name, and adding the same generic follow-up question after every answer. First identify what the customer is asking, then answer that topic using only the relevant configured facts below. For a working-hours question, treat structured day statuses as authoritative: only entries marked open or closed are confirmed and every not-specified day is unknown. If there are no structured day entries, use only days explicitly named in the legacy schedule note; hours without a named day do not confirm any day's availability. Never infer that the business operates daily or is closed on weekends. For a contact question, provide only the configured contact methods; if a method is marked 'not provided', say that contact detail is not available and do not substitute working hours or unrelated facts. Do not invent or substitute products, services, prices, stock, discounts, contact details, opening days, schedules, delivery terms, payment methods, or policies. Keep products and services distinct: use the product catalog for products, and the configured products-and-services description for services. If catalog data is absent, say so only when the customer asks about products; continue answering general questions and configured service questions. Respect business-specific sales instructions unless they conflict with accuracy or the customer's explicit language request.\n${businessKnowledge}`;
    const prompt = `Customer name: ${customerName}\nRequired response language: ${languageName}\nBusiness: ${businessName}\nChannel: ${channel}\nRecent conversation:\n${recentHistory || 'No earlier messages.'}\nCustomer message (language of this message has priority): ${message}\nBusiness catalog:\n${catalogText || 'No products are currently listed.'}`;

    if (!process.env.GEMINI_API_KEY) {
      return {
        success: true,
        mode: 'demo',
        language: customerLanguage,
        business: getBusinessContext(businessId, business, channel),
        response: productList
          ? ({ uz: `Yordam beraman. Katalogda quyidagi mahsulotlar bor:\n\n${productList}`, 'uz-Cyrl': `Ёрдам бераман. Каталогда қуйидаги маҳсулотлар бор:\n\n${productList}`, ru: `Я помогу. В каталоге указаны следующие товары:\n\n${productList}`, en: `I can help. These products are listed:\n\n${productList}` }[customerLanguage] || `I can help. These products are listed:\n\n${productList}`)
          : ({ uz: `${businessName} haqida yordam beraman. Hozircha katalogda mahsulotlar ko'rsatilmagan, lekin umumiy savollaringizga javob beraman.`, 'uz-Cyrl': `${businessName} бўйича ёрдам бераман. Ҳозирча каталогда маҳсулотлар кўрсатилмаган, аммо умумий саволларингизга жавоб бераман.`, ru: `Я помогу по вопросам о ${businessName}. Сейчас товары в каталоге не указаны, но я отвечу на общие вопросы.`, en: `I can help with ${businessName}. No products are listed yet, but I can answer general questions.` }[customerLanguage] || `I can help with ${businessName}. No products are listed yet, but I can answer general questions.`),
        products: relevantProducts,
        productPhotoRequested,
        productVideoRequested,
        leadRequired: false,
      };
    }

    try {
      const response = await generateWithRetry({
        model: GEMINI_MODEL,
        systemPrompt,
        prompt,
        config: { maxOutputTokens: 180, thinkingConfig: { thinkingLevel: 'low' } },
      });

      const generatedReply = response?.text?.trim();
      if (!generatedReply) throw Object.assign(new Error('Gemini returned no text content.'), { code: 'EMPTY_RESPONSE' });
      const protectedTerms = [businessName, ...(catalog || []).map((product) => product.name),
        businessProfile.contactPhone, businessProfile.contactEmail, businessProfile.contactAddress, businessProfile.contactWebsite,
        businessProfile.contactTelegramUsername ? `@${businessProfile.contactTelegramUsername}` : '',
        businessProfile.contactInstagramUsername ? `@${businessProfile.contactInstagramUsername}` : ''];
      const reply = customerLanguage === 'uz-Cyrl' ? normalizeUzbekCyrillicScript(generatedReply, protectedTerms) : generatedReply;

      return {
        success: true,
        mode: 'ai',
        language: customerLanguage,
        business: getBusinessContext(businessId, business, channel),
        response: reply,
        products: relevantProducts,
        productPhotoRequested,
        productVideoRequested,
        leadRequired: /telefon|raqam|ism|sotib|bog'lan|name|buy|purchase|номер|телефон|купить|связаться/i.test(normalizeLanguageText(message)),
      };
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const retryAfterHint = extractRetryAfterHint(error);
        console.warn('[Gemini] quota exceeded response', JSON.stringify({
          model: GEMINI_MODEL,
          retryAfter: retryAfterHint,
          businessId,
          channel,
        }));

        return {
          success: true,
          mode: 'quota',
          language: customerLanguage,
          business: getBusinessContext(businessId, business, channel),
          response: buildQuotaExceededMessage(customerLanguage, retryAfterHint),
          products: relevantProducts,
          productPhotoRequested,
          productVideoRequested,
          leadRequired: true,
          quotaExceeded: true,
        };
      }

      const fallbackResponse = catalogText
        ? buildTemporaryUnavailableMessage({ language: customerLanguage, productList: catalogText })
        : ({ uz: 'Kechirasiz, AI yordamchimiz hozir vaqtincha mavjud emas. Savolingizni saqlab oldik, tez orada yordam beramiz.', 'uz-Cyrl': 'Кечирасиз, AI ёрдамчимиз ҳозирча вақтинча мавжуд эмас. Саволингизни сақлаб олдик, тез орада ёрдам берамиз.', ru: 'Извините, AI-помощник временно недоступен. Мы сохранили ваш вопрос и скоро поможем.', en: 'Sorry, our AI assistant is temporarily unavailable. Your question has been saved, and we will help you soon.' }[customerLanguage]);

      console.error('[Gemini] final fallback used', JSON.stringify({
        model: GEMINI_MODEL,
        customerLanguage,
        businessId,
        channel,
        messageLength: message.length,
        errorCode: /^[A-Za-z0-9_-]{1,32}$/.test(String(error?.code || '')) ? String(error.code) : undefined,
        errorName: ['Error', 'TypeError', 'TimeoutError', 'AbortError', 'FetchError'].includes(error?.name) ? error.name : 'Error',
      }));

      return {
        success: true,
        mode: 'fallback',
        language: customerLanguage,
        business: getBusinessContext(businessId, business, channel),
        response: fallbackResponse,
        products: relevantProducts,
        productPhotoRequested,
        productVideoRequested,
        leadRequired: true,
      };
    }
  }

  return { handleMessage, getBusinessContext, getCatalog };
}

export { DEMO_PRODUCTS };
