import type { LangCode } from '../../languages';
import type { FetchLike } from '../http';

export interface TranslateInput {
  text: string;
  from: LangCode | 'auto';
  to: LangCode;
  /** The text is an automatic speech transcript: also fix recognition errors and disfluencies. */
  speech?: boolean;
  /** Add ElevenLabs audio tags ([laughs], [excited]…) that match the speaker's emotion. */
  audioTags?: boolean;
}

export interface Translator {
  readonly id: string;
  translate(input: TranslateInput): Promise<string>;
}

export interface TransportDeps {
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
}
