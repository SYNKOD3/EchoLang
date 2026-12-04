import { beforeEach, describe, expect, it } from 'vitest';
import { getActiveChat } from '../lib/wa/chat';
import { parseChatJid, sel } from '../lib/wa/selectors';
import { whatsappDom } from './dom';

let doc: Document;

beforeEach(() => {
  doc = whatsappDom().doc;
});

describe('selectors', () => {
  it('finds the composer and the mic button', () => {
    expect(sel.composer(doc)?.getAttribute('role')).toBe('textbox');
    expect(sel.micButton(doc)?.tagName).toBe('BUTTON');
  });

  it('lists messages and tells incoming from outgoing', () => {
    const msgs = sel.messages(doc);
    expect(msgs).toHaveLength(4);
    expect(msgs.filter(sel.isIncoming)).toHaveLength(2);
  });

  it('tells audio from text and extracts text with emoji', () => {
    const [text, audio] = sel.messages(doc);
    expect(sel.isAudioMessage(text)).toBe(false);
    expect(sel.isAudioMessage(audio)).toBe(true);
    expect(sel.audioPlayButton(audio)?.tagName).toBe('BUTTON');
    expect(sel.messageText(text)).toBe('Hello, how are you? 😀');
    expect(sel.messageText(audio)).toBe('');
  });

  it('parses the chat jid', () => {
    expect(parseChatJid('false_5511999990000@c.us_3EB0AAA1')).toBe('5511999990000@c.us');
    expect(parseChatJid('false_120363000000@g.us_3EB0_5511888@c.us')).toBe('120363000000@g.us');
    expect(parseChatJid('garbage')).toBeNull();
  });

  it('detects the active chat', () => {
    expect(getActiveChat(doc)).toEqual({ key: '5511999990000@c.us', title: 'Maria' });
    for (const m of sel.messages(doc)) m.remove();
    expect(getActiveChat(doc)).toEqual({ key: 'title:Maria', title: 'Maria' });
    doc.querySelector('#main')!.remove();
    expect(getActiveChat(doc)).toBeNull();
  });

  it('finds recording controls only while recording', () => {
    expect(sel.recordingCancelButton(doc)).toBeNull();
    sel.footer(doc)!.insertAdjacentHTML(
      'beforeend',
      '<div class="rec"><button aria-label="Delete"><span data-icon="delete"></span></button><button aria-label="Send"><span data-icon="send"></span></button></div>',
    );
    expect(sel.recordingCancelButton(doc)?.getAttribute('aria-label')).toBe('Delete');
    expect(sel.recordingSendButton(doc)?.getAttribute('aria-label')).toBe('Send');
  });

  it('media preview send ignores the footer send button', () => {
    sel.footer(doc)!.insertAdjacentHTML('beforeend', '<button id="footer-send"><span data-icon="send"></span></button>');
    doc.querySelector('#side')!.remove();
    expect(sel.mediaPreviewSendButton(doc)).toBeNull();
    doc.body.insertAdjacentHTML(
      'beforeend',
      '<div class="overlay"><div role="button" id="preview-send" aria-label="Send"><span data-icon="wds-ic-send-filled"></span></div></div>',
    );
    expect(sel.mediaPreviewSendButton(doc)?.id).toBe('preview-send');
  });
});
