import type { Settings } from '../../types';
import type { TransportDeps } from '../translate/types';
import { createElevenLabs } from './elevenlabs';
import type { VoiceProvider } from './types';
import { createVoiceStudio } from './voicestudio';

export function createVoiceProvider(s: Settings['voice'], deps: TransportDeps = {}): VoiceProvider {
  return s.provider === 'voicestudio'
    ? createVoiceStudio({ ...s.voicestudio, ...deps })
    : createElevenLabs({ ...s.elevenlabs, ...deps });
}
