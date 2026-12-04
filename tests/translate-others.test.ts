import { describe, expect, it } from 'vitest';
import { createAnthropicTranslator } from '../lib/providers/translate/anthropic';
import { createTranslator } from '../lib/providers/translate/index';
import { createOpenAITranslator } from '../lib/providers/translate/openai';
import type { Settings } from '../lib/types';
import { headersOf, jsonResponse, noSleep, queueFetch } from './helpers';

const chat = (content: string) => jsonResponse({ choices: [{ message: { content } }] });

const TRANSLATE_SETTINGS: Settings['translate'] = {
  provider: 'gemini',
  gemini: { apiKey: '', model: 'g' },
  openai: { apiKey: '', model: 'o' },
  anthropic: { apiKey: '', model: 'a' },
  local: { baseUrl: 'http://localhost:11434/v1', model: '', apiKey: '' },
  proxy: { baseUrl: '', apiKey: '', model: '' },
};

describe('openai translator', () => {
  it('calls chat/completions with bearer auth and no temperature', async () => {
    const f = queueFetch(chat('Hola'));
    const tr = createOpenAITranslator({ apiKey: 'sk', model: 'gpt-4.1-mini', fetchImpl: f, sleep: noSleep });
    expect(await tr.translate({ text: 'Hello', from: 'en', to: 'es' })).toBe('Hola');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(headersOf(init).authorization).toBe('Bearer sk');
    const body = JSON.parse(init?.body as string);
    expect(body.model).toBe('gpt-4.1-mini');
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[1]).toEqual({ role: 'user', content: '<message>\nHello\n</message>' });
    expect(body).not.toHaveProperty('temperature');
  });

  it('local mode: custom base URL, no auth header, temperature, requires model', async () => {
    const f = queueFetch(chat('Hola'));
    const tr = createOpenAITranslator({
      apiKey: '',
      model: 'llama3.1',
      baseUrl: 'http://localhost:11434/v1/',
      providerId: 'local',
      temperature: 0.2,
      fetchImpl: f,
      sleep: noSleep,
    });
    expect(await tr.translate({ text: 'Hello', from: 'auto', to: 'es' })).toBe('Hola');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    expect(headersOf(init)).not.toHaveProperty('authorization');
    expect(JSON.parse(init?.body as string).temperature).toBe(0.2);

    const noModel = createOpenAITranslator({ apiKey: '', model: '', baseUrl: 'http://x', providerId: 'local', fetchImpl: queueFetch(), sleep: noSleep });
    await expect(noModel.translate({ text: 'a', from: 'auto', to: 'es' })).rejects.toMatchObject({ kind: 'not_configured', provider: 'local' });
  });

  it('cloud mode requires an API key', async () => {
    const tr = createOpenAITranslator({ apiKey: '', model: 'm', fetchImpl: queueFetch(), sleep: noSleep });
    await expect(tr.translate({ text: 'a', from: 'auto', to: 'es' })).rejects.toMatchObject({ kind: 'not_configured', provider: 'openai' });
  });
});

describe('anthropic translator', () => {
  it('calls /v1/messages with browser-access headers', async () => {
    const f = queueFetch(jsonResponse({ content: [{ type: 'text', text: 'Bonjour' }] }));
    const tr = createAnthropicTranslator({ apiKey: 'ak', model: 'claude-haiku-5-5', fetchImpl: f, sleep: noSleep });
    expect(await tr.translate({ text: 'Hello', from: 'en', to: 'fr' })).toBe('Bonjour');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    const h = headersOf(init);
    expect(h['x-api-key']).toBe('ak');
    expect(h['anthropic-version']).toBe('2023-06-01');
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
    const body = JSON.parse(init?.body as string);
    expect(body.system).toContain('French (fr)');
    expect(body.messages).toEqual([{ role: 'user', content: '<message>\nHello\n</message>' }]);
  });
});

describe('createTranslator', () => {
  it.each(['gemini', 'openai', 'anthropic', 'local'] as const)('builds %s', (provider) => {
    expect(createTranslator({ ...TRANSLATE_SETTINGS, provider }).id).toBe(provider);
  });
});
