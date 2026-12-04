import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64, decodeAudio, encodeAudio, extensionForMime } from '../lib/audio';
import { formatSeconds } from '../lib/format';

describe('audio helpers', () => {
  it('round-trips bytes through base64 (large input)', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('encodes and decodes a Blob preserving type', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' });
    const enc = await encodeAudio(blob);
    expect(enc).toEqual({ b64: 'AQID', mime: 'audio/mpeg' });
    const back = decodeAudio(enc);
    expect(back.type).toBe('audio/mpeg');
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it.each([
    ['audio/webm;codecs=opus', 'webm'],
    ['audio/ogg', 'ogg'],
    ['audio/mpeg', 'mp3'],
    ['audio/wav', 'wav'],
    ['application/x-unknown', 'bin'],
  ])('extensionForMime(%s) = %s', (mime, ext) => {
    expect(extensionForMime(mime)).toBe(ext);
  });

  it('formats seconds as m:ss', () => {
    expect(formatSeconds(0)).toBe('0:00');
    expect(formatSeconds(65.7)).toBe('1:05');
  });
});
