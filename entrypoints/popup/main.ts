import { browser } from 'wxt/browser';
import { applyI18n, t } from '../../lib/i18n';
import { LANGUAGES } from '../../lib/languages';
import { providerName } from '../../lib/providers/names';
import { store } from '../../lib/runtime';
import type { ProviderStatus } from '../../lib/types';

function renderStatus(el: HTMLElement, configured: boolean, providerId: string, status?: ProviderStatus): void {
  const name = providerName(providerId);
  el.className = '';
  if (!configured) {
    el.textContent = `— ${t('common_notConfigured')}`;
  } else if (status && !status.ok) {
    el.textContent = `✗ ${name}`;
    el.className = 'fail';
  } else if (status?.ok) {
    el.textContent = `✓ ${name}`;
    el.className = 'ok';
  } else {
    el.textContent = name;
  }
}

async function openWhatsApp(): Promise<void> {
  const [tab] = await browser.tabs.query({ url: 'https://web.whatsapp.com/*' });
  if (tab?.id !== undefined) {
    await browser.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
  } else {
    await browser.tabs.create({ url: 'https://web.whatsapp.com/' });
  }
  window.close();
}

async function init(): Promise<void> {
  applyI18n(document);
  const [settings, status] = await Promise.all([store.getSettings(), store.getStatus()]);

  const v = settings.voice;
  renderStatus(
    document.getElementById('voiceStatus')!,
    v.provider === 'voicestudio' ? !!v.voicestudio.baseUrl : !!v.elevenlabs.apiKey,
    v.provider,
    status.voice,
  );
  const tr = settings.translate;
  renderStatus(
    document.getElementById('translateStatus')!,
    tr.provider === 'local'
      ? !!(tr.local.baseUrl && tr.local.model)
      : tr.provider === 'proxy'
        ? !!(tr.proxy.baseUrl && tr.proxy.apiKey && tr.proxy.model)
        : !!tr[tr.provider].apiKey,
    tr.provider,
    status.translate,
  );

  const select = document.getElementById('myLang') as HTMLSelectElement;
  for (const l of LANGUAGES) select.add(new Option(`${l.native} (${l.code})`, l.code));
  select.value = settings.myLang;
  select.addEventListener('change', () => void store.saveSettings({ myLang: select.value }));

  document.getElementById('openWa')!.addEventListener('click', () => void openWhatsApp());
  document.getElementById('openOptions')!.addEventListener('click', () => void browser.runtime.openOptionsPage());
}

void init();
