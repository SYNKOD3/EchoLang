import { ProviderError } from '../errors';
import { readJson, request } from '../http';
import { buildSystemPrompt, buildUserPrompt, cleanOutput } from './prompt';
import type { TransportDeps, Translator } from './types';

export interface OpenAIConfig extends TransportDeps {
  apiKey: string;
  model: string;
  baseUrl?: string;
  providerId?: 'openai' | 'local' | 'proxy';
  /** Omitted for OpenAI cloud: newer models reject non-default temperatures. */
  temperature?: number;
}

export function createOpenAITranslator(cfg: OpenAIConfig): Translator {
  const provider = cfg.providerId ?? 'openai';
  const base = (cfg.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
  return {
    id: provider,
    async translate({ text, from, to, speech, audioTags }) {
      if (provider !== 'local' && !cfg.apiKey) {
        throw new ProviderError('not_configured', provider, 'translate', `${provider} API key not set`);
      }
      if (provider === 'local' && (!cfg.model || !cfg.baseUrl)) {
        throw new ProviderError('not_configured', provider, 'translate', 'Local LLM URL or model not set');
      }
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (cfg.apiKey) headers.authorization = `Bearer ${cfg.apiKey}`;
      const res = await request(
        `${base}/chat/completions`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: cfg.model,
            messages: [
              { role: 'system', content: buildSystemPrompt(to, from, speech, audioTags) },
              { role: 'user', content: buildUserPrompt(text) },
            ],
            ...(cfg.temperature !== undefined ? { temperature: cfg.temperature } : {}),
          }),
        },
        {
          provider,
          stage: 'translate',
          timeoutMs: provider === 'local' ? 120_000 : 30_000,
          fetchImpl: cfg.fetchImpl,
          sleep: cfg.sleep,
        },
      );
      const json = await readJson(res, provider, 'translate');
      const out = cleanOutput(String(json?.choices?.[0]?.message?.content ?? ''));
      if (!out) throw new ProviderError('empty', provider, 'translate', `${provider} returned no text`);
      return out;
    },
  };
}
