import { browser } from 'wxt/browser';
import { encodeAudio } from '../../lib/audio';
import { describeError } from '../../lib/describe-error';
import { formatSeconds } from '../../lib/format';
import { applyI18n, t } from '../../lib/i18n';
import { LANGUAGES } from '../../lib/languages';
import { ensureHostPermission } from '../../lib/permissions';
import { suggestModel } from '../../lib/providers/translate/models';
import { startRecording, type Recording } from '../../lib/recorder';
import { client, store } from '../../lib/runtime';
import type { DeepPartial } from '../../lib/storage';
import type { Settings, TranslateProviderId, Voice, VoiceProviderId } from '../../lib/types';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

let settings: Settings;
let pending: Promise<unknown> = Promise.resolve();
let savedTimer: ReturnType<typeof setTimeout> | undefined;

function setResult(id: string, ok: boolean | null, text: string): void {
  const el = $(id);
  el.className = `result${ok === true ? ' ok' : ok === false ? ' fail' : ''}`;
  el.textContent = text;
}

function flashSaved(): void {
  const el = $('saved');
  el.hidden = false;
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => (el.hidden = true), 1500);
}

async function save(patch: DeepPartial<Settings>): Promise<void> {
  settings = await store.saveSettings(patch);
  flashSaved();
}

function render(): void {
  $<HTMLSelectElement>('myLang').value = settings.myLang;
  $<HTMLSelectElement>('defaultTargetLang').value = settings.defaultTargetLang;
  $<HTMLInputElement>('reviewBeforeSend').checked = settings.reviewBeforeSend;
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name=voiceProvider]')) {
    r.checked = r.value === settings.voice.provider;
  }
  $('vp-elevenlabs').hidden = settings.voice.provider !== 'elevenlabs';
  $('vp-voicestudio').hidden = settings.voice.provider !== 'voicestudio';
  $<HTMLInputElement>('elevenlabsKey').value = settings.voice.elevenlabs.apiKey;
  $<HTMLSelectElement>('elevenlabsModel').value = settings.voice.elevenlabs.model;
  $<HTMLInputElement>('emotionTags').checked = settings.emotionTags;
  // Tags only do something with ElevenLabs v4/v3 voices.
  $('emotionTagsRow').hidden = settings.voice.provider !== 'elevenlabs' || settings.voice.elevenlabs.model === 'eleven_multilingual_v2';
  $<HTMLInputElement>('vsBaseUrl').value = settings.voice.voicestudio.baseUrl;
  $<HTMLInputElement>('vsKey').value = settings.voice.voicestudio.apiKey;

  const tp = settings.translate;
  $<HTMLSelectElement>('translateProvider').value = tp.provider;
  for (const p of ['gemini', 'openai', 'anthropic', 'local', 'proxy'] as const) $(`tp-${p}`).hidden = tp.provider !== p;
  $<HTMLInputElement>('geminiKey').value = tp.gemini.apiKey;
  $<HTMLInputElement>('geminiModel').value = tp.gemini.model;
  $<HTMLInputElement>('openaiKey').value = tp.openai.apiKey;
  $<HTMLInputElement>('openaiModel').value = tp.openai.model;
  $<HTMLInputElement>('anthropicKey').value = tp.anthropic.apiKey;
  $<HTMLInputElement>('anthropicModel').value = tp.anthropic.model;
  $<HTMLInputElement>('localBaseUrl').value = tp.local.baseUrl;
  $<HTMLInputElement>('localModel').value = tp.local.model;
  $<HTMLInputElement>('localKey').value = tp.local.apiKey;
  $<HTMLInputElement>('proxyBaseUrl').value = tp.proxy.baseUrl;
  $<HTMLInputElement>('proxyKey').value = tp.proxy.apiKey;
  $<HTMLInputElement>('proxyModel').value = tp.proxy.model;
}

/** Saves on `change`. Work is chained on `pending` so tests/clicks see saved values. */
function bind(
  id: string,
  toPatch: (v: string) => DeepPartial<Settings>,
  before?: (v: string) => Promise<unknown>,
  after?: () => Promise<void>,
): void {
  const el = $<HTMLInputElement | HTMLSelectElement>(id);
  el.addEventListener('change', () => {
    const value = el.value.trim();
    const permission = before ? before(value) : Promise.resolve(); // starts inside the user gesture
    pending = pending.then(async () => {
      await permission;
      await save(toPatch(value));
      render();
      await after?.();
    });
  });
}

function fillVoices(voices: Voice[]): void {
  const cloned =
    settings.clonedVoice && settings.clonedVoice.provider === settings.voice.provider ? settings.clonedVoice : null;
  for (const [id, current] of [
    ['sendVoice', settings.sendVoiceId],
    ['readVoice', settings.readVoiceId],
  ] as const) {
    const select = $<HTMLSelectElement>(id);
    select.replaceChildren(new Option('—', ''));
    if (cloned) select.add(new Option(`★ ${t('opt_myClonedVoice')}: ${cloned.name}`, cloned.id));
    for (const v of voices) {
      if (v.id !== cloned?.id) select.add(new Option(v.category ? `${v.name} · ${v.category}` : v.name, v.id));
    }
    if (current && ![...select.options].some((o) => o.value === current)) select.add(new Option(current, current));
    select.value = current;
  }
}

async function loadVoices(): Promise<void> {
  setResult('voicesResult', null, '…');
  try {
    await pending;
    const voices = await client.call({ type: 'voices/list' });
    const patch: DeepPartial<Settings> = {};
    if (!settings.sendVoiceId && voices[0]) patch.sendVoiceId = voices[0].id;
    if (!settings.readVoiceId && voices[0]) patch.readVoiceId = voices[0].id;
    if (Object.keys(patch).length) await save(patch);
    fillVoices(voices);
    setResult('voicesResult', true, `✓ ${voices.length}`);
  } catch (err) {
    fillVoices([]);
    setResult('voicesResult', false, `✗ ${describeError(err).message}`);
  }
}

const MODEL_FIELD: Record<TranslateProviderId, string> = {
  gemini: 'geminiModel',
  openai: 'openaiModel',
  anthropic: 'anthropicModel',
  local: 'localModel',
  proxy: 'proxyModel',
};

function translateConfigured(tp: Settings['translate']): boolean {
  if (tp.provider === 'local') return !!tp.local.baseUrl;
  if (tp.provider === 'proxy') return !!(tp.proxy.baseUrl && tp.proxy.apiKey);
  return !!tp[tp.provider].apiKey;
}

/** Fills the model suggestions; picks one when the field is empty. `quiet` skips unconfigured providers. */
async function loadModels(quiet = false): Promise<void> {
  if (quiet && !translateConfigured(settings.translate)) return;
  setResult('modelsResult', null, '…');
  try {
    await pending;
    const provider = settings.translate.provider;
    const models = await client.call({ type: 'models/list' });
    if (settings.translate.provider !== provider) return;
    $('modelOptions').replaceChildren(...models.map((m) => new Option(m, m)));
    if (!settings.translate[provider].model && models.length) {
      await save({ translate: { [provider]: { model: suggestModel(models) } } } as DeepPartial<Settings>);
      render();
    }
    setResult('modelsResult', true, `✓ ${models.length} ${t('opt_models')}`);
  } catch (err) {
    $('modelOptions').replaceChildren();
    setResult('modelsResult', false, `✗ ${describeError(err).message}`);
  }
}

async function runTest(which: 'voice' | 'translate', resultId: string): Promise<void> {
  setResult(resultId, null, '…');
  try {
    await pending;
    await client.call({ type: 'provider/test', which });
    setResult(resultId, true, `✓ ${t('common_ok')}`);
    if (which === 'voice') void loadVoices();
  } catch (err) {
    setResult(resultId, false, `✗ ${describeError(err).message}`);
  }
}

function setupVoiceStudioHelp(): void {
  const origin = `chrome-extension://${browser.runtime.id}`;
  $('extOrigin').textContent = origin;
  $('vsDockerCmd').textContent =
    `docker run -d --name voicestudio -p 127.0.0.1:3900:3900 -e OMNIVOICE_ALLOWED_ORIGINS=${origin} ` +
    '-e OMNIVOICE_DATA_DIR=/app/omnivoice_data -v omnivoice-data:/app/omnivoice_data ghcr.io/debpalash/voicestudio:stable';
  $('vsDesktopCmd').textContent =
    `[Environment]::SetEnvironmentVariable("OMNIVOICE_ALLOWED_ORIGINS", "app://voicestudio,http://localhost:3900,http://127.0.0.1:3900,${origin}", "User")`;
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
    btn.addEventListener('click', async () => {
      await navigator.clipboard.writeText($(btn.dataset.copy ?? '').textContent ?? '');
      const label = btn.textContent;
      btn.textContent = t('common_copied');
      setTimeout(() => (btn.textContent = label), 1200);
    });
  }
}

function setupCloneWizard(): void {
  let recording: Recording | null = null;
  let sample: Blob | null = null;
  let raf = 0;
  const recordBtn = $<HTMLButtonElement>('cloneRecord');
  const createBtn = $<HTMLButtonElement>('cloneCreate');

  recordBtn.addEventListener('click', async () => {
    if (recording) {
      const rec = recording;
      recording = null;
      cancelAnimationFrame(raf);
      const seconds = (Date.now() - rec.startedAt) / 1000;
      sample = await rec.stop();
      recordBtn.textContent = t('opt_cloneStart');
      const preview = $<HTMLAudioElement>('clonePreview');
      preview.src = URL.createObjectURL(sample);
      preview.hidden = false;
      const tooShort = seconds < 30;
      setResult('cloneResult', tooShort ? false : null, tooShort ? t('opt_cloneTooShort') : '');
      createBtn.disabled = tooShort;
      return;
    }
    try {
      recording = await startRecording(3 * 60_000, () => recordBtn.click());
    } catch {
      setResult('cloneResult', false, t('opt_micDenied'));
      return;
    }
    recordBtn.textContent = t('opt_cloneStop');
    createBtn.disabled = true;
    const rec = recording;
    const tick = () => {
      $('cloneTimer').textContent = formatSeconds((Date.now() - rec.startedAt) / 1000);
      $('cloneLevel').style.width = `${Math.min(100, Math.round(rec.level() * 140))}%`;
      raf = requestAnimationFrame(tick);
    };
    tick();
  });

  createBtn.addEventListener('click', async () => {
    if (!sample) return;
    const name = $<HTMLInputElement>('cloneName').value.trim() || 'EchoLang';
    createBtn.disabled = true;
    setResult('cloneResult', null, '…');
    try {
      await pending;
      await client.call({ type: 'voices/clone', name, samples: [await encodeAudio(sample)] });
      settings = await store.getSettings();
      setResult('cloneResult', true, `✓ ${t('opt_cloneDone')}`);
      await loadVoices();
    } catch (err) {
      setResult('cloneResult', false, `✗ ${describeError(err).message}`);
      createBtn.disabled = false;
    }
  });
}

function setupPrivacy(): void {
  $('clearCache').addEventListener('click', async () => {
    await store.clearCache();
    setResult('privacyResult', true, `✓ ${t('opt_done')}`);
  });
  $('deleteAll').addEventListener('click', async () => {
    if (!confirm(t('opt_deleteConfirm'))) return;
    await store.clearAll();
    settings = await store.getSettings();
    render();
    fillVoices([]);
    setResult('privacyResult', true, `✓ ${t('opt_done')}`);
  });
}

async function init(): Promise<void> {
  applyI18n(document);
  $('build').textContent = `v${browser.runtime.getManifest().version} · build ${__ECHOLANG_BUILD__} UTC`;
  document.documentElement.lang = browser.i18n.getUILanguage();
  for (const id of ['myLang', 'defaultTargetLang']) {
    const select = $<HTMLSelectElement>(id);
    for (const l of LANGUAGES) select.add(new Option(`${l.native} (${l.code})`, l.code));
  }

  settings = await store.getSettings();
  render();
  fillVoices([]);

  /** Not awaited inside the save chain: the model request itself waits for `pending`. */
  const reloadModels = async () => {
    $('modelOptions').replaceChildren();
    void loadModels(true);
  };

  bind('myLang', (v) => ({ myLang: v }));
  bind('defaultTargetLang', (v) => ({ defaultTargetLang: v }));
  const review = $<HTMLInputElement>('reviewBeforeSend');
  review.addEventListener('change', () => {
    pending = pending.then(() => save({ reviewBeforeSend: review.checked }));
  });
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name=voiceProvider]')) {
    radio.addEventListener('change', () => {
      pending = pending.then(async () => {
        await save({ voice: { provider: radio.value as VoiceProviderId } });
        render();
        await loadVoices();
      });
    });
  }
  bind('elevenlabsKey', (v) => ({ voice: { elevenlabs: { apiKey: v } } }));
  bind('elevenlabsModel', (v) => ({ voice: { elevenlabs: { model: v as Settings['voice']['elevenlabs']['model'] } } }));
  const emotion = $<HTMLInputElement>('emotionTags');
  emotion.addEventListener('change', () => {
    pending = pending.then(() => save({ emotionTags: emotion.checked }));
  });
  bind('vsBaseUrl', (v) => ({ voice: { voicestudio: { baseUrl: v } } }), ensureHostPermission);
  bind('vsKey', (v) => ({ voice: { voicestudio: { apiKey: v } } }));
  bind('sendVoice', (v) => ({ sendVoiceId: v }));
  bind('readVoice', (v) => ({ readVoiceId: v }));
  bind('translateProvider', (v) => ({ translate: { provider: v as TranslateProviderId } }), undefined, reloadModels);
  bind('geminiKey', (v) => ({ translate: { gemini: { apiKey: v } } }), undefined, reloadModels);
  bind('geminiModel', (v) => ({ translate: { gemini: { model: v } } }));
  bind('openaiKey', (v) => ({ translate: { openai: { apiKey: v } } }), undefined, reloadModels);
  bind('openaiModel', (v) => ({ translate: { openai: { model: v } } }));
  bind('anthropicKey', (v) => ({ translate: { anthropic: { apiKey: v } } }), undefined, reloadModels);
  bind('anthropicModel', (v) => ({ translate: { anthropic: { model: v } } }));
  bind('localBaseUrl', (v) => ({ translate: { local: { baseUrl: v } } }), ensureHostPermission, reloadModels);
  bind('localModel', (v) => ({ translate: { local: { model: v } } }));
  bind('localKey', (v) => ({ translate: { local: { apiKey: v } } }), undefined, reloadModels);
  bind('proxyBaseUrl', (v) => ({ translate: { proxy: { baseUrl: v } } }), ensureHostPermission, reloadModels);
  bind('proxyKey', (v) => ({ translate: { proxy: { apiKey: v } } }), undefined, reloadModels);
  bind('proxyModel', (v) => ({ translate: { proxy: { model: v } } }));

  $('testVoice').addEventListener('click', () => void runTest('voice', 'testVoiceResult'));
  $('testTranslate').addEventListener('click', () => void runTest('translate', 'testTranslateResult'));
  $('loadVoices').addEventListener('click', () => void loadVoices());
  $('loadModels').addEventListener('click', () => void loadModels());

  setupVoiceStudioHelp();
  setupCloneWizard();
  setupPrivacy();

  const voiceConfigured =
    settings.voice.provider === 'voicestudio' ? !!settings.voice.voicestudio.baseUrl : !!settings.voice.elevenlabs.apiKey;
  if (voiceConfigured) void loadVoices();
  void loadModels(true);
}

void init();
