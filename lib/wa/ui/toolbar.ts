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

const CSS = `
.bar { display: flex; align-items: center; gap: 2px; padding: 3px; border-radius: 22px;
  background: var(--el-bg); border: 1px solid var(--el-border); box-shadow: var(--el-shadow); position: relative; }
.lang { width: auto; padding: 0 10px; border-radius: 18px; gap: 4px; font-size: 12px; font-weight: 600; }
.lang svg { width: 18px; height: 18px; }
.hint { font-size: 12px; margin: 6px 0 0 24px; }
`;

/** Floating EchoLang controls, anchored above the right side of the chat composer. */
export class Toolbar {
  readonly host: HTMLElement;
  private readonly recordBtn: HTMLButtonElement;
  private readonly langBtn: HTMLButtonElement;
  private readonly langLabel: HTMLSpanElement;
  private readonly popover: HTMLDivElement;
  private prefs: ChatPrefs | null = null;
  private defaultLang: LangCode = 'en';

  constructor(private readonly handlers: ToolbarHandlers) {
    const { host, root } = createShadowHost('echolang-toolbar', CSS);
    this.host = host;
    host.style.cssText = 'position:fixed;z-index:1000;display:none;';

    this.langLabel = h('span');
    this.langBtn = h(
      'button',
      { class: 'el-icon-btn lang', title: t('toolbar_chatSettings'), onclick: () => this.togglePopover() },
      icon('globe'),
      this.langLabel,
    );
    const translateBtn = h(
      'button',
      { class: 'el-icon-btn', title: t('toolbar_translateText'), onclick: () => handlers.onTranslateText() },
      icon('translate'),
    );
    this.recordBtn = h('button', { class: 'el-icon-btn', title: t('toolbar_record'), onclick: () => handlers.onRecord() }, icon('mic'));
    this.popover = h('div', { class: 'el-panel el-popover', hidden: true });

    root.appendChild(h('div', { class: 'bar' }, this.langBtn, translateBtn, this.recordBtn, this.popover));

    document.addEventListener(
      'mousedown',
      (e) => {
        if (!this.popover.hidden && !e.composedPath().includes(host)) this.popover.hidden = true;
      },
      true,
    );
  }

  /** Attaches to the page and follows the composer position; hides when no chat is open. */
  update(doc: Document = document): void {
    if (!this.host.isConnected) doc.body.appendChild(this.host);
    const footer = sel.footer(doc);
    if (!footer) {
      this.host.style.display = 'none';
      this.popover.hidden = true;
      return;
    }
    const rect = footer.getBoundingClientRect();
    const win = doc.defaultView ?? window;
    this.host.style.display = 'block';
    this.host.style.top = `${Math.round(rect.top - 48)}px`;
    this.host.style.right = `${Math.round(win.innerWidth - rect.right + 14)}px`;
  }

  setChat(prefs: ChatPrefs, defaultLang: LangCode): void {
    this.prefs = prefs;
    this.defaultLang = defaultLang;
    this.langLabel.textContent = langTag(prefs.targetLang ?? defaultLang);
    this.langBtn.classList.toggle('active', prefs.auto);
    if (!this.popover.hidden) this.renderPopover();
  }

  setRecording(on: boolean): void {
    this.recordBtn.classList.toggle('recording', on);
    this.recordBtn.replaceChildren(icon(on ? 'stop' : 'mic'));
  }

  private togglePopover(): void {
    this.popover.hidden = !this.popover.hidden;
    if (!this.popover.hidden) this.renderPopover();
  }

  private renderPopover(): void {
    const prefs = this.prefs;
    if (!prefs) {
      this.popover.hidden = true;
      return;
    }
    const auto = h('input', {
      type: 'checkbox',
      checked: prefs.auto,
      onchange: () => this.handlers.onAutoChange(auto.checked),
    });
    this.popover.replaceChildren(
      h('div', { class: 'el-label' }, t('chat_targetLang')),
      languageSelect(prefs.targetLang ?? this.defaultLang, (lang) => this.handlers.onChatLang(lang)),
      h('label', { class: 'el-check' }, auto, h('span', null, t('chat_auto'))),
      h('div', { class: 'hint el-muted' }, t('chat_autoHint')),
    );
  }
}
