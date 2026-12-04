/**
 * WhatsApp Web DOM selectors. WhatsApp ships UI changes often, so every control is
 * located by several `data-icon` names and localized `aria-label`s. Run
 * `scripts/wa-dom-probe.js` in the WhatsApp Web console to check them.
 */

export type ControlKind = 'mic' | 'send' | 'cancelRecording' | 'play';

export const ICONS: Record<ControlKind, string[]> = {
  mic: ['ptt', 'mic-outlined', 'wds-ic-mic', 'wds-ic-mic-filled', 'ic-mic'],
  send: ['send', 'wds-ic-send-filled', 'wds-ic-send'],
  cancelRecording: ['delete', 'wds-ic-delete', 'wds-ic-delete-filled', 'ptt-cancel'],
  play: ['audio-play', 'wds-ic-play-filled', 'ic-play-arrow', 'wds-ic-play'],
};

export const LABELS: Record<ControlKind, string[]> = {
  mic: ['Voice message', 'Record voice message', 'Mensagem de voz', 'Gravar mensagem de voz', 'Mensaje de voz', 'Grabar mensaje de voz'],
  send: ['Send', 'Enviar'],
  cancelRecording: ['Delete', 'Cancel recording', 'Apagar', 'Excluir', 'Descartar', 'Eliminar', 'Borrar'],
  play: ['Play voice message', 'Play', 'Reproduzir mensagem de voz', 'Reproduzir', 'Reproducir mensaje de voz', 'Reproducir'],
};

const MESSAGE_ID_RE = /^(?:true|false)_/;
const CHAT_JID_RE = /^(?:true|false)_([^_]+)_/;

function clickable(el: Element): HTMLElement {
  return (el.closest('button,[role=button]') ?? el) as HTMLElement;
}

export function findByIcon(root: ParentNode, icons: string[]): HTMLElement | null {
  for (const icon of icons) {
    const el = root.querySelector(`[data-icon="${icon}"]`);
    if (el) return clickable(el);
  }
  return null;
}

export function findAllByIcon(root: ParentNode, icons: string[]): HTMLElement[] {
  const out = new Set<HTMLElement>();
  for (const icon of icons) root.querySelectorAll(`[data-icon="${icon}"]`).forEach((el) => out.add(clickable(el)));
  return [...out];
}

export function findByLabel(root: ParentNode, labels: string[]): HTMLElement | null {
  for (const label of labels) {
    const el = root.querySelector(`button[aria-label="${label}"],[role=button][aria-label="${label}"]`);
    if (el) return el as HTMLElement;
  }
  return null;
}

export function findControl(root: ParentNode | null | undefined, kind: ControlKind): HTMLElement | null {
  if (!root) return null;
  return findByIcon(root, ICONS[kind]) ?? findByLabel(root, LABELS[kind]);
}

export function parseChatJid(dataId: string | null | undefined): string | null {
  return dataId?.match(CHAT_JID_RE)?.[1] ?? null;
}

export const sel = {
  main: (doc: Document = document) => doc.querySelector<HTMLElement>('#main'),
  footer: (doc: Document = document) => doc.querySelector<HTMLElement>('#main footer'),
  header: (doc: Document = document) => doc.querySelector<HTMLElement>('#main header'),
  headerTitle(doc: Document = document): string | null {
    const header = sel.header(doc);
    if (!header) return null;
    const el = header.querySelector<HTMLElement>('span[dir=auto][title], span[dir=auto]');
    const text = (el?.getAttribute('title') || el?.textContent || '').trim();
    return text || null;
  },
  composer: (doc: Document = document) =>
    doc.querySelector<HTMLElement>('#main footer [contenteditable="true"][role="textbox"], #main footer [contenteditable="true"]'),
  micButton: (doc: Document = document) => findControl(sel.footer(doc), 'mic'),
  /** Present only while WhatsApp is recording a voice note. */
  recordingCancelButton: (doc: Document = document) => findControl(sel.footer(doc), 'cancelRecording'),
  recordingSendButton: (doc: Document = document) => findControl(sel.footer(doc), 'send'),
  /** Send button of the media preview (after paste/drop), which lives outside the chat footer. */
  mediaPreviewSendButton(doc: Document = document): HTMLElement | null {
    const footer = sel.footer(doc);
    const candidates = [
      ...findAllByIcon(doc, ICONS.send),
      ...LABELS.send.flatMap((l) => [...doc.querySelectorAll<HTMLElement>(`[role=button][aria-label="${l}"],button[aria-label="${l}"]`)]),
    ];
    return candidates.find((el) => !footer?.contains(el)) ?? null;
  },
  messages(doc: Document = document): HTMLElement[] {
    return [...doc.querySelectorAll<HTMLElement>('#main [data-id]')].filter((el) => MESSAGE_ID_RE.test(el.dataset.id ?? ''));
  },
  isIncoming: (msg: HTMLElement) => (msg.dataset.id ?? '').startsWith('false_'),
  audioPlayButton: (msg: HTMLElement) => findControl(msg, 'play'),
  isAudioMessage: (msg: HTMLElement) => !!sel.audioPlayButton(msg) || !!msg.querySelector('audio'),
  messageText(msg: HTMLElement): string {
    const el = msg.querySelector<HTMLElement>('[data-pre-plain-text] span.selectable-text, span.selectable-text');
    if (!el) return '';
    // Emoji are rendered as <img alt="…">; keep them.
    let out = '';
    const walk = (node: Node) => {
      const tag = node.nodeType === 1 ? (node as Element).tagName : '';
      if (node.nodeType === 3) out += node.textContent ?? '';
      else if (tag === 'IMG') out += (node as Element).getAttribute('alt') ?? '';
      else if (tag === 'BR') out += '\n';
      else node.childNodes.forEach(walk);
    };
    walk(el);
    return out.trim();
  },
};
