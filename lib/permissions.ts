import { browser } from 'wxt/browser';

const LOOPBACK = new Set(['localhost', '127.0.0.1']);

/** Must be called from a user gesture (e.g. a change/click handler). */
export async function ensureHostPermission(rawUrl: string): Promise<boolean> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (LOOPBACK.has(url.hostname)) return true;
  const origins = [`${url.protocol}//${url.hostname}/*`];
  if (await browser.permissions.contains({ origins })) return true;
  return browser.permissions.request({ origins });
}
