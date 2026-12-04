import { extensionForMime } from '../../audio';
import { normalizeLang } from '../../languages';
import type { Voice } from '../../types';
import { ProviderError, type Stage } from '../errors';
import { readJson, request } from '../http';
import type { TransportDeps } from '../translate/types';
import { stripAudioTags, TAG_MODELS } from './audio-tags';
import type { VoiceProvider } from './types';

export const ELEVENLABS_STT_MODEL = 'scribe_v3';
export const ELEVENLABS_TTS_MODEL = 'eleven_v4';

export interface ElevenLabsConfig extends TransportDeps {
  apiKey: string;
  /** Text-to-speech model; defaults to Eleven v4. */
  model?: string;
  baseUrl?: string;
}

export function createElevenLabs(cfg: ElevenLabsConfig): VoiceProvider {
  const provider = 'elevenlabs';
  const base = cfg.baseUrl ?? 'https://api.elevenlabs.io';
  const model = cfg.model || ELEVENLABS_TTS_MODEL;
  const t = { fetchImpl: cfg.fetchImpl, sleep: cfg.sleep };

  function auth(stage: Stage): Record<string, string> {
    if (!cfg.apiKey) throw new ProviderError('not_configured', provider, stage, 'ElevenLabs API key not set');
    return { 'xi-api-key': cfg.apiKey };
  }

  async function listVoices(): Promise<Voice[]> {
    const res = await request(`${base}/v1/voices`, { headers: auth('list') }, { provider, stage: 'list', ...t });
    const json = await readJson(res, provider, 'list');
    const voices: Array<{ voice_id: string; name: string; category?: string }> = json?.voices ?? [];
    return voices.map((v) => ({ id: v.voice_id, name: v.name, category: v.category }));
  }

  return {
    id: provider,

    async transcribe(audio) {
      const form = new FormData();
      form.append('model_id', ELEVENLABS_STT_MODEL);
      form.append('file', audio, `audio.${extensionForMime(audio.type)}`);
      const res = await request(
        `${base}/v1/speech-to-text`,
        { method: 'POST', headers: auth('stt'), body: form },
        { provider, stage: 'stt', timeoutMs: 60_000, ...t },
      );
      const json = await readJson(res, provider, 'stt');
      const text = String(json?.text ?? '').trim();
      if (!text) throw new ProviderError('empty', provider, 'stt', 'No speech recognized');
      return { text, language: normalizeLang(json?.language_code) };
    },

    async synthesize({ text, voiceId }) {
      if (!voiceId) throw new ProviderError('not_configured', provider, 'tts', 'No voice selected');
      const res = await request(
        `${base}/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { ...auth('tts'), 'content-type': 'application/json', accept: 'audio/mpeg' },
          body: JSON.stringify({ text: TAG_MODELS.has(model) ? text : stripAudioTags(text), model_id: model }),
        },
        { provider, stage: 'tts', timeoutMs: 60_000, ...t },
      );
      const blob = await res.blob();
      if (blob.size === 0) throw new ProviderError('empty', provider, 'tts', 'Empty audio');
      return new Blob([blob], { type: 'audio/mpeg' });
    },

    listVoices,

    async cloneVoice({ name, samples }) {
      const form = new FormData();
      form.append('name', name);
      samples.forEach((s, i) => form.append('files', s, `sample-${i}.${extensionForMime(s.type)}`));
      const res = await request(
        `${base}/v1/voices/add`,
        { method: 'POST', headers: auth('clone'), body: form },
        { provider, stage: 'clone', timeoutMs: 120_000, ...t },
      );
      const json = await readJson(res, provider, 'clone');
      if (!json?.voice_id) throw new ProviderError('bad_response', provider, 'clone', 'No voice_id returned');
      return { voiceId: String(json.voice_id) };
    },

    async testConnection() {
      await listVoices();
    },
  };
}
