import { ProviderError, bodyDetail, classifyHttpError, type Stage } from './errors';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface RequestOptions {
  provider: string;
  stage: Stage;
  timeoutMs?: number;
  retries?: number;
  /** VoiceStudio answers 403 for disallowed origins; map that to `cors`. */
  forbiddenMeans?: 'auth' | 'cors';
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function request(url: string, init: RequestInit, opts: RequestOptions): Promise<Response> {
  const { provider, stage, timeoutMs = 30_000, retries = 1, forbiddenMeans = 'auth' } = opts;
  const doFetch: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  const sleep = opts.sleep ?? defaultSleep;

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await doFetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      throw ProviderError.fromFetchError(err, provider, stage);
    }
    if (res.ok) return res;

    const body = await res.text().catch(() => '');
    let kind = classifyHttpError(res.status, body);
    if (res.status === 403 && forbiddenMeans === 'cors' && kind === 'auth') kind = 'cors';
    if (kind === 'rate_limit' && attempt < retries) {
      await sleep(2000);
      continue;
    }
    // Summarize from the full body: a truncated JSON body would lose the provider's explanation.
    const summary = bodyDetail(body) ?? body.slice(0, 300);
    throw new ProviderError(kind, provider, stage, `${provider} HTTP ${res.status}: ${summary}`, res.status);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson<T = any>(res: Response, provider: string, stage: Stage): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    throw new ProviderError('bad_response', provider, stage, `${provider} returned invalid JSON`);
  }
}
