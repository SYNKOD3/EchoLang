import type { LangCode } from './languages';
import type { Translator } from './providers/translate/types';
import type { VoiceProvider } from './providers/voice/types';

export interface SpeechTranslation {
  transcript: string;
  detectedLang: LangCode | null;
  /** Equals the transcript when sameLanguage is true. */
  translation: string;
  sameLanguage: boolean;
}

export function createPipeline(deps: { voice: VoiceProvider; translator: Translator }) {
  async function translateSpeech(audio: Blob, to: LangCode): Promise<SpeechTranslation> {
    const { text, language } = await deps.voice.transcribe(audio);
    if (language && language === to) {
      return { transcript: text, detectedLang: language, translation: text, sameLanguage: true };
    }
    const translation = await deps.translator.translate({ text, from: language ?? 'auto', to });
    return { transcript: text, detectedLang: language, translation, sameLanguage: false };
  }

  function translateText(text: string, to: LangCode, from: LangCode | 'auto' = 'auto'): Promise<string> {
    return deps.translator.translate({ text, from, to });
  }

  function synthesize(text: string, voiceId: string): Promise<Blob> {
    return deps.voice.synthesize({ text, voiceId });
  }

  return { translateSpeech, translateText, synthesize };
}
