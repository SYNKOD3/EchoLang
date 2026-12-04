import { ProviderError } from '../errors';
import { readJson, request } from '../http';
import { buildSystemPrompt, buildUserPrompt, cleanOutput } from './prompt';
import type { TransportDeps, Translator } from './types';

export interface AnthropicConfig extends TransportDeps {
  apiKey: string;
  model: string;
  baseUrl?: string;
  providerId?: 'anthropic' | 'proxy';
  /** Also send `Authorization: Bearer` (many resellers expect it instead of x-api-key). */
  bearer?: boolean;
}

export function createAnthropicTranslator(cfg: AnthropicConfig): Translator {
  const provider = cfg.providerId ?? 'anthropic';
  const base = cfg.baseUrl ?? 'https://api.anthropic.com';
  return {
    id: provider,
    async translate({ text, from, to, speech, audioTags }) {
      if (!cfg.apiKey) throw new ProviderError('not_configured', provider, 'translate', `${provider} API key not set`);
      const res = await request(
        `${base}/v1/messages`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
            ...(cfg.bearer ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: cfg.model,
            max_tokens: 4096,
            temperature: 0.2,
            system: buildSystemPrompt(to, from, speech, audioTags),
            messages: [{ role: 'user', content: buildUserPrompt(text) }],
          }),
        },
        { provider, stage: 'translate', fetchImpl: cfg.fetchImpl, sleep: cfg.sleep },
      );
      const json = await readJson(res, provider, 'translate');
      const blocks: Array<{ type?: string; text?: string }> = json?.content ?? [];
      const out = cleanOutput(blocks.filter((b) => b.type === 'text').map((b) => b.text ?? '').join(''));
      if (!out) throw new ProviderError('empty', provider, 'translate', 'Claude returned no text');
      return out;
    },
  };
}
