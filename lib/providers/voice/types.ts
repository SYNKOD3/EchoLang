import type { LangCode } from '../../languages';
import type { Voice, VoiceProviderId } from '../../types';

export interface Transcription {
  text: string;
  language: LangCode | null;
}

export interface VoiceProvider {
  readonly id: VoiceProviderId;
  transcribe(audio: Blob): Promise<Transcription>;
  synthesize(input: { text: string; voiceId: string }): Promise<Blob>;
  listVoices(): Promise<Voice[]>;
  cloneVoice(input: { name: string; samples: Blob[] }): Promise<{ voiceId: string }>;
  testConnection(): Promise<void>;
}
