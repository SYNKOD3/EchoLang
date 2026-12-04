import { stopKeyPropagation } from '../dom-utils';
import { BASE_CSS } from './styles';
import { applyTheme } from './theme';

type Child = Node | string | number | null | undefined | false;
type AttrValue = string | number | boolean | null | undefined | ((e: Event) => void);

/** Tiny element builder. `onclick: fn` adds listeners, booleans toggle attributes. No innerHTML (WhatsApp enforces Trusted Types). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, AttrValue> | null,
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === 'function') el.addEventListener(key.replace(/^on/, ''), value);
    else if (key in el && typeof value !== 'boolean' && key !== 'style' && key !== 'class') {
      (el as unknown as Record<string, unknown>)[key] = value;
    } else el.setAttribute(key, value === true ? '' : String(value));
  }
  append(el, children);
  return el;
}

export function append(parent: Node, children: (Child | Child[])[]): void {
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    parent.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
}

export interface ShadowHost {
  host: HTMLElement;
  root: ShadowRoot;
}

/** Creates an isolated UI root: WhatsApp's CSS can't leak in, ours can't leak out. */
export function createShadowHost(tag: string, css = ''): ShadowHost {
  const host = document.createElement(tag);
  host.setAttribute('data-echolang', '');
  applyTheme(host);
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = BASE_CSS + css;
  root.appendChild(style);
  stopKeyPropagation(host);
  return { host, root };
}
