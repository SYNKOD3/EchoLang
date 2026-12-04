import { describe, expect, it, vi } from 'vitest';
import { createClient } from '../lib/messages';
import { createPipeline } from '../lib/pipeline';
import { ProviderError } from '../lib/providers/errors';
import type { Translator } from '../lib/providers/translate/types';
import type { VoiceProvider } from '../lib/providers/voice/types';

function fakes(language: string | null) {
  const voice = {
    id: 'elevenlabs' as const,
    transcribe: vi.fn(async () => ({ text: 'Hello', language })),
    synthesize: vi.fn(async () => new Blob(['mp3'], { type: 'audio/mpeg' })),
    listVoices: vi.fn(async () => []),
    cloneVoice: vi.fn(async () => ({ voiceId: 'x' })),
    testConnection: vi.fn(async () => {}),
  } satisfies VoiceProvider;
  const translator = { id: 'gemini', translate: vi.fn(async () => 'Olá') } satisfies Translator;
  return { voice, translator };
}

describe('pipeline', () => {
  it('transcribes then translates from the detected language', async () => {
    const f = fakes('en');
    const r = await createPipeline(f).translateSpeech(new Blob(['a']), 'pt');
    expect(r).toEqual({ transcript: 'Hello', detectedLang: 'en', translation: 'Olá', sameLanguage: false });
    expect(f.translator.translate).toHaveBeenCalledWith({ text: 'Hello', from: 'en', to: 'pt', speech: true });
  });

  it('skips translation when already in the target language', async () => {
    const f = fakes('pt');
    const r = await createPipeline(f).translateSpeech(new Blob(['a']), 'pt');
    expect(r).toEqual({ transcript: 'Hello', detectedLang: 'pt', translation: 'Hello', sameLanguage: true });
    expect(f.translator.translate).not.toHaveBeenCalled();
  });

  it('uses auto when the language is unknown', async () => {
    const f = fakes(null);
    await createPipeline(f).translateSpeech(new Blob(['a']), 'pt');
    expect(f.translator.translate).toHaveBeenCalledWith({ text: 'Hello', from: 'auto', to: 'pt', speech: true });
  });

  it('translates text and synthesizes', async () => {
    const f = fakes('en');
    const p = createPipeline(f);
    expect(await p.translateText('Hi', 'pt')).toBe('Olá');
    expect(f.translator.translate).toHaveBeenCalledWith({ text: 'Hi', from: 'auto', to: 'pt' });
    expect((await p.synthesize('Olá', 'v1')).type).toBe('audio/mpeg');
    expect(f.voice.synthesize).toHaveBeenCalledWith({ text: 'Olá', voiceId: 'v1' });
  });
});

describe('client', () => {
  it('unwraps ok envelopes', async () => {
    const client = createClient(async () => ({ ok: true, data: { translation: 'Olá' } }));
    expect(await client.call({ type: 'text/translate', text: 'Hi', to: 'pt' })).toEqual({ translation: 'Olá' });
  });

  it('rethrows error envelopes as ProviderError', async () => {
    const err = new ProviderError('auth', 'gemini', 'translate', 'bad key').toJSON();
    const client = createClient(async () => ({ ok: false, error: err }));
    await expect(client.call({ type: 'voices/list' })).rejects.toMatchObject({ kind: 'auth', provider: 'gemini' });
  });

  it('turns transport failures and missing responses into network errors', async () => {
    const broken = createClient(async () => {
      throw new Error('Extension context invalidated');
    });
    await expect(broken.call({ type: 'voices/list' })).rejects.toMatchObject({ kind: 'network', provider: 'extension' });
    const silent = createClient(async () => undefined);
    await expect(silent.call({ type: 'voices/list' })).rejects.toMatchObject({ kind: 'network' });
  });
});
