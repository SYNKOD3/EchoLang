import { browser } from 'wxt/browser';

export function t(key: string): string {
  try {
    return (browser.i18n.getMessage as (k: string) => string)(key) || key;
  } catch {
    return key;
  }
}

/** Fills [data-i18n], [data-i18n-placeholder] and [data-i18n-title] elements. */
export function applyI18n(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n ?? '');
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder ?? ''));
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.dataset.i18nTitle ?? ''));
  });
}
