import { describe, expect, it, vi } from 'vitest';
import { createPipeline } from '../lib/pipeline';
import { buildSystemPrompt } from '../lib/providers/translate/prompt';
import type { Translator } from '../lib/providers/translate/types';
import { stripAudioTags, supportsAudioTags } from '../lib/providers/voice/audio-tags';
import type { VoiceProvider } from '../lib/providers/voice/types';

describe('audio tags', () => {
  it('strips tags cleanly', () => {
    expect(stripAudioTags('[laughs] Oi, tudo bem? [excited] Que bom!')).toBe('Oi, tudo bem? Que bom!');
    expect(stripAudioTags('Fine [sighs].')).toBe('Fine.');
    expect(stripAudioTags('no tags')).toBe('no tags');
  });

  it('knows which voices can perform tags', () => {
    const v = (provider: 'elevenlabs' | 'voicestudio', model: 'eleven_v4' | 'eleven_multilingual_v2') => ({
      provider,
      elevenlabs: { apiKey: '', model },
      voicestudio: { baseUrl: '', apiKey: '' },
    });
    expect(supportsAudioTags(v('elevenlabs', 'eleven_v4'))).toBe(true);
    expect(supportsAudioTags(v('elevenlabs', 'eleven_multilingual_v2'))).toBe(false);
    expect(supportsAudioTags(v('voicestudio', 'eleven_v4'))).toBe(false);
  });

  it('prompts for transcript clean-up and tags only when asked', () => {
    expect(buildSystemPrompt('en', 'pt')).not.toContain('transcript');
    expect(buildSystemPrompt('en', 'pt', true)).toContain('automatic transcript');
    expect(buildSystemPrompt('en', 'pt', true)).not.toContain('[laughs]');
    expect(buildSystemPrompt('en', 'pt', true, true)).toContain('[laughs]');
  });
});

describe('pipeline speech clean-up', () => {
  function fakes(language: string) {
    const voice = {
      id: 'elevenlabs' as const,
      transcribe: vi.fn(async () => ({ text: 'é... eu moro em, em Feira', language })),
      synthesize: vi.fn(async () => new Blob()),
      listVoices: vi.fn(async () => []),
      cloneVoice: vi.fn(async () => ({ voiceId: 'x' })),
      testConnection: vi.fn(async () => {}),
    } satisfies VoiceProvider;
    const translator = { id: 'gemini', translate: vi.fn(async () => 'Eu moro em Feira.') } satisfies Translator;
    return { voice, translator };
  }

  it('polishes your own words even without translating', async () => {
    const f = fakes('pt');
    const r = await createPipeline(f).translateSpeech(new Blob(['a']), 'pt', { polish: true, audioTags: true });
    expect(r.translation).toBe('Eu moro em Feira.');
    expect(r.sameLanguage).toBe(true);
    expect(f.translator.translate).toHaveBeenCalledWith({ text: 'é... eu moro em, em Feira', from: 'pt', to: 'pt', speech: true, audioTags: true });
  });

  it('marks translations of speech as transcripts', async () => {
    const f = fakes('pt');
    await createPipeline(f).translateSpeech(new Blob(['a']), 'en');
    expect(f.translator.translate).toHaveBeenCalledWith({ text: 'é... eu moro em, em Feira', from: 'pt', to: 'en', speech: true });
  });
});
