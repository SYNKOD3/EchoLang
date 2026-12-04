export interface EncodedAudio {
  b64: string;
  mime: string;
}

const EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
};

export function extensionForMime(mime: string): string {
  const base = mime.split(';')[0].trim().toLowerCase();
  return EXTENSIONS[base] ?? 'bin';
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encodeAudio(blob: Blob): Promise<EncodedAudio> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { b64: bytesToBase64(bytes), mime: blob.type || 'application/octet-stream' };
}

export function decodeAudio(audio: EncodedAudio): Blob {
  return new Blob([base64ToBytes(audio.b64)], { type: audio.mime });
}
