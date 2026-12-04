import { defineContentScript } from '#imports';
import { browser } from 'wxt/browser';
import { client, store } from '../lib/runtime';
import { DEFAULT_CHAT_PREFS } from '../lib/storage';
import type { ChatPrefs, Settings } from '../lib/types';
import { getActiveChat, type ActiveChat } from '../lib/wa/chat';
import { translateComposer } from '../lib/wa/composer';
import { IncomingTranslator } from '../lib/wa/incoming';
import { PageChannel } from '../lib/wa/page-channel';
import { sel } from '../lib/wa/selectors';
import { SendFlow } from '../lib/wa/send-flow';
import { syncTheme } from '../lib/wa/ui/theme';
import { Toolbar } from '../lib/wa/ui/toolbar';

const TICK_MIN_INTERVAL_MS = 150;

export default defineContentScript({
  matches: ['https://web.whatsapp.com/*'],
  runAt: 'document_idle',
  async main(ctx) {
    const channel = new PageChannel(window, { origin: location.origin });
    void channel.connect().catch(() => {}); // pairs early; real calls retry the handshake

    let settings: Settings = await store.getSettings();
    let chat: ActiveChat | null = null;
    let prefs: ChatPrefs = DEFAULT_CHAT_PREFS;

    const runComposer = () =>
      void translateComposer({ store, client, getChat: () => chat, pickLanguage: () => toolbar.openPopover() });

    const toolbar = new Toolbar({
      onRecord: () => flow.toggle(),
      onTranslateText: runComposer,
      onChatLang: (lang) => {
        if (!chat) return;
        void store.setChatPrefs(chat.key, { targetLang: lang, targetLangSource: 'manual' }).then(applyPrefs);
      },
      onAutoChange: (auto) => {
        if (!chat) return;
        void store.setChatPrefs(chat.key, { auto }).then(applyPrefs);
      },
      onOpenSettings: () => void client.openOptions().catch(() => {}),
    });
    const flow = new SendFlow({
      channel,
      store,
      client,
      getChat: () => chat,
      onRecordingChange: (on) => toolbar.setRecording(on),
    });
    const incoming = new IncomingTranslator({ channel, store, client });
    await incoming.init();

    function applyPrefs(next: ChatPrefs): void {
      prefs = next;
      toolbar.setChat(prefs, settings.defaultTargetLang);
      schedule();
    }

    async function loadPrefs(): Promise<void> {
      const key = chat?.key;
      const next = key ? await store.getChatPrefs(key) : DEFAULT_CHAT_PREFS;
      if (chat?.key === key) applyPrefs(next);
    }

    // --- main loop: react to WhatsApp re-rendering -------------------------------------
    let running = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRun = 0;

    function schedule(): void {
      if (timer !== undefined) return;
      const wait = Math.max(0, TICK_MIN_INTERVAL_MS - (Date.now() - lastRun));
      timer = setTimeout(() => {
        timer = undefined;
        requestAnimationFrame(() => void tick());
      }, wait);
    }

    async function tick(): Promise<void> {
      if (running) {
        again = true;
        return;
      }
      running = true;
      lastRun = Date.now();
      try {
        const next = getActiveChat();
        if ((next?.title ?? null) !== (chat?.title ?? null) || (!next) !== (!chat)) {
          flow.close();
          chat = next;
          incoming.onChatChanged(next);
          await loadPrefs();
        } else if (next && chat && next.key !== chat.key) {
          chat = next; // same chat, the jid became known once messages rendered
          await loadPrefs();
        }
        syncTheme();
        toolbar.update();
        flow.position();
        if (chat) incoming.scan(prefs, settings);
      } catch (err) {
        console.warn('[EchoLang]', err);
      } finally {
        running = false;
        if (again) {
          again = false;
          schedule();
        }
      }
    }

    const isOurs = (n: Node) => n.nodeType === 1 && (n as Element).hasAttribute('data-echolang');
    const observer = new MutationObserver((records) => {
      const relevant = records.some(
        (r) => ![...r.addedNodes, ...r.removedNodes].every(isOurs) || (r.addedNodes.length === 0 && r.removedNodes.length === 0),
      );
      if (relevant) schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // --- settings changes from the options page / popup ----------------------------------
    const onStorage = (changes: Record<string, unknown>, area: string) => {
      if (area !== 'local') return;
      void (async () => {
        if ('settings' in changes) settings = await store.getSettings();
        if ('cache' in changes) await incoming.init();
        if ('chats' in changes || 'settings' in changes) await loadPrefs();
        schedule();
      })();
    };
    browser.storage.onChanged.addListener(onStorage);

    // --- shortcut: Ctrl+Shift+Enter in the composer translates the typed text -----------
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.shiftKey && e.key === 'Enter')) return;
      const composer = sel.composer();
      if (!composer || !composer.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      runComposer();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('input', schedule, true); // composer typing: swap mic ⇄ translate
    window.addEventListener('resize', schedule);

    ctx.onInvalidated(() => {
      observer.disconnect();
      browser.storage.onChanged.removeListener(onStorage);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('input', schedule, true);
      window.removeEventListener('resize', schedule);
      flow.close();
      document.querySelectorAll('[data-echolang]').forEach((el) => el.remove());
    });

    schedule();
  },
});
