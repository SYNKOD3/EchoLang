import { t } from '../i18n';
import { sameLanguage } from '../languages';
import type { Client } from '../messages';
import { DEFAULT_CHAT_PREFS, type Store } from '../storage';
import type { ActiveChat } from './chat';
import { sel } from './selectors';
import { langName } from './ui/language-select';
import { reportError } from './ui/report';
import { showToast } from './ui/toast';

export interface ComposerDeps {
  store: Store;
  client: Client;
  getChat(): ActiveChat | null;
  /** Opens the chat language menu (used when the chat is already in the user's language). */
  pickLanguage?(): void;
  doc?: Document;
}

let busy = false;

/** Replaces the text typed in WhatsApp's composer with its translation (undoable from the toast). */
export async function translateComposer(deps: ComposerDeps): Promise<void> {
  const doc = deps.doc ?? document;
  const composer = sel.composer(doc);
  const original = composer?.innerText.trim() ?? '';
  if (!composer || !original || busy) return;
  busy = true;
  const progress = showToast(t('stage_translate'), { durationMs: 60_000 });
  try {
    const chat = deps.getChat();
    const [settings, prefs] = await Promise.all([
      deps.store.getSettings(),
      chat ? deps.store.getChatPrefs(chat.key) : Promise.resolve(DEFAULT_CHAT_PREFS),
    ]);
    const to = prefs.targetLang ?? settings.defaultTargetLang;
    const sameLang = () => {
      progress.close();
      showToast(t('toast_sameLang').replace('{lang}', langName(to)), {
        durationMs: 10_000,
        action: deps.pickLanguage && { label: t('chat_pickLang'), run: deps.pickLanguage },
      });
    };
    // Translating into the user's own language would hand the same text back.
    if (sameLanguage(to, settings.myLang)) return sameLang();
    const { translation } = await deps.client.call({ type: 'text/translate', text: original, to });
    if (translation.trim() === original) return sameLang();
    progress.close();
    if (!(await replaceText(composer, translation))) {
      // The editor refused programmatic input: hand the translation over via the clipboard.
      await navigator.clipboard.writeText(translation).catch(() => {});
      showToast(`${t('toast_translationCopied')}
${translation}`, { durationMs: 30_000 });
      return;
    }
    showToast(t('toast_textTranslated'), {
      kind: 'success',
      durationMs: 30_000,
      action: { label: t('common_restore'), run: () => void replaceText(composer, original) },
    });
  } catch (err) {
    progress.close();
    reportError(err, deps.client);
  } finally {
    busy = false;
  }
}

const nextFrame = (win: Window) => new Promise<void>((r) => win.requestAnimationFrame(() => r()));
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

function selectAll(composer: HTMLElement): void {
  const doc = composer.ownerDocument;
  composer.focus();
  const selection = doc.getSelection();
  if (!selection) return;
  const range = doc.createRange();
  range.selectNodeContents(composer);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * Replaces the composer text through the editor's own input pipeline, so WhatsApp's editor
 * state stays in sync. Tries insertText, then a synthetic paste; returns whether it took.
 */
export async function replaceText(composer: HTMLElement, text: string): Promise<boolean> {
  const doc = composer.ownerDocument;
  const win = doc.defaultView ?? window;
  const took = () => norm(composer.innerText ?? composer.textContent ?? '') === norm(text);

  selectAll(composer);
  await nextFrame(win); // let the editor pick up the new selection
  doc.execCommand('insertText', false, text);
  await nextFrame(win);
  if (took()) return true;

  selectAll(composer);
  await nextFrame(win);
  const data = new win.DataTransfer();
  data.setData('text/plain', text);
  composer.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  await nextFrame(win);
  return took();
}
