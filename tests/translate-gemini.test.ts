import { describe, expect, it } from 'vitest';
import { createGeminiTranslator } from '../lib/providers/translate/gemini';
import { buildSystemPrompt, buildUserPrompt, cleanOutput } from '../lib/providers/translate/prompt';
import { headersOf, jsonResponse, noSleep, queueFetch } from './helpers';

describe('prompt', () => {
  it('names source and target languages', () => {
    const p = buildSystemPrompt('pt', 'en');
    expect(p).toContain('from English (en) into Portuguese (pt)');
    expect(p).toContain('Output only the translated text');
    expect(buildSystemPrompt('pt', 'auto')).toContain('the source language (detect it)');
  });

  it('wraps and cleans the message tags', () => {
    expect(buildUserPrompt('Hi')).toBe('<message>\nHi\n</message>');
    expect(cleanOutput('<message>\nOlá\n</message>')).toBe('Olá');
    expect(cleanOutput('  Olá  ')).toBe('Olá');
  });
});

describe('gemini translator', () => {
  it('calls generateContent and returns the text', async () => {
    const f = queueFetch(jsonResponse({ candidates: [{ content: { parts: [{ text: 'Olá, ' }, { text: 'tudo bem?' }] } }] }));
    const tr = createGeminiTranslator({ apiKey: 'k', model: 'gemini-flash-latest', fetchImpl: f, sleep: noSleep });

    const out = await tr.translate({ text: 'Hello, how are you?', from: 'en', to: 'pt' });

    expect(out).toBe('Olá, tudo bem?');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
    expect(headersOf(init)['x-goog-api-key']).toBe('k');
    const body = JSON.parse(init?.body as string);
    expect(body.systemInstruction.parts[0].text).toContain('Portuguese (pt)');
    expect(body.contents[0].parts[0].text).toBe('<message>\nHello, how are you?\n</message>');
    expect(body.generationConfig.temperature).toBe(0.2);
  });

  it('requires an API key', async () => {
    const tr = createGeminiTranslator({ apiKey: '', model: 'm', fetchImpl: queueFetch(), sleep: noSleep });
    await expect(tr.translate({ text: 'x', from: 'auto', to: 'pt' })).rejects.toMatchObject({ kind: 'not_configured', provider: 'gemini' });
  });

  it('throws empty when there is no text', async () => {
    const tr = createGeminiTranslator({ apiKey: 'k', model: 'm', fetchImpl: queueFetch(jsonResponse({ candidates: [] })), sleep: noSleep });
    await expect(tr.translate({ text: 'x', from: 'auto', to: 'pt' })).rejects.toMatchObject({ kind: 'empty' });
  });
});
