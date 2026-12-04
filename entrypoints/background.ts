import { defineBackground } from '#imports';
import { browser } from 'wxt/browser';
import { createHandler } from '../lib/background/handler';
import type { Request } from '../lib/messages';
import { store } from '../lib/runtime';

export default defineBackground(() => {
  const handle = createHandler({ store, openOptions: () => browser.runtime.openOptionsPage() });

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!message || typeof (message as { type?: unknown }).type !== 'string') return;
    void handle(message as Request).then(sendResponse);
    return true; // keep the channel open for the async response
  });

  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void browser.runtime.openOptionsPage();
  });
});
