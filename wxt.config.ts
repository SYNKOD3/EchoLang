import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'wxt';

const PUBLIC_KEY_FILE = 'keys/public-key.txt';

export default defineConfig({
  manifest: ({ command }) => {
    // The `key` field pins the extension ID during development so the
    // VoiceStudio allowed origin stays stable. The Chrome Web Store rejects
    // uploads that contain `key`, so it is only added for `wxt` (serve).
    const publicKey =
      command === 'serve' && existsSync(PUBLIC_KEY_FILE)
        ? readFileSync(PUBLIC_KEY_FILE, 'utf8').trim()
        : undefined;
    return {
      name: '__MSG_extName__',
      description: '__MSG_extDescription__',
      default_locale: 'en',
      minimum_chrome_version: '116',
      permissions: ['storage'],
      host_permissions: [
        'https://web.whatsapp.com/*',
        'https://api.elevenlabs.io/*',
        'https://generativelanguage.googleapis.com/*',
        'https://api.openai.com/*',
        'https://api.anthropic.com/*',
        'http://127.0.0.1/*',
        'http://localhost/*',
      ],
      optional_host_permissions: ['http://*/*', 'https://*/*'],
      action: { default_title: '__MSG_extName__' },
      ...(publicKey ? { key: publicKey } : {}),
    };
  },
});
