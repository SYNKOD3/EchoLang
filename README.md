# EchoLang

Talk to anyone on WhatsApp Web in their language, by voice.

- **Send:** record a voice note in your language. EchoLang transcribes it, translates it, lets you review and edit the text, and sends it as a native WhatsApp voice note in your cloned voice or a preset voice.
- **Receive:** every incoming voice note gets a **Translate** button. EchoLang shows the translation and plays it in your language. You can turn on automatic translation for a chat.
- **Text:** translate incoming text messages, and translate what you typed before sending (`Ctrl+Shift+Enter`).
- **Interface** in English, Portuguese and Spanish.

EchoLang is free and has **no server**. You use your own keys, which stay in your browser. Audio and text go from your browser straight to the providers you choose.

| Job | Providers |
|---|---|
| Transcription, voice and cloning | [ElevenLabs](https://elevenlabs.io) (cloud) or [VoiceStudio](https://github.com/debpalash/voicestudio) (local, open source) |
| Translation | Google Gemini, OpenAI, Anthropic Claude, a proxy / token reseller, or a local OpenAI-compatible model (Ollama, LM Studio) |

> ⚠️ EchoLang automates actions in WhatsApp Web. WhatsApp may restrict accounts that use automation. Use it at your own risk.

## Install (from source)

Requirements: Node.js 20 or later, and Chrome or Edge 116 or later.

```bash
npm install
npm run build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `.output/chrome-mv3` folder.
3. The settings page opens on first install. You can reopen it from the EchoLang icon, then **Settings**.

To develop with hot reload, run `npm run dev`. Dev builds have a fixed extension ID, `ankoahokkffiiagkoecebfaajcllmcon`, taken from `keys/public-key.txt`.

## Setup

### 1. Voice provider

**ElevenLabs**
1. Create an API key at <https://elevenlabs.io/app/settings/api-keys>. If you restrict the key, allow **Text to Speech**, **Speech to Text** and **Voices** (read, plus write for cloning). Otherwise the test fails with "missing the permission …".
2. Paste it in **Settings → Voice provider → API key**, then click **Test connection**.
3. Voice cloning needs a paid plan (Starter or higher).

**VoiceStudio (local)**
1. Run VoiceStudio. With Docker:
   ```bash
   docker run -d --name voicestudio -p 127.0.0.1:3900:3900 \
     -e OMNIVOICE_ALLOWED_ORIGINS=chrome-extension://<your-extension-id> \
     -e OMNIVOICE_DATA_DIR=/app/omnivoice_data -v omnivoice-data:/app/omnivoice_data \
     ghcr.io/debpalash/voicestudio:stable
   ```
2. VoiceStudio only accepts requests from allowed origins. The settings page shows your exact extension origin and ready-to-copy commands for Docker and for the desktop app. Use them, because the ID of an unpacked build is different from the dev ID.
3. Set the server URL (default `http://127.0.0.1:3900`) and click **Test connection**.
4. VoiceStudio's default OmniVoice model weights are licensed CC-BY-NC, so they are for non-commercial use only.

### 2. Voices

- Click **Load voices**, then choose the voice for your voice notes and the voice for reading received messages.
- **Clone my voice:** read the sample text aloud for about one minute, then click **Create voice**. The new voice is selected for your voice notes automatically.

### 3. Translation provider

| Provider | Key | Default model |
|---|---|---|
| Gemini | <https://aistudio.google.com/apikey> | `gemini-flash-latest` |
| OpenAI | <https://platform.openai.com/api-keys> | `gpt-4.1-mini` |
| Claude | <https://console.anthropic.com/settings/keys> | `claude-haiku-5-5` |
| Local | none | any model your server has |
| Proxy | your reseller's key | any model the reseller sells |

**Ollama:** run `ollama pull llama3.1` and set URL `http://localhost:11434/v1` with model `llama3.1`. If the test fails with an authorization error (HTTP 403), Ollama is refusing the extension's origin: restart it with `OLLAMA_ORIGINS=chrome-extension://*`. **LM Studio:** start the local server and use `http://localhost:1234/v1`.

**Proxy:** for a token reseller or gateway that sells GPT and/or Claude under its own URL (for example `https://api.example.com/v1`). EchoLang detects, per model, whether it answers in the OpenAI format (`/v1/chat/completions`) or the Anthropic format (`/v1/messages`) and remembers it.

For a server on a host other than `localhost` or `127.0.0.1`, Chrome asks you to allow access when you save the URL.

## Use

Open <https://web.whatsapp.com> and a chat. The EchoLang bar sits above the right side of the message box:

- 🌐 **Chat language:** which language your messages are translated to in this chat, and the auto-translate switch. When a contact sends you a voice note, EchoLang remembers its language, unless you chose one yourself.
- **Translate** (文A) translates the text you typed. Shortcut: `Ctrl+Shift+Enter`. The toast lets you restore the original.
- 🎤 **Record:** click to start and click again to stop. Review the transcription and translation, edit the text, change the language or regenerate the voice, then click **Send**.

EchoLang sends through WhatsApp's own voice recorder, so the message arrives as a real voice note. If that fails, it attaches the audio as an MP3 file instead and tells you. If both fail, you can download the MP3.

On received messages, click **Translate** under a voice note or text, or turn on auto-translate for the chat. Voice notes translated automatically are marked as played.

## Development

```bash
npm test          # unit tests (Vitest)
npm run compile   # type check
npm run build     # production build in .output/chrome-mv3
```

Layout:

- `entrypoints/`: background service worker, options page, popup, and the two WhatsApp content scripts: `page-bridge` (page world) and `whatsapp` (isolated world).
- `lib/providers/`: translation and voice provider adapters.
- `lib/wa/`: WhatsApp Web integration (selectors, bridge, sender, flows, UI).
- `docs/TESTING.md`: manual test checklist.

**When WhatsApp changes its interface:** the DOM lookups are in `lib/wa/selectors.ts`. Paste `scripts/wa-dom-probe.js` into the DevTools console on WhatsApp Web to see the icon names and labels it uses today, then update `ICONS` / `LABELS`.

## Publish to the Chrome Web Store

1. Run `npm run zip`. Production builds leave out the manifest `key`, because the store rejects uploads that contain it.
2. Upload `.output/echolang-<version>-chrome.zip`. Use `PRIVACY.md` as the privacy policy.
3. After the first upload, copy the store's public key (Developer Dashboard → Package → Public key) into `keys/public-key.txt`. Dev builds will then share the store extension ID.

