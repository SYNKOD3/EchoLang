import type { Settings } from '../../types';

/** ElevenLabs models that understand inline audio tags such as `[laughs]` or `[excited]`. */
export const TAG_MODELS: ReadonlySet<string> = new Set(['eleven_v4', 'eleven_v4_turbo', 'eleven_v3']);

export function supportsAudioTags(voice: Settings['voice']): boolean {
  return voice.provider === 'elevenlabs' && TAG_MODELS.has(voice.elevenlabs.model);
}

/** Removes `[tag]` directions, for voices that would otherwise read them out loud. */
export function stripAudioTags(text: string): string {
  return text
    .replace(/\[[^\][\n]{1,40}\]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?;:])/g, '$1')
    .replace(/^ +| +$/gm, '')
    .trim();
}
