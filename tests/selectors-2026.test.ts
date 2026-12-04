import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { getActiveChat } from '../lib/wa/chat';
import { findByIcon, sel } from '../lib/wa/selectors';
import { rowChild } from '../lib/wa/ui/toolbar';
import { whatsappDom } from './dom';

// Mirrors the structure reported by scripts/wa-dom-probe.js on WhatsApp Web (Dec 2026).
const HTML = readFileSync('tests/fixtures/whatsapp-2026.html', 'utf8');
let doc: Document;

beforeEach(() => {
  doc = whatsappDom(HTML).doc;
});

describe('selectors (2026 DOM: bare data-id, tails, svg titles)', () => {
  it('lists messages without the legacy true_/false_ ids', () => {
    expect(sel.messages(doc).map((m) => m.dataset.id)).toEqual([
      'AC7B4A440F1C0DF38FF361C843FCF2AD',
      '3EB0AAA2',
      '3EB0BBB1',
      '3EB0BBB2',
      '3EB0AAA3',
    ]);
  });

  it('tells direction from the tail, and inherits it for the rest of a run', () => {
    expect(sel.messages(doc).map(sel.isIncoming)).toEqual([true, true, false, false, true]);
  });

  it('recognises voice notes and their play button', () => {
    const [text, audio] = sel.messages(doc);
    expect(sel.isAudioMessage(text)).toBe(false);
    expect(sel.isAudioMessage(audio)).toBe(true);
    expect(sel.audioPlayButton(audio)?.getAttribute('aria-label')).toBe('Reproduzir mensagem de voz');
    expect(sel.messageText(text)).toBe('Oi, tudo bem?');
  });

  it('finds the composer and the mic', () => {
    expect(sel.composer(doc)?.getAttribute('data-testid')).toBe('conversation-compose-box-input');
    expect(sel.micButton(doc)?.getAttribute('aria-label')).toBe('Mensagem de voz');
  });

  it('knows when the composer has text', () => {
    expect(sel.composerHasText(doc)).toBe(false);
    sel.composer(doc)!.textContent = 'Olá';
    expect(sel.composerHasText(doc)).toBe(true);
  });

  it('places the language chip before the header actions', () => {
    const action = sel.headerAction(doc)!;
    expect(action.getAttribute('aria-label')).toBe('Ligação de voz');
    expect(rowChild(action, sel.header(doc)!, sel.headerTitleEl(doc)).className).toBe('actions');
  });

  it('finds icons by svg title', () => {
    expect(findByIcon(sel.footer(doc)!, ['ic-add'])?.getAttribute('aria-label')).toBe('Anexar');
  });

  it('falls back to a title key when ids carry no jid', () => {
    expect(getActiveChat(doc)).toEqual({ key: 'title:Maria', title: 'Maria' });
  });

  it('finds the recording controls (Cancelar / Enviar, svg titles only)', () => {
    expect(sel.recordingCancelButton(doc)).toBeNull();
    const footer = sel.footer(doc)!;
    footer.replaceChildren();
    footer.insertAdjacentHTML(
      'beforeend',
      `<div data-testid="compose-box">
        <div aria-label="Cancelar"><button aria-label="Cancelar"><svg><title>ic-delete</title></svg></button></div>
        <div aria-label="Pausar gravação"><button aria-label="Pausar gravação"><svg><title>ic-pause-filled</title></svg></button></div>
        <button aria-label="Ativar a visualização única"><svg><title>wds-ic-view-once</title></svg></button>
        <button aria-label="Enviar"><svg><title>ic-send-filled</title></svg></button>
      </div>`,
    );
    expect(sel.recordingCancelButton(doc)?.tagName).toBe('BUTTON');
    expect(sel.recordingCancelButton(doc)?.getAttribute('aria-label')).toBe('Cancelar');
    expect(sel.recordingSendButton(doc)?.getAttribute('aria-label')).toBe('Enviar');
    expect(sel.mediaPreviewSendButton(doc)).toBeNull();
  });
});
