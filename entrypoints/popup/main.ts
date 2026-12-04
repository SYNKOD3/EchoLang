import { browser } from 'wxt/browser';
import { applyI18n, t } from '../../lib/i18n';
import { LANGUAGES } from '../../lib/languages';
import { providerName } from '../../lib/providers/names';
import { store } from '../../lib/runtime';
import type { ProviderStatus } from '../../lib/types';

function renderStatus(id: 'voice' | 'translate', configured: boolean, providerId: string, status?: ProviderStatus): void {
  const sub = document.getElementById(`${id}Status`)!;
  const dot = document.getElementById(`${id}Dot`)!;
  const name = providerName(providerId);
  const state = !configured ? 'off' : status ? (status.ok ? 'ok' : 'fail') : 'unknown';
  sub.textContent = !configured ? t('common_notConfigured') : state === 'ok' ? `${name} · ${t('common_ok')}` : name;
  sub.className = `sub${state === 'fail' ? ' fail' : ''}`;
  dot.className = `dot${state === 'ok' ? ' ok' : state === 'fail' ? ' fail' : ''}`;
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
    'voice',
    v.provider === 'voicestudio' ? !!v.voicestudio.baseUrl : !!v.elevenlabs.apiKey,
    v.provider,
    status.voice,
  );
  const tr = settings.translate;
  renderStatus(
    'translate',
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
