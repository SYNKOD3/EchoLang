import { describe, expect, it } from 'vitest';
import { sel } from '../lib/wa/selectors';
import { rowChild } from '../lib/wa/ui/toolbar';
import { whatsappDom } from './dom';

describe('toolbar slot', () => {
  it('is the mic button itself when it sits next to the composer', () => {
    const { doc } = whatsappDom();
    const mic = sel.micButton(doc)!;
    expect(rowChild(mic, sel.footer(doc)!, sel.composer(doc))).toBe(mic);
  });

  it('climbs wrappers up to the item of the composer row', () => {
    const { doc } = whatsappDom(
      '<div id="main"><footer><div class="row"><div class="input"><div contenteditable="true" role="textbox"></div></div>' +
        '<div class="mic-wrap"><span><button aria-label="Mensagem de voz"></button></span></div></div></footer></div>',
    );
    const slot = rowChild(sel.micButton(doc)!, sel.footer(doc)!, sel.composer(doc));
    expect(slot.className).toBe('mic-wrap');
  });

  it('falls back to the footer child when there is no composer (recording)', () => {
    const { doc } = whatsappDom('<div id="main"><footer><div class="rec"><span><button aria-label="Send"></button></span></div></footer></div>');
    const slot = rowChild(sel.recordingSendButton(doc)!, sel.footer(doc)!, null);
    expect(slot.className).toBe('rec');
  });
});
