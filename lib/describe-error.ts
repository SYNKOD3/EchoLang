import { t } from './i18n';
import { ProviderError, isSerializedProviderError, providerDetail, type Stage } from './providers/errors';
import { providerName } from './providers/names';

const STAGE_KEY: Record<Stage, string> = {
  stt: 'stage_stt',
  translate: 'stage_translate',
  tts: 'stage_tts',
  clone: 'stage_clone',
  list: 'stage_list',
  test: 'stage_test',
  other: 'stage_other',
};

export interface ErrorDescription {
  message: string;
  openSettings: boolean;
}

export function describeError(err: unknown): ErrorDescription {
  const e =
    err instanceof ProviderError ? err : isSerializedProviderError(err) ? ProviderError.fromSerialized(err) : null;
  if (!e) return { message: t('err_unknown'), openSettings: false };
  const name = providerName(e.provider);
  const detail = providerDetail(e.message);
  const why = detail ? `: ${detail}` : '';
  switch (e.kind) {
    case 'not_configured':
      return { message: `${t('err_notConfigured')} (${name})`, openSettings: true };
    case 'auth':
      return { message: `${t('err_auth')} (${name})${why}`, openSettings: true };
    case 'quota':
      return { message: `${t('err_quota')} (${name})${why}`, openSettings: false };
    case 'rate_limit':
      return { message: `${t('err_rateLimit')} (${name})`, openSettings: false };
    case 'network':
      return { message: `${t('err_network')} (${name})`, openSettings: false };
    case 'cors':
      return { message: t('err_cors'), openSettings: true };
    case 'empty':
      return { message: e.stage === 'stt' ? t('err_emptyAudio') : `${t('err_empty')} (${name})`, openSettings: false };
    case 'timeout':
      return { message: `${t('err_timeout')}: ${t(STAGE_KEY[e.stage])} (${name})`, openSettings: false };
    default:
      return { message: `${t('err_unknown')} (${name})${detail ? why : `: ${e.message.slice(0, 200)}`}`, openSettings: false };
  }
}
