import { describe, expect, it } from 'vitest';
import { replaceText } from '../lib/wa/composer';
import { whatsappDom } from './dom';

const HTML = '<div id="main"><footer><div contenteditable="true" role="textbox">Oi</div></footer></div>';

describe('replaceText', () => {
  it('falls back to a paste the editor handles itself', async () => {
    const { doc, win } = whatsappDom(HTML);
    (doc as unknown as { execCommand: () => boolean }).execCommand = () => false; // editor ignores insertText
    const box = doc.querySelector<HTMLElement>('[contenteditable]')!;
    box.addEventListener('paste', (e) => {
      box.textContent = (e as ClipboardEvent).clipboardData!.getData('text/plain');
    });
    expect(await replaceText(box, 'Hi there')).toBe(true);
    expect(box.textContent).toBe('Hi there');
    await win.happyDOM.close();
  });

  it('reports failure when the editor refuses every input', async () => {
    const { doc, win } = whatsappDom(HTML);
    (doc as unknown as { execCommand: () => boolean }).execCommand = () => false;
    const box = doc.querySelector<HTMLElement>('[contenteditable]')!;
    expect(await replaceText(box, 'Hi there')).toBe(false);
    expect(box.textContent).toBe('Oi');
    await win.happyDOM.close();
  });
});
