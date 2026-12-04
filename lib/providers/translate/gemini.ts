import { ProviderError } from '../errors';
import { readJson, request } from '../http';
import { buildSystemPrompt, buildUserPrompt, cleanOutput } from './prompt';
import type { TransportDeps, Translator } from './types';

export interface GeminiConfig extends TransportDeps {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export function createGeminiTranslator(cfg: GeminiConfig): Translator {
  const provider = 'gemini';
  const base = cfg.baseUrl ?? 'https://generativelanguage.googleapis.com';
  return {
    id: provider,
    async translate({ text, from, to, speech, audioTags }) {
      if (!cfg.apiKey) throw new ProviderError('not_configured', provider, 'translate', 'Gemini API key not set');
      const res = await request(
        `${base}/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildSystemPrompt(to, from, speech, audioTags) }] },
            contents: [{ role: 'user', parts: [{ text: buildUserPrompt(text) }] }],
            generationConfig: { temperature: 0.2 },
          }),
        },
        { provider, stage: 'translate', fetchImpl: cfg.fetchImpl, sleep: cfg.sleep },
      );
      const json = await readJson(res, provider, 'translate');
      const parts: Array<{ text?: string }> = json?.candidates?.[0]?.content?.parts ?? [];
      const out = cleanOutput(parts.map((p) => p.text ?? '').join(''));
      if (!out) throw new ProviderError('empty', provider, 'translate', 'Gemini returned no text');
      return out;
    },
  };
}
