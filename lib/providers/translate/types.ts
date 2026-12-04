import type { LangCode } from '../../languages';
import type { FetchLike } from '../http';

export interface TranslateInput {
  text: string;
  from: LangCode | 'auto';
  to: LangCode;
}

export interface Translator {
  readonly id: string;
  translate(input: TranslateInput): Promise<string>;
}

export interface TransportDeps {
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
}
