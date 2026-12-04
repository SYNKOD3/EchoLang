export type Theme = 'light' | 'dark';

let current: Theme = 'light';

/** Parses `rgb()`/`rgba()` as returned by getComputedStyle. */
export function parseRgb(color: string): [number, number, number, number] | null {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(color);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return [Number(m[1]), Number(m[2]), Number(m[3]), a];
}

/** Theme implied by a background colour, or null when it is (nearly) transparent. */
export function themeFromColor(color: string): Theme | null {
  const rgb = parseRgb(color);
  if (!rgb || rgb[3] < 0.5) return null;
  const [r, g, b] = rgb.map((v) => v / 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.45 ? 'dark' : 'light';
}

/** Reads WhatsApp's real colours: the first opaque background behind the composer. */
export function detectTheme(doc: Document = document): Theme {
  if (doc.body?.classList.contains('dark')) return 'dark';
  const win = doc.defaultView;
  const start = doc.querySelector('footer') ?? doc.getElementById('app') ?? doc.body;
  if (win) {
    for (let el: Element | null = start; el; el = el.parentElement) {
      const theme = themeFromColor(win.getComputedStyle(el).backgroundColor);
      if (theme) return theme;
    }
    if (win.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  }
  return 'light';
}

export function currentTheme(): Theme {
  return current;
}

/** Stamps the current theme on a host (call when showing a host that was detached). */
export function applyTheme(host: HTMLElement): void {
  if (host.getAttribute('data-theme') !== current) host.setAttribute('data-theme', current);
}

/** Re-detects the theme and updates every EchoLang host in the page. */
export function syncTheme(doc: Document = document): Theme {
  current = detectTheme(doc);
  doc.querySelectorAll<HTMLElement>('[data-echolang]').forEach(applyTheme);
  return current;
}
