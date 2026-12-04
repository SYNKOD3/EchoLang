import { createShadowHost, h, type ShadowHost } from './dom';
import { icon } from './icons';
import { applyTheme } from './theme';

export interface ToastOptions {
  kind?: 'info' | 'error' | 'success';
  action?: { label: string; run: () => void };
  durationMs?: number;
}

const CSS = `
.stack { position: fixed; left: 50%; bottom: 88px; transform: translateX(-50%); z-index: 2147483000;
  display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
`;

let container: { shadow: ShadowHost; stack: HTMLElement } | null = null;

function getStack(): HTMLElement {
  if (!container || !container.shadow.host.isConnected) {
    const shadow = createShadowHost('echolang-toasts', CSS);
    const stack = h('div', { class: 'stack' });
    shadow.root.appendChild(stack);
    document.body.appendChild(shadow.host);
    container = { shadow, stack };
  }
  applyTheme(container.shadow.host);
  return container.stack;
}

export function showToast(message: string, opts: ToastOptions = {}): { close(): void } {
  const close = () => {
    clearTimeout(timer);
    el.remove();
  };
  const el = h(
    'div',
    { class: `el-toast ${opts.kind ?? 'info'}`, role: opts.kind === 'error' ? 'alert' : 'status' },
    opts.kind === 'error' ? icon('alert') : opts.kind === 'success' ? icon('check') : null,
    h('span', { class: 'msg' }, message),
    opts.action &&
      h('button', {
        class: 'el-link',
        textContent: opts.action.label,
        onclick: () => {
          opts.action!.run();
          close();
        },
      }),
    h('button', { class: 'el-icon-btn x', 'aria-label': 'Close', onclick: close }, icon('close')),
  );
  getStack().appendChild(el);
  const timer = setTimeout(close, opts.durationMs ?? 5000);
  return { close };
}
