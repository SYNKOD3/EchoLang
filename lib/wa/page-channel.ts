import { readEnvelope, type ToExt, type ToPage, type WindowLike } from './bridge-protocol';

type ExtType = ToExt['type'];
type ExtMsg<T extends ExtType> = Extract<ToExt, { type: T }>;
type WithId = Extract<ToExt, { id: string }>;

const ERROR_FOR: Partial<Record<ExtType, ExtType>> = {
  'mic-armed': 'mic-error',
  'mic-started': 'mic-error',
  'mic-ended': 'mic-error',
  'capture-armed': 'capture-error',
  'capture-result': 'capture-error',
};

export interface MicChannel {
  armMic(audio: ArrayBuffer): Promise<string>;
  disarmMic(): void;
  waitFor<T extends WithId['type']>(type: T, id: string, timeoutMs: number): Promise<ExtMsg<T>>;
}

export interface CaptureChannel {
  capturePlayback(trigger: () => void, timeoutMs: number): Promise<{ audio: ArrayBuffer; mime: string }>;
}

export class BridgeTimeoutError extends Error {}

let counter = 0;
const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** ISOLATED-world side of the bridge (see page-bridge.ts). */
export class PageChannel implements MicChannel, CaptureChannel {
  private readonly nonce: string;
  private readonly listeners = new Set<(msg: ToExt) => void>();
  /** Recent messages, so a waiter registered slightly late still sees its message. */
  private readonly backlog: ToExt[] = [];
  private connected: Promise<void> | null = null;

  constructor(
    private readonly win: WindowLike,
    private readonly opts: { origin: string; nonce?: string; helloIntervalMs?: number; connectTimeoutMs?: number },
  ) {
    this.nonce = opts.nonce ?? newId();
    win.addEventListener('message', (e) => {
      const env = readEnvelope<ToExt>(e, win, 'to-ext');
      if (!env || env.nonce !== this.nonce) return;
      this.backlog.push(env.msg);
      if (this.backlog.length > 30) this.backlog.shift();
      for (const l of [...this.listeners]) l(env.msg);
    });
  }

  private send(msg: ToPage, transfer?: Transferable[]): void {
    this.win.postMessage({ __echolang: true, dir: 'to-page', nonce: this.nonce, msg }, this.opts.origin, transfer);
  }

  connect(): Promise<void> {
    this.connected ??= new Promise<void>((resolve, reject) => {
      const interval = setInterval(() => this.send({ type: 'hello' }), this.opts.helloIntervalMs ?? 200);
      const timeout = setTimeout(() => {
        cleanup();
        this.connected = null;
        reject(new BridgeTimeoutError('EchoLang page bridge did not answer'));
      }, this.opts.connectTimeoutMs ?? 5000);
      const listener = (msg: ToExt) => {
        if (msg.type !== 'hello-ack') return;
        cleanup();
        resolve();
      };
      const cleanup = () => {
        clearInterval(interval);
        clearTimeout(timeout);
        this.listeners.delete(listener);
      };
      this.listeners.add(listener);
      this.send({ type: 'hello' });
    });
    return this.connected;
  }

  waitFor<T extends WithId['type']>(type: T, id: string, timeoutMs: number): Promise<ExtMsg<T>> {
    const errorType = ERROR_FOR[type];
    return new Promise((resolve, reject) => {
      const check = (msg: ToExt): boolean => {
        if (!('id' in msg) || msg.id !== id) return false;
        if (msg.type === type) {
          resolve(msg as ExtMsg<T>);
          return true;
        }
        if (errorType && msg.type === errorType) {
          reject(new Error((msg as { message?: string }).message ?? 'bridge error'));
          return true;
        }
        return false;
      };
      if (this.backlog.some(check)) return;
      const timer = setTimeout(() => {
        this.listeners.delete(listener);
        reject(new BridgeTimeoutError(`Timed out waiting for ${type}`));
      }, timeoutMs);
      const listener = (msg: ToExt) => {
        if (!check(msg)) return;
        clearTimeout(timer);
        this.listeners.delete(listener);
      };
      this.listeners.add(listener);
    });
  }

  async armMic(audio: ArrayBuffer): Promise<string> {
    await this.connect();
    const id = newId();
    const armed = this.waitFor('mic-armed', id, 3000);
    const copy = audio.slice(0);
    this.send({ type: 'mic-arm', id, audio: copy }, [copy]);
    await armed;
    return id;
  }

  disarmMic(): void {
    this.send({ type: 'mic-disarm' });
  }

  async capturePlayback(trigger: () => void, timeoutMs: number): Promise<{ audio: ArrayBuffer; mime: string }> {
    await this.connect();
    const id = newId();
    const armed = this.waitFor('capture-armed', id, 3000);
    this.send({ type: 'capture-arm', id, timeoutMs });
    await armed;
    const result = this.waitFor('capture-result', id, timeoutMs + 15_000);
    try {
      trigger();
    } catch (err) {
      this.send({ type: 'capture-disarm' });
      throw err;
    }
    const msg = await result;
    return { audio: msg.audio, mime: msg.mime };
  }
}
