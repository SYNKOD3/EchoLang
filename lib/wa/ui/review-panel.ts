import { formatSeconds } from '../../format';
import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import { sel } from '../selectors';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langName, langTag, languageSelect } from './language-select';

export type BusyStage = 'sttTranslate' | 'translate' | 'tts';

export interface ReviewData {
  transcript: string;
  detectedLang: LangCode | null;
  translation: string;
  targetLang: LangCode;
  audioUrl: string | null;
}

export interface ReviewHandlers {
  onStop(): void;
  onCancel(): void;
  onLanguage(lang: LangCode): void;
  onRegenerate(text: string): void;
  onSend(text: string): void;
}

export interface ErrorOptions {
  retry?: () => void;
  downloadUrl?: string;
  openSettings?: () => void;
}

const CSS = `
.panel { width: 100%; }
.head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.head strong { flex: 1; font-size: 13px; color: var(--el-accent); }
.transcript { border-left-color: var(--el-border); color: var(--el-muted); max-height: 110px; overflow: auto; }
.actions { margin-top: 10px; }
`;

/** The send-flow panel: recording → busy → review → sending, or error. */
export class ReviewPanel {
  readonly host: HTMLElement;
  private readonly body: HTMLDivElement;
  private raf = 0;
  private open = false;

  constructor(private readonly handlers: ReviewHandlers) {
    const { host, root } = createShadowHost('echolang-review', CSS);
    this.host = host;
    host.style.cssText = 'position:fixed;z-index:1001;display:none;';
    this.body = h('div', { class: 'el-panel panel', role: 'dialog', 'aria-label': 'EchoLang' });
    root.appendChild(this.body);
  }

  get isOpen(): boolean {
    return this.open;
  }

  position(doc: Document = document): void {
    if (!this.open) return;
    const footer = sel.footer(doc);
    const win = doc.defaultView ?? window;
    if (!footer) {
      this.close();
      return;
    }
    const rect = footer.getBoundingClientRect();
    const width = Math.min(480, Math.max(280, rect.width - 28));
    this.host.style.width = `${Math.round(width)}px`;
    this.host.style.right = `${Math.round(win.innerWidth - rect.right + 14)}px`;
    this.host.style.bottom = `${Math.round(win.innerHeight - rect.top + 8)}px`;
  }

  private show(...children: (Node | null | false)[]): void {
    cancelAnimationFrame(this.raf);
    this.body.replaceChildren(
      h(
        'div',
        { class: 'head' },
        h('strong', null, 'EchoLang'),
        h('button', { class: 'el-icon-btn', title: t('common_close'), onclick: () => this.handlers.onCancel() }, icon('close')),
      ),
      ...children.filter((c): c is Node => !!c),
    );
    if (!this.host.isConnected) document.body.appendChild(this.host);
    this.host.style.display = 'block';
    this.open = true;
    this.position();
  }

  showRecording(rec: { startedAt: number; level(): number }): void {
    const timer = h('span', { class: 'el-timer' }, '0:00');
    const level = h('div');
    this.show(
      h(
        'div',
        { class: 'el-row' },
        h('span', { class: 'el-rec-dot' }),
        h('span', null, t('stage_recording')),
        timer,
        h('div', { class: 'el-level' }, level),
      ),
      h(
        'div',
        { class: 'el-row end actions' },
        h('button', { class: 'el-btn', onclick: () => this.handlers.onCancel() }, t('common_cancel')),
        h('button', { class: 'el-btn primary', onclick: () => this.handlers.onStop() }, icon('stop'), t('panel_stop')),
      ),
    );
    const tick = () => {
      timer.textContent = formatSeconds((Date.now() - rec.startedAt) / 1000);
      level.style.width = `${Math.min(100, Math.round(rec.level() * 140))}%`;
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  showBusy(stage: BusyStage): void {
    this.show(h('div', { class: 'el-row' }, h('span', { class: 'el-spinner' }), h('span', null, t(`stage_${stage}`))));
  }

  showReview(data: ReviewData): void {
    const textarea = h('textarea', { value: data.translation, rows: 3, spellcheck: 'true' });
    this.show(
      h('div', { class: 'el-label' }, t('panel_youSaid'), data.detectedLang ? ` · ${langName(data.detectedLang)}` : ''),
      h('div', { class: 'el-card transcript' }, data.transcript),
      h('div', { class: 'el-label' }, h('span', { class: 'el-tag' }, `${langTag(data.detectedLang)} → ${langTag(data.targetLang)}`), ' ', t('panel_translation')),
      textarea,
      h('div', { class: 'el-row', style: 'margin-top:8px' }, h('span', { class: 'el-muted' }, t('panel_language')), languageSelect(data.targetLang, (lang) => this.handlers.onLanguage(lang))),
      data.audioUrl ? h('audio', { controls: true, src: data.audioUrl, preload: 'auto' }) : null,
      h(
        'div',
        { class: 'el-row end actions' },
        h('button', { class: 'el-btn', onclick: () => this.handlers.onRegenerate(textarea.value.trim()) }, t('panel_regenerate')),
        h('button', { class: 'el-btn', onclick: () => this.handlers.onCancel() }, t('common_cancel')),
        h('button', { class: 'el-btn primary', onclick: () => this.handlers.onSend(textarea.value.trim()) }, t('common_send')),
      ),
    );
    textarea.focus();
  }

  showSending(elapsed: number, total: number): void {
    const pct = total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;
    this.show(
      h('div', { class: 'el-row' }, h('span', { class: 'el-spinner' }), h('span', null, t('stage_sending'))),
      h(
        'div',
        { class: 'el-row', style: 'margin-top:8px' },
        h('div', { class: 'el-progress' }, h('div', { style: `width:${pct}%` })),
        h('span', { class: 'el-timer el-muted' }, `${Math.round(elapsed)}/${Math.round(total)} s`),
      ),
    );
  }

  showError(message: string, opts: ErrorOptions = {}): void {
    this.show(
      h('div', { class: 'el-error' }, message),
      h(
        'div',
        { class: 'el-row end actions' },
        opts.openSettings && h('button', { class: 'el-btn', onclick: opts.openSettings }, t('common_openSettings')),
        opts.downloadUrl && h('a', { class: 'el-btn', href: opts.downloadUrl, download: 'echolang.mp3' }, icon('download'), t('common_download')),
        h('button', { class: 'el-btn', onclick: () => this.handlers.onCancel() }, t('common_close')),
        opts.retry && h('button', { class: 'el-btn primary', onclick: opts.retry }, t('common_retry')),
      ),
    );
  }

  close(): void {
    cancelAnimationFrame(this.raf);
    this.open = false;
    this.host.style.display = 'none';
    this.body.replaceChildren();
  }
}
