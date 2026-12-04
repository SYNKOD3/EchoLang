/**
 * WhatsApp Web DOM selectors. WhatsApp ships UI changes often, so every control is
 * located by several `data-icon` names and localized `aria-label`s. Run
 * `scripts/wa-dom-probe.js` in the WhatsApp Web console to check them.
 */

export type ControlKind = 'mic' | 'send' | 'cancelRecording' | 'play';

export const ICONS: Record<ControlKind, string[]> = {
  mic: ['ptt', 'mic-outlined', 'wds-ic-mic', 'wds-ic-mic-filled', 'ic-mic'],
  send: ['send', 'wds-ic-send-filled', 'wds-ic-send', 'ic-send-filled', 'ic-send'],
  cancelRecording: ['delete', 'wds-ic-delete', 'wds-ic-delete-filled', 'ptt-cancel', 'ic-delete', 'ic-delete-outline'],
  play: ['audio-play', 'wds-ic-play-filled', 'ic-play-arrow', 'wds-ic-play', 'ic-play'],
};

export const LABELS: Record<ControlKind, string[]> = {
  mic: ['Voice message', 'Record voice message', 'Mensagem de voz', 'Gravar mensagem de voz', 'Mensaje de voz', 'Grabar mensaje de voz'],
  send: ['Send', 'Enviar'],
  cancelRecording: ['Delete', 'Cancel recording', 'Cancel', 'Cancelar', 'Apagar', 'Excluir', 'Descartar', 'Eliminar', 'Borrar'],
  play: ['Play voice message', 'Play', 'Reproduzir mensagem de voz', 'Reproduzir', 'Reproducir mensaje de voz', 'Reproducir'],
};

/** Buttons on the right of the chat header (calls, search, menu), in the order we prefer as an anchor. */
export const HEADER_LABELS = [
  'Ligação de vídeo', 'Chamada de vídeo', 'Video call', 'Videollamada', 'Llamada de video',
  'Ligação de voz', 'Chamada de voz', 'Voice call', 'Llamada de voz',
  'Pesquisar', 'Pesquisar mensagens', 'Search', 'Search messages', 'Buscar', 'Buscar mensajes',
  'Mais opções', 'Menu', 'More options', 'Más opciones',
];

/** Legacy ids carried the direction and chat: `false_<jid>_<id>`. Since 2026 they are a bare id. */
const LEGACY_ID_RE = /^(?:true|false)_/;
const CHAT_JID_RE = /^(?:true|false)_([^_]+)_/;

function clickable(el: Element): HTMLElement {
  return (el.closest('button,[role=button]') ?? el) as HTMLElement;
}

/** Icons are tagged with `data-icon` (older builds) or an SVG `<title>` (2026 builds). */
function svgsTitled(root: ParentNode, icon: string): Element[] {
  return [...root.querySelectorAll('svg title')].filter((t) => t.textContent?.trim() === icon).map((t) => t.parentElement ?? t);
}

export function findByIcon(root: ParentNode, icons: string[]): HTMLElement | null {
  for (const icon of icons) {
    const el = root.querySelector(`[data-icon="${icon}"]`) ?? svgsTitled(root, icon)[0];
    if (el) return clickable(el);
  }
  return null;
}

export function findAllByIcon(root: ParentNode, icons: string[]): HTMLElement[] {
  const out = new Set<HTMLElement>();
  for (const icon of icons) {
    root.querySelectorAll(`[data-icon="${icon}"]`).forEach((el) => out.add(clickable(el)));
    svgsTitled(root, icon).forEach((el) => out.add(clickable(el)));
  }
  return [...out];
}

type Direction = 'in' | 'out';

/** Direction from markers inside the message itself (legacy id prefix, bubble tail, legacy classes). */
function ownDirection(msg: HTMLElement): Direction | null {
  const id = msg.dataset.id ?? '';
  if (id.startsWith('false_')) return 'in';
  if (id.startsWith('true_')) return 'out';
  if (msg.querySelector('[data-icon="tail-in"], [data-testid="tail-in"]')) return 'in';
  if (msg.querySelector('[data-icon="tail-out"], [data-testid="tail-out"]')) return 'out';
  if (msg.matches('.message-in') || msg.querySelector('.message-in')) return 'in';
  if (msg.matches('.message-out') || msg.querySelector('.message-out')) return 'out';
  return null;
}

/** Incoming bubbles hug the left edge of their row, outgoing ones the right edge. */
function geometricDirection(msg: HTMLElement): Direction | null {
  const bubble = msg.querySelector<HTMLElement>('[data-testid="msg-container"]');
  if (!bubble) return null;
  const row = msg.getBoundingClientRect();
  const b = bubble.getBoundingClientRect();
  if (!row.width || !b.width) return null;
  const left = b.left - row.left;
  const right = row.right - b.right;
  if (Math.abs(left - right) < 8) return null;
  return left < right ? 'in' : 'out';
}

/** Only the first bubble of a run has a tail; the rest inherit the nearest earlier tail. */
function inheritedDirection(msg: HTMLElement): Direction | null {
  let row: Element | null = msg.closest('[role="row"]') ?? msg;
  while ((row = row.previousElementSibling)) {
    const prev = row.matches('[data-id]') ? (row as HTMLElement) : row.querySelector<HTMLElement>('[data-id]');
    const d = prev && ownDirection(prev);
    if (d) return d;
  }
  return null;
}

export function messageDirection(msg: HTMLElement): Direction | null {
  return ownDirection(msg) ?? geometricDirection(msg) ?? inheritedDirection(msg);
}

function isMessage(el: HTMLElement): boolean {
  return (
    LEGACY_ID_RE.test(el.dataset.id ?? '') ||
    (el.getAttribute('data-testid') ?? '').startsWith('conv-msg-') ||
    !!el.querySelector('[data-testid="msg-container"]')
  );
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
  footer: (doc: Document = document) =>
    doc.querySelector<HTMLElement>('#main footer') ?? doc.querySelector<HTMLElement>('#main [data-testid="compose-box"]'),
  header: (doc: Document = document) => doc.querySelector<HTMLElement>('#main header'),
  headerTitle(doc: Document = document): string | null {
    const header = sel.header(doc);
    if (!header) return null;
    const el = header.querySelector<HTMLElement>('span[dir=auto][title], span[dir=auto]');
    const text = (el?.getAttribute('title') || el?.textContent || '').trim();
    return text || null;
  },
  composer: (doc: Document = document) =>
    doc.querySelector<HTMLElement>('#main [data-testid="conversation-compose-box-input"][contenteditable="true"]') ??
    sel.footer(doc)?.querySelector<HTMLElement>('[contenteditable="true"][role="textbox"], [contenteditable="true"]') ??
    null,
  /** True when the user has typed something in the composer. */
  composerHasText: (doc: Document = document) => !!sel.composer(doc)?.textContent?.trim(),
  /** First action button of the chat header (call/search/menu), used to place the chat language chip. */
  headerAction(doc: Document = document): HTMLElement | null {
    const header = sel.header(doc);
    if (!header) return null;
    return findByLabel(header, HEADER_LABELS) ?? header.querySelector<HTMLElement>('[data-icon="search-alt"], [data-icon="menu"]')?.closest<HTMLElement>('button,[role=button]') ?? null;
  },
  /** The chat title element inside the header. */
  headerTitleEl: (doc: Document = document) => sel.header(doc)?.querySelector<HTMLElement>('span[dir=auto]') ?? null,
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
    return [...doc.querySelectorAll<HTMLElement>('#main [data-id]')].filter(isMessage);
  },
  isIncoming: (msg: HTMLElement) => messageDirection(msg) === 'in',
  audioPlayButton: (msg: HTMLElement) => findControl(msg, 'play'),
  isAudioMessage: (msg: HTMLElement) =>
    !!msg.querySelector('[data-testid="ptt_audio_body"], audio') || !!sel.audioPlayButton(msg),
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
