import type { SerializedProviderError } from './providers/errors';
import type { LangCode } from './languages';

export type { LangCode };

export type VoiceProviderId = 'elevenlabs' | 'voicestudio';
export type ElevenLabsTtsModel = 'eleven_v4' | 'eleven_v4_turbo' | 'eleven_multilingual_v2';
export type TranslateProviderId = 'gemini' | 'openai' | 'anthropic' | 'local' | 'proxy';

export interface Settings {
  myLang: LangCode;
  defaultTargetLang: LangCode;
  /** Show the transcript/translation for editing before a voice note is sent. Off: send right away. */
  reviewBeforeSend: boolean;
  /** Let the LLM add emotion/delivery tags ([laughs], [excited]…) to your voice notes, for voices that support them. */
  emotionTags: boolean;
  voice: {
    provider: VoiceProviderId;
    elevenlabs: { apiKey: string; model: ElevenLabsTtsModel };
    voicestudio: { baseUrl: string; apiKey: string };
  };
  translate: {
    provider: TranslateProviderId;
    gemini: { apiKey: string; model: string };
    openai: { apiKey: string; model: string };
    anthropic: { apiKey: string; model: string };
    local: { baseUrl: string; model: string; apiKey: string };
    proxy: { baseUrl: string; apiKey: string; model: string };
  };
  sendVoiceId: string;
  readVoiceId: string;
  clonedVoice: { id: string; name: string; provider: VoiceProviderId } | null;
}

export interface ChatPrefs {
  targetLang: LangCode | null;
  targetLangSource: 'manual' | 'detected' | null;
  auto: boolean;
}

export interface CacheEntry {
  kind: 'audio' | 'text';
  transcript: string;
  detectedLang: LangCode | null;
  translation: string | null;
  sameLanguage: boolean;
  to: LangCode;
  ts: number;
}

export interface Voice {
  id: string;
  name: string;
  category?: string;
}

export interface ProviderStatus {
  ok: boolean;
  at: number;
  error?: SerializedProviderError;
}

export interface StatusMap {
  voice?: ProviderStatus;
  translate?: ProviderStatus;
}
