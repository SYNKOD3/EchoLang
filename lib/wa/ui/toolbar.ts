import { browser } from 'wxt/browser';
import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import type { ChatPrefs } from '../../types';
import { sel } from '../selectors';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langName, langTag, languageSelect } from './language-select';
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

/** Compact icon bar; the language picker expands above it on click. */
const MENU_CSS = `
:host { position: fixed; z-index: 1000; }
.pop { display: flex; flex-direction: column; align-items: stretch; border-radius: 26px; padding: 4px; animation: el-in .14s ease-out; }
.pop.expanded { border-radius: 18px; }
.icons { display: flex; align-items: center; gap: 2px; }
.ic { position: relative; width: 40px; height: 40px; border: none; border-radius: 50%; background: transparent; padding: 0;
  color: var(--el-icon); display: grid; place-items: center; cursor: pointer; transition: background .15s, color .15s; }
.ic:hover:not(:disabled) { background: var(--el-hover); color: var(--el-text); }
.ic:disabled { cursor: default; }
.ic:disabled svg { opacity: .38; } /* not the button: its tooltip must stay opaque */
.ic svg { width: 22px; height: 22px; }
.ic.on { color: var(--el-green-text); background: var(--el-green-tint); }
.ic.lang { width: auto; min-width: 40px; padding: 0 10px; border-radius: 20px; font-size: 12.5px; font-weight: 700; letter-spacing: .5px; }
.ic.lang.open { background: var(--el-hover); color: var(--el-text); }
.div { width: 1px; height: 22px; background: var(--el-border); margin: 0 3px; }

/* Tooltip (WhatsApp-like dark label above the icon). */
.ic[data-tip]:hover::after, .ic[data-tip]:focus-visible::after {
  content: attr(data-tip); position: absolute; bottom: calc(100% + 10px); right: 50%; transform: translateX(50%);
  white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis;
  background: #111b21; color: #e9edef; font-size: 12.5px; font-weight: 400; letter-spacing: 0; line-height: 1.3;
  padding: 6px 10px; border-radius: 6px; box-shadow: 0 2px 6px rgba(0,0,0,.3); pointer-events: none; z-index: 2;
  animation: el-in .12s ease-out .25s both;
}
.ic[data-tip]:last-child:hover::after { right: 0; transform: none; }
.ic[data-tip]:first-child:hover::after { right: auto; left: 0; transform: none; }
:host([data-theme="dark"]) .ic[data-tip]:hover::after, :host([data-theme="dark"]) .ic[data-tip]:focus-visible::after { background: #e9edef; color: #111b21; }
/* With the language panel open above the icons, show tooltips below them instead. */
.pop.expanded .ic[data-tip]:hover::after, .pop.expanded .ic[data-tip]:focus-visible::after { bottom: auto; top: calc(100% + 10px); }

.expand { width: 300px; padding: 8px 6px 6px; display: flex; flex-direction: column; gap: 4px; }
.expand .field { display: flex; flex-direction: column; gap: 6px; padding: 0 4px; }
.expand .el-label { margin: 0; }
.expand select { width: 100%; max-width: none; }
.toggle { display: flex; align-items: flex-start; gap: 14px; padding: 10px 6px 8px; border-radius: 10px; cursor: pointer; }
.toggle:hover { background: var(--el-hover); }
.toggle .text { flex: 1; display: flex; flex-direction: column; gap: 2px; font-size: 14px; }
.toggle .hint { font-size: 12.5px; color: var(--el-muted); }
.ic.lang.auto::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--el-green); margin-right: 5px; }
.icons { justify-content: flex-end; }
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
    this.langOpen = false;
    this.menuHost.hidden = true;
    this.button.classList.remove('open');
  }

  /** Opens upwards, right-aligned with the logo. */
  private placeMenu(): void {
    const r = this.button.getBoundingClientRect();
    this.menuHost.style.bottom = `${Math.round(window.innerHeight - r.top + 10)}px`;
    this.menuHost.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right - 4))}px`;
  }

  private translateItem: HTMLButtonElement | null = null;
  private langOpen = false;
  /** Open the native picker only on the click that expands the panel, not on later re-renders. */
  private pickerPending = false;

  private syncTranslateItem(doc: Document = document): void {
    if (this.translateItem) this.translateItem.disabled = !sel.composerHasText(doc);
  }

  private renderMenu(): void {
    const prefs = this.prefs;
    const run = (fn: () => void) => () => {
      this.closeMenu();
      fn();
    };
    const iconBtn = (name: Parameters<typeof icon>[0], tip: string, onclick: () => void, cls = '') =>
      h('button', { class: `ic ${cls}`.trim(), 'data-tip': tip, 'aria-label': tip, role: 'menuitem', onclick }, icon(name));

    this.translateItem = iconBtn('translate', t('toolbar_translateText'), run(() => this.handlers.onTranslateText()));
    this.syncTranslateItem();

    const lang = prefs?.targetLang ?? this.defaultLang;
    const langBtn = h(
      'button',
      {
        class: `ic lang${this.langOpen ? ' open' : ''}`,
        'data-tip': `${t('chat_targetLang')} ${langName(lang)}`,
        'aria-label': t('chat_targetLang'),
        'aria-expanded': String(this.langOpen),
        onclick: () => {
          this.langOpen = !this.langOpen;
          this.pickerPending = this.langOpen;
          this.renderMenu();
        },
      },
      langTag(lang),
    );
    const autoOn = !!prefs?.auto;
    langBtn.classList.toggle('auto', autoOn);

    let expand: HTMLElement | null = null;
    if (this.langOpen && prefs) {
      const select = languageSelect(lang, (l) => {
        this.langOpen = false;
        this.handlers.onChatLang(l);
      });
      const auto = h('input', { type: 'checkbox', role: 'switch', checked: autoOn, onchange: () => this.handlers.onAutoChange(auto.checked) });
      expand = h(
        'div',
        { class: 'expand' },
        h('label', { class: 'field' }, h('div', { class: 'el-label' }, t('chat_targetLang')), select),
        h(
          'label',
          { class: 'toggle' },
          h('span', { class: 'text' }, h('span', null, t('chat_auto')), h('span', { class: 'hint' }, t('chat_autoHint'))),
          h('span', { class: 'el-switch' }, auto, h('i'), h('b')),
        ),
      );
      if (this.pickerPending) requestAnimationFrame(() => {
        this.pickerPending = false;
        select.focus();
        try {
          (select as HTMLSelectElement & { showPicker?: () => void }).showPicker?.();
        } catch {
          /* needs a user gesture in some builds; the focused select is enough */
        }
      });
    }

    this.menu.classList.toggle('expanded', !!expand);
    const icons = h(
      'div',
      { class: 'icons' },
      iconBtn('settings', t('popup_settings'), run(() => this.handlers.onOpenSettings())),
      h('span', { class: 'div' }),
      prefs ? langBtn : null,
      this.translateItem,
      iconBtn('mic', t('toolbar_record'), run(() => this.handlers.onRecord())),
    );
    this.menu.replaceChildren(...[expand, icons].filter((n): n is HTMLElement => !!n));
    if (!this.menuHost.hidden) this.placeMenu();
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
