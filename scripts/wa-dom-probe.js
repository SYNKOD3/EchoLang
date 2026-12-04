// EchoLang — WhatsApp Web DOM probe.
// Open a chat in https://web.whatsapp.com, open DevTools (F12) → Console, paste this file and press Enter.
// It prints the data-icon names WhatsApp uses today, so lib/wa/selectors.ts (ICONS/LABELS) can be adjusted.
(() => {
  const icons = (root) => (root ? [...new Set([...root.querySelectorAll('[data-icon]')].map((e) => e.dataset.icon))] : []);
  const labels = (root) =>
    root ? [...new Set([...root.querySelectorAll('[aria-label]')].map((e) => `${e.tagName.toLowerCase()}: ${e.getAttribute('aria-label')}`))] : [];
  const count = (q) => document.querySelectorAll(q).length;

  const main = document.querySelector('#main');
  const footer = document.querySelector('#main footer');
  const msgs = [...document.querySelectorAll('#main [data-id]')].filter((e) => /^(true|false)_/.test(e.dataset.id));
  const incoming = msgs.filter((e) => e.dataset.id.startsWith('false_'));
  const audioIn = incoming.find((e) => e.querySelector('[data-icon*="play"], audio, [aria-label*="oice"], [aria-label*="voz"]'));

  console.group('%cEchoLang DOM probe', 'color:#7c3aed;font-weight:bold');
  console.log('#main:', !!main, '| footer:', !!footer, '| header title:', document.querySelector('#main header span[dir=auto]')?.textContent);
  console.log('composer:', count('#main footer [contenteditable="true"]'));
  console.log('messages:', msgs.length, '| incoming:', incoming.length, '| sample data-id:', msgs[0]?.dataset.id);
  console.log('footer data-icons:', icons(footer));
  console.log('footer aria-labels:', labels(footer));
  console.log('first incoming audio data-icons:', icons(audioIn));
  console.log('first incoming audio aria-labels:', labels(audioIn));
  console.log('Tip: start recording a voice note and run this again to see the recording controls.');
  console.groupEnd();
})();
