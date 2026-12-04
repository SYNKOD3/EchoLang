import { describe, expect, it, vi } from 'vitest';
import { encodeAudio } from '../lib/audio';
import { createHandler } from '../lib/background/handler';
import { ProviderError } from '../lib/providers/errors';
import type { Translator } from '../lib/providers/translate/types';
import type { VoiceProvider } from '../lib/providers/voice/types';
import { createStore, memoryStorage } from '../lib/storage';

function setup() {
  const store = createStore(memoryStorage(), { fallbackLang: () => 'pt' });
  const voice = {
    id: 'elevenlabs' as const,
    transcribe: vi.fn(async () => ({ text: 'Hello', language: 'en' as string | null })),
    synthesize: vi.fn(async () => new Blob([new Uint8Array([5])], { type: 'audio/mpeg' })),
    listVoices: vi.fn(async () => [{ id: 'v1', name: 'Rachel' }]),
    cloneVoice: vi.fn(async () => ({ voiceId: 'cloned' })),
    testConnection: vi.fn(async () => {}),
  } satisfies VoiceProvider;
  const translator = { id: 'gemini', translate: vi.fn(async () => 'Olá') } satisfies Translator;
  const openOptions = vi.fn(async () => {});
  const handle = createHandler({ store, openOptions, makeVoice: () => voice, makeTranslator: () => translator });
  return { store, voice, translator, openOptions, handle };
}

describe('background handler', () => {
  it('translates speech', async () => {
    const { handle } = setup();
    const audio = await encodeAudio(new Blob([new Uint8Array([1])], { type: 'audio/webm' }));
    expect(await handle({ type: 'speech/translate', audio, to: 'pt' })).toEqual({
      ok: true,
      data: { transcript: 'Hello', detectedLang: 'en', translation: 'Olá', sameLanguage: false },
    });
  });

  it('synthesizes with the configured voice', async () => {
    const { handle, store, voice } = setup();
    await store.saveSettings({ sendVoiceId: 'v-send', readVoiceId: 'v-read' });
    const res = await handle({ type: 'speech/synthesize', text: 'Oi', voice: 'read' });
    expect(res).toEqual({ ok: true, data: { b64: 'BQ==', mime: 'audio/mpeg' } });
    expect(voice.synthesize).toHaveBeenCalledWith({ text: 'Oi', voiceId: 'v-read' });
  });

  it('fails with not_configured when no voice is selected', async () => {
    const { handle } = setup();
    const res = await handle({ type: 'speech/synthesize', text: 'Oi', voice: 'send' });
    expect(res).toMatchObject({ ok: false, error: { kind: 'not_configured', stage: 'tts' } });
  });

  it('clones a voice and selects it for sending', async () => {
    const { handle, store } = setup();
    const sample = await encodeAudio(new Blob([new Uint8Array([1])], { type: 'audio/webm' }));
    expect(await handle({ type: 'voices/clone', name: 'Me', samples: [sample] })).toEqual({ ok: true, data: { voiceId: 'cloned' } });
    const s = await store.getSettings();
    expect(s.sendVoiceId).toBe('cloned');
    expect(s.clonedVoice).toEqual({ id: 'cloned', name: 'Me', provider: 'elevenlabs' });
  });

  it('records provider test results', async () => {
    const { handle, store, translator } = setup();
    expect(await handle({ type: 'provider/test', which: 'voice' })).toEqual({ ok: true, data: { ok: true } });
    translator.translate.mockRejectedValueOnce(new ProviderError('auth', 'gemini', 'translate', 'bad'));
    expect(await handle({ type: 'provider/test', which: 'translate' })).toMatchObject({ ok: false, error: { kind: 'auth' } });
    const status = await store.getStatus();
    expect(status.voice?.ok).toBe(true);
    expect(status.translate).toMatchObject({ ok: false, error: { kind: 'auth' } });
  });

  it('wraps unexpected errors', async () => {
    const { handle, voice } = setup();
    voice.listVoices.mockRejectedValueOnce(new Error('kaboom'));
    expect(await handle({ type: 'voices/list' })).toMatchObject({
      ok: false,
      error: { kind: 'bad_response', provider: 'extension', message: 'kaboom' },
    });
  });

  it('lists translation models for the configured provider', async () => {
    const store = createStore(memoryStorage(), { fallbackLang: () => 'pt' });
    await store.saveSettings({ translate: { provider: 'proxy' } });
    const listModels = vi.fn(async (_s: unknown) => ['gpt-5-mini']);
    const handle = createHandler({ store, openOptions: async () => {}, listModels });
    expect(await handle({ type: 'models/list' })).toEqual({ ok: true, data: ['gpt-5-mini'] });
    expect(listModels.mock.calls[0][0]).toMatchObject({ provider: 'proxy' });
  });

  it('opens the options page', async () => {
    const { handle, openOptions } = setup();
    expect(await handle({ type: 'options/open' })).toEqual({ ok: true, data: { ok: true } });
    expect(openOptions).toHaveBeenCalled();
  });
});
