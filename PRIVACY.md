# EchoLang Privacy Policy

_Last updated: December 4, 2026_

EchoLang is a browser extension that translates WhatsApp Web voice notes and messages. It has **no server** and the developer **collects no data**.

## What stays in your browser

The following are stored with `chrome.storage.local` on your computer only:

- your settings and API keys
- your per-chat language preferences
- a cache of recent translations (up to 500)

You can clear them at any time in **Settings → Privacy**. Uninstalling the extension also removes them.

## What is sent, and where

When you use a feature, EchoLang sends the minimum data straight from your browser to the providers **you** configured:

| Action | Data sent | Sent to |
|---|---|---|
| Translate or send a voice note | the audio recording | your voice provider (ElevenLabs or your own VoiceStudio server) |
| Translate | the transcribed or typed text | your translation provider (Google Gemini, OpenAI, Anthropic or your local model) |
| Generate voice | the translated text | your voice provider |
| Clone your voice | your voice sample | your voice provider |

These providers process the data under their own privacy policies. EchoLang does not use analytics, tracking, advertising or remote code, and it does not sell or share data with anyone else.

## Permissions

- `storage`: saves your settings locally.
- Access to `web.whatsapp.com`: adds the EchoLang controls to WhatsApp Web.
- Access to the provider APIs, and to `localhost` for local servers: sends the requests listed above.
- Optional access to other hosts: requested only when you enter a custom server URL.

## Contact

Open an issue in the project repository.

---

# Política de Privacidade da EchoLang

_Última atualização: 4 de dezembro de 2026_

A EchoLang é uma extensão de navegador que traduz áudios e mensagens do WhatsApp Web. Ela **não tem servidor** e o desenvolvedor **não coleta nenhum dado**.

As configurações, as chaves de API, as preferências por conversa e o cache de traduções ficam só no seu computador (`chrome.storage.local`). Você pode apagar tudo em **Configurações → Privacidade**.

Quando você usa um recurso, áudio e texto vão direto do seu navegador para os provedores que **você** configurou (ElevenLabs ou o seu VoiceStudio para voz; Gemini, OpenAI, Anthropic ou o seu modelo local para tradução). Esses provedores tratam os dados conforme as próprias políticas. Não há analytics, rastreamento, anúncios nem compartilhamento com terceiros.
