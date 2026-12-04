import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';

const FIXTURE = readFileSync('tests/fixtures/whatsapp.html', 'utf8');

/**
 * A standalone happy-dom window loaded with the WhatsApp fixture.
 * (Vitest's built-in happy-dom environment fails to start with this toolchain, so tests
 * create the window themselves and pass `doc` explicitly.)
 */
export function whatsappDom(html = FIXTURE) {
  const win = new Window({ url: 'https://web.whatsapp.com/' });
  const doc = win.document as unknown as Document;
  doc.body.innerHTML = html;
  return { win, doc };
}
