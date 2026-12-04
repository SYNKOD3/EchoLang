import { describe, expect, it } from 'vitest';
import { providerDetail, ProviderError } from '../lib/providers/errors';
import { createProxyTranslator, isFormatError, memoryFormatCache, proxyBases } from '../lib/providers/translate/proxy';
import { headersOf, jsonResponse, noSleep, queueFetch, textResponse } from './helpers';

const chat = (content: string) => jsonResponse({ choices: [{ message: { content } }] });
const claude = (text: string) => jsonResponse({ content: [{ type: 'text', text }] });
const input = { text: 'Hello', from: 'en' as const, to: 'pt' };

function proxy(model: string, f: ReturnType<typeof queueFetch>, formats = memoryFormatCache()) {
  return {
    formats,
    tr: createProxyTranslator({ baseUrl: 'https://tokens.example.com/v1/', apiKey: 'pk', model, formats, fetchImpl: f, sleep: noSleep }),
  };
}

describe('proxy translator', () => {
  it('normalizes the base URL for both formats', () => {
    expect(proxyBases('https://x.com/v1/')).toEqual({ openai: 'https://x.com/v1', anthropic: 'https://x.com' });
    expect(proxyBases('https://x.com')).toEqual({ openai: 'https://x.com/v1', anthropic: 'https://x.com' });
  });

  it('tries the OpenAI format first for GPT-like models and remembers it', async () => {
    const f = queueFetch(chat('Olá'), chat('Tchau'));
    const { tr, formats } = proxy('gpt-5-mini', f);
    expect(await tr.translate(input)).toBe('Olá');
    expect(f.mock.calls[0][0]).toBe('https://tokens.example.com/v1/chat/completions');
    expect(headersOf(f.mock.calls[0][1]).authorization).toBe('Bearer pk');
    expect(await formats.get('https://tokens.example.com/v1|gpt-5-mini')).toBe('openai');
    expect(await tr.translate({ ...input, text: 'Bye' })).toBe('Tchau');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('tries the Anthropic format first for claude-* models', async () => {
    const f = queueFetch(claude('Olá'));
    const { tr, formats } = proxy('claude-sonnet-5-5', f);
    expect(await tr.translate(input)).toBe('Olá');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://tokens.example.com/v1/messages');
    expect(headersOf(init)['x-api-key']).toBe('pk');
    expect(headersOf(init).authorization).toBe('Bearer pk');
    expect(await formats.get('https://tokens.example.com/v1|claude-sonnet-5-5')).toBe('anthropic');
  });

  it('falls back to the other format on a route error', async () => {
    const f = queueFetch(textResponse('Not Found', 404), claude('Olá'));
    const { tr, formats } = proxy('some-model', f);
    expect(await tr.translate(input)).toBe('Olá');
    expect(await formats.get('https://tokens.example.com/v1|some-model')).toBe('anthropic');
  });

  it('re-detects when a remembered format stops working', async () => {
    const formats = memoryFormatCache();
    await formats.set('https://tokens.example.com/v1|m', 'openai');
    const f = queueFetch(textResponse('no route', 404), claude('Olá'));
    const { tr } = proxy('m', f, formats);
    expect(await tr.translate(input)).toBe('Olá');
    expect(await formats.get('https://tokens.example.com/v1|m')).toBe('anthropic');
  });

  it('does not treat auth or credit errors as a format problem', async () => {
    const f = queueFetch(jsonResponse({ error: { message: 'invalid api key' } }, 401));
    const { tr } = proxy('gpt-5-mini', f);
    await expect(tr.translate(input)).rejects.toMatchObject({ kind: 'auth', provider: 'proxy' });
    expect(f).toHaveBeenCalledOnce();
  });

  it('requires URL, key and model', async () => {
    const tr = createProxyTranslator({ baseUrl: '', apiKey: 'k', model: 'm', formats: memoryFormatCache() });
    await expect(tr.translate(input)).rejects.toMatchObject({ kind: 'not_configured', provider: 'proxy' });
  });

  it('classifies format errors', () => {
    expect(isFormatError(new ProviderError('bad_response', 'proxy', 'translate', 'x', 404))).toBe(true);
    expect(isFormatError(new ProviderError('bad_response', 'proxy', 'translate', 'proxy HTTP 400: unknown field "system"', 400))).toBe(true);
    expect(isFormatError(new ProviderError('auth', 'proxy', 'translate', 'x', 401))).toBe(false);
    expect(isFormatError(new ProviderError('quota', 'proxy', 'translate', 'x', 402))).toBe(false);
  });
});

describe('providerDetail', () => {
  it('extracts the provider message from an HTTP error', () => {
    const body = JSON.stringify({
      detail: { status: 'missing_permissions', message: 'The API key you used is missing the permission voices_read to execute this operation.' },
    });
    expect(providerDetail(`elevenlabs HTTP 401: ${body}`)).toBe(
      'The API key you used is missing the permission voices_read to execute this operation.',
    );
    expect(providerDetail('openai HTTP 401: {"error":{"message":"Incorrect API key provided"}}')).toBe('Incorrect API key provided');
    expect(providerDetail('x HTTP 401: {"detail":"Invalid token"}')).toBe('Invalid token');
    expect(providerDetail('x HTTP 403: Forbidden')).toBe('Forbidden');
    expect(providerDetail('x HTTP 500: <html><body>oops</body></html>')).toBeNull();
    expect(providerDetail('no http prefix')).toBeNull();
  });
});

describe('error detail survives long bodies', () => {
  it('keeps the provider message even when the JSON body is longer than 300 chars', async () => {
    const { request } = await import('../lib/providers/http');
    const message = 'Unusual activity detected. Free Tier usage disabled. If you are using a proxy/VPN you might need to purchase a Paid Plan.';
    const body = JSON.stringify({ detail: { status: 'detected_unusual_activity', message, extra: 'x'.repeat(400) } });
    const f = queueFetch(new Response(body, { status: 401 }));
    const err = await request('https://api.elevenlabs.io/v1/voices', {}, { provider: 'elevenlabs', stage: 'list', fetchImpl: f }).catch((e) => e);
    expect(err).toMatchObject({ kind: 'auth', status: 401 });
    expect(providerDetail(err.message)).toBe(message);
  });
});
