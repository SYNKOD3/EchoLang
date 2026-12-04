import type { FormatCache, ProxyFormat } from './providers/translate/proxy';
import type { LangCode } from './languages';
import type { CacheEntry, ChatPrefs, ProviderStatus, Settings, StatusMap } from './types';

export interface StorageArea {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
  clear(): Promise<void>;
}

export function memoryStorage(initial: Record<string, unknown> = {}): StorageArea {
  const data: Record<string, unknown> = structuredClone(initial);
  return {
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) data[k] = structuredClone(v);
    },
    async remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
    },
    async clear() {
      for (const k of Object.keys(data)) delete data[k];
    },
  };
}

export const DEFAULT_MODELS = {
  gemini: 'gemini-flash-latest',
  openai: 'gpt-4.1-mini',
  anthropic: 'claude-haiku-5-5',
} as const;

export function defaultSettings(myLang: LangCode): Settings {
  return {
    myLang,
    defaultTargetLang: myLang === 'en' ? 'es' : 'en',
    reviewBeforeSend: false,
    emotionTags: true,
    voice: {
      provider: 'elevenlabs',
      elevenlabs: { apiKey: '', model: 'eleven_v4' },
      voicestudio: { baseUrl: 'http://127.0.0.1:3900', apiKey: '' },
    },
    translate: {
      provider: 'gemini',
      gemini: { apiKey: '', model: DEFAULT_MODELS.gemini },
      openai: { apiKey: '', model: DEFAULT_MODELS.openai },
      anthropic: { apiKey: '', model: DEFAULT_MODELS.anthropic },
      local: { baseUrl: 'http://localhost:11434/v1', model: '', apiKey: '' },
      proxy: { baseUrl: '', apiKey: '', model: '' },
    },
    sendVoiceId: '',
    readVoiceId: '',
    clonedVoice: null,
  };
}

export const DEFAULT_CHAT_PREFS: ChatPrefs = { targetLang: null, targetLangSource: null, auto: false };

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function deepMerge<T>(base: T, patch: unknown): T {
  if (patch === undefined) return base;
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(out[k]) && isPlainObject(v) ? deepMerge(out[k], v) : v;
  }
  return out as T;
}

export interface StoreOptions {
  fallbackLang: () => LangCode;
  cacheLimit?: number;
}

export function createStore(area: StorageArea, opts: StoreOptions) {
  const cacheLimit = opts.cacheLimit ?? 500;

  async function read<T>(key: string, fallback: T): Promise<T> {
    const r = await area.get(key);
    return (r[key] as T | undefined) ?? fallback;
  }

  async function getSettings(): Promise<Settings> {
    return deepMerge(defaultSettings(opts.fallbackLang()), await read<unknown>('settings', undefined));
  }

  async function saveSettings(patch: DeepPartial<Settings>): Promise<Settings> {
    const next = deepMerge(await getSettings(), patch);
    await area.set({ settings: next });
    return next;
  }

  async function getChatPrefs(key: string): Promise<ChatPrefs> {
    const chats = await read<Record<string, Partial<ChatPrefs>>>('chats', {});
    return { ...DEFAULT_CHAT_PREFS, ...chats[key] };
  }

  async function setChatPrefs(key: string, patch: Partial<ChatPrefs>): Promise<ChatPrefs> {
    const chats = await read<Record<string, ChatPrefs>>('chats', {});
    const next = { ...DEFAULT_CHAT_PREFS, ...chats[key], ...patch };
    chats[key] = next;
    await area.set({ chats });
    return next;
  }

  async function rememberDetectedLang(key: string, lang: LangCode): Promise<void> {
    const cur = await getChatPrefs(key);
    if (cur.targetLangSource === 'manual') return;
    await setChatPrefs(key, { targetLang: lang, targetLangSource: 'detected' });
  }

  async function getAllCached(): Promise<Record<string, CacheEntry>> {
    return read<Record<string, CacheEntry>>('cache', {});
  }

  async function getCached(id: string): Promise<CacheEntry | null> {
    return (await getAllCached())[id] ?? null;
  }

  async function putCached(id: string, entry: Omit<CacheEntry, 'ts'>, now = Date.now()): Promise<CacheEntry> {
    const cache = await getAllCached();
    const full: CacheEntry = { ...entry, ts: now };
    cache[id] = full;
    const ids = Object.keys(cache);
    if (ids.length > cacheLimit) {
      ids.sort((a, b) => cache[a].ts - cache[b].ts);
      for (const old of ids.slice(0, ids.length - cacheLimit)) delete cache[old];
    }
    await area.set({ cache });
    return full;
  }

  async function getStatus(): Promise<StatusMap> {
    return read<StatusMap>('status', {});
  }

  async function setStatus(which: keyof StatusMap, status: ProviderStatus): Promise<void> {
    const s = await getStatus();
    s[which] = status;
    await area.set({ status: s });
  }

  /** Proxy format per (base URL, model) — see providers/translate/proxy.ts. */
  const proxyFormats: FormatCache = {
    get: async (key) => (await read<Record<string, ProxyFormat>>('proxyFormats', {}))[key] ?? null,
    async set(key, format) {
      const all = await read<Record<string, ProxyFormat>>('proxyFormats', {});
      all[key] = format;
      await area.set({ proxyFormats: all });
    },
    async clear(key) {
      const all = await read<Record<string, ProxyFormat>>('proxyFormats', {});
      delete all[key];
      await area.set({ proxyFormats: all });
    },
  };

  return {
    proxyFormats,
    getSettings,
    saveSettings,
    getChatPrefs,
    setChatPrefs,
    rememberDetectedLang,
    getAllCached,
    getCached,
    putCached,
    clearCache: () => area.remove('cache'),
    clearAll: () => area.clear(),
    getStatus,
    setStatus,
  };
}

export type Store = ReturnType<typeof createStore>;
