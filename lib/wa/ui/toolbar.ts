import { browser } from 'wxt/browser';
import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import type { ChatPrefs } from '../../types';
import { sel } from '../selectors';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { languageSelect } from './language-select';
import { applyTheme } from './theme';

export interface ToolbarHandlers {
  onRecord(): void;
  onTranslateText(): void;
  onChatLang(lang: LangCode): void;
  onAutoChange(auto: boolean): void;
  onOpenSettings(): void;
}

/** The EchoLang logo in WhatsApp's composer row; it opens the EchoLang menu. */
const BUTTON_CSS = `
:host { display: flex; align-items: center; flex: none; align-self: center; margin: 0 2px; }
.logo { width: 40px; height: 40px; border: none; border-radius: 50%; background: transparent; padding: 0; cursor: pointer;
  display: grid; place-items: center; position: relative; transition: background .15s; }
.logo:hover, .logo.open { background: var(--el-hover); }
.logo img { width: 26px; height: 26px; display: block; transition: transform .15s; pointer-events: none; }
.logo:hover img { transform: scale(1.08); }
.logo.auto::after { content: ''; position: absolute; top: 7px; right: 6px; width: 8px; height: 8px; border-radius: 50%;
  background: var(--el-green); box-shadow: 0 0 0 2px var(--el-panel); }
.logo.recording { background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; }
.logo.recording img { display: none; }
.logo.recording svg { width: 22px; height: 22px; color: #fff; }
`;

/** WhatsApp dropdown menu. */
const MENU_CSS = `
:host { position: fixed; z-index: 1000; }
.pop { width: 310px; padding: 4px 0 8px; animation: el-in .14s ease-out; }
.top { display: flex; align-items: center; gap: 10px; padding: 8px 8px 6px 16px; }
.top img { width: 24px; height: 24px; }
.top strong { flex: 1; font-size: 15px; font-weight: 500; }
.top .el-icon-btn { width: 34px; height: 34px; }
.top .el-icon-btn svg { width: 20px; height: 20px; }
.act { display: flex; align-items: center; gap: 14px; width: 100%; padding: 10px 16px; border: none; background: none; color: var(--el-text);
  font-size: 14.5px; text-align: left; cursor: pointer; }
.act:hover:not(:disabled) { background: var(--el-hover); }
.act:disabled { color: var(--el-muted); cursor: default; }
.act svg { width: 22px; height: 22px; color: var(--el-icon); }
.act .kbd { margin-left: auto; font-size: 11.5px; color: var(--el-muted); }
.item { display: block; padding: 8px 16px; }
.item .el-label { margin: 0 0 6px; }
.item select { width: 100%; max-width: none; }
.toggle { display: flex; align-items: flex-start; gap: 14px; padding: 10px 16px; cursor: pointer; }
.toggle:hover { background: var(--el-hover); }
.toggle .text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.toggle .hint { font-size: 12.5px; color: var(--el-muted); }
.sep { height: 1px; background: var(--el-border); margin: 6px 0; }
`;

/** Extension resource URL (declared in web_accessible_resources so WhatsApp's page can load it). */
const assetUrl = (path: string) => (browser.runtime.getURL as (p: string) => string)(path);

function logoImg(): HTMLImageElement {
  const img = h('img', { alt: '', draggable: 'false' });
  img.src = assetUrl('/icon/logo-64.png');
  img.srcset = `${assetUrl('/icon/logo-64.png')} 1x, ${assetUrl('/icon/logo-96.png')} 1.5x`;
  return img;
}

export class Toolbar {
  /** Composer-row host (the logo button). */
  readonly host: HTMLElement;
  private readonly menuHost: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly menu: HTMLDivElement;
  private prefs: ChatPrefs | null = null;
  private defaultLang: LangCode = 'en';
  private recording = false;

  constructor(private readonly handlers: ToolbarHandlers) {
    const bar = createShadowHost('echolang-toolbar', BUTTON_CSS);
    this.host = bar.host;
    this.button = h('button', {
      class: 'logo',
      title: 'EchoLang',
      'aria-label': 'EchoLang',
      'aria-haspopup': 'menu',
      onclick: () => (this.recording ? handlers.onRecord() : this.toggleMenu()),
    });
    bar.root.append(this.button);
    this.renderButton();

    const pop = createShadowHost('echolang-popover', MENU_CSS);
    this.menuHost = pop.host;
    this.menu = h('div', { class: 'el-panel pop', role: 'menu' });
    pop.root.appendChild(this.menu);
    this.menuHost.hidden = true;

    document.addEventListener(
      'mousedown',
      (e) => {
        if (this.menuHost.hidden) return;
        const path = e.composedPath();
        if (!path.includes(this.menuHost) && !path.includes(this.button)) this.closeMenu();
      },
      true,
    );
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.menuHost.hidden) this.closeMenu();
    });
  }

  /** Keeps the logo right before WhatsApp's mic/send button; removes it when no chat is open. */
  update(doc: Document = document): void {
    const footer = sel.footer(doc);
    const anchor = footer && (sel.micButton(doc) ?? sel.recordingSendButton(doc));
    if (!footer || !anchor) {
      this.host.remove();
      this.closeMenu();
      return;
    }
    const slot = rowChild(anchor, footer, sel.composer(doc));
    if (slot !== this.host && slot.parentElement && (this.host.parentElement !== slot.parentElement || this.host.nextElementSibling !== slot)) {
      slot.parentElement.insertBefore(this.host, slot);
    }
    if (!this.menuHost.hidden) {
      this.syncTranslateItem(doc);
      this.placeMenu();
    }
  }

  setChat(prefs: ChatPrefs, defaultLang: LangCode): void {
    this.prefs = prefs;
    this.defaultLang = defaultLang;
    this.renderButton();
    if (!this.menuHost.hidden) this.renderMenu();
  }

  setRecording(on: boolean): void {
    this.recording = on;
    if (on) this.closeMenu();
    this.renderButton();
  }

  /** Opens the EchoLang menu (e.g. to pick the chat language). */
  openPopover(): void {
    if (this.menuHost.hidden) this.toggleMenu();
  }

  private renderButton(): void {
    const b = this.button;
    b.classList.toggle('recording', this.recording);
    b.classList.toggle('auto', !!this.prefs?.auto && !this.recording);
    const label = this.recording ? t('panel_stop') : 'EchoLang';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.replaceChildren(this.recording ? icon('stop') : logoImg());
  }

  private toggleMenu(): void {
    if (this.menuHost.hidden) {
      this.renderMenu();
      if (!this.menuHost.isConnected) document.body.appendChild(this.menuHost);
      applyTheme(this.menuHost);
      this.menuHost.hidden = false;
      this.button.classList.add('open');
      this.placeMenu();
    } else this.closeMenu();
  }

  private closeMenu(): void {
    this.menuHost.hidden = true;
    this.button.classList.remove('open');
  }

  /** Opens upwards, right-aligned with the logo. */
  private placeMenu(): void {
    const r = this.button.getBoundingClientRect();
    this.menuHost.style.bottom = `${Math.round(window.innerHeight - r.top + 10)}px`;
    this.menuHost.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right - 60))}px`;
  }

  private translateItem: HTMLButtonElement | null = null;

  private syncTranslateItem(doc: Document = document): void {
    if (this.translateItem) this.translateItem.disabled = !sel.composerHasText(doc);
  }

  private renderMenu(): void {
    const prefs = this.prefs;
    const run = (fn: () => void) => () => {
      this.closeMenu();
      fn();
    };
    const auto = h('input', {
      type: 'checkbox',
      role: 'switch',
      checked: !!prefs?.auto,
      onchange: () => this.handlers.onAutoChange(auto.checked),
    });
    this.translateItem = h(
      'button',
      { class: 'act', role: 'menuitem', onclick: run(() => this.handlers.onTranslateText()) },
      icon('translate'),
      h('span', null, t('menu_translateText')),
      h('span', { class: 'kbd' }, 'Ctrl+Shift+Enter'),
    );
    this.syncTranslateItem();
    const items: (Node | null)[] = [
      h(
        'div',
        { class: 'top' },
        logoImg(),
        h('strong', null, 'EchoLang'),
        h('button', { class: 'el-icon-btn', title: t('popup_settings'), 'aria-label': t('popup_settings'), onclick: run(() => this.handlers.onOpenSettings()) }, icon('settings')),
      ),
      h('button', { class: 'act', role: 'menuitem', onclick: run(() => this.handlers.onRecord()) }, icon('mic'), h('span', null, t('toolbar_record'))),
      this.translateItem,
      h('div', { class: 'sep' }),
      prefs &&
        h(
          'label',
          { class: 'item' },
          h('div', { class: 'el-label' }, t('chat_targetLang')),
          languageSelect(prefs.targetLang ?? this.defaultLang, (lang) => this.handlers.onChatLang(lang)),
        ),
      prefs &&
        h(
          'label',
          { class: 'toggle' },
          h('span', { class: 'text' }, h('span', null, t('chat_auto')), h('span', { class: 'hint' }, t('chat_autoHint'))),
          h('span', { class: 'el-switch' }, auto, h('i'), h('b')),
        ),
    ];
    this.menu.replaceChildren(...items.filter((n): n is Node => !!n));
  }
}

/** The ancestor of `anchor` that is a direct item of the row holding `sibling` (e.g. the composer). */
export function rowChild(anchor: HTMLElement, container: HTMLElement, sibling: HTMLElement | null): HTMLElement {
  let el = anchor;
  while (el.parentElement && el.parentElement !== container) {
    if (sibling && el.parentElement.contains(sibling)) return el;
    el = el.parentElement;
  }
  return el;
}
