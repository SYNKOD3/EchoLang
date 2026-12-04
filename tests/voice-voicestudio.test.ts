import { describe, expect, it } from 'vitest';
import { createVoiceProvider } from '../lib/providers/voice/index';
import { VOICESTUDIO, createVoiceStudio } from '../lib/providers/voice/voicestudio';
import { audioResponse, headersOf, jsonResponse, noSleep, queueFetch, textResponse } from './helpers';

const webm = () => new Blob([new Uint8Array([1])], { type: 'audio/webm' });

describe('VoiceStudio', () => {
  it('transcribes via OpenAI-compatible endpoint (verbose_json)', async () => {
    const f = queueFetch(jsonResponse({ text: 'hello there', language: 'english' }));
    const vs = createVoiceStudio({ baseUrl: 'http://127.0.0.1:3900/', apiKey: '', fetchImpl: f, sleep: noSleep });

    expect(await vs.transcribe(webm())).toEqual({ text: 'hello there', language: 'en' });

    const [url, init] = f.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:3900/v1/audio/transcriptions');
    expect(headersOf(init)).not.toHaveProperty('authorization');
    const form = init?.body as FormData;
    expect(form.get('response_format')).toBe('verbose_json');
    expect(form.get('model')).toBe(VOICESTUDIO.transcriptionModel);
    expect(form.get(VOICESTUDIO.transcriptionFileField)).toBeInstanceOf(File);
  });

  it('sends bearer auth when an API key is set', async () => {
    const f = queueFetch(jsonResponse({ data: [] }));
    const vs = createVoiceStudio({ baseUrl: 'http://127.0.0.1:3900', apiKey: 'secret', fetchImpl: f, sleep: noSleep });
    await vs.testConnection();
    expect(f.mock.calls[0][0]).toBe('http://127.0.0.1:3900/v1/models');
    expect(headersOf(f.mock.calls[0][1]).authorization).toBe('Bearer secret');
  });

  it('maps 403 to cors', async () => {
    const vs = createVoiceStudio({ baseUrl: 'http://127.0.0.1:3900', apiKey: '', fetchImpl: queueFetch(textResponse('forbidden', 403)), sleep: noSleep });
    await expect(vs.testConnection()).rejects.toMatchObject({ kind: 'cors', provider: 'voicestudio' });
  });

  it('synthesizes mp3 via /v1/audio/speech', async () => {
    const f = queueFetch(audioResponse([1, 1]));
    const vs = createVoiceStudio({ baseUrl: 'http://127.0.0.1:3900', apiKey: '', fetchImpl: f, sleep: noSleep });
    const blob = await vs.synthesize({ text: 'Oi', voiceId: 'maria' });
    expect(blob.type).toBe('audio/mpeg');
    expect(JSON.parse(f.mock.calls[0][1]?.body as string)).toEqual({
      model: VOICESTUDIO.speechModel,
      voice: 'maria',
      input: 'Oi',
      response_format: 'mp3',
    });
  });

  it.each([
    [[{ voice_id: 'a', name: 'A' }]],
    [{ voices: [{ voice_id: 'a', name: 'A' }] }],
    [{ data: [{ id: 'a', name: 'A' }] }],
  ])('lists voices from shape %j', async (shape) => {
    const vs = createVoiceStudio({ baseUrl: 'http://h', apiKey: '', fetchImpl: queueFetch(jsonResponse(shape)), sleep: noSleep });
    expect(await vs.listVoices()).toEqual([{ id: 'a', name: 'A' }]);
  });

  it('clones through the ElevenLabs-compatible route', async () => {
    const f = queueFetch(jsonResponse({ voice_id: 'vs-1' }));
    const vs = createVoiceStudio({ baseUrl: 'http://h', apiKey: '', fetchImpl: f, sleep: noSleep });
    expect(await vs.cloneVoice({ name: 'Me', samples: [webm()] })).toEqual({ voiceId: 'vs-1' });
    expect(f.mock.calls[0][0]).toBe('http://h/elevenlabs/v1/voices/add');
  });

  it('requires a base URL', async () => {
    const vs = createVoiceStudio({ baseUrl: '', apiKey: '', fetchImpl: queueFetch(), sleep: noSleep });
    await expect(vs.testConnection()).rejects.toMatchObject({ kind: 'not_configured' });
  });
});

describe('createVoiceProvider', () => {
  it('builds each provider', () => {
    const voice = { elevenlabs: { apiKey: '', model: 'eleven_v4' as const }, voicestudio: { baseUrl: 'http://h', apiKey: '' } };
    expect(createVoiceProvider({ ...voice, provider: 'elevenlabs' }).id).toBe('elevenlabs');
    expect(createVoiceProvider({ ...voice, provider: 'voicestudio' }).id).toBe('voicestudio');
  });
});
