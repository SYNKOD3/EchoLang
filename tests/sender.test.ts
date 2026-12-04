import { describe, expect, it, vi } from 'vitest';
import type { MicChannel } from '../lib/wa/page-channel';
import { sel } from '../lib/wa/selectors';
import { sendVoiceNote } from '../lib/wa/sender';
import { whatsappDom } from './dom';

const RECORDING_UI =
  '<div class="rec"><button aria-label="Delete" id="rec-cancel"><span data-icon="delete"></span></button>' +
  '<button aria-label="Send" id="rec-send"><span data-icon="send"></span></button></div>';

function fakeChannel() {
  return {
    armMic: vi.fn(async (_audio: ArrayBuffer) => 'id1'),
    disarmMic: vi.fn(() => {}),
    waitFor: vi.fn(async (type: string, id: string) =>
      type === 'mic-started' ? { type, id, duration: 0.05 } : { type, id },
    ) as unknown as MicChannel['waitFor'],
  } satisfies MicChannel;
}

function setup(opts: { showsRecordingUi: boolean }) {
  const { doc } = whatsappDom();
  const clicks: string[] = [];
  doc.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('button,[role=button]');
    clicks.push(btn?.id || btn?.getAttribute('aria-label') || '?');
  });
  sel.micButton(doc)!.addEventListener('click', () => {
    if (opts.showsRecordingUi) sel.footer(doc)!.insertAdjacentHTML('beforeend', RECORDING_UI);
  });
  const channel = fakeChannel();
  const fallback = vi.fn(async () => {});
  const mp3 = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' });
  const deps = { doc, channel, fallback, sleep: async () => {}, recordingTimeoutMs: 150 };
  return { doc, clicks, channel, fallback, mp3, deps };
}

describe('sendVoiceNote', () => {
  it('records through the bridge and clicks send', async () => {
    const { clicks, channel, fallback, mp3, deps } = setup({ showsRecordingUi: true });
    const progress = vi.fn();
    await expect(sendVoiceNote(mp3, deps, progress)).resolves.toBe('voice');
    expect(clicks).toEqual(['Voice message', 'rec-send']);
    expect([...new Uint8Array(channel.armMic.mock.calls[0][0])]).toEqual([1, 2, 3]);
    expect(progress).toHaveBeenLastCalledWith(0.05, 0.05);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('falls back to a file when there is no mic button', async () => {
    const { doc, channel, fallback, mp3, deps } = setup({ showsRecordingUi: true });
    sel.micButton(doc)!.remove();
    await expect(sendVoiceNote(mp3, deps)).resolves.toBe('file');
    expect(fallback).toHaveBeenCalledWith(mp3, doc);
    expect(channel.armMic).not.toHaveBeenCalled();
  });

  it('cancels, disarms and falls back when the recording UI never shows', async () => {
    const { clicks, channel, fallback, mp3, deps } = setup({ showsRecordingUi: false });
    await expect(sendVoiceNote(mp3, deps)).resolves.toBe('file');
    expect(clicks).toEqual(['Voice message']);
    expect(channel.disarmMic).toHaveBeenCalled();
    expect(fallback).toHaveBeenCalled();
  });

  it('cancels an started recording when the bridge fails mid-way', async () => {
    const { clicks, channel, fallback, mp3, deps } = setup({ showsRecordingUi: true });
    (channel.waitFor as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (type: string, id: string) => {
      if (type === 'mic-ended') throw new Error('timeout');
      return { type, id, duration: 0.05 };
    });
    await expect(sendVoiceNote(mp3, deps)).resolves.toBe('file');
    expect(clicks).toEqual(['Voice message', 'rec-cancel']);
    expect(channel.disarmMic).toHaveBeenCalled();
    expect(fallback).toHaveBeenCalled();
  });
});
