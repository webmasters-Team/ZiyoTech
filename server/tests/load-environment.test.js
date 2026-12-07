import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('local Gemini configuration ignores empty duplicate assignments without exposing the key', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-env-load-'));
  const previousDirectory = process.cwd();
  const previousNodeEnv = process.env.NODE_ENV;
  const hadGeminiKey = Object.hasOwn(process.env, 'GEMINI_API_KEY');
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  try {
    await fs.writeFile(path.join(directory, '.env.supabase.local'), 'GEMINI_API_KEY=\n');
    await fs.writeFile(path.join(directory, '.env'), 'GEMINI_API_KEY=isolated-test-key\nGEMINI_API_KEY=\n');
    process.chdir(directory);
    process.env.NODE_ENV = 'development';
    process.env.GEMINI_API_KEY = '';

    const { loadEnvironment } = await import('../loadEnvironment.js');
    loadEnvironment();
    assert.equal(process.env.GEMINI_API_KEY, 'isolated-test-key');
  } finally {
    process.chdir(previousDirectory);
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (!hadGeminiKey) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
