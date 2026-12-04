import { describeError } from '../../describe-error';
import { t } from '../../i18n';
import type { Client } from '../../messages';
import { showToast } from './toast';

export function reportError(err: unknown, client: Pick<Client, 'openOptions'>): void {
  const d = describeError(err);
  showToast(d.message, {
    kind: 'error',
    durationMs: 8000,
    action: d.openSettings ? { label: t('common_openSettings'), run: () => void client.openOptions().catch(() => {}) } : undefined,
  });
}
