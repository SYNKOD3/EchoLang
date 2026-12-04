import { decodeAudio, encodeAudio } from '../audio';
import type { Envelope, Request } from '../messages';
import { createPipeline } from '../pipeline';
import { ProviderError } from '../providers/errors';
import { createTranslator } from '../providers/translate/index';
import { listModels } from '../providers/translate/models';
import type { Translator } from '../providers/translate/types';
import { supportsAudioTags } from '../providers/voice/audio-tags';
import { createVoiceProvider } from '../providers/voice/index';
import type { VoiceProvider } from '../providers/voice/types';
import type { Store } from '../storage';
import type { Settings } from '../types';

export interface HandlerDeps {
  store: Store;
  openOptions: () => Promise<void>;
  makeVoice?: (s: Settings['voice']) => VoiceProvider;
  makeTranslator?: (s: Settings['translate']) => Translator;
  listModels?: (s: Settings['translate']) => Promise<string[]>;
}

function toProviderError(err: unknown, provider: string, stage: 'test' | 'other'): ProviderError {
  return err instanceof ProviderError
    ? err
    : new ProviderError('bad_response', provider, stage, err instanceof Error ? err.message : String(err));
}

export function createHandler(deps: HandlerDeps) {
  const makeVoice = deps.makeVoice ?? ((s: Settings['voice']) => createVoiceProvider(s));
  const makeTranslator =
    deps.makeTranslator ?? ((s: Settings['translate']) => createTranslator(s, { proxyFormats: deps.store.proxyFormats }));

  async function testProvider(settings: Settings, which: 'voice' | 'translate'): Promise<{ ok: true }> {
    const provider = which === 'voice' ? settings.voice.provider : settings.translate.provider;
    try {
      if (which === 'voice') {
        await makeVoice(settings.voice).testConnection();
      } else {
        const to = settings.myLang === 'en' ? 'es' : settings.myLang;
        await makeTranslator(settings.translate).translate({ text: 'Hello', from: 'en', to });
      }
      await deps.store.setStatus(which, { ok: true, at: Date.now() });
      return { ok: true };
    } catch (err) {
      const pe = toProviderError(err, provider, 'test');
      await deps.store.setStatus(which, { ok: false, at: Date.now(), error: pe.toJSON() });
      throw pe;
    }
  }

  async function handle(req: Request): Promise<unknown> {
    const settings = await deps.store.getSettings();
    const pipeline = () =>
      createPipeline({ voice: makeVoice(settings.voice), translator: makeTranslator(settings.translate) });

    switch (req.type) {
      case 'speech/translate':
        // Your own voice notes (polish) may get emotion tags when the TTS voice can perform them.
        return pipeline().translateSpeech(decodeAudio(req.audio), req.to, {
          polish: req.polish,
          audioTags: !!req.polish && settings.emotionTags && supportsAudioTags(settings.voice),
        });
      case 'text/translate':
        return {
          translation: await pipeline().translateText(req.text, req.to, req.from ?? 'auto', {
            speech: req.speech,
            audioTags: !!req.speech && settings.emotionTags && supportsAudioTags(settings.voice),
          }),
        };
      case 'speech/synthesize': {
        const voiceId = req.voice === 'send' ? settings.sendVoiceId : settings.readVoiceId;
        if (!voiceId) throw new ProviderError('not_configured', settings.voice.provider, 'tts', 'No voice selected');
        return encodeAudio(await pipeline().synthesize(req.text, voiceId));
      }
      case 'models/list':
        return (deps.listModels ?? listModels)(settings.translate);
      case 'voices/list':
        return makeVoice(settings.voice).listVoices();
      case 'voices/clone': {
        const result = await makeVoice(settings.voice).cloneVoice({
          name: req.name,
          samples: req.samples.map(decodeAudio),
        });
        await deps.store.saveSettings({
          clonedVoice: { id: result.voiceId, name: req.name, provider: settings.voice.provider },
          sendVoiceId: result.voiceId,
        });
        return result;
      }
      case 'provider/test':
        return testProvider(settings, req.which);
      case 'options/open':
        await deps.openOptions();
        return { ok: true };
      default:
        throw new ProviderError('bad_response', 'extension', 'other', `Unknown request ${(req as { type: string }).type}`);
    }
  }

  return async function handleRequest(req: Request): Promise<Envelope> {
    try {
      return { ok: true, data: await handle(req) };
    } catch (err) {
      return { ok: false, error: toProviderError(err, 'extension', 'other').toJSON() };
    }
  };
}
