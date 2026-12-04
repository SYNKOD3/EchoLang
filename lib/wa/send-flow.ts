import { decodeAudio, encodeAudio } from '../audio';
import { describeError } from '../describe-error';
import { t } from '../i18n';
import type { LangCode } from '../languages';
import type { Client } from '../messages';
import { startRecording, type Recording } from '../recorder';
import { DEFAULT_CHAT_PREFS, type Store } from '../storage';
import type { ActiveChat } from './chat';
import type { MicChannel } from './page-channel';
import { sendVoiceNote } from './sender';
import { ReviewPanel, type ErrorOptions } from './ui/review-panel';
import { showToast } from './ui/toast';

const MAX_RECORDING_MS = 5 * 60_000;

export interface SendFlowDeps {
  channel: MicChannel;
  store: Store;
  client: Client;
  getChat(): ActiveChat | null;
  onRecordingChange(on: boolean): void;
}

interface Draft {
  chatKey: string | null;
  transcript: string;
  detectedLang: LangCode | null;
  translation: string;
  targetLang: LangCode;
  mp3: Blob | null;
  audioUrl: string | null;
  /** Text the current mp3 was synthesized from. */
  synthText: string | null;
  /** Stop at the review panel instead of sending as soon as the voice is ready. */
  review: boolean;
}

class Stale extends Error {}

/** Record → transcribe + translate → synthesize → (optional review/edit) → send as a WhatsApp voice note. */
export class SendFlow {
  private readonly panel: ReviewPanel;
  private recording: Recording | null = null;
  private draft: Draft | null = null;
  private generation = 0;

  constructor(private readonly deps: SendFlowDeps) {
    this.panel = new ReviewPanel({
      onStop: () => void this.stop(),
      onCancel: () => this.close(),
      onLanguage: (lang) => void this.changeLanguage(lang),
      onRegenerate: (text) => void this.regenerate(text),
      onSend: (text) => void this.send(text),
    });
  }

  get isOpen(): boolean {
    return this.panel.isOpen || !!this.recording;
  }

  position(): void {
    this.panel.position();
  }

  toggle(): void {
    if (this.recording) void this.stop();
    else void this.start();
  }

  close(): void {
    this.generation++;
    this.recording?.cancel();
    this.setRecording(null);
    this.panel.close();
    if (this.draft?.audioUrl) URL.revokeObjectURL(this.draft.audioUrl);
    this.draft = null;
  }

  private setRecording(rec: Recording | null): void {
    this.recording = rec;
    this.deps.onRecordingChange(!!rec);
  }

  /** Throws Stale if the user cancelled or restarted while we were awaiting. */
  private guard(gen: number): void {
    if (gen !== this.generation) throw new Stale();
  }

  private async start(): Promise<void> {
    this.close();
    const gen = this.generation;
    const chat = this.deps.getChat();
    const [settings, prefs] = await Promise.all([
      this.deps.store.getSettings(),
      chat ? this.deps.store.getChatPrefs(chat.key) : Promise.resolve(DEFAULT_CHAT_PREFS),
    ]);
    if (gen !== this.generation) return;
    this.draft = {
      chatKey: chat?.key ?? null,
      transcript: '',
      detectedLang: null,
      translation: '',
      targetLang: prefs.targetLang ?? settings.defaultTargetLang,
      mp3: null,
      audioUrl: null,
      synthText: null,
      review: settings.reviewBeforeSend,
    };
    try {
      const rec = await startRecording(MAX_RECORDING_MS, () => void this.stop());
      if (gen !== this.generation) {
        rec.cancel();
        return;
      }
      this.setRecording(rec);
      this.panel.showRecording(rec, { direct: !this.draft.review });
    } catch {
      this.panel.showError(t('err_micDenied'));
    }
  }

  private async stop(): Promise<void> {
    const rec = this.recording;
    if (!rec) return;
    this.setRecording(null);
    const audio = await rec.stop();
    await this.transcribe(audio);
  }

  private async transcribe(audio: Blob): Promise<void> {
    const gen = this.generation;
    const draft = this.draft;
    if (!draft) return;
    await this.run(gen, () => this.transcribe(audio), async () => {
      this.panel.showBusy('sttTranslate');
      const r = await this.deps.client.call({ type: 'speech/translate', audio: await encodeAudio(audio), to: draft.targetLang, polish: true });
      this.guard(gen);
      draft.transcript = r.transcript;
      draft.detectedLang = r.detectedLang;
      draft.translation = r.translation;
      // Nothing intelligible: let the user see what was heard instead of sending silence.
      if (!draft.translation.trim()) return this.showReview();
      await this.synthesize(gen, draft.translation);
      if (draft.review) this.showReview();
      else await this.deliver(gen, draft, draft.translation);
    });
  }

  private async changeLanguage(lang: LangCode): Promise<void> {
    const draft = this.draft;
    if (!draft) return;
    const gen = ++this.generation;
    draft.targetLang = lang;
    if (draft.chatKey) void this.deps.store.setChatPrefs(draft.chatKey, { targetLang: lang, targetLangSource: 'manual' });
    await this.run(gen, () => void this.changeLanguage(lang), async () => {
      // Re-translate from the raw transcript (cleaned up again by the LLM, even into its own language).
      this.panel.showBusy('translate');
      const r = await this.deps.client.call({
        type: 'text/translate',
        text: draft.transcript,
        to: lang,
        from: draft.detectedLang ?? 'auto',
        speech: true,
      });
      this.guard(gen);
      draft.translation = r.translation;
      await this.synthesize(gen, draft.translation);
      this.showReview();
    });
  }

  private async regenerate(text: string): Promise<void> {
    const draft = this.draft;
    if (!draft || !text) return;
    const gen = ++this.generation;
    draft.translation = text;
    await this.run(gen, () => void this.regenerate(text), async () => {
      await this.synthesize(gen, text);
      this.showReview();
    });
  }

  private async send(text: string): Promise<void> {
    const draft = this.draft;
    if (!draft || !text) return;
    const gen = ++this.generation;
    draft.translation = text;
    await this.run(gen, () => void this.send(text), () => this.deliver(gen, draft, text));
  }

  /** Synthesizes if needed and plays the note into WhatsApp's recorder. */
  private async deliver(gen: number, draft: Draft, text: string): Promise<void> {
    if (draft.synthText !== text || !draft.mp3) await this.synthesize(gen, text);
    const mp3 = draft.mp3!;
    this.panel.showSending(0, 0);
    let result;
    try {
      result = await sendVoiceNote(mp3, { channel: this.deps.channel }, (elapsed, total) => {
        if (gen === this.generation) this.panel.showSending(elapsed, total);
      });
    } catch {
      this.guard(gen);
      this.panel.showError(t('err_sendFailed'), { downloadUrl: draft.audioUrl ?? undefined, retry: () => void this.send(text) });
      return;
    }
    this.guard(gen);
    if (result === 'file') showToast(t('toast_sentAsFile'), { kind: 'info' });
    this.close();
  }

  private async synthesize(gen: number, text: string): Promise<void> {
    const draft = this.draft!;
    this.panel.showBusy('tts');
    const audio = await this.deps.client.call({ type: 'speech/synthesize', text, voice: 'send' });
    this.guard(gen);
    if (draft.audioUrl) URL.revokeObjectURL(draft.audioUrl);
    draft.mp3 = decodeAudio(audio);
    draft.audioUrl = URL.createObjectURL(draft.mp3);
    draft.synthText = text;
  }

  private showReview(): void {
    const d = this.draft;
    if (!d) return;
    this.panel.showReview({
      transcript: d.transcript,
      detectedLang: d.detectedLang,
      translation: d.translation,
      targetLang: d.targetLang,
      audioUrl: d.synthText === d.translation ? d.audioUrl : null,
    });
  }

  /** Runs a step; on failure shows the localized error with "try again" (unless the flow moved on). */
  private async run(gen: number, retry: () => unknown, step: () => Promise<void>): Promise<void> {
    try {
      await step();
    } catch (err) {
      if (err instanceof Stale || gen !== this.generation) return;
      const d = describeError(err);
      const opts: ErrorOptions = { retry: () => void retry() };
      if (d.openSettings) opts.openSettings = () => void this.deps.client.openOptions().catch(() => {});
      if (this.draft?.audioUrl) opts.downloadUrl = this.draft.audioUrl;
      this.panel.showError(d.message, opts);
    }
  }
}
