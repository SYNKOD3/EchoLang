export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Polls `probe` until it returns a truthy value or the timeout passes (then resolves null). */
export async function waitFor<T>(
  probe: () => T | null | undefined | false,
  timeoutMs: number,
  intervalMs = 100,
): Promise<T | null> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = probe();
    if (value) return value;
    if (Date.now() >= deadline) return null;
    await sleep(intervalMs);
  }
}

/** Clicks the way a user does: React listeners on WhatsApp may rely on the mouse down/up pair. */
export function realClick(el: HTMLElement): void {
  const view = el.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  const Mouse = view?.MouseEvent ?? MouseEvent;
  const opts: MouseEventInit = { bubbles: true, cancelable: true, composed: true, button: 0 };
  for (const type of ['mousedown', 'mouseup', 'click']) el.dispatchEvent(new Mouse(type, opts));
}

/** Keeps WhatsApp's global key handlers from stealing typing inside our Shadow DOM UI. */
export function stopKeyPropagation(host: HTMLElement): void {
  for (const type of ['keydown', 'keyup', 'keypress', 'input', 'paste', 'beforeinput']) {
    host.addEventListener(type, (e) => e.stopPropagation());
  }
}
