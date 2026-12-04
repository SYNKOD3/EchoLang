import { ProviderError } from '../errors';
import { createAnthropicTranslator } from './anthropic';
import { createOpenAITranslator } from './openai';
import type { TransportDeps, Translator, TranslateInput } from './types';

/**
 * "Proxy": a token reseller / gateway with its own URL and key that may sell GPT and/or
 * Claude. Per model, it answers in the OpenAI format (/v1/chat/completions) or the
 * Anthropic format (/v1/messages). We detect which on first use and remember it.
 */
export type ProxyFormat = 'openai' | 'anthropic';

export interface FormatCache {
  get(key: string): Promise<ProxyFormat | null>;
  set(key: string, format: ProxyFormat): Promise<void>;
  clear(key: string): Promise<void>;
}

export function memoryFormatCache(): FormatCache {
  const m = new Map<string, ProxyFormat>();
  return {
    get: async (k) => m.get(k) ?? null,
    set: async (k, f) => void m.set(k, f),
    clear: async (k) => void m.delete(k),
  };
}

export interface ProxyConfig extends TransportDeps {
  baseUrl: string;
  apiKey: string;
  model: string;
  formats: FormatCache;
}

/** `https://x.com/v1` or `https://x.com` → base for each adapter (which appends its own path). */
export function proxyBases(baseUrl: string): { openai: string; anthropic: string } {
  const base = baseUrl.trim().replace(/\/+$/, '');
  const root = base.replace(/\/v1$/, '');
  return { openai: `${root}/v1`, anthropic: root };
}

export function firstOrder(model: string): ProxyFormat[] {
  return /^claude-/i.test(model) ? ['anthropic', 'openai'] : ['openai', 'anthropic'];
}

/** The route/shape does not exist on this reseller. Key, credit and rate errors never are. */
export function isFormatError(err: unknown): boolean {
  if (!(err instanceof ProviderError)) return false;
  if (err.status === 404 || err.status === 405) return true;
  return (
    err.status === 400 &&
    /(unknown|unrecognized|unsupported|not supported|invalid).{0,40}(field|param|parameter|url|path|route|endpoint|format)|no route|invalid url/i.test(
      err.message,
    )
  );
}

export function createProxyTranslator(cfg: ProxyConfig): Translator {
  const provider = 'proxy';
  const bases = proxyBases(cfg.baseUrl ?? '');
  const cacheKey = `${bases.openai}|${cfg.model}`;
  const deps = { fetchImpl: cfg.fetchImpl, sleep: cfg.sleep };
  const impl: Record<ProxyFormat, Translator> = {
    openai: createOpenAITranslator({ apiKey: cfg.apiKey, model: cfg.model, baseUrl: bases.openai, providerId: 'proxy', ...deps }),
    anthropic: createAnthropicTranslator({
      apiKey: cfg.apiKey,
      model: cfg.model,
      baseUrl: bases.anthropic,
      providerId: 'proxy',
      bearer: true,
      ...deps,
    }),
  };

  /** Tries each format (skipping one that just failed) and remembers the first that answers. */
  async function detect(input: TranslateInput, skip?: ProxyFormat): Promise<string> {
    let last: unknown = null;
    for (const format of firstOrder(cfg.model).filter((f) => f !== skip)) {
      try {
        const out = await impl[format].translate(input);
        await cfg.formats.set(cacheKey, format);
        return out;
      } catch (err) {
        if (!isFormatError(err)) throw err;
        last = err;
      }
    }
    throw new ProviderError(
      'bad_response',
      provider,
      'translate',
      `Proxy speaks neither the OpenAI nor the Anthropic format for this model (${last instanceof Error ? last.message : 'unknown'})`,
      last instanceof ProviderError ? last.status : undefined,
    );
  }

  return {
    id: provider,
    async translate(input) {
      if (!cfg.baseUrl?.trim() || !cfg.apiKey || !cfg.model) {
        throw new ProviderError('not_configured', provider, 'translate', 'Proxy URL, key or model not set');
      }
      const known = await cfg.formats.get(cacheKey);
      if (!known) return detect(input);
      try {
        return await impl[known].translate(input);
      } catch (err) {
        if (!isFormatError(err)) throw err;
        await cfg.formats.clear(cacheKey);
        return detect(input, known);
      }
    },
  };
}
