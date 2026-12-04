import { realClick, sleep as defaultSleep, waitFor } from './dom-utils';
import type { MicChannel } from './page-channel';
import { sel } from './selectors';

export type SendResult = 'voice' | 'file';

export interface SenderDeps {
  doc?: Document;
  channel: MicChannel;
  sleep?: (ms: number) => Promise<void>;
  /** How long to wait for WhatsApp's recording UI after clicking the mic. */
  recordingTimeoutMs?: number;
  fallback?: (mp3: Blob, doc: Document) => Promise<void>;
}

/**
 * Sends `mp3` as a native voice note: arms the page bridge so WhatsApp's own recorder
 * "hears" the MP3, clicks the mic, waits for playback to finish and clicks send.
 * If anything fails, cancels the recording and falls back to sending an audio file.
 */
export async function sendVoiceNote(
  mp3: Blob,
  deps: SenderDeps,
  onProgress?: (elapsed: number, total: number) => void,
): Promise<SendResult> {
  const doc = deps.doc ?? document;
  const sleep = deps.sleep ?? defaultSleep;
  const fallback = deps.fallback ?? sendAsFile;
  const { channel } = deps;

  const mic = sel.micButton(doc);
  if (!mic) {
    await fallback(mp3, doc);
    return 'file';
  }

  let progress: ReturnType<typeof setInterval> | undefined;
  try {
    const id = await channel.armMic(await mp3.arrayBuffer());
    const started = channel.waitFor('mic-started', id, 5000);
    realClick(mic);
    const { duration } = await started;

    const recording = await waitFor(() => sel.recordingCancelButton(doc), deps.recordingTimeoutMs ?? 3000);
    if (!recording) throw new Error('WhatsApp recording UI did not appear');

    const ended = channel.waitFor('mic-ended', id, (duration + 5) * 1000);
    const t0 = Date.now();
    onProgress?.(0, duration);
    progress = setInterval(() => onProgress?.(Math.min(duration, (Date.now() - t0) / 1000), duration), 250);
    await ended;
    clearInterval(progress);
    onProgress?.(duration, duration);

    await sleep(400); // let WhatsApp flush the last recorder chunk
    const send = sel.recordingSendButton(doc);
    if (!send) throw new Error('WhatsApp send button not found');
    realClick(send);
    return 'voice';
  } catch {
    clearInterval(progress);
    const cancel = sel.recordingCancelButton(doc);
    if (cancel) realClick(cancel);
    channel.disarmMic();
    await sleep(300);
    await fallback(mp3, doc);
    return 'file';
  }
}

/** Fallback B: pastes (or drops) the MP3 into the chat and clicks the media preview's send button. */
export async function sendAsFile(mp3: Blob, doc: Document = document): Promise<void> {
  const view = (doc.defaultView ?? window) as Window & typeof globalThis;
  const file = new view.File([mp3], `echolang-${Date.now()}.mp3`, { type: 'audio/mpeg' });
  const transfer = () => {
    const dt = new view.DataTransfer();
    dt.items.add(file);
    return dt;
  };

  const composer = sel.composer(doc);
  if (composer) {
    composer.focus();
    composer.dispatchEvent(new view.ClipboardEvent('paste', { clipboardData: transfer(), bubbles: true, cancelable: true }));
  }
  let send = await waitFor(() => sel.mediaPreviewSendButton(doc), 4000);

  if (!send) {
    const main = sel.main(doc);
    if (main) {
      const dt = transfer();
      for (const type of ['dragenter', 'dragover', 'drop']) {
        main.dispatchEvent(new view.DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
      }
    }
    send = await waitFor(() => sel.mediaPreviewSendButton(doc), 4000);
  }

  if (!send) throw new Error('Could not attach the audio file');
  realClick(send);
}
