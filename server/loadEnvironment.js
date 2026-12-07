import dotenv from 'dotenv';
import fs from 'node:fs';

function recoverNonEmptyGeminiKeyFromDotEnv() {
  if (process.env.GEMINI_API_KEY) return;
  try {
    const contents = fs.readFileSync('.env', 'utf8').replace(
      /^\s*GEMINI_API_KEY\s*=\s*(?:""|''|#.*)?\s*$/gm,
      '',
    );
    const key = dotenv.parse(contents).GEMINI_API_KEY?.trim();
    if (key) process.env.GEMINI_API_KEY = key;
  } catch {
    // Keep startup behavior unchanged when the optional local .env is absent.
  }
}

export function loadEnvironment() {
  const managedProductionRuntime = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID)
    || process.env.NODE_ENV === 'production';

  if (!managedProductionRuntime) {
    dotenv.config({ path: '.env.supabase.local', quiet: true, override: false });
  }

  dotenv.config({ path: '.env', quiet: true, override: false });
  recoverNonEmptyGeminiKeyFromDotEnv();
}
