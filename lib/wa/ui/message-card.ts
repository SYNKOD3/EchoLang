import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langName, langTag } from './language-select';

export type CardKind = 'audio' | 'text';

export interface CardHandlers {
  onTranslate(): void;
  onListen(): void;
}

export interface CardResult {
  from: LangCode | null;
  to: LangCode;
  translation: string;
  original: string;
  sameLanguage: boolean;
}

const CSS = `
:host { display: block; margin: 2px 0 6px; max-width: min(520px, 75%); }
.idle-text { opacity: 0; transition: opacity .15s; }
:host-context([data-id]:hover) .idle-text, .idle-text:focus-within { opacity: 1; }
.row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12.5px; }
.original { margin-top: 6px; color: var(--el-muted); font-style: italic; white-space: pre-wrap; }
.listen.playing { color: var(--el-accent); border-color: var(--el-accent); }
`;

/** Translation UI attached under an incoming message. */
export class MessageCard {
  readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private listenBtn: HTMLButtonElement | null = null;

  constructor(
    readonly msg: HTMLElement,
    readonly kind: CardKind,
    private readonly handlers: CardHandlers,
  ) {
    const { host, root } = createShadowHost('echolang-card', CSS);
    this.host = host;
    this.root = root;
    host.addEventListener('click', (e) => e.stopPropagation()); // don't open WhatsApp's message menu
    msg.appendChild(host);
    this.align();
  }

  isAttachedTo(msg: HTMLElement): boolean {
    return this.msg === msg && msg.contains(this.host);
  }

  /** Lines the card up with the message bubble (incoming bubbles are indented by the avatar column). */
  private align(): void {
    const rowRect = this.msg.getBoundingClientRect();
    if (!rowRect.width) return;
    for (const el of this.msg.querySelectorAll<HTMLElement>('div')) {
      const r = el.getBoundingClientRect();
      if (r.height > 20 && r.width > 40 && r.width < rowRect.width * 0.95) {
        this.host.style.marginLeft = `${Math.max(0, Math.round(r.left - rowRect.left))}px`;
        return;
      }
    }
  }

  private render(...children: (Node | null | false)[]): void {
    this.host.hidden = false;
    this.listenBtn = null;
    const wrap = h('div', null);
    for (const c of children) if (c) wrap.appendChild(c);
    // Keep the <style> element (first child) and replace the rest.
    while (this.root.childNodes.length > 1) this.root.lastChild!.remove();
    this.root.appendChild(wrap);
  }

  showIdle(): void {
    this.render(
      h(
        'div',
        { class: `row${this.kind === 'text' ? ' idle-text' : ''}` },
        h('button', { class: 'el-pill', onclick: () => this.handlers.onTranslate() }, icon('translate'), t('msg_translate')),
      ),
    );
  }

  showLoading(stageKey: string): void {
    this.render(h('div', { class: 'row el-muted' }, h('span', { class: 'el-spinner' }), t(stageKey)));
  }

  showError(message: string, retry: () => void): void {
    this.render(
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'el-error' }, message),
        h('button', { class: 'el-pill', onclick: retry }, t('common_retry')),
      ),
    );
  }

  hide(): void {
    this.host.hidden = true;
  }

  showResult(r: CardResult): void {
    const tag = r.from ? `${langTag(r.from)} → ${langTag(r.to)}` : `→ ${langTag(r.to)}`;
    const original = h('div', { class: 'original', hidden: true }, r.original);
    const toggle = h('button', {
      class: 'el-link',
      textContent: t('msg_showOriginal'),
      onclick: () => {
        original.hidden = !original.hidden;
        toggle.textContent = t(original.hidden ? 'msg_showOriginal' : 'msg_hideOriginal');
      },
    });
    const listen =
      this.kind === 'audio'
        ? h('button', { class: 'el-pill listen', onclick: () => this.handlers.onListen() }, icon('play'), t('msg_listen'))
        : null;

    if (r.sameLanguage) {
      this.render(
        h('div', { class: 'el-card' }, h('div', { class: 'row' }, h('span', { class: 'el-tag' }, `${t('msg_alreadyIn')} ${langName(r.from ?? r.to)}`)), this.kind === 'audio' ? r.original : null),
      );
      return;
    }
    this.render(
      h(
        'div',
        { class: 'el-card' },
        h('div', { class: 'el-tag' }, tag),
        h('div', null, r.translation),
        h('div', { class: 'row', style: 'margin-top:6px' }, listen, toggle),
        original,
      ),
    );
    this.listenBtn = listen;
  }

  setListening(on: boolean): void {
    this.listenBtn?.classList.toggle('playing', on);
  }
}
