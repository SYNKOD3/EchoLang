export type ErrorKind =
  | 'not_configured'
  | 'auth'
  | 'quota'
  | 'rate_limit'
  | 'network'
  | 'cors'
  | 'empty'
  | 'timeout'
  | 'bad_response';

export type Stage = 'stt' | 'translate' | 'tts' | 'clone' | 'list' | 'test' | 'other';

export interface SerializedProviderError {
  name: 'ProviderError';
  kind: ErrorKind;
  provider: string;
  stage: Stage;
  status?: number;
  message: string;
}

export function isSerializedProviderError(x: unknown): x is SerializedProviderError {
  return (
    typeof x === 'object' &&
    x !== null &&
    (x as { name?: unknown }).name === 'ProviderError' &&
    typeof (x as { kind?: unknown }).kind === 'string'
  );
}

export class ProviderError extends Error {
  readonly kind: ErrorKind;
  readonly provider: string;
  readonly stage: Stage;
  readonly status?: number;

  constructor(kind: ErrorKind, provider: string, stage: Stage, message?: string, status?: number) {
    super(message ?? `${provider} ${stage} failed (${kind})`);
    this.name = 'ProviderError';
    this.kind = kind;
    this.provider = provider;
    this.stage = stage;
    this.status = status;
  }

  toJSON(): SerializedProviderError {
    return {
      name: 'ProviderError',
      kind: this.kind,
      provider: this.provider,
      stage: this.stage,
      status: this.status,
      message: this.message,
    };
  }

  static fromSerialized(s: SerializedProviderError): ProviderError {
    return new ProviderError(s.kind, s.provider, s.stage, s.message, s.status);
  }

  /** Converts an error thrown by fetch() into a ProviderError. */
  static fromFetchError(err: unknown, provider: string, stage: Stage): ProviderError {
    if (err instanceof ProviderError) return err;
    const name = (err as { name?: string } | null)?.name;
    const message = err instanceof Error ? err.message : String(err);
    if (name === 'TimeoutError' || name === 'AbortError') return new ProviderError('timeout', provider, stage, message);
    if (err instanceof TypeError) return new ProviderError('network', provider, stage, message);
    return new ProviderError('bad_response', provider, stage, message);
  }
}

export function classifyHttpError(status: number, bodyText: string): ErrorKind {
  const body = bodyText.toLowerCase();
  if (status === 402 || body.includes('quota') || body.includes('credit balance') || body.includes('insufficient_quota')) {
    return 'quota';
  }
  if (status === 429 || status === 529) return 'rate_limit';
  if (status === 401) return 'auth';
  if (status === 403) {
    return body.includes('origin') || body.includes('cors') || body.includes('cross-site') ? 'cors' : 'auth';
  }
  if (status === 400 && (body.includes('api key') || body.includes('api_key'))) return 'auth';
  return 'bad_response';
}

/** The provider's own explanation inside an error response body (JSON or short plain text). */
export function bodyDetail(rawBody: string): string | null {
  const body = rawBody.trim();
  if (!body) return null;
  let text: unknown = null;
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    const pick = (v: unknown): unknown =>
      typeof v === 'string' ? v : v && typeof v === 'object' ? (v as Record<string, unknown>).message : null;
    text = pick(j.detail) ?? pick(j.error) ?? j.message ?? null;
  } catch {
    text = /^[^<{[]/.test(body) ? body : null;
  }
  if (typeof text !== 'string' || !text.trim()) return null;
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > 220 ? `${clean.slice(0, 217)}…` : clean;
}

/** Pulls the provider's explanation out of an HTTP error message (`<provider> HTTP 401: <detail>`). */
export function providerDetail(message: string): string | null {
  const m = /HTTP \d{3}: ([\s\S]*)$/.exec(message);
  return m ? bodyDetail(m[1]) : null;
}
