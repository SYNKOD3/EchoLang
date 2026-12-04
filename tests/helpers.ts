import { vi } from 'vitest';
import type { FetchLike } from '../lib/providers/http';

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

export function textResponse(text: string, status: number): Response {
  return new Response(text, { status });
}

export function audioResponse(bytes: number[] = [1, 2, 3], type = 'audio/mpeg'): Response {
  return new Response(new Uint8Array(bytes), { status: 200, headers: { 'content-type': type } });
}

/** A fetch mock that returns the given responses in order and records calls. */
export function queueFetch(...responses: Response[]) {
  return vi.fn<FetchLike>(async () => {
    const next = responses.shift();
    if (!next) throw new Error('queueFetch: no more responses');
    return next;
  });
}

export const noSleep = async (): Promise<void> => {};

export function headersOf(init: RequestInit | undefined): Record<string, string> {
  return (init?.headers ?? {}) as Record<string, string>;
}
