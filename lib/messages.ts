import type { EncodedAudio } from './audio';
import type { LangCode } from './languages';
import type { SpeechTranslation } from './pipeline';
import { ProviderError, type SerializedProviderError } from './providers/errors';
import type { Voice } from './types';

export type Request =
  | { type: 'speech/translate'; audio: EncodedAudio; to: LangCode; polish?: boolean }
  | { type: 'text/translate'; text: string; to: LangCode; from?: LangCode | 'auto'; speech?: boolean }
  | { type: 'speech/synthesize'; text: string; voice: 'send' | 'read' }
  | { type: 'voices/list' }
  | { type: 'models/list' }
  | { type: 'voices/clone'; name: string; samples: EncodedAudio[] }
  | { type: 'provider/test'; which: 'voice' | 'translate' }
  | { type: 'options/open' };

export interface ResponseMap {
  'speech/translate': SpeechTranslation;
  'text/translate': { translation: string };
  'speech/synthesize': EncodedAudio;
  'voices/list': Voice[];
  'models/list': string[];
  'voices/clone': { voiceId: string };
  'provider/test': { ok: true };
  'options/open': { ok: true };
}

export type Envelope<T = unknown> = { ok: true; data: T } | { ok: false; error: SerializedProviderError };

export type Transport = (req: Request) => Promise<unknown>;

export function createClient(transport: Transport) {
  async function call<R extends Request>(req: R): Promise<ResponseMap[R['type']]> {
    let env: Envelope<ResponseMap[R['type']]> | undefined;
    try {
      env = (await transport(req)) as Envelope<ResponseMap[R['type']]> | undefined;
    } catch (err) {
      throw new ProviderError('network', 'extension', 'other', err instanceof Error ? err.message : String(err));
    }
    if (!env) throw new ProviderError('network', 'extension', 'other', 'No response from the EchoLang background');
    if (env.ok) return env.data;
    throw ProviderError.fromSerialized(env.error);
  }

  return {
    call,
    openOptions: () => call({ type: 'options/open' }),
  };
}

export type Client = ReturnType<typeof createClient>;
