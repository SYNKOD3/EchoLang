import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langName, langTag } from './language-select';

export type CardKind = 'audio' | 'text';

/**
 * Minimized state the user chose per message id (survives WhatsApp re-rendering the row).
 * Without a choice, received translations open expanded and your own transcriptions minimized.
 */
const collapsedById = new Map<string, boolean>();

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

/** Sits right under the message: a reaction-like chip, then a bubble shaped like WhatsApp's own. */
const CSS = `
:host { display: block; margin: -2px 0 8px; max-width: min(520px, 75%); }
.idle-text { opacity: 0; transform: translateY(-2px); transition: opacity .15s, transform .15s; }
:host-context([data-id]:hover) .idle-text, .idle-text:focus-within { opacity: 1; transform: none; }
.chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px 0 8px; border-radius: 13px; border: none;
  background: var(--el-panel); color: var(--el-muted); box-shadow: var(--el-shadow); font-size: 12.5px; font-weight: 500; cursor: pointer; }
button.chip:hover { color: var(--el-green-text); }
.chip svg { width: 15px; height: 15px; color: var(--el-green); }
:host(.own) { margin-left: auto; }
:host(.own) .wrap { display: flex; flex-direction: column; align-items: flex-end; }
.chip .chev { width: 16px; height: 16px; color: var(--el-muted); margin-right: -4px; }
.chip .langs { color: var(--el-muted); font-weight: 400; }
.min { margin-left: auto; width: 24px; height: 24px; margin-right: -4px; border: none; border-radius: 50%; background: transparent; padding: 0;
  color: var(--el-muted); display: grid; place-items: center; cursor: pointer; }
.min:hover { background: var(--el-hover); color: var(--el-text); }
.min svg { width: 18px; height: 18px; }
.section { margin-top: 6px; }
.section .lbl { font-size: 11.5px; font-weight: 500; color: var(--el-muted); text-transform: uppercase; letter-spacing: .3px; margin-bottom: 1px; }
.chip .el-spinner { width: 13px; height: 13px; border-width: 2px; }
.chip.err { color: var(--el-danger); cursor: default; max-width: 100%; }
.chip.err svg { color: var(--el-danger); }
.chip.err span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chip .el-link { font-size: 12.5px; margin-left: 4px; }

.bubble { position: relative; display: inline-block; max-width: 100%; padding: 6px 9px 7px; border-radius: 7.5px;
  background: var(--el-bubble-in); box-shadow: var(--el-shadow); animation: el-in .16s ease-out; }
.head { display: flex; align-items: center; gap: 6px; font-size: 12.8px; font-weight: 500; color: var(--el-green-text); margin-bottom: 2px; }
.head svg { width: 14px; height: 14px; }
.head .langs { color: var(--el-muted); font-weight: 400; }
.text { white-space: pre-wrap; word-break: break-word; font-size: 14.2px; color: var(--el-text); }
.foot { display: flex; align-items: center; gap: 14px; margin-top: 5px; }
.listen.playing { color: var(--el-danger); }
.quote { margin-top: 6px; padding: 5px 8px 6px 10px; border-radius: 6px; border-left: 4px solid var(--el-green); background: var(--el-hover);
  color: var(--el-muted); font-size: 13.2px; white-space: pre-wrap; word-break: break-word; }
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
    /** The user's own (outgoing) message: right-aligned, "Transcribe" instead of "Translate". */
    readonly own = false,
  ) {
    const { host, root } = createShadowHost('echolang-card', CSS);
    this.host = host;
    this.root = root;
    host.addEventListener('click', (e) => e.stopPropagation()); // don't open WhatsApp's message menu
    host.classList.toggle('own', own);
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
    const bubble = this.msg.querySelector<HTMLElement>('[data-testid="msg-container"]');
    if (bubble) {
      const b = bubble.getBoundingClientRect();
      if (this.own) this.host.style.marginRight = `${Math.max(0, Math.round(rowRect.right - b.right))}px`;
      else this.host.style.marginLeft = `${Math.max(0, Math.round(b.left - rowRect.left))}px`;
      return;
    }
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
    const wrap = h('div', { class: 'wrap' });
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
        h(
          'button',
          {
            class: 'chip',
            onclick: () => {
              // You asked for this one: show it open, even if it's your own voice note.
              collapsedById.set(this.id, false);
              this.handlers.onTranslate();
            },
          },
          icon('translate'),
          t(this.own ? 'msg_transcribe' : 'msg_translate'),
        ),
      ),
    );
  }

  showLoading(stageKey: string): void {
    this.render(h('span', { class: 'chip', role: 'status' }, h('span', { class: 'el-spinner' }), t(stageKey)));
  }

  showError(message: string, retry: () => void): void {
    this.render(
      h(
        'div',
        { class: 'chip err', role: 'alert', title: message },
        icon('alert'),
        h('span', null, message),
        h('button', { class: 'el-link', onclick: retry }, t('common_retry')),
      ),
    );
  }

  hide(): void {
    this.host.hidden = true;
  }

  private get id(): string {
    return this.msg.dataset.id ?? '';
  }

  showResult(r: CardResult): void {
    const langs = r.from ? `${langTag(r.from)} → ${langTag(r.to)}` : `→ ${langTag(r.to)}`;
    const title = r.sameLanguage ? `${t('msg_alreadyIn')} ${langName(r.from ?? r.to)}` : t('msg_translation');
    const toggleCollapsed = (collapse: boolean) => {
      collapsedById.set(this.id, collapse);
      this.showResult(r);
    };

    if (collapsedById.get(this.id) ?? this.own) {
      const chev = icon('expand');
      chev.classList.add('chev');
      this.render(
        h(
          'button',
          { class: 'chip', title: t('msg_expand'), 'aria-expanded': 'false', onclick: () => toggleCollapsed(false) },
          icon('translate'),
          h('span', null, title),
          r.sameLanguage ? null : h('span', { class: 'langs' }, langs),
          chev,
        ),
      );
      return;
    }

    const head = h(
      'div',
      { class: 'head' },
      icon('translate'),
      h('span', null, title),
      r.sameLanguage ? null : h('span', { class: 'langs' }, `· ${langs}`),
      h('button', { class: 'min', title: t('msg_minimize'), 'aria-label': t('msg_minimize'), onclick: () => toggleCollapsed(true) }, icon('collapse')),
    );

    if (r.sameLanguage) {
      this.render(h('div', { class: 'bubble' }, head, this.kind === 'audio' ? h('div', { class: 'text' }, r.original) : null));
      return;
    }

    const listen =
      this.kind === 'audio'
        ? h('button', { class: 'el-link listen', onclick: () => this.handlers.onListen() }, icon('play'), t('msg_listen'))
        : null;

    // Own voice notes show both versions; for received messages the original is one click away.
    if (this.own) {
      this.render(
        h(
          'div',
          { class: 'bubble' },
          head,
          h('div', { class: 'section' }, h('div', { class: 'lbl' }, `${t('msg_original')} · ${langTag(r.from)}`), h('div', { class: 'text' }, r.original)),
          h('div', { class: 'section' }, h('div', { class: 'lbl' }, `${t('msg_translation')} · ${langTag(r.to)}`), h('div', { class: 'text' }, r.translation)),
          listen ? h('div', { class: 'foot' }, listen) : null,
        ),
      );
      this.listenBtn = listen;
      return;
    }

    const original = h('div', { class: 'quote', hidden: true }, r.original);
    const toggle = h('button', {
      class: 'el-link',
      textContent: t('msg_showOriginal'),
      onclick: () => {
        original.hidden = !original.hidden;
        toggle.textContent = t(original.hidden ? 'msg_showOriginal' : 'msg_hideOriginal');
      },
    });
    this.render(
      h(
        'div',
        { class: 'bubble' },
        head,
        h('div', { class: 'text' }, r.translation),
        h('div', { class: 'foot' }, listen, toggle),
        original,
      ),
    );
    this.listenBtn = listen;
  }

  setListening(on: boolean): void {
    const btn = this.listenBtn;
    if (!btn) return;
    btn.classList.toggle('playing', on);
    btn.replaceChildren(icon(on ? 'stop' : 'play'), t('msg_listen'));
  }
}
