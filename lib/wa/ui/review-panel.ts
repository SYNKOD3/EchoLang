import { formatSeconds } from '../../format';
import { t } from '../../i18n';
import type { LangCode } from '../../languages';
import { sel } from '../selectors';
import { createShadowHost, h } from './dom';
import { icon } from './icons';
import { langName, langTag, languageSelect } from './language-select';
import { applyTheme } from './theme';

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

const REC_BARS = 42;
const NOTE_BARS = 38;

/** Looks like a WhatsApp popup holding a tiny chat: your words in, the translated voice note out. */
const CSS = `
.panel { width: 100%; overflow: hidden; animation: el-in .18s ease-out; }
.head { display: flex; align-items: center; gap: 10px; padding: 10px 8px 10px 16px; }
.head .title { flex: 1; display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 500; }
.head .title svg { width: 20px; height: 20px; color: var(--el-green); }
.head .el-icon-btn { width: 32px; height: 32px; }
.head .el-icon-btn svg { width: 20px; height: 20px; }

.chat { background: var(--el-wallpaper); padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 8px; max-height: 52vh; overflow: auto; }
.bubble { position: relative; max-width: 88%; padding: 6px 9px 8px; border-radius: 7.5px; box-shadow: var(--el-shadow); font-size: 14.2px; }
.bubble.in { align-self: flex-start; background: var(--el-bubble-in); border-top-left-radius: 0; }
.bubble.out { align-self: flex-end; background: var(--el-bubble-out); border-top-right-radius: 0; width: 88%; }
.bubble.in::before, .bubble.out::before { content: ''; position: absolute; top: 0; width: 8px; height: 13px; }
.bubble.in::before { left: -8px; background: var(--el-bubble-in); clip-path: polygon(0 0, 100% 0, 100% 100%); }
.bubble.out::before { right: -8px; background: var(--el-bubble-out); clip-path: polygon(0 0, 100% 0, 0 100%); }
.who { font-size: 12.8px; font-weight: 500; color: var(--el-green-text); margin-bottom: 2px; display: flex; align-items: center; gap: 6px; }
.said { color: var(--el-text); white-space: pre-wrap; word-break: break-word; max-height: 96px; overflow: auto; }
.bubble.out textarea { background: transparent; padding: 2px 0 4px; border-radius: 0; min-height: 44px; box-shadow: inset 0 -1.5px 0 var(--el-unplayed); }
.bubble.out textarea:focus { box-shadow: inset 0 -2px 0 var(--el-green); }

/* Voice note, drawn like WhatsApp's. */
.note { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
.play { width: 34px; height: 34px; border-radius: 50%; border: none; padding: 0; background: transparent; color: var(--el-icon); cursor: pointer; display: grid; place-items: center; flex: none; }
.play svg { width: 28px; height: 28px; }
.play:hover { color: var(--el-text); }
.wave { flex: 1; height: 30px; display: flex; align-items: center; gap: 2px; cursor: pointer; min-width: 0; }
.wave i { flex: 1; min-width: 2px; max-width: 3px; border-radius: 2px; background: var(--el-unplayed); transition: background .1s; }
.wave i.on { background: var(--el-played); }
.dur { font-size: 11px; color: var(--el-muted); font-variant-numeric: tabular-nums; min-width: 30px; text-align: right; }

.bar { display: flex; align-items: center; gap: 8px; padding: 10px 12px; }
.bar .lang { display: flex; align-items: center; gap: 6px; color: var(--el-muted); font-size: 13px; flex: 1 1 auto; min-width: 0; }
.bar .lang svg { width: 20px; height: 20px; flex: none; }
.bar .lang select { flex: 0 1 auto; min-width: 0; max-width: 170px; }
.bar .el-btn { flex: none; padding: 7px 12px; }
.fab { width: 44px; height: 44px; border-radius: 50%; border: none; padding: 0; background: var(--el-green); color: var(--el-on-green);
  display: grid; place-items: center; cursor: pointer; flex: none; box-shadow: 0 1px 3px rgba(11,20,26,.25); transition: transform .08s, filter .15s; }
.fab:hover { filter: brightness(1.07); }
.fab:active { transform: scale(.94); }
.fab svg { width: 22px; height: 22px; }
.fab.send svg { margin-left: 3px; }

/* Recording bar, like WhatsApp's. */
.rec { display: flex; align-items: center; gap: 12px; padding: 14px 12px 14px 8px; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; flex: none; }
.timer { font-variant-numeric: tabular-nums; font-size: 15px; min-width: 38px; }
.live { flex: 1; height: 32px; display: flex; align-items: center; gap: 2px; min-width: 0; }
.live i { flex: 1; min-width: 2px; max-width: 3px; height: 3px; border-radius: 2px; background: var(--el-muted); transition: height .08s linear; }
.live i.hot { background: var(--el-green); }
.rec .el-icon-btn { color: var(--el-icon); }

.busy { display: flex; align-items: center; gap: 14px; padding: 18px 16px; }
.busy .text { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.track { height: 4px; border-radius: 2px; background: var(--el-input); overflow: hidden; position: relative; }
.track > div { height: 100%; width: 0; background: var(--el-green); border-radius: 2px; transition: width .2s linear; }
.track.indeterminate > div { width: 35%; position: absolute; animation: el-slide 1.1s ease-in-out infinite; }
.muted { color: var(--el-muted); font-size: 12.5px; font-variant-numeric: tabular-nums; }

.err { padding: 14px 16px 4px; }
.actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; padding: 10px 12px 12px; }
@keyframes el-slide { from { left: -35%; } to { left: 100%; } }
`;

/** The send-flow panel: recording → busy → review → sending, or error. */
export class ReviewPanel {
  readonly host: HTMLElement;
  private readonly body: HTMLDivElement;
  private raf = 0;
  private open = false;
  private audio: HTMLAudioElement | null = null;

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
    const width = Math.min(460, Math.max(300, rect.width - 28));
    this.host.style.width = `${Math.round(width)}px`;
    this.host.style.right = `${Math.round(win.innerWidth - rect.right + 14)}px`;
    this.host.style.bottom = `${Math.round(win.innerHeight - rect.top + 8)}px`;
  }

  private header(): HTMLElement {
    return h(
      'div',
      { class: 'head' },
      h('span', { class: 'title' }, icon('translate'), 'EchoLang'),
      h('button', { class: 'el-icon-btn', title: t('common_close'), 'aria-label': t('common_close'), onclick: () => this.handlers.onCancel() }, icon('close')),
    );
  }

  private show(...children: (Node | null | false)[]): void {
    this.stopLoops();
    this.body.replaceChildren(...children.filter((c): c is Node => !!c));
    if (!this.host.isConnected) document.body.appendChild(this.host);
    applyTheme(this.host);
    this.host.style.display = 'block';
    this.open = true;
    this.position();
  }

  private stopLoops(): void {
    cancelAnimationFrame(this.raf);
    this.audio?.pause();
    this.audio = null;
  }

  /** `direct`: stopping sends right away (no review), so the button shows "send". */
  showRecording(rec: { startedAt: number; level(): number }, opts: { direct?: boolean } = {}): void {
    const stopLabel = t(opts.direct ? 'panel_sendNow' : 'panel_stop');
    const timer = h('span', { class: 'timer' }, '0:00');
    const live = h('div', { class: 'live', 'aria-hidden': 'true' });
    const bars = Array.from({ length: REC_BARS }, () => live.appendChild(h('i')));
    const levels: number[] = new Array(REC_BARS).fill(0);
    this.show(
      h(
        'div',
        { class: 'rec' },
        h('button', { class: 'el-icon-btn', title: t('common_cancel'), 'aria-label': t('common_cancel'), onclick: () => this.handlers.onCancel() }, icon('trash')),
        h('span', { class: 'dot' }),
        timer,
        live,
        h(
          'button',
          { class: `fab${opts.direct ? ' send' : ''}`, title: stopLabel, 'aria-label': stopLabel, onclick: () => this.handlers.onStop() },
          icon(opts.direct ? 'send' : 'check'),
        ),
      ),
    );
    let lastSample = 0;
    const tick = (now: number) => {
      timer.textContent = formatSeconds((Date.now() - rec.startedAt) / 1000);
      if (now - lastSample > 70) {
        lastSample = now;
        levels.shift();
        levels.push(Math.min(1, rec.level() * 2.2));
        levels.forEach((v, i) => {
          bars[i].style.height = `${Math.max(3, Math.round(v * 30))}px`;
          bars[i].classList.toggle('hot', v > 0.08);
        });
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  showBusy(stage: BusyStage): void {
    this.show(
      this.header(),
      h(
        'div',
        { class: 'busy' },
        h('span', { class: 'el-spinner' }),
        h('div', { class: 'text' }, h('span', null, t(`stage_${stage}`)), h('div', { class: 'track indeterminate' }, h('div'))),
      ),
    );
  }

  showReview(data: ReviewData): void {
    const textarea = h('textarea', { value: data.translation, rows: 2, spellcheck: 'true' });
    const grow = () => {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(180, textarea.scrollHeight + 2)}px`;
    };
    textarea.addEventListener('input', grow);

    const said = h(
      'div',
      { class: 'bubble in' },
      h('div', { class: 'who' }, t('panel_youSaid'), data.detectedLang ? h('span', { class: 'el-muted' }, `· ${langName(data.detectedLang)}`) : null),
      h('div', { class: 'said' }, data.transcript),
    );
    const out = h(
      'div',
      { class: 'bubble out' },
      h('div', { class: 'who' }, h('span', { class: 'el-tag' }, `${langTag(data.detectedLang)} → ${langTag(data.targetLang)}`), t('panel_translation')),
      textarea,
      data.audioUrl ? this.voiceNote(data.audioUrl, data.translation) : null,
    );
    const send = () => this.handlers.onSend(textarea.value.trim());
    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        send();
      }
    });

    this.show(
      this.header(),
      h('div', { class: 'chat' }, said, out),
      h(
        'div',
        { class: 'bar' },
        h('label', { class: 'lang', title: t('panel_language') }, icon('globe'), languageSelect(data.targetLang, (lang) => this.handlers.onLanguage(lang))),
        h('button', { class: 'el-btn ghost', title: t('panel_regenerate'), onclick: () => this.handlers.onRegenerate(textarea.value.trim()) }, icon('refresh'), t('panel_regenerate')),
        h('button', { class: 'fab send', title: t('common_send'), 'aria-label': t('common_send'), onclick: send }, icon('send')),
      ),
    );
    grow();
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }

  /** A playable voice note: play/pause, a seekable waveform and the duration. */
  private voiceNote(url: string, seed: string): HTMLElement {
    const audio = h('audio', { src: url, preload: 'auto' });
    this.audio = audio;
    const wave = h('div', { class: 'wave', role: 'slider', 'aria-label': t('msg_listen'), tabindex: '0' });
    const bars = waveHeights(seed, NOTE_BARS).map((v) => {
      const bar = h('i');
      bar.style.height = `${Math.round(5 + v * 22)}px`;
      return wave.appendChild(bar);
    });
    const dur = h('span', { class: 'dur' }, '0:00');
    const play = h('button', { class: 'play', 'aria-label': t('msg_listen') }, icon('play'));

    const duration = () => (Number.isFinite(audio.duration) ? audio.duration : 0);
    const paint = () => {
      const d = duration();
      const pct = d ? audio.currentTime / d : 0;
      const n = Math.round(pct * bars.length);
      bars.forEach((b, i) => b.classList.toggle('on', i < n));
      dur.textContent = formatSeconds(audio.paused && !audio.currentTime ? d : audio.currentTime);
    };
    const setIcon = () => play.replaceChildren(icon(audio.paused ? 'play' : 'pause'));
    play.addEventListener('click', () => void (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
    wave.addEventListener('click', (e) => {
      const d = duration();
      if (!d) return;
      const r = wave.getBoundingClientRect();
      audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d;
      paint();
    });
    audio.addEventListener('loadedmetadata', paint);
    audio.addEventListener('durationchange', paint);
    audio.addEventListener('timeupdate', paint);
    audio.addEventListener('play', setIcon);
    audio.addEventListener('pause', setIcon);
    audio.addEventListener('ended', () => {
      audio.currentTime = 0;
      setIcon();
      paint();
    });
    return h('div', { class: 'note' }, play, wave, dur, audio);
  }

  showSending(elapsed: number, total: number): void {
    const pct = total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;
    const fill = h('div');
    fill.style.width = `${pct}%`;
    this.show(
      this.header(),
      h(
        'div',
        { class: 'busy' },
        h('span', { class: 'el-spinner' }),
        h(
          'div',
          { class: 'text' },
          h('span', null, t('stage_sending')),
          h('div', { class: `track${total > 0 ? '' : ' indeterminate'}` }, fill),
        ),
        total > 0 ? h('span', { class: 'muted' }, `${formatSeconds(elapsed)} / ${formatSeconds(total)}`) : null,
      ),
    );
  }

  showError(message: string, opts: ErrorOptions = {}): void {
    this.show(
      this.header(),
      h('div', { class: 'err' }, h('div', { class: 'el-error', role: 'alert' }, icon('alert'), h('span', null, message))),
      h(
        'div',
        { class: 'actions' },
        opts.openSettings && h('button', { class: 'el-btn', onclick: opts.openSettings }, t('common_openSettings')),
        opts.downloadUrl && h('a', { class: 'el-btn', href: opts.downloadUrl, download: 'echolang.mp3' }, icon('download'), t('common_download')),
        h('button', { class: 'el-btn ghost', onclick: () => this.handlers.onCancel() }, t('common_close')),
        opts.retry && h('button', { class: 'el-btn primary', onclick: opts.retry }, icon('refresh'), t('common_retry')),
      ),
    );
  }

  close(): void {
    this.stopLoops();
    this.open = false;
    this.host.style.display = 'none';
    this.body.replaceChildren();
  }
}

/** Deterministic pseudo-waveform (0..1) so the same text always draws the same note. */
export function waveHeights(seed: string, count: number): number[] {
  let x = 2166136261;
  for (let i = 0; i < seed.length; i++) x = Math.imul(x ^ seed.charCodeAt(i), 16777619);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    const r = ((x >>> 0) % 1000) / 1000;
    const envelope = Math.sin((Math.PI * (i + 0.5)) / count) * 0.6 + 0.4;
    out.push(Math.min(1, r * envelope + 0.08));
  }
  return out;
}
