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
  /**
   * Transcribes and translates a voice message. The LLM also cleans the transcript up
   * (recognition errors, fillers, punctuation). `polish` runs that clean-up even when no
   * translation is needed, e.g. before your own words are spoken by the TTS voice.
   */
  async function translateSpeech(
    audio: Blob,
    to: LangCode,
    opts: { polish?: boolean; audioTags?: boolean } = {},
  ): Promise<SpeechTranslation> {
    const tags = opts.audioTags ? { audioTags: true } : {};
    const { text, language } = await deps.voice.transcribe(audio);
    if (!text.trim()) return { transcript: text, detectedLang: language, translation: text, sameLanguage: !!language && language === to };
    if (language && language === to) {
      const translation = opts.polish ? await deps.translator.translate({ text, from: language, to, speech: true, ...tags }) : text;
      return { transcript: text, detectedLang: language, translation, sameLanguage: true };
    }
    const translation = await deps.translator.translate({ text, from: language ?? 'auto', to, speech: true, ...tags });
    return { transcript: text, detectedLang: language, translation, sameLanguage: false };
  }

  function translateText(
    text: string,
    to: LangCode,
    from: LangCode | 'auto' = 'auto',
    opts: { speech?: boolean; audioTags?: boolean } = {},
  ): Promise<string> {
    return deps.translator.translate({
      text,
      from,
      to,
      ...(opts.speech ? { speech: true } : {}),
      ...(opts.audioTags ? { audioTags: true } : {}),
    });
  }

  function synthesize(text: string, voiceId: string): Promise<Blob> {
    return deps.voice.synthesize({ text, voiceId });
  }

  return { translateSpeech, translateText, synthesize };
}
