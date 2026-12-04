import { describe, expect, it } from 'vitest';
import { listModels, suggestModel } from '../lib/providers/translate/models';
import type { Settings } from '../lib/types';
import { headersOf, jsonResponse, noSleep, queueFetch, textResponse } from './helpers';

function settings(patch: Partial<Settings['translate']>): Settings['translate'] {
  return {
    provider: 'gemini',
    gemini: { apiKey: 'gk', model: '' },
    openai: { apiKey: 'ok', model: '' },
    anthropic: { apiKey: 'ak', model: '' },
    local: { baseUrl: 'http://localhost:11434/v1', model: '', apiKey: '' },
    proxy: { baseUrl: 'https://gpt.example.site/v1', apiKey: 'pk', model: '' },
    ...patch,
  };
}

const openaiList = (...ids: string[]) => jsonResponse({ object: 'list', data: ids.map((id) => ({ id, object: 'model' })) });

describe('listModels', () => {
  it('OpenAI: lists chat models only, sorted', async () => {
    const f = queueFetch(openaiList('gpt-4.1-mini', 'text-embedding-3-small', 'whisper-1', 'gpt-5', 'tts-1', 'dall-e-3', 'gpt-4o-mini-transcribe'));
    const models = await listModels(settings({ provider: 'openai' }), { fetchImpl: f, sleep: noSleep });
    expect(models).toEqual(['gpt-4.1-mini', 'gpt-5']);
    expect(f.mock.calls[0][0]).toBe('https://api.openai.com/v1/models');
    expect(headersOf(f.mock.calls[0][1]).authorization).toBe('Bearer ok');
  });

  it('Anthropic: uses x-api-key and the browser-access header', async () => {
    const f = queueFetch(jsonResponse({ data: [{ id: 'claude-sonnet-5-5' }, { id: 'claude-haiku-5-5' }] }));
    expect(await listModels(settings({ provider: 'anthropic' }), { fetchImpl: f })).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-5']);
    const h = headersOf(f.mock.calls[0][1]);
    expect(f.mock.calls[0][0]).toBe('https://api.anthropic.com/v1/models?limit=1000');
    expect(h['x-api-key']).toBe('ak');
    expect(h['anthropic-dangerous-direct-browser-access']).toBe('true');
  });

  it('Gemini: keeps models that can generate content and strips the prefix', async () => {
    const f = queueFetch(
      jsonResponse({
        models: [
          { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
        ],
      }),
    );
    expect(await listModels(settings({ provider: 'gemini' }), { fetchImpl: f })).toEqual(['gemini-flash-latest']);
    expect(headersOf(f.mock.calls[0][1])['x-goog-api-key']).toBe('gk');
  });

  it('local: works without a key', async () => {
    const f = queueFetch(openaiList('llama3.1:latest'));
    expect(await listModels(settings({ provider: 'local' }), { fetchImpl: f })).toEqual(['llama3.1:latest']);
    expect(f.mock.calls[0][0]).toBe('http://localhost:11434/v1/models');
  });

  it('proxy: OpenAI-style list first', async () => {
    const f = queueFetch(openaiList('gpt-5-mini', 'claude-sonnet-5-5'));
    expect(await listModels(settings({ provider: 'proxy' }), { fetchImpl: f })).toEqual(['claude-sonnet-5-5', 'gpt-5-mini']);
    expect(f.mock.calls[0][0]).toBe('https://gpt.example.site/v1/models');
    expect(headersOf(f.mock.calls[0][1]).authorization).toBe('Bearer pk');
  });

  it('proxy: falls back to the Anthropic-style list on a route error', async () => {
    const f = queueFetch(textResponse('Not Found', 404), jsonResponse({ data: [{ id: 'claude-opus-5-5' }] }));
    expect(await listModels(settings({ provider: 'proxy' }), { fetchImpl: f })).toEqual(['claude-opus-5-5']);
    expect(f.mock.calls[1][0]).toBe('https://gpt.example.site/v1/models?limit=1000');
    expect(headersOf(f.mock.calls[1][1])['x-api-key']).toBe('pk');
  });

  it('proxy: auth errors are reported, not retried in another format', async () => {
    const f = queueFetch(jsonResponse({ error: { message: 'bad key' } }, 401));
    await expect(listModels(settings({ provider: 'proxy' }), { fetchImpl: f })).rejects.toMatchObject({ kind: 'auth', provider: 'proxy' });
    expect(f).toHaveBeenCalledOnce();
  });

  it('needs a key (or URL for local/proxy)', async () => {
    await expect(listModels(settings({ provider: 'openai', openai: { apiKey: '', model: '' } }))).rejects.toMatchObject({ kind: 'not_configured' });
    await expect(
      listModels(settings({ provider: 'proxy', proxy: { baseUrl: '', apiKey: 'k', model: '' } })),
    ).rejects.toMatchObject({ kind: 'not_configured', provider: 'proxy' });
  });
});

describe('suggestModel', () => {
  it('prefers fast, cheap chat models', () => {
    expect(suggestModel(['gpt-5', 'gpt-4.1-mini', 'claude-opus-5-5'])).toBe('gpt-4.1-mini');
    expect(suggestModel(['claude-opus-5-5', 'claude-haiku-5-5'])).toBe('claude-haiku-5-5');
    expect(suggestModel(['gemini-pro-latest', 'gemini-flash-latest'])).toBe('gemini-flash-latest');
    expect(suggestModel(['llama3.1'])).toBe('llama3.1');
    expect(suggestModel([])).toBe('');
  });
});
