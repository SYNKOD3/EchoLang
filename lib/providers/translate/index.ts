import type { Settings } from '../../types';
import { createAnthropicTranslator } from './anthropic';
import { createGeminiTranslator } from './gemini';
import { createOpenAITranslator } from './openai';
import type { TransportDeps, Translator } from './types';

export function createTranslator(s: Settings['translate'], deps: TransportDeps = {}): Translator {
  switch (s.provider) {
    case 'gemini':
      return createGeminiTranslator({ ...s.gemini, ...deps });
    case 'openai':
      return createOpenAITranslator({ ...s.openai, providerId: 'openai', ...deps });
    case 'anthropic':
      return createAnthropicTranslator({ ...s.anthropic, ...deps });
    case 'local':
      return createOpenAITranslator({
        apiKey: s.local.apiKey,
        model: s.local.model,
        baseUrl: s.local.baseUrl,
        providerId: 'local',
        temperature: 0.2,
        ...deps,
      });
  }
}
