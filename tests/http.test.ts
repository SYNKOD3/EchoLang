import { describe, expect, it, vi } from 'vitest';
import { ProviderError, classifyHttpError } from '../lib/providers/errors';
import { request } from '../lib/providers/http';
import { jsonResponse, noSleep, queueFetch, textResponse } from './helpers';

describe('classifyHttpError', () => {
  it.each([
    [401, '', 'auth'],
    [402, '', 'quota'],
    [429, 'slow down', 'rate_limit'],
    [429, 'You exceeded your current quota', 'quota'],
    [529, 'overloaded', 'rate_limit'],
    [400, 'API key not valid. Please pass a valid API key.', 'auth'],
    [401, '{"detail":{"status":"quota_exceeded"}}', 'quota'],
    [400, 'Your credit balance is too low', 'quota'],
    [403, 'cross-site request refused: origin not allowed', 'cors'],
    [403, 'forbidden', 'auth'],
    [500, 'boom', 'bad_response'],
  ])('%i %s -> %s', (status, body, kind) => {
    expect(classifyHttpError(status, body)).toBe(kind);
  });
});

describe('request', () => {
  const base = { provider: 'p', stage: 'translate' as const, sleep: noSleep };

  it('returns the response when ok', async () => {
    const f = queueFetch(jsonResponse({ a: 1 }));
    const res = await request('https://x.test', { method: 'POST' }, { ...base, fetchImpl: f });
    expect(await res.json()).toEqual({ a: 1 });
    expect(f.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('retries once on rate limit and then succeeds', async () => {
    const f = queueFetch(textResponse('slow down', 429), jsonResponse({ ok: true }));
    const sleep = vi.fn(noSleep);
    const res = await request('https://x.test', {}, { ...base, fetchImpl: f, sleep });
    expect(res.ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('throws rate_limit when retries are exhausted', async () => {
    const f = queueFetch(textResponse('a', 429), textResponse('b', 429));
    await expect(request('https://x.test', {}, { ...base, fetchImpl: f })).rejects.toMatchObject({
      kind: 'rate_limit',
      provider: 'p',
      stage: 'translate',
      status: 429,
    });
  });

  it('maps 403 to cors when forbiddenMeans=cors', async () => {
    const f = queueFetch(textResponse('forbidden', 403));
    await expect(
      request('https://x.test', {}, { ...base, fetchImpl: f, forbiddenMeans: 'cors' }),
    ).rejects.toMatchObject({ kind: 'cors' });
  });

  it('maps fetch TypeError to network', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(request('https://x.test', {}, { ...base, fetchImpl: f })).rejects.toMatchObject({ kind: 'network' });
  });

  it('maps TimeoutError to timeout', async () => {
    const f = vi.fn(async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    await expect(request('https://x.test', {}, { ...base, fetchImpl: f })).rejects.toMatchObject({ kind: 'timeout' });
  });
});

describe('ProviderError', () => {
  it('round-trips through JSON', () => {
    const e = new ProviderError('quota', 'elevenlabs', 'tts', 'no credits', 402);
    const back = ProviderError.fromSerialized(JSON.parse(JSON.stringify(e)));
    expect(back).toBeInstanceOf(ProviderError);
    expect(back).toMatchObject({ kind: 'quota', provider: 'elevenlabs', stage: 'tts', status: 402, message: 'no credits' });
  });
});
