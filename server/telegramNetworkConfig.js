const TELEGRAM_API_HOST = 'api.telegram.org';
const GEMINI_API_HOST = 'generativelanguage.googleapis.com';

function mergeNoProxy(currentValues, host) {
  const entries = new Map();
  for (const value of currentValues) {
    for (const entry of String(value || '').split(/[;,]/)) {
      const normalized = entry.trim();
      if (normalized) entries.set(normalized.toLowerCase(), normalized);
    }
  }
  entries.set(host.toLowerCase(), host);
  return [...entries.values()].join(',');
}

export function ensureTelegramApiBypassesProxy(environment = process.env) {
  const noProxy = mergeNoProxy([environment.NO_PROXY, environment.no_proxy], TELEGRAM_API_HOST);
  environment.NO_PROXY = noProxy;
  environment.no_proxy = noProxy;
  return noProxy;
}

export function ensureGeminiApiBypassesProxy(environment = process.env) {
  const noProxy = mergeNoProxy([environment.NO_PROXY, environment.no_proxy], GEMINI_API_HOST);
  environment.NO_PROXY = noProxy;
  environment.no_proxy = noProxy;
  return noProxy;
}
