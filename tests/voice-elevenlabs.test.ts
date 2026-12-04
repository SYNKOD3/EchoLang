import { describe, expect, it } from 'vitest';
import { createElevenLabs } from '../lib/providers/voice/elevenlabs';
import { audioResponse, headersOf, jsonResponse, noSleep, queueFetch, textResponse } from './helpers';

const webm = () => new Blob([new Uint8Array([1, 2])], { type: 'audio/webm;codecs=opus' });

describe('ElevenLabs', () => {
  it('transcribes with Scribe and normalizes ISO 639-3 language', async () => {
    const f = queueFetch(jsonResponse({ text: ' Olá mundo ', language_code: 'por' }));
    const el = createElevenLabs({ apiKey: 'xi', fetchImpl: f, sleep: noSleep });

    expect(await el.transcribe(webm())).toEqual({ text: 'Olá mundo', language: 'pt' });

    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    expect(headersOf(init)['xi-api-key']).toBe('xi');
    const form = init?.body as FormData;
    expect(form.get('model_id')).toBe('scribe_v3');
    expect((form.get('file') as File).name).toBe('audio.webm');
  });

  it('throws empty when the transcription is blank', async () => {
    const el = createElevenLabs({ apiKey: 'xi', fetchImpl: queueFetch(jsonResponse({ text: '  ' })), sleep: noSleep });
    await expect(el.transcribe(webm())).rejects.toMatchObject({ kind: 'empty', stage: 'stt' });
  });

  it('synthesizes mp3 with Eleven v4 by default, keeping audio tags', async () => {
    const f = queueFetch(audioResponse([7, 8, 9]));
    const el = createElevenLabs({ apiKey: 'xi', fetchImpl: f, sleep: noSleep });

    const blob = await el.synthesize({ text: '[laughs] Hola', voiceId: 'v 1' });

    expect(blob.type).toBe('audio/mpeg');
    expect(blob.size).toBe(3);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/v%201?output_format=mp3_44100_128');
    expect(JSON.parse(init?.body as string)).toEqual({ text: '[laughs] Hola', model_id: 'eleven_v4' });
  });

  it('strips audio tags for models that would read them aloud', async () => {
    const f = queueFetch(audioResponse([1]));
    const el = createElevenLabs({ apiKey: 'xi', model: 'eleven_multilingual_v2', fetchImpl: f, sleep: noSleep });
    await el.synthesize({ text: '[excited] Hola, [laughs] ¿qué tal?', voiceId: 'v' });
    expect(JSON.parse(f.mock.calls[0][1]?.body as string)).toEqual({ text: 'Hola, ¿qué tal?', model_id: 'eleven_multilingual_v2' });
  });

  it('requires a voice id to synthesize', async () => {
    const el = createElevenLabs({ apiKey: 'xi', fetchImpl: queueFetch(), sleep: noSleep });
    await expect(el.synthesize({ text: 'x', voiceId: '' })).rejects.toMatchObject({ kind: 'not_configured', stage: 'tts' });
  });

  it('lists voices', async () => {
    const f = queueFetch(jsonResponse({ voices: [{ voice_id: 'a', name: 'Rachel', category: 'premade' }] }));
    const el = createElevenLabs({ apiKey: 'xi', fetchImpl: f, sleep: noSleep });
    expect(await el.listVoices()).toEqual([{ id: 'a', name: 'Rachel', category: 'premade' }]);
  });

  it('clones a voice from samples', async () => {
    const f = queueFetch(jsonResponse({ voice_id: 'new-voice' }));
    const el = createElevenLabs({ apiKey: 'xi', fetchImpl: f, sleep: noSleep });
    expect(await el.cloneVoice({ name: 'Me', samples: [webm(), webm()] })).toEqual({ voiceId: 'new-voice' });
    const form = f.mock.calls[0][1]?.body as FormData;
    expect(form.get('name')).toBe('Me');
    expect(form.getAll('files')).toHaveLength(2);
  });

  it('maps quota_exceeded (401) to quota and missing key to not_configured', async () => {
    const quota = createElevenLabs({
      apiKey: 'xi',
      fetchImpl: queueFetch(textResponse('{"detail":{"status":"quota_exceeded"}}', 401)),
      sleep: noSleep,
    });
    await expect(quota.listVoices()).rejects.toMatchObject({ kind: 'quota' });
    const none = createElevenLabs({ apiKey: '', fetchImpl: queueFetch(), sleep: noSleep });
    await expect(none.listVoices()).rejects.toMatchObject({ kind: 'not_configured' });
  });
});
