import { bytesToBase64, decodeAudio } from '../audio';
import { describeError } from '../describe-error';
import type { Client } from '../messages';
import type { Store } from '../storage';
import type { CacheEntry, ChatPrefs, Settings } from '../types';
import type { ActiveChat } from './chat';
import { realClick, waitFor } from './dom-utils';
import type { CaptureChannel } from './page-channel';
import { findByIcon, sel } from './selectors';
import { MessageCard, type CardKind } from './ui/message-card';
import { reportError } from './ui/report';

/** Messages that appear this soon after opening a chat are history, not new arrivals. */
const SETTLE_MS = 1500;
const AUTO_WINDOW = 3;
const CAPTURE_TIMEOUT_MS = 20_000;
const DOWNLOAD_ICONS = ['audio-download', 'wds-ic-download', 'media-download'];

export interface IncomingDeps {
  channel: CaptureChannel;
  store: Store;
  client: Client;
  doc?: Document;
}

const hasLetters = (s: string) => /\p{L}/u.test(s);
const normalize = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Adds translate cards to incoming messages (auto-translating new ones when enabled) and
 * "transcribe" cards to the user's own voice notes.
 */
export class IncomingTranslator {
  private cache: Record<string, CacheEntry> = {};
  private readonly cards = new Map<string, MessageCard>();
  private readonly inFlight = new Set<string>();
  private readonly autoAttempted = new Set<string>();
  private baseline = new Set<string>();
  private chatChangedAt = 0;
  private chat: ActiveChat | null = null;
  private settings: Settings | null = null;
  private audioQueue: Promise<void> = Promise.resolve();
  private player: HTMLAudioElement | null = null;

  constructor(private readonly deps: IncomingDeps) {}

  private get doc(): Document {
    return this.deps.doc ?? document;
  }

  async init(): Promise<void> {
    this.cache = await this.deps.store.getAllCached();
  }

  onChatChanged(chat: ActiveChat | null): void {
    this.chat = chat;
    this.cards.clear();
    this.baseline = new Set(sel.messages(this.doc).map((m) => m.dataset.id!));
    this.chatChangedAt = Date.now();
  }

  scan(prefs: ChatPrefs, settings: Settings): void {
    this.settings = settings;
    const messages = sel.messages(this.doc);
    const incoming = messages.filter(sel.isIncoming);
    const settling = Date.now() - this.chatChangedAt < SETTLE_MS;

    for (const msg of messages) {
      const id = msg.dataset.id!;
      const own = !incoming.includes(msg);
      if (settling) this.baseline.add(id);
      const kind = this.kindOf(msg);
      if (!kind || (own && kind !== 'audio')) continue; // own messages: voice notes only
      const existing = this.cards.get(id);
      if (existing?.isAttachedTo(msg)) continue;
      existing?.host.remove();
      const card = new MessageCard(
        msg,
        kind,
        {
          onTranslate: () => this.translate(id, true),
          onListen: () => void this.listen(id),
        },
        own,
      );
      this.cards.set(id, card);
      this.renderState(id, card, prefs);
    }

    if (!prefs.auto || settling) return;
    for (const msg of incoming.slice(-AUTO_WINDOW)) {
      const id = msg.dataset.id!;
      if (this.baseline.has(id) || this.autoAttempted.has(id) || this.inFlight.has(id) || this.cachedFor(id)) continue;
      if (!this.kindOf(msg)) continue;
      this.autoAttempted.add(id);
      this.translate(id, false);
    }
  }

  private kindOf(msg: HTMLElement): CardKind | null {
    if (sel.isAudioMessage(msg) || findByIcon(msg, DOWNLOAD_ICONS)) return 'audio';
    const text = sel.messageText(msg);
    return text && hasLetters(text) ? 'text' : null;
  }

  private cachedFor(id: string): CacheEntry | null {
    const entry = this.cache[id];
    return entry && this.settings && entry.to === this.settings.myLang ? entry : null;
  }

  private renderState(id: string, card: MessageCard, prefs: ChatPrefs): void {
    const entry = this.cachedFor(id);
    if (this.inFlight.has(id)) card.showLoading(card.kind === 'audio' ? 'stage_sttTranslate' : 'stage_translate');
    else if (entry) this.showEntry(card, entry, !prefs.auto);
    else card.showIdle();
  }

  private showEntry(card: MessageCard, entry: CacheEntry, manual: boolean): void {
    if (entry.kind === 'text' && entry.sameLanguage && !manual) {
      card.hide();
      return;
    }
    card.showResult({
      from: entry.detectedLang,
      to: entry.to,
      translation: entry.translation ?? entry.transcript,
      original: entry.transcript,
      sameLanguage: entry.sameLanguage,
    });
  }

  private findMessage(id: string): HTMLElement | null {
    return sel.messages(this.doc).find((m) => m.dataset.id === id) ?? null;
  }

  private translate(id: string, manual: boolean): void {
    const card = this.cards.get(id);
    if (!card || this.inFlight.has(id)) return;
    this.inFlight.add(id);
    const task = card.kind === 'audio' ? this.translateAudio(id, manual) : this.translateText(id, manual);
    void task
      .catch((err) => {
        this.cards.get(id)?.showError(describeError(err).message, () => this.translate(id, true));
      })
      .finally(() => this.inFlight.delete(id));
  }

  private async translateText(id: string, manual: boolean): Promise<void> {
    const msg = this.findMessage(id);
    const settings = this.settings!;
    const text = msg ? sel.messageText(msg) : '';
    if (!text) throw new Error('message text not found');
    this.cards.get(id)?.showLoading('stage_translate');
    const { translation } = await this.deps.client.call({ type: 'text/translate', text, to: settings.myLang });
    const sameLanguage = normalize(translation) === normalize(text);
    const entry = await this.deps.store.putCached(id, {
      kind: 'text',
      transcript: text,
      detectedLang: null,
      translation,
      sameLanguage,
      to: settings.myLang,
    });
    this.cache[id] = entry;
    const card = this.cards.get(id);
    if (card) this.showEntry(card, entry, manual);
  }

  /** Captures the voice note through the page bridge (serially: one playback at a time). */
  private translateAudio(id: string, manual: boolean): Promise<void> {
    this.cards.get(id)?.showLoading('stage_capturing');
    const run = async () => {
      const settings = this.settings!;
      const chat = this.chat;
      const { audio, mime } = await this.deps.channel.capturePlayback(() => {
        const msg = this.findMessage(id);
        const play = msg && sel.audioPlayButton(msg);
        if (!play) throw new Error('play button not found');
        realClick(play);
      }, CAPTURE_TIMEOUT_MS);
      this.cards.get(id)?.showLoading('stage_sttTranslate');
      const r = await this.deps.client.call({
        type: 'speech/translate',
        audio: { b64: bytesToBase64(new Uint8Array(audio)), mime },
        to: settings.myLang,
      });
      const entry = await this.deps.store.putCached(id, {
        kind: 'audio',
        transcript: r.transcript,
        detectedLang: r.detectedLang,
        translation: r.translation,
        sameLanguage: r.sameLanguage,
        to: settings.myLang,
      });
      this.cache[id] = entry;
      const own = !!this.cards.get(id)?.own;
      // Only the contact's voice tells us their language; and you already know what you said.
      if (!own && chat && r.detectedLang) await this.deps.store.rememberDetectedLang(chat.key, r.detectedLang);
      const card = this.cards.get(id);
      if (card) this.showEntry(card, entry, true);
      if (manual && !own && !r.sameLanguage) await this.listen(id);
    };
    const task = this.audioQueue.then(async () => {
      await this.ensureDownloaded(id);
      await run();
    });
    this.audioQueue = task.catch(() => {});
    return task;
  }

  /** Voice notes that were never opened show a download button instead of play. */
  private async ensureDownloaded(id: string): Promise<void> {
    const msg = this.findMessage(id);
    if (!msg || sel.audioPlayButton(msg)) return;
    const download = findByIcon(msg, DOWNLOAD_ICONS);
    if (download) realClick(download);
    await waitFor(() => {
      const m = this.findMessage(id);
      return m && sel.audioPlayButton(m);
    }, 15_000);
  }

  private async listen(id: string): Promise<void> {
    const entry = this.cache[id];
    if (!entry) return;
    const text = entry.sameLanguage ? entry.transcript : (entry.translation ?? entry.transcript);
    const card = this.cards.get(id);
    try {
      this.player?.pause();
      card?.setListening(true);
      const audio = await this.deps.client.call({ type: 'speech/synthesize', text, voice: 'read' });
      const url = URL.createObjectURL(decodeAudio(audio));
      const player = new Audio(url);
      this.player = player;
      const done = () => {
        URL.revokeObjectURL(url);
        this.cards.get(id)?.setListening(false);
      };
      player.addEventListener('ended', done);
      player.addEventListener('pause', done);
      await player.play();
    } catch (err) {
      this.cards.get(id)?.setListening(false);
      reportError(err, this.deps.client);
    }
  }
}
