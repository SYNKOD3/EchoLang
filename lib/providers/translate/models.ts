import type { Settings } from '../../types';
import { ProviderError } from '../errors';
import { readJson, request } from '../http';
import { isFormatError, proxyBases } from './proxy';
import type { TransportDeps } from './types';

/** Models that can't translate text (embeddings, speech, images, moderation…). */
const NOT_CHAT = /embed|whisper|tts|dall-e|davinci|babbage|moderation|image|audio|realtime|transcribe|search|computer-use|rerank|aqa/i;

const ANTHROPIC_HEADERS = { 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };

function chatOnly(ids: unknown[]): string[] {
  const out = ids.filter((id): id is string => typeof id === 'string' && !!id && !NOT_CHAT.test(id));
  return [...new Set(out)].sort((a, b) => a.localeCompare(b));
}

async function openaiStyle(provider: string, base: string, apiKey: string, deps: TransportDeps): Promise<string[]> {
  const headers: Record<string, string> = apiKey ? { authorization: `Bearer ${apiKey}` } : {};
  const res = await request(`${base}/models`, { headers }, { provider, stage: 'list', timeoutMs: 15_000, ...deps });
  const json = await readJson(res, provider, 'list');
  return chatOnly(((json?.data ?? []) as Array<{ id?: unknown }>).map((m) => m.id));
}

async function anthropicStyle(provider: string, root: string, apiKey: string, bearer: boolean, deps: TransportDeps): Promise<string[]> {
  const headers: Record<string, string> = { ...ANTHROPIC_HEADERS, 'x-api-key': apiKey };
  if (bearer) headers.authorization = `Bearer ${apiKey}`;
  const res = await request(`${root}/v1/models?limit=1000`, { headers }, { provider, stage: 'list', timeoutMs: 15_000, ...deps });
  const json = await readJson(res, provider, 'list');
  return chatOnly(((json?.data ?? []) as Array<{ id?: unknown }>).map((m) => m.id));
}

function need(ok: boolean, provider: string, what: string): void {
  if (!ok) throw new ProviderError('not_configured', provider, 'list', `${what} not set`);
}

/** Lists the models the configured translation provider offers. */
export async function listModels(s: Settings['translate'], deps: TransportDeps = {}): Promise<string[]> {
  switch (s.provider) {
    case 'openai':
      need(!!s.openai.apiKey, 'openai', 'OpenAI API key');
      return openaiStyle('openai', 'https://api.openai.com/v1', s.openai.apiKey, deps);
    case 'anthropic':
      need(!!s.anthropic.apiKey, 'anthropic', 'Anthropic API key');
      return anthropicStyle('anthropic', 'https://api.anthropic.com', s.anthropic.apiKey, false, deps);
    case 'gemini': {
      need(!!s.gemini.apiKey, 'gemini', 'Gemini API key');
      const res = await request(
        'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
        { headers: { 'x-goog-api-key': s.gemini.apiKey } },
        { provider: 'gemini', stage: 'list', timeoutMs: 15_000, ...deps },
      );
      const json = await readJson(res, 'gemini', 'list');
      const models = (json?.models ?? []) as Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      return chatOnly(
        models
          .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
          .map((m) => m.name?.replace(/^models\//, '')),
      );
    }
    case 'local': {
      const base = s.local.baseUrl.trim().replace(/\/+$/, '');
      need(!!base, 'local', 'Local LLM URL');
      return openaiStyle('local', base, s.local.apiKey, deps);
    }
    case 'proxy': {
      need(!!s.proxy.baseUrl.trim() && !!s.proxy.apiKey, 'proxy', 'Proxy URL or key');
      const bases = proxyBases(s.proxy.baseUrl);
      try {
        return await openaiStyle('proxy', bases.openai, s.proxy.apiKey, deps);
      } catch (err) {
        if (!isFormatError(err)) throw err;
        return anthropicStyle('proxy', bases.anthropic, s.proxy.apiKey, true, deps);
      }
    }
  }
}

const PREFERRED = [/^gpt-4\.1-mini/, /^gpt-5.*mini/, /^gpt-4o-mini/, /haiku/, /flash(?!.*(lite|image|thinking))/, /mini/, /sonnet/];

/** A sensible default when the user hasn't picked a model: fast and cheap is enough to translate. */
export function suggestModel(models: string[]): string {
  for (const re of PREFERRED) {
    const hit = models.find((m) => re.test(m));
    if (hit) return hit;
  }
  return models[0] ?? '';
}
