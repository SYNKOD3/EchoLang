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

type ActionMode = 'record' | 'translate';

/** One button in the composer row: EchoLang mic when empty, translate when there is text. */
const ACTION_CSS = `
:host { display: flex; align-items: center; flex: none; align-self: center; margin: 0 2px; }
.b { width: 40px; height: 40px; border: none; border-radius: 50%; background: transparent; color: var(--el-icon);
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; position: relative;
  transition: background .15s, color .15s; }
.b:hover { background: var(--el-hover); }
.b svg { width: 24px; height: 24px; animation: el-swap .16s ease-out; }
.b.record::after { content: ''; position: absolute; top: 8px; right: 7px; width: 8px; height: 8px; border-radius: 50%;
  background: var(--el-green); box-shadow: 0 0 0 2px var(--el-panel); }
.b.translate { color: var(--el-green-text); }
.b.recording { color: #fff; background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; }
.b.recording::after { display: none; }
@keyframes el-swap { from { transform: scale(.6) rotate(-20deg); opacity: 0; } }
`;

/** Language chip in the chat header, next to WhatsApp's call/search buttons. */
const CHIP_CSS = `
:host { display: flex; align-items: center; flex: none; align-self: center; margin: 0 6px; }
.chip { height: 28px; min-width: 36px; padding: 0 9px; border: none; border-radius: 14px; background: transparent; color: var(--el-icon);
  box-shadow: inset 0 0 0 1.5px currentColor; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  font-size: 12px; font-weight: 700; letter-spacing: .5px; cursor: pointer; transition: background .15s, color .15s; }
.chip:hover { background: var(--el-hover); }
.chip.auto { color: var(--el-green-text); background: var(--el-green-tint); box-shadow: none; }
.chip.auto::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--el-green); }
.chip.open { background: var(--el-hover); }
`;

/** WhatsApp dropdown menu. */
const POPOVER_CSS = `
:host { position: fixed; z-index: 1000; }
.pop { width: 300px; padding: 6px 0 8px; animation: el-in .14s ease-out; }
.title { display: flex; align-items: center; gap: 10px; padding: 10px 16px 6px; font-size: 14.5px; font-weight: 500; }
.title svg { width: 20px; height: 20px; color: var(--el-green); }
.item { display: block; padding: 8px 16px; }
.item .el-label { margin: 0 0 6px; }
.item select { width: 100%; max-width: none; }
.toggle { display: flex; align-items: flex-start; gap: 14px; padding: 10px 16px; cursor: pointer; }
.toggle:hover { background: var(--el-hover); }
.toggle .text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.toggle .hint { font-size: 12.5px; color: var(--el-muted); }
.sep { height: 1px; background: var(--el-border); margin: 6px 0; }
`;

export class Toolbar {
  /** Composer-row host (single action button). */
  readonly host: HTMLElement;
  /** Header host (chat language chip). */
  readonly chipHost: HTMLElement;
  private readonly popHost: HTMLElement;
  private readonly actionBtn: HTMLButtonElement;
  private readonly langBtn: HTMLButtonElement;
  private readonly popover: HTMLDivElement;
  private prefs: ChatPrefs | null = null;
  private defaultLang: LangCode = 'en';
  private mode: ActionMode | null = null;
  private recording = false;

  constructor(private readonly handlers: ToolbarHandlers) {
    const bar = createShadowHost('echolang-toolbar', ACTION_CSS);
    this.host = bar.host;
    this.actionBtn = h('button', {
      class: 'b',
      onclick: () => (this.mode === 'translate' && !this.recording ? handlers.onTranslateText() : handlers.onRecord()),
    });
    bar.root.append(this.actionBtn);
    this.setMode('record');

    const chip = createShadowHost('echolang-chatlang', CHIP_CSS);
    this.chipHost = chip.host;
    this.langBtn = h('button', { class: 'chip', title: t('toolbar_chatSettings'), onclick: () => this.togglePopover() });
    chip.root.append(this.langBtn);

    const pop = createShadowHost('echolang-popover', POPOVER_CSS);
    this.popHost = pop.host;
    this.popover = h('div', { class: 'el-panel pop', role: 'menu' });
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
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.popHost.hidden) this.closePopover();
    });
  }

  /**
   * Keeps the action button right before WhatsApp's mic/send button and the language chip
   * before the header's call/search buttons; removes both when no chat is open.
   */
  update(doc: Document = document): void {
    const footer = sel.footer(doc);
    const anchor = footer && (sel.micButton(doc) ?? sel.recordingSendButton(doc));
    if (!footer || !anchor) {
      this.host.remove();
      this.chipHost.remove();
      this.closePopover();
      return;
    }
    placeBefore(this.host, rowChild(anchor, footer, sel.composer(doc)));
    this.setMode(sel.composerHasText(doc) ? 'translate' : 'record');

    const header = sel.header(doc);
    const action = header && sel.headerAction(doc);
    if (header && action) placeBefore(this.chipHost, rowChild(action, header, sel.headerTitleEl(doc)));
    else placeBefore(this.chipHost, this.host); // header layout unknown: keep the chip in the composer row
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
    this.recording = on;
    this.renderAction();
  }

  private setMode(mode: ActionMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.renderAction();
  }

  private renderAction(): void {
    const btn = this.actionBtn;
    const translate = this.mode === 'translate' && !this.recording;
    btn.className = `b ${this.recording ? 'record recording' : translate ? 'translate' : 'record'}`;
    const label = t(translate ? 'toolbar_translateText' : 'toolbar_record');
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.replaceChildren(icon(this.recording ? 'stop' : translate ? 'translate' : 'mic'));
  }

  /** Opens the chat language menu. */
  openPopover(): void {
    if (this.popHost.hidden) this.togglePopover();
  }

  private togglePopover(): void {
    if (this.popHost.hidden) {
      this.renderPopover();
      if (!this.popHost.isConnected) document.body.appendChild(this.popHost);
      applyTheme(this.popHost);
      this.popHost.hidden = false;
      this.langBtn.classList.add('open');
      this.placePopover();
    } else this.closePopover();
  }

  private closePopover(): void {
    this.popHost.hidden = true;
    this.langBtn.classList.remove('open');
  }

  /** Drops down from the header chip (or opens upwards when the chip sits in the composer). */
  private placePopover(): void {
    const r = this.langBtn.getBoundingClientRect();
    const s = this.popHost.style;
    if (r.top < window.innerHeight / 2) {
      s.top = `${Math.round(r.bottom + 8)}px`;
      s.bottom = '';
    } else {
      s.bottom = `${Math.round(window.innerHeight - r.top + 10)}px`;
      s.top = '';
    }
    s.right = `${Math.max(8, Math.round(window.innerWidth - r.right - 60))}px`;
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

function placeBefore(host: HTMLElement, slot: HTMLElement): void {
  if (slot === host || !slot.parentElement) return;
  if (host.parentElement !== slot.parentElement || host.nextElementSibling !== slot) slot.parentElement.insertBefore(host, slot);
}

/** The ancestor of `anchor` that is a direct item of the row holding `sibling` (the composer or the chat title). */
export function rowChild(anchor: HTMLElement, container: HTMLElement, sibling: HTMLElement | null): HTMLElement {
  let el = anchor;
  while (el.parentElement && el.parentElement !== container) {
    if (sibling && el.parentElement.contains(sibling)) return el;
    el = el.parentElement;
  }
  return el;
}
