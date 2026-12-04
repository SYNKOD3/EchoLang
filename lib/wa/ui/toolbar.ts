import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import type { ChatPrefs } from '../../types';
import { sel } from '../selectors';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langTag, languageSelect } from './language-select';
import { applyTheme } from './theme';

export interface ToolbarHandlers {
  onRecord(): void;
  onTranslateText(): void;
  onChatLang(lang: LangCode): void;
  onAutoChange(auto: boolean): void;
}

/** Inline in WhatsApp's composer row, styled like its native icons. */
const CSS = `
:host { display: flex; align-items: center; gap: 2px; flex: none; align-self: center; margin: 0 2px; }
.b { width: 40px; height: 40px; border: none; border-radius: 50%; background: transparent; color: var(--el-icon);
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; position: relative;
  transition: background .15s, color .15s; }
.b:hover { background: var(--el-hover); }
.b svg { width: 24px; height: 24px; }
.lang { width: auto; height: 28px; min-width: 34px; padding: 0 8px; border-radius: 14px; font-size: 12px; font-weight: 700;
  letter-spacing: .5px; box-shadow: inset 0 0 0 1.5px currentColor; margin: 0 4px; }
.lang.auto { color: var(--el-green-text); background: var(--el-green-tint); box-shadow: none; }
.lang.auto::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--el-green); margin-right: 5px; }
.rec::after { content: ''; position: absolute; top: 8px; right: 7px; width: 8px; height: 8px; border-radius: 50%;
  background: var(--el-green); box-shadow: 0 0 0 2px var(--el-panel); }
.rec.recording { color: #fff; background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; }
.rec.recording::after { display: none; }
`;

/** WhatsApp dropdown menu. */
const POPOVER_CSS = `
:host { position: fixed; z-index: 1000; }
.pop { width: 300px; padding: 6px 0 8px; animation: el-in .14s ease-out; }
.title { display: flex; align-items: center; gap: 10px; padding: 10px 16px 6px; font-size: 14.5px; font-weight: 500; }
.title svg { width: 20px; height: 20px; color: var(--el-green); }
.item { padding: 8px 16px; }
.item .el-label { margin: 0 0 6px; }
.item select { width: 100%; max-width: none; }
.toggle { display: flex; align-items: flex-start; gap: 14px; padding: 10px 16px; cursor: pointer; }
.toggle:hover { background: var(--el-hover); }
.toggle .text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.toggle .hint { font-size: 12.5px; color: var(--el-muted); }
.sep { height: 1px; background: var(--el-border); margin: 6px 0; }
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
      applyTheme(this.popHost);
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
    const auto = h('input', { type: 'checkbox', role: 'switch', checked: prefs.auto, onchange: () => this.handlers.onAutoChange(auto.checked) });
    this.popover.replaceChildren(
      h('div', { class: 'title' }, icon('translate'), t('toolbar_chatSettings')),
      h(
        'label',
        { class: 'item' },
        h('div', { class: 'el-label' }, t('chat_targetLang')),
        languageSelect(prefs.targetLang ?? this.defaultLang, (lang) => this.handlers.onChatLang(lang)),
      ),
      h('div', { class: 'sep' }),
      h(
        'label',
        { class: 'toggle' },
        h('span', { class: 'text' }, h('span', null, t('chat_auto')), h('span', { class: 'hint' }, t('chat_autoHint'))),
        h('span', { class: 'el-switch' }, auto, h('i'), h('b')),
      ),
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
