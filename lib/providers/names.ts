const NAMES: Record<string, string> = {
  elevenlabs: 'ElevenLabs',
  voicestudio: 'VoiceStudio',
  gemini: 'Gemini',
  openai: 'OpenAI',
  anthropic: 'Claude',
  local: 'Local LLM',
  extension: 'EchoLang',
};

export function providerName(id: string): string {
  return NAMES[id] ?? id;
}
