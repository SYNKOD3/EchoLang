import { defineContentScript } from '#imports';
import { installPageBridge } from '../lib/wa/page-bridge';

export default defineContentScript({
  matches: ['https://web.whatsapp.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    installPageBridge({
      win: window,
      origin: location.origin,
      mediaDevicesProto: MediaDevices.prototype,
      permissionsProto: typeof Permissions === 'undefined' ? undefined : Permissions.prototype,
      mediaElementProto: HTMLMediaElement.prototype,
      createAudioContext: () => new AudioContext(),
      fetchImpl: (url) => fetch(url),
    });
  },
});
