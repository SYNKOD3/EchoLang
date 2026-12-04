import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import type { ChatPrefs } from '../../types';
import { sel } from '../selectors';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langTag, languageSelect } from './language-select';

export interface ToolbarHandlers {
  onRecord(): void;
  onTranslateText(): void;
  onChatLang(lang: LangCode): void;
  onAutoChange(auto: boolean): void;
}

/** Inline in WhatsApp's composer row, styled like its native icons. */
const CSS = `
:host { display: flex; align-items: center; flex: none; align-self: center; margin: 0 2px; --el-icon: #54656f; }
:host-context(.dark) { --el-icon: #aebac1; }
.b { width: 40px; height: 40px; border: none; border-radius: 50%; background: transparent; color: var(--el-icon);
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; position: relative; }
.b:hover { background: rgba(134, 150, 160, .15); }
.b svg { width: 24px; height: 24px; fill: currentColor; }
.lang { width: auto; min-width: 36px; padding: 0 7px; border-radius: 20px; font-size: 13px; font-weight: 700; letter-spacing: .4px; }
.lang.auto { color: var(--el-accent); }
.rec::after { content: ''; position: absolute; top: 9px; right: 9px; width: 7px; height: 7px; border-radius: 50%; background: var(--el-accent); }
.rec.recording { color: #fff; background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; }
.rec.recording::after { display: none; }
`;

const POPOVER_CSS = `
:host { position: fixed; z-index: 1000; }
.pop { width: 290px; }
.hint { font-size: 12px; margin: 6px 0 0 24px; }
`;

export class Toolbar {
  readonly host: HTMLElement;
  private readonly popHost: HTMLElement;
  private readonly recordBtn: HTMLButtonElement;
  private readonly langBtn: HTMLButtonElement;
  private readonly popover: HTMLDivElement;
  private prefs: ChatPrefs | null = null;
  private defaultLang: LangCode = 'en';

  constructor(private readonly handlers: ToolbarHandlers) {
    const bar = createShadowHost('echolang-toolbar', CSS);
    this.host = bar.host;
    this.langBtn = h('button', { class: 'b lang', title: t('toolbar_chatSettings'), onclick: () => this.togglePopover() });
    const translateBtn = h(
      'button',
      { class: 'b', title: t('toolbar_translateText'), onclick: () => handlers.onTranslateText() },
      icon('translate'),
    );
    this.recordBtn = h('button', { class: 'b rec', title: t('toolbar_record'), onclick: () => handlers.onRecord() }, icon('mic'));
    bar.root.append(this.langBtn, translateBtn, this.recordBtn);

    const pop = createShadowHost('echolang-popover', POPOVER_CSS);
    this.popHost = pop.host;
    this.popover = h('div', { class: 'el-panel pop' });
    pop.root.appendChild(this.popover);
    this.popHost.hidden = true;

    document.addEventListener(
      'mousedown',
      (e) => {
        if (this.popHost.hidden) return;
        const path = e.composedPath();
        if (!path.includes(this.popHost) && !path.includes(this.langBtn)) this.closePopover();
      },
      true,
    );
  }

  /** Keeps the buttons right before WhatsApp's mic (or send) button; removes them when no chat is open. */
  update(doc: Document = document): void {
    const footer = sel.footer(doc);
    const anchor = footer && (sel.micButton(doc) ?? sel.recordingSendButton(doc));
    if (!footer || !anchor) {
      this.host.remove();
      this.closePopover();
      return;
    }
    const slot = rowChild(anchor, footer, sel.composer(doc));
    if (slot.parentElement && (this.host.parentElement !== slot.parentElement || this.host.nextElementSibling !== slot)) {
      slot.parentElement.insertBefore(this.host, slot);
    }
    if (!this.popHost.hidden) this.placePopover();
  }

  setChat(prefs: ChatPrefs, defaultLang: LangCode): void {
    this.prefs = prefs;
    this.defaultLang = defaultLang;
    this.langBtn.textContent = langTag(prefs.targetLang ?? defaultLang);
    this.langBtn.classList.toggle('auto', prefs.auto);
    if (!this.popHost.hidden) this.renderPopover();
  }

  setRecording(on: boolean): void {
    this.recordBtn.classList.toggle('recording', on);
    this.recordBtn.replaceChildren(icon(on ? 'stop' : 'mic'));
  }

  private togglePopover(): void {
    if (this.popHost.hidden) {
      this.renderPopover();
      if (!this.popHost.isConnected) document.body.appendChild(this.popHost);
      this.popHost.hidden = false;
      this.placePopover();
    } else this.closePopover();
  }

  private closePopover(): void {
    this.popHost.hidden = true;
  }

  /** Opens upwards, right-aligned with the language button. */
  private placePopover(): void {
    const r = this.langBtn.getBoundingClientRect();
    this.popHost.style.bottom = `${Math.round(window.innerHeight - r.top + 10)}px`;
    this.popHost.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right - 80))}px`;
  }

  private renderPopover(): void {
    const prefs = this.prefs;
    if (!prefs) return;
    const auto = h('input', { type: 'checkbox', checked: prefs.auto, onchange: () => this.handlers.onAutoChange(auto.checked) });
    this.popover.replaceChildren(
      h('div', { class: 'el-label' }, t('chat_targetLang')),
      languageSelect(prefs.targetLang ?? this.defaultLang, (lang) => this.handlers.onChatLang(lang)),
      h('label', { class: 'el-check' }, auto, h('span', null, t('chat_auto'))),
      h('div', { class: 'hint el-muted' }, t('chat_autoHint')),
    );
  }
}

/** The ancestor of `anchor` that is a direct item of the row holding the composer. */
export function rowChild(anchor: HTMLElement, footer: HTMLElement, composer: HTMLElement | null): HTMLElement {
  let el = anchor;
  while (el.parentElement && el.parentElement !== footer) {
    if (composer && el.parentElement.contains(composer)) return el;
    el = el.parentElement;
  }
  return el;
}
