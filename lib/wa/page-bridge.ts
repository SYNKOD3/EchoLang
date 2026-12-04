import { readEnvelope, type ToExt, type ToPage, type WindowLike } from './bridge-protocol';

/** Seconds of silence before the synthetic voice starts, so WhatsApp's recorder is ready. */
export const LEAD_IN_SECONDS = 0.3;

interface MinimalAudioContext {
  readonly currentTime: number;
  resume(): Promise<void>;
  close(): Promise<void>;
  decodeAudioData(data: ArrayBuffer): Promise<{ duration: number }>;
  createMediaStreamDestination(): { stream: MediaStream };
  createBufferSource(): {
    buffer: unknown;
    onended: ((ev: Event) => unknown) | null;
    connect(dest: unknown): unknown;
    start(when?: number): void;
  };
}

interface MediaElementLike {
  play(): Promise<void>;
  pause(): void;
  muted: boolean;
  currentTime: number;
  readonly currentSrc: string;
  readonly src: string;
}

export interface PageBridgeDeps {
  win: WindowLike;
  origin: string;
  mediaDevicesProto: {
    getUserMedia(constraints?: MediaStreamConstraints): Promise<MediaStream>;
    enumerateDevices?(): Promise<MediaDeviceInfo[]>;
  };
  /** Optional: while armed, report the microphone permission as granted. */
  permissionsProto?: { query(descriptor: PermissionDescriptor): Promise<PermissionStatus> };
  mediaElementProto: { play(): Promise<void> };
  createAudioContext: () => MinimalAudioContext;
  fetchImpl: (url: string) => Promise<Response>;
}

/**
 * Runs in the page (MAIN world). When armed by the extension:
 * - the next `getUserMedia({audio})` returns a stream that plays the given MP3 instead of the mic;
 * - the next `HTMLMediaElement.play()` is captured: its audio bytes are sent to the extension.
 */
export function installPageBridge(deps: PageBridgeDeps): void {
  const { win } = deps;
  let nonce: string | null = null;
  let mic: { id: string; audio: ArrayBuffer } | null = null;
  let capture: { id: string; timer: ReturnType<typeof setTimeout> } | null = null;

  const post = (msg: ToExt, transfer?: Transferable[]) => {
    if (nonce) win.postMessage({ __echolang: true, dir: 'to-ext', nonce, msg }, deps.origin, transfer);
  };

  win.addEventListener('message', (e) => {
    const env = readEnvelope<ToPage>(e, win, 'to-page');
    if (!env) return;
    const msg = env.msg;
    if (msg.type === 'hello') {
      nonce ??= env.nonce;
      if (env.nonce === nonce) post({ type: 'hello-ack' });
      return;
    }
    if (env.nonce !== nonce) return;
    switch (msg.type) {
      case 'mic-arm':
        mic = { id: msg.id, audio: msg.audio };
        post({ type: 'mic-armed', id: msg.id });
        break;
      case 'mic-disarm':
        mic = null;
        break;
      case 'capture-arm': {
        if (capture) clearTimeout(capture.timer);
        const id = msg.id;
        capture = {
          id,
          timer: setTimeout(() => {
            if (capture?.id !== id) return;
            capture = null;
            post({ type: 'capture-error', id, message: 'timeout' });
          }, msg.timeoutMs),
        };
        post({ type: 'capture-armed', id });
        break;
      }
      case 'capture-disarm':
        if (capture) clearTimeout(capture.timer);
        capture = null;
        break;
    }
  });

  async function syntheticStream(armed: { id: string; audio: ArrayBuffer }): Promise<MediaStream> {
    const ctx = deps.createAudioContext();
    await ctx.resume().catch(() => {});
    const buffer = await ctx.decodeAudioData(armed.audio.slice(0));
    const dest = ctx.createMediaStreamDestination();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(dest);
    source.onended = () => {
      post({ type: 'mic-ended', id: armed.id });
    };
    source.start(ctx.currentTime + LEAD_IN_SECONDS);
    const stream = dest.stream;
    for (const track of stream.getTracks()) {
      const stop = track.stop.bind(track);
      track.stop = () => {
        stop();
        void ctx.close().catch(() => {});
      };
    }
    post({ type: 'mic-started', id: armed.id, duration: buffer.duration + LEAD_IN_SECONDS });
    return stream;
  }

  const originalGetUserMedia = deps.mediaDevicesProto.getUserMedia;
  deps.mediaDevicesProto.getUserMedia = function (this: unknown, constraints?: MediaStreamConstraints) {
    const armed = mic;
    if (!armed || !constraints?.audio) return originalGetUserMedia.call(this, constraints);
    mic = null;
    return syntheticStream(armed).catch((err: unknown) => {
      post({ type: 'mic-error', id: armed.id, message: err instanceof Error ? err.message : String(err) });
      // Never fall back to the real microphone: that would send the user's raw voice.
      throw err;
    });
  };

  // While armed, WhatsApp must not stop at its own "allow microphone" / "no microphone" checks.
  const originalEnumerate = deps.mediaDevicesProto.enumerateDevices;
  if (originalEnumerate) {
    deps.mediaDevicesProto.enumerateDevices = async function (this: unknown) {
      const devices = await originalEnumerate.call(this);
      if (!mic || devices.some((d) => d.kind === 'audioinput')) return devices;
      const fake = { deviceId: 'echolang', groupId: 'echolang', kind: 'audioinput', label: 'EchoLang', toJSON: () => ({}) };
      return [...devices, fake as unknown as MediaDeviceInfo];
    };
  }
  const permissions = deps.permissionsProto;
  if (permissions) {
    const originalQuery = permissions.query;
    permissions.query = async function (this: unknown, descriptor: PermissionDescriptor) {
      const status = await originalQuery.call(this, descriptor);
      if (!mic || descriptor?.name !== ('microphone' as PermissionName) || status.state === 'granted') return status;
      return new Proxy(status, {
        get: (target, prop) => {
          if (prop === 'state') return 'granted';
          const value = Reflect.get(target, prop, target) as unknown;
          return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        },
      });
    };
  }

  const originalPlay = deps.mediaElementProto.play;
  deps.mediaElementProto.play = function (this: MediaElementLike) {
    const armed = capture;
    if (!armed) return originalPlay.call(this);
    capture = null;
    clearTimeout(armed.timer);
    const el = this;
    const wasMuted = el.muted;
    el.muted = true;
    const result = originalPlay.call(el);
    const restore = () => {
      el.pause();
      el.currentTime = 0;
      el.muted = wasMuted;
    };
    void (async () => {
      try {
        const src = el.currentSrc || el.src;
        if (!src) throw new Error('no source');
        const res = await deps.fetchImpl(src);
        const blob = await res.blob();
        const audio = await blob.arrayBuffer();
        restore();
        post({ type: 'capture-result', id: armed.id, audio, mime: blob.type || res.headers.get('content-type') || 'audio/ogg' }, [audio]);
      } catch (err) {
        restore();
        post({ type: 'capture-error', id: armed.id, message: err instanceof Error ? err.message : String(err) });
      }
    })();
    return result;
  };
}
