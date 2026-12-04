import { describe, expect, it } from 'vitest';
import { createStore, defaultSettings, memoryStorage } from '../lib/storage';

const newStore = (cacheLimit = 500) => createStore(memoryStorage(), { fallbackLang: () => 'pt', cacheLimit });

describe('settings', () => {
  it('returns defaults based on the fallback language', async () => {
    const s = await newStore().getSettings();
    expect(s).toEqual(defaultSettings('pt'));
    expect(s.defaultTargetLang).toBe('en');
    expect(defaultSettings('en').defaultTargetLang).toBe('es');
  });

  it('deep-merges partial updates', async () => {
    const store = newStore();
    await store.saveSettings({ voice: { elevenlabs: { apiKey: 'xi' } } });
    await store.saveSettings({ voice: { provider: 'voicestudio' } });
    const s = await store.getSettings();
    expect(s.voice.elevenlabs.apiKey).toBe('xi');
    expect(s.voice.provider).toBe('voicestudio');
    expect(s.voice.voicestudio.baseUrl).toBe('http://127.0.0.1:3900');
  });

  it('can set and clear the cloned voice', async () => {
    const store = newStore();
    await store.saveSettings({ clonedVoice: { id: 'c1', name: 'Me', provider: 'elevenlabs' } });
    expect((await store.getSettings()).clonedVoice?.id).toBe('c1');
    await store.saveSettings({ clonedVoice: null });
    expect((await store.getSettings()).clonedVoice).toBeNull();
  });
});

describe('chat prefs', () => {
  it('stores per chat and respects manual language', async () => {
    const store = newStore();
    expect(await store.getChatPrefs('a')).toEqual({ targetLang: null, targetLangSource: null, auto: false });

    await store.rememberDetectedLang('a', 'en');
    expect((await store.getChatPrefs('a')).targetLang).toBe('en');

    await store.setChatPrefs('a', { targetLang: 'fr', targetLangSource: 'manual' });
    await store.rememberDetectedLang('a', 'de');
    expect(await store.getChatPrefs('a')).toEqual({ targetLang: 'fr', targetLangSource: 'manual', auto: false });

    await store.setChatPrefs('b', { auto: true });
    expect((await store.getChatPrefs('b')).auto).toBe(true);
    expect((await store.getChatPrefs('a')).targetLang).toBe('fr');
  });
});

describe('cache', () => {
  const entry = { kind: 'text' as const, transcript: 'hi', detectedLang: null, translation: 'oi', sameLanguage: false, to: 'pt' };

  it('keeps only the newest entries', async () => {
    const store = newStore(2);
    await store.putCached('m1', entry, 1);
    await store.putCached('m2', entry, 2);
    await store.putCached('m3', entry, 3);
    expect(await store.getCached('m1')).toBeNull();
    expect((await store.getCached('m3'))?.ts).toBe(3);
    expect(Object.keys(await store.getAllCached())).toEqual(['m2', 'm3']);
  });

  it('clears cache and everything', async () => {
    const store = newStore();
    await store.putCached('m1', entry);
    await store.saveSettings({ myLang: 'es' });
    await store.clearCache();
    expect(await store.getCached('m1')).toBeNull();
    expect((await store.getSettings()).myLang).toBe('es');
    await store.clearAll();
    expect((await store.getSettings()).myLang).toBe('pt');
  });
});

describe('status', () => {
  it('records provider test results', async () => {
    const store = newStore();
    await store.setStatus('voice', { ok: true, at: 1 });
    expect(await store.getStatus()).toEqual({ voice: { ok: true, at: 1 } });
  });
});
