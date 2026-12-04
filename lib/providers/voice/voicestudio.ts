import { extensionForMime } from '../../audio';
import { normalizeLang } from '../../languages';
import type { Voice } from '../../types';
import { ProviderError, type Stage } from '../errors';
import { readJson, request } from '../http';
import type { TransportDeps } from '../translate/types';
import { stripAudioTags } from './audio-tags';
import type { VoiceProvider } from './types';

/** Undocumented details of the VoiceStudio API live here; verify against a live server. */
export const VOICESTUDIO = {
  transcriptionPath: '/v1/audio/transcriptions',
  transcriptionFileField: 'file',
  transcriptionModel: 'whisper-1',
  speechPath: '/v1/audio/speech',
  speechModel: 'tts-1',
  voicesPath: '/v1/audio/voices',
  clonePath: '/elevenlabs/v1/voices/add',
  cloneFileField: 'files',
  modelsPath: '/v1/models',
} as const;

export interface VoiceStudioConfig extends TransportDeps {
  baseUrl: string;
  apiKey: string;
}

export function createVoiceStudio(cfg: VoiceStudioConfig): VoiceProvider {
  const provider = 'voicestudio';
  const base = (cfg.baseUrl ?? '').trim().replace(/\/+$/, '');

  function url(stage: Stage, path: string): string {
    if (!base) throw new ProviderError('not_configured', provider, stage, 'VoiceStudio URL not set');
    return `${base}${path}`;
  }

  function headers(extra: Record<string, string> = {}): Record<string, string> {
    return cfg.apiKey ? { ...extra, authorization: `Bearer ${cfg.apiKey}` } : extra;
  }

  const opts = (stage: Stage, timeoutMs: number) => ({
    provider,
    stage,
    timeoutMs,
    forbiddenMeans: 'cors' as const,
    fetchImpl: cfg.fetchImpl,
    sleep: cfg.sleep,
  });

  return {
    id: provider,

    async transcribe(audio) {
      const form = new FormData();
      form.append(VOICESTUDIO.transcriptionFileField, audio, `audio.${extensionForMime(audio.type)}`);
      form.append('model', VOICESTUDIO.transcriptionModel);
      form.append('response_format', 'verbose_json');
      const res = await request(
        url('stt', VOICESTUDIO.transcriptionPath),
        { method: 'POST', headers: headers(), body: form },
        opts('stt', 120_000),
      );
      const json = await readJson(res, provider, 'stt');
      const text = String(json?.text ?? '').trim();
      if (!text) throw new ProviderError('empty', provider, 'stt', 'No speech recognized');
      return { text, language: normalizeLang(json?.language) };
    },

    async synthesize({ text, voiceId }) {
      if (!voiceId) throw new ProviderError('not_configured', provider, 'tts', 'No voice selected');
      const res = await request(
        url('tts', VOICESTUDIO.speechPath),
        {
          method: 'POST',
          headers: headers({ 'content-type': 'application/json' }),
          body: JSON.stringify({ model: VOICESTUDIO.speechModel, voice: voiceId, input: stripAudioTags(text), response_format: 'mp3' }),
        },
        opts('tts', 120_000),
      );
      const blob = await res.blob();
      if (blob.size === 0) throw new ProviderError('empty', provider, 'tts', 'Empty audio');
      return new Blob([blob], { type: 'audio/mpeg' });
    },

    async listVoices(): Promise<Voice[]> {
      const res = await request(url('list', VOICESTUDIO.voicesPath), { headers: headers() }, opts('list', 15_000));
      const json = await readJson(res, provider, 'list');
      const raw: Array<{ voice_id?: string; id?: string; name?: string }> = Array.isArray(json)
        ? json
        : (json?.voices ?? json?.data ?? []);
      return raw
        .map((v) => ({ id: String(v.voice_id ?? v.id ?? ''), name: String(v.name ?? v.voice_id ?? v.id ?? '') }))
        .filter((v) => v.id);
    },

    async cloneVoice({ name, samples }) {
      const form = new FormData();
      form.append('name', name);
      samples.forEach((s, i) => form.append(VOICESTUDIO.cloneFileField, s, `sample-${i}.${extensionForMime(s.type)}`));
      const res = await request(
        url('clone', VOICESTUDIO.clonePath),
        { method: 'POST', headers: headers(), body: form },
        opts('clone', 180_000),
      );
      const json = await readJson(res, provider, 'clone');
      const id = json?.voice_id ?? json?.id;
      if (!id) throw new ProviderError('bad_response', provider, 'clone', 'No voice_id returned');
      return { voiceId: String(id) };
    },

    async testConnection() {
      await request(url('test', VOICESTUDIO.modelsPath), { headers: headers() }, opts('test', 10_000));
    },
  };
}
