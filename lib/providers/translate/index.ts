import type { Settings } from '../../types';
import { createAnthropicTranslator } from './anthropic';
import { createGeminiTranslator } from './gemini';
import { createOpenAITranslator } from './openai';
import { createProxyTranslator, memoryFormatCache, type FormatCache } from './proxy';
import type { TransportDeps, Translator } from './types';

const sharedFormats = memoryFormatCache();

export function createTranslator(
  s: Settings['translate'],
  { proxyFormats, ...deps }: TransportDeps & { proxyFormats?: FormatCache } = {},
): Translator {
  switch (s.provider) {
    case 'proxy':
      return createProxyTranslator({ ...s.proxy, formats: proxyFormats ?? sharedFormats, ...deps });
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
