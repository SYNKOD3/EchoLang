import { describe, expect, it, vi } from 'vitest';
import type { WindowLike } from '../lib/wa/bridge-protocol';
import { installPageBridge, LEAD_IN_SECONDS } from '../lib/wa/page-bridge';
import { PageChannel } from '../lib/wa/page-channel';

const ORIGIN = 'https://web.whatsapp.com';

/** Both worlds share one window: every postMessage reaches every listener, asynchronously. */
class FakeWindow implements WindowLike {
  private readonly listeners = new Set<(e: MessageEvent) => void>();
  postMessage(message: unknown, _origin: string, transfer?: Transferable[]): void {
    const data = structuredClone(message, { transfer });
    setTimeout(() => {
      const e = { data, source: this } as unknown as MessageEvent;
      for (const l of [...this.listeners]) l(e);
    }, 0);
  }
  addEventListener(_type: 'message', l: (e: MessageEvent) => void): void {
    this.listeners.add(l);
  }
  removeEventListener(_type: 'message', l: (e: MessageEvent) => void): void {
    this.listeners.delete(l);
  }
}

function setup() {
  const win = new FakeWindow();
  const realStream = { id: 'real' } as unknown as MediaStream;
  const trackStop = vi.fn();
  const track = { stop: trackStop };
  const synthetic = { id: 'synthetic', getTracks: () => [track] } as unknown as MediaStream;
  const source = { buffer: null as unknown, onended: null as ((ev: Event) => unknown) | null, connect: vi.fn(), start: vi.fn() };
  const ctx = {
    currentTime: 1,
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    decodeAudioData: vi.fn(async () => ({ duration: 2 })),
    createMediaStreamDestination: () => ({ stream: synthetic }),
    createBufferSource: () => source,
  };
  const originalGum = vi.fn(async () => realStream);
  const mediaDevicesProto = {
    getUserMedia: originalGum as (c?: MediaStreamConstraints) => Promise<MediaStream>,
    enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'cam' }] as MediaDeviceInfo[],
  };
  const permissionsProto = {
    query: async (d: PermissionDescriptor) => ({ name: d.name, state: 'prompt', ping(this: { state: string }) { return this.state; } }) as unknown as PermissionStatus,
  };
  const originalPlay = vi.fn(async () => {});
  const mediaElementProto = { play: originalPlay as () => Promise<void> };
  const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/ogg' } }));
  installPageBridge({ win, origin: ORIGIN, mediaDevicesProto, permissionsProto, mediaElementProto, createAudioContext: () => ctx, fetchImpl });
  const channel = new PageChannel(win, { origin: ORIGIN, nonce: 'n1', helloIntervalMs: 20, connectTimeoutMs: 300 });
  return { win, channel, mediaDevicesProto, permissionsProto, mediaElementProto, originalGum, originalPlay, source, ctx, trackStop, synthetic, realStream, fetchImpl };
}

describe('page bridge + channel', () => {
  it('handshakes', async () => {
    const { channel } = setup();
    await expect(channel.connect()).resolves.toBeUndefined();
  });

  it('ignores a second nonce once paired', async () => {
    const { win, channel } = setup();
    await channel.connect();
    const intruder = new PageChannel(win, { origin: ORIGIN, nonce: 'other', helloIntervalMs: 20, connectTimeoutMs: 150 });
    await expect(intruder.connect()).rejects.toThrow(/did not answer/);
  });

  it('passes getUserMedia through when not armed', async () => {
    const { mediaDevicesProto, originalGum, realStream } = setup();
    await expect(mediaDevicesProto.getUserMedia({ audio: true })).resolves.toBe(realStream);
    expect(originalGum).toHaveBeenCalledOnce();
  });

  it('serves a synthetic stream when armed and reports start/end', async () => {
    const { channel, mediaDevicesProto, originalGum, source, synthetic, ctx, trackStop } = setup();
    const id = await channel.armMic(new Uint8Array([9, 9]).buffer);

    // A video-only request is not ours: passes through and keeps the mic armed.
    await mediaDevicesProto.getUserMedia({ video: true });
    expect(originalGum).toHaveBeenCalledOnce();

    const started = channel.waitFor('mic-started', id, 1000);
    await expect(mediaDevicesProto.getUserMedia({ audio: true })).resolves.toBe(synthetic);
    expect((await started).duration).toBeCloseTo(2 + LEAD_IN_SECONDS);
    expect(source.start).toHaveBeenCalledWith(1 + LEAD_IN_SECONDS);
    expect(originalGum).toHaveBeenCalledOnce();

    const ended = channel.waitFor('mic-ended', id, 1000);
    source.onended?.(new Event('ended'));
    await expect(ended).resolves.toMatchObject({ type: 'mic-ended', id });

    (synthetic.getTracks()[0] as unknown as { stop(): void }).stop();
    expect(trackStop).toHaveBeenCalled();
    expect(ctx.close).toHaveBeenCalled();

    // Arming is one-shot.
    await mediaDevicesProto.getUserMedia({ audio: true });
    expect(originalGum).toHaveBeenCalledTimes(2);
  });

  it('reports a granted microphone and an input device only while armed', async () => {
    const { channel, mediaDevicesProto, permissionsProto } = setup();
    const mic = { name: 'microphone' as PermissionName };
    expect((await permissionsProto.query(mic)).state).toBe('prompt');
    expect((await mediaDevicesProto.enumerateDevices()).map((d) => d.kind)).toEqual(['videoinput']);
    await channel.armMic(new Uint8Array([1]).buffer);
    const status = (await permissionsProto.query(mic)) as unknown as { state: string; ping(): string };
    expect(status.state).toBe('granted');
    expect(status.ping()).toBe('prompt'); // methods still run against the real object
    expect((await permissionsProto.query({ name: 'camera' as PermissionName })).state).toBe('prompt');
    expect((await mediaDevicesProto.enumerateDevices()).map((d) => d.kind)).toEqual(['videoinput', 'audioinput']);
  });

  it('captures the next playback and restores the element', async () => {
    const { channel, mediaElementProto, originalPlay, fetchImpl } = setup();
    const el = Object.assign(Object.create(mediaElementProto), {
      currentSrc: 'blob:https://web.whatsapp.com/abc',
      src: '',
      muted: false,
      currentTime: 4,
      pause: vi.fn(),
    }) as { play(): Promise<void>; pause: ReturnType<typeof vi.fn>; muted: boolean; currentTime: number };

    const result = await channel.capturePlayback(() => void el.play(), 1000);
    expect([...new Uint8Array(result.audio)]).toEqual([1, 2, 3]);
    expect(result.mime).toBe('audio/ogg');
    expect(fetchImpl).toHaveBeenCalledWith('blob:https://web.whatsapp.com/abc');
    expect(originalPlay).toHaveBeenCalledOnce();
    expect(el.pause).toHaveBeenCalled();
    expect(el.currentTime).toBe(0);
    expect(el.muted).toBe(false);

    // One-shot: the next play is untouched.
    await el.play();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('reports a capture timeout when nothing plays', async () => {
    const { channel } = setup();
    await expect(channel.capturePlayback(() => {}, 50)).rejects.toThrow('timeout');
  });
});
