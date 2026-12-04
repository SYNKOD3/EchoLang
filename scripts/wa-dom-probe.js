// EchoLang — WhatsApp Web DOM probe (v2).
// 1. Open a chat WITH ANOTHER PERSON that has received voice notes and texts.
// 2. F12 → Console → paste this file → Enter.
// 3. The report is copied to your clipboard. Paste it to the EchoLang developer.
// Optional: start recording a voice note in WhatsApp and run it again (recording controls).
// Privacy: no message text is collected; digits in ids are masked.
(() => {
  const mask = (s) => String(s ?? '').replace(/\+?\d[\d\s().-]{6,}\d/g, '[phone]').replace(/\d{4,}/g, (d) => d.slice(0, 2) + 'x'.repeat(d.length - 2));
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const ATTRS = ['data-id', 'data-icon', 'data-testid', 'data-tab', 'data-pre-plain-text', 'role', 'aria-label', 'title', 'contenteditable', 'dir', 'tabindex'];

  /** Structure only: tags, a few classes and selected attributes, never text. */
  function outline(el, depth = 0, budget = { n: 90 }) {
    if (!el || depth > 9 || budget.n-- <= 0) return null;
    const node = { tag: el.tagName.toLowerCase() };
    const cls = [...(el.classList || [])].slice(0, 3).join('.');
    if (cls) node.cls = cls;
    for (const a of ATTRS) {
      if (!el.hasAttribute?.(a)) continue;
      let v = el.getAttribute(a);
      if (a === 'data-pre-plain-text') v = '[…]';
      else if (a === 'title' || a === 'aria-label') v = el.closest('#main footer, [data-icon], button, [role=button]') ? v : '[…]';
      node[a] = mask(v);
    }
    if (el.tagName === 'svg') {
      const t = el.querySelector('title');
      if (t) node.svgTitle = t.textContent;
      return node;
    }
    const kids = [...el.children].map((c) => outline(c, depth + 1, budget)).filter(Boolean);
    if (kids.length) node.kids = kids;
    return node;
  }

  const main = document.querySelector('#main');
  const footer = main?.querySelector('footer');
  const ids = [...(main?.querySelectorAll('[data-id]') || [])].map((e) => e.getAttribute('data-id'));
  const rows = [...(main?.querySelectorAll('[role="row"]') || [])];
  const lastRows = rows.slice(-4);
  const labels = (root) => uniq([...(root?.querySelectorAll('[aria-label]') || [])].map((e) => `${e.tagName.toLowerCase()}: ${mask(e.getAttribute('aria-label'))}`));
  const icons = (root) => uniq([...(root?.querySelectorAll('[data-icon]') || [])].map((e) => e.getAttribute('data-icon')));
  const svgTitles = (root) => uniq([...(root?.querySelectorAll('svg title') || [])].map((e) => e.textContent));
  const testids = (root) => uniq([...(root?.querySelectorAll('[data-testid]') || [])].map((e) => e.getAttribute('data-testid')));
  const audioish = main
    ? [...main.querySelectorAll('[aria-label], audio, [data-icon]')]
        .filter((e) => e.tagName === 'AUDIO' || /voice|voz|play|reprodu|audio|áudio|ptt/i.test(`${e.getAttribute('aria-label')} ${e.getAttribute('data-icon')}`))
        .slice(0, 12)
        .map((e) => ({ tag: e.tagName.toLowerCase(), label: e.getAttribute('aria-label'), icon: e.getAttribute('data-icon'), testid: e.getAttribute('data-testid') }))
    : [];

  const report = {
    probe: 2,
    ua: navigator.userAgent.replace(/.*(Chrome\/[\d.]+).*/, '$1'),
    lang: document.documentElement.lang,
    main: !!main,
    footer: !!footer,
    headerHasTitle: !!main?.querySelector('header span[dir=auto]'),
    counts: {
      dataId: ids.length,
      rows: rows.length,
      messageIn: main?.querySelectorAll('.message-in').length ?? 0,
      messageOut: main?.querySelectorAll('.message-out').length ?? 0,
      prePlainText: main?.querySelectorAll('[data-pre-plain-text]').length ?? 0,
      selectableText: main?.querySelectorAll('span.selectable-text').length ?? 0,
      audioTags: main?.querySelectorAll('audio').length ?? 0,
      composer: footer?.querySelectorAll('[contenteditable="true"]').length ?? 0,
    },
    dataIdSamples: uniq(ids).slice(-5).map(mask),
    footer: { icons: icons(footer), labels: labels(footer), svgTitles: svgTitles(footer), testids: testids(footer) },
    audioCandidates: audioish,
    lastRows: lastRows.map((r) => outline(r)),
    overlays: { sendOutsideFooter: labels(document.body).filter((l) => /send|enviar/i.test(l)) },
  };

  console.log('%cEchoLang DOM probe v2', 'color:#7c3aed;font-weight:bold', report);
  try {
    copy(JSON.stringify(report, null, 1));
    console.log('✅ Report copied to the clipboard.');
  } catch {
    console.log(JSON.stringify(report));
  }
})();
