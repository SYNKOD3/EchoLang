/** Messages between the ISOLATED content script (extension) and the MAIN-world page bridge. */

export type ToPage =
  | { type: 'hello' }
  | { type: 'mic-arm'; id: string; audio: ArrayBuffer }
  | { type: 'mic-disarm' }
  | { type: 'capture-arm'; id: string; timeoutMs: number }
  | { type: 'capture-disarm' };

export type ToExt =
  | { type: 'hello-ack' }
  | { type: 'mic-armed'; id: string }
  | { type: 'mic-started'; id: string; duration: number }
  | { type: 'mic-ended'; id: string }
  | { type: 'mic-error'; id: string; message: string }
  | { type: 'capture-armed'; id: string }
  | { type: 'capture-result'; id: string; audio: ArrayBuffer; mime: string }
  | { type: 'capture-error'; id: string; message: string };

export type Direction = 'to-page' | 'to-ext';

export interface BridgeEnvelope<M> {
  __echolang: true;
  dir: Direction;
  nonce: string;
  msg: M;
}

export interface WindowLike {
  addEventListener(type: 'message', listener: (e: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (e: MessageEvent) => void): void;
  postMessage(message: unknown, targetOrigin: string, transfer?: Transferable[]): void;
}

export function readEnvelope<M>(e: MessageEvent, win: unknown, dir: Direction): BridgeEnvelope<M> | null {
  if (e.source && e.source !== win) return null;
  const d = e.data as Partial<BridgeEnvelope<M>> | null;
  if (!d || typeof d !== 'object' || d.__echolang !== true || d.dir !== dir || typeof d.nonce !== 'string') return null;
  if (!d.msg || typeof (d.msg as { type?: unknown }).type !== 'string') return null;
  return d as BridgeEnvelope<M>;
}
